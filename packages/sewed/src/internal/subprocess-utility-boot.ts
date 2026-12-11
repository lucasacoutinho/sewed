import { Cause, Context, Deferred, Effect } from "effect";
import { makeBound, type Bound } from "../Binding.ts";
import { UtilityContext, utilityIdentity, type ConnectionFactory } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import { hasDefinition, start } from "../Utility.ts";
import { OwnerContext } from "./Diagnostics.ts";
import * as Tracing from "./Tracing.ts";
import type { Connection, Wire } from "./Transport.ts";

export const SUBPROCESS_UTILITY_BOOT_SYMBOL = Symbol.for(
  "sewed/internal/subprocess-utility-boot/v1",
);

export interface UtilityInitMessage {
  readonly _tag: "Init";
  readonly url: string;
  readonly ownerId: string;
  readonly bindings: readonly { readonly key: string; readonly ownerId: string }[];
}

type FromMainMessage =
  | UtilityInitMessage
  | { readonly _tag: "Shutdown" }
  | { readonly _tag: "Connect"; readonly chan: number }
  | { readonly _tag: "Opened"; readonly reqId: number; readonly chan: number }
  | {
      readonly _tag: "Rejected";
      readonly reqId: number;
      readonly code: string;
      readonly message: string;
    }
  | { readonly _tag: "DataText"; readonly chan: number; readonly data: string }
  | { readonly _tag: "DataBin"; readonly chan: number; readonly data: string }
  | { readonly _tag: "Close"; readonly chan: number; readonly reason: string };

type ToMainMessage =
  | { readonly _tag: "Ready"; readonly processId: number }
  | { readonly _tag: "Failed"; readonly message: string }
  | { readonly _tag: "Open"; readonly reqId: number; readonly key: string }
  | { readonly _tag: "DataText"; readonly chan: number; readonly data: string }
  | { readonly _tag: "DataBin"; readonly chan: number; readonly data: string }
  | { readonly _tag: "Close"; readonly chan: number; readonly reason: string };

type UtilityBootFn = (
  preloaded?: { readonly default?: unknown },
  initialInit?: UtilityInitMessage,
) => void;

const send = (message: ToMainMessage) => {
  if (typeof process.send === "function") process.send(message);
};

