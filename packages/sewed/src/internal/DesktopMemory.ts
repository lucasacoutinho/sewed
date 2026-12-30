import { resolve } from "node:path";
import { Deferred, Effect, Layer, Schema, Scope, Stream, SubscriptionRef } from "effect";
import { PathName, ExitCode } from "../Application.ts";
import type { WindowEntry } from "../Application.ts";
import type { Format, Content } from "../Clipboard.ts";
import type { Cookie, Change } from "../Cookie.ts";
import { App, Window } from "../Decidables.ts";
import { OpenOptions, SaveOptions, MessageOptions } from "../Dialog.ts";
import type { OpenResult, SaveResult, MessageResult } from "../Dialog.ts";
import { DesktopHost } from "../DesktopHost.ts";
import type {
  DesktopDriver,
  DownloadEvent,
  MenuHandle,
  SessionHandle,
  TrayHandle,
  WindowHandle,
  WindowOptions,
} from "../DesktopHost.ts";
import { make as desktopBridgeMake } from "../DesktopBridge.ts";
import type { SessionBridge } from "../DesktopBridge.ts";
import type { Accelerator } from "../GlobalShortcut.ts";
import { generateInstanceId } from "../InstanceId.ts";
import type { Selection } from "../Menu.ts";
import type { State } from "../NativeTheme.ts";
import type { Options, Event } from "../Notification.ts";
import { MainContext, mainIdentity } from "../RuntimeContext.ts";
import type { Display } from "../Screen.ts";
import { partitionKey } from "../SessionPartition.ts";
import { SewedError } from "../SewedError.ts";
import type { OpenResult as ShellOpenResult } from "../Shell.ts";
import type { Event as TrayEvent } from "../Tray.ts";
import type { State as WindowControlsState } from "../WindowControls.ts";
import { make as appRuntimeMake } from "./AppRuntime.ts";
import { validate } from "./BindingContract.ts";
import { make as closeGateMake } from "./CloseGate.ts";
import { decide as registryDecide, make as registryMake } from "./DecisionRegistry.ts";
import { assetUrl, rendererOverride } from "./DesktopPaths.ts";
import { make as observersMake } from "./Observers.ts";
import { makeUpdaterHandle, validateUpdaterFeed } from "./UpdaterRuntime.ts";
import type { UpdaterBackendEvent } from "./UpdaterRuntime.ts";

const decodeOpenOptions = Schema.decodeUnknownSync(OpenOptions);
const decodeSaveOptions = Schema.decodeUnknownSync(SaveOptions);
const decodeMessageOptions = Schema.decodeUnknownSync(MessageOptions);
const decodePathName = Schema.decodeUnknownSync(PathName);
const decodeExitCode = Schema.decodeUnknownSync(ExitCode);

export interface MemoryDesktopOptions {
  readonly appName?: string;
  readonly appVersion?: string;
  readonly paths?: Partial<Record<PathName, string>>;
  readonly renderers?: Readonly<Record<string, URL | string>>;
  readonly assetsDir?: string;
  readonly openDialogResult?: OpenResult;
  readonly saveDialogResult?: SaveResult;
  readonly messageDialogResult?: MessageResult;
  readonly display?: Display;
  readonly darkColors?: boolean;
  readonly updaterSupported?: boolean;
  readonly updaterUnsupportedReason?: string;
}

const minimalPng = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

const defaultDisplay: Display = {
  id: 1,
  label: "Memory Display",
  bounds: { x: 0, y: 0, width: 1920, height: 1080 },
  workArea: { x: 0, y: 0, width: 1920, height: 1040 },
  scaleFactor: 1,
  rotation: 0,
  internal: true,
};

const menuClosedError = () => new SewedError({ code: "Closed", message: "Menu owner is closed" });

const makeMenuHandle = <O extends { readonly items: ReadonlyArray<unknown> }>(
  initial: O,
  onRelease: () => void,
): Effect.Effect<MenuHandle<O>, SewedError, Scope.Scope> =>
  Effect.gen(function* () {
    let currentOptions: O | undefined = initial;
    const selections = observersMake<Selection>("Memory menu selections");
    const visibility = observersMake<"will-show" | "will-close">("Memory menu visibility");
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        currentOptions = undefined;
        selections.finish();
        visibility.finish();
        onRelease();
      }),
    );
    return {
      replace: (next) =>
        Effect.suspend(() => {
          if (currentOptions === undefined) {
            return Effect.fail(menuClosedError());
          }
          currentOptions = next;
          return Effect.void;
        }),
      selections: selections.stream,
      item: (id) =>
        Effect.suspend(() => {
          if (currentOptions === undefined) {
            return Effect.fail(menuClosedError());
          }
          return Effect.fail(
            new SewedError({
              code: "Protocol",
              message: `Menu item ${id} not found in memory menu (${currentOptions.items.length} roots)`,
            }),
          );
        }),
      update: () =>
        Effect.suspend(() =>
          currentOptions === undefined ? Effect.fail(menuClosedError()) : Effect.void,
        ),
      visibility: visibility.stream,
    };
  });

