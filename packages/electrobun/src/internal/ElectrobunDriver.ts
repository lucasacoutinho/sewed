import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import {
  Cause,
  Deferred,
  Effect,
  Exit,
  Queue,
  Schema,
  Scope,
  Stream,
  SubscriptionRef,
} from "effect";
import {
  Application,
  Clipboard,
  Cookies,
  Decidables,
  Dialog,
  GlobalShortcut,
  Menu,
  Notification,
  Renderer,
  SessionStorage,
  SewedError,
  Tray,
  WindowControls,
  MainContext,
} from "@sewed/core";
import type { Launch, WebContents, NativeTheme, Screen } from "@sewed/core";
import { DesktopBridge } from "@sewed/core/desktop";
import type {
  DesktopDriver,
  DownloadEvent,
  MenuHandle,
  SessionHandle,
  TrayHandle,
  WindowHandle,
  WindowOptions,
} from "@sewed/core/desktop";
import type {
  ElectrobunBrowserWindow,
  ElectrobunCookie,
  ElectrobunDisplay,
  ElectrobunEventEmitter,
  ElectrobunModule,
  ElectrobunSessionInstance,
  ElectrobunStorageType,
  ElectrobunTray,
} from "../RuntimeTypes.ts";
import { startLoopbackServer, startLoopbackServerSync } from "./LoopbackServer.ts";
import type { LoopbackServer } from "./LoopbackServer.ts";
import {
  applyItemUpdate,
  readItemState,
  selectionFromAction,
  translateMenu,
} from "./MenuTranslate.ts";
import type { TrackedMenuItem } from "./MenuTranslate.ts";
import { makeTrayImage, readPngDimensions } from "./TrayImage.ts";
import {
  canUseWindowsNativeTray,
  createWindowsNativeTray,
  showWindowsNativeContextMenu,
  toWindowsMenuItems,
  updateWindowsMenuSelection,
} from "./WindowsTray.ts";
import type { WindowsMenuItem } from "./WindowsTray.ts";
import { generatePreloadScript } from "./PreloadScript.ts";
import { makeElectrobunUpdater } from "./ElectrobunUpdater.ts";

const lazyDecode = <S extends Schema.Codec<unknown, unknown>>(
  schema: S,
): ((input: unknown) => S["Type"]) => {
  let decode: ((input: unknown) => S["Type"]) | undefined;
  return (input) => {
    if (decode === undefined) {
      decode = Schema.decodeUnknownSync(schema);
    }
    return decode(input);
  };
};

const decodeOpenOptions = lazyDecode(Dialog.OpenOptions);
const decodeSaveOptions = lazyDecode(Dialog.SaveOptions);
const decodeMessageOptions = lazyDecode(Dialog.MessageOptions);
const decodePathName = lazyDecode(Application.PathName);
const decodeExitCode = lazyDecode(Application.ExitCode);
const decodeClipboardFormat = lazyDecode(Clipboard.Format);
const decodeClipboardContent = lazyDecode(Clipboard.Content);
const decodeCookieFilter = lazyDecode(Cookies.Filter);
const decodeCookieDetails = lazyDecode(Cookies.Details);
const decodeClearOptions = lazyDecode(SessionStorage.ClearOptions);
const decodeClearData = lazyDecode(SessionStorage.ClearData);
const decodeAccelerator = lazyDecode(GlobalShortcut.Accelerator);
const decodeAppMenuOptions = lazyDecode(Menu.ApplicationOptions);
const decodeDockMenuOptions = lazyDecode(Menu.DockOptions);
const decodePopupMenuOptions = lazyDecode(Menu.PopupOptions);
const decodeTrayOptions = lazyDecode(Tray.Options);
const decodeTrayMenuOptions = lazyDecode(Tray.MenuOptions);
const decodeBoundsUpdate = lazyDecode(WindowControls.BoundsUpdate);
const decodeNotificationOptions = lazyDecode(Notification.Options);

const protocolError = (message: string, cause?: unknown) =>
  new SewedError({ code: "Protocol", message, ...(cause === undefined ? null : { cause }) });

const nativeError = (message: string, cause?: unknown) =>
  cause instanceof SewedError
    ? cause
    : new SewedError({ code: "Native", message, ...(cause === undefined ? null : { cause }) });

type EventJsonValue =
  | string
  | number
  | boolean
  | null
  | ReadonlyArray<EventJsonValue>
  | EventJsonObject;

interface EventJsonObject {
  readonly [key: string]: EventJsonValue | undefined;
}

const isRecord = (value: unknown): value is EventJsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isCancelableEvent = (value: unknown): value is { response?: { allow: boolean } } =>
  typeof value === "object" && value !== null;

const readEventDataString = (raw: unknown, key: string): string | undefined => {
  if (!isRecord(raw)) {
    return undefined;
  }
  const data = raw["data"];
  if (!isRecord(data)) {
    return undefined;
  }
  const value = data[key];
  return typeof value === "string" ? value : undefined;
};

const driverClosed = () =>
  new SewedError({ code: "Closed", message: "Electrobun driver is closed" });

const startupFailure = (cause: unknown) =>
  cause instanceof SewedError && cause.code === "Closed"
    ? cause
    : new SewedError({
        code: "Startup",
        message: "Could not start Sewed Electrobun loopback bridge",
        cause,
      });

const windowEntryOf = (
  id: string,
  entry: { readonly native: ElectrobunBrowserWindow; readonly focused: boolean },
): Application.WindowEntry => ({
  id,
  nativeId: entry.native.id,
  title: entry.native.title,
  focused: entry.focused,
  visible: entry.native.isVisible(),
});

const emitterOf = (runtime: ElectrobunModule): ElectrobunEventEmitter | undefined =>
  runtime.events ?? runtime.default?.events;

const toSewedDisplay = (display: ElectrobunDisplay): Screen.Display => ({
  id: display.id,
  label: `Display ${display.id}`,
  bounds: { ...display.bounds },
  workArea: { ...display.workArea },
  scaleFactor: display.scaleFactor,
  rotation: 0,
  internal: display.isPrimary,
});

const toSewedCookie = (cookie: ElectrobunCookie): Cookies.Cookie => ({
  name: cookie.name,
  value: cookie.value,
  sameSite: cookie.sameSite ?? "unspecified",
  ...(cookie.domain === undefined ? null : { domain: cookie.domain }),
  ...(cookie.path === undefined ? null : { path: cookie.path }),
  ...(cookie.secure === undefined ? null : { secure: cookie.secure }),
  ...(cookie.httpOnly === undefined ? null : { httpOnly: cookie.httpOnly }),
  ...(cookie.expirationDate === undefined
    ? { session: true }
    : { expirationDate: cookie.expirationDate, session: false }),
});

const partitionStringOf = (partition: {
  readonly kind: "memory" | "persistent";
  readonly name: string;
}): string => (partition.kind === "persistent" ? `persist:${partition.name}` : partition.name);

const makeBroadcaster = <A>(label: string) => {
  const queues = new Set<Queue.Queue<A, SewedError | Cause.Done>>();
  let closed = false;
  const closedError = () => new SewedError({ code: "Closed", message: `${label} is closed` });
  const limitError = () =>
    new SewedError({ code: "Limit", message: `${label} observer queue is full` });
  return {
    hasObservers() {
      return !closed && queues.size > 0;
    },
    publish(value: A) {
      if (closed || queues.size === 0) {
        return;
      }
      for (const queue of queues) {
        if (!Queue.offerUnsafe(queue, value)) {
          Queue.failCauseUnsafe(queue, Cause.fail(limitError()));
        }
      }
    },
    finish() {
      if (closed) {
        return;
      }
      closed = true;
      for (const queue of queues) {
        Queue.endUnsafe(queue);
      }
      queues.clear();
    },
    stream: Stream.callback<A, SewedError, MainContext>(
      (queue) =>
        Effect.gen(function* () {
          yield* MainContext;
          if (closed) {
            return yield* closedError();
          }
          queues.add(queue);
          yield* Effect.addFinalizer(() =>
            Effect.sync(() => {
              queues.delete(queue);
            }),
          );
        }).pipe(Effect.catchCause((cause) => Queue.failCause(queue, cause))),
      { bufferSize: 128 },
    ),
  };
};

export interface ElectrobunDriverOptions {
  /** Override `renderer` ("native" or "cef") passed to `new BrowserWindow(...)`. */
  readonly renderer?: "native" | "cef";
  /** Optional explicit renderer URL overrides keyed by surface name (e.g. `"main"`). */
  readonly renderers?: Readonly<Record<string, URL | string>>;
  /** Optional base directory for `App.asset(...)` worker/utility resolution (defaults to `Resources/app/bun/`). */
  readonly assetsDir?: string;
  /** Opt into structured-clone IPC for utilities carrying large binary messages. */
  readonly utilitySerialization?: "json" | "advanced";
  /** Optional custom `saveFileDialog` implementation when the Electrobun runtime omits one. */
  readonly dialogs?: {
    readonly save?: (options: Dialog.SaveOptions) => Promise<Dialog.SaveResult>;
  };
  /** Optional pre-configured application name/version metadata when `BuildConfig` does not report it. */
  readonly appInfo?: {
    readonly name?: string;
    readonly version?: string;
  };
  /** Internal callback invoked when shutdown is approved (used by `Electrobun.run`). */
  readonly onShutdownApproved?: (code?: number) => boolean;
}

