import { Effect, Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";
import { define } from "@sewed/core/utility";

const faults = {
  throw: () => {
    throw new Error("Injected private utility failure");
  },
  signal: () => process.kill(process.pid, "SIGKILL"),
  "invalid-control": () => process.send({ _tag: "Injected" }),
  "invalid-diagnostics": () =>
    process.send({ _tag: "Diagnostics", events: [{ _tag: "Injected" }], dropped: 0 }),
  // A blocked event loop never handles Shutdown, so only a kill can end this process.
  block: () => {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30_000);
  },
};

export default define(
  RpcGroup.make(
    Rpc.make("fault", { payload: { kind: Schema.Literals(Object.keys(faults)) } }),
    Rpc.make("stall"),
  ),
  (implement) =>
    implement({
      stall: () =>
        Effect.gen(function* () {
          const span = yield* Effect.currentSpan;
          // Fill the child's queue in one turn, before it can receive a batch acknowledgement.
          for (let i = 0; i < 1024; i++) {
            span.event("checkpoint", BigInt(i));
          }
          return yield* Effect.never;
        }).pipe(Effect.withSpan("stall")),
      // The delay lets the reply leave before the fault.
      fault: ({ kind }) =>
        Effect.sync(() => {
          setTimeout(faults[kind], 20);
        }),
    }),
);
