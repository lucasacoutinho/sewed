import { Effect, Stream } from "effect";
import type { Scope } from "effect";
import { ElectronContext, type MainContext } from "@sewed/core";
import type { DesktopContext } from "@sewed/core/desktop";
import * as Main from "@sewed/core/main";

export { ElectronContext };

/**
 * Runs a portable Sewed desktop program (or an Electron-specific program requiring
 * `ElectronContext`) on the Electron host. Provides `MainContext`, `DesktopHost`, and
 * `ElectronContext` in a single application scope.
 */
export const run = <E>(
  declarations: readonly Main.Declaration.Entry[],
  program: Effect.Effect<unknown, E, DesktopContext | ElectronContext | Scope.Scope>,
) => Main.App.run(declarations, program);

/** Marks an Effect as requiring `ElectronContext` so non-Electron hosts reject it at compile time. */
export const withElectron = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R | ElectronContext> => Effect.andThen(ElectronContext, effect);

/** Marks a Stream as requiring `ElectronContext` so non-Electron hosts reject it at compile time. */
export const streamWithElectron = <A, E, R>(
  stream: Stream.Stream<A, E, R>,
): Stream.Stream<A, E, R | ElectronContext> => Stream.unwrap(Effect.as(ElectronContext, stream));

/** Electron-specific application operations that require `ElectronContext`. */
export const App = {
  declare: Main.App.declare,
  declareWillFinishLaunching: Main.App.declareWillFinishLaunching,
  claimInstance: (options?: Main.App.ClaimOptions) => withElectron(Main.App.claimInstance(options)),
  gpu: (kind?: Parameters<typeof Main.App.gpu>[0]) => withElectron(Main.App.gpu(kind)),
  gpuFeatures: withElectron(Main.App.gpuFeatures),
  metrics: withElectron(Main.App.metrics),
  relaunch: (options?: Parameters<typeof Main.App.relaunch>[0]) =>
    withElectron(Main.App.relaunch(options)),
  loginItems: withElectron(Main.App.loginItems),
  setLoginItems: (settings: Parameters<typeof Main.App.setLoginItems>[0]) =>
    withElectron(Main.App.setLoginItems(settings)),
  setBadge: (count: number) => withElectron(Main.App.setBadge(count)),
  badge: withElectron(Main.App.badge),
  configureHostResolver: (options: Parameters<typeof Main.App.configureHostResolver>[0]) =>
    withElectron(Main.App.configureHostResolver(options)),
  fileIcon: (path: string, size?: Parameters<typeof Main.App.fileIcon>[1]) =>
    withElectron(Main.App.fileIcon(path, size)),
  taskbar: {
    jumpListSettings: withElectron(Main.App.taskbar.jumpListSettings),
    setUserTasks: (tasks: Parameters<typeof Main.App.taskbar.setUserTasks>[0]) =>
      withElectron(Main.App.taskbar.setUserTasks(tasks)),
    setJumpList: (categories: Parameters<typeof Main.App.taskbar.setJumpList>[0]) =>
      withElectron(Main.App.taskbar.setJumpList(categories)),
  },
};

/** Electron-only Chromium BrowserWindow with offscreen, webviewTag, and fenced automation. */
export const BrowserWindow = {
  make: <const A extends Parameters<typeof Main.BrowserWindow.make>[0]>(options?: A) =>
    withElectron(Main.BrowserWindow.make(options)),
};

/** Electron-only BaseWindow (without an embedded WebContents). */
export const BaseWindow = {
  make: (options?: Parameters<typeof Main.BaseWindow.make>[0]) =>
    withElectron(Main.BaseWindow.make(options)),
};

/** Electron-only full Chromium Session (`fromPath`, interception, protocols, permissions). */
export const Session = {
  defaultSession: withElectron(Main.Session.defaultSession),
  fromPartition: (partition: Parameters<typeof Main.Session.fromPartition>[0]) =>
    withElectron(Main.Session.fromPartition(partition)),
  fromPath: (directory: string, options?: Parameters<typeof Main.Session.fromPath>[1]) =>
    withElectron(Main.Session.fromPath(directory, options)),
};

/** Electron-only OS credential encryption (`safeStorage`). */
export const SafeStorage = {
  availability: withElectron(Main.SafeStorage.availability),
  allowPlainText: withElectron(Main.SafeStorage.allowPlainText),
  encrypt: (value: Parameters<typeof Main.SafeStorage.encrypt>[0]) =>
    withElectron(Main.SafeStorage.encrypt(value)),
  decrypt: (value: Parameters<typeof Main.SafeStorage.decrypt>[0]) =>
    withElectron(Main.SafeStorage.decrypt(value)),
};

export {
  CommandLine,
  ContentTracing,
  Declaration,
  DesktopCapturer,
  Download,
  Gpu,
  GuestView,
  Image,
  ImageView,
  InAppPurchase,
  NativeTheme,
  Net,
  NetLog,
  Paths,
  PowerMonitor,
  PowerSaveBlocker,
  Protocol,
  PushNotifications,
  SystemPreferences,
  TouchBar,
  View,
  WebContentsView,
} from "@sewed/core/main";

export type { MainContext };
