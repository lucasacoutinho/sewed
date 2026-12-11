import { Schema } from "effect";

// Pure-TypeScript canonical MessagePack codec with zero external runtime dependencies.
// Independent records let a relay validate a packet without retaining codec state.
const compareBytes = typeof Buffer === "undefined" ? undefined : Buffer.compare;
const textEncoder = new TextEncoder();
const textDecoderFatal = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const textDecoderLoose = new TextDecoder("utf-8", { fatal: false, ignoreBOM: true });
const hasNodeBuffer = typeof Buffer !== "undefined";
const floatScratch = new ArrayBuffer(8);
const floatBytes = new Uint8Array(floatScratch);
const floatView = new DataView(floatScratch);
const maxDepth = 512;
const directBinaryThreshold = 4096;

const copyBytes = (view: Uint8Array): Uint8Array => {
  if (view.constructor === Uint8Array) return view.slice();
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy;
};

const plainView = (view: Uint8Array): Uint8Array =>
  view.constructor === Uint8Array
    ? view
    : new Uint8Array(view.buffer, view.byteOffset, view.byteLength);

const initialArenaBytes = 16 * 1024;
/** Matches `ordinaryArena = 4 * maxMessageBytes + 4096` so the reusable encoder slab stays bounded. */
const ordinaryArenaBytes = 4 * 256 * 1024 + 4096;
let arena = new Uint8Array(initialArenaBytes);
let arenaView = new DataView(arena.buffer);

const resetArena = (): void => {
  arena = new Uint8Array(initialArenaBytes);
  arenaView = new DataView(arena.buffer);
};

const growArena = (needed: number, written: number): void => {
  let nextSize = arena.byteLength * 2;
  while (nextSize < needed) nextSize *= 2;
  const next = new Uint8Array(nextSize);
  if (written > 0) next.set(arena.subarray(0, written));
  arena = next;
  arenaView = new DataView(next.buffer);
};

const OK_CODE = 0;
const BAIL_CODE = 1;
const LIMIT_CODE = 2;
const DIRECT_CODE = 3;

const utf8LengthFast = (str: string): number => {
  const len = str.length;
  if (hasNodeBuffer && len >= 64) {
    if (!str.isWellFormed()) return -1;
    return Buffer.byteLength(str, "utf8");
  }
  let bytes = 0;
  for (let i = 0; i < len; i++) {
    const c = str.charCodeAt(i);
    if (c < 0x80) {
      bytes += 1;
    } else if (c < 0x800) {
      bytes += 2;
    } else if (c >= 0xd800 && c <= 0xdbff) {
      if (i + 1 >= len) return -1;
      const next = str.charCodeAt(i + 1);
      if (next < 0xdc00 || next > 0xdfff) return -1;
      bytes += 4;
      i++;
    } else if (c >= 0xdc00 && c <= 0xdfff) {
      return -1;
    } else {
      bytes += 3;
    }
  }
  return bytes;
};

/**
 * Computes exact canonical MessagePack byte length without copying any binary payloads.
 * Returns `>= 0` on success, `-1` to bail to slow path, or `-2` if `limit` is exceeded.
 */
const measureFast = (root: unknown, limit?: number): number => {
  let total = 0;

  const measureString = (str: string): number => {
    const len = str.length;
    if (limit !== undefined && total + 1 + len > limit) return LIMIT_CODE;
    const byteLen = utf8LengthFast(str);
    if (byteLen < 0) return BAIL_CODE;
    const hdr = byteLen <= 31 ? 1 : byteLen <= 255 ? 2 : byteLen <= 65535 ? 3 : 5;
    total += hdr + byteLen;
    if (limit !== undefined && total > limit) return LIMIT_CODE;
    return OK_CODE;
  };

  const visit = (value: unknown, depth: number): number => {
    if (value === null) {
      total += 1;
      return limit !== undefined && total > limit ? LIMIT_CODE : OK_CODE;
    }
    const kind = typeof value;
    if (kind === "string") return measureString(value as string);
    if (kind === "number") {
      const n = value as number;
      if (n >>> 0 === n) {
        total += n <= 0x7f ? 1 : n <= 0xff ? 2 : n <= 0xffff ? 3 : 5;
      } else if (n >> 0 === n) {
        total += n >= -32 ? 1 : n >= -128 ? 2 : n >= -32768 ? 3 : 5;
      } else {
        total += 9;
      }
      return limit !== undefined && total > limit ? LIMIT_CODE : OK_CODE;
    }
    if (kind === "boolean") {
      total += 1;
      return limit !== undefined && total > limit ? LIMIT_CODE : OK_CODE;
    }
    if (kind === "undefined") {
      total += 3;
      return limit !== undefined && total > limit ? LIMIT_CODE : OK_CODE;
    }
    if (kind !== "object" || depth > 64) return BAIL_CODE;
    if (Array.isArray(value)) {
      const len = value.length;
      total += len < 16 ? 1 : len < 65536 ? 3 : 5;
      if (limit !== undefined && total + len > limit) return LIMIT_CODE;
      for (let i = 0; i < len; i++) {
        const status = visit(value[i], depth + 1);
        if (status !== OK_CODE) return status;
      }
      return OK_CODE;
    }
    if (value instanceof Uint8Array) {
      const ctor = value.constructor;
      if (ctor !== Uint8Array && (!hasNodeBuffer || ctor !== Buffer)) return BAIL_CODE;
      const len = value.byteLength;
      total += (len <= 0xff ? 2 : len <= 0xffff ? 3 : 5) + len;
      return limit !== undefined && total > limit ? LIMIT_CODE : OK_CODE;
    }
    if (
      (value as { readonly constructor?: unknown }).constructor !== Object ||
      Object.getPrototypeOf(value) !== Object.prototype
    ) {
      return BAIL_CODE;
    }
    total += 3;
    if (limit !== undefined && total > limit) return LIMIT_CODE;
    let count = 0;
    const record = value as Record<string, unknown>;
    for (const key in record) {
      if (!Object.hasOwn(record, key)) continue;
      count++;
      if (count > 0xffff) return BAIL_CODE;
      let status = measureString(key);
      if (status !== OK_CODE) return status;
      status = visit(record[key], depth + 1);
      if (status !== OK_CODE) return status;
    }
    return OK_CODE;
  };

  const status = visit(root, 0);
  if (status === OK_CODE) return total;
  return status === LIMIT_CODE ? -2 : -1;
};

/**
 * Packs a `measureFast`-validated value directly into a pre-sized output buffer at `startOffset`
 * so large binary payloads are copied exactly once with zero arena resizing.
 */
