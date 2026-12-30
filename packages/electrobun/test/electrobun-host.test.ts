import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

const isUint8Array = (value: unknown): value is Uint8Array =>
  Object.prototype.toString.call(value) === "[object Uint8Array]";

const unexpectedPreloadClose = () => assert.fail("Unexpected preload disconnect");

const AotCheckStdout = Schema.Struct({
  argv: Schema.Array(Schema.String),
  tsconfig: Schema.Struct({
    compilerOptions: Schema.Struct({
      allowImportingTsExtensions: Schema.optionalKey(Schema.Boolean),
      moduleResolution: Schema.optionalKey(Schema.String),
      skipLibCheck: Schema.optionalKey(Schema.Boolean),
    }),
  }),
});
const decodeAotCheckStdout = Schema.decodeUnknownSync(Schema.fromJsonString(AotCheckStdout));
const BundledHostStdout = Schema.Struct({
  mul: Schema.Number,
  tid: Schema.Number,
  add: Schema.Number,
  pid: Schema.Number,
  mainPid: Schema.Number,
});
const decodeBundledHostStdout = Schema.decodeUnknownSync(Schema.fromJsonString(BundledHostStdout));
const ControlFrame = Schema.Struct({ id: Schema.Number, t: Schema.String });
const decodeControlFrame = Schema.decodeUnknownSync(Schema.fromJsonString(ControlFrame));

interface EsbuildSyncModule {
  readonly buildSync: (options: {
    readonly entryPoints: ReadonlyArray<string>;
    readonly bundle: boolean;
    readonly format: "esm";
    readonly platform: "node";
    readonly outfile: string;
    readonly nodePaths: ReadonlyArray<string>;
  }) => void;
}
const isEsbuildSyncModule = (value: unknown): value is EsbuildSyncModule =>
  typeof value === "object" &&
  value !== null &&
  "buildSync" in value &&
  typeof value.buildSync === "function";
import { Deferred, Effect, Fiber, Layer, Schema, Stream } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";
import {
  Binary,
  Binding,
  Decidables,
  Decision,
  Renderer,
  SewedError,
  WindowControls as WindowControlsContract,
} from "@sewed/core";
import {
  App,
  BrowserWindow,
  Clipboard,
  Cookies,
  DesktopBridge,
  DesktopHost,
  Dialog,
  GlobalShortcut,
  Notification,
  Screen,
  Session,
  Shell,
  Tray,
  Utility,
  WindowControls,
  Worker,
  host,
} from "@sewed/core/desktop";
import type { ConnectionBridge } from "@sewed/core/desktop";
import {
  makeDriver,
  createWebSocketBridge as electrobunCreateWebSocketBridge,
  bundleAssetUrl,
  run as electrobunRun,
  GpuWindow as ElectrobunGpuWindow,
  WGPUView as ElectrobunWGPUView,
  BrowserView as ElectrobunBrowserView2,
} from "../src/index.ts";
import {
  buildAot,
  buildStandaloneCompileArgs,
  checkAot,
  generateAotLauncherSource,
  recordBytecodeOrder,
  resolveBundleLayout,
} from "../src/aot.ts";
import { makeTrayImage, windowsTrayIcon } from "../src/internal/TrayImage.ts";
import {
  encodeUtf16Z,
  isRealElectrobunTray,
  menuNeedsCheckColumn,
  toWindowsMenuItems,
  updateWindowsMenuSelection,
} from "../src/internal/WindowsTray.ts";
import { electrobunAliases } from "../src/vite.ts";
import { startLoopbackServer, startLoopbackServerSync } from "../src/internal/LoopbackServer.ts";
import { makeFramer, readChannel } from "../src/internal/ChannelFrame.ts";
import { createWebSocketBridge, generatePreloadScript } from "../src/internal/PreloadScript.ts";
import type {
  ElectrobunBrowserView,
  ElectrobunBrowserWindow,
  ElectrobunCookie,
  ElectrobunMenuItemConfig,
  ElectrobunModule,
  ElectrobunTray,
  ElectrobunWindowOptions,
} from "../src/RuntimeTypes.ts";

