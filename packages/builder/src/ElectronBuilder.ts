import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import {
  resolveAppVersion,
  resolveIconPath,
  toBuildArch,
  toBuildPlatform,
  toNodePlatform,
  type BuildArch,
  type BuildPlatform,
  type DesktopBuildConfig,
  type DesktopBuildResult,
  type ElectronFileRule,
  type ReleaseChannel,
} from "./Config.ts";
import {
  assertDeclaredAssetsExist,
  collectEntryAssets,
  normalizeEntryPath,
  posixBasename,
  posixDirname,
  resolveElectronAssetRoot,
  validateNonAotAsset,
} from "./internal/entries.ts";
import { resolveBuilderTool } from "./internal/toolCli.ts";
import { generateElectronAppUpdateYml } from "./Updates.ts";

export interface ElectronBuildOptions {
  readonly cwd?: string;
  readonly platform?: BuildPlatform;
  readonly arch?: BuildArch;
  readonly version?: string;
  readonly channel?: ReleaseChannel;
  readonly dirOnly?: boolean;
  readonly publish?: "never" | "always" | "onTag" | "onTagOrDraft";
  readonly signExecutable?: boolean;
  readonly electronBuilderBin?: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const defaultTargetsFor = (platform: BuildPlatform, arch: BuildArch) => {
  if (platform === "win") return [{ target: "nsis", arch: [arch] }];
  if (platform === "mac")
    return [
      { target: "dmg", arch: [arch] },
      { target: "zip", arch: [arch] },
    ];
  return [
    { target: "AppImage", arch: [arch] },
    { target: "deb", arch: [arch] },
  ];
};

const createElectronBuilderConfig = (
  config: DesktopBuildConfig,
  options: {
    readonly platform?: BuildPlatform;
    readonly arch?: BuildArch;
    readonly version?: string;
    readonly channel?: ReleaseChannel;
    readonly signExecutable?: boolean;
    readonly stagedAssetsDir?: string;
  } = {},
): Record<string, unknown> => {
  const arch = options.arch ?? toBuildArch();
  const electron = config.electron ?? {};
  const extraConfig = electron.extraConfig ?? {};
  const outputDir = config.outputDir ?? "release";
  const winIcon = electron.win?.icon ?? resolveIconPath(config.icon, "win");
  const macIcon = electron.mac?.icon ?? resolveIconPath(config.icon, "mac");
  const linuxIcon = electron.linux?.icon ?? resolveIconPath(config.icon, "linux");

  const mainEntry = normalizeEntryPath(config.entry.main, "entry.main");
  const rawExtraMetadata = extraConfig["extraMetadata"];
  const existingExtraMetadata: Record<string, unknown> = isRecord(rawExtraMetadata)
    ? { ...rawExtraMetadata }
    : {};
  if (typeof existingExtraMetadata["main"] === "string") {
    const existingMain = normalizeEntryPath(
      existingExtraMetadata["main"],
      "electron.extraConfig.extraMetadata.main",
    );
    if (existingMain !== mainEntry) {
      throw new Error(
        `Conflicting Electron main entrypoints: entry.main is ${JSON.stringify(mainEntry)} while electron.extraConfig.extraMetadata.main is ${JSON.stringify(existingExtraMetadata["main"])}.`,
      );
    }
  }
  const resolvedVersion =
    options.version ??
    (config.version !== undefined && config.version.trim().length > 0
      ? config.version.trim()
      : undefined);
  const extraMetadata: Record<string, unknown> = {
    ...existingExtraMetadata,
    main: mainEntry,
    ...(resolvedVersion === undefined ? {} : { version: resolvedVersion }),
  };

  const assets = collectEntryAssets(config.entry);
  for (const asset of assets) validateNonAotAsset("electron", asset);

  const assetRoot = resolveElectronAssetRoot(config.entry);
  const groupedFileSets = new Map<string, { readonly from: string; readonly to: string; readonly filter: string[] }>();
  let hasStagedAssets = false;
  for (const asset of assets) {
    const destRel = assetRoot === "." ? asset.output : `${assetRoot}/${asset.output}`;
    const sourceBase = posixBasename(asset.source);
    const destBase = posixBasename(destRel);
    if (sourceBase !== destBase) {
      if (options.stagedAssetsDir === undefined) {
        throw new Error(
          `Electron static config cannot rename ${asset.kind} asset ${JSON.stringify(asset.source)} to ${JSON.stringify(asset.output)}. Match the output filename or run buildElectron so renamed assets are staged before packaging.`,
        );
      }
      hasStagedAssets = true;
      continue;
    }
    const from = posixDirname(asset.source);
    const to = posixDirname(destRel);
    const key = `${from}\0${to}`;
    let group = groupedFileSets.get(key);
    if (group === undefined) {
      group = { from, to, filter: [] };
      groupedFileSets.set(key, group);
    }
    if (!group.filter.includes(sourceBase)) group.filter.push(sourceBase);
  }
  const assetFileRules: ElectronFileRule[] = [...groupedFileSets.values()];
  if (hasStagedAssets && options.stagedAssetsDir !== undefined) {
    assetFileRules.push({ from: options.stagedAssetsDir, to: ".", filter: ["**/*"] });
  }

  const rawExtraFiles = extraConfig["files"];
  const baseFiles: unknown[] | undefined =
    electron.files !== undefined
      ? [...electron.files]
      : Array.isArray(rawExtraFiles)
        ? rawExtraFiles.slice()
        : undefined;
  const files =
    assetFileRules.length > 0 ? [...(baseFiles ?? ["**/*"]), ...assetFileRules] : baseFiles;

  const channel = options.channel ?? config.updater?.channel;
  const updaterCacheDirName =
    config.updater?.updaterCacheDirName ?? config.publish?.updaterCacheDirName;
  const publish =
    config.publish === undefined || config.updater?.enabled === false
      ? undefined
      : config.publish.provider === "github"
        ? {
            provider: "github",
            owner: config.publish.owner,
            repo: config.publish.repo,
            releaseType: config.publish.releaseType ?? "release",
            ...(config.publish.host === undefined ? {} : { host: config.publish.host }),
            ...(channel === undefined || channel === "stable" ? {} : { channel }),
            ...(updaterCacheDirName === undefined ? {} : { updaterCacheDirName }),
          }
        : {
            provider: "generic",
            url: config.publish.url,
            ...(channel === undefined || channel === "stable" ? {} : { channel }),
            ...(updaterCacheDirName === undefined ? {} : { updaterCacheDirName }),
          };

  const signExecutable =
    options.signExecutable ?? electron.win?.signExecutable ?? electron.signExecutable;

  return {
    appId: config.appId,
    productName: config.productName,
    artifactName:
      electron.artifactName ?? `${config.productName}-\${version}-\${os}-\${arch}.\${ext}`,
    ...(electron.electronUpdaterCompatibility === undefined
      ? { electronUpdaterCompatibility: ">=6.0.0" }
      : { electronUpdaterCompatibility: electron.electronUpdaterCompatibility }),
    ...(electron.asar === undefined ? {} : { asar: electron.asar }),
    ...(publish === undefined ? {} : { publish }),
    directories: {
      output: outputDir,
      ...(electron.buildResources === undefined ? {} : { buildResources: electron.buildResources }),
    },
    ...(config.extraResources === undefined
      ? {}
      : {
          extraResources: config.extraResources.map((spec) => ({
            from: spec.from,
            to: spec.to,
            ...(spec.filter === undefined ? {} : { filter: [...spec.filter] }),
          })),
        }),
    mac: {
      ...(macIcon === undefined ? {} : { icon: macIcon }),
      ...(electron.mac?.category === undefined ? {} : { category: electron.mac.category }),
      target: electron.mac?.target ?? defaultTargetsFor("mac", arch),
    },
    linux: {
      ...(linuxIcon === undefined ? {} : { icon: linuxIcon }),
      ...(electron.linux?.category === undefined ? {} : { category: electron.linux.category }),
      ...(electron.linux?.maintainer === undefined
        ? {}
        : { maintainer: electron.linux.maintainer }),
      ...(electron.linux?.executableName === undefined
        ? {}
        : { executableName: electron.linux.executableName }),
      ...(electron.linux?.syncDesktopName === undefined
        ? {}
        : { syncDesktopName: electron.linux.syncDesktopName }),
      target: electron.linux?.target ?? defaultTargetsFor("linux", arch),
    },
    ...(electron.deb === undefined ? {} : { deb: electron.deb }),
    win: {
      ...(winIcon === undefined ? {} : { icon: winIcon }),
      ...(signExecutable === undefined ? {} : { signExecutable }),
      target: electron.win?.target ?? defaultTargetsFor("win", arch),
    },
    ...(electron.nsis === undefined ? {} : { nsis: electron.nsis }),
    ...extraConfig,
    ...(files === undefined ? {} : { files }),
    extraMetadata,
  };
};

/**
 * Projects a declarative `DesktopBuildConfig` into an `electron-builder` configuration object.
 * Keeps Electron and Electrobun aligned on `appId`, `productName`, `extraResources`, and `publish`.
 */
export const generateElectronBuilderConfig = (
  config: DesktopBuildConfig,
  options: {
    readonly platform?: BuildPlatform;
    readonly arch?: BuildArch;
    readonly version?: string;
    readonly channel?: ReleaseChannel;
    readonly signExecutable?: boolean;
  } = {},
): Record<string, unknown> => createElectronBuilderConfig(config, options);

const unpackedDirName = (platform: BuildPlatform, arch: BuildArch): string => {
  if (platform === "win") return arch === "arm64" ? "win-arm64-unpacked" : "win-unpacked";
  if (platform === "linux") return arch === "arm64" ? "linux-arm64-unpacked" : "linux-unpacked";
  return arch === "arm64" ? "mac-arm64" : "mac";
};

const resourcesDirOf = (appOutDir: string, platform: BuildPlatform, productName: string): string =>
  platform === "mac"
    ? join(appOutDir, `${productName}.app`, "Contents", "Resources")
    : join(appOutDir, "resources");

const writeAfterPackScript = (params: {
  readonly stagingDir: string;
  readonly productName: string;
  readonly updateYml: string;
  readonly existingAfterPack?: string;
}): { readonly scriptPath: string; readonly receiptPath: string } => {
  const scriptPath = join(params.stagingDir, "after-pack.cjs");
  const receiptPath = join(params.stagingDir, "after-pack-receipt.json");
  const payload = {
    productName: params.productName,
    updateYml: params.updateYml,
    receiptPath,
    ...(params.existingAfterPack === undefined
      ? {}
      : { existingAfterPack: params.existingAfterPack }),
  };
  const script = `"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const payload = ${JSON.stringify(payload)};

function resolveResourcesDir(context) {
  const appOutDir = path.resolve(context.appOutDir);
  if (context.electronPlatformName === "darwin") {
    const filename =
      context.packager &&
      context.packager.appInfo &&
      typeof context.packager.appInfo.productFilename === "string"
        ? context.packager.appInfo.productFilename
        : payload.productName;
    const preferred = path.join(appOutDir, filename + ".app");
    if (fs.existsSync(preferred)) return path.join(preferred, "Contents", "Resources");
    const entries = fs.existsSync(appOutDir)
      ? fs
          .readdirSync(appOutDir, { withFileTypes: true })
          .filter((entry) => entry.isDirectory() && entry.name.endsWith(".app"))
      : [];
    if (entries.length === 1) return path.join(appOutDir, entries[0].name, "Contents", "Resources");
    return path.join(preferred, "Contents", "Resources");
  }
  return path.join(appOutDir, "resources");
}

async function afterPack(context) {
  const appOutDir = path.resolve(context.appOutDir);
  const resourcesDir = resolveResourcesDir(context);
  fs.mkdirSync(resourcesDir, { recursive: true });
  const updateConfigPath = path.join(resourcesDir, "app-update.yml");
  fs.writeFileSync(updateConfigPath, payload.updateYml, "utf8");
  fs.writeFileSync(
    payload.receiptPath,
    JSON.stringify({ appOutDir, resourcesDir, updateConfigPath }, null, 2),
    "utf8",
  );
  if (payload.existingAfterPack) {
    const mod = await import(pathToFileURL(payload.existingAfterPack).href);
    const fn =
      typeof mod.default === "function"
        ? mod.default
        : typeof mod.afterPack === "function"
          ? mod.afterPack
          : undefined;
    if (fn) await fn(context);
  }
}

module.exports = afterPack;
module.exports.default = afterPack;
module.exports.afterPack = afterPack;
`;
  writeFileSync(scriptPath, script, "utf8");
  return { scriptPath, receiptPath };
};

interface AfterPackReceipt {
  readonly appOutDir?: string;
  readonly resourcesDir?: string;
  readonly updateConfigPath?: string;
}

const readAfterPackReceipt = (receiptPath: string): AfterPackReceipt | undefined => {
  if (!existsSync(receiptPath)) return undefined;
  const parsed: unknown = JSON.parse(readFileSync(receiptPath, "utf8"));
  if (!isRecord(parsed)) return undefined;
  return {
    ...(typeof parsed["appOutDir"] === "string" ? { appOutDir: parsed["appOutDir"] } : {}),
    ...(typeof parsed["resourcesDir"] === "string" ? { resourcesDir: parsed["resourcesDir"] } : {}),
    ...(typeof parsed["updateConfigPath"] === "string"
      ? { updateConfigPath: parsed["updateConfigPath"] }
      : {}),
  };
};

/**
 * Packages the Electron target via `electron-builder`, running shared `beforeBuild` / `afterPack`
 * hooks and ensuring `resources/app-update.yml` is emitted even on `--dir` builds.
 */
export const buildElectron = async (
  config: DesktopBuildConfig,
  options: ElectronBuildOptions = {},
): Promise<DesktopBuildResult> => {
  const cwd = resolve(options.cwd ?? process.cwd());
  const platform = options.platform ?? toBuildPlatform();
  const nodePlatform = toNodePlatform(platform);
  const arch = options.arch ?? toBuildArch();
  const version = options.version ?? resolveAppVersion(config, cwd);
  const channel = options.channel ?? config.updater?.channel;
  const outputDir = resolve(cwd, config.outputDir ?? "release");
  const dirOnly = options.dirOnly ?? false;

  const hookCtx = {
    target: "electron" as const,
    platform,
    nodePlatform,
    arch,
    version,
    cwd,
    outputDir,
    config,
  };
  await config.hooks?.beforeBuild?.(hookCtx);

  const mainEntry = normalizeEntryPath(config.entry.main, "entry.main");
  const assets = collectEntryAssets(config.entry);
  for (const asset of assets) validateNonAotAsset("electron", asset);
  assertDeclaredAssetsExist("electron", cwd, assets);

  const hasExplicitNodeModules = (config.electron?.files ?? []).some((rule) =>
    typeof rule === "string"
      ? rule.includes("node_modules")
      : rule.from.includes("node_modules") || rule.to.includes("node_modules"),
  );
  const skipDepDiscovery = config.electron?.skipDependencyDiscovery ?? hasExplicitNodeModules;
  const updateYml = generateElectronAppUpdateYml(
    config,
    channel === undefined ? {} : { channel },
  );

  const staging = mkdtempSync(join(tmpdir(), "sewed-builder-electron-"));
  let receipt: AfterPackReceipt | undefined;
  try {
    const assetRoot = resolveElectronAssetRoot(config.entry);
    let stagedAssetsDir: string | undefined;
    for (const asset of assets) {
      const destRel = assetRoot === "." ? asset.output : `${assetRoot}/${asset.output}`;
      if (posixBasename(asset.source) === posixBasename(destRel)) continue;
      stagedAssetsDir ??= join(staging, "entry-assets");
      const target = join(stagedAssetsDir, ...destRel.split("/"));
      mkdirSync(dirname(target), { recursive: true });
      cpSync(resolve(cwd, asset.source), target, { force: true });
    }

    const generated = createElectronBuilderConfig(config, {
      platform,
      arch,
      version,
      ...(channel === undefined ? {} : { channel }),
      ...(options.signExecutable === undefined ? {} : { signExecutable: options.signExecutable }),
      ...(stagedAssetsDir === undefined ? {} : { stagedAssetsDir }),
    });

    if (skipDepDiscovery && generated["beforeBuild"] === undefined) {
      const beforeBuildPath = join(staging, "before-build.mjs");
      writeFileSync(
        beforeBuildPath,
        "export async function beforeBuild() { return false; }\nexport default beforeBuild;\n",
        "utf8",
      );
      generated["beforeBuild"] = beforeBuildPath;
      // electron-builder only honors a `beforeBuild` hook's `false` return (which disables
      // automatic node_modules crawling) when `npmRebuild` is not explicitly set to false.
      delete generated["npmRebuild"];
    }

    let receiptPath: string | undefined;
    if (updateYml !== undefined) {
      const priorAfterPack = generated["afterPack"];
      if (priorAfterPack !== undefined && typeof priorAfterPack !== "string") {
        throw new Error(
          "electron.extraConfig.afterPack must be a module path string when serialized for electron-builder",
        );
      }
      const prepared = writeAfterPackScript({
        stagingDir: staging,
        productName: config.productName,
        updateYml,
        ...(priorAfterPack === undefined ? {} : { existingAfterPack: resolve(cwd, priorAfterPack) }),
      });
      generated["afterPack"] = prepared.scriptPath;
      receiptPath = prepared.receiptPath;
    }

    const configPath = join(staging, "electron-builder.json");
    writeFileSync(configPath, `${JSON.stringify(generated, null, 2)}\n`);

    const platformFlag = platform === "win" ? "--win" : platform === "mac" ? "--mac" : "--linux";
    const archFlag = arch === "arm64" ? "--arm64" : "--x64";
    const args = [
      "--config",
      configPath,
      platformFlag,
      archFlag,
      ...(dirOnly ? ["--dir"] : []),
      "--publish",
      options.publish ?? "never",
      `-c.extraMetadata.version=${version}`,
      `-c.extraMetadata.main=${mainEntry}`,
    ];

    const invocation = resolveBuilderTool({
      cwd,
      packageName: "electron-builder",
      binName: "electron-builder",
      ...(options.electronBuilderBin === undefined
        ? {}
        : { explicitBin: options.electronBuilderBin }),
      args,
    });
    const result = spawnSync(invocation.command, invocation.args, { cwd, stdio: "inherit" });
    if (result.error !== undefined) {
      throw new Error(`Failed to execute electron-builder: ${result.error.message}`, {
        cause: result.error,
      });
    }
    if (result.status !== 0) {
      const detail =
        result.signal !== null
          ? `terminated by signal ${result.signal}`
          : `exited with code ${result.status ?? 1}`;
      throw new Error(`electron-builder ${detail}`);
    }
    if (receiptPath !== undefined) receipt = readAfterPackReceipt(receiptPath);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }

  const appOutDir = receipt?.appOutDir ?? join(outputDir, unpackedDirName(platform, arch));
  const resourcesDir =
    receipt?.resourcesDir ?? resourcesDirOf(appOutDir, platform, config.productName);
  let updateConfigPath = receipt?.updateConfigPath;

  if (updateConfigPath === undefined && updateYml !== undefined && existsSync(resourcesDir)) {
    mkdirSync(resourcesDir, { recursive: true });
    updateConfigPath = join(resourcesDir, "app-update.yml");
    writeFileSync(updateConfigPath, updateYml, "utf8");
  }

  await config.hooks?.afterPack?.({
    ...hookCtx,
    appOutDir,
    resourcesDir,
    dirOnly,
  });

  return {
    target: "electron",
    platform,
    arch,
    version,
    appOutDir,
    resourcesDir,
    ...(updateConfigPath === undefined ? {} : { updateConfigPath }),
  };
};
