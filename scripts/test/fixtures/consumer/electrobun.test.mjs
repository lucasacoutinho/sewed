import assert from "node:assert/strict";
import { test } from "node:test";
import { Effect } from "effect";
import { App, BrowserWindow, Clipboard, DesktopHost, Dialog } from "@sewed/core/desktop";
import * as Testing from "@sewed/core/testing";
import * as Electrobun from "@sewed/electrobun";
import * as ElectrobunAot from "@sewed/electrobun/aot";
import "@sewed/electrobun/vite";
import { absent } from "./absent.mjs";

test("electrobun and @sewed/core/desktop import and run without Electron", async () => {
  absent({
    packages: ["electron", "react", "react-dom"],
    entries: ["@sewed/core", "@sewed/core/desktop", "@sewed/electrobun", "@sewed/electrobun/aot"],
  });
  assert.equal(typeof Electrobun.run, "function");
  assert.equal(typeof Electrobun.makeDriver, "function");
  assert.equal(typeof Electrobun.createWebSocketBridge, "function");
  assert.equal(typeof Electrobun.bundleAssetUrl, "function");
  assert.equal(typeof ElectrobunAot.buildAot, "function");
  assert.equal(typeof ElectrobunAot.checkAot, "function");

  const desktop = Testing.desktop({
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
