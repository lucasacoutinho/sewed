#!/usr/bin/env node
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { defineDesktopBuild } from "./Config.ts";
import type {
  BuildArch,
  BuildPlatform,
  DesktopBuildConfig,
  DesktopTarget,
  JsonObject,
  ReleaseChannel,
} from "./Config.ts";
import { buildDesktop } from "./Build.ts";
import { generateElectronBuilderConfig } from "./ElectronBuilder.ts";
import { generateElectrobunConfig } from "./ElectrobunBuilder.ts";
import { generateElectronAppUpdateYml, resolveElectrobunBaseUrl } from "./Updates.ts";

interface CliArgs {
  readonly configPath?: string;
  readonly target: DesktopTarget | "all";
  readonly platform?: BuildPlatform;
  readonly arch?: BuildArch;
  readonly version?: string;
  readonly channel?: ReleaseChannel;
  readonly dirOnly: boolean;
  readonly signExecutable?: boolean;
  readonly printConfig: boolean;
}

const usage =
  "Usage: sewed-build [--config sewed.build.ts] [--target electron|electrobun|all] [--os win|mac|linux] [--arch x64|arm64] [--dir] [--version <semver>] [--channel stable|canary|dev] [--no-sign] [--print-config]";

const parseArgs = (argv: ReadonlyArray<string>): CliArgs => {
  let configPath: string | undefined;
  let target: DesktopTarget | "all" = "electrobun";
  let platform: BuildPlatform | undefined;
  let arch: BuildArch | undefined;
  let version: string | undefined;
  let channel: ReleaseChannel | undefined;
  let dirOnly = false;
  let signExecutable: boolean | undefined;
  let printConfig = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === undefined) {
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      console.log(usage);
      process.exit(0);
    }
    if (arg === "--dir") {
      dirOnly = true;
      continue;
    }
    if (arg === "--no-sign") {
      signExecutable = false;
      continue;
    }
    if (arg === "--print-config") {
      printConfig = true;
      continue;
    }
    const next = argv[i + 1];
    if (arg === "--config" && next !== undefined) {
      configPath = next;
      i++;
    } else if (
      arg === "--target" &&
      (next === "electron" || next === "electrobun" || next === "all")
    ) {
      target = next;
      i++;
    } else if (arg === "--os" && (next === "win" || next === "mac" || next === "linux")) {
      platform = next;
      i++;
    } else if (arg === "--arch" && (next === "x64" || next === "arm64")) {
      arch = next;
      i++;
    } else if (arg === "--version" && next !== undefined) {
      version = next;
      i++;
    } else if (arg === "--channel" && (next === "stable" || next === "canary" || next === "dev")) {
      channel = next;
      i++;
    } else {
      throw new Error(`Unknown or incomplete option: ${arg}\n${usage}`);
    }
  }
  return {
    ...(configPath === undefined ? null : { configPath }),
    target,
    ...(platform === undefined ? null : { platform }),
    ...(arch === undefined ? null : { arch }),
    ...(version === undefined ? null : { version }),
    ...(channel === undefined ? null : { channel }),
    dirOnly,
    ...(signExecutable === undefined ? null : { signExecutable }),
    printConfig,
  };
};

const isDesktopBuildConfig = (value: unknown): value is DesktopBuildConfig =>
  typeof value === "object" &&
  value !== null &&
  "appId" in value &&
  typeof value.appId === "string" &&
  "productName" in value &&
  typeof value.productName === "string" &&
  "entry" in value &&
  typeof value.entry === "object" &&
  value.entry !== null &&
  "main" in value.entry &&
  typeof value.entry.main === "string" &&
  "renderer" in value.entry &&
  typeof value.entry.renderer === "string";

const loadConfig = async (cwd: string, explicitPath?: string): Promise<DesktopBuildConfig> => {
  const candidates =
    explicitPath !== undefined
      ? [explicitPath]
      : ["sewed.build.mjs", "sewed.build.js", "sewed.build.ts"];
  const found = candidates.map((file) => resolve(cwd, file)).find((file) => existsSync(file));
  if (found === undefined) {
    throw new Error(
      `No Sewed build configuration found in ${cwd}. Create sewed.build.mjs or pass --config <file>.`,
    );
  }
  const mod: unknown = await import(pathToFileURL(found).href);
  if (typeof mod !== "object" || mod === null || !("default" in mod) || mod.default === undefined) {
    throw new Error(`${found} must default-export a defineDesktopBuild(...) config`);
  }
  if (!isDesktopBuildConfig(mod.default)) {
    throw new Error(`${found} default export is not a valid DesktopBuildConfig`);
  }
  return defineDesktopBuild(mod.default);
};

const main = async (): Promise<void> => {
  const args = parseArgs(process.argv.slice(2));
  const cwd = process.cwd();
  const config = await loadConfig(cwd, args.configPath);

  if (args.printConfig) {
    const out: {
      electron?: JsonObject;
      electronAppUpdateYml?: string | null;
      electrobun?: JsonObject;
      electrobunBaseUrl?: string | null;
    } = {};
    if (args.target === "electron" || args.target === "all") {
      out["electron"] = generateElectronBuilderConfig(config, {
        ...(args.platform === undefined ? null : { platform: args.platform }),
        ...(args.arch === undefined ? null : { arch: args.arch }),
        ...(args.version === undefined ? null : { version: args.version }),
        ...(args.channel === undefined ? null : { channel: args.channel }),
        ...(args.signExecutable === undefined ? null : { signExecutable: args.signExecutable }),
      });
      out["electronAppUpdateYml"] =
        generateElectronAppUpdateYml(
          config,
          args.channel === undefined ? {} : { channel: args.channel },
        ) ?? null;
    }
    if (args.target === "electrobun" || args.target === "all") {
      out["electrobun"] = generateElectrobunConfig(config, {
        cwd,
        ...(args.version === undefined ? null : { version: args.version }),
      });
      out["electrobunBaseUrl"] = resolveElectrobunBaseUrl(config) ?? null;
    }
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  const results = await buildDesktop(config, {
    target: args.target,
    cwd,
    dirOnly: args.dirOnly,
    ...(args.platform === undefined ? null : { platform: args.platform }),
    ...(args.arch === undefined ? null : { arch: args.arch }),
    ...(args.version === undefined ? null : { version: args.version }),
    ...(args.channel === undefined ? null : { channel: args.channel }),
    ...(args.signExecutable === undefined ? null : { signExecutable: args.signExecutable }),
  });
  console.log(JSON.stringify(results, null, 2));
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
