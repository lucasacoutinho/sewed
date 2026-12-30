import { fork, spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { posix, win32 } from "node:path";
import { fileURLToPath } from "node:url";
import { Effect, Exit, Schema, Scope } from "effect";
import type { Rpc } from "effect/rpc";
import { makeOwner } from "../Binding.ts";
import type { Bound, Complete } from "../Binding.ts";
import type { UtilityHandle } from "../DesktopHost.ts";
import { scopedConnection } from "../Runtime.ts";
import { MainContext } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import type { Entry } from "../Utility.ts";
import { serveConnections } from "./BindingRelay.ts";
import { ownerLifecycle } from "./OwnerLifecycle.ts";
import { isFromChild } from "./SubprocessIpc.ts";
import type { FromMainMessage } from "./SubprocessIpc.ts";
import { subprocessChannels } from "./SubprocessChannels.ts";
import { DiagnosticsBatch } from "./WorkerBindings.ts";

const INLINE_UTILITY_BOOTSTRAP = `
const fail = (message) => {
  if (typeof process.send === "function") process.send({ _tag: "Failed", message });
  process.exitCode = 1;
  if (typeof process.disconnect === "function") process.disconnect();
};
process.once("message", (msg) => {
  if (msg?._tag === "Shutdown") process.exit(0);
  if (!msg || msg._tag !== "Init" || typeof msg.url !== "string" || !msg.url.startsWith("file:")) {
    fail("Invalid utility initialization message");
    return;
  }
  const stopDuringImport = (message) => {
    if (message?._tag === "Shutdown") process.exit(0);
  };
  process.on("message", stopDuringImport);
  const start = (loaded) => {
    process.off("message", stopDuringImport);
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

const native = (message: string, cause: unknown) =>
  new SewedError({ code: "Native", message, cause });

export interface UtilityRuntimeSpec {
  readonly execPath: string;
  readonly bunBeBun: boolean;
}

/**
 * Picks the executable used to host subprocess utilities.
 * Under Bun 1.5 native AOT executables, `process.execPath` does not include the Bun CLI so
 * `BUN_BE_BUN=1` fails with exit 70. Prefer a sibling `bun` / `bun.exe` interpreter when present
 * (for example `pruneInterpreter: false` bundles) and only fall back to `BUN_BE_BUN=1` for
 * single-file bytecode launchers without a sibling interpreter.
 */
export const resolveUtilityRuntime = (
  options: {
    readonly execPath?: string;
    readonly platform?: NodeJS.Platform;
    readonly versions?: Readonly<Record<string, string | undefined>>;
    readonly fileExists?: (filePath: string) => boolean;
  } = {},
): UtilityRuntimeSpec => {
  const execPath = options.execPath ?? process.execPath;
  const platform = options.platform ?? process.platform;
  const versions = options.versions ?? process.versions;
  const fileExists = options.fileExists ?? existsSync;
  const isBun = typeof versions["bun"] === "string" && versions["bun"].length > 0;
  if (!isBun) {
    return { execPath, bunBeBun: false };
  }
  const pathApi = platform === "win32" ? win32 : posix;
  const bunName = platform === "win32" ? "bun.exe" : "bun";
  if (pathApi.basename(execPath).toLowerCase() === bunName) {
    return { execPath, bunBeBun: false };
  }
  const siblingBun = pathApi.join(pathApi.dirname(execPath), bunName);
  if (fileExists(siblingBun)) {
    return { execPath: siblingBun, bunBeBun: false };
  }
  return { execPath, bunBeBun: true };
};

/**
 * Portable out-of-process `Utility.spawn` implementation using `node:child_process.fork` + IPC.
 * Runs identically under Bun (Electrobun) and Node without Electron's `utilityProcess`.
 */
export const spawnSubprocess = <
  Rpcs extends Rpc.Any,
  Keys extends string,
  const B extends ReadonlyArray<Bound<Keys>> = [],
>(
  entry: Entry<Rpcs, Keys> & Complete<Keys, B>,
  options?: { readonly bindings: B },
  serialization: "json" | "advanced" = "json",
): Effect.Effect<UtilityHandle<Rpcs>, SewedError, MainContext | Scope.Scope> =>
  Effect.gen(function* () {
    yield* MainContext;
    if (entry.url.protocol !== "file:") {
      return yield* new SewedError({
        code: "Startup",
        message: "Utility entries must use a file URL",
      });
    }
    const scope = yield* Scope.fork(yield* Effect.scope);
    return yield* Effect.gen(function* () {
      const dependencyScope = yield* Scope.fork(scope);
      const bindings: Array<Bound> = [...(options?.bindings ?? [])];
      const openDependency = yield* serveConnections(bindings).pipe(Scope.provide(dependencyScope));
      const owner = yield* ownerLifecycle("Utility", scope);
      const { id, diagnostics } = owner;
      let nextChan = 1;

      const entryPath = resolveSiblingUtilityEntry();
      const advanced = serialization === "advanced";
      // Child dependencies can open before Ready. Keep the legacy encoding until confirmed.
      let binaryIpc = false;

      const sendToChild = (message: FromMainMessage) => {
        if (owner.exited || !child.connected) {
          return false;
        }
        try {
          child.send(message);
          return true;
        } catch {
          return false;
        }
      };

      const channels = subprocessChannels("main", sendToChild, () => binaryIpc);

      const rejectProtocol = (cause?: unknown) => {
        owner.fail(
          new SewedError({
            code: "Protocol",
            message: "Invalid utility control message",
            ...(cause === undefined ? null : { cause }),
          }),
          "protocol-error",
        );
        owner.closeScope();
      };

      const receiveDiagnostics = (message: unknown) => {
        try {
          const { events, dropped } = Schema.decodeUnknownSync(DiagnosticsBatch)(message);
          for (const event of events) {
            diagnostics?.emit(event);
          }
          if (dropped > 0) {
            diagnostics?.emit({ _tag: "EventsDropped", ownerId: id, count: dropped });
          }
          sendToChild({ _tag: "DiagnosticsAck" });
        } catch (error) {
          rejectProtocol(error);
        }
      };

      const onMessage = (message: unknown) => {
        // Exit already cleared this owner's diagnostic state. A late batch must not revive it.
        if (owner.exited) {
          return;
        }
        if (!isFromChild(message, advanced)) {
          return rejectProtocol();
        }
        switch (message._tag) {
          case "Ready":
            if (!owner.starting) {
              return;
            }
            binaryIpc = advanced && message.binaryIpc === true;
            owner.started(message.processId);
            return;
          case "Failed":
            owner.fail(
              new SewedError({
                code: "Startup",
                message: "Utility initialization failed",
                cause: message.message,
              }),
              "runtime-failure",
            );
            return;
          case "Diagnostics":
            return receiveDiagnostics(message);
          case "Open": {
            const chan = nextChan++;
            const conn = channels.open(chan);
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
          case "DataText":
          case "DataBin":
          case "Close":
            return channels.dispatch(message);
        }
      };

      const kill = (proc: ChildProcess) =>
        Effect.try({
          try: () => {
            if (!owner.exited) {
              proc.kill("SIGKILL");
            }
          },
          catch: (cause) => native("Could not terminate utility process", cause),
        }).pipe(
          Effect.andThen(owner.exit),
          Effect.timeoutOrElse({
            duration: "2 seconds",
            orElse: () =>
              Effect.fail(
                native("Utility process did not exit after termination", { pid: proc.pid }),
              ),
          }),
          Effect.asVoid,
        );

      const child: ChildProcess = yield* Effect.acquireRelease(
        Effect.try({
          try: () => {
            const runtime = resolveUtilityRuntime();
            const env: NodeJS.ProcessEnv = { ...process.env };
            if (runtime.bunBeBun) {
              env["BUN_BE_BUN"] = "1";
            } else {
              delete env["BUN_BE_BUN"];
            }
            return entryPath !== undefined
              ? fork(entryPath, [], {
                  execPath: runtime.execPath,
                  stdio: ["ignore", "inherit", "inherit", "ipc"],
                  env,
                  serialization,
                })
              : spawn(runtime.execPath, ["-e", INLINE_UTILITY_BOOTSTRAP], {
                  stdio: ["ignore", "inherit", "inherit", "ipc"],
                  env,
                  serialization,
                });
          },
          catch: (cause) =>
            new SewedError({ code: "Startup", message: "Could not start utility process", cause }),
        }),
        (proc) =>
          Effect.sync(() => {
            owner.stop("scope-closed");
            if (!owner.exited && proc.connected) {
              try {
                proc.send({ _tag: "Shutdown" });
              } catch {
                // Already closing.
              }
            }
          }).pipe(
            Effect.andThen(owner.exit),
            Effect.timeoutOrElse({
              duration: "2 seconds",
              orElse: () => Effect.orDie(kill(proc)),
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
        owner.fail(new SewedError({ code: "Startup", message: "Utility process failed", cause }));
        // A process that never started has no exit event to release the scope.
        if (child.pid === undefined) {
          owner.onExit(null, channels.closeAll);
        }
      });
      child.once("exit", (code) => owner.onExit(code, channels.closeAll));

      sendToChild({
        _tag: "Init",
        binaryIpc: advanced,
        diagnostics: diagnostics !== undefined,
        tracing: diagnostics?.tracing ?? false,
        url: entry.url.href,
        ownerId: id,
        bindings: bindings.map(({ slot, ownerId }) => ({ key: slot.key, ownerId })),
      });

      const processId = yield* owner.awaitReady;

      return makeOwner(
        id,
        entry.protocol,
        {
          connect: scopedConnection(() => {
            if (owner.exited) {
              throw new SewedError({ code: "Closed", message: "Utility process has exited" });
            }
            const chan = nextChan++;
            const conn = channels.open(chan);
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
              if (owner.running) {
                owner.stop("shutdown");
              }
              sendToChild({ _tag: "Shutdown" });
            }),
          ),
          terminate: Effect.andThen(
            MainContext,
            Effect.suspend(() => {
              owner.stop("terminated");
              return kill(child);
            }),
          ),
          awaitExit: owner.awaitExit,
        },
      );
    }).pipe(
      Scope.provide(scope),
      Effect.onError(() => Scope.close(scope, Exit.void)),
    );
  });
