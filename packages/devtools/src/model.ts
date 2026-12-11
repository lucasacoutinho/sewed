import type { Diagnostics } from "@sewed/core";

export interface Span extends Diagnostics.TraceSpan {
  readonly events: readonly Pick<Diagnostics.TraceEvent, "name" | "time">[];
}

export interface RuntimeStats extends Diagnostics.Placement {
  readonly sampleCount: number;
  readonly latestDelayMs: number;
  readonly p50DelayMs: number;
  readonly p95DelayMs: number;
  readonly p99DelayMs: number;
  readonly maxDelayMs: number;
  readonly blockingCount: number;
  readonly maxBlockingMs: number;
}

export interface MemorySummary extends Diagnostics.Placement {
  readonly sampleCount: number;
  readonly initialHeapUsedBytes: number;
  readonly latestHeapUsedBytes: number;
  readonly peakHeapUsedBytes: number;
  readonly heapGrowthBytes: number;
  readonly latestRssBytes?: number;
  readonly peakRssBytes?: number;
  readonly latestArrayBuffersBytes?: number;
  readonly peakArrayBuffersBytes?: number;
}

export type LeakKind =
  | "renderer-blocking"
  | "main-blocking"
  | "stuck-request"
  | "queue-backlog"
  | "memory-growth"
  | "resource-pressure";

export interface LeakWarning {
  readonly kind: LeakKind;
  readonly severity: "warning" | "error";
  readonly runtime: Diagnostics.Placement["runtime"];
  readonly runtimeId: string;
  readonly message: string;
  readonly recommendation: string;
  readonly spanName?: string;
  readonly binding?: string;
  readonly scriptUrl?: string;
  readonly durationMs?: number;
  readonly bytes?: number;
}

export interface HealthBudget {
  readonly maxRendererBlockingMs?: number;
  readonly maxMainBlockingMs?: number;
  readonly maxEventLoopP99Ms?: number;
  readonly maxLeaks?: number;
  readonly maxHeapGrowthBytes?: number;
}

export interface HealthReport {
  readonly ok: boolean;
  readonly violations: readonly string[];
}

export interface Health {
  readonly runtimes: readonly Diagnostics.RuntimeSample[];
  readonly runtimeStats: readonly RuntimeStats[];
  readonly blocking: readonly Diagnostics.BlockingEvent[];
  readonly memory: readonly MemorySummary[];
  readonly leaks: readonly LeakWarning[];
  readonly queues: readonly Diagnostics.QueueSample[];
  readonly dropped: number;
  readonly evicted: number;
  readonly complete: boolean;
}

export interface Snapshot {
  readonly capturedAt: number;
  readonly capacity: number;
  readonly diagnostics: Diagnostics.Snapshot;
  readonly spans: readonly Span[];
  readonly evictedSpans: number;
  readonly droppedTraceEvents: number;
  readonly health: Health;
}
