import { isAbsolute, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { Effect, Layer, Stream } from "effect";
import type { Scope } from "effect";
import {
  ElectronContext,
  MainContext,
  SewedError,
  type Automation,
  type GuestView as GuestViewTypes,
} from "@sewed/core";
import { DesktopHost, type DesktopContext } from "@sewed/core/desktop";
import * as Main from "@sewed/core/main";

export { ElectronContext };

export interface RunOptions {
  /** Pre-readiness Electron declarations (`App.declare`, `Paths.declare`, `CommandLine.declare`). */
  readonly declarations?: readonly Main.Declaration.Entry[];
  /** Optional explicit renderer URL overrides keyed by surface name (e.g. `"main"`). */
  readonly renderers?: Readonly<Record<string, URL | string>>;
  /** Optional base directory for `App.asset(...)` worker/utility resolution. */
  readonly assetsDir?: string;
}

const isSafePath = (value: string): boolean =>
  value !== "" &&
  !isAbsolute(value) &&
  !value.includes("\\") &&
  !value.includes("\0") &&
  !value.split("/").some((segment) => segment === "" || segment === "." || segment === "..");

/**
 * Runs a portable Sewed desktop program (or an Electron-specific program requiring
 * `ElectronContext`) on the Electron host. Provides `MainContext`, `DesktopHost`, and
 * `ElectronContext` in a single application scope.
 */
export function run<E>(
  program: Effect.Effect<unknown, E, DesktopContext | ElectronContext | Scope.Scope>,
  options?: RunOptions,
): ReturnType<typeof Main.App.run>;
export function run<E>(
  declarations: readonly Main.Declaration.Entry[],
  program: Effect.Effect<unknown, E, DesktopContext | ElectronContext | Scope.Scope>,
): ReturnType<typeof Main.App.run>;
export function run<E>(
  first:
    | Effect.Effect<unknown, E, DesktopContext | ElectronContext | Scope.Scope>
    | readonly Main.Declaration.Entry[],
  second?: Effect.Effect<unknown, E, DesktopContext | ElectronContext | Scope.Scope> | RunOptions,
) {
  if (Effect.isEffect(first)) {
    const options = second !== undefined && !Effect.isEffect(second) ? second : undefined;
    const declarations = options?.declarations ?? [];
    if (options?.renderers === undefined && options?.assetsDir === undefined) {
      return Main.App.run(declarations, first);
    }
    const renderers = options.renderers;
    const assetsDir = options.assetsDir !== undefined ? resolve(options.assetsDir) : undefined;
    const wrapped = Effect.provideServiceEffect(
      first,
      DesktopHost,
      Effect.map(DesktopHost, (base) => ({
        ...base,
        app: {
          ...base.app,
          ...(renderers === undefined
            ? {}
            : {
                rendererUrl: (name = "main") => {
                  const override = renderers[name];
                  if (override === undefined) return base.app.rendererUrl(name);
                  return Effect.andThen(
                    MainContext,
                    Effect.try({
                      try: () => (typeof override === "string" ? new URL(override) : override),
                      catch: (cause) =>
                        new SewedError({
                          code: "Protocol",
                          message: `Invalid renderer URL override for ${name}`,
                          cause,
                        }),
                    }),
                  );
                },
              }),
          ...(assetsDir === undefined
            ? {}
            : {
                assetUrl: (assetPath: string) =>
                  Effect.andThen(
                    MainContext,
                    Effect.try({
                      try: () => {
                        if (!isSafePath(assetPath))
                          throw new SewedError({
                            code: "Protocol",
                            message: `Invalid asset path: ${assetPath}`,
                          });
                        const target = resolve(assetsDir, assetPath);
                        const rel = relative(assetsDir, target);
                        if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel))
                          throw new SewedError({
                            code: "Protocol",
                            message: `Asset path escapes assets directory: ${assetPath}`,
                          });
                        return new URL(pathToFileURL(target).href);
                      },
                      catch: (cause) =>
                        cause instanceof SewedError
                          ? cause
                          : new SewedError({
                              code: "Protocol",
                              message: "Could not resolve asset URL",
                              cause,
                            }),
                    }),
                  ),
              }),
        },
      })),
    );
    return Main.App.run(declarations, wrapped);
  }
  if (second === undefined || !Effect.isEffect(second))
    throw new SewedError({ code: "Protocol", message: "Electron.run requires an Effect program" });
  return Main.App.run(first, second);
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

type ElectronScopedModule<M extends Record<string, unknown>> = {
  readonly [K in keyof M]: ElectronScopedValue<M[K]>;
};

