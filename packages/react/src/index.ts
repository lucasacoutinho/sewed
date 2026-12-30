import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import type { DependencyList, ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { Scope, Stream } from "effect";
import { Cause, Context, Effect } from "effect";
import { Binding, Capability, ClientContext, SewedError } from "@sewed/core";
import type { RendererContext } from "@sewed/core";
import type { Rpc } from "effect/rpc";
import { make as actionMake, invocation } from "./internal/Action.ts";
import type { ActionServices, Services, State as ActionState } from "./internal/Action.ts";
import { staticStore, documentStore as connectionDocumentStore } from "./internal/Connection.ts";
import type {
  RuntimeStore as ConnectionRuntimeStore,
  RuntimeState as ConnectionRuntimeState,
} from "./internal/Connection.ts";
import { make as resourceMake } from "./internal/Resource.ts";
import type { State as ResourceState } from "./internal/Resource.ts";
import { storeSelector } from "./internal/Store.ts";
import type { Subscribable } from "./internal/Store.ts";
import { make as streamOwnerMake } from "./internal/Stream.ts";
import type { State as StreamOwnerState } from "./internal/Stream.ts";

export type { ActionServices, State as ActionState } from "./internal/Action.ts";
export type { State as StreamState } from "./internal/Stream.ts";
export type { State as ResourceState } from "./internal/Resource.ts";
export type ResourceServices = ClientContext | RendererContext;
export type { RuntimeState, RuntimeStore } from "./internal/Connection.ts";
export { connect, documentStore } from "./internal/Connection.ts";

const detachedStore = staticStore({
  status: "unavailable",
  cause: Cause.fail(new Error("No Sewed runtime is provided to this React tree")),
});
const StatusStore = createContext<ConnectionRuntimeStore>(detachedStore);

/** Mounts a root for the caller's scope. Selectors resolve when the Effect executes. */
export const mount = (
  container: Element | string,
  children: ReactNode,
): Effect.Effect<void, SewedError, ActionServices> =>
  Effect.gen(function* () {
    const context = yield* Effect.context<Services>();
    const store = staticStore({ status: "ready" }, context);
    const root = yield* Effect.acquireRelease(
      Effect.try({
        try: () => {
          const element =
            typeof container === "string" ? document.querySelector(container) : container;
          if (element === null) {
            throw new SewedError({
              code: "Startup",
              message: `React mount container was not found: ${container}`,
            });
          }
          return createRoot(element);
        },
        catch: (cause) =>
          cause instanceof SewedError
            ? cause
            : new SewedError({ code: "Startup", message: "Could not mount the React root", cause }),
      }),
      (root) => Effect.sync(() => root.unmount()),
    );
    yield* Effect.sync(() => {
      root.render(createElement(StatusStore.Provider, { value: store }, children));
    });
  });

/**
 * Provides a connected runtime to a React tree the application already owns. `store` is
 * optional: omitted, this reads `documentStore()` — the store `connect` last registered for this
 * document, or the static `unavailable` store when nothing has. Every hook memoizes on the store
 * itself, which is stable across connecting, ready and unavailable, so no hook below this
 * provider ever remounts as the runtime arrives or goes away.
 */
export const RuntimeProvider = ({
  store,
  children,
}: {
  readonly store?: ConnectionRuntimeStore;
  readonly children?: ReactNode;
}) => createElement(StatusStore.Provider, { value: store ?? connectionDocumentStore() }, children);

/** The state of the runtime this tree was given: always ready under `mount`. */
export const useRuntimeStatus = (): ConnectionRuntimeState => {
  const store = useContext(StatusStore);
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
};

export const useClient = <Rpcs extends Rpc.Any>(
  slot: Binding.Slot<Rpcs>,
  options: { readonly connection?: Binding.Connection } = {},
): Binding.Client<Rpcs> => {
  const store = useContext(StatusStore);
  const connection = options.connection ?? "shared";
  return useMemo(
    () =>
      Binding.pending(slot, {
        context: Effect.map(store.runtime, (context) => Context.get(context, ClientContext)),
        connection,
      }),
    [store, slot, connection],
  );
};

/**
 * Acquires a stable handle to a capability's operations over the connected runtime. Unlike
 * {@link useClient}, operations carry no `ClientContext` or `Scope` requirements.
 */
export const useCapability = <Rpcs extends Rpc.Any, Key extends string>(
  capability: Capability.Capability<Rpcs, Key>,
  options: { readonly connection?: Binding.Connection } = {},
): Capability.Operations<Rpcs> => {
  const store = useContext(StatusStore);
  const connection = options.connection ?? "shared";
  return useMemo(
    () =>
      Capability.pending(capability, {
        context: Effect.map(store.runtime, (context) => Context.get(context, ClientContext)),
        connection,
      }),
    [store, capability, connection],
  );
};

export const useAction = <Args extends ReadonlyArray<unknown>, A, E>(
  factory: (...args: Args) => Effect.Effect<A, E, ActionServices>,
  options: {
    readonly mode?: "latest" | "exhaust";
    /**
     * Retains the invocation's scope after success until the next run, cancel, or unmount.
     * Defaults to `false`, closing the invocation's scope as soon as it settles.
     */
    readonly retainScope?: boolean;
  } = {},
): ActionState<A, E> & {
  readonly run: (...args: Args) => void;
  readonly cancel: () => void;
} => {
  const runtimeStore = useContext(StatusStore);
  const store = useMemo(() => actionMake<A, E>(runtimeStore), [runtimeStore]);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const mode = options.mode ?? "latest";
  const retainScope = options.retainScope ?? false;
  const run = useCallback(
    (...args: Args) => store.run(() => invocation(factory(...args), retainScope), mode),
    [store, factory, mode, retainScope],
  );
  return { ...state, run, cancel: store.cancel };
};

const useStore = <T extends Subscribable>(
  key: object,
  dependencies: DependencyList,
  create: () => T,
): T => {
  const select = useMemo(() => storeSelector<T>(), []);
  return select(key, dependencies, create);
};

export const useStream = <A, E>(
  factory: () => Stream.Stream<A, E, ActionServices>,
  dependencies: DependencyList,
): StreamOwnerState<A, E> => {
  const runtimeStore = useContext(StatusStore);
  const store = useStore(runtimeStore, dependencies, () =>
    streamOwnerMake<A, E>(runtimeStore, factory),
  );
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
};

export const useResource = <A, E>(
  factory: () => Effect.Effect<A, E, ResourceServices | Scope.Scope>,
  dependencies: DependencyList,
): ResourceState<A, E> & { readonly release: () => void; readonly reload: () => void } => {
  const runtimeStore = useContext(StatusStore);
  const owner = useMemo(() => resourceMake<A, E, Services>(runtimeStore), [runtimeStore]);
  const store = useStore(owner, dependencies, () => owner.createStore(factory));
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return { ...state, release: store.release, reload: store.reload };
};
