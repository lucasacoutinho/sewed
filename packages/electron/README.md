# @sewed/electron

Electron host runtime and Chromium-specific APIs for [Sewed](../../README.md).

Open a window with the default renderer in Electron main.

```ts
import { Effect } from "effect";
import { App, BrowserWindow } from "@sewed/core/desktop";
import { run } from "@sewed/electron";

const program = Effect.gen(function* () {
  const win = yield* BrowserWindow.make({ title: "Notes" });
  const page = yield* App.renderer();
  yield* win.webContents.load(page);
});

run(program);
```

Pass `run(program, { declarations, renderers, assetsDir })` for pre-readiness Electron declarations or explicit surface overrides. Electron-only capabilities exposed here require `ElectronContext` so accidental use inside an Electrobun entrypoint fails at compile time.
