import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isSafeRelativePath, isWithin, rendererOverride } from "./DesktopPaths.ts";
import { app, dialog, globalShortcut, shell } from "electron";
import type { OpenDialogOptions, SaveDialogOptions } from "electron";
import { Effect, Schema, Stream } from "effect";
import * as App from "../App.ts";
import * as BrowserWindow from "../BrowserWindow.ts";
import * as Dialog from "../Dialog.ts";
import type {
  DesktopDriver,
  DownloadEvent,
  SessionHandle,
  TrayHandle,
  WindowHandle,
  WindowOptions,
} from "../DesktopHost.ts";
import { MainContext } from "../RuntimeContext.ts";
import * as Session from "../Session.ts";
import { SewedError } from "../SewedError.ts";
import * as UtilityHost from "../UtilityHost.ts";
import * as Clipboard from "./Clipboard.ts";
import { makeElectronUpdater, type ElectronUpdaterLike } from "./ElectronUpdater.ts";
import * as GlobalShortcut from "./GlobalShortcut.ts";
import * as NativeTheme from "./NativeTheme.ts";
import * as Notification from "./Notification.ts";
import * as Screen from "./Screen.ts";
import * as Tray from "./Tray.ts";
import * as Window from "./Window.ts";

const decodeMessageOptions = Schema.decodeUnknownSync(Dialog.MessageOptions);
const decodeOpenOptions = Schema.decodeUnknownSync(Dialog.OpenOptions);
const decodeSaveOptions = Schema.decodeUnknownSync(Dialog.SaveOptions);
const decodeOpenResult = Schema.decodeUnknownSync(Dialog.OpenResult);
const decodeSaveResult = Schema.decodeUnknownSync(Dialog.SaveResult);

const electronSessions = new WeakMap<SessionHandle, Session.Handle>();
const desktopWindows = new WeakMap<BrowserWindow.Handle, WindowHandle>();

const wrapSession = (handle: Session.Handle, partition: string): SessionHandle => {
  const wrapped: SessionHandle = {
    partition,
    cookies: {
      get: (filter) => handle.cookies.get(filter),
      set: (details) => handle.cookies.set(details),
      remove: (url, name) => handle.cookies.remove(url, name),
      flush: handle.cookies.flush,
      changes: handle.cookies.changes,
    },
    clearStorage: handle.clearStorage,
    clearData: handle.clearData,
  };
  electronSessions.set(wrapped, handle);
  return wrapped;
};

