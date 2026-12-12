# Build an Electrobun app

Run a Bun main process, a clock worker and a React window with Electrobun 2.x. Main decides which operations the window can call.

## Run the starter

Install Node 24 or later and pnpm 11 plus Bun. [Download the v1.0.1 archives](installation.md#start-with-the-github-release), then run these commands from the directory that contains `sewed-packages`.

```sh wrap
npx --yes ./sewed-packages/sewed-create-1.0.1.tgz my-bun-app --runtime electrobun --local-packages ./sewed-packages
cd my-bun-app
pnpm install
pnpm typecheck
pnpm dev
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

```sh
pnpm typecheck
pnpm build
pnpm exec electrobun build
```

During development, [Vite](development.md#electrobun) supplies the renderer URL. In the bundle, `App.renderer` loads `views://mainview/index.html`. If your window is blank, check that `pnpm build` produced `dist/renderer/index.html` before you ran the Electrobun build.

Electrobun runs `scripts/bundle-worker.ts` before packaging. The copy rules in `electrobun.config.ts` place `dist/bun-worker/clock.js` at `bun/worker/clock.js`, where `App.asset("worker/clock")` can find it.

See [desktop hosts](desktop-hosts.md) for the shared API and [ahead-of-time compilation](desktop-hosts.md#aot-compilation-for-electrobun) for bytecode and executable builds.
