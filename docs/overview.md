# How Sewed works

Sewed connects desktop windows to workers and native controls. You choose what each window can call.

## Follow a worker call

In the starter, click **Ask the worker for its thread id**. React calls `clock.thread()` and displays the number the worker returns. Main routes the call to the worker it chose for this window.

```mermaid
sequenceDiagram
    accDescr: Main starts a worker and binds it to the renderer. A thread request and its reply pass through main.
    participant Renderer
    participant Main
    participant Worker
    Main->>Worker: Start worker
    Main->>Renderer: Bind Clock
    Renderer->>Main: clock.thread()
    Main->>Worker: thread()
    Worker-->>Main: Thread ID
    Main-->>Renderer: Thread ID
```

The counter uses a separate stream. React subscribes once to `clock.ticks()`. The [worker sets the counter's pace](electrobun.md#change-the-clock) independently of button clicks.

## Connect a client to an owner

A **slot** names a service and the protocol its client expects. Declare it once in shared code.

```ts
import { Binding } from "@sewed/core";
import { ClockProtocol } from "./contracts.js";

export const Clock = Binding.slot("clock", ClockProtocol);
```

An **owner** handles calls. Here the owner is a clock worker. Main uses `Binding.to` to give the window a client for that worker.

```ts title="src/main/app.ts"
import { Effect } from "effect";
import { Binding } from "@sewed/core";
import { App, BrowserWindow, Worker } from "@sewed/core/desktop";
import { run } from "@sewed/electron";
import { Clock } from "../shared/bindings.js";
import { ClockProtocol } from "../shared/contracts.js";

const program = Effect.gen(function* () {
  const url = yield* App.asset("worker/clock");
  const clock = yield* Worker.spawn(Worker.entry(url, ClockProtocol));
  const win = yield* BrowserWindow.make({ title: "Clock" });
  const entry = yield* App.renderer({ bindings: [Clock] });
  yield* win.webContents.load(entry, {
    bindings: [Binding.to(Clock, clock)],
  });
});

run(program);
```

In React, `useClient(Clock)` returns the client for this window. The full starter also binds window controls. Each slot the renderer requests needs a matching binding from main.

## Choose a host

Import `run` from [`@sewed/electron`](getting-started.md#connect-the-worker-to-your-window) for Node.js and Chromium or [`@sewed/electrobun`](electrobun.md#connect-the-window) for Bun and a native webview. [Compare host APIs](desktop-hosts.md) before using a host-specific feature.

## Decide how long work should live

Start the worker in the application scope to [share it across windows](binding-composition.md#share-a-worker-without-sharing-window-lifetimes). Start it inside a window’s scope to stop it when that window closes.

```mermaid
flowchart TD
    accDescr: Closing a window stops a worker in that window's scope. A worker in the app scope can keep serving other windows.
    Close[Window closes] --> Scope{Worker scope?}
    Scope -->|Window| Stop[Stop the worker]
    Scope -->|App| Keep[Keep the worker]
```

If a worker exits during a write, [check the outcome](getting-started.md#handle-uncertain-outcomes-without-replaying-work) before repeating it.
