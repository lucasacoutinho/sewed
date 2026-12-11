import { RpcClientDefect, RpcClientError } from "effect/rpc/RpcClientError";
import type {
  FromClientEncoded,
  FromServerEncoded,
  ResponseChunkEncoded,
} from "effect/rpc/RpcMessage";
import { SewedError } from "../SewedError.ts";
import type { Encoding } from "./Encoding.ts";
import * as BinaryWire from "./BinaryWire.ts";
import { here, isBytes } from "./Bytes.ts";

export const maxMessageBytes = 256 * 1024;
/**
 * The smallest a non-final bulk part may be. The owner's allowance counts bytes, which bounds how
 * much one assembly holds but not how many parts it holds: a peer sending empty parts passes a
 * byte count forever. A floor on a non-final part bounds the count instead, so an assembly holds
 * at most `ceil((maxBytes + maxMessageBytes) / minPartBytes) + 1` parts — about 800 for a 12 MiB
 * bound. The final part is the tail and may be any size from one byte up.
 *
 * The floor never bites an honest client: a slice starts at half an envelope, 131072 bytes, and is
 * halved only when a part that size does not fit one envelope, which would need more than 128 KiB
 * of overhead from a request id and a tag.
 */
export const minPartBytes = 16 * 1024;
export const maxPendingMessages = 128;
export const maxRequestsPerConnection = 64;
const bufferByteLength = typeof Buffer === "undefined" ? undefined : Buffer.byteLength;
const limitError = (bytes: number) =>
  new SewedError({ code: "Limit", message: `RPC messages are limited to ${bytes} bytes` });

const utf8ByteLength = (text: string): number => {
  const len = text.length;
  let bytes = 0;
  for (let i = 0; i < len; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) {
      bytes += 1;
    } else if (c < 0x800) {
      bytes += 2;
    } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < len) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        i++;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
};

// UTF-8 needs at most three bytes per UTF-16 code unit, including unpaired surrogates.
const exceedsByteLimit = (text: string, limit: number): boolean =>
  text.length > limit || (text.length * 3 > limit && sizeOf(text) > limit);

export type Wire = string | Uint8Array;

/** The measure `encode` applies: a packet's bytes, or the UTF-8 bytes of JSON text. */
export const sizeOf = (wire: Wire): number => {
  if (typeof wire !== "string") return wire.byteLength;
  return bufferByteLength !== undefined ? bufferByteLength(wire, "utf8") : utf8ByteLength(wire);
};

/** Rejoins a bulk request's parts into the one packet its client encoded. */
export const concat = (parts: readonly Uint8Array[]): Uint8Array => {
  const joined = new Uint8Array(parts.reduce((total, part) => total + part.byteLength, 0));
  let offset = 0;
  for (const part of parts) {
    joined.set(part, offset);
    offset += part.byteLength;
  }
  return joined;
};

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null;

/**
 * The slice to try after one that did not fit an envelope, or `undefined` when there is none
 * left. Halving stops at `minPartBytes` because that is the floor the owner enforces on a
 * non-final part, and the clamp is what keeps a halving that would step past the floor from
 * landing under it — a part the owner would refuse for being too small is worse than none.
 * Answering `undefined` at the floor is what ends the attempt in a `Protocol` failure instead of
 * a loop that narrows forever.
 */
export const narrower = (slice: number): number | undefined =>
  slice > minPartBytes ? Math.max(minPartBytes, Math.floor(slice / 2)) : undefined;

/**
 * The bytes a declared operation's bulk field carries, or `undefined` when the field holds
 * anything else. Over a `Binary.protocol` a `Binary.Bytes` field reaches the wire as the byte
 * array it is; a JSON codec would have turned it into base64 text by now, which is the case this
 * returning `undefined` reports.
 *
 * Asking `isBytes` rather than `instanceof` is belt-and-braces here, not load-bearing: both callers
 * are already past a point where the bytes are this realm's. The client reads a payload the codec
 * encoded, and `Binary.Bytes` re-viewed the field on the way through; the owner reads what
 * MessagePack produced, in the realm it runs in. It asks the transport's question anyway, so that
 * no caller has to know which of those two it is.
 */
