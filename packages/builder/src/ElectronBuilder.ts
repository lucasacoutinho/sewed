import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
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
} from "./Config.ts";
import { generateElectronAppUpdateYml } from "./Updates.ts";

export interface ElectronBuildOptions {
  readonly cwd?: string;
  readonly platform?: BuildPlatform;
  readonly arch?: BuildArch;
  readonly version?: string;
  readonly dirOnly?: boolean;
  readonly publish?: "never" | "always" | "onTag" | "onTagOrDraft";
  readonly signExecutable?: boolean;
  readonly electronBuilderBin?: string;
}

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

/**
 * Projects a declarative `DesktopBuildConfig` into an `electron-builder` configuration object.
 * Keeps Electron and Electrobun aligned on `appId`, `productName`, `extraResources`, and `publish`.
 */
export const generateElectronBuilderConfig = (
  config: DesktopBuildConfig,
  options: {
    readonly platform?: BuildPlatform;
    readonly arch?: BuildArch;
    readonly signExecutable?: boolean;
  } = {},
): Record<string, unknown> => {
  const arch = options.arch ?? toBuildArch();
  const electron = config.electron ?? {};
  const outputDir = config.outputDir ?? "release";
  const winIcon = electron.win?.icon ?? resolveIconPath(config.icon, "win");
  const macIcon = electron.mac?.icon ?? resolveIconPath(config.icon, "mac");
  const linuxIcon = electron.linux?.icon ?? resolveIconPath(config.icon, "linux");

  const publish =
    config.publish === undefined
      ? undefined
      : config.publish.provider === "github"
        ? {
            provider: "github",
            owner: config.publish.owner,
            repo: config.publish.repo,
            releaseType: config.publish.releaseType ?? "release",
            ...(config.publish.host === undefined ? {} : { host: config.publish.host }),
          }
        : {
            provider: "generic",
            url: config.publish.url,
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
    ...(electron.files === undefined ? {} : { files: electron.files }),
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
    ...(electron.extraConfig ?? {}),
  };
};

const unpackedDirName = (platform: BuildPlatform, arch: BuildArch): string => {
  if (platform === "win") return arch === "arm64" ? "win-arm64-unpacked" : "win-unpacked";
  if (platform === "linux") return arch === "arm64" ? "linux-arm64-unpacked" : "linux-unpacked";
  return arch === "arm64" ? "mac-arm64" : "mac";
};

const resourcesDirOf = (appOutDir: string, platform: BuildPlatform, productName: string): string =>
  platform === "mac"
    ? join(appOutDir, `${productName}.app`, "Contents", "Resources")
    : join(appOutDir, "resources");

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

  const generated = generateElectronBuilderConfig(config, {
    platform,
    arch,
    ...(options.signExecutable === undefined ? {} : { signExecutable: options.signExecutable }),
  });

  const hasExplicitNodeModules = (config.electron?.files ?? []).some((rule) =>
    typeof rule === "string"
      ? rule.includes("node_modules")
      : rule.from.includes("node_modules") || rule.to.includes("node_modules"),
  );
  const skipDepDiscovery = config.electron?.skipDependencyDiscovery ?? hasExplicitNodeModules;

  const staging = mkdtempSync(join(tmpdir(), "sewed-builder-electron-"));
  try {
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
    ];

    const command =
      options.electronBuilderBin ?? (process.platform === "win32" ? "pnpm.cmd" : "pnpm");
    const spawnArgs =
      options.electronBuilderBin !== undefined ? args : ["exec", "electron-builder", ...args];
    const result = spawnSync(command, spawnArgs, { cwd, stdio: "inherit" });
    if (result.error !== undefined) {
      throw new Error(`Failed to execute electron-builder: ${result.error.message}`, {
        cause: result.error,
      });
    }
    if (result.status !== 0) {
      throw new Error(`electron-builder exited with code ${result.status ?? 1}`);
    }
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }

  const appOutDir = join(outputDir, unpackedDirName(platform, arch));
  const resourcesDir = resourcesDirOf(appOutDir, platform, config.productName);
  let updateConfigPath: string | undefined;

  const updateYml = generateElectronAppUpdateYml(config);
  if (updateYml !== undefined && existsSync(resourcesDir)) {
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
