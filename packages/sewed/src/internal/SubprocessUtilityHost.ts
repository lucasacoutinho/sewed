import { fork, spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Deferred, Effect, Exit, Scope } from "effect";
import type { Rpc } from "effect/rpc";
import { makeOwner, type Bound, type Complete } from "../Binding.ts";
import type { UtilityHandle } from "../DesktopHost.ts";
import { generateInstanceId } from "../InstanceId.ts";
import { scopedConnection } from "../Runtime.ts";
import { MainContext } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import type { Entry } from "../Utility.ts";
import { serveConnections } from "./BindingRelay.ts";
import { sink } from "./Diagnostics.ts";
import type { Connection, Wire } from "./Transport.ts";

type FromChildMessage =
  | { readonly _tag: "Ready"; readonly processId: number }
  | { readonly _tag: "Failed"; readonly message: string }
  | { readonly _tag: "Open"; readonly reqId: number; readonly key: string }
  | { readonly _tag: "DataText"; readonly chan: number; readonly data: string }
  | { readonly _tag: "DataBin"; readonly chan: number; readonly data: string }
  | { readonly _tag: "Close"; readonly chan: number; readonly reason: string };

interface ChannelState {
  receive?: ((message: unknown) => void) | undefined;
  onClose?: ((reason: SewedError) => void) | undefined;
  pending: Wire[];
  closed: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const INLINE_UTILITY_BOOTSTRAP = `
const fail = (message) => {
  if (typeof process.send === "function") process.send({ _tag: "Failed", message });
  process.exitCode = 1;
  if (typeof process.disconnect === "function") process.disconnect();
};
process.once("message", (msg) => {
  if (!msg || msg._tag !== "Init" || typeof msg.url !== "string") {
    fail("Invalid utility initialization message");
    return;
  }
  const start = (loaded) => {
    const boot = globalThis[Symbol.for("sewed/internal/subprocess-utility-boot/v1")];
    if (typeof boot !== "function") {
      fail("Utility entry must default-export Utility.define(...)");
      return;
    }
    boot(loaded, msg);
  };
  if (msg.url.startsWith("file:") && msg.url.endsWith(".cjs")) {
    try {
      const { fileURLToPath } = require("node:url");
      start(require(fileURLToPath(msg.url)));
    } catch (cause) {
      fail(cause instanceof Error ? cause.message : String(cause));
    }
  } else {
    import(msg.url)
      .then(start)
      .catch((cause) => fail(cause instanceof Error ? cause.message : String(cause)));
  }
});
`;

const resolveSiblingUtilityEntry = (): string | undefined => {
  try {
    const url = new URL("./subprocess-utility-entry.js", import.meta.url);
    return url.protocol === "file:" && existsSync(url) ? fileURLToPath(url) : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Portable out-of-process `Utility.spawn` implementation using `node:child_process.fork` + IPC.
 * Runs identically under Bun (Electrobun) and Node without Electron's `utilityProcess`.
 */
export const spawnSubprocess = <
  Rpcs extends Rpc.Any,
  Keys extends string,
  const B extends readonly Bound<Keys>[] = [],
>(
  entry: Entry<Rpcs, Keys> & Complete<Keys, B>,
  options?: { readonly bindings: B },
): Effect.Effect<UtilityHandle<Rpcs>, SewedError, MainContext | Scope.Scope> =>
  Effect.gen(function* () {
    yield* MainContext;
    if (entry.url.protocol !== "file:")
      return yield* new SewedError({
        code: "Startup",
        message: "Utility entries must use a file URL",
      });
    const scope = yield* Scope.fork(yield* Effect.scope);
    return yield* Effect.gen(function* () {
      const surrounding = yield* Effect.context<never>();
      const dependencyScope = yield* Scope.fork(scope);
      const bindings: Bound[] = [...(options?.bindings ?? [])];
      const openDependency = yield* serveConnections(bindings).pipe(Scope.provide(dependencyScope));
      const id = yield* generateInstanceId();
      const diagnostics = yield* sink;
      let closeReason: "scope-closed" | "shutdown" | "terminated" | "exited" | "startup-failed" =
        "startup-failed";
      const exited = yield* Deferred.make<number>();
      const ready = yield* Deferred.make<number, SewedError>();
      let dead = false;
      let nextChan = 1;
      const channels = new Map<number, ChannelState>();

      const entryPath = resolveSiblingUtilityEntry();
      let child: ChildProcess;

      const sendToChild = (message: Record<string, unknown>) => {
        if (dead || !child.connected) return false;
        try {
          child.send(message);
          return true;
        } catch {
          return false;
        }
      };

      const makeChannel = (chan: number): Connection => {
        const state: ChannelState = { pending: [], closed: false };
        channels.set(chan, state);
        return {
          send(wire) {
            if (state.closed || dead)
              throw new SewedError({ code: "Closed", message: "Utility connection closed" });
            const ok =
              typeof wire === "string"
                ? sendToChild({ _tag: "DataText", chan, data: wire })
                : sendToChild({
                    _tag: "DataBin",
                    chan,
                    data: Buffer.from(wire.buffer, wire.byteOffset, wire.byteLength).toString(
                      "base64",
                    ),
                  });
            if (!ok) throw new SewedError({ code: "Closed", message: "Utility process closed" });
          },
          subscribe(receive, onClose) {
            if (state.closed || dead) {
              onClose(new SewedError({ code: "Closed", message: "Utility connection closed" }));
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
            sendToChild({ _tag: "Close", chan, reason: "Main closed connection" });
            state.onClose?.(
              new SewedError({ code: "Closed", message: "Utility connection closed" }),
            );
          },
        };
      };

      const onMessage = (raw: unknown) => {
        if (!isRecord(raw) || typeof raw._tag !== "string") return;
        const message = raw as FromChildMessage;
        switch (message._tag) {
          case "Ready":
            closeReason = "exited";
            Deferred.doneUnsafe(ready, Effect.succeed(message.processId));
            return;
          case "Failed":
            Deferred.doneUnsafe(
              ready,
              Effect.fail(
                new SewedError({
                  code: "Startup",
                  message: "Utility initialization failed",
                  cause: message.message,
                }),
              ),
            );
            return;
          case "Open": {
            const chan = nextChan++;
            const conn = makeChannel(chan);
            const rejected = openDependency(message.key, conn);
            if (rejected !== undefined) {
              conn.close();
              sendToChild({
                _tag: "Rejected",
                reqId: message.reqId,
                code: rejected.code,
                message: rejected.message,
              });
            } else {
              sendToChild({ _tag: "Opened", reqId: message.reqId, chan });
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

      child = yield* Effect.acquireRelease(
        Effect.try({
          try: () => {
            const env = { ...process.env, BUN_BE_BUN: "1" };
            return entryPath !== undefined
              ? fork(entryPath, [], { stdio: ["ignore", "inherit", "inherit", "ipc"], env })
              : spawn(process.execPath, ["-e", INLINE_UTILITY_BOOTSTRAP], {
                  stdio: ["ignore", "inherit", "inherit", "ipc"],
                  env,
                });
          },
          catch: (cause) =>
            new SewedError({ code: "Startup", message: "Could not start utility process", cause }),
        }),
        (proc) =>
          Effect.sync(() => {
            if (closeReason === "exited") closeReason = "scope-closed";
            if (!dead && proc.connected) {
              try {
                proc.send({ _tag: "Shutdown" });
              } catch {
                // Already closing.
              }
            }
          }).pipe(
            Effect.andThen(Deferred.await(exited)),
            Effect.timeoutOrElse({
              duration: "2 seconds",
              orElse: () =>
                Effect.sync(() => {
                  if (!dead) proc.kill("SIGKILL");
                }),
            }),
            Effect.asVoid,
            Effect.ensuring(
              Effect.sync(() => {
                proc.off("message", onMessage);
              }),
            ),
          ),
      );

      child.on("message", onMessage);
      child.on("error", (cause) => {
        Deferred.doneUnsafe(
          ready,
          Effect.fail(
            new SewedError({ code: "Startup", message: "Utility process failed", cause }),
          ),
        );
      });
      child.once("exit", (code) => {
        dead = true;
        const exitCode = code ?? 1;
        diagnostics?.emit({ _tag: "OwnerClosed", ownerId: id, reason: closeReason });
        for (const [, ch] of channels) {
          if (ch.closed) continue;
          ch.closed = true;
          ch.pending.length = 0;
          ch.onClose?.(
            new SewedError({ code: "Closed", message: `Utility exited with code ${exitCode}` }),
          );
        }
        channels.clear();
        Deferred.doneUnsafe(exited, Effect.succeed(exitCode));
        Deferred.doneUnsafe(
          ready,
          Effect.fail(
            new SewedError({ code: "Closed", message: `Utility exited with code ${exitCode}` }),
          ),
        );
        Effect.runForkWith(surrounding)(Scope.close(scope, Exit.void));
      });

      sendToChild({
        _tag: "Init",
        url: entry.url.href,
        ownerId: id,
        bindings: bindings.map(({ slot, ownerId }) => ({ key: slot.key, ownerId })),
      });

      const processId = yield* Deferred.await(ready).pipe(
        Effect.timeoutOrElse({
          duration: "10 seconds",
          orElse: () =>
            Effect.fail(
              new SewedError({ code: "Startup", message: "Utility initialization timed out" }),
            ),
        }),
      );

      return makeOwner(
        id,
        entry.protocol,
        {
          connect: scopedConnection(() => {
            if (dead)
              throw new SewedError({ code: "Closed", message: "Utility process has exited" });
            const chan = nextChan++;
            const conn = makeChannel(chan);
            if (!sendToChild({ _tag: "Connect", chan })) {
              conn.close();
              throw new SewedError({ code: "Closed", message: "Utility process has exited" });
            }
            return conn;
          }),
        },
        {
          processId,
          shutdown: Effect.andThen(
            MainContext,
            Effect.sync(() => {
              if (closeReason === "exited") closeReason = "shutdown";
              sendToChild({ _tag: "Shutdown" });
            }),
          ),
          terminate: Effect.andThen(
            MainContext,
            Effect.sync(() => {
              if (closeReason === "exited") closeReason = "terminated";
              if (!dead) child.kill("SIGKILL");
            }),
          ),
          awaitExit: Effect.andThen(MainContext, Deferred.await(exited)),
        },
      );
    }).pipe(Effect.onError(() => Scope.close(scope, Exit.void)));
  });
