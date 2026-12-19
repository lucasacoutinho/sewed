import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildElectrobun,
  buildElectrobunAotOptions,
  defineDesktopBuild,
  generateElectronAppUpdateYml,
  generateElectronBuilderConfig,
  generateElectrobunConfig,
  generateElectrobunVersionJson,
  resolveElectrobunBaseUrl,
  resolvePublishFeed,
  stageExtraResources,
} from "../src/index.ts";

const cliPath = fileURLToPath(new URL("../lib/cli.js", import.meta.url));

test("defineDesktopBuild validates required identity and entry fields", () => {
  const cfg = defineDesktopBuild({
    appId: "com.acme.notes",
    productName: "Notes",
    entry: {
      main: "dist/main.js",
      renderer: "dist/renderer",
    },
  });
  assert.equal(cfg.appId, "com.acme.notes");

  assert.throws(() =>
    defineDesktopBuild({
      appId: "bad id with spaces",
      productName: "Notes",
      entry: { main: "dist/main.js", renderer: "dist/renderer" },
    }),
  );
});

test("Updater metadata helpers keep Electron and Electrobun feeds aligned", () => {
  const cfg = defineDesktopBuild({
    appId: "dev.lbot.desktop",
    productName: "lbot",
    entry: {
      main: "dist/main.js",
      electrobunMain: "src/main/EntryElectrobun.ts",
      renderer: "dist/renderer",
    },
    publish: {
      provider: "github",
      owner: "lucasacoutinho",
      repo: "lbot",
    },
    updater: {
      updaterCacheDirName: "lbot-desktop-updater",
    },
  });

  const feed = resolvePublishFeed(cfg);
  assert.deepEqual(feed, {
    provider: "github",
    owner: "lucasacoutinho",
    repo: "lbot",
  });

  const yml = generateElectronAppUpdateYml(cfg);
  assert.equal(
    yml,
    [
      "owner: lucasacoutinho",
      "repo: lbot",
      "provider: github",
      "updaterCacheDirName: lbot-desktop-updater",
      "",
    ].join("\n"),
  );

  const baseUrl = resolveElectrobunBaseUrl(cfg);
  assert.equal(baseUrl, "https://github.com/lucasacoutinho/lbot/releases/latest/download");

  const versionJson = generateElectrobunVersionJson(cfg, {
    version: "0.12.0",
    hash: "deadbeef",
  });
  assert.deepEqual(versionJson, {
    version: "0.12.0",
    hash: "deadbeef",
    channel: "stable",
    bucketUrl: "https://github.com/lucasacoutinho/lbot/releases/latest/download",
    name: "lbot",
    identifier: "dev.lbot.desktop",
  });

  const electronCfg = generateElectronBuilderConfig(cfg, {
    platform: "win",
    arch: "x64",
    signExecutable: false,
  });
  assert.equal(electronCfg["appId"], "dev.lbot.desktop");
  assert.deepEqual(electronCfg["publish"], {
    provider: "github",
    owner: "lucasacoutinho",
    repo: "lbot",
    releaseType: "release",
  });

  const ebCfg = generateElectrobunConfig(cfg, { version: "0.12.0" }) as {
    readonly build: { readonly mainProcess: string; readonly bun: { readonly entrypoint: string } };
    readonly release: { readonly baseUrl: string };
  };
  assert.equal(ebCfg.build.mainProcess, "bun");
  assert.equal(ebCfg.build.bun.entrypoint, "src/main/EntryElectrobun.ts");
  assert.equal(ebCfg.release.baseUrl, baseUrl);
});

