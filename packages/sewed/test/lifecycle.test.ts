import assert from "node:assert/strict";
import { test } from "node:test";
import { Context, Deferred, Effect, Fiber, Schema, Stream } from "effect";
import { make as closeGateMake } from "../lib/internal/CloseGate.js";
import { App } from "../lib/Decidables.js";
import { decidable, async as decisionAsync, sync, Pass } from "../lib/Decision.js";
import {
  make as registryMake,
  decide as registryDecide,
} from "../lib/internal/DecisionRegistry.js";
import { make as appRuntimeMake } from "../lib/internal/AppRuntime.js";
import { main } from "../lib/Testing.js";
import { waitUntil } from "./wait.ts";

const Close = decidable({
  key: "contents/test-close-gate",
  owner: "contents",
  event: Schema.Struct({}),
  answer: Schema.Literals(["allow", "deny"]),
  fallback: "deny",
  timing: "async",
  composition: "first",
});

// Models App.run's shutdown request: the first settles the loop's deferred and answers true; every
// later request, whichever door makes it, loses and answers false.
const firstWins = (calls: Array<number | undefined>) => (code?: number) => {
  calls.push(code);
  return calls.length === 1;
};

void test("close gates resolve through the registry, coalescing concurrent requests into one resolution, and approve only on the approving answer", async () => {
  class Permission extends Context.Service<Permission, { readonly allowed: boolean }>()(
    "test/ClosePermission",
  ) {}
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        let approved = 0;
        let calls = 0;
        const started = yield* Deferred.make<void>();
        const answer = yield* Deferred.make<typeof Close.answer.Type>();
        const registry = registryMake({ owner: "contents" });
        const decide = registryDecide(registry, { isClosed: () => false });
        yield* decide(
          Close,
          decisionAsync(() =>
            Effect.gen(function* () {
              const permission = yield* Permission;
              calls++;
              yield* Deferred.succeed(started, undefined);
              const value = yield* Deferred.await(answer);
              return permission.allowed ? value : "deny";
            }),
          ),
        ).pipe(Effect.provideService(Permission, { allowed: true }), Effect.provide(main));
        const gate = closeGateMake(
          () => {
            approved++;
          },
          registry,
          Close,
          {},
          "allow",
        );
        // Two synchronous requests before the decider even runs: only one resolution starts.
        gate.request();
        gate.request();
        yield* Deferred.await(started);
        assert.equal(calls, 1);
        assert.equal(approved, 0);
        yield* Deferred.succeed(answer, "allow");
        yield* Effect.promise(() => waitUntil(() => approved === 1, "the gate to approve"));
      }),
    ),
  );
});

void test("close gates deny without approving, and a request after close does not resolve or approve", async () => {
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        let approved = 0;
        let calls = 0;
        const registry = registryMake({ owner: "contents" });
        registry.install(
          Close,
          decisionAsync(() => {
            calls++;
            return Effect.succeed("deny");
          }),
        );
        const gate = closeGateMake(
          () => {
            approved++;
          },
          registry,
          Close,
          {},
          "allow",
        );
        gate.request();
        yield* Effect.promise(() =>
          waitUntil(() => calls === 1, "the deny decider to be consulted"),
        );
        assert.equal(approved, 0);
        yield* gate.close();
        // A request after close must not resolve at all, not merely fail to approve — a gate that
        // kept forking fibers here would run a consumer's decider whose installing scope already
        // closed. "calls" is the direct witness of that; "approved" alone cannot tell the two apart,
        // since this decider's own answer ("deny") could never have approved either way.
        gate.request();
        yield* Effect.sleep(5);
        assert.equal(approved, 0);
        assert.equal(calls, 1, "a request after close must not resolve");
      }),
    ),
  );
});

