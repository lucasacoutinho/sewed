import { Context } from "effect";
import type { Effect, Scope, Stream } from "effect";
import type { Rpc } from "effect/rpc";
import type { Info, PathName, WindowEntry } from "./Application.ts";
import type { Bound, Complete, Owner } from "./Binding.ts";
import type { Decidable, Composition, DeciderFor } from "./Decision.ts";
import type {
  OpenOptions,
  OpenResult,
  SaveOptions,
  SaveResult,
  MessageOptions,
  MessageResult,
} from "./Dialog.ts";
import type { Accelerator } from "./GlobalShortcut.ts";
import type { Source as ImageSource } from "./Image.ts";
import type { Request } from "./Launch.ts";
import type {
  PopupOptions,
  PopupResult,
  ApplicationOptions,
  Selection,
  ItemState,
  ItemUpdate,
  DockOptions,
} from "./Menu.ts";
import type { State } from "./NativeTheme.ts";
import type { Entry as RendererEntry } from "./Renderer.ts";
import type { MainContext } from "./RuntimeContext.ts";
import type { Bounds, Display, Point, Change } from "./Screen.ts";
import type { Partition } from "./SessionPartition.ts";
import type { ClearOptions, ClearData } from "./SessionStorage.ts";
import type { SewedError } from "./SewedError.ts";
import type { MenuOptions, Event as TrayEvent, Options } from "./Tray.ts";
import type { State as UpdaterState, Options as UpdaterOptions } from "./Updater.ts";
import type { Entry as UtilityEntry } from "./Utility.ts";
import type { CaptureOptions, Capture } from "./WebContents.ts";
import type { Core } from "./internal/ClipboardPolicy.ts";
import type { Core as CookiePolicyCore } from "./internal/CookiePolicy.ts";
import type { Core as NativeThemePolicyCore } from "./internal/NativeThemePolicy.ts";
import type { Core as NotificationPolicyCore } from "./internal/NotificationPolicy.ts";
import type { Core as ShellPolicyCore } from "./internal/ShellPolicy.ts";
import type { Contents, Core as WindowControlsCore } from "./internal/WindowControls.ts";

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
export interface WebContentsHandle extends Contents<MainContext> {
  readonly load: <Keys extends string, const B extends ReadonlyArray<Bound<Keys>> = []>(
    entry: RendererEntry<Keys> & Complete<Keys, B>,
    options?: { readonly bindings: B },
  ) => Effect.Effect<void, SewedError, MainContext>;
  readonly reload: Effect.Effect<void, SewedError, MainContext>;
  readonly url: Effect.Effect<string, SewedError, MainContext>;
  readonly capture: (options?: CaptureOptions) => Effect.Effect<Capture, SewedError, MainContext>;
  readonly downloads: Stream.Stream<DownloadEvent, SewedError, MainContext>;
  readonly setNavigationRules: (
    rules: ReadonlyArray<string>,
  ) => Effect.Effect<void, SewedError, MainContext>;
  readonly decide: <Event, Answer, Timing extends "sync" | "async", R = never>(
    decidable: Decidable<Event, Answer, Timing, Composition, "contents">,
    decider: DeciderFor<NoInfer<Event>, NoInfer<Answer>, NoInfer<Timing>, R>,
  ) => Effect.Effect<void, SewedError, MainContext | Scope.Scope | R>;
  readonly openDevTools: Effect.Effect<void, SewedError, MainContext>;
  readonly closeDevTools: Effect.Effect<void, SewedError, MainContext>;
}

/** Portable file and message dialog operations. */
export interface DialogOperations {
  readonly open: (options: OpenOptions) => Effect.Effect<OpenResult, SewedError, MainContext>;
  readonly save: (options?: SaveOptions) => Effect.Effect<SaveResult, SewedError, MainContext>;
  readonly message: (
    options: MessageOptions,
  ) => Effect.Effect<MessageResult, SewedError, MainContext>;
}

/** Portable context menu operations attached to a window. */
export interface ContextMenuOperations {
  readonly popup: (options: PopupOptions) => Effect.Effect<PopupResult, SewedError, MainContext>;
}

/**
 * Portable window handle. Structurally satisfies `WindowControls.Core<MainContext>` so
 * `WindowControls.native(window)` works identically across hosts without per-call indirection.
 */
export interface WindowHandle extends WindowControlsCore<MainContext> {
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
    decidable: Decidable<Event, Answer, Timing, Composition, "window">,
    decider: DeciderFor<NoInfer<Event>, NoInfer<Answer>, NoInfer<Timing>, R>,
  ) => Effect.Effect<void, SewedError, MainContext | Scope.Scope | R>;
  readonly webContents: WebContentsHandle;
  readonly dialog: DialogOperations;
  readonly menu: ContextMenuOperations;
}

/** Portable owned application or dock menu handle. */
export interface MenuHandle<O = ApplicationOptions> {
  readonly replace: (options: O) => Effect.Effect<void, SewedError>;
  readonly selections: Stream.Stream<Selection, SewedError, MainContext>;
  readonly item: (id: string) => Effect.Effect<ItemState, SewedError>;
  readonly update: (id: string, change: ItemUpdate) => Effect.Effect<void, SewedError>;
  readonly visibility: Stream.Stream<"will-show" | "will-close", SewedError, MainContext>;
}