export const bulkField = (payload: unknown, field: string): Uint8Array | undefined => {
  if (!isRecord(payload)) return undefined;
  const value = payload[field];
  return isBytes(value) ? value : undefined;
};

/**
 * The id of the other wire type that reads the same: `"1"` for `1`, `1` for `"1"`. A peer that
 * names one request both ways has broken the protocol, so each side looks for this twin.
 */
export const aliasOf = (id: string | number): string | number | undefined => {
  if (typeof id === "number") return String(id);
  const number = Number(id);
  return id !== "" && String(number) === id ? number : undefined;
};

export interface Connection {
  readonly send: (message: Wire) => void;
  readonly subscribe: (
    receive: (message: unknown) => void,
    close: (reason: SewedError) => void,
  ) => () => void;
  readonly close: () => void;
  /** Optional leading headroom bytes reserved in binary packets so framed transports can prepend headers zero-copy. */
  readonly binaryHeadroom?: number;
}

/**
 * One slice of a request too large for a single envelope, on an operation that declared a bulk
 * bound. `bytes` is a slice of the encoded request's own MessagePack packet, so the owner
 * concatenates the slices and decodes the whole once, with no second codec. A bulk operation
 * belongs to a `Binary.protocol` — refused anywhere else where the slot is declared — so a part
 * carrying anything but bytes is not a packet this transport can have produced.
 */
export interface RequestPart {
  readonly _tag: "RequestPart";
  readonly id: string | number;
  readonly tag: string;
  readonly bytes: Uint8Array;
  readonly final: boolean;
}

/** The owner's answer to one `RequestPart`: the client may send the next slice. */
export interface PartAck {
  readonly _tag: "PartAck";
  readonly requestId: string | number;
}

/**
 * One slice of an answer too large for a single envelope, on a unary operation that declared
 * `Binary.bulkAnswer` — the mirror of `RequestPart` in the other direction. `bytes` is a slice of
 * the owner's own encoded `Exit` packet, so the client concatenates the slices and decodes the
 * whole once, with no second codec. The client acknowledges every non-final part with the same
 * `Ack` envelope that already paces a stream's chunks, one in flight; the final part carries no
 * acknowledgment of its own, because the assembled `Exit` it completes ends the request. A
 * bulk-answer operation belongs to a `Binary.protocol` — refused anywhere else where the slot is
 * declared — so a part carrying anything but bytes is not a packet this transport can have
 * produced.
 */
export interface AnswerPart {
  readonly _tag: "AnswerPart";
  readonly requestId: string | number;
  readonly bytes: Uint8Array;
  readonly final: boolean;
}

type DecodedCause =
  | { readonly _tag: "Fail"; readonly error: unknown }
  | { readonly _tag: "Die"; readonly defect: unknown }
  | { readonly _tag: "Interrupt"; readonly fiberId: number | null };

const isRequestId = (value: unknown): value is string | number =>
  typeof value === "string" || (typeof value === "number" && Number.isFinite(value));

const decodeHeaders = (value: unknown): [string, string][] => {
  if (!Array.isArray(value)) throw new TypeError("Expected headers array");
  const len = value.length;
  if (len === 0) return [];
  const headers = new Array<[string, string]>(len);
  for (let i = 0; i < len; i++) {
    const entry: unknown = value[i];
    if (
      !Array.isArray(entry) ||
      entry.length !== 2 ||
      typeof entry[0] !== "string" ||
      typeof entry[1] !== "string"
    )
      throw new TypeError("Expected [string, string] header tuple");
    headers[i] = [entry[0], entry[1]];
  }
  return headers;
};

