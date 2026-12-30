import { Predicate, Cause, Deferred, Effect, Exit, Layer, Schema } from "effect";
import assert from "node:assert/strict";
import { test } from "node:test";
import { Rpc, RpcGroup } from "effect/rpc";
import type { FromServerEncoded } from "effect/rpc/RpcMessage";
import { Binary, Binding, Capability, SewedError } from "../src/index.ts";
import { makeOwner } from "../src/Binding.ts";
import { scopedConnection, server } from "../src/Runtime.ts";
import { main } from "../src/Testing.ts";
import { answerBoundsOf } from "../src/internal/Bulk.ts";
import { clientProtocol } from "../src/internal/ClientProtocol.ts";
import { make as pendingBytesMake } from "../src/internal/PendingBytes.ts";
import {
  decodeClient,
  decodeServer,
  encode,
  maxMessageBytes,
  minPartBytes,
  pair,
} from "../src/internal/Transport.ts";
import type { Connection } from "../src/internal/Transport.ts";
import { waitUntil } from "./wait.ts";

const ingestPacket = (id: number) =>
  encode(
    {
      _tag: "Request",
      id,
      tag: "ingest",
      payload: { content: new Uint8Array(20 * 1024) },
      headers: [],
    },
    "binary",
  );

const packet = (id: number, value: string) =>
  encode({ _tag: "Request", id, tag: "hold", payload: { value }, headers: [] });

const answerProtocol = Binary.protocol(
  RpcGroup.make(
    Binary.bulkAnswer(Rpc.make("read", { success: Schema.String, error: SewedError }), {
      maxBytes: 64 * 1024,
    }),
  ),
);

const BudgetedIngest = Rpc.make("budgetedIngest", {
  payload: { content: Binary.Bytes },
  success: Schema.Finite,
  error: SewedError,
});
const BudgetedSmall = Rpc.make("budgetedSmall", {
  payload: { content: Binary.Bytes },
  success: Schema.Finite,
});
const budgetedProtocol = Binary.protocol(
  RpcGroup.make(
    Binary.bulk(BudgetedIngest, { field: "content", maxBytes: 1024 * 1024 }),
    BudgetedSmall,
  ),
);
const Budgeted = Capability.define("pendingBytesBudget", budgetedProtocol);

const startAnswerClient = (maxPendingBytes: number) =>
  Effect.gen(function* () {
    const [client, owner] = pair();
    const clientMessages: Array<ReturnType<typeof decodeClient>> = [];
    owner.subscribe(
      (message) => clientMessages.push(decodeClient(message, "binary")),
      () => {},
    );
    const responses: Array<unknown> = [];
    const transport = yield* clientProtocol(
      client,
      "binary",
      new Map(),
      answerBoundsOf(answerProtocol),
      undefined,
      { maxPendingBytes },
    );
    yield* transport
      .run(41, (message) => Effect.sync(() => responses.push(message)))
      .pipe(Effect.forkScoped);
    return { owner, clientMessages, responses, transport };
  });

const sendRead = (transport: Effect.Success<ReturnType<typeof clientProtocol>>, id: number) =>
  transport.send(41, {
    _tag: "Request",
    id,
    tag: "read",
    payload: null,
    headers: [],
  });

const sendAnswerPart = (owner: Connection, requestId: number, bytes: Uint8Array, final: boolean) =>
  owner.send(encode({ _tag: "AnswerPart", requestId, bytes, final }, "binary"));

const responseFor = (responses: ReadonlyArray<unknown>, id: number) =>
  responses.find((response) => {
    if (
      typeof response !== "object" ||
      response === null ||
      !("_tag" in response) ||
      response._tag !== "Exit" ||
      !("requestId" in response)
    ) {
      return false;
    }
    return response.requestId === id;
  });

const hasPendingAnswerLimit = (response: unknown) => {
  const serialized = JSON.stringify(response);
  return serialized?.includes('"code":"Limit"') === true;
};

const failureOf = (exit: Exit.Exit<unknown, unknown>): SewedError | undefined => {
  if (Exit.isSuccess(exit)) {
    return undefined;
  }
  const error: unknown = Cause.squash(exit.cause);
  return error instanceof SewedError ? error : undefined;
};

const ackCount = (messages: ReadonlyArray<ReturnType<typeof decodeClient>>, requestId: number) =>
  messages.filter((message) => message._tag === "Ack" && message.requestId === requestId).length;

