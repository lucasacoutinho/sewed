import type {
  BuildArch,
  BuildPlatform,
  DesktopBuildConfig,
  DesktopBuildResult,
  DesktopTarget,
  ReleaseChannel,
} from "./Config.ts";
import { buildElectron } from "./ElectronBuilder.ts";
import { buildElectrobun } from "./ElectrobunBuilder.ts";

export interface BuildDesktopOptions {
  readonly target: DesktopTarget | "all";
  readonly cwd?: string;
  readonly platform?: BuildPlatform;
  readonly arch?: BuildArch;
  readonly version?: string;
  readonly channel?: ReleaseChannel;
  readonly dirOnly?: boolean;
  readonly publish?: "never" | "always" | "onTag" | "onTagOrDraft";
  readonly signExecutable?: boolean;
  readonly prebuiltElectrobunAppDir?: string;
}

/**
 * Builds one or both desktop targets (`electron`, `electrobun`, or `all`) from a single
 * `DesktopBuildConfig`, keeping extra resources, hooks, and updater feeds synchronized.
 */
export const buildDesktop = async (
  config: DesktopBuildConfig,
  options: BuildDesktopOptions,
): Promise<readonly DesktopBuildResult[]> => {
  const targets: readonly DesktopTarget[] =
    options.target === "all" ? ["electron", "electrobun"] : [options.target];
  const results: DesktopBuildResult[] = [];
  for (const target of targets) {
    if (target === "electron") {
      results.push(
        await buildElectron(config, {
          ...(options.cwd === undefined ? {} : { cwd: options.cwd }),
          ...(options.platform === undefined ? {} : { platform: options.platform }),
          ...(options.arch === undefined ? {} : { arch: options.arch }),
          ...(options.version === undefined ? {} : { version: options.version }),
          ...(options.channel === undefined ? {} : { channel: options.channel }),
          ...(options.dirOnly === undefined ? {} : { dirOnly: options.dirOnly }),
          ...(options.publish === undefined ? {} : { publish: options.publish }),
          ...(options.signExecutable === undefined
            ? {}
            : { signExecutable: options.signExecutable }),
        }),
      );
    } else {
      results.push(
        await buildElectrobun(config, {
          ...(options.cwd === undefined ? {} : { cwd: options.cwd }),
          ...(options.platform === undefined ? {} : { platform: options.platform }),
          ...(options.arch === undefined ? {} : { arch: options.arch }),
          ...(options.version === undefined ? {} : { version: options.version }),
          ...(options.channel === undefined ? {} : { channel: options.channel }),
          ...(options.dirOnly === undefined ? {} : { dirOnly: options.dirOnly }),
          ...(options.prebuiltElectrobunAppDir === undefined
            ? {}
            : { prebuiltAppDir: options.prebuiltElectrobunAppDir }),
        }),
      );
    }
  }
  return results;
};
