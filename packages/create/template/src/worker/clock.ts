import { Stream } from "effect";
import { define as workerDefine, threadId } from "@sewed/core/worker";
import { ClockProtocol } from "../shared/contracts.js";

export default workerDefine(ClockProtocol, (implement) =>
  implement({
    thread: () => threadId,
    ticks: () =>
      Stream.tick(250).pipe(
        Stream.scan(
          () => 0,
          (count) => count + 1,
        ),
      ),
  }),
);
