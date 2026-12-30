import { Effect } from "effect";
import type { Rpc, RpcGroup } from "effect/rpc";
import type { Declaration } from "./Binding.ts";
import { UtilityContext } from "./RuntimeContext.ts";
import type { ClientContext } from "./RuntimeContext.ts";
import type { HandlerLayer } from "./internal/HandlerLayer.ts";
import { ownerDefinitions } from "./internal/OwnerDefinitions.ts";

declare const definitionType: unique symbol;

export interface Definition<Rpcs extends Rpc.Any, Keys extends string = never> {
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  readonly [definitionType]: { readonly rpcs: (rpc: Rpcs) => Rpcs; readonly keys: Keys };
}

/**
 * The entry's declared dependency keys. Defaults to `never` (no dependencies), so `Utility.spawn`
 * checks bindings at compile time by default.
 */
export interface Entry<Rpcs extends Rpc.Any, Keys extends string = never> {
  readonly url: URL;
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  readonly bindings: ReadonlyArray<Declaration<Keys>>;
}

export type DefinitionRpcs<D> = D extends Definition<infer Rpcs, infer _Keys> ? Rpcs : never;
export type DefinitionKeys<D> = D extends Definition<infer _Rpcs, infer Keys> ? Keys : never;

const registry = ownerDefinitions<UtilityContext>("Utility");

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
): Pick<Definition<Rpcs, Keys>, "protocol"> {
  // Registration establishes the opaque brand for this runtime and these binding keys.
  return registry.define(protocol, handlers, options.bindings);
}

export function entry<Rpcs extends Rpc.Any>(
  url: URL,
  protocol: RpcGroup.RpcGroup<Rpcs>,
): Entry<Rpcs, never>;
export function entry<Rpcs extends Rpc.Any, Keys extends string>(
  url: URL,
  protocol: RpcGroup.RpcGroup<Rpcs>,
  options: { readonly bindings: ReadonlyArray<Declaration<Keys>> },
): Entry<Rpcs, Keys>;
/** Types the entry from the utility module without importing it into main. */
export function entry<Module extends { readonly default: unknown }>(
  url: URL,
  protocol: RpcGroup.RpcGroup<DefinitionRpcs<Module["default"]>>,
): Entry<DefinitionRpcs<Module["default"]>, DefinitionKeys<Module["default"]>>;
export function entry<Rpcs extends Rpc.Any, Keys extends string>(
  url: URL,
  protocol: RpcGroup.RpcGroup<Rpcs>,
  options: { readonly bindings: ReadonlyArray<Declaration<Keys>> } = { bindings: [] },
): Entry<Rpcs, Keys> {
  return { url, protocol, bindings: options.bindings };
}

export const start = registry.start;

export const processId = Effect.map(UtilityContext, (utility) => utility.processId);
