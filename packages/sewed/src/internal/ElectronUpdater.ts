import { existsSync } from "node:fs";
import path from "node:path";
import { app, autoUpdater } from "electron";
import { Effect } from "effect";
import type { Scope } from "effect";
import type { UpdaterHandle } from "../DesktopHost.ts";
import { MainContext } from "../RuntimeContext.ts";
import type { SewedError } from "../SewedError.ts";
import { electronUpdateFeedUrl } from "../Updater.ts";
import type { Feed, Options } from "../Updater.ts";
import { isObject } from "effect/Predicate";
import { formatUpdaterError, makeUpdaterHandle, validateUpdaterFeed } from "./UpdaterRuntime.ts";
import type { UpdaterBackend, UpdaterBackendEvent } from "./UpdaterRuntime.ts";

/** The electron-updater feed options this module sets. */
type FeedOptions =
  | {
      readonly provider: "github";
      readonly owner: string;
      readonly repo: string;
      readonly host?: string;
      readonly channel?: string;
      readonly releaseType?: "prerelease" | "release";
    }
  | { readonly provider: "generic"; readonly url: string; readonly channel?: string };

export interface ElectronUpdaterLike {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  setFeedURL?: (options: FeedOptions) => void;
  on(event: string, listener: (...args: ReadonlyArray<unknown>) => void): void;
  off?(event: string, listener: (...args: ReadonlyArray<unknown>) => void): void;
  removeListener?(event: string, listener: (...args: ReadonlyArray<unknown>) => void): void;
  checkForUpdates(): Promise<
    | {
        readonly isUpdateAvailable?: boolean;
        readonly downloadPromise?: Promise<ReadonlyArray<string>> | null;
      }
    | null
    | undefined
  >;
  downloadUpdate(): Promise<ReadonlyArray<string> | void>;
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void;
}

const extractVersion = (info: unknown): string | undefined => {
  if (!isObject(info)) {
    return undefined;
  }
  const v = info["version"] ?? info["releaseName"];
  return typeof v === "string" && v.trim().length > 0 ? v.trim() : undefined;
};

const extractNotes = (info: unknown): string | undefined => {
  if (!isObject(info)) {
    return undefined;
  }
  const raw = info["releaseNotes"];
  if (typeof raw === "string") {
    return raw;
  }
  if (Array.isArray(raw)) {
    const parts = raw
      .map((item) =>
        isObject(item) && typeof item["note"] === "string" ? item["note"].trim() : "",
      )
      .filter((part) => part.length > 0);
    return parts.length > 0 ? parts.join("\n\n") : undefined;
  }
  return undefined;
};

const isElectronUpdater = (value: unknown): value is ElectronUpdaterLike =>
  isObject(value) &&
  typeof value["checkForUpdates"] === "function" &&
  typeof value["downloadUpdate"] === "function" &&
  typeof value["quitAndInstall"] === "function" &&
  typeof value["on"] === "function";

const loadElectronUpdaterModule = async (): Promise<ElectronUpdaterLike | undefined> => {
  try {
    // Optional dependency: apps using electron-builder install `electron-updater`; apps without it
    // fall back cleanly to Electron's built-in Squirrel `autoUpdater`.
    const specifier = "electron-updater";
    const mod: unknown = await import(specifier);
    if (!isObject(mod)) {
      return undefined;
    }
    const candidate =
      isObject(mod["default"]) && "autoUpdater" in mod["default"]
        ? mod["default"]["autoUpdater"]
        : mod["autoUpdater"];
    return isElectronUpdater(candidate) ? candidate : undefined;
  } catch {
    return undefined;
  }
};

