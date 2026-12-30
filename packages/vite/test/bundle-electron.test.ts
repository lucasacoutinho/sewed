import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { build } from "vite";
import { bundleElectron } from "../src/index.js";

void test("production build keeps Electron and native dependencies external and emits separate Node entries", async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), "sewed electron build "));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  for (const dir of ["src/main", "src/worker", "src/renderer", "node_modules/@sewed"]) {
    await mkdir(join(cwd, dir), { recursive: true });
  }
  const core = resolve(import.meta.dirname, "../../sewed");
  await symlink(core, join(cwd, "node_modules/@sewed/core"), "junction");
  await writeFile(join(cwd, "package.json"), '{"type":"module"}');
  await writeFile(join(cwd, "src/renderer/index.html"), "<!doctype html><title>Renderer</title>");
  await writeFile(
    join(cwd, "src/main/app.ts"),
    `
    import "electron";
    import "native-example";
    import { Binding } from "@sewed/core";
    export const slot = Binding.slot;
  `,
  );
  await writeFile(join(cwd, "src/worker/clock.ts"), "export const ticks: number = 42;");
  const run = (entry: string) =>
    build({
      configFile: false,
      root: join(cwd, "src/renderer"),
      logLevel: "silent",
      build: { outDir: join(cwd, "dist/renderer") },
      plugins: [
        bundleElectron({
          cwd,
          main: "src/main/app.ts",
          entries: [entry],
          external: ["native-example"],
        }),
      ],
    });
  await run("src/worker/clock.ts");
  const main = await readFile(join(cwd, "dist/main/app.js"), "utf8");
  assert.match(main, /import "electron"/);
  assert.match(main, /import "native-example"/);
  assert.doesNotMatch(main, /from "@sewed\/core"/);
  assert.match(await readFile(join(cwd, "dist/worker/clock.js"), "utf8"), /ticks = 42/);
  assert.deepEqual(
    await readFile(join(cwd, "dist/main/preload.cjs")),
    await readFile(join(core, "lib/preload.cjs")),
  );
  assert.match(await readFile(join(cwd, "dist/renderer/index.html"), "utf8"), /Renderer/);
  await assert.rejects(run("../outside.ts"), /Invalid Electron entry/);
});
