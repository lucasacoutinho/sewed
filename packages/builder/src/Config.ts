import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Schema } from "effect";
import type {
  AotExplainMode,
  AotHardenOption,
  AotMode,
  AotTrimOptions,
  AotWindowsOptions,
} from "@sewed/electrobun/aot";

export type DesktopTarget = "electron" | "electrobun";
export type BuildPlatform = "win" | "mac" | "linux";
export type BuildArch = "x64" | "arm64";
export type ReleaseChannel = "stable" | "canary" | "dev";

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | ReadonlyArray<JsonValue> | JsonObject;
export interface JsonObject {
  readonly [key: string]: JsonValue | undefined;
}

export interface IconSet {
  readonly ico?: string;
  readonly icns?: string;
  readonly png?: string;
}

export interface FileSetSpec {
  readonly from: string;
  readonly to: string;
  readonly filter?: ReadonlyArray<string>;
}

export type ElectronFileRule = string | FileSetSpec;

export interface ExtraResourceSpec {
  /** Source file or directory, relative to the app project root. Supports `${os}` and `${arch}`. */
  readonly from: string;
  /** Destination path inside the packaged `Resources/` (or `resources/`) directory. */
  readonly to: string;
  /** Optional include/exclude globs (`!pattern` excludes). */
  readonly filter?: ReadonlyArray<string>;
}

export type PublishConfig =
  | {
      readonly provider: "github";
      readonly owner: string;
      readonly repo: string;
      readonly releaseType?: "release" | "prerelease" | "draft";
      readonly host?: string;
      readonly updaterCacheDirName?: string;
    }
  | {
      readonly provider: "generic";
      readonly url: string;
      readonly updaterCacheDirName?: string;
    };

export interface UpdaterBuildConfig {
  /** Emit packaged updater metadata (`app-update.yml` on Electron, `release.baseUrl` / `version.json` on Electrobun). Defaults to `true` when `publish` is set. */
  readonly enabled?: boolean;
  readonly channel?: ReleaseChannel;
  readonly updaterCacheDirName?: string;
}

export interface EntryConfig {
  /** Electron main bundle (or source) path relative to project root. */
  readonly main: string;
  /** Optional Electrobun main entrypoint (defaults to `main`). */
  readonly electrobunMain?: string;
  /** Built renderer directory (containing `index.html`) relative to project root. */
  readonly renderer: string;
  /** Named worker modules (`outputFilename -> sourceOrBuiltPath`). */
  readonly workers?: Readonly<Record<string, string>>;
  /** Named utility modules (`outputFilename -> sourceOrBuiltPath`). */
  readonly utilities?: Readonly<Record<string, string>>;
}

export interface ElectronPlatformTarget {
  readonly target: string;
  readonly arch?: ReadonlyArray<BuildArch>;
}

export interface ElectronTargetConfig {
  readonly asar?: boolean;
  readonly artifactName?: string;
  readonly buildResources?: string;
  readonly electronUpdaterCompatibility?: string;
  readonly signExecutable?: boolean;
  /** Skip electron-builder's automatic node_modules crawl/rebuild (defaults to true when `files` maps `node_modules/`). */
  readonly skipDependencyDiscovery?: boolean;
  readonly files?: ReadonlyArray<ElectronFileRule>;
  readonly mac?: {
    readonly category?: string;
    readonly icon?: string;
    readonly target?: ReadonlyArray<string | ElectronPlatformTarget>;
  };
  readonly linux?: {
    readonly category?: string;
    readonly icon?: string;
    readonly maintainer?: string;
    readonly executableName?: string;
    readonly syncDesktopName?: boolean;
    readonly target?: ReadonlyArray<string | ElectronPlatformTarget>;
  };
  readonly deb?: JsonObject;
  readonly win?: {
    readonly icon?: string;
    readonly signExecutable?: boolean;
    readonly target?: ReadonlyArray<string | ElectronPlatformTarget>;
  };
  readonly nsis?: JsonObject;
  readonly extraConfig?: JsonObject;
}

export interface ElectrobunAotConfig {
  readonly mode?: AotMode;
  readonly binaryName?: string;
  readonly pruneInterpreter?: boolean;
  readonly pruneUpdaterTools?: boolean;
  readonly jitPolicy?: number;
  readonly bytecodeOrder?: ReadonlyArray<string>;
  /** Trim the Bun 1.5 native AOT binary, optionally specifying features and locales. */
  readonly trim?: boolean | AotTrimOptions;
  /** Profile files for Bun 1.5 native AOT code layout (`--aot-order`). */
  readonly aotOrder?: ReadonlyArray<string>;
  /** Record Bun 1.5 native startup order (`--aot-record-order`). */
  readonly aotRecordOrder?: boolean;
  /** Enable Bun 1.5 native AOT hardening passes (`--aot-harden`). */
  readonly aotHarden?: ReadonlyArray<AotHardenOption>;
  /** Request Bun 1.5 AOT diagnostics (`--explain`). */
  readonly explain?: boolean | AotExplainMode;
  /** Disallow `eval` / `new Function` in Bun 1.5 native AOT builds. */
  readonly disallowCodeGenerationFromStrings?: boolean | "strict";
  /** Windows PE subsystem and version metadata overrides for standalone compiled launchers. */
  readonly windows?: AotWindowsOptions;
  readonly devkitRoot?: string;
  readonly bunPath?: string;
}