const checkSupport = (
  feed: Feed,
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv,
  isPackaged: boolean,
  resourcesPath: string | undefined,
): { readonly supported: true } | { readonly supported: false; readonly reason: string } => {
  if (env["SEWED_DISABLE_AUTO_UPDATE"] === "1") {
    return { supported: false, reason: "Auto-updates are disabled by environment variable" };
  }
  if (!isPackaged) {
    return { supported: false, reason: "Auto-updates are only enabled in packaged builds" };
  }
  if (
    platform === "linux" &&
    !(typeof env["APPIMAGE"] === "string" && env["APPIMAGE"].length > 0)
  ) {
    return {
      supported: false,
      reason: "Auto-updates on Linux require running the AppImage package",
    };
  }
  if (feed.provider === "host") {
    const configPath =
      resourcesPath !== undefined ? path.join(resourcesPath, "app-update.yml") : undefined;
    if (configPath === undefined || !existsSync(configPath)) {
      return {
        supported: false,
        reason: "No packaged app-update.yml metadata found for this build",
      };
    }
  }
  return { supported: true };
};

const makeElectronUpdaterBackend = (
  driver: ElectronUpdaterLike,
  currentVersion: string,
  feed: Feed,
  options: Options,
): UpdaterBackend => {
  driver.autoDownload = options.autoDownload ?? true;
  driver.autoInstallOnAppQuit = options.autoInstallOnAppQuit ?? true;
  if (driver.setFeedURL !== undefined) {
    if (feed.provider === "github") {
      driver.setFeedURL({
        provider: "github",
        owner: feed.owner,
        repo: feed.repo,
        ...(feed.host === undefined ? null : { host: feed.host }),
        ...(feed.channel === undefined ? null : { channel: feed.channel }),
        ...(feed.prerelease === undefined
          ? null
          : { releaseType: feed.prerelease ? "prerelease" : "release" }),
      });
    } else if (feed.provider === "generic") {
      driver.setFeedURL({
        provider: "generic",
        url: feed.url,
        ...(feed.channel === undefined ? null : { channel: feed.channel }),
      });
    }
  }

  return {
    currentVersion,
    supported: true,
    subscribe: (emit) => {
      const listeners: ReadonlyArray<readonly [string, (...args: ReadonlyArray<unknown>) => void]> =
        [
          ["checking-for-update", () => emit({ kind: "checking" })],
          [
            "update-available",
            (info) => {
              const version = extractVersion(info);
              const releaseNotes = extractNotes(info);
              emit({
                kind: "available",
                ...(version === undefined ? null : { version }),
                ...(releaseNotes === undefined ? null : { releaseNotes }),
              });
            },
          ],
          ["update-not-available", () => emit({ kind: "up-to-date" })],
          [
            "download-progress",
            (info) =>
              emit({
                kind: "downloading",
                ...(isObject(info) && typeof info["percent"] === "number"
                  ? { percent: info["percent"] }
                  : null),
              }),
          ],
          [
            "update-downloaded",
            (info) => {
              const version = extractVersion(info);
              const releaseNotes = extractNotes(info);
              emit({
                kind: "downloaded",
                ...(version === undefined ? null : { version }),
                ...(releaseNotes === undefined ? null : { releaseNotes }),
              });
            },
          ],
          ["update-cancelled", () => emit({ kind: "cancelled" })],
          ["before-quit-for-update", () => emit({ kind: "installing" })],
          [
            "error",
            (err, msg) =>
              emit({
                kind: "error",
                message: formatUpdaterError(typeof msg === "string" && msg.length > 0 ? msg : err),
              }),
          ],
        ];
      for (const [name, fn] of listeners) {
        driver.on(name, fn);
      }
      return () => {
        for (const [name, fn] of listeners) {
          if (driver.off !== undefined) {
            driver.off(name, fn);
          } else {
            driver.removeListener?.(name, fn);
          }
        }
      };
    },
    check: async () => {
      const result = await driver.checkForUpdates();
      const startedDownload =
        isObject(result) &&
        result["downloadPromise"] !== undefined &&
        result["downloadPromise"] !== null;
      const available =
        isObject(result) && typeof result["isUpdateAvailable"] === "boolean"
          ? result["isUpdateAvailable"]
          : result !== null && result !== undefined;
      return { startedDownload, available };
    },
    download: async () => {
      await driver.downloadUpdate();
    },
    install: () => {
      driver.quitAndInstall(false, true);
      return true;
    },
  };
};

