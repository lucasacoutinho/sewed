import { Context, Deferred, Effect, Option } from "effect";
import { clientContext } from "../Binding.ts";
import type { Bound } from "../Binding.ts";
import type { ConnectionFactory } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import { isBytes } from "./Bytes.ts";
import { decodeClient, decodeServer, maxPendingMessages, relayable } from "./Transport.ts";
import type { Connection, Wire } from "./Transport.ts";

const relay = (source: Connection, factory: ConnectionFactory) =>
  Effect.scoped(
    Effect.gen(function* () {
      const closed = yield* Deferred.make<void>();
      const close = () => {
        Deferred.doneUnsafe(closed, Effect.void);
      };
      yield* Effect.addFinalizer(() => Effect.sync(source.close));
      if (factory.attach !== undefined) {
        yield* factory.attach({
          send: source.send,
          subscribe: (receive, onClose) =>
            source.subscribe(receive, (reason) => {
              try {
                onClose(reason);
              } finally {
                close();
              }
            }),
          close: () => {
            try {
              source.close();
            } finally {
              close();
            }
          },
          ...(source.binaryHeadroom === undefined
            ? null
            : { binaryHeadroom: source.binaryHeadroom }),
        });
        return yield* Deferred.await(closed);
      }
      const forward =
        (send: (message: Wire) => void, decode: (message: unknown) => void) =>
        (message: unknown) => {
          try {
            // The same question the transport asks, asked the same way. `instanceof` here would
            // refuse a packet whose bytes another realm made before `decode` ever sees it, which
            // would put this relay's answer at odds with what the transport beneath it accepts.
            if (typeof message !== "string" && !isBytes(message)) {
              throw new SewedError({ code: "Protocol", message: "Expected an RPC packet" });
            }
            decode(message);
            send(message);
          } catch {
            close();
          }
        };
      let target: Connection | undefined;
      const pending: Array<Wire> = [];
      const fromSource = source.subscribe(
        forward((message) => {
          if (target !== undefined) {
            target.send(message);
          } else if (pending.length < maxPendingMessages) {
            pending.push(message);
          } else {
            close();
          }
        }, relayable(decodeClient)),
        close,
      );
      yield* Effect.addFinalizer(() => Effect.sync(fromSource));
      yield* Effect.gen(function* () {
        const connected = yield* factory.connect;
        target = connected;
        const fromTarget = connected.subscribe(
          forward(source.send, relayable(decodeServer)),
          close,
        );
        yield* Effect.addFinalizer(() => Effect.sync(fromTarget));
        // A send that throws means the connection is gone; closing is the whole recovery.
        // @effect-diagnostics-next-line tryCatchInEffectGen:off
        try {
          for (const message of pending) {
            connected.send(message);
          }
        } catch {
          close();
        }
        pending.length = 0;
        return yield* Effect.never;
      }).pipe(Effect.raceFirst(Deferred.await(closed)));
    }),
  );

/**
 * Serve a connection opened by a consuming runtime. The callback owns the
 * connection after it returns; rejected connections are closed immediately.
 */
export const serveConnections = (bindings: ReadonlyArray<Bound>) =>
  Effect.gen(function* () {
    // Native callbacks run their Effects with the services this program was given.
    const surrounding = yield* Effect.context<never>();
    const scope = yield* Effect.scope;
    const context = yield* clientContext(bindings);
    const active = new Set<Connection>();
    return (key: string, connection: Connection): SewedError | undefined => {
      const factory = Context.getOption(
        context.bindings,
        Context.Service<never, ConnectionFactory>(key),
      );
      if (context.isClosed()) {
        const reason = new SewedError({ code: "Closed", message: "Binding environment is closed" });
        connection.close();
        return reason;
      }
      if (Option.isNone(factory)) {
        const reason = new SewedError({ code: "Protocol", message: `Missing binding ${key}` });
        connection.close();
        return reason;
      }
      if (active.size >= 128) {
        const reason = new SewedError({
          code: "Limit",
          message: "Binding connection limit reached",
        });
        connection.close();
        return reason;
      }
      active.add(connection);
      Effect.runForkWith(surrounding)(
        relay(connection, factory.value).pipe(
          Effect.ignore,
          Effect.ensuring(
            Effect.sync(() => {
              active.delete(connection);
            }),
          ),
          Effect.forkIn(scope),
        ),
      );
      return undefined;
    };
  });
