import { Predicate, Deferred, Effect, Fiber, Schema, Stream } from "effect";
import assert from "node:assert/strict";
import { test } from "node:test";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { Rpc, RpcGroup } from "effect/rpc";
import {
  protocol as binaryProtocol,
  Bytes,
  chunkBytes,
  chunks,
  bulkAnswer,
  bulk as binaryBulk,
} from "../lib/Binary.js";
import { slot as bindingSlot } from "../lib/PublicBinding.js";
import { define as capabilityDefine } from "../lib/Capability.js";
import { layer as testingLayer, client as testingClient } from "../lib/Testing.js";
import { SewedError } from "../lib/SewedError.js";
import {
  Noncanonical,
  arenaBytes,
  decodeBinary,
  encodeBinary,
  encodeBinaryIfFits,
  largeBytes,
  utf16Type,
} from "../lib/internal/BinaryWire.js";
import {
  decodeClient,
  decodeServer,
  encode,
  encodeChunks,
  maxMessageBytes,
} from "../lib/internal/Transport.js";

const decodeAndDrop = () => {
  const packet = Uint8Array.from(encodeBinary({ bytes: new Uint8Array(4 * 1024 * 1024).fill(8) }));
  const value = decodeBinary(packet);
  assert.ok(typeof value === "object" && value !== null);
  return new WeakRef(packet.buffer);
};

class Rejected extends Schema.TaggedError<Rejected>()("Rejected", { value: Schema.Finite }) {}

const protocol = binaryProtocol(
  RpcGroup.make(
    Rpc.make("echo", { payload: { bytes: Bytes }, success: Bytes }),
    Rpc.make("bytes", { success: Bytes, stream: true }),
    Rpc.make("reject", { error: Rejected, success: Schema.Void }),
  ),
);
const slot = bindingSlot("binary-test", protocol);

void test("binary strings, map keys and bytes round-trip across header widths", () => {
  for (const size of [0, 31, 32, 255, 256, 65_535, 65_536]) {
    const text = "x".repeat(size);
    const value = { [text]: [text, new Uint8Array(size).fill(42), -1.25] };
    const packet = encodeBinary(value);
    assert.deepEqual(decodeBinary(packet), value);
    assert.throws(() => decodeBinary(packet.subarray(0, -1)));
  }
  for (const bytes of [
    [0xd9, 1, 120],
    [0xda, 0, 1, 120],
    [0xc5, 0, 1, 120],
  ]) {
    assert.throws(() => decodeBinary(new Uint8Array(bytes)), Noncanonical);
  }
});

void test("short UTF-8 strings choose the header by encoded byte length", () => {
  for (const text of ["€".repeat(10), "a".repeat(27) + "𐐷", "a".repeat(28) + "𐐷", "€".repeat(31)]) {
    const bytes = new TextEncoder().encode(text);
    const header = bytes.length <= 31 ? [0xa0 | bytes.length] : [0xd9, bytes.length];
    const packet = Uint8Array.of(...header, ...bytes);
    assert.deepEqual(encodeBinaryIfFits(text, packet.length), packet);
    assert.equal(encodeBinaryIfFits(text, packet.length - 1), undefined);
  }
});

void test("binary validation preserves word tails and rejects reordered numeric map keys", () => {
  for (let padding = 0; padding < 16; padding++) {
    const prefix = Array.from({ length: padding }, () => 0);
    const expected = [...prefix, { 1: 11, 2: 22 }];
    const canonical = encodeBinary(expected);
    const reordered = encodeBinary([
      ...prefix,
      new Map([
        ["2", 22],
        ["1", 11],
      ]),
    ]);
    for (let offset = 0; offset < 8; offset++) {
      const storage = new Uint8Array(offset + canonical.byteLength + 3).fill(0xff);
      storage.set(canonical, offset);
      assert.deepEqual(
        decodeBinary(storage.subarray(offset, offset + canonical.byteLength)),
        expected,
      );
      storage.set(reordered, offset);
      assert.throws(
        () => decodeBinary(storage.subarray(offset, offset + reordered.byteLength)),
        Noncanonical,
      );
    }
  }
});

