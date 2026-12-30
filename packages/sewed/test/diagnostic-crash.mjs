import { Effect } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";
import { define as workerDefine } from "@sewed/core/worker";

export const CrashProtocol = RpcGroup.make(Rpc.make("crash"));
export default workerDefine(CrashProtocol, (implement) =>
  implement({
    crash: () =>
      Effect.sync(() => {
        setTimeout(() => {
          throw new Error("Injected post-startup worker failure");
        }, 20);
      }),
  }),
);
