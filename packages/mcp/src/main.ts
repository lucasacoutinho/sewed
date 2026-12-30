import { isUint8Array } from "node:util/types";
import path from "node:path";
import { Effect, Layer, Predicate, Option, Schema } from "effect";
import type { Cause, Scope } from "effect";
import { McpServer, Tool, Toolkit } from "effect/ai";
import type { Rpc } from "effect/rpc";
import { Binding, ClientContext, MainContext, SewedError, WebContents } from "@sewed/core";
import { DesktopHost } from "@sewed/core/desktop";
import { serveHttp } from "./Http.ts";
import type { ServeHttpOptions, ServeHttpServices, ServerHandle } from "./Http.ts";
import { registerProtocolTools } from "./Project.ts";
import type { ProjectOptions } from "./Project.ts";

export type { ServeHttpOptions, ServerHandle } from "./Http.ts";
export type { ProjectOptions } from "./Project.ts";

export interface MainServeOptions<RA = never, RE = never, RR = never> extends ServeHttpOptions<
  RA,
  RE,
  RR
> {
  /**
   * Controls the `0600` discovery manifest file. Defaults to `true`, writing to
   * `path.join(app.getPath("userData"), "mcp.json")` unless `discoveryPath` is explicitly set.
   * Set `discovery: false` to disable writing a discovery file.
   */
  readonly discovery?: boolean;
}

const defaultDiscoveryPath: Effect.Effect<string, SewedError, MainContext> = Effect.gen(
  function* () {
    const desktop = yield* Effect.serviceOption(DesktopHost);
    if (Option.isSome(desktop)) {
      const userData = yield* desktop.value.app.path("userData");
      return path.join(userData, "mcp.json");
    }
    return yield* Effect.tryPromise({
      try: async () => {
        const { app } = await import("electron");
        return path.join(app.getPath("userData"), "mcp.json");
      },
      catch: (cause) =>
        new SewedError({
          code: "Startup",
          message:
            "Could not resolve userData path for MCP discovery manifest; pass discoveryPath or discovery: false outside a desktop host",
          cause,
        }),
    });
  },
);

/**
 * Starts a scoped Streamable HTTP MCP server inside the Electron main process.
 *
 * Defaults to `127.0.0.1`, an ephemeral port (`0`), `/mcp`, per-launch Bearer authentication,
 * strict `Origin` rejection, and an atomic `0600` discovery manifest at `userData/mcp.json` that
 * is removed automatically when the application scope closes.
 */
export const serve = <RA = never, RE = never, RR = never>(
  options: MainServeOptions<RA, RE, RR>,
): Effect.Effect<
  ServerHandle,
  SewedError | Cause.IllegalArgumentError | RE,
  MainContext | Scope.Scope | ServeHttpServices<RR>
> =>
  Effect.gen(function* () {
    yield* MainContext;
    const { discovery = true, discoveryPath, ...rest } = options;
    const resolvedDiscoveryPath =
      discoveryPath !== undefined
        ? discoveryPath
        : discovery
          ? yield* defaultDiscoveryPath
          : undefined;
    return yield* serveHttp({
      ...rest,
      ...(resolvedDiscoveryPath === undefined ? null : { discoveryPath: resolvedDiscoveryPath }),
    });
  });

let syntheticSlotCounter = 0;

type ClientOperation = (
  input: unknown,
) => Effect.Effect<unknown, unknown, ClientContext | Scope.Scope>;

const isClientOperation = (value: unknown): value is ClientOperation => typeof value === "function";

const readClientOperation = (client: object, tag: string): ClientOperation => {
  const candidate: unknown = Predicate.isObject(client) ? client[tag] : undefined;
  if (!isClientOperation(candidate)) {
    return () =>
      Effect.fail(new SewedError({ code: "Protocol", message: `Unknown RPC operation "${tag}"` }));
  }
  return candidate;
};

const isCapture = (value: unknown): value is { readonly bytes: Uint8Array } =>
  typeof value === "object" && value !== null && "bytes" in value && isUint8Array(value.bytes);

/**
 * Projects any running Sewed `Binding.Owner` (a worker, utility process, in-process host, or
 * served capability) into MCP tools over its existing Sewed `MessagePort` binding.
 *
 * Calls fail cleanly with `SewedError({ code: "Closed" })` if the owner exits; nothing is
 * silently retried or respawned.
 */
