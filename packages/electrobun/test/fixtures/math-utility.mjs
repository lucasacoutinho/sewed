import { Effect, Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";
import { SewedError } from "@sewed/core";
import { define, processId } from "@sewed/core/utility";

export const MathProtocol = RpcGroup.make(
  Rpc.make("pid", { success: Schema.Int, error: SewedError }),
  Rpc.make("add", {
    payload: { a: Schema.Int, b: Schema.Int },
    success: Schema.Int,
    error: SewedError,
  }),
);

export default define(MathProtocol, (implement) =>
  implement({
    pid: () => processId,
    add: ({ a, b }) => Effect.succeed(a + b),
  }),
);
