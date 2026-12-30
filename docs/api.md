# API and lifecycle

Choose an import based on where an operation runs. The types tell you which services an Effect needs. A scope controls how long its resources live. To see how the three runtimes work together, [follow a worker call](overview.md#follow-a-worker-call).

## Desktop entry points

| Import                | When to use it                                                      |
| --------------------- | ------------------------------------------------------------------- |
| `@sewed/core`         | Define slots, protocols and capabilities shared across runtimes.    |
| `@sewed/core/desktop` | Open windows, spawn workers and use native controls on either host. |
| `@sewed/electron`     | Run an Electron program or call Chromium APIs.                      |
| `@sewed/electrobun`   | Run a Bun program or use Electrobun views and updates.              |
| `@sewed/core/main`    | Work with Electron-specific windows, sessions and policies in main. |
| `@sewed/core/worker`  | Implement handlers inside a worker thread.                          |
| `@sewed/core/utility` | Implement handlers in a utility process.                            |
| `@sewed/builder`      | Package desktop apps and generate update metadata.                  |
| `@sewed/react`        | Mount the renderer, call a service or subscribe to a stream.        |
| `@sewed/core/testing` | Exercise the contracts in Node with memory layers and real workers. |

[Compare the hosts](desktop-hosts.md) or [look up a declaration](reference.md). For bundling, see [Vite](development.md), [Electron Forge](forge.md) and [Electrobun compilation](desktop-hosts.md#aot-compilation-for-electrobun).

## Bind a client to an owner

`Binding.slot(name, protocol)` declares a client that another runtime can supply. Share one exported `RpcGroup` value between the slot and its owner. Sewed checks identity, so constructing a second group with the same schema fails the check.

- `Binding.to(Slot, owner)` selects the instance that receives the calls.
- `yield* Slot()` and `yield* Binding.client(Slot)` acquire the same typed client.
- `Binding.deferred(Slot)` needs `ClientContext` but opens its connection only when an operation runs.

By default, a deferred client keeps one connection per slot for the lifetime of the client environment. The first call supplies the middleware services. After a disconnect the next call opens a new connection. Sewed does not repeat interrupted requests.

Use `Binding.deferred(Slot, { connection: "per-call" })` when each operation should own its connection. This isolates calls and adds one handshake per operation. Both modes preserve scope, schemas, middleware and runtime requirements.

## Provide a capability

Define the contract with `Capability.define(name, protocol)`. Choose the implementation where you assemble the application.

| Layer    | What happens when you call it                                                      |
| -------- | ---------------------------------------------------------------------------------- |
| `native` | Runs the handler in the current process and passes it the original value.          |
| `client` | Resolves the binding when the layer builds and gives each operation its own scope. |
| `memory` | Runs the policy in a Node test and records the calls.                              |

`Capability.serve(capability)` turns whichever of those Layers is in scope into a `Binding.Owner`, so a document can bind it. `Capability.declaration(capability)` is the slot a renderer entry declares. Acquiring a capability is what proves the environment, so an operation carries only its protocol's own schema services: no `ClientContext`, no `Scope`, and no middleware service. An operation therefore cannot expose a scoped resource. A scoped search is a stream that absorbs its own scope, which is why `find` returns results rather than a handle.

`Capability.define` refuses a protocol that declares RPC middleware; it throws `Protocol` and names the operation. Effect applies middleware inside its RPC server, on a path an in-process call never reaches, so a native call would skip a check a bound call honors. One contract cannot behave two ways. Middleware stays available through the binding API, which `Remote` uses for its lease guard.

A call over a binding is encoded and validated by the protocol's schemas. An in-process call is neither, deliberately: avoiding that cost is what the native layer exists for. A handler whose answer contradicts its own success schema is caught over a binding and is not caught in process.

A surface that belongs to one owner threads that owner into its Layer: `WindowControls.native(window)`, `GuestView.native(guest, policy)`, and `Cookies.native(session, policy)`. `serve` still takes one argument and automatically ties the served `Binding.Owner`'s lifetime to the underlying window or guest close signal so closing the window drops active connections cleanly.

One capability is one key. Two windows served separately are two owners under that one key, which is all a renderer entry needs, because `Binding.to` applies per entry. A single binding list that carries two owners of the same surface can derive distinct keys with `Capability.withKey(capability, name)` (or create an explicit `Binding.slot` for each). `Binding.to` compares protocol identity rather than slot identity, so a served owner binds to any capability or slot over its protocol.

`Remote.make({ payload, protocol, error? })` defines a resource acquisition contract. Bind its generated `protocol` to an owner running `Remote.layer(definition, payload => handlerLayer)`. `Remote.acquire(definition, slot, payload)` returns a scoped handle with the original typed `client` and an acknowledged `release` Effect. Each acquisition has its own connection and resource layer. Calls require the original runtime and live lease; closing the caller, document, connection, or owner ends ownership without recreation. See [remote resources](remote-resources.md).

### Call from main

Native operations require `MainContext`. Worker programs may require `WorkerContext`; utility-process programs may require `UtilityContext`. RPC calls require `ClientContext` and `Scope`, plus their protocol's schema and middleware services. `Renderer.run` and React actions accept renderer/client requirements; the compiler rejects main, worker, and utility requirements there. Binding clients also check runtime identity and scope lifetime when called.

`Binding.layer(bindings)` returns a `Layer<ClientContext, SewedError, MainContext>` for main-owned Effects. Provide it with ordinary `Effect.provide`; it supplies client access while preserving the caller's scope and other service requirements. It does not grant main or worker capabilities. A main-owned Effect can call a worker before any renderer exists, and a scoped fork can keep that work alive across renderer reloads.

```ts
const background = Effect.gen(function* () {
  const compute = yield* Compute();
  yield* Stream.runDrain(compute.background());
});

yield *
  background.pipe(Effect.provide(Binding.layer([Binding.to(Compute, worker)])), Effect.forkScoped);
```

Here `Compute` is the playground's binding with a `background` stream, and `worker` is its running owner. Each client connection belongs to both its acquisition scope and the binding environment. Closing either scope closes the connection and fails pending calls. Closing the binding layer invalidates its clients; it does not close the bound workers or main hosts. Other binding layers can keep using those owners.

## Start a worker or utility

A definition describes what to run. Main chooses when to start the owner and which services to give it. See [worker dependencies](worker-bindings.md) for a worker that calls another service.

`Worker.define` and `host` also accept `(implement) => implement(handlers)`, where `implement` is the selected protocol's `toLayer` function. This form names the protocol once and preserves payload inference, streams, middleware, schema services, startup errors, and runtime requirements. Supply additional services with ordinary `Layer.provide` / `Layer.provideMerge` on the returned Layer. The builder runs when its owner is acquired.

```ts
Worker.define(Protocol, (implement) =>
  implement({
    count: ({ n }) => Effect.map(Worker.threadId, (thread) => n + thread),
  }),
);
```

`Worker.define(protocol, handlers)` accepts an ordinary Effect RPC handler Layer and returns an opaque definition. The consumer default-exports it from a separate module. `Worker.spawn(Worker.entry(url, protocol))` loads that module in a real Node worker thread inside the main process and defaults to zero dependency bindings (`Keys = never`) so extra bindings are rejected at compile time. `Worker.entry<typeof import("./worker.js")>(url, protocol)` types the entry from the worker module's default export without importing that module into main, and `Worker.entry(url, protocol, { bindings: [Slot] })` declares the dependency slots in place. A worker definition is not a Layer that can accidentally be provided to a renderer. Use [bundleElectron](desktop-hosts.md#electron-production-bundles) to bundle main and worker entries and copy the preload. If you keep `@sewed/core` external, ship it with the app so the worker bootstrap and preload can resolve at runtime.

`Worker.define(protocol, handlers, { bindings: [Slot] })` declares worker dependencies and allows the handler Layer to require `ClientContext`. Main selects the instances with `Worker.spawn(entry, { bindings: [Binding.to(Slot, owner)] })`. The worker's clients are available during handler construction. Startup rejects missing, extra, and duplicate dependency keys. Calls can target another worker or a main host; the target keeps its original scope. Cancellation and consumer exit close downstream requests without terminating the dependency. See [worker binding dependencies](worker-bindings.md) for the channel and lifetime contract.

Effect requirements track capabilities, not computational cost. Arbitrary synchronous code in a React callback or `Effect.map` still runs locally. Fibers do not move that code to a worker. Cancelling a CPU-bound request cannot interrupt its JavaScript loop; stale React results are suppressed while the worker becomes interruptible again.

`Utility.define`, `entry`, and `processId` live in `@sewed/core/utility`. Main's `Utility.spawn` starts an Electron utility process and returns an explicit binding owner with `processId`, `shutdown`, `terminate`, and `awaitExit`. It uses the same schema/RPC contracts and cancellation rules as workers, with a distinct capability and Electron port transport. Dependencies retain their own owners. See [utility processes](utility-processes.md).

## Electron resources

`BrowserWindow.make`, `BaseWindow.make` and `WebContentsView.make` acquire native resources in main. Use [native views](native-views.md) for documents you own. For third-party content, [guest views](guest-views.md) let you set navigation, input and automation policies at creation. A guest has no Sewed preload or bridge.

### Application lifetime

`App.run(declarations, program)` applies every declaration, waits for Electron readiness, and holds the root scope after `program` returns. Quit closes that scope. Window scopes close when their native windows close; closed windows are never recreated. Workers shut down cooperatively when their owning scope closes, with a two-second termination fallback.

`App.activations` is a main-required stream of future Electron activation events, containing `hasVisibleWindows`. Each observer owns its listener and bounded queue; overflow fails that observer with `SewedError` code `Limit`. Events do not replay. `App.quit` is a main-required Effect that requests shutdown through `App.run`, which waits for scoped cleanup before exiting. Applications choose their own window reopening policy. See [application lifecycle](app-lifecycle.md) for subscription, platform, and shutdown semantics.

`App.info`, `App.path`, `App.gpu`, `App.loginItems`, `App.badge`, `App.metrics`, `App.hasSingleInstanceLock`, `App.relaunch`, the about panel, default protocol client, and secure keyboard entry operations cover the application's queries and settings; `App.windowFocus`, `App.childProcesses`, and `App.webContentsCreated` observe application events; `App.dock` and `App.taskbar` are platform groups that fail with `Native` elsewhere. `CommandLine.declare`, `App.declare`, and `Gpu.declare` are the declarations `App.run` applies before readiness; TLS errors and HTTP authentication challenges are decidables instead, answered through `App.decide` on `Decidables.App.CertificateError` and `Decidables.App.Login`. See [application lifecycle](app-lifecycle.md).

`App.menu(options)` acquires an application menu for the caller's scope, using the inert `Menu.ApplicationOptions` schema, and returns a handle. Each observer owns its bounded queue; completion or interruption leaves the application-owned menu intact. Native roles use Electron's built-in behavior and emit no custom selection. The handle's `replace(options)` replaces that menu; the replaced menu's callbacks stop and nothing is restored. See [application menus](application-menus.md).

`App.claimInstance` claims the single-instance lock for the caller's scope, when the program chooses; a secondary process fails `App.SecondaryInstance` after its arguments were forwarded. `App.launches` and the claim's `launches` each have one ordered, bounded consumer and retain launches that arrived before it. `Decidables.App.Quit` and `Decidables.Window.Close` decide quitting and closing: deciders keep their service requirements, pending native requests coalesce into the resolution already running, and both fail closed on a decider that breaks. See [application lifecycle](app-lifecycle.md).

### Window handles

Window handles expose main-required `show`, `showInactive`, `hide`, and `focus` Effects, plus `setBounds` and `setFullScreen` operations. `window.current` reads the window's flags once and fails with `Closed` after the window closes; `window.state` is the stream beside it. The same operations reach a document through `WindowControls.capability`, which `@sewed/core/main` provides per window as `WindowControls.native(window)`. `WindowControls.State` includes native `bounds`, `normalBounds`, and `visible` state alongside focus, minimization, maximization, and fullscreen flags. Its stream replays the current snapshot and retains two pending updates; slow observers can skip superseded states. Hiding preserves the window owner, document, and bindings; closed handles remain closed. See [window visibility and focus](window-controls.md) and [window geometry](window-geometry.md).

Window handles carry appearance state and commands: `WindowControls.State` includes the title, always-on-top, opacity, behavior flags, menu bar visibility, and kiosk mode, and the handle sets each of them plus taskbar progress, overlay icon, flashing, content protection, icon, parent, and macOS traffic light visibility. `setIcon` and `setOverlayIcon` take `Image.Source` (a path or already-encoded bytes), not a bare path string. `BrowserWindow.make` and `BaseWindow.make` validate a shared options schema with `parent`, `modal`, and the macOS `titleBarStyle` and `trafficLightPosition`; `BrowserWindow.make` and `WebContentsView.make` also accept `backgroundThrottling`. `WindowControls.State` also carries `contentBounds`, `window.mediaSourceId` reads the desktop capturer source id, `window.contentBounds` reads the content area on demand, and `BrowserWindow.make({ automation })` declares evaluate, input, and DevTools automation for development tooling. See [window visibility and focus](window-controls.md).

`window.setContentView(view)` makes a container view from `View.make` the window's root for the caller's scope, and the window's own root returns when the scope or the view closes; `contentViewId` names the container that is root now, or `null`. A view with web contents is refused: a root whose web contents is destroyed crashes Electron when it is replaced. Views attached through the window while a container is root attach to that container. `WebContentsView.make({ cloneOf: view })` makes a view over a clone of another view's web contents, sharing its render process and history with a lifetime of its own. `webContents.frame({ processId, routingId })` addresses one frame of the page for `info`, `reload` and `collectJavaScriptCallStack`.

## Sessions and permissions

[Choose a partition](sessions.md) before you load a document. A session determines which windows share cookies, cache and other browser state.

`Session.fromPartition({ kind: "memory" | "persistent", name })` acquires an application-lived native session handle in main. Assign it with `BrowserWindow.make({ session })` to select the window's browser state store. Reuse the handle or partition identity to share state; different names or kinds select separate stores. `Session.defaultSession` selects Electron's default, which is also used when the window option is omitted. Closing a scope or window does not erase its session. See [browser session isolation](sessions.md).

All session operations live directly on the acquired `Session.Handle` (`session.cookies`, `session.clearStorage`, `session.clearData`, `session.setProxy`, `session.resolveProxy`, `session.spellChecker`, `session.setSpellChecker`, `session.cacheSize`, `session.clearCache`, `session.clearAuthCache`, `session.clearHostResolverCache`, `session.clearCodeCaches`, `session.flushStorage`, `session.storagePath`, `session.forceReloadProxyConfig`, spell checker dictionary operations, `session.setNetworkEmulation`, `session.setSSLConfig`, `session.userAgent`, `session.setUserAgent`, `session.setDownloadPath`, `session.loadExtension`, `session.closeAllConnections`, `session.resolveHost`, `session.blobData`, `session.requests`, `session.decide`, `session.intercept`, and `session.serviceWorkers`), matching windows and web contents. Cookies are a capability (`Cookies.capability` / `Cookies.native`) whose Layer carries an acquired session and an origin policy, interception installs one decider per request stage on a match-pattern filter with data decisions, and device access rides on the same permission decidable as browser permission checks. See [session cookies, interception, and settings](session-extras.md).

Every decidable names the owner that resolves its event, and a decider installs on that owner and nowhere else: `Decidables.App`'s through `App.decide`, `Decidables.Window`'s on a window, `Decidables.WebContents`'s on a web contents (a guest view's included), and `Decidables.Session`'s on a session. The key already spells it — `app/quit`, `window/close`, `contents/navigation`, `session/permission`. A session owns two kinds: `session.decide` takes its own events, and `session.intercept` takes the three request stages, which name `owner: "requests"` because their door also takes a filter. Installing one elsewhere is a compile error naming both owners, and a refusal at runtime for a caller not compiling against these types, because it would otherwise be the quietest possible failure: the decider registers, is never consulted, and leaves its decidable answering the fallback forever. A window's close guard installed on `window.webContents` is a guard that does not guard. [The decision model](native-policy.md) is the whole of it — decidables, timing, the three compositions, fallback against failure, grant against cap, policies, request stages, scope, and testing — and every surface below links there rather than restating it.

`session.decide(Decidables.Session.Permission, decider)` installs a decider for permission checks and HID/serial/USB device checks, scoped to the caller. The event carries `name`, the always-present requesting `origin`, and `document` — the requesting document's key for a permission check, `null` for a device check, which Electron identifies by origin only. With no decider installed, or when every installed decider fails, the fallback denies, including on the default session. Subframes, requests without a live document, and a mismatched requesting origin are denied before any decider runs. See [session cookies, interception, and settings](session-extras.md).

`session.clearStorage(options)` clears explicitly selected storage categories. `{ kind: "origin", origin, storages }` supports origin-scoped browser stores; `{ kind: "session", storages }` also supports cookies and native caches. Origin-scoped cookie clearing is excluded because cookies do not share origin boundaries. No scope finalizer deletes browser data. See [session storage](session-storage.md).

`Protocol.scheme(name, privileges)` is an inert root definition. Pass all schemes to `Protocol.declare(...schemes)` for registration before readiness. Main's `Protocol.handle(session, scheme, handler)` installs a scoped Effect HTTP handler in that exact session; `Protocol.handleWeb(session, scheme, handler)` installs the same registration over a plain `(request: Request) => Response | Promise<Response>` handler instead, with no `HttpServerRequest`/`HttpServerResponse` wrapping. Main's `Download.start(session, { url, savePath, headers? })` acquires a pending download with `snapshot`, `progress`, `awaitDone`, `pause`, `resume`, and `cancel`. Native download interruptions and terminal outcomes have distinct states. See [session protocols and downloads](session-resources.md).

The device choosers (`Decidables.Session.HidDevice`, `.UsbDevice`, `.SerialPort`, `.WebAuthnAccount`, `.BluetoothPairing` and `Decidables.WebContents.BluetoothDevice`) answer with the `Device` schemas; see [session extras](session-extras.md). `SystemPreferences`, `DesktopCapturer.sources` with `Decidables.Session.DisplayMedia`, `window.touchBar`, `window.menu.share`, `InAppPurchase`, and `PushNotifications` cover the platform-specific surfaces; each exists on every platform and fails with `Native` where Electron does not implement it. See [platform-specific surfaces](platform-surfaces.md).

## Dialogs and menus

`window.dialog.message(options)` is a main-required Effect for native message boxes. It validates options, supplies the request's abort signal, and ends pending requests when the parent closes. Competing native dialogs fail with `Limit` until the active native promise settles. The root `Dialog.MessageOptions` and `Dialog.MessageResult` schemas support application-defined protocols; window controls do not implicitly grant dialog access. See [native message dialogs](dialogs.md).

`window.dialog.messageBlocking`, `openBlocking` and `saveBlocking` are the same three dialogs in Electron's synchronous form: nothing else in the main process runs until the user answers, timers and every other window's requests included. They exist for the rare flow that must not continue; prefer the asynchronous forms. Like the asynchronous forms they fail `Limit` while another dialog is on screen or still closing.

`window.dialog.open(options)` selects files or directories in an explicit mode. `window.dialog.save(options)` selects a destination without writing a file. Both retain `MainContext` and return selected-or-canceled results through the root `Dialog` schemas. File pickers have no native abort operation: interruption ends the request while the picker may remain open. Message, open, and save dialogs share one presentation slot until the native promise settles. See [native file pickers](file-dialogs.md).

`window.menu.popup(options)` is a main-required Effect that returns a native command, checkbox, or radio selection, or dismissal. Menu trees are validated data; callbacks and the parent stay in main. Competing popups fail with `Limit` until the active native popup completes or its parent closes. Request interruption dismisses its popup, and parent closure ends pending requests. Applications expose selected menus through ordinary hosts and explicit bindings using `Menu.PopupResult`. See [native context menus](context-menus.md).

## Documents and navigation

Each renderer document's IPC connection is tied to its window and its loaded document. Same-document navigation, such as History API route changes and fragment changes, keeps its clients, and the handshake and reload follow the document's current URL. Full navigation, reload, process loss, and window closure disconnect its clients. Messages use a narrow sandboxed preload, checked envelopes, and Effect's RPC payload and result schemas. Exited worker instances are never silently replaced or replayed.

`window.webContents.state` is a main-required stream of `WebContents.State` snapshots: `idle`, `loading`, `ready`, `failed`, or `gone`. It replays the current state to each observer and completes when its owner closes. Ready reports Electron's document load completion, OS renderer process ID, and the main frame's HTTP status (`httpStatus`, a number for every document, HTTP or not — a `data:`/`file:` document reports a synthetic 200). It does not imply React or RPC client readiness, and a 5xx status does not turn the state into `failed`: the document did load, so deciding what a status means is the consumer's. The separate `responsiveness` stream reports native `unknown`, `responsive`, or `unresponsive` observations. Main can explicitly `recover` a stalled process or `reload` a document without replacing its native window or worker bindings, and `terminate` crashes the renderer without reloading it. The main-only `console` stream reports the page's console messages, the `favicons` stream reports its favicon URLs, the `title` stream reports its title whatever `Decidables.WebContents.TitleUpdate` answers (the decision governs only a window's native title), and the `downloads` stream carries the downloads a `Decidables.WebContents.Download` decider accepted. See [web contents lifecycle](webcontents-lifecycle.md).

`window.webContents.decide(Decidables.WebContents.Navigation, decider)` decides top-level destinations and redirects; `Navigation.Policy` compiles URL rules and match patterns into one. The explicitly loaded entry document and its same-document URLs stay allowed ahead of every decider. A renderer-created window (`window.open`, a `target="_blank"` link) is denied unless a decider installed on `Decidables.WebContents.Popup` allows it. An allowed popup opens as an owned window; see [Popups](#popups). `window.webContents.blocked` is a main-required stream of the popups, webviews, navigations, and redirects a decision denied and the downloads a decider denied, as `WebContents.Blocked` values. Allowing a destination does not grant it the old document's IPC bindings; main must explicitly load and bind its renderer entry. See [the decision model](native-policy.md).

`window.webContents.print`, `pdf`, and `capture` produce printer output, PDF bytes, and a capture struct (`{ bytes, width, height, scaleFactor }`: PNG bytes with the image's own pixel size and the display's scale factor for the area captured). `zoom`, `audio`, and `history` are state streams with matching commands, `find` acquires a scoped search whose results stream ends with it, and `style` inserts CSS for a scope. History navigation applies the navigation policy before Electron moves. `back`, `forward`, and `go` wait for the navigation they started to reach a non-loading state and answer `WebContents.Settled` — `ready` or `failed`, never `idle`, `loading`, or `gone`; a missing history entry or a policy refusal fails `Protocol` before Electron moves at all. `go` naming the entry already active answers that entry's already-settled state directly, without moving Electron at all — Electron emits nothing for a `goToIndex` of its own current index, so waiting on one would never settle. Zoom, audio, history, and find are also part of `WindowControls.protocol`. See [web contents lifecycle](webcontents-lifecycle.md).

`window.webContents.openDevTools(options)` and `closeDevTools` require main and control Electron's ordinary Chromium DevTools. The separate optional `@sewed/devtools` package provides headless diagnostic snapshots and Effect tracing. It creates no UI and has no React dependency.

`webContents.openDevToolsIn(view, { activate })` opens DevTools inside a `WebContentsView` the program made, so the application attaches and places them like any other view. The view must be fresh: one that has loaded a page fails `Protocol`, and a closed one fails `Closed`. Hosted DevTools last as long as their view. Closing the view closes them, and `closeDevTools` closes only DevTools that have a window of their own. `webContents.devTools` reports `opened` for both.

## React renderers

Import the React adapter from `@sewed/react`. Choose who owns the root before you start the renderer.

- **Sewed owns the root.** Call `Renderer.run(entry, mount("#root", <App />))`. The renderer scope unmounts the root when it closes.
- **Your app owns the root.** Call `connect(entry)` outside React and wrap your tree in `RuntimeProvider`. Pass the store explicitly or let the provider read `documentStore()`.

`mount` accepts an element or a CSS selector. It resolves the selector when its Effect runs. A missing element, invalid selector or failed root creation returns `Startup` and preserves any DOM error as the cause.

### Choose a hook

| Hook                                 | Use it for                                                                                 | When work ends                                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `useClient(slot)`                    | Call a typed service through one stable client.                                            | Each invocation has its own lifetime.                                                               |
| `useCapability(capability)`          | Get a stable operations handle without supplying `ClientContext` or `Scope`.               | The runtime owns the connection.                                                                    |
| `useAction(factory, options)`        | Start work explicitly with `run(...)`. Choose `latest` or `exhaust` for overlapping calls. | A run normally releases its scope when it settles.                                                  |
| `useStream(factory, dependencies)`   | Subscribe to a stream and display its latest value.                                        | Replacing a dependency or unmounting ends the subscription.                                         |
| `useResource(factory, dependencies)` | Acquire a scoped value after commit.                                                       | Replacement waits for cleanup. `release()` ends the lifetime and `reload()` replaces or retries it. |

Include each reactive value that the factory captures in the dependency list. The adapter keeps a stream running across ordinary renders. Cleanup failures surface to the caller.

Pass `retainScope: true` to `useAction` when a successful result must stay alive. The next accepted run, cancellation or unmount closes that scope.

### Connect before the first request

You can render the tree while the connection opens. Each hook uses the store's `runtime` Effect. While it waits, streams and resources report `loading`. An action starts in `idle` and moves to `running` when you call `run`. A client call waits for the same connection.

When the store becomes ready, pending work starts without a remount. If the store becomes unavailable, calls fail with `Closed` and the original cause. The failure type of each hook includes `SewedError`. Use `useRuntimeStatus` if you want the UI to display connection state.

Outside React, a loader can call `documentStore().run(effect, { signal })`. Aborting the signal interrupts the fiber, runs its finalizers and rejects the promise. Each document has one connection. A new `connect` closes the previous one. Before the first connection, `documentStore()` returns an unavailable store.

In tests, `store(bindings)` from `@sewed/react/testing` temporarily replaces the document store. The most recently opened test store wins. Close them in any order. When the last one closes, the document connection becomes visible again.

### Match the bindings

`Renderer.entry` records the slot keys in its type. TypeScript checks the binding list passed to `window.webContents.load`. At runtime the window and renderer also check for missing, unexpected and duplicate keys. A mismatch rejects the entire handshake.

| Failure    | What to check                                                     |
| ---------- | ----------------------------------------------------------------- |
| `Startup`  | The handshake failed. Check the declared and served capabilities. |
| `Closed`   | The connection was unavailable when the client opened a binding.  |
| `Protocol` | Check the keys in the error and the response schema at each end.  |

If a client rejects its own payload, the error names the operation and schema path. Nothing was sent. If the host returns a value its own success schema rejects, the caller sees a defect. A client that rejects the host's reply reports `transport/answer-refused`. See [how to handle failures](#handle-failures) before retrying.

### Load a file or inline document

- `Renderer.local(path, importMetaUrl, { bindings })` resolves a file URL against the module URL. Sewed checks that the file exists before it sets up the bridge. A missing file fails with `Protocol` and names the path.
- `Renderer.inline(html)` displays a nonempty string as a base64 data URL. Its opaque origin rules out a renderer connection, so the type is `Entry<never>`. Use it for a static message such as a crash page.
- `Renderer.pathOf(file)` reads the native path of a file the user chose or dropped. Electron's preload answers through `webUtils`. The call requires `RendererContext` and returns `Protocol` if the file has no native path.

See [local and inline documents](getting-started.md#local-and-inline-documents) for examples.

## Requests and streams

Ordinary RPC messages are limited to 256 KiB per serialized envelope. Sewed splits stream batches into ordered messages, counting UTF-8 bytes and JSON overhead, and waits for acknowledgments between fragments. Handlers and forwarding streams need no manual rechunking. Each individual value must still fit. Oversized response values and handler defects fail their request while other requests, the client and its owner remain usable. See [stream transport and request failures](transport.md).

Use `Binary.protocol(group)` for a binding that carries bytes. Declare fields with `Binary.Bytes`. For streams, `Binary.chunks(source)` produces values of at most 64 KiB.

| Direction   | Declaration                             | Behavior over the limit                                                                     |
| ----------- | --------------------------------------- | ------------------------------------------------------------------------------------------- |
| Request     | `Binary.bulk(rpc, { field, maxBytes })` | The client rejects an oversized field with `Limit` before sending.                          |
| Unary reply | `Binary.bulkAnswer(rpc, { maxBytes })`  | The handler ran. An oversized reply fails with `Unknown` and `transport/answer-over-limit`. |

Bulk transport sends one acknowledged part at a time. The owner reassembles a request before it calls the handler. Other fields must fit the usual envelope. The transport bound does not apply to in-process calls. A stream cannot declare a bulk answer.

Preload keeps the renderer's MessagePort private. Each request has a bounded response queue so a slow reader cannot block other responses or resource release. See [binary streams](binary-streams.md) for examples and limits.

## Handle failures

Use `SewedError.isCode(code)` to handle a class of failures. When you need a specific cause, use `SewedError.isReason(reason)` with `Effect.catchIf`. Most errors have no `reason`. The optional values belong to the `SewedError.Reason` union, also exported as `SewedErrorReason`.

Check whether a write took effect before repeating it after `Unknown`. An oversized reply or a broken connection can hide a successful write.

| Reason                          | Code       | What happened                                                                              |
| ------------------------------- | ---------- | ------------------------------------------------------------------------------------------ |
| `history/no-entry`              | `Protocol` | The requested history index has no entry.                                                  |
| `policy/denied`                 | `Protocol` | Navigation policy refused the requested entry.                                             |
| `transport/answer-over-limit`   | `Unknown`  | The handler ran and its reply exceeded the envelope limit.                                 |
| `transport/answer-refused`      | `Protocol` | The handler ran and the client schema rejected the reply or a stream value.                |
| `transport/closed-before-send`  | `Closed`   | The connection closed before the request left.                                             |
| `transport/lost-after-send`     | `Unknown`  | The request left but no answer arrived.                                                    |
| `transport/pending-bytes-limit` | `Limit`    | The owner ran out of space for pending requests. The handler did not run.                  |
| `transport/undecodable-answer`  | `Protocol` | The handler ran. Decoding its reply or a stream value failed. Other calls can continue.    |
| `transport/undecodable-request` | `Protocol` | The owner could not decode the request. The handler did not run. Other calls can continue. |

A rejected typed error can arrive without a reason. For example, a schema that excludes `SewedError` may reject a transport failure before the handler runs. If the client cannot encode the payload a second time to check whether the request left, it also omits the reason. See [request failures](transport.md) for recovery options.

## Desktop services

`Screen.displays`, `Screen.primary`, `Screen.cursor`, `Screen.nearest(point)`, and `Screen.matching(bounds)` are main-required native queries. `Screen.changes` is a scoped stream of display additions, removals, and metric changes. Each observer owns its listeners and a bounded event queue; overflow fails with `SewedError` code `Limit`. Queries and subscriptions do not grant ownership over system displays. Applications expose selected operations through ordinary `host` protocols using the inert screen schemas. See [displays and screen coordinates](screen.md).

`Tray.make(options)` and `GlobalShortcut.register(accelerator)` acquire scoped native resources in main. Their streams have independent bounded observers, finish on owner closure, and report late access as `Closed`. Tray menus reuse `Menu.Selection`; applications can bind selected operations through ordinary hosts. See [desktop resources](desktop-resources.md).

`NativeTheme`, `PowerMonitor`, `Notification`, `Clipboard`, `Shell`, and `SafeStorage` cover the ambient desktop surfaces. Theme state replays and follows native updates, power events and notifications have bounded observers, the clipboard denies formats outside its policy, and safe storage stays main-only with `Redacted` plaintext and a `Sealed` ciphertext schema. Five of them are capabilities, and `Shell` reads like the rest: `Shell.capability` is the contract, `Shell.native({ policy, paths })` provides it in main and carries the URL and path policy, `Capability.serve(Shell.capability)` gives a document that same policy, and `Testing.Shell.memory(options)` provides it in a Node test while recording every call. `SafeStorage` has no capability by design, because its plaintext does not cross a boundary. See [desktop surfaces](desktop-surfaces.md).

`Image` is inert in `@sewed/core`: `Image.Source` (a path, encoded bytes, or `{ representations }` with one encoding per scale factor for sharp icons on dense displays; the one schema every icon door takes), `Image.Bitmap` (BGRA, 4 bytes per pixel, row-major, exactly as `nativeImage.toBitmap` lays them out), `Image.Layer`, and the pure `Image.compose(base, layers)` that copies each layer onto a copy of the base at a pixel offset, clipping at the edges — no Electron, testable in Node. `@sewed/core/main`'s `Image` adds `decode(source)`, `resize(bitmap, { width?, height? })`, and `encode(bitmap, { format, quality? })` as Effects over `nativeImage`. `decode` takes an `Image.Source` — a path or already-encoded bytes — resolved through the same `nativeImageOf` helper every icon door uses, failing `Protocol` naming the path for a path or bytes no decoder accepts and `Native` for any other Electron failure; `resize` and `encode` fail `Protocol` for an invalid bitmap or options, `Native` otherwise. `resize`'s `width` and `height` are positive integers, so a width or height of 0 also fails `Protocol` — a consumer scaling a DIP rectangle by a display's `scaleFactor` checks for an empty area first, before rounding could produce one. See [guest views](guest-views.md#a-composite-screenshot) for a capture composed over a window's own.

`Net.layer` provides Effect's `HttpClient` over Electron's network stack, with `Net.online` and `Net.resolveHost` beside it. `PowerSaveBlocker.hold`, `NetLog.record`, and `ContentTracing.record` are scoped resources that release, stop, and write on scope close. See [networking, power, logging, and tracing](operations.md).

## Popups

A page's `window.open` asks `Decidables.WebContents.Popup` and is denied without an answer. When a decider allows it, the library builds the window itself, so the popup is never unowned: it arrives on the opener's `webContents.popups` stream as a `BrowserWindow.Popup` with its own Sewed `id`, the `openerId` of the contents that opened it, a `webContents` with what a guest view's has, `blocked`, `popups`, `close` and `awaitClosed`. It is sandboxed and isolated with no preload and no bridge, whatever its opener had. The document it was opened for loads; after that it has a guest's posture, so a navigation needs a `Decidables.WebContents.Navigation` decider on its `webContents`, and downloads and its own popups are denied. A guest view and a webview deliver theirs on their handle's `popups`.

A popup closes when the person closes it, when its page calls `window.close()`, when `close` runs, or when the web contents that opened it close. It does not outlive what vouched for it.

## Webviews

A window made with `webviewTag: true` may use `<webview>`. Each attachment asks `Decidables.WebContents.WebviewAttach` with the webview's `src` and `partition`, and is denied without an answer. An allowed webview is forced to be isolated and sandboxed with no preload and no Node integration, and arrives on the window's `webContents.webviews` stream as a `BrowserWindow.Webview`: its own Sewed `id`, the `hostId` of the contents that attached it, a `webContents` with what a guest view's has, a `blocked` stream, and `awaitClosed`. It has a guest's posture. Popups and downloads are denied, and a navigation is denied unless a `Decidables.WebContents.Navigation` decider installed on its `webContents` allows it.

A webview lives as long as its element. When the page removes the element or navigates away, the handle closes: `awaitClosed` resolves and every operation fails `Closed`. No scope holds it open and closing a scope does not remove the element.

The host page can point the element at another URL at any time, and Electron offers no event that can prevent such a load at its start. Sewed asks the same navigation decider and, for a denied load, cancels its request before it is sent and reports it on `blocked`; the webview keeps the document it had. `GuestView` remains the form to prefer for a page the application does not control: the main process creates it, places it and decides where it goes.
