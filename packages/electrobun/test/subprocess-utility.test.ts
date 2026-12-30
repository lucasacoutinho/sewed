import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Effect, Fiber, Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";
import { Binding, Diagnostics, SewedError } from "@sewed/core";
import { DesktopBridge, Utility } from "@sewed/core/desktop";

const MathProtocol = RpcGroup.make(
  Rpc.make("pid", { success: Schema.Int, error: SewedError }),
  Rpc.make("add", {
    payload: { a: Schema.Int, b: Schema.Int },
    success: Schema.Int,
    error: SewedError,
  }),
);
const Maths = Binding.slot("subprocess/math", MathProtocol);
const math = Utility.entry(new URL("./fixtures/math-utility.mjs", import.meta.url), MathProtocol);

const FaultyProtocol = RpcGroup.make(
  Rpc.make("fault", {
    payload: {
      kind: Schema.Literals(["throw", "signal", "invalid-control", "invalid-diagnostics", "block"]),
    },
  }),
  Rpc.make("stall"),
);
const Faulty = Binding.slot("subprocess/faulty", FaultyProtocol);
const faulty = Utility.entry(
  new URL("./fixtures/faulty-utility.mjs", import.meta.url),
  FaultyProtocol,
);

const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const closures = (snapshot: Diagnostics.Snapshot) =>
  snapshot.events.flatMap(({ event }) => (event._tag === "OwnerClosed" ? [event] : []));

const eventually = (
  collector: Diagnostics.Collector,
  predicate: (snapshot: Diagnostics.Snapshot) => boolean,
) =>
  Effect.gen(function* () {
    for (let attempt = 0; attempt < 500; attempt++) {
      const snapshot = yield* collector.snapshot;
      if (predicate(snapshot)) {
        return snapshot;
      }
      yield* Effect.sleep(10);
    }
    assert.fail("Diagnostic state did not settle");
  });

void test(
  "interrupting startup ends the utility process while the caller's scope stays open",
  { timeout: 20_000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "sewed-stalled-utility-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const pidFile = join(dir, "pid");
    const url = new URL("./fixtures/stalled-utility.mjs", import.meta.url);
    url.searchParams.set("pidFile", pidFile);
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const starting = yield* Effect.forkChild(
            DesktopBridge.spawnSubprocess(Utility.entry(url, MathProtocol)),
          );
          let pid = 0;
          while (pid === 0) {
            yield* Effect.sleep(10);
            if (existsSync(pidFile)) {
              pid = Number(readFileSync(pidFile, "utf8"));
            }
          }
          assert.ok(isAlive(pid));
          yield* Fiber.interrupt(starting);
          assert.equal(isAlive(pid), false);
        }),
      ).pipe(Effect.provide(DesktopBridge.mainLayer)),
    );
  },
);

void test(
  "a utility whose executable cannot start fails without waiting for an exit",
  { timeout: 20_000 },
  async (t) => {
    const execPath = process.execPath;
    t.after(() => {
      process.execPath = execPath;
    });
    process.execPath = join(tmpdir(), "sewed-missing-runtime");
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const diagnostics = yield* Diagnostics.make();
          const error = yield* DesktopBridge.spawnSubprocess(math).pipe(
            Effect.provide(diagnostics.layer),
            Effect.timeout("1500 millis"),
            Effect.flip,
          );
          assert.ok(error instanceof SewedError, String(error));
          assert.equal(error.code, "Startup");
          const [closure] = closures(yield* diagnostics.snapshot);
          assert.equal(closure?.reason, "startup-failed");
          assert.equal(closure?.exitCode, undefined);
          assert.equal(closure?.crash, undefined);
        }),
      ).pipe(Effect.provide(DesktopBridge.mainLayer)),
    );
  },
);

void test(
  "scope closure and terminate both wait for a blocked utility to exit",
  { timeout: 30_000 },
  async () => {
    for (const method of ["scope-closed", "terminated"] as const) {
      await Effect.runPromise(
        Effect.scoped(
          Effect.gen(function* () {
            const diagnostics = yield* Diagnostics.make();
            const pid = yield* Effect.scoped(
              Effect.gen(function* () {
                const utility = yield* DesktopBridge.spawnSubprocess(faulty);
                yield* Effect.gen(function* () {
                  const client = yield* Faulty();
                  yield* client.fault({ kind: "block" });
                }).pipe(Effect.provide(Binding.layer([Binding.to(Faulty, utility)])));
                yield* Effect.sleep(100);
                assert.ok(isAlive(utility.processId));
                if (method === "terminated") {
                  yield* utility.terminate;
                  assert.equal(isAlive(utility.processId), false);
                }
                return utility.processId;
              }),
            ).pipe(Effect.provide(diagnostics.layer));
            assert.equal(isAlive(pid), false);
            const closed = closures(yield* diagnostics.snapshot);
            assert.deepEqual(
              closed.map(({ reason, crash }) => ({ reason, crash })),
              [{ reason: method, crash: undefined }],
            );
          }),
        ).pipe(Effect.provide(DesktopBridge.mainLayer)),
      );
    }
  },
);

