import { Updater } from "@sewed/core";
import type { DesktopBuildConfig, ReleaseChannel } from "./Config.ts";

/**
 * Derives the portable `@sewed/core/desktop` `Updater.Feed` directly from a `DesktopBuildConfig`'s
 * `publish` and `updater` blocks so build outputs and runtime updates never drift apart.
 */
export const resolvePublishFeed = (config: DesktopBuildConfig): Updater.Feed => {
  const publish = config.publish;
  const channel = config.updater?.channel;
  if (publish === undefined) {
    return {
      provider: "host",
      ...(channel === undefined ? null : { channel }),
    };
  }
  if (publish.provider === "github") {
    return {
      provider: "github",
      owner: publish.owner,
      repo: publish.repo,
      ...(publish.host === undefined ? null : { host: publish.host }),
      ...(channel === undefined ? null : { channel }),
      ...(publish.releaseType === "prerelease" ? { prerelease: true } : null),
    };
  }
  return {
    provider: "generic",
    url: publish.url,
    ...(channel === undefined ? null : { channel }),
  };
};

/**
 * Generates `resources/app-update.yml` for `electron-updater`, matching `electron-builder`'s own
 * publish metadata so even unpacked `--dir` builds carry valid auto-update configuration.
 */
export const generateElectronAppUpdateYml = (
  config: DesktopBuildConfig,
  options?: { readonly channel?: ReleaseChannel },
): string | undefined => {
  if (config.updater?.enabled === false || config.publish === undefined) {
    return undefined;
  }
  const slug = config.productName.toLowerCase().replaceAll(/[^a-z0-9_-]+/g, "-") || "app";
  const cacheDir =
    config.updater?.updaterCacheDirName ?? config.publish.updaterCacheDirName ?? `${slug}-updater`;
  const channel = options?.channel ?? config.updater?.channel;
  const lines: Array<string> = [];
  if (config.publish.provider === "github") {
    lines.push(
      `owner: ${config.publish.owner}`,
      `repo: ${config.publish.repo}`,
      "provider: github",
    );
    if (config.publish.host !== undefined) {
      lines.push(`host: ${config.publish.host}`);
    }
    if (config.publish.releaseType !== undefined && config.publish.releaseType !== "release") {
      lines.push(`releaseType: ${config.publish.releaseType}`);
    }
  } else {
    lines.push("provider: generic", `url: ${config.publish.url}`);
  }
  if (channel !== undefined && channel !== "stable") {
    lines.push(`channel: ${channel}`);
  }
  lines.push(`updaterCacheDirName: ${cacheDir}`);
  return `${lines.join("\n")}\n`;
};

/**
 * Resolves the Electrobun `release.baseUrl` bucket URL from `electrobun.baseUrl` or `publish`,
 * aligning Electrobun's Zig `bsdiff` updater with the same release channel as Electron.
 */
export const resolveElectrobunBaseUrl = (config: DesktopBuildConfig): string | undefined => {
  if (config.updater?.enabled === false) {
    return undefined;
  }
  if (config.electrobun?.baseUrl !== undefined && config.electrobun.baseUrl.trim().length > 0) {
    return config.electrobun.baseUrl.trim().replace(/\/+$/, "");
  }
  const publish = config.publish;
  if (publish === undefined) {
    return undefined;
  }
  if (publish.provider === "generic") {
    return publish.url.replace(/\/+$/, "");
  }
  return Updater.githubReleaseBaseUrl({
    provider: "github",
    owner: publish.owner,
    repo: publish.repo,
    ...(publish.host === undefined ? null : { host: publish.host }),
  });
};

export interface ElectrobunVersionManifest {
  readonly version: string;
  readonly hash: string;
  readonly channel: ReleaseChannel;
  readonly bucketUrl: string;
  readonly name: string;
  readonly identifier: string;
}

/** Builds Electrobun's `Resources/version.json` payload combining app identity and updater feed. */
export const generateElectrobunVersionJson = (
  config: DesktopBuildConfig,
  options: {
    readonly version: string;
    readonly hash?: string;
    readonly channel?: ReleaseChannel;
  },
): ElectrobunVersionManifest => ({
  version: options.version,
  hash: options.hash ?? options.version,
  channel: options.channel ?? config.electrobun?.channel ?? config.updater?.channel ?? "stable",
  bucketUrl: resolveElectrobunBaseUrl(config) ?? "",
  name: config.productName,
  identifier: config.appId,
});
