import type { Rpc, RpcGroup } from "effect/rpc";
import type { Declaration } from "./Binding.ts";
import type { ClientContext, UtilityContext } from "./RuntimeContext.ts";
import type { HandlerLayer } from "./internal/HandlerLayer.ts";
import { define as defineUtility, entry, processId } from "./Utility.ts";
import type { Definition, Entry } from "./Utility.ts";
import { registerSubprocessUtilityBoot } from "./internal/subprocess-utility-boot.ts";
import { registerElectronUtilityBoot } from "./internal/utility-boot.ts";

export { entry, processId };
export type { Definition, Entry };

export function define<Rpcs extends Rpc.Any, E>(
  protocol: RpcGroup.RpcGroup<Rpcs>,
  handlers: HandlerLayer<Rpcs, E, UtilityContext>,
): Definition<Rpcs, never>;
export function define<Rpcs extends Rpc.Any, E, Keys extends string>(
  protocol: RpcGroup.RpcGroup<Rpcs>,
  handlers: HandlerLayer<Rpcs, E, UtilityContext | ClientContext>,
  options: { readonly bindings: ReadonlyArray<Declaration<Keys>> },
): Definition<Rpcs, Keys>;
export function define<Rpcs extends Rpc.Any, E, Keys extends string>(
  protocol: RpcGroup.RpcGroup<Rpcs>,
  handlers: HandlerLayer<Rpcs, E, UtilityContext | ClientContext>,
  options: { readonly bindings: ReadonlyArray<Declaration<Keys>> } = { bindings: [] },
): Definition<Rpcs, Keys> {
  registerSubprocessUtilityBoot();
  registerElectronUtilityBoot();
  return defineUtility(protocol, handlers, options);
}
