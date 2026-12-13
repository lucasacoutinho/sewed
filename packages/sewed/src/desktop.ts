import { Effect, Layer, Stream } from "effect";
import type { Scope } from "effect";
import type { Rpc } from "effect/rpc";
import type * as Application from "./Application.ts";
import type { Bound, Complete, Declaration } from "./Binding.ts";
import * as CapabilityBase from "./Capability.ts";
import * as ClipboardSchema from "./Clipboard.ts";
import * as CookieSchema from "./Cookie.ts";
import type * as Decision from "./Decision.ts";
import type * as DialogSchema from "./Dialog.ts";
import type * as GlobalShortcutSchema from "./GlobalShortcut.ts";
import type * as Launch from "./Launch.ts";
import type * as MenuSchema from "./Menu.ts";
import * as NativeThemeSchema from "./NativeTheme.ts";
import * as NotificationSchema from "./Notification.ts";
import * as Renderer from "./Renderer.ts";
import type { MainContext } from "./RuntimeContext.ts";
import type * as ScreenSchema from "./Screen.ts";
import type { Partition } from "./SessionPartition.ts";
import type { SewedError } from "./SewedError.ts";
import * as ShellSchema from "./Shell.ts";
import type * as TraySchema from "./Tray.ts";
import * as UpdaterSchema from "./Updater.ts";
import * as UtilityBase from "./Utility.ts";
import * as ClipboardPolicy from "./internal/ClipboardPolicy.ts";
import * as CookiePolicy from "./internal/CookiePolicy.ts";
import * as NativeThemePolicy from "./internal/NativeThemePolicy.ts";
import * as NotificationPolicy from "./internal/NotificationPolicy.ts";
import * as ShellPolicy from "./internal/ShellPolicy.ts";
import * as UpdaterRuntime from "./internal/UpdaterRuntime.ts";
import * as WindowControlsCore from "./internal/WindowControls.ts";
import * as CapabilityServe from "./internal/CapabilityServe.ts";
import * as WorkerHost from "./WorkerHost.ts";
import { host } from "./Host.ts";
import {
  DesktopHost,
  type Activation,
  type DesktopContext,
  type DesktopDriver,
  type DialogOperations,
  type DockOperations,
  type DownloadEvent,
  type HostKind,
  type MenuHandle,
  type NativeThemeOperations,
  type SessionHandle,
  type TitleBarOverlayOptions,
  type TrayHandle,
  type UpdaterHandle,
  type UtilityHandle,
  type WebContentsHandle,
  type WindowHandle,
  type WindowOptions,
} from "./DesktopHost.ts";
import * as DesktopBridge from "./DesktopBridge.ts";

export { DesktopHost, DesktopBridge, host };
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
  readonly bindings: readonly Declaration<Keys>[];
}): Effect.Effect<Renderer.Entry<Keys>, SewedError, DesktopContext>;
function resolveRenderer<Keys extends string = never>(
  name: string,
  options?: { readonly bindings: readonly Declaration<Keys>[] },
): Effect.Effect<Renderer.Entry<Keys>, SewedError, DesktopContext>;
function resolveRenderer<Keys extends string = never>(
  nameOrOptions?: string | { readonly bindings: readonly Declaration<Keys>[] },
  maybeOptions?: { readonly bindings: readonly Declaration<Keys>[] },
): Effect.Effect<Renderer.Entry<Keys>, SewedError, DesktopContext> {
  const name = typeof nameOrOptions === "string" ? nameOrOptions : "main";
  const options = typeof nameOrOptions === "string" ? maybeOptions : nameOrOptions;
  return Effect.flatMap(DesktopHost, (driver) =>
    Effect.map(driver.app.rendererUrl(name), (url) =>
      Renderer.entry(url, options ?? { bindings: [] }),
    ),
  );
}

