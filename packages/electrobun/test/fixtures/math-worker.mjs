import { Effect, Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";
import { SewedError } from "@sewed/core";
import { define, threadId } from "@sewed/core/worker";

export const WorkerMathProtocol = RpcGroup.make(
  Rpc.make("thread", { success: Schema.Int, error: SewedError }),
  Rpc.make("mul", {
    payload: { a: Schema.Int, b: Schema.Int },
    success: Schema.Int,
    error: SewedError,
  }),
);

export default define(WorkerMathProtocol, (implement) =>
  implement({
    thread: () => threadId,
    mul: ({ a, b }) => Effect.succeed(a * b),
  }),
);
