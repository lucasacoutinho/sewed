import assert from "node:assert/strict";
import { test } from "node:test";
import { Effect } from "effect";
import { App, BrowserWindow, Clipboard, DesktopHost, Dialog } from "@sewed/core/desktop";
import { desktop as testingDesktop } from "@sewed/core/testing";
import {
  run as electrobunRun,
  makeDriver,
  createWebSocketBridge,
  bundleAssetUrl,
} from "@sewed/electrobun";
import { buildAot, checkAot } from "@sewed/electrobun/aot";
import "@sewed/electrobun/vite";
import { absent } from "./absent.mjs";

void test("electrobun and @sewed/core/desktop import and run without Electron", async () => {
  absent({
    packages: ["electron", "react", "react-dom"],
    entries: ["@sewed/core", "@sewed/core/desktop", "@sewed/electrobun", "@sewed/electrobun/aot"],
  });
  assert.equal(typeof electrobunRun, "function");
  assert.equal(typeof makeDriver, "function");
  assert.equal(typeof createWebSocketBridge, "function");
  assert.equal(typeof bundleAssetUrl, "function");
  assert.equal(typeof buildAot, "function");
  assert.equal(typeof checkAot, "function");

  const desktop = testingDesktop({
    appName: "portable-consumer",
    openDialogResult: { kind: "selected", paths: ["/tmp/demo.txt"] },
  });
  const result = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const host = yield* App.host;
        const win = yield* BrowserWindow.make({ title: "Portable" });
        yield* win.setTitle("Updated");
        const state = yield* win.current;
        yield* Clipboard.write({ kind: "text", text: "portable-clip" });
        const clip = yield* Clipboard.read("text");
        const picked = yield* Dialog.open({ mode: "file" });
        const driver = yield* DesktopHost;
        return { host, title: state.title, clip, picked, driverHost: driver.host };
      }),
    ).pipe(Effect.provide(desktop.layer)),
  );
  assert.equal(result.host, "memory");
  assert.equal(result.driverHost, "memory");
  assert.equal(result.title, "Updated");
  assert.deepEqual(result.clip, { kind: "text", text: "portable-clip" });
  assert.deepEqual(result.picked, { kind: "selected", paths: ["/tmp/demo.txt"] });
});
