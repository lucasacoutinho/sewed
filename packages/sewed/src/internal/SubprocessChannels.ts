import { SewedError } from "../SewedError.ts";
import { binaryData, dataMessage } from "./SubprocessIpc.ts";
import type { ChannelMessage } from "./SubprocessIpc.ts";
import type { Connection, Wire } from "./Transport.ts";

type State =
  | { readonly _tag: "Buffering"; readonly pending: Array<Wire> }
  | {
      readonly _tag: "Subscribed";
      readonly receive: (wire: Wire) => void;
      readonly onClose: (error: SewedError) => void;
    }
  | { readonly _tag: "Closed" };

interface Channel {
  state: State;
}

const closed = (message: string) => new SewedError({ code: "Closed", message });

/** A local close notifies the peer. A remote close never echoes back. */
export const subprocessChannels = (
  side: "main" | "utility",
  send: (message: ChannelMessage) => boolean | void,
  binary: () => boolean,
) => {
  const channels = new Map<number, Channel>();
  const localReason = side === "main" ? "Utility connection closed" : "Utility channel closed";
  const remoteReason = side === "main" ? "Main closed connection" : "Utility closed channel";

  const finish = (chan: number, channel: Channel, reason: string, notify: boolean) => {
    const previous = channel.state;
    if (previous._tag === "Closed") {
      return;
    }
    channel.state = { _tag: "Closed" };
    channels.delete(chan);
    if (notify) {
      send({ _tag: "Close", chan, reason: remoteReason });
    }
    if (previous._tag === "Subscribed") {
      previous.onClose(closed(reason));
    }
  };

  return {
    open(chan: number): Connection {
      const channel: Channel = { state: { _tag: "Buffering", pending: [] } };
      channels.set(chan, channel);
      return {
        send(wire) {
          if (channel.state._tag === "Closed") {
            throw closed(localReason);
          }
          if (send(dataMessage(chan, wire, binary())) === false) {
            throw closed("Utility process closed");
          }
        },
        subscribe(receive, onClose) {
          const previous = channel.state;
          if (previous._tag === "Closed") {
            onClose(closed(localReason));
            return () => {};
          }
          const subscription: State = { _tag: "Subscribed", receive, onClose };
          channel.state = subscription;
          if (previous._tag === "Buffering") {
            for (const wire of previous.pending) {
              if (channel.state !== subscription) {
                break;
              }
              receive(wire);
            }
          }
          return () => {
            if (channel.state === subscription) {
              channel.state = { _tag: "Buffering", pending: [] };
            }
          };
        },
        close: () => finish(chan, channel, localReason, true),
      };
    },
    dispatch(message: ChannelMessage) {
      const channel = channels.get(message.chan);
      if (!channel) {
        return;
      }
      if (message._tag === "Close") {
        return finish(message.chan, channel, message.reason, false);
      }
      const wire = message._tag === "DataText" ? message.data : binaryData(message.data);
      const state = channel.state;
      if (state._tag === "Subscribed") {
        state.receive(wire);
      } else if (state._tag === "Buffering") {
        state.pending.push(wire);
      }
    },
    closeAll: (reason: string) => {
      for (const [chan, channel] of channels) {
        finish(chan, channel, reason, false);
      }
    },
  };
};
