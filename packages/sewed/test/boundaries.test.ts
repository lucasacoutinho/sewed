import assert from "node:assert/strict";
import { test } from "node:test";
import { Deferred, Effect, Exit, Fiber, Layer, Schema, Scope, Stream } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";
import { Binding } from "../lib/index.js";
import { entry as workerEntry, spawn as workerSpawn } from "../lib/WorkerHost.js";
import { host } from "../lib/Host.js";
import { MainContext, mainIdentity } from "../lib/RuntimeContext.js";
import { clientProtocol } from "../lib/internal/ClientProtocol.js";
import { decodeClient, encode, maxMessageBytes } from "../lib/internal/Transport.js";
import { Protocol, Rejected } from "./protocol.mjs";

const ignore = () => {};

const Tasks = Binding.slot("tasks", Protocol);
const entry = workerEntry(new URL("./worker.mjs", import.meta.url), Protocol);
const run = <A, E>(program: Effect.Effect<A, E, MainContext | Scope.Scope>) =>
  Effect.runPromise(Effect.scoped(program).pipe(Effect.provideService(MainContext, mainIdentity)));

void test(
  "bindings use distinct real worker owners and preserve streamed results",
  { timeout: 15_000 },
  async () => {
    await run(
      Effect.gen(function* () {
        const first = yield* workerSpawn(entry);
        const second = yield* workerSpawn(entry);
        const Other = Binding.slot("other", Protocol);
        yield* Effect.gen(function* () {
          const firstClient = yield* Tasks();
          const secondClient = yield* Other();
          const a = yield* firstClient.info();
          const b = yield* secondClient.info();
          assert.ok(a.thread > 0);
          assert.equal(a.alive, true);
          assert.equal(b.alive, true);
          assert.ok(b.thread > 0);
          assert.notEqual(a.thread, b.thread);
          assert.equal(
            yield* firstClient.echo({ value: "over the boundary" }),
            "over the boundary",
          );
          const error = yield* firstClient.reject().pipe(Effect.flip);
          assert.ok(Schema.is(Rejected)(error));
          assert.equal(error.message, "typed failure");
          const values = yield* firstClient.events().pipe(Stream.take(3), Stream.runCollect);
          assert.deepEqual(values, [0, 1, 2]);
        }).pipe(
          Effect.provide(Binding.layer([Binding.to(Tasks, first), Binding.to(Other, second)])),
        );
      }),
    );
  },
);

void test(
  "interruption reaches the worker and releases the handler without killing its owner",
  { timeout: 15_000 },
  async () => {
    await run(
      Effect.gen(function* () {
        const worker = yield* workerSpawn(entry);
        yield* Effect.gen(function* () {
          const client = yield* Tasks();
          const pending = yield* client.wait({ milliseconds: 10_000 }).pipe(Effect.forkScoped);
          let active = 0;
          for (let i = 0; i < 100 && active === 0; i++) {
            active = (yield* client.info()).active;
            if (!active) {
              yield* Effect.sleep(10);
            }
          }
          assert.equal(active, 1);
          yield* Fiber.interrupt(pending);
          let info = yield* client.info();
          for (let i = 0; i < 100 && info.released === 0; i++) {
            yield* Effect.sleep(10);
            info = yield* client.info();
          }
          assert.equal(info.active, 0);
          assert.equal(info.released, 1);
          assert.equal(yield* client.echo({ value: "still alive" }), "still alive");
        }).pipe(Effect.provide(Binding.layer([Binding.to(Tasks, worker)])));
      }),
    );
  },
);

void test(
  "clients cannot escape their scope or move to another runtime",
  { timeout: 15_000 },
  async () => {
    await run(
      Effect.gen(function* () {
        const worker = yield* workerSpawn(entry);
        yield* Effect.gen(function* () {
          const lease = yield* Scope.make();
          const client = yield* Tasks().pipe(Scope.provide(lease));
          const moved = yield* Effect.exit(
            client.info().pipe(Effect.provide(Binding.layer([Binding.to(Tasks, worker)]))),
          );
          assert.equal(moved._tag, "Failure");
          yield* Scope.close(lease, Exit.void);
          const expired = yield* Effect.exit(client.info());
          assert.equal(expired._tag, "Failure");
        }).pipe(Effect.provide(Binding.layer([Binding.to(Tasks, worker)])));
      }),
    );
  },
);

