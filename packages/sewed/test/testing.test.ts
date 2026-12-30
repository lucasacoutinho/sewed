import { isMap, isSet } from "node:util/types";
import assert from "node:assert/strict";
import { test } from "node:test";
import { Binary, Binding, Capability, SewedError } from "@sewed/core";
import { host, main, layer as testingLayer, client as testingClient } from "@sewed/core/testing";
import {
  Cause,
  Context,
  Effect,
  Exit,
  Fiber,
  Layer,
  Schema,
  SchemaGetter,
  SchemaIssue,
  SchemaTransformation,
  Stream,
} from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

class Rejected extends Schema.TaggedError<Rejected>()("TestingRejected", {
  message: Schema.String,
}) {}

const Protocol = RpcGroup.make(
  Rpc.make("echo", {
    payload: { value: Schema.String },
    success: Schema.String,
  }),
  Rpc.make("reject", { error: Rejected }),
  Rpc.make("status", {
    success: Schema.Struct({
      active: Schema.Finite,
      released: Schema.Finite,
      alive: Schema.Boolean,
    }),
  }),
  Rpc.make("events", { success: Schema.Finite, stream: true }),
);
const Tasks = Binding.slot("testing", Protocol);

class Business extends Context.Service<Business, { readonly prefix: string }>()(
  "testing/Business",
) {}

const business = Layer.succeed(Business, { prefix: "business" });

const fixture = () => {
  let active = 0;
  let released = 0;
  let ownerReleased = false;

  const handlers = Protocol.toLayer(
    Effect.gen(function* () {
      const service = yield* Business;
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          ownerReleased = true;
        }),
      );
      return {
        echo: ({ value }) => Effect.succeed(`${service.prefix}:${value}`),
        reject: () => Effect.fail(new Rejected({ message: "typed failure" })),
        status: () => Effect.succeed({ active, released, alive: !ownerReleased }),
        events: () =>
          Stream.unwrap(
            Effect.acquireRelease(
              Effect.sync(() => {
                active += 1;
              }),
              () =>
                Effect.sync(() => {
                  active -= 1;
                  released += 1;
                }),
            ).pipe(Effect.map(() => Stream.never)),
          ),
      };
    }),
  );

  return {
    handlers,
    ownerReleased: () => ownerReleased,
  };
};

void test("Testing.host exposes a real in-process owner through public modules", async () => {
  const current = fixture();
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const owner = yield* host(Protocol, current.handlers);
        yield* Effect.gen(function* () {
          const client = yield* Tasks();
          assert.equal(yield* client.echo({ value: "host" }), "business:host");
        }).pipe(Effect.provide(Binding.layer([Binding.to(Tasks, owner)])));
      }).pipe(Effect.provide(Layer.provideMerge(main, business))),
    ),
  );
});

void test("Testing.layer runs successful and typed-error calls through the public RPC path", async () => {
  const current = fixture();
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const client = yield* Tasks();
        assert.equal(yield* client.echo({ value: "call" }), "business:call");
        const error = yield* client.reject().pipe(Effect.flip);
        assert.ok(Schema.is(Rejected)(error));
      }).pipe(Effect.provide(Layer.provideMerge(testingLayer(Tasks, current.handlers), business))),
    ),
  );
});

void test("stream interruption releases a handler while the in-process owner stays usable", async () => {
  const current = fixture();
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const client = yield* Tasks();
        const pending = yield* client.events().pipe(Stream.runDrain, Effect.forkScoped);
        let status = yield* client.status();
        for (let attempt = 0; attempt < 100 && status.active === 0; attempt += 1) {
          yield* Effect.sleep(10);
          status = yield* client.status();
        }
        assert.equal(status.active, 1);

        yield* Fiber.interrupt(pending);
        status = yield* client.status();
        for (let attempt = 0; attempt < 100 && status.released === 0; attempt += 1) {
          yield* Effect.sleep(10);
          status = yield* client.status();
        }
        assert.equal(status.active, 0);
        assert.equal(status.released, 1);
        assert.equal(status.alive, true);
        assert.equal(
          yield* client.echo({ value: "after cancellation" }),
          "business:after cancellation",
        );
      }).pipe(Effect.provide(Layer.provideMerge(testingLayer(Tasks, current.handlers), business))),
    ),
  );
});

