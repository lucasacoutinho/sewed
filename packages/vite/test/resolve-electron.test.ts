import { strict as assert } from "node:assert";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveElectron, resolveElectrobun } from "../src/index.js";

const vitePackageDir = fileURLToPath(new URL("..", import.meta.url));

void test("resolves the Electron binary this repository installs, from cwd's package.json", () => {
  const electron = resolveElectron({ cwd: vitePackageDir });
  assert.equal(isAbsolute(electron), true);
  assert.equal(existsSync(electron), true);
});

void test("throws naming the directory when Electron cannot be resolved there", async () => {
  const projectDir = await realpath(await mkdtemp(join(tmpdir(), "sewed-vite-resolve-electron-")));
  try {
    await writeFile(join(projectDir, "package.json"), '{"name":"fixture-app"}\n', "utf8");
    assert.throws(
      () => resolveElectron({ cwd: projectDir }),
      (error) => error instanceof Error && error.message.includes(projectDir),
    );
  } finally {
    await rm(projectDir, { recursive: true, force: true });
  }
});

void test("an explicit relative electronPath resolves against cwd", async () => {
  const projectDir = await realpath(await mkdtemp(join(tmpdir(), "sewed-vite-resolve-electron-")));
  try {
    await writeFile(join(projectDir, "package.json"), '{"name":"fixture-app"}\n', "utf8");
    await mkdir(join(projectDir, "vendor"), { recursive: true });
    await writeFile(join(projectDir, "vendor", "electron-stub"), "", "utf8");
    const electron = resolveElectron({ cwd: projectDir, electronPath: "vendor/electron-stub" });
    assert.equal(electron, join(projectDir, "vendor", "electron-stub"));
  } finally {
    await rm(projectDir, { recursive: true, force: true });
  }
});

void test("resolveElectrobun resolves an explicit electrobunPath against cwd", async () => {
  const projectDir = await realpath(
    await mkdtemp(join(tmpdir(), "sewed-vite-resolve-electrobun-")),
  );
  try {
    await mkdir(join(projectDir, "vendor"), { recursive: true });
    await writeFile(join(projectDir, "vendor", "electrobun-stub"), "", "utf8");
    const binary = resolveElectrobun({ cwd: projectDir, electrobunPath: "vendor/electrobun-stub" });
    assert.equal(binary, join(projectDir, "vendor", "electrobun-stub"));
  } finally {
    await rm(projectDir, { recursive: true, force: true });
  }
});

void test("resolveElectrobun reads string and object bin entries from electrobun/package.json", async () => {
  const projectDir = await realpath(
    await mkdtemp(join(tmpdir(), "sewed-vite-resolve-electrobun-bin-")),
  );
  try {
    const pkgDir = join(projectDir, "node_modules", "electrobun");
    await mkdir(join(pkgDir, "dist"), { recursive: true });
    await mkdir(join(pkgDir, "bin"), { recursive: true });
    await writeFile(join(projectDir, "package.json"), '{"name":"fixture-app"}\n', "utf8");
    await writeFile(join(pkgDir, "dist", "cli.mjs"), "export {};\n", "utf8");
    await writeFile(join(pkgDir, "bin", "native-electrobun"), "", "utf8");

    await writeFile(
      join(pkgDir, "package.json"),
      JSON.stringify({ name: "electrobun", bin: "./dist/cli.mjs" }),
      "utf8",
    );
    assert.equal(resolveElectrobun({ cwd: projectDir }), join(pkgDir, "dist", "cli.mjs"));

    await writeFile(
      join(pkgDir, "package.json"),
      JSON.stringify({ name: "electrobun", bin: { electrobun: "bin/native-electrobun" } }),
      "utf8",
    );
    assert.equal(resolveElectrobun({ cwd: projectDir }), join(pkgDir, "bin", "native-electrobun"));

    await writeFile(
      join(pkgDir, "package.json"),
      JSON.stringify({ name: "electrobun", bin: { other: "dist/cli.mjs" } }),
      "utf8",
    );
    assert.throws(
      () => resolveElectrobun({ cwd: projectDir }),
      /declares no "electrobun" bin entry/,
    );
  } finally {
    await rm(projectDir, { recursive: true, force: true });
  }
});

void test("resolveElectrobun falls back to PATH when electrobun is not installed", async () => {
  const projectDir = await realpath(
    await mkdtemp(join(tmpdir(), "sewed-vite-resolve-electrobun-missing-")),
  );
  try {
    await writeFile(join(projectDir, "package.json"), '{"name":"fixture-app"}\n', "utf8");
    assert.equal(resolveElectrobun({ cwd: projectDir }), "electrobun");
  } finally {
    await rm(projectDir, { recursive: true, force: true });
  }
});