/** Full structural fake of Electrobun 2.0.8's `electrobun/main` runtime for host conformance tests. */
const createFakeElectrobun = () => {
  const emitter = new EventEmitter();
  let nextWinId = 1;
  let nextViewId = 1;
  let nextTrayId = 1;
  let clipboardText: string | null = null;
  let clipboardImage: Uint8Array | null = null;
  let dockVisible = true;
  let dockBadge = "";
  let dockProgress: number | null = null;
  const quitCalls: Array<number> = [];
  const shortcuts = new Map<string, () => void>();
  const openedExternal: Array<string> = [];
  const openedPaths: Array<string> = [];
  const revealedPaths: Array<string> = [];
  const trashedPaths: Array<string> = [];
  const shownNotifications: Array<{ readonly id: string; readonly title: string }> = [];
  const notificationClickHandlers = new Set<(info: { readonly id?: string }) => void>();
  let lastAppMenu: Array<ElectrobunMenuItemConfig> = [];
  let lastContextMenu: Array<ElectrobunMenuItemConfig> = [];
  const windows: Array<{
    readonly win: ElectrobunBrowserWindow;
    readonly view: ElectrobunBrowserView;
    readonly options: ElectrobunWindowOptions | undefined;
    readonly emitWindow: (
      name: string,
      event: { readonly name?: string; response?: { allow: boolean } },
    ) => void;
    readonly emitView: (name: string, detail: string) => void;
  }> = [];
  const cookieStores = new Map<string, Array<ElectrobunCookie>>();

  class FakeBrowserWindow implements ElectrobunBrowserWindow {
    readonly id = nextWinId++;
    title: string;
    readonly webview: ElectrobunBrowserView;
    private visible: boolean;
    private minimized = false;
    private maximized = false;
    private fullScreen = false;
    private alwaysOnTop = false;
    private frame: { x: number; y: number; width: number; height: number };
    private zoom = 1;
    private rules: Array<string> = [];
    closed = false;

    constructor(options?: ElectrobunWindowOptions) {
      this.title = options?.title ?? "";
      this.visible = options?.hidden !== true;
      this.frame = {
        x: options?.frame?.x ?? 0,
        y: options?.frame?.y ?? 0,
        width: options?.frame?.width ?? 800,
        height: options?.frame?.height ?? 600,
      };
      const viewId = nextViewId++;
      const winId = this.id;
      const self = this;
      const view: ElectrobunBrowserView = {
        id: viewId,
        windowId: winId,
        url: options?.url ?? null,
        loadURL(url) {
          this.url = url;
          emitter.emit(`did-navigate-${viewId}`, { name: "did-navigate", data: { detail: url } });
        },
        loadHTML() {
          this.url = "about:blank";
        },
        setNavigationRules(rules) {
          self.rules = [...rules];
        },
        findInPage() {},
        stopFindInPage() {},
        openDevTools() {},
        closeDevTools() {},
        setPageZoom(level) {
          self.zoom = level;
        },
        getPageZoom() {
          return self.zoom;
        },
        executeJavascript() {},
        remove() {},
        on(name, handler) {
          emitter.on(`${name}-${viewId}`, handler);
        },
      };
      this.webview = view;
      windows.push({
        win: this,
        view,
        options,
        emitWindow: (name, event) => {
          emitter.emit(`${name}-${winId}`, event);
        },
        emitView: (name, detail) => {
          emitter.emit(`${name}-${viewId}`, { name, data: { detail } });
        },
      });
      void this.rules;
    }

    setTitle(title: string) {
      this.title = title;
    }
    close() {
      if (this.closed) {
        return;
      }
      this.closed = true;
      emitter.emit(`close-${this.id}`, { name: "close", data: { id: this.id } });
    }
    requestClose() {
      const event: { name: string; data: { id: number }; response?: { allow: boolean } } = {
        name: "will-close",
        data: { id: this.id },
      };
      emitter.emit(`will-close-${this.id}`, event);
      if (event.response?.allow === false) {
        return;
      }
      this.close();
    }
    activate() {
      emitter.emit(`focus-${this.id}`, { name: "focus", data: { id: this.id } });
    }
    show() {
      this.visible = true;
    }
    showInactive() {
      this.visible = true;
    }
    hide() {
      this.visible = false;
    }
    isVisible() {
      return this.visible;
    }
    minimize() {
      this.minimized = true;
    }
    unminimize() {
      this.minimized = false;
    }
    isMinimized() {
      return this.minimized;
    }
    maximize() {
      this.maximized = true;
    }
    unmaximize() {
      this.maximized = false;
    }
    isMaximized() {
      return this.maximized;
    }
    setFullScreen(flag: boolean) {
      this.fullScreen = flag;
    }
    isFullScreen() {
      return this.fullScreen;
    }
    setAlwaysOnTop(flag: boolean) {
      this.alwaysOnTop = flag;
    }
    isAlwaysOnTop() {
      return this.alwaysOnTop;
    }
    setPosition(x: number, y: number) {
      this.frame = { ...this.frame, x, y };
    }
    center() {
      this.frame = { ...this.frame, x: 100, y: 100 };
    }
    setSize(width: number, height: number) {
      this.frame = { ...this.frame, width, height };
    }
    setFrame(x: number, y: number, width: number, height: number) {
      this.frame = { x, y, width, height };
      emitter.emit(`resize-${this.id}`, { name: "resize", data: { id: this.id, ...this.frame } });
    }
    getFrame() {
      return { ...this.frame };
    }
    setPageZoom(level: number) {
      this.webview.setPageZoom(level);
    }
    getPageZoom() {
      return this.webview.getPageZoom();
    }
    on(name: string, handler: (event: unknown) => void) {
      emitter.on(`${name}-${this.id}`, handler);
    }
  }

  const trays: Array<FakeTray> = [];
  class FakeTray implements ElectrobunTray {
    readonly id = nextTrayId++;
    visible = true;
    title = "";
    image = "";
    menu: Array<ElectrobunMenuItemConfig> = [];
    constructor(opts?: { readonly title?: string; readonly image?: string }) {
      this.title = opts?.title ?? "";
      this.image = opts?.image ?? "";
      trays.push(this);
    }
    setTitle(title: string) {
      this.title = title;
    }
    setImage(img: string) {
      this.image = img;
    }
    setMenu(menu: Array<ElectrobunMenuItemConfig>) {
      this.menu = menu;
    }
    setVisible(visible: boolean) {
      this.visible = visible;
    }
    getBounds() {
      return { x: 10, y: 0, width: 22, height: 22 };
    }
    on(name: "tray-clicked", handler: (event: unknown) => void) {
      emitter.on(`${name}-${this.id}`, handler);
    }
    remove() {
      this.visible = false;
    }
  }

  const sessionFor = (partition: string) => {
    let list = cookieStores.get(partition);
    if (list === undefined) {
      list = [];
      cookieStores.set(partition, list);
    }
    const store = list;
    return {
      partition,
      cookies: {
        get(filter?: { readonly name?: string; readonly domain?: string }) {
          return store.filter((cookie) => {
            if (filter?.name !== undefined && cookie.name !== filter.name) {
              return false;
            }
            if (filter?.domain !== undefined && cookie.domain !== filter.domain) {
              return false;
            }
            return true;
          });
        },
        set(cookie: ElectrobunCookie) {
          const idx = store.findIndex(
            (entry) => entry.name === cookie.name && entry.domain === cookie.domain,
          );
          if (idx >= 0) {
            store[idx] = cookie;
          } else {
            store.push(cookie);
          }
          return true;
        },
        remove(_url: string, name: string) {
          const idx = store.findIndex((entry) => entry.name === name);
          if (idx >= 0) {
            store.splice(idx, 1);
            return true;
          }
          return false;
        },
        clear() {
          store.length = 0;
        },
      },
      clearStorageData(types?: ReadonlyArray<string> | "all") {
        if (types === "all" || types === undefined || types.includes("cookies")) {
          store.length = 0;
        }
      },
    };
  };

  const runtime: ElectrobunModule = {
    BrowserWindow: FakeBrowserWindow,
    Tray: FakeTray,
    events: emitter,
    BuildConfig: {
      getSync: () => ({ defaultRenderer: "native", isPackaged: false }),
    },
    ApplicationMenu: {
      setApplicationMenu(menu) {
        lastAppMenu = menu;
      },
      on(name, handler) {
        emitter.on(name, handler);
      },
    },
    ContextMenu: {
      showContextMenu(menu) {
        lastContextMenu = menu;
      },
      on(name, handler) {
        emitter.on(name, handler);
      },
    },
    Dock: {
      isSupported: () => true,
      setMenu: () => true,
      setBadge: (label) => {
        dockBadge = label;
        return true;
      },
      setProgress: (progress) => {
        dockProgress = progress;
        return true;
      },
      on(name, handler) {
        emitter.on(name, handler);
        return () => {
          emitter.off(name, handler);
        };
      },
    },
    Screen: {
      getPrimaryDisplay: () => ({
        id: 1,
        bounds: { x: 0, y: 0, width: 2560, height: 1440 },
        workArea: { x: 0, y: 24, width: 2560, height: 1416 },
        scaleFactor: 2,
        isPrimary: true,
      }),
      getAllDisplays: () => [
        {
          id: 1,
          bounds: { x: 0, y: 0, width: 2560, height: 1440 },
          workArea: { x: 0, y: 24, width: 2560, height: 1416 },
          scaleFactor: 2,
          isPrimary: true,
        },
      ],
      getCursorScreenPoint: () => ({ x: 42, y: 84 }),
      captureRegion: ({ width, height }) => new Uint8Array(width * height * 4),
      getMouseButtons: () => 0n,
    },
    GlobalShortcut: {
      register(accelerator, cb) {
        if (shortcuts.has(accelerator)) {
          return false;
        }
        shortcuts.set(accelerator, cb);
        return true;
      },
      unregister(accelerator) {
        return shortcuts.delete(accelerator);
      },
      unregisterAll() {
        shortcuts.clear();
      },
      isRegistered(accelerator) {
        return shortcuts.has(accelerator);
      },
    },
    Session: {
      fromPartition: sessionFor,
      get defaultSession() {
        return sessionFor("persist:default");
      },
    },
    Updater: {
      checkForUpdate: async () => ({
        version: "2.0.0",
        hash: "abc",
        updateAvailable: false,
        updateReady: false,
        error: "",
      }),
      downloadUpdate: async () => {},
      applyUpdate: async () => {},
    },
    Utils: {
      paths: {
        home: "/home/test",
        appData: "/home/test/.local/share",
        config: "/home/test/.config",
        cache: "/home/test/.cache",
        temp: "/tmp",
        logs: "/home/test/.local/state",
        documents: "/home/test/Documents",
        downloads: "/home/test/Downloads",
        desktop: "/home/test/Desktop",
        pictures: "/home/test/Pictures",
        music: "/home/test/Music",
        videos: "/home/test/Videos",
        userData: "/home/test/.local/share/dev.sewed.test/dev",
        userCache: "/home/test/.cache/dev.sewed.test/dev",
        userLogs: "/home/test/.local/state/dev.sewed.test/dev",
      },
      moveToTrash(path) {
        trashedPaths.push(path);
        return true;
      },
      showItemInFolder(path) {
        revealedPaths.push(path);
        return true;
      },
      openExternal(url) {
        openedExternal.push(url);
        return true;
      },
      openPath(path) {
        openedPaths.push(path);
        return true;
      },
      setDockIconVisible(visible) {
        dockVisible = visible;
      },
      isDockIconVisible() {
        return dockVisible;
      },
      showNotification(opts) {
        const id = opts.id ?? `notif-${shownNotifications.length + 1}`;
        shownNotifications.push({ id, title: opts.title });
        return id;
      },
      onNotificationClick(cb) {
        notificationClickHandlers.add(cb);
        return () => {
          notificationClickHandlers.delete(cb);
        };
      },
      quit(code = 0) {
        quitCalls.push(code);
        return true;
      },
      openFileDialog: async () => ["/tmp/picked.txt"],
      showMessageBox: async () => ({ response: 1 }),
      clipboardReadText: () => clipboardText,
      clipboardWriteText: (text) => {
        clipboardText = text;
        clipboardImage = null;
      },
      clipboardReadImage: () => clipboardImage,
      clipboardWriteImage: (png) => {
        clipboardImage = new Uint8Array(png);
        clipboardText = null;
      },
      clipboardClear: () => {
        clipboardText = null;
        clipboardImage = null;
      },
      clipboardAvailableFormats: () => {
        const list: Array<string> = [];
        if (clipboardText !== null) {
          list.push("text");
        }
        if (clipboardImage !== null) {
          list.push("image");
        }
        return list;
      },
    },
  };

  return {
    runtime,
    emitter,
    windows,
    shortcuts,
    openedExternal,
    openedPaths,
    revealedPaths,
    trashedPaths,
    shownNotifications,
    triggerNotificationClick: (id: string) => {
      for (const cb of notificationClickHandlers) {
        cb({ id });
      }
    },
    trays,
    getLastAppMenu: () => lastAppMenu,
    getLastContextMenu: () => lastContextMenu,
    getDock: () => ({ visible: dockVisible, badge: dockBadge, progress: dockProgress }),
    getQuitCalls: () => quitCalls,
  };
};

const trayPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

void test("Windows tray ICO points at each original PNG frame, including 256px entries", () => {
  const large = Buffer.from(trayPng);
  large.writeUInt32BE(256, 16);
  large.writeUInt32BE(256, 20);
  const ico = Buffer.from(windowsTrayIcon([trayPng, large]));
  assert.deepEqual([...ico.subarray(0, 8)], [0, 0, 1, 0, 2, 0, 1, 1]);
  assert.deepEqual([...ico.subarray(22, 24)], [0, 0]);
  assert.equal(ico.readUInt32LE(14), trayPng.length);
  assert.equal(ico.readUInt32LE(18), 38);
  assert.equal(ico.readUInt32LE(34), 38 + trayPng.length);
  assert.deepEqual(ico.subarray(38), Buffer.concat([trayPng, large]));
  large.writeUInt32BE(257, 16);
  assert.throws(() => windowsTrayIcon([large]), SewedError);
  assert.throws(() => windowsTrayIcon([new Uint8Array()]), SewedError);
});

void test("A rejected tray image is removed without invalidating the installed one", () => {
  const image = makeTrayImage();
  try {
    const original = image.install(trayPng, (path) => path);
    let failed = "";
    assert.throws(
      () =>
        image.install(trayPng, (path) => {
          failed = path;
          throw new Error("reset failed");
        }),
      /reset failed/,
    );
    assert.ok(failed && !existsSync(dirname(failed)));
    assert.ok(existsSync(original));
    assert.equal(
      image.install("views://icon.png", (path) => path),
      "views://icon.png",
    );
    assert.equal(existsSync(dirname(original)), false);
  } finally {
    image.dispose();
  }
});

