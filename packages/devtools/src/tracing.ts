import { Match, Option, Tracer } from "effect";
import type { DevToolsSchema } from "effect/devtools";
import type { Diagnostics } from "@sewed/core";
import type { Health, LeakWarning, MemorySummary, RuntimeStats, Span } from "./model.ts";

type Observation = Diagnostics.Observation;
type TraceSpanObservation = Diagnostics.TraceSpan;
type TraceEventObservation = Diagnostics.TraceEvent;
type RuntimeSample = Diagnostics.RuntimeSample;
type QueueSample = Diagnostics.QueueSample;
type BlockingEvent = Diagnostics.BlockingEvent;
type MemorySample = Diagnostics.MemorySample;

const maxEventsPerSpan = 32;
const delayWindowSize = 128;
const defaultStuckRequestMs = 10_000;
const memoryGrowthThresholdBytes = 32 * 1024 * 1024;
const minMemorySamplesForLeak = 6;
const queueBacklogRatio = 0.75;

/** The same message shape Effect's DevTools client sends; span fields are not all own properties. */
const snapshotOf = (span: Tracer.Span): DevToolsSchema.Span => ({
  _tag: "Span",
  spanId: span.spanId,
  traceId: span.traceId,
  name: span.name,
  sampled: span.sampled,
  attributes: new Map(span.attributes),
  status: span.status,
  parent: span.parent,
});

/** Effect installs RPC attributes after constructing the span, including long-lived streams. */
export const observeAttributes = (
  tracer: Tracer.Tracer,
  send: (span: DevToolsSchema.Span) => void,
): Tracer.Tracer =>
  Tracer.make({
    context: tracer.context,
    span(options) {
      const span = tracer.span(options);
      const attribute = span.attribute.bind(span);
      span.attribute = function (key, value) {
        attribute(key, value);
        if (key.startsWith("sewed.")) {
          send(snapshotOf(span));
        }
      };
      return span;
    },
  });

const label = (value: string): string => value.slice(0, 512);
const identifier = (value: string): string => value.slice(0, 256) || "unknown";
const timestamp = (value: string): string => (/^(?:0|[1-9][0-9]{0,38})$/.test(value) ? value : "0");
const keyOf = (value: { readonly traceId: string; readonly spanId: string }): string =>
  JSON.stringify([value.traceId, value.spanId]);

const runtimeOf = (value: string | undefined): Diagnostics.Placement["runtime"] => {
  switch (value) {
    case "main":
    case "worker":
    case "utility":
    case "renderer":
    case "unknown":
      return value;
    default:
      return "unknown";
  }
};

const textAttribute = (
  attributes: ReadonlyMap<string, unknown>,
  key: string,
): string | undefined => {
  const value = attributes.get(key);
  return typeof value === "string" ? label(value) : undefined;
};

const numberAttribute = (
  attributes: ReadonlyMap<string, unknown>,
  key: string,
): number | undefined => {
  const value = attributes.get(key);
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
};

const placementFromAttributes = (
  attributes: ReadonlyMap<string, unknown>,
): Diagnostics.Placement => {
  const value = textAttribute(attributes, "sewed.runtime");
  const runtime = value === undefined ? "main" : runtimeOf(value);
  const runtimeId = identifier(textAttribute(attributes, "sewed.runtime.id") ?? runtime);
  const threadId = numberAttribute(attributes, "sewed.thread.id") ?? 0;
  const processId = numberAttribute(attributes, "sewed.process.id");
  return {
    runtime,
    runtimeId,
    threadId,
    ...(processId === undefined ? null : { processId }),
  };
};

const statusOf = (message: DevToolsSchema.Span): Span["outcome"] =>
  Match.value(message.status).pipe(
    Match.tag("Started", () => "running" as const),
    Match.tag("Ended", ({ exit }) =>
      exit._tag === "Success" ? ("success" as const) : ("failure" as const),
    ),
    Match.exhaustive,
  );

