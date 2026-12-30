import { Context, Effect, Fiber, Option, Scheduler, Tracer } from "effect";
import type { Scope } from "effect";
import type {
  BlockingEvent,
  MemorySample,
  Observation,
  Placement,
  TraceSpan,
} from "../Diagnostics.ts";
import { location, sink } from "./Diagnostics.ts";

const maxLabelLength = 512;
const maxIdentifierLength = 256;
const defaultIntervalMs = 500;
const defaultRendererBlockingMs = 16;
const defaultHostBlockingMs = 50;
const defaultFrameDropMs = 50;
const frameBudgetMs = 1000 / 60;

export interface HealthOptions {
  readonly intervalMs?: number;
  /** Emit a `BlockingEvent` when event-loop lag meets or exceeds this threshold (ms). */
  readonly blockingThresholdMs?: number;
  /** Interval between `MemorySample` emissions (ms, defaults to `intervalMs * 4`). */
  readonly memoryIntervalMs?: number;
}

export type InstrumentOptions = HealthOptions;

interface FrameScript {
  readonly duration?: number;
  readonly sourceURL?: string;
  readonly invoker?: string;
}

interface ActiveSpanInfo {
  name?: string | undefined;
  ownerId?: string | undefined;
  binding?: string | undefined;
  turnId: number;
  inTurn: boolean;
  turnAttributed: boolean;
}

interface EventLoopDelayMonitor {
  enable(): void;
  disable(): void;
  reset(): void;
  readonly max: number;
}

interface PerfHooksModule {
  readonly monitorEventLoopDelay?: (options?: {
    readonly resolution?: number;
  }) => EventLoopDelayMonitor;
}

const perfHooksModule = (): PerfHooksModule | undefined => {
  if (typeof process === "undefined" || typeof process.getBuiltinModule !== "function") {
    return undefined;
  }
  try {
    return process.getBuiltinModule("node:perf_hooks") as PerfHooksModule | undefined;
  } catch {
    return undefined;
  }
};

const maxTimestamp = 10n ** 39n - 1n;

const clampLabel = (value: string): string =>
  value.length <= maxLabelLength ? value : value.slice(0, maxLabelLength);

const label = (value: unknown): string | undefined =>
  typeof value === "string" ? clampLabel(value) : undefined;

const identifier = (value: string): string =>
  value.length === 0
    ? "unknown"
    : value.length <= maxIdentifierLength
      ? value
      : value.slice(0, maxIdentifierLength);

const timestamp = (value: bigint): string =>
  value >= 0n && value <= maxTimestamp ? String(value) : "0";

const placementOf = (placement: Placement): Placement => ({
  ...placement,
  runtimeId: identifier(placement.runtimeId),
});