const packDirectInto = (root: unknown, out: Uint8Array, startOffset: number): void => {
  let pos = startOffset;
  let outView: DataView | undefined;

  const writeString = (str: string): void => {
    const len = str.length;
    if (len <= 31) {
      const start = pos;
      let p = start + 1;
      let ascii = true;
      for (let i = 0; i < len; i++) {
        const c = str.charCodeAt(i);
        if (c >= 0x80) {
          ascii = false;
          break;
        }
        out[p++] = c;
      }
      if (ascii) {
        out[start] = 0xa0 | len;
        pos = p;
        return;
      }
    }
    const byteLen = utf8LengthFast(str);
    const hdr = byteLen <= 31 ? 1 : byteLen <= 255 ? 2 : byteLen <= 65535 ? 3 : 5;
    if (hdr === 1) {
      out[pos] = 0xa0 | byteLen;
    } else if (hdr === 2) {
      out[pos] = 0xd9;
      out[pos + 1] = byteLen;
    } else if (hdr === 3) {
      out[pos] = 0xda;
      out[pos + 1] = byteLen >>> 8;
      out[pos + 2] = byteLen & 0xff;
    } else {
      out[pos] = 0xdb;
      out[pos + 1] = byteLen >>> 24;
      out[pos + 2] = (byteLen >>> 16) & 0xff;
      out[pos + 3] = (byteLen >>> 8) & 0xff;
      out[pos + 4] = byteLen & 0xff;
    }
    textEncoder.encodeInto(str, out.subarray(pos + hdr, pos + hdr + byteLen));
    pos += hdr + byteLen;
  };

  const write = (value: unknown): void => {
    if (value === null) {
      out[pos++] = 0xc0;
      return;
    }
    const kind = typeof value;
    if (kind === "string") {
      writeString(value as string);
      return;
    }
    if (kind === "number") {
      const n = value as number;
      if (n >>> 0 === n) {
        if (n <= 0x7f) {
          out[pos++] = n;
        } else if (n <= 0xff) {
          out[pos++] = 0xcc;
          out[pos++] = n;
        } else if (n <= 0xffff) {
          out[pos++] = 0xcd;
          out[pos++] = n >>> 8;
          out[pos++] = n & 0xff;
        } else {
          out[pos++] = 0xce;
          out[pos++] = n >>> 24;
          out[pos++] = (n >>> 16) & 0xff;
          out[pos++] = (n >>> 8) & 0xff;
          out[pos++] = n & 0xff;
        }
      } else if (n >> 0 === n) {
        if (n >= -32) {
          out[pos++] = n & 0xff;
        } else if (n >= -128) {
          out[pos++] = 0xd0;
          out[pos++] = n & 0xff;
        } else if (n >= -32768) {
          out[pos++] = 0xd1;
          out[pos++] = (n >>> 8) & 0xff;
          out[pos++] = n & 0xff;
        } else {
          out[pos++] = 0xd2;
          out[pos++] = (n >>> 24) & 0xff;
          out[pos++] = (n >>> 16) & 0xff;
          out[pos++] = (n >>> 8) & 0xff;
          out[pos++] = n & 0xff;
        }
      } else {
        out[pos++] = 0xcb;
        outView ??= new DataView(out.buffer, out.byteOffset, out.byteLength);
        outView.setFloat64(pos, n, false);
        pos += 8;
      }
      return;
    }
    if (kind === "boolean") {
      out[pos++] = value ? 0xc3 : 0xc2;
      return;
    }
    if (kind === "undefined") {
      out[pos++] = 0xd4;
      out[pos++] = 0x00;
      out[pos++] = 0x00;
      return;
    }
    if (Array.isArray(value)) {
      const len = value.length;
      if (len < 16) {
        out[pos++] = 0x90 | len;
      } else if (len < 65536) {
        out[pos++] = 0xdc;
        out[pos++] = len >>> 8;
        out[pos++] = len & 0xff;
      } else {
        out[pos++] = 0xdd;
        out[pos++] = len >>> 24;
        out[pos++] = (len >>> 16) & 0xff;
        out[pos++] = (len >>> 8) & 0xff;
        out[pos++] = len & 0xff;
      }
      for (let i = 0; i < len; i++) write(value[i]);
      return;
    }
    if (value instanceof Uint8Array) {
      const len = value.byteLength;
      if (len <= 0xff) {
        out[pos++] = 0xc4;
        out[pos++] = len;
      } else if (len <= 0xffff) {
        out[pos++] = 0xc5;
        out[pos++] = len >>> 8;
        out[pos++] = len & 0xff;
      } else {
        out[pos++] = 0xc6;
        out[pos++] = len >>> 24;
        out[pos++] = (len >>> 16) & 0xff;
        out[pos++] = (len >>> 8) & 0xff;
        out[pos++] = len & 0xff;
      }
      out.set(value, pos);
      pos += len;
      return;
    }
    const hdrPos = pos;
    pos += 3;
    let count = 0;
    const record = value as Record<string, unknown>;
    for (const key in record) {
      if (!Object.hasOwn(record, key)) continue;
      count++;
      writeString(key);
      write(record[key]);
    }
    out[hdrPos] = 0xde;
    out[hdrPos + 1] = count >>> 8;
    out[hdrPos + 2] = count & 0xff;
  };

  write(root);
};