test("stageExtraResources expands templates, applies include/exclude globs, and blocks traversal", () => {
  const root = mkdtempSync(join(tmpdir(), "sewed-builder-res-"));
  try {
    const cliDir = join(root, "cli/dist");
    const binDir = join(root, "stage/win-x64/bin");
    const outResources = join(root, "out/Resources");
    mkdirSync(cliDir, { recursive: true });
    mkdirSync(binDir, { recursive: true });
    writeFileSync(join(cliDir, "lbot.mjs"), "console.log('hi');\n");
    writeFileSync(join(cliDir, "lbot.mjs.map"), "{}\n");
    writeFileSync(join(cliDir, "notes.txt"), "skip\n");
    writeFileSync(join(binDir, "taskmem.exe"), "MZ");

    const copied = stageExtraResources(
      [
        {
          from: "cli/dist",
          to: "cli",
          filter: ["**/*.{mjs,js}", "!**/*.map"],
        },
        {
          from: "stage/${os}-${arch}/bin",
          to: "bin",
        },
      ],
      {
        cwd: root,
        resourcesDir: outResources,
        platform: "win",
        arch: "x64",
      },
    );

    assert.deepEqual([...copied].sort(), ["bin/taskmem.exe", "cli/lbot.mjs"]);
    assert.equal(existsSync(join(outResources, "cli/lbot.mjs.map")), false);
    assert.equal(existsSync(join(outResources, "cli/notes.txt")), false);

    assert.throws(
      () =>
        stageExtraResources([{ from: "cli/dist", to: "../escape" }], {
          cwd: root,
          resourcesDir: outResources,
          platform: "win",
          arch: "x64",
        }),
      /escapes Resources dir/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("buildElectrobun runs hooks, stages resources, and writes merged Resources/version.json", async () => {
  const root = mkdtempSync(join(tmpdir(), "sewed-builder-eb-"));
  try {
    const prebuilt = join(root, "prebuilt/lbot");
    mkdirSync(join(prebuilt, "Resources"), { recursive: true });
    mkdirSync(join(root, "assets/cli"), { recursive: true });
    writeFileSync(join(root, "assets/cli/lbot.mjs"), "export {};\n");
    writeFileSync(
      join(prebuilt, "Resources/version.json"),
      JSON.stringify({ version: "0.0.0", hash: "keep-build-hash", channel: "dev" }),
    );
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "demo", version: "0.12.0" }));

    const calls: string[] = [];
    const cfg = defineDesktopBuild({
      appId: "dev.lbot.desktop",
      productName: "lbot",
      entry: {
        main: "dist/main.js",
        renderer: "dist/renderer",
      },
      extraResources: [{ from: "assets/cli", to: "cli" }],
      publish: {
        provider: "github",
        owner: "lucasacoutinho",
        repo: "lbot",
      },
      hooks: {
        beforeBuild: (ctx) => {
          calls.push(`before:${ctx.target}:${ctx.platform}-${ctx.arch}:${ctx.version}`);
        },
        afterPack: (ctx) => {
          calls.push(`after:${ctx.target}:${existsSync(join(ctx.resourcesDir, "cli/lbot.mjs"))}`);
        },
      },
    });

    const result = await buildElectrobun(cfg, {
      cwd: root,
      platform: "linux",
      arch: "x64",
      prebuiltAppDir: prebuilt,
    });

    assert.equal(result.target, "electrobun");
    assert.equal(result.version, "0.12.0");
    assert.deepEqual(calls, ["before:electrobun:linux-x64:0.12.0", "after:electrobun:true"]);

    const versionJson = JSON.parse(
      readFileSync(join(result.resourcesDir, "version.json"), "utf8"),
    ) as { readonly version: string; readonly hash: string; readonly bucketUrl: string };
    assert.equal(versionJson.version, "0.12.0");
    assert.equal(versionJson.hash, "keep-build-hash");
    assert.equal(
      versionJson.bucketUrl,
      "https://github.com/lucasacoutinho/lbot/releases/latest/download",
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("sewed-build CLI prints generated target configs", () => {
  const root = mkdtempSync(join(tmpdir(), "sewed-builder-cli-"));
  try {
    writeFileSync(
      join(root, "sewed.build.mjs"),
      `export default {
  appId: "com.acme.cli",
  productName: "AcmeCli",
  version: "1.2.3",
  entry: { main: "dist/main.js", renderer: "dist/renderer" },
  publish: { provider: "generic", url: "https://releases.acme.example/app" },
};\n`,
    );
    const res = spawnSync(
      process.execPath,
      [cliPath, "--target", "all", "--os", "win", "--arch", "x64", "--print-config"],
      { cwd: root, encoding: "utf8" },
    );
    assert.equal(res.status, 0, res.stderr);
    const parsed = JSON.parse(res.stdout) as {
      readonly electron: { readonly appId: string };
      readonly electrobunBaseUrl: string;
      readonly electronAppUpdateYml: string;
    };
    assert.equal(parsed.electron.appId, "com.acme.cli");
    assert.equal(parsed.electrobunBaseUrl, "https://releases.acme.example/app");
    assert.match(parsed.electronAppUpdateYml, /provider: generic/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("buildElectrobunAotOptions forwards Bun 1.5 native flags and derives Windows PE metadata", () => {
  const cfg = defineDesktopBuild({
    appId: "dev.lbot.desktop",
    productName: "lbot",
    version: "0.11.0",
    author: "Lucas Coutinho",
    description: "Desktop workspace for persistent lbot teammates",
    icon: { ico: "build/icon.ico", png: "build/icon.png" },
    entry: {
      main: "dist/main.js",
      electrobunMain: "src/main/EntryElectrobun.ts",
      renderer: "dist/renderer",
    },
    electrobun: {
      aot: {
        mode: "native",
        pruneInterpreter: false,
        aotHarden: ["proof-checks", "bounds-checks"],
        explain: "guards-json",
      },
    },
  });

  const winOpts = buildElectrobunAotOptions("/out/lbot", "/repo/apps/desktop", cfg, {
    platform: "win",
  });
  assert.ok(winOpts);
  assert.equal(winOpts.mode, "native");
  assert.equal(winOpts.pruneInterpreter, false);
  assert.deepEqual(winOpts.aotHarden, ["proof-checks", "bounds-checks"]);
  assert.equal(winOpts.explain, "guards-json");
  assert.deepEqual(winOpts.windows, {
    hideConsole: true,
    icon: "build/icon.ico",
    title: "lbot",
    publisher: "Lucas Coutinho",
    version: "0.11.0.0",
    description: "Desktop workspace for persistent lbot teammates",
  });

  const linuxOpts = buildElectrobunAotOptions("/out/lbot", "/repo/apps/desktop", cfg, {
    platform: "linux",
  });
  assert.ok(linuxOpts);
  assert.equal(linuxOpts.windows, undefined);
});
