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
    while (true);
  },
};

export default define(
  RpcGroup.make(Rpc.make("fault", { payload: { kind: Schema.Literals(Object.keys(faults)) } })),
  (implement) =>
    implement({
      // The delay lets the reply leave before the fault.
      fault: ({ kind }) =>
        Effect.sync(() => {
          setTimeout(faults[kind], 20);
        }),
    }),
);