export interface CreatedElectrobunDriver {
  readonly driver: DesktopDriver;
  readonly serverPort: () => Promise<number>;
  readonly preloadForWindow: (windowId: string) => string | undefined;
  readonly tokenForWindow: (windowId: string) => string | undefined;
}

/**
 * Builds a scoped `DesktopDriver` over an `ElectrobunModule` (real Electrobun 2.x or a test double).
 */
export const makeDriver = (
  runtime: ElectrobunModule,
  options: ElectrobunDriverOptions = {},
): Effect.Effect<CreatedElectrobunDriver, SewedError, Scope.Scope> =>
  Effect.gen(function* () {
    const emitter = emitterOf(runtime);
    let loopback:
      | { readonly _tag: "Idle" }
      | { readonly _tag: "Starting"; readonly pending: Promise<LoopbackServer> }
      | { readonly _tag: "Ready"; readonly server: LoopbackServer }
      | { readonly _tag: "Closed" } = { _tag: "Idle" };
    let shuttingDown = false;
    let appMenuHeld = false;
    let dockMenuHeld = false;
    let focusedWindowId: string | undefined;

    const appRegistry = DesktopBridge.DecisionRegistry.make({ owner: "app" as const });
    const launches = makeBroadcaster<Launch.Request>("Electrobun launches");
    const activations = makeBroadcaster<{ readonly hasVisibleWindows: boolean }>(
      "Electrobun activations",
    );
    const windowsCreated = makeBroadcaster<Application.WindowEntry>("Electrobun windows created");
    const willQuit = makeBroadcaster<void>("Electrobun will-quit");
    const liveWindows = new Map<
      string,
      {
        readonly handle: WindowHandle;
        readonly native: ElectrobunBrowserWindow;
        readonly token: string;
        readonly preload: string;
        focused: boolean;
      }
    >();
    const activeWindowsTrays = new Set<() => void>();
    const cleanupActiveWindowsTrays = () => {
      const cleanups = Array.from(activeWindowsTrays);
      activeWindowsTrays.clear();
      for (const cleanup of cleanups) {
        try {
          cleanup();
        } catch {
          // Ignore teardown failures during process exit.
        }
      }
    };
    const sessions = new Map<string, SessionHandle>();

    // Shutdown owns the raw startup promise. A caller must never use the server after that point.
    const awaitServer = async (pending: Promise<LoopbackServer>) => {
      const server = await pending;
      if (loopback._tag === "Closed") {
        throw driverClosed();
      }
      if (loopback._tag === "Starting") {
        loopback = { _tag: "Ready", server };
      }
      return server;
    };

    const ensureServer = () => {
      switch (loopback._tag) {
        case "Closed":
          throw driverClosed();
        case "Ready":
        case "Starting":
          return loopback;
        case "Idle": {
          const server = startLoopbackServerSync();
          if (server !== undefined) {
            loopback = { _tag: "Ready", server };
            return loopback;
          }
          loopback = { _tag: "Starting", pending: startLoopbackServer() };
          return loopback;
        }
      }
    };

    const approveQuit = (code?: number): boolean => {
      if (shuttingDown) {
        return false;
      }
      shuttingDown = true;
      willQuit.publish(undefined);
      if (options.onShutdownApproved !== undefined) {
        return options.onShutdownApproved(code);
      }
      runtime.Utils.quit(code ?? 0);
      return true;
    };

    const appQuitGate = DesktopBridge.CloseGate.make(
      approveQuit,
      appRegistry,
      Decidables.App.Quit,
      {},
      "allow",
    );

    const onBeforeQuit = (raw: unknown) => {
      if (shuttingDown) {
        return;
      }
      if (isCancelableEvent(raw)) {
        raw.response = { allow: false };
      }
      appQuitGate.request();
    };

    const onOpenUrl = (raw: unknown) => {
      const url = readEventDataString(raw, "url");
      if (url !== undefined && url.length > 0) {
        launches.publish({ kind: "url", url });
      }
    };

    const onReopen = () => {
      if (!activations.hasObservers()) {
        return;
      }
      activations.publish({
        hasVisibleWindows: [...liveWindows.values()].some(({ native }) => native.isVisible()),
      });
    };

    emitter?.on("before-quit", onBeforeQuit);
    emitter?.on("open-url", onOpenUrl);
    emitter?.on("reopen", onReopen);

    yield* Effect.addFinalizer(() =>
      Effect.gen(function* () {
        shuttingDown = true;
        const current = loopback;
        loopback = { _tag: "Closed" };
        emitter?.off("before-quit", onBeforeQuit);
        emitter?.off("open-url", onOpenUrl);
        emitter?.off("reopen", onReopen);
        yield* appQuitGate.close();
        launches.finish();
        activations.finish();
        windowsCreated.finish();
        willQuit.finish();
        if (current._tag === "Ready") {
          yield* Effect.promise(() => current.server.close());
        } else if (current._tag === "Starting") {
          const started = yield* Effect.promise(() => current.pending.catch(() => undefined));
          if (started !== undefined) {
            yield* Effect.promise(() => started.close());
          }
        }
      }),
    );

    const wrapSession = (native: ElectrobunSessionInstance): SessionHandle => {
      const existing = sessions.get(native.partition);
      if (existing !== undefined) {
        return existing;
      }
      const changes = makeBroadcaster<Cookies.Change>("Electrobun cookies");
      const handle: SessionHandle = {
        partition: native.partition,
        cookies: {
          get: (filter) =>
            Effect.andThen(
              MainContext,
              Effect.try({
                try: () => {
                  const valid = decodeCookieFilter(filter);
                  return native.cookies
                    .get({
                      ...(valid.url === undefined ? null : { url: valid.url }),
                      ...(valid.name === undefined ? null : { name: valid.name }),
                      ...(valid.domain === undefined ? null : { domain: valid.domain }),
                      ...(valid.path === undefined ? null : { path: valid.path }),
                      ...(valid.secure === undefined ? null : { secure: valid.secure }),
                      ...(valid.session === undefined ? null : { session: valid.session }),
                    })
                    .map(toSewedCookie);
                },
                catch: (cause) =>
                  cause instanceof SewedError
                    ? cause
                    : nativeError("Could not read session cookies", cause),
              }),
            ),
          set: (details) =>
            Effect.andThen(
              MainContext,
              Effect.try({
                try: () => {
                  const valid = decodeCookieDetails(details);
                  const sameSite =
                    valid.sameSite === "no_restriction" ||
                    valid.sameSite === "lax" ||
                    valid.sameSite === "strict"
                      ? valid.sameSite
                      : undefined;
                  const parsedDomain = valid.domain ?? URL.parse(valid.url)?.hostname;
                  const ok = native.cookies.set({
                    name: valid.name,
                    value: valid.value ?? "",
                    ...(parsedDomain === undefined ? null : { domain: parsedDomain }),
                    ...(valid.path === undefined ? null : { path: valid.path }),
                    ...(valid.secure === undefined ? null : { secure: valid.secure }),
                    ...(valid.httpOnly === undefined ? null : { httpOnly: valid.httpOnly }),
                    ...(sameSite === undefined ? null : { sameSite }),
                    ...(valid.expirationDate === undefined
                      ? null
                      : { expirationDate: valid.expirationDate }),
                  });
                  if (!ok) {
                    throw nativeError("Could not set session cookie");
                  }
                  changes.publish({
                    cookie: {
                      name: valid.name,
                      value: valid.value ?? "",
                      sameSite: valid.sameSite ?? "unspecified",
                      ...(parsedDomain === undefined ? null : { domain: parsedDomain }),
                      ...(valid.path === undefined ? null : { path: valid.path }),
                      ...(valid.secure === undefined ? null : { secure: valid.secure }),
                      ...(valid.httpOnly === undefined ? null : { httpOnly: valid.httpOnly }),
                    },
                    cause: "explicit",
                    removed: false,
                  });
                },
                catch: (cause) =>
                  cause instanceof SewedError
                    ? cause
                    : nativeError("Could not set session cookie", cause),
              }),
            ),
          remove: (url, name) =>
            Effect.andThen(
              MainContext,
              Effect.try({
                try: () => {
                  native.cookies.remove(url, name);
                },
                catch: (cause) => nativeError("Could not remove session cookie", cause),
              }),
            ),
          flush: Effect.andThen(MainContext, Effect.void),
          changes: changes.stream,
        },
        clearStorage: (clearOptions) =>
          Effect.andThen(
            MainContext,
            Effect.try({
              try: () => {
                const valid = decodeClearOptions(clearOptions);
                const mapped: Array<ElectrobunStorageType> = [];
                for (const storage of valid.storages) {
                  if (storage === "cookies") {
                    mapped.push("cookies");
                  } else if (storage === "localstorage") {
                    mapped.push("localStorage");
                  } else if (storage === "indexdb") {
                    mapped.push("indexedDB");
                  } else if (storage === "cachestorage" || storage === "shadercache") {
                    mapped.push("cache");
                  }
                }
                native.clearStorageData(mapped.length === 0 ? "all" : mapped);
              },
              catch: (cause) =>
                cause instanceof SewedError
                  ? cause
                  : nativeError("Could not clear session storage", cause),
            }),
          ),
        clearData: (clearOptions) =>
          Effect.andThen(
            MainContext,
            Effect.try({
              try: () => {
                if (clearOptions === undefined || clearOptions.dataTypes === undefined) {
                  native.clearStorageData("all");
                  return;
                }
                const valid = decodeClearData(clearOptions);
                const mapped: Array<ElectrobunStorageType> = [];
                for (const dt of valid.dataTypes ?? []) {
                  if (dt === "cookies") {
                    mapped.push("cookies");
                  } else if (dt === "localStorage") {
                    mapped.push("localStorage");
                  } else if (dt === "indexedDB") {
                    mapped.push("indexedDB");
                  } else if (dt === "webSQL") {
                    mapped.push("webSQL");
                  } else if (dt === "cache") {
                    mapped.push("cache");
                  }
                }
                native.clearStorageData(mapped.length === 0 ? "all" : mapped);
              },
              catch: (cause) =>
                cause instanceof SewedError
                  ? cause
                  : nativeError("Could not clear session data", cause),
            }),
          ),
      };
      sessions.set(native.partition, handle);
      return handle;
    };

    const dialogOps: DesktopDriver["dialog"] = {
      open: (openOptions) =>
        Effect.gen(function* () {
          yield* MainContext;
          const settings = yield* Effect.try({
            try: () => decodeOpenOptions(openOptions),
            catch: (cause) => protocolError("Invalid open dialog options", cause),
          });
          const extensions =
            settings.mode === "file" && settings.filters !== undefined
              ? settings.filters.flatMap((filter) => [...filter.extensions]).join(",")
              : "*";
          const paths = yield* Effect.tryPromise({
            try: () =>
              runtime.Utils.openFileDialog({
                ...(settings.defaultPath === undefined
                  ? null
                  : { startingFolder: settings.defaultPath }),
                allowedFileTypes: extensions || "*",
                canChooseFiles: settings.mode === "file",
                canChooseDirectory: settings.mode === "directory",
                allowsMultipleSelection: settings.multiple ?? false,
              }),
            catch: (cause) => nativeError("Could not show open file dialog", cause),
          });
          const [firstPath, ...restPaths] = paths.filter((entry) => entry.length > 0);
          if (firstPath === undefined) {
            return { kind: "canceled" as const };
          }
          const selectedPaths: [string, ...Array<string>] = [firstPath, ...restPaths];
          return {
            kind: "selected" as const,
            paths: selectedPaths,
          };
        }),
      save: (saveOptions = {}) =>
        Effect.gen(function* () {
          yield* MainContext;
          const settings = yield* Effect.try({
            try: () => decodeSaveOptions(saveOptions),
            catch: (cause) => protocolError("Invalid save dialog options", cause),
          });
          const saveDialog = options.dialogs?.save;
          if (saveDialog !== undefined) {
            return yield* Effect.tryPromise({
              try: () => saveDialog(settings),
              catch: (cause) => nativeError("Could not show save file dialog", cause),
            });
          }
          const saveFileDialog = runtime.Utils.saveFileDialog;
          if (typeof saveFileDialog === "function") {
            const extensions =
              settings.filters !== undefined
                ? settings.filters.flatMap((filter) => [...filter.extensions]).join(",")
                : "*";
            const selected = yield* Effect.tryPromise({
              try: () =>
                saveFileDialog({
                  ...(settings.defaultPath === undefined
                    ? null
                    : { startingFolder: settings.defaultPath }),
                  allowedFileTypes: extensions || "*",
                }),
              catch: (cause) => nativeError("Could not show save file dialog", cause),
            });
            return selected === null || selected === ""
              ? { kind: "canceled" as const }
              : { kind: "selected" as const, path: selected };
          }
          return yield* nativeError(
            "Save file dialog is not exposed by this Electrobun runtime; pass dialogs.save to Electrobun.run",
          );
        }),
      message: (messageOptions) =>
        Effect.gen(function* () {
          yield* MainContext;
          const settings = yield* Effect.try({
            try: () => decodeMessageOptions(messageOptions),
            catch: (cause) => protocolError("Invalid message dialog options", cause),
          });
          const type =
            settings.type === "info" ||
            settings.type === "warning" ||
            settings.type === "error" ||
            settings.type === "question"
              ? settings.type
              : "info";
          const result = yield* Effect.tryPromise({
            try: () =>
              runtime.Utils.showMessageBox({
                type,
                ...(settings.title === undefined ? null : { title: settings.title }),
                message: settings.message,
                ...(settings.detail === undefined ? null : { detail: settings.detail }),
                buttons: [...settings.buttons],
                ...(settings.defaultId === undefined ? null : { defaultId: settings.defaultId }),
                ...(settings.cancelId === undefined ? null : { cancelId: settings.cancelId }),
              }),
            catch: (cause) => nativeError("Could not show message dialog", cause),
          });
          return { response: result.response, checkboxChecked: false };
        }),
    };

    const showContextMenu = (
      popupOptions: Menu.PopupOptions,
    ): Effect.Effect<Menu.PopupResult, SewedError, MainContext> =>
      Effect.gen(function* () {
        yield* MainContext;
        const valid = yield* Effect.try({
          try: () => decodePopupMenuOptions(popupOptions),
          catch: (cause) => protocolError("Invalid context menu options", cause),
        });
        if (canUseWindowsNativeTray(runtime.Tray)) {
          const windowsItems = toWindowsMenuItems(valid.items);
          return yield* Effect.callback<Menu.PopupResult, SewedError>((resume) => {
            const cancel = showWindowsNativeContextMenu(
              windowsItems,
              (result) => {
                if (result.kind === "dismissed") {
                  resume(Effect.succeed({ kind: "dismissed" }));
                  return;
                }
                const updated = updateWindowsMenuSelection(windowsItems, result.id);
                resume(
                  Effect.succeed(updated === undefined ? { kind: "dismissed" } : updated.selection),
                );
              },
              (error) => {
                resume(Effect.fail(error));
              },
            );
            return Effect.sync(cancel);
          });
        }
        const prefix = `ctx:${randomUUID()}`;
        const { config, tracked } = translateMenu(valid.items, prefix);
        return yield* Effect.callback<Menu.PopupResult, SewedError>((resume) => {
          let settled = false;
          const finish = (result: Menu.PopupResult) => {
            if (settled) {
              return;
            }
            settled = true;
            emitter?.off("context-menu-clicked", onClick);
            resume(Effect.succeed(result));
          };
          const onClick = (raw: unknown) => {
            const action = readEventDataString(raw, "action");
            if (action === undefined) {
              return;
            }
            const selection = selectionFromAction(action, prefix, tracked);
            if (selection !== undefined) {
              finish(selection);
            }
          };
          runtime.ContextMenu.on("context-menu-clicked", onClick);
          try {
            runtime.ContextMenu.showContextMenu(config);
          } catch (error) {
            settled = true;
            emitter?.off("context-menu-clicked", onClick);
            resume(Effect.fail(nativeError("Could not show context menu", error)));
          }
          return Effect.sync(() => {
            emitter?.off("context-menu-clicked", onClick);
          });
        });
      });

    const makeManagedMenu = <
      O extends { readonly items: ReadonlyArray<Menu.Item | Menu.ApplicationItem> },
    >(
      label: string,
      decode: (input: unknown) => O,
      eventName: "application-menu-clicked" | "dock-menu-clicked",
      subscribeClick: (handler: (event: unknown) => void) => (() => void) | void,
      applyNative: (config: ReturnType<typeof translateMenu>["config"]) => void,
      isHeld: () => boolean,
      setHeld: (held: boolean) => void,
      initial: O,
    ): Effect.Effect<MenuHandle<O>, SewedError, MainContext | Scope.Scope> =>
      Effect.gen(function* () {
        yield* MainContext;
        if (isHeld()) {
          return yield* new SewedError({
            code: "Limit",
            message: `${label} is already installed`,
          });
        }
        const decodedInitial = yield* Effect.try({
          try: () => decode(initial),
          catch: (cause) => protocolError(`Invalid ${label.toLowerCase()} options`, cause),
        });
        let prefix = `menu:${randomUUID()}`;
        let currentOptions = decodedInitial;
        let current = translateMenu(decodedInitial.items, prefix);
        let closed = false;
        const selections = makeBroadcaster<Menu.Selection>(label);
        const visibility = makeBroadcaster<"will-show" | "will-close">(`${label} visibility`);
        const closedError = () => new SewedError({ code: "Closed", message: `${label} is closed` });

        const onClick = (raw: unknown) => {
          if (closed) {
            return;
          }
          const action = readEventDataString(raw, "action");
          if (action === undefined) {
            return;
          }
          const selection = selectionFromAction(action, prefix, current.tracked);
          if (selection !== undefined) {
            selections.publish(selection);
          }
        };

        const unsubscribe = subscribeClick(onClick);
        setHeld(true);
        yield* Effect.try({
          try: () => applyNative(current.config),
          catch: (cause) => {
            setHeld(false);
            if (typeof unsubscribe === "function") {
              unsubscribe();
            } else {
              emitter?.off(eventName, onClick);
            }
            return nativeError(`Could not install ${label.toLowerCase()}`, cause);
          },
        });

        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            closed = true;
            setHeld(false);
            if (typeof unsubscribe === "function") {
              unsubscribe();
            } else {
              emitter?.off(eventName, onClick);
            }
            selections.finish();
            visibility.finish();
          }),
        );

        const rebuildWithState = (tracked: Map<string, TrackedMenuItem>) => {
          const translated = translateMenu(currentOptions.items, prefix);
          for (const [id, prev] of tracked) {
            const next = translated.tracked.get(id);
            if (next !== undefined) {
              next.label = prev.label;
              next.enabled = prev.enabled;
              next.checked = prev.checked;
              next.visible = prev.visible;
            }
          }
          current = translated;
          applyNative(translated.config);
        };

        return {
          replace: (next) =>
            Effect.gen(function* () {
              if (closed) {
                return yield* closedError();
              }
              const valid = yield* Effect.try({
                try: () => decode(next),
                catch: (cause) => protocolError(`Invalid ${label.toLowerCase()} options`, cause),
              });
              prefix = `menu:${randomUUID()}`;
              currentOptions = valid;
              current = translateMenu(valid.items, prefix);
              yield* Effect.try({
                try: () => applyNative(current.config),
                catch: (cause) => nativeError(`Could not replace ${label.toLowerCase()}`, cause),
              });
            }),
          selections: selections.stream,
          item: (id) => (closed ? Effect.fail(closedError()) : readItemState(current.tracked, id)),
          update: (id, change) =>
            Effect.gen(function* () {
              if (closed) {
                return yield* closedError();
              }
              yield* applyItemUpdate(current.tracked, id, change);
              yield* Effect.try({
                try: () => rebuildWithState(current.tracked),
                catch: (cause) => nativeError(`Could not update ${label.toLowerCase()}`, cause),
              });
            }),
          visibility: visibility.stream,
        };
      });

    const resolvePath = (name: Application.PathName): string => {
      const p = runtime.Utils.paths;
      switch (name) {
        case "home":
          return p.home;
        case "appData":
          return p.appData;
        case "userData":
        case "sessionData":
          return p.userData;
        case "temp":
          return p.temp;
        case "desktop":
          return p.desktop;
        case "documents":
          return p.documents;
        case "downloads":
          return p.downloads;
        case "music":
          return p.music;
        case "pictures":
          return p.pictures;
        case "videos":
          return p.videos;
        case "logs":
          return p.userLogs;
        case "exe":
        case "module":
          return process.execPath;
        case "assets":
          return process.cwd();
        case "crashDumps":
          return `${p.userLogs}/crashes`;
        case "recent":
          throw nativeError("The recent path is unsupported on Electrobun");
      }
    };

    const nativeThemeRef = yield* SubscriptionRef.make<NativeTheme.State>({
      source: "system",
      shouldUseDarkColors: true,
      shouldUseHighContrastColors: false,
      shouldUseInvertedColorScheme: false,
      inForcedColorsMode: false,
      prefersReducedTransparency: false,
    });

    const driver: DesktopDriver = {
      host: "electrobun",
      app: {
        info: Effect.andThen(
          MainContext,
          Effect.try({
            try: () => {
              const cfg = runtime.BuildConfig?.getSync();
              let locale = "en-US";
              try {
                locale = Intl.DateTimeFormat().resolvedOptions().locale;
              } catch {
                // Trimmed ICU/locale builds may omit Intl locale data.
              }
              return {
                name: options.appInfo?.name ?? "Electrobun",
                version: options.appInfo?.version ?? "0.0.0",
                locale,
                localeCountryCode: "",
                systemLocale: locale,
                preferredLanguages: [locale],
                packaged: cfg?.isPackaged ?? false,
                appPath: process.cwd(),
                hardwareAcceleration: true,
              };
            },
            catch: (cause) => nativeError("Could not read application info", cause),
          }),
        ),
        path: (name) =>
          Effect.andThen(
            MainContext,
            Effect.try({
              try: () => resolvePath(decodePathName(name)),
              catch: (cause) =>
                cause instanceof SewedError ? cause : protocolError("Invalid path name", cause),
            }),
          ),
        rendererUrl: (name = "main") =>
          Effect.andThen(
            MainContext,
            Effect.try({
              try: () => {
                if (
                  name === "" ||
                  isAbsolute(name) ||
                  name.includes("\\") ||
                  name.includes("\0") ||
                  name
                    .split("/")
                    .some((segment) => segment === "" || segment === "." || segment === "..")
                ) {
                  throw protocolError(`Invalid renderer surface name: ${name}`);
                }
                const override = options.renderers?.[name];
                if (override !== undefined) {
                  return typeof override === "string" ? new URL(override) : override;
                }
                const envUrl = process.env["SEWED_RENDERER_URL"];
                if (typeof envUrl === "string" && envUrl.length > 0) {
                  const base = new URL(envUrl);
                  if (name === "main" || name === "mainview" || name === "mainview/index.html") {
                    return base;
                  }
                  return new URL(name.endsWith(".html") ? name : `${name}/index.html`, base);
                }
                const viewPath =
                  name === "main"
                    ? "mainview/index.html"
                    : name.includes("/")
                      ? name
                      : `${name}/index.html`;
                return Renderer.view(viewPath).url;
              },
              catch: (cause) =>
                cause instanceof SewedError
                  ? cause
                  : protocolError("Could not resolve Electrobun renderer URL", cause),
            }),
          ),
        assetUrl: (assetPath) =>
          Effect.andThen(
            MainContext,
            Effect.try({
              try: () => {
                if (
                  assetPath === "" ||
                  isAbsolute(assetPath) ||
                  assetPath.includes("\\") ||
                  assetPath.includes("\0") ||
                  assetPath
                    .split("/")
                    .some((segment) => segment === "" || segment === "." || segment === "..")
                ) {
                  throw protocolError(`Invalid Electrobun asset path: ${assetPath}`);
                }
                const bunDir = resolve(
                  options.assetsDir ??
                    resolve(dirname(process.execPath), "..", "Resources", "app", "bun"),
                );
                const bases = [bunDir, process.cwd()];
                const hasExt = /\.[a-z0-9]+$/i.test(assetPath);
                const candidates = hasExt
                  ? [assetPath]
                  : [assetPath, `${assetPath}.cjs`, `${assetPath}.mjs`, `${assetPath}.js`];
                for (const base of bases) {
                  for (const rel of candidates) {
                    const target = resolve(base, rel);
                    const check = relative(base, target);
                    if (
                      check !== ".." &&
                      !check.startsWith(`..${sep}`) &&
                      !isAbsolute(check) &&
                      existsSync(target)
                    ) {
                      return new URL(pathToFileURL(target).href);
                    }
                  }
                }
                const target = resolve(bunDir, hasExt ? assetPath : `${assetPath}.cjs`);
                return new URL(pathToFileURL(target).href);
              },
              catch: (cause) =>
                cause instanceof SewedError
                  ? cause
                  : protocolError("Could not resolve Electrobun asset URL", cause),
            }),
          ),
        quit: Effect.andThen(
          MainContext,
          Effect.try({
            try: () => {
              appQuitGate.request();
            },
            catch: (cause) => nativeError("Could not quit application", cause),
          }),
        ),
        exit: (code) =>
          Effect.andThen(
            MainContext,
            Effect.gen(function* () {
              const valid = yield* Effect.try({
                try: () => decodeExitCode(code),
                catch: (cause) => protocolError("Invalid exit code", cause),
              });
              if (!approveQuit(valid)) {
                return yield* new SewedError({
                  code: "Closed",
                  message: "The application is already exiting",
                });
              }
              return yield* Effect.never;
            }),
          ),
        terminate: (code) => {
          const valid = decodeExitCode(code);
          runtime.Utils.quit(valid);
          process.exit(valid);
        },
        menu: (menuOptions) =>
          makeManagedMenu(
            "Application menu",
            decodeAppMenuOptions,
            "application-menu-clicked",
            (handler) => {
              runtime.ApplicationMenu.on("application-menu-clicked", handler);
            },
            (config) => runtime.ApplicationMenu.setApplicationMenu(config),
            () => appMenuHeld,
            (held) => {
              appMenuHeld = held;
            },
            menuOptions,
          ),
        dock: {
          setBadge: (text) =>
            Effect.andThen(
              MainContext,
              Effect.try({
                try: () => {
                  if (!runtime.Dock.isSupported()) {
                    throw nativeError("The dock is unavailable on this platform");
                  }
                  runtime.Dock.setBadge(text);
                },
                catch: (cause) => nativeError("Could not set dock badge", cause),
              }),
            ),
          setProgress: (progress) =>
            Effect.andThen(
              MainContext,
              Effect.try({
                try: () => {
                  if (!runtime.Dock.isSupported()) {
                    throw nativeError("The dock is unavailable on this platform");
                  }
                  runtime.Dock.setProgress(progress);
                },
                catch: (cause) => nativeError("Could not set dock progress", cause),
              }),
            ),
          hide: Effect.andThen(
            MainContext,
            Effect.try({
              try: () => {
                runtime.Utils.setDockIconVisible(false);
              },
              catch: (cause) => nativeError("Could not hide dock icon", cause),
            }),
          ),
          show: Effect.andThen(
            MainContext,
            Effect.try({
              try: () => {
                runtime.Utils.setDockIconVisible(true);
              },
              catch: (cause) => nativeError("Could not show dock icon", cause),
            }),
          ),
          visible: Effect.andThen(
            MainContext,
            Effect.try({
              try: () => runtime.Utils.isDockIconVisible(),
              catch: (cause) => nativeError("Could not read dock visibility", cause),
            }),
          ),
          menu: (dockOptions) =>
            makeManagedMenu(
              "Dock menu",
              decodeDockMenuOptions,
              "dock-menu-clicked",
              (handler) => runtime.Dock.on("dock-menu-clicked", handler),
              (config) => {
                if (!runtime.Dock.isSupported()) {
                  throw nativeError("The dock is unavailable on this platform");
                }
                runtime.Dock.setMenu(config);
              },
              () => dockMenuHeld,
              (held) => {
                dockMenuHeld = held;
              },
              dockOptions,
            ),
        },
        launches: launches.stream,
        activations: activations.stream,
        decide: (decidable, decider) =>
          Effect.andThen(
            MainContext,
            DesktopBridge.DecisionRegistry.decide(appRegistry, {
              isClosed: () => shuttingDown,
            })(decidable, decider),
          ),
        windows: Effect.andThen(
          MainContext,
          Effect.sync(() =>
            [...liveWindows.entries()].map(([id, entry]) => windowEntryOf(id, entry)),
          ),
        ),
        window: (id) =>
          Effect.andThen(
            MainContext,
            Effect.sync(() => liveWindows.get(id)?.handle ?? null),
          ),
        focusedWindow: Effect.andThen(
          MainContext,
          Effect.sync(() => {
            if (focusedWindowId === undefined) {
              return null;
            }
            const entry = liveWindows.get(focusedWindowId);
            return entry === undefined ? null : windowEntryOf(focusedWindowId, entry);
          }),
        ),
        windowsCreated: windowsCreated.stream,
        willQuit: willQuit.stream,
      },
      windows: {
        make: (winOptions: WindowOptions = {}) =>
          Effect.gen(function* () {
            yield* MainContext;
            const id = `win_${randomUUID()}`;
            const parentScope = yield* Effect.scope;
            const lifetime = yield* Scope.fork(parentScope);
            const start = yield* Effect.try({ try: ensureServer, catch: startupFailure });
            const server =
              start._tag === "Starting"
                ? yield* Effect.tryPromise({
                    try: () => awaitServer(start.pending),
                    catch: startupFailure,
                  })
                : start.server;

            const packetSink: { send?: (connection: string, error: string) => void } = {};
            const bridge = yield* DesktopBridge.make({
              surfaceId: id,
              onPacket: (packet) => {
                packetSink.send?.(packet.connection, packet.error);
              },
            }).pipe(Scope.provide(lifetime));

            const registered = server.register(bridge);
            packetSink.send = registered.sendPacket;
            const preload = generatePreloadScript(server.port, registered.token);

            const surrounding = yield* Effect.context<never>();
            const closed = yield* Deferred.make<void>();
            const stateObservers = makeBroadcaster<WindowControls.State>("Electrobun window state");
            const zoomObservers = makeBroadcaster<WebContents.Zoom>("Electrobun zoom");
            const audioObservers = makeBroadcaster<WebContents.Audio>("Electrobun audio");
            const historyObservers = makeBroadcaster<WebContents.History>("Electrobun history");
            const downloadObservers = makeBroadcaster<DownloadEvent>("Electrobun downloads");
            const windowRegistry = DesktopBridge.DecisionRegistry.make({
              owner: "window" as const,
            });
            const contentsRegistry = DesktopBridge.DecisionRegistry.make({
              owner: "contents" as const,
            });

            let phase: "Open" | "Approved" | "Closed" = "Open";
            const isClosed = () => phase === "Closed";
            let focused = winOptions.show !== false;
            let currentUrl = "about:blank";
            let title = winOptions.title ?? "";
            let lastFind: { readonly text: string; readonly matchCase: boolean } | undefined;

            const titleBarStyle =
              winOptions.titleBarStyle ?? (winOptions.frame === false ? "hidden" : "default");

            const native = yield* Effect.try({
              try: () =>
                new runtime.BrowserWindow({
                  title,
                  url: null,
                  html: null,
                  preload,
                  frame: {
                    ...(winOptions.x === undefined ? null : { x: winOptions.x }),
                    ...(winOptions.y === undefined ? null : { y: winOptions.y }),
                    width: winOptions.width ?? 800,
                    height: winOptions.height ?? 600,
                  },
                  hidden: winOptions.show === false,
                  titleBarStyle,
                  transparent: winOptions.transparent ?? false,
                  sandbox: false,
                  ...(options.renderer === undefined ? null : { renderer: options.renderer }),
                }),
              catch: (cause) => nativeError("Could not create Electrobun window", cause),
            });

            if (winOptions.alwaysOnTop === true) {
              native.setAlwaysOnTop(true);
            }
            if (winOptions.fullScreen === true) {
              native.setFullScreen(true);
            }

            const snapshotState = (): WindowControls.State => {
              const frame = native.getFrame();
              const bounds = {
                x: frame.x,
                y: frame.y,
                width: frame.width,
                height: frame.height,
              };
              return {
                bounds,
                normalBounds: bounds,
                contentBounds: bounds,
                visible: native.isVisible(),
                focused,
                minimized: native.isMinimized(),
                maximized: native.isMaximized(),
                fullScreen: native.isFullScreen(),
                simpleFullScreen: false,
                title,
                alwaysOnTop: native.isAlwaysOnTop(),
                opacity: 1,
                resizable: winOptions.resizable ?? true,
                movable: winOptions.movable ?? true,
                minimizable: winOptions.minimizable ?? true,
                maximizable: winOptions.maximizable ?? true,
                closable: winOptions.closable ?? true,
                fullScreenable: winOptions.fullScreenable ?? true,
                menuBarVisible: titleBarStyle === "default",
                kiosk: false,
              };
            };

            const publishState = () => {
              if (!isClosed() && stateObservers.hasObservers()) {
                stateObservers.publish(snapshotState());
              }
            };

            const closeNative = () => {
              phase = "Approved";
              try {
                native.close();
              } catch (error) {
                if (phase === "Approved") {
                  phase = "Open";
                }
                throw error;
              }
            };

            const windowCloseGate = DesktopBridge.CloseGate.make(
              () => {
                if (isClosed()) {
                  return false;
                }
                if (
                  liveWindows.size === 1 &&
                  liveWindows.has(id) &&
                  !shuttingDown &&
                  appRegistry.resolveSync(Decidables.App.LastWindowClosed, {}) === "quit"
                ) {
                  cleanupActiveWindowsTrays();
                }
                closeNative();
                return true;
              },
              windowRegistry,
              Decidables.Window.Close,
              { windowId: id },
              "allow",
            );

            const finishClose = () => {
              if (isClosed()) {
                return;
              }
              phase = "Closed";
              liveWindows.delete(id);
              if (focusedWindowId === id) {
                focusedWindowId = undefined;
              }
              registered.unregister();
              Deferred.doneUnsafe(closed, Effect.void);
              stateObservers.finish();
              zoomObservers.finish();
              audioObservers.finish();
              historyObservers.finish();
              downloadObservers.finish();
              Effect.runForkWith(surrounding)(
                windowCloseGate.close().pipe(Effect.andThen(Scope.close(lifetime, Exit.void))),
              );
              if (
                liveWindows.size === 0 &&
                !shuttingDown &&
                appRegistry.resolveSync(Decidables.App.LastWindowClosed, {}) === "quit"
              ) {
                appQuitGate.request();
              }
            };

            const onWillClose = (raw: unknown) => {
              if (phase !== "Open") {
                return;
              }
              if (isCancelableEvent(raw)) {
                raw.response = { allow: false };
              }
              windowCloseGate.request();
            };

            const onClose = () => {
              finishClose();
            };
            const onFocus = () => {
              focused = true;
              focusedWindowId = id;
              const entry = liveWindows.get(id);
              if (entry !== undefined) {
                entry.focused = true;
              }
              publishState();
            };
            const onBlur = () => {
              focused = false;
              if (focusedWindowId === id) {
                focusedWindowId = undefined;
              }
              const entry = liveWindows.get(id);
              if (entry !== undefined) {
                entry.focused = false;
              }
              publishState();
            };
            const onGeometry = () => {
              publishState();
            };

            native.on("will-close", onWillClose);
            native.on("close", onClose);
            native.on("focus", onFocus);
            native.on("blur", onBlur);
            native.on("resize", onGeometry);
            native.on("move", onGeometry);

            const webview = native.webview;
            webview.on("will-navigate", () => {
              bridge.navigated(false);
            });
            webview.on("did-navigate", (raw) => {
              const detail = readEventDataString(raw, "detail");
              if (detail !== undefined && detail.length > 0) {
                currentUrl = detail;
              }
              historyObservers.publish({
                index: 0,
                entries: [{ url: currentUrl, title }],
                canGoBack: false,
                canGoForward: false,
              });
            });
            webview.on("did-navigate-in-page", (raw) => {
              const detail = readEventDataString(raw, "detail");
              if (detail !== undefined && detail.length > 0) {
                currentUrl = detail;
                bridge.navigated(true, detail);
              }
            });
            const download = (raw: unknown) => {
              const data =
                isRecord(raw) && isRecord(raw.data) ? raw.data : isRecord(raw) ? raw : {};
              const url = typeof data.url === "string" ? data.url : currentUrl;
              const info =
                typeof data.totalBytes === "number" && Number.isFinite(data.totalBytes)
                  ? { url, totalBytes: data.totalBytes }
                  : { url };
              return { data, info };
            };
            webview.on("download-started", (raw) => {
              const { data, info } = download(raw);
              downloadObservers.publish({
                kind: "started",
                ...info,
                ...(typeof data.filename === "string" ? { filename: data.filename } : null),
              });
            });
            webview.on("download-progress", (raw) => {
              const { data, info } = download(raw);
              const receivedBytes =
                typeof data.receivedBytes === "number" && Number.isFinite(data.receivedBytes)
                  ? data.receivedBytes
                  : typeof data.progress === "number" && Number.isFinite(data.progress)
                    ? data.progress
                    : 0;
              downloadObservers.publish({ kind: "progress", ...info, receivedBytes });
            });
            webview.on("download-completed", (raw) => {
              const { data, info } = download(raw);
              const path = typeof data.path === "string" ? data.path : data.savePath;
              downloadObservers.publish({
                kind: "completed",
                ...info,
                ...(typeof path === "string" ? { path } : null),
              });
            });
            webview.on("download-failed", (raw) => {
              const { data, info } = download(raw);
              const error =
                typeof data.error === "string" && data.error.length > 0
                  ? data.error
                  : "Download failed";
              downloadObservers.publish({ kind: "failed", url: info.url, error });
            });

            yield* Scope.addFinalizer(
              lifetime,
              Effect.sync(() => {
                if (!isClosed()) {
                  try {
                    closeNative();
                  } catch {
                    // Window may already be closed.
                  }
                  finishClose();
                }
              }),
            );

            const ensureOpen = <A>(
              message: string,
              run: () => A,
            ): Effect.Effect<A, SewedError, MainContext> =>
              Effect.andThen(
                MainContext,
                Effect.suspend(() =>
                  isClosed()
                    ? Effect.fail(new SewedError({ code: "Closed", message: "Window is closed" }))
                    : Effect.try({
                        try: run,
                        catch: (cause) => nativeError(message, cause),
                      }),
                ),
              );

            const handle: WindowHandle = {
              id,
              show: ensureOpen("Could not show window", () => {
                native.show();
                publishState();
              }),
              showInactive: ensureOpen("Could not show window", () => {
                native.showInactive();
                publishState();
              }),
              hide: ensureOpen("Could not hide window", () => {
                native.hide();
                publishState();
              }),
              focus: ensureOpen("Could not focus window", () => {
                native.activate();
                focused = true;
                focusedWindowId = id;
                publishState();
              }),
              minimize: ensureOpen("Could not minimize window", () => {
                native.minimize();
                publishState();
              }),
              maximize: ensureOpen("Could not maximize window", () => {
                native.maximize();
                publishState();
              }),
              restore: ensureOpen("Could not restore window", () => {
                if (native.isMinimized()) {
                  native.unminimize();
                } else if (native.isMaximized()) {
                  native.unmaximize();
                }
                publishState();
              }),
              close: ensureOpen("Could not close window", () => {
                native.requestClose();
              }),
              destroy: ensureOpen("Could not destroy window", () => {
                closeNative();
                finishClose();
              }),
              setBounds: (update) =>
                Effect.gen(function* () {
                  yield* MainContext;
                  const valid = yield* Effect.try({
                    try: () => decodeBoundsUpdate(update),
                    catch: (cause) => protocolError("Invalid bounds update", cause),
                  });
                  yield* ensureOpen("Could not set window bounds", () => {
                    const current = native.getFrame();
                    native.setFrame(
                      valid.x ?? current.x,
                      valid.y ?? current.y,
                      valid.width ?? current.width,
                      valid.height ?? current.height,
                    );
                    publishState();
                  });
                }),
              setFullScreen: (fullScreen) =>
                ensureOpen("Could not change fullscreen state", () => {
                  native.setFullScreen(fullScreen);
                  publishState();
                }),
              setSimpleFullScreen: (fullScreen) =>
                ensureOpen("Could not change fullscreen state", () => {
                  native.setFullScreen(fullScreen);
                  publishState();
                }),
              setTitle: (nextTitle) =>
                ensureOpen("Could not set window title", () => {
                  title = nextTitle;
                  native.setTitle(nextTitle);
                  publishState();
                }),
              setAlwaysOnTop: (alwaysOnTop) =>
                ensureOpen("Could not set always-on-top", () => {
                  native.setAlwaysOnTop(alwaysOnTop);
                  publishState();
                }),
              setOpacity: () =>
                Effect.andThen(
                  MainContext,
                  Effect.fail(
                    nativeError("Window opacity is not exposed by Electrobun BrowserWindow"),
                  ),
                ),
              setProgress: (progress) =>
                Effect.andThen(
                  MainContext,
                  Effect.try({
                    try: () => {
                      if (!runtime.Dock.isSupported()) {
                        throw nativeError("Progress indicator is unavailable on this platform");
                      }
                      runtime.Dock.setProgress(progress < 0 ? null : progress);
                    },
                    catch: (cause) => nativeError("Could not set progress", cause),
                  }),
                ),
              flash: () =>
                Effect.andThen(
                  MainContext,
                  Effect.fail(
                    nativeError("Window frame flashing is not exposed by Electrobun BrowserWindow"),
                  ),
                ),
              setBackgroundColor: () => ensureOpen("Window is closed", () => undefined),
              setTitleBarOverlay: () => ensureOpen("Window is closed", () => undefined),
              setMenuBarVisibility: () => ensureOpen("Window is closed", () => undefined),
              center: ensureOpen("Could not center window", () => {
                native.center();
                publishState();
              }),
              current: ensureOpen("Could not read window state", snapshotState),
              state: Stream.concat(
                Stream.fromEffect(ensureOpen("Could not read window state", snapshotState)),
                stateObservers.stream,
              ),
              closed: Effect.andThen(MainContext, Effect.sync(isClosed)),
              awaitClosed: Effect.andThen(MainContext, Deferred.await(closed)),
              decide: (decidable, decider) =>
                Effect.andThen(
                  MainContext,
                  DesktopBridge.DecisionRegistry.decide(windowRegistry, {
                    isClosed,
                  })(decidable, decider),
                ),
              webContents: {
                load: (entry, loadOptions) =>
                  Effect.gen(function* () {
                    yield* MainContext;
                    if (isClosed()) {
                      return yield* new SewedError({ code: "Closed", message: "Window is closed" });
                    }
                    const bindings = loadOptions?.bindings ?? [];
                    const declared = new Set(entry.bindings.map((item) => item.key));
                    const provided = new Set(bindings.map((item) => item.slot.key));
                    if (
                      declared.size !== provided.size ||
                      [...declared].some((key) => !provided.has(key))
                    ) {
                      return yield* protocolError(
                        "Window bindings do not match the renderer entry",
                      );
                    }
                    bridge.configure(entry.url, bindings);
                    currentUrl = entry.url.href;
                    yield* ensureOpen("Could not load renderer document", () => {
                      if (entry.url.protocol === "data:") {
                        const comma = entry.url.href.indexOf(",");
                        const header = entry.url.href.slice(0, comma);
                        const body = entry.url.href.slice(comma + 1);
                        const html = header.includes(";base64")
                          ? Buffer.from(body, "base64").toString("utf8")
                          : decodeURIComponent(body);
                        webview.loadHTML(html);
                      } else {
                        webview.loadURL(entry.url.href);
                      }
                    });
                  }),
                reload: ensureOpen("Could not reload webview", () => {
                  if (currentUrl !== "about:blank") {
                    webview.loadURL(currentUrl);
                  }
                }),
                url: ensureOpen("Could not read webview URL", () => webview.url ?? currentUrl),
                capture: (captureOptions) =>
                  ensureOpen("Could not capture window contents", () => {
                    const frame = native.getFrame();
                    const rect =
                      captureOptions?.rect === undefined
                        ? {
                            x: Math.round(frame.x),
                            y: Math.round(frame.y),
                            width: Math.max(1, Math.round(frame.width)),
                            height: Math.max(1, Math.round(frame.height)),
                          }
                        : {
                            x: Math.round(frame.x + captureOptions.rect.x),
                            y: Math.round(frame.y + captureOptions.rect.y),
                            width: Math.max(1, Math.round(captureOptions.rect.width)),
                            height: Math.max(1, Math.round(captureOptions.rect.height)),
                          };
                    const bytes = runtime.Screen.captureRegion(rect);
                    if (bytes === null || bytes.byteLength === 0) {
                      throw nativeError("Screen region capture returned no image data");
                    }
                    const png = readPngDimensions(bytes);
                    const scaleFactor = (() => {
                      try {
                        const primary = runtime.Screen.getPrimaryDisplay();
                        return Number.isFinite(primary.scaleFactor) && primary.scaleFactor > 0
                          ? primary.scaleFactor
                          : 1;
                      } catch {
                        return 1;
                      }
                    })();
                    return {
                      bytes,
                      width: png?.width ?? rect.width,
                      height: png?.height ?? rect.height,
                      scaleFactor,
                    };
                  }),
                downloads: downloadObservers.stream,
                setNavigationRules: (rules) =>
                  ensureOpen("Could not set navigation rules", () => {
                    webview.setNavigationRules([...rules]);
                  }),
                decide: (decidable, decider) =>
                  Effect.andThen(
                    MainContext,
                    DesktopBridge.DecisionRegistry.decide(contentsRegistry, {
                      isClosed,
                    })(decidable, decider),
                  ),
                zoom: Stream.concat(
                  Stream.fromEffect(
                    ensureOpen("Could not read zoom factor", () => ({
                      factor: webview.getPageZoom(),
                    })),
                  ),
                  zoomObservers.stream,
                ),
                setZoom: (factor) =>
                  ensureOpen("Could not set zoom factor", () => {
                    webview.setPageZoom(factor);
                    zoomObservers.publish({ factor });
                  }),
                audio: Stream.concat(
                  Stream.fromEffect(
                    ensureOpen("Could not read audio state", () => ({
                      audible: false,
                      muted: false,
                    })),
                  ),
                  audioObservers.stream,
                ),
                setAudioMuted: () =>
                  Effect.andThen(
                    MainContext,
                    Effect.fail(
                      nativeError("Audio muting is not exposed by Electrobun BrowserView"),
                    ),
                  ),
                history: Stream.concat(
                  Stream.fromEffect(
                    ensureOpen("Could not read navigation history", () => ({
                      index: 0,
                      entries: [{ url: currentUrl, title }],
                      canGoBack: false,
                      canGoForward: false,
                    })),
                  ),
                  historyObservers.stream,
                ),
                back: ensureOpen("Could not navigate back", () => {
                  webview.executeJavascript("history.back()");
                  return {
                    status: "ready" as const,
                    url: currentUrl,
                    processId: process.pid,
                    httpStatus: 200,
                  };
                }),
                forward: ensureOpen("Could not navigate forward", () => {
                  webview.executeJavascript("history.forward()");
                  return {
                    status: "ready" as const,
                    url: currentUrl,
                    processId: process.pid,
                    httpStatus: 200,
                  };
                }),
                find: (text, findOptions) =>
                  Effect.gen(function* () {
                    const matchCase = findOptions?.matchCase ?? false;
                    yield* ensureOpen("Could not search in page", () => {
                      lastFind = { text, matchCase };
                      webview.findInPage(text, {
                        forward: findOptions?.forward ?? true,
                        matchCase,
                      });
                    });
                    yield* Effect.addFinalizer(() =>
                      Effect.sync(() => {
                        if (lastFind?.text === text) {
                          lastFind = undefined;
                        }
                        if (!isClosed()) {
                          webview.stopFindInPage();
                        }
                      }),
                    );
                    return {
                      results: Stream.empty,
                      next: (forward = true) =>
                        ensureOpen("Could not step page search", () => {
                          webview.findInPage(text, {
                            forward,
                            matchCase,
                          });
                        }),
                      stop: () =>
                        ensureOpen("Could not stop page search", () => {
                          if (lastFind?.text === text) {
                            lastFind = undefined;
                          }
                          webview.stopFindInPage();
                        }),
                    };
                  }),
                findNext: (forward = true) =>
                  ensureOpen("Could not step page search", () => {
                    if (lastFind === undefined) {
                      throw protocolError("No active page search; call find() first");
                    }
                    webview.findInPage(lastFind.text, {
                      forward,
                      matchCase: lastFind.matchCase,
                    });
                  }),
                stopFind: () =>
                  ensureOpen("Could not stop page search", () => {
                    lastFind = undefined;
                    webview.stopFindInPage();
                  }),
                openDevTools: ensureOpen("Could not open DevTools", () => {
                  webview.openDevTools();
                }),
                closeDevTools: ensureOpen("Could not close DevTools", () => {
                  webview.closeDevTools();
                }),
              },
              dialog: dialogOps,
              menu: {
                popup: showContextMenu,
              },
            };

            const record = { handle, native, token: registered.token, preload, focused };
            liveWindows.set(id, record);
            if (focused) {
              focusedWindowId = id;
            }
            if (windowsCreated.hasObservers()) {
              windowsCreated.publish(windowEntryOf(id, record));
            }
            return handle;
          }),
      },
      dialog: dialogOps,
      tray: {
        make: (trayOptions) =>
          Effect.gen(function* () {
            yield* MainContext;
            const valid = yield* Effect.try({
              try: () => decodeTrayOptions(trayOptions),
              catch: (cause) => protocolError("Invalid tray options", cause),
            });
            const image = makeTrayImage();
            const events = makeBroadcaster<Tray.Event>("Electrobun tray");
            type NativeTray = Pick<
              ElectrobunTray,
              "remove" | "setImage" | "setVisible" | "getBounds"
            >;
            let state: "Creating" | NativeTray | "Closed" = "Creating";
            const dispose = () => {
              if (typeof state === "string") {
                return;
              }
              const tray = state;
              state = "Closed";
              activeWindowsTrays.delete(dispose);
              events.finish();
              try {
                tray.remove();
              } catch {
                // Process shutdown may already have removed the native tray.
              } finally {
                image.dispose();
              }
            };
            const acquire = <T extends NativeTray>(create: (path: string) => T) =>
              Effect.acquireRelease(
                Effect.try({
                  try: () => {
                    const tray = image.install(valid.icon, create);
                    state = tray;
                    return tray;
                  },
                  catch: (cause) => nativeError("Could not create tray", cause),
                }),
                () => Effect.sync(dispose),
              );
            const ensure = <A>(message: string, run: () => A) =>
              Effect.andThen(
                MainContext,
                Effect.suspend(() =>
                  state === "Closed"
                    ? Effect.fail(new SewedError({ code: "Closed", message: "Tray is closed" }))
                    : Effect.try({ try: run, catch: (cause) => nativeError(message, cause) }),
                ),
              );
            const handle = (
              tray: NativeTray,
              title: (value: string) => void,
              applyMenu: (menu: Tray.MenuOptions | null) => void,
            ): TrayHandle => ({
              setTooltip: (text) => ensure("Could not set tray tooltip", () => title(text)),
              setTitle: (text) => ensure("Could not set tray title", () => title(text)),
              setImage: (icon) =>
                ensure("Could not set tray image", () => {
                  image.install(icon, (path) => tray.setImage(path));
                }),
              setMenu: (menu) =>
                ensure(
                  menu === null ? "Could not clear tray menu" : "Could not set tray menu",
                  () => {
                    if (menu === null) {
                      return applyMenu(null);
                    }
                    let decoded: Tray.MenuOptions;
                    try {
                      decoded = decodeTrayMenuOptions(menu);
                    } catch (error) {
                      throw protocolError("Invalid tray menu", error);
                    }
                    applyMenu(decoded);
                  },
                ),
              setVisible: (visible) =>
                ensure("Could not change tray visibility", () => tray.setVisible(visible)),
              bounds: ensure("Could not read tray bounds", () => ({ ...tray.getBounds() })),
              events: events.stream,
            });

            if (canUseWindowsNativeTray(runtime.Tray)) {
              let windowsMenu: ReadonlyArray<WindowsMenuItem> | null =
                valid.menu === undefined ? null : toWindowsMenuItems(valid.menu.items);
              const tray = yield* acquire((path) =>
                createWindowsNativeTray({
                  title: valid.tooltip ?? "",
                  imagePath: path,
                  menu: windowsMenu,
                  onEvent: (event) => {
                    if (state === "Closed") {
                      return;
                    }
                    if (event.kind !== "menu-selection") {
                      return events.publish({ kind: event.kind });
                    }
                    if (windowsMenu === null) {
                      return;
                    }
                    const updated = updateWindowsMenuSelection(windowsMenu, event.id);
                    if (updated === undefined) {
                      return;
                    }
                    if (updated.items !== windowsMenu) {
                      windowsMenu = updated.items;
                      try {
                        tray.setMenu(windowsMenu);
                      } catch {
                        // The tray may already be closing.
                      }
                    }
                    events.publish({ kind: "menu-selection", selection: updated.selection });
                  },
                }),
              );
              activeWindowsTrays.add(dispose);
              return handle(
                tray,
                (value) => tray.setTooltip(value),
                (menu) => {
                  const next = menu === null ? null : toWindowsMenuItems(menu.items);
                  tray.setMenu(next);
                  windowsMenu = next;
                },
              );
            }

            const tray = yield* acquire((path) => {
              const created = new runtime.Tray({
                title: valid.tooltip ?? "",
                image: path,
                ...(valid.template === undefined ? null : { template: valid.template }),
              });
              // Electrobun signals a native creation failure with id zero.
              if (!created.id) {
                throw nativeError("Could not create tray");
              }
              return created;
            });
            let menuState: { prefix: string; tracked: Map<string, TrackedMenuItem> } | undefined;
            const applyMenu = (menu: Tray.MenuOptions | null) => {
              if (menu === null) {
                tray.setMenu([]);
                menuState = undefined;
                return;
              }
              const prefix = `tray:${randomUUID()}`;
              const { config, tracked } = translateMenu(menu.items, prefix);
              tray.setMenu(config);
              menuState = { prefix, tracked };
            };
            yield* Effect.try({
              try: () => {
                if (valid.menu !== undefined) {
                  applyMenu(valid.menu);
                }
                tray.on("tray-clicked", (raw) => {
                  if (state === "Closed") {
                    return;
                  }
                  const action = isRecord(raw) && isRecord(raw.data) ? raw.data.action : undefined;
                  if (menuState && typeof action === "string" && action.length > 0) {
                    const selection = selectionFromAction(
                      action,
                      menuState.prefix,
                      menuState.tracked,
                    );
                    if (selection !== undefined) {
                      return events.publish({ kind: "menu-selection", selection });
                    }
                  }
                  events.publish({ kind: "click" });
                });
              },
              catch: (cause) => nativeError("Could not configure tray", cause),
            });
            return handle(tray, (value) => tray.setTitle(value), applyMenu);
          }),
      },
      screen: {
        primary: Effect.andThen(
          MainContext,
          Effect.try({
            try: () => toSewedDisplay(runtime.Screen.getPrimaryDisplay()),
            catch: (cause) => nativeError("Could not read primary display", cause),
          }),
        ),
        all: Effect.andThen(
          MainContext,
          Effect.try({
            try: () => runtime.Screen.getAllDisplays().map(toSewedDisplay),
            catch: (cause) => nativeError("Could not read displays", cause),
          }),
        ),
        cursor: Effect.andThen(
          MainContext,
          Effect.try({
            try: () => ({ ...runtime.Screen.getCursorScreenPoint() }),
            catch: (cause) => nativeError("Could not read cursor point", cause),
          }),
        ),
        changes: Stream.empty,
      },
      globalShortcut: {
        register: (accelerator) =>
          Effect.gen(function* () {
            yield* MainContext;
            const value = yield* Effect.try({
              try: () => decodeAccelerator(accelerator),
              catch: (cause) => protocolError("Invalid global shortcut accelerator", cause),
            });
            const presses = makeBroadcaster<void>("Electrobun global shortcut");
            yield* Effect.acquireRelease(
              Effect.try({
                try: () => {
                  if (runtime.GlobalShortcut.isRegistered(value)) {
                    throw nativeError("Global shortcut is already registered");
                  }
                  if (!runtime.GlobalShortcut.register(value, () => presses.publish(undefined))) {
                    throw nativeError("Global shortcut is unavailable or invalid");
                  }
                  return value;
                },
                catch: (cause) => nativeError("Could not register global shortcut", cause),
              }),
              (registeredAccelerator) =>
                Effect.sync(() => {
                  presses.finish();
                  runtime.GlobalShortcut.unregister(registeredAccelerator);
                }),
            );
            return presses.stream;
          }),
        isRegistered: (accelerator) =>
          Effect.andThen(
            MainContext,
            Effect.try({
              try: () => runtime.GlobalShortcut.isRegistered(decodeAccelerator(accelerator)),
              catch: (cause) =>
                cause instanceof SewedError
                  ? cause
                  : nativeError("Could not check global shortcut", cause),
            }),
          ),
      },
      clipboard: {
        read: (format) =>
          Effect.andThen(
            MainContext,
            Effect.try({
              try: (): Clipboard.Content | null => {
                const valid = decodeClipboardFormat(format);
                if (valid === "text") {
                  const text = runtime.Utils.clipboardReadText();
                  return text === null || text === "" ? null : { kind: "text", text };
                }
                if (valid === "image") {
                  const png = runtime.Utils.clipboardReadImage();
                  return png === null || png.byteLength === 0 ? null : { kind: "image", png };
                }
                throw nativeError(`Clipboard format "${valid}" is not exposed by Electrobun Utils`);
              },
              catch: (cause) =>
                cause instanceof SewedError ? cause : nativeError("Clipboard read failed", cause),
            }),
          ),
        write: (content) =>
          Effect.andThen(
            MainContext,
            Effect.try({
              try: () => {
                const valid = decodeClipboardContent(content);
                if (valid.kind === "text") {
                  runtime.Utils.clipboardWriteText(valid.text);
                  return;
                }
                if (valid.kind === "image") {
                  runtime.Utils.clipboardWriteImage(valid.png);
                  return;
                }
                throw nativeError(
                  `Clipboard format "${valid.kind}" is not exposed by Electrobun Utils`,
                );
              },
              catch: (cause) =>
                cause instanceof SewedError ? cause : nativeError("Clipboard write failed", cause),
            }),
          ),
        formats: Effect.andThen(
          MainContext,
          Effect.try({
            try: (): ReadonlyArray<Clipboard.Format> => {
              const raw = runtime.Utils.clipboardAvailableFormats();
              const found: Array<Clipboard.Format> = [];
              for (const format of raw) {
                if (
                  format === "text" ||
                  format === "image" ||
                  format === "html" ||
                  format === "rtf"
                ) {
                  found.push(format);
                }
              }
              return found;
            },
            catch: (cause) => nativeError("Could not read clipboard formats", cause),
          }),
        ),
        clear: Effect.andThen(
          MainContext,
          Effect.try({
            try: () => {
              runtime.Utils.clipboardClear();
            },
            catch: (cause) => nativeError("Could not clear clipboard", cause),
          }),
        ),
      },
      shell: {
        openExternal: (href) =>
          Effect.andThen(
            MainContext,
            Effect.try({
              try: () => {
                if (!runtime.Utils.openExternal(href)) {
                  throw nativeError(`Could not open external URL: ${href}`);
                }
              },
              catch: (cause) => nativeError("Shell openExternal failed", cause),
            }),
          ),
        openPath: (target) =>
          Effect.andThen(
            MainContext,
            Effect.try({
              try: () => {
                const opened = runtime.Utils.openPath(target);
                return { opened, message: opened ? "" : `Could not open path: ${target}` };
              },
              catch: (cause) => nativeError("Shell openPath failed", cause),
            }),
          ),
        showItemInFolder: (target) =>
          Effect.andThen(
            MainContext,
            Effect.try({
              try: () => {
                runtime.Utils.showItemInFolder(target);
              },
              catch: (cause) => nativeError("Shell showItemInFolder failed", cause),
            }),
          ),
        trashItem: (target) =>
          Effect.andThen(
            MainContext,
            Effect.try({
              try: () => {
                runtime.Utils.moveToTrash(target);
              },
              catch: (cause) => nativeError("Shell trashItem failed", cause),
            }),
          ),
        beep: Effect.andThen(
          MainContext,
          Effect.fail(nativeError("System beep is not exposed by Electrobun Utils")),
        ),
      },
      notification: {
        supported: Effect.andThen(MainContext, Effect.succeed(true)),
        show: (notificationOptions): Stream.Stream<Notification.Event, SewedError, MainContext> =>
          Stream.callback<Notification.Event, SewedError, MainContext>(
            (queue) =>
              Effect.gen(function* () {
                yield* MainContext;
                const valid = yield* Effect.try({
                  try: () => decodeNotificationOptions(notificationOptions),
                  catch: (cause) => protocolError("Invalid notification options", cause),
                });
                const id = yield* Effect.try({
                  try: () =>
                    runtime.Utils.showNotification({
                      title: valid.title,
                      ...(valid.body === undefined ? null : { body: valid.body }),
                      ...(valid.subtitle === undefined ? null : { subtitle: valid.subtitle }),
                      ...(valid.silent === undefined ? null : { silent: valid.silent }),
                      ...(valid.id === undefined ? null : { id: valid.id }),
                    }),
                  catch: (cause) => nativeError("Could not show notification", cause),
                });
                Queue.offerUnsafe(queue, { kind: "shown" });
                const unsub = runtime.Utils.onNotificationClick((clicked) => {
                  if (clicked.id === undefined || clicked.id === id) {
                    Queue.offerUnsafe(queue, { kind: "clicked" });
                  }
                });
                yield* Effect.addFinalizer(() =>
                  Effect.sync(() => {
                    unsub();
                  }),
                );
              }).pipe(Effect.catchCause((cause) => Queue.failCause(queue, cause))),
            { bufferSize: 16 },
          ),
      },
      session: {
        defaultSession: Effect.andThen(
          MainContext,
          Effect.try({
            try: () => wrapSession(runtime.Session.defaultSession),
            catch: (cause) => nativeError("Could not acquire default session", cause),
          }),
        ),
        fromPartition: (partition) =>
          Effect.andThen(
            MainContext,
            Effect.try({
              try: () => wrapSession(runtime.Session.fromPartition(partitionStringOf(partition))),
              catch: (cause) => nativeError("Could not acquire browser session", cause),
            }),
          ),
      },
      nativeTheme: {
        current: Effect.andThen(MainContext, SubscriptionRef.get(nativeThemeRef)),
        state: Stream.unwrap(Effect.as(MainContext, SubscriptionRef.changes(nativeThemeRef))),
        setSource: (source: NativeTheme.Source) =>
          Effect.andThen(
            MainContext,
            SubscriptionRef.update(nativeThemeRef, (prev) => ({
              ...prev,
              source,
              shouldUseDarkColors: source === "light" ? false : true,
            })),
          ),
      },
      updater: {
        make: (updaterOptions) =>
          makeElectrobunUpdater(runtime, options.appInfo?.version ?? "0.0.0", updaterOptions),
      },
      utility: {
        spawn: (entry, bindings) =>
          DesktopBridge.spawnSubprocess(entry, bindings, options.utilitySerialization),
      },
    };

    return {
      driver,
      serverPort: async () => {
        const start = ensureServer();
        return (start._tag === "Ready" ? start.server : await awaitServer(start.pending)).port;
      },
      preloadForWindow: (windowId: string) => liveWindows.get(windowId)?.preload,
      tokenForWindow: (windowId: string) => liveWindows.get(windowId)?.token,
    };
  });
