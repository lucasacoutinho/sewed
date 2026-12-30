import { isOwnerData, isRecord } from "./OwnerEntry.ts";
import type { OwnerFields } from "./OwnerEntry.ts";
import type { Wire } from "./Transport.ts";

export interface UtilityInitMessage {
  readonly _tag: "Init";
  readonly url: string;
  readonly ownerId: string;
  readonly bindings: ReadonlyArray<{ readonly key: string; readonly ownerId: string }>;
  readonly binaryIpc?: boolean;
  readonly diagnostics?: boolean;
  readonly tracing?: boolean;
}

// This launcher is copied without the Effect runtime or its schema modules.
const isLocalBytes = (value: unknown): value is Uint8Array =>
  ArrayBuffer.isView(value) && Object.prototype.isPrototypeOf.call(Uint8Array.prototype, value);

// The tag selects which fields to validate. No field has a trusted type yet.
interface MessageFields extends OwnerFields {
  readonly binaryIpc?: unknown;
  readonly diagnostics?: unknown;
  readonly tracing?: unknown;
  readonly chan?: unknown;
  readonly data?: unknown;
  readonly reason?: unknown;
  readonly processId?: unknown;
  readonly events?: unknown;
  readonly dropped?: unknown;
  readonly message?: unknown;
  readonly reqId?: unknown;
  readonly code?: unknown;
}
const isMessage = (value: unknown): value is MessageFields =>
  isRecord(value) && typeof value._tag === "string";

const isOptionalBoolean = (value: unknown) => value === undefined || typeof value === "boolean";

export const isUtilityInit = (data: unknown): data is UtilityInitMessage =>
  isMessage(data) &&
  data._tag === "Init" &&
  isOptionalBoolean(data.binaryIpc) &&
  isOptionalBoolean(data.diagnostics) &&
  isOptionalBoolean(data.tracing) &&
  isOwnerData(data) &&
  data.url.startsWith("file:");

export type ChannelMessage =
  | { readonly _tag: "DataText"; readonly chan: number; readonly data: string }
  | { readonly _tag: "DataBin"; readonly chan: number; readonly data: string | Uint8Array }
  | { readonly _tag: "Close"; readonly chan: number; readonly reason: string };

export type FromChildMessage =
  | { readonly _tag: "Ready"; readonly processId: number; readonly binaryIpc?: boolean }
  | { readonly _tag: "Failed"; readonly message: string }
  | { readonly _tag: "Open"; readonly reqId: number; readonly key: string }
  // The host decodes events with their schema. This module cannot import the Effect runtime.
  | {
      readonly _tag: "Diagnostics";
      readonly events: ReadonlyArray<unknown>;
      readonly dropped: number;
    }
  | ChannelMessage;

export type FromMainMessage =
  | UtilityInitMessage
  | { readonly _tag: "Shutdown" }
  | { readonly _tag: "DiagnosticsAck" }
  | { readonly _tag: "Connect"; readonly chan: number }
  | { readonly _tag: "Opened"; readonly reqId: number; readonly chan: number }
  | {
      readonly _tag: "Rejected";
      readonly reqId: number;
      readonly code: string;
      readonly message: string;
    }
  | ChannelMessage;

const isId = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

const isChannelMessage = (value: MessageFields, binary: boolean): boolean =>
  isId(value.chan) &&
  ((value._tag === "Close" && typeof value.reason === "string") ||
    (value._tag === "DataText" && typeof value.data === "string") ||
    (value._tag === "DataBin" &&
      (typeof value.data === "string" || (binary && isLocalBytes(value.data)))));

export const isFromChild = (value: unknown, binary: boolean): value is FromChildMessage =>
  isMessage(value) &&
  (isChannelMessage(value, binary) ||
    (value._tag === "Ready" && isId(value.processId) && isOptionalBoolean(value.binaryIpc)) ||
    (value._tag === "Diagnostics" &&
      Array.isArray(value.events) &&
      typeof value.dropped === "number") ||
    (value._tag === "Failed" && typeof value.message === "string") ||
    (value._tag === "Open" && isId(value.reqId) && typeof value.key === "string"));

export const isFromMain = (value: unknown, binary: boolean): value is FromMainMessage =>
  isMessage(value) &&
  (isChannelMessage(value, binary) ||
    value._tag === "Shutdown" ||
    value._tag === "DiagnosticsAck" ||
    (value._tag === "Connect" && isId(value.chan)) ||
    (value._tag === "Opened" && isId(value.chan) && isId(value.reqId)) ||
    (value._tag === "Rejected" &&
      isId(value.reqId) &&
      typeof value.code === "string" &&
      typeof value.message === "string") ||
    isUtilityInit(value));

export const dataMessage = (chan: number, wire: Wire, binary: boolean): ChannelMessage => {
  if (typeof wire === "string") {
    return { _tag: "DataText", chan, data: wire };
  }
  // Structured clone may serialize an entire backing store, including pooled or framing bytes.
  const data = binary
    ? wire.byteOffset === 0 &&
      wire.byteLength === wire.buffer.byteLength &&
      Object.prototype.isPrototypeOf.call(ArrayBuffer.prototype, wire.buffer)
      ? wire
      : new Uint8Array(wire)
    : Buffer.from(wire.buffer, wire.byteOffset, wire.byteLength).toString("base64");
  return { _tag: "DataBin", chan, data };
};

export const binaryData = (data: string | Uint8Array): Uint8Array => {
  if (typeof data !== "string") {
    return data;
  }
  const buf = Buffer.from(data, "base64");
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
};