export const fromOwner = <Rpcs extends Rpc.Any>(
  owner: Binding.Owner<Rpcs>,
  options?: ProjectOptions<Rpcs>,
): Layer.Layer<never, SewedError, McpServer.McpServer | MainContext> =>
  Layer.effectDiscard(
    Effect.gen(function* () {
      yield* MainContext;
      syntheticSlotCounter += 1;
      const synthetic = Binding.slot(
        `mcp-${owner.id}-${String(syntheticSlotCounter)}`,
        owner.protocol,
      );
      const bound = Binding.to(synthetic, owner);
      const clientCtx = yield* Binding.clientContext([bound]);
      const client = yield* Binding.client(synthetic).pipe(
        Effect.provideService(ClientContext, clientCtx),
      );
      yield* registerProtocolTools(
        owner.protocol,
        (tag, input) =>
          readClientOperation(
            client,
            tag,
          )(input).pipe(Effect.provideService(ClientContext, clientCtx), Effect.scoped),
        options,
      );
    }),
  );

/** Any Sewed web contents surface that supports `capture` (such as `window.webContents`). */
export interface Capturable {
  readonly capture: (
    options?: WebContents.CaptureOptions,
  ) => Effect.Effect<WebContents.Capture, SewedError, MainContext>;
}

export interface CaptureToolOptions {
  /** MCP tool name. Defaults to `"capture_window"`. */
  readonly name?: string;
  /** Human-readable tool description shown to MCP clients. */
  readonly description?: string;
  /** Optional display title for the tool. */
  readonly title?: string;
}

/**
 * Registers an opt-in read-only MCP tool that captures a PNG screenshot of a Sewed window or
 * web contents view and returns it as an MCP image content block.
 */
export const captureTool = (
  target: Capturable,
  options: CaptureToolOptions = {},
): Layer.Layer<never, never, McpServer.McpServer | MainContext> =>
  Layer.effectDiscard(
    Effect.gen(function* () {
      const mainCtx = yield* Effect.context<MainContext>();
      const name = options.name ?? "capture_window";
      let tool = Tool.make(name, {
        description: options.description ?? "Captures a PNG screenshot of the application window.",
        parameters: WebContents.CaptureOptions,
        success: Schema.Any,
        failure: SewedError,
      })
        .annotate(Tool.Readonly, true)
        .annotate(Tool.Destructive, false);

      if (options.title !== undefined) {
        tool = tool.annotate(Tool.Title, options.title);
      }

      const toolkit = Toolkit.make(tool);
      const handlers = toolkit.toLayer({
        [name]: (params: WebContents.CaptureOptions) =>
          target.capture(params).pipe(Effect.provideContext(mainCtx)),
      });

      yield* McpServer.registerToolkit(toolkit, {
        content: {
          [name]: (value: unknown) => {
            if (!isCapture(value)) {
              return [];
            }
            return [
              {
                type: "image" as const,
                data: value.bytes,
                mimeType: "image/png",
              },
            ];
          },
        },
      }).pipe(Effect.provide(handlers));
    }),
  );

/** Minimal structural snapshot shape satisfied by `@sewed/devtools`'s `Handle`. */
export interface DiagnosticsSnapshotLike {
  readonly capturedAt: number;
  readonly capacity: number;
  readonly diagnostics: {
    readonly owners: ReadonlyArray<unknown>;
    readonly bindings: ReadonlyArray<unknown>;
    readonly requests: ReadonlyArray<unknown>;
    readonly resources: ReadonlyArray<unknown>;
    readonly transfers: ReadonlyArray<unknown>;
    readonly dropped: number;
    readonly resourceDropped: number;
    readonly transferDropped: number;
    readonly complete: boolean;
    readonly closed: boolean;
  };
  readonly spans: ReadonlyArray<{ readonly runtime?: string }>;
  readonly evictedSpans: number;
  readonly droppedTraceEvents: number;
  readonly health: {
    readonly runtimes: ReadonlyArray<{ readonly runtime?: string }>;
    readonly runtimeStats?: ReadonlyArray<{ readonly runtime?: string }>;
    readonly blocking?: ReadonlyArray<{ readonly runtime?: string }>;
    readonly memory?: ReadonlyArray<{ readonly runtime?: string }>;
    readonly leaks?: ReadonlyArray<{ readonly runtime?: string }>;
    readonly queues: ReadonlyArray<{ readonly runtime?: string }>;
    readonly dropped: number;
    readonly evicted: number;
    readonly complete: boolean;
  };
}

