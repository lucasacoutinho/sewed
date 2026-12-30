import type { Event, Observation } from "../Diagnostics.ts";
import { make as diagnosticsQueueMake } from "./DiagnosticsQueue.ts";
import type { Bridge } from "./Bridge.ts";

const maxBytes = 256 * 1024;
const utf8 = new TextEncoder();

/** Only observations cross the renderer boundary; owner state comes from main. */
export const forward = (bridge: Bridge, session: string) => {
  const queue = diagnosticsQueueMake<Observation>((events, dropped) => {
    let batch = JSON.stringify({ events, dropped });
    while (utf8.encode(batch).byteLength > maxBytes && events.length > 0) {
      events.pop();
      dropped++;
      batch = JSON.stringify({ events, dropped });
    }
    void bridge.observe(session, batch).then(queue.acknowledge, queue.close);
  });
  return {
    tracing: true,
    emit(event: Event) {
      switch (event._tag) {
        case "TraceSpan":
        case "TraceEvent":
        case "RuntimeSample":
        case "QueueSample":
        case "QueueClosed":
        case "BlockingEvent":
        case "MemorySample":
          queue.emit(event);
          break;
        default:
      }
    },
    close: queue.close,
  };
};
