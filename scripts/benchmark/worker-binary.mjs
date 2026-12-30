import { Effect, Layer } from "effect";
import * as Worker from "@sewed/core/worker";
import { binaryProtocol, handlers } from "./protocol.mjs";

export default Worker.define(
  binaryProtocol,
  Layer.merge(
    handlers,
    binaryProtocol.toLayerHandler("echoParts", ({ parts }) => Effect.succeed(parts)),
  ),
);