void test("binary RPC retains byte arrays, declared errors and bounded stream batches", async () => {
  const input = Uint8Array.from({ length: 64 * 1024 }, (_, index) => index % 251);
  const total = 12 * 1024 * 1024;
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const client = yield* slot();
        assert.deepEqual(Uint8Array.from(yield* client.echo({ bytes: input })), input);
        const error = yield* client.reject().pipe(Effect.flip);
        assert.ok(Schema.is(Rejected)(error));
        assert.equal(error.value, 42);
        const actual = yield* client.bytes().pipe(
          Stream.runFold(
            () => 0,
            (size, bytes) => {
              assert.ok(Predicate.isUint8Array(bytes));
              assert.ok(bytes.length <= chunkBytes);
              assert.equal(bytes[0], 17);
              assert.equal(bytes.at(-1), 17);
              return size + bytes.byteLength;
            },
          ),
        );
        assert.equal(actual, total);
        assert.equal((yield* client.echo({ bytes: input })).byteLength, input.byteLength);
      }).pipe(
        Effect.provide(
          testingLayer(
            slot,
            protocol.toLayer({
              echo: ({ bytes }) => Effect.succeed(bytes),
              bytes: () => chunks(Stream.make(new Uint8Array(total).fill(17))),
              reject: () => Effect.fail(new Rejected({ value: 42 })),
            }),
          ),
        ),
      ),
    ),
  );
});

void test("interrupting a binary consumer finalizes the producing stream", async () => {
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const released = yield* Deferred.make<void>();
        const handlers = protocol.toLayer({
          echo: ({ bytes }) => Effect.succeed(bytes),
          reject: () => Effect.fail(new Rejected({ value: 1 })),
          bytes: () =>
            Stream.unwrap(
              Effect.gen(function* () {
                yield* Effect.addFinalizer(() => Deferred.succeed(released, undefined));
                return Stream.make(new Uint8Array([1, 2, 3])).pipe(Stream.concat(Stream.never));
              }),
            ),
        });
        yield* Effect.gen(function* () {
          const client = yield* slot();
          yield* client.bytes().pipe(Stream.take(1), Stream.runDrain);
          yield* Deferred.await(released).pipe(Effect.timeout("1 second"));
        }).pipe(Effect.provide(testingLayer(slot, handlers)));
      }),
    ),
  );
});

void test("binary envelopes reject malformed packets without corrupting later decoding", () => {
  const request = {
    _tag: "Request",
    id: "1",
    tag: "echo",
    payload: { bytes: new Uint8Array([1]) },
    headers: [],
  };
  const wire = encode(request, "binary");
  assert.ok(Predicate.isUint8Array(wire));
  assert.equal(decodeClient(wire, "binary")._tag, "Request");
  assert.throws(() => decodeClient(wire, "json"));
  assert.throws(() => decodeClient(encode(request), "binary"));
  const malformed = [
    new Uint8Array(),
    wire.subarray(0, wire.length - 1),
    new Uint8Array([...wire, 0xc0]),
    new Uint8Array([...wire, 0xc4]),
    new Uint8Array(maxMessageBytes + 1),
    // A short packet cannot reserve a 32-bit array, map, string or byte buffer.
    ...[0xdd, 0xdf, 0xdb, 0xc6].map((header) => new Uint8Array([header, 255, 255, 255, 255])),
  ];
  for (const packet of malformed) {
    assert.throws(() => decodeClient(packet, "binary"));
    assert.deepEqual(decodeClient(wire, "binary"), request);
  }
});

/**
 * Resolves with `read()` once it has held still for `turns` consecutive event-loop turns.
 *
 * Turns, not milliseconds: the producer below is driven by messages, so it can only advance when this
 * process actually runs. Under CPU contention fifty milliseconds of clock can be almost no CPU, and a
 * fixed sleep then sampled a producer that had not reached its plateau yet.
 */
const quiescent = async (read: () => number, turns = 200, limit = 200_000): Promise<number> => {
  let last = read();
  let still = 0;
  for (let spent = 0; still < turns; spent++) {
    if (spent > limit) {
      throw new Error(`still changing after ${limit} event-loop turns, at ${last}`);
    }
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
    const now = read();
    if (now === last) {
      still++;
    } else {
      last = now;
      still = 0;
    }
  }
  return last;
};

void test("a stalled binary consumer stops production before the full source is buffered", async () => {
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const first = yield* Deferred.make<void>();
        const blocked = yield* Deferred.make<void>();
        const finalized = yield* Deferred.make<void>();
        let produced = 0;
        const handlers = protocol.toLayer({
          echo: ({ bytes }) => Effect.succeed(bytes),
          reject: () => Effect.fail(new Rejected({ value: 1 })),
          bytes: () =>
            Stream.range(0, 4095).pipe(
              Stream.rechunk(1),
              Stream.map(() => {
                produced++;
                return new Uint8Array(chunkBytes);
              }),
              Stream.ensuring(Deferred.succeed(finalized, undefined)),
            ),
        });
        yield* Effect.gen(function* () {
          const client = yield* slot();
          const consumer = yield* client.bytes().pipe(
            Stream.runForEach(() =>
              Deferred.succeed(first, undefined).pipe(Effect.andThen(Deferred.await(blocked))),
            ),
            Effect.forkScoped,
          );
          yield* Deferred.await(first);
          const stalled = yield* Effect.promise(() => quiescent(() => produced));
          assert.ok(stalled > 0 && stalled < 128, `producer ran ahead by ${stalled} chunks`);
          assert.equal(yield* Effect.promise(() => quiescent(() => produced)), stalled);
          const independent = yield* client
            .echo({ bytes: new Uint8Array([9]) })
            .pipe(Effect.timeout("1 second"));
          assert.equal(independent[0], 9, "stalled stream blocked an independent RPC response");
          yield* Fiber.interrupt(consumer);
          yield* Deferred.await(finalized).pipe(Effect.timeout("1 second"));
        }).pipe(Effect.provide(testingLayer(slot, handlers)));
      }),
    ),
  );
});

