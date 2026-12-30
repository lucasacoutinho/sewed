import assert from "node:assert/strict";
import { test } from "node:test";
import { Cause, Context, Effect } from "effect";
import { Renderer, RendererContext, SewedError } from "@sewed/core";
import { watchUnavailable } from "../src/internal/Connection.ts";
import type { RuntimeState } from "../src/internal/Connection.ts";
import { connect } from "../src/index.ts";

const waitFor = async (predicate: () => boolean, description: string): Promise<void> => {
  const deadline = Date.now() + 2000;
  while (!predicate()) {
    if (Date.now() >= deadline) {
      throw new Error(`Timed out waiting for ${description}`);
    }
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 2);
    });
  }
};

const entry = Renderer.entry(new URL("http://localhost/"), { bindings: [] });
const installWindow = (value: object) => {
  Object.defineProperty(globalThis, "window", { value, configurable: true, writable: true });
};
const listeners = { addEventListener: () => {}, removeEventListener: () => {} };

void test("a page without the Sewed preload reports unavailable with its cause", async () => {
  installWindow({ ...listeners });
  const store = connect(entry);
  await waitFor(() => store.getSnapshot().status === "unavailable", "unavailable state");
  const state = store.getSnapshot();
  assert.equal(state.status, "unavailable");
  if (state.status === "unavailable") {
    assert.match(Cause.pretty(state.cause), /Sewed preload is missing/);
  }
});

void test("a bound page reports ready, notifies subscribers, and disconnects when closed", async () => {
  const disconnected: Array<string> = [];
  installWindow({
    ...listeners,
    sewed: {
      hello: async () => ({ session: "s1", runtimeId: "r1", tracing: false, bindings: [] }),
      disconnect: (session: string) => disconnected.push(session),
      open: async () => undefined,
      observe: async () => undefined,
      close: () => {},
      subscribe: () => () => {},
      pathOf: () => "",
    },
  });
  const store = connect(entry);
  assert.equal(store.getSnapshot().status, "connecting");
  let notified = 0;
  const stop = store.subscribe(() => {
    notified += 1;
  });
  await waitFor(() => store.getSnapshot().status === "ready", "ready state");
  assert.ok(notified >= 1, "subscribers hear the ready state");
  store.close();
  await waitFor(() => disconnected.length === 1, "bridge disconnect");
  assert.deepEqual(disconnected, ["s1"]);
  stop();
});

const noop = (): void => {};
const helloResult = { session: "s1", runtimeId: "r1", tracing: false, bindings: [] };
const bridge = (hello: () => Promise<typeof helloResult>) => ({
  ...listeners,
  sewed: {
    hello,
    disconnect: () => {},
    open: async () => undefined,
    observe: async () => undefined,
    close: () => {},
    subscribe: () => () => {},
    pathOf: () => "",
  },
});
const closedFailure = (error: unknown) => error instanceof SewedError && error.code === "Closed";

void test("a stale connection unsubscribe does not remove the current listener", async () => {
  installWindow(bridge(async () => helloResult));
  const store = connect(entry);
  await waitFor(() => store.getSnapshot().status === "ready", "ready state");
  let notified = 0;
  const listener = () => {
    notified += 1;
  };
  const oldStop = store.subscribe(listener);
  oldStop();
  const stop = store.subscribe(listener);
  oldStop();
  store.close();
  await waitFor(() => store.getSnapshot().status === "unavailable", "closed state");
  assert.equal(notified, 1);
  stop();
});

void test("run executes an effect with the connected renderer runtime", async () => {
  installWindow(bridge(async () => helloResult));
  const store = connect(entry);
  await waitFor(() => store.getSnapshot().status === "ready", "ready state");
  assert.equal(
    await store.run(Effect.andThen(RendererContext, Effect.succeed("renderer"))),
    "renderer",
  );
  await assert.rejects(store.run(Effect.fail(new Error("boom"))), /boom/);
  store.close();
});

