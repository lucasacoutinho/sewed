# @sewed/electrobun

Electrobun 2.x host runtime for [Sewed](../../README.md). [Create an Electrobun project](https://lucasacoutinho.github.io/sewed/installation/#start-an-electrobun-project) and follow the [Electrobun walkthrough](https://lucasacoutinho.github.io/sewed/electrobun/) to run the worker and build the app.

Write your application once against `@sewed/core/desktop`, `@sewed/core`, and `@sewed/react`, then boot it inside an Electrobun main entrypoint:

```ts
import { run } from "@sewed/electrobun";
import { program } from "./program.js";

run(program);
```

`@sewed/electrobun` implements Sewed's `DesktopHost` driver over Electrobun 2.x (`BrowserWindow`, `BrowserView`, `Utils`, `ApplicationMenu`, `ContextMenu`, `Tray`, `Dock`, `Screen`, `GlobalShortcut`, `Session`, and `Updater`), resolves `App.renderer(...)` to `views://` (or `SEWED_RENDERER_URL` in dev) and `App.asset(...)` to `Resources/app/bun/`, bridges renderers over a per-window authenticated binary and text loopback WebSocket so `Binary.protocol` MessagePack frames travel without base64 encoding, and exposes Electrobun-specific scoped `GpuWindow`, `WGPUView`, and standalone `BrowserView` APIs under `ElectrobunContext`.

For a portable tray icon, pass encoded PNG bytes or multiple PNG representations to `Tray.make` or `tray.setImage`. Sewed keeps the current image in a private temporary directory until replacement or tray shutdown. Windows receives an ICO containing the PNG frames (up to 256×256 each) and uses a dedicated Win32 tray/menu worker for DPI-scaled icons, system light/dark popup menus without empty check gutters, left-click activation, and reliable command dispatch. Other hosts receive the highest-scale representation. File paths and `views://` paths go directly to Electrobun and remain caller-owned (PNG file paths on Windows are wrapped into a temporary ICO when readable on disk).

Use `@sewed/electrobun/aot` (`buildAot`) to compile an Electrobun bundle ahead of time to either precompiled JavaScriptCore bytecode (`mode: "bytecode"`) or a single standalone native executable (`mode: "compile"`).

For large binary utility RPCs, `run(program, { utilitySerialization: "advanced" })` lets compatible subprocesses exchange byte arrays directly over IPC. The default `"json"` mode can be faster for small messages. This setting leaves the renderer WebSocket unchanged.