const decodeClientEnvelope = (value: unknown): FromClientEncoded | RequestPart => {
  if (!isRecord(value)) throw new TypeError("Expected client RPC envelope");
  switch (value._tag) {
    case "Request": {
      const id = value.id;
      const tag = value.tag;
      if (!isRequestId(id) || typeof tag !== "string" || !("payload" in value))
        throw new TypeError("Invalid Request envelope");
      const headers = decodeHeaders(value.headers);
      if (
        !("isNotification" in value) &&
        !("traceId" in value) &&
        !("spanId" in value) &&
        !("sampled" in value)
      ) {
        return { _tag: "Request", id, tag, payload: value.payload, headers };
      }
      let isNotification: true | undefined;
      if ("isNotification" in value) {
        if (value.isNotification !== true) throw new TypeError("Invalid Request.isNotification");
        isNotification = true;
      }
      let traceId: string | undefined;
      if ("traceId" in value) {
        if (typeof value.traceId !== "string") throw new TypeError("Invalid Request.traceId");
        traceId = value.traceId;
      }
      let spanId: string | undefined;
      if ("spanId" in value) {
        if (typeof value.spanId !== "string") throw new TypeError("Invalid Request.spanId");
        spanId = value.spanId;
      }
      let sampled: boolean | undefined;
      if ("sampled" in value) {
        if (typeof value.sampled !== "boolean") throw new TypeError("Invalid Request.sampled");
        sampled = value.sampled;
      }
      return {
        _tag: "Request",
        id,
        tag,
        payload: value.payload,
        headers,
        ...(isNotification === undefined ? {} : { isNotification }),
        ...(traceId === undefined ? {} : { traceId }),
        ...(spanId === undefined ? {} : { spanId }),
        ...(sampled === undefined ? {} : { sampled }),
      };
    }
    case "RequestPart": {
      const id = value.id;
      const tag = value.tag;
      const bytes = value.bytes;
      const final = value.final;
      if (
        !isRequestId(id) ||
        typeof tag !== "string" ||
        !isBytes(bytes) ||
        typeof final !== "boolean"
      )
        throw new TypeError("Invalid RequestPart envelope");
      return { _tag: "RequestPart", id, tag, bytes: here(bytes), final };
    }
    case "Ack": {
      if (!isRequestId(value.requestId)) throw new TypeError("Invalid Ack envelope");
      return { _tag: "Ack", requestId: value.requestId };
    }
    case "Interrupt": {
      if (!isRequestId(value.requestId)) throw new TypeError("Invalid Interrupt envelope");
      return { _tag: "Interrupt", requestId: value.requestId };
    }
    case "Ping":
      return { _tag: "Ping" };
    case "Eof":
      return { _tag: "Eof" };
    default:
      throw new TypeError("Unknown client RPC envelope tag");
  }
};

const decodeCauses = (value: unknown): DecodedCause[] => {
  if (!Array.isArray(value)) throw new TypeError("Expected failure cause array");
  const causes: DecodedCause[] = [];
  for (let i = 0; i < value.length; i++) {
    const item: unknown = value[i];
    if (!isRecord(item)) throw new TypeError("Invalid cause entry");
    if (item._tag === "Fail") {
      if (!("error" in item)) throw new TypeError("Invalid Fail cause");
      causes.push({ _tag: "Fail", error: item.error });
    } else if (item._tag === "Die") {
      if (!("defect" in item)) throw new TypeError("Invalid Die cause");
      causes.push({ _tag: "Die", defect: item.defect });
    } else if (item._tag === "Interrupt") {
      const fiberId = item.fiberId;
      if (fiberId !== null && (typeof fiberId !== "number" || !Number.isFinite(fiberId)))
        throw new TypeError("Invalid Interrupt cause");
      causes.push({ _tag: "Interrupt", fiberId });
    } else {
      throw new TypeError("Unknown cause tag");
    }
  }
  return causes;
};

