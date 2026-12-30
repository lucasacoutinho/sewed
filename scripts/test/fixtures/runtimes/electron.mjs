import assert from "node:assert/strict";
import { Effect } from "effect";
import { Binding } from "@sewed/core";
import { App, Worker } from "@sewed/core/desktop";
import { App as Main } from "@sewed/core/main";
import { run } from "@sewed/electron";
import { WorkerMathProtocol } from "../worker/clock.js";

const slot = Binding.slot("clock", WorkerMathProtocol);
const program = Effect.gen(function* () {
  for (const name of ["worker/clock", "worker/clock.js"]) {
    const url = yield* App.asset(name);
    const owner = yield* Worker.spawn(Worker.entry(url, WorkerMathProtocol));
    yield* Effect.gen(function* () {
      const client = yield* slot();
      assert.ok((yield* client.thread()) > 0);
      assert.equal(yield* client.mul({ a: 6, b: 7 }), 42);
    }).pipe(Effect.provide(Binding.layer([Binding.to(slot, owner)])));
  }
  console.log("Electron worker passed");
  yield* Main.exit(0);
});
run(program, process.argv.includes("--explicit") ? { assetsDir: "dist" } : {});
