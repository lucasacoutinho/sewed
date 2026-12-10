# Desktop hosts (Electron and Electrobun)

Sewed lets you write one desktop application against `@sewed/core/desktop`, `@sewed/core`, and `@sewed/react`, then run it on either **Electron** (`@sewed/electron`) or **Electrobun 2.x** (`@sewed/electrobun`).

## Portable core and host contexts

Sewed preserves host placement in the Effect type system:

- Portable desktop operations in `@sewed/core/desktop` (`App`, `BrowserWindow`, `WindowControls`, `Dialog`, `Tray`, `Screen`, `GlobalShortcut`, `Clipboard`, `Shell`, `Notification`, `Session`, `Cookies`, `Worker`, `Utility`, `Capability`, `host`) require `DesktopContext` (`MainContext | DesktopHost`).
- Chromium-only operations in `@sewed/electron` (`Session.fromPath`, `SafeStorage`, `Protocol`, `CommandLine`, `Gpu`, `BaseWindow`, `WebContentsView`, `DesktopCapturer`, `TouchBar`) require `ElectronContext`.
- Electrobun-only operations in `@sewed/electrobun` (`Updater`, `Screen.captureRegion`, `Dock`, `BuildConfig`) require `ElectrobunContext`.

Calling an Electron-only API inside a program passed to `@sewed/electrobun`'s `run`, or an Electrobun-only API inside a program passed to `@sewed/electron`'s `run`, fails at compile time.

## Shared application program

```ts
import { Effect } from "effect";
import { Binding, Renderer } from "@sewed/core";
import { App, BrowserWindow, Capability, WindowControls, Worker } from "@sewed/core/desktop";

export const makeProgram = (entryUrl: URL) =>
  Effect.gen(function* () {
    const win = yield* BrowserWindow.make({ title: "Sewed", width: 960, height: 640 });
    const controls = yield* Capability.serve(WindowControls.capability).pipe(
      Effect.provide(WindowControls.native(win)),
    );
    yield* win.webContents.load(
      Renderer.entry(entryUrl, { bindings: [WindowControls.capability.slot] }),
      {
        bindings: [Binding.to(WindowControls.capability.slot, controls)],
      },
    );
  });
```

## Booting on Electron

```ts
import { run } from "@sewed/electron";
import { makeProgram } from "./program.js";

const url = process.env.SEWED_RENDERER_URL
  ? new URL(process.env.SEWED_RENDERER_URL)
  : new URL("../renderer/index.html", import.meta.url);

run([], makeProgram(url));
```

Electron's `App.run` in `@sewed/core/main` also provides `DesktopHost` and `ElectronContext`, so existing Electron entrypoints continue working without changes and with zero hot-path overhead.

## Booting on Electrobun 2.x

```ts
import * as ElectrobunSdk from "electrobun/main";
import { run } from "@sewed/electrobun";
import { makeProgram } from "./program.js";

const url = process.env.SEWED_RENDERER_URL
  ? new URL(process.env.SEWED_RENDERER_URL)
  : new URL("views://mainview/index.html");

run(makeProgram(url), { runtime: ElectrobunSdk });
```

Pass `{ runtime: ElectrobunSdk }` so Hutch's bundler resolves `"electrobun/main"` from `.hutch/devkit`. Renderers use the exact same `Renderer.run` and `@sewed/react` hooks; `@sewed/electrobun` injects a preload script that connects over a per-window authenticated binary and text loopback WebSocket (`127.0.0.1`), carrying Sewed's `Binary.protocol` MessagePack frames without base64 overhead.

## Testing portable programs without a native host

Use `Testing.desktop()` from `@sewed/core/testing` to test portable `@sewed/core/desktop` programs in Node or Bun without launching Electron or Electrobun.
