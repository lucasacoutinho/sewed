import { randomUUID } from "node:crypto";
import { Cause, Effect, Exit, Fiber, Layer, Schema, Scope } from "effect";
import { factoryOf, type Bound } from "./Binding.ts";
import * as CloseGate from "./internal/CloseGate.ts";
import * as DecisionRegistry from "./internal/DecisionRegistry.ts";
import {
  ElectrobunContext,
  MainContext,
  electrobunIdentity,
  mainIdentity,
} from "./RuntimeContext.ts";
import { isBytes } from "./internal/Bytes.ts";
import { decodeClient, relayable, type Connection } from "./internal/Transport.ts";
import { SewedError } from "./SewedError.ts";
import type { Event } from "./Diagnostics.ts";
import { Observation } from "./Diagnostics.ts";
import { sink, type Sink } from "./internal/Diagnostics.ts";
import type { Hello, Packet } from "./internal/Bridge.ts";

export type { Connection, Wire } from "./internal/Transport.ts";
export type {
  Bridge,
  BridgeConnection,
  ConnectionBridge,
  Hello,
  Packet,
  PortBridge,
} from "./internal/Bridge.ts";
export { maxMessageBytes } from "./internal/Transport.ts";
export { spawnSubprocess } from "./internal/SubprocessUtilityHost.ts";
export { CloseGate, DecisionRegistry };

/** Nominal `MainContext` layer provided by desktop host entrypoints. */
export const mainLayer: Layer.Layer<MainContext> = Layer.succeed(MainContext, mainIdentity);

/** Nominal `ElectrobunContext` layer provided by `@sewed/electrobun`. */
export const electrobunLayer: Layer.Layer<ElectrobunContext> = Layer.succeed(
  ElectrobunContext,
  electrobunIdentity,
);

const forwardable = relayable(decodeClient);

interface OpenConnection {
  readonly scope: Scope.Closeable;
}
interface Session {
  readonly id: string;
  readonly runtimeId: string;
  readonly scope: Scope.Closeable;
  readonly connections: Map<string, OpenConnection>;
  readonly bindings: readonly string[];
}

const observations = Schema.decodeUnknownSync(
  Schema.Struct({
    events: Schema.Array(Observation).check(Schema.isMaxLength(64)),
    dropped: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER })),
  }),
);
const utf8 = new TextEncoder();

export interface SessionBridgeOptions {
  readonly surfaceId: string | number;
  readonly onPacket?: (packet: typeof Packet.Type) => void;
}

/**
 * Runtime-agnostic host bridge for connection-oriented desktop runtimes (Electrobun, memory test
 * hosts, or custom webview adapters). Enforces the exact same bound-URL handshake, connection
 * limits, relay validation, diagnostics forwarding, and navigation teardown invariants as
 * Electron's `MainBridge`.
 */
export interface SessionBridge {
  readonly configure: (url: URL, bindings: readonly Bound[]) => void;
  readonly hello: (pageUrl: string) => typeof Hello.Type;
  readonly open: (token: unknown, key: unknown, id: unknown, peer: Connection) => Promise<string>;
  readonly observe: (token: unknown, batch: unknown, processId?: number) => void;
  readonly closeConnection: (token: unknown, id: unknown, reason?: string) => void;
  readonly disconnect: (token: unknown) => void;
  readonly navigated: (inPlace: boolean, url?: string) => void;
  readonly dispose: (reason: Extract<Event, { _tag: "BindingClosed" }>["reason"]) => void;
}

const sameDocument = (url: string): string => {
  const value = new URL(url);
  value.hash = "";
  return value.href;
};

/** Creates a scoped host session bridge attached to the caller's Effect scope. */
export const make = (
  options: SessionBridgeOptions,
): Effect.Effect<SessionBridge, never, Scope.Scope> =>
  Effect.gen(function* () {
    const parent = yield* Effect.scope;
    const diagnostics: Sink["Service"] | undefined = yield* sink;
    return create(options, parent, diagnostics);
  });

