import { existsSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { Cause, Context, Deferred, Effect, Layer, Option } from "effect";
import type { Scope } from "effect";
import { ElectrobunContext, SewedError, type Screen as ScreenSchema } from "@sewed/core";
import { DesktopBridge, DesktopHost, type DesktopContext } from "@sewed/core/desktop";
import {
  makeDriver,
  type CreatedElectrobunDriver,
  type ElectrobunDriverOptions,
} from "./internal/ElectrobunDriver.ts";
import { createWebSocketBridge, generatePreloadScript } from "./internal/PreloadScript.ts";
import type {
  ElectrobunBrowserViewOptions,
  ElectrobunBuildConfig,
  ElectrobunGpuWindowOptions,
  ElectrobunMenuItemConfig,
  ElectrobunModule,
  ElectrobunRectangle,
  ElectrobunWGPUViewOptions,
} from "./RuntimeTypes.ts";

export { ElectrobunContext, createWebSocketBridge, generatePreloadScript, makeDriver };
export type { CreatedElectrobunDriver, ElectrobunDriverOptions, ElectrobunModule };
export type * from "./RuntimeTypes.ts";

/**
 * Resolves a bundled asset under Electrobun's `Resources/app/bun/` directory to a `file:` URL,
 * working uniformly in flat dev builds, AOT `.jsc` bytecode builds, and standalone `bun build --compile`
 * executables (where `import.meta.url` points into `/$bunfs`). Rejects parent-directory escapes.
 */
export const bundleAssetUrl = (assetPath: string): URL => {
  if (assetPath === "" || isAbsolute(assetPath) || assetPath.includes("\0")) {
    throw new SewedError({
      code: "Protocol",
      message: `Invalid Electrobun bundle asset path: ${assetPath}`,
    });
  }
  const bunDir = resolve(dirname(process.execPath), "..", "Resources", "app", "bun");
  const target = resolve(bunDir, assetPath);
  const rel = relative(bunDir, target);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new SewedError({
      code: "Protocol",
      message: `Electrobun bundle asset escapes Resources/app/bun: ${assetPath}`,
    });
  }
  if (!existsSync(target)) {
    const fallbackRoot = process.cwd();
    const localTarget = resolve(fallbackRoot, assetPath);
    const localRel = relative(fallbackRoot, localTarget);
    if (
      localRel !== ".." &&
      !localRel.startsWith(`..${sep}`) &&
      !isAbsolute(localRel) &&
      existsSync(localTarget)
    ) {
      return pathToFileURL(localTarget);
    }
  }
  return pathToFileURL(target);
};

/** Internal service carrying the active `ElectrobunModule` for Electrobun-only extensions. */
class ActiveRuntime extends Context.Service<ActiveRuntime, ElectrobunModule>()(
  "sewed/electrobun/Runtime",
) {}

const loadElectrobunModule = async (): Promise<ElectrobunModule> => {
  try {
    // Lazy static literal so Hutch, Bun, and Vite resolve "electrobun/main" from .hutch/devkit
    // while bare Node imports never touch it until run() executes.
    // @ts-expect-error "electrobun/main" is mapped at bundle time from Hutch's .hutch/devkit.
    const loaded: unknown = await import("electrobun/main");
    if (typeof loaded !== "object" || loaded === null)
      throw new SewedError({
        code: "Startup",
        message: "electrobun/main returned an invalid module",
      });
    return loaded as ElectrobunModule;
  } catch (cause) {
    throw cause instanceof SewedError
      ? cause
      : new SewedError({
          code: "Startup",
          message:
            'Could not load "electrobun/main". Ensure `.hutch/devkit` is prepared or pass `{ runtime }` explicitly.',
          cause,
        });
  }
};

export interface RunOptions extends ElectrobunDriverOptions {
  /** Explicit `import * as Electrobun from "electrobun/main"` module; auto-imported when omitted. */
  readonly runtime?: ElectrobunModule;
  /**
   * Restores Bun's JIT tier-up policy to `1` via `Bun.unsafe.setJITPolicy(1)` right after the
   * Electrobun driver finishes booting (default `true`). Pairs with `--compile-jit-policy` so
   * one-shot startup code stays in the interpreter while steady-state RPC handlers JIT normally.
   */
  readonly resetJitPolicyAfterStartup?: boolean;
}

const restoreDefaultJitPolicy = (): void => {
  const bunGlobal = (
    globalThis as {
      readonly Bun?: {
        readonly unsafe?: { readonly setJITPolicy?: (multiplier: number) => void };
      };
    }
  ).Bun;
  try {
    bunGlobal?.unsafe?.setJITPolicy?.(1);
  } catch {
    // Node and older Bun versions do not expose Bun.unsafe.setJITPolicy.
  }
};