const wrapWindow = (win: BrowserWindow.Handle): WindowHandle => {
  const cached = desktopWindows.get(win);
  if (cached !== undefined) return cached;
  const wrapped: WindowHandle = {
    id: win.id,
    show: win.show,
    showInactive: win.showInactive,
    hide: win.hide,
    focus: win.focus,
    minimize: win.minimize,
    maximize: win.maximize,
    restore: win.restore,
    close: win.close,
    destroy: Effect.andThen(MainContext, win.close),
    setBounds: win.setBounds,
    setFullScreen: win.setFullScreen,
    setSimpleFullScreen: win.setSimpleFullScreen,
    setTitle: win.setTitle,
    setAlwaysOnTop: win.setAlwaysOnTop,
    setOpacity: win.setOpacity,
    setProgress: win.setProgress,
    flash: win.flash,
    center: win.center,
    setBackgroundColor: win.setBackgroundColor,
    setTitleBarOverlay: (overlay) =>
      win.setTitleBarOverlay({
        ...(overlay.color === undefined ? {} : { color: overlay.color }),
        ...(overlay.symbolColor === undefined ? {} : { symbolColor: overlay.symbolColor }),
        ...(overlay.height === undefined ? {} : { height: overlay.height }),
      }),
    setMenuBarVisibility: win.setMenuBarVisibility,
    current: win.current,
    state: win.state,
    closed: Effect.andThen(
      MainContext,
      Effect.sync(() => !Window.isOpen(win)),
    ),
    awaitClosed: win.awaitClosed,
    decide: win.decide,
    webContents: {
      load: (entry, options) =>
        win.webContents.load(entry as never, {
          bindings: (options?.bindings ?? []) as never,
        }),
      reload: win.webContents.reload,
      url: Effect.map(win.webContents.current, (snapshot) =>
        "url" in snapshot.state
          ? snapshot.state.url
          : (snapshot.history.entries[snapshot.history.index]?.url ?? ""),
      ),
      capture: (options) => win.webContents.capture(options),
      downloads: win.webContents.downloads.pipe(
        Stream.flatMap(
          (download) =>
            Stream.unwrap(
              Effect.map(download.details, (details) => {
                const url = details.initiatorOrigin || details.savePath;
                return download.progress.pipe(
                  Stream.map((state): DownloadEvent => {
                    if (state.status === "pending") {
                      return {
                        kind: "started",
                        url,
                        ...(details.savePath === "" ? {} : { filename: details.savePath }),
                        ...(state.totalBytes > 0 ? { totalBytes: state.totalBytes } : {}),
                      };
                    }
                    if (state.status === "active") {
                      return {
                        kind: "progress",
                        url,
                        receivedBytes: state.receivedBytes,
                        ...(state.totalBytes > 0 ? { totalBytes: state.totalBytes } : {}),
                      };
                    }
                    if (state.outcome === "completed") {
                      return {
                        kind: "completed",
                        url,
                        ...(details.savePath === "" ? {} : { path: details.savePath }),
                        ...(state.totalBytes > 0 ? { totalBytes: state.totalBytes } : {}),
                      };
                    }
                    return {
                      kind: "failed",
                      url,
                      error: state.outcome,
                    };
                  }),
                );
              }),
            ),
          { concurrency: "unbounded" },
        ),
      ),
      setNavigationRules: () =>
        Effect.andThen(
          MainContext,
          Effect.fail(
            new SewedError({
              code: "Native",
              message:
                "Use webContents.decide(Decidables.WebContents.Navigation, ...) for navigation rules on Electron",
            }),
          ),
        ),
      decide: win.webContents.decide,
      zoom: win.webContents.zoom,
      setZoom: win.webContents.setZoom,
      audio: win.webContents.audio,
      setAudioMuted: win.webContents.setAudioMuted,
      history: win.webContents.history,
      back: win.webContents.back,
      forward: win.webContents.forward,
      find: win.webContents.find,
      findNext: win.webContents.findNext,
      stopFind: win.webContents.stopFind,
      openDevTools: win.webContents.openDevTools(),
      closeDevTools: win.webContents.closeDevTools,
    },
    dialog: {
      open: win.dialog.open,
      save: (options) => win.dialog.save(options ?? {}),
      message: win.dialog.message,
    },
    menu: {
      popup: win.menu.popup,
    },
  };
  desktopWindows.set(win, wrapped);
  return wrapped;
};

const wrapTray = (handle: Tray.Handle): TrayHandle => ({
  setTooltip: handle.setToolTip,
  setTitle: () =>
    Effect.andThen(
      MainContext,
      Effect.fail(
        new SewedError({
          code: "Native",
          message: "Electron Tray does not expose a cross-platform setTitle on this handle",
        }),
      ),
    ),
  setImage: (icon) => handle.setImage(icon),
  setMenu: (menu) =>
    menu === null
      ? Effect.andThen(
          MainContext,
          Effect.fail(
            new SewedError({
              code: "Protocol",
              message: "Electron tray menus must be replaced with a non-empty menu",
            }),
          ),
        )
      : handle.setMenu(menu),
  setVisible: () =>
    Effect.andThen(
      MainContext,
      Effect.fail(
        new SewedError({
          code: "Native",
          message: "Electron tray visibility is controlled by its acquiring scope",
        }),
      ),
    ),
  bounds: Effect.andThen(
    MainContext,
    Effect.fail(
      new SewedError({
        code: "Native",
        message: "Tray bounds are not exposed by the Electron driver",
      }),
    ),
  ),
  events: handle.events,
});

const filters = (values: readonly Dialog.FileFilter[] | undefined) =>
  values?.map((value) => ({ name: value.name, extensions: [...value.extensions] })) ?? [];

