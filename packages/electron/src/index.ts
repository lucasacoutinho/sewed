import { Effect, Layer, Stream } from "effect";
import type { Scope } from "effect";
import { ElectronContext, SewedError } from "@sewed/core";
import type { MainContext, Automation, GuestView as GuestViewTypes } from "@sewed/core";
import type { DesktopContext } from "@sewed/core/desktop";
import {
  App as MainApp,
  BrowserWindow as MainBrowserWindow,
  BaseWindow as MainBaseWindow,
  Session as MainSession,
  SafeStorage as MainSafeStorage,
  GuestView as MainGuestView,
  Protocol as MainProtocol,
  CommandLine as MainCommandLine,
  ContentTracing as MainContentTracing,
  DesktopCapturer as MainDesktopCapturer,
  Download as MainDownload,
  Image as MainImage,
  ImageView as MainImageView,
  InAppPurchase as MainInAppPurchase,
  NativeTheme as MainNativeTheme,
  Net as MainNet,
  NetLog as MainNetLog,
  PowerMonitor as MainPowerMonitor,
  PowerSaveBlocker as MainPowerSaveBlocker,
  PushNotifications as MainPushNotifications,
  SystemPreferences as MainSystemPreferences,
  TouchBar as MainTouchBar,
  View as MainView,
  WebContentsView as MainWebContentsView,
} from "@sewed/core/main";
import type { Declaration as MainDeclaration } from "@sewed/core/main";

export { ElectronContext };

export interface RunOptions extends MainApp.RunOptions {
  /** Pre-readiness Electron declarations (`App.declare`, `Paths.declare`, `CommandLine.declare`). */
  readonly declarations?: ReadonlyArray<MainDeclaration.Entry>;
}

/**
 * Runs a portable Sewed desktop program (or an Electron-specific program requiring
 * `ElectronContext`) on the Electron host. Provides `MainContext`, `DesktopHost`, and
 * `ElectronContext` in a single application scope.
 */
export function run<E>(
  program: Effect.Effect<unknown, E, DesktopContext | ElectronContext | Scope.Scope>,
  options?: RunOptions,
): ReturnType<typeof MainApp.run>;
export function run<E>(
  declarations: ReadonlyArray<MainDeclaration.Entry>,
  program: Effect.Effect<unknown, E, DesktopContext | ElectronContext | Scope.Scope>,
): ReturnType<typeof MainApp.run>;
export function run<E>(
  first:
    | Effect.Effect<unknown, E, DesktopContext | ElectronContext | Scope.Scope>
    | ReadonlyArray<MainDeclaration.Entry>,
  second?: Effect.Effect<unknown, E, DesktopContext | ElectronContext | Scope.Scope> | RunOptions,
) {
  if (Effect.isEffect(first)) {
    const options = second !== undefined && !Effect.isEffect(second) ? second : undefined;
    return MainApp.run(options?.declarations ?? [], first, options);
  }
  if (second === undefined || !Effect.isEffect(second)) {
    throw new SewedError({ code: "Protocol", message: "Electron.run requires an Effect program" });
  }
  return MainApp.run(first, second);
}

/** Marks an Effect as requiring `ElectronContext` so non-Electron hosts reject it at compile time. */
export const withElectron = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R | ElectronContext> => Effect.andThen(ElectronContext, effect);

/** Marks a Stream as requiring `ElectronContext` so non-Electron hosts reject it at compile time. */
export const streamWithElectron = <A, E, R>(
  stream: Stream.Stream<A, E, R>,
): Stream.Stream<A, E, R | ElectronContext> => Stream.unwrap(Effect.as(ElectronContext, stream));

/** Marks a Layer as requiring `ElectronContext` so non-Electron hosts reject it at compile time. */
export const layerWithElectron = <ROut, E, RIn>(
  layer: Layer.Layer<ROut, E, RIn>,
): Layer.Layer<ROut, E, RIn | ElectronContext> => Layer.unwrap(Effect.as(ElectronContext, layer));

type ElectronScopedValue<T> =
  T extends Effect.Effect<infer A, infer E, infer R>
    ? Effect.Effect<A, E, R | ElectronContext>
    : T extends Stream.Stream<infer A, infer E, infer R>
      ? Stream.Stream<A, E, R | ElectronContext>
      : T extends Layer.Layer<infer ROut, infer E, infer RIn>
        ? Layer.Layer<ROut, E, RIn | ElectronContext>
        : T extends (...args: infer Args) => infer Ret
          ? (...args: Args) => ElectronScopedValue<Ret>
          : T;

