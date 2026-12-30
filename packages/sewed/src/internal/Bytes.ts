import { Schema, SchemaTransformation } from "effect";

// The built-in TypedArray tag getter reads the view's element type across realms.
// Calling it directly also avoids allocating a full "[object Uint8Array]" string.
const typedArrayTag = Object.getOwnPropertyDescriptor(
  Object.getPrototypeOf(Uint8Array.prototype),
  Symbol.toStringTag,
);

export const isBytes = (value: unknown): value is Uint8Array =>
  typedArrayTag?.get?.call(value) === "Uint8Array";

/** Whether this realm made `value` as a `Uint8Array` or a subclass of it. */
export const isLocalBytes = (value: object): value is Uint8Array =>
  Object.prototype.isPrototypeOf.call(Uint8Array.prototype, value);

/** Tells transferable storage from a `SharedArrayBuffer`. */
export const isArrayBuffer = (buffer: unknown): buffer is ArrayBuffer =>
  typeof buffer === "object" &&
  buffer !== null &&
  Object.prototype.isPrototypeOf.call(ArrayBuffer.prototype, buffer);

/**
 * The same memory as a view this realm made; the input itself when this realm already made it.
 *
 * The parameter says `Uint8Array` and the check asks whether it is one, which reads like a
 * tautology and is the point: the type says what the bytes are, `isLocalBytes` says which realm made
 * them, and only the second question can answer no here. Asking it of a widened binding is what
 * keeps the other branch's parameter typed rather than narrowed to `never`.
 */
export const here = (bytes: Uint8Array): Uint8Array => {
  const made: object = bytes;
  return isLocalBytes(made)
    ? made
    : new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
};

/**
 * Bytes, recognized by what they are and handed on as bytes this realm made.
 *
 * The declaration is Effect's `Schema.Uint8Array` with one substitution: its predicate is
 * `instanceOf(globalThis.Uint8Array)`, and this one is `isBytes`. `toCodecJson` returning
 * `undefined` is what keeps the structural RPC codec from lowering a byte field to base64, so
 * MessagePack sees the array itself.
 *
 * The transformation on top is where `here` lives. MessagePack dispatches on `instanceof` as well,
 * and packs a `Uint8Array` from another realm as a map of indices — silently, at four times the
 * size, and no longer bytes on the far side. Every byte field a protocol declares passes through
 * this encode on its way to the packer, so re-viewing it here closes that class at one place
 * instead of walking whole messages. For bytes this realm made the view is the input itself, so an
 * ordinary send allocates nothing.
 */
const declaration = Schema.declare<Uint8Array>(isBytes, {
  expected: "Uint8Array",
  toCodecJson: () => undefined,
});

export const Bytes = declaration.pipe(
  Schema.decodeTo(declaration, SchemaTransformation.transform({ decode: here, encode: here })),
);
