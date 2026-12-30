/**
 * A listener set for an external store. Subscribing a listener already present does nothing, and
 * each unsubscribe works once, so `first` and `last` bracket the span the set is non-empty.
 */
export const subscribers = (
  lifecycle: { readonly first?: () => void; readonly last?: () => void } = {},
) => {
  const listeners = new Set<() => void>();
  return {
    notify: (): void => {
      for (const listener of listeners) {
        listener();
      }
    },
    subscribe: (listener: () => void): (() => void) => {
      if (listeners.has(listener)) {
        return () => {};
      }
      let subscribed = true;
      listeners.add(listener);
      if (listeners.size === 1) {
        lifecycle.first?.();
      }
      return () => {
        if (!subscribed) {
          return;
        }
        subscribed = false;
        listeners.delete(listener);
        if (listeners.size === 0) {
          lifecycle.last?.();
        }
      };
    },
  };
};

export const make = <A>(initial: A, activate: (publish: (value: A) => void) => () => void) => {
  let snapshot = initial;
  let stop: (() => void) | undefined;
  const publish = (value: A) => {
    snapshot = value;
    listeners.notify();
  };
  const listeners = subscribers({
    first: () => {
      stop = activate(publish);
    },
    last: () => {
      stop?.();
      stop = undefined;
      snapshot = initial;
    },
  });
  return { getSnapshot: () => snapshot, publish, subscribe: listeners.subscribe };
};

export interface Subscribable {
  readonly subscribe: (listener: () => void) => () => void;
}

// A render may be abandoned. Only a subscription commits a store for reuse by
// the next render. Comparing the supplied dependency list avoids depending on
// the identity of the list or on a caller’s inline factory.
export const storeSelector = <T extends Subscribable>() => {
  let committed:
    | { readonly key: object; readonly dependencies: ReadonlyArray<unknown>; readonly store: T }
    | undefined;
  return (key: object, dependencies: ReadonlyArray<unknown>, create: () => T): T => {
    if (
      committed?.key === key &&
      committed.dependencies.length === dependencies.length &&
      committed.dependencies.every((item, index) => Object.is(item, dependencies[index]))
    ) {
      return committed.store;
    }
    const store = create();
    const snapshot = [...dependencies];
    const selected = {
      ...store,
      subscribe: (listener: () => void) => {
        committed = { key, dependencies: snapshot, store: selected };
        return store.subscribe(listener);
      },
    };
    return selected;
  };
};
