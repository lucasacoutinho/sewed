import { Effect, Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";
import { Binary } from "@sewed/core";
import { define, processId } from "@sewed/core/utility";

const protocol = Binary.protocol(
  RpcGroup.make(
    Rpc.make("pid", { success: Schema.Int }),
    Rpc.make("echo", { payload: { data: Binary.Bytes }, success: Binary.Bytes }),
  ),
);

export default define(protocol, (implement) =>
  implement({
    pid: () => processId,
    echo: ({ data }) => Effect.succeed(data),
  }),
);
