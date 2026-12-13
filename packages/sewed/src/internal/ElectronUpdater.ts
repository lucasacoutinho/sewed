import { existsSync } from "node:fs";
import path from "node:path";
import { app, autoUpdater } from "electron";
import { Effect } from "effect";
import type { Scope } from "effect";
import type { UpdaterHandle } from "../DesktopHost.ts";
import { MainContext } from "../RuntimeContext.ts";
import type { SewedError } from "../SewedError.ts";
import * as Updater from "../Updater.ts";
import {
  formatUpdaterError,
  makeUpdaterHandle,
  validateUpdaterFeed,
  type UpdaterBackend,
  type UpdaterBackendEvent,
} from "./UpdaterRuntime.ts";

export interface ElectronUpdaterLike {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  setFeedURL?: (options: Record<string, unknown>) => void;
  on(event: string, listener: (...args: readonly unknown[]) => void): unknown;
  off?(event: string, listener: (...args: readonly unknown[]) => void): unknown;
  removeListener?(event: string, listener: (...args: readonly unknown[]) => void): unknown;
  checkForUpdates(): Promise<unknown>;
  downloadUpdate(): Promise<unknown>;
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const extractVersion = (info: unknown): string | undefined => {
  if (!isRecord(info)) return undefined;
  const v = info["version"] ?? info["releaseName"];
  return typeof v === "string" && v.trim().length > 0 ? v.trim() : undefined;
};

const extractNotes = (info: unknown): string | undefined => {
  if (!isRecord(info)) return undefined;
  const raw = info["releaseNotes"];
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw)) {
    const parts = raw
      .map((item) =>
        isRecord(item) && typeof item["note"] === "string" ? item["note"].trim() : "",
      )
      .filter((part) => part.length > 0);
    return parts.length > 0 ? parts.join("\n\n") : undefined;
  }
  return undefined;
};

const loadElectronUpdaterModule = async (): Promise<ElectronUpdaterLike | undefined> => {
  try {
    // Optional dependency: apps using electron-builder install `electron-updater`; apps without it
    // fall back cleanly to Electron's built-in Squirrel `autoUpdater`.
    const specifier = "electron-updater";
    const mod: unknown = await import(specifier);
    if (!isRecord(mod)) return undefined;
    const candidate =
      isRecord(mod["default"]) && "autoUpdater" in mod["default"]
        ? mod["default"]["autoUpdater"]
        : mod["autoUpdater"];
    if (
      isRecord(candidate) &&
      typeof candidate["checkForUpdates"] === "function" &&
      typeof candidate["downloadUpdate"] === "function" &&
      typeof candidate["quitAndInstall"] === "function" &&
      typeof candidate["on"] === "function"
    ) {
      return candidate as unknown as ElectronUpdaterLike;
    }
    return undefined;
  } catch {
    return undefined;
  }
};

const checkSupport = (
  feed: Updater.Feed,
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
  feed: Updater.Feed,
  options: Updater.Options,
): UpdaterBackend => {
  driver.autoDownload = options.autoDownload ?? true;
  driver.autoInstallOnAppQuit = options.autoInstallOnAppQuit ?? true;
  if (driver.setFeedURL !== undefined) {
    if (feed.provider === "github") {
      driver.setFeedURL({
        provider: "github",
        owner: feed.owner,
        repo: feed.repo,
        ...(feed.host === undefined ? {} : { host: feed.host }),
        ...(feed.channel === undefined ? {} : { channel: feed.channel }),
        ...(feed.prerelease === undefined
          ? {}
          : { releaseType: feed.prerelease ? "prerelease" : "release" }),
      });
    } else if (feed.provider === "generic") {
      driver.setFeedURL({
        provider: "generic",
        url: feed.url,
        ...(feed.channel === undefined ? {} : { channel: feed.channel }),
      });
    }
  }

  return {
    currentVersion,
    supported: true,
    subscribe: (emit) => {
      const listeners: readonly (readonly [string, (...args: readonly unknown[]) => void])[] = [
        ["checking-for-update", () => emit({ kind: "checking" })],
        [
          "update-available",
          (info) => {
            const version = extractVersion(info);
            const releaseNotes = extractNotes(info);
            emit({
              kind: "available",
              ...(version === undefined ? {} : { version }),
              ...(releaseNotes === undefined ? {} : { releaseNotes }),
            });
          },
        ],
        ["update-not-available", () => emit({ kind: "up-to-date" })],
        [
          "download-progress",
          (info) =>
            emit({
              kind: "downloading",
              ...(isRecord(info) && typeof info["percent"] === "number"
                ? { percent: info["percent"] }
                : {}),
            }),
        ],
        [
          "update-downloaded",
          (info) => {
            const version = extractVersion(info);
            const releaseNotes = extractNotes(info);
            emit({
              kind: "downloaded",
              ...(version === undefined ? {} : { version }),
              ...(releaseNotes === undefined ? {} : { releaseNotes }),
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
      for (const [name, fn] of listeners) driver.on(name, fn);
      return () => {
        for (const [name, fn] of listeners) {
          if (driver.off !== undefined) driver.off(name, fn);
          else driver.removeListener?.(name, fn);
        }
      };
    },
    check: async () => {
      const result = await driver.checkForUpdates();
      const startedDownload =
        isRecord(result) &&
        result["downloadPromise"] !== undefined &&
        result["downloadPromise"] !== null;
      const available =
        isRecord(result) && typeof result["isUpdateAvailable"] === "boolean"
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

const makeSquirrelFallbackBackend = (
  currentVersion: string,
  feed: Updater.Feed,
): UpdaterBackend => {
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
      ? Updater.electronUpdateFeedUrl(feed, process.platform, process.arch, currentVersion)
      : feed.url;
  autoUpdater.setFeedURL({
    url,
    ...(feed.provider === "generic" && feed.headers !== undefined
      ? { headers: { ...feed.headers } }
      : {}),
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
          ...(releaseName ? { version: releaseName } : {}),
          ...(releaseNotes ? { releaseNotes } : {}),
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
  options: Updater.Options = {},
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
