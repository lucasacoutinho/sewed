# @sewed/electrobun

Electrobun 2.x host runtime for [Sewed](../../README.md).

Write your application once against `@sewed/core/desktop`, `@sewed/core`, and `@sewed/react`, then boot it inside an Electrobun main entrypoint:

```ts
import * as ElectrobunSdk from "electrobun/main";
import { run } from "@sewed/electrobun";
import { program } from "./program.js";

run(program, { runtime: ElectrobunSdk });
```

`@sewed/electrobun` implements Sewed's `DesktopHost` driver over Electrobun 2.x (`BrowserWindow`, `BrowserView`, `Utils`, `ApplicationMenu`, `ContextMenu`, `Tray`, `Dock`, `Screen`, `GlobalShortcut`, `Session`, and `Updater`) and bridges renderers over a per-window authenticated binary and text loopback WebSocket so `Binary.protocol` MessagePack frames travel without base64 encoding.
