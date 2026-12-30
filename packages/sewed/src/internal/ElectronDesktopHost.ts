import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { assetUrl, electronRoots, isWithin, rendererOverride } from "./DesktopPaths.ts";
import { app, dialog, globalShortcut, shell } from "electron";
import type { OpenDialogOptions, SaveDialogOptions } from "electron";
import { Effect, Schema, Stream } from "effect";
import {
  info as appInfo,
  path as appPath,
  quit as appQuit,
  exit as appExit,
  terminate as appTerminate,
  menu as appMenu,
  dock as appDock,
  launches as appLaunches,
  activations as appActivations,
  decide as appDecide,
  windows as appWindows,
  window as appWindow,
  focusedWindow as appFocusedWindow,
  windowsCreated as appWindowsCreated,
  willQuit as appWillQuit,
} from "../App.ts";
import type { Bound } from "../Binding.ts";
import { make as browserWindowMake } from "../BrowserWindow.ts";
import type { Handle, Options } from "../BrowserWindow.ts";
import { MessageOptions, OpenOptions, SaveOptions, OpenResult, SaveResult } from "../Dialog.ts";
import type { FileFilter } from "../Dialog.ts";
import type {
  DesktopDriver,
  DownloadEvent,
  SessionHandle,
  TrayHandle,
  WindowHandle,
  WindowOptions,
} from "../DesktopHost.ts";
import { MainContext } from "../RuntimeContext.ts";
import {
  defaultSession as sessionDefaultSession,
  fromPartition as sessionFromPartition,
} from "../Session.ts";
import type { Handle as SessionHandle2 } from "../Session.ts";
import { SewedError } from "../SewedError.ts";
import { spawn as utilityHostSpawn } from "../UtilityHost.ts";
import {
  read as clipboardRead,
  write as clipboardWrite,
  formats as clipboardFormats,
  clear as clipboardClear,
} from "./Clipboard.ts";
import { makeElectronUpdater } from "./ElectronUpdater.ts";
import type { ElectronUpdaterLike } from "./ElectronUpdater.ts";
import { register as globalShortcutRegister } from "./GlobalShortcut.ts";
import {
  current as nativeThemeCurrent,
  state as nativeThemeState,
  setSource as nativeThemeSetSource,
} from "./NativeTheme.ts";
import { supported as notificationSupported, show as notificationShow } from "./Notification.ts";
import {
  primary as screenPrimary,
  displays,
  cursor as screenCursor,
  changes as screenChanges,
} from "./Screen.ts";
import { make as trayMake } from "./Tray.ts";
import type { Handle as TrayHandle2 } from "./Tray.ts";
import { isOpen } from "./Window.ts";

const decodeMessageOptions = Schema.decodeUnknownSync(MessageOptions);
const decodeOpenOptions = Schema.decodeUnknownSync(OpenOptions);
const decodeSaveOptions = Schema.decodeUnknownSync(SaveOptions);
const decodeOpenResult = Schema.decodeUnknownSync(OpenResult);
const decodeSaveResult = Schema.decodeUnknownSync(SaveResult);

const electronSessions = new WeakMap<SessionHandle, SessionHandle2>();
const desktopWindows = new WeakMap<Handle, WindowHandle>();

