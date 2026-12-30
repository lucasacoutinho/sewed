import assert from "node:assert/strict";
import { test } from "node:test";
import { Effect, Fiber } from "effect";
import { Binding, Diagnostics } from "@sewed/core";
import { Worker, main } from "@sewed/core/testing";
import { Protocol } from "./rpc-worker.mjs";

const slot = Binding.slot("dispatch", Protocol);
for (const enabled of [false, true]) {
  void test(`worker preserves shared RPC client state, wrappers, cancellation and concurrency with diagnostics ${enabled ? "on" : "off"}`, async () => {
    const program = Effect.gen(function* () {
      const owner = yield* Worker.spawn(
        Worker.entry(new URL("./rpc-worker.mjs", import.meta.url), Protocol),
      );
      yield* Effect.gen(function* () {
        const client = yield* Binding.deferred(slot);
        assert.ok((yield* client.thread()) > 0);
        assert.equal(yield* client.next(), 1);
        assert.equal(yield* client.forked(), 1);
        assert.equal(yield* client.guarded(), 2);
        const held = yield* Effect.forkChild(client.hold());
        yield* client.started().pipe(Effect.timeout("5 seconds"));
        yield* Fiber.interrupt(held);
        yield* client.released().pipe(Effect.timeout("5 seconds"));
        assert.equal(yield* client.next(), 2);
        const separate = yield* Binding.deferred(slot, { connection: "per-call" });
        assert.equal(yield* separate.next(), 1);
        const counts = yield* Effect.forEach(Array.from({ length: 64 }), () => client.busy(), {
          concurrency: 64,
        });
        assert.ok(Math.max(...counts) <= 32);
        assert.equal(yield* client.next(), 3);
      }).pipe(Effect.provide(Binding.layer([Binding.to(slot, owner)])));
    }).pipe(Effect.provide(main));
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          if (!enabled) {
            return yield* program;
          }
          const diagnostics = yield* Diagnostics.make();
          yield* program.pipe(Effect.provide(diagnostics.layer));
        }),
      ),
    );
  });
}
