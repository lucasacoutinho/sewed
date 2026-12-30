# Test without launching Electron

Use `@sewed/core/testing` to exercise handlers in Node. The tests use the same schemas and JSON RPC transport as the app, so you can check payloads, replies and cleanup before opening a window.

```ts
import { Effect, Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";
import { Binding } from "@sewed/core";
import * as Testing from "@sewed/core/testing";

const Protocol = RpcGroup.make(
  Rpc.make("double", { payload: { value: Schema.Finite }, success: Schema.Finite }),
);
const Calculator = Binding.slot("calculator", Protocol);
const handlers = Protocol.toLayer({
  double: ({ value }) => Effect.succeed(value * 2),
});

const result = await Effect.runPromise(
  Effect.scoped(
    Effect.gen(function* () {
      const calculator = yield* Calculator();
      return yield* calculator.double({ value: 21 });
    }).pipe(Effect.provide(Testing.layer(Calculator, handlers))),
  ),
);
```

`Testing.layer(slot, handlers)` owns an in-process host and its binding environment. The surrounding scope closes its connections and handler layer. Typed failures are serialized and decoded by the protocol; stream interruption reaches handler finalizers. Supply application services with ordinary Layers. Unprovided handler, schema, middleware, and execution requirements remain visible in types. The Layer carries the real transport, so a request on an operation declared with [`Binary.bulk`](binary-streams.md#bulk-requests) is framed, acknowledged and assembled here exactly as it is over a binding, at its full declared size. A suite that runs its renderer modules under vitest's `jsdom` environment, where `TextEncoder` answers with another realm's `Uint8Array`, still encodes and decodes byte fields the way the renderer does: [bytes are recognized by what they are](binary-streams.md).

## Capabilities in tests

A capability defined with `Capability.define` serves the same way, in one call: `Testing.client(capability, handlers)` builds the capability's client Layer over an in-process host of `handlers`, over the real schema and transport.

```ts
import { Effect, Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";
import { Capability } from "@sewed/core";
import * as Testing from "@sewed/core/testing";

const Protocol = RpcGroup.make(
  Rpc.make("double", { payload: { value: Schema.Finite }, success: Schema.Finite }),
);
const Calculator = Capability.define("calculator", Protocol);
const handlers = Protocol.toLayer({ double: ({ value }) => Effect.succeed(value * 2) });

const result = await Effect.runPromise(
  Effect.scoped(
    Effect.gen(function* () {
      const calculator = yield* Calculator;
      return yield* calculator.double({ value: 21 });
    }).pipe(Effect.provide(Testing.client(Calculator, handlers))),
  ),
);
```

`handlers` is a `Capability.Handlers<Rpcs>`: a Layer of the protocol's handlers, or a function of `implement` (the protocol's `toLayer`) returning one. It names the value `Capability.fromHandlers`, `Testing.client`, and `Testing.layer` all take, so a function can take a host as a parameter. `Testing.layer(slot, handlers)`, above, is the same composition for a `Binding.slot` with no capability around it; `Testing.client(capability, handlers)` is `Capability.client(capability).pipe(Layer.provide(Testing.layer(capability.slot, handlers)))` in one call.

Use the third argument to `Testing.client` or `Testing.layer`, `{ onConnect, tamper }`, to observe connections or test malformed messages. `onConnect` runs when each connection opens. The `tamper` option is available only through `@sewed/core/testing`.

`tamper: { answer, request }` accepts predicates over an operation's tag:

- `answer` corrupts a selected operation's answer on its way to the client: its `Exit`, first stream value, or first bulk-answer part. The handler runs, and the call fails with `Protocol` and `reason: "transport/undecodable-answer"`.
- `request` corrupts a selected operation's request, or its first bulk-request part, on its way to the owner. The handler does not run, and the call fails with `Protocol` and `reason: "transport/undecodable-request"`.

The corrupted message retains its request identity. Only that call fails; the connection and its other calls remain usable. Binary messages are rewritten into a noncanonical encoding that parses to the same value. JSON messages retain their tag and request ID while the rest of the envelope is removed.

Include `SewedError` in the operation's `error` schema to receive the typed [transport failure](transport.md). Otherwise, decoding the failure reports `Protocol` with a message such as `<tag>: Expected never` and no transport reason.

A predicate that returns `true` once makes one message undecodable:

```ts
let corrupted = false;
const once = (tag: string) => tag === "double" && !corrupted && (corrupted = true);
Testing.client(Calculator, handlers, { tamper: { answer: once } });
```

