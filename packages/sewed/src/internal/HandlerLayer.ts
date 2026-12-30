import { Context } from "effect";
import type { DynamicResult } from "../Binding.ts";
import type { Layer } from "effect";
import type { Rpc, RpcGroup } from "effect/rpc";
import type { HandlerServices } from "../Runtime.ts";

// Extract requirements before blocking inference; wrapping Rpcs can suppress union distribution.
// `Capability.Handlers` is this type's public name, for a function that takes a host as a
// parameter.
export type HandlerLayer<Rpcs extends Rpc.Any, E, R> =
  | Layer.Layer<NoInfer<HandlerServices<Rpcs>>, E, R>
  | ((
      implement: NoInfer<RpcGroup.RpcGroup<Rpcs>["toLayer"]>,
    ) => Layer.Layer<NoInfer<HandlerServices<Rpcs>>, E, R>);

export const handlerLayer = <Rpcs extends Rpc.Any, E, R>(
  protocol: RpcGroup.RpcGroup<Rpcs>,
  handlers: HandlerLayer<Rpcs, E, R>,
): Layer.Layer<HandlerServices<Rpcs>, E, R> =>
  typeof handlers === "function" ? handlers(protocol.toLayer.bind(protocol)) : handlers;

// Effect stores one Rpc.Handler per RPC key. These handlers are selected by tag
// and receive their services at dispatch. Capabilities reject middleware at
// definition time, and Remote supplies its own middleware and lease services.
export const dynamicHandlers = <Rpcs extends Rpc.Any>(
  protocol: RpcGroup.RpcGroup<Rpcs>,
  context: Context.Context<never>,
  handlerFor: (
    tag: string,
  ) => (
    input: unknown,
    metadata: Parameters<Rpc.Handler<string>["handler"]>[1],
  ) => DynamicResult | Rpc.Wrapper<DynamicResult>,
) => {
  const entries = new Map<
    string,
    {
      readonly tag: string;
      readonly handler: ReturnType<typeof handlerFor>;
      readonly context: Context.Context<never>;
    }
  >();
  for (const [tag, rpc] of protocol.requests) {
    entries.set(rpc.key, { tag, handler: handlerFor(tag), context });
  }
  return Context.makeUnsafe<HandlerServices<Rpcs>>(entries);
};
