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
import {
  run as electronRun,
  SafeStorage,
  Session,
  NativeTheme,
  CommandLine,
} from "../src/index.ts";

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

// Electron.run accepts both portable programs and Electron-specific programs (1-arg, options, or declarations-first).
export const runPortableOnElectron = () => electronRun([], portableProgram);
export const runPortableDirectOnElectron = () => electronRun(portableProgram);
export const runPortableWithOptionsOnElectron = () =>
  electronRun(portableProgram, {
    declarations: [],
    renderers: { main: "http://127.0.0.1:5173/" },
  });

export const electronOnlyProgram = Effect.gen(function* () {
  yield* portableProgram;
  const storage = yield* SafeStorage.availability;
  const session = yield* Session.fromPath("/tmp/sewed-session");
  const theme = yield* NativeTheme.current;
  const hasFlag = yield* CommandLine.has("enable-features");
  return { storage, session, theme, hasFlag };
});

// Electron-only modules from @sewed/electron require ElectronContext (not merely MainContext).
export const electronNativeThemeRequiresContext: Effect.Effect<
  unknown,
  unknown,
  DesktopContext | ElectronContext
> = NativeTheme.current;

// @ts-expect-error Electron.NativeTheme.current must require ElectronContext, not DesktopContext alone
export const rejectElectronNativeThemeAsPortable: Effect.Effect<unknown, unknown, DesktopContext> =
  NativeTheme.current;

// @ts-expect-error Electron.CommandLine.has must require ElectronContext
export const rejectElectronCommandLineAsPortable: Effect.Effect<boolean, unknown, DesktopContext> =
  CommandLine.has("test");

// Inert declarations remain pure values with no runtime Effect requirement.
export const pureCommandLineDeclaration = CommandLine.declare({
  name: "disable-gpu-sandbox",
});

export const electronOnlyTypeProof: Effect.Effect<
  unknown,
  unknown,
  DesktopContext | ElectronContext | Scope.Scope
> = electronOnlyProgram;

export const runElectronOnly = () => electronRun([], electronOnlyProgram);
export const runElectronOnlyDirect = () => electronRun(electronOnlyProgram);

// Electrobun-only requirements are rejected by Electron.run at compile time.
declare const electrobunOnlyEffect: Effect.Effect<
  void,
  never,
  DesktopContext | ElectrobunContext | Scope.Scope
>;
export const rejectElectrobunOnElectron = () =>
  electronRun(
    [],
    // @ts-expect-error ElectrobunContext is not provided by @sewed/electron
    electrobunOnlyEffect,
  );
export const rejectElectrobunDirectOnElectron = () =>
  electronRun(
    // @ts-expect-error ElectrobunContext is not provided by @sewed/electron
    electrobunOnlyEffect,
  );