void test("binary stream fragmentation preserves value order and owns queued packet bytes", () => {
  const values: readonly [Uint8Array, ...Array<Uint8Array>] = [
    new Uint8Array(chunkBytes),
    ...Array.from({ length: 10 }, (_, index) => new Uint8Array(chunkBytes).fill(index + 1)),
  ];
  const frames = [...encodeChunks({ _tag: "Chunk", requestId: "1", values }, "binary")];
  assert.equal(frames.length, 4);
  assert.equal(frames.at(-1)?.final, true);
  assert.ok(frames.slice(0, -1).every((frame) => !frame.final));
  const decoded = frames.flatMap<unknown>(({ message }) => {
    assert.ok(Predicate.isUint8Array(message));
    assert.ok(message.byteLength <= maxMessageBytes);
    const value = decodeServer(message, "binary");
    assert.equal(value._tag, "Chunk");
    return value._tag === "Chunk" ? value.values : [];
  });
  assert.equal(decoded.length, values.length);
  decoded.forEach((value, index) => {
    assert.ok(Predicate.isUint8Array(value));
    assert.deepEqual(Uint8Array.from(value), values[index]);
  });
});

void test("split frames and buffered values survive another encode between acknowledgments", () => {
  const base = { _tag: "Chunk", requestId: "r".repeat(20_000) } as const;
  const first = new Uint8Array(160 * 1024).fill(1);
  const second = new Uint8Array(160 * 1024).fill(2);
  const tail = { text: "lone\ud800" };
  const frames = encodeChunks({ ...base, values: [first, second, tail] }, "binary");
  const a = frames.next();
  assert.ok(!a.done && !a.value.final);
  encodeBinary("z".repeat(200_000));
  const b = frames.next();
  assert.ok(!b.done && b.value.final);
  assert.equal(frames.next().done, true);
  assert.deepEqual(a.value.message, encodeBinary({ ...base, values: [first] }));
  assert.deepEqual(b.value.message, encodeBinary({ ...base, values: [second, tail] }));

  const oversized = encodeChunks(
    { ...base, values: [first, new Uint8Array(maxMessageBytes)] },
    "binary",
  );
  assert.throws(
    () => oversized.next(),
    (error: unknown) => error instanceof SewedError && error.code === "Limit",
  );
});

void test("binary batches account for array header growth at the exact envelope bound", () => {
  const base = { _tag: "Chunk", requestId: "bounds-\ud800" } as const;
  for (const count of [1, 15, 16, 65_535, 65_536]) {
    const tail = Array.from({ length: count - 1 }, () => null);
    const overhead =
      encode({ ...base, values: [new Uint8Array(65_536), ...tail] }, "binary").byteLength - 65_536;
    const values = [new Uint8Array(maxMessageBytes - overhead).fill(41), ...tail] as const;
    const frames = [...encodeChunks({ ...base, values }, "binary")];
    assert.equal(frames.length, 1);
    const exact = frames[0];
    assert.ok(exact !== undefined);
    assert.equal(exact.message.byteLength, maxMessageBytes);
    const decoded = decodeServer(exact.message, "binary");
    assert.equal(decoded._tag, "Chunk");
    if (decoded._tag === "Chunk") {
      assert.deepEqual(decoded.values, values);
    }

    const splitValues = [new Uint8Array(maxMessageBytes - overhead + 1).fill(42), ...tail] as const;
    if (count === 1) {
      const oversized = encodeChunks({ ...base, values: splitValues }, "binary");
      assert.throws(
        () => oversized.next(),
        (error: unknown) => error instanceof SewedError && error.code === "Limit",
      );
      continue;
    }
    const split = [...encodeChunks({ ...base, values: splitValues }, "binary")];
    assert.ok(split.length > 1);
    const restored = split.flatMap(({ message }) => {
      assert.ok(message.byteLength <= maxMessageBytes);
      const packet = decodeServer(message, "binary");
      assert.equal(packet._tag, "Chunk");
      return packet._tag === "Chunk" ? packet.values : [];
    });
    assert.deepEqual(restored, splitValues);
    assert.equal(split.at(-1)?.final, true);
    assert.ok(split.slice(0, -1).every(({ final }) => !final));
  }
});

