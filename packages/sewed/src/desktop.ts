import { Effect, Layer, Stream } from "effect";
import type { Scope } from "effect";
import type { Rpc } from "effect/rpc";
import type { PathName, WindowEntry } from "./Application.ts";
import type { Bound, Complete, Declaration } from "./Binding.ts";
import { fromHandlers } from "./Capability.ts";
import {
  Content as ClipboardSchemaContent,
  Format as ClipboardSchemaFormat,
  Policy as ClipboardSchemaPolicy,
  capability as clipboardSchemaCapability,
  protocol as clipboardSchemaProtocol,
} from "./Clipboard.ts";
import {
  Change as CookieSchemaChange,
  Cookie as CookieSchemaCookie,
  Details as CookieSchemaDetails,
  Filter as CookieSchemaFilter,
  Policy as CookieSchemaPolicy,
  SameSite as CookieSchemaSameSite,
  capability as cookieSchemaCapability,
  protocol as cookieSchemaProtocol,
} from "./Cookie.ts";
import type { Decidable, Composition, DeciderFor } from "./Decision.ts";
import type {
  OpenOptions,
  OpenResult as DialogSchemaOpenResult,
  SaveOptions,
  SaveResult,
  MessageOptions,
  MessageResult,
} from "./Dialog.ts";
import type { Accelerator } from "./GlobalShortcut.ts";
import type { Request } from "./Launch.ts";
import type { ApplicationOptions, DockOptions } from "./Menu.ts";
import {
  Source as NativeThemeSchemaSource,
  State as NativeThemeSchemaState,
  capability as nativeThemeSchemaCapability,
  protocol as nativeThemeSchemaProtocol,
} from "./NativeTheme.ts";
import type { Options as NativeThemeSchemaOptions } from "./NativeTheme.ts";
import {
  Action as NotificationSchemaAction,
  Event as NotificationSchemaEvent,
  Options as NotificationSchemaOptions,
  Timeout as NotificationSchemaTimeout,
  Urgency as NotificationSchemaUrgency,
  capability as notificationSchemaCapability,
  protocol as notificationSchemaProtocol,
} from "./Notification.ts";
import { entry as rendererEntry } from "./Renderer.ts";
import type { Entry } from "./Renderer.ts";
import type { MainContext } from "./RuntimeContext.ts";
import type { Display, Point, Change as ScreenSchemaChange } from "./Screen.ts";
import type { Partition } from "./SessionPartition.ts";
import type { SewedError } from "./SewedError.ts";
import {
  Grants as ShellSchemaGrants,
  OpenResult as ShellSchemaOpenResult,
  Policy as ShellSchemaPolicy,
  capability as shellSchemaCapability,
  protocol as shellSchemaProtocol,
} from "./Shell.ts";
import type { Options as ShellSchemaOptions } from "./Shell.ts";
import type { Options as TraySchemaOptions } from "./Tray.ts";
import {
  Status as UpdaterSchemaStatus,
  State as UpdaterSchemaState,
  GithubFeed as UpdaterSchemaGithubFeed,
  GenericFeed as UpdaterSchemaGenericFeed,
  HostFeed as UpdaterSchemaHostFeed,
  Feed as UpdaterSchemaFeed,
  capability as updaterSchemaCapability,
  protocol as updaterSchemaProtocol,
  githubReleaseBaseUrl as updaterSchemaGithubReleaseBaseUrl,
  electronUpdateFeedUrl as updaterSchemaElectronUpdateFeedUrl,
} from "./Updater.ts";
import type { Options as UpdaterSchemaOptions } from "./Updater.ts";
import { entry as utilityBaseEntry } from "./Utility.ts";
import type { Entry as UtilityBaseEntry } from "./Utility.ts";
import { operations as clipboardPolicyOperations } from "./internal/ClipboardPolicy.ts";
import { operations as cookiePolicyOperations } from "./internal/CookiePolicy.ts";
import { operations as nativeThemePolicyOperations } from "./internal/NativeThemePolicy.ts";
import { operations as notificationPolicyOperations } from "./internal/NotificationPolicy.ts";
import { operations as shellPolicyOperations } from "./internal/ShellPolicy.ts";
import { updaterNativeLayer } from "./internal/UpdaterRuntime.ts";
import {
  AlwaysOnTopLevel as WindowControlsCoreAlwaysOnTopLevel,
  Bounds as WindowControlsCoreBounds,
  BoundsUpdate as WindowControlsCoreBoundsUpdate,
  Opacity as WindowControlsCoreOpacity,
  Progress as WindowControlsCoreProgress,
  ProgressMode as WindowControlsCoreProgressMode,
  State as WindowControlsCoreState,
  capability as windowControlsCoreCapability,
  protocol as windowControlsCoreProtocol,
  native as windowControlsCoreNative,
} from "./internal/WindowControls.ts";
import { host } from "./Host.ts";
import { DesktopHost } from "./DesktopHost.ts";
import type {
  Activation,
  DesktopContext,
  DesktopDriver,
  DialogOperations,
  DockOperations,
  DownloadEvent,
  HostKind,
  MenuHandle,
  NativeThemeOperations,
  SessionHandle,
  TitleBarOverlayOptions,
  TrayHandle,
  UpdaterHandle,
  UtilityHandle,
  WebContentsHandle,
  WindowHandle,
  WindowOptions,
} from "./DesktopHost.ts";
export * as DesktopBridge from "./DesktopBridge.ts";

