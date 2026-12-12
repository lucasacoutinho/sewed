import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// A missing native binary must fail the platform check even when the normal
// development command can fall back to a full run.
const runner = fileURLToPath(new URL("./test.mjs", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "sewed-affected-"));
const source = join(root, "packages/example/value.ts");
const run = () =>
  spawnSync(process.execPath, [runner, "--affected"], { cwd: root, encoding: "utf8" });

try {
  mkdirSync(join(root, "packages/example/test"), { recursive: true });
  mkdirSync(join(root, "scripts/test"), { recursive: true });
  writeFileSync(join(root, "package.json"), '{"type":"module"}');
  writeFileSync(source, "export const value: number = 1;");
  writeFileSync(
    join(root, "packages/example/test/view.test.tsx"),
    `import { test } from "node:test";
     import { strictEqual } from "node:assert";
     import { value } from "../value.ts";
     const React = { createElement: (tag: string) => tag };
     test("view", () => { strictEqual(<div />, "div"); strictEqual(value, 1); });`,
  );
  for (const file of ["packages/example/test/model.test.ts", "scripts/test/script.test.mjs"]) {
    writeFileSync(join(root, file), 'import { test } from "node:test"; test("other", () => {});');
  }
  for (const counts of ["3 executed, 0 replayed", "0 executed, 3 replayed"]) {
    const result = run();
    assert.equal(result.status, 0, result.stderr);
    assert.ok((result.stdout + result.stderr).includes(counts), result.stdout + result.stderr);
  }
  writeFileSync(source, "export const value: number = 2;");
  const changed = run();
  assert.equal(changed.status, 1, changed.stdout + changed.stderr);
  assert.match(changed.stdout + changed.stderr, /1 executed, 2 replayed/);
  console.log("Tiacore loaded and selected the TSX test after a dependency change.");
} finally {
  rmSync(root, { recursive: true, force: true });
}