/**
 * Complete in-memory `DesktopDriver` for testing portable `@sewed/core/desktop` programs in Node
 * or Bun without starting Electron or Electrobun.
 */
export const makeDesktop = (options: MemoryDesktopOptions = {}) => {
  const quitDeferred = Deferred.makeUnsafe<number | undefined>();
  const appOwner = appRuntimeMake((code) =>
    Deferred.doneUnsafe(quitDeferred, Effect.succeed(code)),
  );
  const willQuitObservers = observersMake<void>("Memory will-quit");
  const activationObservers = observersMake<{ readonly hasVisibleWindows: boolean }>(
    "Memory activations",
  );
  const createdObservers = observersMake<WindowEntry>("Memory windows created");
  const liveWindows = new Map<string, WindowHandle>();
  const windowNativeIds = new Map<string, number>();
  let nextNativeId = 1;
  const windowStates = new Map<string, WindowControlsState>();
  const windowBridges = new Map<string, SessionBridge>();
  const shortcuts = new Map<string, ReturnType<typeof observersMake<void>>>();
  const clipboardStore = new Map<Format, Content>();
  const sessions = new Map<string, SessionHandle>();
  let themeState: State = {
    source: "system",
    shouldUseDarkColors: options.darkColors ?? true,
    shouldUseHighContrastColors: false,
    shouldUseInvertedColorScheme: false,
    inForcedColorsMode: false,
    prefersReducedTransparency: false,
  };
  const themeRef = Effect.runSync(SubscriptionRef.make(themeState));
  const setNativeThemeState = (patch: Partial<State>) => {
    themeState = { ...themeState, ...patch };
    Effect.runSync(SubscriptionRef.set(themeRef, themeState));
  };

  let updaterSupported = options.updaterSupported ?? true;
  let updaterUnsupportedReason = options.updaterUnsupportedReason;
  let nextUpdaterCheck:
    | {
        readonly available: boolean;
        readonly version?: string;
        readonly releaseNotes?: string;
        readonly error?: string;
      }
    | undefined;
  let nextUpdaterDownload:
    | { readonly percentSteps?: ReadonlyArray<number>; readonly error?: string }
    | undefined;
  let updaterCheckCalls = 0;
  let updaterDownloadCalls = 0;
  let updaterInstallCalls = 0;
  const updaterEmitters = new Set<(event: UpdaterBackendEvent) => void>();
  const shellCalls: Array<
    | { readonly kind: "openExternal"; readonly url: string }
    | { readonly kind: "openPath"; readonly path: string }
    | { readonly kind: "showItemInFolder"; readonly path: string }
    | { readonly kind: "trashItem"; readonly path: string }
    | { readonly kind: "beep" }
  > = [];
  const notifications: Array<Options> = [];
  let focusedId: string | undefined;
  let dockBadge = "";
  let dockProgress: number | null = null;
  let dockVisible = true;
  let appMenuInstalled = false;

  const makeSession = (key: string): SessionHandle => {
    const existing = sessions.get(key);
    if (existing !== undefined) {
      return existing;
    }
    const cookies: Array<Cookie> = [];
    const changes = observersMake<Change>("Memory cookies");
    const handle: SessionHandle = {
      partition: key,
      cookies: {
        get: (filter) =>
          Effect.andThen(
            MainContext,
            Effect.sync(() =>
              cookies.filter((cookie) => {
                if (filter.name !== undefined && cookie.name !== filter.name) {
                  return false;
                }
                if (filter.domain !== undefined && cookie.domain !== filter.domain) {
                  return false;
                }
                if (filter.path !== undefined && cookie.path !== filter.path) {
                  return false;
                }
                if (filter.secure !== undefined && cookie.secure !== filter.secure) {
                  return false;
                }
                return true;
              }),
            ),
          ),
        set: (details) =>
          Effect.andThen(
            MainContext,
            Effect.sync(() => {
              const parsed = URL.parse(details.url);
              const domain = details.domain ?? parsed?.hostname ?? "";
              const index = cookies.findIndex(
                (entry) => entry.name === details.name && entry.domain === domain,
              );
              const next: Cookie = {
                name: details.name,
                value: details.value ?? "",
                domain,
                path: details.path ?? "/",
                secure: details.secure ?? false,
                httpOnly: details.httpOnly ?? false,
                sameSite: details.sameSite ?? "lax",
                ...(details.expirationDate === undefined
                  ? { session: true }
                  : { expirationDate: details.expirationDate, session: false }),
              };
              if (index >= 0) {
                cookies[index] = next;
              } else {
                cookies.push(next);
              }
              changes.publish({ cookie: next, cause: "explicit", removed: false });
            }),
          ),
        remove: (url, name) =>
          Effect.andThen(
            MainContext,
            Effect.sync(() => {
              const host = URL.parse(url)?.hostname ?? "";
              const index = cookies.findIndex(
                (entry) => entry.name === name && (entry.domain === host || entry.domain === ""),
              );
              if (index >= 0) {
                const [removed] = cookies.splice(index, 1);
                if (removed !== undefined) {
                  changes.publish({ cookie: removed, cause: "explicit", removed: true });
                }
              }
            }),
          ),
        flush: Effect.andThen(MainContext, Effect.void),
        changes: changes.stream,
      },
      clearStorage: (clearOptions) =>
        Effect.andThen(
          MainContext,
          Effect.sync(() => {
            if (clearOptions.kind === "session" && clearOptions.storages.includes("cookies")) {
              cookies.length = 0;
            }
          }),
        ),
      clearData: (clearOptions) =>
        Effect.andThen(
          MainContext,
          Effect.sync(() => {
            if (
              clearOptions?.dataTypes === undefined ||
              clearOptions.dataTypes.includes("cookies")
            ) {
              cookies.length = 0;
            }
          }),
        ),
    };
    sessions.set(key, handle);
    return handle;
  };

  const makeDialog = (): DesktopDriver["dialog"] => ({
    open: (openOptions) =>
      Effect.andThen(
        MainContext,
        Effect.try({
          try: () => {
            decodeOpenOptions(openOptions);
            return options.openDialogResult ?? { kind: "canceled" };
          },
          catch: (cause) =>
            new SewedError({ code: "Protocol", message: "Invalid open dialog options", cause }),
        }),
      ),
    save: (saveOptions = {}) =>
      Effect.andThen(
        MainContext,
        Effect.try({
          try: () => {
            decodeSaveOptions(saveOptions);
            return options.saveDialogResult ?? { kind: "canceled" };
          },
          catch: (cause) =>
            new SewedError({ code: "Protocol", message: "Invalid save dialog options", cause }),
        }),
      ),
    message: (messageOptions) =>
      Effect.andThen(
        MainContext,
        Effect.try({
          try: () => {
            decodeMessageOptions(messageOptions);
            return options.messageDialogResult ?? { response: 0, checkboxChecked: false };
          },
          catch: (cause) =>
            new SewedError({ code: "Protocol", message: "Invalid message dialog options", cause }),
        }),
      ),
  });

  const windowEntry = (id: string): WindowEntry => {
    const state = windowStates.get(id);
    return {
      id,
      nativeId: windowNativeIds.get(id) ?? 0,
      title: state?.title ?? "",
      focused: state?.focused ?? false,
      visible: state?.visible ?? false,
    };
  };

  const driver: DesktopDriver = {
    host: "memory",
    app: {
      info: Effect.andThen(
        MainContext,
        Effect.succeed({
          name: options.appName ?? "sewed-memory",
          version: options.appVersion ?? "0.0.0",
          locale: "en-US",
          localeCountryCode: "US",
          systemLocale: "en-US",
          preferredLanguages: ["en-US"],
          packaged: false,
          appPath: process.cwd(),
          hardwareAcceleration: true,
        }),
      ),
      path: (name) =>
        Effect.andThen(
          MainContext,
          Effect.try({
            try: () => {
              const valid = decodePathName(name);
              return options.paths?.[valid] ?? `/memory/${valid}`;
            },
            catch: (cause) =>
              new SewedError({ code: "Protocol", message: "Invalid path name", cause }),
          }),
        ),
      rendererUrl: (name = "main") =>
        Effect.andThen(
          MainContext,
          Effect.try({
            try: () => {
              const configured = rendererOverride(name, options.renderers);
              if (configured !== undefined) {
                return configured;
              }
              return new URL(
                name === "main"
                  ? "memory://renderer/index.html"
                  : name.endsWith(".html")
                    ? `memory://renderer/${name}`
                    : `memory://renderer/${name}/index.html`,
              );
            },
            catch: (cause) =>
              cause instanceof SewedError
                ? cause
                : new SewedError({ code: "Protocol", message: "Invalid renderer URL", cause }),
          }),
        ),
      assetUrl: (assetPath) =>
        Effect.andThen(
          MainContext,
          Effect.try({
            try: () => assetUrl(assetPath, [resolve(options.assetsDir ?? process.cwd())]),
            catch: (cause) =>
              cause instanceof SewedError
                ? cause
                : new SewedError({ code: "Protocol", message: "Invalid asset path", cause }),
          }),
        ),
      quit: Effect.andThen(
        MainContext,
        Effect.sync(() => {
          willQuitObservers.publish(undefined);
          appOwner.gate.request();
        }),
      ),
      exit: (code) =>
        Effect.andThen(
          MainContext,
          Effect.gen(function* () {
            const valid = yield* Effect.try({
              try: () => decodeExitCode(code),
              catch: (cause) =>
                new SewedError({ code: "Protocol", message: "Invalid exit code", cause }),
            });
            if (!appOwner.exit(valid)) {
              return yield* new SewedError({
                code: "Closed",
                message: "The application is already exiting",
              });
            }
            return yield* Effect.never;
          }),
        ),
      terminate: (code) => {
        throw new SewedError({ code: "Closed", message: `Terminated with code ${code}` });
      },
      menu: (menuOptions) =>
        Effect.gen(function* () {
          yield* MainContext;
          if (appMenuInstalled) {
            return yield* new SewedError({
              code: "Limit",
              message: "An application menu is already installed",
            });
          }
          appMenuInstalled = true;
          return yield* makeMenuHandle(menuOptions, () => {
            appMenuInstalled = false;
          });
        }),
      dock: {
        setBadge: (text) =>
          Effect.andThen(
            MainContext,
            Effect.sync(() => {
              dockBadge = text;
            }),
          ),
        setProgress: (progress) =>
          Effect.andThen(
            MainContext,
            Effect.sync(() => {
              dockProgress = progress;
            }),
          ),
        hide: Effect.andThen(
          MainContext,
          Effect.sync(() => {
            dockVisible = false;
          }),
        ),
        show: Effect.andThen(
          MainContext,
          Effect.sync(() => {
            dockVisible = true;
          }),
        ),
        visible: Effect.andThen(
          MainContext,
          Effect.sync(() => dockVisible),
        ),
        menu: (dockOptions) =>
          Effect.andThen(
            MainContext,
            makeMenuHandle(dockOptions, () => {}),
          ),
      },
      launches: appOwner.launches,
      activations: activationObservers.stream,
      decide: (decidable, decider) =>
        Effect.andThen(
          MainContext,
          registryDecide(appOwner.registry, { isClosed: appOwner.isClosed })(decidable, decider),
        ),
      windows: Effect.andThen(
        MainContext,
        Effect.sync(() => [...liveWindows.keys()].map(windowEntry)),
      ),
      window: (id) =>
        Effect.andThen(
          MainContext,
          Effect.sync(() => liveWindows.get(id) ?? null),
        ),
      focusedWindow: Effect.andThen(
        MainContext,
        Effect.sync(() => (focusedId === undefined ? null : windowEntry(focusedId))),
      ),
      windowsCreated: createdObservers.stream,
      willQuit: willQuitObservers.stream,
    },
    windows: {
      make: (winOptions: WindowOptions = {}) =>
        Effect.gen(function* () {
          yield* MainContext;
          const id = yield* generateInstanceId();
          const lifetime = yield* Scope.fork(yield* Effect.scope);
          const bridge = yield* desktopBridgeMake({ surfaceId: id }).pipe(Scope.provide(lifetime));
          windowBridges.set(id, bridge);
          const closed = yield* Deferred.make<void>();
          let isClosed = false;
          let currentUrl = "about:blank";
          let currentZoom = 1;
          let currentMuted = false;
          const stateObservers = observersMake<WindowControlsState>("Memory window state");
          const zoomObservers = observersMake<{ readonly factor: number }>("Memory zoom");
          const audioObservers = observersMake<{
            readonly audible: boolean;
            readonly muted: boolean;
          }>("Memory audio");
          const historyObservers = observersMake<{
            readonly index: number;
            readonly entries: ReadonlyArray<{ readonly url: string; readonly title: string }>;
            readonly canGoBack: boolean;
            readonly canGoForward: boolean;
          }>("Memory history");
          const downloadObservers = observersMake<DownloadEvent>("Memory downloads");
          const windowRegistry = registryMake({ owner: "window" as const });
          const contentsRegistry = registryMake({ owner: "contents" as const });

          const bounds = {
            x: winOptions.x ?? 0,
            y: winOptions.y ?? 0,
            width: winOptions.width ?? 800,
            height: winOptions.height ?? 600,
          };
          let state: WindowControlsState = {
            bounds,
            normalBounds: bounds,
            contentBounds: bounds,
            visible: winOptions.show ?? true,
            focused: winOptions.show ?? true,
            minimized: false,
            maximized: false,
            fullScreen: winOptions.fullScreen ?? false,
            simpleFullScreen: false,
            title: winOptions.title ?? "",
            alwaysOnTop: winOptions.alwaysOnTop ?? false,
            opacity: 1,
            resizable: winOptions.resizable ?? true,
            movable: winOptions.movable ?? true,
            minimizable: winOptions.minimizable ?? true,
            maximizable: winOptions.maximizable ?? true,
            closable: winOptions.closable ?? true,
            fullScreenable: winOptions.fullScreenable ?? true,
            menuBarVisible: true,
            kiosk: false,
          };
          windowStates.set(id, state);
          windowNativeIds.set(id, nextNativeId++);
          if (state.focused) {
            focusedId = id;
          }

          const finishClose = () => {
            if (isClosed) {
              return;
            }
            isClosed = true;
            liveWindows.delete(id);
            windowBridges.delete(id);
            if (focusedId === id) {
              focusedId = undefined;
            }
            Deferred.doneUnsafe(closed, Effect.void);
            stateObservers.finish();
            zoomObservers.finish();
            audioObservers.finish();
            historyObservers.finish();
            downloadObservers.finish();
            if (
              liveWindows.size === 0 &&
              appOwner.registry.resolveSync(App.LastWindowClosed, {}) === "quit"
            ) {
              appOwner.gate.request();
            }
          };

          const closeGate = closeGateMake(
            () => {
              finishClose();
              return true;
            },
            windowRegistry,
            Window.Close,
            { windowId: id },
            "allow",
          );

          yield* Scope.addFinalizer(
            lifetime,
            Effect.sync(() => {
              finishClose();
            }).pipe(Effect.andThen(() => closeGate.close())),
          );

          const ensureOpen = <A>(run: () => A): Effect.Effect<A, SewedError, MainContext> =>
            Effect.andThen(
              MainContext,
              Effect.suspend(() =>
                isClosed
                  ? Effect.fail(new SewedError({ code: "Closed", message: "Window is closed" }))
                  : Effect.sync(run),
              ),
            );

          const updateState = (patch: Partial<WindowControlsState>) =>
            ensureOpen(() => {
              state = { ...state, ...patch };
              windowStates.set(id, state);
              stateObservers.publish(state);
            });

          const handle: WindowHandle = {
            id,
            show: updateState({ visible: true, focused: true }),
            showInactive: updateState({ visible: true }),
            hide: updateState({ visible: false, focused: false }),
            focus: ensureOpen(() => {
              focusedId = id;
              state = { ...state, focused: true };
              windowStates.set(id, state);
              stateObservers.publish(state);
            }),
            minimize: updateState({ minimized: true, focused: false }),
            maximize: updateState({ maximized: true }),
            restore: updateState({ minimized: false, maximized: false }),
            close: ensureOpen(() => {
              closeGate.request();
            }),
            destroy: ensureOpen(() => {
              finishClose();
            }),
            setBounds: (update) =>
              ensureOpen(() => {
                const nextBounds = {
                  x: update.x ?? state.bounds.x,
                  y: update.y ?? state.bounds.y,
                  width: update.width ?? state.bounds.width,
                  height: update.height ?? state.bounds.height,
                };
                state = {
                  ...state,
                  bounds: nextBounds,
                  normalBounds: nextBounds,
                  contentBounds: nextBounds,
                };
                windowStates.set(id, state);
                stateObservers.publish(state);
              }),
            setFullScreen: (fullScreen) => updateState({ fullScreen }),
            setSimpleFullScreen: (simpleFullScreen) => updateState({ simpleFullScreen }),
            setTitle: (title) => updateState({ title }),
            setAlwaysOnTop: (alwaysOnTop) => updateState({ alwaysOnTop }),
            setOpacity: (opacity) => updateState({ opacity }),
            setProgress: () => ensureOpen(() => undefined),
            flash: () => ensureOpen(() => undefined),
            setBackgroundColor: () => ensureOpen(() => undefined),
            setTitleBarOverlay: () => ensureOpen(() => undefined),
            setMenuBarVisibility: (menuBarVisible) => updateState({ menuBarVisible }),
            center: ensureOpen(() => undefined),
            current: ensureOpen(() => state),
            state: Stream.concat(Stream.fromEffect(ensureOpen(() => state)), stateObservers.stream),
            closed: Effect.andThen(
              MainContext,
              Effect.sync(() => isClosed),
            ),
            awaitClosed: Effect.andThen(MainContext, Deferred.await(closed)),
            decide: (decidable, decider) =>
              Effect.andThen(
                MainContext,
                registryDecide(windowRegistry, { isClosed: () => isClosed })(decidable, decider),
              ),
            webContents: {
              load: (entry, loadOptions) =>
                Effect.gen(function* () {
                  yield* MainContext;
                  if (isClosed) {
                    return yield* new SewedError({ code: "Closed", message: "Window is closed" });
                  }
                  const bindings = loadOptions?.bindings ?? [];
                  yield* validate(
                    entry.bindings.map((binding) => binding.key),
                    bindings.map((binding) => binding.slot.key),
                    "Window bindings do not match the renderer entry",
                  );
                  currentUrl = entry.url.href;
                  bridge.configure(entry.url, bindings);
                }),
              reload: ensureOpen(() => undefined),
              url: ensureOpen(() => currentUrl),
              capture: (captureOptions) =>
                ensureOpen(() => ({
                  bytes: new Uint8Array(minimalPng),
                  width: captureOptions?.rect?.width ?? state.bounds.width,
                  height: captureOptions?.rect?.height ?? state.bounds.height,
                  scaleFactor: (options.display ?? defaultDisplay).scaleFactor,
                })),
              downloads: downloadObservers.stream,
              setNavigationRules: () => ensureOpen(() => undefined),
              decide: (decidable, decider) =>
                Effect.andThen(
                  MainContext,
                  registryDecide(contentsRegistry, { isClosed: () => isClosed })(
                    decidable,
                    decider,
                  ),
                ),
              zoom: Stream.concat(
                Stream.fromEffect(ensureOpen(() => ({ factor: currentZoom }))),
                zoomObservers.stream,
              ),
              setZoom: (factor) =>
                ensureOpen(() => {
                  currentZoom = factor;
                  zoomObservers.publish({ factor });
                }),
              audio: Stream.concat(
                Stream.fromEffect(ensureOpen(() => ({ audible: false, muted: currentMuted }))),
                audioObservers.stream,
              ),
              setAudioMuted: (muted) =>
                ensureOpen(() => {
                  currentMuted = muted;
                  audioObservers.publish({ audible: false, muted });
                }),
              history: Stream.concat(
                Stream.fromEffect(
                  ensureOpen(() => ({
                    index: 0,
                    entries: [{ url: currentUrl, title: state.title }],
                    canGoBack: false,
                    canGoForward: false,
                  })),
                ),
                historyObservers.stream,
              ),
              back: ensureOpen(() => ({
                status: "ready" as const,
                url: currentUrl,
                processId: process.pid,
                httpStatus: 200,
              })),
              forward: ensureOpen(() => ({
                status: "ready" as const,
                url: currentUrl,
                processId: process.pid,
                httpStatus: 200,
              })),
              find: () =>
                Effect.andThen(
                  MainContext,
                  Effect.succeed({
                    results: Stream.empty,
                    next: () => ensureOpen(() => undefined),
                    stop: () => ensureOpen(() => undefined),
                  }),
                ),
              findNext: () => ensureOpen(() => undefined),
              stopFind: () => ensureOpen(() => undefined),
              openDevTools: ensureOpen(() => undefined),
              closeDevTools: ensureOpen(() => undefined),
            },
            dialog: makeDialog(),
            menu: {
              popup: () =>
                Effect.andThen(MainContext, Effect.succeed({ kind: "dismissed" as const })),
            },
          };
          liveWindows.set(id, handle);
          createdObservers.publish(windowEntry(id));
          return handle;
        }),
    },
    dialog: makeDialog(),
    tray: {
      make: (trayOptions) =>
        Effect.gen(function* () {
          yield* MainContext;
          const events = observersMake<TrayEvent>("Memory tray");
          let visible = true;
          yield* Effect.addFinalizer(() => Effect.sync(() => events.finish()));
          const ensure = <A>(run: () => A) =>
            Effect.andThen(
              MainContext,
              Effect.suspend(() =>
                events.finished
                  ? Effect.fail(new SewedError({ code: "Closed", message: "Tray is closed" }))
                  : Effect.sync(run),
              ),
            );
          let _tooltip = trayOptions.tooltip ?? "";
          let _title = "";
          const handle: TrayHandle = {
            setTooltip: (tooltip) =>
              ensure(() => {
                _tooltip = tooltip;
              }),
            setTitle: (title) =>
              ensure(() => {
                _title = title;
              }),
            setImage: () => ensure(() => undefined),
            setMenu: () => ensure(() => undefined),
            setVisible: (next) =>
              ensure(() => {
                visible = next;
              }),
            bounds: ensure(() => ({
              x: visible ? 0 : -1,
              y: 0,
              width: _tooltip.length + _title.length,
              height: 16,
            })),
            events: events.stream,
          };
          return handle;
        }),
    },
    screen: {
      primary: Effect.andThen(MainContext, Effect.succeed(options.display ?? defaultDisplay)),
      all: Effect.andThen(MainContext, Effect.succeed([options.display ?? defaultDisplay])),
      cursor: Effect.andThen(MainContext, Effect.succeed({ x: 0, y: 0 })),
      changes: Stream.empty,
    },
    globalShortcut: {
      register: (accelerator: Accelerator) =>
        Effect.gen(function* () {
          yield* MainContext;
          if (shortcuts.has(accelerator)) {
            return yield* new SewedError({
              code: "Native",
              message: "Global shortcut is already registered",
            });
          }
          const observer = observersMake<void>("Memory shortcut");
          shortcuts.set(accelerator, observer);
          yield* Effect.addFinalizer(() =>
            Effect.sync(() => {
              shortcuts.delete(accelerator);
              observer.finish();
            }),
          );
          return observer.stream;
        }),
      isRegistered: (accelerator) =>
        Effect.andThen(
          MainContext,
          Effect.sync(() => shortcuts.has(accelerator)),
        ),
    },
    clipboard: {
      read: (format) =>
        Effect.andThen(
          MainContext,
          Effect.sync(() => clipboardStore.get(format) ?? null),
        ),
      write: (content) =>
        Effect.andThen(
          MainContext,
          Effect.sync(() => {
            clipboardStore.clear();
            clipboardStore.set(content.kind, content);
          }),
        ),
      formats: Effect.andThen(
        MainContext,
        Effect.sync(() => [...clipboardStore.keys()]),
      ),
      clear: Effect.andThen(
        MainContext,
        Effect.sync(() => {
          clipboardStore.clear();
        }),
      ),
    },
    shell: {
      openExternal: (url) =>
        Effect.andThen(
          MainContext,
          Effect.sync(() => {
            shellCalls.push({ kind: "openExternal", url });
          }),
        ),
      openPath: (target) =>
        Effect.andThen(
          MainContext,
          Effect.sync((): ShellOpenResult => {
            shellCalls.push({ kind: "openPath", path: target });
            return { opened: true, message: "" };
          }),
        ),
      showItemInFolder: (target) =>
        Effect.andThen(
          MainContext,
          Effect.sync(() => {
            shellCalls.push({ kind: "showItemInFolder", path: target });
          }),
        ),
      trashItem: (target) =>
        Effect.andThen(
          MainContext,
          Effect.sync(() => {
            shellCalls.push({ kind: "trashItem", path: target });
          }),
        ),
      beep: Effect.andThen(
        MainContext,
        Effect.sync(() => {
          shellCalls.push({ kind: "beep" });
        }),
      ),
    },
    notification: {
      supported: Effect.andThen(MainContext, Effect.succeed(true)),
      show: (notificationOptions): Stream.Stream<Event, SewedError, MainContext> =>
        Stream.unwrap(
          Effect.andThen(
            MainContext,
            Effect.sync((): Stream.Stream<Event, SewedError> => {
              notifications.push(notificationOptions);
              return Stream.fromIterable<Event>([{ kind: "shown" }, { kind: "closed" }]);
            }),
          ),
        ),
    },
    session: {
      defaultSession: Effect.andThen(
        MainContext,
        Effect.sync(() => makeSession("persist:default")),
      ),
      fromPartition: (partition) =>
        Effect.andThen(
          MainContext,
          Effect.sync(() => makeSession(partitionKey(partition))),
        ),
    },
    nativeTheme: {
      current: Effect.andThen(MainContext, SubscriptionRef.get(themeRef)),
      state: Stream.unwrap(Effect.as(MainContext, SubscriptionRef.changes(themeRef))),
      setSource: (source) =>
        Effect.andThen(
          MainContext,
          Effect.sync(() => {
            const shouldUseDarkColors =
              source === "dark" ? true : source === "light" ? false : (options.darkColors ?? true);
            setNativeThemeState({ source, shouldUseDarkColors });
          }),
        ),
    },
    updater: {
      make: (updaterOptions = {}) =>
        Effect.gen(function* () {
          yield* validateUpdaterFeed(updaterOptions.feed);
          let pendingVersion: string | undefined;
          let pendingNotes: string | undefined;
          return yield* makeUpdaterHandle(
            {
              currentVersion: updaterOptions.currentVersion ?? options.appVersion ?? "0.0.0",
              supported: updaterSupported,
              ...(updaterUnsupportedReason === undefined
                ? null
                : { unsupportedReason: updaterUnsupportedReason }),
              subscribe: (emit) => {
                updaterEmitters.add(emit);
                return () => {
                  updaterEmitters.delete(emit);
                };
              },
              check: async (emit) => {
                updaterCheckCalls++;
                const plan = nextUpdaterCheck;
                if (plan === undefined || !plan.available) {
                  if (plan?.error !== undefined) {
                    emit({ kind: "error", message: plan.error });
                    return { available: false };
                  }
                  emit({ kind: "up-to-date" });
                  return { available: false };
                }
                pendingVersion = plan.version;
                pendingNotes = plan.releaseNotes;
                emit({
                  kind: "available",
                  ...(plan.version === undefined ? null : { version: plan.version }),
                  ...(plan.releaseNotes === undefined ? null : { releaseNotes: plan.releaseNotes }),
                });
                return { available: true, startedDownload: false };
              },
              download: async (emit) => {
                updaterDownloadCalls++;
                const plan = nextUpdaterDownload;
                if (plan?.error !== undefined) {
                  emit({ kind: "error", message: plan.error });
                  return;
                }
                for (const percent of plan?.percentSteps ?? [50, 100]) {
                  emit({ kind: "downloading", percent });
                }
                emit({
                  kind: "downloaded",
                  ...(pendingVersion === undefined ? null : { version: pendingVersion }),
                  ...(pendingNotes === undefined ? null : { releaseNotes: pendingNotes }),
                });
              },
              install: () => {
                updaterInstallCalls++;
                return true;
              },
            },
            updaterOptions,
          );
        }),
    },
    utility: {
      spawn: () =>
        Effect.andThen(
          MainContext,
          Effect.fail(
            new SewedError({
              code: "Native",
              message: "Memory desktop host does not spawn native utility processes",
            }),
          ),
        ),
    },
  };

  const layer = Layer.mergeAll(
    Layer.succeed(MainContext, mainIdentity),
    Layer.succeed(DesktopHost, driver),
  );

  return {
    driver,
    layer,
    quitDeferred,
    shellCalls,
    notifications,
    bridgeOf: (windowId: string) => windowBridges.get(windowId),
    stateOf: (windowId: string) => windowStates.get(windowId),
    dockState: () => ({ badge: dockBadge, progress: dockProgress, visible: dockVisible }),
    triggerShortcut: (accelerator: string) => {
      shortcuts.get(accelerator)?.publish(undefined);
    },
    emitLaunch: (request: Parameters<typeof appOwner.offer>[0]) => {
      appOwner.offer(request);
    },
    emitActivation: (hasVisibleWindows: boolean) => {
      activationObservers.publish({ hasVisibleWindows });
    },
    setNativeTheme: setNativeThemeState,
    updater: {
      get checkCalls() {
        return updaterCheckCalls;
      },
      get downloadCalls() {
        return updaterDownloadCalls;
      },
      get installCalls() {
        return updaterInstallCalls;
      },
      setSupported: (supported: boolean, reason?: string) => {
        updaterSupported = supported;
        updaterUnsupportedReason = reason;
      },
      setNextCheck: (
        plan:
          | {
              readonly available: boolean;
              readonly version?: string;
              readonly releaseNotes?: string;
              readonly error?: string;
            }
          | undefined,
      ) => {
        nextUpdaterCheck = plan;
      },
      setNextDownload: (
        plan:
          | { readonly percentSteps?: ReadonlyArray<number>; readonly error?: string }
          | undefined,
      ) => {
        nextUpdaterDownload = plan;
      },
      emit: (event: UpdaterBackendEvent) => {
        for (const listener of updaterEmitters) {
          listener(event);
        }
      },
    },
  };
};
