import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import { App } from "../src/desktop.ts";
import { desktop } from "../src/Testing.ts";
import { assetUrl, electronRoots } from "../src/internal/DesktopPaths.ts";

void test("desktop assets resolve from an app directory, a main file and an explicit dist directory", async (t) => {
  const parent = mkdtempSync(join(tmpdir(), "sewed-assets-"));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const root = join(parent, "project");
  const dist = join(root, "dist");
  const entry = join(dist, "main", "app.js");
  const worker = join(dist, "worker", "clock.js");
  mkdirSync(join(dist, "worker"), { recursive: true });
  mkdirSync(join(dist, "main"));
  mkdirSync(join(parent, "worker"));
  writeFileSync(join(parent, "worker", "clock.mjs"), "");
  writeFileSync(entry, "");
  writeFileSync(worker, "");
  for (const launch of [root, entry, undefined]) {
    const roots = electronRoots(root, launch);
    assert.equal(fileURLToPath(assetUrl("worker/clock", roots)), worker);
    assert.equal(fileURLToPath(assetUrl("worker/clock.js", roots)), worker);
    assert.throws(() => assetUrl("../worker/clock", roots), /Invalid asset path/);
  }
  const memory = desktop({ assetsDir: dist });
  const url = await Effect.runPromise(
    Effect.scoped(App.asset("worker/clock").pipe(Effect.provide(memory.layer))),
  );
  assert.equal(fileURLToPath(url), worker);
});
