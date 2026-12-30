import assert from "node:assert/strict";
import { test } from "node:test";
import { Effect, Layer } from "effect";
import type { Scope } from "effect";
import { DesktopBridge, DesktopHost, NativeTheme, Updater } from "@sewed/core/desktop";
import type { DesktopContext } from "@sewed/core/desktop";
import { makeDriver } from "../src/index.ts";
import type { ElectrobunModule } from "../src/RuntimeTypes.ts";

const makeUpdaterModule = (options: {
  readonly isPackaged?: boolean;
  readonly version?: string;
  readonly updateAvailable?: boolean;
  readonly remoteVersion?: string;
  readonly downloadError?: string;
}) => {
  let checkCount = 0;
  let downloadCount = 0;
  let applyCount = 0;
  let updateReady = false;

  const module: ElectrobunModule = {
    BrowserWindow: class {
      id = 1;
      title = "";
      webview = {
        id: 1,
        windowId: 1,
        url: null,
        on: () => {},
        loadURL: () => {},
        loadHTML: () => {},
        executeJavascript: () => {},
        findInPage: () => {},
        stopFindInPage: () => {},
        openDevTools: () => {},
        closeDevTools: () => {},
        setNavigationRules: () => {},
        setPageZoom: () => {},
        getPageZoom: () => 1,
        remove: () => {},
      };
      on = () => {};
      show = () => {};
      showInactive = () => {};
      hide = () => {};
      isVisible = () => true;
      activate = () => {};
      requestClose = () => {};
      minimize = () => {};
      unminimize = () => {};
      isMinimized = () => false;
      maximize = () => {};
      unmaximize = () => {};
      isMaximized = () => false;
      setFullScreen = () => {};
      isFullScreen = () => false;
      setAlwaysOnTop = () => {};
      isAlwaysOnTop = () => false;
      setPosition = () => {};
      center = () => {};
      setSize = () => {};
      setFrame = () => {};
      getFrame = () => ({ x: 0, y: 0, width: 800, height: 600 });
      setPageZoom = () => {};
      getPageZoom = () => 1;
      setTitle = () => {};
      close = () => {};
    },
    Tray: class {
      id = 1;
      visible = true;
      setTitle = () => {};
      setImage = () => {};
      setMenu = () => {};
      setVisible = () => {};
      getBounds = () => ({ x: 0, y: 0, width: 16, height: 16 });
      on = () => {};
      remove = () => {};
    },
    BuildConfig: {
      getSync: () => ({
        isPackaged: options.isPackaged ?? true,
      }),
    },
    Updater: {
      localInfo: {
        version: async () => options.version ?? "1.0.0",
        hash: async () => "abc123",
        channel: async () => "stable",
        name: async () => "demo",
      },
      checkForUpdate: async () => {
        checkCount++;
        return {
          version: options.remoteVersion ?? "1.1.0",
          hash: "def456",
          updateAvailable: options.updateAvailable ?? true,
          updateReady,
          error: "",
        };
      },
      downloadUpdate: async () => {
        downloadCount++;
        if (options.downloadError !== undefined) {
          throw new Error(options.downloadError);
        }
        updateReady = true;
      },
      applyUpdate: async () => {
        applyCount++;
      },
    },
    Utils: {
      paths: {
        home: "/tmp/home",
        appData: "/tmp/appData",
        config: "/tmp/config",
        cache: "/tmp/cache",
        temp: "/tmp/temp",
        logs: "/tmp/logs",
        documents: "/tmp/documents",
        downloads: "/tmp/downloads",
        desktop: "/tmp/desktop",
        pictures: "/tmp/pictures",
        music: "/tmp/music",
        videos: "/tmp/videos",
        userData: "/tmp/userData",
        userCache: "/tmp/userCache",
        userLogs: "/tmp/userLogs",
      },
      moveToTrash: () => true,
      showItemInFolder: () => true,
      openExternal: () => true,
      openPath: () => true,
      setDockIconVisible: () => {},
      isDockIconVisible: () => true,
      showNotification: () => "n1",
      onNotificationClick: () => () => {},
      quit: () => true,
      openFileDialog: async () => [],
      showMessageBox: async () => ({ response: 0 }),
      clipboardReadText: () => null,
      clipboardWriteText: () => {},
      clipboardReadImage: () => null,
      clipboardWriteImage: () => {},
      clipboardClear: () => {},
      clipboardAvailableFormats: () => [],
    },
    ApplicationMenu: { setApplicationMenu: () => {}, on: () => {} },
    ContextMenu: { showContextMenu: () => {}, on: () => {} },
    Dock: {
      isSupported: () => false,
      setMenu: () => false,
      setBadge: () => false,
      setProgress: () => false,
      on: () => () => {},
    },
    Screen: {
      getPrimaryDisplay: () => ({
        id: 1,
        bounds: { x: 0, y: 0, width: 1920, height: 1080 },
        workArea: { x: 0, y: 0, width: 1920, height: 1040 },
        scaleFactor: 1,
        isPrimary: true,
      }),
      getAllDisplays: () => [],
      getCursorScreenPoint: () => ({ x: 0, y: 0 }),
      captureRegion: () => null,
      getMouseButtons: () => 0n,
    },
    GlobalShortcut: {
      register: () => true,
      unregister: () => true,
      unregisterAll: () => {},
      isRegistered: () => false,
    },
    Session: {
      defaultSession: {
        partition: "persist:default",
        cookies: { get: () => [], set: () => true, remove: () => true, clear: () => {} },
        clearStorageData: () => {},
      },
      fromPartition: (partition: string) => ({
        partition,
        cookies: { get: () => [], set: () => true, remove: () => true, clear: () => {} },
        clearStorageData: () => {},
      }),
    },
  };

  return {
    module,
    counts: () => ({ checkCount, downloadCount, applyCount }),
  };
};

