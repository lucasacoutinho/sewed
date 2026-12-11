import { Context, Deferred, Effect, Exit, Fiber, Option, Queue, Scope, Tracer } from "effect";
import { Headers } from "effect/http";
import { Rpc, RpcSchema, RpcServer } from "effect/rpc";
import type { RpcGroup } from "effect/rpc";
import type { FromClientEncoded, FromServerEncoded } from "effect/rpc/RpcMessage";
import { SewedError } from "./SewedError.ts";
import { generateInstanceId } from "./InstanceId.ts";
import { location, OwnerContext, sink } from "./internal/Diagnostics.ts";
import {
  maxPendingMessages,
  type Connection,
  Undecodable,
  type Wire,
} from "./internal/Transport.ts";
import { answerBoundsOf, boundsOf } from "./internal/Bulk.ts";
import { encodingOf } from "./internal/Encoding.ts";
import * as BinaryWire from "./internal/BinaryWire.ts";
import {
  dropAssembly,
  type Client,
  type Incoming,
  type OpenRequest,
  type RequestId,
} from "./internal/OwnerClient.ts";
import * as OwnerReceive from "./internal/OwnerReceive.ts";
import * as OwnerSend from "./internal/OwnerSend.ts";
import * as QueueDiagnostics from "./internal/QueueDiagnostics.ts";
import * as StreamDiagnostics from "./internal/StreamDiagnostics.ts";
import * as PendingBytes from "./internal/PendingBytes.ts";
import { isBytes } from "./internal/Bytes.ts";
import { isPureSyncSchema, makeSyncDecoder, makeSyncEncoder } from "./internal/SyncSchema.ts";

export type HandlerServices<Rpcs extends Rpc.Any> =
  | Rpc.ToHandler<Rpcs>
  | Rpc.Middleware<Rpcs>
  | Rpc.ServicesServer<Rpcs>;

