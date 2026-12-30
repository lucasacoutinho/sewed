import { Effect } from "effect";
import type { Scope } from "effect";
import { MainContext } from "@sewed/core";
import type { SewedError, Updater } from "@sewed/core";
import { DesktopBridge } from "@sewed/core/desktop";
import type { UpdaterHandle } from "@sewed/core/desktop";
import type { ElectrobunModule } from "../RuntimeTypes.ts";

const readLocalVersion = async (runtime: ElectrobunModule, fallback: string): Promise<string> => {
  try {
    const version = await runtime.Updater?.localInfo?.version();
    if (typeof version === "string" && version.trim().length > 0) {
      return version.trim();
    }
  } catch {
    // Fall back to appInfo version when localInfo is absent.
  }
  return fallback;
};

/**
 * Adapts Electrobun 2.x's native Zig `bsdiff` updater (`runtime.Updater`) to Sewed's portable
 * `UpdaterHandle` contract so apps share one updater state machine and `Updater.capability` across
 * Electron and Electrobun.
 */
export const makeElectrobunUpdater = (
  runtime: ElectrobunModule,
  defaultVersion: string,
  options: Updater.Options = {},
): Effect.Effect<UpdaterHandle, SewedError, MainContext | Scope.Scope> =>
  Effect.gen(function* () {
    yield* MainContext;
    yield* DesktopBridge.validateUpdaterFeed(options.feed);
    const currentVersion =
      options.currentVersion ??
      (yield* Effect.promise(() => readLocalVersion(runtime, defaultVersion)));

    if (process.env["SEWED_DISABLE_AUTO_UPDATE"] === "1") {
      return yield* DesktopBridge.makeUpdaterHandle(
        {
          currentVersion,
          supported: false,
          unsupportedReason: "Auto-updates are disabled by environment variable",
          check: async () => {},
          download: async () => {},
          install: () => false,
        },
        options,
      );
    }

    const updater = runtime.Updater;
    const isPackaged = runtime.BuildConfig?.getSync()?.isPackaged;
    if (updater === undefined || isPackaged === false) {
      return yield* DesktopBridge.makeUpdaterHandle(
        {
          currentVersion,
          supported: false,
          unsupportedReason:
            updater === undefined
              ? "Electrobun Updater is unavailable in this runtime"
              : "Auto-updates are only enabled in packaged builds",
          check: async () => {},
          download: async () => {},
          install: () => false,
        },
        options,
      );
    }

    let latestVersion: string | undefined;

    return yield* DesktopBridge.makeUpdaterHandle(
      {
        currentVersion,
        supported: true,
        check: async (emit) => {
          const result = await updater.checkForUpdate();
          if (typeof result.error === "string" && result.error.trim().length > 0) {
            emit({ kind: "error", message: result.error.trim() });
            return { available: false };
          }
          const version =
            typeof result.version === "string" && result.version.trim().length > 0
              ? result.version.trim()
              : undefined;
          if (version !== undefined) {
            latestVersion = version;
          }
          if (result.updateReady) {
            emit({
              kind: "downloaded",
              ...(version === undefined ? null : { version }),
            });
            return { available: true, startedDownload: true };
          }
          if (result.updateAvailable) {
            emit({
              kind: "available",
              ...(version === undefined ? null : { version }),
            });
            return { available: true, startedDownload: false };
          }
          emit({ kind: "up-to-date" });
          return { available: false };
        },
        download: async (emit) => {
          emit({ kind: "downloading", percent: 0 });
          await updater.downloadUpdate();
          emit({
            kind: "downloaded",
            ...(latestVersion === undefined ? null : { version: latestVersion }),
          });
        },
        install: async () => {
          await updater.applyUpdate();
          return true;
        },
      },
      options,
    );
  });