void test("run waits while the handshake is still in progress", async () => {
  let answer: (value: typeof helloResult) => void = noop;
  let asked = false;
  installWindow(
    bridge(
      () =>
        new Promise((resolve) => {
          asked = true;
          answer = resolve;
        }),
    ),
  );
  const store = connect(entry);
  const pending = store.run(Effect.succeed("after ready"));
  await waitFor(() => asked, "handshake request");
  assert.equal(store.getSnapshot().status, "connecting");
  answer(helloResult);
  assert.equal(await pending, "after ready");
  store.close();
});

void test("run rejects with Closed when the page has no Sewed preload", async () => {
  installWindow({ ...listeners });
  const store = connect(entry);
  await assert.rejects(store.run(Effect.succeed(1)), closedFailure);
});

void test("run rejects with Closed after the store closes", async () => {
  installWindow(bridge(async () => helloResult));
  const store = connect(entry);
  await waitFor(() => store.getSnapshot().status === "ready", "ready state");
  store.close();
  await waitFor(() => store.getSnapshot().status === "unavailable", "closed state");
  await assert.rejects(store.run(Effect.succeed(1)), closedFailure);
});

void test("closing a connected renderer interrupts pending plain run work and releases its scope", async () => {
  installWindow(bridge(async () => helloResult));
  const store = connect(entry);
  await waitFor(() => store.getSnapshot().status === "ready", "ready state");
  let released = false;
  const pending = store.run(
    Effect.acquireRelease(Effect.void, () =>
      Effect.sync(() => {
        released = true;
      }),
    ).pipe(Effect.andThen(Effect.never)),
  );
  const rejected = assert.rejects(pending, closedFailure);
  store.close();
  await rejected;
  assert.equal(released, true);
});

void test("store.runtime succeeds at once once the store is ready", async () => {
  installWindow(bridge(async () => helloResult));
  const store = connect(entry);
  await waitFor(() => store.getSnapshot().status === "ready", "ready state");
  const context = await Effect.runPromise(store.runtime);
  assert.doesNotThrow(() => Context.get(context, RendererContext));
  store.close();
});

void test("store.runtime waits while connecting and succeeds once the handshake resolves", async () => {
  let answer: (value: typeof helloResult) => void = noop;
  let asked = false;
  installWindow(
    bridge(
      () =>
        new Promise((resolve) => {
          asked = true;
          answer = resolve;
        }),
    ),
  );
  const store = connect(entry);
  const pending = Effect.runPromise(store.runtime);
  await waitFor(() => asked, "handshake request");
  assert.equal(store.getSnapshot().status, "connecting");
  answer(helloResult);
  const context = await pending;
  assert.doesNotThrow(() => Context.get(context, RendererContext));
  store.close();
});

void test("store.runtime fails Closed with the cause when the store is unavailable", async () => {
  installWindow({ ...listeners });
  const store = connect(entry);
  await assert.rejects(Effect.runPromise(store.runtime), closedFailure);
});

void test("watchUnavailable checks after subscribing and reports a terminal snapshot once", () => {
  const cause = Cause.fail(new Error("already closed"));
  const state: RuntimeState = { status: "unavailable", cause };
  let subscribed = false;
  let unsubscribed = 0;
  const received: Array<Cause.Cause<unknown>> = [];
  const store = {
    getSnapshot: () => state,
    subscribe: (_listener: () => void) => {
      subscribed = true;
      return () => {
        unsubscribed += 1;
      };
    },
  };

  const stop = watchUnavailable(store, (failure) => received.push(failure));
  assert.equal(subscribed, true);
  assert.deepEqual(received, [cause]);
  stop();
  stop();
  assert.equal(unsubscribed, 1);
});

void test("runtime loss during subscribe cannot notify twice or reenter after stop", () => {
  const cause = Cause.fail("lost");
  let notify: () => void = noop;
  let calls = 0;
  let stops = 0;
  const stop = watchUnavailable(
    {
      getSnapshot: () => ({ status: "unavailable", cause }),
      subscribe: (listener) => {
        notify = listener;
        listener();
        return () => {
          stops++;
          listener();
        };
      },
    },
    () => {
      calls++;
      notify();
    },
  );
  stop();
  stop();
  notify();
  assert.deepEqual({ calls, stops }, { calls: 1, stops: 1 });
});

