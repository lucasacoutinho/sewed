import { Effect, Layer, PubSub, Schema, Stream } from "effect";
import { Sink } from "./internal/Diagnostics.ts";

const requestKey = (event: { ownerId: string; clientId: number; requestId: string }) =>
  JSON.stringify([event.ownerId, event.clientId, event.requestId]);

export { health as runtimeHealth, instrument } from "./internal/Tracing.ts";
export type { HealthOptions, InstrumentOptions } from "./internal/Tracing.ts";

const runtime = Schema.Literals(["main", "worker", "utility", "renderer", "unknown"]);
const placement = {
  runtime,
  threadId: Schema.Finite,
  processId: Schema.optionalKey(Schema.Finite),
  runtimeId: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(256)),
};
export const Placement = Schema.Struct(placement);
export type Placement = typeof Placement.Type;

const label = Schema.String.check(Schema.isMaxLength(512));
const identifier = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(256));
const timestamp = Schema.String.check(
  Schema.isMaxLength(39),
  Schema.isPattern(/^(?:0|[1-9][0-9]{0,38})$/),
);
const nonNegative = Schema.Number.check(Schema.isFinite(), Schema.isGreaterThanOrEqualTo(0));
const positive = Schema.Number.check(Schema.isFinite(), Schema.isGreaterThan(0));
const resourceState = Schema.Literals(["acquiring", "ready", "releasing"]);
const transferCount = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

export const TraceSpan = Schema.TaggedStruct("TraceSpan", {
  traceId: identifier,
  spanId: identifier,
  parentId: Schema.optionalKey(identifier),
  name: label,
  startTime: timestamp,
  endTime: Schema.optionalKey(timestamp),
  outcome: Schema.Literals(["running", "success", "failure"]),
  ownerId: Schema.optionalKey(label),
  binding: Schema.optionalKey(label),
  ...placement,
});
export type TraceSpan = typeof TraceSpan.Type;

export const TraceEvent = Schema.TaggedStruct("TraceEvent", {
  traceId: identifier,
  spanId: identifier,
  name: label,
  time: timestamp,
  ...placement,
});
export type TraceEvent = typeof TraceEvent.Type;

export const RuntimeSample = Schema.TaggedStruct("RuntimeSample", {
  delayMs: nonNegative,
  intervalMs: positive,
  ...placement,
});
export type RuntimeSample = typeof RuntimeSample.Type;

export const QueueSample = Schema.TaggedStruct("QueueSample", {
  queueId: label,
  ownerId: Schema.optionalKey(label),
  kind: Schema.Literals(["rpc-server", "rpc-client"]),
  size: nonNegative,
  capacity: positive,
  activeRequests: Schema.optionalKey(nonNegative),
  ...placement,
});
export type QueueSample = typeof QueueSample.Type;

export const QueueClosed = Schema.TaggedStruct("QueueClosed", { queueId: label, ...placement });
export type QueueClosed = typeof QueueClosed.Type;

export const BlockingKind = Schema.Literals([
  "long-animation-frame",
  "long-task",
  "animation-frame-drop",
  "effect-turn",
  "event-loop",
]);
export type BlockingKind = typeof BlockingKind.Type;

export const BlockingEvent = Schema.TaggedStruct("BlockingEvent", {
  kind: BlockingKind,
  durationMs: nonNegative,
  blockingMs: Schema.optionalKey(nonNegative),
  spanName: Schema.optionalKey(label),
  ownerId: Schema.optionalKey(label),
  binding: Schema.optionalKey(label),
  scriptUrl: Schema.optionalKey(label),
  invoker: Schema.optionalKey(label),
  ...placement,
});
export type BlockingEvent = typeof BlockingEvent.Type;

export const MemorySample = Schema.TaggedStruct("MemorySample", {
  heapUsedBytes: nonNegative,
  heapTotalBytes: Schema.optionalKey(nonNegative),
  rssBytes: Schema.optionalKey(nonNegative),
  externalBytes: Schema.optionalKey(nonNegative),
  arrayBuffersBytes: Schema.optionalKey(nonNegative),
  ...placement,
});
export type MemorySample = typeof MemorySample.Type;

export const Observation = Schema.Union([
  TraceSpan,
  TraceEvent,
  RuntimeSample,
  QueueSample,
  QueueClosed,
  BlockingEvent,
  MemorySample,
]);
export type Observation = typeof Observation.Type;

