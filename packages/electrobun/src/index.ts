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
  ElectrobunBuildConfig,
  ElectrobunMenuItemConfig,
  ElectrobunModule,
} from "./RuntimeTypes.ts";

export { ElectrobunContext, createWebSocketBridge, generatePreloadScript, makeDriver };
export type { CreatedElectrobunDriver, ElectrobunDriverOptions, ElectrobunModule };
export type * from "./RuntimeTypes.ts";

/** Internal service carrying the active `ElectrobunModule` for Electrobun-only extensions. */
class ActiveRuntime extends Context.Service<ActiveRuntime, ElectrobunModule>()(
  "sewed/electrobun/Runtime",
) {}

const loadElectrobunModule = async (): Promise<ElectrobunModule> => {
  // Dynamic specifier prevents static Node bundlers from resolving the Hutch devkit import.
  const specifier = "electrobun/main";
  try {
    const loaded: unknown = await import(specifier);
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
            'Could not load "electrobun/main". Pass { runtime } from an Electrobun entry or run under Hutch.',
          cause,
        });
  }
};

export interface RunOptions extends ElectrobunDriverOptions {
  /** Explicit `import * as Electrobun from "electrobun/main"` module; auto-imported when omitted. */
  readonly runtime?: ElectrobunModule;
}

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
