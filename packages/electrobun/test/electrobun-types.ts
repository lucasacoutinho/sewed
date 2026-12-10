import { Effect } from "effect";
import type { Scope } from "effect";
import type { DesktopContext } from "@sewed/core/desktop";
import { App, BrowserWindow } from "@sewed/core/desktop";
import type { ElectronContext, ElectrobunContext } from "@sewed/core";
import * as Electrobun from "../src/index.ts";

// Portable program compiles cleanly for @sewed/electrobun.run.
const portable = Effect.gen(function* () {
  const host = yield* App.host;
  const win = yield* BrowserWindow.make({ title: host });
  yield* win.setTitle("Ready");
});

export const runPortableOnElectrobun = () => Electrobun.run(portable);

// Electrobun-specific operations require ElectrobunContext and compile under Electrobun.run.
const electrobunSpecific = Effect.gen(function* () {
  yield* portable;
  const update = yield* Electrobun.Updater.checkForUpdate;
  const pixels = yield* Electrobun.Screen.captureRegion({ x: 0, y: 0, width: 10, height: 10 });
  return { update, pixels };
});

export const electrobunTypeProof: Effect.Effect<
  unknown,
  unknown,
  DesktopContext | ElectrobunContext | Scope.Scope
> = electrobunSpecific;

export const runSpecificOnElectrobun = () => Electrobun.run(electrobunSpecific);

// Electron-specific requirements fail at compile time on Electrobun.run.
declare const electronOnlyEffect: Effect.Effect<
  void,
  never,
  DesktopContext | ElectronContext | Scope.Scope
>;
export const rejectElectronOnElectrobun = () =>
  Electrobun.run(
    // @ts-expect-error ElectronContext is not provided by @sewed/electrobun
    electronOnlyEffect,
  );
