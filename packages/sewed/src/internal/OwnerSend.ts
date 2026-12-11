import { Deferred, Effect } from "effect";
import type { FromServerEncoded } from "effect/rpc/RpcMessage";
import { SewedError } from "../SewedError.ts";
import type { AnswerBound } from "./Bulk.ts";
import type { Encoding } from "./Encoding.ts";
import type { Client, Incoming, RequestId } from "./OwnerClient.ts";
import {
  answerParts,
  encode,
  encodeChunks,
  failExit,
  maxMessageBytes,
  sizeOf,
  type Wire,
} from "./Transport.ts";

// Encoding throws on a value over its limit, once per message; `try`/`catch` costs nothing on
// the path that does not throw, where `Effect.try` would allocate for every message.
// @effect-diagnostics tryCatchInEffectGen:off

/** What the send path needs of the owner it belongs to. */
export interface Owner {
  readonly clients: ReadonlyMap<number, Client>;
  readonly encoding: Encoding;
  readonly answerBounds: ReadonlyMap<string, AnswerBound>;
  readonly offer: (incoming: Incoming) => boolean;
  readonly disconnect: (clientId: number, reason: string) => void;
  readonly endRequest: (
    clientId: number,
    client: Client,
    requestId: RequestId,
    outcome: "success" | "failure" | "interrupted",
  ) => void;
  /** Called for each stream frame that left, with its pre-send encoded byte length. */
  readonly onFrame: ((clientId: number, requestId: RequestId, bytes: number) => void) | undefined;
}

const outcomeOf = (
  exit: Extract<FromServerEncoded, { _tag: "Exit" }>["exit"],
): "success" | "failure" | "interrupted" =>
  exit._tag === "Success"
    ? "success"
    : exit.cause.some((cause) => cause._tag === "Interrupt")
      ? "interrupted"
      : "failure";

/**
 * How an owner ships what RpcServer hands it: an answer whole, a bulk answer or a stream in
 * acknowledged parts, and a typed refusal in place of an answer that does not fit.
 */
