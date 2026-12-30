import type { Context } from "effect";
import { Effect, Layer, Predicate, Schema, Stream } from "effect";
import { McpSchema, McpServer, Tool, Toolkit } from "effect/ai";
import type { RpcGroup } from "effect/rpc";
import { Rpc, RpcSchema } from "effect/rpc";
import { Binary, SewedError } from "@sewed/core";
import type { Capability } from "@sewed/core";
import type { ToolAccess } from "./Policy.ts";

/** Extracts the tags of all unary (non-streaming) RPCs in a protocol. */
export type UnaryTags<Rpcs extends Rpc.Any> =
  Rpcs extends Rpc.Rpc<
    infer Tag,
    infer _Payload,
    infer Success,
    infer _Error,
    infer _Middleware,
    infer _Requires
  >
    ? Success extends RpcSchema.Stream<infer _A, infer _E>
      ? never
      : Tag
    : never;

/** Extracts the decoded success type of a unary RPC by tag. */
export type UnarySuccess<Rpcs extends Rpc.Any, Tag extends string> =
  Extract<Rpcs, { readonly _tag: Tag }> extends Rpc.Rpc<
    Tag,
    infer _Payload,
    infer Success,
    infer _Error,
    infer _Middleware,
    infer _Requires
  >
    ? Success["Type"]
    : never;

export interface ProjectOptions<Rpcs extends Rpc.Any> {
  /** Optional prefix prepended to every generated MCP tool name (for example `"canvas_"`). */
  readonly prefix?: string;
  /** When set, exposes only these unary RPC tags. */
  readonly include?: ReadonlyArray<UnaryTags<Rpcs>>;
  /** Excludes these unary RPC tags from the generated MCP tools. */
  readonly exclude?: ReadonlyArray<UnaryTags<Rpcs>>;
  /** Human-readable descriptions shown to MCP clients per RPC tag. */
  readonly descriptions?: Partial<Record<UnaryTags<Rpcs>, string>>;
  /** Display titles per RPC tag. */
  readonly titles?: Partial<Record<UnaryTags<Rpcs>, string>>;
  /**
   * Read/write classification per RPC tag. Tools marked `"read"` receive `readOnlyHint: true` and
   * are permitted in `policy({ initial: "read-only" })`; unmarked tools default to `"write"`.
   */
  readonly access?: Partial<Record<UnaryTags<Rpcs>, ToolAccess>>;
  /** Marks specific RPC tags with `idempotentHint`. */
  readonly idempotent?: Partial<Record<UnaryTags<Rpcs>, boolean>>;
  /**
   * Custom MCP content mappers per RPC tag, for example turning a `Uint8Array` render or
   * screenshot into an image content block.
   */
  readonly content?: {
    readonly [Tag in UnaryTags<Rpcs>]?: (
      value: UnarySuccess<Rpcs, Tag>,
    ) => McpSchema.CallToolResult["content"];
  };
}

const isVoidSchema = (schema: Schema.Top): boolean => schema.ast._tag === "Void";

const isObjectRootSchema = (schema: Schema.Top): boolean => schema.ast._tag === "Objects";

type ServiceFreeSchema = Schema.Codec<unknown, unknown, never, never>;

const toServiceFreeSchema = (schema: Schema.Top): ServiceFreeSchema =>
  Schema.make<ServiceFreeSchema>(schema.ast);

const isBinaryBytesSchema = (schema: Schema.Top): boolean => {
  if (schema === Binary.Bytes || schema === Schema.Uint8Array) {
    return true;
  }
  const ast = schema.ast;
  if (ast._tag !== "Declaration") {
    return false;
  }
  const annotations = ast.annotations;
  return (
    annotations?.expected === "Uint8Array" ||
    annotations?.identifier === "Uint8Array" ||
    annotations?.title === "Uint8Array"
  );
};

const toParametersSchema = (
  payloadSchema: Schema.Top,
): { readonly schema: ServiceFreeSchema; readonly mode: "void" | "direct" | "wrapped" } => {
  if (isVoidSchema(payloadSchema)) {
    return { schema: toServiceFreeSchema(Tool.EmptyParams), mode: "void" };
  }
  if (isObjectRootSchema(payloadSchema)) {
    return { schema: toServiceFreeSchema(payloadSchema), mode: "direct" };
  }
  return {
    schema: toServiceFreeSchema(Schema.Struct({ input: payloadSchema })),
    mode: "wrapped",
  };
};

