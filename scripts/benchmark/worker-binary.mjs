import * as Worker from "@sewed/core/worker";
import { binaryProtocol, handlers } from "./protocol.mjs";

export default Worker.define(binaryProtocol, handlers);