void test("failed growth preserves capacity and released reservations cannot spend it again", () => {
  const budget = pendingBytesMake(100);
  const first = budget.reserve(40);
  const second = budget.reserve(20);
  assert.ok(first !== undefined && second !== undefined);
  assert.equal(first.grow(40), first);
  assert.equal(first.grow(1), undefined);
  first.release();
  first.release();
  assert.equal(first.grow(1), undefined);
  const replacement = budget.reserve(80);
  assert.ok(replacement !== undefined);
  assert.equal(budget.reserve(1), undefined);
  second.release();
  assert.equal(replacement.grow(20), replacement);
  replacement.release();
  assert.ok(budget.reserve(100) !== undefined);
});

void test("one owner budgets partial and queued requests across clients and releases their reservations", async () => {
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const gate = Deferred.makeUnsafe<void>();
        let handled = 0;
        const ingest = Rpc.make("ingest", {
          payload: { content: Binary.Bytes },
          success: Schema.Finite,
          error: SewedError,
        });
        const protocol = Binary.protocol(
          RpcGroup.make(
            Binary.bulk(ingest, {
              field: "content",
              maxBytes: 64 * 1024,
            }),
          ),
        );
        const services = yield* Layer.build(
          protocol.toLayer({
            ingest: ({ content }) =>
              Effect.gen(function* () {
                handled++;
                yield* Deferred.await(gate);
                return content.byteLength;
              }),
          }),
        );
        const runtime = yield* server(protocol, { maxPendingBytes: 2 * minPartBytes }).pipe(
          Effect.provideContext(services),
        );
        const peer = () => {
          const [client, accepted] = pair();
          const responses: Array<ReturnType<typeof decodeServer>> = [];
          client.subscribe(
            (wire) => responses.push(decodeServer(wire, "binary")),
            () => {},
          );
          runtime.accept(accepted);

          const start = (id: number) => {
            const wire = ingestPacket(id);
            assert.ok(Predicate.isUint8Array(wire));
            client.send(
              encode(
                {
                  _tag: "RequestPart",
                  id,
                  tag: "ingest",
                  bytes: wire.subarray(0, minPartBytes),
                  final: false,
                },
                "binary",
              ),
            );
            return () =>
              client.send(
                encode(
                  {
                    _tag: "RequestPart",
                    id,
                    tag: "ingest",
                    bytes: wire.subarray(minPartBytes),
                    final: true,
                  },
                  "binary",
                ),
              );
          };
          const interrupted = (id: number) =>
            client.send(encode({ _tag: "Interrupt", requestId: id }, "binary"));
          const acknowledged = (id: number) =>
            responses.some((response) => response._tag === "PartAck" && response.requestId === id);
          const exited = (id: number) =>
            responses.some((response) => response._tag === "Exit" && response.requestId === id);
          const limited = (id: number) => {
            const response = responses.find(
              (response) => response._tag === "Exit" && response.requestId === id,
            );
            assert.ok(response?._tag === "Exit" && response.exit._tag === "Failure");
            assert.match(JSON.stringify(response), /pending-bytes-limit/);
          };
          return { client, responses, start, interrupted, acknowledged, exited, limited };
        };
        const a = peer();
        const b = peer();
        const c = peer();
        const d = peer();
        a.start(1);
        b.start(2);
        assert.equal(a.acknowledged(1), true);
        assert.equal(b.acknowledged(2), true);
        c.start(3);
        c.limited(3);
        assert.equal(handled, 0);
        a.interrupted(1);
        const finish = c.start(4);
        assert.equal(c.acknowledged(4), true);
        b.client.close();
        finish();
        yield* Effect.promise(() => waitUntil(() => handled === 1, "admitted handler"));
        d.start(5);
        d.limited(5);
        Deferred.doneUnsafe(gate, Effect.void);
        yield* Effect.promise(() => waitUntil(() => c.exited(4), "completed request"));
        d.start(6);
        assert.equal(d.acknowledged(6), true);
        d.interrupted(6);
        const complete = d.start(7);
        complete();
        yield* Effect.promise(() => waitUntil(() => d.exited(7), "released budget reused"));
        assert.equal(handled, 2);
      }),
    ).pipe(Effect.provide(main)),
  );
});