/** A JSON value as `main` gets one from `JSON.parse`: `"__proto__"` is an own key, not a prototype. */
const withProto = () => {
  const parsed: unknown = JSON.parse('{"__proto__":{"x":1},"a":2}');
  assert.ok(Predicate.isObject(parsed));
  return parsed;
};

const assertOwnProto = (value: unknown) => {
  assert.ok(typeof value === "object" && value !== null);
  assert.equal(Object.getPrototypeOf(value), Object.prototype);
  assert.ok(Object.hasOwn(value, "__proto__"));
  assert.deepEqual(Object.keys(value), ["__proto__", "a"]);
  assert.deepEqual(Object.getOwnPropertyDescriptor(value, "__proto__"), {
    value: { x: 1 },
    writable: true,
    enumerable: true,
    configurable: true,
  });
  assert.equal(JSON.stringify(value), '{"__proto__":{"x":1},"a":2}');
};

void test("a JSON __proto__ key round-trips the binary wire as an own key, nested and in arrays", () => {
  const nested = JSON.parse(
    '[{"__proto__":{"x":1},"a":2},{"b":{"__proto__":{"x":1},"a":2}},[{"__proto__":{"x":1},"a":2}]]',
  );
  const decoded = decodeBinary(encodeBinary(withProto()));
  assertOwnProto(decoded);
  const inArrays = decodeBinary(encodeBinary(nested));
  assert.ok(Array.isArray(inArrays));
  assertOwnProto(inArrays[0]);
  assert.ok(Predicate.hasProperty(inArrays[1], "b"));
  assertOwnProto(inArrays[1].b);
  assert.ok(Array.isArray(inArrays[2]));
  assertOwnProto(inArrays[2][0]);
  assert.equal(JSON.stringify(inArrays), JSON.stringify(nested));
  // The same value inside an envelope, decoded where the client decodes an answer.
  const exit = decodeServer(
    encode(
      { _tag: "Exit", requestId: "1", exit: { _tag: "Success", value: withProto() } },
      "binary",
    ),
    "binary",
  );
  assert.ok(exit._tag === "Exit" && exit.exit._tag === "Success");
  assertOwnProto(exit.exit.value);
  // No prototype was set anywhere along the way.
  assert.equal(Object.getOwnPropertyDescriptor(Object.prototype, "x"), undefined);
  // A map keyed by anything but strings is no JSON value, and is refused rather than coerced.
  assert.throws(() => decodeBinary(encodeBinary(new Map([[1, 2]]))), /Noncanonical|not a string/);
  assert.throws(() => decodeBinary(encodeBinary({ a: new Map([[true, 2]]) })));
});

const JsonShaped = Schema.Struct({ index: Schema.Finite, data: Schema.Unknown });
const Bulk = Rpc.make("bulk", { success: Schema.Array(JsonShaped) });
const jsonShapedGroup = <B extends Rpc.Any>(bulk: B) =>
  RpcGroup.make(
    Rpc.make("unknown", { payload: { value: Schema.Unknown }, success: Schema.Unknown }),
    Rpc.make("record", { success: Schema.Record(Schema.String, Schema.Unknown) }),
    Rpc.make("struct", { success: Schema.Struct({ data: Schema.Unknown }) }),
    bulk,
    Rpc.make("slow", { success: Schema.String }),
  );
const jsonShapedBinary = binaryProtocol(
  jsonShapedGroup(bulkAnswer(Bulk, { maxBytes: 4 * 1024 * 1024 })),
);
// The control: the JSON protocol, where `JSON.parse` has always produced the own key. Its "bulk"
// answer is an ordinary one, so it stays under one envelope.
const jsonShapedJson = jsonShapedGroup(Bulk);