const sanitizeUrl = (raw: string): string | undefined => {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return undefined;
  }
  try {
    const parsed = new URL(trimmed);
    parsed.search = "";
    parsed.hash = "";
    return parsed.href.slice(0, maxLabelLength);
  } catch {
    const cut = trimmed.split(/[?#]/, 1)[0] ?? "";
    return cut === "" ? undefined : cut.slice(0, maxLabelLength);
  }
};

const attributeLabel = (span: Tracer.Span, key: string): string | undefined =>
  label(span.attributes.get(key));

const outcomeOf = (status: Tracer.SpanStatus): TraceSpan["outcome"] => {
  if (status._tag === "Started") {
    return "running";
  }
  return status.exit._tag === "Success" ? "success" : "failure";
};

const spanObservation = (
  span: Tracer.Span,
  locationInfo: Placement,
  traceId: string,
  spanId: string,
): TraceSpan => {
  const status = span.status;
  const parent = Option.getOrUndefined(span.parent);
  const ownerId = attributeLabel(span, "sewed.owner.id");
  const binding = attributeLabel(span, "sewed.binding");
  return {
    _tag: "TraceSpan",
    traceId,
    spanId,
    ...(parent === undefined ? null : { parentId: identifier(parent.spanId) }),
    name: clampLabel(span.name),
    startTime: timestamp(status.startTime),
    ...(status._tag === "Ended" ? { endTime: timestamp(status.endTime) } : null),
    outcome: outcomeOf(status),
    ...(ownerId === undefined ? null : { ownerId }),
    ...(binding === undefined ? null : { binding }),
    ...locationInfo,
  };
};

const spanEvent = (
  traceId: string,
  spanId: string,
  name: string,
  time: bigint,
  locationInfo: Placement,
): Observation =>
  locationInfo.processId === undefined
    ? {
        _tag: "TraceEvent",
        traceId,
        spanId,
        name: clampLabel(name),
        time: timestamp(time),
        runtime: locationInfo.runtime,
        threadId: locationInfo.threadId,
        runtimeId: locationInfo.runtimeId,
      }
    : {
        _tag: "TraceEvent",
        traceId,
        spanId,
        name: clampLabel(name),
        time: timestamp(time),
        runtime: locationInfo.runtime,
        threadId: locationInfo.threadId,
        processId: locationInfo.processId,
        runtimeId: locationInfo.runtimeId,
      };

const recordSpanInfo = (span: Tracer.Span, target: ActiveSpanInfo): void => {
  target.name = clampLabel(span.name);
  target.ownerId = attributeLabel(span, "sewed.owner.id");
  target.binding = attributeLabel(span, "sewed.binding");
};

const observedTracer = (
  current: Tracer.Tracer,
  observer: (observation: Observation) => void,
  placement: Placement,
  thresholdMs: number,
  activeSpan: ActiveSpanInfo,
): Tracer.Tracer => {
  const locationInfo = placementOf(placement);
  return Tracer.make({
    context: current.context,
    span(options) {
      const span = current.span(options);
      if (!span.sampled) {
        return span;
      }
      const traceId = identifier(span.traceId);
      const spanId = identifier(span.spanId);
      recordSpanInfo(span, activeSpan);
      const startedTurnId = activeSpan.turnId;
      const startedInTurn = activeSpan.inTurn;
      const startedAt = performance.now();
      observer(spanObservation(span, locationInfo, traceId, spanId));
      return {
        _tag: span._tag,
        get name() {
          return span.name;
        },
        get spanId() {
          return span.spanId;
        },
        get traceId() {
          return span.traceId;
        },
        get parent() {
          return span.parent;
        },
        get annotations() {
          return span.annotations;
        },
        get status() {
          return span.status;
        },
        get attributes() {
          return span.attributes;
        },
        get links() {
          return span.links;
        },
        get sampled() {
          return span.sampled;
        },
        get kind() {
          return span.kind;
        },
        end(endTime, exit) {
          const wasEnded = span.status._tag === "Ended";
          span.end.call(span, endTime, exit);
          const statusAfter: Tracer.SpanStatus = span.status;
          if (!wasEnded && statusAfter._tag === "Ended") {
            observer(spanObservation(span, locationInfo, traceId, spanId));
            // Same synchronous scheduler turn (zero yields) => pure synchronous CPU block.
            if (startedInTurn && activeSpan.inTurn && activeSpan.turnId === startedTurnId) {
              const syncDurationMs = performance.now() - startedAt;
              if (syncDurationMs >= thresholdMs) {
                activeSpan.turnAttributed = true;
                const ownerId = attributeLabel(span, "sewed.owner.id");
                const binding = attributeLabel(span, "sewed.binding");
                observer({
                  _tag: "BlockingEvent",
                  kind: "effect-turn",
                  durationMs: syncDurationMs,
                  blockingMs: Math.max(0, syncDurationMs - thresholdMs),
                  spanName: clampLabel(span.name),
                  ...(ownerId === undefined ? null : { ownerId }),
                  ...(binding === undefined ? null : { binding }),
                  ...locationInfo,
                });
              }
            }
          }
        },
        attribute(key, value) {
          span.attribute.call(span, key, value);
          if (key === "sewed.owner.id" || key === "sewed.binding") {
            recordSpanInfo(span, activeSpan);
            observer(spanObservation(span, locationInfo, traceId, spanId));
          }
        },
        event(name, startTime, attributes) {
          span.event.call(span, name, startTime, attributes);
          observer(spanEvent(traceId, spanId, name, startTime, locationInfo));
        },
        addLinks(links) {
          span.addLinks.call(span, links);
        },
      };
    },
  });
};

const observedScheduler = (
  base: Scheduler.Scheduler,
  observer: (observation: Observation) => void,
  placement: Placement,
  thresholdMs: number,
  activeSpan: ActiveSpanInfo,
): Scheduler.Scheduler => {
  const locationInfo = placementOf(placement);
  return {
    executionMode: base.executionMode,
    shouldYield(fiber) {
      const parent = Context.getOrUndefined(fiber.context, Tracer.ParentSpan);
      if (parent !== undefined && parent._tag === "Span") {
        recordSpanInfo(parent, activeSpan);
      }
      return base.shouldYield(fiber);
    },
    makeDispatcher() {
      const dispatcher = base.makeDispatcher();
      return {
        scheduleTask(task, priority) {
          dispatcher.scheduleTask(() => {
            const prevInTurn = activeSpan.inTurn;
            const prevTurnId = activeSpan.turnId;
            const prevAttributed = activeSpan.turnAttributed;
            const prevName = activeSpan.name;
            const prevOwner = activeSpan.ownerId;
            const prevBinding = activeSpan.binding;
            activeSpan.turnId = prevTurnId + 1;
            activeSpan.inTurn = true;
            activeSpan.turnAttributed = false;
            activeSpan.name = undefined;
            activeSpan.ownerId = undefined;
            activeSpan.binding = undefined;
            const start = performance.now();
            try {
              task();
            } finally {
              const durationMs = performance.now() - start;
              const attributed = activeSpan.turnAttributed;
              const spanName = activeSpan.name;
              const ownerId = activeSpan.ownerId;
              const binding = activeSpan.binding;
              activeSpan.inTurn = prevInTurn;
              activeSpan.turnAttributed = prevAttributed || attributed;
              activeSpan.name = prevName;
              activeSpan.ownerId = prevOwner;
              activeSpan.binding = prevBinding;
              if (!attributed && durationMs >= thresholdMs) {
                const event: BlockingEvent = {
                  _tag: "BlockingEvent",
                  kind: "effect-turn",
                  durationMs,
                  blockingMs: Math.max(0, durationMs - thresholdMs),
                  ...(spanName === undefined ? null : { spanName }),
                  ...(ownerId === undefined ? null : { ownerId }),
                  ...(binding === undefined ? null : { binding }),
                  ...locationInfo,
                };
                observer(event);
              }
            }
          }, priority);
        },
        flush() {
          dispatcher.flush();
        },
      };
    },
  };
};

const sampleMemory = (placement: Placement): MemorySample | undefined => {
  if (typeof process !== "undefined" && typeof process.memoryUsage === "function") {
    try {
      const mem = process.memoryUsage();
      if (Number.isFinite(mem.heapUsed) && mem.heapUsed >= 0) {
        return {
          _tag: "MemorySample",
          heapUsedBytes: mem.heapUsed,
          ...(Number.isFinite(mem.heapTotal) && mem.heapTotal >= 0
            ? { heapTotalBytes: mem.heapTotal }
            : null),
          ...(Number.isFinite(mem.rss) && mem.rss >= 0 ? { rssBytes: mem.rss } : null),
          ...(Number.isFinite(mem.external) && mem.external >= 0
            ? { externalBytes: mem.external }
            : null),
          ...(Number.isFinite(mem.arrayBuffers) && mem.arrayBuffers >= 0
            ? { arrayBuffersBytes: mem.arrayBuffers }
            : null),
          ...placementOf(placement),
        };
      }
    } catch {
      return undefined;
    }
  }
  // Chromium alone reports its heap here.
  const perfMemory = "memory" in performance ? performance.memory : undefined;
  if (
    typeof perfMemory === "object" &&
    perfMemory !== null &&
    "usedJSHeapSize" in perfMemory &&
    typeof perfMemory.usedJSHeapSize === "number" &&
    Number.isFinite(perfMemory.usedJSHeapSize) &&
    perfMemory.usedJSHeapSize >= 0
  ) {
    return {
      _tag: "MemorySample",
      heapUsedBytes: perfMemory.usedJSHeapSize,
      ...("totalJSHeapSize" in perfMemory &&
      typeof perfMemory.totalJSHeapSize === "number" &&
      Number.isFinite(perfMemory.totalJSHeapSize) &&
      perfMemory.totalJSHeapSize >= 0
        ? { heapTotalBytes: perfMemory.totalJSHeapSize }
        : null),
      ...placementOf(placement),
    };
  }
  return undefined;
};

const checkedPositive = (value: number | undefined, fallback: number, name: string): number => {
  const resolved = value ?? fallback;
  if (!Number.isFinite(resolved) || resolved <= 0) {
    throw new RangeError(`${name} must be greater than zero`);
  }
  return resolved;
};

const defaultThresholdFor = (placement: Placement): number =>
  placement.runtime === "renderer" ? defaultRendererBlockingMs : defaultHostBlockingMs;

const startEventLoopDelayMonitor = (): EventLoopDelayMonitor | undefined => {
  const hooks = perfHooksModule();
  if (hooks?.monitorEventLoopDelay === undefined) {
    return undefined;
  }
  try {
    const monitor = hooks.monitorEventLoopDelay({ resolution: 10 });
    monitor.enable();
    return monitor;
  } catch {
    return undefined;
  }
};

/** Start a scoped event-loop lag, blocking, and memory sampler when diagnostics opted into tracing. */
export const health = (options: HealthOptions = {}): Effect.Effect<void, never, Scope.Scope> =>
  Effect.gen(function* () {
    const observer = yield* sink;
    if (observer?.tracing !== true) {
      return;
    }
    const placement = yield* location;
    const intervalMs = yield* Effect.sync(() =>
      checkedPositive(options.intervalMs, defaultIntervalMs, "Runtime health interval"),
    );
    const blockingThresholdMs = yield* Effect.sync(() =>
      checkedPositive(
        options.blockingThresholdMs,
        defaultThresholdFor(placement),
        "Blocking threshold",
      ),
    );
    const memoryIntervalMs = yield* Effect.sync(() =>
      checkedPositive(options.memoryIntervalMs, intervalMs * 4, "Memory sample interval"),
    );
    const locationInfo = placementOf(placement);
    const monitor = yield* Effect.sync(startEventLoopDelayMonitor);
    if (monitor !== undefined) {
      const activeMonitor = monitor;
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          try {
            activeMonitor.disable();
          } catch {
            // Ignore teardown errors.
          }
        }),
      );
    }
    let expected = performance.now() + intervalMs;
    let lastMemorySampleAt = -Infinity;
    yield* Effect.forkScoped(
      Effect.forever(
        Effect.sleep(intervalMs).pipe(
          Effect.andThen(
            Effect.sync(() => {
              const now = performance.now();
              let delayMs = Math.max(0, now - expected);
              if (monitor !== undefined) {
                const maxNs = monitor.max;
                monitor.reset();
                if (Number.isFinite(maxNs) && maxNs > 0) {
                  const maxMs = maxNs / 1_000_000;
                  if (maxMs > delayMs) {
                    delayMs = maxMs;
                  }
                }
              }
              observer.emit({
                _tag: "RuntimeSample",
                delayMs,
                intervalMs,
                ...locationInfo,
              });
              if (delayMs >= blockingThresholdMs) {
                observer.emit({
                  _tag: "BlockingEvent",
                  kind: "event-loop",
                  durationMs: delayMs,
                  blockingMs: Math.max(0, delayMs - blockingThresholdMs),
                  ...locationInfo,
                });
              }
              if (now - lastMemorySampleAt >= memoryIntervalMs) {
                lastMemorySampleAt = now;
                const memory = sampleMemory(placement);
                if (memory !== undefined) {
                  observer.emit(memory);
                }
              }
              expected = now + intervalMs;
            }),
          ),
        ),
      ),
    );
  });

