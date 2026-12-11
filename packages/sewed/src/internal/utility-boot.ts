import { Cause, Deferred, Effect, Match, Schema } from "effect";
import { UtilityContext, utilityIdentity } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import { hasDefinition, start } from "../Utility.ts";
import { OwnerContext, Sink } from "./Diagnostics.ts";
import * as Tracing from "./Tracing.ts";
import { forwardDiagnostics, type DiagnosticsControlMessage } from "./WorkerBindings.ts";
import {
  FromUtility,
  remoteBindings,
  ToUtility,
  UtilityData,
  type RemoteBindings,
} from "./UtilityBindings.ts";
import { electronPort, isElectronPort } from "./ElectronPort.ts";

export const ELECTRON_UTILITY_BOOT_SYMBOL = Symbol.for("sewed/internal/utility-boot/v1");

type ElectronUtilityBootFn = (
  preloaded?: { readonly default?: unknown },
  initialData?: typeof UtilityData.Type,
) => void;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const eventData = (value: unknown): unknown => (isRecord(value) ? value.data : undefined);

const eventPorts = (value: unknown): readonly unknown[] => {
  if (!isRecord(value) || !Array.isArray(value.ports)) return [];
  return value.ports;
};

const isCloseable = (value: unknown): value is { readonly close: () => void } =>
  typeof value === "object" &&
  value !== null &&
  "close" in value &&
  typeof value.close === "function";

const closePorts = (ports: readonly unknown[]) => {
  for (const port of ports) {
    if (!isCloseable(port)) continue;
    try {
      port.close();
    } catch {
      // A rejected transfer may already be detached by the native channel.
    }
  }
};

const unwrapDefault = (module: { readonly default?: unknown }): unknown => {
  const value = module.default;
  if (typeof value === "object" && value !== null && "default" in value && !("protocol" in value)) {
    return (value as { readonly default?: unknown }).default;
  }
  return value;
};

const getRegisteredBoot = (): ElectronUtilityBootFn | undefined => {
  const candidate = (globalThis as Record<PropertyKey, unknown>)[ELECTRON_UTILITY_BOOT_SYMBOL];
  return typeof candidate === "function" ? (candidate as ElectronUtilityBootFn) : undefined;
};

const bounded = (message: string) => message.slice(0, 256);
const closedError = (message: string) => new SewedError({ code: "Closed", message });

/**
 * Registers this module's Electron utility bootstrapper under a well-known symbol so standalone
 * bundled utility entries run with their own Effect runtime and `Utility.define` registry.
 * Completely inert until invoked by Electron's utility bootstrap.
 */
export const registerElectronUtilityBoot = (): void => {
  (globalThis as Record<PropertyKey, unknown>)[ELECTRON_UTILITY_BOOT_SYMBOL] = bootElectronUtility;
};