void test("concurrent loopback requests share one server and scope closure is terminal", async () => {
  const getPort = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { serverPort } = yield* makeDriver(createFakeElectrobun().runtime);
        const [first, second] = yield* Effect.promise(() =>
          Promise.all([serverPort(), serverPort()]),
        );
        assert.equal(first, second);
        return serverPort;
      }),
    ),
  );
  await assert.rejects(getPort(), { code: "Closed" });
});

void test("scope closure during loopback startup cannot return a stale port", async () => {
  const { result } = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { serverPort } = yield* makeDriver(createFakeElectrobun().runtime);
        // Bun binds synchronously. Node first finishes binding after this scope closes.
        const port = serverPort();
        return {
          result: process.versions.bun
            ? assert.doesNotReject(port)
            : assert.rejects(port, { code: "Closed" }),
        };
      }),
    ),
  );
  await result;
});

void test("Portable tray owns byte and scaled images and dispatches menu commands", async () => {
  const fake = createFakeElectrobun();
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const created = yield* makeDriver(fake.runtime);
        yield* Effect.gen(function* () {
          const tray = yield* Tray.make({
            icon: new Uint8Array(trayPng),
            menu: {
              items: [
                { kind: "command", id: "open", label: "Open" },
                { kind: "separator" },
                { kind: "command", id: "quit", label: "Quit" },
              ],
            },
          });
          const native = fake.trays[0];
          assert.ok(native);
          const first = native.image;
          assert.ok(readFileSync(first).includes(trayPng));
          yield* tray.setImage({
            representations: [
              { scaleFactor: 1, bytes: trayPng },
              { scaleFactor: 2, bytes: trayPng },
            ],
          });
          assert.equal(existsSync(dirname(first)), false);
          assert.ok(readFileSync(native.image).includes(trayPng));
          assert.deepEqual(native.menu[1], { type: "divider" });
          const command = native.menu[2];
          assert.ok(command && "action" in command && command.action);
          const setMenu = native.setMenu;
          native.setMenu = () => {
            throw new Error("menu rejected");
          };
          const rejected = yield* Effect.flip(tray.setMenu(null));
          assert.equal(rejected.code, "Native");
          native.setMenu = setMenu;
          // A rejected menu replacement leaves the installed actions live.
          const clicks = yield* tray.events.pipe(
            Stream.take(1),
            Stream.runCollect,
            Effect.forkScoped({ startImmediately: true }),
          );
          fake.emitter.emit("tray-clicked-" + native.id, { data: { action: command.action } });
          assert.deepEqual(
            [...(yield* Fiber.join(clicks))],
            [{ kind: "menu-selection", selection: { kind: "command", id: "quit" } }],
          );
        }).pipe(
          Effect.provideService(DesktopHost, created.driver),
          Effect.provide(DesktopBridge.mainLayer),
        );
      }),
    ),
  );
  assert.equal(fake.trays[0]?.visible, false);
  assert.equal(existsSync(fake.trays[0].image), false);
});

void test("Windows tray menu translation tracks check gutters, checkboxes, radio groups, and UTF-16 labels", () => {
  const plain = toWindowsMenuItems([
    { kind: "command", id: "open", label: "Open lbot" },
    { kind: "separator" },
    { kind: "command", id: "quit", label: "Quit lbot" },
  ]);
  assert.equal(menuNeedsCheckColumn(plain), false);
  const openRes = updateWindowsMenuSelection(plain, "open");
  assert.deepEqual(openRes?.selection, { kind: "command", id: "open" });
  assert.equal(openRes?.items, plain);

  const stateful = toWindowsMenuItems([
    { kind: "checkbox", id: "mute", label: "Mute", checked: false },
    { kind: "separator" },
    { kind: "radio", id: "light", label: "Light", checked: true },
    { kind: "radio", id: "dark", label: "Dark", checked: false },
    {
      kind: "submenu",
      label: "More",
      items: [{ kind: "checkbox", id: "beta", label: "Beta", checked: true }],
    },
  ]);
  assert.equal(menuNeedsCheckColumn(stateful), true);
  const toggled = updateWindowsMenuSelection(stateful, "mute");
  assert.deepEqual(toggled?.selection, { kind: "checkbox", id: "mute", checked: true });
  assert.equal(toggled?.items[0]?.kind === "checkbox" && toggled.items[0].checked, true);

  const switched = updateWindowsMenuSelection(toggled.items, "dark");
  assert.deepEqual(switched?.selection, { kind: "radio", id: "dark" });
  assert.equal(switched?.items[2]?.kind === "radio" && switched.items[2].checked, false);
  assert.equal(switched?.items[3]?.kind === "radio" && switched.items[3].checked, true);

  const nested = updateWindowsMenuSelection(switched.items, "beta");
  assert.deepEqual(nested?.selection, { kind: "checkbox", id: "beta", checked: false });
  assert.equal(
    nested?.items[4]?.kind === "submenu" &&
      nested.items[4].items[0]?.kind === "checkbox" &&
      nested.items[4].items[0].checked,
    false,
  );

  const encoded = encodeUtf16Z("Updates…", 8);
  assert.equal(encoded[7], 0x20_26);
  assert.equal(encoded[8], 0);
  const clamped = encodeUtf16Z("abcdef", 3);
  assert.deepEqual([...clamped], [97, 98, 99, 0]);

  class MockElectrobunTray {
    resolveImagePath(p: string) {
      return p;
    }
    static getById() {
      return undefined;
    }
    static removeById() {}
  }
  assert.equal(isRealElectrobunTray(MockElectrobunTray), true);
  assert.equal(isRealElectrobunTray(createFakeElectrobun().runtime.Tray), false);
});