const standaloneDialog: DesktopDriver["dialog"] = {
  open: (options) =>
    Effect.gen(function* () {
      yield* MainContext;
      const settings = yield* Effect.try({
        try: () => decodeOpenOptions(options),
        catch: (cause) =>
          new SewedError({ code: "Protocol", message: "Invalid open dialog options", cause }),
      });
      const { mode, multiple, properties: given, ...rest } = settings;
      const properties: OpenDialogOptions["properties"] = [
        mode === "file" ? "openFile" : "openDirectory",
      ];
      if (multiple) properties.push("multiSelections");
      if (given !== undefined) properties.push(...given);
      return yield* Effect.tryPromise({
        try: () =>
          dialog
            .showOpenDialog({
              ...rest,
              filters: filters(settings.mode === "file" ? settings.filters : undefined),
              properties,
            })
            .then((result) =>
              decodeOpenResult(
                result.canceled
                  ? { kind: "canceled" }
                  : { kind: "selected", paths: result.filePaths },
              ),
            ),
        catch: (cause) =>
          cause instanceof SewedError
            ? cause
            : new SewedError({ code: "Native", message: "Could not show open dialog", cause }),
      });
    }),
  save: (options = {}) =>
    Effect.gen(function* () {
      yield* MainContext;
      const settings = yield* Effect.try({
        try: () => decodeSaveOptions(options),
        catch: (cause) =>
          new SewedError({ code: "Protocol", message: "Invalid save dialog options", cause }),
      });
      const properties: NonNullable<SaveDialogOptions["properties"]> = [
        ...new Set<NonNullable<SaveDialogOptions["properties"]>[number]>([
          "showOverwriteConfirmation",
          ...(settings.properties ?? []),
        ]),
      ];
      return yield* Effect.tryPromise({
        try: () =>
          dialog
            .showSaveDialog({ ...settings, filters: filters(settings.filters), properties })
            .then((result) =>
              decodeSaveResult(
                result.canceled
                  ? { kind: "canceled" }
                  : { kind: "selected", path: result.filePath },
              ),
            ),
        catch: (cause) =>
          cause instanceof SewedError
            ? cause
            : new SewedError({ code: "Native", message: "Could not show save dialog", cause }),
      });
    }),
  message: (options) =>
    Effect.gen(function* () {
      yield* MainContext;
      const settings = yield* Effect.try({
        try: () => decodeMessageOptions(options),
        catch: (cause) =>
          new SewedError({ code: "Protocol", message: "Invalid message dialog options", cause }),
      });
      const { buttons, checkbox, ...rest } = settings;
      return yield* Effect.tryPromise({
        try: () =>
          dialog
            .showMessageBox({
              ...rest,
              buttons: [...buttons],
              ...(checkbox === undefined
                ? {}
                : { checkboxLabel: checkbox.label, checkboxChecked: checkbox.checked ?? false }),
            })
            .then((result) => ({
              response: result.response,
              checkboxChecked: result.checkboxChecked,
            })),
        catch: (cause) =>
          cause instanceof SewedError
            ? cause
            : new SewedError({ code: "Native", message: "Could not show message dialog", cause }),
      });
    }),
};

const nativeShellError = (cause: unknown) =>
  cause instanceof SewedError
    ? cause
    : new SewedError({ code: "Native", message: "Shell operation failed", cause });

const mapWindowOptions = (options: WindowOptions = {}): BrowserWindow.Options => {
  const nativeSession =
    options.session === undefined ? undefined : electronSessions.get(options.session);
  return {
    ...(options.title === undefined ? {} : { title: options.title }),
    ...(options.x === undefined ? {} : { x: options.x }),
    ...(options.y === undefined ? {} : { y: options.y }),
    ...(options.width === undefined ? {} : { width: options.width }),
    ...(options.height === undefined ? {} : { height: options.height }),
    ...(options.minWidth === undefined ? {} : { minWidth: options.minWidth }),
    ...(options.minHeight === undefined ? {} : { minHeight: options.minHeight }),
    ...(options.show === undefined ? {} : { show: options.show }),
    ...(options.resizable === undefined ? {} : { resizable: options.resizable }),
    ...(options.movable === undefined ? {} : { movable: options.movable }),
    ...(options.minimizable === undefined ? {} : { minimizable: options.minimizable }),
    ...(options.maximizable === undefined ? {} : { maximizable: options.maximizable }),
    ...(options.closable === undefined ? {} : { closable: options.closable }),
    ...(options.fullScreenable === undefined ? {} : { fullScreenable: options.fullScreenable }),
    ...(options.alwaysOnTop === undefined ? {} : { alwaysOnTop: options.alwaysOnTop }),
    ...(options.fullScreen === undefined ? {} : { fullscreen: options.fullScreen }),
    ...(options.transparent === undefined ? {} : { transparent: options.transparent }),
    ...(options.frame === undefined ? {} : { frame: options.frame }),
    ...(options.backgroundColor === undefined ? {} : { backgroundColor: options.backgroundColor }),
    ...(options.autoHideMenuBar === undefined ? {} : { autoHideMenuBar: options.autoHideMenuBar }),
    ...(options.titleBarStyle === undefined ? {} : { titleBarStyle: options.titleBarStyle }),
    ...(options.titleBarOverlay === undefined ? {} : { titleBarOverlay: options.titleBarOverlay }),
    ...(options.trafficLightPosition === undefined
      ? {}
      : { trafficLightPosition: options.trafficLightPosition }),
    ...(nativeSession === undefined ? {} : { session: nativeSession }),
  };
};

