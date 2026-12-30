import { randomUUID } from "node:crypto";
import { Cause, Effect, Exit, Fiber, Schema, Scope } from "effect";
import { factoryOf } from "../Binding.ts";
import type { Bound } from "../Binding.ts";
import type { SessionBridgeOptions } from "../DesktopBridge.ts";
import { Observation } from "../Diagnostics.ts";
import type { Event } from "../Diagnostics.ts";
import type { ConnectionFactory } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import { isBytes } from "./Bytes.ts";
import { decodeClient, relayable } from "./Transport.ts";
import type { Connection } from "./Transport.ts";
import type { Sink } from "./Diagnostics.ts";

interface Target {
  url: string;
  readonly bindings: ReadonlyArray<Bound>;
}

type State =
  | { readonly _tag: "Unbound" }
  | { readonly _tag: "Bound"; readonly target: Target }
  | Session
  | { readonly _tag: "Closed" };

interface Session {
  readonly _tag: "Active";
  readonly target: Target;
  readonly id: string;
  readonly runtimeId: string;
  readonly scope: Scope.Closeable;
  readonly connections: Map<string, Scope.Closeable>;
  readonly bindings: ReadonlyArray<string>;
}

type Reason = Extract<Event, { _tag: "BindingClosed" }>["reason"];
// A native port can transfer only after acquisition succeeds and the session is still current.
type Transfer = (session: string, id: string) => void;
export type Connect = (
  factory: ConnectionFactory,
  closeConnection: (reason?: string) => void,
  isCurrent: () => boolean,
) => Effect.Effect<Transfer | void, SewedError, Scope.Scope>;

const forwardable = relayable(decodeClient);

// The owner answers decode failures attributable to a request. Reject other malformed packets.
export const relayPacket = (
  transport: Connection,
  closeConnection: (reason: string) => void,
  message: unknown,
) => {
  try {
    if (typeof message !== "string" && !isBytes(message)) {
      return closeConnection("Invalid binding packet");
    }
    forwardable(message);
    transport.send(message);
  } catch {
    closeConnection("Invalid binding packet");
  }
};

const observations = Schema.decodeUnknownSync(
  Schema.Struct({
    events: Schema.Array(Observation).check(Schema.isMaxLength(64)),
    dropped: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER })),
  }),
);
const utf8 = new TextEncoder();

const sameDocument = (url: string): string => {
  const value = new URL(url);
  value.hash = "";
  return value.href;
};