const create = (
  options: SessionBridgeOptions,
  parent: Scope.Scope,
  diagnostics: Sink["Service"] | undefined,
): SessionBridge => {
  let target: { url: string; bindings: readonly Bound[] } | undefined;
  let session: Session | undefined;
  let closed = false;

  const closeEntry = (current: Session, id: string, reason = "Binding connection closed") => {
    const connection = current.connections.get(id);
    if (!connection) return;
    current.connections.delete(id);
    if (session === current && !closed) {
      try {
        options.onPacket?.({ connection: id, error: reason });
      } catch {
        // A disconnected renderer still needs its connection scope released.
      }
    }
    Effect.runFork(Scope.close(connection.scope, Exit.void));
  };

  const dispose = (reason: Extract<Event, { _tag: "BindingClosed" }>["reason"]) => {
    const previous = session;
    if (previous) {
      for (const id of previous.connections.keys()) closeEntry(previous, id);
      for (const bindingId of previous.bindings)
        diagnostics?.emit({ _tag: "BindingClosed", bindingId, reason });
      diagnostics?.emit({ _tag: "RuntimeClosed", runtimeId: previous.runtimeId });
      Effect.runFork(Scope.close(previous.scope, Exit.void));
    }
    session = undefined;
  };

  const current = (token: unknown): Session | undefined =>
    !closed && typeof token === "string" && session?.id === token ? session : undefined;

  Effect.runSync(
    Scope.addFinalizer(
      parent,
      Effect.sync(() => {
        closed = true;
        dispose("scope-closed");
      }),
    ),
  );

  return {
    configure(url, bindings) {
      dispose("replaced");
      target = { url: url.href, bindings };
    },
    hello(pageUrl) {
      if (closed || !target)
        throw new SewedError({ code: "Protocol", message: "Unbound renderer document" });
      let matches = false;
      try {
        matches = sameDocument(pageUrl) === sameDocument(target.url);
      } catch {
        matches = false;
      }
      if (!matches)
        throw new SewedError({ code: "Protocol", message: "Unbound renderer document" });
      dispose("replaced");
      const scope = Scope.forkUnsafe(parent);
      const id = randomUUID();
      const runtimeId = `renderer:${options.surfaceId}/${id}`;
      session = {
        id,
        runtimeId,
        scope,
        connections: new Map(),
        bindings: target.bindings.map((binding) => `${id}/${binding.slot.key}`),
      };
      for (const binding of target.bindings)
        diagnostics?.emit({
          _tag: "BindingOpened",
          bindingId: `${id}/${binding.slot.key}`,
          slot: binding.slot.key,
          ownerId: binding.ownerId,
          runtime: "renderer",
          threadId: 0,
          runtimeId,
        });
      return {
        session: session.id,
        runtimeId: session.runtimeId,
        tracing: diagnostics?.tracing ?? false,
        bindings: target.bindings.map(({ slot, ownerId }) => ({ key: slot.key, ownerId })),
      };
    },
    open(token, key, id, peer) {
      const active = current(token);
      const binding = target?.bindings.find((candidate) => candidate.slot.key === key);
      if (
        !active ||
        !binding ||
        active.connections.size >= 128 ||
        typeof id !== "string" ||
        !/^[a-f0-9-]{36}$/.test(id) ||
        active.connections.has(id)
      ) {
        peer.close();
        return Promise.reject(
          new SewedError({ code: "Protocol", message: "Invalid binding connection" }),
        );
      }
      const scope = Scope.forkUnsafe(active.scope);
      const resources = Scope.makeUnsafe();
      Effect.runSync(Scope.addFinalizerExit(scope, (exit) => Scope.close(resources, exit)));
      const connection = { scope };
      active.connections.set(id, connection);
      const closeConnection = (reason?: string) => {
        if (active.connections.get(id) === connection) closeEntry(active, id, reason);
      };
      return Effect.runPromise(
        Effect.gen(function* () {
          const factory = factoryOf(binding);
          yield* Effect.addFinalizer(() => Effect.sync(() => peer.close()));
          if (factory.attach !== undefined) {
            const attached: Connection = {
              send: peer.send,
              close: () => closeConnection(),
              subscribe: (receive, onClose) =>
                peer.subscribe(receive, (reason) => {
                  onClose(reason);
                  closeConnection(reason.message);
                }),
              ...(peer.binaryHeadroom === undefined ? {} : { binaryHeadroom: peer.binaryHeadroom }),
            };
            yield* factory.attach(attached);
          } else {
            const transport = yield* factory.connect;
            const unsubscribePeer = peer.subscribe(
              (message) => {
                try {
                  if (typeof message !== "string" && !isBytes(message))
                    throw new SewedError({ code: "Protocol", message: "Invalid RPC packet" });
                  forwardable(message);
                  transport.send(message);
                } catch {
                  closeConnection("Invalid binding packet");
                }
              },
              (reason) => {
                closeConnection(reason.message);
              },
            );
            yield* Effect.addFinalizer(() => Effect.sync(unsubscribePeer));
            const unsubscribeOwner = transport.subscribe(
              (message) => {
                if (session === active && !closed) {
                  try {
                    if (typeof message === "string" || isBytes(message)) peer.send(message);
                  } catch {
                    closeConnection("Renderer connection closed");
                  }
                }
              },
              (reason) => {
                closeConnection(reason.message);
              },
            );
            yield* Effect.addFinalizer(() => Effect.sync(unsubscribeOwner));
          }
          if (session !== active || active.connections.get(id) !== connection)
            return yield* new SewedError({
              code: "Closed",
              message: "Renderer navigated while connecting",
            });
          return id;
        }).pipe(
          Scope.provide(resources),
          Effect.onExit((exit) =>
            Exit.isFailure(exit) ? Scope.close(resources, exit) : Effect.void,
          ),
          Effect.forkIn(scope),
          Effect.flatMap(Fiber.join),
          Effect.catchCauseIf(Cause.hasInterruptsOnly, () =>
            Effect.fail(
              new SewedError({
                code: "Closed",
                message: "Binding connection closed while connecting",
              }),
            ),
          ),
          Effect.onError(() =>
            Effect.sync(() => {
              closeConnection();
            }).pipe(Effect.andThen(Scope.close(scope, Exit.void))),
          ),
        ),
      );
    },
    observe(token, batch, processId = process.pid) {
      if (closed) return;
      const active = current(token);
      if (
        !active ||
        !diagnostics?.tracing ||
        typeof batch !== "string" ||
        batch.length > 256 * 1024 ||
        utf8.encode(batch).byteLength > 256 * 1024
      )
        throw new SewedError({ code: "Protocol", message: "Invalid renderer observations" });
      const decoded = observations(JSON.parse(batch));
      for (const observation of decoded.events)
        diagnostics.emit({
          ...observation,
          runtime: "renderer",
          runtimeId: active.runtimeId,
          threadId: 0,
          processId,
        });
      if (decoded.dropped > 0)
        diagnostics.emit({
          _tag: "EventsDropped",
          ownerId: active.runtimeId,
          count: decoded.dropped,
        });
    },
    closeConnection(token, id, reason) {
      const active = current(token);
      if (active && typeof id === "string") closeEntry(active, id, reason);
    },
    disconnect(token) {
      if (current(token)) dispose("renderer-disconnected");
    },
    navigated(inPlace, url) {
      if (inPlace) {
        if (url !== undefined && target !== undefined) target = { ...target, url };
      } else {
        dispose("navigation");
      }
    },
    dispose,
  };
};