type ElectronScopedModule<M extends object> = {
  readonly [K in keyof M]: ElectronScopedValue<M[K]>;
};

const effectFn =
  <Args extends ReadonlyArray<unknown>, A, E, R>(
    fn: (...args: Args) => Effect.Effect<A, E, R>,
  ): ((...args: Args) => Effect.Effect<A, E, R | ElectronContext>) =>
  (...args) =>
    withElectron(fn(...args));

const streamFn =
  <Args extends ReadonlyArray<unknown>, A, E, R>(
    fn: (...args: Args) => Stream.Stream<A, E, R>,
  ): ((...args: Args) => Stream.Stream<A, E, R | ElectronContext>) =>
  (...args) =>
    streamWithElectron(fn(...args));

const layerFn =
  <Args extends ReadonlyArray<unknown>, ROut, E, RIn>(
    fn: (...args: Args) => Layer.Layer<ROut, E, RIn>,
  ): ((...args: Args) => Layer.Layer<ROut, E, RIn | ElectronContext>) =>
  (...args) =>
    layerWithElectron(fn(...args));

/** Electron-specific application operations that require `ElectronContext`. */
export const App = {
  declare: MainApp.declare,
  declareWillFinishLaunching: MainApp.declareWillFinishLaunching,
  claimInstance: (options?: MainApp.ClaimOptions) => withElectron(MainApp.claimInstance(options)),
  gpu: (kind?: Parameters<typeof MainApp.gpu>[0]) => withElectron(MainApp.gpu(kind)),
  gpuFeatures: withElectron(MainApp.gpuFeatures),
  metrics: withElectron(MainApp.metrics),
  relaunch: (options?: Parameters<typeof MainApp.relaunch>[0]) =>
    withElectron(MainApp.relaunch(options)),
  loginItems: withElectron(MainApp.loginItems),
  setLoginItems: (settings: Parameters<typeof MainApp.setLoginItems>[0]) =>
    withElectron(MainApp.setLoginItems(settings)),
  setBadge: (count: number) => withElectron(MainApp.setBadge(count)),
  badge: withElectron(MainApp.badge),
  configureHostResolver: (options: Parameters<typeof MainApp.configureHostResolver>[0]) =>
    withElectron(MainApp.configureHostResolver(options)),
  fileIcon: (path: string, size?: Parameters<typeof MainApp.fileIcon>[1]) =>
    withElectron(MainApp.fileIcon(path, size)),
  taskbar: {
    jumpListSettings: withElectron(MainApp.taskbar.jumpListSettings),
    setUserTasks: (tasks: Parameters<typeof MainApp.taskbar.setUserTasks>[0]) =>
      withElectron(MainApp.taskbar.setUserTasks(tasks)),
    setJumpList: (categories: Parameters<typeof MainApp.taskbar.setJumpList>[0]) =>
      withElectron(MainApp.taskbar.setJumpList(categories)),
  },
};

/** Electron-only Chromium BrowserWindow with offscreen, webviewTag, and fenced automation. */
export const BrowserWindow = {
  make: <const A extends Parameters<typeof MainBrowserWindow.make>[0]>(options?: A) =>
    withElectron(MainBrowserWindow.make(options)),
};

/** Electron-only BaseWindow (without an embedded WebContents). */
export const BaseWindow = {
  make: (options?: Parameters<typeof MainBaseWindow.make>[0]) =>
    withElectron(MainBaseWindow.make(options)),
};

/** Electron-only full Chromium Session (`fromPath`, interception, protocols, permissions). */
export const Session = {
  defaultSession: withElectron(MainSession.defaultSession),
  fromPartition: (partition: Parameters<typeof MainSession.fromPartition>[0]) =>
    withElectron(MainSession.fromPartition(partition)),
  fromPath: (directory: string, options?: Parameters<typeof MainSession.fromPath>[1]) =>
    withElectron(MainSession.fromPath(directory, options)),
};

/** Electron-only OS credential encryption (`safeStorage`). */
export const SafeStorage = {
  availability: withElectron(MainSafeStorage.availability),
  allowPlainText: withElectron(MainSafeStorage.allowPlainText),
  encrypt: (value: Parameters<typeof MainSafeStorage.encrypt>[0]) =>
    withElectron(MainSafeStorage.encrypt(value)),
  decrypt: (value: Parameters<typeof MainSafeStorage.decrypt>[0]) =>
    withElectron(MainSafeStorage.decrypt(value)),
};

