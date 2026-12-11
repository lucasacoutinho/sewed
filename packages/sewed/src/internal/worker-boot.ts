import { parentPort, threadId, workerData } from "node:worker_threads";
import { Cause, Deferred, Effect, Match, Schema } from "effect";
import { WorkerContext, workerIdentity } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import { hasDefinition, start } from "../Worker.ts";
import { nodePort } from "./NodePort.ts";
import { OwnerContext, Sink } from "./Diagnostics.ts";
import * as Tracing from "./Tracing.ts";
import {
  forwardDiagnostics,
  FromWorker,
  remoteBindings,
  ToWorker,
  WorkerData,
} from "./WorkerBindings.ts";

export const WORKER_BOOT_SYMBOL = Symbol.for("sewed/internal/worker-boot/v1");

type WorkerBootFn = (preloaded?: { readonly default?: unknown }) => void;

const unwrapDefault = (module: { readonly default?: unknown }): unknown => {
  const value = module.default;
  if (typeof value === "object" && value !== null && "default" in value && !("protocol" in value)) {
    return (value as { readonly default?: unknown }).default;
  }
  return value;
};

const getRegisteredBoot = (): WorkerBootFn | undefined => {
  const candidate = (globalThis as Record<PropertyKey, unknown>)[WORKER_BOOT_SYMBOL];
  return typeof candidate === "function" ? (candidate as WorkerBootFn) : undefined;
};

/**
 * Registers this module's worker bootstrapper on `globalThis` under a well-known symbol so
 * bundled or AOT-compiled worker entries can boot with their own bundled Effect runtime and
 * `Worker.define` registry without requiring `node_modules` alongside the host bundle.
 * Completely inert: creates no threads, ports, or fibers until invoked by a worker bootstrap.
 */
export const registerWorkerBoot = (): void => {
  (globalThis as Record<PropertyKey, unknown>)[WORKER_BOOT_SYMBOL] = bootWorker;
};

/**
 * Runs inside a worker thread to host a `Worker.define(...)` entry. When `preloaded` is omitted,
 * dynamically imports `workerData.url` and delegates to the entry's own bundled bootstrapper if
 * the entry was bundled separately from the host's `@sewed/core`.
 */
export const bootWorker: WorkerBootFn = (preloaded) => {
  const port = parentPort;
  if (!port) throw new Error("Invalid Sewed worker bootstrap");

  if (preloaded === undefined) {
    let url: string;
    try {
      url = Schema.decodeUnknownSync(WorkerData)(workerData).url;
    } catch (cause) {
      port.postMessage({
        _tag: "Failed",
        message: cause instanceof Error ? cause.message : String(cause),
      } satisfies typeof FromWorker.Type);
      process.exitCode = 1;
      port.close();
      return;
    }
    void import(url).then(
      (loaded: { readonly default?: unknown }) => {
        const exported = unwrapDefault(loaded);
        if (!hasDefinition(exported)) {
          const registered = getRegisteredBoot();
          if (registered !== undefined && registered !== bootWorker) {
            registered(loaded);
            return;
          }
        }
        bootWorker(loaded);
      },
      (cause) => {
        port.postMessage({
          _tag: "Failed",
          message: cause instanceof Error ? cause.message : String(cause),
        } satisfies typeof FromWorker.Type);
        process.exitCode = 1;
        port.close();
      },
    );
    return;
  }

  Effect.runFork(
    Effect.scoped(
      Effect.gen(function* () {
        const data = yield* Schema.decodeUnknownEffect(WorkerData)(workerData);
        const diagnostics = forwardDiagnostics(port);
        const shutdown = yield* Deferred.make<void, SewedError>();
        let state:
          | { readonly status: "starting" }
          | {
              readonly status: "running";
              readonly host: Effect.Success<ReturnType<typeof start>>;
            } = { status: "starting" };
        const closed = () => {
          Deferred.doneUnsafe(shutdown, Effect.void);
        };
        const receive = (value: unknown) => {
          try {
            const message = Schema.decodeUnknownSync(ToWorker)(value);
            Match.value(message).pipe(
              Match.tag("Shutdown", closed),
              Match.tag("DiagnosticsAck", () => diagnostics.acknowledge()),
              Match.tag("Connect", (message) => {
                if (state.status === "running") state.host.accept(nodePort(message.port));
                else message.port.close();
              }),
              Match.exhaustive,
            );
          } catch (cause) {
            Deferred.doneUnsafe(
              shutdown,
              Effect.fail(
                new SewedError({
                  code: "Protocol",
                  message: "Invalid main control message",
                  cause,
                }),
              ),
            );
          }
        };
        port.on("message", receive);
        port.once("close", closed);
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            port.off("message", receive);
            port.off("close", closed);
            diagnostics.close();
          }),
        );
        const run = Effect.gen(function* () {
          const host = yield* start(unwrapDefault(preloaded), remoteBindings(port, data.bindings));
          state = { status: "running", host };
          port.postMessage({ _tag: "Ready" } satisfies typeof FromWorker.Type);
          return yield* Effect.never;
        }).pipe(
          Effect.raceFirst(Deferred.await(shutdown)),
          Tracing.instrument,
          Effect.provideService(OwnerContext, { id: data.ownerId }),
        );
        yield* data.diagnostics
          ? run.pipe(Effect.provideService(Sink, { ...diagnostics, tracing: data.tracing }))
          : run;
      }),
    ).pipe(
      Effect.provideService(WorkerContext, workerIdentity(threadId)),
      Effect.catchCause((cause) =>
        Effect.sync(() => {
          port.postMessage({
            _tag: "Failed",
            message: Cause.pretty(cause),
          } satisfies typeof FromWorker.Type);
          process.exitCode = 1;
        }),
      ),
      Effect.ensuring(
        Effect.sync(() => {
          port.close();
        }),
      ),
    ),
  );
};