void test("JSON pending admission counts UTF-8 bytes and reuses the exact reservation after interruption", async () => {
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const gate = yield* Deferred.make<void>();
        let started = 0;
        let released = 0;
        const protocol = RpcGroup.make(
          Rpc.make("hold", {
            payload: { value: Schema.String },
            success: Schema.String,
            error: SewedError,
          }),
        );

        const first = packet(1, "é中😀".repeat(20_000));
        assert.equal(typeof first, "string");
        if (typeof first !== "string") {
          throw new Error("Expected a JSON request");
        }
        const budget = new TextEncoder().encode(first).byteLength;
        const services = yield* Layer.build(
          protocol.toLayer({
            hold: ({ value }) =>
              Effect.sync(() => {
                started++;
              }).pipe(
                Effect.andThen(Deferred.await(gate)),
                Effect.as(value),
                Effect.ensuring(
                  Effect.sync(() => {
                    released++;
                  }),
                ),
              ),
          }),
        );
        const runtime = yield* server(protocol, { maxPendingBytes: budget }).pipe(
          Effect.provideContext(services),
        );
        const [client, connection] = pair();
        const responses: Array<FromServerEncoded> = [];
        client.subscribe(
          (wire) => {
            const response = decodeServer(wire);
            if (response._tag === "Exit") {
              responses.push(response);
            }
          },
          () => {},
        );
        yield* Effect.addFinalizer(() => Effect.sync(client.close));
        runtime.accept(connection);
        client.send(first);
        yield* Effect.promise(() => waitUntil(() => started === 1, "exact-budget JSON request"));
        client.send(packet(2, "blocked"));
        const refused = responses.find(
          (response) => response._tag === "Exit" && response.requestId === 2,
        );
        assert.ok(refused?._tag === "Exit" && refused.exit._tag === "Failure");
        const cause = refused.exit.cause[0];
        assert.ok(cause?._tag === "Fail");
        const error = yield* Schema.decodeUnknownEffect(SewedError)(cause.error);
        assert.equal(error.code, "Limit");
        assert.equal(error.reason, "transport/pending-bytes-limit");
        assert.equal(started, 1);
        client.send(encode({ _tag: "Interrupt", requestId: 1 }));
        yield* Effect.promise(() => waitUntil(() => released === 1, "interrupted reservation"));
        client.send(packet(3, "reused"));
        yield* Effect.promise(() => waitUntil(() => started === 2, "reused JSON byte budget"));
        yield* Deferred.succeed(gate, undefined);
        yield* Effect.promise(() =>
          waitUntil(
            () =>
              responses.some((response) => response._tag === "Exit" && response.requestId === 3),
            "completed reused reservation",
          ),
        );
        const completed = responses.find(
          (response) => response._tag === "Exit" && response.requestId === 3,
        );
        assert.ok(completed?._tag === "Exit");
        assert.deepEqual(completed.exit, { _tag: "Success", value: "reused" });
        assert.equal(released, 2);
      }),
    ).pipe(Effect.provide(main)),
  );
});

void test("a client refuses the answer part that exceeds its shared pending-byte budget", async () => {
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { owner, clientMessages, responses, transport } = yield* startAnswerClient(
          2 * minPartBytes,
        );
        yield* sendRead(transport, 1);
        yield* sendRead(transport, 2);
        yield* sendRead(transport, 3);

        sendAnswerPart(owner, 1, new Uint8Array(minPartBytes), false);
        sendAnswerPart(owner, 2, new Uint8Array(minPartBytes), false);
        assert.equal(ackCount(clientMessages, 1), 1);
        assert.equal(ackCount(clientMessages, 2), 1);
        assert.equal(responses.length, 0);

        sendAnswerPart(owner, 3, new Uint8Array(minPartBytes), false);
        yield* Effect.promise(() =>
          waitUntil(
            () => [1, 2, 3].every((id) => responseFor(responses, id) !== undefined),
            "all requests refused after the client budget is exhausted",
          ),
        );
        assert.equal(hasPendingAnswerLimit(responseFor(responses, 3)), true);
      }),
    ),
  );
});

void test("interrupting a client request releases its partial-answer reservation", async () => {
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { owner, clientMessages, transport } = yield* startAnswerClient(2 * minPartBytes);
        yield* sendRead(transport, 1);
        yield* sendRead(transport, 2);
        sendAnswerPart(owner, 1, new Uint8Array(minPartBytes), false);
        sendAnswerPart(owner, 2, new Uint8Array(minPartBytes), false);
        assert.equal(ackCount(clientMessages, 1), 1);
        assert.equal(ackCount(clientMessages, 2), 1);

        yield* transport.send(41, { _tag: "Interrupt", requestId: 1 });
        yield* sendRead(transport, 3);
        sendAnswerPart(owner, 3, new Uint8Array(minPartBytes), false);
        assert.equal(ackCount(clientMessages, 3), 1);
      }),
    ),
  );
});

