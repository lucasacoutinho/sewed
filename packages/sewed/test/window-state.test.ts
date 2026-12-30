import assert from "node:assert/strict";
import { test } from "node:test";
import { Cause, Deferred, Effect, Layer, Schema, Stream } from "effect";
import type { RpcGroup } from "effect/rpc";
import {
  to as bindingTo,
  layer as bindingLayer,
  slot as bindingSlot,
} from "../src/PublicBinding.ts";
import { serve, client as capabilityClient, withKey } from "../src/internal/CapabilityServe.ts";
import type { Operations } from "../src/internal/CapabilityServe.ts";
import { MainContext } from "../src/RuntimeContext.ts";
import { SewedError } from "../src/SewedError.ts";
import { main } from "../src/Testing.ts";
import { State, protocol as windowControlsProtocol, capability } from "../src/WindowControls.ts";
import { native } from "../src/internal/WindowControls.ts";
import type { Contents, Core } from "../src/internal/WindowControls.ts";

const bounds = { x: 10, y: 20, width: 800, height: 600 };
const state = {
  bounds,
  normalBounds: bounds,
  contentBounds: { x: 10, y: 48, width: 800, height: 572 },
  visible: true,
  focused: true,
  minimized: false,
  maximized: false,
  fullScreen: false,
  simpleFullScreen: false,
  title: "Sewed",
  alwaysOnTop: false,
  opacity: 1,
  resizable: true,
  movable: true,
  minimizable: true,
  maximizable: true,
  closable: true,
  fullScreenable: true,
  menuBarVisible: true,
  kiosk: false,
};

void test("window state carries the content area bounds", () => {
  const decoded = Schema.decodeSync(State)(state);
  assert.deepEqual(decoded.contentBounds, state.contentBounds);
  const { contentBounds: _contentBounds, ...withoutContentBounds } = state;
  assert.equal(Schema.decodeUnknownExit(State)(withoutContentBounds)._tag, "Failure");
});

// A window stands in for the one the capability is served for. `native` takes this structure, so
// the rules a renderer meets are exercised here without Electron and without a desktop.
const searchResults = [
  { activeMatchOrdinal: 1, matches: 2, selectionArea: bounds, finalUpdate: false },
  { activeMatchOrdinal: 2, matches: 2, selectionArea: bounds, finalUpdate: true },
];

const page = (calls: Array<string>): Contents<never> => ({
  zoom: Stream.make({ factor: 1 }),
  setZoom: (factor) =>
    Effect.sync(() => {
      calls.push(`setZoom:${factor}`);
    }),
  audio: Stream.make({ muted: false, audible: false }),
  setAudioMuted: (muted) =>
    Effect.sync(() => {
      calls.push(`setAudioMuted:${muted}`);
    }),
  history: Stream.make({ index: 0, entries: [], canGoBack: false, canGoForward: false }),
  back: Effect.sync(() => {
    calls.push("back");
    return { status: "ready" as const, url: "http://localhost/", processId: 1, httpStatus: 200 };
  }),
  forward: Effect.sync(() => {
    calls.push("forward");
    return { status: "ready" as const, url: "http://localhost/", processId: 1, httpStatus: 200 };
  }),
  find: (text) =>
    Effect.suspend(() => {
      calls.push(`find:${text}`);
      return Effect.succeed({
        results: Stream.fromIterable(searchResults),
        next: () => Effect.void,
        stop: () => Effect.void,
      });
    }),
  findNext: () => Effect.void,
  stopFind: () => Effect.void,
});

const closedError = () => new SewedError({ code: "Closed", message: "Window is closed" });

