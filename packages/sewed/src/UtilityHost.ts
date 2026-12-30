import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { MessageChannelMain, utilityProcess } from "electron";
import { Effect, Exit, Match, Schema, Scope } from "effect";
import type { Rpc } from "effect/rpc";
import { makeOwner } from "./Binding.ts";
import type { Bound, Complete, Owner } from "./Binding.ts";
import { MainContext } from "./RuntimeContext.ts";
import { SewedError } from "./SewedError.ts";
import type { Entry } from "./Utility.ts";
import { ownerLifecycle } from "./internal/OwnerLifecycle.ts";
import { serveConnections } from "./internal/BindingRelay.ts";
import { connectElectronPort, electronPort } from "./internal/ElectronPort.ts";
import type { ToUtility } from "./internal/UtilityBindings.ts";
import { FromUtility } from "./internal/UtilityBindings.ts";
import type { Connection } from "./internal/Transport.ts";

export { entry } from "./Utility.ts";
export type { Definition, Entry } from "./Utility.ts";

export interface Handle<Rpcs extends Rpc.Any> extends Owner<Rpcs> {
  readonly processId: number;
  readonly shutdown: Effect.Effect<void, SewedError, MainContext>;
  readonly terminate: Effect.Effect<void, SewedError, MainContext>;
  readonly awaitExit: Effect.Effect<number, never, MainContext>;
}

type OpenMessage = Extract<typeof FromUtility.Type, { readonly _tag: "Open" }>;
type CancelMessage = Extract<typeof FromUtility.Type, { readonly _tag: "Cancel" }>;
type UtilityProcess = ReturnType<typeof utilityProcess.fork>;

const bounded = (message: string) => message.slice(0, 256);

const startup = (message: string, cause?: unknown) =>
  new SewedError({ code: "Startup", message, ...(cause === undefined ? null : { cause }) });

const closed = (message: string) => new SewedError({ code: "Closed", message });

const native = (message: string, cause: unknown) =>
  new SewedError({ code: "Native", message, cause });

const resolveUtilityLauncher = (): {
  readonly scriptPath: string;
  readonly cleanup?: () => void;
} => {
  try {
    const sibling = fileURLToPath(new URL("./internal/utility-entry.js", import.meta.url));
    if (existsSync(sibling)) {
      return { scriptPath: sibling };
    }
  } catch {
    // Bundled or virtual import.meta.url; fall through to inline bootstrapper.
  }
  const dir = mkdtempSync(join(tmpdir(), "sewed-utility-"));
  const scriptPath = join(dir, "boot.mjs");
  const bootScript = `const parent = process.parentPort;
if (!parent) process.exit(1);
let loading = false;
const initialize = async (event) => {
  try {
    const data = event && typeof event === "object" ? event.data : undefined;
    if (event?.ports?.length) {
      for (const port of event.ports) port.close();
      throw new Error("Utility control message must not transfer ports");
    }
    if (data?._tag === "Shutdown") process.exit(0);
    if (loading || !data || data._tag !== "Initialize" || typeof data.url !== "string" || !data.url.startsWith("file:")) {
      throw new Error("Invalid utility Initialize message");
    }
    loading = true;
    const mod = await import(data.url);
    parent.off("message", initialize);
    const boot = globalThis[Symbol.for("sewed/internal/utility-boot/v1")];
    if (typeof boot !== "function") {
      throw new Error("Utility module did not call Utility.define from @sewed/core/utility");
    }
    boot(mod, data);
  } catch (err) {
    try {
      parent.postMessage({ _tag: "Failed", message: String(err instanceof Error ? err.message : err).slice(0, 256) });
    } finally {
      process.exit(1);
    }
  }
};
parent.on("message", initialize);
`;
  writeFileSync(scriptPath, bootScript);
  return {
    scriptPath,
    cleanup: () => {
      rmSync(dir, { recursive: true, force: true });
    },
  };
};

export const spawn = <
  Rpcs extends Rpc.Any,
  Keys extends string,
  const B extends ReadonlyArray<Bound<Keys>> = [],