/**
 * Boots a portable Sewed desktop program (or an Electrobun-specific program requiring
 * `ElectrobunContext`) on Electrobun 2.x. Provides `MainContext`, `DesktopHost`, and
 * `ElectrobunContext` inside one application scope and runs clean scope teardown on quit.
 */
export const run = <E>(
  program: Effect.Effect<unknown, E, DesktopContext | ElectrobunContext | Scope.Scope>,
  options: RunOptions = {},
) => {
  const quitRequested = Deferred.makeUnsafe<number | undefined>();
  const requestShutdown = (code?: number) =>
    Deferred.doneUnsafe(quitRequested, Effect.succeed(code));

  let activeRuntime: ElectrobunModule | undefined = options.runtime;

  return Effect.runFork(
    Effect.scoped(
      Effect.gen(function* () {
        const runtime =
          options.runtime ??
          (yield* Effect.tryPromise({
            try: loadElectrobunModule,
            catch: (cause) =>
              cause instanceof SewedError
                ? cause
                : new SewedError({
                    code: "Startup",
                    message: "Could not initialize Electrobun runtime",
                    cause,
                  }),
          }));
        activeRuntime = runtime;
        const { driver } = yield* makeDriver(runtime, {
          ...options,
          onShutdownApproved: requestShutdown,
        });
        if (options.resetJitPolicyAfterStartup !== false) {
          restoreDefaultJitPolicy();
        }
        const runtimeLayer = Layer.mergeAll(
          Layer.succeed(DesktopHost, driver),
          Layer.succeed(ActiveRuntime, runtime),
          DesktopBridge.electrobunLayer,
          DesktopBridge.mainLayer,
        );
        return yield* Effect.andThen(program, Effect.never).pipe(Effect.provide(runtimeLayer));
      }).pipe(Effect.raceFirst(Deferred.await(quitRequested))),
    ).pipe(
      Effect.onExit((exit) =>
        Effect.sync(() => {
          if (exit._tag === "Failure") {
            const failure = Cause.findErrorOption(exit.cause);
            if (Option.isSome(failure) && failure.value instanceof SewedError)
              console.error(`${failure.value.code}: ${failure.value.message}`);
            console.error(Cause.pretty(exit.cause));
            activeRuntime?.Utils.quit(1);
            process.exitCode = 1;
          } else {
            activeRuntime?.Utils.quit(exit.value ?? 0);
          }
        }),
      ),
    ),
  );
};

const withRuntime = <A>(
  message: string,
  fn: (runtime: ElectrobunModule) => A,
): Effect.Effect<A, SewedError, ElectrobunContext> =>
  Effect.gen(function* () {
    yield* ElectrobunContext;
    const runtime = yield* Effect.serviceOption(ActiveRuntime);
    if (Option.isNone(runtime))
      return yield* new SewedError({
        code: "Startup",
        message: "No active Electrobun runtime is running",
      });
    return yield* Effect.try({
      try: () => fn(runtime.value),
      catch: (cause) =>
        cause instanceof SewedError ? cause : new SewedError({ code: "Native", message, cause }),
    });
  });

const withRuntimeAsync = <A>(
  message: string,
  fn: (runtime: ElectrobunModule) => Promise<A>,
): Effect.Effect<A, SewedError, ElectrobunContext> =>
  Effect.gen(function* () {
    yield* ElectrobunContext;
    const runtime = yield* Effect.serviceOption(ActiveRuntime);
    if (Option.isNone(runtime))
      return yield* new SewedError({
        code: "Startup",
        message: "No active Electrobun runtime is running",
      });
    return yield* Effect.tryPromise({
      try: () => fn(runtime.value),
      catch: (cause) =>
        cause instanceof SewedError ? cause : new SewedError({ code: "Native", message, cause }),
    });
  });

/** Electrobun-specific Zig `bsdiff` auto-updater operations (requires `ElectrobunContext`). */
export const Updater = {
  checkForUpdate: withRuntimeAsync("Could not check for Electrobun update", (runtime) => {
    if (runtime.Updater === undefined)
      throw new SewedError({ code: "Native", message: "Electrobun Updater is unavailable" });
    return runtime.Updater.checkForUpdate();
  }),
  downloadUpdate: withRuntimeAsync("Could not download Electrobun update", (runtime) => {
    if (runtime.Updater === undefined)
      throw new SewedError({ code: "Native", message: "Electrobun Updater is unavailable" });
    return runtime.Updater.downloadUpdate();
  }),
  applyUpdate: withRuntimeAsync("Could not apply Electrobun update", (runtime) => {
    if (runtime.Updater === undefined)
      throw new SewedError({ code: "Native", message: "Electrobun Updater is unavailable" });
    return runtime.Updater.applyUpdate();
  }),
};