void test("Electrobun host passes full desktop conformance (windows, close veto, menus, dialogs, clipboard, shell, session, tray, shortcuts)", async () => {
  const fake = createFakeElectrobun();

  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const created = yield* makeDriver(fake.runtime, {
          appInfo: { name: "Linework", version: "1.2.3" },
          dialogs: {
            save: async () => ({ kind: "selected", path: "/tmp/saved.linework" }),
          },
        });
        const hostLayer = Layer.mergeAll(
          Layer.succeed(DesktopHost, created.driver),
          DesktopBridge.mainLayer,
        );

        yield* Effect.gen(function* () {
          assert.equal(yield* App.host, "electrobun");
          const info = yield* App.info;
          assert.equal(info.name, "Linework");
          assert.equal(info.version, "1.2.3");
          assert.equal(yield* App.path("userData"), "/home/test/.local/share/dev.sewed.test/dev");
          assert.equal((yield* App.renderer()).url.href, "views://mainview/index.html");
          assert.equal((yield* App.renderer("settings")).url.href, "views://settings/index.html");
          assert.equal((yield* App.asset("worker")).protocol, "file:");

          // Window lifecycle + WindowControls capability + close veto.
          const win = yield* BrowserWindow.make({
            title: "Canvas",
            width: 1000,
            height: 700,
            x: 20,
            y: 40,
          });
          yield* win.setTitle("Canvas *");
          yield* win.setBounds({ width: 1200, height: 800 });
          const state = yield* win.current;
          assert.equal(state.title, "Canvas *");
          assert.equal(state.bounds.width, 1200);
          assert.equal(state.bounds.height, 800);

          // WindowControls capability works identically on Electrobun windows.
          yield* Effect.gen(function* () {
            const controls = yield* WindowControlsContract.capability;
            yield* controls.setTitle({ title: "Via Capability" });
            const next = yield* controls.current(undefined);
            assert.equal(next.title, "Via Capability");
          }).pipe(Effect.provide(WindowControls.native(win)));

          // A failed native destroy must not leave the next close pre-approved.
          const native = fake.windows[0]!.win;
          const close = native.close;
          native.close = () => {
            throw new Error("busy");
          };
          assert.equal((yield* Effect.flip(win.destroy)).code, "Native");
          native.close = close;

          // Decidables.Window.Close veto blocks native close, then removing veto allows it.
          let allowClose = false;
          yield* win.decide(
            Decidables.Window.Close,
            Decision.async(() => Effect.succeed(allowClose ? "allow" : "deny")),
          );
          yield* win.close;
          yield* Effect.sleep("20 millis");
          assert.equal(yield* win.closed, false);

          allowClose = true;
          yield* win.close;
          yield* win.awaitClosed;
          assert.equal(yield* win.closed, true);

          // Dialogs (open, save via custom hook, message).
          const opened = yield* Dialog.open({ mode: "file" });
          assert.deepEqual(opened, { kind: "selected", paths: ["/tmp/picked.txt"] });
          const saved = yield* Dialog.save({ defaultPath: "/tmp" });
          assert.deepEqual(saved, { kind: "selected", path: "/tmp/saved.linework" });
          const msg = yield* Dialog.message({ message: "Save changes?", buttons: ["No", "Yes"] });
          assert.equal(msg.response, 1);

          // Clipboard policy + native text and PNG image.
          const samplePng = new Uint8Array([
            0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
          ]);
          yield* Clipboard.write({ kind: "text", text: "ascii-box" });
          assert.deepEqual(yield* Clipboard.read("text"), { kind: "text", text: "ascii-box" });
          yield* Clipboard.write({ kind: "image", png: samplePng });
          const img = yield* Clipboard.read("image");
          assert.equal(img?.kind, "image");
          if (img?.kind === "image") {
            assert.deepEqual([...img.png], [...samplePng]);
          }

          // Shell policy enforcement.
          yield* Effect.gen(function* () {
            const shellCap = yield* Shell.capability;
            yield* shellCap.openExternal({ url: "https://sewed.dev/docs" });
            const denied = yield* Effect.flip(
              shellCap.openExternal({ url: "https://evil.invalid/" }),
            );
            assert.equal(denied.code, "Protocol");
          }).pipe(
            Effect.provide(
              Shell.native({ policy: [{ kind: "origin", origin: "https://sewed.dev" }] }),
            ),
          );
          assert.deepEqual(fake.openedExternal, ["https://sewed.dev/docs"]);

          // Screen + GlobalShortcut scoped lifecycle.
          const primary = yield* Screen.primary;
          assert.equal(primary.scaleFactor, 2);
          assert.deepEqual(yield* Screen.cursor, { x: 42, y: 84 });

          yield* Effect.scoped(
            Effect.gen(function* () {
              const presses = yield* GlobalShortcut.register("CommandOrControl+Shift+K");
              assert.equal(yield* GlobalShortcut.isRegistered("CommandOrControl+Shift+K"), true);
              const collected = yield* presses.pipe(
                Stream.take(1),
                Stream.runCollect,
                Effect.forkChild,
              );
              yield* Effect.sleep("10 millis");
              fake.shortcuts.get("CommandOrControl+Shift+K")?.();
              const items = yield* Fiber.await(collected);
              assert.equal(items._tag, "Success");
            }),
          );
          assert.equal(yield* GlobalShortcut.isRegistered("CommandOrControl+Shift+K"), false);

          // Session + Cookies capability.
          const session = yield* Session.fromPartition({ kind: "persistent", name: "work" });
          yield* Effect.gen(function* () {
            const cookiesCap = yield* Cookies.capability;
            yield* cookiesCap.set({
              details: { url: "https://app.sewed.dev/", name: "token", value: "xyz" },
            });
            const found = yield* cookiesCap.get({
              filter: { url: "https://app.sewed.dev/", name: "token" },
            });
            assert.equal(found.length, 1);
            assert.equal(found[0]?.value, "xyz");
          }).pipe(
            Effect.provide(
              Cookies.native(session, [{ kind: "origin", origin: "https://app.sewed.dev" }]),
            ),
          );
          yield* session.clearStorage({ kind: "session", storages: ["cookies"] });
          assert.equal((yield* session.cookies.get({})).length, 0);

          // Tray + ApplicationMenu + Notification.
          const tray = yield* Tray.make({ icon: "views://assets/icon.png", tooltip: "Sewed" });
          assert.deepEqual(yield* tray.bounds, { x: 10, y: 0, width: 22, height: 22 });

          const appMenu = yield* App.menu({
            items: [
              {
                kind: "submenu",
                label: "File",
                items: [{ kind: "command", id: "file.save", label: "Save" }],
              },
            ],
          });
          const itemState = yield* appMenu.item("file.save");
          assert.equal(itemState.label, "Save");
          yield* appMenu.update("file.save", { enabled: false });
          assert.equal((yield* appMenu.item("file.save")).enabled, false);
          // Second concurrent application menu fails Limit.
          const dupMenu = yield* Effect.flip(
            App.menu({
              items: [
                { kind: "submenu", label: "X", items: [{ kind: "command", id: "a", label: "A" }] },
              ],
            }),
          );
          assert.equal(dupMenu.code, "Limit");

          const notifEvents = yield* Notification.show({ title: "Export done" }).pipe(
            Stream.take(1),
            Stream.runCollect,
          );
          assert.deepEqual([...notifEvents], [{ kind: "shown" }]);
        }).pipe(Effect.provide(hostLayer));
      }),
    ),
  );
});

void test("Electrobun loopback WebSocket bridge executes real JSON, binary MessagePack, streaming RPC, security checks, and navigation teardown", async () => {
  const fake = createFakeElectrobun();

  const JsonProtocol = RpcGroup.make(
    Rpc.make("echo", {
      payload: { text: Schema.String },
      success: Schema.String,
      error: SewedError,
    }),
    Rpc.make("count", {
      payload: { n: Schema.Int },
      success: Schema.Int,
      stream: true,
      error: SewedError,
    }),
    Rpc.make("failTyped", { success: Schema.Void, error: SewedError }),
  );
  const BinProtocol = Binary.protocol(
    RpcGroup.make(
      Rpc.make("reverse", {
        payload: { data: Binary.Bytes },
        success: Binary.Bytes,
        error: SewedError,
      }),
    ),
  );

  const JsonSlot = Binding.slot("eb-json", JsonProtocol);
  const BinSlot = Binding.slot("eb-bin", BinProtocol);

  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const created = yield* makeDriver(fake.runtime);
        const hostLayer = Layer.mergeAll(
          Layer.succeed(DesktopHost, created.driver),
          DesktopBridge.mainLayer,
        );

        yield* Effect.gen(function* () {
          const jsonOwner = yield* host(JsonProtocol, (implement) =>
            implement({
              echo: ({ text }) => Effect.succeed(`echo:${text}`),
              count: ({ n }) => Stream.fromIterable(Array.from({ length: n }, (_, i) => i + 1)),
              failTyped: () =>
                Effect.fail(
                  new SewedError({
                    code: "Protocol",
                    message: "Typed rejection",
                    reason: "policy/denied",
                  }),
                ),
            }),
          );
          const binOwner = yield* host(BinProtocol, (implement) =>
            implement({
              reverse: ({ data }) => Effect.succeed(new Uint8Array(data).reverse()),
            }),
          );

          const win = yield* BrowserWindow.make({ title: "WS Test" });
          const viewEntry = Renderer.view("mainview/index.html", {
            bindings: [JsonSlot, BinSlot],
          });
          yield* win.webContents.load(viewEntry, {
            bindings: [Binding.to(JsonSlot, jsonOwner), Binding.to(BinSlot, binOwner)],
          });

          const port = yield* Effect.promise(() => created.serverPort());
          const token = created.tokenForWindow(win.id);
          assert.ok(token !== undefined && token.length === 64);

          // Verify wrong token is rejected with non-open failure.
          const badBridge = electrobunCreateWebSocketBridge({
            port,
            token: "0".repeat(64),
            pageUrl: () => viewEntry.url.href,
          });
          yield* Effect.promise(() => assert.rejects(() => badBridge.hello()));
          badBridge.closeSocket();

          // Verify wrong bound URL fails Protocol handshake.
          const wrongUrlBridge = electrobunCreateWebSocketBridge({
            port,
            token,
            pageUrl: () => "https://attacker.invalid/index.html",
          });
          yield* Effect.promise(() =>
            assert.rejects(() => wrongUrlBridge.hello(), /Unbound renderer document/),
          );
          wrongUrlBridge.closeSocket();

          // Verify real Renderer.run over the authenticated binary+text loopback WebSocket!
          const wsBridge = electrobunCreateWebSocketBridge({
            port,
            token,
            pageUrl: () => viewEntry.url.href,
          });

          const previousWindow = (globalThis as { window?: unknown }).window;
          const listeners = new Map<string, Set<() => void>>();
          const pagehideRegistered = yield* Deferred.make<void>();
          (globalThis as { window?: unknown }).window = {
            sewed: wsBridge,
            addEventListener(name: string, fn: () => void) {
              let set = listeners.get(name);
              if (set === undefined) {
                set = new Set();
                listeners.set(name, set);
              }
              set.add(fn);
              if (name === "pagehide") {
                Deferred.doneUnsafe(pagehideRegistered, Effect.void);
              }
            },
            removeEventListener(name: string, fn: () => void) {
              listeners.get(name)?.delete(fn);
            },
          };

          try {
            const done = yield* Deferred.make<{
              readonly echoed: string;
              readonly streamed: ReadonlyArray<number>;
              readonly reversed: ReadonlyArray<number>;
              readonly rejectedCode: string;
            }>();

            const fiber = Renderer.run(
              viewEntry,
              Effect.gen(function* () {
                const jsonClient = yield* JsonSlot();
                const binClient = yield* BinSlot();
                const echoed = yield* jsonClient.echo({ text: "electrobun" });
                const streamed = [...(yield* Stream.runCollect(jsonClient.count({ n: 5 })))];
                const rawBytes = new Uint8Array([10, 20, 30, 40, 50]);
                const reversed = [...(yield* binClient.reverse({ data: rawBytes }))];
                const rejected = yield* Effect.flip(jsonClient.failTyped());
                yield* Deferred.succeed(done, {
                  echoed,
                  streamed,
                  reversed,
                  rejectedCode: rejected.code,
                });
              }),
            );

            const result = yield* Effect.raceFirst(
              Deferred.await(done),
              Fiber.await(fiber).pipe(
                Effect.flatMap((exit) =>
                  Effect.fail(
                    new SewedError({
                      code: "Unknown",
                      message: `Renderer exited before completing: ${String(exit)}`,
                    }),
                  ),
                ),
              ),
            );
            assert.equal(result.echoed, "echo:electrobun");
            assert.deepEqual(result.streamed, [1, 2, 3, 4, 5]);
            assert.deepEqual(result.reversed, [50, 40, 30, 20, 10]);
            assert.equal(result.rejectedCode, "Protocol");

            // Wait for Renderer.run to install its pagehide listener, then simulate navigation teardown.
            yield* Deferred.await(pagehideRegistered);
            for (const fn of listeners.get("pagehide") ?? []) {
              fn();
            }
            yield* Fiber.await(fiber);
          } finally {
            wsBridge.closeSocket();
            if (previousWindow === undefined) {
              delete (globalThis as { window?: unknown }).window;
            } else {
              (globalThis as { window?: unknown }).window = previousWindow;
            }
          }
        }).pipe(Effect.provide(hostLayer));
      }),
    ),
  );
});

