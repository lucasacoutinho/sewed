import { Effect, Layer } from "effect";
import { define as workerDefine } from "@sewed/core/worker";
import { binaryProtocol, handlers } from "./protocol.mjs";

export default workerDefine(
  binaryProtocol,
  Layer.merge(
    handlers,
    binaryProtocol.toLayerHandler("echoParts", ({ parts }) => Effect.succeed(parts)),
  ),
);