/**
 * Browser-side renderer blocking monitor: observes Chromium Long Animation Frames (`long-animation-frame`)
 * with script/invoker attribution when supported, falling back to `longtask` and a visible-tab
 * `requestAnimationFrame` jank watchdog (covering WebKitGTK/WKWebView on Electrobun).
 */
export const startRendererBlockingMonitor = (
  emit: (observation: Observation) => void,
  placement: Placement,
  options: { readonly frameDropThresholdMs?: number } = {},
): (() => void) => {
  const locationInfo = placementOf(placement);
  const frameDropThresholdMs = options.frameDropThresholdMs ?? defaultFrameDropMs;
  const cleanups: Array<() => void> = [];
  let supportsLoAF = false;

  const PO = (
    globalThis as {
      readonly PerformanceObserver?: typeof PerformanceObserver & {
        readonly supportedEntryTypes?: ReadonlyArray<string>;
      };
    }
  ).PerformanceObserver;

  const supported = Array.isArray(PO?.supportedEntryTypes) ? PO.supportedEntryTypes : [];

  if (PO !== undefined && supported.includes("long-animation-frame")) {
    try {
      const observer = new PO((list) => {
        for (const raw of list.getEntries()) {
          const entry = raw as PerformanceEntry & {
            readonly blockingDuration?: number;
            readonly scripts?: ReadonlyArray<FrameScript>;
          };
          const durationMs =
            Number.isFinite(entry.duration) && entry.duration >= 0 ? entry.duration : 0;
          const blockingMs =
            typeof entry.blockingDuration === "number" &&
            Number.isFinite(entry.blockingDuration) &&
            entry.blockingDuration >= 0
              ? entry.blockingDuration
              : Math.max(0, durationMs - frameDropThresholdMs);
          let topScript: FrameScript | undefined;
          const scripts: ReadonlyArray<FrameScript> | undefined = Array.isArray(entry.scripts)
            ? entry.scripts
            : undefined;
          if (scripts !== undefined) {
            for (const candidate of scripts) {
              if (
                topScript === undefined ||
                (candidate.duration ?? 0) > (topScript.duration ?? 0)
              ) {
                topScript = candidate;
              }
            }
          }
          const scriptUrl =
            typeof topScript?.sourceURL === "string" ? sanitizeUrl(topScript.sourceURL) : undefined;
          const invoker =
            typeof topScript?.invoker === "string" && topScript.invoker.length > 0
              ? topScript.invoker.slice(0, maxLabelLength)
              : undefined;
          emit({
            _tag: "BlockingEvent",
            kind: "long-animation-frame",
            durationMs,
            blockingMs,
            ...(scriptUrl === undefined ? null : { scriptUrl }),
            ...(invoker === undefined ? null : { invoker }),
            ...locationInfo,
          });
        }
      });
      observer.observe({
        type: "long-animation-frame",
        buffered: false,
      });
      supportsLoAF = true;
      cleanups.push(() => observer.disconnect());
    } catch {
      supportsLoAF = false;
    }
  }

  if (!supportsLoAF && PO !== undefined && supported.includes("longtask")) {
    try {
      const observer = new PO((list) => {
        for (const entry of list.getEntries()) {
          const durationMs =
            Number.isFinite(entry.duration) && entry.duration >= 0 ? entry.duration : 0;
          emit({
            _tag: "BlockingEvent",
            kind: "long-task",
            durationMs,
            blockingMs: Math.max(0, durationMs - frameDropThresholdMs),
            ...locationInfo,
          });
        }
      });
      observer.observe({ type: "longtask", buffered: false });
      cleanups.push(() => observer.disconnect());
    } catch {
      // Ignore unsupported observer configuration.
    }
  }

  if (!supportsLoAF && typeof globalThis.requestAnimationFrame === "function") {
    let active = true;
    let rafId = 0;
    let lastTimestamp = performance.now();
    const doc = (globalThis as { readonly document?: { readonly visibilityState?: string } })
      .document;
    const tick = (now: number) => {
      if (!active) {
        return;
      }
      const delta = now - lastTimestamp;
      lastTimestamp = now;
      if (
        (doc?.visibilityState === undefined || doc.visibilityState === "visible") &&
        Number.isFinite(delta) &&
        delta >= frameDropThresholdMs
      ) {
        emit({
          _tag: "BlockingEvent",
          kind: "animation-frame-drop",
          durationMs: delta,
          blockingMs: Math.max(0, delta - frameBudgetMs),
          ...locationInfo,
        });
      }
      rafId = globalThis.requestAnimationFrame(tick);
    };
    rafId = globalThis.requestAnimationFrame(tick);
    cleanups.push(() => {
      active = false;
      if (typeof globalThis.cancelAnimationFrame === "function") {
        globalThis.cancelAnimationFrame(rafId);
      }
    });
  }

  return () => {
    for (const cleanup of cleanups) {
      try {
        cleanup();
      } catch {
        // Ignore cleanup errors.
      }
    }
    cleanups.length = 0;
  };
};