void test("binding layers reject duplicate slot names", { timeout: 8000 }, async () => {
  await run(
    Effect.gen(function* () {
      const worker = yield* workerSpawn(entry);
      const duplicate = Binding.to(Tasks, worker);
      const error = yield* Layer.build(Binding.layer([duplicate, duplicate])).pipe(Effect.flip);
      assert.equal(error.code, "Protocol");
      assert.equal(error.message, "Duplicate binding sewed/binding/tasks");
    }),
  );
});

void test(
  "closing a binding layer rejects pending calls and leaves the worker and another layer usable",
  { timeout: 15_000 },
  async () => {
    await run(
      Effect.gen(function* () {
        const worker = yield* workerSpawn(entry);
        const lifetime = yield* Effect.scope;
        const layerScope = yield* Scope.fork(lifetime);
        const callerScope = yield* Scope.fork(lifetime);
        const context = yield* Layer.buildWithScope(
          Binding.layer([Binding.to(Tasks, worker)]),
          layerScope,
        );
        const client = yield* Scope.provide(callerScope)(
          Tasks().pipe(Effect.provideContext(context)),
        );
        const otherLayerScope = yield* Scope.fork(lifetime);
        const otherCallerScope = yield* Scope.fork(lifetime);
        const otherContext = yield* Layer.buildWithScope(
          Binding.layer([Binding.to(Tasks, worker)]),
          otherLayerScope,
        );
        const otherClient = yield* Scope.provide(otherCallerScope)(
          Tasks().pipe(Effect.provideContext(otherContext)),
        );
        const pending = yield* Effect.forkIn(
          client
            .wait({ milliseconds: 10_000 })
            .pipe(Effect.provideContext(context), Scope.provide(callerScope)),
          callerScope,
        );
        let active = 0;
        for (let i = 0; i < 100 && active === 0; i++) {
          active = (yield* otherClient
            .info()
            .pipe(Effect.provideContext(otherContext), Scope.provide(otherCallerScope))).active;
          if (!active) {
            yield* Effect.sleep(10);
          }
        }
        assert.equal(active, 1);

        yield* Scope.close(layerScope, Exit.void);
        assert.equal((yield* Fiber.await(pending))._tag, "Failure");
        assert.equal(
          (yield* Effect.exit(
            client
              .echo({ value: "closed layer" })
              .pipe(Effect.provideContext(context), Scope.provide(callerScope)),
          ))._tag,
          "Failure",
        );

        let info = yield* otherClient
          .info()
          .pipe(Effect.provideContext(otherContext), Scope.provide(otherCallerScope));
        for (let i = 0; i < 100 && info.released === 0; i++) {
          yield* Effect.sleep(10);
          info = yield* otherClient
            .info()
            .pipe(Effect.provideContext(otherContext), Scope.provide(otherCallerScope));
        }
        assert.equal(info.active, 0);
        assert.equal(info.released, 1);
        assert.equal(info.alive, true);
        assert.equal(
          yield* otherClient
            .echo({ value: "other layer" })
            .pipe(Effect.provideContext(otherContext), Scope.provide(otherCallerScope)),
          "other layer",
        );
        yield* Scope.close(otherCallerScope, Exit.void);
        yield* Scope.close(otherLayerScope, Exit.void);
        yield* Scope.close(callerScope, Exit.void);
      }),
    );
  },
);

void test(
  "closing a caller scope releases its connection while the binding layer and worker remain usable",
  { timeout: 15_000 },
  async () => {
    await run(
      Effect.gen(function* () {
        const worker = yield* workerSpawn(entry);
        const lifetime = yield* Effect.scope;
        const layerScope = yield* Scope.fork(lifetime);
        const context = yield* Layer.buildWithScope(
          Binding.layer([Binding.to(Tasks, worker)]),
          layerScope,
        );
        const callerScope = yield* Scope.fork(lifetime);
        const client = yield* Scope.provide(callerScope)(
          Tasks().pipe(Effect.provideContext(context)),
        );
        const pending = yield* client
          .wait({ milliseconds: 10_000 })
          .pipe(Effect.provideContext(context), Scope.provide(callerScope), Effect.forkScoped);
        let active = 0;
        for (let i = 0; i < 100 && active === 0; i++) {
          active = (yield* client
            .info()
            .pipe(Effect.provideContext(context), Scope.provide(callerScope))).active;
          if (!active) {
            yield* Effect.sleep(10);
          }
        }
        assert.equal(active, 1);

        yield* Scope.close(callerScope, Exit.void);
        assert.equal((yield* Fiber.await(pending))._tag, "Failure");
        assert.equal(
          (yield* Effect.exit(
            client.info().pipe(Effect.provideContext(context), Scope.provide(callerScope)),
          ))._tag,
          "Failure",
        );

        const freshCallerScope = yield* Scope.fork(lifetime);
        const freshClient = yield* Scope.provide(freshCallerScope)(
          Tasks().pipe(Effect.provideContext(context)),
        );
        let info = yield* freshClient
          .info()
          .pipe(Effect.provideContext(context), Scope.provide(freshCallerScope));
        for (let i = 0; i < 100 && info.released === 0; i++) {
          yield* Effect.sleep(10);
          info = yield* freshClient
            .info()
            .pipe(Effect.provideContext(context), Scope.provide(freshCallerScope));
        }
        assert.equal(info.active, 0);
        assert.equal(info.released, 1);
        assert.equal(info.alive, true);
        assert.equal(
          yield* freshClient
            .echo({ value: "caller scope reopened" })
            .pipe(Effect.provideContext(context), Scope.provide(freshCallerScope)),
          "caller scope reopened",
        );
        yield* Scope.close(freshCallerScope, Exit.void);
        yield* Scope.close(layerScope, Exit.void);
      }),
    );
  },
);