/** Portable application lifecycle and inventory operations backed by `DesktopHost`. */
export const App = {
  host: Effect.map(DesktopHost, (driver) => driver.host),
  info: Effect.flatMap(DesktopHost, (driver) => driver.app.info),
  path: (name: Application.PathName): Effect.Effect<string, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.app.path(name)),
  renderer: resolveRenderer,
  asset: (assetPath: string): Effect.Effect<URL, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.app.assetUrl(assetPath)),
  quit: Effect.flatMap(DesktopHost, (driver) => driver.app.quit),
  exit: (code: number): Effect.Effect<never, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.app.exit(code)),
  menu: (
    options: MenuSchema.ApplicationOptions,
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
      options: MenuSchema.DockOptions,
    ): Effect.Effect<
      MenuHandle<MenuSchema.DockOptions>,
      SewedError,
      DesktopContext | Scope.Scope
    > => Effect.flatMap(DesktopHost, (driver) => driver.app.dock.menu(options)),
  },
  launches: Stream.unwrap(
    Effect.map(DesktopHost, (driver) => driver.app.launches),
  ) as Stream.Stream<Launch.Request, SewedError, DesktopContext>,
  activations: Stream.unwrap(
    Effect.map(DesktopHost, (driver) => driver.app.activations),
  ) as Stream.Stream<Activation, SewedError, DesktopContext>,
  decide: <Event, Answer, Timing extends "sync" | "async", R = never>(
    decidable: Decision.Decidable<Event, Answer, Timing, Decision.Composition, "app">,
    decider: Decision.DeciderFor<NoInfer<Event>, NoInfer<Answer>, NoInfer<Timing>, R>,
  ): Effect.Effect<void, SewedError, DesktopContext | Scope.Scope | R> =>
    Effect.flatMap(DesktopHost, (driver) => driver.app.decide(decidable, decider)),
  windows: Effect.flatMap(DesktopHost, (driver) => driver.app.windows),
  window: (id: string): Effect.Effect<WindowHandle | null, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.app.window(id)),
  focusedWindow: Effect.flatMap(DesktopHost, (driver) => driver.app.focusedWindow),
  windowsCreated: Stream.unwrap(
    Effect.map(DesktopHost, (driver) => driver.app.windowsCreated),
  ) as Stream.Stream<Application.WindowEntry, SewedError, DesktopContext>,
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
  AlwaysOnTopLevel: WindowControlsCore.AlwaysOnTopLevel,
  Bounds: WindowControlsCore.Bounds,
  BoundsUpdate: WindowControlsCore.BoundsUpdate,
  Opacity: WindowControlsCore.Opacity,
  Progress: WindowControlsCore.Progress,
  ProgressMode: WindowControlsCore.ProgressMode,
  State: WindowControlsCore.State,
  capability: WindowControlsCore.capability,
  protocol: WindowControlsCore.protocol,
  native: WindowControlsCore.native,
};

/** Portable standalone dialog operations backed by `DesktopHost`. */
export const Dialog = {
  open: (
    options: DialogSchema.OpenOptions,
  ): Effect.Effect<DialogSchema.OpenResult, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.dialog.open(options)),
  save: (
    options?: DialogSchema.SaveOptions,
  ): Effect.Effect<DialogSchema.SaveResult, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.dialog.save(options)),
  message: (
    options: DialogSchema.MessageOptions,
  ): Effect.Effect<DialogSchema.MessageResult, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.dialog.message(options)),
};

/** Portable system tray operations backed by `DesktopHost`. */
export const Tray = {
  make: (
    options: TraySchema.Options,
  ): Effect.Effect<TrayHandle, SewedError, DesktopContext | Scope.Scope> =>
    Effect.flatMap(DesktopHost, (driver) => driver.tray.make(options)),
};

/** Portable display and cursor queries backed by `DesktopHost`. */
export const Screen = {
  primary: Effect.flatMap(DesktopHost, (driver) => driver.screen.primary) as Effect.Effect<
    ScreenSchema.Display,
    SewedError,
    DesktopContext
  >,
  all: Effect.flatMap(DesktopHost, (driver) => driver.screen.all) as Effect.Effect<
    readonly ScreenSchema.Display[],
    SewedError,
    DesktopContext
  >,
  cursor: Effect.flatMap(DesktopHost, (driver) => driver.screen.cursor) as Effect.Effect<
    ScreenSchema.Point,
    SewedError,
    DesktopContext
  >,
  changes: Stream.unwrap(
    Effect.map(DesktopHost, (driver) => driver.screen.changes),
  ) as Stream.Stream<ScreenSchema.Change, SewedError, DesktopContext>,
};

