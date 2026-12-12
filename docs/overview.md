# How Sewed works

Sewed is a TypeScript library for building Electron and Electrobun apps with Effect. It gives each window a typed way to call the operations you choose. Main decides which running instance handles each call.

## Follow a clock tick

The starter displays a counter in a React window. A worker produces the numbers. Follow the clock through four files to see how the two communicate.

| File                      | What happens there                                                      |
| ------------------------- | ----------------------------------------------------------------------- |
| `src/shared/contracts.ts` | The protocol defines a request for a thread ID and a stream of numbers. |
| `src/worker/clock.ts`     | The worker emits a number every 250 milliseconds.                       |
| `src/main/app.ts`         | Main starts the worker, opens a window and connects the two.            |
| `src/renderer/App.tsx`    | React subscribes to the stream and displays the latest number.          |

Click the thread ID button to send a request to the worker. Click **Maximize this window** to call the window controls in main. Both buttons use the same client API, even though their operations run in different places.

## Connect a client to an owner

An **owner** is a running instance that handles requests. A **slot** gives its client a name and a protocol. The shared module declares the slot once.

```ts
import { Binding } from "@sewed/core";
import { ClockProtocol } from "./contracts.js";

export const Clock = Binding.slot("clock", ClockProtocol);
```

A **binding** pairs that slot with an owner. In this example, main uses `@sewed/core/desktop` to start a clock worker and give a window access to it.

```ts title="src/main/program.ts"
import { Effect } from "effect";
import { Binding } from "@sewed/core";
import { App, BrowserWindow, Worker } from "@sewed/core/desktop";
import { Clock } from "../shared/bindings.js";
import { ClockProtocol } from "../shared/contracts.js";

export const program = Effect.gen(function* () {
  const url = yield* App.asset("worker/clock");
  const clock = yield* Worker.spawn(Worker.entry(url, ClockProtocol));
  const win = yield* BrowserWindow.make({ title: "Clock" });
  const entry = yield* App.renderer({ bindings: [Clock] });
  yield* win.webContents.load(entry, {
    bindings: [Binding.to(Clock, clock)],
  });
});
```

This window declares only `Clock`. The full starter also declares a slot for window controls. Every slot the document expects needs a matching binding from main.

The renderer imports `Clock` and calls `useClient(Clock)`. If you open two windows, main can bind both to one worker or start a worker for each. The renderer code stays the same.

See the [complete Electron example](getting-started.md#connect-the-worker-to-your-window) or the [Electrobun main program](electrobun.md#connect-the-window) for the imports and setup.

## Choose a host

Start with `@sewed/core/desktop` when a program needs to run on both hosts. The entry point imports `run` from the host package.

| Host       | Main process | Window                        | Start here                                 |
| ---------- | ------------ | ----------------------------- | ------------------------------------------ |
| Electron   | Node.js      | Chromium                      | [Electron walkthrough](getting-started.md) |
| Electrobun | Bun          | Native webview in the starter | [Electrobun walkthrough](electrobun.md)    |

For host-specific features, [compare the desktop APIs](desktop-hosts.md). TypeScript checks the program's runtime requirements when you pass it to a runner.

## Decide how long work should live

An Effect scope owns the resources acquired inside it. Closing a window releases its document and connections. A worker created in the application scope can keep serving another window. If a worker exits during a request, check the outcome before repeating a write.

- [Install the starter](installation.md) to see a clock running.
- [Read about bindings](binding-composition.md) to share services across windows.
- [Test a worker](testing.md) to check where it runs and how it shuts down.
- [Look up a signature](reference.md) to see the exact requirements and error types.
