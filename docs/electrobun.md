# Build an Electrobun app

Run the clock in a worker and display each tick in a native webview. The Bun process opens the window and decides which operations the webview can call.

## Run the starter

[Create an Electrobun project](installation.md#start-an-electrobun-project) and open `my-bun-app`. If you already installed the dependencies, start the app from that directory.

```sh title="npm"
npm run dev
```

```sh title="pnpm"
pnpm run dev
```

```sh title="bun"
bun run dev
```

The window shows **Worker ticks** and two buttons. Ask for the worker's thread ID, then maximize the window. The first call goes to the worker. The second goes to the window controls in main.

## Change the clock

Open `src/worker/clock.ts` and change `Stream.tick(250)` to `Stream.tick(1000)`. Save the file. Once the app restarts, the counter advances once a second. The renderer still calls `clock.ticks()` because you only changed the worker's implementation.

| File                      | Role                                                               |
| ------------------------- | ------------------------------------------------------------------ |
| `src/shared/contracts.ts` | Defines the `thread` request and `ticks` stream.                   |
| `src/shared/bindings.ts`  | Declares the `Clock` and `Controls` slots.                         |
| `src/main/app.ts`         | Spawns the worker, opens the window and binds both slots.          |
| `src/renderer/App.tsx`    | Reads the stream and sends button actions through the two clients. |

## Connect the window

In `src/main/app.ts`, the generated program uses `@sewed/core/desktop` for the window and worker. The `run` import selects Electrobun.

```ts title="src/main/app.ts"
import { Effect } from "effect";
import { Binding } from "@sewed/core";
import { App, BrowserWindow, Capability, WindowControls, Worker } from "@sewed/core/desktop";
import { run } from "@sewed/electrobun";
import { Clock, Controls, bindings } from "../shared/bindings.js";
import { ClockProtocol } from "../shared/contracts.js";

const program = Effect.gen(function* () {
  const clock = yield* Worker.spawn(Worker.entry(yield* App.asset("worker/clock"), ClockProtocol));
  const win = yield* BrowserWindow.make({ title: "my-bun-app", width: 960, height: 640 });
  const controls = yield* Capability.serve(WindowControls.capability).pipe(
    Effect.provide(WindowControls.native(win)),
  );
  const entry = yield* App.renderer({ bindings });
  yield* win.webContents.load(entry, {
    bindings: [Binding.to(Clock, clock), Binding.to(Controls, controls)],
  });
});

run(program);
```

The [Electron starter](getting-started.md) also binds a native theme service. Electrobun uses the system color scheme through CSS. Keep the two bindings above when adapting the clock example.

## Build a local bundle

Stop the development server and run these commands in `my-bun-app`.

```sh title="npm"
npm run typecheck
npm run build
npx electrobun build
```

```sh title="pnpm"
pnpm run typecheck
pnpm run build
pnpm exec electrobun build
```

```sh title="bun"
bun run typecheck
bun run build
bun run electrobun build
```

During development, [Vite](development.md#electrobun) supplies the renderer URL. In the bundle, `App.renderer` loads `views://mainview/index.html`. If your window is blank, check that the build script produced `dist/renderer/index.html` before you ran the Electrobun build.

Electrobun runs `scripts/bundle-worker.ts` before packaging. The copy rules in `electrobun.config.ts` place `dist/bun-worker/clock.js` at `bun/worker/clock.js`, where `App.asset("worker/clock")` can find it.

See [desktop hosts](desktop-hosts.md) for the shared API and [ahead-of-time compilation](desktop-hosts.md#aot-compilation-for-electrobun) for bytecode and executable builds.
