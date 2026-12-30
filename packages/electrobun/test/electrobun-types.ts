import { Effect } from "effect";
import type { Scope } from "effect";
import type { DesktopContext } from "@sewed/core/desktop";
import { App, BrowserWindow } from "@sewed/core/desktop";
import type { ElectronContext, ElectrobunContext } from "@sewed/core";
import { run as electrobunRun, Updater, Screen } from "../src/index.ts";
import { buildAot, checkAot } from "../src/aot.ts";

export const compileBundle = (bundle: string) => {
  checkAot();
  checkAot({ entrypoint: "src/custom.ts" });
  buildAot({ appDir: bundle, entrypoint: "src/custom.ts" });
  // @ts-expect-error A build needs a destination bundle.
  buildAot({ mode: "bytecode" });
  // @ts-expect-error Pass the bundle in one place.
  checkAot(bundle, { appDir: "other" });
  // @ts-expect-error Pass the bundle in one place.
  buildAot(bundle, { appDir: "other" });
  buildAot(bundle, { mode: "bytecode", bytecodeDepth: 1 });
  buildAot(bundle, { bytecodeOrder: ["startup.order"] });
  buildAot(bundle, { mode: "native", trim: { locales: "en" } });
  // @ts-expect-error Bytecode mode keeps the launcher and interpreter.
  buildAot(bundle, { mode: "bytecode", pruneInterpreter: true });
  // @ts-expect-error Native builds use aotOrder instead of bytecodeOrder.
  buildAot(bundle, { mode: "native", bytecodeOrder: ["startup.order"] });
  // @ts-expect-error Trimming requires native mode.
  buildAot(bundle, { trim: true });
  return checkAot(bundle).ok ? buildAot(bundle, { mode: "native" }) : buildAot(bundle);
};

// Portable program compiles cleanly for @sewed/electrobun.run.
const portable = Effect.gen(function* () {
  const host = yield* App.host;
  const win = yield* BrowserWindow.make({ title: host });
  yield* win.setTitle("Ready");
});

export const runPortableOnElectrobun = () => electrobunRun(portable);

// Electrobun-specific operations require ElectrobunContext and compile under Electrobun.run.
const electrobunSpecific = Effect.gen(function* () {
  yield* portable;
  const update = yield* Updater.checkForUpdate;
  const pixels = yield* Screen.captureRegion({ x: 0, y: 0, width: 10, height: 10 });
  return { update, pixels };
});

export const electrobunTypeProof: Effect.Effect<
  unknown,
  unknown,
  DesktopContext | ElectrobunContext | Scope.Scope
> = electrobunSpecific;

export const runSpecificOnElectrobun = () => electrobunRun(electrobunSpecific);

// Electron-specific requirements fail at compile time on Electrobun.run.
declare const electronOnlyEffect: Effect.Effect<
  void,
  never,
  DesktopContext | ElectronContext | Scope.Scope
>;
export const rejectElectronOnElectrobun = () =>
  electrobunRun(
    // @ts-expect-error ElectronContext is not provided by @sewed/electrobun
    electronOnlyEffect,
  );