void test("Electrobun subprocess Utility.spawn runs real out-of-process RPC and cleans up on scope close", async () => {
  const MathProtocol = RpcGroup.make(
    Rpc.make("pid", { success: Schema.Int, error: SewedError }),
    Rpc.make("add", {
      payload: { a: Schema.Int, b: Schema.Int },
      success: Schema.Int,
      error: SewedError,
    }),
  );
  const MathSlot = Binding.slot("math-util", MathProtocol);
  const fake = createFakeElectrobun();
  const utilUrl = new URL("./fixtures/math-utility.mjs", import.meta.url);

  const exitCode = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const created = yield* makeDriver(fake.runtime);
        const hostLayer = Layer.mergeAll(
          Layer.succeed(DesktopHost, created.driver),
          DesktopBridge.mainLayer,
        );
        const util = yield* Effect.scoped(
          Effect.gen(function* () {
            const handle = yield* Utility.spawn(Utility.entry(utilUrl, MathProtocol));
            assert.ok(handle.processId > 0);
            assert.notEqual(handle.processId, process.pid);
            yield* Effect.gen(function* () {
              const client = yield* MathSlot();
              assert.equal(yield* client.pid(), handle.processId);
              assert.equal(yield* client.add({ a: 19, b: 23 }), 42);
            }).pipe(Effect.provide(Binding.layer([Binding.to(MathSlot, handle)])));
            return handle;
          }).pipe(Effect.provide(hostLayer)),
        );
        return yield* util.awaitExit.pipe(Effect.provide(hostLayer));
      }),
    ),
  );
  assert.equal(exitCode, 0);
});

void test("Electrobun subprocess utilities round-trip binary slices in both serialization modes", async () => {
  const protocol = Binary.protocol(
    RpcGroup.make(
      Rpc.make("pid", { success: Schema.Int }),
      Rpc.make("echo", { payload: { data: Binary.Bytes }, success: Binary.Bytes }),
    ),
  );
  const slot = Binding.slot("byte-utility", protocol);
  const entry = Utility.entry(new URL("./fixtures/bytes-utility.mjs", import.meta.url), protocol);
  const bytes = Uint8Array.from({ length: 192 * 1024 + 7 }, (_, i) => i % 251);
  for (const utilitySerialization of ["json", "advanced"] as const) {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const created = yield* makeDriver(createFakeElectrobun().runtime, {
            utilitySerialization,
          });
          yield* Effect.gen(function* () {
            const handle = yield* Utility.spawn(entry);
            yield* Effect.gen(function* () {
              const client = yield* slot();
              assert.equal(yield* client.pid(), handle.processId);
              assert.notEqual(handle.processId, process.pid);
              for (const data of [bytes.subarray(1, 4), bytes.subarray(5, -2)]) {
                assert.deepEqual(yield* client.echo({ data }), data);
              }
            }).pipe(Effect.provide(Binding.layer([Binding.to(slot, handle)])));
            yield* handle.shutdown;
            assert.equal(yield* handle.awaitExit, 0);
          }).pipe(
            Effect.provideService(DesktopHost, created.driver),
            Effect.provide(DesktopBridge.mainLayer),
          );
        }),
      ),
    );
  }
});

void test("Electrobun portable Worker.spawn runs real worker-thread RPC on Node and Bun", async () => {
  const WorkerMathProtocol = RpcGroup.make(
    Rpc.make("thread", { success: Schema.Int, error: SewedError }),
    Rpc.make("mul", {
      payload: { a: Schema.Int, b: Schema.Int },
      success: Schema.Int,
      error: SewedError,
    }),
  );
  const WorkerSlot = Binding.slot("math-worker", WorkerMathProtocol);
  const workerUrl = new URL("./fixtures/math-worker.mjs", import.meta.url);

  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const handle = yield* Worker.spawn(Worker.entry(workerUrl, WorkerMathProtocol));
        yield* Effect.gen(function* () {
          const client = yield* WorkerSlot();
          assert.ok((yield* client.thread()) > 0);
          assert.equal(yield* client.mul({ a: 6, b: 7 }), 42);
        }).pipe(Effect.provide(Binding.layer([Binding.to(WorkerSlot, handle)])));
      }),
    ).pipe(Effect.provide(DesktopBridge.mainLayer)),
  );
});