>(
  entry: Entry<Rpcs, Keys> & Complete<Keys, B>,
  options?: { readonly bindings: B },
): Effect.Effect<Handle<Rpcs>, SewedError, MainContext | Scope.Scope> =>
  Effect.gen(function* () {
    yield* MainContext;
    if (entry.url.protocol !== "file:") {
      return yield* startup("Utility entries must use a file URL");
    }
    const scope = yield* Scope.fork(yield* Effect.scope);
    return yield* Effect.gen(function* () {
      const dependencyScope = yield* Scope.fork(scope);
      const bindings: Array<Bound> = [...(options?.bindings ?? [])];
      const open = yield* serveConnections(bindings).pipe(Scope.provide(dependencyScope));
      const owner = yield* ownerLifecycle("Utility", scope);
      const { id, diagnostics } = owner;
      const pending = new Map<string, { readonly close: () => void; closed: boolean }>();
      let utility: UtilityProcess;

      const closePending = (requestId: string) => {
        const request = pending.get(requestId);
        if (!request) {
          return false;
        }
        request.close();
        return true;
      };
      const post = (
        message: typeof ToUtility.Type,
        transfer?: ReadonlyArray<Electron.MessagePortMain>,
      ) => {
        if (owner.exited) {
          return closed("Utility process has exited");
        }
        try {
          if (transfer === undefined) {
            utility.postMessage(message);
          } else {
            utility.postMessage(message, [...transfer]);
          }
          return undefined;
        } catch (error) {
          return native("Could not post utility control message", error);
        }
      };
      const reject = (requestId: string, reason: SewedError) => {
        const error = post({
          _tag: "Rejected",
          requestId: bounded(requestId),
          code: reason.code,
          message: bounded(reason.message),
        });
        if (error) {
          owner.fail(error);
          owner.closeScope();
        }
      };
      const openDependency = (message: OpenMessage) => {
        if (owner.exited) {
          reject(message.requestId, closed("Utility process has exited"));
          return;
        }
        if (pending.has(message.requestId)) {
          reject(
            message.requestId,
            new SewedError({ code: "Protocol", message: "Duplicate utility request" }),
          );
          return;
        }
        if (pending.size >= 128) {
          reject(
            message.requestId,
            new SewedError({ code: "Limit", message: "Binding connection limit reached" }),
          );
          return;
        }
        const channel = new MessageChannelMain();
        const source = electronPort(channel.port1);
        const request: { readonly close: () => void; closed: boolean } = {
          closed: false,
          close: () => {
            if (request.closed) {
              return;
            }
            request.closed = true;
            pending.delete(message.requestId);
            source.close();
          },
        };
        const connection: Connection = {
          send: source.send,
          subscribe: source.subscribe,
          close: () => {
            request.close();
          },
        };
        pending.set(message.requestId, request);
        const rejected = open(message.key, connection);
        if (rejected !== undefined || request.closed) {
          channel.port2.close();
          reject(
            message.requestId,
            rejected ?? closed("Binding connection closed before it was opened"),
          );
          return;
        }
        const error = post({ _tag: "Opened", requestId: message.requestId }, [channel.port2]);
        if (error) {
          connection.close();
          channel.port2.close();
          owner.fail(error);
          owner.closeScope();
        }
      };
      const receive = (value: unknown) => {
        try {
          const message = Schema.decodeUnknownSync(FromUtility)(value);
          Match.value(message).pipe(
            Match.tag("Ready", (message) => {
              if (
                message.processId <= 0 ||
                (utility.pid !== undefined && message.processId !== utility.pid)
              ) {
                throw new SewedError({
                  code: "Protocol",
                  message: "Utility Ready PID did not match the native process",
                });
              }
              owner.started(message.processId);
            }),
            Match.tag("Open", openDependency),
            Match.tag("Cancel", (message: CancelMessage) => {
              closePending(message.requestId);
            }),
            Match.tag("Diagnostics", (message) => {
              for (const event of message.events) {
                diagnostics?.emit(event);
              }
              if (message.dropped > 0) {
                diagnostics?.emit({ _tag: "EventsDropped", ownerId: id, count: message.dropped });
              }
              if (!owner.exited) {
                const error = post({ _tag: "DiagnosticsAck" });
                if (error) {
                  owner.closeScope();
                }
              }
            }),
            Match.tag("Failed", (failure) => {
              owner.fail(
                startup("Utility initialization failed", failure.message),
                "runtime-failure",
              );
            }),
            Match.exhaustive,
          );
        } catch (error) {
          owner.fail(
            new SewedError({
              code: "Protocol",
              message: "Invalid utility control message",
              cause: error,
            }),
            "protocol-error",
          );
          owner.closeScope();
        }
      };
      const exitedBy = (code: number) => owner.onExit(code);
      const processError = (type: unknown, location: unknown, report: unknown) => {
        const error = native("Utility process failed", { type, location, report });
        owner.fail(error, "fatal-error");
        if (!owner.exited) {
          owner.closeScope();
        }
      };
      const kill = (child: UtilityProcess) => {
        if (owner.exited) {
          return;
        }
        const pid = child.pid;
        if (pid === undefined) {
          return;
        }
        try {
          if (!child.kill() && child.pid !== undefined) {
            throw native("Utility process could not be terminated", { pid });
          }
        } catch (error) {
          throw error instanceof SewedError
            ? error
            : native("Utility process termination failed", error);
        }
      };
      const launcher = yield* Effect.acquireRelease(
        Effect.try({
          try: resolveUtilityLauncher,
          catch: (cause) => startup("Could not prepare utility launcher", cause),
        }),
        (created) =>
          Effect.sync(() => {
            created.cleanup?.();
          }),
      );
      utility = yield* Effect.acquireRelease(
        Effect.try({
          try: () =>
            utilityProcess.fork(launcher.scriptPath, [], {
              stdio: "ignore",
              serviceName: "Sewed Utility",
            }),
          catch: (cause) => startup("Could not start utility process", cause),
        }),
        (child) =>
          Effect.gen(function* () {
            utility = child;
            owner.stop("scope-closed");
            if (!owner.exited) {
              const error = post({ _tag: "Shutdown" });
              if (error) {
                yield* Effect.sync(() => kill(child));
              }
            }
            yield* owner.exit.pipe(
              Effect.timeoutOrElse({
                duration: "2 seconds",
                orElse: () =>
                  Effect.sync(() => kill(child)).pipe(
                    Effect.andThen(
                      owner.exit.pipe(
                        Effect.timeoutOrElse({
                          duration: "2 seconds",
                          orElse: () =>
                            Effect.die(
                              native("Utility process did not exit after termination", {
                                pid: child.pid,
                              }),
                            ),
                        }),
                      ),
                    ),
                  ),
              }),
            );
          }).pipe(
            Effect.asVoid,
            Effect.ensuring(
              Effect.sync(() => {
                child.off("message", receive);
                child.off("error", processError);
                if (owner.exited) {
                  child.off("exit", exitedBy);
                }
              }),
            ),
          ),
      );
      utility.on("message", receive);
      utility.on("error", processError);
      utility.once("exit", exitedBy);
      const initialization: typeof ToUtility.Type = {
        _tag: "Initialize",
        url: entry.url.href,
        ownerId: id,
        diagnostics: diagnostics !== undefined,
        tracing: diagnostics?.tracing ?? false,
        bindings: bindings.map(({ slot, ownerId }) => ({ key: slot.key, ownerId })),
      };
      const postError = post(initialization);
      if (postError) {
        owner.fail(postError);
        return yield* postError;
      }
      const processId = yield* owner.awaitReady;
      const fields = {
        processId,
        shutdown: Effect.andThen(
          MainContext,
          Effect.suspend(() => {
            owner.stop("shutdown");
            if (owner.exited) {
              return Effect.void;
            }
            const error = post({ _tag: "Shutdown" });
            return error === undefined ? Effect.void : Effect.fail(error);
          }),
        ),
        terminate: Effect.andThen(
          MainContext,
          Effect.suspend(() => {
            owner.stop("terminated");
            if (owner.exited) {
              return Effect.void;
            }
            try {
              kill(utility);
              return owner.exit.pipe(
                Effect.timeoutOrElse({
                  duration: "2 seconds",
                  orElse: () =>
                    Effect.fail(
                      native("Utility process did not exit after termination", {
                        pid: utility.pid,
                      }),
                    ),
                }),
                Effect.asVoid,
              );
            } catch (error) {
              return Effect.fail(
                error instanceof SewedError
                  ? error
                  : native("Could not terminate utility process", error),
              );
            }
          }),
        ),
        awaitExit: owner.awaitExit,
      };
      return makeOwner(
        id,
        entry.protocol,
        {
          connect: connectElectronPort(
            () => new MessageChannelMain(),
            (port) => {
              const error = post({ _tag: "Connect" }, [port]);
              if (error) {
                throw error;
              }
            },
          ),
        },
        fields,
      );
    }).pipe(
      Scope.provide(scope),
      Effect.onError(() => Scope.close(scope, Exit.void)),
    );
  });
