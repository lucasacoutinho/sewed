import assert from "node:assert/strict";
import { test } from "node:test";
import { Effect } from "effect";
import { run as nativeAnswerRun } from "../src/internal/NativeAnswer.ts";

/**
 * Every resolution below is a synchronous Effect (`Effect.succeed`, `Effect.die`,
 * `Effect.interrupt`) with no real suspension point, so `Effect.runFork`'s fiber runs to completion
 * — reply, log, and any fallback `failed()` call included — before `NativeAnswer.run` itself
 * returns. Asserting immediately after the call is not a race: there is no pending work left to
 * race against, which is also what lets these tests avoid a fixed sleep entirely, positive or
 * negative.
 *
 * `internal/NativeAnswer.ts`'s own `Effect.runFork` uses the default runtime, not whatever context
 * a wrapping `Effect.provide` in a test establishes — the same reason
 * `decision-registry.test.ts`'s hook-detach test captures `console.log` rather than installing an
 * `Effect.provide(Logger.layer(...))` around the call. The default logger writes there.
 */
const capturedLog = (run: () => void): ReadonlyArray<string> => {
  const original = console.log;
  const lines: Array<string> = [];
  console.log = (...args: Array<unknown>) => {
    lines.push(args.map(String).join(" "));
  };
  try {
    run();
  } finally {
    console.log = original;
  }
  return lines;
};

void test("replies with the answer when the resolution succeeds", () => {
  const replies: Array<string> = [];
  nativeAnswerRun({
    label: "test/answer",
    resolution: Effect.succeed("allow"),
    reply: (answer: string) => replies.push(answer),
    failed: () => replies.push("closed"),
  });
  assert.deepEqual(replies, ["allow"]);
});

void test("replies with the closed form when the resolution dies", () => {
  const replies: Array<string> = [];
  capturedLog(() => {
    nativeAnswerRun({
      label: "test/answer",
      resolution: Effect.die(new Error("decider boom")),
      reply: (answer: string) => replies.push(answer),
      failed: () => replies.push("closed"),
    });
  });
  assert.deepEqual(replies, ["closed"]);
});

void test("replies with the closed form when reply itself throws", () => {
  const attempts: Array<string> = [];
  capturedLog(() => {
    nativeAnswerRun({
      label: "test/answer",
      resolution: Effect.succeed("allow"),
      reply: () => {
        attempts.push("reply");
        throw new Error("Electron rejected the answer");
      },
      failed: () => attempts.push("closed"),
    });
  });
  assert.deepEqual(attempts, ["reply", "closed"]);
});

void test("replies with the closed form when the resolution is interrupted", () => {
  const replies: Array<string> = [];
  capturedLog(() => {
    nativeAnswerRun({
      label: "test/answer",
      resolution: Effect.interrupt,
      reply: (answer: string) => replies.push(answer),
      failed: () => replies.push("closed"),
    });
  });
  assert.deepEqual(replies, ["closed"]);
});

void test("never replies twice: a settled resolution runs exactly one of reply or failed, never both", () => {
  const succeeded: Array<string> = [];
  capturedLog(() => {
    nativeAnswerRun({
      label: "test/answer-success",
      resolution: Effect.succeed("allow"),
      reply: (answer: string) => succeeded.push(`reply:${answer}`),
      failed: () => succeeded.push("failed"),
    });
  });
  assert.deepEqual(succeeded, ["reply:allow"]);

  const died: Array<string> = [];
  capturedLog(() => {
    nativeAnswerRun({
      label: "test/answer-died",
      resolution: Effect.die(new Error("decider boom")),
      reply: (answer: string) => died.push(`reply:${answer}`),
      failed: () => died.push("failed"),
    });
  });
  assert.deepEqual(died, ["failed"]);
});

void test("logs the cause naming the label when the resolution does not settle successfully", () => {
  const lines = capturedLog(() => {
    nativeAnswerRun({
      label: "test/logged-answer",
      resolution: Effect.die(new Error("decider boom")),
      reply: () => {},
      failed: () => {},
    });
  });
  assert.ok(
    lines.some((line) => line.includes("test/logged-answer") && line.includes("decider boom")),
    lines.join("\n"),
  );
});

void test("survives a throwing failed: the defect is logged and swallowed rather than escaping", () => {
  let threw = false;
  const lines = capturedLog(() => {
    try {
      nativeAnswerRun({
        label: "test/answer",
        resolution: Effect.die(new Error("decider boom")),
        reply: () => {},
        failed: () => {
          throw new Error("native reply rejected the closed form too");
        },
      });
    } catch {
      threw = true;
    }
  });
  assert.equal(threw, false, "a throwing failed() must not escape run()");
  assert.ok(
    lines.some((line) => line.includes("native reply rejected the closed form too")),
    lines.join("\n"),
  );
});

/**
 * A cause whose own `message`/`stack` getters throw is decider-reachable, not exotic: a decider that
 * answers a hostile value has that value carried into a `SchemaError` cause by `resolveCore`'s own
 * `decodeAnswer`. Rendering a cause is exactly what `Effect.logError` does, so this is the render
 * path `internal/DecisionRegistry.ts:170-175` already contains its own failure log against — the
 * fix this test pins is that `NativeAnswer.run` answers the callback *before* attempting to log, so
 * a log that dies cannot cost the reply.
 */
const hostileCause = (): Error => {
  const cause = new Error("placeholder");
  Object.defineProperty(cause, "message", {
    get(): string {
      throw new Error("hostile message getter");
    },
  });
  return cause;
};

void test("the native callback is answered even when the cause cannot be rendered", () => {
  const replies: Array<string> = [];
  nativeAnswerRun({
    label: "test/answer",
    resolution: Effect.die(hostileCause()),
    reply: (answer: string) => replies.push(`reply:${answer}`),
    failed: () => replies.push("closed"),
  });
  assert.deepEqual(replies, ["closed"]);
});

void test("the native callback is answered even when the logger itself throws", () => {
  const replies: Array<string> = [];
  const original = console.log;
  console.log = () => {
    throw new Error("logger sink is closed");
  };
  try {
    nativeAnswerRun({
      label: "test/answer",
      resolution: Effect.die(new Error("decider boom")),
      reply: (answer: string) => replies.push(`reply:${answer}`),
      failed: () => replies.push("closed"),
    });
  } finally {
    console.log = original;
  }
  assert.deepEqual(replies, ["closed"]);
});