export { DesktopHost, host };
export type {
  Bridge,
  BridgeConnection,
  Connection,
  ConnectionBridge,
  Hello,
  Packet,
  PortBridge,
  SessionBridge,
  SessionBridgeOptions,
  Wire,
} from "./DesktopBridge.ts";
export type {
  Activation,
  DesktopContext,
  DesktopDriver,
  DialogOperations,
  DockOperations,
  DownloadEvent,
  HostKind,
  MenuHandle,
  NativeThemeOperations,
  Partition,
  SessionHandle,
  TitleBarOverlayOptions,
  TrayHandle,
  UpdaterHandle,
  UtilityHandle,
  WebContentsHandle,
  WindowHandle,
  WindowOptions,
};

function resolveRenderer<Keys extends string = never>(options?: {
  readonly bindings: ReadonlyArray<Declaration<Keys>>;
}): Effect.Effect<Entry<Keys>, SewedError, DesktopContext>;
function resolveRenderer<Keys extends string = never>(
  name: string,
  options?: { readonly bindings: ReadonlyArray<Declaration<Keys>> },
): Effect.Effect<Entry<Keys>, SewedError, DesktopContext>;
function resolveRenderer<Keys extends string = never>(
  nameOrOptions?: string | { readonly bindings: ReadonlyArray<Declaration<Keys>> },
  maybeOptions?: { readonly bindings: ReadonlyArray<Declaration<Keys>> },
): Effect.Effect<Entry<Keys>, SewedError, DesktopContext> {
  const name = typeof nameOrOptions === "string" ? nameOrOptions : "main";
  const options = typeof nameOrOptions === "string" ? maybeOptions : nameOrOptions;
  return Effect.flatMap(DesktopHost, (driver) =>
    Effect.map(driver.app.rendererUrl(name), (url) =>
      rendererEntry(url, options ?? { bindings: [] }),
    ),
  );
}

/** Portable application lifecycle and inventory operations backed by `DesktopHost`. */
export const App = {
  host: Effect.map(DesktopHost, (driver) => driver.host),
  info: Effect.flatMap(DesktopHost, (driver) => driver.app.info),
  path: (name: PathName): Effect.Effect<string, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.app.path(name)),
  renderer: resolveRenderer,
  asset: (assetPath: string): Effect.Effect<URL, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.app.assetUrl(assetPath)),
  quit: Effect.flatMap(DesktopHost, (driver) => driver.app.quit),
  exit: (code: number): Effect.Effect<never, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.app.exit(code)),
  menu: (
    options: ApplicationOptions,
  ): Effect.Effect<MenuHandle, SewedError, DesktopContext | Scope.Scope> =>
    Effect.flatMap(DesktopHost, (driver) => driver.app.menu(options)),
  dock: {
    setBadge: (text: string): Effect.Effect<void, SewedError, DesktopContext> =>
      Effect.flatMap(DesktopHost, (driver) => driver.app.dock.setBadge(text)),
    setProgress: (progress: number | null): Effect.Effect<void, SewedError, DesktopContext> =>
      Effect.flatMap(DesktopHost, (driver) => driver.app.dock.setProgress(progress)),
    hide: Effect.flatMap(DesktopHost, (driver) => driver.app.dock.hide),
    show: Effect.flatMap(DesktopHost, (driver) => driver.app.dock.show),
    visible: Effect.flatMap(DesktopHost, (driver) => driver.app.dock.visible),
    menu: (
      options: DockOptions,
    ): Effect.Effect<MenuHandle<DockOptions>, SewedError, DesktopContext | Scope.Scope> =>
      Effect.flatMap(DesktopHost, (driver) => driver.app.dock.menu(options)),
  },
  launches: Stream.unwrap(
    Effect.map(DesktopHost, (driver) => driver.app.launches),
  ) as Stream.Stream<Request, SewedError, DesktopContext>,
  activations: Stream.unwrap(
    Effect.map(DesktopHost, (driver) => driver.app.activations),
  ) as Stream.Stream<Activation, SewedError, DesktopContext>,
  decide: <Event, Answer, Timing extends "sync" | "async", R = never>(
    decidable: Decidable<Event, Answer, Timing, Composition, "app">,
    decider: DeciderFor<NoInfer<Event>, NoInfer<Answer>, NoInfer<Timing>, R>,
  ): Effect.Effect<void, SewedError, DesktopContext | Scope.Scope | R> =>
    Effect.flatMap(DesktopHost, (driver) => driver.app.decide(decidable, decider)),
  windows: Effect.flatMap(DesktopHost, (driver) => driver.app.windows),
  window: (id: string): Effect.Effect<WindowHandle | null, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.app.window(id)),
  focusedWindow: Effect.flatMap(DesktopHost, (driver) => driver.app.focusedWindow),
  windowsCreated: Stream.unwrap(
    Effect.map(DesktopHost, (driver) => driver.app.windowsCreated),
  ) as Stream.Stream<WindowEntry, SewedError, DesktopContext>,
  willQuit: Stream.unwrap(
    Effect.map(DesktopHost, (driver) => driver.app.willQuit),
  ) as Stream.Stream<void, SewedError, DesktopContext>,
};

