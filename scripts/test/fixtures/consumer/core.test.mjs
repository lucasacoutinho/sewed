import assert from "node:assert/strict";
import { test } from "node:test";
import { threadId } from "node:worker_threads";
import { Effect } from "effect";
import { Binding } from "@sewed/core";
import * as Testing from "@sewed/core/testing";
import "@sewed/core/utility";
import { absent } from "./absent.mjs";
import { Protocol } from "./protocol.mjs";

test("core has no private runtime dependencies and absent detects installed peers", () => {
  assert.throws(() => absent({ packages: ["effect"], entries: ["@sewed/core"] }), {
    code: "ERR_ASSERTION",
    message: /Missing expected exception: effect/,
  });
  absent({
    packages: ["msgpackr", "electron", "react", "react-dom", "@sewed/react"],
    entries: ["@sewed/core"],
  });
});

test("core runs and releases a real worker without Electron or React", async () => {
  absent({
    packages: ["electron", "react", "react-dom", "@sewed/react"],
    entries: ["@sewed/core"],
  });
  const tasks = Binding.slot("minimal-consumer", Protocol);
  const owner = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const owner = yield* Testing.Worker.spawn(
          Testing.Worker.entry(new URL("./worker.mjs", import.meta.url), Protocol),
        );
        yield* Effect.gen(function* () {
          const client = yield* tasks();
          const workerThread = yield* client.thread();
          assert.ok(workerThread > 0);
          assert.notEqual(workerThread, threadId);
        }).pipe(Effect.provide(Binding.layer([Binding.to(tasks, owner)])));
        return owner;
      }),
    ).pipe(Effect.provide(Testing.main)),
  );
  assert.equal(await Effect.runPromise(owner.awaitExit.pipe(Effect.provide(Testing.main))), 0);
});