/** Electrobun-specific native screen capture and mouse state (requires `ElectrobunContext`). */
export const Screen = {
  captureRegion: (
    bounds: ScreenSchema.Bounds,
  ): Effect.Effect<Uint8Array | null, SewedError, ElectrobunContext> =>
    withRuntime("Could not capture screen region", (runtime) =>
      runtime.Screen.captureRegion(bounds),
    ),
  mouseButtons: withRuntime("Could not read mouse buttons", (runtime) =>
    runtime.Screen.getMouseButtons(),
  ),
};

/** Electrobun-specific Dock helpers (requires `ElectrobunContext`). */
export const Dock = {
  isSupported: withRuntime("Could not check Dock support", (runtime) => runtime.Dock.isSupported()),
  setBadge: (label: string): Effect.Effect<boolean, SewedError, ElectrobunContext> =>
    withRuntime("Could not set Dock badge", (runtime) => runtime.Dock.setBadge(label)),
  setProgress: (progress: number | null): Effect.Effect<boolean, SewedError, ElectrobunContext> =>
    withRuntime("Could not set Dock progress", (runtime) => runtime.Dock.setProgress(progress)),
  setMenu: (
    items: ElectrobunMenuItemConfig[] | null,
  ): Effect.Effect<boolean, SewedError, ElectrobunContext> =>
    withRuntime("Could not set Dock menu", (runtime) => runtime.Dock.setMenu(items)),
};

/** Electrobun-specific build metadata (requires `ElectrobunContext`). */
export const BuildConfig = {
  current: withRuntime<ElectrobunBuildConfig>(
    "Could not read Electrobun BuildConfig",
    (runtime) => runtime.BuildConfig?.getSync() ?? {},
  ),
};

/** Scoped handle for an Electrobun native Dawn/WebGPU window (`ElectrobunContext`). */
export interface GpuWindowHandle {
  readonly id: number;
  readonly wgpuViewId: number;
  readonly ptr: Effect.Effect<unknown, SewedError, ElectrobunContext>;
  readonly show: Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly showInactive: Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly hide: Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly activate: Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly close: Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setTitle: (title: string) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setFullScreen: (
    fullScreen: boolean,
  ) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setAlwaysOnTop: (
    alwaysOnTop: boolean,
  ) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setFrame: (
    frame: ElectrobunRectangle,
  ) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly frame: Effect.Effect<ElectrobunRectangle, SewedError, ElectrobunContext>;
  readonly awaitClosed: Effect.Effect<void, never, ElectrobunContext>;
}