for (const [name, protocol, count] of [
  ["a Binary.protocol", jsonShapedBinary, 20_000],
  ["the JSON protocol", jsonShapedJson, 100],
] as const) {
  const capability = capabilityDefine("json-shaped-roundtrip", protocol);
  void test(`an answer and a bulk answer carrying a JSON __proto__ key arrive intact over ${name}`, async () => {
    // On the binary protocol, enough rows that the bulk answer leaves in parts, each carrying the key.
    const rows = Array.from({ length: count }, (_, index) => ({ index, data: withProto() }));
    const handlers = capability.protocol.toLayer({
      unknown: ({ value }) => Effect.succeed(value),
      record: () => Effect.succeed(withProto()),
      struct: () => Effect.succeed({ data: withProto() }),
      bulk: () => Effect.succeed(rows),
      slow: () => Effect.succeed("beside"),
    });
    const result = await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const operations = yield* capability;
          const [unknown, record, struct, bulk, beside] = yield* Effect.all(
            [
              operations.unknown({ value: withProto() }),
              operations.record(),
              operations.struct(),
              operations.bulk(),
              operations.slow(),
            ],
            { concurrency: "unbounded" },
          );
          return { unknown, record, struct, bulk, beside };
        }).pipe(Effect.provide(testingClient(capability, handlers))),
      ),
    );
    assertOwnProto(result.unknown);
    assertOwnProto(result.record);
    assertOwnProto(result.struct.data);
    assert.equal(result.bulk.length, rows.length);
    for (const row of [result.bulk[0], result.bulk.at(-1)]) {
      assertOwnProto(row?.data);
    }
    assert.equal(JSON.stringify(result.bulk), JSON.stringify(rows));
    assert.equal(result.beside, "beside");
  });
}

/** Strings UTF-8 cannot carry: each holds a lone surrogate, short and past msgpackr's 64-unit path. */
const illFormed = {
  shortHigh: "a\ud800b",
  shortLow: "\udc00",
  longHigh: `${"x".repeat(200)}\ud83d`,
  longLow: `\udfff${"é".repeat(199)}`,
} as const;

const unitsOf = (value: string) => Array.from(value, (_, index) => value.charCodeAt(index));

/** The same string: `===`, and the same UTF-16 code units, one by one. */
const assertSameString = (actual: unknown, expected: string) => {
  assert.equal(typeof actual, "string");
  assert.ok(actual === expected, "the string changed on the way");
  assert.deepEqual(unitsOf(String(actual)), unitsOf(expected));
};

/** A value holding every ill-formed string, as a value and as a key, nested in objects and arrays. */
const withLoneSurrogates = () => ({
  ...illFormed,
  keys: Object.fromEntries(Object.values(illFormed).map((key, index) => [key, index])),
  nested: [{ deeper: [illFormed.shortHigh, { [illFormed.longLow]: illFormed.longHigh }] }],
  well: "a well-formed 😀 string",
});

const assertLoneSurrogates = (value: unknown) => {
  const expected = withLoneSurrogates();
  assert.ok(typeof value === "object" && value !== null);
  for (const [name, string] of Object.entries(illFormed)) {
    assert.ok(Predicate.hasProperty(value, name));
    assertSameString(value[name], string);
  }
  assert.ok("keys" in value);
  const keys = value.keys;
  assert.ok(typeof keys === "object" && keys !== null);
  const actualKeys = Object.keys(keys);
  assert.equal(actualKeys.length, Object.keys(expected.keys).length);
  Object.keys(expected.keys).forEach((key, index) => assertSameString(actualKeys[index], key));
  // `JSON.stringify` escapes a lone surrogate, so equal output means equal code units throughout.
  assert.equal(JSON.stringify(value), JSON.stringify(expected));
};

void test("a string with a lone surrogate round-trips the binary wire exactly, short and long, value and key", () => {
  const packet = encodeBinary(withLoneSurrogates());
  const decoded = decodeBinary(packet);
  assertLoneSurrogates(decoded);
  // Canonical: what was decoded encodes to the very same bytes.
  assert.deepEqual([...encodeBinary(decoded)], [...packet]);
  for (const string of Object.values(illFormed)) {
    assertSameString(decodeBinary(encodeBinary(string)), string);
    const decodedArray = decodeBinary(encodeBinary([string]));
    assert.ok(Array.isArray(decodedArray));
    assertSameString(decodedArray[0], string);
  }
  // Inside an envelope, decoded where the client decodes an answer.
  const exit = decodeServer(
    encode(
      { _tag: "Exit", requestId: "1", exit: { _tag: "Success", value: withLoneSurrogates() } },
      "binary",
    ),
    "binary",
  );
  assert.ok(exit._tag === "Exit" && exit.exit._tag === "Success");
  assertLoneSurrogates(exit.exit.value);
});

void test("only a string UTF-8 cannot carry travels as UTF-16, and only whole code units", () => {
  // "ab" as UTF-16: a well-formed string has one encoding, and this is not it.
  assert.throws(() => decodeBinary(Uint8Array.of(0xd6, utf16Type, 0x61, 0, 0x62, 0)), Noncanonical);
  // Three bytes are no whole number of code units.
  assert.throws(() => decodeBinary(Uint8Array.of(0xc7, 3, utf16Type, 0, 0xd8, 0)), TypeError);
  // The lone surrogate itself decodes, the same bytes it was sent as.
  const packet = Uint8Array.of(0xd5, utf16Type, 0, 0xd8);
  assertSameString(decodeBinary(packet), "\ud800");
  assert.deepEqual([...encodeBinary("\ud800")], [...packet]);
});

