# Give a worker access to another service

A worker can ask a second worker for data or call a service in main. Declare the client the worker needs, then choose the running instance when main starts the worker.

The dependency is available while the worker builds its handler layer as well as during requests. Calls execute in the selected owner's runtime, and each owner keeps its own lifetime.

## Give a worker a dependency

For a worker that exposes a bound clock stream, the definition declares its dependency and uses an ordinary binding client:

```ts
import { Schema, Effect, Stream } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";
import { Binding, SewedError } from "@sewed/core";
import * as Worker from "@sewed/core/worker";

const ClockProtocol = RpcGroup.make(
  Rpc.make("ticks", { success: Schema.Finite, error: SewedError, stream: true }),
);
const Clock = Binding.slot("clock", ClockProtocol);

export default Worker.define(
  ClockProtocol,
  ClockProtocol.toLayer({
    ticks: () => Stream.unwrap(Effect.map(Clock(), (clock) => clock.ticks())),
  }),
  { bindings: [Clock] },
);
```

Main supplies the running instances:

```ts
const clock = yield * Worker.spawn(clockEntry);
const clockProxy =
  yield *
  Worker.spawn(clockProxyEntry, {
    bindings: [Binding.to(Clock, clock)],
  });
```

The same binding can target a main-owned `host`. The worker still receives only the declared RPC capability; native operations execute in that host's runtime.

A forwarding operation declares `SewedError` in its error schema so dependency failures can cross its RPC boundary, including stream failures. An operation with a domain error can use `Schema.Union([DomainError, SewedError])`. Turning a dependency failure into a defect with `Effect.orDie` or `Stream.orDie` loses its typed error channel.

## API details

`Worker.define(protocol, handlers, { bindings })` accepts a handler Layer requiring `WorkerContext` and `ClientContext`. The two-argument form accepts only `WorkerContext`. Unprovided main, renderer, middleware, and unrelated services remain type errors. Slot declarations contain keys; matching the declaration to the supplied instances is checked at worker startup.

`Worker.spawn(entry, { bindings })` retains its `MainContext | Scope` requirement. `Binding.to` checks the selected owner's protocol locally. Startup rejects missing, extra, and duplicate dependency keys before building handlers; an entry typed from the worker module or from an explicit `bindings` declaration reports missing and undeclared keys at compile time first. RPC schemas validate calls across runtimes; declarations do not prove that a handler uses only the slots it listed.

## How calls reach a dependency

Before the worker builds its handler Layers, it installs a client environment. Each client acquisition creates a MessageChannel and transfers a port to main. Main looks up the slot in the consuming worker's binding list.

| Dependency owner  | How a request travels                                                         |
| ----------------- | ----------------------------------------------------------------------------- |
| Main              | The host receives the port and validates the RPC envelope directly.           |
| Worker or utility | Main relays validated messages to the owning runtime. The handler runs there. |

Connection limits apply per consuming worker. Requests, responses, stream acknowledgments and interruptions use the RPC protocol. Control messages use separate schemas.

## Shutdown order

Closing a client or consuming worker interrupts pending handlers and closes its downstream connections. The dependency keeps its own scope. When the owner exits, Sewed releases the connection capacity. It never replaces the owner or retries the call.

Each worker's child scope closes on exit or startup failure. The worker acquires the dependency environment before the handler Layers, so handler finalizers can still use their dependencies. Main keeps that environment available until the worker exits.

The separate playground uses a compute worker bound to a clock worker. It exposes their actual thread IDs and observes stream continuity, cancellation, worker exit, and application shutdown.
