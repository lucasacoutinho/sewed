import assert from "node:assert/strict";
import { test } from "node:test";
import type { Scope } from "effect";
import {
  Cause,
  Deferred,
  Effect,
  Exit,
  Fiber,
  Layer,
  Queue,
  Schema,
  SchemaGetter,
  Stream,
} from "effect";
import { Rpc, RpcGroup } from "effect/rpc";
import type { FromClientEncoded } from "effect/rpc/RpcMessage";
import { Binary, Binding } from "../lib/index.js";
import { host } from "../lib/Host.js";
import { MainContext, mainIdentity } from "../lib/RuntimeContext.js";
import { server } from "../lib/Runtime.js";
import { SewedError } from "../lib/SewedError.js";
import {
  decodeServer,
  encode,
  encodeChunks,
  maxMessageBytes,
  pair,
} from "../lib/internal/Transport.js";
import { waitUntil } from "./wait.ts";

const Item = Schema.Struct({ index: Schema.Finite, value: Schema.String });
const Protocol = RpcGroup.make(
  Rpc.make("items", {
    payload: { count: Schema.Finite, size: Schema.Finite },
    success: Item,
    error: SewedError,
    stream: true,
  }),
  Rpc.make("value", {
    payload: { size: Schema.Finite },
    success: Schema.String,
    error: SewedError,
  }),
  Rpc.make("delayed", { success: Schema.String, error: SewedError }),
);
const Items = Binding.slot("stream-transport", Protocol);
const handlers = Protocol.toLayer({
  items: ({ count, size }) =>
    Stream.range(0, count - 1).pipe(Stream.map((index) => ({ index, value: "x".repeat(size) }))),
  value: ({ size }) => Effect.succeed("x".repeat(size)),
  delayed: () => Effect.as(Effect.sleep(100), "alive"),
});
const run = <A, E>(program: Effect.Effect<A, E, MainContext | Scope.Scope>) =>
  Effect.runPromise(Effect.scoped(program).pipe(Effect.provideService(MainContext, mainIdentity)));

/** The `SewedError` a failed `Exit` carries, or `undefined` for one that did not fail typed. */
const failureOf = (exit: Exit.Exit<unknown, unknown>): SewedError | undefined => {
  if (Exit.isSuccess(exit)) {
    return undefined;
  }
  const error: unknown = Cause.squash(exit.cause);
  return error instanceof SewedError ? error : undefined;
};

const Probe = RpcGroup.make(
  Rpc.make("chunks", { success: Schema.String, stream: true }),
  Rpc.make("echo", { success: Schema.String }),
);
const probe = (stream: Stream.Stream<string, never, Scope.Scope>) =>
  Effect.gen(function* () {
    const services = yield* Layer.build(
      Probe.toLayer({ chunks: () => stream, echo: () => Effect.succeed("alive") }),
    );
    const runtime = yield* server(Probe).pipe(Effect.provideContext(services));
    const messages = yield* Queue.make<ReturnType<typeof decodeServer>>();
    const [client, connection] = pair();
    runtime.accept(connection);
    const unsubscribe = client.subscribe(
      (message) => {
        Queue.offerUnsafe(messages, decodeServer(message));
      },
      () => {},
    );
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        unsubscribe();
        client.close();
      }),
    );
    return {
      messages,
      close: () => client.close(),
      send: (message: FromClientEncoded) => client.send(encode(message)),
      request: (id: number, tag = "chunks") =>
        client.send(encode({ _tag: "Request", id, tag, payload: null, headers: [] })),
    };
  });

