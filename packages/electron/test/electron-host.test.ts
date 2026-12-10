import assert from "node:assert/strict";
import { test } from "node:test";
import { Effect } from "effect";
import { App, BrowserWindow, Clipboard, Session } from "@sewed/core/desktop";
import * as Testing from "@sewed/core/testing";

test("portable @sewed/core/desktop program runs on Testing.desktop() without Electron", async () => {
  const memory = Testing.desktop({ appName: "electron-test-portable" });
  const output = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const host = yield* App.host;
        const info = yield* App.info;
        const win = yield* BrowserWindow.make({ title: "Start", width: 800, height: 600 });
        yield* win.setTitle("Renamed");
        const state = yield* win.current;
        yield* Clipboard.write({ kind: "text", text: "hello" });
        const clip = yield* Clipboard.read("text");
        const session = yield* Session.defaultSession;
        yield* session.cookies.set({ url: "https://example.test/", name: "sid", value: "abc" });
        const cookies = yield* session.cookies.get({ name: "sid" });
        return { host, name: info.name, title: state.title, clip, cookies };
      }),
    ).pipe(Effect.provide(memory.layer)),
  );
  assert.equal(output.host, "memory");
  assert.equal(output.name, "electron-test-portable");
  assert.equal(output.title, "Renamed");
  assert.deepEqual(output.clip, { kind: "text", text: "hello" });
  assert.equal(output.cookies.length, 1);
  assert.equal(output.cookies[0]?.value, "abc");
});