/** Portable native browser window operations backed by `DesktopHost`. */
export const BrowserWindow = {
  make: (
    options?: WindowOptions,
  ): Effect.Effect<WindowHandle, SewedError, DesktopContext | Scope.Scope> =>
    Effect.flatMap(DesktopHost, (driver) => driver.windows.make(options)),
};

/** Portable window-controls capability over any acquired `WindowHandle`. */
export const WindowControls = {
  AlwaysOnTopLevel: WindowControlsCoreAlwaysOnTopLevel,
  Bounds: WindowControlsCoreBounds,
  BoundsUpdate: WindowControlsCoreBoundsUpdate,
  Opacity: WindowControlsCoreOpacity,
  Progress: WindowControlsCoreProgress,
  ProgressMode: WindowControlsCoreProgressMode,
  State: WindowControlsCoreState,
  capability: windowControlsCoreCapability,
  protocol: windowControlsCoreProtocol,
  native: windowControlsCoreNative,
};

/** Portable standalone dialog operations backed by `DesktopHost`. */
export const Dialog = {
  open: (options: OpenOptions): Effect.Effect<DialogSchemaOpenResult, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.dialog.open(options)),
  save: (options?: SaveOptions): Effect.Effect<SaveResult, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.dialog.save(options)),
  message: (options: MessageOptions): Effect.Effect<MessageResult, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.dialog.message(options)),
};

/** Portable system tray operations backed by `DesktopHost`. */
export const Tray = {
  make: (
    options: TraySchemaOptions,
  ): Effect.Effect<TrayHandle, SewedError, DesktopContext | Scope.Scope> =>
    Effect.flatMap(DesktopHost, (driver) => driver.tray.make(options)),
};

/** Portable display and cursor queries backed by `DesktopHost`. */
export const Screen = {
  primary: Effect.flatMap(DesktopHost, (driver) => driver.screen.primary) as Effect.Effect<
    Display,
    SewedError,
    DesktopContext
  >,
  all: Effect.flatMap(DesktopHost, (driver) => driver.screen.all) as Effect.Effect<
    ReadonlyArray<Display>,
    SewedError,
    DesktopContext
  >,
  cursor: Effect.flatMap(DesktopHost, (driver) => driver.screen.cursor) as Effect.Effect<
    Point,
    SewedError,
    DesktopContext
  >,
  changes: Stream.unwrap(
    Effect.map(DesktopHost, (driver) => driver.screen.changes),
  ) as Stream.Stream<ScreenSchemaChange, SewedError, DesktopContext>,
};

/** Portable global shortcut registration backed by `DesktopHost`. */
export const GlobalShortcut = {
  register: (
    accelerator: Accelerator,
  ): Effect.Effect<
    Stream.Stream<void, SewedError, MainContext>,
    SewedError,
    DesktopContext | Scope.Scope
  > => Effect.flatMap(DesktopHost, (driver) => driver.globalShortcut.register(accelerator)),
  isRegistered: (accelerator: Accelerator): Effect.Effect<boolean, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.globalShortcut.isRegistered(accelerator)),
};

