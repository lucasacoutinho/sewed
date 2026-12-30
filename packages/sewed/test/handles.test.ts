import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { Cause, Effect, Exit } from "effect";
import type { Scope } from "effect";
import type { MainContext } from "../src/RuntimeContext.ts";
import { SewedError } from "../src/SewedError.ts";
import { main } from "../src/Testing.ts";
import { contents as handlesContents, registerView } from "../src/internal/Handles.ts";
import { make as registryMake } from "../src/internal/DecisionRegistry.ts";
import { viewIdentity } from "../src/internal/View.ts";
import { core } from "../src/internal/WebContentsCore.ts";
import type { Core } from "../src/internal/WebContentsCore.ts";
import type { Handle as ViewHandle } from "../src/internal/WebContentsView.ts";
import { contentsDouble } from "./electron-doubles.ts";

class FakeContents extends EventEmitter {
  url = "";
  destroyedNow = false;
  devToolsHost: unknown = undefined;
  opened: Array<unknown> = [];
  setWindowOpenHandler = () => {};
  isDestroyed = () => this.destroyedNow;
  getOSProcessId = () => 42;
  getURL = () => this.url;
  isLoadingMainFrame = () => false;
  getZoomFactor = () => 1;
  isAudioMuted = () => false;
  isCurrentlyAudible = () => false;
  navigationHistory = {
    getAllEntries: () => [],
    getActiveIndex: () => 0,
    canGoBack: () => false,
    canGoForward: () => false,
  };
  setDevToolsWebContents = (host: unknown) => {
    this.devToolsHost = host;
  };
  openDevTools = (options: unknown) => {
    this.opened.push(options);
  };
}

// The registry keys by identity and must never dereference the view's web contents.
const viewHandle = (): ViewHandle => ({
  [viewIdentity]: true,
  id: "test-view",
  get webContents(): never {
    throw new Error("unexpected web contents access");
  },
  close: Effect.void,
  awaitClosed: Effect.void,
});

const makeCore = (inspected: FakeContents) =>
  core(contentsDouble(inspected), {
    registry: registryMake({ owner: "contents" }),
    blocked: () => {},
    displayScaleFactor: () => 1,
    imageOf: () => {
      throw new Error("no image module in this test");
    },
  });

const errorOf = <A, E>(exit: Exit.Exit<A, E>) => {
  assert.ok(Exit.isFailure(exit));
  const error = Cause.squash(exit.cause);
  assert.ok(error instanceof SewedError);
  return error;
};

const withCore = <A>(
  use: (inspected: FakeContents, web: Core) => Effect.Effect<A, never, MainContext | Scope.Scope>,
) =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const inspected = new FakeContents();
        const { contents: web } = yield* makeCore(inspected);
        return yield* use(inspected, web);
      }),
    ).pipe(Effect.provide(main)),
  );

void test("a published handle is found by id until it is closed or withdrawn", async () => {
  await withCore((_, first) =>
    Effect.gen(function* () {
      const { contents: second } = yield* makeCore(new FakeContents());
      const table = handlesContents;
      let closed = false;
      const withdraw = table.publish("a", first, () => closed);
      assert.equal(table.find("a"), first);
      assert.equal(table.find("b"), undefined);
      closed = true;
      assert.equal(table.find("a"), undefined);
      closed = false;
      // A later owner under the same id is not removed by the earlier one's withdrawal.
      const withdrawSecond = table.publish("a", second, () => false);
      withdraw();
      assert.equal(table.find("a"), second);
      withdrawSecond();
      assert.equal(table.find("a"), undefined);
    }),
  );
});

void test("DevTools open inside a fresh view the program owns", async () => {
  await withCore((inspected, web) =>
    Effect.gen(function* () {
      const host = new FakeContents();
      const view = viewHandle();
      registerView(view, contentsDouble(host));
      yield* Effect.orDie(web.openDevToolsIn(view, { activate: false }));
      assert.equal(inspected.devToolsHost, host);
      assert.deepEqual(inspected.opened, [{ mode: "detach", activate: false }]);
    }),
  );
});

void test("a DevTools host that is unknown, closed, loaded or mistyped is refused", async () => {
  await withCore((inspected, web) =>
    Effect.gen(function* () {
      assert.equal(errorOf(yield* Effect.exit(web.openDevToolsIn(viewHandle()))).code, "Protocol");
      const gone = new FakeContents();
      gone.destroyedNow = true;
      const goneView = viewHandle();
      registerView(goneView, contentsDouble(gone));
      assert.equal(errorOf(yield* Effect.exit(web.openDevToolsIn(goneView))).code, "Closed");
      const loaded = new FakeContents();
      loaded.url = "http://host/";
      const loadedView = viewHandle();
      registerView(loadedView, contentsDouble(loaded));
      assert.equal(errorOf(yield* Effect.exit(web.openDevToolsIn(loadedView))).code, "Protocol");
      const own = viewHandle();
      registerView(own, contentsDouble(inspected));
      assert.equal(errorOf(yield* Effect.exit(web.openDevToolsIn(own))).code, "Protocol");
      const fresh = viewHandle();
      registerView(fresh, contentsDouble(new FakeContents()));
      const mistyped: object = { activate: "yes" };
      assert.equal(
        errorOf(yield* Effect.exit(web.openDevToolsIn(fresh, mistyped))).code,
        "Protocol",
      );
      assert.deepEqual(inspected.opened, []);
    }),
  );
});