/** Portable system tray handle. */
export interface TrayHandle {
  readonly setTooltip: (tooltip: string) => Effect.Effect<void, SewedError, MainContext>;
  readonly setTitle: (title: string) => Effect.Effect<void, SewedError, MainContext>;
  readonly setImage: (icon: ImageSource) => Effect.Effect<void, SewedError, MainContext>;
  readonly setMenu: (menu: MenuOptions | null) => Effect.Effect<void, SewedError, MainContext>;
  readonly setVisible: (visible: boolean) => Effect.Effect<void, SewedError, MainContext>;
  readonly bounds: Effect.Effect<Bounds, SewedError, MainContext>;
  readonly events: Stream.Stream<TrayEvent, SewedError, MainContext>;
}

/** Portable browser storage partition handle. */
export interface SessionHandle {
  readonly partition: string;
  readonly cookies: CookiePolicyCore<MainContext>;
  readonly clearStorage: (options: ClearOptions) => Effect.Effect<void, SewedError, MainContext>;
  readonly clearData: (options?: ClearData) => Effect.Effect<void, SewedError, MainContext>;
}

/** Portable auto-updater handle backed by the active desktop host (Electron or Electrobun). */
export interface UpdaterHandle {
  /** Replays the current updater state and emits every subsequent transition. */
  readonly state: Stream.Stream<UpdaterState, SewedError, MainContext>;
  readonly current: Effect.Effect<UpdaterState, SewedError, MainContext>;
  readonly check: Effect.Effect<UpdaterState, SewedError, MainContext>;
  readonly download: Effect.Effect<UpdaterState, SewedError, MainContext>;
  readonly install: Effect.Effect<boolean, SewedError, MainContext>;
}

/** Portable native theme operations backed by the active desktop host. */
export interface NativeThemeOperations extends NativeThemePolicyCore<MainContext> {
  readonly current: Effect.Effect<State, SewedError, MainContext>;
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
    options: DockOptions,
  ) => Effect.Effect<MenuHandle<DockOptions>, SewedError, MainContext | Scope.Scope>;
}

/** Application lifecycle and inventory operations provided by a desktop host. */
export interface AppDriver {
  readonly info: Effect.Effect<Info, SewedError, MainContext>;
  readonly path: (name: PathName) => Effect.Effect<string, SewedError, MainContext>;
  readonly rendererUrl: (name?: string) => Effect.Effect<URL, SewedError, MainContext>;
  readonly assetUrl: (assetPath: string) => Effect.Effect<URL, SewedError, MainContext>;
  readonly quit: Effect.Effect<void, SewedError, MainContext>;
  readonly exit: (code: number) => Effect.Effect<never, SewedError, MainContext>;
  readonly terminate: (code: number) => never;
  readonly menu: (
    options: ApplicationOptions,
  ) => Effect.Effect<MenuHandle, SewedError, MainContext | Scope.Scope>;
  readonly dock: DockOperations;
  readonly launches: Stream.Stream<Request, SewedError, MainContext>;
  readonly activations: Stream.Stream<Activation, SewedError, MainContext>;
  readonly decide: <Event, Answer, Timing extends "sync" | "async", R = never>(
    decidable: Decidable<Event, Answer, Timing, Composition, "app">,
    decider: DeciderFor<NoInfer<Event>, NoInfer<Answer>, NoInfer<Timing>, R>,
  ) => Effect.Effect<void, SewedError, MainContext | Scope.Scope | R>;
  readonly windows: Effect.Effect<ReadonlyArray<WindowEntry>, SewedError, MainContext>;
  readonly window: (id: string) => Effect.Effect<WindowHandle | null, SewedError, MainContext>;
  readonly focusedWindow: Effect.Effect<WindowEntry | null, SewedError, MainContext>;
  readonly windowsCreated: Stream.Stream<WindowEntry, SewedError, MainContext>;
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
      options: Options,
    ) => Effect.Effect<TrayHandle, SewedError, MainContext | Scope.Scope>;
  };
  readonly screen: {
    readonly primary: Effect.Effect<Display, SewedError, MainContext>;
    readonly all: Effect.Effect<ReadonlyArray<Display>, SewedError, MainContext>;
    readonly cursor: Effect.Effect<Point, SewedError, MainContext>;
    readonly changes: Stream.Stream<Change, SewedError, MainContext>;
  };
  readonly globalShortcut: {
    readonly register: (
      accelerator: Accelerator,
    ) => Effect.Effect<
      Stream.Stream<void, SewedError, MainContext>,
      SewedError,
      MainContext | Scope.Scope
    >;
    readonly isRegistered: (
      accelerator: Accelerator,
    ) => Effect.Effect<boolean, SewedError, MainContext>;
  };
  readonly clipboard: Core<MainContext>;
  readonly shell: ShellPolicyCore<MainContext>;
  readonly notification: NotificationPolicyCore<MainContext> & {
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
      options?: UpdaterOptions,
    ) => Effect.Effect<UpdaterHandle, SewedError, MainContext | Scope.Scope>;
  };
  readonly utility: {
    readonly spawn: <
      Rpcs extends Rpc.Any,
      Keys extends string,
      const B extends ReadonlyArray<Bound<Keys>> = [],
    >(
      entry: UtilityEntry<Rpcs, Keys> & Complete<Keys, B>,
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
