/**
 * Structural TypeScript contracts matching the Electrobun 2.x `electrobun/main` SDK projected by
 * Hutch (`.hutch/devkit/api/sdks/main/index.ts`). Kept dependency-free so `@sewed/electrobun`
 * builds and tests cleanly in Node and Bun without requiring `.hutch/devkit` at library compile time.
 */

export interface ElectrobunEvent<Data = unknown, Response = unknown> {
  readonly name?: string;
  readonly data: Data;
  response?: Response;
  readonly responseWasSet?: boolean;
  clearResponse?: () => void;
}

export interface ElectrobunRectangle {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ElectrobunPoint {
  readonly x: number;
  readonly y: number;
}

export interface ElectrobunDisplay {
  readonly id: number;
  readonly bounds: ElectrobunRectangle;
  readonly workArea: ElectrobunRectangle;
  readonly scaleFactor: number;
  readonly isPrimary: boolean;
}

export interface ElectrobunCookie {
  readonly name: string;
  readonly value: string;
  readonly domain?: string;
  readonly path?: string;
  readonly secure?: boolean;
  readonly httpOnly?: boolean;
  readonly sameSite?: "no_restriction" | "lax" | "strict";
  readonly expirationDate?: number;
}

export interface ElectrobunCookieFilter {
  readonly url?: string;
  readonly name?: string;
  readonly domain?: string;
  readonly path?: string;
  readonly secure?: boolean;
  readonly session?: boolean;
}

export type ElectrobunStorageType =
  | "cookies"
  | "localStorage"
  | "sessionStorage"
  | "indexedDB"
  | "webSQL"
  | "cache"
  | "all";

export type ElectrobunMenuItemConfig =
  | { readonly type: "divider" | "separator" }
  | {
      readonly type?: "normal";
      readonly label?: string;
      readonly action?: string;
      readonly role?: string;
      readonly accelerator?: string;
      readonly data?: unknown;
      readonly enabled?: boolean;
      readonly checked?: boolean;
      readonly hidden?: boolean;
      readonly tooltip?: string;
      readonly submenu?: Array<ElectrobunMenuItemConfig>;
    };

export interface ElectrobunBrowserViewOptions {
  readonly url?: string | null;
  readonly html?: string | null;
  readonly preload?: string | null;
  readonly viewsRoot?: string | null;
  readonly allowedProtocols?: { readonly views?: boolean; readonly appData?: boolean };
  readonly renderer?: "native" | "cef";
  readonly partition?: string | null;
  readonly frame?: ElectrobunRectangle;
  readonly hostWebviewId?: number;
  readonly autoResize?: boolean;
  readonly windowId?: number;
  readonly navigationRules?: string | null;
  readonly sandbox?: boolean;
  readonly startTransparent?: boolean;
  readonly startPassthrough?: boolean;
  readonly spellCheck?: boolean;
}

export interface ElectrobunGpuWindowOptions {
  readonly title?: string;
  readonly frame?: {
    readonly x?: number;
    readonly y?: number;
    readonly width: number;
    readonly height: number;
  };
  readonly styleMask?: Record<string, boolean>;
  readonly titleBarStyle?: "hidden" | "hiddenInset" | "default";
  readonly transparent?: boolean;
  readonly activate?: boolean;
  readonly trafficLightOffset?: ElectrobunPoint;
}

export interface ElectrobunGpuWindow {
  readonly id: number;
  readonly wgpuViewId: number;
  readonly ptr: unknown;
  title: string;
  setTitle(title: string): void;
  close(): void;
  requestClose(): void;
  activate(): void;
  show(): void;
  showInactive(): void;
  hide(): void;
  isVisible(): boolean;
  minimize(): void;
  unminimize(): void;
  isMinimized(): boolean;
  maximize(): void;
  unmaximize(): void;
  isMaximized(): boolean;
  setFullScreen(fullScreen: boolean): void;
  isFullScreen(): boolean;
  setAlwaysOnTop(alwaysOnTop: boolean): void;
  isAlwaysOnTop(): boolean;
  setPosition(x: number, y: number): void;
  center?(): void;
  setSize?(width: number, height: number): void;
  setFrame?(x: number, y: number, width: number, height: number): void;
  getFrame?(): ElectrobunRectangle;
  on?(name: string, handler: (event: unknown) => void): void;
}

export interface ElectrobunWGPUViewOptions {
  readonly frame?: ElectrobunRectangle;
  readonly autoResize?: boolean;
  readonly windowId?: number;
  readonly startTransparent?: boolean;
  readonly startPassthrough?: boolean;
}

export type ElectrobunNativeHandle = number | bigint | object | null;

export interface ElectrobunWGPUView {
  readonly id: number;
  readonly windowId: number;
  readonly ptr: unknown;
  readonly isRemoved: boolean;
  setFrame(x: number, y: number, width: number, height: number): void;
  setTransparent(transparent: boolean): void;
  setAlphaBlending(enabled: boolean): void;
  setPassthrough(passthrough: boolean): void;
  setHidden(hidden: boolean): void;
  getNativeHandle(): ElectrobunNativeHandle;
  remove(): void;
}

export interface ElectrobunBrowserView {
  readonly id: number;
  readonly windowId: number;
  url: string | null;
  loadURL(url: string): void;
  loadHTML(html: string): void;
  setNavigationRules(rules: Array<string>): void;
  findInPage(searchText: string, options?: { forward?: boolean; matchCase?: boolean }): void;
  stopFindInPage(): void;
  openDevTools(): void;
  closeDevTools(): void;
  setPageZoom(zoomLevel: number): void;
  getPageZoom(): number;
  executeJavascript(js: string): void;
  remove(): void;
  on(
    name:
      | "will-navigate"
      | "did-navigate"
      | "did-navigate-in-page"
      | "did-commit-navigation"
      | "dom-ready"
      | "download-started"
      | "download-progress"
      | "download-completed"
      | "download-failed",
    handler: (event: unknown) => void,
  ): void;
}

export interface ElectrobunWindowOptions {
  readonly title?: string;
  readonly frame?: {
    readonly x?: number;
    readonly y?: number;
    readonly width: number;
    readonly height: number;
  };
  readonly url?: string | null;
  readonly html?: string | null;
  readonly preload?: string | null;
  readonly viewsRoot?: string | null;
  readonly allowedProtocols?: { readonly views?: boolean; readonly appData?: boolean };
  readonly renderer?: "native" | "cef";
  readonly styleMask?: Record<string, boolean>;
  readonly titleBarStyle?: "hidden" | "hiddenInset" | "default";
  readonly transparent?: boolean;
  readonly hidden?: boolean;
  readonly navigationRules?: string | null;
  readonly sandbox?: boolean;
}

export interface ElectrobunBrowserWindow {
  readonly id: number;
  title: string;
  readonly webview: ElectrobunBrowserView;
  setTitle(title: string): void;
  close(): void;
  requestClose(): void;
  activate(): void;
  show(): void;
  showInactive(): void;
  hide(): void;
  isVisible(): boolean;
  minimize(): void;
  unminimize(): void;
  isMinimized(): boolean;
  maximize(): void;
  unmaximize(): void;
  isMaximized(): boolean;
  setFullScreen(fullScreen: boolean): void;
  isFullScreen(): boolean;
  setAlwaysOnTop(alwaysOnTop: boolean): void;
  isAlwaysOnTop(): boolean;
  setPosition(x: number, y: number): void;
  center(): void;
  setSize(width: number, height: number): void;
  setFrame(x: number, y: number, width: number, height: number): void;
  getFrame(): ElectrobunRectangle;
  setPageZoom(zoomLevel: number): void;
  getPageZoom(): number;
  on(name: string, handler: (event: unknown) => void): void;
}

export interface ElectrobunTray {
  readonly id: number;
  visible: boolean;
  setTitle(title: string): void;
  setImage(imgPath: string): void;
  setMenu(menu: Array<ElectrobunMenuItemConfig>): void;
  setVisible(visible: boolean): void;
  getBounds(): ElectrobunRectangle;
  on(name: "tray-clicked", handler: (event: unknown) => void): void;
  remove(): void;
}

export interface ElectrobunSessionInstance {
  readonly partition: string;
  readonly cookies: {
    get(filter?: ElectrobunCookieFilter): Array<ElectrobunCookie>;
    set(cookie: ElectrobunCookie): boolean;
    remove(url: string, name: string): boolean;
    clear(): void;
  };
  clearStorageData(types?: Array<ElectrobunStorageType> | "all"): void;
}

export interface ElectrobunPaths {
  readonly home: string;
  readonly appData: string;
  readonly config: string;
  readonly cache: string;
  readonly temp: string;
  readonly logs: string;
  readonly documents: string;
  readonly downloads: string;
  readonly desktop: string;
  readonly pictures: string;
  readonly music: string;
  readonly videos: string;
  readonly userData: string;
  readonly userCache: string;
  readonly userLogs: string;
}

export interface ElectrobunUtils {
  readonly paths: ElectrobunPaths;
  moveToTrash(path: string): boolean | void;
  showItemInFolder(path: string): boolean | void;
  openExternal(url: string): boolean;
  openPath(path: string): boolean;
  setDockIconVisible(visible: boolean): void;
  isDockIconVisible(): boolean;
  showNotification(options: {
    readonly title: string;
    readonly body?: string;
    readonly subtitle?: string;
    readonly silent?: boolean;
    readonly id?: string;
  }): string;
  onNotificationClick(callback: (notification: { readonly id?: string }) => void): () => void;
  quit(code?: number): boolean;
  openFileDialog(opts?: {
    readonly startingFolder?: string;
    readonly allowedFileTypes?: string;
    readonly canChooseFiles?: boolean;
    readonly canChooseDirectory?: boolean;
    readonly allowsMultipleSelection?: boolean;
  }): Promise<Array<string>>;
  saveFileDialog?: (opts?: {
    readonly startingFolder?: string;
    readonly defaultName?: string;
    readonly allowedFileTypes?: string;
  }) => Promise<string | null>;
  showMessageBox(opts?: {
    readonly type?: "info" | "warning" | "error" | "question";
    readonly title?: string;
    readonly message?: string;
    readonly detail?: string;
    readonly buttons?: Array<string>;
    readonly defaultId?: number;
    readonly cancelId?: number;
  }): Promise<{ readonly response: number }>;
  clipboardReadText(): string | null;
  clipboardWriteText(text: string): void;
  clipboardReadImage(): Uint8Array | null;
  clipboardWriteImage(pngData: Uint8Array): void;
  clipboardClear(): void;
  clipboardAvailableFormats(): Array<string>;
}

export interface ElectrobunEventEmitter {
  on(event: string, listener: (event: unknown) => void): void;
  off(event: string, listener: (event: unknown) => void): void;
  removeListener?(event: string, listener: (event: unknown) => void): void;
}

export interface ElectrobunBuildConfig {
  readonly defaultRenderer?: "native" | "cef";
  readonly isPackaged?: boolean;
  readonly runtime?: { readonly exitOnLastWindowClosed?: boolean };
}

export interface ElectrobunUpdater {
  checkForUpdate(): Promise<{
    readonly version: string;
    readonly hash: string;
    readonly updateAvailable: boolean;
    readonly updateReady: boolean;
    readonly error: string;
  }>;
  downloadUpdate(): Promise<void>;
  applyUpdate(): Promise<void>;
  localInfo?: {
    version(): Promise<string>;
    hash(): Promise<string>;
    channel(): Promise<string>;
    name(): Promise<string>;
  };
}

/** Structural contract matching `import * as Electrobun from "electrobun/main"`. */
export interface ElectrobunModule {
  readonly BrowserWindow: new (options?: ElectrobunWindowOptions) => ElectrobunBrowserWindow;
  readonly BrowserView?: new (options?: ElectrobunBrowserViewOptions) => ElectrobunBrowserView;
  readonly GpuWindow?: new (options?: ElectrobunGpuWindowOptions) => ElectrobunGpuWindow;
  readonly WGPUView?: new (options?: ElectrobunWGPUViewOptions) => ElectrobunWGPUView;
  readonly Tray: new (options?: {
    readonly title?: string;
    readonly image?: string;
    readonly template?: boolean;
    readonly width?: number;
    readonly height?: number;
  }) => ElectrobunTray;
  readonly Utils: ElectrobunUtils;
  readonly ApplicationMenu: {
    setApplicationMenu(menu: Array<ElectrobunMenuItemConfig>): void;
    on(name: "application-menu-clicked", handler: (event: unknown) => void): void;
  };
  readonly ContextMenu: {
    showContextMenu(menu: Array<ElectrobunMenuItemConfig>): void;
    on(name: "context-menu-clicked", handler: (event: unknown) => void): void;
  };
  readonly Dock: {
    isSupported(): boolean;
    setMenu(menu: Array<ElectrobunMenuItemConfig> | null): boolean;
    setBadge(label: string): boolean;
    setProgress(progress: number | null): boolean;
    on(name: "dock-menu-clicked", handler: (event: unknown) => void): () => void;
  };
  readonly Screen: {
    getPrimaryDisplay(): ElectrobunDisplay;
    getAllDisplays(): Array<ElectrobunDisplay>;
    getCursorScreenPoint(): ElectrobunPoint;
    captureRegion(rectangle: ElectrobunRectangle): Uint8Array | null;
    getMouseButtons(): bigint;
  };
  readonly GlobalShortcut: {
    register(accelerator: string, callback: () => void): boolean;
    unregister(accelerator: string): boolean;
    unregisterAll(): void;
    isRegistered(accelerator: string): boolean;
  };
  readonly Session: {
    fromPartition(partition: string): ElectrobunSessionInstance;
    readonly defaultSession: ElectrobunSessionInstance;
  };
  readonly Updater?: ElectrobunUpdater;
  readonly BuildConfig?: {
    getSync(): ElectrobunBuildConfig;
  };
  readonly default?: {
    readonly events?: ElectrobunEventEmitter;
  };
  readonly events?: ElectrobunEventEmitter;
}