/** Portable global shortcut registration backed by `DesktopHost`. */
export const GlobalShortcut = {
  register: (
    accelerator: GlobalShortcutSchema.Accelerator,
  ): Effect.Effect<
    Stream.Stream<void, SewedError, MainContext>,
    SewedError,
    DesktopContext | Scope.Scope
  > => Effect.flatMap(DesktopHost, (driver) => driver.globalShortcut.register(accelerator)),
  isRegistered: (
    accelerator: GlobalShortcutSchema.Accelerator,
  ): Effect.Effect<boolean, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.globalShortcut.isRegistered(accelerator)),
};

/** Portable clipboard operations and policy-enforced capability layer backed by `DesktopHost`. */
export const Clipboard = {
  Content: ClipboardSchema.Content,
  Format: ClipboardSchema.Format,
  Policy: ClipboardSchema.Policy,
  capability: ClipboardSchema.capability,
  protocol: ClipboardSchema.protocol,
  read: (
    format: ClipboardSchema.Format,
  ): Effect.Effect<ClipboardSchema.Content | null, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.clipboard.read(format)),
  write: (content: ClipboardSchema.Content): Effect.Effect<void, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.clipboard.write(content)),
  formats: Effect.flatMap(DesktopHost, (driver) => driver.clipboard.formats),
  clear: Effect.flatMap(DesktopHost, (driver) => driver.clipboard.clear),
  native: (
    policy: ClipboardSchema.Policy,
  ): Layer.Layer<typeof ClipboardSchema.capability, SewedError, DesktopContext> =>
    Layer.unwrap(
      Effect.flatMap(DesktopHost, (driver) =>
        Effect.map(ClipboardPolicy.operations(policy, driver.clipboard), (checked) =>
          CapabilityBase.fromHandlers(ClipboardSchema.capability, (implement) =>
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
  Grants: ShellSchema.Grants,
  OpenResult: ShellSchema.OpenResult,
  Policy: ShellSchema.Policy,
  capability: ShellSchema.capability,
  protocol: ShellSchema.protocol,
  openExternal: (url: string): Effect.Effect<void, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.shell.openExternal(url)),
  openPath: (target: string): Effect.Effect<ShellSchema.OpenResult, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.shell.openPath(target)),
  showItemInFolder: (target: string): Effect.Effect<void, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.shell.showItemInFolder(target)),
  trashItem: (target: string): Effect.Effect<void, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.shell.trashItem(target)),
  beep: Effect.flatMap(DesktopHost, (driver) => driver.shell.beep),
  native: (
    options: ShellSchema.Options,
  ): Layer.Layer<typeof ShellSchema.capability | ShellSchema.Grants, SewedError, DesktopContext> =>
    Layer.unwrap(
      Effect.flatMap(DesktopHost, (driver) =>
        Effect.map(ShellPolicy.operations(options, driver.shell), ({ operations, allow }) =>
          Layer.mergeAll(
            CapabilityBase.fromHandlers(ShellSchema.capability, (implement) =>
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
            Layer.succeed(ShellSchema.Grants, { allow }),
          ),
        ),
      ),
    ),
};