void test("delivering a completed bulk answer releases its bytes before the client reuses the connection", async () => {
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { owner, clientMessages, responses, transport } = yield* startAnswerClient(
          2 * minPartBytes,
        );
        yield* sendRead(transport, 1);
        const answer = {
          _tag: "Exit",
          requestId: 1,
          exit: { _tag: "Success", value: "x".repeat(minPartBytes) },
        };
        const wire = encode(answer, "binary");
        if (!Predicate.isUint8Array(wire)) {
          throw new Error("binary answers must encode to bytes");
        }
        assert.ok(wire.byteLength > minPartBytes && wire.byteLength < 2 * minPartBytes);

        sendAnswerPart(owner, 1, wire.subarray(0, minPartBytes), false);
        assert.equal(ackCount(clientMessages, 1), 1);
        sendAnswerPart(owner, 1, wire.subarray(minPartBytes), true);
        yield* Effect.promise(() =>
          waitUntil(
            () => responseFor(responses, 1) !== undefined,
            "the assembled answer to be delivered",
          ),
        );
        assert.deepEqual(responseFor(responses, 1), answer);

        yield* sendRead(transport, 2);
        sendAnswerPart(owner, 2, new Uint8Array(minPartBytes), false);
        assert.equal(ackCount(clientMessages, 2), 1);
      }),
    ),
  );
});

void test("an owner budget refusal completes a split client call and keeps its binding connection usable", async () => {
  let ingestHandled = 0;
  let smallHandled = 0;
  const connections: Array<{
    readonly clientFrames: Array<string>;
    readonly ownerFrames: Array<string>;
  }> = [];
  const result = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const services = yield* Layer.build(
          budgetedProtocol.toLayer({
            budgetedIngest: ({ content }) =>
              Effect.sync(() => {
                ingestHandled += 1;
                return content.byteLength;
              }),
            budgetedSmall: ({ content }) =>
              Effect.sync(() => {
                smallHandled += 1;
                return content.byteLength;
              }),
          }),
        );
        const runtime = yield* server(budgetedProtocol, {
          ownerId: "pending-bytes-budget",
          maxPendingBytes: 2 * maxMessageBytes,
        }).pipe(Effect.provideContext(services));
        const owner = makeOwner(
          "pending-bytes-budget",
          budgetedProtocol,
          {
            connect: scopedConnection(() => {
              const [client, accepted] = pair();
              runtime.accept(accepted);
              const clientFrames: Array<string> = [];
              const ownerFrames: Array<string> = [];
              connections.push({ clientFrames, ownerFrames });
              return {
                send: (message) => {
                  clientFrames.push(decodeClient(message, "binary")._tag);
                  client.send(message);
                },
                subscribe: (receive, close) =>
                  client.subscribe((message) => {
                    ownerFrames.push(decodeServer(message, "binary")._tag);
                    receive(message);
                  }, close),
                close: () => client.close(),
              } satisfies Connection;
            }),
          },
          {},
        );
        const calls = yield* Effect.gen(function* () {
          const capability = yield* Budgeted;
          const refused = yield* Effect.exit(
            capability.budgetedIngest({ content: new Uint8Array(3 * maxMessageBytes) }),
          );
          const connection = connections[0];
          const refusedParts =
            connection?.clientFrames.filter((tag) => tag === "RequestPart").length ?? 0;
          const refusedAcks =
            connection?.ownerFrames.filter((tag) => tag === "PartAck").length ?? 0;
          const admitted = yield* capability.budgetedIngest({
            content: new Uint8Array(maxMessageBytes + minPartBytes),
          });
          const following = yield* capability.budgetedSmall({ content: new Uint8Array(3) });
          return { refused, admitted, following, refusedParts, refusedAcks };
        }).pipe(
          Effect.provide(
            Layer.provideMerge(
              Layer.provideMerge(
                Capability.client(Budgeted),
                Binding.layer([Binding.to(Budgeted.slot, owner)]),
              ),
              main,
            ),
          ),
        );
        return calls;
      }).pipe(Effect.provide(main)),
    ),
  );

  assert.ok(Exit.isFailure(result.refused));
  const refusal = failureOf(result.refused);
  assert.equal(refusal?.code, "Limit");
  assert.equal(refusal?.reason, "transport/pending-bytes-limit");
  assert.equal(result.refusedParts, 5, "the owner refused the fifth intermediate part");
  assert.equal(result.refusedAcks, 4);
  assert.equal(ingestHandled, 1, "only the admitted split request reached the handler");
  assert.equal(result.admitted, maxMessageBytes + minPartBytes);
  assert.equal(result.following, 3);
  assert.equal(smallHandled, 1);
  assert.equal(connections.length, 1, "both calls used the same binding connection");
  const connection = connections[0];
  assert.ok(connection !== undefined);
  if (connection !== undefined) {
    assert.equal(
      connection.clientFrames.filter((tag) => tag === "RequestPart").length,
      8,
      "the refused and admitted requests both crossed as multiple parts",
    );
    assert.equal(connection.ownerFrames.filter((tag) => tag === "PartAck").length, 6);
    assert.equal(connection.clientFrames.filter((tag) => tag === "Request").length, 1);
  }
});