A capability's `memory` Layer runs the surface's own policy with no Electron and records every call. `Testing.Shell`, `Testing.NativeTheme`, `Testing.PowerMonitor`, `Testing.Clipboard`, `Testing.Notification`, and `Testing.Cookies` each export `memory(options)`. The Layer provides both the capability and a `Testing.Recorder`, whose `calls` is a snapshot of `{ tag, payload }` in call order. `Testing.memory(capability, handlers)` checks every payload and every answer against the protocol's schemas, failing `Protocol` the way a served call would, so a handler that drifts from its contract fails in Node rather than only over IPC; pass `{ validate: false }` as its third argument to skip the check.

```ts
const calls = await Effect.runPromise(
  Effect.gen(function* () {
    const shell = yield* Shell.capability;
    yield* Effect.exit(shell.openExternal({ url: "https://denied.example/" }));
    return yield* (yield* Testing.Recorder).calls;
  }).pipe(Effect.provide(Testing.Shell.memory({ policy }))),
);
```

The recorder observes the operation the caller asked for, before the handler decides it, so a denied call is recorded exactly like one that succeeds. An RPC with no payload records `payload: undefined`; a protocol that declares `payload: {}` records `{}`.

|                                                           | Proves                                                                                                                                                                                              |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| In process — `Capability.fromHandlers`, the memory Layers | behaviour; nothing is encoded                                                                                                                                                                       |
| Over the wire — `Testing.client`, `Testing.layer`         | the host's own values encode, over the real schema and transport — a value the schema refuses dies rather than failing typed; a [`Binary.bulk`](binary-streams.md#bulk-requests) bound applies here |

A payload the client's own schema refuses fails `Protocol`, naming the operation and the path — `client.double({ value: "twenty-one" })` fails with a message starting `double: ` and naming `["value"]`. A host's own value its schema refuses stays a defect, as the table above says: the wire ships it as an opaque `Defect` no typed failure survives into, so it dies rather than failing typed. An operation whose protocol declares no payload is called with no argument: `client.status()`, not `client.status({})`.

`@sewed/react/testing`'s `store(bindings)` builds a `RuntimeStore` the same way: `bindings` is `Binding.to(slot, host)` over a `Testing.host`, dispatched through the real schema and transport exactly as `Testing.layer` is — so a renderer module's own test proves the same encoding, with no separate seam. There is no handshake to wait for, so the store answers `ready` at once, and `run` and every hook this package exports run over that context exactly as `connect`'s does. `close()` closes the scope the bindings' own connections live in; the host's own services are released the way any other `Testing.host` use releases them, when the scope they were built in closes.

Over the wire, a member whose value is `undefined` is not JSON, so a plain protocol refuses the payload at encode rather than sending a key with no value. `Schema.optionalKey` means the key is absent, not present and `undefined`, so a test that means "not provided" omits the key instead of passing `undefined` for it.

Two of the eight capabilities have no `memory` Layer, by design rather than by omission. `WindowControls.native(window)` and `GuestView.native(guest, policy)` take their owner as an argument and import no Electron themselves. A Node test supplies its own structural window or guest and calls `native` directly, then serves it with `Capability.serve`. The ambient surfaces need a memory Layer because their `native` reaches Electron; a per-owner one does not.

## Deciding a native event

`@sewed/core/testing` stands in for one owner, with no Electron and no native object. Three constructors —
`Testing.owner("app" | "window" | "session")`, `Testing.contents({ of: "window" })` or
`({ of: "guest", input })`, and `Testing.requests()` — and each publishes **exactly the doors its
production owner has**, plus the resolution a native callback performs there.

| Stand-in       | Doors                                                     |
| -------------- | --------------------------------------------------------- |
| `owner(kind)`  | `decide`, `resolve`                                       |
| `contents(of)` | `decide`, `resolve`                                       |
| `requests()`   | `intercept`, `resolve`, `resolveChain`, `observe`, `emit` |

`requests()` has no `decide`: in production a session installs a request stage through `intercept`
alone, and `session.decide` refuses one. A test that wants every request writes the filter that says
so. `resolveChain` is on that stand-in alone, because both chain decidables in the catalog are
request stages.

`observe`/`emit` are the third door, for the observation stages deciders never see —
`session.requests(filter)`'s own stages: `sent`, `response`, `redirect`, `completed`, `error`.
`requests.observe(filter)` is an `Effect<Stream<WebRequest.Event, SewedError>, SewedError,
MainContext | Scope.Scope>` selected by the same filter vocabulary `session.requests` takes —
`urls` match patterns, an optional `types` list. It has already subscribed — its tap is registered
— by the time it succeeds, so the very next synchronous `emit` is never lost to the
asynchronous-registration race a native tap's own subscription has too; no retry loop or clock
advance is needed to wait until a subscription is live. `requests.emit(event)` pushes one event,
synchronously and effect-free, to every still-open `observe` subscription whose filter selects it:

```ts
const requests = Testing.requests();
const seen: WebRequest.Event[] = [];
const observed = yield * requests.observe({ urls: ["<all_urls>"] });
yield *
  observed.pipe(
    Stream.runForEach((event) => Effect.sync(() => seen.push(event))),
    Effect.forkScoped,
  );
requests.emit({
  id: 1,
  url: "https://api.example.com/v1",
  method: "GET",
  resourceType: "xhr",
  referrer: "",
  timestamp: 0,
  stage: "completed",
  statusCode: 200,
  statusLine: "HTTP/1.1 200 OK",
  fromCache: false,
});
```

Closing the `Scope` an `observe` subscription acquired against removes its tap, the same way
removing a native one does: a later `emit` no longer reaches it. Two `observe` calls on the same
stand-in are two independent subscriptions, both selected by their own filter; `emit` offers to
every one whose filter matches. An invalid filter fails `observe`'s own Effect directly, rather
than the Stream it would have answered. A `url` `emit` cannot parse throws a `Protocol` `SewedError`
instead of dropping the event the way production's own dispatch does: a native URL failing to parse
says nothing about a bug in this library, but a test event's `url` is typed by the caller alone, so
a typo in it should fail the test loudly rather than vanish.

A stand-in carries the posture of the owner it names. Both real web contents build their registry
with a construction-time fallback of their own, so a web contents stand-in says whose it is: a
window's prompts for a download, a guest's denies, and a guest created with `input: "block"` blocks
input. It matters because a decider that passes on a miss delegates to that fallback, so the answer
a test asserts _is_ the fallback's — a download test written against the wrong posture asserts the
wrong thing while looking right. For the application, a window and a session the decidable's own
catalog fallback is faithful, because their real owners build a bare registry too.

```ts
const blockTrackers = (requests: Decision.Requests) =>
  requests.intercept(
    Decidables.Session.Request,
    { urls: ["https://*.tracker.example/*"] },
    Decision.sync(() => ({ kind: "block" })),
  );

const answer = await Effect.runPromise(
  Effect.scoped(
    Effect.gen(function* () {
      const requests = Testing.requests();
      yield* blockTrackers(requests);
      return yield* requests.resolve(Decidables.Session.Request, request);
    }).pipe(Effect.provide(Testing.main)),
  ),
);
```

Nothing there is a fake. The registry, the scoped install, the composition, the answer decode, the
declared `failure` a broken decider contributes, the owner's own posture, the filter a request
decider is selected by, and the removal a closing scope performs are the production ones, so the
test exercises the code that ships — the two postures come from the same two functions
`internal/WebContents.ts` and `internal/GuestView.ts` call, not from a copy. Write the feature
against the minimal interface — `Decision.Owner<O>` for `decide`, `Decision.Requests` for
`intercept` — and the same function takes a real window's `webContents` or session and the stand-in
alike.

Each constructor call builds its own registry, so one test's deciders are invisible to another's and
there is nothing to reset between them. A stand-in has one owner kind, as a real owner does, so a
decidable another owner owns is a compile error here exactly as it is in production. Upload-body
assembly is the one part that stays native: a test event carries the `body` it wants its decider to
see. See [the decision model](native-policy.md).

## Several owners

For several owners, use `Testing.host(protocol, handlers)` with ordinary `Binding.to` and `Binding.layer`. Provide `Testing.main` around that test program. It supplies an explicit test main capability without starting Electron. The host accepts the same protocol-bound handler builder as `host` in `@sewed/core/main`.

A test helper that takes a host, or that lets a test override some of a capability's handlers per case, names its record `Capability.Implementation<typeof capability, R>`, not Effect's own `RpcGroup.HandlersFrom`: `HandlersFrom` types every handler's requirement as `any`, so a `toLayer` built from it — and the host built over that — carries a requirement of `any` rather than `MainContext | Scope`. No caller can discharge `any` on purpose, so `Effect.runPromise` accepts the effect even though nothing was actually provided.

`Testing.Worker.spawn(Testing.Worker.entry(url, protocol))`, also under `Testing.main`, runs a real Node worker thread using Sewed's production worker bootstrap. Use it to test placement, worker dependencies, termination, and owner isolation without importing core internals. The worker module still default-exports `Worker.define(...)` from `@sewed/core/worker`.

An in-process test does not prove that a handler runs in a worker or that a native Electron operation works. Keep worker placement tests separate, and use a real Electron consumer for preload security, renderer lifetimes, windows, and platform behavior. `Testing.main` does not make Electron's native APIs available in Node. Keep this entry point in test code.

## Runtime performance benchmark

Run the local benchmark from an installed checkout:

```sh
pnpm build
node scripts/benchmark.mjs
```

The benchmark typechecks and runs a temporary consumer outside the repository.
It links the installed Sewed, pinned Effect and Electron packages without fetching dependencies.
On Linux, Electron needs an X11 display; a headless environment can run the entrypoint under
`xvfb-run -a` if Xvfb is installed. A missing runtime or display fails the benchmark, rather than
skipping the Electron measurements.

