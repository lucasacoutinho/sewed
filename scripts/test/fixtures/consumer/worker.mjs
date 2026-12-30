import { Effect } from "effect";
import { define as workerDefine, threadId } from "@sewed/core/worker";
import { Protocol } from "./protocol.mjs";

export default workerDefine(Protocol, (implement) =>
  implement(Effect.succeed({ thread: () => threadId })),
);