/** Electrobun-specific native Dawn/WebGPU window (requires `ElectrobunContext`). */
export const GpuWindow = {
  make: (
    options: ElectrobunGpuWindowOptions = {},
  ): Effect.Effect<GpuWindowHandle, SewedError, ElectrobunContext | Scope.Scope> =>
    Effect.gen(function* () {
      yield* ElectrobunContext;
      const runtimeOpt = yield* Effect.serviceOption(ActiveRuntime);
      if (Option.isNone(runtimeOpt))
        return yield* new SewedError({
          code: "Startup",
          message: "No active Electrobun runtime is running",
        });
      const Ctor = runtimeOpt.value.GpuWindow;
      if (Ctor === undefined)
        return yield* new SewedError({
          code: "Native",
          message: "Electrobun GpuWindow is unavailable in this runtime",
        });
      const native = yield* Effect.try({
        try: () => new Ctor(options),
        catch: (cause) =>
          new SewedError({ code: "Native", message: "Could not create GpuWindow", cause }),
      });
      const closed = yield* Deferred.make<void>();
      let isClosed = false;
      const markClosed = () => {
        if (isClosed) return;
        isClosed = true;
        Deferred.doneUnsafe(closed, Effect.void);
      };
      native.on?.("close", markClosed);
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          if (!isClosed) {
            try {
              native.close();
            } catch {
              // Ignore teardown errors.
            }
            markClosed();
          }
        }),
      );
      const op = <A>(
        message: string,
        fn: () => A,
      ): Effect.Effect<A, SewedError, ElectrobunContext> =>
        Effect.andThen(
          ElectrobunContext,
          Effect.suspend(() =>
            isClosed
              ? Effect.fail(new SewedError({ code: "Closed", message: "GpuWindow is closed" }))
              : Effect.try({
                  try: fn,
                  catch: (cause) => new SewedError({ code: "Native", message, cause }),
                }),
          ),
        );
      return {
        id: native.id,
        wgpuViewId: native.wgpuViewId,
        ptr: op("Could not read GpuWindow pointer", () => native.ptr),
        show: op("Could not show GpuWindow", () => native.show()),
        showInactive: op("Could not show GpuWindow", () => native.showInactive()),
        hide: op("Could not hide GpuWindow", () => native.hide()),
        activate: op("Could not activate GpuWindow", () => native.activate()),
        close: op("Could not close GpuWindow", () => {
          native.close();
          markClosed();
        }),
        setTitle: (title) => op("Could not set GpuWindow title", () => native.setTitle(title)),
        setFullScreen: (fullScreen) =>
          op("Could not set GpuWindow fullscreen", () => native.setFullScreen(fullScreen)),
        setAlwaysOnTop: (alwaysOnTop) =>
          op("Could not set GpuWindow alwaysOnTop", () => native.setAlwaysOnTop(alwaysOnTop)),
        setFrame: (rect) =>
          op("Could not set GpuWindow frame", () => {
            if (native.setFrame !== undefined) {
              native.setFrame(rect.x, rect.y, rect.width, rect.height);
            } else {
              native.setPosition(rect.x, rect.y);
              native.setSize?.(rect.width, rect.height);
            }
          }),
        frame: op("Could not read GpuWindow frame", () => {
          if (native.getFrame !== undefined) return native.getFrame();
          return {
            x: options.frame?.x ?? 0,
            y: options.frame?.y ?? 0,
            width: options.frame?.width ?? 800,
            height: options.frame?.height ?? 600,
          };
        }),
        awaitClosed: Effect.andThen(ElectrobunContext, Deferred.await(closed)),
      };
    }),
};

/** Scoped handle for an Electrobun native WebGPU surface view (`ElectrobunContext`). */
export interface WGPUViewHandle {
  readonly id: number;
  readonly windowId: number;
  readonly ptr: Effect.Effect<unknown, SewedError, ElectrobunContext>;
  readonly nativeHandle: Effect.Effect<unknown, SewedError, ElectrobunContext>;
  readonly setFrame: (
    frame: ElectrobunRectangle,
  ) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setTransparent: (
    transparent: boolean,
  ) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setAlphaBlending: (
    enabled: boolean,
  ) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setPassthrough: (
    passthrough: boolean,
  ) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setHidden: (hidden: boolean) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly remove: Effect.Effect<void, SewedError, ElectrobunContext>;
}

/** Electrobun-specific native WebGPU view (requires `ElectrobunContext`). */
export const WGPUView = {
  make: (
    options: ElectrobunWGPUViewOptions = {},
  ): Effect.Effect<WGPUViewHandle, SewedError, ElectrobunContext | Scope.Scope> =>
    Effect.gen(function* () {
      yield* ElectrobunContext;
      const runtimeOpt = yield* Effect.serviceOption(ActiveRuntime);
      if (Option.isNone(runtimeOpt))
        return yield* new SewedError({
          code: "Startup",
          message: "No active Electrobun runtime is running",
        });
      const Ctor = runtimeOpt.value.WGPUView;
      if (Ctor === undefined)
        return yield* new SewedError({
          code: "Native",
          message: "Electrobun WGPUView is unavailable in this runtime",
        });
      const native = yield* Effect.try({
        try: () => new Ctor(options),
        catch: (cause) =>
          new SewedError({ code: "Native", message: "Could not create WGPUView", cause }),
      });
      let removed = false;
      const dispose = () => {
        if (removed) return;
        removed = true;
        try {
          native.remove();
        } catch {
          // Ignore teardown errors.
        }
      };
      yield* Effect.addFinalizer(() => Effect.sync(dispose));
      const op = <A>(
        message: string,
        fn: () => A,
      ): Effect.Effect<A, SewedError, ElectrobunContext> =>
        Effect.andThen(
          ElectrobunContext,
          Effect.suspend(() =>
            removed || native.isRemoved
              ? Effect.fail(new SewedError({ code: "Closed", message: "WGPUView is removed" }))
              : Effect.try({
                  try: fn,
                  catch: (cause) => new SewedError({ code: "Native", message, cause }),
                }),
          ),
        );
      return {
        id: native.id,
        windowId: native.windowId,
        ptr: op("Could not read WGPUView pointer", () => native.ptr),
        nativeHandle: op("Could not read WGPUView native handle", () => native.getNativeHandle()),
        setFrame: (rect) =>
          op("Could not set WGPUView frame", () =>
            native.setFrame(rect.x, rect.y, rect.width, rect.height),
          ),
        setTransparent: (transparent) =>
          op("Could not set WGPUView transparency", () => native.setTransparent(transparent)),
        setAlphaBlending: (enabled) =>
          op("Could not set WGPUView alpha blending", () => native.setAlphaBlending(enabled)),
        setPassthrough: (passthrough) =>
          op("Could not set WGPUView passthrough", () => native.setPassthrough(passthrough)),
        setHidden: (hidden) =>
          op("Could not set WGPUView visibility", () => native.setHidden(hidden)),
        remove: op("Could not remove WGPUView", dispose),
      };
    }),
};