const runWithDriver = <A, E>(
  module: ElectrobunModule,
  effect: Effect.Effect<A, E, DesktopContext | Scope.Scope>,
) =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { driver } = yield* makeDriver(module, {
          appInfo: { name: "demo", version: "1.0.0" },
        });
        return yield* effect.pipe(
          Effect.provide(
            Layer.mergeAll(Layer.succeed(DesktopHost, driver), DesktopBridge.mainLayer),
          ),
        );
      }),
    ),
  );

void test("ElectrobunDriver Updater checks, downloads, runs onBeforeInstall, and applies updates", async () => {
  const fake = makeUpdaterModule({
    isPackaged: true,
    version: "1.0.0",
    updateAvailable: true,
    remoteVersion: "1.1.0",
  });
  let beforeInstallRan = false;

  await runWithDriver(
    fake.module,
    Effect.gen(function* () {
      const updater = yield* Updater.make({
        feed: { provider: "host" },
        autoDownload: false,
        initialCheckDelayMs: null,
        checkIntervalMs: null,
        onBeforeInstall: () => {
          beforeInstallRan = true;
        },
      });

      assert.equal((yield* updater.current).status, "idle");
      assert.equal((yield* updater.current).currentVersion, "1.0.0");

      const checked = yield* updater.check;
      assert.equal(checked.status, "available");
      assert.equal(checked.availableVersion, "1.1.0");

      const downloaded = yield* updater.download;
      assert.equal(downloaded.status, "downloaded");
      assert.equal(downloaded.availableVersion, "1.1.0");

      const applied = yield* updater.install;
      assert.equal(applied, true);
      assert.equal(beforeInstallRan, true);
      assert.deepEqual(fake.counts(), { checkCount: 1, downloadCount: 1, applyCount: 1 });
    }),
  );
});

void test("ElectrobunDriver Updater reports unsupported when unpacked and handles download failures", async () => {
  const devFake = makeUpdaterModule({ isPackaged: false });

  await runWithDriver(
    devFake.module,
    Effect.gen(function* () {
      const updater = yield* Updater.make({
        feed: { provider: "host" },
        initialCheckDelayMs: null,
        checkIntervalMs: null,
      });
      const state = yield* updater.current;
      assert.equal(state.status, "unsupported");
      assert.equal(devFake.counts().checkCount, 0);
    }),
  );

  const failingFake = makeUpdaterModule({
    isPackaged: true,
    downloadError: "network timeout at https://example.com?token=secret",
  });

  await runWithDriver(
    failingFake.module,
    Effect.gen(function* () {
      const updater = yield* Updater.make({
        feed: { provider: "host" },
        autoDownload: false,
        initialCheckDelayMs: null,
        checkIntervalMs: null,
      });
      yield* updater.check;
      const failed = yield* updater.download;
      assert.equal(failed.status, "error");
      assert.match(failed.error ?? "", /network timeout/);
      assert.doesNotMatch(failed.error ?? "", /token=secret/);
    }),
  );
});

void test("ElectrobunDriver supports portable NativeTheme state and setSource", async () => {
  const fake = makeUpdaterModule({ isPackaged: false });

  await runWithDriver(
    fake.module,
    Effect.gen(function* () {
      const initial = yield* NativeTheme.current;
      assert.equal(initial.source, "system");
      yield* NativeTheme.setSource("dark");
      const dark = yield* NativeTheme.current;
      assert.equal(dark.source, "dark");
      assert.equal(dark.shouldUseDarkColors, true);
      yield* NativeTheme.setSource("light");
      const light = yield* NativeTheme.current;
      assert.equal(light.source, "light");
      assert.equal(light.shouldUseDarkColors, false);
    }),
  );
});