void test("Testing.layer releases its handler layer when the surrounding scope closes", async () => {
  const current = fixture();
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const client = yield* Tasks();
        assert.equal(yield* client.echo({ value: "cleanup" }), "business:cleanup");
      }).pipe(Effect.provide(Layer.provideMerge(testingLayer(Tasks, current.handlers), business))),
    ),
  );
  assert.equal(current.ownerReleased(), true);
});

void test("Testing.client serves a capability over the real JSON path, and refuses what fromHandlers accepts", async () => {
  const Strict = Capability.define(
    "strict",
    RpcGroup.make(Rpc.make("value", { success: Schema.Literal("ok") })),
  );
  const lying = (implement: typeof Strict.protocol.toLayer) =>
    implement({
      value: (): Effect.Effect<"ok"> => {
        // @ts-expect-error The handler deliberately violates the declared success schema.
        return Effect.succeed("not ok");
      },
    });
  const honest = (implement: typeof Strict.protocol.toLayer) =>
    implement({ value: () => Effect.succeed("ok" as const) });
  const program = Effect.gen(function* () {
    const strict = yield* Strict;
    return yield* strict.value();
  });

  const inProcess = await Effect.runPromiseExit(
    program.pipe(Effect.provide(Capability.fromHandlers(Strict, lying))),
  );
  assert.ok(
    Exit.isSuccess(inProcess),
    "fromHandlers proves behaviour only: the value is not encoded",
  );

  const overWire = await Effect.runPromiseExit(
    Effect.scoped(program.pipe(Effect.provide(testingClient(Strict, lying)))),
  );
  assert.ok(Exit.isFailure(overWire), "Testing.client proves the host's own values encode");
  const overWireCause = Exit.isFailure(overWire) ? overWire.cause : Cause.empty;
  // The owner's own encode of the response against the success schema is what refuses "not ok".
  // It reaches the caller as a defect (Cause.hasDies), not as a typed protocol failure, so a
  // consumer who sees this test learns that shape too: assert on the schema's own rejection
  // text, not on an incidental string any transport failure would also carry.
  assert.ok(
    Cause.hasDies(overWireCause) && !Cause.hasFails(overWireCause),
    "a host value its own success schema forbids dies rather than failing typed",
  );
  assert.match(Cause.pretty(overWireCause), /Expected "ok"/);

  // The control: the same program, over the same Testing.client composition, with a host whose
  // value the schema accepts. This rules out "Testing.client is simply broken" as the reason the
  // lying host's call above failed.
  const honestWire = await Effect.runPromiseExit(
    Effect.scoped(program.pipe(Effect.provide(testingClient(Strict, honest)))),
  );
  assert.ok(Exit.isSuccess(honestWire), "Testing.client succeeds when the host's value encodes");
  const honestValue = Exit.isSuccess(honestWire) ? honestWire.value : undefined;
  assert.equal(honestValue, "ok");
});

void test("a payload the client's own schema refuses fails Protocol, naming the operation and the path, before the host runs", async () => {
  const Strict = Capability.define(
    "strict-payload",
    RpcGroup.make(Rpc.make("value", { payload: { name: Schema.String }, success: Schema.String })),
  );
  let calls = 0;
  const handlers = Strict.protocol.toLayer({
    value: ({ name }) => {
      calls += 1;
      return Effect.succeed(name);
    },
  });

  const error = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const strict = yield* Strict;
        // @ts-expect-error Exercise invalid input that JavaScript callers can supply.
        return yield* strict.value({ name: undefined }).pipe(Effect.flip);
      }).pipe(Effect.provide(testingClient(Strict, handlers))),
    ),
  );
  assert.ok(error instanceof SewedError);
  assert.equal(error.code, "Protocol");
  assert.match(error.message, /^value: /);
  assert.match(error.message, /\["name"\]/);
  assert.equal(calls, 0, "the host never ran for a payload its own client already refused");
});