const jsonValues = (text: string, framed = false) => {
  const value: unknown = JSON.parse(text);
  if (framed) {
    assert.ok(
      typeof value === "object" &&
        value !== null &&
        "values" in value &&
        Array.isArray(value.values),
    );
    return Array.from<unknown>(value.values);
  }
  assert.ok(Array.isArray(value));
  return Array.from<unknown>(value);
};
void test("stream framing counts UTF-8 bytes, JSON escaping and the complete envelope", () => {
  const base = { _tag: "Chunk", requestId: String.raw`request"\😀` } as const;
  const value = '😀"\\\n'.repeat(20_000);
  const values = [value, undefined, { value }, null, value] as const;
  const frames = [...encodeChunks({ ...base, values })];
  assert.ok(frames.length > 1);
  for (const [index, frame] of frames.entries()) {
    assert.ok(Buffer.byteLength(frame.message) <= maxMessageBytes);
    assert.equal(frame.final, index === frames.length - 1);
  }
  assert.deepEqual(
    frames.flatMap((frame) => jsonValues(frame.message, true)),
    jsonValues(JSON.stringify(values)),
  );
  const custom = { toJSON: (key: string) => ({ index: key }) };
  const [indexed] = encodeChunks({ ...base, values: [custom, custom, undefined] });
  assert.ok(indexed);
  assert.deepEqual(
    JSON.parse(indexed.message).values,
    jsonValues(JSON.stringify([custom, custom, undefined])),
  );
  // Split JSON chunks must still pass original array indices to custom toJSON objects.
  const splitCustom = ["x".repeat(160 * 1024), custom, "y".repeat(160 * 1024), custom] as const;
  const splitCustomFrames = [...encodeChunks({ ...base, values: splitCustom })];
  assert.ok(splitCustomFrames.length > 1);
  assert.deepEqual(
    splitCustomFrames.flatMap((frame) => jsonValues(frame.message, true)),
    jsonValues(JSON.stringify(splitCustom)),
  );
  for (const { value: scalar, expected } of [
    { value: custom, expected: { index: "0" } },
    { value: undefined, expected: null },
    { value: { toJSON: () => undefined }, expected: null },
  ]) {
    const [frame] = encodeChunks({ ...base, values: [scalar] });
    assert.ok(frame?.final);
    assert.deepEqual(jsonValues(frame.message, true), [expected]);
  }
  const overhead = Buffer.byteLength(JSON.stringify({ ...base, values: [""] }));
  for (const unit of ["x", '😀"\\\n']) {
    const unitBytes = Buffer.byteLength(JSON.stringify(unit)) - 2;
    const available = maxMessageBytes - overhead;
    const text = unit.repeat(Math.floor(available / unitBytes)) + "x".repeat(available % unitBytes);
    const [exact] = encodeChunks({ ...base, values: [text] });
    assert.ok(exact?.final);
    assert.equal(Buffer.byteLength(exact.message), maxMessageBytes);
    assert.deepEqual(JSON.parse(exact.message).values, [text]);
    const oversized = encodeChunks({ ...base, values: [text + "x"] });
    assert.throws(
      () => oversized.next(),
      (error) => error instanceof SewedError && error.code === "Limit",
    );
  }
});

void test("flat JSON chunks split at the byte limit even when most characters need escaping", () => {
  const item = { text: "\u0000".repeat(24_000) };
  const values = [item, item] as const;
  const frames = [...encodeChunks({ _tag: "Chunk", requestId: "1", values })];
  assert.equal(frames.length, 2);
  for (const frame of frames) {
    assert.ok(Buffer.byteLength(frame.message) <= maxMessageBytes);
    assert.deepEqual(jsonValues(frame.message, true), [item]);
  }
});

void test("checking a JSON chunk does not evaluate accessors or nested serializers", () => {
  const calls: Array<string> = [];
  const item = {
    get text() {
      calls.push("getter");
      return "x".repeat(140_000);
    },
  };
  const nested = {
    value: {
      toJSON() {
        calls.push("nested");
        return 1;
      },
    },
  };
  const values = [item, nested, item] as const;
  const frames = [...encodeChunks({ _tag: "Chunk", requestId: 1, values })];
  assert.deepEqual(calls, ["getter", "nested", "getter"]);
  assert.equal(frames.length, 2);
  assert.deepEqual(JSON.parse(frames[0]!.message).values[1], { value: 1 });
});

void test("split JSON chunks visit each value once, keeping its original index and backpressure", () => {
  const calls: Array<string> = [];
  const getters: Array<number> = [];
  const values = Array.from({ length: 5 }, (_, i) => ({
    get toJSON() {
      getters.push(i);
      return (index: string) => {
        calls.push(index);
        return { index, text: "😀".repeat(35_000) };
      };
    },
  }));
  const [first, ...rest] = values;
  assert.ok(first);
  const frames = encodeChunks({ _tag: "Chunk", requestId: "1", values: [first, ...rest] });
  const initial = frames.next();
  assert.ok(!initial.done);
  assert.deepEqual(calls, ["0", "1"]);
  const all = [initial.value, ...frames];
  assert.deepEqual(calls, ["0", "1", "2", "3", "4"]);
  assert.deepEqual(getters, [0, 1, 2, 3, 4]);
  assert.equal(all.length, values.length);
  for (const [index, frame] of all.entries()) {
    assert.ok(Buffer.byteLength(frame.message) <= maxMessageBytes);
    assert.equal(frame.final, index === values.length - 1);
    const entry = jsonValues(frame.message, true)[0];
    assert.ok(typeof entry === "object" && entry !== null && "index" in entry);
    assert.equal(entry.index, String(index));
  }
});

