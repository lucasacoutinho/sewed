import { Context } from "effect";
import type { Effect, Scope, Stream } from "effect";
import type { Rpc } from "effect/rpc";
import type * as Application from "./Application.ts";
import type { Bound, Complete, Owner } from "./Binding.ts";
import type * as Decision from "./Decision.ts";
import type * as Dialog from "./Dialog.ts";
import type * as GlobalShortcut from "./GlobalShortcut.ts";
import type { Source as ImageSource } from "./Image.ts";
import type * as Launch from "./Launch.ts";
import type * as Menu from "./Menu.ts";
import type * as NativeTheme from "./NativeTheme.ts";
import type { Entry as RendererEntry } from "./Renderer.ts";
import type { MainContext } from "./RuntimeContext.ts";
import type * as Screen from "./Screen.ts";
import type { Partition } from "./SessionPartition.ts";
import type * as SessionStorage from "./SessionStorage.ts";
import type { SewedError } from "./SewedError.ts";
import type * as Tray from "./Tray.ts";
import type * as Updater from "./Updater.ts";
import type * as Utility from "./Utility.ts";
import type * as WebContents from "./WebContents.ts";
import type * as ClipboardPolicy from "./internal/ClipboardPolicy.ts";
import type * as CookiePolicy from "./internal/CookiePolicy.ts";
import type * as NativeThemePolicy from "./internal/NativeThemePolicy.ts";
import type * as NotificationPolicy from "./internal/NotificationPolicy.ts";
import type * as ShellPolicy from "./internal/ShellPolicy.ts";
import type * as WindowControlsCore from "./internal/WindowControls.ts";

/** Identifies the active native host runtime providing `DesktopHost`. */
export type HostKind = "electron" | "electrobun" | "memory" | (string & {});

export interface Activation {
  readonly hasVisibleWindows: boolean;
}

export interface TitleBarOverlayOptions {
  readonly color?: string;
  readonly symbolColor?: string;
  readonly height?: number;
}

/** Portable window creation options accepted by every `DesktopHost`. */
export interface WindowOptions {
  readonly title?: string;
  readonly x?: number;
  readonly y?: number;
  readonly width?: number;
  readonly height?: number;
  readonly minWidth?: number;
  readonly minHeight?: number;
  readonly show?: boolean;
  readonly resizable?: boolean;
  readonly movable?: boolean;
  readonly minimizable?: boolean;
  readonly maximizable?: boolean;
  readonly closable?: boolean;
  readonly fullScreenable?: boolean;
  readonly alwaysOnTop?: boolean;
  readonly fullScreen?: boolean;
  readonly transparent?: boolean;
  readonly frame?: boolean;
  readonly backgroundColor?: string;
  readonly autoHideMenuBar?: boolean;
  readonly titleBarStyle?: "default" | "hidden" | "hiddenInset";
  readonly titleBarOverlay?: boolean | TitleBarOverlayOptions;
  readonly trafficLightPosition?: { readonly x: number; readonly y: number };
  readonly session?: SessionHandle;
}

/** Portable download progress and completion event emitted by a window's web contents. */
export type DownloadEvent =
  | {
      readonly kind: "started";
      readonly url: string;
      readonly filename?: string;
      readonly totalBytes?: number;
    }
  | {
      readonly kind: "progress";
      readonly url: string;
      readonly receivedBytes: number;
      readonly totalBytes?: number;
    }
  | {
      readonly kind: "completed";
      readonly url: string;
      readonly path?: string;
      readonly totalBytes?: number;
    }
  | {
      readonly kind: "failed";
      readonly url: string;
      readonly error: string;
    };