export const rendererSession = (
  options: SessionBridgeOptions,
  parent: Scope.Scope,
  diagnostics: Sink["Service"] | undefined,
) => {
  let state: State = { _tag: "Unbound" };
  const current = (token: unknown) =>
    state._tag === "Active" && state.id === token ? state : undefined;

  const closeEntry = (
    active: Session,
    id: string,
    reason = "Binding connection closed",
    notify = true,
  ) => {
    const scope = active.connections.get(id);
    if (!scope) {
      return;
    }
    active.connections.delete(id);
    if (notify) {
      try {
        options.onPacket?.({ connection: id, error: reason });
      } catch {
        // A disconnected renderer still needs its connection scope released.
      }
    }
    Effect.runFork(Scope.close(scope, Exit.void));
  };

  const replace = (next: State, reason: Reason) => {
    const previous = state;
    if (previous._tag === "Closed") {
      return;
    }
    // Invalidate the token before any teardown callback can re-enter the bridge.
    state = next;
    if (previous._tag !== "Active") {
      return;
    }
    for (const id of previous.connections.keys()) {
      closeEntry(previous, id, undefined, next._tag !== "Closed");
    }
    for (const bindingId of previous.bindings) {
      diagnostics?.emit({ _tag: "BindingClosed", bindingId, reason });
    }
    diagnostics?.emit({ _tag: "RuntimeClosed", runtimeId: previous.runtimeId });
    Effect.runFork(Scope.close(previous.scope, Exit.void));
  };
  const dispose = (reason: Reason) => {
    if (state._tag === "Active") {
      replace({ _tag: "Bound", target: state.target }, reason);
    }
  };
  Effect.runSync(
    Scope.addFinalizer(
      parent,
      Effect.sync(() => replace({ _tag: "Closed" }, "scope-closed")),
    ),
  );

  return {
    configure: (url: URL, bindings: ReadonlyArray<Bound>) => {
      replace({ _tag: "Bound", target: { url: url.href, bindings } }, "replaced");
    },
    hello(pageUrl: string) {
      if (state._tag !== "Bound" && state._tag !== "Active") {
        throw new SewedError({ code: "Protocol", message: "Unbound renderer document" });
      }
      const { target } = state;
      let matches: boolean;
      try {
        matches = sameDocument(pageUrl) === sameDocument(target.url);
      } catch {
        matches = false;
      }
      if (!matches) {
        throw new SewedError({ code: "Protocol", message: "Unbound renderer document" });
      }
      dispose("replaced");
      if (state._tag !== "Bound" || state.target !== target) {
        throw new SewedError({ code: "Closed", message: "Renderer changed during handshake" });
      }
      const scope = Scope.forkUnsafe(parent);
      const id = randomUUID();
      const runtimeId = `renderer:${options.surfaceId}/${id}`;
      state = {
        _tag: "Active",
        target,
        id,
        runtimeId,
        scope,
        connections: new Map(),
        bindings: target.bindings.map((binding) => `${id}/${binding.slot.key}`),
      };
      for (const binding of target.bindings) {
        diagnostics?.emit({
          _tag: "BindingOpened",
          bindingId: `${id}/${binding.slot.key}`,
          slot: binding.slot.key,
          ownerId: binding.ownerId,
          runtime: "renderer",
          threadId: 0,
          runtimeId,
        });
      }
      return {
        session: id,
        runtimeId,
        tracing: diagnostics?.tracing ?? false,
        bindings: target.bindings.map(({ slot, ownerId }) => ({ key: slot.key, ownerId })),
      };
    },
    open(token: unknown, key: unknown, id: unknown, connect: Connect) {
      const active = current(token);
      const binding = active?.target.bindings.find((candidate) => candidate.slot.key === key);
      if (
        !active ||
        !binding ||
        active.connections.size >= 128 ||
        typeof id !== "string" ||
        !/^[a-f0-9-]{36}$/.test(id) ||
        active.connections.has(id)
      ) {
        throw new SewedError({ code: "Protocol", message: "Invalid binding connection" });
      }
      const scope = Scope.forkUnsafe(active.scope);
      const resources = Scope.makeUnsafe();
      // Resource finalizers run after the acquisition fiber registered below has finished.
      Effect.runSync(Scope.addFinalizerExit(scope, (exit) => Scope.close(resources, exit)));
      active.connections.set(id, scope);
      const closeConnection = (reason?: string) => {
        if (active.connections.get(id) === scope) {
          closeEntry(active, id, reason);
        }
      };
      return Effect.runPromise(
        Effect.gen(function* () {
          const transfer = yield* connect(
            factoryOf(binding),
            closeConnection,
            () => state === active,
          );
          if (state !== active || active.connections.get(id) !== scope) {
            return yield* new SewedError({
              code: "Closed",
              message: "Renderer navigated while connecting",
            });
          }
          transfer?.(active.id, id);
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
    observe(token: unknown, batch: unknown, processId: number | (() => number) = process.pid) {
      if (state._tag === "Closed") {
        return;
      }
      const active = current(token);
      if (
        !active ||
        !diagnostics?.tracing ||
        typeof batch !== "string" ||
        batch.length > 256 * 1024 ||
        utf8.encode(batch).byteLength > 256 * 1024
      ) {
        throw new SewedError({ code: "Protocol", message: "Invalid renderer observations" });
      }
      const decoded = observations(JSON.parse(batch));
      for (const observation of decoded.events) {
        diagnostics.emit({
          ...observation,
          runtime: "renderer",
          runtimeId: active.runtimeId,
          threadId: 0,
          processId: typeof processId === "number" ? processId : processId(),
        });
      }
      if (decoded.dropped > 0) {
        diagnostics.emit({
          _tag: "EventsDropped",
          ownerId: active.runtimeId,
          count: decoded.dropped,
        });
      }
    },
    closeConnection(token: unknown, id: unknown, reason?: string) {
      const active = current(token);
      if (active && typeof id === "string") {
        closeEntry(active, id, reason);
      }
    },
    disconnect(token: unknown) {
      if (current(token)) {
        dispose("renderer-disconnected");
      }
    },
    navigated(inPlace: boolean, url?: string) {
      if (!inPlace) {
        dispose("navigation");
      } else if (url !== undefined && (state._tag === "Bound" || state._tag === "Active")) {
        state.target.url = url;
      }
    },
    dispose,
  };
};
