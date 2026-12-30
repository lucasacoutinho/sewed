import { Effect, Exit, Layer, Scope } from "effect";
import type { Rpc } from "effect/rpc";
import { table as bindingTable } from "../Binding.ts";
import type { Owner } from "../Binding.ts";
import type { Capability, Operations } from "../Capability.ts";
import { host } from "../Host.ts";
import type { MainContext } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import { signalOf } from "./CapabilityLifetime.ts";
import { dynamicHandlers } from "./HandlerLayer.ts";

export * from "../Capability.ts";

// `serve` is the document-facing counterpart to `fromHandlers`: whichever capability layer is in
// scope when it runs — native or client — becomes an owner a document can bind to, over the same
// protocol. Each incoming tag delegates to the corresponding capability operation.
//
// This lives in a main-only module rather than beside `define` and `client`, because it builds an
// RPC server and requires `MainContext`, exactly as `host` does. The root entry a renderer imports
// must not reach main implementations, and every capability's root module imports `Capability.ts`
// to define its contract, so `serve` living there would pull the server into every renderer bundle.
//
// A per-owner capability (a window's controls, a guest's tab) carries its owner's close signal.
// When it does, the owner is hosted in a child scope that the signal closes, so closing the window
// or guest also closes the served `Binding.Owner` and drops its connections.
export const serve = <Rpcs extends Rpc.Any, Key extends string>(
  capability: Capability<Rpcs, Key>,
): Effect.Effect<Owner<Rpcs>, SewedError, Capability<Rpcs, Key> | MainContext | Scope.Scope> =>
  Effect.gen(function* () {
    const shape = yield* capability;
    const closeSignal = signalOf(shape);
    const table = bindingTable<Rpcs, Operations<Rpcs>>(shape);
    const handlers = Layer.effectContext(
      Effect.map(Effect.context<never>(), (context) =>
        dynamicHandlers(capability.protocol, context, (tag) => {
          const method = table[tag];
          return (
            method ??
            (() =>
              Effect.fail(
                new SewedError({
                  code: "Protocol",
                  message: "Missing operation " + tag + " on capability " + capability.key,
                }),
              ))
          );
        }),
      ),
    );
    if (closeSignal === undefined) {
      return yield* host(capability.protocol, handlers);
    }
    // The watcher lives in the caller's scope, not the one it closes, so closing the owner's
    // scope never interrupts the fiber that is closing it.
    const outer = yield* Effect.scope;
    const serveScope = yield* Scope.fork(outer);
    const owner = yield* host(capability.protocol, handlers).pipe(Scope.provide(serveScope));
    yield* closeSignal.pipe(
      Effect.andThen(Scope.close(serveScope, Exit.void)),
      Effect.forkIn(outer),
    );
    return owner;
  });
