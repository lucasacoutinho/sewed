import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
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
import * as Electrobun from "../src/index.ts";
import { electrobunAliases } from "../src/vite.ts";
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
  let quitCalls: number[] = [];
  const shortcuts = new Map<string, () => void>();
  const openedExternal: string[] = [];
  const openedPaths: string[] = [];
  const revealedPaths: string[] = [];
  const trashedPaths: string[] = [];
  const shownNotifications: Array<{ readonly id: string; readonly title: string }> = [];
  const notificationClickHandlers = new Set<(info: { readonly id?: string }) => void>();
  let lastAppMenu: ElectrobunMenuItemConfig[] = [];
  let lastContextMenu: ElectrobunMenuItemConfig[] = [];
  const windows: Array<{
    readonly win: ElectrobunBrowserWindow;
    readonly view: ElectrobunBrowserView;
    readonly options: ElectrobunWindowOptions | undefined;
    readonly emitWindow: (name: string, event: Record<string, unknown>) => void;
    readonly emitView: (name: string, detail: string) => void;
  }> = [];
  const cookieStores = new Map<string, ElectrobunCookie[]>();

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
    private rules: string[] = [];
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
      if (this.closed) return;
      this.closed = true;
      emitter.emit(`close-${this.id}`, { name: "close", data: { id: this.id } });
    }
    requestClose() {
      const event: { name: string; data: { id: number }; response?: { allow: boolean } } = {
        name: "will-close",
        data: { id: this.id },
      };
      emitter.emit(`will-close-${this.id}`, event);
      if (event.response?.allow === false) return;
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

  class FakeTray implements ElectrobunTray {
    readonly id = nextTrayId++;
    visible = true;
    title = "";
    image = "";
    menu: ElectrobunMenuItemConfig[] = [];
    constructor(opts?: { readonly title?: string; readonly image?: string }) {
      this.title = opts?.title ?? "";
      this.image = opts?.image ?? "";
    }
    setTitle(title: string) {
      this.title = title;
    }
    setImage(img: string) {
      this.image = img;
    }
    setMenu(menu: ElectrobunMenuItemConfig[]) {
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
            if (filter?.name !== undefined && cookie.name !== filter.name) return false;
            if (filter?.domain !== undefined && cookie.domain !== filter.domain) return false;
            return true;
          });
        },
        set(cookie: ElectrobunCookie) {
          const idx = store.findIndex(
            (entry) => entry.name === cookie.name && entry.domain === cookie.domain,
          );
          if (idx >= 0) store[idx] = cookie;
          else store.push(cookie);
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
      clearStorageData(types?: readonly string[] | "all") {
        if (types === "all" || types === undefined || types.includes("cookies")) store.length = 0;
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
        if (shortcuts.has(accelerator)) return false;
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
        const list: string[] = [];
        if (clipboardText !== null) list.push("text");
        if (clipboardImage !== null) list.push("image");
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
      for (const cb of notificationClickHandlers) cb({ id });
    },
    getLastAppMenu: () => lastAppMenu,
    getLastContextMenu: () => lastContextMenu,
    getDock: () => ({ visible: dockVisible, badge: dockBadge, progress: dockProgress }),
    getQuitCalls: () => quitCalls,
  };
};

test("Electrobun host passes full desktop conformance (windows, close veto, menus, dialogs, clipboard, shell, session, tray, shortcuts)", async () => {
  const fake = createFakeElectrobun();

  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const created = yield* Electrobun.makeDriver(fake.runtime, {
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
          if (img?.kind === "image") assert.deepEqual([...img.png], [...samplePng]);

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

test("Electrobun loopback WebSocket bridge executes real JSON, binary MessagePack, streaming RPC, security checks, and navigation teardown", async () => {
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
        const created = yield* Electrobun.makeDriver(fake.runtime);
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
          const badBridge = Electrobun.createWebSocketBridge({
            port,
            token: "0".repeat(64),
            pageUrl: () => viewEntry.url.href,
          });
          yield* Effect.promise(() => assert.rejects(() => badBridge.hello()));
          badBridge.closeSocket();

          // Verify wrong bound URL fails Protocol handshake.
          const wrongUrlBridge = Electrobun.createWebSocketBridge({
            port,
            token,
            pageUrl: () => "https://attacker.invalid/index.html",
          });
          yield* Effect.promise(() =>
            assert.rejects(() => wrongUrlBridge.hello(), /Unbound renderer document/),
          );
          wrongUrlBridge.closeSocket();

          // Verify real Renderer.run over the authenticated binary+text loopback WebSocket!
          const wsBridge = Electrobun.createWebSocketBridge({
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
              if (name === "pagehide") Deferred.doneUnsafe(pagehideRegistered, Effect.void);
            },
            removeEventListener(name: string, fn: () => void) {
              listeners.get(name)?.delete(fn);
            },
          };

          try {
            const done = yield* Deferred.make<{
              readonly echoed: string;
              readonly streamed: readonly number[];
              readonly reversed: readonly number[];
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
            for (const fn of listeners.get("pagehide") ?? []) fn();
            yield* Fiber.await(fiber);
          } finally {
            wsBridge.closeSocket();
            if (previousWindow === undefined) delete (globalThis as { window?: unknown }).window;
            else (globalThis as { window?: unknown }).window = previousWindow;
          }
        }).pipe(Effect.provide(hostLayer));
      }),
    ),
  );
});

test("Electrobun subprocess Utility.spawn runs real out-of-process RPC and cleans up on scope close", async () => {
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
        const created = yield* Electrobun.makeDriver(fake.runtime);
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

test("Electrobun portable Worker.spawn runs real worker-thread RPC on Node and Bun", async () => {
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

test("electrobunAliases maps .hutch/devkit exports and rejects path traversal", () => {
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