const makeSquirrelFallbackBackend = (currentVersion: string, feed: Feed): UpdaterBackend => {
  if (process.platform === "linux" || feed.provider === "host") {
    return {
      currentVersion,
      supported: false,
      unsupportedReason:
        "Install electron-updater for YAML/AppImage updates or configure an explicit HTTPS feed on macOS/Windows",
      check: async () => {},
      download: async () => {},
      install: () => false,
    };
  }
  const url =
    feed.provider === "github"
      ? electronUpdateFeedUrl(feed, process.platform, process.arch, currentVersion)
      : feed.url;
  autoUpdater.setFeedURL({
    url,
    ...(feed.provider === "generic" && feed.headers !== undefined
      ? { headers: { ...feed.headers } }
      : null),
  });
  return {
    currentVersion,
    supported: true,
    subscribe: (emit) => {
      const onChecking = () => emit({ kind: "checking" });
      const onAvailable = () => emit({ kind: "available" });
      const onNotAvailable = () => emit({ kind: "up-to-date" });
      const onDownloaded = (_event: unknown, releaseNotes: string, releaseName: string) =>
        emit({
          kind: "downloaded",
          ...(releaseName ? { version: releaseName } : null),
          ...(releaseNotes ? { releaseNotes } : null),
        });
      const onBeforeQuit = () => emit({ kind: "installing" });
      const onError = (err: Error) => emit({ kind: "error", message: formatUpdaterError(err) });
      autoUpdater.on("checking-for-update", onChecking);
      autoUpdater.on("update-available", onAvailable);
      autoUpdater.on("update-not-available", onNotAvailable);
      autoUpdater.on("update-downloaded", onDownloaded);
      autoUpdater.on("before-quit-for-update", onBeforeQuit);
      autoUpdater.on("error", onError);
      return () => {
        autoUpdater.off("checking-for-update", onChecking);
        autoUpdater.off("update-available", onAvailable);
        autoUpdater.off("update-not-available", onNotAvailable);
        autoUpdater.off("update-downloaded", onDownloaded);
        autoUpdater.off("before-quit-for-update", onBeforeQuit);
        autoUpdater.off("error", onError);
      };
    },
    check: async () => {
      autoUpdater.checkForUpdates();
      return { startedDownload: true };
    },
    download: async () => {},
    install: () => {
      autoUpdater.quitAndInstall();
      return true;
    },
  };
};

/** Acquires a portable `UpdaterHandle` on Electron, preferring `electron-updater` when available. */
export const makeElectronUpdater = (
  options: Options = {},
  injectedDriver?: () => Promise<ElectronUpdaterLike | undefined> | ElectronUpdaterLike | undefined,
): Effect.Effect<UpdaterHandle, SewedError, MainContext | Scope.Scope> =>
  Effect.gen(function* () {
    yield* MainContext;
    const feed = yield* validateUpdaterFeed(options.feed);
    const currentVersion = options.currentVersion ?? app.getVersion();
    const resourcesPath = (process as NodeJS.Process & { readonly resourcesPath?: string })
      .resourcesPath;
    const support = checkSupport(
      feed,
      process.platform,
      process.env,
      app.isPackaged,
      resourcesPath,
    );
    if (!support.supported) {
      return yield* makeUpdaterHandle(
        {
          currentVersion,
          supported: false,
          unsupportedReason: support.reason,
          check: async () => {},
          download: async () => {},
          install: () => false,
        },
        options,
      );
    }

    const customDriver = yield* Effect.promise(async () =>
      injectedDriver !== undefined ? await injectedDriver() : await loadElectronUpdaterModule(),
    );

    const backend =
      customDriver !== undefined
        ? makeElectronUpdaterBackend(customDriver, currentVersion, feed, options)
        : makeSquirrelFallbackBackend(currentVersion, feed);

    return yield* makeUpdaterHandle(backend, options);
  });

export type { UpdaterBackendEvent };
