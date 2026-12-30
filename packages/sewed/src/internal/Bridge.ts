import { Schema } from "effect";

export const Hello = Schema.Struct({
  session: Schema.String,
  runtimeId: Schema.String,
  tracing: Schema.Boolean,
  bindings: Schema.Array(Schema.Struct({ key: Schema.String, ownerId: Schema.String })),
});
export const Packet = Schema.Struct({ connection: Schema.String, error: Schema.String });
export const PortTransfer = Schema.Struct({
  type: Schema.Literal("sewed:port"),
  session: Schema.String,
  connection: Schema.String,
});

/** Structural connection returned by non-MessagePort renderer bridges (e.g. Electrobun WebSocket). */
export interface BridgeConnection {
  readonly send: (message: string | Uint8Array) => void;
  readonly subscribe: (
    receive: (message: unknown) => void,
    close: (reason: unknown) => void,
  ) => () => void;
  readonly close: () => void;
  /** Optional leading headroom bytes reserved in binary packets for zero-copy framing. */
  readonly binaryHeadroom?: number;
}

// Hosts can name their wire replies. Renderer code accepts untrusted replies and
// validates the handshake and connection identifier before using either.
export interface PortBridge<Handshake = unknown, Opened = unknown> {
  readonly kind?: "port";
  readonly hello: () => Promise<Handshake>;
  readonly open: (session: string, slot: string, connection: string) => Promise<Opened>;
  readonly observe: (session: string, batch: string) => Promise<void>;
  readonly close: (session: string, connection: string) => void;
  readonly disconnect: (session: string) => void;
  readonly subscribe: (connection: string, receive: (packet: unknown) => void) => () => void;
  /** The native path of a `File` the user dropped or chose; empty when it has none. */
  readonly pathOf: (file: File) => string;
}

export interface ConnectionBridge<Handshake = unknown> {
  readonly kind: "connection";
  readonly hello: () => Promise<Handshake>;
  readonly open: (session: string, slot: string, connection: string) => Promise<BridgeConnection>;
  readonly observe: (session: string, batch: string) => Promise<void>;
  readonly disconnect: (session: string) => void;
  /** Optional native path lookup; absent on system webview hosts that do not disclose file paths. */
  readonly pathOf?: (file: File) => string;
}

export type Bridge = PortBridge | ConnectionBridge;

declare global {
  interface Window {
    readonly sewed?: Bridge;
  }
}
