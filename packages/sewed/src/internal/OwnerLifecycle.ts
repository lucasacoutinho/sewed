import { Deferred, Effect, Exit, Scope } from "effect";
import { generateInstanceId } from "../InstanceId.ts";
import { MainContext } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import { sink } from "./Diagnostics.ts";

type StopReason = "scope-closed" | "shutdown" | "terminated";
type Phase<A> =
  | { readonly _tag: "Starting"; readonly ready: Deferred.Deferred<A, SewedError> }
  | { readonly _tag: "Failed" }
  | { readonly _tag: "Running" }
  | { readonly _tag: "Stopping"; readonly reason: StopReason }
  | { readonly _tag: "Exited" };

/** Native hosts own their shutdown mechanisms. Only the exit event ends an owner's lifetime. */
export const ownerLifecycle = <K extends "Worker" | "Utility">(kind: K, scope: Scope.Closeable) =>
  Effect.gen(function* () {
    type Ready = K extends "Worker" ? void : number;
    const context = yield* Effect.context<never>();
    const id = yield* generateInstanceId();
    const diagnostics = yield* sink;
    const ready = yield* Deferred.make<Ready, SewedError>();
    const exited = yield* Deferred.make<number>();
    const exit = Deferred.await(exited);
    let phase: Phase<Ready> = { _tag: "Starting", ready };
    const closeScope = () => Effect.runForkWith(context)(Scope.close(scope, Exit.void));
    const fail = (error: SewedError) => {
      if (phase._tag !== "Starting") return;
      const { ready } = phase;
      phase = { _tag: "Failed" };
      Deferred.doneUnsafe(ready, Effect.fail(error));
    };
    return {
      id,
      diagnostics,
      closeScope,
      fail,
      exit,
      awaitExit: Effect.andThen(MainContext, exit),
      awaitReady: Deferred.await(ready).pipe(
        Effect.timeoutOrElse({
          duration: "10 seconds",
          orElse: () =>
            Effect.fail(
              new SewedError({ code: "Startup", message: `${kind} initialization timed out` }),
            ),
        }),
      ),
      get exited() {
        return phase._tag === "Exited";
      },
      get starting() {
        return phase._tag === "Starting";
      },
      get running() {
        return phase._tag === "Running";
      },
      started(value: Ready) {
        if (phase._tag !== "Starting") return;
        const { ready } = phase;
        phase = { _tag: "Running" };
        Deferred.doneUnsafe(ready, Effect.succeed(value));
      },
      stop(reason: StopReason) {
        if (phase._tag === "Starting")
          return fail(new SewedError({ code: "Closed", message: `${kind} closed during startup` }));
        if (phase._tag === "Running" || (phase._tag === "Stopping" && reason !== "scope-closed"))
          phase = { _tag: "Stopping", reason };
      },
      onExit(code: number, disconnect?: (reason: string) => void) {
        const previous = phase;
        if (previous._tag === "Exited") return;
        phase = { _tag: "Exited" };
        const reason =
          previous._tag === "Stopping"
            ? previous.reason
            : previous._tag === "Running"
              ? "exited"
              : "startup-failed";
        diagnostics?.emit({ _tag: "OwnerClosed", ownerId: id, reason });
        const message = `${kind} exited with code ${code}`;
        disconnect?.(message);
        Deferred.doneUnsafe(exited, Effect.succeed(code));
        if (previous._tag === "Starting")
          Deferred.doneUnsafe(
            previous.ready,
            Effect.fail(new SewedError({ code: "Closed", message })),
          );
        closeScope();
      },
    };
  });