void test(
  "split chunks wait for each acknowledgment and retain the final RPC acknowledgment",
  { timeout: 5000 },
  async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          let nextBatch = 0;
          const values = ["a", "b", "c", "d"].map((value) => value.repeat(140 * 1024));
          const connection = yield* probe(
            Stream.fromArray(values).pipe(
              Stream.concat(
                Stream.fromEffect(
                  Effect.sync(() => {
                    nextBatch++;
                    return "tail";
                  }),
                ),
              ),
            ),
          );
          connection.request(1);
          for (const [index, value] of values.entries()) {
            const packet = yield* Queue.take(connection.messages);
            assert.equal(packet._tag, "Chunk", JSON.stringify(packet).slice(0, 2000));
            if (packet._tag === "Chunk") {
              assert.deepEqual(packet.values, [value]);
            }
            yield* Effect.sleep(20);
            assert.equal(yield* Queue.size(connection.messages), 0);
            assert.equal(nextBatch, 0);
            if (index === 0) {
              connection.request(2, "echo");
              const other = yield* Queue.take(connection.messages);
              assert.deepEqual(other, {
                _tag: "Exit",
                requestId: 2,
                exit: { _tag: "Success", value: "alive" },
              });
            }
            connection.send({ _tag: "Ack", requestId: 1 });
          }
          const tail = yield* Queue.take(connection.messages);
          assert.equal(tail._tag, "Chunk");
          if (tail._tag === "Chunk") {
            assert.deepEqual(tail.values, ["tail"]);
          }
          assert.equal(nextBatch, 1);
          connection.send({ _tag: "Ack", requestId: 1 });
          const end = yield* Queue.take(connection.messages);
          assert.equal(end._tag, "Exit");
        }),
      ),
    );
  },
);

void test(
  "cancellation and disconnection release handlers waiting on a split-chunk acknowledgment",
  { timeout: 5000 },
  async () => {
    for (const action of ["interrupt", "disconnect"] as const) {
      await Effect.runPromise(
        Effect.scoped(
          Effect.gen(function* () {
            const released = yield* Deferred.make<void>();
            const resource = Effect.acquireRelease(Effect.void, () =>
              Deferred.succeed(released, undefined),
            );
            const connection = yield* probe(
              Stream.unwrap(
                Effect.as(resource, Stream.make("x".repeat(140 * 1024), "y".repeat(140 * 1024))),
              ),
            );
            connection.request(1);
            const first = yield* Queue.take(connection.messages);
            assert.equal(first._tag, "Chunk", JSON.stringify(first).slice(0, 2000));
            if (action === "disconnect") {
              connection.close();
            } else {
              connection.send({ _tag: "Interrupt", requestId: 1 });
            }
            yield* Deferred.await(released);
            if (action === "interrupt") {
              const ended = yield* Queue.take(connection.messages);
              assert.equal(ended._tag, "Exit");
              connection.request(2, "echo");
              const next = yield* Queue.take(connection.messages);
              assert.equal(next._tag, "Exit");
              if (next._tag === "Exit") {
                assert.deepEqual(next.exit, { _tag: "Success", value: "alive" });
              }
            }
          }),
        ),
      );
    }
  },
);

void test(
  "stream batches larger than the envelope limit retain every value in order",
  { timeout: 8000 },
  async () => {
    await run(
      Effect.gen(function* () {
        const owner = yield* host(Protocol, handlers);
        yield* Effect.gen(function* () {
          const client = yield* Items();
          let received = 0;
          yield* Stream.runForEach(client.items({ count: 140, size: 140 * 1024 }), (item) =>
            Effect.gen(function* () {
              assert.equal(item.index, received++);
              assert.equal(item.value, "x".repeat(140 * 1024));
              yield* Effect.sleep(1);
            }),
          );
          assert.equal(received, 140);
          assert.equal(yield* client.value({ size: 1 }), "x");
        }).pipe(Effect.provide(Binding.layer([Binding.to(Items, owner)])));
      }),
    );
  },
);

