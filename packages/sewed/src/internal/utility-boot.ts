import { utilityBoot, unwrapDefault } from "./OwnerEntry.ts";
import type { EntryModule } from "./OwnerEntry.ts";
import { Cause, Deferred, Effect, Match, Predicate, Schema } from "effect";
import { UtilityContext, utilityIdentity } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import { start } from "../Utility.ts";
import { OwnerContext, Sink } from "./Diagnostics.ts";
import { instrument } from "./Tracing.ts";
import { forwardDiagnostics } from "./WorkerBindings.ts";
import type { DiagnosticsControlMessage } from "./WorkerBindings.ts";
import { remoteBindings, ToUtility, UtilityData } from "./UtilityBindings.ts";
import type { FromUtility, RemoteBindings } from "./UtilityBindings.ts";
import { electronPort, isElectronPort } from "./ElectronPort.ts";

const eventPorts = (value: unknown): ReadonlyArray<unknown> => {
  if (!Predicate.isObject(value) || !Array.isArray(value.ports)) {
    return [];
  }
  return value.ports;
};

const isCloseable = (value: unknown): value is { readonly close: () => void } =>
  typeof value === "object" &&
  value !== null &&
  "close" in value &&
  typeof value.close === "function";

const closePorts = (ports: ReadonlyArray<unknown>) => {
  for (const port of ports) {
    if (!isCloseable(port)) {
      continue;
    }
    try {
      port.close();
    } catch {
      // A rejected transfer may already be detached by the native channel.
    }
  }
};

const bounded = (message: string) => message.slice(0, 256);
const closedError = (message: string) => new SewedError({ code: "Closed", message });

/**
 * Registers this module's Electron utility bootstrapper under a well-known symbol so standalone
 * bundled utility entries run with their own Effect runtime and `Utility.define` registry.
 * Completely inert until invoked by Electron's utility bootstrap.
 */
export const registerElectronUtilityBoot = (): void => {
  Reflect.set(globalThis, utilityBoot, bootElectronUtility);
};

export const bootElectronUtility = (preloaded: EntryModule, initialData: unknown) => {
  const parent = process.parentPort;
  if (!parent) {
    throw new Error("Invalid Sewed utility bootstrap");
  }

  Effect.runFork(
    Effect.scoped(
      Effect.gen(function* () {
        const diagnostics = forwardDiagnostics({
          postMessage: (message: DiagnosticsControlMessage) => parent.postMessage(message),
        });
        const shutdown = yield* Deferred.make<void, SewedError>();
        let remote: RemoteBindings | undefined;
        let state:
          | { readonly status: "starting" }
          | {
              readonly status: "running";
              readonly host: Effect.Success<ReturnType<typeof start>>;
            } = { status: "starting" };

        const fail = (error: SewedError) => {
          Deferred.doneUnsafe(shutdown, Effect.fail(error));
        };
        const close = () => {
          Deferred.doneUnsafe(shutdown, Effect.void);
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
        const requireNoPorts = (ports: ReadonlyArray<unknown>) => {
          if (ports.length === 0) {
            return true;
          }
          closePorts(ports);
          protocolFailure(new Error("Utility control message must not transfer ports"));
          return false;
        };
        const receive = (event: unknown) => {
          const ports = eventPorts(event);
          try {
            const message = Schema.decodeUnknownSync(ToUtility)(
              Predicate.isObject(event) ? event.data : undefined,
            );
            Match.value(message).pipe(
              Match.tag("Initialize", () => {
                closePorts(ports);
                protocolFailure(new Error("Utility was initialized more than once"));
              }),
              Match.tag("Shutdown", () => {
                if (requireNoPorts(ports)) {
                  close();
                }
              }),
              Match.tag("DiagnosticsAck", () => {
                if (requireNoPorts(ports)) {
                  diagnostics.acknowledge();
                }
              }),
              Match.tag("Connect", () => {
                if (ports.length !== 1 || !isElectronPort(ports[0])) {
                  closePorts(ports);
                  protocolFailure(new Error("Utility Connect must transfer one MessagePortMain"));
                  return;
                }
                if (state.status === "running") {
                  state.host.accept(electronPort(ports[0]));
                } else {
                  ports[0].close();
                }
              }),
              Match.tag("Opened", (value) => {
                if (remote) {
                  remote.receive(value, ports);
                } else {
                  closePorts(ports);
                }
              }),
              Match.tag("Rejected", (value) => {
                if (!requireNoPorts(ports)) {
                  return;
                }
                if (remote) {
                  remote.receive(value, ports);
                }
              }),
              Match.exhaustive,
            );
          } catch (error) {
            closePorts(ports);
            protocolFailure(error);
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
          const data = yield* Schema.decodeUnknownEffect(UtilityData)(initialData);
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
            instrument,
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
            if (exit._tag === "Failure") {
              parent.postMessage({
                _tag: "Failed",
                message: bounded(Cause.pretty(exit.cause)),
              } satisfies typeof FromUtility.Type);
            }
          } finally {
            process.exit(exit._tag === "Failure" ? 1 : 0);
          }
        }),
      ),
    ),
  );
};
