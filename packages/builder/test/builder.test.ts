import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Schema } from "effect";
import {
  buildElectrobun,
  buildElectrobunAotOptions,
  buildElectron,
  defineDesktopBuild,
  generateElectronAppUpdateYml,
  generateElectronBuilderConfig,
  generateElectrobunConfig,
  generateElectrobunVersionJson,
  resolveElectrobunBaseUrl,
  resolvePublishFeed,
  stageExtraResources,
} from "../src/index.ts";
import { resolveBuilderTool } from "../src/internal/toolCli.ts";

const ElectrobunConfigSample = Schema.Struct({
  build: Schema.Struct({
    mainProcess: Schema.String,
    bun: Schema.Struct({ entrypoint: Schema.String }),
  }),
  release: Schema.Struct({ baseUrl: Schema.String }),
});
const ElectrobunCopySample = Schema.Struct({
  build: Schema.Struct({ copy: Schema.Record(Schema.String, Schema.String) }),
});
const VersionJsonSample = Schema.Struct({
  version: Schema.String,
  hash: Schema.String,
  bucketUrl: Schema.String,
});
const CliPrintAllSample = Schema.Struct({
  electron: Schema.Struct({ appId: Schema.String }),
  electrobunBaseUrl: Schema.String,
  electronAppUpdateYml: Schema.String,
});
const CliPrintChannelSample = Schema.Struct({
  electron: Schema.Struct({
    extraMetadata: Schema.Struct({ main: Schema.String, version: Schema.String }),
    publish: Schema.Struct({ channel: Schema.String, updaterCacheDirName: Schema.String }),
  }),
  electronAppUpdateYml: Schema.String,
});
const InstallerSnapshotSample = Schema.Struct({
  argv: Schema.Array(Schema.String),
  extraMetadata: Schema.Struct({ main: Schema.String, version: Schema.String }),
  publish: Schema.Struct({ channel: Schema.String, updaterCacheDirName: Schema.String }),
  stagedHelper: Schema.NullOr(Schema.String),
  ymlBeforeInstaller: Schema.NullOr(Schema.String),
});
const ChainedAfterPackSample = Schema.Struct({ ymlExists: Schema.Boolean });
const ArchiveSnapshotSample = Schema.Struct({
  args: Schema.Array(Schema.String),
  copy: Schema.Record(Schema.String, Schema.String),
  versionJson: Schema.Struct({
    version: Schema.String,
    hash: Schema.String,
    channel: Schema.String,
    bucketUrl: Schema.String,
    name: Schema.String,
    identifier: Schema.String,
  }),
  worker: Schema.String,
  utility: Schema.String,
  extra: Schema.String,
});

const decodeElectrobunConfigSample = Schema.decodeUnknownSync(ElectrobunConfigSample);
const decodeElectrobunCopySample = Schema.decodeUnknownSync(ElectrobunCopySample);
const decodeVersionJson = Schema.decodeUnknownSync(Schema.fromJsonString(VersionJsonSample));
const decodeCliPrintAll = Schema.decodeUnknownSync(Schema.fromJsonString(CliPrintAllSample));
const decodeCliPrintChannel = Schema.decodeUnknownSync(
  Schema.fromJsonString(CliPrintChannelSample),
);
const decodeInstallerSnapshot = Schema.decodeUnknownSync(
  Schema.fromJsonString(InstallerSnapshotSample),
);
const decodeChainedAfterPack = Schema.decodeUnknownSync(
  Schema.fromJsonString(ChainedAfterPackSample),
);
const decodeArchiveSnapshot = Schema.decodeUnknownSync(
  Schema.fromJsonString(ArchiveSnapshotSample),
);

const cliPath = fileURLToPath(new URL("../lib/cli.js", import.meta.url));