const decodeServerEnvelope = (value: unknown): FromServerEncoded | PartAck | AnswerPart => {
  if (!isRecord(value)) throw new TypeError("Expected server RPC envelope");
  switch (value._tag) {
    case "Exit": {
      const requestId = value.requestId;
      const exit = value.exit;
      if (!isRequestId(requestId) || !isRecord(exit)) throw new TypeError("Invalid Exit envelope");
      if (exit._tag === "Success") {
        if (!("value" in exit)) throw new TypeError("Invalid Exit Success");
        return { _tag: "Exit", requestId, exit: { _tag: "Success", value: exit.value } };
      }
      if (exit._tag === "Failure") {
        // RPC JSON codecs encode undefined cause fields as null; RpcClient decodes holes with the method schema.
        return {
          _tag: "Exit",
          requestId,
          exit: { _tag: "Failure", cause: decodeCauses(exit.cause) },
        } as FromServerEncoded;
      }
      throw new TypeError("Invalid Exit tag");
    }
    case "Chunk": {
      const requestId = value.requestId;
      const values = value.values;
      if (!isRequestId(requestId) || !Array.isArray(values) || values.length === 0)
        throw new TypeError("Invalid Chunk envelope");
      return {
        _tag: "Chunk",
        requestId,
        values: values as [unknown, ...unknown[]],
      };
    }
    case "PartAck": {
      if (!isRequestId(value.requestId)) throw new TypeError("Invalid PartAck envelope");
      return { _tag: "PartAck", requestId: value.requestId };
    }
    case "AnswerPart": {
      const requestId = value.requestId;
      const bytes = value.bytes;
      const final = value.final;
      if (!isRequestId(requestId) || !isBytes(bytes) || typeof final !== "boolean")
        throw new TypeError("Invalid AnswerPart envelope");
      return { _tag: "AnswerPart", requestId, bytes: here(bytes), final };
    }
    case "Defect": {
      if (!("defect" in value)) throw new TypeError("Invalid Defect envelope");
      return { _tag: "Defect", defect: value.defect };
    }
    case "Pong":
      return { _tag: "Pong" };
    default:
      throw new TypeError("Unknown server RPC envelope tag");
  }
};

export function encode(
  message: unknown,
  encoding?: "json",
  limit?: number,
  headroom?: number,
): string;
export function encode(
  message: unknown,
  encoding: "binary",
  limit?: number,
  headroom?: number,
): Uint8Array;
export function encode(
  message: unknown,
  encoding: Encoding,
  limit?: number,
  headroom?: number,
): Wire;
export function encode(
  message: unknown,
  encoding: Encoding = "json",
  limit: number = maxMessageBytes,
  headroom = 0,
): Wire {
  if (encoding === "binary") {
    const bytes = BinaryWire.encodeBinaryIfFits(message, limit, headroom);
    if (bytes === undefined) throw limitError(limit);
    return bytes;
  }
  const json = JSON.stringify(message);
  if (json === undefined || exceedsByteLimit(json, limit)) throw limitError(limit);
  return json;
}

const assembleBinaryChunkFrame = (
  prefix: Uint8Array,
  prefixLen: number,
  items: readonly Uint8Array[],
  itemsBytes: number,
): Uint8Array => {
  const headerLen = BinaryWire.arrayHeaderBytes(items.length);
  const frame = new Uint8Array(prefixLen + headerLen + itemsBytes);
  frame.set(prefix.subarray(0, prefixLen), 0);
  let offset = BinaryWire.writeArrayHeader(frame, prefixLen, items.length);
  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    frame.set(item, offset);
    offset += item.byteLength;
  }
  return frame;
};

const hasCustomToJson = (value: unknown): boolean =>
  typeof value === "bigint" ||
  typeof value === "function" ||
  (typeof value === "object" && value !== null && "toJSON" in value);

