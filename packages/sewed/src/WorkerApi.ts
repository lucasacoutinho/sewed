import type { Rpc, RpcGroup } from "effect/rpc";
import type { Declaration } from "./Binding.ts";
import type { ClientContext, WorkerContext } from "./RuntimeContext.ts";
import type { HandlerLayer } from "./internal/HandlerLayer.ts";
import { define as defineWorker, entry, threadId } from "./Worker.ts";
import type { Definition, Entry } from "./Worker.ts";
import { registerWorkerBoot } from "./internal/worker-boot.ts";

export { entry, threadId };
export type { Definition, Entry };

export function define<Rpcs extends Rpc.Any, E>(
  protocol: RpcGroup.RpcGroup<Rpcs>,
  handlers: HandlerLayer<Rpcs, E, WorkerContext>,
): Definition<Rpcs, never>;
export function define<Rpcs extends Rpc.Any, E, Keys extends string>(
  protocol: RpcGroup.RpcGroup<Rpcs>,
  handlers: HandlerLayer<Rpcs, E, WorkerContext | ClientContext>,
  options: { readonly bindings: ReadonlyArray<Declaration<Keys>> },
): Definition<Rpcs, Keys>;
export function define<Rpcs extends Rpc.Any, E, Keys extends string>(
  protocol: RpcGroup.RpcGroup<Rpcs>,
  handlers: HandlerLayer<Rpcs, E, WorkerContext | ClientContext>,
  options: { readonly bindings: ReadonlyArray<Declaration<Keys>> } = { bindings: [] },
): Definition<Rpcs, Keys> {
  registerWorkerBoot();
  return defineWorker(protocol, handlers, options);
}