const toSuccessSchema = (
  successSchema: Schema.Top,
  hasContentMapper: boolean,
): { readonly schema: ServiceFreeSchema; readonly isVoid: boolean } => {
  if (isVoidSchema(successSchema)) {
    return {
      schema: toServiceFreeSchema(Schema.Struct({ ok: Schema.Literal(true) })),
      isVoid: true,
    };
  }
  if (hasContentMapper) {
    return { schema: toServiceFreeSchema(Schema.Any), isVoid: false };
  }
  if (isBinaryBytesSchema(successSchema)) {
    return { schema: toServiceFreeSchema(Schema.Uint8ArrayFromBase64), isVoid: false };
  }
  return { schema: toServiceFreeSchema(successSchema), isVoid: false };
};

const toFailureSchema = (errorSchema: Schema.Top): ServiceFreeSchema =>
  toServiceFreeSchema(
    errorSchema.ast._tag === "Never" ? SewedError : Schema.Union([errorSchema, SewedError]),
  );

type ContentMapper = (value: unknown) => McpSchema.CallToolResult["content"];
type ProtocolOperation = (input: unknown) => Effect.Effect<unknown, unknown>;

const isString = (value: unknown): value is string => typeof value === "string";
const isBoolean = (value: unknown): value is boolean => typeof value === "boolean";
const isToolAccess = (value: unknown): value is ToolAccess => value === "read" || value === "write";
const isContentMapper = (value: unknown): value is ContentMapper => typeof value === "function";
const isProtocolOperation = (value: unknown): value is ProtocolOperation =>
  typeof value === "function";
const isRpcWithProps = (value: unknown): value is Rpc.AnyWithProps => Rpc.isRpc(value);

const lookupOption = <V>(
  record: object | undefined,
  key: string,
  guard: (value: unknown) => value is V,
): V | undefined => {
  if (record === undefined) {
    return undefined;
  }
  const candidate: unknown = Predicate.isObject(record) ? record[key] : undefined;
  return guard(candidate) ? candidate : undefined;
};

const readProtocolOperation = (operations: object, tag: string): ProtocolOperation => {
  const candidate: unknown = Predicate.isObject(operations) ? operations[tag] : undefined;
  if (!isProtocolOperation(candidate)) {
    return () =>
      Effect.fail(new SewedError({ code: "Protocol", message: `Unknown RPC operation "${tag}"` }));
  }
  return candidate;
};

const makeProjectedTool = (
  toolName: string,
  description: string | undefined,
  parameters: ServiceFreeSchema,
  success: ServiceFreeSchema,
  failure: ServiceFreeSchema,
) =>
  Tool.make(toolName, {
    ...(description === undefined ? null : { description }),
    parameters,
    success,
    failure,
  });

type ProjectedTool = ReturnType<typeof makeProjectedTool>;

/** @internal */
export const registerProtocolTools = <Rpcs extends Rpc.Any>(
  protocol: RpcGroup.RpcGroup<Rpcs>,
  invoke: (tag: string, input: unknown) => Effect.Effect<unknown, unknown>,
  options: ProjectOptions<Rpcs> = {},
): Effect.Effect<void, never, McpServer.McpServer> => {
  const prefix = options.prefix ?? "";
  const include = options.include === undefined ? undefined : new Set<string>(options.include);
  const exclude = options.exclude === undefined ? undefined : new Set<string>(options.exclude);

  const tools: Array<ProjectedTool> = [];
  const handlers: Record<string, (params: unknown) => Effect.Effect<unknown, unknown>> = {};
  const mappedContent: Record<string, ContentMapper> = {};

  for (const [tag, rawRpc] of protocol.requests) {
    if (!isRpcWithProps(rawRpc)) {
      continue;
    }
    const rpc = rawRpc;
    if (RpcSchema.isStreamSchema(rpc.successSchema)) {
      continue;
    }
    if (include !== undefined && !include.has(tag)) {
      continue;
    }
    if (exclude !== undefined && exclude.has(tag)) {
      continue;
    }

    const toolName = `${prefix}${tag}`;
    const mapper = lookupOption(options.content, tag, isContentMapper);
    const params = toParametersSchema(rpc.payloadSchema);
    const success = toSuccessSchema(rpc.successSchema, mapper !== undefined);
    const failure = toFailureSchema(rpc.errorSchema);
    const isRead = lookupOption(options.access, tag, isToolAccess) === "read";
    const description = lookupOption(options.descriptions, tag, isString);
    const title = lookupOption(options.titles, tag, isString);
    const idempotent = lookupOption(options.idempotent, tag, isBoolean);

    let tool = makeProjectedTool(
      toolName,
      description,
      params.schema,
      success.schema,
      failure,
    ).annotate(Tool.Readonly, isRead);

    if (isRead) {
      tool = tool.annotate(Tool.Destructive, false);
    }
    if (title !== undefined) {
      tool = tool.annotate(Tool.Title, title);
    }
    if (idempotent !== undefined) {
      tool = tool.annotate(Tool.Idempotent, idempotent);
    }

    tools.push(tool);
    if (mapper !== undefined) {
      mappedContent[toolName] = mapper;
    }

    handlers[toolName] = (rawParams: unknown) => {
      const payload =
        params.mode === "void"
          ? undefined
          : params.mode === "wrapped"
            ? typeof rawParams === "object" && rawParams !== null && "input" in rawParams
              ? rawParams.input
              : undefined
            : rawParams;
      return success.isVoid ? Effect.as(invoke(tag, payload), { ok: true }) : invoke(tag, payload);
    };
  }

  if (tools.length === 0) {
    return Effect.void;
  }

  const toolkit = Toolkit.make(...tools);
  const handlerLayer = toolkit.toLayer(handlers);

  return McpServer.registerToolkit(
    toolkit,
    Object.keys(mappedContent).length === 0 ? undefined : { content: mappedContent },
  ).pipe(Effect.provide(handlerLayer));
};