export const bootElectronUtility: ElectronUtilityBootFn = (preloaded, initialData) => {
  const parent = process.parentPort;
  if (!parent) throw new Error("Invalid Sewed utility bootstrap");

  if (preloaded === undefined) {
    const onInitial = (event: unknown) => {
      const ports = eventPorts(event);
      try {
        const message = Schema.decodeUnknownSync(ToUtility)(eventData(event));
        if (message._tag !== "Initialize") {
          closePorts(ports);
          if (message._tag === "Shutdown") {
            parent.off("message", onInitial);
            process.exit(0);
          }
          return;
        }
        if (ports.length > 0) {
          closePorts(ports);
          parent.off("message", onInitial);
          parent.postMessage({
            _tag: "Failed",
            message: "Utility control message must not transfer ports",
          } satisfies typeof FromUtility.Type);
          process.exit(1);
          return;
        }
        parent.off("message", onInitial);
        void import(message.url).then(
          (loaded: { readonly default?: unknown }) => {
            const exported = unwrapDefault(loaded);
            if (!hasDefinition(exported)) {
              const registered = getRegisteredBoot();
              if (registered !== undefined && registered !== bootElectronUtility) {
                registered(loaded, message);
                return;
              }
            }
            bootElectronUtility(loaded, message);
          },
          (cause) => {
            parent.postMessage({
              _tag: "Failed",
              message: bounded(cause instanceof Error ? cause.message : String(cause)),
            } satisfies typeof FromUtility.Type);
            process.exit(1);
          },
        );
      } catch (cause) {
        closePorts(ports);
        parent.off("message", onInitial);
        parent.postMessage({
          _tag: "Failed",
          message: bounded(cause instanceof Error ? cause.message : String(cause)),
        } satisfies typeof FromUtility.Type);
        process.exit(1);
      }
    };
    parent.on("message", onInitial);
    return;
  }

  Effect.runFork(
    Effect.scoped(
      Effect.gen(function* () {
        const diagnostics = forwardDiagnostics({
          postMessage: (message: DiagnosticsControlMessage) => parent.postMessage(message),
        });
        const initialization = yield* Deferred.make<typeof UtilityData.Type, SewedError>();
        if (initialData !== undefined)
          Deferred.doneUnsafe(initialization, Effect.succeed(initialData));
        const shutdown = yield* Deferred.make<void, SewedError>();
        let initialized = initialData !== undefined;
        let shutdownRequested = false;
        let remote: RemoteBindings | undefined;
        let state:
          | { readonly status: "starting" }
          | {
              readonly status: "running";
              readonly host: Effect.Success<ReturnType<typeof start>>;
            } = { status: "starting" };

        const fail = (error: SewedError) => {
          Deferred.doneUnsafe(initialization, Effect.fail(error));
          Deferred.doneUnsafe(shutdown, Effect.fail(error));
        };
        const close = () => {
          shutdownRequested = true;
          if (!initialized) fail(closedError("Utility process closed before initialization"));
          else Deferred.doneUnsafe(shutdown, Effect.void);
        };
        const protocolFailure = (cause: unknown) => {
          fail(
            new SewedError({
              code: "Protocol",
              message: "Invalid main control message",
              cause,
            }),
          );
        };
        const requireNoPorts = (ports: readonly unknown[]) => {
          if (ports.length === 0) return true;
          closePorts(ports);
          protocolFailure(new Error("Utility control message must not transfer ports"));
          return false;
        };
        const receive = (event: unknown) => {
          const ports = eventPorts(event);
          try {
            const message = Schema.decodeUnknownSync(ToUtility)(eventData(event));
            Match.value(message).pipe(
              Match.tag("Initialize", (value) => {
                if (!requireNoPorts(ports)) return;
                if (initialized) {
                  protocolFailure(new Error("Utility was initialized more than once"));
                  return;
                }
                initialized = true;
                Deferred.doneUnsafe(initialization, Effect.succeed(value));
              }),
              Match.tag("Shutdown", () => {
                if (requireNoPorts(ports)) close();
              }),
              Match.tag("DiagnosticsAck", () => {
                if (requireNoPorts(ports)) diagnostics.acknowledge();
              }),
              Match.tag("Connect", () => {
                if (ports.length !== 1 || !isElectronPort(ports[0])) {
                  closePorts(ports);
                  protocolFailure(new Error("Utility Connect must transfer one MessagePortMain"));
                  return;
                }
                if (state.status === "running") state.host.accept(electronPort(ports[0]));
                else ports[0].close();
              }),
              Match.tag("Opened", (value) => {
                if (remote) remote.receive(value, ports);
                else closePorts(ports);
              }),
              Match.tag("Rejected", (value) => {
                if (!requireNoPorts(ports)) return;
                if (remote) remote.receive(value, ports);
              }),
              Match.exhaustive,
            );
          } catch (cause) {
            closePorts(ports);
            protocolFailure(cause);
          }
        };
        parent.on("message", receive);
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            parent.off("message", receive);
            remote?.close(closedError("Utility process is closing"));
            diagnostics.close();
          }),
        );

        const run = Effect.gen(function* () {
          const data = yield* Deferred.await(initialization);
          if (shutdownRequested) return;
          remote = remoteBindings(parent, data.bindings);
          const bindings = remote.bindings;
          const program = Effect.gen(function* () {
            const host = yield* start(unwrapDefault(preloaded), bindings);
            state = { status: "running", host };
            parent.postMessage({
              _tag: "Ready",
              processId: process.pid,
            } satisfies typeof FromUtility.Type);
            return yield* Effect.never;
          }).pipe(
            Tracing.instrument,
            Effect.provideService(UtilityContext, utilityIdentity(process.pid)),
            Effect.provideService(OwnerContext, { id: data.ownerId }),
          );
          return yield* data.diagnostics
            ? program.pipe(Effect.provideService(Sink, { ...diagnostics, tracing: data.tracing }))
            : program;
        }).pipe(Effect.raceFirst(Deferred.await(shutdown)));
        yield* run;
      }),
    ).pipe(
      Effect.onExit((exit) =>
        Effect.sync(() => {
          try {
            if (exit._tag === "Failure")
              parent.postMessage({
                _tag: "Failed",
                message: bounded(Cause.pretty(exit.cause)),
              } satisfies typeof FromUtility.Type);
          } finally {
            process.exit(exit._tag === "Failure" ? 1 : 0);
          }
        }),
      ),
    ),
  );
};