const fakeWindow = (title: string, options: { readonly page?: boolean } = {}) => {
  const calls: Array<string> = [];
  let closed = false;
  let current: State = { ...state, title };
  const command = (name: string, apply: () => void = () => {}) =>
    Effect.suspend(() => {
      if (closed) {
        return Effect.fail(closedError());
      }
      calls.push(name);
      apply();
      return Effect.void;
    });
  const contents = options.page === false ? undefined : page(calls);
  const core: Core<never> = {
    show: command("show"),
    showInactive: command("showInactive"),
    hide: command("hide"),
    focus: command("focus"),
    minimize: command("minimize"),
    maximize: command("maximize"),
    restore: command("restore"),
    close: command("close", () => {
      closed = true;
    }),
    setBounds: (update) => command(`setBounds:${update.width ?? "-"}`),
    setFullScreen: (fullScreen) => command(`setFullScreen:${fullScreen}`),
    setSimpleFullScreen: (simpleFullScreen) =>
      command(`setSimpleFullScreen:${simpleFullScreen}`, () => {
        current = { ...current, simpleFullScreen };
      }),
    setTitle: (next) =>
      command(`setTitle:${next}`, () => {
        current = { ...current, title: next };
      }),
    setAlwaysOnTop: (alwaysOnTop, level) =>
      command(`setAlwaysOnTop:${alwaysOnTop}:${level ?? "-"}`),
    setOpacity: (opacity) => command(`setOpacity:${opacity}`),
    setProgress: (progress, mode) => command(`setProgress:${progress}:${mode ?? "-"}`),
    flash: (flash) => command(`flash:${flash}`),
    current: Effect.suspend(() => (closed ? Effect.fail(closedError()) : Effect.succeed(current))),
    state: Stream.unwrap(
      Effect.suspend(() =>
        closed ? Effect.fail(closedError()) : Effect.succeed(Stream.make(current)),
      ),
    ),
    ...(contents === undefined ? null : { webContents: contents }),
  };
  return {
    core,
    calls,
    close: () => {
      closed = true;
    },
  };
};

type Client = Operations<RpcGroup.Rpcs<typeof windowControlsProtocol>>;

/** Serves one window's capability and reaches it the way a bound renderer does. */
const withClient = <A, E>(
  window: Core<never>,
  use: (controls: Client) => Effect.Effect<A, E, never>,
) =>
  Effect.runPromiseExit(
    Effect.scoped(
      Effect.gen(function* () {
        const owner = yield* serve(capability);
        const bound = bindingTo(capability.slot, owner);
        return yield* Effect.gen(function* () {
          const controls = yield* capability;
          return yield* use(controls);
        }).pipe(
          Effect.provide(Layer.provideMerge(capabilityClient(capability), bindingLayer([bound]))),
        );
      }).pipe(Effect.provide(Layer.provideMerge(native(window), main))),
    ),
  );

const codeOf = (exit: { readonly _tag: string; readonly cause?: Cause.Cause<unknown> }) => {
  if (exit._tag !== "Failure" || exit.cause === undefined) {
    return undefined;
  }
  const error = Cause.squash(exit.cause);
  return error instanceof SewedError ? error.code : undefined;
};

void test("a served window capability drives the window it was built for", async () => {
  const window = fakeWindow("First");
  const exit = await withClient(window.core, (controls) =>
    Effect.gen(function* () {
      yield* controls.show();
      yield* controls.setTitle({ title: "Renamed" });
      yield* controls.setBounds({ width: 640 });
      yield* controls.maximize();
      const snapshot = yield* controls.current();
      const observed = yield* Stream.runCollect(Stream.take(controls.state(), 1));
      return [snapshot.title, [...observed][0]?.title] as const;
    }),
  );
  assert.equal(exit._tag, "Success");
  if (exit._tag === "Success") {
    assert.deepEqual(exit.value, ["Renamed", "Renamed"]);
  }
  assert.deepEqual(window.calls, ["show", "setTitle:Renamed", "setBounds:640", "maximize"]);
});