void test("close gates interrupt a pending resolution on close, before it can approve", async () => {
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        // "resolved" is set by the decider itself, after its sleep, with no dependency on the gate's
        // own "closed" flag — the property under test is that close() kills the fiber mid-sleep, not
        // merely that a later closed check would have refused to approve. A version of this test that
        // instead watched "approved" could not tell interruption apart from a non-interrupting close(),
        // because CloseGate's own resolution continuation also checks "closed" before approving.
        let resolved = false;
        const started = yield* Deferred.make<void>();
        const registry = registryMake({ owner: "contents" });
        registry.install(
          Close,
          decisionAsync(() =>
            Effect.gen(function* () {
              yield* Deferred.succeed(started, undefined);
              yield* Effect.sleep(20);
              resolved = true;
              return "allow" as const;
            }),
          ),
        );
        const gate = closeGateMake(() => {}, registry, Close, {}, "allow");
        gate.request();
        yield* Deferred.await(started);
        yield* gate.close();
        yield* Effect.sleep(30);
        assert.equal(resolved, false);
      }),
    ),
  );
});

// Captures the default logger's own console output around one call, rather than providing a Logger
// through Effect.provide: request()'s pipeline runs on a fiber Effect.runFork starts with the default
// runtime, not with whatever context the calling test's own Effect graph carries, so no Effect.provide
// around test code can reach it. Bounded to one test by the finally block; node --test gives each test
// file its own process regardless.
const captureConsole = async (
  body: (lines: ReadonlyArray<string>) => Promise<void>,
): Promise<ReadonlyArray<string>> => {
  const lines: Array<string> = [];
  const originalLog = console.log;
  const originalError = console.error;
  const record = (...args: ReadonlyArray<unknown>) => {
    lines.push(args.map(String).join(" "));
  };
  console.log = record;
  console.error = record;
  try {
    await body(lines);
  } finally {
    console.log = originalLog;
    console.error = originalError;
  }
  return lines;
};

void test("a throwing approve() is logged, not swallowed", async () => {
  const registry = registryMake({ owner: "contents" });
  registry.install(
    Close,
    decisionAsync(() => Effect.succeed("allow")),
  );
  const lines = await captureConsole(async (logged) => {
    const gate = closeGateMake(
      () => {
        throw new Error("approve boom");
      },
      registry,
      Close,
      {},
      "allow",
    );
    gate.request();
    await waitUntil(
      () => logged.join("\n").includes("approve boom"),
      "the throwing approve to be reported",
    );
  });
  const joined = lines.join("\n");
  assert.ok(joined.includes("Close gate failed; request denied"), joined);
  assert.ok(joined.includes("approve boom"), joined);
});

void test("closing a gate mid-resolution logs nothing: interruption does not reach the failure report", async () => {
  const registry = registryMake({ owner: "contents" });
  const started = Deferred.makeUnsafe<void>();
  registry.install(
    Close,
    decisionAsync(() =>
      Effect.gen(function* () {
        yield* Deferred.succeed(started, undefined);
        return yield* Effect.never;
      }),
    ),
  );
  const lines = await captureConsole(async () => {
    let approved = 0;
    const gate = closeGateMake(
      () => {
        approved++;
      },
      registry,
      Close,
      {},
      "allow",
    );
    gate.request();
    await Effect.runPromise(Deferred.await(started));
    await Effect.runPromise(gate.close());
    await Effect.runPromise(Effect.sleep(20));
    assert.equal(approved, 0);
  });
  assert.deepEqual(lines, [], lines.join("\n"));
});

// ADV8, through the real production door: fix round 3's registry fix (resolveSync/resolveAsync now
// pass listFor(decidable) instead of `entries.get(decidable) ?? []`) closes a cold-list variant of the
// same widening probe B pinned. `App.Quit`'s own shape — restrictive, fallback "allow" — is what makes
// this observable through a gate at all: a resolution reaching CloseGate's fallback because a decider
// was missed looks exactly like "nothing is installed", which is indistinguishable from a real
// approval unless the fallback and the installed decider's answer disagree.
const QuitLike = decidable({
  key: "contents/test-adv8-quit-like",
  owner: "contents",
  event: Schema.Struct({}),
  answer: Schema.Literals(["deny", "allow"]),
  fallback: "allow",
  timing: "async",
  composition: "restrictive",
  order: ["deny", "allow"],
});