const request = { ownerId: Schema.String, clientId: Schema.Finite, requestId: Schema.String };
export const ResourceChanged = Schema.TaggedStruct("ResourceChanged", {
  resourceId: identifier,
  ownerId: Schema.String,
  clientId: Schema.Finite,
  state: resourceState,
  ...placement,
});
export type ResourceChanged = typeof ResourceChanged.Type;

export const ResourceClosed = Schema.TaggedStruct("ResourceClosed", {
  resourceId: identifier,
  ownerId: Schema.String,
  clientId: Schema.Finite,
  outcome: Schema.Literals(["success", "failure", "interrupted", "disconnected"]),
  reason: label,
  ...placement,
});
export type ResourceClosed = typeof ResourceClosed.Type;

export const TransferProgress = Schema.TaggedStruct("TransferProgress", {
  ...request,
  frames: transferCount,
  wireBytes: transferCount,
  terminal: Schema.Boolean,
  ...placement,
});
export type TransferProgress = typeof TransferProgress.Type;

/**
 * Why an owner that had finished startup failed. Never carries the failure's message or stack.
 * A worker that runs out of memory reports `uncaught-error`. `signal` is a subprocess utility ended
 * by the operating system or another process, and `nonzero-exit` is any other unexplained failure.
 */
export const OwnerCrash = Schema.Literals([
  "uncaught-error",
  "fatal-error",
  "runtime-failure",
  "protocol-error",
  "signal",
  "nonzero-exit",
]);
export type OwnerCrash = typeof OwnerCrash.Type;

export const Event = Schema.Union([
  Schema.TaggedStruct("OwnerStarted", { ownerId: Schema.String, ...placement }),
  Schema.TaggedStruct("OwnerClosed", {
    ownerId: Schema.String,
    reason: Schema.Literals(["scope-closed", "shutdown", "terminated", "exited", "startup-failed"]),
    /** Absent when no process or thread exit code exists, such as after a fatal signal. */
    exitCode: Schema.optionalKey(Schema.Int),
    crash: Schema.optionalKey(OwnerCrash),
  }),
  Schema.TaggedStruct("RuntimeClosed", { runtimeId: identifier }),
  Schema.TaggedStruct("BindingOpened", {
    bindingId: Schema.String,
    slot: Schema.String,
    ownerId: Schema.String,
    ...placement,
  }),
  Schema.TaggedStruct("BindingClosed", {
    bindingId: Schema.String,
    reason: Schema.Literals([
      "scope-closed",
      "navigation",
      "renderer-gone",
      "renderer-disconnected",
      "replaced",
    ]),
  }),
  Schema.TaggedStruct("RequestStarted", {
    ...request,
    procedure: Schema.String,
    traceId: Schema.optionalKey(Schema.String),
    spanId: Schema.optionalKey(Schema.String),
  }),
  Schema.TaggedStruct("RequestEnded", {
    ...request,
    outcome: Schema.Literals(["success", "failure", "interrupted", "disconnected"]),
    reason: Schema.String,
  }),
  Schema.TaggedStruct("EventsDropped", { ownerId: Schema.String, count: Schema.Finite }),
  ResourceChanged,
  ResourceClosed,
  TransferProgress,
  TraceSpan,
  TraceEvent,
  RuntimeSample,
  QueueSample,
  QueueClosed,
  BlockingEvent,
  MemorySample,
]);
export type Event = typeof Event.Type;
export interface Record {
  readonly sequence: number;
  readonly timestamp: number;
  readonly event: Event;
}
export interface Snapshot {
  readonly events: ReadonlyArray<Record>;
  readonly owners: ReadonlyArray<Extract<Event, { _tag: "OwnerStarted" }>>;
  readonly bindings: ReadonlyArray<Extract<Event, { _tag: "BindingOpened" }>>;
  readonly requests: ReadonlyArray<Extract<Event, { _tag: "RequestStarted" }>>;
  readonly resources: ReadonlyArray<ResourceChanged>;
  readonly transfers: ReadonlyArray<TransferProgress>;
  readonly dropped: number;
  /** Number of live resource records evicted from the bounded active map. */
  readonly resourceDropped: number;
  /** Number of live transfer records evicted from the bounded active map. */
  readonly transferDropped: number;
  readonly complete: boolean;
  readonly closed: boolean;
}

