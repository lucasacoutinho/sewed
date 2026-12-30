import { Effect, Layer, Scope } from "effect";
import type { Rpc, RpcGroup } from "effect/rpc";
import { clientContext } from "../Binding.ts";
import type { Bound, Declaration } from "../Binding.ts";
import { server } from "../Runtime.ts";
import { ClientContext } from "../RuntimeContext.ts";
import type { UtilityContext, WorkerContext } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import { validate } from "./BindingContract.ts";
import { handlerLayer } from "./HandlerLayer.ts";
import type { HandlerLayer } from "./HandlerLayer.ts";

type Server = Effect.Success<ReturnType<typeof server>>;

// A definition belongs to the registry of the runtime that created it. Keep the two maps
// distinct even when a worker and a utility implement the same protocol.
export const ownerDefinitions = <R extends WorkerContext | UtilityContext>(
  kind: "Worker" | "Utility",
) => {
  const definitions = new WeakMap<
    object,
    {
      readonly keys: ReadonlyArray<string>;
      readonly program: Effect.Effect<Server, unknown, R | ClientContext | Scope.Scope>;
    }
  >();

  function define<Rpcs extends Rpc.Any, E>(
    protocol: RpcGroup.RpcGroup<Rpcs>,
    handlers: HandlerLayer<Rpcs, E, R | ClientContext>,
    bindings: ReadonlyArray<Declaration<string>>,
  ) {
    const definition = Object.freeze({ protocol });
    definitions.set(definition, {
      keys: bindings.map(({ key }) => key),
      program: Effect.gen(function* () {
        const services = yield* Layer.build(handlerLayer(protocol, handlers));
        return yield* server(protocol).pipe(Effect.provideContext(services));
      }),
    });
    return definition;
  }

  const start = (definition: unknown, bindings: ReadonlyArray<Bound>) =>
    Effect.gen(function* () {
      const registered =
        typeof definition === "object" && definition !== null
          ? definitions.get(definition)
          : undefined;
      if (!registered) {
        return yield* new SewedError({
          code: "Startup",
          message: `${kind} entry must default-export ${kind}.define(...)`,
        });
      }
      yield* validate(
        registered.keys,
        bindings.map(({ slot }) => slot.key),
        `${kind} bindings do not match its dependency declarations`,
      );
      // Handler finalizers must run before the dependency connections are released.
      const environmentScope = yield* Scope.fork(yield* Effect.scope);
      const context = yield* clientContext(bindings).pipe(Scope.provide(environmentScope));
      return yield* registered.program.pipe(Effect.provideService(ClientContext, context));
    });

  return { define, start };
};