void test(
  "oversized response values fail their request while the same client remains usable",
  { timeout: 8000 },
  async () => {
    await run(
      Effect.gen(function* () {
        const owner = yield* host(Protocol, handlers);
        yield* Effect.gen(function* () {
          const client = yield* Items();
          const unary = yield* Effect.exit(client.value({ size: 256 * 1024 }));
          const unaryError = failureOf(unary);
          assert.equal(unaryError?.code, "Unknown", String(unaryError ?? unary));
          assert.equal(unaryError?.reason, "transport/answer-over-limit");
          assert.equal(yield* client.value({ size: 2 }), "xx");
          const stream = yield* Effect.exit(
            Stream.runDrain(client.items({ count: 1, size: 256 * 1024 })),
          );
          const streamError = failureOf(stream);
          assert.equal(streamError?.code, "Unknown", String(streamError ?? stream));
          assert.equal(streamError?.reason, "transport/answer-over-limit");
          assert.equal(yield* client.value({ size: 3 }), "xxx");
        }).pipe(Effect.provide(Binding.layer([Binding.to(Items, owner)])));
      }),
    );
  },
);

void test(
  "an oversized stream value releases its handler, so the owner outlasts its concurrency",
  { timeout: 15_000 },
  async () => {
    const Oversized = RpcGroup.make(
      Rpc.make("huge", { success: Schema.String, error: SewedError, stream: true }),
      Rpc.make("tiny", { success: Schema.String, error: SewedError }),
    );
    const Slot = Binding.slot("stream-transport-oversized", Oversized);
    const counts = { started: 0, finalized: 0 };
    // More than the owner's 32 concurrent handlers: a handler left parked on its value's
    // acknowledgment holds its permit, and the 33rd call would never start.
    const calls = 40;
    await run(
      Effect.gen(function* () {
        const owner = yield* host(
          Oversized,
          Oversized.toLayer({
            huge: () =>
              Stream.fromEffect(
                Effect.sync(() => {
                  counts.started++;
                  return "x".repeat(maxMessageBytes);
                }),
              ).pipe(
                Stream.ensuring(
                  Effect.sync(() => {
                    counts.finalized++;
                  }),
                ),
              ),
            tiny: () => Effect.succeed("alive"),
          }),
        );
        yield* Effect.gen(function* () {
          const client = yield* Slot();
          for (let call = 0; call < calls; call++) {
            const exit = yield* Effect.exit(Stream.runDrain(client.huge())).pipe(
              Effect.timeoutOption("3 seconds"),
            );
            assert.ok(exit._tag === "Some", `call ${call} never answered`);
            const error = exit._tag === "Some" ? failureOf(exit.value) : undefined;
            assert.equal(error?.reason, "transport/answer-over-limit", String(error));
          }
          yield* Effect.promise(() =>
            waitUntil(() => counts.finalized === calls, "every handler to finalize"),
          );
          assert.equal(counts.started, calls);
          assert.equal(yield* client.tiny().pipe(Effect.timeout("3 seconds")), "alive");
        }).pipe(Effect.provide(Binding.layer([Binding.to(Slot, owner)])));
      }),
    );
  },
);

void test(
  "a forwarded oversized response does not fail an unrelated concurrent request",
  { timeout: 5000 },
  async () => {
    await run(
      Effect.gen(function* () {
        const owner = yield* host(Protocol, handlers);
        const forwarding = Protocol.toLayer(
          Effect.gen(function* () {
            const client = yield* Items();
            return {
              items: (payload) => client.items(payload),
              value: (payload) => client.value(payload),
              delayed: () => client.delayed(),
            };
          }),
        ).pipe(Layer.provide(Binding.layer([Binding.to(Items, owner)])));
        const relay = yield* host(Protocol, forwarding);
        yield* Effect.gen(function* () {
          const client = yield* Items();
          const concurrent = yield* client.delayed().pipe(Effect.forkScoped);
          const failure = yield* Effect.exit(
            Stream.runDrain(client.items({ count: 1, size: 256 * 1024 })),
          );
          const error = failureOf(failure);
          assert.equal(error?.code, "Unknown", String(error ?? failure));
          assert.equal(error?.reason, "transport/answer-over-limit");
          assert.equal(yield* Fiber.join(concurrent), "alive");
          assert.equal(yield* client.value({ size: 1 }), "x");
        }).pipe(Effect.provide(Binding.layer([Binding.to(Items, relay)])));
      }),
    );
  },
);