/** Electron-only Chromium guest views (`ElectronContext`-scoped, preserving automation typing). */
export const GuestView: {
  readonly HostPolicy: typeof GuestViewTypes.HostPolicy;
  readonly InputPolicy: typeof GuestViewTypes.InputPolicy;
  readonly Settings: typeof GuestViewTypes.Settings;
  readonly WebRtcPolicy: typeof GuestViewTypes.WebRtcPolicy;
  readonly capability: typeof GuestViewTypes.capability;
  readonly protocol: typeof GuestViewTypes.protocol;
  readonly make: <const A extends Automation.Declaration = Record<string, never>>(
    options: GuestViewTypes.Options<A>,
  ) => Effect.Effect<
    MainGuestView.Handle<A>,
    SewedError,
    MainContext | ElectronContext | Scope.Scope
  >;
  readonly native: (
    guest: MainGuestView.Handle,
    policy: GuestViewTypes.HostPolicy,
  ) => Layer.Layer<typeof GuestViewTypes.capability, SewedError, MainContext | ElectronContext>;
} = {
  HostPolicy: MainGuestView.HostPolicy,
  InputPolicy: MainGuestView.InputPolicy,
  Settings: MainGuestView.Settings,
  WebRtcPolicy: MainGuestView.WebRtcPolicy,
  capability: MainGuestView.capability,
  protocol: MainGuestView.protocol,
  make: <const A extends Automation.Declaration = Record<string, never>>(
    options: GuestViewTypes.Options<A>,
  ) => withElectron(MainGuestView.make(options)),
  native: (guest, policy) => layerWithElectron(MainGuestView.native(guest, policy)),
};

/** Electron-only custom URI protocol registration (`ElectronContext`-scoped). */
export const Protocol = {
  Privileges: MainProtocol.Privileges,
  scheme: MainProtocol.scheme,
  declare: MainProtocol.declare,
  handle: <E, R>(
    ...args: Parameters<typeof MainProtocol.handle<E, R>>
  ): Effect.Effect<void, SewedError, MainContext | ElectronContext | Scope.Scope | R> =>
    withElectron(MainProtocol.handle<E, R>(...args)),
  handleWeb: (
    ...args: Parameters<typeof MainProtocol.handleWeb>
  ): Effect.Effect<void, SewedError, MainContext | ElectronContext | Scope.Scope> =>
    withElectron(MainProtocol.handleWeb(...args)),
  serveFiles: (
    ...args: Parameters<typeof MainProtocol.serveFiles>
  ): Effect.Effect<void, SewedError, MainContext | ElectronContext | Scope.Scope> =>
    withElectron(MainProtocol.serveFiles(...args)),
};