/** Portable web contents surface attached to a `WindowHandle`. */
export interface WebContentsHandle extends WindowControlsCore.Contents<MainContext> {
  readonly load: <Keys extends string, const B extends readonly Bound<Keys>[] = []>(
    entry: RendererEntry<Keys> & Complete<Keys, B>,
    options?: { readonly bindings: B },
  ) => Effect.Effect<void, SewedError, MainContext>;
  readonly reload: Effect.Effect<void, SewedError, MainContext>;
  readonly url: Effect.Effect<string, SewedError, MainContext>;
  readonly capture: (
    options?: WebContents.CaptureOptions,
  ) => Effect.Effect<WebContents.Capture, SewedError, MainContext>;
  readonly downloads: Stream.Stream<DownloadEvent, SewedError, MainContext>;
  readonly setNavigationRules: (
    rules: readonly string[],
  ) => Effect.Effect<void, SewedError, MainContext>;
  readonly decide: <Event, Answer, Timing extends "sync" | "async", R = never>(
    decidable: Decision.Decidable<Event, Answer, Timing, Decision.Composition, "contents">,
    decider: Decision.DeciderFor<NoInfer<Event>, NoInfer<Answer>, NoInfer<Timing>, R>,
  ) => Effect.Effect<void, SewedError, MainContext | Scope.Scope | R>;
  readonly openDevTools: Effect.Effect<void, SewedError, MainContext>;
  readonly closeDevTools: Effect.Effect<void, SewedError, MainContext>;
}

/** Portable file and message dialog operations. */
export interface DialogOperations {
  readonly open: (
    options: Dialog.OpenOptions,
  ) => Effect.Effect<Dialog.OpenResult, SewedError, MainContext>;
  readonly save: (
    options?: Dialog.SaveOptions,
  ) => Effect.Effect<Dialog.SaveResult, SewedError, MainContext>;
  readonly message: (
    options: Dialog.MessageOptions,
  ) => Effect.Effect<Dialog.MessageResult, SewedError, MainContext>;
}

/** Portable context menu operations attached to a window. */
export interface ContextMenuOperations {
  readonly popup: (
    options: Menu.PopupOptions,
  ) => Effect.Effect<Menu.PopupResult, SewedError, MainContext>;
}

/**
 * Portable window handle. Structurally satisfies `WindowControls.Core<MainContext>` so
 * `WindowControls.native(window)` works identically across hosts without per-call indirection.
 */
export interface WindowHandle extends WindowControlsCore.Core<MainContext> {
  readonly id: string;
  readonly destroy: Effect.Effect<void, SewedError, MainContext>;
  readonly center: Effect.Effect<void, SewedError, MainContext>;
  readonly setBackgroundColor: (color: string) => Effect.Effect<void, SewedError, MainContext>;
  readonly setTitleBarOverlay: (
    overlay: TitleBarOverlayOptions,
  ) => Effect.Effect<void, SewedError, MainContext>;
  readonly setMenuBarVisibility: (visible: boolean) => Effect.Effect<void, SewedError, MainContext>;
  readonly closed: Effect.Effect<boolean, never, MainContext>;
  readonly awaitClosed: Effect.Effect<void, never, MainContext>;
  readonly decide: <Event, Answer, Timing extends "sync" | "async", R = never>(
    decidable: Decision.Decidable<Event, Answer, Timing, Decision.Composition, "window">,
    decider: Decision.DeciderFor<NoInfer<Event>, NoInfer<Answer>, NoInfer<Timing>, R>,
  ) => Effect.Effect<void, SewedError, MainContext | Scope.Scope | R>;
  readonly webContents: WebContentsHandle;
  readonly dialog: DialogOperations;
  readonly menu: ContextMenuOperations;
}

/** Portable owned application or dock menu handle. */
export interface MenuHandle<O = Menu.ApplicationOptions> {
  readonly replace: (options: O) => Effect.Effect<void, SewedError>;
  readonly selections: Stream.Stream<Menu.Selection, SewedError, MainContext>;
  readonly item: (id: string) => Effect.Effect<Menu.ItemState, SewedError>;
  readonly update: (id: string, change: Menu.ItemUpdate) => Effect.Effect<void, SewedError>;
  readonly visibility: Stream.Stream<"will-show" | "will-close", SewedError, MainContext>;
}