/** Scoped handle for a standalone or embedded Electrobun `BrowserView` (`ElectrobunContext`). */
export interface BrowserViewHandle {
  readonly id: number;
  readonly windowId: number;
  readonly loadURL: (url: string) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly loadHTML: (html: string) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setNavigationRules: (
    rules: readonly string[],
  ) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly findInPage: (
    text: string,
    options?: { readonly forward?: boolean; readonly matchCase?: boolean },
  ) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly stopFindInPage: Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setPageZoom: (zoom: number) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly pageZoom: Effect.Effect<number, SewedError, ElectrobunContext>;
  readonly openDevTools: Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly closeDevTools: Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly remove: Effect.Effect<void, SewedError, ElectrobunContext>;
}

/** Electrobun-specific standalone/child `BrowserView` (requires `ElectrobunContext`). */
export const BrowserView = {
  make: (
    options: ElectrobunBrowserViewOptions = {},
  ): Effect.Effect<BrowserViewHandle, SewedError, ElectrobunContext | Scope.Scope> =>
    Effect.gen(function* () {
      yield* ElectrobunContext;
      const runtimeOpt = yield* Effect.serviceOption(ActiveRuntime);
      if (Option.isNone(runtimeOpt))
        return yield* new SewedError({
          code: "Startup",
          message: "No active Electrobun runtime is running",
        });
      const Ctor = runtimeOpt.value.BrowserView;
      if (Ctor === undefined)
        return yield* new SewedError({
          code: "Native",
          message: "Electrobun BrowserView is unavailable in this runtime",
        });
      const native = yield* Effect.try({
        try: () => new Ctor(options),
        catch: (cause) =>
          new SewedError({ code: "Native", message: "Could not create BrowserView", cause }),
      });
      let removed = false;
      const dispose = () => {
        if (removed) return;
        removed = true;
        try {
          native.remove();
        } catch {
          // Ignore teardown errors.
        }
      };
      yield* Effect.addFinalizer(() => Effect.sync(dispose));
      const op = <A>(
        message: string,
        fn: () => A,
      ): Effect.Effect<A, SewedError, ElectrobunContext> =>
        Effect.andThen(
          ElectrobunContext,
          Effect.suspend(() =>
            removed
              ? Effect.fail(new SewedError({ code: "Closed", message: "BrowserView is removed" }))
              : Effect.try({
                  try: fn,
                  catch: (cause) => new SewedError({ code: "Native", message, cause }),
                }),
          ),
        );
      return {
        id: native.id,
        windowId: native.windowId,
        loadURL: (url) => op("Could not load BrowserView URL", () => native.loadURL(url)),
        loadHTML: (html) => op("Could not load BrowserView HTML", () => native.loadHTML(html)),
        setNavigationRules: (rules) =>
          op("Could not set BrowserView navigation rules", () =>
            native.setNavigationRules([...rules]),
          ),
        findInPage: (text, findOptions) =>
          op("Could not search BrowserView", () =>
            native.findInPage(text, {
              ...(findOptions?.forward === undefined ? {} : { forward: findOptions.forward }),
              ...(findOptions?.matchCase === undefined ? {} : { matchCase: findOptions.matchCase }),
            }),
          ),
        stopFindInPage: op("Could not stop BrowserView search", () => native.stopFindInPage()),
        setPageZoom: (zoom) => op("Could not set BrowserView zoom", () => native.setPageZoom(zoom)),
        pageZoom: op("Could not read BrowserView zoom", () => native.getPageZoom()),
        openDevTools: op("Could not open BrowserView DevTools", () => native.openDevTools()),
        closeDevTools: op("Could not close BrowserView DevTools", () => native.closeDevTools()),
        remove: op("Could not remove BrowserView", dispose),
      };
    }),
};