void test("watchUnavailable observes a later transition and unsubscribes", () => {
  let state: RuntimeState = { status: "connecting" };
  let notify: () => void = noop;
  let unsubscribed = false;
  const cause = Cause.fail(new Error("closed after binding"));
  const store = {
    getSnapshot: () => state,
    subscribe: (listener: () => void) => {
      notify = listener;
      return () => {
        unsubscribed = true;
      };
    },
  };
  const received: Array<Cause.Cause<unknown>> = [];

  const stop = watchUnavailable(store, (failure) => received.push(failure));
  assert.deepEqual(received, []);
  state = { status: "unavailable", cause };
  notify();
  notify();
  assert.deepEqual(received, [cause]);
  stop();
  assert.equal(unsubscribed, true);
});

void test("run(effect, { signal }) interrupts the fiber it started; the host finalizer runs", async () => {
  installWindow(bridge(async () => helloResult));
  const store = connect(entry);
  await waitFor(() => store.getSnapshot().status === "ready", "ready state");
  let acquired = false;
  let released = false;
  const controller = new AbortController();
  const held = Effect.acquireRelease(
    Effect.sync(() => {
      acquired = true;
      return "resource";
    }),
    () =>
      Effect.sync(() => {
        released = true;
      }),
  ).pipe(Effect.andThen(Effect.never));
  const pending = store.run(held, { signal: controller.signal });
  await waitFor(() => acquired, "resource acquisition");
  controller.abort();
  await assert.rejects(pending, /interrupt/i);
  await waitFor(() => released, "host finalizer");
  store.close();
});

void test("run(effect, { signal }) with an already-aborted signal never runs the effect", async () => {
  installWindow(bridge(async () => helloResult));
  const store = connect(entry);
  await waitFor(() => store.getSnapshot().status === "ready", "ready state");
  let ran = false;
  const controller = new AbortController();
  controller.abort();
  const pending = store.run(
    Effect.sync(() => {
      ran = true;
    }),
    { signal: controller.signal },
  );
  await assert.rejects(pending, /interrupt/i);
  assert.equal(ran, false, "the effect's body never ran");
  store.close();
});

void test("run(effect, { signal }) removes its abort listener once the fiber settles on its own", async () => {
  installWindow(bridge(async () => helloResult));
  const store = connect(entry);
  await waitFor(() => store.getSnapshot().status === "ready", "ready state");

  // Observe listener registration and removal on a real never-aborted AbortSignal — the same
  // shape a long-lived AbortController's signal has across many run() calls over a component's
  // lifetime (a realistic pattern, and the one the leak showed up under).
  const added: Array<EventListenerOrEventListenerObject> = [];
  const removed: Array<EventListenerOrEventListenerObject> = [];
  const controller = new AbortController();
  const { signal } = controller;
  const originalAdd = signal.addEventListener.bind(signal);
  const originalRemove = signal.removeEventListener.bind(signal);
  const target: EventTarget = signal;
  target.addEventListener = (type, handler, options) => {
    assert.ok(handler);
    added.push(handler);
    originalAdd(type, handler, options);
  };
  target.removeEventListener = (type, handler, options) => {
    assert.ok(handler);
    removed.push(handler);
    originalRemove(type, handler, options);
  };

  await store.run(Effect.succeed(1), { signal });
  assert.equal(added.length, 1, "run registered exactly one abort listener");
  assert.equal(removed.length, 1, "the fiber's own settlement removed it — nothing is left behind");
  assert.equal(
    added[0],
    removed[0],
    "the exact handler that was added is the one removed, so a later abort on this signal " +
      "reaches no fiber: a real EventTarget never invokes a handler once removeEventListener " +
      "named it",
  );
  store.close();
});
