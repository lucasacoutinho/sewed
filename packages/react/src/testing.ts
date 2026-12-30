import { Cause, Context, Effect, Exit, Scope } from "effect";
import { Binding, ClientContext } from "@sewed/core";
import type { RendererContext, SewedError } from "@sewed/core";
import { renderer } from "@sewed/core/testing";
import { unavailable, runWith, standIn } from "./internal/Connection.ts";
import type { RuntimeStore, RuntimeState } from "./internal/Connection.ts";
import { subscribers } from "./internal/Store.ts";

type Services = ClientContext | RendererContext;

/**
 * A `RuntimeStore` over in-process hosts, for a renderer module's own tests: `bindings` is what
 * `Binding.to(slot, host)` builds from an owner `Testing.host` (from `@sewed/core/testing`) returns —
 * the same shape a real `Binding.layer` list takes, over hosts that dispatch in process instead
 * of across Electron's IPC bridge. There is no handshake to wait for, so the store answers
 * `ready` at once; `run` and every hook this package exports run over that context exactly as
 * `connect`'s does. It stands itself in for `documentStore()` while it stays open, so a renderer
 * module's plain actions — code outside React that reads `documentStore()` directly, the way
 * `connect`'s own consumer does — reach this store during the test too. `close()` closes the
 * scope the bindings' own connections live in, publishes `unavailable`, and removes exactly this
 * store, in any order — so nested or interleaved `store` calls in one test file may close in any
 * order, and a test can prove a component observes disconnection too. The host's own services
 * (whatever scope `Testing.host` itself was built in) are the caller's, and are released the same
 * way any other `Testing.host` use releases them: when that surrounding scope closes.
 */
export const store = (bindings: ReadonlyArray<Binding.Bound>): RuntimeStore => {
  const scope = Scope.makeUnsafe();
  const listeners = subscribers();
  let state: RuntimeState;
  let context: Context.Context<Services> | undefined;

  const program = Effect.gen(function* () {
    const clientContextService = yield* Binding.clientContext(bindings).pipe(Scope.provide(scope));
    const rendererContext = yield* Effect.context<RendererContext>();
    return Context.add(rendererContext, ClientContext, clientContextService);
  }).pipe(Effect.provide(renderer));

  const exit = Effect.runSyncExit(program);
  if (Exit.isSuccess(exit)) {
    context = exit.value;
    state = { status: "ready" };
  } else {
    context = undefined;
    state = { status: "unavailable", cause: exit.cause };
  }

  const runtime: Effect.Effect<Context.Context<Services>, SewedError> = Effect.suspend(
    (): Effect.Effect<Context.Context<Services>, SewedError> =>
      state.status === "ready" && context !== undefined
        ? Effect.succeed(context)
        : Effect.fail(unavailable(state.status === "unavailable" ? state.cause : Cause.empty)),
  );

  const close = () => {
    context = undefined;
    Effect.runFork(Scope.close(scope, Exit.void));
    state = { status: "unavailable", cause: Cause.empty };
    listeners.notify();
    restore();
  };
  const result: RuntimeStore = {
    subscribe: listeners.subscribe,
    getSnapshot: () => state,
    close,
    [Symbol.dispose]: close,
    runtime,
    run: (effect, runOptions) => runWith(result, effect, runOptions),
  };
  const restore = standIn(result);
  return result;
};
