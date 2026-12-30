import { Cause, Deferred, Effect, Fiber, Queue, Scope, Semaphore } from "effect";
import { RpcClient } from "effect/rpc";
import type { RpcClientError } from "effect/rpc/RpcClientError";
import type { FromClientEncoded, FromServerEncoded } from "effect/rpc/RpcMessage";
import { SewedError } from "../SewedError.ts";
import { codecFor as binaryWireCodecFor } from "./BinaryWire.ts";
import type { AnswerBound, Bound } from "./Bulk.ts";
import type { Encoding } from "./Encoding.ts";
import { make as pendingBytesMake } from "./PendingBytes.ts";
import type { Reservation } from "./PendingBytes.ts";
import { observe } from "./QueueDiagnostics.ts";
import {
  aliasOf,
  bulkField,
  concat,
  decodeServer,
  encode,
  failExit,
  maxMessageBytes,
  maxPendingMessages,
  maxRequestsPerConnection,
  minPartBytes,
  narrower,
  rpcError,
  sizeOf,
  Undecodable,
} from "./Transport.ts";
import type { AnswerPart, Connection, PartAck, Wire } from "./Transport.ts";

const ignore = () => {};

// Built where it is needed rather than on every send: an ordinary request, acknowledgment
// or ping pays nothing for a feature it does not use, and an `Error` subclass costs a
// stack capture.
const besideEnvelope = () =>
  rpcError(
    new SewedError({
      code: "Limit",
      message: "The request beside its bulk field exceeds the envelope limit",
    }),
  );

const makeResponseQueue = Queue.bounded<FromServerEncoded>(2);

// Encoding throws on a value over its limit, once per part; `try`/`catch` costs nothing on the
// path that does not throw, where `Effect.try` would allocate for every part.
// @effect-diagnostics tryCatchInEffectGen:off

interface RequestStream {
  readonly queue: Queue.Queue<FromServerEncoded>;
  readonly fiber: Fiber.Fiber<void>;
}

export interface FastUnary {
  readonly send: (
    requestId: number,
    tag: string,
    payload: unknown,
    headers: ReadonlyArray<readonly [string, string]>,
    onResponse: (response: FromServerEncoded) => void,
  ) => RpcClientError | undefined;
  readonly cancel: (requestId: number) => void;
}

interface OpenRequest {
  /** Lazily created on the first Chunk; unary requests stay queue- and fiber-free. */
  stream: RequestStream | undefined;
  /** The recipient `write` routes a synthetic Exit to, the same `id` `send` was called with. */
  readonly clientId: number;
  /** The operation this request named, so an `AnswerPart` for it can find its own bound. */
  readonly tag: string;
  /** Direct unary reply callback when the call bypassed RpcClient's send/decode fibers. */
  readonly fast?: (response: FromServerEncoded) => void;
  /**
   * Set once `connection.send` (or the last bulk part) has actually left. `fail` reads
   * this to answer `Closed` (never left) or `Unknown` (left, no answer arrived) for a
   * request still here when the connection is lost. A loss `fail` learns about
   * synchronously — nested inside this very `connection.send` call, which only an
   * in-process owner can trigger (`pair()`, `Host.ts`) — runs before this flips, so it
   * still answers `Closed` even though the bytes already left: the transport can only
   * prove what it has already observed, and a synchronous close from inside the send
   * reads as the owner refusing the frame, not as losing it after taking it (T5).
   */
  sent: boolean;
  /**
   * The parts of this request's bulk answer received so far, or `"complete"` once its
   * final part arrived. It lives on the request's own record, so whatever retires the
   * request — its answer, its caller's interruption, a lost connection — retires the
   * assembly with it.
   */
  answer: { readonly parts: Array<Uint8Array>; bytes: number } | "complete" | undefined;
  /** What this request's partial bulk answer holds against the connection's budget. */
  reservation: Reservation | undefined;
}

export const clientProtocolWithFastUnary = (
  connection: Connection,
  encoding: Encoding = "json",
  bounds: ReadonlyMap<string, Bound> = new Map(),
  answerBounds: ReadonlyMap<string, AnswerBound> = new Map(),
  onFailure?: () => void,
  options: { readonly maxPendingBytes?: number } = {},
): Effect.Effect<
  {
    readonly protocol: RpcClient.Protocol["Service"];
    readonly fastUnary: FastUnary;
  },
  never,
  Scope.Scope
