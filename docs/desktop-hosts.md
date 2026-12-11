# Desktop hosts (Electron and Electrobun)

Sewed lets you write one desktop application against `@sewed/core/desktop`, `@sewed/core`, and `@sewed/react`, then run it on either **Electron** (`@sewed/electron`) or **Electrobun 2.x** (`@sewed/electrobun`).

## Portable core and host contexts

Sewed preserves host placement in the Effect type system:

- Portable desktop operations in `@sewed/core/desktop` (`App`, `BrowserWindow`, `WindowControls`, `Dialog`, `Tray`, `Screen`, `GlobalShortcut`, `Clipboard`, `Shell`, `Notification`, `Session`, `Cookies`, `Worker`, `Utility`, `Capability`, `host`, including `webContents.capture`, `webContents.downloads`, `webContents.find`/`findNext`, and zoom) require `DesktopContext` (`MainContext | DesktopHost`).
- Chromium-only operations in `@sewed/electron` (`Session.fromPath`, `SafeStorage`, `Protocol`, `CommandLine`, `Gpu`, `BaseWindow`, `WebContentsView`, `DesktopCapturer`, `NativeTheme`, `PowerMonitor`, `TouchBar`, `GuestView`, etc.) require `ElectronContext`.
- Electrobun-only operations in `@sewed/electrobun` (`Updater`, `Screen.captureRegion`, `Dock`, `BuildConfig`, `GpuWindow`, `WGPUView`, `BrowserView`) require `ElectrobunContext`.

Calling an Electron-only API inside a program passed to `@sewed/electrobun`'s `run`, or an Electrobun-only API inside a program passed to `@sewed/electron`'s `run`, fails at compile time.

## Shared application program

```ts
import { Effect } from "effect";
import { Binding } from "@sewed/core";
import { App, BrowserWindow, Capability, WindowControls } from "@sewed/core/desktop";

export const program = Effect.gen(function* () {
  const win = yield* BrowserWindow.make({ title: "Sewed", width: 960, height: 640 });
  const controls = yield* Capability.serve(WindowControls.capability).pipe(
    Effect.provide(WindowControls.native(win)),
  );
  const entry = yield* App.renderer({ bindings: [WindowControls.capability.slot] });
  yield* win.webContents.load(entry, {
    bindings: [Binding.to(WindowControls.capability.slot, controls)],
  });
});
```

`App.renderer` resolves `SEWED_RENDERER_URL` in dev mode, `../renderer/index.html` on Electron, `views://mainview/index.html` on Electrobun, and `memory://renderer/index.html` on `Testing.desktop()`. For named multi-window surfaces, call `App.renderer("settings", { bindings })`. For worker threads and utility processes, use `App.asset("worker")` so each host resolves its bundled asset directory without branching in application code.

## Booting on Electron or Electrobun

Both hosts share the exact same `run(program, options?)` entrypoint — switching runtimes changes only the package import:

```ts
// Electron
import { run } from "@sewed/electron";
import { program } from "./program.js";

run(program);
```

```ts
// Electrobun 2.x
import { run } from "@sewed/electrobun";
import { program } from "./program.js";

run(program);
```

Both `run` functions accept optional host options in the second argument:

- On `@sewed/electron`: `run(program, { declarations, renderers, assetsDir })` (Electron's existing `App.run` in `@sewed/core/main` also provides `DesktopHost` and `ElectronContext` with zero hot-path overhead).
- On `@sewed/electrobun`: `run(program, { renderers, assetsDir, renderer, dialogs, appInfo, runtime, utilitySerialization })`. `@sewed/electrobun` auto-loads `"electrobun/main"` from `.hutch/devkit` lazily when `run` starts, injects a preload script that connects over a per-window authenticated binary and text loopback WebSocket (`127.0.0.1`), and carries Sewed's `Binary.protocol` MessagePack frames without base64 overhead.

Sewed's `Worker.spawn` and `Utility.spawn` self-bootstrap standalone bundled entries without needing `node_modules` inside the app bundle.

## Electron production bundles

The Electron starter uses `bundleElectron` from `@sewed/vite` during `vite build`. In an existing ESM project, install the optional build dependency with `pnpm add -D esbuild@^0.28.2`. Add the plugin to your Vite config and list each worker and utility entry that main loads by URL.

```ts
import { bundleElectron } from "@sewed/vite";

export default {
  plugins: [
    bundleElectron({
      main: "src/main/app.ts",
      entries: ["src/worker/clock.ts", "src/utility/indexer.ts"],
      tsconfig: "tsconfig.electron.json",
    }),
  ],
};
```

Each entry gets an independent JavaScript bundle in `dist`, preserving the directory structure under `src`. Point Electron's `main` at `dist/main/app.js` and keep `preload.cjs` next to it. The plugin copies that file from the installed core package. For native dependencies, list their package names in `external` and ship them alongside the app. Run TypeScript checks before bundling. The `sewed` development plugin continues to run only during `vite serve`.

Bundled workers and utilities register their own runtime when their entry calls `define`. The launcher can then start the owner without loading another copy of Effect. A worker or utility must still default-export its definition.

## Choosing IPC for utilities

For Electrobun apps that move large `Binary.Bytes` payloads through utility processes, try `run(program, { utilitySerialization: "advanced" })`. This enables structured cloning and lets compatible utility processes exchange byte arrays directly. The default `"json"` mode keeps base64 encoding for compatibility and can be faster for small messages. This option applies to subprocess IPC only. Renderer WebSocket frames and Electron utility ports use their own transports.

For independent reads, `Effect.forEach(rows, row => client.read(row), { concurrency: 8 })` lets several calls travel at once. Measure with your workload and keep dependent operations sequential.

## AOT compilation for Electrobun

Electrobun 2.x bundles Bun 1.4+, which supports ahead-of-time JavaScriptCore bytecode compilation (`--bytecode`) and single-executable compilation (`--compile --bytecode --format=esm`). Every Sewed package ships `"aot"` TypeScript source exports in `package.json`, and `@sewed/core` uses a built-in pure-TypeScript canonical MessagePack codec with zero external runtime dependencies, no `new Function`, and no native addons, preparing bundles for both Bun 1.4 bytecode AOT and Bun's native machine-code AOT (`--aot` / `--trim`).

`@sewed/electrobun/aot` compiles your Electrobun bundle with its own shipped Bun binary so bytecode ABI always matches, and disables runtime `.env`/`bunfig.toml` autoloading and deprecated namespace setters by default:

```ts
import { buildAot, checkAot, recordBytecodeOrder } from "@sewed/electrobun/aot";

// Mode "compile" (default): compiles launcher + Sewed main into one native executable
// with embedded ESM bytecode and removes bin/bun, Resources/main.js, and bun/index.js.
const initial = buildAot({
  appDir: "build/dev-linux-x64/MyApp-dev",
  entrypoint: "src/main/app.ts",
  workers: { "worker.cjs": "src/worker/clock.ts" },
  utilities: { "utility.cjs": "src/utility/indexer.ts" },
  pruneUpdaterTools: true, // Optional: strips ~26 MB of updater binaries if you distribute externally
});

// Optional PGO bytecode layout + startup JIT deferral:
// recordBytecodeOrder samples hot startup functions headless without hitting Electrobun's C++ _exit(0),
// and Electrobun.run automatically restores Bun.unsafe.setJITPolicy(1) once the driver boots.
const profile = recordBytecodeOrder({
  binaryPath: initial.outputPath,
  outputPath: ".sewed/startup.order",
});
buildAot({
  appDir: "build/dev-linux-x64/MyApp-dev",
  entrypoint: "src/main/app.ts",
  bytecodeOrder: [profile.outputPath],
  jitPolicy: 8,
  // Optional: set bytecodeDepth: 1 to shrink binary size by ~1.5 MB at a small startup parse cost.
});

// Mode "bytecode": keeps Electrobun's launcher and compiles main + workers/utilities
// to precompiled .jsc bytecode in Resources/app/bun/.
buildAot({
  mode: "bytecode",
  appDir: "build/dev-linux-x64/MyApp-dev",
  entrypoint: "src/main/app.ts",
});

// Mode "native" (Bun releases with --aot): native machine-code AOT + runtime trimming + bun check --aot.
const check = checkAot({ entrypoint: "src/main/app.ts" });
if (check.supported && check.ok) {
  buildAot({
    mode: "native",
    appDir: "build/dev-linux-x64/MyApp-dev",
    entrypoint: "src/main/app.ts",
    trim: { locales: "en" },
    disallowCodeGenerationFromStrings: "strict",
  });
}
```

## Testing portable programs without a native host

Use `Testing.desktop()` from `@sewed/core/testing` to test portable `@sewed/core/desktop` programs in Node or Bun without launching Electron or Electrobun.