/** Portable clipboard operations and policy-enforced capability layer backed by `DesktopHost`. */
export const Clipboard = {
  Content: ClipboardSchemaContent,
  Format: ClipboardSchemaFormat,
  Policy: ClipboardSchemaPolicy,
  capability: clipboardSchemaCapability,
  protocol: clipboardSchemaProtocol,
  read: (
    format: ClipboardSchemaFormat,
  ): Effect.Effect<ClipboardSchemaContent | null, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.clipboard.read(format)),
  write: (content: ClipboardSchemaContent): Effect.Effect<void, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.clipboard.write(content)),
  formats: Effect.flatMap(DesktopHost, (driver) => driver.clipboard.formats),
  clear: Effect.flatMap(DesktopHost, (driver) => driver.clipboard.clear),
  native: (
    policy: ClipboardSchemaPolicy,
  ): Layer.Layer<typeof clipboardSchemaCapability, SewedError, DesktopContext> =>
    Layer.unwrap(
      Effect.flatMap(DesktopHost, (driver) =>
        Effect.map(clipboardPolicyOperations(policy, driver.clipboard), (checked) =>
          fromHandlers(clipboardSchemaCapability, (implement) =>
            implement(
              Effect.succeed({
                read: ({ format }) => checked.read(format),
                write: ({ content }) => checked.write(content),
                formats: () => checked.formats,
                clear: () => checked.clear,
              }),
            ),
          ),
        ),
      ),
    ),
};

/** Portable shell operations and policy-enforced capability layer backed by `DesktopHost`. */
export const Shell = {
  Grants: ShellSchemaGrants,
  OpenResult: ShellSchemaOpenResult,
  Policy: ShellSchemaPolicy,
  capability: shellSchemaCapability,
  protocol: shellSchemaProtocol,
  openExternal: (url: string): Effect.Effect<void, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.shell.openExternal(url)),
  openPath: (target: string): Effect.Effect<ShellSchemaOpenResult, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.shell.openPath(target)),
  showItemInFolder: (target: string): Effect.Effect<void, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.shell.showItemInFolder(target)),
  trashItem: (target: string): Effect.Effect<void, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.shell.trashItem(target)),
  beep: Effect.flatMap(DesktopHost, (driver) => driver.shell.beep),
  native: (
    options: ShellSchemaOptions,
  ): Layer.Layer<typeof shellSchemaCapability | ShellSchemaGrants, SewedError, DesktopContext> =>
    Layer.unwrap(
      Effect.flatMap(DesktopHost, (driver) =>
        Effect.map(shellPolicyOperations(options, driver.shell), ({ operations, allow }) =>
          Layer.mergeAll(
            fromHandlers(shellSchemaCapability, (implement) =>
              implement(
                Effect.succeed({
                  openExternal: ({ url }) => operations.openExternal(url),
                  openPath: ({ path }) => operations.openPath(path),
                  showItemInFolder: ({ path }) => operations.showItemInFolder(path),
                  trashItem: ({ path }) => operations.trashItem(path),
                  beep: () => operations.beep,
                }),
              ),
            ),
            Layer.succeed(ShellSchemaGrants, { allow }),
          ),
        ),
      ),
    ),
};

/** Portable desktop notification operations and capability layer backed by `DesktopHost`. */
export const Notification = {
  Action: NotificationSchemaAction,
  Event: NotificationSchemaEvent,
  Options: NotificationSchemaOptions,
  Timeout: NotificationSchemaTimeout,
  Urgency: NotificationSchemaUrgency,
  capability: notificationSchemaCapability,
  protocol: notificationSchemaProtocol,
  supported: Effect.flatMap(DesktopHost, (driver) => driver.notification.supported),
  show: (
    options: NotificationSchemaOptions,
  ): Stream.Stream<NotificationSchemaEvent, SewedError, DesktopContext> =>
    Stream.unwrap(Effect.map(DesktopHost, (driver) => driver.notification.show(options))),
  native: (): Layer.Layer<typeof notificationSchemaCapability, SewedError, DesktopContext> =>
    Layer.unwrap(
      Effect.flatMap(DesktopHost, (driver) =>
        Effect.map(notificationPolicyOperations(driver.notification), (checked) =>
          fromHandlers(notificationSchemaCapability, (implement) =>
            implement(
              Effect.succeed({
                show: (options) => checked.show(options),
              }),
            ),
          ),
        ),
      ),
    ),
};

/** Portable browser session and storage partition access backed by `DesktopHost`. */
export const Session = {
  defaultSession: Effect.flatMap(DesktopHost, (driver) => driver.session.defaultSession),
  fromPartition: (partition: Partition): Effect.Effect<SessionHandle, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.session.fromPartition(partition)),
};