for (const [name, protocol, count] of [
  ["a Binary.protocol", jsonShapedBinary, 1000],
  ["the JSON protocol", jsonShapedJson, 20],
] as const) {
  const capability = capabilityDefine("json-shaped-roundtrip", protocol);
  void test(`an answer and a bulk answer carrying lone surrogates arrive exactly over ${name}`, async () => {
    // On the binary protocol, enough rows that the bulk answer leaves in parts.
    const rows = Array.from({ length: count }, (_, index) => ({
      index,
      data: withLoneSurrogates(),
    }));
    const handlers = capability.protocol.toLayer({
      unknown: ({ value }) => Effect.succeed(value),
      record: () => Effect.succeed(withLoneSurrogates()),
      struct: () => Effect.succeed({ data: withLoneSurrogates() }),
      bulk: () => Effect.succeed(rows),
      slow: () => Effect.succeed(illFormed.shortLow),
    });
    const result = await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const operations = yield* capability;
          const [unknown, record, struct, bulk, beside] = yield* Effect.all(
            [
              operations.unknown({ value: withLoneSurrogates() }),
              operations.record(),
              operations.struct(),
              operations.bulk(),
              operations.slow(),
            ],
            { concurrency: "unbounded" },
          );
          return { unknown, record, struct, bulk, beside };
        }).pipe(Effect.provide(testingClient(capability, handlers))),
      ),
    );
    assertLoneSurrogates(result.unknown);
    assertLoneSurrogates(result.record);
    assertLoneSurrogates(result.struct.data);
    assert.equal(result.bulk.length, rows.length);
    for (const row of [result.bulk[0], result.bulk.at(-1)]) {
      assertLoneSurrogates(row?.data);
    }
    assert.equal(JSON.stringify(result.bulk), JSON.stringify(rows));
    assertSameString(result.beside, illFormed.shortLow);
  });
}

/** What the packer's arena grows to for messages that fit one envelope: four times the message. */
const ordinaryArena = 4 * maxMessageBytes + 4096;

void test("a large packet owns its bytes, and the packer's shared arena stays ordinary", () => {
  const large = encodeBinary({ bytes: new Uint8Array(12 * 1024 * 1024).fill(5) });
  assert.ok(large.byteLength > largeBytes);
  const expected = Uint8Array.from(large);
  assert.ok(arenaBytes() <= ordinaryArena, `the arena kept ${arenaBytes()} bytes`);
  // Later packs, large and small, write elsewhere.
  encodeBinary({ bytes: new Uint8Array(3 * 1024 * 1024).fill(6) });
  encodeBinary({ small: "value" });
  assert.ok(Buffer.from(large).equals(expected), "a later pack overwrote a large packet");
  // The receiver's canonical re-encode leaves the arena ordinary too.
  const decoded = decodeBinary(large);
  assert.ok(typeof decoded === "object" && decoded !== null);
  assert.ok(arenaBytes() <= ordinaryArena, `the arena kept ${arenaBytes()} bytes after decoding`);
});

const Large = capabilityDefine(
  "large-binary",
  binaryProtocol(
    RpcGroup.make(
      bulkAnswer(Rpc.make("answer", { success: Bytes }), {
        maxBytes: 16 * 1024 * 1024,
      }),
      binaryBulk(Rpc.make("request", { payload: { content: Bytes }, success: Schema.Finite }), {
        field: "content",
        maxBytes: 16 * 1024 * 1024,
      }),
    ),
  ),
);

void test("after a 12 MiB bulk request and bulk answer, both sides' packer arena is ordinary", async () => {
  const size = 12 * 1024 * 1024;
  const answer = new Uint8Array(size).fill(3);
  const content = new Uint8Array(size).fill(4);
  const [received, answered] = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const calls = yield* Large;
        const received = yield* calls.request({ content });
        const answered = yield* calls.answer();
        return [received, answered] as const;
      }).pipe(
        Effect.provide(
          testingClient(
            Large,
            Large.protocol.toLayer({
              answer: () => Effect.succeed(answer),
              request: ({ content }) => Effect.succeed(content.byteLength),
            }),
          ),
        ),
      ),
    ),
  );
  assert.equal(received, size);
  assert.equal(answered.byteLength, size);
  assert.equal(answered[size - 1], 3);
  // One process holds both sides here, and one arena serves them both.
  assert.ok(arenaBytes() <= ordinaryArena, `the arena kept ${arenaBytes()} bytes`);
});

void test("nothing in the decoder keeps a large packet reachable once its value is dropped", async () => {
  setFlagsFromString("--expose-gc");

  const reference = decodeAndDrop();
  // A WeakRef holds its target until the job that created it ends.
  await new Promise<void>((resolve) => {
    setImmediate(resolve);
  });
  runInNewContext("gc()");
  assert.equal(reference.deref(), undefined, "the decoded packet is still reachable");
});