/** Portable desktop notification operations and capability layer backed by `DesktopHost`. */
export const Notification = {
  Action: NotificationSchema.Action,
  Event: NotificationSchema.Event,
  Options: NotificationSchema.Options,
  Timeout: NotificationSchema.Timeout,
  Urgency: NotificationSchema.Urgency,
  capability: NotificationSchema.capability,
  protocol: NotificationSchema.protocol,
  supported: Effect.flatMap(DesktopHost, (driver) => driver.notification.supported),
  show: (
    options: NotificationSchema.Options,
  ): Stream.Stream<NotificationSchema.Event, SewedError, DesktopContext> =>
    Stream.unwrap(Effect.map(DesktopHost, (driver) => driver.notification.show(options))),
  native: (): Layer.Layer<typeof NotificationSchema.capability, SewedError, DesktopContext> =>
    Layer.unwrap(
      Effect.flatMap(DesktopHost, (driver) =>
        Effect.map(NotificationPolicy.operations(driver.notification), (checked) =>
          CapabilityBase.fromHandlers(NotificationSchema.capability, (implement) =>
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
  Change: CookieSchema.Change,
  Cookie: CookieSchema.Cookie,
  Details: CookieSchema.Details,
  Filter: CookieSchema.Filter,
  Policy: CookieSchema.Policy,
  SameSite: CookieSchema.SameSite,
  capability: CookieSchema.capability,
  protocol: CookieSchema.protocol,
  native: (
    session: SessionHandle,
    policy: CookieSchema.Policy,
  ): Layer.Layer<typeof CookieSchema.capability, SewedError, MainContext> =>
    Layer.unwrap(
      Effect.map(CookiePolicy.operations(policy, session.cookies), (checked) =>
        CapabilityBase.fromHandlers(CookieSchema.capability, (implement) =>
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
  Source: NativeThemeSchema.Source,
  State: NativeThemeSchema.State,
  capability: NativeThemeSchema.capability,
  protocol: NativeThemeSchema.protocol,
  current: Effect.flatMap(DesktopHost, (driver) => driver.nativeTheme.current) as Effect.Effect<
    NativeThemeSchema.State,
    SewedError,
    DesktopContext
  >,
  state: Stream.unwrap(
    Effect.map(DesktopHost, (driver) => driver.nativeTheme.state),
  ) as Stream.Stream<NativeThemeSchema.State, SewedError, DesktopContext>,
  setSource: (source: NativeThemeSchema.Source): Effect.Effect<void, SewedError, DesktopContext> =>
    Effect.flatMap(DesktopHost, (driver) => driver.nativeTheme.setSource(source)),
  native: (
    options: NativeThemeSchema.Options = {},
  ): Layer.Layer<typeof NativeThemeSchema.capability, SewedError, DesktopContext> =>
    Layer.unwrap(
      Effect.flatMap(DesktopHost, (driver) =>
        Effect.map(NativeThemePolicy.operations(options, driver.nativeTheme), (checked) =>
          CapabilityBase.fromHandlers(NativeThemeSchema.capability, (implement) =>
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
  Status: UpdaterSchema.Status,
  State: UpdaterSchema.State,
  GithubFeed: UpdaterSchema.GithubFeed,
  GenericFeed: UpdaterSchema.GenericFeed,
  HostFeed: UpdaterSchema.HostFeed,
  Feed: UpdaterSchema.Feed,
  capability: UpdaterSchema.capability,
  protocol: UpdaterSchema.protocol,
  githubReleaseBaseUrl: UpdaterSchema.githubReleaseBaseUrl,
  electronUpdateFeedUrl: UpdaterSchema.electronUpdateFeedUrl,
  make: (
    options?: UpdaterSchema.Options,
  ): Effect.Effect<UpdaterHandle, SewedError, DesktopContext | Scope.Scope> =>
    Effect.flatMap(DesktopHost, (driver) => driver.updater.make(options)),
  native: (
    handle: UpdaterHandle,
  ): Layer.Layer<typeof UpdaterSchema.capability, SewedError, MainContext> =>
    UpdaterRuntime.updaterNativeLayer(handle),
};

/** Portable worker-thread hosting (`node:worker_threads`, works on Node and Bun). */
export const Worker = WorkerHost;

/** Portable out-of-process utility hosting backed by `DesktopHost`. */
export const Utility = {
  entry: UtilityBase.entry,
  spawn: <Rpcs extends Rpc.Any, Keys extends string, const B extends readonly Bound<Keys>[] = []>(
    entry: UtilityBase.Entry<Rpcs, Keys> & Complete<Keys, B>,
    options?: { readonly bindings: B },
  ): Effect.Effect<UtilityHandle<Rpcs>, SewedError, DesktopContext | Scope.Scope> =>
    Effect.flatMap(DesktopHost, (driver) => driver.utility.spawn(entry, options)),
};

/** Serves any capability as a `Binding.Owner` reachable by windows, workers, or utilities. */
export const Capability = CapabilityServe;