### Raw Electron comparison

A real sandboxed renderer echoes fixed payloads through three paths: a raw Electron MessagePort,
a JSON `Binding.deferred` client and a binary `Binding.deferred` client. All three reach the same
main process. The raw path validates request and reply envelopes with the same echo payload schema,
but bypasses Sewed's transport and runs an ordinary Promise loop without per-call Effects.

| Case                  | Work per round                                                                    |
| --------------------- | --------------------------------------------------------------------------------- |
| 1 KiB echo            | 512 sequential round trips per batch                                              |
| 64 KiB echo           | 128 sequential round trips per batch                                              |
| Idle connections      | Both sizes repeated with 0 and 32 additional open, idle Sewed bindings            |
| Native window command | 10,000 alternating title changes through Sewed and a separate raw Electron window |

Payload sizes count the text's UTF-8 bytes, excluding the sequence field and transport envelope.
Payloads include supplementary-plane Unicode, quotes, backslashes and newlines. Each call carries
its own sequence, and every reply is checked for exact content and order outside the timed interval.

After two warmup rounds, seven measured rounds rotate the payload-size and encoding order
deterministically. Each payload size and idle-connection count runs three raw batches around two
Sewed batches: raw, JSON, raw, binary, raw, with the encoding order reversed on alternating rounds.
A Sewed batch's baseline is the mean of the raw batches immediately before and after it.

`METRIC electron_overhead_ratio=<value>` is the primary optimization score: the geometric mean of
the median paired Sewed/raw ratios across eight RPC cases (two encodings, two sizes, two
idle-connection counts). Lower is better; 1 means matching the schema-validated raw baseline.
Native title changes are secondary measurements because compositor and window-system scheduling
can dominate them. `electron_overhead_mad_pct` reports the median absolute deviation of the seven
per-round paired RPC overhead scores as a percentage of their median.

`json_*_us` and `binary_*_us` report median latency per round trip. `electron_*_us` reports the
median of each round's mean latency across its three raw batches.
`native_set_title_us`, `native_direct_set_title_us` and `native_set_title_overhead_ratio` report the
native comparison, with separate native MAD percentages. `state_reads_without_observers` counts
native bounds reads during an unobserved title change.

The consumer also verifies separate renderer/main process placement, declared typed RPC failures,
fresh state on resubscription and explicit reads, native destruction on scope closure, and typed
`Closed` errors after closure. Any failed check exits nonzero.

### Worker transport

Two real worker threads serve JSON and MessagePack through public `Binding.deferred` shared
clients. Each encoding runs the same four cases.

| Case                 | Work per round                                                 |
| -------------------- | -------------------------------------------------------------- |
| Sequential RPC       | 2,048 nested-record echoes                                     |
| Concurrent RPC       | 4,096 echoes, concurrency 16                                   |
| Small stream batches | 8 streams of 1,024 indexed values                              |
| Split stream batches | 4 streams of 256 indexed values, each with 7 KiB of UTF-8 text |

Split batches exceed the transport's 256 KiB message limit. Every response and stream value is
checked for content and order outside the timed interval. The consumer also checks distinct worker
placement, typed failures and successful worker shutdown.

After two warmup rounds, seven measured rounds rotate the case order deterministically.
`rpc_workload_ms` reports the median sum of all eight elapsed case timings. Lower is better.
`rpc_workload_cpu_ms` reports the median CPU time spent by the process across the same cases.
It includes the client, both workers and runtime threads. It can exceed elapsed time when threads
run in parallel. Compare the two metrics to spot delays from scheduling and worker wakeups.
The `json_*_ms` and `binary_*_ms` metrics report each case's median. `rpc_workload_mad_pct` reports
the median absolute deviation of round totals as a percentage of their median.

The MessagePack worker also echoes 256 separate 32-byte fields per request. Each round makes
128 calls with eight in flight. `binary_byte_batch_ms` reports the median elapsed time for that
round. This case runs separately so the eight-case workload remains comparable.

Timings exclude compilation, consumer typechecking, bundling, process startup, client connection
setup, assertions and shutdown. The workload uses fixed inputs and a fixed V8 seed, with no network
or time-of-day inputs. Compare runs on the same Node and Electron versions and an otherwise idle
machine. This benchmark does not measure cold application startup or rendering performance.

### Local runtime workloads

The same command times three public APIs in a separate Node process. Each result is the median of
seven samples after two warmups.

- `local_capability_ms` times 100,000 in-process capability calls whose handler reads an Effect service.
- `navigation_*_documents_ms` times 100,000 navigation decisions with 1, 8, or 32 document rules,
  including matching fragments and mismatching queries.
- `trace_events_capacity_*_ms` times recording 30,000 span events and reading the collector snapshot
  at capacities of 256 and 8,192 records.
