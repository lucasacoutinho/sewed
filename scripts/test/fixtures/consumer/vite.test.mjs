import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { bundleElectron, resolveElectron, sewed } from "@sewed/vite";
import { absent } from "./absent.mjs";

void test("the standalone Vite helper and plugin definition need no optional peers", () => {
  absent({
    packages: ["electron", "esbuild", "vite", "typescript", "effect", "@sewed/core", "react"],
    entries: ["@sewed/vite"],
  });
  assert.equal(
    resolveElectron({ electronPath: "tools/electron" }),
    join(process.cwd(), "tools/electron"),
  );
  assert.throws(() => resolveElectron(), /could not resolve Electron/);
  const plugin = sewed({ main: "src/main.mjs" });
  assert.equal(plugin.name, "sewed-vite");
  assert.equal(plugin.apply, "serve");
  assert.equal(bundleElectron({ main: "src/main.mjs" }).apply, "build");
});