interface ChannelState {
  receive?: ((message: unknown) => void) | undefined;
  onClose?: ((reason: SewedError) => void) | undefined;
  pending: Wire[];
  closed: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const unwrapDefault = (module: { readonly default?: unknown }): unknown => {
  const value = module.default;
  if (typeof value === "object" && value !== null && "default" in value && !("protocol" in value)) {
    return (value as { readonly default?: unknown }).default;
  }
  return value;
};

const getRegisteredBoot = (): UtilityBootFn | undefined => {
  const candidate = (globalThis as Record<PropertyKey, unknown>)[SUBPROCESS_UTILITY_BOOT_SYMBOL];
  return typeof candidate === "function" ? (candidate as UtilityBootFn) : undefined;
};

/**
 * Registers this module's subprocess utility bootstrapper under a well-known symbol so bundled or
 * AOT-compiled utility entries run with their own Effect runtime and `Utility.define` registry
 * without requiring `node_modules` alongside the host bundle. Completely inert until invoked.
 */
export const registerSubprocessUtilityBoot = (): void => {
  (globalThis as Record<PropertyKey, unknown>)[SUBPROCESS_UTILITY_BOOT_SYMBOL] =
    bootSubprocessUtility;
};

/**
 * Runs inside a forked/spawned utility subprocess to host a `Utility.define(...)` entry.
 */
export const bootSubprocessUtility: UtilityBootFn = (preloaded, initialInit) => {
  if (preloaded === undefined) {
    const onInitial = (raw: unknown) => {
      if (!isRecord(raw) || raw._tag !== "Init" || typeof raw.url !== "string") return;
      process.off("message", onInitial);
      const initMsg = raw as unknown as UtilityInitMessage;
      void import(initMsg.url).then(
        (loaded: { readonly default?: unknown }) => {
          const exported = unwrapDefault(loaded);
          if (!hasDefinition(exported)) {
            const registered = getRegisteredBoot();
            if (registered !== undefined && registered !== bootSubprocessUtility) {
              registered(loaded, initMsg);
              return;
            }
          }
          bootSubprocessUtility(loaded, initMsg);
        },
        (cause) => {
          send({
            _tag: "Failed",
            message: cause instanceof Error ? cause.message : String(cause),
          });
          process.exitCode = 1;
          process.disconnect?.();
        },
      );
    };
    process.on("message", onInitial);
    return;
  }

  const channels = new Map<number, ChannelState>();
  const pendingOpens = new Map<
    number,
    { readonly resolve: (chan: number) => void; readonly reject: (error: SewedError) => void }
  >();
  let nextReqId = 1;

  const makeChannelConnection = (chan: number): Connection => {
    const state: ChannelState = { pending: [], closed: false };
    channels.set(chan, state);
    return {
      send(wire) {
        if (state.closed)
          throw new SewedError({ code: "Closed", message: "Utility channel closed" });
        if (typeof wire === "string") {
          send({ _tag: "DataText", chan, data: wire });
        } else {
          send({
            _tag: "DataBin",
            chan,
            data: Buffer.from(wire.buffer, wire.byteOffset, wire.byteLength).toString("base64"),
          });
        }
      },
      subscribe(receive, onClose) {
        if (state.closed) {
          onClose(new SewedError({ code: "Closed", message: "Utility channel closed" }));
          return () => {};
        }
        state.receive = receive;
        state.onClose = onClose;
        if (state.pending.length > 0) {
          const queued = state.pending.splice(0, state.pending.length);
          for (const item of queued) receive(item);
        }
        return () => {
          state.receive = undefined;
          state.onClose = undefined;
        };
      },
      close() {
        if (state.closed) return;
        state.closed = true;
        state.pending.length = 0;
        channels.delete(chan);
        send({ _tag: "Close", chan, reason: "Utility closed channel" });
        state.onClose?.(new SewedError({ code: "Closed", message: "Utility channel closed" }));
      },
    };
  };

  Effect.runFork(
    Effect.scoped(
      Effect.gen(function* () {
        const init = yield* Deferred.make<UtilityInitMessage, SewedError>();
        if (initialInit !== undefined) Deferred.doneUnsafe(init, Effect.succeed(initialInit));
        const shutdown = yield* Deferred.make<void, SewedError>();
        let runningHost: Effect.Success<ReturnType<typeof start>> | undefined;

        const onMessage = (raw: unknown) => {
          if (!isRecord(raw) || typeof raw._tag !== "string") return;
          const message = raw as FromMainMessage;
          switch (message._tag) {
            case "Init":
              Deferred.doneUnsafe(init, Effect.succeed(message));
              return;
            case "Shutdown":
              Deferred.doneUnsafe(shutdown, Effect.void);
              return;
            case "Connect": {
              const conn = makeChannelConnection(message.chan);
              if (runningHost !== undefined) runningHost.accept(conn);
              else conn.close();
              return;
            }
            case "Opened": {
              const waiter = pendingOpens.get(message.reqId);
              if (waiter !== undefined) {
                pendingOpens.delete(message.reqId);
                waiter.resolve(message.chan);
              }
              return;
            }
            case "Rejected": {
              const waiter = pendingOpens.get(message.reqId);
              if (waiter !== undefined) {
                pendingOpens.delete(message.reqId);
                waiter.reject(
                  new SewedError({
                    code:
                      message.code === "Protocol" ||
                      message.code === "Limit" ||
                      message.code === "Native" ||
                      message.code === "Startup" ||
                      message.code === "Unknown"
                        ? message.code
                        : "Closed",
                    message: message.message,
                  }),
                );
              }
              return;
            }
            case "DataText": {
              const ch = channels.get(message.chan);
              if (ch === undefined || ch.closed) return;
              if (ch.receive !== undefined) ch.receive(message.data);
              else ch.pending.push(message.data);
              return;
            }
            case "DataBin": {
              const ch = channels.get(message.chan);
              if (ch === undefined || ch.closed) return;
              const buf = Buffer.from(message.data, "base64");
              const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
              if (ch.receive !== undefined) ch.receive(bytes);
              else ch.pending.push(bytes);
              return;
            }
            case "Close": {
              const ch = channels.get(message.chan);
              if (ch === undefined || ch.closed) return;
              ch.closed = true;
              ch.pending.length = 0;
              channels.delete(message.chan);
              ch.onClose?.(new SewedError({ code: "Closed", message: message.reason }));
              return;
            }
          }
        };

        const onDisconnect = () => {
          Deferred.doneUnsafe(shutdown, Effect.void);
        };

        process.on("message", onMessage);
        process.once("disconnect", onDisconnect);
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            process.off("message", onMessage);
            process.off("disconnect", onDisconnect);
            for (const [, ch] of channels) {
              if (ch.closed) continue;
              ch.closed = true;
              ch.pending.length = 0;
              ch.onClose?.(new SewedError({ code: "Closed", message: "Utility shutting down" }));
            }
            channels.clear();
            for (const [, waiter] of pendingOpens) {
              waiter.reject(new SewedError({ code: "Closed", message: "Utility shutting down" }));
            }
            pendingOpens.clear();
          }),
        );

        const data = yield* Deferred.await(init);
        const remoteBindings: Bound[] = data.bindings.map(({ key, ownerId }) =>
          makeBound(
            Context.Service<Context.Service.Identifier<Bound["slot"]>, ConnectionFactory>(key),
            ownerId,
            {
              connect: Effect.acquireRelease(
                Effect.tryPromise({
                  try: () =>
                    new Promise<Connection>((resolve, reject) => {
                      const reqId = nextReqId++;
                      pendingOpens.set(reqId, {
                        resolve: (chan) => resolve(makeChannelConnection(chan)),
                        reject,
                      });
                      send({ _tag: "Open", reqId, key });
                    }),
                  catch: (cause) =>
                    cause instanceof SewedError
                      ? cause
                      : new SewedError({
                          code: "Closed",
                          message: "Binding owner is unavailable",
                          cause,
                        }),
                }),
                (conn) => Effect.sync(() => conn.close()),
              ),
            },
          ),
        );

        const host = yield* start(unwrapDefault(preloaded), remoteBindings).pipe(
          Tracing.instrument,
          Effect.provideService(OwnerContext, { id: data.ownerId }),
        );
        runningHost = host;
        send({ _tag: "Ready", processId: process.pid });
        yield* Deferred.await(shutdown);
      }),
    ).pipe(
      Effect.provideService(UtilityContext, utilityIdentity(process.pid)),
      Effect.catchCause((cause) =>
        Effect.sync(() => {
          send({ _tag: "Failed", message: Cause.pretty(cause) });
          process.exitCode = 1;
        }),
      ),
      Effect.ensuring(
        Effect.sync(() => {
          process.disconnect?.();
        }),
      ),
    ),
  );
};