void test(
  "a failed invocation can close the scope that acquired its RPC client",
  { timeout: 8000 },
  async () => {
    await run(
      Effect.gen(function* () {
        const worker = yield* workerSpawn(entry);
        const lease = yield* Scope.make();
        const request = Effect.flatMap(Tasks(), (client) => client.reject()).pipe(
          Scope.provide(lease),
          Effect.onExit((exit) => Scope.close(lease, exit)),
          Effect.provide(Binding.layer([Binding.to(Tasks, worker)])),
        );
        assert.equal((yield* Effect.exit(request))._tag, "Failure");
      }),
    );
  },
);

void test(
  "worker death rejects pending calls and does not rebind later calls",
  { timeout: 15_000 },
  async () => {
    await run(
      Effect.gen(function* () {
        const worker = yield* workerSpawn(entry);
        yield* Effect.gen(function* () {
          const client = yield* Tasks();
          const pending = yield* client.wait({ milliseconds: 10_000 }).pipe(Effect.forkScoped);
          yield* Effect.sleep(40);
          yield* worker.terminate;
          assert.equal((yield* Fiber.await(pending))._tag, "Failure");
          assert.equal((yield* Effect.exit(Tasks()))._tag, "Failure");
          assert.equal((yield* Effect.exit(client.info()))._tag, "Failure");
        }).pipe(Effect.provide(Binding.layer([Binding.to(Tasks, worker)])));
      }),
    );
  },
);

void test("transport rejects malformed envelopes and oversized messages", () => {
  assert.throws(() => decodeClient(JSON.stringify({ _tag: "Request", id: 1, tag: "echo" })));
  assert.throws(() => decodeClient(JSON.stringify({ _tag: "surprise" })));
  assert.throws(() => encode("x".repeat(maxMessageBytes)));
  assert.equal(decodeClient('{"_tag":"Ping"}')._tag, "Ping");
});

void test("JSON envelope limits count UTF-8 bytes across code unit widths and escaping", () => {
  for (const text of [
    "x",
    "\u007f",
    "\u0080",
    "\u07ff",
    "\u0800",
    "\uffff",
    "😀",
    "\ud800",
    "\udc00",
    '"\\\n',
  ]) {
    const message = {
      _tag: "Request",
      id: 1,
      tag: "echo",
      payload: text.repeat(32),
      headers: [],
    };
    const json = JSON.stringify(message);
    const bytes = Buffer.byteLength(json);
    for (const limit of [
      bytes - 1,
      bytes,
      json.length * 3 - 1,
      json.length * 3,
      json.length * 3 + 1,
    ]) {
      if (limit < bytes) {
        assert.throws(() => encode(message, "json", limit), { code: "Limit" });
        assert.throws(() => decodeClient(json, "json", limit), { code: "Limit" });
      } else {
        assert.equal(encode(message, "json", limit), json);
        assert.deepEqual(decodeClient(json, "json", limit), message);
      }
    }
  }
});

