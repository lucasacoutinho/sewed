import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { AotBuildOptions, AotWindowsOptions } from "@sewed/electrobun/aot";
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
  type ReleaseChannel,
} from "./Config.ts";
import {
  assertDeclaredAssetsExist,
  collectEntryAssets,
  stageDeclaredBunAssets,
  validateNonAotAsset,
} from "./internal/entries.ts";
import { resolveBuilderTool } from "./internal/toolCli.ts";
import { stageExtraResources } from "./Resources.ts";
import { generateElectrobunVersionJson, resolveElectrobunBaseUrl } from "./Updates.ts";

export interface ElectrobunBuildOptions {
  readonly cwd?: string;
  readonly platform?: BuildPlatform;
  readonly arch?: BuildArch;
  readonly version?: string;
  readonly channel?: ReleaseChannel;
  readonly dirOnly?: boolean;
  /** Skip running `electrobun build` when pointing at a prebuilt Electrobun bundle directory. */
  readonly prebuiltAppDir?: string;
  readonly electrobunBin?: string;
}

/**
 * Projects a declarative `DesktopBuildConfig` into an Electrobun 2.x `electrobun.config.ts`
 * configuration object, binding `release.baseUrl` to the shared `publish` metadata.
 */
export const generateElectrobunConfig = (
  config: DesktopBuildConfig,
  options: {
    readonly version?: string;
    readonly cwd?: string;
    readonly postBuildScript?: string;
  } = {},
): Record<string, unknown> => {
  const cwd = resolve(options.cwd ?? process.cwd());
  const version = options.version ?? resolveAppVersion(config, cwd);
  const eb = config.electrobun ?? {};
  const renderer = eb.renderer ?? "native";
  const baseUrl = resolveElectrobunBaseUrl(config);

  const assets = collectEntryAssets(config.entry);
  const hasAot = eb.aot !== undefined;
  const copy: Record<string, string> = {
    [config.entry.renderer]: "views/mainview",
  };
  const assetSources = new Map<string, string>();
  const assetDests = new Map<string, string>();
  if (!hasAot) {
    for (const asset of assets) {
      validateNonAotAsset("electrobun", asset);
      const dest = `bun/${asset.output}`;
      const existingDest = copy[asset.source];
      if (existingDest !== undefined && existingDest !== dest) {
        throw new Error(
          `Conflicting Electrobun copy source ${JSON.stringify(asset.source)}: mapped to both ${JSON.stringify(existingDest)} and ${JSON.stringify(dest)}.`,
        );
      }
      const existingSource = assetDests.get(dest);
      if (existingSource !== undefined && existingSource !== asset.source) {
        throw new Error(
          `Conflicting Electrobun copy destination ${JSON.stringify(dest)}: mapped from both ${JSON.stringify(existingSource)} and ${JSON.stringify(asset.source)}.`,
        );
      }
      copy[asset.source] = dest;
      assetSources.set(asset.source, dest);
      assetDests.set(dest, asset.source);
    }
  }
  for (const [src, dst] of Object.entries(eb.extraCopy ?? {})) {
    const declaredDest = assetSources.get(src);
    if (declaredDest !== undefined && declaredDest !== dst) {
      throw new Error(
        `Conflicting Electrobun copy rule for ${JSON.stringify(src)}: entry assets map it to ${JSON.stringify(declaredDest)} while electrobun.extraCopy maps it to ${JSON.stringify(dst)}.`,
      );
    }
    const declaredSource = assetDests.get(dst);
    if (declaredSource !== undefined && declaredSource !== src) {
      throw new Error(
        `Conflicting Electrobun copy destination ${JSON.stringify(dst)}: entry assets map ${JSON.stringify(declaredSource)} while electrobun.extraCopy maps ${JSON.stringify(src)}.`,
      );
    }
    copy[src] = dst;
  }

  const winIcon = resolveIconPath(config.icon, "win");
  const macIcon = resolveIconPath(config.icon, "mac");
  const linuxIcon = resolveIconPath(config.icon, "linux");

  const extraConfig = eb.extraConfig ?? {};
  const existingScripts =
    typeof extraConfig["scripts"] === "object" && extraConfig["scripts"] !== null
      ? (extraConfig["scripts"] as Record<string, unknown>)
      : undefined;

  const outputDir = (config.outputDir ?? "release").replace(/\/+$/, "");
  const buildFolder = `${outputDir}/electrobun`;
  const artifactFolder = `${outputDir}/electrobun-artifacts`;

  return {
    app: {
      name: config.productName,
      identifier: config.appId,
      version,
      ...(config.description === undefined ? {} : { description: config.description }),
    },
    build: {
      mainProcess: "bun",
      buildFolder,
      artifactFolder,
      bun: {
        entrypoint: config.entry.electrobunMain ?? config.entry.main,
      },
      copy,
      mac: {
        bundleCEF: renderer === "cef",
        defaultRenderer: renderer,
        ...(macIcon === undefined ? {} : { icons: macIcon }),
        ...(eb.mac ?? {}),
      },
      linux: {
        bundleCEF: renderer === "cef",
        defaultRenderer: renderer,
        ...(linuxIcon === undefined ? {} : { icon: linuxIcon }),
        ...(eb.linux ?? {}),
      },
      win: {
        bundleCEF: renderer === "cef",
        defaultRenderer: renderer,
        ...(winIcon === undefined ? {} : { icon: winIcon }),
        ...(eb.win ?? {}),
      },
    },
    ...(baseUrl === undefined ? {} : { release: { baseUrl } }),
    runtime: {
      exitOnLastWindowClosed: eb.exitOnLastWindowClosed ?? false,
    },
    ...extraConfig,
    ...(options.postBuildScript === undefined
      ? {}
      : {
          scripts: {
            ...(existingScripts ?? {}),
            postBuild: options.postBuildScript,
          },
        }),
  };
};

