import { Effect } from "effect";
import type { Scope } from "effect";
import type { DesktopContext } from "@sewed/core/desktop";
import {
  App,
  BrowserWindow,
  Clipboard,
  Dialog,
  WindowControls,
  Capability,
} from "@sewed/core/desktop";
import type { ElectronContext, ElectrobunContext } from "@sewed/core";
import * as Electron from "../src/index.ts";

// Portable program requires only DesktopContext | Scope — zero host lock-in.
export const portableProgram = Effect.gen(function* () {
  const host = yield* App.host;
  const win = yield* BrowserWindow.make({ title: `Running on ${host}`, width: 960, height: 640 });
  const controls = yield* Capability.serve(WindowControls.capability).pipe(
    Effect.provide(WindowControls.native(win)),
  );
  yield* Clipboard.write({ kind: "text", text: controls.id });
  yield* Dialog.open({ mode: "file" });
});

export const portableTypeProof: Effect.Effect<void, unknown, DesktopContext | Scope.Scope> =
  portableProgram;

// Electron.run accepts both portable programs and Electron-specific programs.
export const runPortableOnElectron = () => Electron.run([], portableProgram);

export const electronOnlyProgram = Effect.gen(function* () {
  yield* portableProgram;
  const storage = yield* Electron.SafeStorage.availability;
  const session = yield* Electron.Session.fromPath("/tmp/sewed-session");
  return { storage, session };
});

export const electronOnlyTypeProof: Effect.Effect<
  unknown,
  unknown,
  DesktopContext | ElectronContext | Scope.Scope
> = electronOnlyProgram;

export const runElectronOnly = () => Electron.run([], electronOnlyProgram);

// Electrobun-only requirements are rejected by Electron.run at compile time.
declare const electrobunOnlyEffect: Effect.Effect<
  void,
  never,
  DesktopContext | ElectrobunContext | Scope.Scope
>;
export const rejectElectrobunOnElectron = () =>
  Electron.run(
    [],
    // @ts-expect-error ElectrobunContext is not provided by @sewed/electron
    electrobunOnlyEffect,
  );