// At most six bytes per escaped code unit, or 25 for a finite double.
const scalarJsonBound = (value: unknown): number => {
  switch (typeof value) {
    case "string":
      return 2 + 6 * value.length;
    case "number":
      return 25;
    case "boolean":
      return 5;
    default:
      return value === null ? 4 : Infinity;
  }
};

// A single stringify is faster for small, flat records. Bound that attempt to two
// frames even with worst-case escaping. Inspect descriptors so a retry can never
// repeat an accessor or a nested value's custom serializer.
const canTryWholeJson = (values: readonly unknown[], overhead: number): boolean => {
  let budget = 2 * maxMessageBytes - overhead;
  for (let index = 0; index < values.length; index++) {
    const entry = Object.getOwnPropertyDescriptor(values, index);
    if (!entry || !("value" in entry)) return false;
    const value: unknown = entry.value;
    if (value !== null && typeof value === "object") {
      if ("toJSON" in value || Object.getPrototypeOf(value) !== Object.prototype) return false;
      budget -= 3; // Braces and a comma.
      for (const key in value) {
        const field = Object.getOwnPropertyDescriptor(value, key);
        if (!field || !("value" in field)) return false;
        budget -= 4 + 6 * key.length + scalarJsonBound(field.value);
        if (budget < 0) return false;
      }
    } else {
      budget -= 1 + scalarJsonBound(value);
    }
    if (budget < 0) return false;
  }
  return true;
};

export function encodeChunks(
  chunk: ResponseChunkEncoded,
  encoding?: "json",
): Generator<{
  readonly message: string;
  readonly final: boolean;
}>;
export function encodeChunks(
  chunk: ResponseChunkEncoded,
  encoding: "binary",
): Generator<{
  readonly message: Uint8Array;
  readonly final: boolean;
}>;
export function encodeChunks(
  chunk: ResponseChunkEncoded,
  encoding: Encoding,
): Generator<{
  readonly message: Wire;
  readonly final: boolean;
}>;
export function* encodeChunks(
  chunk: ResponseChunkEncoded,
  encoding: Encoding = "json",
): Generator<{
  readonly message: Wire;
  readonly final: boolean;
}> {
  const count = chunk.values.length;
  if (count === 0) throw new TypeError("An RPC chunk must contain a value");
  if (count === 1) {
    yield { message: encode(chunk, encoding), final: true };
    return;
  }
  if (encoding === "binary") {
    const whole = BinaryWire.encodeBinaryIfFits(chunk, maxMessageBytes);
    if (whole !== undefined) {
      yield { message: whole, final: true };
      return;
    }
    const keys = Object.keys(chunk);
    const prefix = BinaryWire.encodeBinary({ ...chunk, values: [] });
    if (keys[keys.length - 1] === "values" && prefix[prefix.byteLength - 1] === 0x90) {
      const overhead = prefix.byteLength - 1;
      const itemLimit = maxMessageBytes - overhead - 1;
      if (itemLimit < 0) throw limitError(maxMessageBytes);
      let items: Uint8Array[] = [];
      let bytes = 0;
      for (let i = 0; i < count; i++) {
        const encoded = BinaryWire.encodeBinaryIfFits(chunk.values[i], itemLimit);
        if (encoded === undefined) throw limitError(maxMessageBytes);
        const size = encoded.byteLength;
        const header = BinaryWire.arrayHeaderBytes(items.length + 1);
        if (items.length > 0 && overhead + header + bytes + size > maxMessageBytes) {
          yield {
            message: assembleBinaryChunkFrame(prefix, overhead, items, bytes),
            final: false,
          };
          items = [];
          bytes = 0;
        }
        items.push(encoded);
        bytes += size;
      }
      yield { message: assembleBinaryChunkFrame(prefix, overhead, items, bytes), final: true };
      return;
    }
    const overhead = prefix.byteLength - 1;
    let values: unknown[] = [];
    let bytes = 0;
    for (const value of chunk.values) {
      const size = BinaryWire.sizeOfBinary(value);
      const header = BinaryWire.arrayHeaderBytes(values.length + 1);
      if (values.length > 0 && overhead + header + bytes + size > maxMessageBytes) {
        yield { message: encode({ ...chunk, values }, encoding), final: false };
        values = [];
        bytes = 0;
      }
      if (overhead + 1 + size > maxMessageBytes) throw limitError(maxMessageBytes);
      values.push(value);
      bytes += size;
    }
    yield { message: encode({ ...chunk, values }, encoding), final: true };
    return;
  }
  const prefix = `{"_tag":"Chunk","requestId":${JSON.stringify(chunk.requestId)},"values":[`;
  const overhead = sizeOf(prefix) + 2;
  if (canTryWholeJson(chunk.values, overhead)) {
    const whole = JSON.stringify(chunk);
    if (!exceedsByteLimit(whole, maxMessageBytes)) {
      yield { message: whole, final: true };
      return;
    }
  }
  let values: string[] = [];
  let bytes = overhead;
  for (let index = 0; index < count; index++) {
    const value = chunk.values[index];
    let json: string;
    if (hasCustomToJson(value)) {
      // JSON calls an array value's toJSON with its original index.
      const field = JSON.stringify({ [index]: value });
      json = field.slice(`{"${index}":`.length, -1) || "null";
    } else {
      json = JSON.stringify(value) ?? "null";
    }
    const size = sizeOf(json);
    if (overhead + size > maxMessageBytes) throw limitError(maxMessageBytes);
    if (bytes + size + (values.length === 0 ? 0 : 1) > maxMessageBytes) {
      yield { message: `${prefix}${values.join(",")}]}`, final: false };
      values = [];
      bytes = overhead;
    }
    bytes += size + (values.length === 0 ? 0 : 1);
    values.push(json);
  }
  yield { message: `${prefix}${values.join(",")}]}`, final: true };
}

