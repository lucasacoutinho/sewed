#!/usr/bin/env node
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  defineDesktopBuild,
  type BuildArch,
  type BuildPlatform,
  type DesktopBuildConfig,
  type DesktopTarget,
  type ReleaseChannel,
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

const parseArgs = (argv: readonly string[]): CliArgs => {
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
    const arg = argv[i]!;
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
    ...(configPath === undefined ? {} : { configPath }),
    target,
    ...(platform === undefined ? {} : { platform }),
    ...(arch === undefined ? {} : { arch }),
    ...(version === undefined ? {} : { version }),
    ...(channel === undefined ? {} : { channel }),
    dirOnly,
    ...(signExecutable === undefined ? {} : { signExecutable }),
    printConfig,
  };
};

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
  const mod = (await import(pathToFileURL(found).href)) as {
    readonly default?: DesktopBuildConfig;
  };
  if (mod.default === undefined) {
    throw new Error(`${found} must default-export a defineDesktopBuild(...) config`);
  }
  return defineDesktopBuild(mod.default);
};

const main = async (): Promise<void> => {
  const args = parseArgs(process.argv.slice(2));
  const cwd = process.cwd();
  const config = await loadConfig(cwd, args.configPath);

  if (args.printConfig) {
    const out: Record<string, unknown> = {};
    if (args.target === "electron" || args.target === "all") {
      out["electron"] = generateElectronBuilderConfig(config, {
        ...(args.platform === undefined ? {} : { platform: args.platform }),
        ...(args.arch === undefined ? {} : { arch: args.arch }),
        ...(args.version === undefined ? {} : { version: args.version }),
        ...(args.channel === undefined ? {} : { channel: args.channel }),
        ...(args.signExecutable === undefined ? {} : { signExecutable: args.signExecutable }),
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
        ...(args.version === undefined ? {} : { version: args.version }),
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
    ...(args.platform === undefined ? {} : { platform: args.platform }),
    ...(args.arch === undefined ? {} : { arch: args.arch }),
    ...(args.version === undefined ? {} : { version: args.version }),
    ...(args.channel === undefined ? {} : { channel: args.channel }),
    ...(args.signExecutable === undefined ? {} : { signExecutable: args.signExecutable }),
  });
  console.log(JSON.stringify(results, null, 2));
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
