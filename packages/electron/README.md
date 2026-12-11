# @sewed/electron

Electron host runtime and Chromium-specific APIs for [Sewed](../../README.md).

Use `@sewed/core/desktop` for portable desktop logic (`BrowserWindow`, `App`, `Dialog`, `Tray`, `Screen`, `GlobalShortcut`, `Clipboard`, `Shell`, `Notification`, `Session`, `Worker`, `Utility`, `Capability`), and boot it with `run` from `@sewed/electron`:

```ts
import { run } from "@sewed/electron";
import { program } from "./program.js";

run(program);
```

Pass `run(program, { declarations, renderers, assetsDir })` for pre-readiness Electron declarations or explicit surface overrides. Electron-only capabilities exposed here require `ElectronContext` so accidental use inside an Electrobun entrypoint fails at compile time.