void test("a payload the client's own schema refuses fails Protocol on a stream-shaped operation, naming the operation and the path, before the host runs", async () => {
  const Strict = Capability.define(
    "strict-stream-payload",
    RpcGroup.make(
      Rpc.make("events", {
        payload: { filter: Schema.String },
        success: Schema.Finite,
        stream: true,
      }),
    ),
  );
  let calls = 0;
  const handlers = Strict.protocol.toLayer({
    events: () => {
      calls += 1;
      return Stream.make(1, 2, 3);
    },
  });

  const error = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const strict = yield* Strict;
        // Bypassing the payload's own type is the point, exactly as the Effect-shaped refusal
        // test above does: a stream-shaped operation's payload is checked eagerly, before the
        // Stream value even exists, so the refusal must surface as a typed Stream.fail, not a
        // thrown exception.
        return yield* (
          strict
            // @ts-expect-error Exercise invalid input that JavaScript callers can supply.
            .events({ filter: undefined })
            .pipe(Stream.runCollect, Effect.flip)
        );
      }).pipe(Effect.provide(testingClient(Strict, handlers))),
    ),
  );
  assert.ok(error instanceof SewedError);
  assert.equal(error.code, "Protocol");
  assert.match(error.message, /^events: /);
  assert.match(error.message, /\["filter"\]/);
  assert.equal(calls, 0, "the host never ran for a payload its own client already refused");
});

void test("a refusal names the schema it violated when the schema carries a title or identifier, and keeps the issue as its cause", async () => {
  // A `Schema.declare` with no annotation formats as the generic "Expected <Declaration>"; one
  // with an `identifier` (a `Schema.Class` reads the same way) should name itself instead.
  const Identified = Schema.declare((value): value is Map<unknown, unknown> =>
    isMap(value),
  ).annotate({ identifier: "AnIdentifiedPayload" });
  const Strict = Capability.define(
    "strict-identified-payload",
    RpcGroup.make(Rpc.make("value", { payload: { data: Identified }, success: Schema.String })),
  );
  const handlers = Strict.protocol.toLayer({
    value: () => Effect.succeed("ok"),
  });

  const error = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const strict = yield* Strict;
        // @ts-expect-error Exercise invalid input that JavaScript callers can supply.
        return yield* strict.value({ data: "not a map" }).pipe(Effect.flip);
      }).pipe(Effect.provide(testingClient(Strict, handlers))),
    ),
  );
  assert.ok(error instanceof SewedError);
  assert.equal(error.code, "Protocol");
  assert.match(error.message, /^value: /);
  assert.match(error.message, /AnIdentifiedPayload/);
  assert.ok(error.cause !== undefined, "the schema issue is retained as the cause");
});

void test("a refusal names a titled Schema.Class field, read back from the declaring struct's own property signature", async () => {
  class Point extends Schema.Class<Point>("Point")({ x: Schema.Finite, y: Schema.Finite }) {}
  const TitledPoint = Point.annotate({ title: "A titled point" });
  const Strict = Capability.define(
    "strict-titled-class-payload",
    RpcGroup.make(Rpc.make("value", { payload: { data: TitledPoint }, success: Schema.String })),
  );
  const handlers = Strict.protocol.toLayer({
    value: () => Effect.succeed("ok"),
  });

  const error = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const strict = yield* Strict;
        // @ts-expect-error Exercise invalid input that JavaScript callers can supply.
        return yield* strict.value({ data: "not a point" }).pipe(Effect.flip);
      }).pipe(Effect.provide(testingClient(Strict, handlers))),
    ),
  );
  assert.ok(error instanceof SewedError);
  assert.equal(error.code, "Protocol");
  assert.match(error.message, /^value: /);
  assert.match(error.message, /A titled point/);
  assert.ok(error.cause !== undefined, "the schema issue is retained as the cause");
});

void test("a refusal whose name comes from a titled struct around an untitled Schema.declare field prefixes the struct's name, and never shows the formatter's placeholder", async () => {
  // The struct's own title is the nearest named ANCESTOR, not the leaf's own name — the untitled
  // `Schema.declare` that actually failed has no name of its own anywhere in the tree, so the
  // formatter's placeholder reads as the honest generic phrase; the struct's name still prefixes the message,
  // exactly once. (A titled struct around a *titled* declare field is the next test: there, the
  // leaf's own name fills the placeholder instead, and the two names differ.)
  const Bare = Schema.declare((value): value is Map<unknown, unknown> => isMap(value));
  const Container = Schema.Struct({ inner: Bare }).annotate({ title: "A titled container" });
  const Strict = Capability.define(
    "strict-titled-container-field",
    RpcGroup.make(Rpc.make("value", { payload: { data: Container }, success: Schema.String })),
  );
  const handlers = Strict.protocol.toLayer({
    value: () => Effect.succeed("ok"),
  });

  const error = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const strict = yield* Strict;
        // @ts-expect-error Exercise invalid input that JavaScript callers can supply.
        return yield* strict.value({ data: { inner: "not a map" } }).pipe(Effect.flip);
      }).pipe(Effect.provide(testingClient(Strict, handlers))),
    ),
  );
  assert.ok(error instanceof SewedError);
  assert.equal(error.code, "Protocol");
  assert.equal(
    error.message,
    'value: A titled container: Expected a value of the declared type\n  at ["data"]["inner"]',
  );
  assert.ok(error.cause !== undefined, "the schema issue is retained as the cause");
});