/** Portable policy-enforced cookie capability layer over any `SessionHandle`. */
export const Cookies = {
  Change: CookieSchemaChange,
  Cookie: CookieSchemaCookie,
  Details: CookieSchemaDetails,
  Filter: CookieSchemaFilter,
  Policy: CookieSchemaPolicy,
  SameSite: CookieSchemaSameSite,
  capability: cookieSchemaCapability,
  protocol: cookieSchemaProtocol,
  native: (
    session: SessionHandle,
    policy: CookieSchemaPolicy,
  ): Layer.Layer<typeof cookieSchemaCapability, SewedError, MainContext> =>
    Layer.unwrap(
      Effect.map(cookiePolicyOperations(policy, session.cookies), (checked) =>
        fromHandlers(cookieSchemaCapability, (implement) =>
          implement(
            Effect.succeed({
              get: ({ filter }) => checked.get(filter),
              set: ({ details }) => checked.set(details),
              remove: ({ url, name }) => checked.remove(url, name),
              flush: () => checked.flush,
              changes: () => checked.changes,
            }),
          ),
        ),
      ),
    ),
};

/** Portable native theme operations and capability layer backed by `DesktopHost`. */
export const NativeTheme = {
  Source: NativeThemeSchemaSource,
  State: NativeThemeSchemaState,
  capability: nativeThemeSchemaCapability,
  protocol: nativeThemeSchemaProtocol,
  current: Effect.flatMap(DesktopHost, (driver) => driver.nativeTheme.current) as Effect.Effect<
    NativeThemeSchemaState,
    SewedError,
    DesktopContext
  >,
  state: Stream.unwrap(
    Effect.map(DesktopHost, (driver) => driver.nativeTheme.state),
  ) as Stream.Stream<NativeThemeSchemaState, SewedError, DesktopContext>,
  setSource: (source: NativeThemeSchemaSource): Effect.Effect<void, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.nativeTheme.setSource(source)),
  native: (
    options: NativeThemeSchemaOptions = {},
  ): Layer.Layer<typeof nativeThemeSchemaCapability, SewedError, DesktopContext> =>
    Layer.unwrap(
      Effect.flatMap(DesktopHost, (driver) =>
        Effect.map(nativeThemePolicyOperations(options, driver.nativeTheme), (checked) =>
          fromHandlers(nativeThemeSchemaCapability, (implement) =>
            implement(
              Effect.succeed({
                state: () => checked.state,
                setSource: ({ source }) => checked.setSource(source),
              }),
            ),
          ),
        ),
      ),
    ),
};

/** Portable desktop auto-updater backed by Electron (`electron-updater` / Squirrel) or Electrobun (`bsdiff`). */
export const Updater = {
  Status: UpdaterSchemaStatus,
  State: UpdaterSchemaState,
  GithubFeed: UpdaterSchemaGithubFeed,
  GenericFeed: UpdaterSchemaGenericFeed,
  HostFeed: UpdaterSchemaHostFeed,
  Feed: UpdaterSchemaFeed,
  capability: updaterSchemaCapability,
  protocol: updaterSchemaProtocol,
  githubReleaseBaseUrl: updaterSchemaGithubReleaseBaseUrl,
  electronUpdateFeedUrl: updaterSchemaElectronUpdateFeedUrl,
  make: (
    options?: UpdaterSchemaOptions,
  ): Effect.Effect<UpdaterHandle, SewedError, DesktopContext | Scope.Scope> =>
    Effect.flatMap(DesktopHost, (driver) => driver.updater.make(options)),
  native: (
    handle: UpdaterHandle,
  ): Layer.Layer<typeof updaterSchemaCapability, SewedError, MainContext> =>
    updaterNativeLayer(handle),
};

/** Portable worker-thread hosting (`node:worker_threads`, works on Node and Bun). */
export * as Worker from "./WorkerHost.ts";

/** Portable out-of-process utility hosting backed by `DesktopHost`. */
export const Utility = {
  entry: utilityBaseEntry,
  spawn: <
    Rpcs extends Rpc.Any,
    Keys extends string,
    const B extends ReadonlyArray<Bound<Keys>> = [],
  >(
    entry: UtilityBaseEntry<Rpcs, Keys> & Complete<Keys, B>,
    options?: { readonly bindings: B },
  ): Effect.Effect<UtilityHandle<Rpcs>, SewedError, DesktopContext | Scope.Scope> =>
    Effect.flatMap(DesktopHost, (driver) => driver.utility.spawn(entry, options)),
};

/** Serves any capability as a `Binding.Owner` reachable by windows, workers, or utilities. */
export * as Capability from "./internal/CapabilityServe.ts";
