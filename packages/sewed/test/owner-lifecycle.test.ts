import assert from "node:assert/strict";
import { test } from "node:test";
import { Effect, Scope } from "effect";
import { Sink } from "../src/internal/Diagnostics.ts";
import { ownerLifecycle } from "../src/internal/OwnerLifecycle.ts";
import { subprocessChannels } from "../src/internal/SubprocessChannels.ts";

test("exit or cancellation during startup rejects readiness even if Ready arrives late", async () => {
  await Effect.runPromise(
    Effect.gen(function* () {
      for (const cancel of [true, false]) {
        const worker = yield* ownerLifecycle("Worker", yield* Scope.make());
        if (cancel) worker.stop("scope-closed");
        else worker.onExit(1);
        worker.started();
        worker.onExit(2);
        assert.equal((yield* Effect.flip(worker.awaitReady)).code, "Closed");
        assert.equal(yield* worker.exit, cancel ? 2 : 1);
        assert.ok(worker.exited);
      }
    }),
  );
});

test("duplicate Ready and scope cleanup preserve the first PID and explicit shutdown reason", async () => {
  const reasons: string[] = [];
  await Effect.runPromise(
    Effect.gen(function* () {
      const utility = yield* ownerLifecycle("Utility", yield* Scope.make());
      utility.started(41);
      utility.stop("shutdown");
      utility.started(42);
      utility.stop("scope-closed");
      utility.onExit(0);
      utility.onExit(1);
      assert.equal(yield* utility.awaitReady, 41);
      assert.equal(yield* utility.exit, 0);
    }).pipe(
      Effect.provideService(Sink, {
        emit(event) {
          if (event._tag === "OwnerClosed") reasons.push(event.reason);
        },
      }),
    ),
  );
  assert.deepEqual(reasons, ["shutdown"]);
});

test("buffered channels keep the current subscriber and never echo a remote close", () => {
  const sent: unknown[] = [];
  const received: unknown[] = [];
  const channels = subprocessChannels(
    "main",
    (message) => {
      sent.push(message);
    },
    () => true,
  );
  const conn = channels.open(1);
  channels.dispatch({ _tag: "DataText", chan: 1, data: "first" });
  channels.dispatch({ _tag: "DataBin", chan: 1, data: "AQI=" });
  const unsubscribe = conn.subscribe(
    (value) => received.push(value),
    () => assert.fail(),
  );
  conn.subscribe(
    (value) => received.push(value),
    (error) => received.push(error.message),
  );
  unsubscribe();
  channels.dispatch({ _tag: "DataText", chan: 1, data: "last" });
  channels.dispatch({ _tag: "Close", chan: 1, reason: "peer closed" });
  conn.close();
  assert.throws(() => conn.send("late"), { code: "Closed" });
  assert.deepEqual(received, ["first", Uint8Array.of(1, 2), "last", "peer closed"]);
  assert.deepEqual(sent, []);
});