void test("setSimpleFullScreen reaches the handle through the controls protocol and its state reflects it", async () => {
  const window = fakeWindow("First");
  const exit = await withClient(window.core, (controls) =>
    Effect.gen(function* () {
      yield* controls.setSimpleFullScreen({ simpleFullScreen: true });
      const snapshot = yield* controls.current();
      return snapshot.simpleFullScreen;
    }),
  );
  assert.equal(exit._tag, "Success");
  if (exit._tag === "Success") {
    assert.equal(exit.value, true);
  }
  assert.deepEqual(window.calls, ["setSimpleFullScreen:true"]);
});

void test("a non-boolean simpleFullScreen payload is refused before it reaches the handle", async () => {
  const window = fakeWindow("First");
  const exit = await withClient(window.core, (controls) =>
    // @ts-expect-error The RPC boundary must reject string booleans from JavaScript too.
    controls.setSimpleFullScreen({ simpleFullScreen: "true" }),
  );
  assert.equal(codeOf(exit), "Protocol");
  assert.deepEqual(window.calls, []);
});

void test("two windows are two owners, and each client drives only its own", async () => {
  const first = fakeWindow("First");
  const second = fakeWindow("Second");
  const owners = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const one = yield* serve(capability).pipe(Effect.provide(native(first.core)));
        const two = yield* serve(capability).pipe(Effect.provide(native(second.core)));
        return [one.id, two.id] as const;
      }).pipe(Effect.provide(main)),
    ),
  );
  assert.notEqual(owners[0], owners[1]);
  await withClient(first.core, (controls) => controls.minimize());
  await withClient(second.core, (controls) => controls.maximize());
  assert.deepEqual(first.calls, ["minimize"]);
  assert.deepEqual(second.calls, ["maximize"]);
});

void test("a closed window's client fails with Closed", async () => {
  const window = fakeWindow("First");
  window.close();
  assert.equal(codeOf(await withClient(window.core, (controls) => controls.show())), "Closed");
  assert.equal(codeOf(await withClient(window.core, (controls) => controls.current())), "Closed");
  assert.equal(
    codeOf(await withClient(window.core, (controls) => Stream.runCollect(controls.state()))),
    "Closed",
  );
  assert.deepEqual(window.calls, []);
});

void test("a window with no web contents fails its page operations inside their own result", async () => {
  const window = fakeWindow("First", { page: false });
  assert.equal(
    codeOf(await withClient(window.core, (controls) => controls.setZoom({ factor: 1.5 }))),
    "Protocol",
  );
  // A streaming operation must report the missing page on its stream, never before it.
  assert.equal(
    codeOf(await withClient(window.core, (controls) => Stream.runCollect(controls.zoom()))),
    "Protocol",
  );
  assert.equal(
    codeOf(await withClient(window.core, (controls) => Stream.runCollect(controls.history()))),
    "Protocol",
  );
  // `find` resolves its search in an Effect the handler wraps, so the missing page has to reach
  // the caller as a failed stream rather than as a value thrown past the stream it asked for.
  assert.equal(
    codeOf(
      await withClient(window.core, (controls) =>
        Stream.runCollect(controls.find({ text: "needle" })),
      ),
    ),
    "Protocol",
  );
});

void test("the page operations reach the window's web contents", async () => {
  const window = fakeWindow("First");
  const exit = await withClient(window.core, (controls) =>
    Effect.gen(function* () {
      yield* controls.setZoom({ factor: 1.5 });
      yield* controls.back();
      const zoom = yield* Stream.runCollect(Stream.take(controls.zoom(), 1));
      // One search is one request: its results arrive on the stream the call returned, and the
      // search's own scope closes with that stream, because an operation carries no scope.
      const results = yield* Stream.runCollect(controls.find({ text: "needle" }));
      return [[...zoom][0]?.factor, [...results]] as const;
    }),
  );
  assert.equal(exit._tag, "Success");
  if (exit._tag === "Success") {
    assert.equal(exit.value[0], 1);
    assert.deepEqual(
      exit.value[1].map((result) => result.activeMatchOrdinal),
      [1, 2],
    );
    assert.deepEqual(
      exit.value[1].map((result) => result.finalUpdate),
      [false, true],
    );
  }
  assert.deepEqual(window.calls, ["setZoom:1.5", "back", "find:needle"]);
});

