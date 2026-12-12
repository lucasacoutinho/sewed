/** @param {"electron" | "electrobun"} host */
export const windowExample = (host) => `import { Effect } from "effect";
import { App, BrowserWindow } from "@sewed/core/desktop";
import { run } from "@sewed/${host}";

const program = Effect.gen(function* () {
  const win = yield* BrowserWindow.make({ title: "Notes" });
  const page = yield* App.renderer();
  yield* win.webContents.load(page);
});

run(program);`;

// Keep usage notes separate from the declarations so the generated signatures stay exact.
// Each key pairs the import path with a named export. The generator checks them for drift.
export const referenceNotes = new Map([
  [
    "@sewed/core:Binding",
    [
      "A slot names a service. Main connects it to a running instance with `Binding.to`. A consumer asks for the slot and gets a client for that instance.",
      "The slot belongs in shared code. In this example `ClockProtocol` is the RPC group shared by the worker and the window.",
      '```ts\nimport { Binding } from "@sewed/core";\n\nexport const Clock = Binding.slot("clock", ClockProtocol);\n```',
    ],
  ],
  [
    "@sewed/core:Capability",
    [
      "Use a capability when the same operation needs several implementations. A native layer can call the operating system, a client can send requests to an owner, and a memory layer can record calls in a test.",
    ],
  ],
  [
    "@sewed/core:Renderer",
    [
      "Declare what a document can call before you load it. Main supplies the instances for those slots. In the renderer, `Renderer.run` ties the UI to the lifetime of the document.",
    ],
  ],
  [
    "@sewed/core:SewedError",
    [
      "Handle failures by code. If the code is `Unknown`, the caller has no usable answer and the operation may have run. Check the result before repeating a write.",
    ],
  ],
  [
    "@sewed/core:Binary",
    [
      "Use `Binary.protocol` on both ends of a binding that carries bytes. Split large byte sequences with `Binary.chunks` before sending them over a stream.",
    ],
  ],
  [
    "@sewed/core/desktop:BrowserWindow",
    [
      "Call `BrowserWindow.make` inside the program you pass to the host. The returned handle belongs to the current Effect scope. Closing the scope releases the window.",
      '```ts\nimport { BrowserWindow } from "@sewed/core/desktop";\n\nconst openWindow = BrowserWindow.make({ title: "Clock", width: 960, height: 640 });\n```',
    ],
  ],
  [
    "@sewed/core/desktop:App",
    [
      "Use `App.renderer` to resolve a document and `App.asset` to resolve a bundled worker or utility. The host chooses the development or packaged URL.",
      '```ts\nimport { App } from "@sewed/core/desktop";\n\nconst clockEntry = App.asset("worker/clock");\n```',
    ],
  ],
  [
    "@sewed/core/desktop:Worker",
    [
      "Call `Worker.spawn` in main. The worker file must default-export the definition for the same protocol. Pass the resulting owner to `Binding.to` for each window that needs the worker.",
      "Inside your main program, resolve the asset before creating the entry.",
      '```ts\nconst url = yield* App.asset("worker/clock");\nconst clock = yield* Worker.spawn(Worker.entry(url, ClockProtocol));\n```',
    ],
  ],
  [
    "@sewed/core/desktop:WindowControls",
    [
      "Create the controls for a specific window in main. Bind those controls to its renderer so a button can request a resize or maximize operation without direct access to a native handle.",
    ],
  ],
  [
    "@sewed/core/main:BrowserWindow",
    [
      "Import this module in Electron main when you need Electron-specific window options. For a window that can run under either host, import `BrowserWindow` from `@sewed/core/desktop`.",
    ],
  ],
  [
    "@sewed/core/main:Session",
    [
      "Choose a partition before opening the window. Windows in the same partition share browsing state. Use different partitions when accounts need separate cookies.",
    ],
  ],
  [
    "@sewed/core/main:Worker",
    [
      "Spawn workers in main. Two windows can share one worker by binding the same owner to both documents. Spawning the entry twice creates independent instances.",
    ],
  ],
  [
    "@sewed/core/worker:define",
    [
      "Default-export the definition from the worker entry file. The handlers start when main spawns the entry. Importing the definition alone starts no thread.",
    ],
  ],
  [
    "@sewed/core/utility:define",
    [
      "Default-export this definition from the utility entry. Main starts the process and binds the resulting owner to the clients that need it.",
    ],
  ],
  [
    "@sewed/electron:run",
    [
      "Open a window in Electron main and load the default renderer.",
      "```ts\n" + windowExample("electron") + "\n```",
    ],
  ],
  [
    "@sewed/electrobun:run",
    [
      "Open a window in Bun. The Electrobun runner resolves the default renderer to the packaged view.",
      "```ts\n" + windowExample("electrobun") + "\n```",
    ],
  ],
  [
    "@sewed/electrobun/aot:buildAot",
    [
      '```ts\nimport { buildAot } from "@sewed/electrobun/aot";\n\nconst { outputPath } = buildAot("build/dev-linux-x64/MyApp-dev");\n```',
    ],
  ],
  [
    "@sewed/electrobun/aot:checkAot",
    [
      '```ts\nimport { checkAot } from "@sewed/electrobun/aot";\n\nconst check = checkAot("build/dev-linux-x64/MyApp-dev");\nif (!check.ok) console.error(check.stderr || check.stdout);\n```',
    ],
  ],
  [
    "@sewed/react:useClient",
    [
      "Read the client for a slot bound to this document. The component below subscribes to ticks and displays the latest value.",
      '```tsx\nimport { useClient, useStream } from "@sewed/react";\nimport { Clock } from "../shared/bindings.js";\n\nfunction Counter() {\n  const clock = useClient(Clock);\n  const ticks = useStream(() => clock.ticks(), [clock]);\n  return <span>{ticks.status === "value" ? ticks.value : "Waiting"}</span>;\n}\n```',
    ],
  ],
  [
    "@sewed/react:useAction",
    [
      "Use an action for a button or another user event. Call `run` from the event handler and read the result from the action state.",
    ],
  ],
  [
    "@sewed/vite:sewed",
    [
      'Add the plugin to the renderer\'s Vite configuration. Set `runtime` to `"electrobun"` for Bun. The default host is Electron.',
    ],
  ],
]);
