# Electron and Electrobun

Keep the main program in `@sewed/core/desktop` and the shared contracts in `@sewed/core`. Choose `@sewed/electron` or `@sewed/electrobun` in the entry point. React components can use `@sewed/react` with either host.

Start with the [Electron walkthrough](getting-started.md) or the [Electrobun walkthrough](electrobun.md). Both apps stream ticks from a worker to a React window.

## Portable core and host contexts

Choose an import based on where the program needs to run. The host runner supplies the context required by each operation.

| Import                | Required context    | Examples                                                                  |
| --------------------- | ------------------- | ------------------------------------------------------------------------- |
| `@sewed/core/desktop` | `DesktopContext`    | Windows, dialogs, the tray, clipboard, sessions, workers and utilities    |
| `@sewed/electron`     | `ElectronContext`   | `SafeStorage`, `DesktopCapturer`, `NativeTheme`, `WebContentsView`        |
| `@sewed/electrobun`   | `ElectrobunContext` | `Updater`, `Screen.captureRegion`, `GpuWindow`, `WGPUView`, `BrowserView` |

TypeScript rejects a program that requires `ElectronContext` when you pass it to the Electrobun runner. The same check works in reverse. See the [API reference](reference.md) for all exports.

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

Use the same program in both entry points. Change the import to select a host.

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

Both runners accept `renderers` and `assetsDir` as options in the second argument to `run`.

- **Electron** also accepts `declarations`. Existing apps can keep using `App.run` from `@sewed/core/main`. It supplies both `DesktopHost` and `ElectronContext`.
- **Electrobun** also accepts `renderer`, `dialogs`, `appInfo`, `runtime` and `utilitySerialization`. At startup the runner loads `electrobun/main` from `.hutch/devkit`. Each window connects to its own authenticated WebSocket on `127.0.0.1`. The connection carries text and binary frames directly.

Bundled workers and utilities can start without a separate `node_modules` directory.

## Electron production bundles

The Electron starter uses `bundleElectron` from `@sewed/vite` during `vite build`. In an existing ESM project, install the optional build dependency.

```sh title="npm"
npm install -D esbuild@^0.28.2
```

```sh title="pnpm"
pnpm add -D esbuild@^0.28.2
```

```sh title="bun"
bun add -D esbuild@^0.28.2
```

Add the plugin to your Vite config and list each worker and utility entry that main loads by URL.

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

Start with a [built Electrobun app](electrobun.md#build-a-local-bundle). Run `buildAot` on a copy of the bundle because it replaces files in place. The helper uses the app’s bundled Bun binary by default so the bytecode matches its runtime.

Choose `compile` for a single executable or `bytecode` to keep the Electrobun launcher. Use `native` only if your Bun build supports `--aot` and `checkAot` succeeds. Run each example on a fresh bundle and adjust the entry paths to match your project.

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