export const CommandLine: ElectronScopedModule<typeof MainCommandLine> = {
  declare: MainCommandLine.declare,
  declareArgument: MainCommandLine.declareArgument,
  declareRemoval: MainCommandLine.declareRemoval,
  has: effectFn(MainCommandLine.has),
  value: effectFn(MainCommandLine.value),
};
export const ContentTracing: ElectronScopedModule<typeof MainContentTracing> = {
  ...MainContentTracing,
  categories: withElectron(MainContentTracing.categories),
  bufferUsage: withElectron(MainContentTracing.bufferUsage),
  record: effectFn(MainContentTracing.record),
};
export const DesktopCapturer: ElectronScopedModule<typeof MainDesktopCapturer> = {
  ...MainDesktopCapturer,
  sources: effectFn(MainDesktopCapturer.sources),
};
export const Download: ElectronScopedModule<typeof MainDownload> = {
  ...MainDownload,
  start: effectFn(MainDownload.start),
};
export const Image: ElectronScopedModule<typeof MainImage> = {
  ...MainImage,
  ResizeOptions: MainImage.ResizeOptions,
  EncodeOptions: MainImage.EncodeOptions,
  decode: effectFn(MainImage.decode),
  resize: effectFn(MainImage.resize),
  encode: effectFn(MainImage.encode),
  thumbnail: effectFn(MainImage.thumbnail),
  named: effectFn(MainImage.named),
  menuSymbol: effectFn(MainImage.menuSymbol),
  toDataUrl: effectFn(MainImage.toDataUrl),
  fromDataUrl: effectFn(MainImage.fromDataUrl),
};
export const ImageView: ElectronScopedModule<typeof MainImageView> = {
  make: effectFn(MainImageView.make),
};
export const InAppPurchase: ElectronScopedModule<typeof MainInAppPurchase> = {
  ...MainInAppPurchase,
  canMakePayments: withElectron(MainInAppPurchase.canMakePayments),
  products: effectFn(MainInAppPurchase.products),
  purchase: effectFn(MainInAppPurchase.purchase),
  finishAll: withElectron(MainInAppPurchase.finishAll),
  finish: effectFn(MainInAppPurchase.finish),
  restore: withElectron(MainInAppPurchase.restore),
  receiptUrl: withElectron(MainInAppPurchase.receiptUrl),
  transactions: streamWithElectron(MainInAppPurchase.transactions),
};
export const NativeTheme: ElectronScopedModule<typeof MainNativeTheme> = {
  ...MainNativeTheme,
  current: withElectron(MainNativeTheme.current),
  setSource: effectFn(MainNativeTheme.setSource),
  state: streamWithElectron(MainNativeTheme.state),
  native: layerFn(MainNativeTheme.native),
};
export const Net: ElectronScopedModule<typeof MainNet> = {
  ...MainNet,
  layer: layerFn(MainNet.layer),
  online: withElectron(MainNet.online),
  resolveHost: effectFn(MainNet.resolveHost),
  webSocket: effectFn(MainNet.webSocket),
};
export const NetLog: ElectronScopedModule<typeof MainNetLog> = {
  ...MainNetLog,
  record: effectFn(MainNetLog.record),
};
export const PowerMonitor: ElectronScopedModule<typeof MainPowerMonitor> = {
  ...MainPowerMonitor,
  state: effectFn(MainPowerMonitor.state),
  events: streamWithElectron(MainPowerMonitor.events),
  native: layerFn(MainPowerMonitor.native),
};
export const PowerSaveBlocker: ElectronScopedModule<typeof MainPowerSaveBlocker> = {
  ...MainPowerSaveBlocker,
  hold: effectFn(MainPowerSaveBlocker.hold),
};
export const PushNotifications: ElectronScopedModule<typeof MainPushNotifications> = {
  register: withElectron(MainPushNotifications.register),
  unregister: withElectron(MainPushNotifications.unregister),
  notifications: streamWithElectron(MainPushNotifications.notifications),
};
export const SystemPreferences: ElectronScopedModule<typeof MainSystemPreferences> = {
  ...MainSystemPreferences,
  animation: withElectron(MainSystemPreferences.animation),
  accentColor: withElectron(MainSystemPreferences.accentColor),
  appearance: withElectron(MainSystemPreferences.appearance),
  mediaAccess: effectFn(MainSystemPreferences.mediaAccess),
  askForMediaAccess: effectFn(MainSystemPreferences.askForMediaAccess),
  color: effectFn(MainSystemPreferences.color),
  systemColor: effectFn(MainSystemPreferences.systemColor),
  changes: streamWithElectron(MainSystemPreferences.changes),
  canPromptTouchId: withElectron(MainSystemPreferences.canPromptTouchId),
  promptTouchId: effectFn(MainSystemPreferences.promptTouchId),
  trustedAccessibilityClient: effectFn(MainSystemPreferences.trustedAccessibilityClient),
  swipeTrackingFromScrollEvents: withElectron(MainSystemPreferences.swipeTrackingFromScrollEvents),
  registerDefaults: effectFn(MainSystemPreferences.registerDefaults),
  userDefault: effectFn(MainSystemPreferences.userDefault),
  setUserDefault: effectFn(MainSystemPreferences.setUserDefault),
  removeUserDefault: effectFn(MainSystemPreferences.removeUserDefault),
  notifications: streamFn(MainSystemPreferences.notifications),
  postNotification: effectFn(MainSystemPreferences.postNotification),
};
export const TouchBar: ElectronScopedModule<typeof MainTouchBar> = MainTouchBar;
export const View: ElectronScopedModule<typeof MainView> = {
  make: effectFn(MainView.make),
};
export const WebContentsView: ElectronScopedModule<typeof MainWebContentsView> = {
  make: effectFn(MainWebContentsView.make),
};

export { Declaration, Gpu, Paths } from "@sewed/core/main";

export type { MainContext };