for (const encoding of ["json", "binary"] as const) {
  for (const completion of ["deliver", "scope-close"] as const) {
    void test(`${encoding} suspended response decoding preserves request isolation and ${completion}`, async () => {
      await run(
        Effect.gen(function* () {
          const decoding = yield* Deferred.make<void>();
          const gate = yield* Deferred.make<void>();
          let finalized = 0;
          const Value = Schema.String.pipe(
            Schema.decodeTo(Schema.String, {
              decode: SchemaGetter.transformEffect((value) =>
                value === "first"
                  ? Deferred.succeed(decoding, undefined).pipe(
                      Effect.andThen(Deferred.await(gate)),
                      Effect.as(value.toUpperCase()),
                      Effect.ensuring(
                        Effect.sync(() => {
                          finalized++;
                        }),
                      ),
                    )
                  : Effect.succeed(value.toUpperCase()),
              ),
              encode: SchemaGetter.passthrough(),
            }),
          );
          const base = RpcGroup.make(
            Rpc.make("values", { success: Value, error: SewedError, stream: true }),
            Rpc.make("single", { success: Value, error: SewedError }),
            Rpc.make("echo", { success: Schema.String, error: SewedError }),
          );
          const protocol = encoding === "binary" ? Binary.protocol(base) : base;
          const slot = Binding.slot(`response-decoding/${encoding}/${completion}`, protocol);
          const owner = yield* host(
            protocol,
            protocol.toLayer({
              values: () => Stream.make("first", "second", "third"),
              single: () => Effect.succeed("first"),
              echo: () => Effect.succeed("alive"),
            }),
          );
          yield* Effect.gen(function* () {
            yield* Effect.scoped(
              Effect.gen(function* () {
                const client = yield* Binding.client(slot);
                const stream = yield* Stream.runCollect(client.values()).pipe(Effect.forkScoped);
                yield* Deferred.await(decoding);
                assert.equal(yield* client.echo(), "alive");
                if (completion === "deliver") {
                  yield* Deferred.succeed(gate, undefined);
                  assert.deepEqual(yield* Fiber.join(stream), ["FIRST", "SECOND", "THIRD"]);
                }
              }),
            );
            assert.equal(finalized, 1);
            const unaryDecoding = yield* Deferred.make<void>();
            const unaryGate = yield* Deferred.make<void>();
            let unaryFinalized = 0;
            const UnaryValue = Schema.String.pipe(
              Schema.decodeTo(Schema.String, {
                decode: SchemaGetter.transformEffect((value) =>
                  Deferred.succeed(unaryDecoding, undefined).pipe(
                    Effect.andThen(Deferred.await(unaryGate)),
                    Effect.as(value.toUpperCase()),
                    Effect.ensuring(
                      Effect.sync(() => {
                        unaryFinalized++;
                      }),
                    ),
                  ),
                ),
                encode: SchemaGetter.passthrough(),
              }),
            );
            const unaryBase = RpcGroup.make(
              Rpc.make("single", { success: UnaryValue, error: SewedError }),
              Rpc.make("echo", { success: Schema.String, error: SewedError }),
            );
            const unaryProtocol = encoding === "binary" ? Binary.protocol(unaryBase) : unaryBase;
            const unarySlot = Binding.slot(
              `unary-decoding/${encoding}/${completion}`,
              unaryProtocol,
            );
            const unaryOwner = yield* host(
              unaryProtocol,
              unaryProtocol.toLayer({
                single: () => Effect.succeed("first"),
                echo: () => Effect.succeed("alive"),
              }),
            );
            yield* Effect.scoped(
              Effect.gen(function* () {
                const client = yield* Binding.client(unarySlot);
                const call = yield* client.single().pipe(Effect.forkScoped);
                yield* Deferred.await(unaryDecoding);
                assert.equal(yield* client.echo(), "alive");
                if (completion === "deliver") {
                  yield* Deferred.succeed(unaryGate, undefined);
                  assert.equal(yield* Fiber.join(call), "FIRST");
                }
              }),
            ).pipe(Effect.provide(Binding.layer([Binding.to(unarySlot, unaryOwner)])));
            assert.equal(unaryFinalized, 1);
            const later = yield* Binding.client(slot);
            assert.equal(yield* later.echo(), "alive");
          }).pipe(Effect.provide(Binding.layer([Binding.to(slot, owner)])));
        }),
      );
    });
  }
}