const spanFromUpstream = (message: DevToolsSchema.Span): Span => {
  const attributes = message.attributes;
  const placement = placementFromAttributes(attributes);
  const ownerId = textAttribute(attributes, "sewed.owner.id");
  const binding = textAttribute(attributes, "sewed.binding");
  return {
    _tag: "TraceSpan",
    traceId: identifier(message.traceId),
    spanId: identifier(message.spanId),
    ...(Option.isSome(message.parent)
      ? { parentId: identifier(message.parent.value.spanId) }
      : null),
    name: label(message.name),
    startTime: timestamp(String(message.status.startTime)),
    ...(message.status._tag === "Ended"
      ? { endTime: timestamp(String(message.status.endTime)) }
      : null),
    outcome: statusOf(message),
    ...(ownerId === undefined ? null : { ownerId }),
    ...(binding === undefined ? null : { binding }),
    ...placement,
    events: [],
  };
};

const eventFromUpstream = (message: DevToolsSchema.SpanEvent): TraceEventObservation => ({
  _tag: "TraceEvent",
  traceId: identifier(message.traceId),
  spanId: identifier(message.spanId),
  name: label(message.name),
  time: timestamp(String(message.startTime)),
  ...placementFromAttributes(new Map()),
});

const appendEvent = (
  events: ReadonlyArray<Span["events"][number]>,
  event: Span["events"][number],
): { readonly events: ReadonlyArray<Span["events"][number]>; readonly dropped: number } => {
  const next = [...events, event];
  const dropped = Math.max(0, next.length - maxEventsPerSpan);
  return { events: next.slice(-maxEventsPerSpan), dropped };
};

const percentile = (sorted: ReadonlyArray<number>, p: number): number => {
  if (sorted.length === 0) {
    return 0;
  }
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * p) - 1));
  return sorted[index] ?? 0;
};

interface RuntimeHistory {
  placement: Diagnostics.Placement;
  delays: Array<number>;
  sampleCount: number;
  latestDelayMs: number;
  maxDelayMs: number;
  blockingCount: number;
  maxBlockingMs: number;
}

interface MemoryHistory {
  placement: Diagnostics.Placement;
  sampleCount: number;
  initialHeapUsedBytes: number;
  latestHeapUsedBytes: number;
  peakHeapUsedBytes: number;
  latestRssBytes?: number | undefined;
  peakRssBytes?: number | undefined;
  latestArrayBuffersBytes?: number | undefined;
  peakArrayBuffersBytes?: number | undefined;
}

interface ActiveRequestTiming {
  readonly ownerId: string;
  readonly procedure: string;
  readonly startedAt: number;
}

export interface HealthOptions {
  readonly complete: boolean;
  readonly dropped: number;
  readonly resourceDropped?: number;
  readonly now?: number;
  readonly stuckRequestMs?: number;
}

export interface TraceStore {
  readonly sendUnsafe: (message: DevToolsSchema.Span | DevToolsSchema.SpanEvent) => void;
  readonly sendObservation: (observation: Observation) => void;
  readonly consume: (
    records: ReadonlyArray<{
      readonly sequence: number;
      readonly timestamp?: number;
      readonly event: Diagnostics.Event;
    }>,
  ) => void;
  readonly snapshot: () => {
    readonly spans: ReadonlyArray<Span>;
    readonly evictedSpans: number;
    readonly droppedTraceEvents: number;
  };
  readonly health: (options: HealthOptions) => Health;
}

const placementOnly = (p: Diagnostics.Placement): Diagnostics.Placement => ({
  runtime: p.runtime,
  runtimeId: p.runtimeId,
  threadId: p.threadId,
  ...(p.processId === undefined ? null : { processId: p.processId }),
});

const requestKey = (event: {
  readonly ownerId: string;
  readonly clientId: number;
  readonly requestId: string;
}): string => JSON.stringify([event.ownerId, event.clientId, event.requestId]);