void test("a refusal whose name comes from a titled Schema.declare field under a separately titled struct names the leaf's own schema, not the struct around it", async () => {
  // The bug this pins: `refusalMessage` substituted the nearest named ANCESTOR into the leaf's own
  // `Expected …` text, so a *titled* declare field under a titled struct read as `"value: Expected
  // A titled container"` — the struct's name standing in for the declare's own, different name.
  // Fixed, the substitution comes from the failing leaf itself; the struct's name still prefixes
  // the message, since the two names differ.
  const Bare = Schema.declare((value): value is Map<unknown, unknown> => isMap(value));
  const Container = Schema.Struct({
    inner: Bare.annotate({ title: "A titled map" }),
  }).annotate({ title: "A titled container" });
  const Strict = Capability.define(
    "strict-titled-declare-under-titled-container",
    RpcGroup.make(Rpc.make("value", { payload: { data: Container }, success: Schema.String })),
  );
  const handlers = Strict.protocol.toLayer({
    value: () => Effect.succeed("ok"),
  });

  const error = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const strict = yield* Strict;
        // @ts-expect-error Exercise invalid input that JavaScript callers can supply.
        return yield* strict.value({ data: { inner: "not a map" } }).pipe(Effect.flip);
      }).pipe(Effect.provide(testingClient(Strict, handlers))),
    ),
  );
  assert.ok(error instanceof SewedError);
  assert.equal(error.code, "Protocol");
  assert.equal(
    error.message,
    'value: A titled container: Expected A titled map\n  at ["data"]["inner"]',
  );
  assert.ok(error.cause !== undefined, "the schema issue is retained as the cause");
});

void test("Testing.client accepts the bare handlers Layer and passes onConnect through", async () => {
  const Calculator = Capability.define(
    "calculator",
    RpcGroup.make(
      Rpc.make("double", { payload: { value: Schema.Finite }, success: Schema.Finite }),
    ),
  );
  const handlers = Calculator.protocol.toLayer({
    double: ({ value }) => Effect.succeed(value * 2),
  });
  let connects = 0;
  const results = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const calculator = yield* Calculator;
        const first = yield* calculator.double({ value: 1 });
        const second = yield* calculator.double({ value: 2 });
        return [first, second];
      }).pipe(
        Effect.provide(
          testingClient(Calculator, handlers, {
            onConnect: () => {
              connects += 1;
            },
          }),
        ),
      ),
    ),
  );
  assert.deepEqual(results, [2, 4]);
  assert.equal(connects, 1, "two calls under one scope share one connection");
});

void test("a refusal over a union of an untitled and a titled declaration names neither member for the other", async () => {
  const Bare = Schema.declare((value): value is Map<unknown, unknown> => isMap(value));
  const Holder = Schema.Struct({
    inner: Schema.Union([Bare, Bare.annotate({ title: "A titled map" })]),
  }).annotate({ title: "A titled union holder" });
  const Strict = Capability.define(
    "strict-union-of-declarations",
    RpcGroup.make(Rpc.make("value", { payload: { data: Holder }, success: Schema.String })),
  );
  const handlers = Strict.protocol.toLayer({ value: () => Effect.succeed("ok") });
  const error = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const strict = yield* Strict;
        // @ts-expect-error Exercise invalid input that JavaScript callers can supply.
        return yield* strict.value({ data: { inner: 42 } }).pipe(Effect.flip);
      }).pipe(Effect.provide(testingClient(Strict, handlers))),
    ),
  );
  assert.ok(error instanceof SewedError);
  assert.equal(error.code, "Protocol");
  assert.doesNotMatch(error.message, /<Declaration>/);
  assert.ok(
    error.message.split("A titled map").length - 1 <= 1,
    `the titled member's name appears at most once: ${error.message}`,
  );
  assert.match(error.message, /a value of the declared type/);
});

