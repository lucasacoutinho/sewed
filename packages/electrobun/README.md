# @sewed/electrobun

Electrobun 2.x host runtime for [Sewed](../../README.md).

Write your application once against `@sewed/core/desktop`, `@sewed/core`, and `@sewed/react`, then boot it inside an Electrobun main entrypoint:

```ts
import { run } from "@sewed/electrobun";
import { program } from "./program.js";

run(program);
```

`@sewed/electrobun` implements Sewed's `DesktopHost` driver over Electrobun 2.x (`BrowserWindow`, `BrowserView`, `Utils`, `ApplicationMenu`, `ContextMenu`, `Tray`, `Dock`, `Screen`, `GlobalShortcut`, `Session`, and `Updater`), resolves `App.renderer(...)` to `views://` (or `SEWED_RENDERER_URL` in dev) and `App.asset(...)` to `Resources/app/bun/`, bridges renderers over a per-window authenticated binary and text loopback WebSocket so `Binary.protocol` MessagePack frames travel without base64 encoding, and exposes Electrobun-specific scoped `GpuWindow`, `WGPUView`, and standalone `BrowserView` APIs under `ElectrobunContext`.

Use `@sewed/electrobun/aot` (`buildAot`) to compile an Electrobun bundle ahead of time to either precompiled JavaScriptCore bytecode (`mode: "bytecode"`) or a single standalone native executable (`mode: "compile"`).

For large binary utility RPCs, `run(program, { utilitySerialization: "advanced" })` lets compatible subprocesses exchange byte arrays directly over IPC. The default `"json"` mode can be faster for small messages. This setting leaves the renderer WebSocket unchanged.