> =>
  Effect.suspend(() => {
    let fastUnary!: FastUnary;
    return RpcClient.Protocol.make(
      Effect.fnUntraced(function* (write, clientIds) {
        // Native callbacks run their Effects with the services this program was given.
        const surrounding = yield* Effect.context<never>();
        const runSync = Effect.runSyncWith(surrounding);
        const runFork = Effect.runForkWith(surrounding);
        const pendingBytes = yield* Effect.sync(() => pendingBytesMake(options.maxPendingBytes));
        const scope = yield* Scope.fork(yield* Effect.scope);
        // One bulk request crosses a connection at a time, so its owner holds one assembly and the
        // memory a connection costs is bounded by the largest declared bound. Only a bulk send
        // takes the permit: an ordinary request is sent between two parts without waiting.
        const gate = Semaphore.makeUnsafe(1);
        /** The rendezvous for the one part in flight on a connection: the owner's `PartAck`. */
        const partAcks = new Map<string | number, Deferred.Deferred<void, RpcClientError>>();
        /**
         * One wait per bulk send in progress, covering the whole span in which the owner cannot yet
         * have seen the request: the wait for the gate, in which not a byte has left, and the part
         * loop after it. A lost connection fails these, so a caller whose request was queued behind
         * another transfer is told the same fact as one suspended between two parts — the request
         * was not delivered — instead of a bare interruption that says nothing about the owner.
         */
        const undelivered = new Map<string | number, Deferred.Deferred<never, RpcClientError>>();
        const inbox = yield* Queue.bounded<FromServerEncoded, RpcClientError>(maxPendingMessages);
        const recipients = new Set<number>();
        const requests = new Map<string | number, OpenRequest>();
        const activeDecodes = new Map<string | number, Fiber.Fiber<void>>();
        yield* observe(
          () =>
            Queue.sizeUnsafe(inbox) +
            [...requests.values()].reduce(
              (total, request) =>
                total + (request.stream === undefined ? 0 : Queue.sizeUnsafe(request.stream.queue)),
              0,
            ),
          maxPendingMessages + maxRequestsPerConnection * 2,
          { kind: "rpc-client", activeRequests: () => requests.size },
        );
        let failure: RpcClientError | undefined;
        let unsubscribe: () => void = ignore;
        let connectionClosed = false;
        let pendingResponses = 0;
        const closeConnection = () => {
          if (connectionClosed) {
            return;
          }
          connectionClosed = true;
          unsubscribe();
          connection.close();
        };
        const retire = (key: string | number) => {
          const request = requests.get(key);
          if (request !== undefined) {
            requests.delete(key);
            request.reservation?.release();
          }
          return request;
        };
        const interrupt = (key: string | number) => {
          const request = retire(key);
          request?.stream?.fiber.interruptUnsafe();
          const decoding = activeDecodes.get(key);
          if (decoding !== undefined) {
            activeDecodes.delete(key);
            decoding.interruptUnsafe();
          }
        };
        const fail = (cause: unknown) => {
          const first = failure === undefined;
          const reported = failure ?? rpcError(cause);
          failure = reported;
          // `onFailure` runs first now, not last. For a shared client it is `evict` (`Binding.ts`),
          // and `evict` is itself two-phase: it deletes the registry entry synchronously and only
          // *schedules* `Scope.close` as a microtask, so calling it here does not itself interrupt
          // anything yet. What running it first buys is a live registry for the two delivery loops
          // below: `write`, a few lines down, can resume a suspended caller inline, in this same
          // call stack, and a follow-up call that caller's own continuation makes must not find the
          // entry this failure is about to retire — it must reconnect (T2). Both loops still finish,
          // synchronously, answering every request typed, before the microtask queue can turn and
          // that scheduled `Scope.close` ever runs, so no interruption reaches a caller ahead of its
          // typed answer here. A test pins both halves of this order.
          if (first) {
            onFailure?.();
          }
          // A Limit (the inbox or a request's own response queue overflowing) is itself the reason
          // every in-flight request below is about to lose its connection; carried as `cause` on
          // their own synthetic failures rather than dropped, for a caller that reads that far (T7).
          // A Protocol refusal — a hostile answer part, a packet in the wrong codec — is kept the same
          // way: it is the diagnosis of why the connection went.
          const diagnosis =
            first &&
            cause instanceof SewedError &&
            (cause.code === "Limit" || cause.code === "Protocol")
              ? cause
              : undefined;
          // A bulk send that has not finished its last part was not delivered, so its handler
          // cannot have run, and it fails with that fact rather than with the general transport
          // failure, which says nothing about whether the owner saw the request. A send still
          // waiting on the gate is the same case and is registered the same way: it has sent
          // nothing at all.
          if (undelivered.size > 0) {
            const closed = rpcError(
              new SewedError({
                code: "Closed",
                message: "Connection closed before the bulk request was delivered",
                reason: "transport/closed-before-send",
                ...(diagnosis === undefined ? null : { cause: diagnosis }),
              }),
            );
            for (const [key, waiting] of undelivered) {
              undelivered.delete(key);
              Deferred.doneUnsafe(waiting, Effect.fail(closed));
            }
          }
          // A bulk send still mid-transfer never reaches this loop: draining `undelivered` just
          // above already removed its `requests` entry too — `Deferred.doneUnsafe` resumes the
          // waiting send fiber inline, and its `tapError` calls `interrupt(key)` (`requests.delete`
          // plus `fiber.interruptUnsafe`) before this loop starts. There is nothing left here for an
          // `undelivered.has(key)` check to find (T3).
          //
          // Deliver typed failures before closing the connection can interrupt the callers.
          // Requests whose send has returned fail Unknown; a close nested inside send still
          // observes sent: false and fails Closed, even if an in-process peer took the bytes.
          for (const [key, request] of requests) {
            retire(key);
            request.stream?.fiber.interruptUnsafe();
            const exit = request.sent
              ? failExit(
                  key,
                  "Unknown",
                  "Connection lost after the request was sent; whether it was handled is unknown",
                  "transport/lost-after-send",
                  diagnosis,
                )
              : failExit(
                  key,
                  "Closed",
                  "Connection closed before the request was sent",
                  "transport/closed-before-send",
                  diagnosis,
                );
            if (request.fast !== undefined) {
              request.fast(exit);
            } else {
              runSync(write(request.clientId, exit));
            }
          }
          for (const [key, decoding] of activeDecodes) {
            activeDecodes.delete(key);
            decoding.interruptUnsafe();
          }
          Queue.failCauseUnsafe(inbox, Cause.fail(reported));
          if (first) {
            closeConnection();
          }
        };
        const deliverUnaryExit = (
          key: string | number,
          request: OpenRequest,
          response: Extract<FromServerEncoded, { _tag: "Exit" }>,
        ): void => {
          retire(key);
          if (request.fast !== undefined) {
            request.fast(response);
            return;
          }
          const fiber = runFork(write(request.clientId, response));
          if (fiber.pollUnsafe() === undefined) {
            activeDecodes.set(key, fiber);
            fiber.addObserver(() => {
              if (activeDecodes.get(key) === fiber) {
                activeDecodes.delete(key);
              }
            });
          }
        };
        const startStream = (key: string | number, request: OpenRequest): RequestStream => {
          const queue = runSync(makeResponseQueue);
          const takeResponse = Queue.take(queue);
          const fiber = runSync(
            Effect.gen(function* () {
              while (true) {
                const response = yield* takeResponse;
                yield* write(request.clientId, response);
                if (response._tag === "Exit") {
                  return;
                }
              }
            }).pipe(
              Effect.ensuring(
                Effect.sync(() => {
                  if (requests.get(key)?.stream?.queue === queue) {
                    retire(key);
                  }
                }),
              ),
              Effect.forkIn(scope, { startImmediately: true }),
            ),
          );
          const stream: RequestStream = { queue, fiber };
          request.stream = stream;
          return stream;
        };
        const receiveResponse = (response: FromServerEncoded): void => {
          if (response._tag === "Exit" && failure === undefined && pendingResponses === 0) {
            const request = requests.get(response.requestId);
            if (request !== undefined) {
              if (request.stream === undefined) {
                // Defer re-entrant in-process replies arriving inside send (or mid-bulk transfer)
                // through inbox so RpcClient's send fiber is initialized before interruption.
                if (request.sent) {
                  deliverUnaryExit(response.requestId, request, response);
                  return;
                }
              } else {
                if (!Queue.offerUnsafe(request.stream.queue, response)) {
                  fail(
                    new SewedError({
                      code: "Limit",
                      message: "RPC request response queue is full",
                    }),
                  );
                }
                return;
              }
            }
          }
          pendingResponses++;
          if (!Queue.offerUnsafe(inbox, response)) {
            pendingResponses--;
            fail(new SewedError({ code: "Limit", message: "RPC response queue is full" }));
          }
        };
        /**
         * One slice of a bulk-answer `Exit` — the mirror of the owner's own `assemble`. Parts
         * accumulate against the operation's declared bound, acknowledged one at a time exactly as
         * a stream's chunks already are; the final part is decoded once, as the `Exit` it always
         * is, and delivered through the same ordered response path as one that arrived whole.
         *
         * A part for a request this client no longer tracks, or whose answer is already complete,
         * is dropped unacknowledged: a caller that interrupted its request leaves the owner one part
         * in flight, and that part must not end the connection other requests share. A part for an
         * operation that declared no bound is not a packet an honest owner produced; nor is an empty
         * part, a non-final part under the owner's own `minPartBytes` floor, an assembly that grows
         * past what the bound allows, or one that does not decode to its own identity.
         */
        const receiveAnswerPart = (part: AnswerPart): void => {
          const key = part.requestId;
          const request = requests.get(key);
          if (request === undefined || request.answer === "complete") {
            return;
          }
          const bound = answerBounds.get(request.tag);
          const size = part.bytes.byteLength;
          const assembly = request.answer ?? { parts: [], bytes: 0 };
          if (
            bound === undefined ||
            size === 0 ||
            // The floor bounds how many parts an assembly holds, as it does on the owner's side.
            (!part.final && size < minPartBytes) ||
            assembly.bytes + size > bound.maxBytes + maxMessageBytes
          ) {
            fail(new SewedError({ code: "Protocol", message: "Invalid bulk answer part" }));
            return;
          }
          const reservation =
            request.reservation === undefined
              ? pendingBytes.reserve(size)
              : request.reservation.grow(size);
          if (reservation === undefined) {
            fail(
              new SewedError({
                code: "Limit",
                message: "RPC pending answer byte budget is exhausted",
              }),
            );
            return;
          }
          request.reservation = reservation;
          assembly.parts.push(part.bytes);
          assembly.bytes += size;
          if (!part.final) {
            request.answer = assembly;
            connection.send(encode({ _tag: "Ack", requestId: part.requestId }, encoding));
            return;
          }
          request.answer = "complete";
          // The joined packet is the one copy decoded; its parts are released before the decode
          // allocates, so the two are not both held through it.
          const joined = concat(assembly.parts.splice(0));
          let whole: FromServerEncoded | PartAck | AnswerPart;
          try {
            whole = decodeServer(joined, encoding, bound.maxBytes + maxMessageBytes);
          } catch {
            // The parts named this request, so an assembly that does not decode is this request's
            // failure alone, whatever the packet itself claims to be.
            refuse(key, request);
            return;
          }
          if (whole._tag !== "Exit" || whole.requestId !== key) {
            fail(new SewedError({ code: "Protocol", message: "Invalid bulk answer" }));
            return;
          }
          receiveResponse(whole);
        };
        /**
         * Fails one request whose answer arrived but did not decode, and nothing else: `Protocol`,
         * `transport/undecodable-answer`, typed through the operation's error channel. Its record
         * goes, so anything more the owner sends for it is dropped as for any finished request, and
         * the owner is told to stop, as a caller's own interruption would tell it: a stream's
         * producer or a bulk answer's next part would otherwise wait for an acknowledgment that
         * never comes. An owner that had already finished the request ignores the interruption.
         */
        const refuse = (key: string | number, request: OpenRequest) => {
          retire(key);
          request.stream?.fiber.interruptUnsafe();
          const refusal = failExit(
            key,
            "Protocol",
            "The host's answer could not be decoded",
            "transport/undecodable-answer",
          );
          if (request.fast !== undefined) {
            request.fast(refusal);
          } else {
            runSync(write(request.clientId, refusal));
          }
          try {
            connection.send(encode({ _tag: "Interrupt", requestId: key }, encoding));
          } catch (error) {
            fail(error);
          }
        };
        unsubscribe = connection.subscribe((message) => {
          try {
            const decoded = decodeServer(message, encoding);
            if ("requestId" in decoded && requests.size > 0 && !requests.has(decoded.requestId)) {
              // An owner that answers `1` as `"1"` has not answered it. That call fails here, typed,
              // in place of waiting for an answer that will never carry its id.
              const alias = aliasOf(decoded.requestId);
              const request = alias === undefined ? undefined : requests.get(alias);
              if (alias !== undefined && request !== undefined) {
                if (decoded._tag === "PartAck") {
                  fail(
                    new SewedError({
                      code: "Protocol",
                      message: "Invalid acknowledgment identity",
                    }),
                  );
                } else {
                  refuse(alias, request);
                }
                return;
              }
            }
            if (decoded._tag === "PartAck") {
              const acknowledged = partAcks.get(decoded.requestId);
              if (acknowledged !== undefined) {
                Deferred.doneUnsafe(acknowledged, Effect.void);
              }
              return;
            }
            if (decoded._tag === "AnswerPart") {
              receiveAnswerPart(decoded);
              return;
            }
            receiveResponse(decoded);
          } catch (error) {
            // A packet that parsed and names a request this client is waiting on fails that
            // request. One that did not parse, or names nothing here, cannot be attributed.
            const key =
              Undecodable.is(error) && error.requestId !== undefined ? error.requestId : undefined;
            const request = key === undefined ? undefined : requests.get(key);
            if (key === undefined || request === undefined) {
              fail(error);
            } else {
              refuse(key, request);
            }
          }
        }, fail);
        if (connectionClosed) {
          unsubscribe();
        }
        yield* Effect.addFinalizer(() =>
          Effect.suspend(() => {
            // Answering a request resumes its caller, so walk the requests held when this began.
            const unanswered = [...requests];
            for (const [key, request] of unanswered) {
              interrupt(key);
              request.fast?.({
                _tag: "Exit",
                requestId: key,
                exit: { _tag: "Failure", cause: [{ _tag: "Interrupt", fiberId: null }] },
              });
            }
            closeConnection();
            if (activeDecodes.size === 0) {
              return Effect.void;
            }
            const pending = [...activeDecodes.values()];
            activeDecodes.clear();
            return Effect.forEach(pending, Fiber.interrupt, { discard: true });
          }),
        );
        yield* Queue.take(inbox).pipe(
          Effect.flatMap((response) => {
            if (response._tag !== "Chunk" && response._tag !== "Exit") {
              if (response._tag === "Defect") {
                const unanswered = [...requests];
                for (const [key, request] of unanswered) {
                  if (request.fast !== undefined) {
                    retire(key);
                    request.fast(response);
                  }
                }
              }
              return Effect.forEach(
                new Set([...clientIds, ...recipients]),
                (id) => write(id, response),
                { discard: true },
              ).pipe(
                Effect.ensuring(
                  Effect.sync(() => {
                    pendingResponses--;
                  }),
                ),
              );
            }
            return Effect.sync(() => {
              try {
                const request = requests.get(response.requestId);
                if (request === undefined) {
                  return;
                }
                if (response._tag === "Exit" && request.stream === undefined) {
                  deliverUnaryExit(response.requestId, request, response);
                  return;
                }
                const stream = request.stream ?? startStream(response.requestId, request);
                if (!Queue.offerUnsafe(stream.queue, response)) {
                  fail(
                    new SewedError({
                      code: "Limit",
                      message: "RPC request response queue is full",
                    }),
                  );
                }
              } finally {
                pendingResponses--;
              }
            });
          }),
          Effect.forever,
          Effect.catch((error) =>
            Effect.forEach(
              new Set([...clientIds, ...recipients]),
              (id) => write(id, { _tag: "ClientProtocolError", error }),
              { discard: true },
            ),
          ),
          Effect.forkScoped,
        );
        // A request too large for one envelope leaves as slices of its own encoded packet, one in
        // flight, each answered by the owner's PartAck before the next is sent — the mirror of the
        // acknowledgment a split stream batch already waits for. A slice is sized by trying: half
        // the envelope limit, halved on a Limit, the way encodeChunks sizes a binary fragment.
        // `possiblyReceived` is called for the final slice alone, from inside the very same plain
        // callback `connection.send` itself runs in — not from this generator's own next step. A
        // `pair()` delivers synchronously, so an in-process owner may already have the whole request
        // assembled the instant `connection.send` returns; probed live, though, even a synchronous
        // `Effect.try`'s own result reaches a `yield*`-ing generator through the fiber's ordinary
        // resume path, which is not guaranteed to run before a connection loss triggered from
        // outside this fiber reaches `fail` first — only plain, uninterrupted JS in the same callback
        // is. `fail` reads two maps to answer a still-open request: `undelivered`, which claims
        // nothing has left yet, and a request's own `sent` flag. Both are updated here, inline,
        // instead of from a `.pipe(Effect.tap)` downstream of `Effect.raceFirst`, which a connection
        // lost in that same gap can reach first — answering `Closed` for a request whose bytes had
        // already, provably, left (reproduced live: a `tap.senders` probe over `pair()` showed the
        // final part on the wire before such a loss, yet the caller still read
        // `Closed`/`transport/closed-before-send` under the deferred-tap version this replaced).
        const fragment = (
          id: string | number,
          tag: string,
          wire: Uint8Array,
          possiblyReceived: () => void,
        ) =>
          Effect.gen(function* () {
            const key = id;
            const total = wire.byteLength;
            let offset = 0;
            let slice = Math.floor(maxMessageBytes / 2);
            while (offset < total) {
              const end = Math.min(offset + slice, total);
              const final = end >= total;
              const part = {
                _tag: "RequestPart",
                id,
                tag,
                bytes: wire.subarray(offset, end),
                final,
              };
              let frame: Wire;
              try {
                frame = encode(part, encoding);
              } catch (error) {
                const narrowed =
                  error instanceof SewedError && error.code === "Limit"
                    ? narrower(slice)
                    : undefined;
                if (narrowed !== undefined) {
                  slice = narrowed;
                  continue;
                }
                // Halving stops at the floor the owner enforces, so this client never sends a part
                // the owner would refuse for being too small. A part that does not fit an envelope
                // even at the floor cannot be sent at all, and saying so is better than sending one
                // that will close the connection.
                return yield* error instanceof SewedError && error.code === "Limit"
                  ? rpcError(
                      new SewedError({
                        code: "Protocol",
                        message: `A bulk part of the smallest allowed ${minPartBytes} bytes does not fit one envelope`,
                      }),
                    )
                  : rpcError(error);
              }
              // The owner's acknowledgment can arrive while `send` is still on the stack, so the
              // wait is registered before the part leaves. The finalizer covers that whole window,
              // not just the wait: an interruption between registering and awaiting would
              // otherwise leave an entry behind for a request that is no longer being sent.
              const acknowledged = final ? undefined : Deferred.makeUnsafe<void, RpcClientError>();
              yield* Effect.gen(function* () {
                if (acknowledged !== undefined) {
                  partAcks.set(key, acknowledged);
                }
                // `possiblyReceived` runs inside this same `try`, right after `connection.send`,
                // rather than as this generator's own next step: even a synchronous `Effect.try`
                // hands its result back to a `yield*` through the fiber's own resume path, which
                // (probed live) is not guaranteed to run before a synchronous connection loss
                // triggered from outside this fiber reaches `fail` — only plain, uninterrupted JS in
                // the same callback is.
                yield* Effect.try({
                  try: () => {
                    connection.send(frame);
                    if (final) {
                      possiblyReceived();
                    }
                  },
                  catch: rpcError,
                }).pipe(Effect.tapError((error) => Effect.sync(() => fail(error))));
                offset = end;
                if (acknowledged !== undefined) {
                  yield* Deferred.await(acknowledged);
                }
              }).pipe(
                Effect.ensuring(
                  Effect.sync(() => {
                    if (acknowledged !== undefined && partAcks.get(key) === acknowledged) {
                      partAcks.delete(key);
                    }
                  }),
                ),
              );
            }
          });
        const hasBounds = bounds.size !== 0;
        const binaryHeadroom = encoding === "binary" ? (connection.binaryHeadroom ?? 0) : 0;
        fastUnary = {
          send(requestId, tag, payload, headers, onResponse) {
            if (failure !== undefined) {
              return failure;
            }
            if (requests.size >= maxRequestsPerConnection || requests.has(requestId)) {
              return rpcError(
                new SewedError({
                  code: "Limit",
                  message: "RPC client has too many requests or a duplicate identity",
                }),
              );
            }
            let wire: Wire;
            try {
              wire = encode(
                { _tag: "Request", id: requestId, tag, payload, headers },
                encoding,
                maxMessageBytes,
                binaryHeadroom,
              );
            } catch (error) {
              return rpcError(error);
            }
            const entry: OpenRequest = {
              stream: undefined,
              clientId: -1,
              tag,
              fast: onResponse,
              sent: false,
              answer: undefined,
              reservation: undefined,
            };
            requests.set(requestId, entry);
            try {
              connection.send(wire);
              entry.sent = true;
              return undefined;
            } catch (error_) {
              retire(requestId);
              const error = rpcError(
                new SewedError({
                  code: "Closed",
                  message: "Connection closed before the request was sent",
                  reason: "transport/closed-before-send",
                  cause: error_,
                }),
              );
              fail(error);
              return error;
            }
          },
          cancel(requestId) {
            if (!requests.has(requestId)) {
              return;
            }
            interrupt(requestId);
            if (failure !== undefined) {
              return;
            }
            try {
              connection.send(
                encode({ _tag: "Interrupt", requestId }, encoding, maxMessageBytes, binaryHeadroom),
              );
            } catch (error) {
              fail(rpcError(error));
            }
          },
        };
        return {
          send: (id: number, message: FromClientEncoded): Effect.Effect<void, RpcClientError> => {
            recipients.add(id);
            if (failure) {
              return Effect.fail(failure);
            }
            // A declared operation's bulk field is measured exactly, before anything is sent, so
            // an oversized attachment costs the caller no wire and the owner no buffer. The rest
            // of that request keeps one envelope's allowance on top; every other packet keeps the
            // envelope limit alone.
            const bound =
              hasBounds && message._tag === "Request" ? bounds.get(message.tag) : undefined;
            const bulk =
              message._tag === "Request" && bound !== undefined
                ? bulkField(message.payload, bound.field)
                : undefined;
            if (bound !== undefined) {
              if (bulk === undefined) {
                return Effect.fail(
                  rpcError(
                    new SewedError({
                      code: "Protocol",
                      message: "A bulk field is Binary.Bytes in a Binary.protocol",
                    }),
                  ),
                );
              }
              if (bulk.byteLength > bound.maxBytes) {
                return Effect.fail(
                  rpcError(
                    new SewedError({
                      code: "Limit",
                      message: `${bound.field} exceeds the operation's bulk bound of ${bound.maxBytes} bytes`,
                    }),
                  ),
                );
              }
            }
            let wire: Wire;
            try {
              wire = encode(
                message,
                encoding,
                bound === undefined ? maxMessageBytes : bound.maxBytes + maxMessageBytes,
                bound === undefined ? binaryHeadroom : 0,
              );
            } catch (error) {
              return Effect.fail(
                bound !== undefined && error instanceof SewedError && error.code === "Limit"
                  ? besideEnvelope()
                  : rpcError(error),
              );
            }
            // Only the declared field is allowed to be bulk. Everything else in the request —
            // the other fields, the headers, the envelope — keeps the limit it would have had
            // without the declaration, so a bound on an attachment does not lift the limit on a
            // command string beside it.
            if (bulk !== undefined && sizeOf(wire) - bulk.byteLength > maxMessageBytes) {
              return Effect.fail(besideEnvelope());
            }
            // The packet a bulk request leaves as slices of, or undefined for a request sent
            // whole. Both answers are settled before the request is registered below, so the
            // refusal that follows leaves no entry and no forked fiber behind.
            //
            // A bulk operation belongs to a Binary.protocol, refused anywhere else where the slot
            // is declared, so that packet is always MessagePack bytes. Text here means a protocol
            // reached this transport without that check; saying so is better than sending a
            // packet no owner will accept.
            let sliced:
              | { readonly id: string | number; readonly tag: string; readonly packet: Uint8Array }
              | undefined;
            if (message._tag === "Request" && bound !== undefined) {
              if (typeof wire === "string") {
                return Effect.fail(
                  rpcError(
                    new SewedError({
                      code: "Protocol",
                      message: "A bulk operation needs a Binary.protocol",
                    }),
                  ),
                );
              }
              // A request that still fits one envelope is sent whole.
              if (wire.byteLength > maxMessageBytes) {
                sliced = { id: message.id, tag: message.tag, packet: wire };
              }
            }
            let requestEntry: OpenRequest | undefined;
            if (message._tag === "Request") {
              const key = message.id;
              if (requests.size >= maxRequestsPerConnection || requests.has(key)) {
                return Effect.fail(
                  rpcError(
                    new SewedError({
                      code: "Limit",
                      message: "RPC client has too many requests or a duplicate identity",
                    }),
                  ),
                );
              }
              requestEntry = {
                stream: undefined,
                clientId: id,
                tag: message.tag,
                sent: false,
                answer: undefined,
                reservation: undefined,
              };
              requests.set(key, requestEntry);
            } else if (message._tag === "Interrupt") {
              // A bulk request abandoned between parts stops where it is with no help from here:
              // RpcClient interrupts the sending fiber before it asks for this Interrupt, and
              // that interruption unwinds the part loop and releases the gate. The owner drops
              // its assembly when this Interrupt reaches it, which it does before the next
              // request's first part because the loop has already stopped.
              interrupt(message.requestId);
            }
            if (sliced !== undefined) {
              const key = sliced.id;
              const closed = Deferred.makeUnsafe<never, RpcClientError>();
              // Registered before the permit is taken, so the span a lost connection has to
              // answer for starts at the gate and not at the first part.
              undelivered.set(key, closed);
              // Handed to `fragment` and called inline for the final part alone — see its own
              // doc comment for why inline, there, is load-bearing. `fail` checks `undelivered`
              // before `sent`, so both are cleared here together: leaving `undelivered`'s own
              // removal to the `Effect.ensuring` below (which still runs, for every other way this
              // send can end) would answer `Closed` from that map regardless of `sent`.
              const possiblyReceived = () => {
                if (undelivered.get(key) === closed) {
                  undelivered.delete(key);
                }
                const entry = requests.get(key);
                if (entry !== undefined) {
                  entry.sent = true;
                }
              };
              return Semaphore.withPermits(
                gate,
                1,
              )(fragment(sliced.id, sliced.tag, sliced.packet, possiblyReceived)).pipe(
                Effect.raceFirst(Deferred.await(closed)),
                // A part that cannot be encoded fails this send after the request was registered
                // above. Without dropping that registration the entry and its forked fiber would
                // sit on the connection until it ended.
                Effect.tapError(() => Effect.sync(() => interrupt(key))),
                Effect.ensuring(
                  Effect.sync(() => {
                    if (undelivered.get(key) === closed) {
                      undelivered.delete(key);
                    }
                  }),
                ),
              );
            }
            try {
              connection.send(wire);
              if (requestEntry !== undefined) {
                requestEntry.sent = true;
              }
              return Effect.void;
            } catch (error_) {
              const error =
                message._tag === "Request"
                  ? rpcError(
                      new SewedError({
                        code: "Closed",
                        message: "Connection closed before the request was sent",
                        reason: "transport/closed-before-send",
                        cause: error_,
                      }),
                    )
                  : rpcError(error_);
              fail(error);
              return Effect.fail(error);
            }
          },
          supportsAck: true,
          supportsTransferables: false,
          codecFor: binaryWireCodecFor,
        };
      }),
    ).pipe(Effect.map((protocol) => ({ protocol, fastUnary })));
  });

export const clientProtocol = (
  connection: Connection,
  encoding: Encoding = "json",
  bounds: ReadonlyMap<string, Bound> = new Map(),
  answerBounds: ReadonlyMap<string, AnswerBound> = new Map(),
  onFailure?: () => void,
  options: { readonly maxPendingBytes?: number } = {},
) =>
  clientProtocolWithFastUnary(connection, encoding, bounds, answerBounds, onFailure, options).pipe(
    Effect.map(({ protocol }) => protocol),
  );