const packIntoArena = (
  root: unknown,
  limit?: number,
  startOffset = 0,
  allowDirect = true,
): number => {
  let pos = startOffset;
  const maxPos = limit === undefined ? undefined : startOffset + limit;

  const ensure = (extra: number): void => {
    const needed = pos + extra;
    if (needed > arena.byteLength) growArena(needed, pos);
  };

  const writeString = (str: string): number => {
    const len = str.length;
    if (maxPos !== undefined && pos + 1 + len > maxPos) return LIMIT_CODE;
    if (len <= 31) {
      ensure(1 + len);
      const start = pos;
      let p = start + 1;
      let ascii = true;
      for (let i = 0; i < len; i++) {
        const c = str.charCodeAt(i);
        if (c >= 0x80) {
          ascii = false;
          break;
        }
        arena[p++] = c;
      }
      if (ascii) {
        arena[start] = 0xa0 | len;
        pos = p;
        return OK_CODE;
      }
    }
    if (len <= 64) {
      ensure(2 + len * 3);
      const start = pos;
      const hdrSlot = len <= 10 ? 1 : 2;
      let p = start + hdrSlot;
      for (let i = 0; i < len; i++) {
        const c = str.charCodeAt(i);
        if (c < 0x80) {
          arena[p++] = c;
        } else if (c < 0x800) {
          arena[p++] = 0xc0 | (c >> 6);
          arena[p++] = 0x80 | (c & 0x3f);
        } else if (c >= 0xd800 && c <= 0xdbff) {
          if (i + 1 >= len) return BAIL_CODE;
          const next = str.charCodeAt(i + 1);
          if (next < 0xdc00 || next > 0xdfff) return BAIL_CODE;
          const cp = 0x10000 + ((c - 0xd800) << 10) + (next - 0xdc00);
          arena[p++] = 0xf0 | (cp >> 18);
          arena[p++] = 0x80 | ((cp >> 12) & 0x3f);
          arena[p++] = 0x80 | ((cp >> 6) & 0x3f);
          arena[p++] = 0x80 | (cp & 0x3f);
          i++;
        } else if (c >= 0xdc00 && c <= 0xdfff) {
          return BAIL_CODE;
        } else {
          arena[p++] = 0xe0 | (c >> 12);
          arena[p++] = 0x80 | ((c >> 6) & 0x3f);
          arena[p++] = 0x80 | (c & 0x3f);
        }
      }
      const written = p - (start + hdrSlot);
      const hdr = written <= 31 ? 1 : 2;
      if (maxPos !== undefined && start + hdr + written > maxPos) return LIMIT_CODE;
      if (hdr !== hdrSlot) arena.copyWithin(start + hdr, start + hdrSlot, p);
      if (hdr === 1) {
        arena[start] = 0xa0 | written;
      } else {
        arena[start] = 0xd9;
        arena[start + 1] = written;
      }
      pos = start + hdr + written;
      return OK_CODE;
    }
    if (!str.isWellFormed()) return BAIL_CODE;
    const maxHdr = len <= 10 ? 1 : len <= 85 ? 2 : len <= 21845 ? 3 : 5;
    ensure(maxHdr + len * 3);
    const { written } = textEncoder.encodeInto(str, arena.subarray(pos + maxHdr));
    const hdr = written <= 31 ? 1 : written <= 255 ? 2 : written <= 65535 ? 3 : 5;
    if (maxPos !== undefined && pos + hdr + written > maxPos) return LIMIT_CODE;
    if (hdr !== maxHdr) arena.copyWithin(pos + hdr, pos + maxHdr, pos + maxHdr + written);
    if (hdr === 1) {
      arena[pos] = 0xa0 | written;
    } else if (hdr === 2) {
      arena[pos] = 0xd9;
      arena[pos + 1] = written;
    } else if (hdr === 3) {
      arena[pos] = 0xda;
      arena[pos + 1] = written >>> 8;
      arena[pos + 2] = written & 0xff;
    } else {
      arena[pos] = 0xdb;
      arena[pos + 1] = written >>> 24;
      arena[pos + 2] = (written >>> 16) & 0xff;
      arena[pos + 3] = (written >>> 8) & 0xff;
      arena[pos + 4] = written & 0xff;
    }
    pos += hdr + written;
    return OK_CODE;
  };

  const write = (value: unknown, depth: number): number => {
    if (value === null) {
      if (maxPos !== undefined && pos + 1 > maxPos) return LIMIT_CODE;
      ensure(1);
      arena[pos++] = 0xc0;
      return OK_CODE;
    }
    const kind = typeof value;
    if (kind === "string") return writeString(value as string);
    if (kind === "number") {
      const n = value as number;
      if (n >>> 0 === n) {
        if (n <= 0x7f) {
          if (maxPos !== undefined && pos + 1 > maxPos) return LIMIT_CODE;
          ensure(1);
          arena[pos++] = n;
        } else if (n <= 0xff) {
          if (maxPos !== undefined && pos + 2 > maxPos) return LIMIT_CODE;
          ensure(2);
          arena[pos++] = 0xcc;
          arena[pos++] = n;
        } else if (n <= 0xffff) {
          if (maxPos !== undefined && pos + 3 > maxPos) return LIMIT_CODE;
          ensure(3);
          arena[pos++] = 0xcd;
          arena[pos++] = n >>> 8;
          arena[pos++] = n & 0xff;
        } else {
          if (maxPos !== undefined && pos + 5 > maxPos) return LIMIT_CODE;
          ensure(5);
          arena[pos++] = 0xce;
          arena[pos++] = n >>> 24;
          arena[pos++] = (n >>> 16) & 0xff;
          arena[pos++] = (n >>> 8) & 0xff;
          arena[pos++] = n & 0xff;
        }
      } else if (n >> 0 === n) {
        if (n >= -32) {
          if (maxPos !== undefined && pos + 1 > maxPos) return LIMIT_CODE;
          ensure(1);
          arena[pos++] = n & 0xff;
        } else if (n >= -128) {
          if (maxPos !== undefined && pos + 2 > maxPos) return LIMIT_CODE;
          ensure(2);
          arena[pos++] = 0xd0;
          arena[pos++] = n & 0xff;
        } else if (n >= -32768) {
          if (maxPos !== undefined && pos + 3 > maxPos) return LIMIT_CODE;
          ensure(3);
          arena[pos++] = 0xd1;
          arena[pos++] = (n >>> 8) & 0xff;
          arena[pos++] = n & 0xff;
        } else {
          if (maxPos !== undefined && pos + 5 > maxPos) return LIMIT_CODE;
          ensure(5);
          arena[pos++] = 0xd2;
          arena[pos++] = (n >>> 24) & 0xff;
          arena[pos++] = (n >>> 16) & 0xff;
          arena[pos++] = (n >>> 8) & 0xff;
          arena[pos++] = n & 0xff;
        }
      } else {
        if (maxPos !== undefined && pos + 9 > maxPos) return LIMIT_CODE;
        ensure(9);
        arena[pos++] = 0xcb;
        arenaView.setFloat64(pos, n, false);
        pos += 8;
      }
      return OK_CODE;
    }
    if (kind === "boolean") {
      if (maxPos !== undefined && pos + 1 > maxPos) return LIMIT_CODE;
      ensure(1);
      arena[pos++] = value ? 0xc3 : 0xc2;
      return OK_CODE;
    }
    if (kind === "undefined") {
      if (maxPos !== undefined && pos + 3 > maxPos) return LIMIT_CODE;
      ensure(3);
      arena[pos++] = 0xd4;
      arena[pos++] = 0x00;
      arena[pos++] = 0x00;
      return OK_CODE;
    }
    if (kind !== "object" || depth > 64) return BAIL_CODE;
    if (Array.isArray(value)) {
      const len = value.length;
      const hdr = len < 16 ? 1 : len < 65536 ? 3 : 5;
      if (maxPos !== undefined && pos + hdr + len > maxPos) return LIMIT_CODE;
      ensure(hdr);
      if (hdr === 1) {
        arena[pos++] = 0x90 | len;
      } else if (hdr === 3) {
        arena[pos++] = 0xdc;
        arena[pos++] = len >>> 8;
        arena[pos++] = len & 0xff;
      } else {
        arena[pos++] = 0xdd;
        arena[pos++] = len >>> 24;
        arena[pos++] = (len >>> 16) & 0xff;
        arena[pos++] = (len >>> 8) & 0xff;
        arena[pos++] = len & 0xff;
      }
      for (let i = 0; i < len; i++) {
        const status = write(value[i], depth + 1);
        if (status !== OK_CODE) return status;
      }
      return OK_CODE;
    }
    if (value instanceof Uint8Array) {
      const ctor = value.constructor;
      if (ctor !== Uint8Array && (!hasNodeBuffer || ctor !== Buffer)) return BAIL_CODE;
      const len = value.byteLength;
      if (allowDirect && len >= directBinaryThreshold) return DIRECT_CODE;
      const hdr = len <= 0xff ? 2 : len <= 0xffff ? 3 : 5;
      if (maxPos !== undefined && pos + hdr + len > maxPos) return LIMIT_CODE;
      ensure(hdr + len);
      if (hdr === 2) {
        arena[pos++] = 0xc4;
        arena[pos++] = len;
      } else if (hdr === 3) {
        arena[pos++] = 0xc5;
        arena[pos++] = len >>> 8;
        arena[pos++] = len & 0xff;
      } else {
        arena[pos++] = 0xc6;
        arena[pos++] = len >>> 24;
        arena[pos++] = (len >>> 16) & 0xff;
        arena[pos++] = (len >>> 8) & 0xff;
        arena[pos++] = len & 0xff;
      }
      arena.set(value, pos);
      pos += len;
      return OK_CODE;
    }
    if (
      (value as { readonly constructor?: unknown }).constructor !== Object ||
      Object.getPrototypeOf(value) !== Object.prototype
    ) {
      return BAIL_CODE;
    }
    if (maxPos !== undefined && pos + 3 > maxPos) return LIMIT_CODE;
    ensure(3);
    const hdrPos = pos;
    pos += 3;
    let count = 0;
    const record = value as Record<string, unknown>;
    for (const key in record) {
      if (!Object.hasOwn(record, key)) continue;
      count++;
      if (count > 0xffff) return BAIL_CODE;
      let status = writeString(key);
      if (status !== OK_CODE) return status;
      status = write(record[key], depth + 1);
      if (status !== OK_CODE) return status;
    }
    arena[hdrPos] = 0xde;
    arena[hdrPos + 1] = count >>> 8;
    arena[hdrPos + 2] = count & 0xff;
    return OK_CODE;
  };

  const status = write(root, 0);
  if (status === OK_CODE) return pos - startOffset;
  if (status === DIRECT_CODE) return -3;
  return status === LIMIT_CODE ? -2 : -1;
};
/**
 * A packet that parsed as one MessagePack value but is not the one encoding of any value this
 * wire accepts. `parsed` is what the ordinary decode made of it: a peer's word, not a value to
 * use, kept so a transport can read which request the packet names and fail that request alone.
 */
export class Noncanonical extends TypeError {
  readonly parsed: unknown;
  constructor(parsed: unknown, options?: ErrorOptions) {
    super("Noncanonical or incomplete binary RPC packet", options);
    this.parsed = parsed;
  }
}

export const codecFor = Schema.toCodecJson;

/** Extension type code carrying ill-formed UTF-16 strings (lone surrogates) as little-endian units. */
export const utf16Type = 0x75;

/** Code units per `String.fromCharCode` call: well under any engine's argument limit. */
const unitsPerCall = 8192;

const unpackUnits = (bytes: Uint8Array): string => {
  if (bytes.byteLength % 2 !== 0) throw new TypeError("A UTF-16 string has an odd byte length");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let value = "";
  for (let offset = 0; offset < bytes.byteLength; offset += unitsPerCall * 2) {
    const end = Math.min(bytes.byteLength, offset + unitsPerCall * 2);
    const units: number[] = [];
    for (let at = offset; at < end; at += 2) units.push(view.getUint16(at, true));
    value += String.fromCharCode(...units);
  }
  return value;
};

