import type { MessageEvent, MessagePortMain } from "electron";
import { scopedConnection } from "../Runtime.ts";
import { SewedError } from "../SewedError.ts";
import { isObject } from "effect/Predicate";
import type { Connection } from "./Transport.ts";

/** The MessagePortMain surface shared by main and an Electron utility child. */
export type ElectronPortLike = Pick<
  MessagePortMain,
  "on" | "off" | "once" | "postMessage" | "close" | "start"
>;

export const isElectronPort = (value: unknown): value is ElectronPortLike =>
  isObject(value) &&
  typeof value.on === "function" &&
  typeof value.off === "function" &&
  typeof value.once === "function" &&
  typeof value.postMessage === "function" &&
  typeof value.close === "function" &&
  typeof value.start === "function";

export const electronPort = (port: ElectronPortLike): Connection => {
  let closed = false;
  port.once("close", () => {
    closed = true;
  });
  return {
    send(message) {
      if (closed) {
        throw new SewedError({ code: "Closed", message: "Owner port is closed" });
      }
      port.postMessage(message);
    },
    subscribe(receive, close) {
      let settled = false;
      const onClose = () => {
        if (settled) {
          return;
        }
        settled = true;
        close(new SewedError({ code: "Closed", message: "Owner disconnected" }));
      };
      // A subscriber's throw must end this connection, never escape into the process's event
      // loop, where it would take down the owner process and every other connection it serves.
      const onMessage = (event: MessageEvent) => {
        try {
          receive(event.data);
        } catch (error) {
          close(
            new SewedError({
              code: "Protocol",
              message: "Owner message could not be handled",
              cause: error,
            }),
          );
        }
      };
      if (closed) {
        onClose();
      }
      try {
        port.on("message", onMessage);
        port.on("close", onClose);
        port.start();
      } catch (error) {
        port.off("message", onMessage);
        port.off("close", onClose);
        onClose();
        throw new SewedError({
          code: "Protocol",
          message: "Owner message port could not start",
          cause: error,
        });
      }
      return () => {
        port.off("message", onMessage);
        port.off("close", onClose);
      };
    },
    close() {
      if (closed) {
        return;
      }
      closed = true;
      try {
        port.close();
      } catch {
        // Native teardown is already terminal from the transport's perspective.
      }
    },
  };
};

export const connectElectronPort = (
  createChannel: () => { readonly port1: MessagePortMain; readonly port2: MessagePortMain },
  transfer: (port: MessagePortMain) => void,
) =>
  scopedConnection(() => {
    const channel = createChannel();
    try {
      transfer(channel.port2);
      return electronPort(channel.port1);
    } catch (error) {
      try {
        channel.port1.close();
      } catch {
        // Preserve the transfer failure.
      }
      try {
        channel.port2.close();
      } catch {
        // Preserve the transfer failure.
      }
      throw error;
    }
  });