void test("ADV8: a decider installed immediately after request(), on a decidable that has never had one before, is still consulted", async () => {
  // Warm: this decidable's entry list already exists (something was installed and removed earlier),
  // so the gate's call-time resolveAsync() and the resolution's own lazy read are the same array
  // either way. This half is the control — it must pass regardless of the fix.
  const warmRegistry = registryMake({ owner: "contents" });
  const removeNoop = warmRegistry.install(
    QuitLike,
    sync(() => Pass),
  );
  removeNoop();
  let warmApproved = 0;
  let warmDenyCalls = 0;
  const warmGate = closeGateMake(
    () => {
      warmApproved++;
    },
    warmRegistry,
    QuitLike,
    {},
    "allow",
  );
  warmGate.request();
  warmRegistry.install(
    QuitLike,
    decisionAsync(() => {
      warmDenyCalls += 1;
      return Effect.succeed("deny");
    }),
  );
  await waitUntil(() => warmDenyCalls === 1, "warm: the installed deny decider to be consulted");
  assert.equal(warmApproved, 0, "warm: a deny decider must keep the gate from approving");

  // Cold: this registry has never had a decider installed for QuitLike before request() is called.
  // Before the fix, request()'s own call to resolveAsync() captured a disconnected empty array at
  // that moment, and the decider installed a line later landed in a different array the resolution's
  // lazy snapshot never saw.
  const coldRegistry = registryMake({ owner: "contents" });
  let coldApproved = 0;
  let coldDenyCalls = 0;
  const coldGate = closeGateMake(
    () => {
      coldApproved++;
    },
    coldRegistry,
    QuitLike,
    {},
    "allow",
  );
  coldGate.request();
  coldRegistry.install(
    QuitLike,
    decisionAsync(() => {
      coldDenyCalls += 1;
      return Effect.succeed("deny");
    }),
  );
  await waitUntil(() => coldDenyCalls === 1, "cold: the installed deny decider to be consulted");
  // On App.Quit, whose approve() requests application shutdown, this is the difference between the
  // application quitting and staying open while an installed "deny" decider was never asked.
  assert.equal(
    coldApproved,
    0,
    "cold: a deny decider installed right after request() must not be missed",
  );
});

void test("the application gate is wired to App.Quit: no decider approves, a deny decider does not", async () => {
  let approved = 0;
  const owner = appRuntimeMake(() => {
    approved++;
    return true;
  });
  owner.gate.request();
  await waitUntil(
    () => approved === 1,
    "App.Quit's allow fallback to approve when nothing is installed",
  );
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        yield* registryDecide(owner.registry, { isClosed: owner.isClosed })(
          App.Quit,
          decisionAsync(() => Effect.succeed("deny")),
        );
        owner.gate.request();
        yield* Effect.sleep(10);
        assert.equal(approved, 1, "a deny decider must keep the application running");
      }).pipe(Effect.provide(main)),
    ),
  );
  await Effect.runPromise(owner.close());
});

void test("owner.exit(code) bypasses the quit decider, approves with that code, and answers that a later exit lost", async () => {
  const calls: Array<number | undefined> = [];
  const owner = appRuntimeMake(firstWins(calls));
  let decided = 0;
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        yield* registryDecide(owner.registry, { isClosed: owner.isClosed })(
          App.Quit,
          decisionAsync(() => {
            decided++;
            return Effect.succeed("deny");
          }),
        );
        assert.equal(owner.exit(7), true, "the first exit is the one the application exits with");
        yield* Effect.sleep(10);
        assert.deepEqual(calls, [7], "exit must approve with the given code");
        assert.equal(decided, 0, "exit must never consult the quit decider");
        assert.equal(owner.exit(9), false, "a later exit, once one is in progress, is refused");
        assert.deepEqual(
          calls,
          [7, 9],
          "the refusal is the approval's answer, not the owner's silence",
        );
      }).pipe(Effect.provide(main)),
    ),
  );
  await Effect.runPromise(owner.close());
});

void test("owner.gate.request() still approves with no code", async () => {
  const calls: Array<number | undefined> = [];
  const owner = appRuntimeMake(firstWins(calls));
  owner.gate.request();
  await waitUntil(() => calls.length === 1, "the gate's fallback approval");
  assert.deepEqual(calls, [undefined]);
  await Effect.runPromise(owner.close());
});