const wrapSession = (handle: SessionHandle2, partition: string): SessionHandle => {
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

const wrapWindow = (win: Handle): WindowHandle => {
  const cached = desktopWindows.get(win);
  if (cached !== undefined) {
    return cached;
  }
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
        ...(overlay.color === undefined ? null : { color: overlay.color }),
        ...(overlay.symbolColor === undefined ? null : { symbolColor: overlay.symbolColor }),
        ...(overlay.height === undefined ? null : { height: overlay.height }),
      }),
    setMenuBarVisibility: win.setMenuBarVisibility,
    current: win.current,
    state: win.state,
    closed: Effect.andThen(
      MainContext,
      Effect.sync(() => !isOpen(win)),
    ),
    awaitClosed: win.awaitClosed,
    decide: win.decide,
    webContents: {
      load: (entry, options) => {
        // The portable signature has already checked the bindings against the entry's slots.
        const bindings: ReadonlyArray<Bound> = options?.bindings ?? [];
        return win.webContents.load<string, ReadonlyArray<Bound>>(entry, { bindings });
      },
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
                        ...(details.savePath === "" ? null : { filename: details.savePath }),
                        ...(state.totalBytes > 0 ? { totalBytes: state.totalBytes } : null),
                      };
                    }
                    if (state.status === "active") {
                      return {
                        kind: "progress",
                        url,
                        receivedBytes: state.receivedBytes,
                        ...(state.totalBytes > 0 ? { totalBytes: state.totalBytes } : null),
                      };
                    }
                    if (state.outcome === "completed") {
                      return {
                        kind: "completed",
                        url,
                        ...(details.savePath === "" ? null : { path: details.savePath }),
                        ...(state.totalBytes > 0 ? { totalBytes: state.totalBytes } : null),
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

const wrapTray = (handle: TrayHandle2): TrayHandle => ({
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

const filters = (values: ReadonlyArray<FileFilter> | undefined) =>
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
      if (multiple) {
        properties.push("multiSelections");
      }
      if (given !== undefined) {
        properties.push(...given);
      }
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
                ? null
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

const mapWindowOptions = (options: WindowOptions = {}): Options => {
  const nativeSession =
    options.session === undefined ? undefined : electronSessions.get(options.session);
  return {
    ...(options.title === undefined ? null : { title: options.title }),
    ...(options.x === undefined ? null : { x: options.x }),
    ...(options.y === undefined ? null : { y: options.y }),
    ...(options.width === undefined ? null : { width: options.width }),
    ...(options.height === undefined ? null : { height: options.height }),
    ...(options.minWidth === undefined ? null : { minWidth: options.minWidth }),
    ...(options.minHeight === undefined ? null : { minHeight: options.minHeight }),
    ...(options.show === undefined ? null : { show: options.show }),
    ...(options.resizable === undefined ? null : { resizable: options.resizable }),
    ...(options.movable === undefined ? null : { movable: options.movable }),
    ...(options.minimizable === undefined ? null : { minimizable: options.minimizable }),
    ...(options.maximizable === undefined ? null : { maximizable: options.maximizable }),
    ...(options.closable === undefined ? null : { closable: options.closable }),
    ...(options.fullScreenable === undefined ? null : { fullScreenable: options.fullScreenable }),
    ...(options.alwaysOnTop === undefined ? null : { alwaysOnTop: options.alwaysOnTop }),
    ...(options.fullScreen === undefined ? null : { fullscreen: options.fullScreen }),
    ...(options.transparent === undefined ? null : { transparent: options.transparent }),
    ...(options.frame === undefined ? null : { frame: options.frame }),
    ...(options.backgroundColor === undefined
      ? null
      : { backgroundColor: options.backgroundColor }),
    ...(options.autoHideMenuBar === undefined
      ? null
      : { autoHideMenuBar: options.autoHideMenuBar }),
    ...(options.titleBarStyle === undefined ? null : { titleBarStyle: options.titleBarStyle }),
    ...(options.titleBarOverlay === undefined
      ? null
      : { titleBarOverlay: options.titleBarOverlay }),
    ...(options.trafficLightPosition === undefined
      ? null
      : { trafficLightPosition: options.trafficLightPosition }),
    ...(nativeSession === undefined ? null : { session: nativeSession }),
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
  if (configured !== undefined) {
    return configured;
  }
  const appRoot = app.getAppPath();
  const bases = electronRoots(appRoot, process.argv[1]);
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
      if (isWithin(appRoot, candidate) && existsSync(candidate)) {
        return new URL(pathToFileURL(candidate).href);
      }
    }
  }
  return new URL(
    pathToFileURL(
      resolve(
        appRoot,
        "dist",
        "renderer",
        name === "main" ? "index.html" : name.endsWith(".html") ? name : `${name}/index.html`,
      ),
    ).href,
  );
};

let cachedDriver: DesktopDriver | undefined;

/** Creates an Electron `DesktopDriver`, optionally with custom renderer/asset resolution. */
export const makeDriver = (options?: ElectronDriverOptions): DesktopDriver => ({
  host: "electron",
  app: {
    info: appInfo,
    path: appPath,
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
          try: () =>
            assetUrl(
              assetPath,
              options?.assetsDir === undefined
                ? electronRoots(app.getAppPath(), process.argv[1])
                : [resolve(options.assetsDir)],
            ),
          catch: (cause) =>
            cause instanceof SewedError
              ? cause
              : new SewedError({ code: "Protocol", message: "Could not resolve asset URL", cause }),
        }),
      ),
    quit: appQuit,
    exit: appExit,
    terminate: appTerminate,
    menu: appMenu,
    dock: {
      setBadge: appDock.setBadge,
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
      hide: appDock.hide,
      show: appDock.show,
      visible: appDock.visible,
      menu: appDock.menu,
    },
    launches: appLaunches,
    activations: appActivations,
    decide: appDecide,
    windows: appWindows,
    window: (id) =>
      Effect.map(appWindow(id), (found) =>
        found !== null && "webContents" in found ? wrapWindow(found) : null,
      ),
    focusedWindow: appFocusedWindow,
    windowsCreated: appWindowsCreated,
    willQuit: appWillQuit,
  },
  windows: {
    make: (windowOptions) =>
      Effect.map(browserWindowMake(mapWindowOptions(windowOptions)), wrapWindow),
  },
  dialog: standaloneDialog,
  tray: {
    make: (trayOptions) => Effect.map(trayMake(trayOptions), wrapTray),
  },
  screen: {
    primary: screenPrimary,
    all: displays,
    cursor: screenCursor,
    changes: screenChanges,
  },
  globalShortcut: {
    register: (accelerator) =>
      Effect.map(globalShortcutRegister(accelerator), (handle) => handle.presses),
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
    read: clipboardRead,
    write: clipboardWrite,
    formats: clipboardFormats,
    clear: clipboardClear,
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
    supported: notificationSupported,
    show: (notificationOptions) =>
      Stream.scoped(
        Stream.unwrap(Effect.map(notificationShow(notificationOptions), (handle) => handle.events)),
      ),
  },
  session: {
    defaultSession: Effect.map(sessionDefaultSession, (handle) =>
      wrapSession(handle, "persist:default"),
    ),
    fromPartition: (partition) =>
      Effect.map(sessionFromPartition(partition), (handle) =>
        wrapSession(
          handle,
          partition.kind === "persistent" ? `persist:${partition.name}` : partition.name,
        ),
      ),
  },
  nativeTheme: {
    current: nativeThemeCurrent,
    state: nativeThemeState,
    setSource: nativeThemeSetSource,
  },
  updater: {
    make: (updaterOptions) => makeElectronUpdater(updaterOptions, options?.electronUpdater),
  },
  utility: {
    spawn: utilityHostSpawn,
  },
});

/** Electron implementation of `DesktopDriver`. Lazily created once after ESM initialization so `App.ts` avoids circular TDZ; zero per-call indirection on acquired handles. */
export const getDriver = (): DesktopDriver => {
  if (cachedDriver !== undefined) {
    return cachedDriver;
  }
  cachedDriver = makeDriver();
  return cachedDriver;
};