const wrapRuntimeValue = (value: unknown): unknown => {
  if (Effect.isEffect(value)) return withElectron(value);
  if (Stream.isStream(value)) return streamWithElectron(value);
  if (Layer.isLayer(value)) return layerWithElectron(value);
  if (typeof value === "function") {
    return (...args: readonly unknown[]) =>
      wrapRuntimeValue((value as (...input: readonly unknown[]) => unknown)(...args));
  }
  return value;
};

const requireElectronModule = <M extends Record<string, unknown>>(
  mod: M,
): ElectronScopedModule<M> => {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(mod)) {
    out[key] = wrapRuntimeValue(mod[key]);
  }
  return out as ElectronScopedModule<M>;
};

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

/** Electron-only Chromium guest views (`ElectronContext`-scoped, preserving automation typing). */
export const GuestView: {
  readonly HostPolicy: typeof GuestViewTypes.HostPolicy;
  readonly InputPolicy: typeof GuestViewTypes.InputPolicy;
  readonly Settings: typeof GuestViewTypes.Settings;
  readonly WebRtcPolicy: typeof GuestViewTypes.WebRtcPolicy;
  readonly capability: typeof GuestViewTypes.capability;
  readonly protocol: typeof GuestViewTypes.protocol;
  readonly make: <const A extends Automation.Declaration = {}>(
    options: GuestViewTypes.Options<A>,
  ) => Effect.Effect<
    Main.GuestView.Handle<A>,
    SewedError,
    MainContext | ElectronContext | Scope.Scope
  >;
  readonly native: (
    guest: Main.GuestView.Handle,
    policy: GuestViewTypes.HostPolicy,
  ) => Layer.Layer<typeof GuestViewTypes.capability, SewedError, MainContext | ElectronContext>;
} = {
  HostPolicy: Main.GuestView.HostPolicy,
  InputPolicy: Main.GuestView.InputPolicy,
  Settings: Main.GuestView.Settings,
  WebRtcPolicy: Main.GuestView.WebRtcPolicy,
  capability: Main.GuestView.capability,
  protocol: Main.GuestView.protocol,
  make: <const A extends Automation.Declaration = {}>(options: GuestViewTypes.Options<A>) =>
    withElectron(Main.GuestView.make(options)),
  native: (guest, policy) => layerWithElectron(Main.GuestView.native(guest, policy)),
};

/** Electron-only custom URI protocol registration (`ElectronContext`-scoped). */
export const Protocol = {
  Privileges: Main.Protocol.Privileges,
  scheme: Main.Protocol.scheme,
  declare: Main.Protocol.declare,
  handle: <E, R>(
    ...args: Parameters<typeof Main.Protocol.handle<E, R>>
  ): Effect.Effect<void, SewedError, MainContext | ElectronContext | Scope.Scope | R> =>
    withElectron(Main.Protocol.handle<E, R>(...args)),
  handleWeb: (
    ...args: Parameters<typeof Main.Protocol.handleWeb>
  ): Effect.Effect<void, SewedError, MainContext | ElectronContext | Scope.Scope> =>
    withElectron(Main.Protocol.handleWeb(...args)),
  serveFiles: (
    ...args: Parameters<typeof Main.Protocol.serveFiles>
  ): Effect.Effect<void, SewedError, MainContext | ElectronContext | Scope.Scope> =>
    withElectron(Main.Protocol.serveFiles(...args)),
};

export const CommandLine = requireElectronModule(Main.CommandLine);
export const ContentTracing = requireElectronModule(Main.ContentTracing);
export const DesktopCapturer = requireElectronModule(Main.DesktopCapturer);
export const Download = requireElectronModule(Main.Download);
export const Image = requireElectronModule(Main.Image);
export const ImageView = requireElectronModule(Main.ImageView);
export const InAppPurchase = requireElectronModule(Main.InAppPurchase);
export const NativeTheme = requireElectronModule(Main.NativeTheme);
export const Net = requireElectronModule(Main.Net);
export const NetLog = requireElectronModule(Main.NetLog);
export const PowerMonitor = requireElectronModule(Main.PowerMonitor);
export const PowerSaveBlocker = requireElectronModule(Main.PowerSaveBlocker);
export const PushNotifications = requireElectronModule(Main.PushNotifications);
export const SystemPreferences = requireElectronModule(Main.SystemPreferences);
export const TouchBar = requireElectronModule(Main.TouchBar);
export const View = requireElectronModule(Main.View);
export const WebContentsView = requireElectronModule(Main.WebContentsView);

export { Declaration, Gpu, Paths } from "@sewed/core/main";

export type { MainContext };
