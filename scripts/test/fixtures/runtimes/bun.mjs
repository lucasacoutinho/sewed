import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Effect } from "effect";
import { Binding, Diagnostics } from "@sewed/core";
import { DesktopBridge } from "@sewed/core/desktop";
import { MathProtocol } from "./math-utility.mjs";

const slot = Binding.slot("math", MathProtocol);
const program = Effect.gen(function* () {
  const diagnostics = yield* Diagnostics.make();
  yield* Effect.scoped(
    Effect.gen(function* () {
      const owner = yield* DesktopBridge.spawnSubprocess({
        url: pathToFileURL(resolve("math-utility.mjs")),
        protocol: MathProtocol,
        bindings: [],
      });
      yield* Effect.gen(function* () {
        const client = yield* slot();
        assert.equal(yield* client.add({ a: 19, b: 23 }), 42);
        assert.notEqual(yield* client.pid(), process.pid);
        const snapshot = yield* diagnostics.snapshot;
        assert.ok(
          snapshot.owners.some((o) => o.runtime === "utility" && o.processId === owner.processId),
        );
      }).pipe(Effect.provide(Binding.layer([Binding.to(slot, owner)])));
    }),
  ).pipe(Effect.provide([DesktopBridge.mainLayer, diagnostics.layer]));
  const snapshot = yield* diagnostics.snapshot;
  assert.equal(snapshot.owners.length, 0);
  assert.ok(snapshot.events.some(({ event }) => event._tag === "RequestEnded"));
  console.log("Bun utility passed");
});
await Effect.runPromise(Effect.scoped(program).pipe(Effect.timeout("15 seconds")));
