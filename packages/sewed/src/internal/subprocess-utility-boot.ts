import { isUtilityInit, isFromMain, type FromChildMessage } from "./SubprocessIpc.ts";
import { subprocessBoot, unwrapDefault, type EntryModule } from "./OwnerEntry.ts";
import { Cause, Context, Deferred, Effect } from "effect";
import { makeBound, type Bound } from "../Binding.ts";
import { UtilityContext, utilityIdentity, type ConnectionFactory } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import { start } from "../Utility.ts";
import { OwnerContext } from "./Diagnostics.ts";
import * as Tracing from "./Tracing.ts";
import { subprocessChannels } from "./SubprocessChannels.ts";
import type { Connection } from "./Transport.ts";

const send = (message: FromChildMessage) => {
  if (typeof process.send === "function") process.send(message);
};

/**
 * Registers this module's subprocess utility bootstrapper under a well-known symbol so bundled or
 * AOT-compiled utility entries run with their own Effect runtime and `Utility.define` registry
 * without requiring `node_modules` alongside the host bundle. Completely inert until invoked.
 */
export const registerSubprocessUtilityBoot = (): void => {
  Reflect.set(globalThis, subprocessBoot, bootSubprocessUtility);
};

/**
 * Runs inside a forked/spawned utility subprocess to host a `Utility.define(...)` entry.
 */
export const bootSubprocessUtility = (preloaded: EntryModule, data: unknown) => {
  if (!isUtilityInit(data)) throw new Error("Invalid utility initialization message");
  const binaryIpc = data.binaryIpc === true;
  const pendingOpens = new Map<
    number,
    { readonly resolve: (chan: number) => void; readonly reject: (error: SewedError) => void }
  >();
  let nextReqId = 1;

  const channels = subprocessChannels("utility", send, () => binaryIpc);

  Effect.runFork(
    Effect.scoped(
      Effect.gen(function* () {
        const shutdown = yield* Deferred.make<void, SewedError>();
        let runningHost: Effect.Success<ReturnType<typeof start>> | undefined;

        const onMessage = (message: unknown) => {
          if (!isFromMain(message, binaryIpc) || message._tag === "Init") {
            Deferred.doneUnsafe(
              shutdown,
              Effect.fail(
                new SewedError({ code: "Protocol", message: "Invalid utility control message" }),
              ),
            );
            return;
          }
          switch (message._tag) {
            case "Shutdown":
              Deferred.doneUnsafe(shutdown, Effect.void);
              return;
            case "Connect": {
              const conn = channels.open(message.chan);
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
            case "DataText":
            case "DataBin":
            case "Close":
              return channels.dispatch(message);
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
            channels.closeAll("Utility shutting down");
            for (const [, waiter] of pendingOpens) {
              waiter.reject(new SewedError({ code: "Closed", message: "Utility shutting down" }));
            }
            pendingOpens.clear();
          }),
        );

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
                        resolve: (chan) => resolve(channels.open(chan)),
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
        send({ _tag: "Ready", processId: process.pid, binaryIpc });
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
