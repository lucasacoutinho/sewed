import { Context, Deferred, Effect, Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";
import { define as workerDefine, threadId } from "@sewed/core/worker";

const Counter = Context.Service("test/client-counter");
export const Protocol = RpcGroup.make(
  Rpc.make("next", { success: Schema.Int }),
  Rpc.make("forked", { success: Schema.Int }),
  Rpc.make("guarded", { success: Schema.Int }),
  Rpc.make("busy", { success: Schema.Int }),
  Rpc.make("thread", { success: Schema.Int }),
  Rpc.make("hold"),
  Rpc.make("started"),
  Rpc.make("released"),
);

export default workerDefine(Protocol, (implement) => {
  let constructed = 0;
  let active = 0;
  const started = Deferred.makeUnsafe();
  const released = Deferred.makeUnsafe();
  return implement({
    thread: () => threadId,
    hold: () =>
      Deferred.succeed(started, undefined).pipe(
        Effect.andThen(Effect.never),
        Effect.ensuring(Deferred.succeed(released, undefined)),
      ),
    started: () => Deferred.await(started),
    released: () => Deferred.await(released),
    next: (_, { client }) =>
      Effect.sync(() => {
        const n = Number(Context.getOrUndefined(client.annotations, Counter) ?? 0) + 1;
        client.annotate(Counter, n);
        return n;
      }),
    forked: () => Rpc.fork(Effect.succeed(++constructed)),
    guarded: () => Rpc.uninterruptible(Effect.succeed(++constructed)),
    busy: () =>
      Effect.acquireUseRelease(
        Effect.sync(() => ++active),
        (count) => Effect.sleep(80).pipe(Effect.as(count)),
        () =>
          Effect.sync(() => {
            active--;
          }),
      ),
  });
});