void test("canonical binary fast path matches exact encoding rules across edge cases", () => {
  const valid: ReadonlyArray<unknown> = [
    null,
    false,
    true,
    0,
    127,
    128,
    255,
    256,
    65_535,
    65_536,
    0xff_ff_ff_ff,
    -1,
    -32,
    -33,
    -128,
    -129,
    -32_768,
    -32_769,
    -2_147_483_648,
    1.5,
    -0.25,
    1e20,
    "",
    "hello",
    "é".repeat(100),
    `${"a".repeat(100)}\ufffd${"b".repeat(100)}`,
    { é: 1, a: 2 },
    { constructor: 1 },
    { constructor: 1, toJSON: 1 },
    Array.from({ length: 20 }, (_, i) => i),
    new Uint8Array(300).fill(7),
  ];
  for (const value of valid) {
    const encoded = encodeBinary(value);
    assert.deepEqual(decodeBinary(encoded), value);
  }

  // Force the direct writer with the same width boundaries used by the arena writer.
  const direct = encodeBinary([new Uint8Array(4096), valid]);
  const ordinary = encodeBinary(valid);
  assert.deepEqual(direct.subarray(-ordinary.length), ordinary);
  assert.equal(encodeBinaryIfFits(valid, ordinary.length - 1), undefined);
  assert.deepEqual(encodeBinaryIfFits(valid, ordinary.length), ordinary);

  const noncanonical: ReadonlyArray<Uint8Array> = [
    // Non-minimal integers
    Uint8Array.of(0xcc, 0x05),
    Uint8Array.of(0xcd, 0x00, 0x05),
    Uint8Array.of(0xce, 0x00, 0x00, 0x00, 0x05),
    Uint8Array.of(0xd0, 0xff),
    Uint8Array.of(0xd1, 0xff, 0xff),
    Uint8Array.of(0xd2, 0xff, 0xff, 0xff, 0xff),
    // Float64 encoding an integer or -0
    Uint8Array.of(0xcb, 0x3f, 0xf0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00),
    Uint8Array.of(0xcb, 0x80, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00),
    // Non-minimal str, bin, array, and fixmap
    Uint8Array.of(0xd9, 0x01, 0x61),
    Uint8Array.of(0xc5, 0x00, 0x01, 0x00),
    Uint8Array.of(0xdc, 0x00, 0x01, 0x00),
    Uint8Array.of(0x81, 0xa1, 0x61, 0x01),
    // Duplicate map keys
    Uint8Array.of(0xde, 0x00, 0x02, 0xa1, 0x61, 0x01, 0xa1, 0x61, 0x02),
    // Invalid UTF-8 in short strings: overlong 2-byte, overlong 3-byte, surrogate, > U+10FFFF, lone continuation
    Uint8Array.of(0xa2, 0xc0, 0xaf),
    Uint8Array.of(0xa3, 0xe0, 0x80, 0xaf),
    Uint8Array.of(0xa3, 0xed, 0xa0, 0x80),
    Uint8Array.of(0xa4, 0xf4, 0x90, 0x80, 0x80),
    Uint8Array.of(0xa1, 0x80),
    // Invalid UTF-8 in long (> 64 byte) string
    Uint8Array.of(0xd9, 70, ...Array.from({ length: 67 }, () => 0x61), 0xed, 0xa0, 0x80),
  ];
  for (const packet of noncanonical) {
    assert.throws(() => decodeBinary(packet), Noncanonical);
  }
});

void test("decodeBinary decodes small framed subviews zero-copy while compacting oversized slabs", () => {
  const encoded = encodeBinary({ bytes: new Uint8Array([10, 20, 30, 40]) });

  // 3-byte transport framing prefix (<= 16 bytes slack) decodes directly from the backing store.
  const framed = new Uint8Array(3 + encoded.byteLength);
  framed.set([1, 2, 0], 0);
  framed.set(encoded, 3);
  const framedDecoded = decodeBinary(framed.subarray(3));
  assert.ok(
    Predicate.hasProperty(framedDecoded, "bytes") && Predicate.isUint8Array(framedDecoded.bytes),
  );
  assert.deepEqual([...framedDecoded.bytes], [10, 20, 30, 40]);
  assert.equal(framedDecoded.bytes.buffer, framed.buffer);

  // Oversized slab (> 16 bytes slack) is copied so a small frame cannot pin a large buffer.
  const slab = new Uint8Array(4096);
  slab.set(encoded, 128);
  const slabDecoded = decodeBinary(slab.subarray(128, 128 + encoded.byteLength));
  assert.ok(
    Predicate.hasProperty(slabDecoded, "bytes") && Predicate.isUint8Array(slabDecoded.bytes),
  );
  assert.deepEqual([...slabDecoded.bytes], [10, 20, 30, 40]);
  assert.notEqual(slabDecoded.bytes.buffer, slab.buffer);
});