/** Structural handle matching `@sewed/devtools`'s `DevTools.Handle`. */
export interface DiagnosticsSource {
  readonly snapshot: Effect.Effect<DiagnosticsSnapshotLike>;
}

export const DiagnosticsQueryOptions = Schema.Struct({
  runtime: Schema.optionalKey(
    Schema.Literals(["main", "renderer", "worker", "utility", "unknown"]),
  ),
  includeSpans: Schema.optionalKey(Schema.Boolean),
  maxBlocking: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 200 }))),
  maxSpans: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 200 }))),
});
export type DiagnosticsQueryOptions = typeof DiagnosticsQueryOptions.Type;

export interface DiagnosticsToolOptions {
  /** MCP tool name. Defaults to `"runtime_health"`. */
  readonly name?: string;
  /** Human-readable tool description shown to MCP clients. */
  readonly description?: string;
  /** Optional display title for the tool. */
  readonly title?: string;
}

/**
 * Registers an opt-in read-only MCP tool backed by `@sewed/devtools` that exposes per-runtime
 * event-loop histograms, renderer/main blocking offenders (LoAF, rAF drops, slow Effect turns),
 * memory growth, queue pressure, and leak warnings directly to connected AI agents.
 */
export const diagnosticsTool = (
  source: DiagnosticsSource,
  options: DiagnosticsToolOptions = {},
): Layer.Layer<never, never, McpServer.McpServer | MainContext> =>
  Layer.effectDiscard(
    Effect.gen(function* () {
      const name = options.name ?? "runtime_health";
      let tool = Tool.make(name, {
        description:
          options.description ??
          "Returns live Sewed runtime health, event-loop lag histograms, renderer/main blocking offenders, memory trends, and leak warnings.",
        parameters: DiagnosticsQueryOptions,
        success: Schema.Any,
        failure: SewedError,
      })
        .annotate(Tool.Readonly, true)
        .annotate(Tool.Destructive, false);

      if (options.title !== undefined) {
        tool = tool.annotate(Tool.Title, options.title);
      }

      const toolkit = Toolkit.make(tool);
      const handlers = toolkit.toLayer({
        [name]: (params: DiagnosticsQueryOptions) =>
          Effect.map(source.snapshot, (snap) => {
            const filterRuntime = <T extends { readonly runtime?: string }>(
              items: ReadonlyArray<T> | undefined,
            ): ReadonlyArray<T> =>
              items === undefined
                ? []
                : params.runtime === undefined
                  ? items
                  : items.filter((item) => item.runtime === params.runtime);
            const maxBlocking = params.maxBlocking ?? 25;
            const maxSpans = params.maxSpans ?? 25;
            const blocking = filterRuntime(snap.health.blocking).slice(-maxBlocking);
            return {
              capturedAt: snap.capturedAt,
              complete: snap.health.complete,
              dropped: snap.health.dropped,
              evicted: snap.health.evicted,
              runtimeStats: filterRuntime(snap.health.runtimeStats),
              runtimes: filterRuntime(snap.health.runtimes),
              blocking,
              memory: filterRuntime(snap.health.memory),
              leaks: filterRuntime(snap.health.leaks),
              queues: filterRuntime(snap.health.queues),
              activeCounts: {
                owners: snap.diagnostics.owners.length,
                bindings: snap.diagnostics.bindings.length,
                requests: snap.diagnostics.requests.length,
                resources: snap.diagnostics.resources.length,
                transfers: snap.diagnostics.transfers.length,
              },
              ...(params.includeSpans
                ? { spans: filterRuntime(snap.spans).slice(-maxSpans) }
                : null),
            };
          }),
      });

      yield* McpServer.registerToolkit(toolkit).pipe(Effect.provide(handlers));
    }),
  );