void test("owner.exit refuses a non-integer or an out-of-range code", async () => {
  const calls: Array<number | undefined> = [];
  const owner = appRuntimeMake(firstWins(calls));
  assert.equal(owner.exit(3.5), false);
  assert.equal(owner.exit(-1), false);
  assert.equal(owner.exit(256), false);
  assert.equal(owner.exit(Number.NaN), false);
  await Effect.runPromise(Effect.sleep(10));
  assert.deepEqual(calls, [], "an invalid exit code must never reach approve");
  await Effect.runPromise(owner.close());
});

void test("owner.exit accepts the 0 and 255 boundary codes", async () => {
  const low: Array<number | undefined> = [];
  const lowOwner = appRuntimeMake(firstWins(low));
  assert.equal(lowOwner.exit(0), true);
  await Effect.runPromise(Effect.sleep(5));
  assert.deepEqual(low, [0]);
  await Effect.runPromise(lowOwner.close());

  const high: Array<number | undefined> = [];
  const highOwner = appRuntimeMake(firstWins(high));
  assert.equal(highOwner.exit(255), true);
  await Effect.runPromise(Effect.sleep(5));
  assert.deepEqual(high, [255]);
  await Effect.runPromise(highOwner.close());
});

void test("an exit requested by a finalizer once shutdown has begun is refused, and the scope still closes with the first code", async () => {
  // App.run's loop, with no Electron: the program races the deferred every shutdown door settles.
  const quitRequested = Deferred.makeUnsafe<number | undefined>();
  const owner = appRuntimeMake((code) => Deferred.doneUnsafe(quitRequested, Effect.succeed(code)));
  const answers: Array<boolean> = [];
  const program = Effect.gen(function* () {
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        answers.push(owner.exit(2));
      }),
    );
    answers.push(owner.exit(3));
    return yield* Effect.never;
  });
  const outcome = await Effect.runPromise(
    Effect.scoped(program.pipe(Effect.raceFirst(Deferred.await(quitRequested)))).pipe(
      Effect.timeoutOption(2000),
    ),
  );
  assert.equal(outcome._tag, "Some", "the scope must close although a finalizer asked to exit");
  assert.equal(outcome.value, 3, "the first request's code is the one the loop exits with");
  assert.deepEqual(answers, [true, false], "the program's exit won; the finalizer's was refused");
  await Effect.runPromise(owner.close());
});

void test("launch requests retain early delivery, have one consumer, and survive observer interruption", async () => {
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const owner = appRuntimeMake(() => true);
        owner.offer({ kind: "url", url: "sewed://early" });
        const first = yield* owner.launches.pipe(Stream.take(1), Stream.runCollect);
        assert.deepEqual(first, [{ kind: "url", url: "sewed://early" }]);
        const observing = yield* Deferred.make<void>();
        const stream = yield* owner.launches.pipe(
          Stream.tap(() => Deferred.succeed(observing, undefined)),
          Stream.runDrain,
          Effect.forkScoped,
        );
        owner.offer({ kind: "file", path: "/tmp/first" });
        yield* Deferred.await(observing);
        const duplicate = yield* owner.launches.pipe(Stream.runDrain, Effect.flip);
        assert.equal(duplicate.code, "Limit");
        yield* Fiber.interrupt(stream);
        owner.offer({ kind: "file", path: "/tmp/second" });
        const second = yield* owner.launches.pipe(Stream.take(1), Stream.runCollect);
        assert.deepEqual(second, [{ kind: "file", path: "/tmp/second" }]);
        yield* owner.close();
        const closed = yield* owner.launches.pipe(Stream.runDrain, Effect.flip);
        assert.equal(closed.code, "Closed");
      }),
    ),
  );
});

void test("launch queues report overflow and malformed native input explicitly", async () => {
  const owner = appRuntimeMake(() => true);
  for (let index = 0; index < 129; index++) {
    owner.offer({ kind: "url", url: `sewed://${index}` });
  }
  const overflow = await Effect.runPromise(owner.launches.pipe(Stream.runDrain, Effect.flip));
  assert.equal(overflow.code, "Limit");
  await Effect.runPromise(owner.close());
  const invalid = appRuntimeMake(() => true);
  invalid.offer({ kind: "file", path: 12 });
  const failure = await Effect.runPromise(invalid.launches.pipe(Stream.runDrain, Effect.flip));
  assert.equal(failure.code, "Protocol");
  await Effect.runPromise(invalid.close());
});