/**
 * Projects all selected unary RPCs from a Sewed `RpcGroup` and its operation table into MCP tools.
 */
export const fromProtocol = <Rpcs extends Rpc.Any>(
  protocol: RpcGroup.RpcGroup<Rpcs>,
  operations: Capability.Operations<Rpcs>,
  options?: ProjectOptions<Rpcs>,
): Layer.Layer<never, never, McpServer.McpServer> =>
  Layer.effectDiscard(
    registerProtocolTools(
      protocol,
      (tag, input) => readProtocolOperation(operations, tag)(input),
      options,
    ),
  );

/**
 * Projects a Sewed `Capability` from the Effect environment into MCP tools. Works with `native`,
 * `client`, and `memory` capability layers alike.
 */
export const fromCapability = <Id, Shape extends object, Rpcs extends Rpc.Any>(
  capability: Context.Key<Id, Shape> & {
    readonly key: string;
    readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  },
  options?: ProjectOptions<Rpcs>,
): Layer.Layer<never, never, McpServer.McpServer | Id> =>
  Layer.effectDiscard(
    Effect.flatMap(capability, (operations) =>
      registerProtocolTools(
        capability.protocol,
        (tag, input) => readProtocolOperation(operations, tag)(input),
        options,
      ),
    ),
  );

export interface StateResourceOptions<A, E, R> {
  /** Resource URI exposed to MCP clients (for example `"app://window/state"`). */
  readonly uri: string;
  /** Human-readable resource name. */
  readonly name: string;
  readonly description?: string;
  readonly mimeType?: string;
  /** Effect that reads the current snapshot on `resources/read`. */
  readonly current: Effect.Effect<A, E, R>;
  /**
   * Optional live state stream (such as `window.state` or `NativeTheme.state`). When provided,
   * each update after the initial replay emits `notifications/resources/updated`.
   */
  readonly state?: Stream.Stream<A, E, R>;
  /** Optional serializer for `current`; defaults to `JSON.stringify(value, null, 2)`. */
  readonly serialize?: (value: A) => string | Uint8Array;
}

/**
 * Exposes a Sewed state query (and optional change stream) as an MCP resource.
 */
export const stateResource = <A, E, R = never>(
  options: StateResourceOptions<A, E, R>,
): Layer.Layer<never, never, McpServer.McpServer | R> => {
  const mimeType = options.mimeType ?? "application/json";
  const serialize =
    options.serialize ?? ((value: A) => JSON.stringify(value, null, 2) ?? String(value));

  return Layer.effectDiscard(
    Effect.gen(function* () {
      const server = yield* McpServer.McpServer;
      const context = yield* Effect.context<R>();
      const readContent: Effect.Effect<string | Uint8Array, McpSchema.InternalError> =
        options.current.pipe(
          Effect.provideContext(context),
          Effect.map(serialize),
          Effect.mapError(
            (cause) =>
              new McpSchema.InternalError({
                message: cause instanceof Error ? cause.message : String(cause),
              }),
          ),
        );
      yield* McpServer.registerResource({
        uri: options.uri,
        name: options.name,
        ...(options.description === undefined ? null : { description: options.description }),
        mimeType,
        content: readContent,
      });
      if (options.state !== undefined) {
        yield* options.state.pipe(
          Stream.drop(1),
          Stream.runForEach(() =>
            server.notifications["notifications/resources/updated"]({ uri: options.uri }).pipe(
              Effect.ignore,
            ),
          ),
          Effect.provideContext(context),
          Effect.ignore,
          Effect.forkScoped,
        );
      }
    }),
  );
};