/**
 * Slices a bulk answer's own encoded `Exit` packet into `AnswerPart` frames — the owner's mirror
 * of the client's own bulk-request `fragment`, but pure: sizing is the only concern here, and the
 * caller (`Runtime.ts`'s `send`) owns sending each frame and waiting for its acknowledgment. A
 * slice starts at half an envelope and is halved again on a `Limit`, down to the floor
 * `minPartBytes` enforces on the request side, since the client that will reassemble these parts
 * is the same one that floors a `RequestPart`'s own non-final size. A slice that does not fit one
 * envelope even at that floor rethrows the `Limit` it hit there — practically unreachable, since
 * an `AnswerPart`'s own wrapper costs a few dozen bytes, nowhere near the floor.
 */
export function* answerParts(
  requestId: string | number,
  wire: Uint8Array,
  encoding: Encoding = "json",
): Generator<{ readonly message: Wire; readonly final: boolean }> {
  const total = wire.byteLength;
  let offset = 0;
  let slice = Math.floor(maxMessageBytes / 2);
  while (offset < total) {
    const end = Math.min(offset + slice, total);
    const final = end >= total;
    const part = { _tag: "AnswerPart", requestId, bytes: wire.subarray(offset, end), final };
    let message: Wire;
    try {
      message = encode(part, encoding);
    } catch (cause) {
      const narrowed =
        cause instanceof SewedError && cause.code === "Limit" ? narrower(slice) : undefined;
      if (narrowed === undefined) throw cause;
      slice = narrowed;
      continue;
    }
    offset = end;
    yield { message, final };
  }
}