/** Portable system tray handle. */
export interface TrayHandle {
  readonly setTooltip: (tooltip: string) => Effect.Effect<void, SewedError, MainContext>;
  readonly setTitle: (title: string) => Effect.Effect<void, SewedError, MainContext>;
  readonly setImage: (icon: ImageSource) => Effect.Effect<void, SewedError, MainContext>;
  readonly setMenu: (menu: Tray.MenuOptions | null) => Effect.Effect<void, SewedError, MainContext>;
  readonly setVisible: (visible: boolean) => Effect.Effect<void, SewedError, MainContext>;
  readonly bounds: Effect.Effect<Screen.Bounds, SewedError, MainContext>;
  readonly events: Stream.Stream<Tray.Event, SewedError, MainContext>;
}

/** Portable browser storage partition handle. */
export interface SessionHandle {
  readonly partition: string;
  readonly cookies: CookiePolicy.Core<MainContext>;
  readonly clearStorage: (
    options: SessionStorage.ClearOptions,
  ) => Effect.Effect<void, SewedError, MainContext>;
  readonly clearData: (
    options?: SessionStorage.ClearData,
  ) => Effect.Effect<void, SewedError, MainContext>;
}

/** Portable auto-updater handle backed by the active desktop host (Electron or Electrobun). */
export interface UpdaterHandle {
  /** Replays the current updater state and emits every subsequent transition. */
  readonly state: Stream.Stream<Updater.State, SewedError, MainContext>;
  readonly current: Effect.Effect<Updater.State, SewedError, MainContext>;
  readonly check: Effect.Effect<Updater.State, SewedError, MainContext>;
  readonly download: Effect.Effect<Updater.State, SewedError, MainContext>;
  readonly install: Effect.Effect<boolean, SewedError, MainContext>;
}

/** Portable native theme operations backed by the active desktop host. */
export interface NativeThemeOperations extends NativeThemePolicy.Core<MainContext> {
  readonly current: Effect.Effect<NativeTheme.State, SewedError, MainContext>;
}

/** Portable utility process handle. */
export interface UtilityHandle<Rpcs extends Rpc.Any> extends Owner<Rpcs> {
  readonly processId: number;
  readonly shutdown: Effect.Effect<void, SewedError, MainContext>;
  readonly terminate: Effect.Effect<void, SewedError, MainContext>;
  readonly awaitExit: Effect.Effect<number, never, MainContext>;
}

/** Dock operations shared across hosts (no-op or typed `Native` off macOS). */
export interface DockOperations {
  readonly setBadge: (text: string) => Effect.Effect<void, SewedError, MainContext>;
  readonly setProgress: (progress: number | null) => Effect.Effect<void, SewedError, MainContext>;
  readonly hide: Effect.Effect<void, SewedError, MainContext>;
  readonly show: Effect.Effect<void, SewedError, MainContext>;
  readonly visible: Effect.Effect<boolean, SewedError, MainContext>;
  readonly menu: (
    options: Menu.DockOptions,
  ) => Effect.Effect<MenuHandle<Menu.DockOptions>, SewedError, MainContext | Scope.Scope>;
}

/** Application lifecycle and inventory operations provided by a desktop host. */
export interface AppDriver {
  readonly info: Effect.Effect<Application.Info, SewedError, MainContext>;
  readonly path: (name: Application.PathName) => Effect.Effect<string, SewedError, MainContext>;
  readonly rendererUrl: (name?: string) => Effect.Effect<URL, SewedError, MainContext>;
  readonly assetUrl: (assetPath: string) => Effect.Effect<URL, SewedError, MainContext>;
  readonly quit: Effect.Effect<void, SewedError, MainContext>;
  readonly exit: (code: number) => Effect.Effect<never, SewedError, MainContext>;
  readonly terminate: (code: number) => never;
  readonly menu: (
    options: Menu.ApplicationOptions,
  ) => Effect.Effect<MenuHandle, SewedError, MainContext | Scope.Scope>;
  readonly dock: DockOperations;
  readonly launches: Stream.Stream<Launch.Request, SewedError, MainContext>;
  readonly activations: Stream.Stream<Activation, SewedError, MainContext>;
  readonly decide: <Event, Answer, Timing extends "sync" | "async", R = never>(
    decidable: Decision.Decidable<Event, Answer, Timing, Decision.Composition, "app">,
    decider: Decision.DeciderFor<NoInfer<Event>, NoInfer<Answer>, NoInfer<Timing>, R>,
  ) => Effect.Effect<void, SewedError, MainContext | Scope.Scope | R>;
  readonly windows: Effect.Effect<readonly Application.WindowEntry[], SewedError, MainContext>;
  readonly window: (id: string) => Effect.Effect<WindowHandle | null, SewedError, MainContext>;
  readonly focusedWindow: Effect.Effect<Application.WindowEntry | null, SewedError, MainContext>;
  readonly windowsCreated: Stream.Stream<Application.WindowEntry, SewedError, MainContext>;
  readonly willQuit: Stream.Stream<void, SewedError, MainContext>;
}