/** Emits a standalone `electrobun.config.ts` module from a `DesktopBuildConfig`. */
export const generateElectrobunConfigSource = (
  config: DesktopBuildConfig,
  options?: {
    readonly version?: string;
    readonly cwd?: string;
    readonly postBuildScript?: string;
  },
): string => {
  const obj = generateElectrobunConfig(config, options);
  return `export default ${JSON.stringify(obj, null, 2)};\n`;
};

const locateBuiltElectrobunDir = (
  cwd: string,
  buildFolder: string,
  envChannel: ReleaseChannel,
  platform: BuildPlatform,
  arch: BuildArch,
  productName: string,
): string => {
  const buildRoot = resolve(cwd, buildFolder);
  const platformKey = platform === "mac" ? "macos" : platform;
  const candidateFolder = join(buildRoot, `${envChannel}-${platformKey}-${arch}`);
  if (existsSync(candidateFolder)) {
    const entries = readdirSync(candidateFolder, { withFileTypes: true }).filter((entry) =>
      entry.isDirectory(),
    );
    const preferred = entries.find(
      (entry) =>
        entry.name === productName ||
        entry.name === `${productName}-${envChannel}` ||
        entry.name === `${productName}.app` ||
        entry.name === `${productName}-${envChannel}.app`,
    );
    if (preferred !== undefined) return join(candidateFolder, preferred.name);
    if (entries.length === 1) return join(candidateFolder, entries[0]!.name);
  }
  throw new Error(
    `Could not locate built Electrobun app directory under ${candidateFolder}. Check electrobun build output or pass prebuiltAppDir.`,
  );
};

const resolveElectrobunResourcesDir = (appDir: string): string => {
  const resolved = resolve(appDir);
  if (existsSync(join(resolved, "Contents", "MacOS"))) {
    return join(resolved, "Contents", "Resources");
  }
  return join(resolved, "Resources");
};

const hasUnpackedAppLayout = (appDir: string): boolean => {
  const resolved = resolve(appDir);
  const binDir = existsSync(join(resolved, "Contents", "MacOS"))
    ? join(resolved, "Contents", "MacOS")
    : join(resolved, "bin");
  return (
    existsSync(join(binDir, "bun")) ||
    existsSync(join(binDir, "bun.exe")) ||
    existsSync(join(resolveElectrobunResourcesDir(resolved), "app", "bun"))
  );
};