// `limit` is the envelope limit for every packet but an assembled bulk request, which the owner
// decodes with the operation's declared bound in its place.
const parse = (message: unknown, encoding?: Encoding, limit: number = maxMessageBytes): unknown => {
  if (encoding !== "json" && isBytes(message)) {
    if (message.byteLength > limit) throw limitError(limit);
    // The one place a whole packet enters the unpacker, and the only one that can be handed bytes
    // another realm made: a port hands over what its own realm deserialized.
    return BinaryWire.decodeBinary(here(message));
  }
  if (encoding === "binary")
    throw new SewedError({ code: "Protocol", message: "Expected a binary RPC message" });
  if (typeof message !== "string") {
    throw new SewedError({ code: "Protocol", message: "Expected a JSON RPC message" });
  }
  if (exceedsByteLimit(message, limit)) {
    throw new SewedError({ code: "Limit", message: "RPC message exceeds the byte limit" });
  }
  return JSON.parse(message);
};

/**
 * A packet that parsed but did not decode, and the request it names when it names one: the
 * request that fails, typed, while the connection carries on. A packet that does not parse at all
 * names nothing — no part of it can be read — and ends the connection as a broken or hostile peer.
 */
export class Undecodable extends TypeError {
  readonly requestId: string | number | undefined;
  constructor(requestId: string | number | undefined, cause: unknown) {
    super(cause instanceof Error ? cause.message : "Undecodable RPC message", { cause });
    this.requestId = requestId;
  }
}

const idIn = (value: unknown, field: "id" | "requestId"): string | number | undefined => {
  if (!isRecord(value)) return undefined;
  const id = value[field];
  return typeof id === "string" || typeof id === "number" ? id : undefined;
};

/**
 * Parses a packet and decodes it as one envelope. A packet that parses but is not canonical, or
 * does not match the envelope, throws `Undecodable` with the request `named` reads from what it
 * parsed to; anything that did not parse throws as it always has.
 */
const decodeEnvelope = <A>(
  message: unknown,
  encoding: Encoding | undefined,
  limit: number | undefined,
  named: (value: unknown) => string | number | undefined,
  decode: (value: unknown) => A,
): A => {
  let value: unknown;
  try {
    value = parse(message, encoding, limit);
  } catch (cause) {
    if (cause instanceof BinaryWire.Noncanonical) throw new Undecodable(named(cause.parsed), cause);
    throw cause;
  }
  try {
    return decode(value);
  } catch (cause) {
    throw new Undecodable(named(value), cause);
  }
};

/**
 * Only a whole request, or an answer to one, is failed alone. A part of either, or a part's
 * acknowledgment, is one step of a transfer both ends are still pacing, and one that does not
 * decode is a hostile part like any other: it ends the connection, which is what retires the
 * assembly on both ends. The assembled whole is its own request's failure, where it is decoded.
 */
const requestNamed = (value: unknown) =>
  isRecord(value) && value._tag === "Request" ? idIn(value, "id") : undefined;
const answerNamed = (value: unknown) =>
  isRecord(value) && (value._tag === "Exit" || value._tag === "Chunk")
    ? idIn(value, "requestId")
    : undefined;

export const decodeClient = (
  message: unknown,
  encoding?: Encoding,
  limit?: number,
): FromClientEncoded | RequestPart =>
  decodeEnvelope(message, encoding, limit, requestNamed, decodeClientEnvelope);
export const decodeServer = (
  message: unknown,
  encoding?: Encoding,
  limit?: number,
): FromServerEncoded | PartAck | AnswerPart =>
  // RPC JSON codecs encode undefined cause fields as null. RpcMessage's hole types
  // describe pre-codec values; RpcClient decodes those holes with the method schema.
  decodeEnvelope(message, encoding, limit, answerNamed, decodeServerEnvelope) as
    | FromServerEncoded
    | PartAck
    | AnswerPart;

/**
 * What a relay asks of a packet before forwarding it: that it decodes, or that it names the
 * request it fails. The endpoint fails that one request and keeps the connection, so a relay that
 * refused the packet would end every call on the connection for what the endpoint confines to
 * one. A packet that names nothing throws, and the relay closes as it always has.
 */