export const make = (owner: Owner) => {
  const { clients, encoding, answerBounds, disconnect, endRequest } = owner;
  const hasBulkAnswers = answerBounds.size !== 0;
  // The one message a handler's own answer refuses to send in place of: over the
  // envelope, typed exactly as a lost connection would answer the same request,
  // because from here the two are indistinguishable — the handler ran, and its
  // answer did not arrive.
  const overLimit = (client: Client, requestId: RequestId) =>
    client.send(
      encode(
        failExit(
          requestId,
          "Unknown",
          "The host's answer exceeded the message envelope; whether it was handled is unknown",
          "transport/answer-over-limit",
        ),
        encoding,
      ),
    );
  const sendUnaryExitSync = (
    id: number,
    response: Extract<FromServerEncoded, { _tag: "Exit" }>,
  ): void => {
    const client = clients.get(id);
    if (!client || !client.requests.has(response.requestId)) return;
    const headroom = encoding === "binary" ? (client.connection.binaryHeadroom ?? 0) : 0;
    let message: Wire;
    try {
      message = encode(response, encoding, maxMessageBytes, headroom);
    } catch (cause) {
      if (!(cause instanceof SewedError) || cause.code !== "Limit") throw cause;
      endRequest(id, client, response.requestId, "failure");
      overLimit(client, response.requestId);
      return;
    }
    endRequest(id, client, response.requestId, outcomeOf(response.exit));
    client.send(message);
  };
  const send = (id: number, response: FromServerEncoded): Effect.Effect<void> => {
    const client = clients.get(id);
    if (!client) return Effect.void;
    const headroom = encoding === "binary" ? (client.connection.binaryHeadroom ?? 0) : 0;
    // A request this owner no longer tracks was already answered: a stream value over
    // the envelope, whose handler was then interrupted, still ends with an Exit.
    if (
      (response._tag === "Exit" || response._tag === "Chunk") &&
      !client.requests.has(response.requestId)
    )
      return Effect.void;
    // A unary operation declaring `Binary.bulkAnswer` gets its own encode threshold —
    // its declared bound, not the ordinary envelope — and, only when the encoded Exit
    // does not fit one envelope, leaves as acknowledged `AnswerPart` frames instead of
    // one message. An answer that happens to fit anyway is sent whole, exactly like an
    // ordinary call, so declaring the bound costs nothing on a small answer.
    const tag =
      hasBulkAnswers && response._tag === "Exit"
        ? client.requests.get(response.requestId)?.tag
        : undefined;
    const answerBound = tag === undefined ? undefined : answerBounds.get(tag);
    if (answerBound !== undefined && response._tag === "Exit") {
      const key = response.requestId;
      // The caller interrupted this request: nothing it could still receive is wanted,
      // and its client no longer tracks the request to receive it.
      if (client.abandoned.delete(key)) {
        endRequest(id, client, response.requestId, "interrupted");
        return Effect.void;
      }
      let wire: Wire;
      try {
        wire = encode(response, encoding, answerBound.maxBytes, headroom);
      } catch (cause) {
        if (!(cause instanceof SewedError) || cause.code !== "Limit") return Effect.die(cause);
        endRequest(id, client, response.requestId, "failure");
        overLimit(client, response.requestId);
        return Effect.void;
      }
      if (typeof wire === "string")
        return Effect.die(new TypeError("A bulk-answer operation is not a Binary.protocol"));
      if (wire.byteLength <= maxMessageBytes) {
        endRequest(id, client, response.requestId, outcomeOf(response.exit));
        client.send(wire);
        return Effect.void;
      }
      // The request stays open while its parts leave, so a disconnect in between
      // reports it disconnected, and its end is reported after the last part.
      return Effect.gen(function* () {
        for (const frame of answerParts(response.requestId, wire, encoding)) {
          if (frame.final) {
            client.acknowledgments.delete(key);
            endRequest(id, client, response.requestId, outcomeOf(response.exit));
            client.send(frame.message);
          } else {
            const acknowledgment = Deferred.makeUnsafe<void>();
            client.acknowledgments.set(key, acknowledgment);
            if (!client.send(frame.message)) return;
            yield* Deferred.await(acknowledgment);
            // An Interrupt releases this wait too: the part just sent is the last.
            if (client.abandoned.delete(key)) {
              endRequest(id, client, response.requestId, "interrupted");
              return;
            }
          }
        }
      }).pipe(Effect.ensuring(Effect.sync(() => client.acknowledgments.delete(key))));
    }
    if (response._tag !== "Chunk") {
      let message: Wire;
      try {
        message = encode(response, encoding, maxMessageBytes, headroom);
      } catch (cause) {
        if (!(cause instanceof SewedError) || cause.code !== "Limit") return Effect.die(cause);
        if (response._tag !== "Exit") return Effect.die(cause);
        // Effect's RpcServer would otherwise catch this throw as a defect and ship a
        // Die, after the handler already ran. Substituting the typed refusal here, and
        // letting this `send` return normally, keeps RpcServer from ever learning that
        // its write "failed" — from its side, the answer simply went out.
        endRequest(id, client, response.requestId, "failure");
        overLimit(client, response.requestId);
        return Effect.void;
      }
      if (response._tag === "Exit")
        endRequest(id, client, response.requestId, outcomeOf(response.exit));
      client.send(message);
      return Effect.void;
    }
    const key = response.requestId;
    const failChunkLimit = () => {
      // A stream value too large to fit one envelope even alone: encodeChunks has
      // nothing left to try, so the request ends here, typed, rather than dying the
      // connection's own RpcServer loop. Earlier values already delivered stand.
      endRequest(id, client, response.requestId, "failure");
      overLimit(client, response.requestId);
      // The handler is parked until this chunk is acknowledged, which it never will
      // be. Interrupting it releases its finalizers and its concurrency permit; the
      // Exit that interruption produces finds the request already answered.
      if (
        !owner.offer({
          _tag: "Control",
          clientId: id,
          message: { _tag: "Interrupt", requestId: response.requestId },
        })
      )
        disconnect(id, "inbox-overflow");
    };
    const frames = encodeChunks(response, encoding);
    let first: IteratorResult<{ readonly message: Wire; readonly final: boolean }>;
    try {
      first = frames.next();
    } catch (cause) {
      if (!(cause instanceof SewedError) || cause.code !== "Limit") return Effect.die(cause);
      failChunkLimit();
      return Effect.void;
    }
    if (first.done) return Effect.void;
    if (first.value.final) {
      const frameBytes = owner.onFrame === undefined ? 0 : sizeOf(first.value.message);
      if (client.send(first.value.message)) owner.onFrame?.(id, key, frameBytes);
      return Effect.void;
    }
    const initialFrame = first.value;
    return Effect.gen(function* () {
      try {
        let current: { readonly message: Wire; readonly final: boolean } | undefined = initialFrame;
        while (current !== undefined) {
          const frameBytes = owner.onFrame === undefined ? 0 : sizeOf(current.message);
          if (current.final) {
            client.acknowledgments.delete(key);
            if (client.send(current.message)) owner.onFrame?.(id, key, frameBytes);
            return;
          }
          const acknowledgment = Deferred.makeUnsafe<void>();
          client.acknowledgments.set(key, acknowledgment);
          if (!client.send(current.message)) return;
          owner.onFrame?.(id, key, frameBytes);
          yield* Deferred.await(acknowledgment);
          const next = frames.next();
          current = next.done ? undefined : next.value;
        }
      } catch (cause) {
        if (!(cause instanceof SewedError) || cause.code !== "Limit") throw cause;
        failChunkLimit();
      }
    }).pipe(Effect.ensuring(Effect.sync(() => client.acknowledgments.delete(key))));
  };
  return Object.assign(send, { sendUnaryExitSync });
};
