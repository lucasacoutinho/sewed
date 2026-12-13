# Build and update desktop apps

Use `@sewed/builder` to package both Electron and Electrobun targets from one declarative configuration, and use `Updater` from `@sewed/core/desktop` to check, download, and install updates across either host.

## Portable auto-updater

Write your update workflow once against `@sewed/core/desktop`. Each host binds `Updater` to its native engine:

- **Electron** prefers `electron-updater` when installed (supporting NSIS, DMG, AppImage, YAML feeds, and download progress) and falls back to `electron.autoUpdater`.
- **Electrobun** delegates to Electrobun's native Zig `bsdiff` updater, reading `Resources/version.json` and the configured release bucket URL.
- **`Testing.desktop()`** ships an in-memory updater with programmable checks, downloads, and events.

```ts title="src/main/app.ts"
import { Effect, Stream } from "effect";
import { Binding } from "@sewed/core";
import { App, BrowserWindow, Capability, Updater } from "@sewed/core/desktop";

export const program = Effect.gen(function* () {
  const updater = yield* Updater.make({
    feed: { provider: "github", owner: "acme", repo: "notes" },
    autoDownload: true,
    onBeforeInstall: () => {
      // Flush state or release locks before restart.
    },
  });

  const updaterOwner = yield* Capability.serve(Updater.capability).pipe(
    Effect.provide(Updater.native(updater)),
  );

  yield* Stream.runForEach(updater.state, (state) =>
    Effect.log(`Updater status: ${state.status}`),
  ).pipe(Effect.forkScoped);

  const win = yield* BrowserWindow.make({ title: "Notes", width: 960, height: 640 });
  const entry = yield* App.renderer({ bindings: [Updater.capability.slot] });
  yield* win.webContents.load(entry, {
    bindings: [Binding.to(Updater.capability.slot, updaterOwner)],
  });
});
```

Bind `Updater.capability.slot` to any renderer that shows update banners or triggers `check`, `download`, and `install` actions.

## Shared build manifest

Create `sewed.build.mjs` (or `sewed.build.ts`) at your desktop app root using `defineDesktopBuild`:

```js title="sewed.build.mjs"
import { defineDesktopBuild } from "@sewed/builder";

export default defineDesktopBuild({
  appId: "com.acme.notes",
  productName: "Notes",
  icon: "./build/icon",
  entry: {
    main: "dist/main.js",
    electrobunMain: "src/main/EntryElectrobun.ts",
    renderer: "dist/renderer",
    utilities: {
      "worker.cjs": "src/main/worker.ts",
    },
  },
  extraResources: [
    { from: "resources/cli", to: "cli" },
    { from: "resources/bin/${os}-${arch}", to: "bin" },
  ],
  publish: {
    provider: "github",
    owner: "acme",
    repo: "notes",
  },
  electrobun: {
    renderer: "native",
    aot: {
      mode: "compile",
      pruneInterpreter: false,
    },
  },
});
```

### Aligned updater metadata

One `publish` block drives both runtimes so packaged builds and runtime update checks never drift apart:

- `resolvePublishFeed(config)` derives the runtime `Updater.Feed` for `@sewed/core/desktop`.
- `buildElectron` generates `electron-builder` configuration and writes `resources/app-update.yml`, even on `--dir` unpacked builds.
- `buildElectrobun` generates `electrobun.config.ts` with `release.baseUrl`, stages `extraResources` (honoring `${os}`, `${arch}`, and include/exclude globs), writes `Resources/version.json`, and runs `@sewed/electrobun/aot` when `electrobun.aot` is set.

## CLI usage

Run `sewed-build` to build one or both targets from the same manifest:

```sh title="Build Electrobun"
pnpm exec sewed-build --target electrobun
```

```sh title="Build Electron (unpacked directory)"
pnpm exec sewed-build --target electron --os win --arch x64 --dir --no-sign
```

```sh title="Inspect generated target configs"
pnpm exec sewed-build --target all --print-config
```

Use `hooks.beforeBuild` and `hooks.afterPack` for shared pre-packaging staging (such as bundled CLIs or native sidecars) and post-pack assertions across both targets.