void test(
  "a response received before the client run loop registers is buffered",
  { timeout: 4000 },
  async () => {
    const response = { _tag: "Exit", requestId: 7, exit: { _tag: "Success", value: "early" } };
    const value = await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const received = yield* Deferred.make<unknown>();
          let receive: (message: unknown) => void = ignore;
          const transport = yield* clientProtocol({
            send() {
              receive(encode(response));
            },
            close() {},
            subscribe(onMessage) {
              receive = onMessage;
              return () => {};
            },
          });
          yield* transport.send(99, {
            _tag: "Request",
            id: 7,
            tag: "ping",
            payload: null,
            headers: [],
          });
          yield* Effect.sleep(10);
          yield* transport
            .run(99, (packet) => Deferred.succeed(received, packet))
            .pipe(Effect.forkScoped);
          return yield* Deferred.await(received).pipe(Effect.timeout("1 second"));
        }),
      ),
    );
    assert.deepEqual(value, response);
  },
);

void test(
  "a request response cannot overtake a suspended connection-wide control",
  { timeout: 4000 },
  async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const started = yield* Deferred.make<void>();
          const release = yield* Deferred.make<void>();
          const answered = yield* Deferred.make<void>();
          const delivered: Array<string> = [];
          let receive: (message: unknown) => void = ignore;
          const transport = yield* clientProtocol({
            send() {},
            close() {},
            subscribe(onMessage) {
              receive = onMessage;
              return () => {};
            },
          });
          yield* transport
            .run(99, (packet) =>
              Effect.gen(function* () {
                if (packet._tag === "Defect") {
                  yield* Deferred.succeed(started, undefined);
                  yield* Deferred.await(release);
                }
                delivered.push(packet._tag);
                if (packet._tag === "Exit") {
                  yield* Deferred.succeed(answered, undefined);
                }
              }),
            )
            .pipe(Effect.forkScoped);
          yield* Effect.yieldNow;
          yield* transport.send(99, {
            _tag: "Request",
            id: 7,
            tag: "ping",
            payload: null,
            headers: [],
          });
          receive(encode({ _tag: "Defect", defect: "connection-wide" }));
          yield* Deferred.await(started);
          receive(
            encode({ _tag: "Exit", requestId: 7, exit: { _tag: "Success", value: "answer" } }),
          );
          yield* Effect.yieldNow;
          assert.deepEqual(delivered, []);
          yield* Deferred.succeed(release, undefined);
          yield* Deferred.await(answered);
          assert.deepEqual(delivered, ["Defect", "Exit"]);
        }),
      ),
    );
  },
);

void test(
  "connection failure outranks a sibling answer received during failure delivery",
  { timeout: 4000 },
  async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const answered = yield* Deferred.make<void>();
          const outcomes: Array<readonly [string | number, string]> = [];
          let receive: (message: unknown) => void = ignore;
          const transport = yield* clientProtocol({
            send() {},
            close() {},
            subscribe(onMessage) {
              receive = onMessage;
              return () => {};
            },
          });
          yield* transport
            .run(99, (packet) =>
              Effect.gen(function* () {
                if (packet._tag !== "Exit") {
                  return;
                }
                outcomes.push([packet.requestId, packet.exit._tag]);
                if (packet.requestId === 7) {
                  receive(
                    encode({
                      _tag: "Exit",
                      requestId: 8,
                      exit: { _tag: "Success", value: "too late" },
                    }),
                  );
                }
                if (outcomes.length === 2) {
                  yield* Deferred.succeed(answered, undefined);
                }
              }),
            )
            .pipe(Effect.forkScoped);
          yield* Effect.yieldNow;
          for (const id of [7, 8]) {
            yield* transport.send(99, {
              _tag: "Request",
              id,
              tag: "ping",
              payload: null,
              headers: [],
            });
          }
          receive("not JSON");
          yield* Deferred.await(answered);
          assert.deepEqual(outcomes, [
            [7, "Failure"],
            [8, "Failure"],
          ]);
        }),
      ),
    );
  },
);

void test("handler layers are retained for their owner's lifetime", async () => {
  let released = false;
  const protocol = RpcGroup.make(Rpc.make("alive", { success: Schema.Boolean }));
  const handlers = protocol.toLayer(
    Effect.gen(function* () {
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          released = true;
        }),
      );
      return { alive: () => Effect.sync(() => !released) };
    }),
  );
  await run(
    Effect.gen(function* () {
      const owner = yield* host(protocol, handlers);
      assert.equal(released, false);
      const slot = Binding.slot("scoped-handler", protocol);
      const result = yield* Effect.flatMap(slot(), (client) => client.alive()).pipe(
        Effect.provide(Binding.layer([Binding.to(slot, owner)])),
      );
      assert.equal(result, true);
    }),
  );
  assert.equal(released, true);
});
