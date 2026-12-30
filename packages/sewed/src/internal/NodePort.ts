import { MessageChannel } from "node:worker_threads";
import type { MessagePort } from "node:worker_threads";
import { scopedConnection } from "../Runtime.ts";
import { SewedError } from "../SewedError.ts";
import { isArrayBuffer, isLocalBytes } from "./Bytes.ts";
import type { Connection } from "./Transport.ts";

export const connectPort = (transfer: (port: MessagePort) => void) =>
  scopedConnection(() => {
    const { port1, port2 } = new MessageChannel();
    try {
      transfer(port2);
      return nodePort(port1);
    } catch (error) {
      port1.close();
      port2.close();
      throw error;
    }
  });

export const nodePort = (port: MessagePort): Connection => {
  let closed = false;
  port.once("close", () => {
    closed = true;
  });
  return {
    send(message) {
      if (closed) {
        throw new SewedError({ code: "Closed", message: "Worker port is closed" });
      }
      if (
        typeof message !== "string" &&
        isLocalBytes(message) &&
        message.byteOffset === 0 &&
        message.byteLength === message.buffer.byteLength &&
        isArrayBuffer(message.buffer)
      ) {
        port.postMessage(message, [message.buffer]);
      } else {
        port.postMessage(message);
      }
    },
    subscribe(receive, close) {
      const onClose = () =>
        close(new SewedError({ code: "Closed", message: "Worker owner disconnected" }));
      const onError = (cause: unknown) =>
        close(
          new SewedError({
            code: "Protocol",
            message: "Worker message could not be cloned",
            cause,
          }),
        );
      // A subscriber's throw must end this connection, never escape into the thread's event loop,
      // where it would take down the worker and every other connection it serves.
      const onMessage = (message: unknown) => {
        try {
          receive(message);
        } catch (error) {
          close(
            new SewedError({
              code: "Protocol",
              message: "Worker message could not be handled",
              cause: error,
            }),
          );
        }
      };
      if (closed) {
        onClose();
      }
      port.on("message", onMessage);
      port.on("close", onClose);
      port.on("messageerror", onError);
      return () => {
        port.off("message", onMessage);
        port.off("close", onClose);
        port.off("messageerror", onError);
      };
    },
    close() {
      closed = true;
      port.close();
    },
  };
};