void test("a refusal over a union whose two members share one identifier names it once, not as a duplicate prefix", async () => {
  // The bug this pins: `nameOfIssue`'s `AnyOf` branch joined every member's name with `" | "`
  // without deduplicating, so two members carrying the SAME identifier read as a nonsensical
  // `"SharedThing | SharedThing"` prefix beside a body that already names it plainly once.
  const BareMap = Schema.declare((value): value is Map<unknown, unknown> => isMap(value));
  const BareSet = Schema.declare((value): value is Set<unknown> => isSet(value));
  const SharedName = Schema.Union([
    BareMap.annotate({ identifier: "SharedThing" }),
    BareSet.annotate({ identifier: "SharedThing" }),
  ]);
  const Strict = Capability.define(
    "strict-shared-identifier-union",
    RpcGroup.make(Rpc.make("value", { payload: { data: SharedName }, success: Schema.String })),
  );
  const handlers = Strict.protocol.toLayer({ value: () => Effect.succeed("ok") });

  const error = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const strict = yield* Strict;
        // @ts-expect-error Exercise invalid input that JavaScript callers can supply.
        return yield* strict.value({ data: 42 }).pipe(Effect.flip);
      }).pipe(Effect.provide(testingClient(Strict, handlers))),
    ),
  );
  assert.ok(error instanceof SewedError);
  assert.equal(error.code, "Protocol");
  assert.doesNotMatch(error.message, /SharedThing \| SharedThing/);
  assert.doesNotMatch(error.message, / \| /);
  assert.match(error.message, /SharedThing/);
});

void test("a refusal over a union whose two untitled members share one field-level name substitutes it for every placeholder, not the generic phrase", async () => {
  // The bug this pins: `refusalMessage` only substituted a leaf's own name when the raw text held
  // exactly one `<Declaration>` placeholder, so two members that legitimately share the SAME
  // single name (both carrying the identical `title`, here) still fell back to the uninformative
  // generic phrase for both, purely because there were two placeholders to fill, not one.
  const BareMap = Schema.declare((value): value is Map<unknown, unknown> => isMap(value));
  const BareSet = Schema.declare((value): value is Set<unknown> => isSet(value));
  const SharedTitle = Schema.Union([
    BareMap.annotate({ title: "Item" }),
    BareSet.annotate({ title: "Item" }),
  ]);
  const Strict = Capability.define(
    "strict-shared-title-union",
    RpcGroup.make(Rpc.make("value", { payload: { data: SharedTitle }, success: Schema.String })),
  );
  const handlers = Strict.protocol.toLayer({ value: () => Effect.succeed("ok") });

  const error = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const strict = yield* Strict;
        // @ts-expect-error Exercise invalid input that JavaScript callers can supply.
        return yield* strict.value({ data: 42 }).pipe(Effect.flip);
      }).pipe(Effect.provide(testingClient(Strict, handlers))),
    ),
  );
  assert.ok(error instanceof SewedError);
  assert.equal(error.code, "Protocol");
  assert.doesNotMatch(error.message, /<Declaration>/);
  assert.doesNotMatch(error.message, /a value of the declared type/);
  assert.equal(error.message.split("Item").length - 1, 2, "both placeholders name the shared leaf");
});

/** A string schema one direction refuses when the value is `"bad"`: decode or encode. */
const refusing = (direction: "decode" | "encode") => {
  const check = (value: string) =>
    value === "bad"
      ? Effect.fail(new SchemaIssue.InvalidValue({ message: `refused on ${direction}` }, value))
      : Effect.succeed(value);
  return Schema.String.pipe(
    Schema.decodeTo(
      Schema.String,
      SchemaTransformation.transformEffect({
        decode: direction === "decode" ? check : Effect.succeed,
        encode: direction === "encode" ? check : Effect.succeed,
      }),
    ),
  );
};