void test(
  "subprocess utilities forward validated diagnostics in both serialization modes",
  { timeout: 30_000 },
  async () => {
    // More events than one batch holds, so later ones arrive only if main acknowledges.
    const calls = 80;
    for (const serialization of ["json", "advanced"] as const) {
      await Effect.runPromise(
        Effect.scoped(
          Effect.gen(function* () {
            const diagnostics = yield* Diagnostics.make({ capacity: 4096, tracing: true });
            const id = yield* Effect.scoped(
              Effect.gen(function* () {
                const utility = yield* DesktopBridge.spawnSubprocess(
                  math,
                  undefined,
                  serialization,
                );
                yield* Effect.gen(function* () {
                  const client = yield* Maths();
                  for (let a = 0; a < calls; a++) {
                    assert.equal(yield* client.add({ a, b: 1 }), a + 1);
                  }
                }).pipe(Effect.provide(Binding.layer([Binding.to(Maths, utility)])));
                const snapshot = yield* eventually(
                  diagnostics,
                  ({ events }) =>
                    events.filter(
                      ({ event }) => event._tag === "RequestEnded" && event.ownerId === utility.id,
                    ).length === calls &&
                    events.some(
                      ({ event }) =>
                        event._tag === "RuntimeSample" && event.runtimeId === utility.id,
                    ),
                );
                const owner = snapshot.owners.find(({ ownerId }) => ownerId === utility.id);
                assert.equal(owner?.runtime, "utility");
                assert.equal(owner?.processId, utility.processId);
                assert.equal(owner?.runtimeId, utility.id);
                return utility.id;
              }),
            ).pipe(Effect.provide(diagnostics.layer));
            const snapshot = yield* diagnostics.snapshot;
            assert.equal(snapshot.owners.length, 0);
            assert.equal(snapshot.requests.length, 0);
            assert.deepEqual(closures(snapshot), [
              { _tag: "OwnerClosed", ownerId: id, reason: "scope-closed", exitCode: 0 },
            ]);
          }),
        ).pipe(Effect.provide(DesktopBridge.mainLayer)),
      );
    }
  },
);

void test(
  "subprocess overload reports a gap and exit clears the in-flight request",
  { timeout: 20_000 },
  async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const diagnostics = yield* Diagnostics.make({ capacity: 2048, tracing: true });
          yield* Effect.gen(function* () {
            const utility = yield* DesktopBridge.spawnSubprocess(faulty);
            yield* Effect.gen(function* () {
              const client = yield* Faulty();
              const pending = yield* Effect.forkChild(client.stall());
              const live = yield* eventually(diagnostics, (s) => s.dropped > 0);
              assert.equal(live.complete, false);
              assert.ok(
                live.requests.some((r) => r.ownerId === utility.id && r.procedure === "stall"),
              );
              assert.ok(
                live.events.some(
                  ({ event }) => event._tag === "EventsDropped" && event.ownerId === utility.id,
                ),
              );
              yield* utility.terminate;
              yield* Fiber.await(pending);
              const ended = yield* diagnostics.snapshot;
              assert.equal(ended.requests.length, 0);
              assert.equal(ended.owners.length, 0);
            }).pipe(Effect.provide(Binding.layer([Binding.to(Faulty, utility)])));
          }).pipe(Effect.provide(diagnostics.layer));
        }),
      ).pipe(Effect.provide(DesktopBridge.mainLayer)),
    );
  },
);

void test(
  "a utility failure after startup records its category and exit code without its text",
  { timeout: 30_000 },
  async () => {
    const faults = [
      { kind: "throw", expected: { reason: "exited", exitCode: 1, crash: "nonzero-exit" } },
      { kind: "signal", expected: { reason: "exited", crash: "signal" } },
      {
        kind: "invalid-control",
        expected: { reason: "scope-closed", exitCode: 0, crash: "protocol-error" },
      },
      {
        kind: "invalid-diagnostics",
        expected: { reason: "scope-closed", exitCode: 0, crash: "protocol-error" },
      },
    ] as const;
    for (const { kind, expected } of faults) {
      // Windows has no signals. Killing itself there is an ordinary nonzero exit.
      if (kind === "signal" && process.platform === "win32") {
        continue;
      }
      await Effect.runPromise(
        Effect.scoped(
          Effect.gen(function* () {
            const diagnostics = yield* Diagnostics.make();
            yield* Effect.gen(function* () {
              const utility = yield* DesktopBridge.spawnSubprocess(faulty);
              yield* Effect.gen(function* () {
                const client = yield* Faulty();
                // The process can end before its reply is flushed. Only the exit matters here.
                yield* Effect.exit(client.fault({ kind }));
                yield* utility.awaitExit;
              }).pipe(Effect.provide(Binding.layer([Binding.to(Faulty, utility)])));
              const snapshot = yield* diagnostics.snapshot;
              assert.deepEqual(closures(snapshot), [
                { _tag: "OwnerClosed", ownerId: utility.id, ...expected },
              ]);
              assert.equal(snapshot.owners.length, 0);
              assert.equal(JSON.stringify(snapshot).includes("Injected"), false);
            }).pipe(Effect.provide(diagnostics.layer));
          }),
        ).pipe(Effect.provide(DesktopBridge.mainLayer)),
      );
    }
  },
);