/**
 * The complete runtime driver contract implemented by `@sewed/electron`, `@sewed/electrobun`,
 * and `@sewed/core/testing`'s in-memory desktop host.
 */
export interface DesktopDriver {
  readonly host: HostKind;
  readonly app: AppDriver;
  readonly windows: {
    readonly make: (
      options?: WindowOptions,
    ) => Effect.Effect<WindowHandle, SewedError, MainContext | Scope.Scope>;
  };
  readonly dialog: DialogOperations;
  readonly tray: {
    readonly make: (
      options: Tray.Options,
    ) => Effect.Effect<TrayHandle, SewedError, MainContext | Scope.Scope>;
  };
  readonly screen: {
    readonly primary: Effect.Effect<Screen.Display, SewedError, MainContext>;
    readonly all: Effect.Effect<readonly Screen.Display[], SewedError, MainContext>;
    readonly cursor: Effect.Effect<Screen.Point, SewedError, MainContext>;
    readonly changes: Stream.Stream<Screen.Change, SewedError, MainContext>;
  };
  readonly globalShortcut: {
    readonly register: (
      accelerator: GlobalShortcut.Accelerator,
    ) => Effect.Effect<
      Stream.Stream<void, SewedError, MainContext>,
      SewedError,
      MainContext | Scope.Scope
    >;
    readonly isRegistered: (
      accelerator: GlobalShortcut.Accelerator,
    ) => Effect.Effect<boolean, SewedError, MainContext>;
  };
  readonly clipboard: ClipboardPolicy.Core<MainContext>;
  readonly shell: ShellPolicy.Core<MainContext>;
  readonly notification: NotificationPolicy.Core<MainContext> & {
    readonly supported: Effect.Effect<boolean, SewedError, MainContext>;
  };
  readonly session: {
    readonly defaultSession: Effect.Effect<SessionHandle, SewedError, MainContext>;
    readonly fromPartition: (
      partition: Partition,
    ) => Effect.Effect<SessionHandle, SewedError, MainContext>;
  };
  readonly nativeTheme: NativeThemeOperations;
  readonly updater: {
    readonly make: (
      options?: Updater.Options,
    ) => Effect.Effect<UpdaterHandle, SewedError, MainContext | Scope.Scope>;
  };
  readonly utility: {
    readonly spawn: <
      Rpcs extends Rpc.Any,
      Keys extends string,
      const B extends readonly Bound<Keys>[] = [],
    >(
      entry: Utility.Entry<Rpcs, Keys> & Complete<Keys, B>,
      options?: { readonly bindings: B },
    ) => Effect.Effect<UtilityHandle<Rpcs>, SewedError, MainContext | Scope.Scope>;
  };
}

/** Effect Context service supplying the active native desktop runtime driver. */
export class DesktopHost extends Context.Service<DesktopHost, DesktopDriver>()(
  "sewed/DesktopHost",
) {}

/** Requirement for portable desktop programs that run on any Sewed host (Electron or Electrobun). */
export type DesktopContext = MainContext | DesktopHost;
