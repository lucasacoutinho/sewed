import { Context, Deferred, Effect, Layer, Scope, Stream } from "effect";
import type { Tracer } from "effect";
import { Rpc, RpcSchema } from "effect/rpc";
import { empty } from "effect/http/Headers";
import type { Headers } from "effect/http/Headers";
import { RequestId } from "effect/rpc/RpcMessage";
import { methods } from "../Binding.ts";
import type { Slot } from "../Binding.ts";
import type { Operations } from "../Capability.ts";
import { SewedError } from "../SewedError.ts";
import { handlerLayer } from "./HandlerLayer.ts";
import type { HandlerLayer } from "./HandlerLayer.ts";

// The handler entry shape, pinned by test/capability-dispatch.test.ts: a built handler layer
// holds one entry per RPC in its context under that RPC's own key (`effect/rpc/Rpc/<tag>`),
// shaped `{ tag, handler, context }`, where `context` is the context the layer was built with.
// RpcServer calls `entry.handler(payload, metadata)` and runs the result under
// `Context.merge(entry.context, <the calling fiber's context>)`, so the caller's services take
// precedence over the entry's own. Dispatching in process makes the same call with the same
// precedence, which is all a native capability needs: no encoding, no connection, no client.

type UnknownEffect = Effect.Effect<unknown, unknown, unknown>;
type UnknownStream = Stream.Stream<unknown, unknown, unknown>;
type UnknownResult = UnknownEffect | UnknownStream;

interface Metadata {
  readonly client: Rpc.ServerClient;
  readonly requestId: RequestId;
  readonly remoteParentSpan: Tracer.ExternalSpan | undefined;
  readonly headers: Headers;
  readonly rpc: Rpc.Any;
  readonly payload: unknown;
}

interface HandlerEntry {
  readonly handler: (
    payload: unknown,
    metadata: Metadata,
  ) => UnknownResult | Rpc.Wrapper<UnknownResult>;
  readonly context: Context.Context<never>;
}

// Entries are stored by RPC key, so the key names the entry's own shape rather than a service.
const entryKey = (key: string): Context.Key<unknown, HandlerEntry> =>
  Context.Service<unknown, HandlerEntry>(key);

class LocalMetadata implements Metadata {
  readonly client: Rpc.ServerClient;
  readonly remoteParentSpan = undefined;
  readonly headers = empty;
  readonly rpc: Rpc.Any;
  readonly payload: unknown;
  private readonly sequence: number;
  private cachedRequestId: RequestId | undefined;

  constructor(client: Rpc.ServerClient, sequence: number, rpc: Rpc.Any, payload: unknown) {
    this.client = client;
    this.sequence = sequence;
    this.rpc = rpc;
    this.payload = payload;
  }

  get requestId(): RequestId {
    if (this.cachedRequestId === undefined) {
      this.cachedRequestId = RequestId(String(this.sequence));
    }
    return this.cachedRequestId;
  }
}

// The entry's build scope has already served its purpose; the caller's scope governs the call.
const withoutScope = (context: Context.Context<never>): Context.Context<never> =>
  Context.omit(Scope.Scope)(context);

// A handler may answer with a Deferred the server awaits in place of the value.
const unwrapDeferred = (success: unknown): UnknownEffect =>
  Deferred.isDeferred(success) ? Deferred.await(success) : Effect.succeed(success);

export const dispatch = <Rpcs extends Rpc.Any, E, R>(
  slot: Slot<Rpcs>,
  handlers: HandlerLayer<Rpcs, E, R>,
): Effect.Effect<Operations<Rpcs>, E, R | Scope.Scope> =>
  Effect.gen(function* () {
    const protocol = slot.protocol;
    const services = yield* Layer.build(handlerLayer(protocol, handlers));
    const client = new Rpc.ServerClient(0);
    let requests = 0;
    return methods<Rpcs, Operations<Rpcs>>(protocol, (tag, rpc) => {
      const streaming = RpcSchema.isStreamSchema(rpc.successSchema);
      const entry = Context.getOrUndefined(services, entryKey(rpc.key));
      const fail = (message: string) => {
        const failure = new SewedError({ code: "Protocol", message });
        return streaming ? Stream.fail(failure) : Effect.fail(failure);
      };
      if (entry === undefined) {
        return () => fail(`Capability ${slot.key} has no handler for ${tag}`);
      }
      const handlerContext = withoutScope(entry.context);
      const hasHandlerServices = handlerContext.mapUnsafe.size > 0;
      // As in RpcServer, callers sharing an immutable context can reuse its merged services.
      const contexts = new WeakMap<Context.Context<unknown>, Context.Context<unknown>>();
      let lastCaller: Context.Context<unknown> | undefined;
      let lastMerged: Context.Context<unknown> | undefined;
      const callContext = (caller: Context.Context<unknown>) => {
        if (caller === lastCaller && lastMerged !== undefined) {
          return lastMerged;
        }
        const cached = contexts.get(caller);
        if (cached !== undefined) {
          lastCaller = caller;
          lastMerged = cached;
          return cached;
        }
        const merged = Context.merge(handlerContext, caller);
        contexts.set(caller, merged);
        lastCaller = caller;
        lastMerged = merged;
        return merged;
      };
      return (input) => {
        const produced = entry.handler(input, new LocalMetadata(client, requests++, rpc, input));
        // A handler may wrap its result to ask the server for fork or uninterruptible execution.
        // In process there is no request fiber to schedule, so the wrapped result itself runs.
        const result: UnknownResult = Rpc.isWrapper(produced) ? produced.value : produced;
        if (streaming) {
          if (!Stream.isStream(result)) {
            return fail(`Capability ${slot.key} handler for ${tag} returned no stream`);
          }
          if (!hasHandlerServices) {
            return result;
          }
          return Stream.unwrap(
            Effect.map(Effect.context<unknown>(), (caller) =>
              Stream.provideContext(result, callContext(caller)),
            ),
          );
        }
        if (!Effect.isEffect(result)) {
          return fail(`Capability ${slot.key} handler for ${tag} returned no effect`);
        }
        const unwrapped = Effect.flatMap(result, unwrapDeferred);
        return hasHandlerServices ? Effect.updateContext(unwrapped, callContext) : unwrapped;
      };
    });
  });