void test("single-pass binary codec preserves BOM, array-index key order, plain Uint8Array, and bounded fits", () => {
  const bom = "\ufeffhello";
  assert.equal(decodeBinary(encodeBinary(bom)), bom);

  const ordered = { 0: "a", 1: "b", 4_294_967_294: "c", 4_294_967_295: "d", z: "e" };
  assert.deepEqual(decodeBinary(encodeBinary(ordered)), ordered);
  assert.deepEqual(decodeBinary(encodeBinary({ a: undefined, b: [undefined, null] })), {
    a: undefined,
    b: [undefined, null],
  });

  // Reordered array-index keys and duplicate __proto__ must still fail Noncanonical.
  assert.throws(
    () =>
      decodeBinary(
        encodeBinary(
          new Map([
            ["4294967294", 1],
            ["1", 2],
          ]),
        ),
      ),
    Noncanonical,
  );
  assert.throws(
    () =>
      decodeBinary(
        encodeBinary(
          new Map([
            ["z", 1],
            ["0", 2],
          ]),
        ),
      ),
    Noncanonical,
  );
  const dupProto = Uint8Array.of(
    0xde,
    0x00,
    0x02,
    0xa9,
    ...Array.from("__proto__", (c) => c.charCodeAt(0)),
    0x01,
    0xa9,
    ...Array.from("__proto__", (c) => c.charCodeAt(0)),
    0x02,
  );
  assert.throws(() => decodeBinary(dupProto), Noncanonical);

  // Passing a Node Buffer into decodeBinary still yields plain Uint8Array payloads (not Buffer).
  const binPacket = Buffer.from(encodeBinary({ bytes: new Uint8Array([9, 8, 7]) }));
  const decodedFromBuf = decodeBinary(binPacket);
  assert.ok(
    Predicate.hasProperty(decodedFromBuf, "bytes") && Predicate.isUint8Array(decodedFromBuf.bytes),
  );
  assert.equal(decodedFromBuf.bytes.constructor, Uint8Array);
  assert.deepEqual([...decodedFromBuf.bytes], [9, 8, 7]);

  // encodeBinaryIfFits enforces exact byte bounds on both fast and fallback paths.
  const payload = { value: "x".repeat(8000), bytes: new Uint8Array(6000).fill(5) };
  const exact = encodeBinary(payload);
  assert.equal(exact.constructor, Uint8Array);
  assert.deepEqual(encodeBinaryIfFits(payload, exact.byteLength), exact);
  assert.equal(encodeBinaryIfFits(payload, exact.byteLength - 1), undefined);
  const illPayload = { text: "a\ud800b" };
  const exactIll = encodeBinary(illPayload);
  assert.deepEqual(encodeBinaryIfFits(illPayload, exactIll.byteLength), exactIll);
  assert.equal(encodeBinaryIfFits(illPayload, exactIll.byteLength - 1), undefined);

  // encodeBinaryIfFits reserves zero-initialized leading headroom on both small and 1-copy direct paths.
  const smallPayload = { tag: "ping", n: 42 };
  const smallExact = encodeBinary(smallPayload);
  const smallHeadroom = encodeBinaryIfFits(smallPayload, smallExact.byteLength, 3);
  assert.ok(smallHeadroom !== undefined);
  assert.equal(smallHeadroom.byteOffset, 3);
  assert.equal(smallHeadroom.buffer.byteLength, smallExact.byteLength + 3);
  assert.deepEqual([...new Uint8Array(smallHeadroom.buffer, 0, 3)], [0, 0, 0]);
  assert.deepEqual(smallHeadroom, smallExact);

  const largePayload = {
    _tag: "Request",
    id: 7,
    tag: "echo",
    payload: { bytes: new Uint8Array(65_536).fill(0xab) },
  };
  const largeExact = encodeBinary(largePayload);
  const largeHeadroom = encodeBinaryIfFits(largePayload, largeExact.byteLength, 3);
  assert.ok(largeHeadroom !== undefined);
  assert.equal(largeHeadroom.byteOffset, 3);
  assert.equal(largeHeadroom.buffer.byteLength, largeExact.byteLength + 3);
  assert.deepEqual([...new Uint8Array(largeHeadroom.buffer, 0, 3)], [0, 0, 0]);
  assert.deepEqual(largeHeadroom, largeExact);
  assert.equal(encodeBinaryIfFits(largePayload, largeExact.byteLength - 1, 3), undefined);
});