// One capability key names one protocol, not one owner. A renderer entry that must reach two
// windows at once binds each served owner to its own slot over that same protocol; `Binding.to`
// compares protocols, not slot keys, so the capability's own slot is a convenience, not the only
// target. This is the workaround the documentation describes.
void test("one capability key serves two owners through distinct slots in one binding list", async () => {
  const first = fakeWindow("First");
  const second = fakeWindow("Second");
  const A = bindingSlot("first-window", windowControlsProtocol);
  const B = bindingSlot("second-window", windowControlsProtocol);
  const exit = await Effect.runPromiseExit(
    Effect.scoped(
      Effect.gen(function* () {
        const one = yield* serve(capability).pipe(Effect.provide(native(first.core)));
        const two = yield* serve(capability).pipe(Effect.provide(native(second.core)));
        return yield* Effect.gen(function* () {
          const a = yield* A();
          const b = yield* B();
          yield* a.minimize();
          yield* b.maximize();
          return [(yield* a.current()).title, (yield* b.current()).title] as const;
        }).pipe(Effect.provide(bindingLayer([bindingTo(A, one), bindingTo(B, two)])));
      }).pipe(Effect.provide(main)),
    ),
  );
  assert.equal(exit._tag, "Success");
  if (exit._tag === "Success") {
    assert.deepEqual(exit.value, ["First", "Second"]);
  }
  assert.deepEqual(first.calls, ["minimize"]);
  assert.deepEqual(second.calls, ["maximize"]);
});

void test("Capability.withKey binds two windows using Capability.client without dropping to raw slots", async () => {
  const first = fakeWindow("Alpha");
  const second = fakeWindow("Beta");
  const First = withKey(capability, "first-window-cap");
  const Second = withKey(capability, "second-window-cap");
  const result = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const one = yield* serve(capability).pipe(Effect.provide(native(first.core)));
        const two = yield* serve(capability).pipe(Effect.provide(native(second.core)));
        return yield* Effect.gen(function* () {
          const a = yield* First;
          const b = yield* Second;
          return [(yield* a.current()).title, (yield* b.current()).title] as const;
        }).pipe(
          Effect.provide(
            Layer.provideMerge(
              Layer.mergeAll(capabilityClient(First), capabilityClient(Second)),
              bindingLayer([bindingTo(First.slot, one), bindingTo(Second.slot, two)]),
            ),
          ),
        );
      }).pipe(Effect.provide(main)),
    ),
  );
  assert.deepEqual(result, ["Alpha", "Beta"]);
});

void test("closing a window closes its served WindowControls owner automatically", async () => {
  const closed = Deferred.makeUnsafe<void>();
  const window = fakeWindow("Owned");
  const core: Core<MainContext> = {
    ...window.core,
    awaitClosed: Effect.andThen(MainContext, Deferred.await(closed)),
  };
  const exit = await Effect.runPromiseExit(
    Effect.scoped(
      Effect.gen(function* () {
        const owner = yield* serve(capability).pipe(Effect.provide(native(core)));
        const bound = bindingTo(capability.slot, owner);
        return yield* Effect.gen(function* () {
          const controls = yield* capability;
          assert.equal((yield* controls.current()).title, "Owned");
          // Close the window through its close signal without touching the handler's own closed flag.
          Deferred.doneUnsafe(closed, Effect.void);
          yield* Effect.sleep("20 millis");
          return yield* controls.current();
        }).pipe(
          Effect.provide(
            Layer.provideMerge(
              capabilityClient(capability, { connection: "per-call" }),
              bindingLayer([bound]),
            ),
          ),
        );
      }).pipe(Effect.provide(main)),
    ),
  );
  assert.equal(codeOf(exit), "Closed");
});