void test("electrobunAliases maps .hutch/devkit exports and rejects path traversal", () => {
  const dir = mkdtempSync(join(tmpdir(), "sewed-eb-devkit-"));
  try {
    mkdirSync(join(dir, "api/sdks/main"), { recursive: true });
    mkdirSync(join(dir, "api/browser"), { recursive: true });
    writeFileSync(
      join(dir, "package.json"),
      JSON.stringify({
        exports: {
          ".": "./api/sdks/main/index.ts",
          "./main": "./api/sdks/main/index.ts",
          "./view": "./api/browser/index.ts",
        },
      }),
    );
    const aliases = electrobunAliases(dir);
    assert.equal(aliases.length, 3);
    assert.ok(aliases.some((alias) => alias.find.test("electrobun/main")));
    assert.ok(aliases.some((alias) => alias.find.test("electrobun/view")));

    writeFileSync(
      join(dir, "package.json"),
      JSON.stringify({ exports: { "./escape": "./api/../../evil.ts" } }),
    );
    assert.throws(() => electrobunAliases(dir), /escapes devkit api root/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

void test("Electrobun.bundleAssetUrl resolves bundle paths and rejects escapes", () => {
  const url = bundleAssetUrl("worker.cjs");
  assert.equal(url.protocol, "file:");
  assert.ok(url.pathname.endsWith("/worker.cjs"));
  assert.throws(() => bundleAssetUrl(""), /Invalid Electrobun bundle asset path/);
  assert.throws(() => bundleAssetUrl("/etc/passwd"), /Invalid Electrobun bundle asset path/);
  assert.throws(() => bundleAssetUrl("../secret.js"), /escapes Resources\/app\/bun/);
});

void test("AOT helpers resolve Linux/macOS bundle layouts, generate FFI launcher, and validate options", () => {
  const dir = mkdtempSync(join(tmpdir(), "sewed-eb-aot-layout-"));
  try {
    const linuxDir = join(dir, "linux-app");
    mkdirSync(join(linuxDir, "bin"), { recursive: true });
    mkdirSync(join(linuxDir, "Resources/app/bun"), { recursive: true });
    const linuxLayout = resolveBundleLayout(linuxDir);
    assert.equal(linuxLayout.binDir, join(linuxDir, "bin"));
    assert.equal(linuxLayout.bunDir, join(linuxDir, "Resources/app/bun"));

    const macDir = join(dir, "MyApp.app");
    mkdirSync(join(macDir, "Contents/MacOS"), { recursive: true });
    mkdirSync(join(macDir, "Contents/Resources/app/bun"), { recursive: true });
    const macLayout = resolveBundleLayout(macDir);
    assert.equal(macLayout.binDir, join(macDir, "Contents/MacOS"));
    assert.equal(macLayout.bunDir, join(macDir, "Contents/Resources/app/bun"));

    const launcher = generateAotLauncherSource("./entry.ts");
    assert.ok(launcher.includes('new Worker("./entry.ts")'));
    assert.ok(launcher.includes("electrobun_core_run_main_thread"));
    assert.ok(launcher.includes('args: ["cstring", "cstring", "cstring", "i32"] as const'));
    assert.ok(launcher.includes('args: ["ptr"] as const, returns: "void" as const'));
    assert.ok(launcher.includes("LD_LIBRARY_PATH"));
    assert.ok(launcher.includes("__SEWED_AOT_ENV_READY"));
    assert.ok(launcher.includes("SEWED_AOT_RECORD_ORDER"));
    assert.ok(launcher.includes("libasar.so"));

    const defaultCompileArgs = buildStandaloneCompileArgs({
      mode: "compile",
      bunBinary: "/opt/bun",
      tsconfigPath: "/tmp/tsconfig.aot.json",
      launcherPath: "/tmp/launcher.ts",
      entryStubPath: "/tmp/entry.ts",
      outfile: "/tmp/out",
      cwd: dir,
      options: { appDir: linuxDir, entrypoint: "src/app.ts" },
    });
    assert.ok(defaultCompileArgs.includes("--compile"));
    assert.ok(defaultCompileArgs.includes("--bytecode"));
    assert.ok(defaultCompileArgs.includes("--no-compile-autoload-dotenv"));
    assert.ok(defaultCompileArgs.includes("--no-compile-autoload-bunfig"));
    assert.ok(defaultCompileArgs.includes("--no-deprecated-namespace-object-setters"));

    const pgoCompileArgs = buildStandaloneCompileArgs({
      mode: "compile",
      bunBinary: "/opt/bun",
      tsconfigPath: "/tmp/tsconfig.aot.json",
      launcherPath: "/tmp/launcher.ts",
      entryStubPath: "/tmp/entry.ts",
      outfile: "/tmp/out",
      cwd: dir,
      options: {
        appDir: linuxDir,
        entrypoint: "src/app.ts",
        bytecodeDepth: 1,
        bytecodeOrder: ["startup.order"],
        jitPolicy: 8,
        autoloadDotenv: true,
        autoloadBunfig: true,
        autoloadTsconfig: true,
        autoloadPackageJson: true,
      },
    });
    assert.ok(pgoCompileArgs.includes("--bytecode-depth=1"));
    assert.ok(pgoCompileArgs.includes(`--bytecode-order=${join(dir, "startup.order")}`));
    assert.ok(pgoCompileArgs.includes("--compile-jit-policy=8"));
    assert.ok(!pgoCompileArgs.includes("--no-compile-autoload-dotenv"));
    assert.ok(!pgoCompileArgs.includes("--no-compile-autoload-bunfig"));
    assert.ok(pgoCompileArgs.includes("--compile-autoload-tsconfig"));
    assert.ok(pgoCompileArgs.includes("--compile-autoload-package-json"));

    const nativeArgs = buildStandaloneCompileArgs({
      mode: "native",
      bunBinary: "/opt/bun",
      tsconfigPath: "/tmp/tsconfig.aot.json",
      launcherPath: "/tmp/launcher.ts",
      entryStubPath: "/tmp/entry.ts",
      outfile: "/tmp/out",
      cwd: dir,
      options: {
        appDir: linuxDir,
        entrypoint: "src/app.ts",
        trim: { allow: ["crypto"], remove: ["sqlite"], locales: "en" },
        aotOrder: ["hot.order"],
        aotRecordOrder: true,
        aotHarden: ["proof-checks", "bounds-checks"],
        explain: "guards-json",
        disallowCodeGenerationFromStrings: "strict",
      },
    });
    assert.ok(nativeArgs.includes("--aot"));
    assert.ok(!nativeArgs.includes("--bytecode"));
    assert.ok(nativeArgs.includes("--trim"));
    assert.ok(nativeArgs.includes("--trim-allow=crypto"));
    assert.ok(nativeArgs.includes("--trim-remove=sqlite"));
    assert.ok(nativeArgs.includes("--trim-locales=en"));
    assert.ok(nativeArgs.includes(`--aot-order=${join(dir, "hot.order")}`));
    assert.ok(nativeArgs.includes("--aot-record-order"));
    assert.ok(nativeArgs.includes("--aot-harden=proof-checks,bounds-checks"));
    assert.ok(nativeArgs.includes("--explain=guards-json"));
    assert.ok(nativeArgs.includes("--disallow-code-generation-from-strings=strict"));

    const winNativeArgs = buildStandaloneCompileArgs({
      mode: "native",
      bunBinary: "/opt/bun.exe",
      tsconfigPath: "/tmp/tsconfig.aot.json",
      launcherPath: "/tmp/launcher.ts",
      entryStubPath: "/tmp/entry.ts",
      outfile: "/tmp/launcher.exe",
      cwd: dir,
      platform: "win32",
      options: {
        appDir: linuxDir,
        entrypoint: "src/app.ts",
        windows: {
          icon: "build/icon.ico",
          title: "lbot",
          publisher: "Lucas Coutinho",
          version: "0.11.0.0",
          description: "Desktop workspace",
          copyright: "Apache-2.0",
        },
      },
    });
    assert.ok(winNativeArgs.includes("--windows-hide-console"));
    assert.ok(winNativeArgs.includes(`--windows-icon=${join(dir, "build/icon.ico")}`));
    assert.ok(winNativeArgs.includes("--windows-title=lbot"));
    assert.ok(winNativeArgs.includes("--windows-publisher=Lucas Coutinho"));
    assert.ok(winNativeArgs.includes("--windows-version=0.11.0.0"));
    assert.ok(winNativeArgs.includes("--windows-description=Desktop workspace"));
    assert.ok(winNativeArgs.includes("--windows-copyright=Apache-2.0"));

    const winConsoleArgs = buildStandaloneCompileArgs({
      mode: "native",
      bunBinary: "/opt/bun.exe",
      tsconfigPath: "/tmp/tsconfig.aot.json",
      launcherPath: "/tmp/launcher.ts",
      entryStubPath: "/tmp/entry.ts",
      outfile: "/tmp/launcher.exe",
      cwd: dir,
      platform: "win32",
      options: {
        appDir: linuxDir,
        entrypoint: "src/app.ts",
        windows: { hideConsole: false },
      },
    });
    assert.ok(!winConsoleArgs.includes("--windows-hide-console"));

    assert.throws(
      () => buildAot({ appDir: linuxDir, entrypoint: join(dir, "missing.ts") }),
      /AOT entrypoint not found/,
    );
    assert.throws(
      () =>
        recordBytecodeOrder({ binaryPath: join(dir, "missing-bin"), outputPath: join(dir, "o") }),
      /Compiled Electrobun AOT binary not found/,
    );
    assert.throws(
      () => checkAot({ entrypoint: join(dir, "missing.ts") }),
      /AOT entrypoint not found/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// Node runs the fixture files named "check" and "build". Bun treats those names as subcommands.
const fixtureNode = () =>
  process.versions.bun
    ? execFileSync("node", ["-p", "process.execPath"], { encoding: "utf8" }).trim()
    : process.execPath;

void test("AOT checks and builds use the bundle's compiler and starter entrypoint", () => {
  const cwd = mkdtempSync(join(tmpdir(), "sewed-eb-aot-"));
  try {
    const layout = resolveBundleLayout(join(cwd, "My App"));
    mkdirSync(layout.binDir, { recursive: true });
    mkdirSync(join(cwd, "src/main"), { recursive: true });
    mkdirSync(join(cwd, ".hutch/devkit"), { recursive: true });
    writeFileSync(join(cwd, ".hutch/devkit/package.json"), '{"exports":{}}');
    const entrypoint = join(cwd, "src/main/app.ts");
    writeFileSync(entrypoint, "");
    assert.throws(() => checkAot("My App", { cwd }), /Bun binary not found/);

    const node = fixtureNode();
    if (process.platform === "win32") {
      copyFileSync(node, layout.bundledBun);
    } else {
      symlinkSync(node, layout.bundledBun);
    }
    writeFileSync(
      join(cwd, "check"),
      `const fs = require("node:fs");
       const tsArg = process.argv.find((a) => a.startsWith("--tsconfig-override="));
       const tsconfig = tsArg ? JSON.parse(fs.readFileSync(tsArg.slice("--tsconfig-override=".length), "utf8")) : null;
       console.log(JSON.stringify({ argv: process.argv.slice(2), tsconfig }));`,
    );
    writeFileSync(
      join(cwd, "build"),
      `const arg = key => process.argv.find(a => a.startsWith(key + "="))?.slice(key.length + 1);
       const out = arg("--outfile") ?? require("node:path").join(arg("--outdir"), arg("--entry-naming"));
       require("node:fs").writeFileSync(out, process.argv.at(-1));`,
    );
    const check = checkAot("My App", { cwd, explain: "guards" });
    assert.equal(check.ok, true, check.stderr);
    assert.equal(check.supported, true);
    const parsedCheck = decodeAotCheckStdout(check.stdout);
    assert.equal(parsedCheck.argv[0], "--aot");
    assert.match(parsedCheck.argv[1] ?? "", /^--tsconfig-override=.*tsconfig\.aot\.json$/);
    assert.deepEqual(parsedCheck.argv.slice(2), ["--explain=guards", entrypoint]);
    assert.equal(parsedCheck.tsconfig.compilerOptions.allowImportingTsExtensions, true);
    assert.equal(parsedCheck.tsconfig.compilerOptions.moduleResolution, "bundler");
    assert.equal(parsedCheck.tsconfig.compilerOptions.skipLibCheck, true);
    const result = buildAot("My App", { cwd, mode: "bytecode" });
    assert.equal(result.outputPath, join(layout.bunDir, "index.js"));
    assert.equal(readFileSync(result.outputPath, "utf8"), entrypoint);

    const native = { cwd, mode: "native", utilities: { "job.cjs": entrypoint } } as const;
    assert.throws(
      () => buildAot("My App", { ...native, pruneInterpreter: true }),
      /pruneInterpreter/,
    );
    assert.throws(
      () =>
        buildAot("My App", {
          ...native,
          binaryName: process.platform === "win32" ? "bun.exe" : "bun",
        }),
      /binaryName/,
    );
    const standalone = buildAot("My App", native);
    assert.ok(existsSync(standalone.outputPath));
    assert.ok(existsSync(layout.bundledBun));
    assert.ok(existsSync(join(layout.bunDir, "job.cjs")));

    const custom = { cwd, entrypoint: "other.ts", bunPath: node };
    writeFileSync(join(cwd, custom.entrypoint), "");
    rmSync(layout.bundledBun);
    assert.throws(() => buildAot("My App", { ...native, bunPath: node }), /bundled Bun/);
    assert.equal(
      decodeAotCheckStdout(checkAot({ ...custom, appDir: "My App" }).stdout).argv.at(-1),
      join(cwd, "other.ts"),
    );
    const original = buildAot({ ...custom, appDir: "My App", mode: "bytecode" });
    assert.equal(readFileSync(original.outputPath, "utf8"), join(cwd, "other.ts"));
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

void test("AOT checks distinguish an unsupported compiler from a failed native check", () => {
  const cwd = mkdtempSync(join(tmpdir(), "sewed-eb-aot-check-"));
  try {
    const options = { cwd, bunPath: fixtureNode(), entrypoint: "main.ts" };
    writeFileSync(join(cwd, "main.ts"), "");
    const failCheck = (message: string) => {
      writeFileSync(
        join(cwd, "check"),
        `console.error(${JSON.stringify(message)}); process.exitCode = 1;`,
      );
      return checkAot(options);
    };
    const unsupported = failCheck('error: Unknown flag "--aot"');
    assert.equal(unsupported.supported, false);
    assert.equal(unsupported.ok, false);
    const failed = failCheck("bun check --aot failed in main.ts");
    assert.equal(failed.supported, true);
    assert.equal(failed.ok, false);
    assert.match(failed.stderr, /main.ts/);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

void test("bundled host, worker, and utility run with zero node_modules via inline bootstrap", () => {
  const repoRoot = join(import.meta.dirname, "../../..");
  const loadedEsbuild: unknown = createRequire(join(repoRoot, "package.json"))("esbuild");
  assert.ok(isEsbuildSyncModule(loadedEsbuild), "esbuild must expose buildSync");
  const esbuild = loadedEsbuild;
  const dir = mkdtempSync(join(tmpdir(), "sewed-bundled-boot-"));
  try {
    const fixtureWorker = fileURLToPath(new URL("./fixtures/math-worker.mjs", import.meta.url));
    const fixtureUtility = fileURLToPath(new URL("./fixtures/math-utility.mjs", import.meta.url));
    const hostSource = join(dir, "host-src.mjs");
    writeFileSync(
      hostSource,
      `import { Effect, Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";
import { Binding, SewedError } from "@sewed/core";
import { DesktopBridge, Worker } from "@sewed/core/desktop";

const WorkerProto = RpcGroup.make(
  Rpc.make("thread", { success: Schema.Int, error: SewedError }),
  Rpc.make("mul", { payload: { a: Schema.Int, b: Schema.Int }, success: Schema.Int, error: SewedError }),
);
const UtilProto = RpcGroup.make(
  Rpc.make("pid", { success: Schema.Int, error: SewedError }),
  Rpc.make("add", { payload: { a: Schema.Int, b: Schema.Int }, success: Schema.Int, error: SewedError }),
);
const WSlot = Binding.slot("w", WorkerProto);
const USlot = Binding.slot("u", UtilProto);

const result = await Effect.runPromise(
  Effect.scoped(
    Effect.gen(function* () {
      const w = yield* Worker.spawn(Worker.entry(new URL("./worker.mjs", import.meta.url), WorkerProto));
      const u = yield* DesktopBridge.spawnSubprocess({
        url: new URL("./utility.mjs", import.meta.url),
        protocol: UtilProto,
        bindings: [],
      });
      return yield* Effect.gen(function* () {
        const wc = yield* WSlot();
        const uc = yield* USlot();
        return {
          mul: yield* wc.mul({ a: 6, b: 7 }),
          tid: yield* wc.thread(),
          add: yield* uc.add({ a: 19, b: 23 }),
          pid: yield* uc.pid(),
          mainPid: process.pid,
        };
      }).pipe(Effect.provide(Binding.layer([Binding.to(WSlot, w), Binding.to(USlot, u)])));
    }),
  ).pipe(Effect.provide(DesktopBridge.mainLayer)),
);
console.log(JSON.stringify(result));
`,
    );

    const outDir = join(dir, "isolated");
    mkdirSync(outDir, { recursive: true });
    const nodePaths = [
      join(repoRoot, "packages/electrobun/node_modules"),
      join(repoRoot, "node_modules"),
    ];
    const bundle = (entry: string, outFile: string) => {
      esbuild.buildSync({
        entryPoints: [entry],
        bundle: true,
        format: "esm",
        platform: "node",
        outfile: outFile,
        nodePaths,
      });
    };
    bundle(fixtureWorker, join(outDir, "worker.mjs"));
    bundle(fixtureUtility, join(outDir, "utility.mjs"));
    bundle(hostSource, join(outDir, "host.mjs"));

    const run = spawnSync(process.execPath, [join(outDir, "host.mjs")], {
      cwd: outDir,
      encoding: "utf8",
    });
    assert.equal(run.status, 0, run.stderr);
    const parsed = decodeBundledHostStdout(run.stdout.trim());
    assert.equal(parsed.mul, 42);
    assert.ok(parsed.tid > 0);
    assert.equal(parsed.add, 42);
    assert.ok(parsed.pid > 0 && parsed.pid !== parsed.mainPid);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

void test("Electrobun webContents supports capture, downloads, and findNext alongside GpuWindow, WGPUView, and BrowserView", async () => {
  const pngBytes = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x01, 0x40, 0x00, 0x00, 0x00, 0xf0,
  ]);
  const fake = createFakeElectrobun();
  const findCalls: Array<{
    readonly text: string;
    readonly forward?: boolean;
    readonly matchCase?: boolean;
  }> = [];
  let gpuClosed = false;
  let wgpuRemoved = false;
  let childRemovals = 0;

  const extendedRuntime: ElectrobunModule = {
    ...fake.runtime,
    Screen: {
      ...fake.runtime.Screen,
      captureRegion: () => pngBytes,
    },
    GpuWindow: class {
      readonly id = 77;
      readonly wgpuViewId = 88;
      readonly ptr = 0x12_34;
      title = "GPU";
      setTitle(t: string) {
        this.title = t;
      }
      close() {
        gpuClosed = true;
      }
      requestClose() {
        this.close();
      }
      activate() {}
      show() {}
      showInactive() {}
      hide() {}
      isVisible() {
        return true;
      }
      minimize() {}
      unminimize() {}
      isMinimized() {
        return false;
      }
      maximize() {}
      unmaximize() {}
      isMaximized() {
        return false;
      }
      setFullScreen() {}
      isFullScreen() {
        return false;
      }
      setAlwaysOnTop() {}
      isAlwaysOnTop() {
        return false;
      }
      setPosition() {}
      getFrame() {
        return { x: 0, y: 0, width: 640, height: 480 };
      }
    },
    WGPUView: class {
      readonly id = 89;
      readonly windowId = 77;
      readonly ptr = 0x56_78;
      isRemoved = false;
      setFrame() {}
      setTransparent() {}
      setAlphaBlending() {}
      setPassthrough() {}
      setHidden() {}
      getNativeHandle() {
        return 0x99_99;
      }
      remove() {
        this.isRemoved = true;
        wgpuRemoved = true;
      }
    },
    BrowserView: class {
      readonly id = 90;
      readonly windowId = 1;
      url: string | null = null;
      private zoom = 1;
      loadURL(u: string) {
        this.url = u;
      }
      loadHTML() {}
      setNavigationRules() {}
      findInPage() {}
      stopFindInPage() {}
      openDevTools() {}
      closeDevTools() {}
      setPageZoom(z: number) {
        this.zoom = z;
      }
      getPageZoom() {
        return this.zoom;
      }
      executeJavascript() {}
      remove() {
        childRemovals++;
      }
      on() {}
    },
  };

  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { driver } = yield* makeDriver(extendedRuntime);
        const layer = Layer.mergeAll(Layer.succeed(DesktopHost, driver), DesktopBridge.mainLayer);
        yield* Effect.gen(function* () {
          const win = yield* BrowserWindow.make({ title: "CaptureTest", width: 320, height: 240 });
          const captured = yield* win.webContents.capture();
          assert.equal(captured.width, 320);
          assert.equal(captured.height, 240);
          assert.deepEqual([...captured.bytes], [...pngBytes]);

          // Patch fake view findInPage to verify find + findNext state tracking.
          const view = fake.windows[0]!.view;
          view.findInPage = (text, opts) => {
            findCalls.push({ text, ...opts });
          };
          yield* Effect.scoped(
            Effect.gen(function* () {
              yield* win.webContents.find("needle", { matchCase: true });
              yield* win.webContents.findNext(false);
            }),
          );
          assert.equal(findCalls.length, 2);
          assert.equal(findCalls[1]?.text, "needle");
          assert.equal(findCalls[1]?.forward, false);
          assert.equal(findCalls[1]?.matchCase, true);

          // Verify portable downloads stream translates Electrobun view download events.
          const collected = yield* Effect.forkChild(
            win.webContents.downloads.pipe(Stream.take(2), Stream.runCollect),
          );
          yield* Effect.yieldNow;
          fake.emitter.emit(`download-started-${view.id}`, {
            data: { url: "https://example.com/a.zip", filename: "a.zip", totalBytes: 100 },
          });
          fake.emitter.emit(`download-completed-${view.id}`, {
            data: { url: "https://example.com/a.zip", path: "/tmp/a.zip", totalBytes: 100 },
          });
          const events = [...(yield* Fiber.join(collected))];
          assert.equal(events[0]?.kind, "started");
          assert.equal(events[1]?.kind, "completed");
        }).pipe(Effect.provide(layer));
      }),
    ),
  );

  // Verify GpuWindow, WGPUView, and BrowserView via Electrobun.run with ElectrobunContext.
  const gpuDone = Deferred.makeUnsafe<void>();
  electrobunRun(
    Effect.gen(function* () {
      const gpu = yield* ElectrobunGpuWindow.make({
        title: "WGPU",
        frame: { width: 640, height: 480 },
      });
      assert.equal(gpu.id, 77);
      assert.equal(yield* gpu.ptr, 0x12_34);
      const wgpu = yield* ElectrobunWGPUView.make({ windowId: gpu.id });
      assert.equal(wgpu.id, 89);
      assert.equal(yield* wgpu.nativeHandle, 0x99_99);
      const childView = yield* ElectrobunBrowserView2.make({ windowId: 1 });
      yield* childView.setPageZoom(1.5);
      assert.equal(yield* childView.pageZoom, 1.5);
      yield* childView.remove;
      assert.equal((yield* Effect.flip(childView.pageZoom)).code, "Closed");
      assert.equal((yield* Effect.flip(childView.remove)).code, "Closed");
      Deferred.doneUnsafe(gpuDone, Effect.void);
      yield* App.quit;
    }),
    { runtime: extendedRuntime },
  );
  await Effect.runPromise(Deferred.await(gpuDone).pipe(Effect.timeout("5 seconds")));
  await new Promise((r) => {
    setTimeout(r, 30);
  });
  assert.equal(gpuClosed, true);
  assert.equal(wgpuRemoved, true);
  assert.equal(childRemovals, 1);
});

void test("Electrobun.run resets Bun JIT policy after startup by default and honors opt-out", async () => {
  const hasRealBun = Object.getOwnPropertyDescriptor(globalThis, "Bun")?.value !== undefined;
  const calls: Array<number> = [];
  if (!hasRealBun) {
    Object.defineProperty(globalThis, "Bun", {
      value: {
        unsafe: {
          setJITPolicy: (multiplier: number) => {
            calls.push(multiplier);
          },
        },
      },
      configurable: true,
      writable: true,
    });
  }
  try {
    const fake1 = createFakeElectrobun();
    const done1 = Deferred.makeUnsafe<void>();
    electrobunRun(
      Effect.gen(function* () {
        Deferred.doneUnsafe(done1, Effect.void);
        yield* App.quit;
      }),
      { runtime: fake1.runtime },
    );
    await Effect.runPromise(Deferred.await(done1).pipe(Effect.timeout("5 seconds")));

    const fake2 = createFakeElectrobun();
    const done2 = Deferred.makeUnsafe<void>();
    electrobunRun(
      Effect.gen(function* () {
        Deferred.doneUnsafe(done2, Effect.void);
        yield* App.quit;
      }),
      { runtime: fake2.runtime, resetJitPolicyAfterStartup: false },
    );
    await Effect.runPromise(Deferred.await(done2).pipe(Effect.timeout("5 seconds")));

    if (!hasRealBun) {
      assert.deepEqual(calls, [1]);
    }
  } finally {
    if (!hasRealBun) {
      Reflect.deleteProperty(globalThis, "Bun");
    }
  }
});

void test("Electrobun loopback zero-copy headroom, sync server startup, and eager preload hello", async () => {
  const isBun = typeof Object.getOwnPropertyDescriptor(globalThis, "Bun")?.value === "object";
  const syncServer = startLoopbackServerSync();
  if (isBun) {
    assert.ok(syncServer !== undefined);
    await syncServer.close();
  } else {
    assert.equal(syncServer, undefined);
  }

  // Verify zero-copy 3-byte headroom path AND safety against non-headroom byteOffset===3 views.
  const server = await startLoopbackServer();
  try {
    const received: Array<Uint8Array> = [];
    const registered = server.register({
      hello: () => ({ session: "s1", runtimeId: "r1", tracing: false, bindings: [] }),
      open: async (_session, _slot, connId, conn) => {
        assert.equal(conn.binaryHeadroom, 3);
        conn.subscribe(
          (msg) => {
            if (isUint8Array(msg)) {
              received.push(new Uint8Array(msg));
            }
          },
          () => {},
        );
        return String(connId);
      },
      closeConnection: () => {},
      configure: () => {},
      navigated: () => {},
      observe: () => {},
      disconnect: () => {},
      dispose: () => {},
    });
    const bridge = createWebSocketBridge({
      port: server.port,
      token: registered.token,
      pageUrl: () => "https://app.test/",
    });
    try {
      await bridge.hello();
      const conn = await bridge.open("s1", "slot", "00000000-0000-0000-0000-000000000001");
      assert.equal(conn.binaryHeadroom, 3);

      // Headroom-owned buffer: bytes 0..2 are zero and overwritten in place with channel frame header.
      const ownedBacking = new Uint8Array(3 + 8192);
      ownedBacking.fill(0x5a, 3);
      const ownedView = ownedBacking.subarray(3);
      conn.send(ownedView);
      assert.equal(ownedBacking[0], 1);

      // Non-headroom buffer with byteOffset===3 and non-zero sentinel must NOT be mutated in place.
      const foreignBacking = new Uint8Array(3 + 64);
      foreignBacking.set([9, 8, 7], 0);
      foreignBacking.fill(0x3c, 3);
      conn.send(foreignBacking.subarray(3));
      assert.deepEqual([...foreignBacking.subarray(0, 3)], [9, 8, 7]);

      for (let i = 0; i < 40 && received.length < 2; i++) {
        await new Promise((r) => {
          setTimeout(r, 10);
        });
      }
      assert.equal(received.length, 2);
      assert.equal(received[0]?.byteLength, 8192);
      assert.equal(received[0]?.[0], 0x5a);
      assert.equal(received[1]?.byteLength, 64);
      assert.equal(received[1]?.[0], 0x3c);
      conn.close();
    } finally {
      bridge.closeSocket();
      registered.unregister();
    }
  } finally {
    await server.close();
  }

  // Verify generated preload script pipelines eager hello on WebSocket open and consumes it once.
  const script = generatePreloadScript(12_345, "a".repeat(64));
  const sentFrames: Array<string> = [];
  const ids = [1, 2, 65_537];
  const framer = makeFramer();
  type Listener = (ev?: { readonly data?: unknown }) => void;
  class FakeWebSocket {
    static OPEN = 1;
    readyState = 0;
    binaryType = "";
    private readonly listeners = new Map<string, Array<Listener>>();
    constructor(_url: string, _protocol: string) {
      queueMicrotask(() => {
        this.readyState = 1;
        for (const fn of this.listeners.get("open") ?? []) {
          fn();
        }
      });
    }
    addEventListener(type: string, fn: Listener) {
      const list = this.listeners.get(type) ?? [];
      list.push(fn);
      this.listeners.set(type, list);
    }
    send(data: string | Uint8Array) {
      if (typeof data !== "string") {
        const chan = readChannel(data);
        assert.equal(chan, 65_537);
        for (const fn of this.listeners.get("message") ?? []) {
          fn({ data: framer(1, Uint8Array.of(0xff)).buffer });
          fn({ data: framer(2, Uint8Array.of(0x22)).buffer });
          fn({ data: data.slice().buffer });
        }
        return;
      }
      sentFrames.push(data);
      const parsed = decodeControlFrame(data.slice(2));
      if (parsed.t === "open") {
        const reply = `C:${JSON.stringify({ t: "ok", id: parsed.id, chan: ids.shift() })}`;
        for (const fn of this.listeners.get("message") ?? []) {
          fn({ data: reply });
        }
      }
      if (parsed.t === "hello") {
        queueMicrotask(() => {
          const reply = `C:${JSON.stringify({
            t: "ok",
            id: parsed.id,
            result: { session: "eager-session", runtimeId: "r1", tracing: false, bindings: [] },
          })}`;
          for (const fn of this.listeners.get("message") ?? []) {
            fn({ data: reply });
          }
        });
      }
    }
    close() {
      this.readyState = 3;
    }
  }
  const fakeWindow: {
    top?: unknown;
    sewed?: Pick<ConnectionBridge, "open"> & { hello: () => Promise<{ readonly session: string }> };
  } = {};
  fakeWindow.top = fakeWindow;
  // The browser and its WebSocket share binary constructors. Use the same
  // realm as the fake socket for both inbound frames and the reply views.
  runInNewContext(script, {
    ArrayBuffer,
    DataView,
    Uint8Array,
    window: fakeWindow,
    location: { href: "views://mainview/index.html" },
    WebSocket: FakeWebSocket,
  });
  // Allow open + eager hello microtasks to run before Renderer.run calls window.sewed.hello().
  await new Promise((r) => {
    setTimeout(r, 10);
  });
  assert.equal(sentFrames.length, 1);
  assert.ok(sentFrames[0]?.includes('"t":"hello"'));
  const bridge = fakeWindow.sewed;
  assert.ok(bridge);
  const result = await bridge.hello();
  assert.equal(result.session, "eager-session");
  // Consumed the prefetched hello without sending a duplicate request.
  assert.equal(sentFrames.length, 1);

  const open = (id: string) => bridge.open(result.session, "slot", id);
  (await open("retired")).close();
  const persistent = await open("persistent");
  const wide = await open("wide");
  assert.equal(wide.binaryHeadroom, 9);
  const received: Array<unknown> = [];
  persistent.subscribe((value) => received.push(["persistent", value]), unexpectedPreloadClose);
  wide.subscribe((value) => received.push(["wide", value]), unexpectedPreloadClose);
  wide.send(Uint8Array.of(0x33));
  assert.deepEqual(received, [
    ["persistent", Uint8Array.of(0x22)],
    ["wide", Uint8Array.of(0x33)],
  ]);
});