void test("the client's refusal of a host's answer or stream value says the host ran; its refusal of its own payload or of a failure does not", async () => {
  const Refusing = Capability.define(
    "testing-answer-refused",
    RpcGroup.make(
      Rpc.make("answer", { success: refusing("decode") }),
      Rpc.make("values", { success: refusing("decode"), stream: true }),
      Rpc.make("fails", { error: refusing("decode") }),
      Rpc.make("send", { payload: { value: refusing("encode") }, success: Schema.String }),
    ),
  );
  let ran = 0;
  const handlers = Refusing.protocol.toLayer({
    answer: () => Effect.sync(() => (ran++, "bad")),
    values: () =>
      Stream.fromIterable(["good", "bad"]).pipe(Stream.tap(() => Effect.sync(() => ran++))),
    fails: () => Effect.suspend(() => (ran++, Effect.fail("bad"))),
    send: () => Effect.sync(() => (ran++, "sent")),
  });
  const { answer, values, fails, send, beside } = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const refusing = yield* Refusing;
        const answer = yield* refusing.answer().pipe(Effect.flip);
        const values = yield* refusing.values().pipe(Stream.runCollect, Effect.flip);
        const fails = yield* refusing.fails().pipe(Effect.flip);
        const send = yield* refusing.send({ value: "bad" }).pipe(Effect.flip);
        const beside = yield* refusing.send({ value: "good" });
        return { answer, values, fails, send, beside };
      }).pipe(Effect.provide(testingClient(Refusing, handlers))),
    ),
  );
  for (const error of [answer, values]) {
    assert.ok(error instanceof SewedError);
    assert.equal(error.code, "Protocol");
    assert.equal(error.reason, "transport/answer-refused");
  }
  // A refused typed error claims nothing: on an operation whose error schema does not admit a
  // SewedError, the transport's own typed failure is refused at the same place, and for that one
  // the host may never have run.
  assert.ok(fails instanceof SewedError);
  assert.equal(fails.code, "Protocol");
  assert.equal(fails.reason, undefined);
  // The caller's own payload never left: no reason, and the handler did not run for it.
  assert.ok(send instanceof SewedError);
  assert.equal(send.code, "Protocol");
  assert.equal(send.reason, undefined);
  assert.equal(beside, "sent");
  // `answer` and `fails` once, `values` twice, and the one `send` whose payload encoded.
  assert.equal(ran, 5);
});

for (const encoding of ["json", "binary"] as const) {
  void test(`${encoding} operation adapters distinguish each input from an undecodable answer`, async () => {
    const Result = Schema.String.pipe(
      Schema.decodeTo(Schema.Finite, {
        decode: SchemaGetter.transform(Number),
        encode: SchemaGetter.transform((value) => (value === 1 ? "invalid" : String(value))),
      }),
    );
    const group = RpcGroup.make(
      Rpc.make("answer", {
        payload: { value: Schema.Finite },
        success: Result,
        error: SewedError,
      }),
      Rpc.make("values", {
        payload: { value: Schema.Finite },
        success: Result,
        error: SewedError,
        stream: true,
      }),
    );
    const protocol = encoding === "binary" ? Binary.protocol(group) : group;
    const slot = Binding.slot(`operation-adapters/${encoding}`, protocol);
    const handled: Array<string> = [];
    const handlers = protocol.toLayer({
      answer: ({ value }) =>
        Effect.sync(() => {
          handled.push(`answer:${value}`);
          return value;
        }),
      values: ({ value }) =>
        Stream.fromEffect(
          Effect.sync(() => {
            handled.push(`values:${value}`);
            return value;
          }),
        ).pipe(Stream.concat(Stream.make(value + 1))),
    });
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const client = yield* Binding.deferred(slot);
          const payload = yield* Effect.flip(client.answer({ value: Number.NaN }));
          assert.equal(payload.code, "Protocol");
          assert.equal(payload.reason, undefined);
          const answer = yield* Effect.flip(client.answer({ value: 1 }));
          assert.equal(answer.code, "Protocol");
          assert.equal(answer.reason, "transport/answer-refused");
          assert.equal(yield* client.answer({ value: 3 }), 3);
          const streamPayload = yield* Effect.flip(
            Stream.runCollect(client.values({ value: Number.POSITIVE_INFINITY })),
          );
          assert.equal(streamPayload.code, "Protocol");
          assert.equal(streamPayload.reason, undefined);
          const streamAnswer = yield* Effect.flip(Stream.runCollect(client.values({ value: 1 })));
          assert.equal(streamAnswer.code, "Protocol");
          assert.equal(streamAnswer.reason, "transport/answer-refused");
          assert.deepEqual(yield* Stream.runCollect(client.values({ value: 3 })), [3, 4]);
          assert.deepEqual(handled, ["answer:1", "answer:3", "values:1", "values:3"]);
        }).pipe(Effect.provide(testingLayer(slot, handlers))),
      ),
    );
  });
}