export interface ElectrobunTargetConfig {
  /** Native OS webview (`WebView2` / `WKWebView` / `WebKitGTK`) or bundled `"cef"`. Defaults to `"native"`. */
  readonly renderer?: "native" | "cef";
  readonly channel?: ReleaseChannel;
  /** Override release bucket URL (defaults to `resolveElectrobunBaseUrl(config)`). */
  readonly baseUrl?: string;
  /** Copy rules merged into Electrobun's `build.copy` map (`source -> destInsideResourcesApp`). */
  readonly extraCopy?: Readonly<Record<string, string>>;
  /** Optional AOT compilation step via `@sewed/electrobun/aot` after `electrobun build`. */
  readonly aot?: ElectrobunAotConfig;
  readonly exitOnLastWindowClosed?: boolean;
  readonly mac?: JsonObject;
  readonly linux?: JsonObject;
  readonly win?: JsonObject;
  readonly extraConfig?: JsonObject;
}

export interface BuildHookContext {
  readonly target: DesktopTarget;
  readonly platform: BuildPlatform;
  readonly nodePlatform: NodeJS.Platform;
  readonly arch: BuildArch;
  readonly version: string;
  readonly cwd: string;
  readonly outputDir: string;
  readonly config: DesktopBuildConfig;
}

export interface AfterPackContext extends BuildHookContext {
  readonly appOutDir: string;
  readonly resourcesDir: string;
  readonly dirOnly: boolean;
}

export interface BuildHooks {
  readonly beforeBuild?: (ctx: BuildHookContext) => void | Promise<void>;
  readonly afterPack?: (ctx: AfterPackContext) => void | Promise<void>;
}

/**
 * Single declarative build manifest driving both Electron (`electron-builder`) and Electrobun
 * (`electrobun build` + optional `@sewed/electrobun/aot`) packaging and update metadata.
 */
export interface DesktopBuildConfig {
  readonly appId: string;
  readonly productName: string;
  readonly version?: string;
  readonly description?: string;
  readonly homepage?: string;
  readonly license?: string;
  readonly author?: string;
  readonly icon?: string | IconSet;
  readonly outputDir?: string;
  readonly entry: EntryConfig;
  readonly extraResources?: ReadonlyArray<ExtraResourceSpec>;
  readonly publish?: PublishConfig;
  readonly updater?: UpdaterBuildConfig;
  readonly electron?: ElectronTargetConfig;
  readonly electrobun?: ElectrobunTargetConfig;
  readonly hooks?: BuildHooks;
}

export interface DesktopBuildResult {
  readonly target: DesktopTarget;
  readonly platform: BuildPlatform;
  readonly arch: BuildArch;
  readonly version: string;
  readonly appOutDir: string;
  readonly resourcesDir: string;
  readonly updateConfigPath?: string;
  readonly aotOutputPath?: string;
}

const NonEmpty = Schema.String.check(Schema.isMinLength(1));
const ConfigGuard = Schema.Struct({
  appId: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]{1,127}$/)),
  productName: NonEmpty,
  entry: Schema.Struct({
    main: NonEmpty,
    renderer: NonEmpty,
  }),
});
const decodeGuard = Schema.decodeUnknownSync(ConfigGuard);

/** Validates and returns a declarative Sewed desktop build configuration. */
export const defineDesktopBuild = (config: DesktopBuildConfig): DesktopBuildConfig => {
  decodeGuard(config);
  return config;
};

export const toBuildPlatform = (platform: NodeJS.Platform = process.platform): BuildPlatform =>
  platform === "win32" ? "win" : platform === "darwin" ? "mac" : "linux";

export const toNodePlatform = (platform: BuildPlatform): NodeJS.Platform =>
  platform === "win" ? "win32" : platform === "mac" ? "darwin" : "linux";

export const toBuildArch = (arch: string = process.arch): BuildArch =>
  arch === "arm64" ? "arm64" : "x64";

export const expandResourceTemplate = (
  value: string,
  platform: BuildPlatform,
  arch: BuildArch,
): string => value.replaceAll("${os}", platform).replaceAll("${arch}", arch);

export const resolveIconPath = (
  icon: string | IconSet | undefined,
  platform: BuildPlatform,
): string | undefined => {
  if (icon === undefined) {
    return undefined;
  }
  if (typeof icon === "string") {
    if (/\.(?:ico|icns|png)$/i.test(icon)) {
      return icon;
    }
    return platform === "win" ? `${icon}.ico` : platform === "mac" ? `${icon}.icns` : `${icon}.png`;
  }
  return platform === "win" ? icon.ico : platform === "mac" ? icon.icns : icon.png;
};

export const resolveAppVersion = (config: DesktopBuildConfig, cwd: string): string => {
  if (config.version !== undefined && config.version.trim().length > 0) {
    return config.version.trim();
  }
  try {
    const pkg: unknown = JSON.parse(readFileSync(resolve(cwd, "package.json"), "utf8"));
    if (
      typeof pkg === "object" &&
      pkg !== null &&
      "version" in pkg &&
      typeof pkg.version === "string" &&
      pkg.version.trim().length > 0
    ) {
      return pkg.version.trim();
    }
  } catch {
    // Fall back when package.json is absent.
  }
  return "0.0.0";
};