export const relayable =
  (decode: (message: unknown) => unknown) =>
  (message: unknown): void => {
    try {
      decode(message);
    } catch (error) {
      if (error instanceof Undecodable && error.requestId !== undefined) return;
      throw error;
    }
  };

export const rpcError = (cause: unknown) =>
  new RpcClientError({
    reason: new RpcClientDefect({
      message: cause instanceof Error ? cause.message : "Transport failed",
      cause,
    }),
  });

/**
 * A synthetic `Exit` failure, in the exact wire shape a real owner's answer would carry: the
 * client's own `fail` typed-fails an in-flight request with it directly, and the owner's `send`
 * (`Runtime.ts`) reaches for the same shape when an `Exit` refuses the envelope after its
 * handler ran. This assumes the operation's own declared `error` schema admits `SewedError` —
 * true of every operation this library declares, but unenforced here: nothing stops a consumer's
 * own `Rpc.make` from omitting `error` entirely (or naming a schema that excludes `SewedError`),
 * and RpcClient then fails *this* synthetic exit's own decode instead of handing it to the
 * caller, so the caller sees `Protocol: <tag>: Expected never` for a loss after send, or the
 * plain rethrown `Closed` at the `connection.send` catch site below for one before send — never
 * this function's own `code`/`reason` (see `docs/transport.md`). `cause`, when given, is the
 * `SewedError` that actually triggered the failure (T7): the request's own reasoned message
 * stays the answer, with the trigger attached rather than dropped, for a caller that reads that
 * far. It travels as its encoded fields, `_tag`, `code`, `message` and `reason`: the caller's
 * decode admits only JSON values in `cause`, and an error instance is not one, so attaching the
 * instance itself failed the whole answer as `Protocol: Expected JSON value`.
 */
export const failExit = (
  requestId: string | number,
  code: "Closed" | "Unknown" | "Protocol" | "Limit",
  message: string,
  reason: SewedError["reason"] & string,
  cause?: SewedError,
): FromServerEncoded => ({
  _tag: "Exit",
  requestId,
  exit: {
    _tag: "Failure",
    cause: [
      {
        _tag: "Fail",
        error: {
          _tag: "SewedError",
          code,
          message,
          reason,
          ...(cause === undefined
            ? {}
            : {
                cause: {
                  _tag: "SewedError",
                  code: cause.code,
                  message: cause.message,
                  ...(cause.reason === undefined ? {} : { reason: cause.reason }),
                },
              }),
        },
      },
    ],
  },
});

/** A request a client has sent, or is sending, and not yet had answered. */

export const pair = (): readonly [Connection, Connection] => {
  type Receiver = { receive: (message: unknown) => void; close: (reason: SewedError) => void };
  const receivers = new Map<number, Receiver>();
  const pending = new Map<number, Wire[]>([
    [0, []],
    [1, []],
  ]);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    const reason = new SewedError({ code: "Closed", message: "Owner connection closed" });
    for (const receiver of receivers.values()) receiver.close(reason);
    receivers.clear();
    pending.clear();
  };
  const endpoint = (side: number): Connection => ({
    send(message) {
      if (closed) throw new SewedError({ code: "Closed", message: "Owner connection closed" });
      const receiver = receivers.get(1 - side);
      if (receiver) receiver.receive(message);
      else {
        const queue = pending.get(1 - side)!;
        if (queue.length >= maxPendingMessages) {
          close();
          throw new SewedError({ code: "Limit", message: "Connection queue is full" });
        }
        queue.push(message);
      }
    },
    subscribe(receive, onClose) {
      if (closed) onClose(new SewedError({ code: "Closed", message: "Owner connection closed" }));
      else {
        receivers.set(side, { receive, close: onClose });
        for (const message of pending.get(side)!) receive(message);
        pending.set(side, []);
      }
      return () => {
        receivers.delete(side);
      };
    },
    close,
  });
  return [endpoint(0), endpoint(1)];
};