export const traceStore = (capacity: number): TraceStore => {
  const spans = new Map<string, Span>();
  const pendingEvents = new Map<string, Span["events"]>();
  const runtimes = new Map<string, RuntimeSample>();
  const runtimeHistories = new Map<string, RuntimeHistory>();
  const memoryHistories = new Map<string, MemoryHistory>();
  const blockingEvents: Array<BlockingEvent> = [];
  const queues = new Map<string, QueueSample>();
  const activeRequests = new Map<string, ActiveRequestTiming>();
  let evictedSpans = 0;
  let droppedEvents = 0;
  let evictedSamples = 0;
  let lastSequence = 0;
  let sequenceStarted = false;
  let sequenceGaps = 0;

  const queueKey = (sample: Pick<QueueSample, "runtimeId" | "queueId">): string =>
    JSON.stringify([sample.runtimeId, sample.queueId]);

  const ensureHistory = (placement: Diagnostics.Placement): RuntimeHistory => {
    const existing = runtimeHistories.get(placement.runtimeId);
    if (existing !== undefined) {
      existing.placement = placementOnly(placement);
      return existing;
    }
    if (runtimeHistories.size >= capacity) {
      const oldest = runtimeHistories.keys().next();
      if (!oldest.done) {
        runtimeHistories.delete(oldest.value);
      }
    }
    const created: RuntimeHistory = {
      placement: placementOnly(placement),
      delays: [],
      sampleCount: 0,
      latestDelayMs: 0,
      maxDelayMs: 0,
      blockingCount: 0,
      maxBlockingMs: 0,
    };
    runtimeHistories.set(placement.runtimeId, created);
    return created;
  };

  const retainPending = (key: string, event: Span["events"][number]) => {
    const appended = appendEvent(pendingEvents.get(key) ?? [], event);
    droppedEvents += appended.dropped;
    pendingEvents.set(key, appended.events);
    while (pendingEvents.size > capacity) {
      const oldest = pendingEvents.keys().next();
      if (oldest.done) {
        break;
      }
      const events = pendingEvents.get(oldest.value);
      pendingEvents.delete(oldest.value);
      droppedEvents += events?.length ?? 0;
    }
  };

  const ingestEvent = (event: TraceEventObservation) => {
    const key = keyOf(event);
    const value = { name: label(event.name), time: event.time };
    const previous = spans.get(key);
    if (previous === undefined) {
      retainPending(key, value);
      return;
    }
    const appended = appendEvent(previous.events, value);
    droppedEvents += appended.dropped;
    spans.set(key, { ...previous, events: appended.events });
  };

  const ingestSpan = (incoming: TraceSpanObservation | Span) => {
    const key = keyOf(incoming);
    const previous = spans.get(key);
    const pending = pendingEvents.get(key) ?? [];
    pendingEvents.delete(key);
    const baseEvents = previous?.events ?? ("events" in incoming ? incoming.events : []);
    let mergedEvents = baseEvents;
    for (const event of pending) {
      const appended = appendEvent(mergedEvents, event);
      mergedEvents = appended.events;
      droppedEvents += appended.dropped;
    }
    const next =
      previous !== undefined && previous.outcome !== "running" && incoming.outcome === "running"
        ? { ...previous, events: mergedEvents }
        : { ...incoming, _tag: "TraceSpan" as const, events: mergedEvents };
    spans.set(key, next);
    while (spans.size > capacity) {
      const oldest = spans.keys().next();
      if (oldest.done) {
        break;
      }
      const evicted = spans.get(oldest.value);
      spans.delete(oldest.value);
      evictedSpans++;
      droppedEvents += evicted?.events.length ?? 0;
    }
  };

  const retainRuntime = (sample: RuntimeSample) => {
    if (!runtimes.has(sample.runtimeId) && runtimes.size >= capacity) {
      const oldest = runtimes.keys().next();
      if (!oldest.done) {
        runtimes.delete(oldest.value);
        evictedSamples++;
      }
    }
    runtimes.set(sample.runtimeId, sample);
    const history = ensureHistory(sample);
    history.sampleCount++;
    history.latestDelayMs = sample.delayMs;
    if (sample.delayMs > history.maxDelayMs) {
      history.maxDelayMs = sample.delayMs;
    }
    history.delays.push(sample.delayMs);
    if (history.delays.length > delayWindowSize) {
      history.delays.shift();
    }
  };

  const retainBlocking = (event: BlockingEvent) => {
    blockingEvents.push(event);
    if (blockingEvents.length > capacity) {
      blockingEvents.shift();
      evictedSamples++;
    }
    const history = ensureHistory(event);
    history.blockingCount++;
    if (event.durationMs > history.maxBlockingMs) {
      history.maxBlockingMs = event.durationMs;
    }
  };

  const retainMemory = (sample: MemorySample) => {
    const existing = memoryHistories.get(sample.runtimeId);
    if (existing !== undefined) {
      existing.placement = placementOnly(sample);
      existing.sampleCount++;
      existing.latestHeapUsedBytes = sample.heapUsedBytes;
      if (sample.heapUsedBytes > existing.peakHeapUsedBytes) {
        existing.peakHeapUsedBytes = sample.heapUsedBytes;
      }
      if (sample.rssBytes !== undefined) {
        existing.latestRssBytes = sample.rssBytes;
        existing.peakRssBytes =
          existing.peakRssBytes === undefined
            ? sample.rssBytes
            : Math.max(existing.peakRssBytes, sample.rssBytes);
      }
      if (sample.arrayBuffersBytes !== undefined) {
        existing.latestArrayBuffersBytes = sample.arrayBuffersBytes;
        existing.peakArrayBuffersBytes =
          existing.peakArrayBuffersBytes === undefined
            ? sample.arrayBuffersBytes
            : Math.max(existing.peakArrayBuffersBytes, sample.arrayBuffersBytes);
      }
      return;
    }
    if (memoryHistories.size >= capacity) {
      const oldest = memoryHistories.keys().next();
      if (!oldest.done) {
        memoryHistories.delete(oldest.value);
        evictedSamples++;
      }
    }
    memoryHistories.set(sample.runtimeId, {
      placement: placementOnly(sample),
      sampleCount: 1,
      initialHeapUsedBytes: sample.heapUsedBytes,
      latestHeapUsedBytes: sample.heapUsedBytes,
      peakHeapUsedBytes: sample.heapUsedBytes,
      latestRssBytes: sample.rssBytes,
      peakRssBytes: sample.rssBytes,
      latestArrayBuffersBytes: sample.arrayBuffersBytes,
      peakArrayBuffersBytes: sample.arrayBuffersBytes,
    });
  };

  const retainQueue = (sample: QueueSample) => {
    const key = queueKey(sample);
    if (!queues.has(key) && queues.size >= capacity) {
      const oldest = queues.keys().next();
      if (!oldest.done) {
        queues.delete(oldest.value);
        evictedSamples++;
      }
    }
    queues.set(key, sample);
  };

  const clearOwner = (ownerId: string) => {
    runtimes.delete(ownerId);
    runtimeHistories.delete(ownerId);
    memoryHistories.delete(ownerId);
    for (const [key, sample] of queues) {
      if (sample.ownerId === ownerId || sample.runtimeId === ownerId) {
        queues.delete(key);
      }
    }
    for (const [key, req] of activeRequests) {
      if (req.ownerId === ownerId) {
        activeRequests.delete(key);
      }
    }
  };

  const clearRuntime = (runtimeId: string) => {
    runtimes.delete(runtimeId);
    runtimeHistories.delete(runtimeId);
    memoryHistories.delete(runtimeId);
    for (const [key, sample] of queues) {
      if (sample.runtimeId === runtimeId) {
        queues.delete(key);
      }
    }
  };

  const sendObservation = (observation: Observation) => {
    switch (observation._tag) {
      case "TraceSpan":
        ingestSpan(observation);
        break;
      case "TraceEvent":
        ingestEvent(observation);
        break;
      case "RuntimeSample":
        retainRuntime(observation);
        break;
      case "QueueSample":
        retainQueue(observation);
        break;
      case "QueueClosed":
        queues.delete(queueKey(observation));
        break;
      case "BlockingEvent":
        retainBlocking(observation);
        break;
      case "MemorySample":
        retainMemory(observation);
        break;
    }
  };

  const consume = (
    records: ReadonlyArray<{
      readonly sequence: number;
      readonly timestamp?: number;
      readonly event: Diagnostics.Event;
    }>,
  ) => {
    for (const record of records) {
      if (record.sequence <= lastSequence) {
        continue;
      }
      if (sequenceStarted && record.sequence > lastSequence + 1) {
        sequenceGaps += record.sequence - lastSequence - 1;
      }
      sequenceStarted = true;
      lastSequence = record.sequence;
      switch (record.event._tag) {
        case "TraceSpan":
        case "TraceEvent":
        case "RuntimeSample":
        case "QueueSample":
        case "QueueClosed":
        case "BlockingEvent":
        case "MemorySample":
          sendObservation(record.event);
          break;
        case "RequestStarted": {
          const key = requestKey(record.event);
          if (activeRequests.size >= capacity) {
            const oldest = activeRequests.keys().next();
            if (!oldest.done) {
              activeRequests.delete(oldest.value);
            }
          }
          activeRequests.set(key, {
            ownerId: record.event.ownerId,
            procedure: record.event.procedure,
            startedAt: record.timestamp ?? Date.now(),
          });
          break;
        }
        case "RequestEnded":
          activeRequests.delete(requestKey(record.event));
          break;
        case "OwnerClosed":
          clearOwner(record.event.ownerId);
          break;
        case "RuntimeClosed":
          clearRuntime(record.event.runtimeId);
          break;
        default:
          break;
      }
    }
  };

  const buildRuntimeStats = (): ReadonlyArray<RuntimeStats> =>
    [...runtimeHistories.values()].map((h) => {
      const sorted = [...h.delays].sort((a, b) => a - b);
      return {
        ...h.placement,
        sampleCount: h.sampleCount,
        latestDelayMs: h.latestDelayMs,
        p50DelayMs: percentile(sorted, 0.5),
        p95DelayMs: percentile(sorted, 0.95),
        p99DelayMs: percentile(sorted, 0.99),
        maxDelayMs: h.maxDelayMs,
        blockingCount: h.blockingCount,
        maxBlockingMs: h.maxBlockingMs,
      };
    });

  const buildMemorySummaries = (): ReadonlyArray<MemorySummary> =>
    [...memoryHistories.values()].map((m) => ({
      ...m.placement,
      sampleCount: m.sampleCount,
      initialHeapUsedBytes: m.initialHeapUsedBytes,
      latestHeapUsedBytes: m.latestHeapUsedBytes,
      peakHeapUsedBytes: m.peakHeapUsedBytes,
      heapGrowthBytes: m.latestHeapUsedBytes - m.initialHeapUsedBytes,
      ...(m.latestRssBytes === undefined ? null : { latestRssBytes: m.latestRssBytes }),
      ...(m.peakRssBytes === undefined ? null : { peakRssBytes: m.peakRssBytes }),
      ...(m.latestArrayBuffersBytes === undefined
        ? null
        : { latestArrayBuffersBytes: m.latestArrayBuffersBytes }),
      ...(m.peakArrayBuffersBytes === undefined
        ? null
        : { peakArrayBuffersBytes: m.peakArrayBuffersBytes }),
    }));

  const detectLeaks = (
    memorySummaries: ReadonlyArray<MemorySummary>,
    options: HealthOptions,
  ): ReadonlyArray<LeakWarning> => {
    const warnings: Array<LeakWarning> = [];
    const now = options.now ?? Date.now();
    const stuckMs = options.stuckRequestMs ?? defaultStuckRequestMs;

    const worstByRuntime = new Map<string, BlockingEvent>();
    for (const event of blockingEvents) {
      if (event.runtime !== "renderer" && event.runtime !== "main") {
        continue;
      }
      const existing = worstByRuntime.get(event.runtimeId);
      if (existing === undefined || event.durationMs > existing.durationMs) {
        worstByRuntime.set(event.runtimeId, event);
      }
    }
    for (const event of worstByRuntime.values()) {
      const source =
        event.spanName !== undefined
          ? `span "${event.spanName}"`
          : event.scriptUrl !== undefined
            ? `script "${event.scriptUrl}"`
            : event.kind;
      const isRenderer = event.runtime === "renderer";
      warnings.push({
        kind: isRenderer ? "renderer-blocking" : "main-blocking",
        severity: event.durationMs >= (isRenderer ? 50 : 150) ? "error" : "warning",
        runtime: event.runtime,
        runtimeId: event.runtimeId,
        message: `${isRenderer ? "Renderer" : "Main"} thread blocked for ${event.durationMs.toFixed(1)} ms (${source})`,
        recommendation: isRenderer
          ? "Move CPU-heavy logic off the renderer thread into a Worker.spawn or Utility.spawn owner."
          : "Move CPU-heavy logic off the main process into a Worker.spawn or Utility.spawn owner.",
        ...(event.spanName === undefined ? null : { spanName: event.spanName }),
        ...(event.binding === undefined ? null : { binding: event.binding }),
        ...(event.scriptUrl === undefined ? null : { scriptUrl: event.scriptUrl }),
        durationMs: event.durationMs,
      });
    }

    for (const sample of queues.values()) {
      if (sample.capacity > 0 && sample.size / sample.capacity >= queueBacklogRatio) {
        warnings.push({
          kind: "queue-backlog",
          severity: sample.size >= sample.capacity ? "error" : "warning",
          runtime: sample.runtime,
          runtimeId: sample.runtimeId,
          message: `Queue "${sample.queueId}" (${sample.kind}) is at ${sample.size}/${sample.capacity}`,
          recommendation:
            "Check for a stalled consumer, missing backpressure, or a blocked RPC handler.",
        });
      }
    }

    for (const req of activeRequests.values()) {
      const ageMs = now - req.startedAt;
      if (ageMs >= stuckMs) {
        warnings.push({
          kind: "stuck-request",
          severity: "warning",
          runtime: "main",
          runtimeId: req.ownerId,
          message: `RPC "${req.procedure}" on owner "${req.ownerId}" has been open for ${Math.round(ageMs)} ms`,
          recommendation:
            "Verify the handler terminates, supports interruption, or is bounded by a timeout.",
          durationMs: ageMs,
        });
      }
    }

    for (const mem of memorySummaries) {
      if (
        mem.sampleCount >= minMemorySamplesForLeak &&
        mem.heapGrowthBytes >= memoryGrowthThresholdBytes &&
        mem.latestHeapUsedBytes >= mem.initialHeapUsedBytes * 1.5
      ) {
        warnings.push({
          kind: "memory-growth",
          severity: "warning",
          runtime: mem.runtime,
          runtimeId: mem.runtimeId,
          message: `Heap grew by ${(mem.heapGrowthBytes / (1024 * 1024)).toFixed(1)} MiB across ${mem.sampleCount} samples`,
          recommendation:
            "Inspect unclosed Effect scopes, retained subscriptions, or unbounded caches.",
          bytes: mem.heapGrowthBytes,
        });
      }
    }

    if ((options.resourceDropped ?? 0) > 0) {
      warnings.push({
        kind: "resource-pressure",
        severity: "warning",
        runtime: "main",
        runtimeId: "main",
        message: `${options.resourceDropped} live resource records were evicted from the diagnostics map`,
        recommendation: "Ensure acquired Remote resources and Effect scopes are released promptly.",
      });
    }

    return warnings;
  };

  return {
    sendUnsafe(message) {
      if (message._tag === "SpanEvent") {
        ingestEvent(eventFromUpstream(message));
      } else {
        ingestSpan(spanFromUpstream(message));
      }
    },
    sendObservation,
    consume,
    snapshot: () => ({
      spans: [...spans.values()],
      evictedSpans,
      droppedTraceEvents: droppedEvents,
    }),
    health: (options) => {
      const memory = buildMemorySummaries();
      return {
        runtimes: [...runtimes.values()],
        runtimeStats: buildRuntimeStats(),
        blocking: [...blockingEvents],
        memory,
        leaks: detectLeaks(memory, options),
        queues: [...queues.values()],
        dropped: options.dropped + sequenceGaps,
        evicted: evictedSamples,
        complete:
          options.complete &&
          sequenceGaps === 0 &&
          droppedEvents === 0 &&
          evictedSamples === 0 &&
          evictedSpans === 0,
      };
    },
  };
};