export interface ElectronDriverOptions {
  readonly renderers?: Readonly<Record<string, URL | string>>;
  readonly assetsDir?: string;
  readonly electronUpdater?: () =>
    | Promise<ElectronUpdaterLike | undefined>
    | ElectronUpdaterLike
    | undefined;
}

const resolveElectronRendererUrl = (
  name: string,
  overrides?: Readonly<Record<string, URL | string>>,
): URL => {
  const configured = rendererOverride(name, overrides);
  if (configured !== undefined) return configured;
  const mainScriptDir =
    typeof process.argv[1] === "string" && process.argv[1].length > 0
      ? dirname(resolve(process.argv[1]))
      : undefined;
  const bases = [mainScriptDir, app.getAppPath(), process.cwd()].filter(
    (dir): dir is string => dir !== undefined && dir.length > 0,
  );
  const relCandidates =
    name === "main"
      ? ["../renderer/index.html", "renderer/index.html", "dist/renderer/index.html", "index.html"]
      : name.endsWith(".html")
        ? [`../renderer/${name}`, `renderer/${name}`, `dist/renderer/${name}`]
        : [
            `../renderer/${name}/index.html`,
            `../renderer/${name}.html`,
            `renderer/${name}/index.html`,
            `dist/renderer/${name}/index.html`,
          ];
  for (const base of bases) {
    for (const rel of relCandidates) {
      const candidate = resolve(base, rel);
      if (existsSync(candidate)) return new URL(pathToFileURL(candidate).href);
    }
  }
  const fallbackBase = mainScriptDir ?? app.getAppPath();
  return new URL(pathToFileURL(resolve(fallbackBase, relCandidates[0]!)).href);
};

const resolveElectronAssetUrl = (assetPath: string, assetsDir?: string): URL => {
  if (!isSafeRelativePath(assetPath)) {
    throw new SewedError({ code: "Protocol", message: `Invalid asset path: ${assetPath}` });
  }
  const mainScriptDir =
    typeof process.argv[1] === "string" && process.argv[1].length > 0
      ? dirname(resolve(process.argv[1]))
      : undefined;
  const bases = [
    assetsDir !== undefined ? resolve(assetsDir) : undefined,
    mainScriptDir,
    mainScriptDir !== undefined ? dirname(mainScriptDir) : undefined,
    app.getAppPath(),
    process.cwd(),
  ].filter((dir): dir is string => dir !== undefined && dir.length > 0);
  const hasExt = /\.[a-z0-9]+$/i.test(assetPath);
  const candidates = hasExt
    ? [assetPath]
    : [assetPath, `${assetPath}.mjs`, `${assetPath}.js`, `${assetPath}.cjs`];
  for (const base of bases) {
    for (const rel of candidates) {
      const target = resolve(base, rel);
      if (isWithin(base, target) && existsSync(target)) return new URL(pathToFileURL(target).href);
    }
  }
  const fallbackBase = bases[0] ?? process.cwd();
  return new URL(
    pathToFileURL(resolve(fallbackBase, hasExt ? assetPath : `${assetPath}.mjs`)).href,
  );
};

let cachedDriver: DesktopDriver | undefined;

