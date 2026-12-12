import assert from "node:assert/strict";
import { test } from "node:test";
import type { Bridge } from "../src/internal/Bridge.ts";
import type { Observation } from "../lib/Diagnostics.js";
import { forward } from "../lib/internal/RendererDiagnostics.js";
import { startRendererBlockingMonitor } from "../lib/internal/Tracing.js";

test("renderer observations have one batch in flight and a bounded waiting buffer", async () => {
  const batches: { events: unknown[]; dropped: number }[] = [];
  const acknowledgments: (() => void)[] = [];
  const bridge: Bridge = {
    hello: async () => undefined,
    open: async () => undefined,
    close: () => {},
    disconnect: () => {},
    subscribe: () => () => {},
    pathOf: () => "",
    observe: async (_session, batch) => {
      assert.ok(new TextEncoder().encode(batch).byteLength <= 256 * 1024);
      batches.push(JSON.parse(batch));
      await new Promise<void>((resolve) => acknowledgments.push(resolve));
    },
  };
  const sink = forward(bridge, "document");
  sink.emit({ _tag: "OwnerClosed", ownerId: "forged", reason: "terminated" });
  assert.equal(batches.length, 0);
  for (let index = 0; index < 1000; index++) {
    sink.emit({
      _tag: "RuntimeSample",
      runtime: "renderer",
      runtimeId: "document",
      threadId: 0,
      intervalMs: 500,
      delayMs: index,
    });
  }
  assert.equal(batches.length, 1);
  for (let index = 0; index < 5; index++) {
    acknowledgments.shift()?.();
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.equal(
    batches.reduce((sum, batch) => sum + batch.events.length, 0),
    257,
  );
  assert.equal(
    batches.reduce((sum, batch) => sum + batch.dropped, 0),
    743,
  );
  assert.ok(batches.every((batch) => batch.events.length <= 64));
  sink.close();
  sink.emit({
    _tag: "RuntimeSample",
    runtime: "renderer",
    runtimeId: "document",
    threadId: 0,
    intervalMs: 500,
    delayMs: 0,
  });
  assert.equal(batches.length, 5);
});

test("the renderer reports an oversized observation and stops on a rejected batch", async () => {
  const batches: unknown[] = [];
  const sink = forward(
    {
      hello: async () => undefined,
      open: async () => undefined,
      close: () => {},
      disconnect: () => {},
      subscribe: () => () => {},
      pathOf: () => "",
      observe: async (_session, batch) => {
        batches.push(JSON.parse(batch));
        throw new Error("document gone");
      },
    },
    "document",
  );
  const sample = {
    _tag: "RuntimeSample",
    runtime: "renderer",
    runtimeId: "document",
    threadId: 0,
    intervalMs: 500,
    delayMs: 0,
  } as const;
  sink.emit({ ...sample, runtimeId: "🧵".repeat(65536) });
  sink.emit(sample);
  await new Promise((resolve) => setImmediate(resolve));
  sink.emit(sample);
  assert.deepEqual(batches, [{ events: [], dropped: 1 }]);
});

test("startRendererBlockingMonitor captures sanitized LoAF scripts and rAF frame drops", () => {
  const originalPO = globalThis.PerformanceObserver;
  const originalRAF = globalThis.requestAnimationFrame;
  const originalCAF = globalThis.cancelAnimationFrame;

  const placement = { runtime: "renderer" as const, runtimeId: "renderer:1/a", threadId: 0 };

  try {
    // 1. Chromium LoAF path: strips query/hash from scriptUrl and picks longest blocking script.
    let loafCallback: ((list: { getEntries: () => readonly unknown[] }) => void) | undefined;
    let disconnected = false;
    class FakeLoafObserver {
      static supportedEntryTypes = ["long-animation-frame"];
      constructor(cb: (list: { getEntries: () => readonly unknown[] }) => void) {
        loafCallback = cb;
      }
      observe() {}
      disconnect() {
        disconnected = true;
      }
    }
    (globalThis as Record<string, unknown>)["PerformanceObserver"] = FakeLoafObserver;

    const loafEvents: Observation[] = [];
    const stopLoaf = startRendererBlockingMonitor((obs) => loafEvents.push(obs), placement);
    loafCallback?.({
      getEntries: () => [
        {
          duration: 120,
          blockingDuration: 70,
          scripts: [
            { duration: 15, sourceURL: "file:///app/small.js", invoker: "timer" },
            {
              duration: 95,
              sourceURL: "http://127.0.0.1:5173/src/editor.ts?token=secret#line=10",
              invoker: "event-listener:input",
            },
          ],
        },
      ],
    });
    stopLoaf();
    assert.equal(disconnected, true);
    assert.equal(loafEvents.length, 1);
    const loaf = loafEvents[0];
    assert.ok(loaf && loaf._tag === "BlockingEvent");
    assert.equal(loaf.kind, "long-animation-frame");
    assert.equal(loaf.durationMs, 120);
    assert.equal(loaf.blockingMs, 70);
    assert.equal(loaf.scriptUrl, "http://127.0.0.1:5173/src/editor.ts");
    assert.equal(loaf.invoker, "event-listener:input");
    assert.equal(JSON.stringify(loaf).includes("secret"), false);

    // 2. WebKit / fallback rAF jank path when LoAF is absent.
    (globalThis as Record<string, unknown>)["PerformanceObserver"] = undefined;
    let scheduledCb: ((now: number) => void) | undefined;
    let canceledId: number | undefined;
    (globalThis as Record<string, unknown>)["requestAnimationFrame"] = (
      cb: (now: number) => void,
    ) => {
      scheduledCb = cb;
      return 42;
    };
    (globalThis as Record<string, unknown>)["cancelAnimationFrame"] = (id: number) => {
      canceledId = id;
    };

    const rafEvents: Observation[] = [];
    const stopRaf = startRendererBlockingMonitor((obs) => rafEvents.push(obs), placement, {
      frameDropThresholdMs: 50,
    });
    const base = performance.now();
    scheduledCb?.(base + 12); // Normal frame -> ignored
    scheduledCb?.(base + 92); // 80 ms jump -> animation-frame-drop
    stopRaf();
    assert.equal(canceledId, 42);
    assert.equal(rafEvents.length, 1);
    const drop = rafEvents[0];
    assert.ok(drop && drop._tag === "BlockingEvent");
    assert.equal(drop.kind, "animation-frame-drop");
    assert.ok(drop.durationMs >= 79);
  } finally {
    (globalThis as Record<string, unknown>)["PerformanceObserver"] = originalPO;
    (globalThis as Record<string, unknown>)["requestAnimationFrame"] = originalRAF;
    (globalThis as Record<string, unknown>)["cancelAnimationFrame"] = originalCAF;
  }
});