/** Opt-in trace observations, blocking-turn attribution, and scoped health sampling for one Effect runtime. */
export const instrument = <A, E, R>(
  program: Effect.Effect<A, E, R>,
  options: InstrumentOptions = {},
): Effect.Effect<A, E, R | Scope.Scope> =>
  Effect.gen(function* () {
    const observer = yield* sink;
    if (observer?.tracing !== true) {
      return yield* program;
    }
    yield* health(options);
    const placement = yield* location;
    const thresholdMs = yield* Effect.sync(() =>
      checkedPositive(
        options.blockingThresholdMs,
        defaultThresholdFor(placement),
        "Blocking threshold",
      ),
    );
    const current = yield* Effect.tracer;
    const currentScheduler = yield* Scheduler.Scheduler;
    const activeSpan: ActiveSpanInfo = {
      turnId: 0,
      inTurn: false,
      turnAttributed: false,
    };
    const instrumentedScheduler = observedScheduler(
      currentScheduler,
      observer.emit,
      placement,
      thresholdMs,
      activeSpan,
    );
    return yield* Effect.forkChild(program).pipe(
      Effect.flatMap(Fiber.join),
      Effect.withTracer(observedTracer(current, observer.emit, placement, thresholdMs, activeSpan)),
      Effect.provideService(Scheduler.Scheduler, instrumentedScheduler),
    );
  });
