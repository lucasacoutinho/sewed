import { Effect, Layer, Stream, Tracer } from "effect";
import type { Scope } from "effect";
import { DevToolsClient } from "effect/devtools";
import { Diagnostics, MainContext, SewedError } from "@sewed/core";
import type {
  Health,
  HealthBudget,
  HealthReport,
  LeakKind,
  LeakWarning,
  MemorySummary,
  RuntimeStats,
  Snapshot,
  Span,
} from "./model.ts";
import { observeAttributes, traceStore } from "./tracing.ts";

export type {
  Health,
  HealthBudget,
  HealthReport,
  LeakKind,
  LeakWarning,
  MemorySummary,
  RuntimeStats,
  Snapshot,
  Span,
};

export interface Options {
  readonly capacity?: number;
  readonly intervalMs?: number;
  readonly blockingThresholdMs?: number;
  readonly memoryIntervalMs?: number;
  readonly stuckRequestMs?: number;
}

export interface Handle {
  readonly layer: Diagnostics.Collector["layer"];
  readonly snapshot: Effect.Effect<Snapshot>;
}

/**
 * Evaluates a headless DevTools snapshot against explicit latency, blocking, memory, and leak budgets.
 * Useful in automated tests, CI gates, and agent health checks.
 */
export const checkHealth = (snapshot: Snapshot, budget: HealthBudget = {}): HealthReport => {
  const violations: Array<string> = [];
  if (budget.maxRendererBlockingMs !== undefined) {
    for (const event of snapshot.health.blocking) {
      if (event.runtime === "renderer" && event.durationMs > budget.maxRendererBlockingMs) {
        const source = event.spanName ?? event.scriptUrl ?? event.kind;
        violations.push(
          `Renderer blocked ${event.durationMs.toFixed(1)} ms (> ${budget.maxRendererBlockingMs} ms) in ${source}`,
        );
      }
    }
  }
  if (budget.maxMainBlockingMs !== undefined) {
    for (const event of snapshot.health.blocking) {
      if (event.runtime === "main" && event.durationMs > budget.maxMainBlockingMs) {
        const source = event.spanName ?? event.scriptUrl ?? event.kind;
        violations.push(
          `Main blocked ${event.durationMs.toFixed(1)} ms (> ${budget.maxMainBlockingMs} ms) in ${source}`,
        );
      }
    }
  }
  if (budget.maxEventLoopP99Ms !== undefined) {
    for (const stats of snapshot.health.runtimeStats) {
      if (stats.p99DelayMs > budget.maxEventLoopP99Ms) {
        violations.push(
          `Runtime ${stats.runtimeId} event loop p99 ${stats.p99DelayMs.toFixed(1)} ms (> ${budget.maxEventLoopP99Ms} ms)`,
        );
      }
    }
  }
  if (budget.maxHeapGrowthBytes !== undefined) {
    for (const mem of snapshot.health.memory) {
      if (mem.heapGrowthBytes > budget.maxHeapGrowthBytes) {
        violations.push(
          `Runtime ${mem.runtimeId} heap grew by ${mem.heapGrowthBytes} bytes (> ${budget.maxHeapGrowthBytes} bytes)`,
        );
      }
    }
  }
  if (budget.maxLeaks !== undefined && snapshot.health.leaks.length > budget.maxLeaks) {
    for (const leak of snapshot.health.leaks) {
      violations.push(`[${leak.kind}] ${leak.message}`);
    }
  }
  return { ok: violations.length === 0, violations };
};

/** Fails with `SewedError({ code: "Limit" })` when `snapshot` exceeds any configured health budget. */
export const assertHealthy = (
  snapshot: Snapshot,
  budget: HealthBudget = {},
): Effect.Effect<void, SewedError> => {
  const report = checkHealth(snapshot, budget);
  if (report.ok) {
    return Effect.void;
  }
  return Effect.fail(
    new SewedError({
      code: "Limit",
      message: `Runtime health budget exceeded:\n- ${report.violations.join("\n- ")}`,
    }),
  );
};

export const make = (
  options: Options = {},
): Effect.Effect<Handle, SewedError, MainContext | Scope.Scope> =>
  Effect.gen(function* () {
    yield* MainContext;
    const capacity = options.capacity ?? 512;
    if (!Number.isSafeInteger(capacity) || capacity < 16 || capacity > 4096) {
      return yield* new SewedError({
        code: "Limit",
        message: "DevTools capacity must be between 16 and 4096",
      });
    }
    const collector = yield* Diagnostics.make({ capacity, tracing: true });
    yield* Diagnostics.runtimeHealth({
      ...(options.intervalMs === undefined ? null : { intervalMs: options.intervalMs }),
      ...(options.blockingThresholdMs === undefined
        ? null
        : { blockingThresholdMs: options.blockingThresholdMs }),
      ...(options.memoryIntervalMs === undefined
        ? null
        : { memoryIntervalMs: options.memoryIntervalMs }),
    }).pipe(Effect.provide(collector.layer));
    const traces = traceStore(capacity);
    yield* collector.changes.pipe(
      Stream.runForEach((record) => Effect.sync(() => traces.consume([record]))),
      Effect.forkScoped,
    );
    const instrumentation = Layer.merge(
      collector.layer,
      Layer.effect(
        Tracer.Tracer,
        DevToolsClient.makeTracer.pipe(
          Effect.provideService(DevToolsClient.DevToolsClient, traces),
          Effect.map((tracer) => observeAttributes(tracer, traces.sendUnsafe)),
        ),
      ),
    );
    const snapshot: Effect.Effect<Snapshot> = Effect.gen(function* () {
      const diagnostics = yield* collector.snapshot;
      traces.consume(diagnostics.events);
      const capturedAt = Date.now();
      return {
        capturedAt,
        capacity,
        diagnostics,
        ...traces.snapshot(),
        health: traces.health({
          complete: diagnostics.complete,
          dropped: diagnostics.dropped,
          resourceDropped: diagnostics.resourceDropped,
          now: capturedAt,
          ...(options.stuckRequestMs === undefined
            ? null
            : { stuckRequestMs: options.stuckRequestMs }),
        }),
      };
    });
    return { layer: instrumentation, snapshot };
  });

export const layer = (
  options: Options & { readonly enabled?: boolean } = {},
): Layer.Layer<never, SewedError, MainContext> =>
  (options.enabled ?? process.env.SEWED_DEVTOOLS === "1")
    ? Layer.unwrap(Effect.map(make(options), (tools) => tools.layer))
    : Layer.empty;