const writeMergedVersionJson = (
  resourcesDir: string,
  config: DesktopBuildConfig,
  version: string,
  channel: ReleaseChannel,
): string => {
  const versionPath = join(resourcesDir, "version.json");
  let existingHash: string | undefined;
  if (existsSync(versionPath)) {
    try {
      const parsed = JSON.parse(readFileSync(versionPath, "utf8")) as { readonly hash?: unknown };
      if (typeof parsed.hash === "string" && parsed.hash.length > 0) {
        existingHash = parsed.hash;
      }
    } catch {
      // Overwrite invalid version.json cleanly.
    }
  }
  const manifest = generateElectrobunVersionJson(config, {
    version,
    channel,
    ...(existingHash === undefined ? {} : { hash: existingHash }),
  });
  mkdirSync(resourcesDir, { recursive: true });
  writeFileSync(versionPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  return versionPath;
};

const toWindowsFileVersion = (version: string | undefined): string | undefined => {
  if (version === undefined) return undefined;
  const match = /^(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?/.exec(version.trim());
  if (match === null) return undefined;
  return `${match[1]}.${match[2]}.${match[3]}.${match[4] ?? "0"}`;
};

const resolveElectrobunAotWindows = (
  config: Pick<
    DesktopBuildConfig,
    "productName" | "author" | "description" | "icon" | "electrobun"
  >,
  version: string,
  platform: BuildPlatform,
): AotWindowsOptions | undefined => {
  const explicit = config.electrobun?.aot?.windows;
  if (platform !== "win" && explicit === undefined) return undefined;
  const icon = explicit?.icon ?? resolveIconPath(config.icon, "win");
  const title = explicit?.title ?? config.productName;
  const publisher = explicit?.publisher ?? config.author;
  const winVersion = explicit?.version ?? toWindowsFileVersion(version);
  const description = explicit?.description ?? config.description;
  return {
    hideConsole: explicit?.hideConsole ?? true,
    ...(icon === undefined ? {} : { icon }),
    ...(title === undefined ? {} : { title }),
    ...(publisher === undefined ? {} : { publisher }),
    ...(winVersion === undefined ? {} : { version: winVersion }),
    ...(description === undefined ? {} : { description }),
    ...(explicit?.copyright === undefined ? {} : { copyright: explicit.copyright }),
  };
};

/** Builds the `@sewed/electrobun/aot` option object from a declarative `DesktopBuildConfig`. */
export const buildElectrobunAotOptions = (
  appOutDir: string,
  cwd: string,
  config: DesktopBuildConfig,
  options: { readonly version?: string; readonly platform?: BuildPlatform } = {},
): AotBuildOptions | undefined => {
  const aot = config.electrobun?.aot;
  if (aot === undefined) return undefined;
  const version = options.version ?? resolveAppVersion(config, cwd);
  const platform = options.platform ?? toBuildPlatform();
  const windows = resolveElectrobunAotWindows(config, version, platform);
  return {
    appDir: appOutDir,
    cwd,
    entrypoint: config.entry.electrobunMain ?? config.entry.main,
    ...(aot.mode === undefined ? {} : { mode: aot.mode }),
    ...(aot.binaryName === undefined ? {} : { binaryName: aot.binaryName }),
    ...(aot.pruneInterpreter === undefined ? {} : { pruneInterpreter: aot.pruneInterpreter }),
    ...(aot.pruneUpdaterTools === undefined ? {} : { pruneUpdaterTools: aot.pruneUpdaterTools }),
    ...(aot.jitPolicy === undefined ? {} : { jitPolicy: aot.jitPolicy }),
    ...(aot.bytecodeOrder === undefined ? {} : { bytecodeOrder: aot.bytecodeOrder }),
    ...(aot.trim === undefined ? {} : { trim: aot.trim }),
    ...(aot.aotOrder === undefined ? {} : { aotOrder: aot.aotOrder }),
    ...(aot.aotRecordOrder === undefined ? {} : { aotRecordOrder: aot.aotRecordOrder }),
    ...(aot.aotHarden === undefined ? {} : { aotHarden: aot.aotHarden }),
    ...(aot.explain === undefined ? {} : { explain: aot.explain }),
    ...(aot.disallowCodeGenerationFromStrings === undefined
      ? {}
      : { disallowCodeGenerationFromStrings: aot.disallowCodeGenerationFromStrings }),
    ...(windows === undefined ? {} : { windows }),
    ...(aot.devkitRoot === undefined ? {} : { devkitRoot: aot.devkitRoot }),
    ...(aot.bunPath === undefined ? {} : { bunPath: aot.bunPath }),
    ...(config.entry.workers === undefined ? {} : { workers: config.entry.workers }),
    ...(config.entry.utilities === undefined ? {} : { utilities: config.entry.utilities }),
  };
};

const runAotForBundle = async (
  appOutDir: string,
  cwd: string,
  config: DesktopBuildConfig,
  version: string,
  platform: BuildPlatform,
): Promise<string | undefined> => {
  const aotOptions = buildElectrobunAotOptions(appOutDir, cwd, config, { version, platform });
  if (aotOptions === undefined) return undefined;
  const { buildAot } = await import("@sewed/electrobun/aot");
  const aotResult = buildAot(aotOptions);
  return aotResult.outputPath;
};

const resolveAotModuleUrl = (cwd: string): string | undefined => {
  const localEntry = join(cwd, "node_modules", "@sewed", "electrobun", "lib", "aot.js");
  if (existsSync(localEntry)) return pathToFileURL(localEntry).href;
  try {
    return import.meta.resolve("@sewed/electrobun/aot");
  } catch {
    return undefined;
  }
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const resolveOwnModuleUrl = (fileBase: string): string => {
  const siblingJs = new URL(`./${fileBase}.js`, import.meta.url);
  if (existsSync(fileURLToPath(siblingJs))) return siblingJs.href;
  const libJs = new URL(`../lib/${fileBase}.js`, import.meta.url);
  if (existsSync(fileURLToPath(libJs))) return libJs.href;
  return new URL(`./${fileBase}.ts`, import.meta.url).href;
};

const writePostBuildScript = (params: {
  readonly stagingDir: string;
  readonly cwd: string;
  readonly platform: BuildPlatform;
  readonly arch: BuildArch;
  readonly version: string;
  readonly channel: ReleaseChannel;
  readonly config: DesktopBuildConfig;
}): { readonly scriptPath: string; readonly receiptPath: string } => {
  const scriptPath = join(params.stagingDir, "sewed-electrobun-postbuild.mjs");
  const receiptPath = join(params.stagingDir, "postbuild-receipt.json");
  const resourcesModuleUrl = resolveOwnModuleUrl("Resources");
  const updatesModuleUrl = resolveOwnModuleUrl("Updates");
  const aotModuleUrl =
    params.config.electrobun?.aot !== undefined ? resolveAotModuleUrl(params.cwd) : undefined;
  const aotOptions = buildElectrobunAotOptions("__APP_DIR__", params.cwd, params.config, {
    version: params.version,
    platform: params.platform,
  });
  const nonAotAssets =
    params.config.electrobun?.aot === undefined ? collectEntryAssets(params.config.entry) : [];
  const rawExtraScripts = params.config.electrobun?.extraConfig?.["scripts"];
  const rawPostBuild = isRecord(rawExtraScripts) ? rawExtraScripts["postBuild"] : undefined;
  const existingPostBuild =
    typeof rawPostBuild === "string" ? resolve(params.cwd, rawPostBuild) : undefined;
  const payload = {
    cwd: params.cwd,
    platform: params.platform,
    arch: params.arch,
    version: params.version,
    channel: params.channel,
    receiptPath,
    aotModuleUrl,
    aotOptions,
    nonAotAssets,
    ...(existingPostBuild === undefined ? {} : { existingPostBuild }),
    config: {
      appId: params.config.appId,
      productName: params.config.productName,
      entry: params.config.entry,
      extraResources: params.config.extraResources,
      publish: params.config.publish,
      updater: params.config.updater,
      electrobun: params.config.electrobun,
    },
  };
  const script = `import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { stageExtraResources } from ${JSON.stringify(resourcesModuleUrl)};
import { generateElectrobunVersionJson } from ${JSON.stringify(updatesModuleUrl)};

const params = ${JSON.stringify(payload)};
const buildDir = process.env["ELECTROBUN_BUILD_DIR"];
if (!buildDir) {
  throw new Error("ELECTROBUN_BUILD_DIR is not set during Electrobun postBuild hook");
}

const findAppDir = (root) => {
  if (
    existsSync(join(root, "Contents", "MacOS")) ||
    existsSync(join(root, "Resources")) ||
    existsSync(join(root, "bin"))
  ) {
    return root;
  }
  const entries = readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory());
  const preferred = entries.find(
    (e) =>
      e.name === params.config.productName ||
      e.name === params.config.productName + ".app" ||
      e.name === params.config.productName + "-" + params.channel ||
      e.name === params.config.productName + "-" + params.channel + ".app",
  );
  if (preferred) return join(root, preferred.name);
  if (entries.length === 1) return join(root, entries[0].name);
  return root;
};

const appDir = findAppDir(resolve(buildDir));
const resourcesDir = existsSync(join(appDir, "Contents", "MacOS"))
  ? join(appDir, "Contents", "Resources")
  : join(appDir, "Resources");

stageExtraResources(params.config.extraResources, {
  cwd: params.cwd,
  resourcesDir,
  platform: params.platform,
  arch: params.arch,
});

for (const asset of params.nonAotAssets) {
  const sourcePath = resolve(params.cwd, asset.source);
  const destPath = join(resourcesDir, "app", "bun", ...asset.output.split("/"));
  mkdirSync(dirname(destPath), { recursive: true });
  cpSync(sourcePath, destPath, { force: true });
}

let updateConfigPath;
if (params.config.updater?.enabled !== false) {
  const versionPath = join(resourcesDir, "version.json");
  let existingHash;
  if (existsSync(versionPath)) {
    try {
      const parsed = JSON.parse(readFileSync(versionPath, "utf8"));
      if (typeof parsed.hash === "string" && parsed.hash.length > 0) existingHash = parsed.hash;
    } catch {}
  }
  const manifest = generateElectrobunVersionJson(params.config, {
    version: params.version,
    channel: params.channel,
    ...(existingHash ? { hash: existingHash } : {}),
  });
  mkdirSync(resourcesDir, { recursive: true });
  writeFileSync(versionPath, JSON.stringify(manifest, null, 2) + "\\n", "utf8");
  updateConfigPath = versionPath;
}

let aotOutputPath;
if (params.aotOptions) {
  if (!params.aotModuleUrl) {
    throw new Error("Could not resolve @sewed/electrobun/aot for Electrobun AOT build");
  }
  const { buildAot } = await import(params.aotModuleUrl);
  const res = buildAot({
    ...params.aotOptions,
    appDir,
  });
  aotOutputPath = res.outputPath;
}

if (params.existingPostBuild) {
  await import(pathToFileURL(params.existingPostBuild).href);
}

writeFileSync(
  params.receiptPath,
  JSON.stringify({ appDir, resourcesDir, updateConfigPath, aotOutputPath }, null, 2),
  "utf8",
);
`;
  writeFileSync(scriptPath, script, "utf8");
  return { scriptPath, receiptPath };
};

/**
 * Packages the Electrobun target: runs `beforeBuild`, builds via `electrobun build` (unless
 * `prebuiltAppDir` is supplied), stages shared `extraResources`, writes `Resources/version.json`
 * bound to `publish`, optionally runs `@sewed/electrobun/aot`, and runs `afterPack`.
 *
 * When `dirOnly` is `true`, builds an unpacked runnable bundle (`--env=dev`) with `version.json`
 * configured for the requested `channel` so AOT and local execution work directly without
 * self-extractor wrapping. For full release builds (`--env=stable` / `--env=canary`), runs
 * resource staging and AOT inside Electrobun's `postBuild` hook before `.tar.zst` compression.
 */
export const buildElectrobun = async (
  config: DesktopBuildConfig,
  options: ElectrobunBuildOptions = {},
): Promise<DesktopBuildResult> => {
  const cwd = resolve(options.cwd ?? process.cwd());
  const platform = options.platform ?? toBuildPlatform();
  const nodePlatform = toNodePlatform(platform);
  const arch = options.arch ?? toBuildArch();
  const version = options.version ?? resolveAppVersion(config, cwd);
  const channel =
    options.channel ?? config.electrobun?.channel ?? config.updater?.channel ?? "stable";
  const outputDir = resolve(cwd, config.outputDir ?? "release");
  const dirOnly = options.dirOnly ?? false;
  // Electrobun only leaves an unpacked runnable bundle in `build/` for `--env=dev`;
  // `stable` and `canary` wrap the output into a self-extracting installer + `.tar.zst` update bundle.
  const electrobunEnv: ReleaseChannel = dirOnly ? "dev" : channel;
  const usesPostBuildHook = options.prebuiltAppDir === undefined && electrobunEnv !== "dev";

  const hookCtx = {
    target: "electrobun" as const,
    platform,
    nodePlatform,
    arch,
    version,
    cwd,
    outputDir,
    config,
  };
  await config.hooks?.beforeBuild?.(hookCtx);

  const assets = collectEntryAssets(config.entry);
  const hasAot = config.electrobun?.aot !== undefined;
  if (!hasAot) {
    for (const asset of assets) validateNonAotAsset("electrobun", asset);
    assertDeclaredAssetsExist("electrobun", cwd, assets);
  }

  let appOutDir: string;
  let postBuildReceipt:
    | {
        readonly appDir?: string;
        readonly resourcesDir?: string;
        readonly updateConfigPath?: string;
        readonly aotOutputPath?: string;
      }
    | undefined;

  if (options.prebuiltAppDir !== undefined) {
    appOutDir = resolve(cwd, options.prebuiltAppDir);
  } else {
    const staging = mkdtempSync(join(tmpdir(), "sewed-builder-electrobun-"));
    const configFile = join(cwd, "electrobun.config.ts");
    const hadPrior = existsSync(configFile);
    const priorContent = hadPrior ? readFileSync(configFile, "utf8") : undefined;
    try {
      let postBuildScript: string | undefined;
      let receiptPath: string | undefined;
      if (usesPostBuildHook) {
        const prepared = writePostBuildScript({
          stagingDir: staging,
          cwd,
          platform,
          arch,
          version,
          channel,
          config,
        });
        postBuildScript = prepared.scriptPath;
        receiptPath = prepared.receiptPath;
      }
      writeFileSync(
        configFile,
        generateElectrobunConfigSource(config, {
          version,
          cwd,
          ...(postBuildScript === undefined ? {} : { postBuildScript }),
        }),
        "utf8",
      );
      const args = ["build", `--env=${electrobunEnv}`];
      const invocation = resolveBuilderTool({
        cwd,
        packageName: "electrobun",
        binName: "electrobun",
        ...(options.electrobunBin === undefined ? {} : { explicitBin: options.electrobunBin }),
        args,
      });
      const result = spawnSync(invocation.command, invocation.args, { cwd, stdio: "inherit" });
      if (result.error !== undefined) {
        throw new Error(`Failed to execute electrobun: ${result.error.message}`, {
          cause: result.error,
        });
      }
      if (result.status !== 0) {
        const detail =
          result.signal !== null
            ? `terminated by signal ${result.signal}`
            : `exited with code ${result.status ?? 1}`;
        throw new Error(`electrobun build ${detail}`);
      }
      if (receiptPath !== undefined && existsSync(receiptPath)) {
        postBuildReceipt = JSON.parse(readFileSync(receiptPath, "utf8")) as {
          readonly appDir?: string;
          readonly resourcesDir?: string;
          readonly updateConfigPath?: string;
          readonly aotOutputPath?: string;
        };
      }
    } finally {
      if (hadPrior && priorContent !== undefined) {
        writeFileSync(configFile, priorContent, "utf8");
      } else if (!hadPrior) {
        rmSync(configFile, { force: true });
      }
      rmSync(staging, { recursive: true, force: true });
    }
    const outputDirRel = (config.outputDir ?? "release").replace(/\/+$/, "");
    appOutDir = locateBuiltElectrobunDir(
      cwd,
      `${outputDirRel}/electrobun`,
      electrobunEnv,
      platform,
      arch,
      config.productName,
    );
  }

  const resourcesDir = resolveElectrobunResourcesDir(appOutDir);
  let updateConfigPath = postBuildReceipt?.updateConfigPath;
  let aotOutputPath = postBuildReceipt?.aotOutputPath;

  if (postBuildReceipt === undefined) {
    stageExtraResources(config.extraResources, {
      cwd,
      resourcesDir,
      platform,
      arch,
    });
    if (!hasAot && assets.length > 0) {
      stageDeclaredBunAssets(assets, { cwd, resourcesDir });
    }

    updateConfigPath =
      config.updater?.enabled === false
        ? undefined
        : writeMergedVersionJson(resourcesDir, config, version, channel);

    if (hasUnpackedAppLayout(appOutDir)) {
      aotOutputPath = await runAotForBundle(appOutDir, cwd, config, version, platform);
    }
  } else if (config.updater?.enabled !== false && !existsSync(join(resourcesDir, "version.json"))) {
    // Also mirror version.json beside the outer self-extractor wrapper when absent.
    updateConfigPath = writeMergedVersionJson(resourcesDir, config, version, channel);
  }

  await config.hooks?.afterPack?.({
    ...hookCtx,
    appOutDir,
    resourcesDir,
    dirOnly,
  });

  return {
    target: "electrobun",
    platform,
    arch,
    version,
    appOutDir,
    resourcesDir,
    ...(updateConfigPath === undefined ? {} : { updateConfigPath }),
    ...(aotOutputPath === undefined ? {} : { aotOutputPath }),
  };
};