const isPlainObject = (value: object): value is Record<string, unknown> => {
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

/**
 * Full canonical MessagePack encoder handling every slow-path case the fast encoder bails on:
 * lone-surrogate UTF-16 extensions, `Map` instances, `Object.create(null)` or shadowed
 * `constructor`, objects with >65535 keys, deep nesting up to `maxDepth`, and custom `toJSON`.
 */
const packSlowIntoArena = (root: unknown, limit?: number, startOffset = 0): number => {
  let pos = startOffset;
  const maxPos = limit === undefined ? undefined : startOffset + limit;

  const ensure = (extra: number): void => {
    const needed = pos + extra;
    if (needed > arena.byteLength) growArena(needed, pos);
  };

  const writeUtf16Ext = (str: string): number => {
    const byteLen = str.length * 2;
    const hdr =
      byteLen === 2 || byteLen === 4 || byteLen === 8 || byteLen === 16
        ? 2
        : byteLen <= 0xff
          ? 3
          : byteLen <= 0xffff
            ? 4
            : 6;
    if (maxPos !== undefined && pos + hdr + byteLen > maxPos) return LIMIT_CODE;
    ensure(hdr + byteLen);
    if (byteLen === 2) {
      arena[pos++] = 0xd5;
      arena[pos++] = utf16Type;
    } else if (byteLen === 4) {
      arena[pos++] = 0xd6;
      arena[pos++] = utf16Type;
    } else if (byteLen === 8) {
      arena[pos++] = 0xd7;
      arena[pos++] = utf16Type;
    } else if (byteLen === 16) {
      arena[pos++] = 0xd8;
      arena[pos++] = utf16Type;
    } else if (byteLen <= 0xff) {
      arena[pos++] = 0xc7;
      arena[pos++] = byteLen;
      arena[pos++] = utf16Type;
    } else if (byteLen <= 0xffff) {
      arena[pos++] = 0xc8;
      arena[pos++] = byteLen >>> 8;
      arena[pos++] = byteLen & 0xff;
      arena[pos++] = utf16Type;
    } else {
      arena[pos++] = 0xc9;
      arena[pos++] = byteLen >>> 24;
      arena[pos++] = (byteLen >>> 16) & 0xff;
      arena[pos++] = (byteLen >>> 8) & 0xff;
      arena[pos++] = byteLen & 0xff;
      arena[pos++] = utf16Type;
    }
    for (let i = 0; i < str.length; i++) {
      const unit = str.charCodeAt(i);
      arena[pos++] = unit & 0xff;
      arena[pos++] = unit >>> 8;
    }
    return OK_CODE;
  };

  const writeString = (str: string): number => {
    if (!str.isWellFormed()) return writeUtf16Ext(str);
    const len = str.length;
    if (maxPos !== undefined && pos + 1 + len > maxPos) return LIMIT_CODE;
    const maxHdr = len <= 10 ? 1 : len <= 85 ? 2 : len <= 21845 ? 3 : 5;
    ensure(maxHdr + len * 3);
    const { written } = textEncoder.encodeInto(str, arena.subarray(pos + maxHdr));
    const hdr = written <= 31 ? 1 : written <= 255 ? 2 : written <= 65535 ? 3 : 5;
    if (maxPos !== undefined && pos + hdr + written > maxPos) return LIMIT_CODE;
    if (hdr !== maxHdr) arena.copyWithin(pos + hdr, pos + maxHdr, pos + maxHdr + written);
    if (hdr === 1) {
      arena[pos] = 0xa0 | written;
    } else if (hdr === 2) {
      arena[pos] = 0xd9;
      arena[pos + 1] = written;
    } else if (hdr === 3) {
      arena[pos] = 0xda;
      arena[pos + 1] = written >>> 8;
      arena[pos + 2] = written & 0xff;
    } else {
      arena[pos] = 0xdb;
      arena[pos + 1] = written >>> 24;
      arena[pos + 2] = (written >>> 16) & 0xff;
      arena[pos + 3] = (written >>> 8) & 0xff;
      arena[pos + 4] = written & 0xff;
    }
    pos += hdr + written;
    return OK_CODE;
  };

  const writeRecord = (record: Record<string, unknown>, depth: number): number => {
    const keys = Object.keys(record);
    const count = keys.length;
    const hdr = count <= 0xffff ? 3 : 5;
    if (maxPos !== undefined && pos + hdr > maxPos) return LIMIT_CODE;
    ensure(hdr);
    if (hdr === 3) {
      arena[pos++] = 0xde;
      arena[pos++] = count >>> 8;
      arena[pos++] = count & 0xff;
    } else {
      arena[pos++] = 0xdf;
      arena[pos++] = count >>> 24;
      arena[pos++] = (count >>> 16) & 0xff;
      arena[pos++] = (count >>> 8) & 0xff;
      arena[pos++] = count & 0xff;
    }
    for (let i = 0; i < count; i++) {
      const key = keys[i]!;
      let status = writeString(key);
      if (status !== OK_CODE) return status;
      status = write(record[key], depth + 1);
      if (status !== OK_CODE) return status;
    }
    return OK_CODE;
  };

  const write = (value: unknown, depth: number): number => {
    if (depth > maxDepth) throw new RangeError("Maximum binary RPC nesting depth exceeded");
    if (value === null) {
      if (maxPos !== undefined && pos + 1 > maxPos) return LIMIT_CODE;
      ensure(1);
      arena[pos++] = 0xc0;
      return OK_CODE;
    }
    const kind = typeof value;
    if (kind === "string") return writeString(value as string);
    if (kind === "number") {
      const n = value as number;
      if (n >>> 0 === n) {
        if (n <= 0x7f) {
          if (maxPos !== undefined && pos + 1 > maxPos) return LIMIT_CODE;
          ensure(1);
          arena[pos++] = n;
        } else if (n <= 0xff) {
          if (maxPos !== undefined && pos + 2 > maxPos) return LIMIT_CODE;
          ensure(2);
          arena[pos++] = 0xcc;
          arena[pos++] = n;
        } else if (n <= 0xffff) {
          if (maxPos !== undefined && pos + 3 > maxPos) return LIMIT_CODE;
          ensure(3);
          arena[pos++] = 0xcd;
          arena[pos++] = n >>> 8;
          arena[pos++] = n & 0xff;
        } else {
          if (maxPos !== undefined && pos + 5 > maxPos) return LIMIT_CODE;
          ensure(5);
          arena[pos++] = 0xce;
          arena[pos++] = n >>> 24;
          arena[pos++] = (n >>> 16) & 0xff;
          arena[pos++] = (n >>> 8) & 0xff;
          arena[pos++] = n & 0xff;
        }
      } else if (n >> 0 === n) {
        if (n >= -32) {
          if (maxPos !== undefined && pos + 1 > maxPos) return LIMIT_CODE;
          ensure(1);
          arena[pos++] = n & 0xff;
        } else if (n >= -128) {
          if (maxPos !== undefined && pos + 2 > maxPos) return LIMIT_CODE;
          ensure(2);
          arena[pos++] = 0xd0;
          arena[pos++] = n & 0xff;
        } else if (n >= -32768) {
          if (maxPos !== undefined && pos + 3 > maxPos) return LIMIT_CODE;
          ensure(3);
          arena[pos++] = 0xd1;
          arena[pos++] = (n >>> 8) & 0xff;
          arena[pos++] = n & 0xff;
        } else {
          if (maxPos !== undefined && pos + 5 > maxPos) return LIMIT_CODE;
          ensure(5);
          arena[pos++] = 0xd2;
          arena[pos++] = (n >>> 24) & 0xff;
          arena[pos++] = (n >>> 16) & 0xff;
          arena[pos++] = (n >>> 8) & 0xff;
          arena[pos++] = n & 0xff;
        }
      } else {
        if (maxPos !== undefined && pos + 9 > maxPos) return LIMIT_CODE;
        ensure(9);
        arena[pos++] = 0xcb;
        arenaView.setFloat64(pos, n, false);
        pos += 8;
      }
      return OK_CODE;
    }
    if (kind === "boolean") {
      if (maxPos !== undefined && pos + 1 > maxPos) return LIMIT_CODE;
      ensure(1);
      arena[pos++] = value ? 0xc3 : 0xc2;
      return OK_CODE;
    }
    if (kind === "undefined") {
      if (maxPos !== undefined && pos + 3 > maxPos) return LIMIT_CODE;
      ensure(3);
      arena[pos++] = 0xd4;
      arena[pos++] = 0x00;
      arena[pos++] = 0x00;
      return OK_CODE;
    }
    if (kind !== "object") {
      throw new TypeError(`Unsupported binary RPC value type: ${kind}`);
    }
    if (value instanceof UnknownExt) {
      throw new TypeError("Unsupported MessagePack extension");
    }
    if (Array.isArray(value)) {
      const len = value.length;
      const hdr = len < 16 ? 1 : len < 65536 ? 3 : 5;
      if (maxPos !== undefined && pos + hdr + len > maxPos) return LIMIT_CODE;
      ensure(hdr);
      if (hdr === 1) {
        arena[pos++] = 0x90 | len;
      } else if (hdr === 3) {
        arena[pos++] = 0xdc;
        arena[pos++] = len >>> 8;
        arena[pos++] = len & 0xff;
      } else {
        arena[pos++] = 0xdd;
        arena[pos++] = len >>> 24;
        arena[pos++] = (len >>> 16) & 0xff;
        arena[pos++] = (len >>> 8) & 0xff;
        arena[pos++] = len & 0xff;
      }
      for (let i = 0; i < len; i++) {
        const status = write(value[i], depth + 1);
        if (status !== OK_CODE) return status;
      }
      return OK_CODE;
    }
    if (value instanceof Uint8Array) {
      const len = value.byteLength;
      const hdr = len <= 0xff ? 2 : len <= 0xffff ? 3 : 5;
      if (maxPos !== undefined && pos + hdr + len > maxPos) return LIMIT_CODE;
      ensure(hdr + len);
      if (hdr === 2) {
        arena[pos++] = 0xc4;
        arena[pos++] = len;
      } else if (hdr === 3) {
        arena[pos++] = 0xc5;
        arena[pos++] = len >>> 8;
        arena[pos++] = len & 0xff;
      } else {
        arena[pos++] = 0xc6;
        arena[pos++] = len >>> 24;
        arena[pos++] = (len >>> 16) & 0xff;
        arena[pos++] = (len >>> 8) & 0xff;
        arena[pos++] = len & 0xff;
      }
      arena.set(value, pos);
      pos += len;
      return OK_CODE;
    }
    if (value instanceof Map) {
      const count = value.size;
      const hdr = count < 16 ? 1 : count < 65536 ? 3 : 5;
      if (maxPos !== undefined && pos + hdr > maxPos) return LIMIT_CODE;
      ensure(hdr);
      if (hdr === 1) {
        arena[pos++] = 0x80 | count;
      } else if (hdr === 3) {
        arena[pos++] = 0xde;
        arena[pos++] = count >>> 8;
        arena[pos++] = count & 0xff;
      } else {
        arena[pos++] = 0xdf;
        arena[pos++] = count >>> 24;
        arena[pos++] = (count >>> 16) & 0xff;
        arena[pos++] = (count >>> 8) & 0xff;
        arena[pos++] = count & 0xff;
      }
      for (const [k, entry] of value) {
        let status = write(k, depth + 1);
        if (status !== OK_CODE) return status;
        status = write(entry, depth + 1);
        if (status !== OK_CODE) return status;
      }
      return OK_CODE;
    }
    const obj = value as object;
    if (isPlainObject(obj)) return writeRecord(obj, depth);
    const maybeToJson = (obj as { readonly toJSON?: unknown }).toJSON;
    if (typeof maybeToJson === "function") {
      return write((maybeToJson as () => unknown).call(obj), depth + 1);
    }
    return writeRecord(obj as Record<string, unknown>, depth);
  };

  const status = write(root, 0);
  if (status === OK_CODE) return pos - startOffset;
  return -2;
};

/**
 * The encoded size past which a message leaves the packer's shared arena instead of being copied
 * out of it, so a large message never pins an oversized reusable arena.
 */
export const largeBytes = 1024 * 1024;

const finishArenaCopy = (written: number, headroom: number): Uint8Array => {
  const total = headroom + written;
  if (written > largeBytes) {
    if (headroom > 0) arena.fill(0, 0, headroom);
    const owned = arena.subarray(headroom, total);
    resetArena();
    return owned;
  }
  const copy = arena.slice(0, total);
  if (headroom > 0) copy.fill(0, 0, headroom);
  if (arena.byteLength > ordinaryArenaBytes) resetArena();
  return headroom === 0 ? copy : copy.subarray(headroom);
};

const encodeDirectOrArena = (
  message: unknown,
  limit: number | undefined,
  headroom: number,
): Uint8Array | undefined => {
  try {
    const fast = packIntoArena(message, limit, headroom, true);
    if (fast >= 0) return finishArenaCopy(fast, headroom);
    if (fast === -2) {
      if (arena.byteLength > ordinaryArenaBytes) resetArena();
      return undefined;
    }
    if (fast === -3) {
      const total = measureFast(message, limit);
      if (total >= 0) {
        if (arena.byteLength > ordinaryArenaBytes) resetArena();
        const out = new Uint8Array(headroom + total);
        packDirectInto(message, out, headroom);
        return headroom === 0 ? out : out.subarray(headroom);
      }
      if (total === -2) {
        if (arena.byteLength > ordinaryArenaBytes) resetArena();
        return undefined;
      }
    }
    const slow = packSlowIntoArena(message, limit, headroom);
    if (slow >= 0) return finishArenaCopy(slow, headroom);
    if (arena.byteLength > ordinaryArenaBytes) resetArena();
    return undefined;
  } catch (cause) {
    if (arena.byteLength > ordinaryArenaBytes) resetArena();
    throw cause;
  }
};

export const encodeBinary = (message: unknown, headroom = 0): Uint8Array =>
  encodeDirectOrArena(message, undefined, headroom)!;

/**
 * Encodes `message` if its canonical packet fits within `limit` bytes, or returns `undefined`
 * early when the encoded size exceeds `limit` without copying an oversized packet.
 * When `headroom > 0`, reserves that many leading bytes in the backing `ArrayBuffer` before the
 * returned view so framed transports (such as Electrobun's WebSocket bridge) can prepend headers
 * in place without copying the encoded payload.
 */
export const encodeBinaryIfFits = (
  message: unknown,
  limit: number,
  headroom = 0,
): Uint8Array | undefined => encodeDirectOrArena(message, limit, headroom);

export const sizeOfBinary = (message: unknown): number => {
  try {
    const fast = packIntoArena(message, undefined, 0, true);
    if (fast >= 0) {
      if (arena.byteLength > ordinaryArenaBytes) resetArena();
      return fast;
    }
    if (fast === -3) {
      const measured = measureFast(message);
      if (measured >= 0) {
        if (arena.byteLength > ordinaryArenaBytes) resetArena();
        return measured;
      }
    }
    const slow = packSlowIntoArena(message);
    if (arena.byteLength > ordinaryArenaBytes) resetArena();
    return slow;
  } catch (cause) {
    if (arena.byteLength > ordinaryArenaBytes) resetArena();
    throw cause;
  }
};

/** MessagePack fixarray, array16 and array32 length prefixes. */
export const arrayHeaderBytes = (length: number): number =>
  length < 16 ? 1 : length < 65536 ? 3 : 5;

/** Writes a canonical MessagePack array length header into `target` at `offset`. */
export const writeArrayHeader = (target: Uint8Array, offset: number, length: number): number => {
  if (length < 16) {
    target[offset] = 0x90 | length;
    return offset + 1;
  }
  if (length < 65536) {
    target[offset] = 0xdc;
    target[offset + 1] = length >>> 8;
    target[offset + 2] = length & 0xff;
    return offset + 3;
  }
  target[offset] = 0xdd;
  target[offset + 1] = length >>> 24;
  target[offset + 2] = (length >>> 16) & 0xff;
  target[offset + 3] = (length >>> 8) & 0xff;
  target[offset + 4] = length & 0xff;
  return offset + 5;
};

/** The byte length of the packer's shared arena, for a test that checks it stays ordinary. */
export const arenaBytes = (): number => arena.buffer.byteLength;

class UnknownExt {
  readonly type: number;
  readonly payload: Uint8Array;
  constructor(type: number, payload: Uint8Array) {
    this.type = type;
    this.payload = payload;
  }
}

const bytesEqual = (left: Uint8Array, right: Uint8Array): boolean => {
  if (left.length !== right.length) return false;
  if (compareBytes !== undefined) return compareBytes(left, right) === 0;
  const leftWords = new DataView(left.buffer, left.byteOffset, left.byteLength);
  const rightWords = new DataView(right.buffer, right.byteOffset, right.byteLength);
  const wordEnd = left.length - (left.length % 4);
  for (let index = 0; index < wordEnd; index += 4) {
    if (leftWords.getUint32(index, true) !== rightWords.getUint32(index, true)) return false;
  }
  for (let index = wordEnd; index < left.length; index++) {
    if (left[index] !== right[index]) return false;
  }
  return true;
};

/** Whether `message` encodes to exactly `bytes`: the packet is the one encoding of its value. */
const encodesTo = (message: unknown, bytes: Uint8Array): boolean => {
  // Compared in place and dropped: the check needs no copy of its own.
  let written: number;
  try {
    const fast = packIntoArena(message, undefined, 0, false);
    written = fast !== -1 ? fast : packSlowIntoArena(message);
  } catch {
    if (arena.byteLength > ordinaryArenaBytes) resetArena();
    return false;
  }
  const equal = written >= 0 && bytesEqual(arena.subarray(0, written), bytes);
  if (arena.byteLength > ordinaryArenaBytes) resetArena();
  return equal;
};

const BAIL = Symbol("BinaryWire.Bail");

/**
 * Parses an ECMAScript canonical array index (`0 .. 2^32 - 2`) or returns `-1`.
 * Used to verify `map16` wire key order matches `Object.keys` in a single pass.
 */
const parseArrayIndex = (key: string): number => {
  const len = key.length;
  if (len === 0 || len > 10) return -1;
  const c0 = key.charCodeAt(0);
  if (len === 1) return c0 >= 0x30 && c0 <= 0x39 ? c0 - 0x30 : -1;
  if (c0 < 0x31 || c0 > 0x39) return -1;
  let value = c0 - 0x30;
  for (let i = 1; i < len; i++) {
    const c = key.charCodeAt(i);
    if (c < 0x30 || c > 0x39) return -1;
    value = value * 10 + (c - 0x30);
  }
  return value <= 0xfffffffe ? value : -1;
};

const decodeUtf8Fatal = (bytes: Uint8Array, offset: number, len: number): string | typeof BAIL => {
  try {
    return textDecoderFatal.decode(bytes.subarray(offset, offset + len));
  } catch {
    return BAIL;
  }
};

const decodeShortString = (
  bytes: Uint8Array,
  offset: number,
  len: number,
): string | typeof BAIL => {
  switch (len) {
    case 0:
      return "";
    case 1: {
      const b0 = bytes[offset]!;
      return b0 < 0x80 ? String.fromCharCode(b0) : decodeUtf8Fatal(bytes, offset, len);
    }
    case 2: {
      const b0 = bytes[offset]!;
      const b1 = bytes[offset + 1]!;
      return (b0 | b1) < 0x80 ? String.fromCharCode(b0, b1) : decodeUtf8Fatal(bytes, offset, len);
    }
    case 3: {
      const b0 = bytes[offset]!;
      const b1 = bytes[offset + 1]!;
      const b2 = bytes[offset + 2]!;
      return (b0 | b1 | b2) < 0x80
        ? String.fromCharCode(b0, b1, b2)
        : decodeUtf8Fatal(bytes, offset, len);
    }
    case 4: {
      const b0 = bytes[offset]!;
      const b1 = bytes[offset + 1]!;
      const b2 = bytes[offset + 2]!;
      const b3 = bytes[offset + 3]!;
      return (b0 | b1 | b2 | b3) < 0x80
        ? String.fromCharCode(b0, b1, b2, b3)
        : decodeUtf8Fatal(bytes, offset, len);
    }
    case 5: {
      const b0 = bytes[offset]!;
      const b1 = bytes[offset + 1]!;
      const b2 = bytes[offset + 2]!;
      const b3 = bytes[offset + 3]!;
      const b4 = bytes[offset + 4]!;
      return (b0 | b1 | b2 | b3 | b4) < 0x80
        ? String.fromCharCode(b0, b1, b2, b3, b4)
        : decodeUtf8Fatal(bytes, offset, len);
    }
    case 6: {
      const b0 = bytes[offset]!;
      const b1 = bytes[offset + 1]!;
      const b2 = bytes[offset + 2]!;
      const b3 = bytes[offset + 3]!;
      const b4 = bytes[offset + 4]!;
      const b5 = bytes[offset + 5]!;
      return (b0 | b1 | b2 | b3 | b4 | b5) < 0x80
        ? String.fromCharCode(b0, b1, b2, b3, b4, b5)
        : decodeUtf8Fatal(bytes, offset, len);
    }
    case 7: {
      const b0 = bytes[offset]!;
      const b1 = bytes[offset + 1]!;
      const b2 = bytes[offset + 2]!;
      const b3 = bytes[offset + 3]!;
      const b4 = bytes[offset + 4]!;
      const b5 = bytes[offset + 5]!;
      const b6 = bytes[offset + 6]!;
      return (b0 | b1 | b2 | b3 | b4 | b5 | b6) < 0x80
        ? String.fromCharCode(b0, b1, b2, b3, b4, b5, b6)
        : decodeUtf8Fatal(bytes, offset, len);
    }
    case 8: {
      const b0 = bytes[offset]!;
      const b1 = bytes[offset + 1]!;
      const b2 = bytes[offset + 2]!;
      const b3 = bytes[offset + 3]!;
      const b4 = bytes[offset + 4]!;
      const b5 = bytes[offset + 5]!;
      const b6 = bytes[offset + 6]!;
      const b7 = bytes[offset + 7]!;
      return (b0 | b1 | b2 | b3 | b4 | b5 | b6 | b7) < 0x80
        ? String.fromCharCode(b0, b1, b2, b3, b4, b5, b6, b7)
        : decodeUtf8Fatal(bytes, offset, len);
    }
    case 9: {
      const b0 = bytes[offset]!;
      const b1 = bytes[offset + 1]!;
      const b2 = bytes[offset + 2]!;
      const b3 = bytes[offset + 3]!;
      const b4 = bytes[offset + 4]!;
      const b5 = bytes[offset + 5]!;
      const b6 = bytes[offset + 6]!;
      const b7 = bytes[offset + 7]!;
      const b8 = bytes[offset + 8]!;
      return (b0 | b1 | b2 | b3 | b4 | b5 | b6 | b7 | b8) < 0x80
        ? String.fromCharCode(b0, b1, b2, b3, b4, b5, b6, b7, b8)
        : decodeUtf8Fatal(bytes, offset, len);
    }
    case 10: {
      const b0 = bytes[offset]!;
      const b1 = bytes[offset + 1]!;
      const b2 = bytes[offset + 2]!;
      const b3 = bytes[offset + 3]!;
      const b4 = bytes[offset + 4]!;
      const b5 = bytes[offset + 5]!;
      const b6 = bytes[offset + 6]!;
      const b7 = bytes[offset + 7]!;
      const b8 = bytes[offset + 8]!;
      const b9 = bytes[offset + 9]!;
      return (b0 | b1 | b2 | b3 | b4 | b5 | b6 | b7 | b8 | b9) < 0x80
        ? String.fromCharCode(b0, b1, b2, b3, b4, b5, b6, b7, b8, b9)
        : decodeUtf8Fatal(bytes, offset, len);
    }
    case 11: {
      const b0 = bytes[offset]!;
      const b1 = bytes[offset + 1]!;
      const b2 = bytes[offset + 2]!;
      const b3 = bytes[offset + 3]!;
      const b4 = bytes[offset + 4]!;
      const b5 = bytes[offset + 5]!;
      const b6 = bytes[offset + 6]!;
      const b7 = bytes[offset + 7]!;
      const b8 = bytes[offset + 8]!;
      const b9 = bytes[offset + 9]!;
      const b10 = bytes[offset + 10]!;
      return (b0 | b1 | b2 | b3 | b4 | b5 | b6 | b7 | b8 | b9 | b10) < 0x80
        ? String.fromCharCode(b0, b1, b2, b3, b4, b5, b6, b7, b8, b9, b10)
        : decodeUtf8Fatal(bytes, offset, len);
    }
    case 12: {
      const b0 = bytes[offset]!;
      const b1 = bytes[offset + 1]!;
      const b2 = bytes[offset + 2]!;
      const b3 = bytes[offset + 3]!;
      const b4 = bytes[offset + 4]!;
      const b5 = bytes[offset + 5]!;
      const b6 = bytes[offset + 6]!;
      const b7 = bytes[offset + 7]!;
      const b8 = bytes[offset + 8]!;
      const b9 = bytes[offset + 9]!;
      const b10 = bytes[offset + 10]!;
      const b11 = bytes[offset + 11]!;
      return (b0 | b1 | b2 | b3 | b4 | b5 | b6 | b7 | b8 | b9 | b10 | b11) < 0x80
        ? String.fromCharCode(b0, b1, b2, b3, b4, b5, b6, b7, b8, b9, b10, b11)
        : decodeUtf8Fatal(bytes, offset, len);
    }
    default:
      return decodeUtf8Fatal(bytes, offset, len);
  }
};

/**
 * Single-pass canonical MessagePack decoder.
 *
 * Returns a decoded value only when every header is minimal, every string is valid RFC 3629 UTF-8,
 * every float64 is a finite non-int32 number, and every map16 has unique string keys in exact
 * `Object.keys` order (defining `"__proto__"` as an own property without touching prototypes).
 * Anything outside that common canonical subset (malformed packets, trailing bytes, extensions,
 * non-finite floats, duplicate or reordered keys, deep nesting) returns `BAIL` so the caller
 * delegates to `decodeExactSlow` for exact error and fallback semantics.
 */
const fastDecode = (bytes: Uint8Array): unknown => {
  const end = bytes.byteLength;
  let offset = 0;

  const readStringKey = (): string | typeof BAIL => {
    if (offset >= end) return BAIL;
    const tag = bytes[offset++]!;
    if ((tag & 0xe0) === 0xa0) {
      const len = tag & 0x1f;
      if (offset + len > end) return BAIL;
      const key = decodeShortString(bytes, offset, len);
      offset += len;
      return key;
    }
    let len: number;
    if (tag === 0xd9) {
      if (offset >= end) return BAIL;
      len = bytes[offset++]!;
      if (len < 0x20) return BAIL;
    } else if (tag === 0xda) {
      if (offset + 2 > end) return BAIL;
      len = (bytes[offset]! << 8) | bytes[offset + 1]!;
      offset += 2;
      if (len < 0x100) return BAIL;
    } else if (tag === 0xdb) {
      if (offset + 4 > end) return BAIL;
      len =
        ((bytes[offset]! << 24) |
          (bytes[offset + 1]! << 16) |
          (bytes[offset + 2]! << 8) |
          bytes[offset + 3]!) >>>
        0;
      offset += 4;
      if (len < 0x10000) return BAIL;
    } else {
      return BAIL;
    }
    if (offset + len > end) return BAIL;
    const key = decodeUtf8Fatal(bytes, offset, len);
    offset += len;
    return key;
  };

  const read = (depth: number): unknown => {
    if (depth > 64 || offset >= end) return BAIL;
    const tag = bytes[offset++]!;
    if (tag <= 0x7f) return tag;
    if (tag >= 0xe0) return tag - 256;
    if (tag >= 0xa0 && tag <= 0xbf) {
      const len = tag & 0x1f;
      if (offset + len > end) return BAIL;
      const str = decodeShortString(bytes, offset, len);
      offset += len;
      return str;
    }
    if (tag >= 0x90 && tag <= 0x9f) {
      const len = tag & 0x0f;
      if (len > end - offset) return BAIL;
      const arr = new Array<unknown>(len);
      for (let i = 0; i < len; i++) {
        const entry = read(depth + 1);
        if (entry === BAIL) return BAIL;
        arr[i] = entry;
      }
      return arr;
    }
    switch (tag) {
      case 0xc0:
        return null;
      case 0xc2:
        return false;
      case 0xc3:
        return true;
      case 0xcc: {
        if (offset >= end) return BAIL;
        const n = bytes[offset++]!;
        return n >= 0x80 ? n : BAIL;
      }
      case 0xcd: {
        if (offset + 2 > end) return BAIL;
        const n = (bytes[offset]! << 8) | bytes[offset + 1]!;
        offset += 2;
        return n >= 0x100 ? n : BAIL;
      }
      case 0xce: {
        if (offset + 4 > end) return BAIL;
        const n =
          ((bytes[offset]! << 24) |
            (bytes[offset + 1]! << 16) |
            (bytes[offset + 2]! << 8) |
            bytes[offset + 3]!) >>>
          0;
        offset += 4;
        return n >= 0x10000 ? n : BAIL;
      }
      case 0xd0: {
        if (offset >= end) return BAIL;
        const n = (bytes[offset++]! << 24) >> 24;
        return n < -32 ? n : BAIL;
      }
      case 0xd1: {
        if (offset + 2 > end) return BAIL;
        const n = (((bytes[offset]! << 8) | bytes[offset + 1]!) << 16) >> 16;
        offset += 2;
        return n < -128 ? n : BAIL;
      }
      case 0xd2: {
        if (offset + 4 > end) return BAIL;
        const n =
          (bytes[offset]! << 24) |
          (bytes[offset + 1]! << 16) |
          (bytes[offset + 2]! << 8) |
          bytes[offset + 3]!;
        offset += 4;
        return n < -32768 ? n : BAIL;
      }
      case 0xcb: {
        if (offset + 8 > end) return BAIL;
        floatBytes[0] = bytes[offset]!;
        floatBytes[1] = bytes[offset + 1]!;
        floatBytes[2] = bytes[offset + 2]!;
        floatBytes[3] = bytes[offset + 3]!;
        floatBytes[4] = bytes[offset + 4]!;
        floatBytes[5] = bytes[offset + 5]!;
        floatBytes[6] = bytes[offset + 6]!;
        floatBytes[7] = bytes[offset + 7]!;
        offset += 8;
        const n = floatView.getFloat64(0, false);
        if (!Number.isFinite(n) || n >>> 0 === n || n >> 0 === n) return BAIL;
        return n;
      }
      case 0xd9:
      case 0xda:
      case 0xdb: {
        let len: number;
        if (tag === 0xd9) {
          if (offset >= end) return BAIL;
          len = bytes[offset++]!;
          if (len < 0x20) return BAIL;
        } else if (tag === 0xda) {
          if (offset + 2 > end) return BAIL;
          len = (bytes[offset]! << 8) | bytes[offset + 1]!;
          offset += 2;
          if (len < 0x100) return BAIL;
        } else {
          if (offset + 4 > end) return BAIL;
          len =
            ((bytes[offset]! << 24) |
              (bytes[offset + 1]! << 16) |
              (bytes[offset + 2]! << 8) |
              bytes[offset + 3]!) >>>
            0;
          offset += 4;
          if (len < 0x10000) return BAIL;
        }
        if (offset + len > end) return BAIL;
        const str = decodeUtf8Fatal(bytes, offset, len);
        offset += len;
        return str;
      }
      case 0xc4:
      case 0xc5:
      case 0xc6: {
        let len: number;
        if (tag === 0xc4) {
          if (offset >= end) return BAIL;
          len = bytes[offset++]!;
        } else if (tag === 0xc5) {
          if (offset + 2 > end) return BAIL;
          len = (bytes[offset]! << 8) | bytes[offset + 1]!;
          offset += 2;
          if (len < 0x100) return BAIL;
        } else {
          if (offset + 4 > end) return BAIL;
          len =
            ((bytes[offset]! << 24) |
              (bytes[offset + 1]! << 16) |
              (bytes[offset + 2]! << 8) |
              bytes[offset + 3]!) >>>
            0;
          offset += 4;
          if (len < 0x10000) return BAIL;
        }
        if (offset + len > end) return BAIL;
        const slice = bytes.subarray(offset, offset + len);
        offset += len;
        return slice;
      }
      case 0xdc:
      case 0xdd: {
        let len: number;
        if (tag === 0xdc) {
          if (offset + 2 > end) return BAIL;
          len = (bytes[offset]! << 8) | bytes[offset + 1]!;
          offset += 2;
          if (len < 0x10) return BAIL;
        } else {
          if (offset + 4 > end) return BAIL;
          len =
            ((bytes[offset]! << 24) |
              (bytes[offset + 1]! << 16) |
              (bytes[offset + 2]! << 8) |
              bytes[offset + 3]!) >>>
            0;
          offset += 4;
          if (len < 0x10000) return BAIL;
        }
        if (len > end - offset) return BAIL;
        const arr = new Array<unknown>(len);
        for (let i = 0; i < len; i++) {
          const entry = read(depth + 1);
          if (entry === BAIL) return BAIL;
          arr[i] = entry;
        }
        return arr;
      }
      case 0xde: {
        if (offset + 2 > end) return BAIL;
        const count = (bytes[offset]! << 8) | bytes[offset + 1]!;
        offset += 2;
        if (count * 2 > end - offset) return BAIL;
        const record: Record<string, unknown> = {};
        let seenNonIndex = false;
        let lastIndex = -1;
        for (let i = 0; i < count; i++) {
          const key = readStringKey();
          if (key === BAIL) return BAIL;
          if (key.length > 0) {
            const c0 = key.charCodeAt(0);
            if (c0 >= 0x30 && c0 <= 0x39) {
              const index = parseArrayIndex(key);
              if (index !== -1) {
                if (seenNonIndex || index <= lastIndex) return BAIL;
                lastIndex = index;
              } else {
                seenNonIndex = true;
              }
            } else {
              seenNonIndex = true;
            }
          } else {
            seenNonIndex = true;
          }
          if (Object.hasOwn(record, key)) return BAIL;
          const entry = read(depth + 1);
          if (entry === BAIL) return BAIL;
          if (key === "__proto__") {
            Object.defineProperty(record, key, {
              value: entry,
              enumerable: true,
              writable: true,
              configurable: true,
            });
          } else {
            record[key] = entry;
          }
        }
        return record;
      }
      default:
        return BAIL;
    }
  };

  const result = read(0);
  return offset === end ? result : BAIL;
};

const decodeExactSlow = (bytes: Uint8Array): unknown => {
  const end = bytes.byteLength;
  let offset = 0;
  let hasNonStringKey = false;

  const readUint16 = (): number => {
    if (offset + 2 > end) throw new RangeError("Unexpected end of binary RPC packet");
    const n = (bytes[offset]! << 8) | bytes[offset + 1]!;
    offset += 2;
    return n;
  };

  const readUint32 = (): number => {
    if (offset + 4 > end) throw new RangeError("Unexpected end of binary RPC packet");
    const n =
      ((bytes[offset]! << 24) |
        (bytes[offset + 1]! << 16) |
        (bytes[offset + 2]! << 8) |
        bytes[offset + 3]!) >>>
      0;
    offset += 4;
    return n;
  };

  const readString = (len: number): string => {
    if (len > end - offset) throw new RangeError("Truncated string in binary RPC packet");
    const str = textDecoderLoose.decode(bytes.subarray(offset, offset + len));
    offset += len;
    return str;
  };

  const readBin = (len: number): Uint8Array => {
    if (len > end - offset) throw new RangeError("Truncated binary field in binary RPC packet");
    const slice = bytes.subarray(offset, offset + len);
    offset += len;
    return slice;
  };

  const readExt = (len: number, type: number): unknown => {
    if (len > end - offset) throw new RangeError("Truncated extension in binary RPC packet");
    const payload = bytes.subarray(offset, offset + len);
    offset += len;
    if (type === 0 && len === 1 && payload[0] === 0) return undefined;
    if (type === utf16Type) return unpackUnits(payload);
    return new UnknownExt(type, payload);
  };

  const readArray = (len: number, depth: number): unknown[] => {
    if (len > end - offset) throw new RangeError("Truncated array in binary RPC packet");
    const arr = new Array<unknown>(len);
    for (let i = 0; i < len; i++) arr[i] = read(depth + 1);
    return arr;
  };

  const readMap = (count: number, depth: number): Record<string, unknown> => {
    if (count > (end - offset) >>> 1) throw new RangeError("Truncated map in binary RPC packet");
    const object: Record<string, unknown> = {};
    for (let i = 0; i < count; i++) {
      const key = read(depth + 1);
      const entry = read(depth + 1);
      if (typeof key === "string") {
        Object.defineProperty(object, key, {
          value: entry,
          enumerable: true,
          writable: true,
          configurable: true,
        });
      } else {
        hasNonStringKey = true;
      }
    }
    return object;
  };

  const read = (depth: number): unknown => {
    if (depth > maxDepth) throw new RangeError("Maximum binary RPC nesting depth exceeded");
    if (offset >= end) throw new RangeError("Unexpected end of binary RPC packet");
    const tag = bytes[offset++]!;
    if (tag <= 0x7f) return tag;
    if (tag >= 0xe0) return tag - 256;
    if (tag >= 0xa0 && tag <= 0xbf) return readString(tag & 0x1f);
    if (tag >= 0x90 && tag <= 0x9f) return readArray(tag & 0x0f, depth);
    if (tag >= 0x80 && tag <= 0x8f) return readMap(tag & 0x0f, depth);
    switch (tag) {
      case 0xc0:
        return null;
      case 0xc1:
        throw new TypeError("Invalid MessagePack tag 0xc1");
      case 0xc2:
        return false;
      case 0xc3:
        return true;
      case 0xc4: {
        if (offset >= end) throw new RangeError("Unexpected end of binary RPC packet");
        return readBin(bytes[offset++]!);
      }
      case 0xc5:
        return readBin(readUint16());
      case 0xc6:
        return readBin(readUint32());
      case 0xc7: {
        if (offset + 2 > end) throw new RangeError("Unexpected end of binary RPC packet");
        const len = bytes[offset++]!;
        const type = (bytes[offset++]! << 24) >> 24;
        return readExt(len, type);
      }
      case 0xc8: {
        const len = readUint16();
        if (offset >= end) throw new RangeError("Unexpected end of binary RPC packet");
        const type = (bytes[offset++]! << 24) >> 24;
        return readExt(len, type);
      }
      case 0xc9: {
        const len = readUint32();
        if (offset >= end) throw new RangeError("Unexpected end of binary RPC packet");
        const type = (bytes[offset++]! << 24) >> 24;
        return readExt(len, type);
      }
      case 0xca: {
        if (offset + 4 > end) throw new RangeError("Unexpected end of binary RPC packet");
        floatBytes[0] = bytes[offset]!;
        floatBytes[1] = bytes[offset + 1]!;
        floatBytes[2] = bytes[offset + 2]!;
        floatBytes[3] = bytes[offset + 3]!;
        offset += 4;
        return floatView.getFloat32(0, false);
      }
      case 0xcb: {
        if (offset + 8 > end) throw new RangeError("Unexpected end of binary RPC packet");
        floatBytes[0] = bytes[offset]!;
        floatBytes[1] = bytes[offset + 1]!;
        floatBytes[2] = bytes[offset + 2]!;
        floatBytes[3] = bytes[offset + 3]!;
        floatBytes[4] = bytes[offset + 4]!;
        floatBytes[5] = bytes[offset + 5]!;
        floatBytes[6] = bytes[offset + 6]!;
        floatBytes[7] = bytes[offset + 7]!;
        offset += 8;
        return floatView.getFloat64(0, false);
      }
      case 0xcc: {
        if (offset >= end) throw new RangeError("Unexpected end of binary RPC packet");
        return bytes[offset++]!;
      }
      case 0xcd:
        return readUint16();
      case 0xce:
        return readUint32();
      case 0xcf: {
        const hi = readUint32();
        const lo = readUint32();
        return hi <= 0x001fffff ? hi * 0x100000000 + lo : (BigInt(hi) << 32n) | BigInt(lo);
      }
      case 0xd0: {
        if (offset >= end) throw new RangeError("Unexpected end of binary RPC packet");
        return (bytes[offset++]! << 24) >> 24;
      }
      case 0xd1:
        return (readUint16() << 16) >> 16;
      case 0xd2:
        return readUint32() | 0;
      case 0xd3: {
        const hi = readUint32() | 0;
        const lo = readUint32();
        return (BigInt(hi) << 32n) | BigInt(lo);
      }
      case 0xd4: {
        if (offset >= end) throw new RangeError("Unexpected end of binary RPC packet");
        const type = (bytes[offset++]! << 24) >> 24;
        return readExt(1, type);
      }
      case 0xd5: {
        if (offset >= end) throw new RangeError("Unexpected end of binary RPC packet");
        const type = (bytes[offset++]! << 24) >> 24;
        return readExt(2, type);
      }
      case 0xd6: {
        if (offset >= end) throw new RangeError("Unexpected end of binary RPC packet");
        const type = (bytes[offset++]! << 24) >> 24;
        return readExt(4, type);
      }
      case 0xd7: {
        if (offset >= end) throw new RangeError("Unexpected end of binary RPC packet");
        const type = (bytes[offset++]! << 24) >> 24;
        return readExt(8, type);
      }
      case 0xd8: {
        if (offset >= end) throw new RangeError("Unexpected end of binary RPC packet");
        const type = (bytes[offset++]! << 24) >> 24;
        return readExt(16, type);
      }
      case 0xd9: {
        if (offset >= end) throw new RangeError("Unexpected end of binary RPC packet");
        return readString(bytes[offset++]!);
      }
      case 0xda:
        return readString(readUint16());
      case 0xdb:
        return readString(readUint32());
      case 0xdc:
        return readArray(readUint16(), depth);
      case 0xdd:
        return readArray(readUint32(), depth);
      case 0xde:
        return readMap(readUint16(), depth);
      case 0xdf:
        return readMap(readUint32(), depth);
      default:
        throw new TypeError(`Invalid MessagePack tag 0x${tag.toString(16)}`);
    }
  };

  let parsed: unknown;
  try {
    parsed = read(0);
    if (offset !== end) throw new TypeError("Trailing bytes in binary RPC packet");
  } catch (cause) {
    throw new TypeError("Malformed binary RPC packet", { cause });
  }
  if (hasNonStringKey || !encodesTo(parsed, bytes)) throw new Noncanonical(parsed);
  return parsed;
};

const maxFramingSlack = 16;

export const decodeBinary = (bytes: Uint8Array): unknown => {
  // Decoded byte fields retain the packet's backing store. Compact native subviews and
  // snapshot shared storage before decoding so a small frame cannot pin an oversized buffer,
  // while permitting tiny transport framing headers/trailers (<= 16 bytes) to decode zero-copy.
  const packet =
    bytes.buffer instanceof ArrayBuffer &&
    bytes.buffer.byteLength - bytes.byteLength <= maxFramingSlack
      ? plainView(bytes)
      : copyBytes(bytes);
  const fast = fastDecode(packet);
  if (fast !== BAIL) return fast;
  return decodeExactSlow(packet);
};