void test("defineDesktopBuild validates required identity and entry fields", () => {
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

void test("Updater metadata helpers keep Electron and Electrobun feeds aligned", () => {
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
  assert.deepEqual(electronCfg["extraMetadata"], { main: "dist/main.js" });
  assert.deepEqual(electronCfg["publish"], {
    provider: "github",
    owner: "lucasacoutinho",
    repo: "lbot",
    releaseType: "release",
    updaterCacheDirName: "lbot-desktop-updater",
  });

  const ebCfg = decodeElectrobunConfigSample(generateElectrobunConfig(cfg, { version: "0.12.0" }));
  assert.equal(ebCfg.build.mainProcess, "bun");
  assert.equal(ebCfg.build.bun.entrypoint, "src/main/EntryElectrobun.ts");
  assert.equal(ebCfg.release.baseUrl, baseUrl);
});

void test("stageExtraResources expands templates, applies include/exclude globs, and blocks traversal", () => {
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

void test("buildElectrobun runs hooks, stages resources, and writes merged Resources/version.json", async () => {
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

    const calls: Array<string> = [];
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

    const versionJson = decodeVersionJson(
      readFileSync(join(result.resourcesDir, "version.json"), "utf8"),
    );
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

void test("sewed-build CLI prints generated target configs", () => {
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
    const parsed = decodeCliPrintAll(res.stdout);
    assert.equal(parsed.electron.appId, "com.acme.cli");
    assert.equal(parsed.electrobunBaseUrl, "https://releases.acme.example/app");
    assert.match(parsed.electronAppUpdateYml, /provider: generic/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

void test("buildElectrobunAotOptions forwards Bun 1.5 native flags and derives Windows PE metadata", () => {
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

void test("Electron config and --print-config wire entry.main, channel, cache, and non-AOT worker/utility rules", () => {
  const cfg = defineDesktopBuild({
    appId: "com.acme.wired",
    productName: "AcmeWired",
    version: "2.0.0",
    entry: {
      main: "dist/main/app.js",
      renderer: "dist/renderer",
      workers: {
        "worker/clock.js": "dist/worker/clock.js",
      },
      utilities: {
        "helper.cjs": "build/helper.cjs",
      },
    },
    publish: {
      provider: "github",
      owner: "acme",
      repo: "wired",
      updaterCacheDirName: "acme-publish-cache",
    },
    updater: {
      channel: "canary",
      updaterCacheDirName: "acme-canary-cache",
    },
  });

  const electronCfg = generateElectronBuilderConfig(cfg, { platform: "linux", arch: "x64" });
  assert.deepEqual(electronCfg["extraMetadata"], {
    main: "dist/main/app.js",
    version: "2.0.0",
  });
  assert.deepEqual(electronCfg["publish"], {
    provider: "github",
    owner: "acme",
    repo: "wired",
    releaseType: "release",
    channel: "canary",
    updaterCacheDirName: "acme-canary-cache",
  });
  assert.deepEqual(electronCfg["files"], [
    "**/*",
    { from: "dist/worker", to: "dist/worker", filter: ["clock.js"] },
    { from: "build", to: "dist", filter: ["helper.cjs"] },
  ]);

  const overriddenYml = generateElectronAppUpdateYml(cfg, { channel: "dev" });
  assert.match(overriddenYml ?? "", /^channel: dev$/m);
  assert.match(overriddenYml ?? "", /^updaterCacheDirName: acme-canary-cache$/m);

  const disabledCfg = defineDesktopBuild({
    ...cfg,
    updater: { enabled: false },
  });
  const disabledElectron = generateElectronBuilderConfig(disabledCfg);
  assert.equal(disabledElectron["publish"], undefined);
  assert.equal(generateElectronAppUpdateYml(disabledCfg), undefined);

  const root = mkdtempSync(join(tmpdir(), "sewed-builder-print-"));
  try {
    writeFileSync(
      join(root, "sewed.build.mjs"),
      `export default {
  appId: "com.acme.print",
  productName: "AcmePrint",
  entry: {
    main: "dist/main/custom.js",
    renderer: "dist/renderer",
    workers: { "worker/clock.js": "dist/worker/clock.js" },
  },
  publish: { provider: "generic", url: "https://releases.acme.example/app" },
  updater: { updaterCacheDirName: "acme-print-cache" },
};\n`,
    );
    const res = spawnSync(
      process.execPath,
      [
        cliPath,
        "--target",
        "electron",
        "--channel",
        "canary",
        "--version",
        "3.1.0",
        "--print-config",
      ],
      { cwd: root, encoding: "utf8" },
    );
    assert.equal(res.status, 0, res.stderr);
    const parsed = decodeCliPrintChannel(res.stdout);
    assert.deepEqual(parsed.electron.extraMetadata, {
      main: "dist/main/custom.js",
      version: "3.1.0",
    });
    assert.equal(parsed.electron.publish.channel, "canary");
    assert.equal(parsed.electron.publish.updaterCacheDirName, "acme-print-cache");
    assert.match(parsed.electronAppUpdateYml, /^channel: canary$/m);
    assert.match(parsed.electronAppUpdateYml, /^updaterCacheDirName: acme-print-cache$/m);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

void test("unsupported worker/utility configurations fail clearly while valid non-AOT and AOT configs succeed", () => {
  const tsWorkerCfg = defineDesktopBuild({
    appId: "com.acme.ts",
    productName: "AcmeTs",
    entry: {
      main: "dist/main.js",
      electrobunMain: "src/main/app.ts",
      renderer: "dist/renderer",
      utilities: {
        "worker.cjs": "src/main/worker.ts",
      },
    },
  });

  assert.throws(
    () => generateElectronBuilderConfig(tsWorkerCfg),
    /Electron build cannot package TypeScript utility source/,
  );
  assert.throws(
    () => generateElectrobunConfig(tsWorkerCfg),
    /Electrobun build without electrobun\.aot cannot compile TypeScript utility source/,
  );

  const aotCfg = defineDesktopBuild({
    ...tsWorkerCfg,
    electrobun: { aot: { mode: "compile" } },
  });
  const ebAotCfg = decodeElectrobunCopySample(generateElectrobunConfig(aotCfg));
  assert.equal(ebAotCfg.build.copy["src/main/worker.ts"], undefined);

  const formatMismatchCfg = defineDesktopBuild({
    appId: "com.acme.fmt",
    productName: "AcmeFmt",
    entry: {
      main: "dist/main.js",
      renderer: "dist/renderer",
      workers: { "clock.cjs": "dist/clock.mjs" },
    },
  });
  assert.throws(
    () => generateElectronBuilderConfig(formatMismatchCfg),
    /cannot convert worker module format/,
  );
  assert.throws(
    () => generateElectrobunConfig(formatMismatchCfg),
    /cannot convert worker module format/,
  );

  const renamedCfg = defineDesktopBuild({
    appId: "com.acme.rename",
    productName: "AcmeRename",
    entry: {
      main: "dist/main.js",
      renderer: "dist/renderer",
      utilities: { "worker.cjs": "build/compiled-worker.cjs" },
    },
  });
  assert.throws(
    () => generateElectronBuilderConfig(renamedCfg),
    /Electron static config cannot rename utility asset/,
  );

  const conflictMainCfg = defineDesktopBuild({
    appId: "com.acme.conflict",
    productName: "AcmeConflict",
    entry: { main: "dist/main.js", renderer: "dist/renderer" },
    electron: { extraConfig: { extraMetadata: { main: "dist/other.js" } } },
  });
  assert.throws(
    () => generateElectronBuilderConfig(conflictMainCfg),
    /Conflicting Electron main entrypoints/,
  );

  for (const output of ["../outside.js", "main.js"]) {
    const entry = {
      main: "dist/main.js",
      renderer: "dist/renderer",
      workers: { [output]: "build/job.js" },
    };
    assert.throws(
      () => generateElectronBuilderConfig({ ...conflictMainCfg, electron: {}, entry }),
      /Invalid|conflicts with entry.main/,
    );
  }
  const duplicate = {
    ...renamedCfg,
    entry: { ...renamedCfg.entry, workers: { "worker.cjs": "build/other.cjs" } },
  };
  assert.throws(() => generateElectrobunConfig(duplicate), /Conflicting worker and utility/);
  const conflictCopyCfg = defineDesktopBuild({
    appId: "com.acme.copy",
    productName: "AcmeCopy",
    entry: {
      main: "dist/main.js",
      renderer: "dist/renderer",
      workers: { "clock.js": "dist/clock.js" },
    },
    electrobun: {
      extraCopy: { "dist/other.js": "bun/clock.js" },
    },
  });
  assert.throws(() => generateElectrobunConfig(conflictCopyCfg), /Conflicting Electrobun copy/);
});

void test("resolveBuilderTool resolves manifest bin scripts via Node and preserves native tools and overrides", () => {
  // Node resolves package manifests through symlinks, including /var on macOS.
  const root = realpathSync(mkdtempSync(join(tmpdir(), "sewed-builder-toolcli-")));
  try {
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "fixture-app" }));
    const ebPkg = join(root, "node_modules", "electron-builder");
    const bunPkg = join(root, "node_modules", "electrobun");
    mkdirSync(join(ebPkg, "bin"), { recursive: true });
    mkdirSync(join(bunPkg, "bin"), { recursive: true });
    writeFileSync(join(ebPkg, "cli.js"), "console.log('ok');\n");
    writeFileSync(join(bunPkg, "bin", "electrobun-native"), "");
    writeFileSync(
      join(ebPkg, "package.json"),
      JSON.stringify({ name: "electron-builder", bin: { "electron-builder": "./cli.js" } }),
    );
    writeFileSync(
      join(bunPkg, "package.json"),
      JSON.stringify({ name: "electrobun", bin: "./bin/electrobun-native" }),
    );

    const jsInvocation = resolveBuilderTool({
      cwd: root,
      packageName: "electron-builder",
      binName: "electron-builder",
      args: ["--dir"],
    });
    assert.deepEqual(jsInvocation, {
      command: process.execPath,
      args: [join(ebPkg, "cli.js"), "--dir"],
    });

    const nativeInvocation = resolveBuilderTool({
      cwd: root,
      packageName: "electrobun",
      binName: "electrobun",
      args: ["build"],
    });
    assert.deepEqual(nativeInvocation, {
      command: join(bunPkg, "bin", "electrobun-native"),
      args: ["build"],
    });

    const overrideInvocation = resolveBuilderTool({
      cwd: root,
      packageName: "electron-builder",
      binName: "electron-builder",
      explicitBin: process.execPath,
      args: ["-v"],
    });
    assert.deepEqual(overrideInvocation, {
      command: process.execPath,
      args: ["-v"],
    });

    const bareOverride = resolveBuilderTool({
      cwd: root,
      packageName: "electron-builder",
      binName: "electron-builder",
      explicitBin: "custom-builder",
      args: ["--dir"],
    });
    assert.deepEqual(bareOverride, {
      command: "custom-builder",
      args: ["--dir"],
    });

    const fallbackInvocation = resolveBuilderTool({
      cwd: root,
      packageName: "not-installed-tool",
      binName: "not-installed-tool",
      args: ["--help"],
    });
    assert.deepEqual(fallbackInvocation, {
      command: "not-installed-tool",
      args: ["--help"],
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

void test("buildElectron resolves local CLI via Node, stages renamed utilities, and emits app-update.yml before installer", async () => {
  const root = mkdtempSync(join(tmpdir(), "sewed-builder-electron-run-"));
  try {
    mkdirSync(join(root, "dist"), { recursive: true });
    mkdirSync(join(root, "build"), { recursive: true });
    mkdirSync(join(root, "node_modules", "electron-builder"), { recursive: true });
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ name: "demo", version: "0.0.1", main: "stale-main.js" }),
    );
    writeFileSync(join(root, "dist", "main.js"), "export {};\n");
    writeFileSync(join(root, "dist", "clock.js"), "export const clock = 1;\n");
    writeFileSync(join(root, "build", "compiled-helper.cjs"), "module.exports = { helper: 2 };\n");
    writeFileSync(
      join(root, "user-after-pack.mjs"),
      `import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
export default async function (context) {
  const ymlExists = existsSync(join(context.appOutDir, "resources", "app-update.yml"));
  writeFileSync(join(context.appOutDir, "user-after-pack.json"), JSON.stringify({ ymlExists }));
}
`,
    );
    writeFileSync(
      join(root, "node_modules", "electron-builder", "package.json"),
      JSON.stringify({ name: "electron-builder", bin: { "electron-builder": "./cli.mjs" } }),
    );
    writeFileSync(
      join(root, "node_modules", "electron-builder", "cli.mjs"),
      `import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const argv = process.argv.slice(2);
const cfgIdx = argv.indexOf("--config");
const cfg = JSON.parse(readFileSync(argv[cfgIdx + 1], "utf8"));
const stagedRule = cfg.files.find(
  (rule) => typeof rule === "object" && rule !== null && rule.to === ".",
);
const stagedHelperPath = stagedRule ? join(stagedRule.from, "dist", "helper.cjs") : undefined;
const stagedHelper =
  stagedHelperPath && existsSync(stagedHelperPath) ? readFileSync(stagedHelperPath, "utf8") : null;

const outDir = join(process.cwd(), cfg.directories.output);
const appOutDir = join(outDir, "linux-unpacked");
const resourcesDir = join(appOutDir, "resources");
mkdirSync(resourcesDir, { recursive: true });

if (typeof cfg.afterPack === "string") {
  const mod = await import(pathToFileURL(cfg.afterPack).href);
  const hook = typeof mod.default === "function" ? mod.default : mod.afterPack;
  await hook({ appOutDir, electronPlatformName: "linux" });
}

const ymlBeforeInstaller = existsSync(join(resourcesDir, "app-update.yml"))
  ? readFileSync(join(resourcesDir, "app-update.yml"), "utf8")
  : null;
writeFileSync(
  join(outDir, "installer-snapshot.json"),
  JSON.stringify({
    argv,
    extraMetadata: cfg.extraMetadata,
    publish: cfg.publish,
    stagedHelper,
    ymlBeforeInstaller,
  }),
);
`,
    );

    const cfg = defineDesktopBuild({
      appId: "com.acme.electron",
      productName: "AcmeElectron",
      entry: {
        main: "dist/main.js",
        renderer: "dist/renderer",
        workers: { "clock.js": "dist/clock.js" },
        utilities: { "helper.cjs": "build/compiled-helper.cjs" },
      },
      publish: {
        provider: "github",
        owner: "acme",
        repo: "electron-app",
      },
      updater: {
        updaterCacheDirName: "acme-electron-cache",
      },
      electron: {
        extraConfig: {
          afterPack: "user-after-pack.mjs",
        },
      },
    });

    const result = await buildElectron(cfg, {
      cwd: root,
      platform: "linux",
      arch: "x64",
      version: "1.5.0",
      channel: "canary",
    });

    assert.equal(result.target, "electron");
    assert.equal(result.updateConfigPath, join(result.resourcesDir, "app-update.yml"));

    const snapshot = decodeInstallerSnapshot(
      readFileSync(join(root, "release", "installer-snapshot.json"), "utf8"),
    );
    assert.deepEqual(snapshot.extraMetadata, { main: "dist/main.js", version: "1.5.0" });
    assert.equal(snapshot.publish.channel, "canary");
    assert.equal(snapshot.publish.updaterCacheDirName, "acme-electron-cache");
    assert.ok(snapshot.argv.includes("-c.extraMetadata.main=dist/main.js"));
    assert.equal(snapshot.stagedHelper, "module.exports = { helper: 2 };\n");
    assert.match(snapshot.ymlBeforeInstaller ?? "", /^channel: canary$/m);
    assert.match(snapshot.ymlBeforeInstaller ?? "", /^updaterCacheDirName: acme-electron-cache$/m);

    const chained = decodeChainedAfterPack(
      readFileSync(join(result.appOutDir, "user-after-pack.json"), "utf8"),
    );
    assert.equal(chained.ymlExists, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

void test("buildElectrobun resolves local CLI via Node and stages non-AOT workers/utilities and version.json before compression", async () => {
  const root = mkdtempSync(join(tmpdir(), "sewed-builder-eb-run-"));
  try {
    mkdirSync(join(root, "dist", "worker"), { recursive: true });
    mkdirSync(join(root, "assets", "cli"), { recursive: true });
    mkdirSync(join(root, "node_modules", "electrobun", "bin"), { recursive: true });
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "demo", version: "1.4.0" }));
    writeFileSync(join(root, "dist", "worker", "clock.js"), "export const ticks = 7;\n");
    writeFileSync(join(root, "dist", "helper.cjs"), "module.exports = { ok: true };\n");
    writeFileSync(join(root, "assets", "cli", "tool.mjs"), "export const tool = 1;\n");
    writeFileSync(
      join(root, "node_modules", "electrobun", "package.json"),
      JSON.stringify({ name: "electrobun", bin: "./bin/cli.cjs" }),
    );
    writeFileSync(
      join(root, "node_modules", "electrobun", "bin", "cli.cjs"),
      `const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const src = fs.readFileSync(path.join(process.cwd(), "electrobun.config.ts"), "utf8");
const cfg = JSON.parse(src.replace(/^export default\\s+/, "").replace(/;\\s*$/, ""));
const appDir = path.join(process.cwd(), "release", "electrobun", "canary-linux-x64", "DemoApp");
const resourcesDir = path.join(appDir, "Resources");
fs.mkdirSync(resourcesDir, { recursive: true });
fs.writeFileSync(
  path.join(resourcesDir, "version.json"),
  JSON.stringify({ version: "0.0.0", hash: "eb-hash-42", channel: "canary" }),
);

const post = spawnSync(process.execPath, [cfg.scripts.postBuild], {
  cwd: process.cwd(),
  env: { ...process.env, ELECTROBUN_BUILD_DIR: appDir },
  stdio: "inherit",
});
if (post.status !== 0) process.exit(post.status ?? 1);

fs.writeFileSync(
  path.join(process.cwd(), "release", "archive-snapshot.json"),
  JSON.stringify({
    args: process.argv.slice(2),
    copy: cfg.build.copy,
    versionJson: JSON.parse(fs.readFileSync(path.join(resourcesDir, "version.json"), "utf8")),
    worker: fs.readFileSync(path.join(resourcesDir, "app", "bun", "worker", "clock.js"), "utf8"),
    utility: fs.readFileSync(path.join(resourcesDir, "app", "bun", "helper.cjs"), "utf8"),
    extra: fs.readFileSync(path.join(resourcesDir, "cli", "tool.mjs"), "utf8"),
  }),
);
`,
    );

    const cfg = defineDesktopBuild({
      appId: "com.acme.demo",
      productName: "DemoApp",
      entry: {
        main: "dist/main.js",
        renderer: "dist/renderer",
        workers: { "worker/clock.js": "dist/worker/clock.js" },
        utilities: { "helper.cjs": "dist/helper.cjs" },
      },
      extraResources: [{ from: "assets/cli", to: "cli" }],
      publish: {
        provider: "generic",
        url: "https://releases.acme.example/demo",
      },
    });

    const result = await buildElectrobun(cfg, {
      cwd: root,
      platform: "linux",
      arch: "x64",
      channel: "canary",
    });

    assert.equal(result.target, "electrobun");
    assert.equal(result.version, "1.4.0");

    const snapshot = decodeArchiveSnapshot(
      readFileSync(join(root, "release", "archive-snapshot.json"), "utf8"),
    );
    assert.deepEqual(snapshot.args, ["build", "--env=canary"]);
    assert.equal(snapshot.copy["dist/worker/clock.js"], "bun/worker/clock.js");
    assert.equal(snapshot.copy["dist/helper.cjs"], "bun/helper.cjs");
    assert.deepEqual(snapshot.versionJson, {
      version: "1.4.0",
      hash: "eb-hash-42",
      channel: "canary",
      bucketUrl: "https://releases.acme.example/demo",
      name: "DemoApp",
      identifier: "com.acme.demo",
    });
    assert.equal(snapshot.worker, "export const ticks = 7;\n");
    assert.equal(snapshot.utility, "module.exports = { ok: true };\n");
    assert.equal(snapshot.extra, "export const tool = 1;\n");

    const prebuilt = join(root, "prebuilt", "DemoApp");
    mkdirSync(join(prebuilt, "Resources"), { recursive: true });
    const prebuiltResult = await buildElectrobun(cfg, {
      cwd: root,
      platform: "linux",
      arch: "x64",
      prebuiltAppDir: prebuilt,
    });
    assert.equal(
      readFileSync(join(prebuiltResult.resourcesDir, "app", "bun", "worker", "clock.js"), "utf8"),
      "export const ticks = 7;\n",
    );
    assert.equal(
      readFileSync(join(prebuiltResult.resourcesDir, "app", "bun", "helper.cjs"), "utf8"),
      "module.exports = { ok: true };\n",
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
