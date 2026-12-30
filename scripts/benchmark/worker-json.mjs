import { define as workerDefine } from "@sewed/core/worker";
import { handlers, jsonProtocol } from "./protocol.mjs";

export default workerDefine(jsonProtocol, handlers);