/** Creates an Electron `DesktopDriver`, optionally with custom renderer/asset resolution. */
export const makeDriver = (options?: ElectronDriverOptions): DesktopDriver => ({
  host: "electron",
  app: {
    info: App.info,
    path: App.path,
    rendererUrl: (name = "main") =>
      Effect.andThen(
        MainContext,
        Effect.try({
          try: () => resolveElectronRendererUrl(name, options?.renderers),
          catch: (cause) =>
            cause instanceof SewedError
              ? cause
              : new SewedError({
                  code: "Protocol",
                  message: "Could not resolve renderer URL",
                  cause,
                }),
        }),
      ),
    assetUrl: (assetPath) =>
      Effect.andThen(
        MainContext,
        Effect.try({
          try: () => resolveElectronAssetUrl(assetPath, options?.assetsDir),
          catch: (cause) =>
            cause instanceof SewedError
              ? cause
              : new SewedError({ code: "Protocol", message: "Could not resolve asset URL", cause }),
        }),
      ),
    quit: App.quit,
    exit: App.exit,
    terminate: App.terminate,
    menu: App.menu,
    dock: {
      setBadge: App.dock.setBadge,
      setProgress: () =>
        Effect.andThen(
          MainContext,
          Effect.fail(
            new SewedError({
              code: "Native",
              message: "Use window.setProgress on Electron for dock/taskbar progress",
            }),
          ),
        ),
      hide: App.dock.hide,
      show: App.dock.show,
      visible: App.dock.visible,
      menu: App.dock.menu,
    },
    launches: App.launches,
    activations: App.activations,
    decide: App.decide,
    windows: App.windows,
    window: (id) =>
      Effect.map(App.window(id), (found) =>
        found !== null && "webContents" in found ? wrapWindow(found) : null,
      ),
    focusedWindow: App.focusedWindow,
    windowsCreated: App.windowsCreated,
    willQuit: App.willQuit,
  },
  windows: {
    make: (windowOptions) =>
      Effect.map(BrowserWindow.make(mapWindowOptions(windowOptions)), wrapWindow),
  },
  dialog: standaloneDialog,
  tray: {
    make: (trayOptions) => Effect.map(Tray.make(trayOptions), wrapTray),
  },
  screen: {
    primary: Screen.primary,
    all: Screen.displays,
    cursor: Screen.cursor,
    changes: Screen.changes,
  },
  globalShortcut: {
    register: (accelerator) =>
      Effect.map(GlobalShortcut.register(accelerator), (handle) => handle.presses),
    isRegistered: (accelerator) =>
      Effect.andThen(
        MainContext,
        Effect.try({
          try: () => globalShortcut.isRegistered(accelerator),
          catch: (cause) =>
            new SewedError({ code: "Native", message: "Could not check global shortcut", cause }),
        }),
      ),
  },
  clipboard: {
    read: Clipboard.read,
    write: Clipboard.write,
    formats: Clipboard.formats,
    clear: Clipboard.clear,
  },
  shell: {
    openExternal: (href) =>
      Effect.andThen(
        MainContext,
        Effect.tryPromise({ try: () => shell.openExternal(href), catch: nativeShellError }),
      ),
    openPath: (target) =>
      Effect.andThen(
        MainContext,
        Effect.tryPromise({
          try: async () => {
            const message = await shell.openPath(target);
            return { opened: message === "", message };
          },
          catch: nativeShellError,
        }),
      ),
    showItemInFolder: (target) =>
      Effect.andThen(
        MainContext,
        Effect.try({
          try: () => {
            shell.showItemInFolder(target);
          },
          catch: nativeShellError,
        }),
      ),
    trashItem: (target) =>
      Effect.andThen(
        MainContext,
        Effect.tryPromise({ try: () => shell.trashItem(target), catch: nativeShellError }),
      ),
    beep: Effect.andThen(
      MainContext,
      Effect.try({
        try: () => {
          shell.beep();
        },
        catch: nativeShellError,
      }),
    ),
  },
  notification: {
    supported: Notification.supported,
    show: (notificationOptions) =>
      Stream.scoped(
        Stream.unwrap(
          Effect.map(Notification.show(notificationOptions), (handle) => handle.events),
        ),
      ),
  },
  session: {
    defaultSession: Effect.map(Session.defaultSession, (handle) =>
      wrapSession(handle, "persist:default"),
    ),
    fromPartition: (partition) =>
      Effect.map(Session.fromPartition(partition), (handle) =>
        wrapSession(
          handle,
          partition.kind === "persistent" ? `persist:${partition.name}` : partition.name,
        ),
      ),
  },
  nativeTheme: {
    current: NativeTheme.current,
    state: NativeTheme.state,
    setSource: NativeTheme.setSource,
  },
  updater: {
    make: (updaterOptions) => makeElectronUpdater(updaterOptions, options?.electronUpdater),
  },
  utility: {
    spawn: UtilityHost.spawn,
  },
});

/** Electron implementation of `DesktopDriver`. Lazily created once after ESM initialization so `App.ts` avoids circular TDZ; zero per-call indirection on acquired handles. */
export const getDriver = (): DesktopDriver => {
  if (cachedDriver !== undefined) return cachedDriver;
  cachedDriver = makeDriver();
  return cachedDriver;
};