/** Scope this collector outside the resources it observes so their finalizers are recorded. */
export const make = (options: { readonly capacity?: number; readonly tracing?: boolean } = {}) =>
  Effect.gen(function* () {
    // Native callbacks run their Effects with the services this program was given.
    const surrounding = yield* Effect.context<never>();
    const runSync = Effect.runSyncWith(surrounding);
    const capacity = options.capacity ?? 256;
    if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 65_536) {
      return yield* Effect.die(new RangeError("Diagnostics capacity must be between 1 and 65536"));
    }
    const updates = yield* PubSub.sliding<Record>({ capacity });
    const events: Array<Record> = [];
    let nextEvent = 0;
    const owners = new Map<string, Extract<Event, { _tag: "OwnerStarted" }>>();
    const bindings = new Map<string, Extract<Event, { _tag: "BindingOpened" }>>();
    const requests = new Map<string, Extract<Event, { _tag: "RequestStarted" }>>();
    const resources = new Map<string, ResourceChanged>();
    const transfers = new Map<string, TransferProgress>();
    let sequence = 0;
    let dropped = 0;
    let resourceDropped = 0;
    let transferDropped = 0;
    let closed = false;

    const retain = <A>(map: Map<string, A>, key: string, value: A, onDrop: () => void): void => {
      if (!map.has(key) && map.size >= capacity) {
        const oldest = map.keys().next();
        if (!oldest.done) {
          map.delete(oldest.value);
          onDrop();
        }
      }
      map.set(key, value);
    };
    const updateState = (event: Event): void => {
      switch (event._tag) {
        case "TraceEvent":
        case "TraceSpan":
        case "RuntimeSample":
        case "QueueSample":
        case "QueueClosed":
        case "BlockingEvent":
        case "MemorySample":
        case "RuntimeClosed":
          return;
        case "OwnerStarted":
          owners.set(event.ownerId, event);
          return;
        case "OwnerClosed":
          owners.delete(event.ownerId);
          for (const [key, binding] of bindings) {
            if (binding.runtimeId === event.ownerId) {
              bindings.delete(key);
            }
          }
          for (const [key, request] of requests) {
            if (request.ownerId === event.ownerId) {
              requests.delete(key);
            }
          }
          for (const [key, resource] of resources) {
            if (resource.ownerId === event.ownerId) {
              resources.delete(key);
            }
          }
          for (const [key, transfer] of transfers) {
            if (transfer.ownerId === event.ownerId) {
              transfers.delete(key);
            }
          }
          return;
        case "BindingOpened":
          bindings.set(event.bindingId, event);
          return;
        case "BindingClosed":
          bindings.delete(event.bindingId);
          return;
        case "RequestStarted":
          requests.set(requestKey(event), event);
          return;
        case "RequestEnded":
          requests.delete(requestKey(event));
          return;
        case "EventsDropped":
          dropped += event.count;
          return;
        case "ResourceChanged":
          retain(resources, event.resourceId, event, () => {
            resourceDropped += 1;
          });
          return;
        case "ResourceClosed":
          resources.delete(event.resourceId);
          return;
        case "TransferProgress": {
          const key = requestKey(event);
          if (event.terminal) {
            transfers.delete(key);
          } else {
            retain(transfers, key, event, () => {
              transferDropped += 1;
            });
          }
          return;
        }
      }
    };
    const emit = (event: Event) => {
      if (closed) {
        return;
      }
      updateState(event);
      const record = Object.freeze({
        sequence: ++sequence,
        timestamp: Date.now(),
        event: Object.freeze(event),
      });
      events[nextEvent] = record;
      nextEvent = (nextEvent + 1) % capacity;
      // A full subscription needs the sliding strategy to evict its oldest record.
      if (!PubSub.publishUnsafe(updates, record)) {
        runSync(PubSub.publish(updates, record));
      }
    };
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        closed = true;
      }).pipe(Effect.andThen(PubSub.shutdown(updates))),
    );
    return {
      layer: Layer.succeed(Sink, { emit, tracing: options.tracing ?? false }),
      snapshot: Effect.sync((): Snapshot => ({
        events: events.slice(nextEvent).concat(events.slice(0, nextEvent)),
        owners: [...owners.values()],
        bindings: [...bindings.values()],
        requests: [...requests.values()],
        resources: [...resources.values()],
        transfers: [...transfers.values()],
        dropped,
        resourceDropped,
        transferDropped,
        complete: dropped === 0 && resourceDropped === 0 && transferDropped === 0,
        closed,
      })),
      changes: Stream.fromPubSub(updates),
    };
  });

export type Collector = Effect.Success<ReturnType<typeof make>>;
