# Electron and Electrobun

Both starters use the same TypeScript API. Choose the runtime that opens your window.

```mermaid
flowchart TD
    accDescr: The same desktop program can run on Electron with Node.js and Chromium or on Electrobun with Bun and a native webview.
    App["@sewed/core/desktop"] --> Electron["@sewed/electron"]
    App --> Electrobun["@sewed/electrobun"]
    Electron --> Chromium[Node.js + Chromium]
    Electrobun --> Webview[Bun + native webview]
```

Start with the [Electron walkthrough](getting-started.md) or the [Electrobun walkthrough](electrobun.md).

## Portable core and host contexts

Share contracts through `@sewed/core` and React components through `@sewed/react`. The host provides the context required by each desktop operation.

| Import                | Required context    | Examples                                                                                    |
| --------------------- | ------------------- | ------------------------------------------------------------------------------------------- |
| `@sewed/core/desktop` | `DesktopContext`    | Windows, dialogs, tray, clipboard, native theme, auto-updater, sessions, workers, utilities |
| `@sewed/electron`     | `ElectronContext`   | `SafeStorage`, `DesktopCapturer`, `WebContentsView`                                         |
| `@sewed/electrobun`   | `ElectrobunContext` | `Updater` (low-level), `Screen.captureRegion`, `GpuWindow`, `WGPUView`, `BrowserView`       |

TypeScript checks that the runner supplies every [API](reference.md) your program uses.

## Shared application program

Open one window and give its renderer control of that window.

```ts title="src/main/app.ts"
import { Effect } from "effect";
import { Binding } from "@sewed/core";
import { App, BrowserWindow, Capability, WindowControls } from "@sewed/core/desktop";
import { run } from "@sewed/electron";

const program = Effect.gen(function* () {
  const win = yield* BrowserWindow.make({ title: "Sewed", width: 960, height: 640 });
  const controls = yield* Capability.serve(WindowControls.capability).pipe(
    Effect.provide(WindowControls.native(win)),
  );
  const entry = yield* App.renderer({ bindings: [WindowControls.capability.slot] });
  yield* win.webContents.load(entry, {
    bindings: [Binding.to(WindowControls.capability.slot, controls)],
  });
});

run(program);
```

## Booting on Electron or Electrobun

To run this program in an Electrobun project, change the runner import to `import { run } from "@sewed/electrobun";`. The window and its bindings stay the same.

`App.renderer()` resolves the default page for each environment.

| Environment         | Default page                   |
| ------------------- | ------------------------------ |
| Development         | `SEWED_RENDERER_URL`           |
| Electron            | `../renderer/index.html`       |
| Electrobun          | `views://mainview/index.html`  |
| `Testing.desktop()` | `memory://renderer/index.html` |

Use `App.renderer("settings", { bindings })` for a named page and `App.asset("worker")` for a bundled worker.

Both runners accept `renderers` and `assetsDir` as options in the second argument to `run`. On Electron, `App.asset("worker/clock")` also looks in the app's `dist` directory when launched with `electron .`. An explicit `assetsDir` limits the Electron search to that directory. Extensionless names resolve to a matching module with an `.mjs`, `.js` or `.cjs` suffix.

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

[Build your app](electrobun.md#build-a-local-bundle) and make a copy of the bundle. **Run each build on a fresh copy.** `buildAot` replaces the launcher in place and removes the separate Bun interpreter by default. Native builds with declared `utilities` keep the interpreter because Bun 1.5 native executables cannot run a subprocess as the Bun CLI. For dynamically loaded utilities, pass `pruneInterpreter: false` and keep `bun` or `bun.exe` alongside the launcher.

From your project root, pass the path to the copy. Sewed uses the bundle's Bun to compile `src/main/app.ts` with the SDK in `.hutch/devkit`.

```ts
import { buildAot } from "@sewed/electrobun/aot";

const bundle = "build/dev-linux-x64/MyApp-dev";
const { outputPath } = buildAot(bundle);
```

| Goal                                                    | Call                                     |
| ------------------------------------------------------- | ---------------------------------------- |
| Embed bytecode in a standalone launcher                 | `buildAot(bundle)`                       |
| Keep the Electrobun launcher and emit separate bytecode | `buildAot(bundle, { mode: "bytecode" })` |
| Generate machine code with a compatible Bun             | `buildAot(bundle, { mode: "native" })`   |

### Check for native compilation

Only `native` needs this check. Pass the bundle to test the exact compiler you'll ship with. Before you have a bundle, `checkAot()` uses Bun on your PATH.

```ts
import { buildAot, checkAot } from "@sewed/electrobun/aot";

const bundle = "build/dev-linux-x64/MyApp-dev";
const check = checkAot(bundle);

if (!check.supported) throw new Error("This Bun lacks native AOT support.");
if (!check.ok) throw new Error(check.stderr || check.stdout);

buildAot(bundle, { mode: "native" });
```

### Customize a build

Set `entrypoint` if your main module lives elsewhere. For workers and utilities, map each output filename to its source module. Sewed writes the results to `Resources/app/bun/`.

```ts
buildAot(bundle, {
  entrypoint: "src/editor.ts",
  workers: { "worker.cjs": "src/worker/clock.ts" },
  utilities: { "utility.cjs": "src/utility/indexer.ts" },
});
```

If you handle updates yourself, `pruneUpdaterTools: true` removes Electrobun's updater and uninstaller.

### Profile startup

Use two fresh copies. Record the first executable's startup order, then use the profile to lay out the second executable's bytecode.

```ts
import { buildAot, recordBytecodeOrder } from "@sewed/electrobun/aot";

const initial = buildAot("build/profile/MyApp-dev");
const profile = recordBytecodeOrder({
  binaryPath: initial.outputPath,
  outputPath: ".sewed/startup.order",
});

buildAot("build/release/MyApp-dev", {
  bytecodeOrder: [profile.outputPath],
  jitPolicy: 8,
});
```

## Testing portable programs without a native host

Use `Testing.desktop()` from `@sewed/core/testing` to test portable `@sewed/core/desktop` programs in Node or Bun without launching Electron or Electrobun.