export const server = <Rpcs extends Rpc.Any>(
  protocol: RpcGroup.RpcGroup<Rpcs>,
  options: { readonly ownerId?: string; readonly maxPendingBytes?: number } = {},
) =>
  Effect.gen(function* () {
    const pendingBytes = yield* Effect.sync(() => PendingBytes.make(options.maxPendingBytes));
    const encoding = encodingOf(protocol);
    const workerOwner = yield* Effect.serviceOption(OwnerContext);
    const ownerId =
      options.ownerId ??
      (Option.isSome(workerOwner) ? workerOwner.value.id : yield* generateInstanceId());
    const serverContext = yield* Effect.context<Rpc.ServicesServer<Rpcs>>();
    const ownerServerServices = new Map(serverContext.mapUnsafe);
    for (const [key, value] of ownerServerServices) {
      if (
        typeof value === "object" &&
        value !== null &&
        "context" in value &&
        Context.isContext(value.context)
      ) {
        ownerServerServices.set(key, {
          ...value,
          context: Context.add(value.context, OwnerContext, { id: ownerId }),
        });
      }
    }
    const ownerServerContext = Context.makeUnsafe(ownerServerServices);
    const observer = yield* sink;
    const placement = yield* location;
    observer?.emit({ _tag: "OwnerStarted", ownerId, ...placement });
    const bounds = boundsOf(protocol);
    const answerBounds = answerBoundsOf(protocol);
    const transfers = observer === undefined ? undefined : StreamDiagnostics.make(observer.emit);
    const identity = (clientId: number, requestId: RequestId): StreamDiagnostics.Identity => ({
      ownerId,
      clientId,
      requestId: String(requestId),
      placement,
    });
    let onStarted: OwnerReceive.Owner["onStarted"] = undefined;
    if (observer !== undefined) {
      const streamProcedures = new Set<string>();
      for (const [tag, request] of protocol.requests) {
        if (Rpc.isRpc(request) && RpcSchema.isStreamSchema(request.successSchema))
          streamProcedures.add(tag);
      }
      onStarted = (clientId, request) => {
        if (streamProcedures.has(request.tag)) transfers?.start(identity(clientId, request.id));
        observer.emit({
          _tag: "RequestStarted",
          ownerId,
          clientId,
          requestId: String(request.id),
          procedure: request.tag,
          ...(request.traceId === undefined ? {} : { traceId: request.traceId }),
          ...(request.spanId === undefined ? {} : { spanId: request.spanId }),
        });
      };
    }
    let nextId = 0;
    let closed = false;
    const clients = new Map<number, Client>();
    const inbox = yield* Queue.bounded<Incoming>(maxPendingMessages);
    yield* QueueDiagnostics.observe(() => Queue.sizeUnsafe(inbox), maxPendingMessages, {
      kind: "rpc-server",
      ownerId,
      activeRequests: () =>
        [...clients.values()].reduce((count, client) => count + client.requests.size, 0),
    });
    const disconnects = yield* Queue.make<number>();
    const disconnect = (id: number, reason = "connection-closed") => {
      const client = clients.get(id);
      if (!client) return;
      clients.delete(id);
      dropAssembly(client);
      for (const [requestId, request] of client.requests) {
        const stage = request.stage;
        request.stage = "ended";
        request.reservation.release();
        if (typeof stage !== "string") stage.interruptUnsafe();
        transfers?.finish(identity(id, requestId));
        observer?.emit({
          _tag: "RequestEnded",
          ownerId,
          clientId: id,
          requestId: String(requestId),
          outcome: "disconnected",
          reason,
        });
      }
      for (const fiber of client.fastFibers.values()) fiber.interruptUnsafe();
      client.fastFibers.clear();
      client.unsubscribe();
      client.connection.close();
      // A stream's chunk or a bulk answer's part may be waiting here for this client's own
      // acknowledgment, nested inside `send`'s own fiber rather than the handler's — a unary
      // handler has already finished producing its Exit by the time a bulk answer starts
      // fragmenting it, so RpcServer's own per-request fiber interruption, keyed to the handler,
      // never reaches this wait. The connection is closed and the client unregistered first: a
      // released wait can resume inline, inside this very call, and its next write must find
      // the client gone rather than a live connection to send one more frame down.
      for (const acknowledgment of client.acknowledgments.values())
        Deferred.doneUnsafe(acknowledgment, Effect.void);
      Queue.offerUnsafe(disconnects, id);
    };
    /**
     * Retires a request once its answer has left, whichever shape that answer actually took on
     * the wire: the handler's own `Exit`, or the typed refusal `send` substitutes for one that
     * does not fit an envelope. A client already disconnected has reported its requests ended
     * there, so nothing is reported twice.
     */
    const endRequest = (
      clientId: number,
      client: Client,
      requestId: RequestId,
      outcome: "success" | "failure" | "interrupted",
    ) => {
      const request = client.requests.get(requestId);
      if (clients.get(clientId) !== client || request === undefined) return;
      client.requests.delete(requestId);
      request.stage = "ended";
      request.reservation.release();
      transfers?.finish(identity(clientId, requestId));
      observer?.emit({
        _tag: "RequestEnded",
        ownerId,
        clientId,
        requestId: String(requestId),
        outcome,
        reason: "response",
      });
    };
    const serverTracing =
      observer !== undefined || Context.getOrUndefined(serverContext, Tracer.Tracer) !== undefined;
    interface FastHandler {
      readonly tag: string;
      readonly rpc: Rpc.AnyWithProps;
      readonly handler: (payload: unknown, metadata: unknown) => unknown;
      readonly context: Context.Context<never>;
      readonly decodePayload: (input: unknown) => unknown;
      readonly encodeSuccess: (input: unknown) => unknown;
      readonly encodeExit: (input: unknown) => Extract<FromServerEncoded, { _tag: "Exit" }>["exit"];
    }
    const fastHandlers = new Map<string, FastHandler>();
    if (!serverTracing) {
      for (const [tag, rawRpc] of protocol.requests) {
        const rpc = rawRpc as unknown as Rpc.AnyWithProps;
        if (
          RpcSchema.isStreamSchema(rpc.successSchema) ||
          rpc.middlewares.size > 0 ||
          answerBounds.has(tag)
        )
          continue;
        const entry = ownerServerContext.mapUnsafe.get(rpc.key) as
          | {
              readonly handler?: (payload: unknown, metadata: unknown) => unknown;
              readonly context?: Context.Context<never>;
            }
          | undefined;
        if (
          entry === undefined ||
          typeof entry.handler !== "function" ||
          entry.context === undefined ||
          !Context.isContext(entry.context)
        )
          continue;
        const parseOptions = Context.get(rpc.annotations, Rpc.ParseOptions);
        const payloadCodec = BinaryWire.codecFor(rpc.payloadSchema);
        const successCodec = BinaryWire.codecFor(rpc.successSchema);
        const errorCodec = BinaryWire.codecFor(rpc.errorSchema);
        const exitCodec = BinaryWire.codecFor(Rpc.exitSchema(rpc));
        if (
          !isPureSyncSchema(payloadCodec) ||
          !isPureSyncSchema(successCodec) ||
          !isPureSyncSchema(errorCodec) ||
          !isPureSyncSchema(exitCodec)
        )
          continue;
        fastHandlers.set(tag, {
          tag,
          rpc,
          handler: entry.handler,
          context: Context.merge(entry.context, ownerServerContext),
          decodePayload: makeSyncDecoder(payloadCodec, parseOptions),
          encodeSuccess: makeSyncEncoder(successCodec, parseOptions),
          encodeExit: makeSyncEncoder(exitCodec, parseOptions) as (
            input: unknown,
          ) => Extract<FromServerEncoded, { _tag: "Exit" }>["exit"],
        });
      }
    }
    let activeFastHandlers = 0;
    const maxFastConcurrency = 32;
    let dispatchWrite:
      | ((clientId: number, message: FromClientEncoded) => Effect.Effect<void>)
      | undefined;
    let dispatchRunFork: ReturnType<typeof Effect.runForkWith<never>> | undefined;
    let dispatching = false;
    let pendingClientId = 0;
    let pendingMessage: FromClientEncoded | undefined;
    let pendingOpen: OpenRequest | undefined;
    // Allocated once per server so every request records its decoding fiber before write()
    // starts without allocating a fresh Effect.withFiber wrapper or closure per call.
    const dispatchRequestEffect = Effect.withFiber<void>((running) => {
      const clientId = pendingClientId;
      const message = pendingMessage!;
      const open = pendingOpen!;
      pendingMessage = undefined;
      pendingOpen = undefined;
      if (open.stage === "ended") return Effect.void;
      open.stage = running;
      return dispatchWrite!(clientId, message);
    });
    const activeDecodes = new Set<Fiber.Fiber<unknown, unknown>>();
    const markHandling = (open: OpenRequest) => {
      if (open.stage !== "ended") open.stage = "handling";
    };
    let fastSend:
      | ((id: number, response: Extract<FromServerEncoded, { _tag: "Exit" }>) => void)
      | undefined;
    const sendFastExit = (
      clientId: number,
      requestId: RequestId,
      fast: FastHandler,
      exit: Exit.Exit<unknown, unknown>,
    ): void => {
      if (fastSend === undefined) return;
      let wireExit: Extract<FromServerEncoded, { _tag: "Exit" }>["exit"];
      try {
        wireExit =
          exit._tag === "Success"
            ? { _tag: "Success", value: fast.encodeSuccess(exit.value) }
            : fast.encodeExit(exit);
      } catch (cause) {
        const detail = cause instanceof Error ? cause.message : String(cause);
        wireExit = fast.encodeExit(
          Exit.die(`Failed to encode response for RPC "${fast.tag}": ${detail}`),
        );
      }
      fastSend(clientId, { _tag: "Exit", requestId, exit: wireExit });
    };
    const tryDispatchFastUnary = (
      clientId: number,
      message: Extract<FromClientEncoded, { _tag: "Request" }>,
      open: OpenRequest,
    ): boolean => {
      if (
        fastHandlers.size === 0 ||
        activeFastHandlers >= maxFastConcurrency ||
        message.isNotification === true ||
        message.traceId !== undefined
      )
        return false;
      const fast = fastHandlers.get(message.tag);
      if (fast === undefined) return false;
      const client = clients.get(clientId);
      if (client === undefined) return true;
      let decodedPayload: unknown;
      try {
        decodedPayload = fast.decodePayload(message.payload);
      } catch {
        // Fall back to RpcServer so schema decode refusals preserve exact formatting.
        return false;
      }
      const metadata = {
        rpc: fast.rpc,
        client: new Rpc.ServerClient(clientId),
        requestId: message.id,
        remoteParentSpan: undefined,
        headers: message.headers.length === 0 ? Headers.empty : Headers.fromInput(message.headers),
        payload: decodedPayload,
      };
      let handlerResult: unknown;
      try {
        handlerResult = fast.handler(decodedPayload, metadata);
      } catch (defect) {
        open.stage = "handling";
        sendFastExit(clientId, message.id, fast, Exit.die(defect));
        return true;
      }
      if (
        typeof handlerResult === "object" &&
        handlerResult !== null &&
        Rpc.isWrapper(handlerResult)
      )
        return false;
      open.stage = "handling";
      if (Exit.isExit(handlerResult)) {
        if (handlerResult._tag === "Success" && Deferred.isDeferred(handlerResult.value)) {
          const awaited = Deferred.await(
            handlerResult.value as Deferred.Deferred<unknown, unknown>,
          );
          activeFastHandlers++;
          const deferredFiber = Effect.runForkWith(fast.context)(awaited);
          const immediate = deferredFiber.pollUnsafe();
          if (immediate !== undefined) {
            activeFastHandlers--;
            sendFastExit(clientId, message.id, fast, immediate);
            return true;
          }
          client.fastFibers.set(message.id, deferredFiber);
          deferredFiber.addObserver((exit) => {
            activeFastHandlers--;
            if (client.fastFibers.get(message.id) === deferredFiber)
              client.fastFibers.delete(message.id);
            sendFastExit(clientId, message.id, fast, exit);
          });
          return true;
        }
        sendFastExit(clientId, message.id, fast, handlerResult);
        return true;
      }
      activeFastHandlers++;
      const requestScope = Scope.makeUnsafe();
      const runWithScope = Effect.runForkWith(Context.add(fast.context, Scope.Scope, requestScope));
      const finishScoped = (exit: Exit.Exit<unknown, unknown>) => {
        if (exit._tag === "Success" && Deferred.isDeferred(exit.value)) {
          const awaited = Deferred.await(exit.value as Deferred.Deferred<unknown, unknown>);
          activeFastHandlers++;
          const deferredFiber = runWithScope(awaited);
          const immediate = deferredFiber.pollUnsafe();
          if (immediate !== undefined) {
            activeFastHandlers--;
            finishScoped(immediate);
            return;
          }
          client.fastFibers.set(message.id, deferredFiber);
          deferredFiber.addObserver((deferredExit) => {
            activeFastHandlers--;
            if (client.fastFibers.get(message.id) === deferredFiber)
              client.fastFibers.delete(message.id);
            finishScoped(deferredExit);
          });
          return;
        }
        const closeEff = Scope.closeUnsafe(requestScope, exit);
        if (closeEff !== undefined) {
          const closeFiber = Effect.runForkWith(fast.context)(closeEff);
          if (closeFiber.pollUnsafe() === undefined) {
            closeFiber.addObserver(() => {
              sendFastExit(clientId, message.id, fast, exit);
            });
            return;
          }
        }
        sendFastExit(clientId, message.id, fast, exit);
      };
      const fiber = runWithScope(handlerResult as Effect.Effect<unknown, unknown, never>);
      const immediate = fiber.pollUnsafe();
      if (immediate !== undefined) {
        activeFastHandlers--;
        finishScoped(immediate);
        return true;
      }
      client.fastFibers.set(message.id, fiber);
      fiber.addObserver((exit) => {
        activeFastHandlers--;
        if (client.fastFibers.get(message.id) === fiber) client.fastFibers.delete(message.id);
        finishScoped(exit);
      });
      return true;
    };
    const dispatchRequestNow = (
      clientId: number,
      message: Extract<FromClientEncoded, { _tag: "Request" }>,
      open: OpenRequest,
      runFork: ReturnType<typeof Effect.runForkWith<never>>,
    ): void => {
      if (open.stage === "ended") return;
      if (tryDispatchFastUnary(clientId, message, open)) return;
      pendingClientId = clientId;
      pendingMessage = message;
      pendingOpen = open;
      const fiber = runFork(dispatchRequestEffect);
      pendingMessage = undefined;
      pendingOpen = undefined;
      if (fiber.pollUnsafe() !== undefined) {
        markHandling(open);
        return;
      }
      activeDecodes.add(fiber);
      fiber.addObserver(() => {
        activeDecodes.delete(fiber);
        markHandling(open);
      });
    };
    const runIncoming = (
      incoming: Incoming,
      write: (clientId: number, message: FromClientEncoded) => Effect.Effect<void>,
      runFork: ReturnType<typeof Effect.runForkWith<never>>,
    ): void => {
      const { clientId, message } = incoming;
      if (incoming._tag === "Control") {
        const client = clients.get(clientId);
        if (client === undefined) return;
        if (message._tag === "Interrupt") {
          const fastFiber = client.fastFibers.get(message.requestId);
          if (fastFiber !== undefined) {
            fastFiber.interruptUnsafe(undefined, RpcSchema.ClientAbort.annotation);
            return;
          }
        }
        const fiber = runFork(write(clientId, message));
        if (fiber.pollUnsafe() === undefined) {
          activeDecodes.add(fiber);
          fiber.addObserver(() => {
            activeDecodes.delete(fiber);
          });
        }
        return;
      }
      dispatchRequestNow(clientId, incoming.message, incoming.open, runFork);
    };
    const offerRequest = (
      clientId: number,
      message: Extract<FromClientEncoded, { _tag: "Request" }>,
      open: OpenRequest,
    ): boolean => {
      if (
        !dispatching &&
        dispatchWrite !== undefined &&
        dispatchRunFork !== undefined &&
        Fiber.getCurrent() === undefined &&
        Queue.sizeUnsafe(inbox) === 0
      ) {
        dispatching = true;
        try {
          dispatchRequestNow(clientId, message, open, dispatchRunFork);
        } finally {
          dispatching = false;
        }
        return true;
      }
      return Queue.offerUnsafe(inbox, { _tag: "Request", clientId, message, open });
    };
    const offer = (incoming: Incoming): boolean => {
      // Real IPC ports invoke listeners outside any Effect fiber (Fiber.getCurrent() === undefined).
      // In-process pair() calls from inside a client send fiber queue through inbox so owner replies
      // do not re-enter the client's synchronous connection.send call stack.
      if (
        !dispatching &&
        dispatchWrite !== undefined &&
        dispatchRunFork !== undefined &&
        Fiber.getCurrent() === undefined &&
        Queue.sizeUnsafe(inbox) === 0
      ) {
        dispatching = true;
        try {
          runIncoming(incoming, dispatchWrite, dispatchRunFork);
        } finally {
          dispatching = false;
        }
        return true;
      }
      return Queue.offerUnsafe(inbox, incoming);
    };
    const send = OwnerSend.make({
      clients,
      encoding,
      answerBounds,
      offer,
      disconnect,
      endRequest,
      onFrame:
        transfers === undefined
          ? undefined
          : (clientId, requestId, bytes) => transfers.frame(identity(clientId, requestId), bytes),
    });
    fastSend = send.sendUnaryExitSync;
    const { receive, refuseUndecodable } = OwnerReceive.make({
      encoding,
      bounds,
      answerBounds,
      pendingBytes,
      offer,
      offerRequest,
      disconnect,
      endRequest,
      onStarted,
    });
    const transport = RpcServer.Protocol.of({
      run: (write) =>
        Effect.scoped(
          Effect.gen(function* () {
            const context = yield* Effect.context<never>();
            const runFork = Effect.runForkWith(context);
            dispatchWrite = write;
            dispatchRunFork = runFork;
            yield* Effect.addFinalizer(() =>
              Effect.suspend(() => {
                dispatchWrite = undefined;
                dispatchRunFork = undefined;
                if (activeDecodes.size === 0) return Effect.void;
                const pending = [...activeDecodes];
                activeDecodes.clear();
                return Effect.forEach(pending, Fiber.interrupt, { discard: true });
              }),
            );
            return yield* Queue.take(inbox).pipe(
              Effect.flatMap((incoming) =>
                Effect.sync(() => {
                  dispatching = true;
                  try {
                    runIncoming(incoming, write, runFork);
                  } finally {
                    dispatching = false;
                  }
                }),
              ),
              Effect.forever,
            );
          }),
        ),
      disconnects,
      send,
      end: (id) =>
        Effect.sync(() => {
          disconnect(id);
        }),
      clientIds: Effect.sync(() => new Set(clients.keys())),
      initialMessage: Effect.succeedNone,
      supportsAck: true,
      supportsTransferables: false,
      supportsSpanPropagation: serverTracing,
      supportsNotifications: false,
      codecFor: BinaryWire.codecFor,
    });
    yield* RpcServer.make(protocol, {
      spanPrefix: "RpcServer",
      concurrency: 32,
      disableFatalDefects: true,
      disableTracing: !serverTracing,
      ...(serverTracing
        ? {
            spanAttributes: {
              "sewed.owner.id": ownerId,
              "sewed.runtime": placement.runtime,
              "sewed.runtime.id": placement.runtimeId,
              "sewed.thread.id": placement.threadId,
              ...("processId" in placement ? { "sewed.process.id": placement.processId } : {}),
            },
          }
        : {}),
    }).pipe(
      Effect.provideService(RpcServer.Protocol, transport),
      Effect.provideContext(ownerServerContext),
      Effect.forkScoped,
    );
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        closed = true;
        for (const id of clients.keys()) disconnect(id, "owner-scope-closed");
        if (Option.isNone(workerOwner))
          observer?.emit({ _tag: "OwnerClosed", ownerId, reason: "scope-closed" });
      }),
    );
    return {
      accept(connection: Connection) {
        if (closed || clients.size >= 128) {
          connection.close();
          return;
        }
        const id = nextId++;
        const client: Client = {
          connection,
          unsubscribe: () => {},
          requests: new Map(),
          fastFibers: new Map(),
          acknowledgments: new Map(),
          abandoned: new Set(),
          assembly: undefined,
          send: (message: Wire): boolean => {
            // A write resumed after a disconnect finds the client gone and sends nothing.
            if (clients.get(id) !== client) return false;
            try {
              connection.send(message);
              return true;
            } catch {
              disconnect(id, "send-failed");
              return false;
            }
          },
        };
        clients.set(id, client);
        client.unsubscribe = connection.subscribe(
          (message) => {
            if (clients.get(id) !== client) return;
            try {
              if (typeof message !== "string" && !isBytes(message))
                disconnect(id, "invalid-message");
              else receive(id, client, message);
            } catch (error) {
              // A whole request that parsed and names an identity not already open here fails
              // alone. A packet that did not parse, is not a request, or names a request already
              // running cannot be answered without confusing that request.
              const requestId = error instanceof Undecodable ? error.requestId : undefined;
              if (requestId === undefined || client.requests.has(requestId))
                disconnect(id, "invalid-message");
              else refuseUndecodable(id, client, requestId);
            }
          },
          (reason) => {
            disconnect(id, reason.code);
          },
        );
        if (clients.get(id) !== client) client.unsubscribe();
      },
    };
  });

export const scopedConnection = (
  connect: () => Connection,
): Effect.Effect<Connection, SewedError, Scope.Scope> =>
  Effect.acquireRelease(
    Effect.try({
      try: connect,
      catch: (cause) =>
        cause instanceof SewedError
          ? cause
          : new SewedError({ code: "Closed", message: "Could not connect to owner", cause }),
    }),
    (connection) => Effect.sync(connection.close),
  );
