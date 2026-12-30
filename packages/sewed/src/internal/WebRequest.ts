import type { Session } from "electron";
import { Effect, Schema } from "effect";
import type { Scope, Stream } from "effect";
import { Session as DecidablesSession } from "../Decidables.ts";
import type { Decidable, Composition, Decider } from "../Decision.ts";
import { MainContext } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import { Filter, ReadBodyOptions, compilePattern } from "../WebRequest.ts";
import type {
  Event as WebRequestEvent,
  Request,
  BodyFilter,
  Body,
  UploadPart,
  ReadBody,
  RequestEvent,
  RequestHeaders,
  Response,
} from "../WebRequest.ts";
import { handleIdOf } from "./ContentsRegistry.ts";
import type { Resolver, Registry } from "./DecisionRegistry.ts";
import { run as nativeAnswerRun } from "./NativeAnswer.ts";
import { listen } from "./Observation.ts";
import {
  unionFilter,
  door,
  answerOf,
  filtered as requestStagesFiltered,
  protocolError,
} from "./RequestStages.ts";
import type { Stage as RequestStagesStage } from "./RequestStages.ts";

type Stage = RequestStagesStage;

/**
 * One installed decider's *scope*, which is all the union filter needs from it. The decider itself
 * lives in the session's `"requests"` decision registry, keyed by decidable; this is only what
 * decides which requests Electron hands the stage's single native listener at all.
 */
interface Install {
  readonly stage: Stage;
  readonly urls: ReadonlyArray<string>;
  readonly types: ReadonlyArray<string> | undefined;
}

interface Tap {
  readonly matches: (url: URL, type: string) => boolean;
  readonly urls: ReadonlyArray<string>;
  readonly types: ReadonlyArray<string> | undefined;
  readonly offer: (event: WebRequestEvent) => void;
}

/**
 * What this module has wired onto one native session: the decider installs, per stage, and the
 * observers. Deliberately not called `Registry` — that name means `internal/DecisionRegistry.ts`
 * here now, and the decision registry is where the deciders themselves live.
 */
interface Wiring {
  readonly native: Session;
  readonly installs: Set<Install>;
  readonly taps: Set<Tap>;
  readonly gates: Set<Gate>;
  /** The registry the request listeners were last wired for; none until a decider is installed. */
  registry: Resolver<"requests"> | undefined;
}

/**
 * A refusal the library itself holds over a session's top-level document requests, ahead of any
 * decider: `true` cancels the request before it is sent. It exists for a load nothing can prevent
 * at its start, such as the one a host page points an owned webview at.
 */
export type Gate = (request: {
  readonly url: string;
  readonly webContentsId: number | undefined;
}) => boolean;
const gateFilter = { urls: ["<all_urls>"], types: ["mainFrame"] };

const wirings = new WeakMap<Session, Wiring>();
const decodeFilter = Schema.decodeUnknownSync(Filter);

const wiringOf = (native: Session): Wiring => {
  const existing = wirings.get(native);
  if (existing !== undefined) {
    return existing;
  }
  const wiring: Wiring = {
    native,
    installs: new Set(),
    taps: new Set(),
    gates: new Set(),
    registry: undefined,
  };
  wirings.set(native, wiring);
  return wiring;
};

type Details = Pick<
  Electron.OnBeforeRequestListenerDetails,
  "id" | "url" | "method" | "resourceType" | "referrer" | "timestamp" | "webContentsId"
>;
const requestOf = (details: Details): Request => {
  const sourceId = handleIdOf(details.webContentsId);
  return {
    id: details.id,
    url: details.url,
    method: details.method,
    resourceType: details.resourceType,
    referrer: details.referrer,
    timestamp: details.timestamp,
    ...(details.webContentsId === undefined ? null : { webContentsId: details.webContentsId }),
    ...(sourceId === undefined ? null : { sourceId }),
  };
};

type UploadData = Pick<Electron.UploadData, "bytes" | "file" | "blobUUID">;

/** A part is kept only when it fits the remaining budget; the first that does not ends the body. */
export const assembleBody = async (
  parts: ReadonlyArray<UploadData>,
  filter: BodyFilter,
  blob: (id: string) => Promise<Uint8Array>,
): Promise<Body> => {
  const kept: Array<UploadPart> = [];
  let bytes = 0;
  for (const part of parts) {
    if (part.file !== undefined) {
      kept.push({ kind: "file", path: part.file });
      continue;
    }
    if (part.blobUUID !== undefined && filter.blobs === "reference") {
      kept.push({ kind: "blob", id: part.blobUUID });
      continue;
    }
    const data =
      part.blobUUID === undefined ? new Uint8Array(part.bytes) : await blob(part.blobUUID);
    if (bytes + data.byteLength > filter.maxBytes) {
      return { parts: kept, bytes, truncated: true };
    }
    bytes += data.byteLength;
    // A resolved blob keeps its id beside its bytes: a rule that would refuse the blob by id can
    // still recognize it after resolution instead of seeing an anonymous `"bytes"` part.
    kept.push(
      part.blobUUID === undefined
        ? { kind: "bytes", bytes: data }
        : { kind: "blob", id: part.blobUUID, bytes: data },
    );
  }
  return { parts: kept, bytes, truncated: false };
};

/** What one request carried, for the installs whose filter asked for a body. */
interface Upload {
  readonly parts: ReadonlyArray<UploadData>;
  /** Reads a blob at most once per request, however many installs go on to ask for one. */
  readonly blob: (id: string) => Promise<Uint8Array>;
}

/**
 * The upload data the request listener read off `details`, keyed by the exact event object it
 * built. Only the request stage carries a body, and that stage composes `restrictive`, so every
 * decider is handed that same object — which makes the event its own key and keeps the assembly
 * per-install, where the filter that asked for it is. A lookup that finds nothing means only that
 * the event did not come from that listener, and an empty body is the honest answer for one.
 */
const uploads = new WeakMap<object, Upload>();

const noUpload: Upload = {
  parts: [],
  blob: (id) => Promise.reject(new TypeError(`No upload data was recorded for blob ${id}`)),
};

/** What one event's listener recorded, or an empty body for an event no listener of ours built. */
const uploadFor = (event: unknown): Upload =>
  (typeof event === "object" && event !== null ? uploads.get(event) : undefined) ?? noUpload;

const defaultBodyOptions: BodyFilter = { maxBytes: 3_000_000, blobs: "reference" };
const decodeReadBodyOptions = Schema.decodeUnknownSync(ReadBodyOptions);

/**
 * `request.readBody(options?)`'s own implementation, one per install: assembled lazily, field by
 * field under the options given, each field left out falling back to this install's own `body`
 * filter option when it named one, else {@link defaultBodyOptions}. Fails `Limit` when the
 * assembled body would have been truncated — unlike the install-time `body` option, which
 * truncates silently, a decider that explicitly asked for a body should not mistake a truncated
 * one for the whole thing.
 */
const readBodyFor =
  (carried: Upload, installed: BodyFilter | undefined): ReadBody =>
  (options) =>
    Effect.gen(function* () {
      const given = yield* Effect.try({
        try: () => (options === undefined ? {} : decodeReadBodyOptions(options)),
        catch: (cause) => protocolError("Invalid read-body options", cause),
      });
      const defaults = installed ?? defaultBodyOptions;
      const resolved: BodyFilter = {
        maxBytes: given.maxBytes ?? defaults.maxBytes,
        blobs: given.blobs ?? defaults.blobs,
      };
      const assembled = yield* Effect.tryPromise({
        try: () => assembleBody(carried.parts, resolved, carried.blob),
        catch: (cause) =>
          new SewedError({ code: "Native", message: "Could not read the request body", cause }),
      });
      if (assembled.truncated) {
        return yield* new SewedError({
          code: "Limit",
          message: `Request body exceeds ${resolved.maxBytes} bytes`,
        });
      }
      return assembled;
    });

/**
 * Electron's half of one stage's native filter: the union of every install joined onto it. See
 * {@link RequestStages.unionFilter} for what the union means and why an install naming `"other"`
 * widens it to every type, exactly as an install naming no types does.
 */
const stageFilter = (wiring: Wiring, stage: Stage) =>
  unionFilter([...wiring.installs].filter((install) => install.stage === stage));

const observedOf = <D extends Details & { readonly fromCache: boolean }>(details: D) => ({
  ...requestOf(details),
  fromCache: details.fromCache,
});

const reinstallTaps = (wiring: Wiring) => {
  const { webRequest } = wiring.native;
  const filter = unionFilter([...wiring.taps]);
  const dispatch = (url: string, type: string, event: WebRequestEvent) => {
    const parsed = URL.parse(url);
    if (parsed === null) {
      return;
    }
    for (const tap of wiring.taps) {
      if (tap.matches(parsed, type)) {
        tap.offer(event);
      }
    }
  };
  if (filter === undefined) {
    webRequest.onSendHeaders(null);
    webRequest.onResponseStarted(null);
    webRequest.onBeforeRedirect(null);
    webRequest.onCompleted(null);
    webRequest.onErrorOccurred(null);
    return;
  }
  webRequest.onSendHeaders(filter, (details) =>
    dispatch(details.url, details.resourceType, {
      ...requestOf(details),
      stage: "sent",
      headers: { ...details.requestHeaders },
    }),
  );
  webRequest.onResponseStarted(filter, (details) =>
    dispatch(details.url, details.resourceType, {
      ...observedOf(details),
      stage: "response",
      statusCode: details.statusCode,
      statusLine: details.statusLine,
      headers: Object.fromEntries(
        Object.entries(details.responseHeaders ?? {}).map(([name, values]) => [name, [...values]]),
      ),
    }),
  );
  webRequest.onBeforeRedirect(filter, (details) =>
    dispatch(details.url, details.resourceType, {
      ...observedOf(details),
      stage: "redirect",
      statusCode: details.statusCode,
      redirectUrl: details.redirectURL,
    }),
  );
  webRequest.onCompleted(filter, (details) =>
    dispatch(details.url, details.resourceType, {
      ...observedOf(details),
      stage: "completed",
      statusCode: details.statusCode,
      statusLine: details.statusLine,
    }),
  );
  webRequest.onErrorOccurred(filter, (details) =>
    dispatch(details.url, details.resourceType, {
      ...observedOf(details),
      stage: "error",
      error: details.error,
    }),
  );
};

/**
 * Re-runs a stage's (or the taps') native registration for whatever survives a refused install,
 * so one bad filter cannot silence every other decider or observer on the session.
 *
 * This does not assume Electron validates a filter *before* it replaces the previous listener:
 * `.artifacts/probe-types-other` proves that order only for a `types` list naming `"other"`
 * (the throw happens before the listener is attached). `.artifacts/probe-refused-registration`
 * probes a bad `urls` pattern instead and finds the opposite — Electron discards the surviving
 * listener first and validates after, for patterns Sewed's own `compilePattern` accepts (a custom
 * scheme such as `custom://host/*`, a port outside 0-65535 such as `:99999`). So the restore
 * below runs unconditionally, on every refusal, whichever way this one throws.
 *
 * If the restore itself throws, that failure is only logged: the caller must still see the
 * ORIGINAL refusal it asked about, not a failure to recover from it — the same swallow-and-log
 * shape `internal/DecisionRegistry.ts` uses for a hook detach that fails during cleanup.
 */
const restoreAfterRefusal = (label: string, reinstallSurvivors: () => void): void => {
  try {
    reinstallSurvivors();
  } catch (error) {
    Effect.runFork(
      Effect.logError(`Could not restore ${label} after a refused registration`, error),
    );
  }
};

/**
 * Observes the request stages deciders never see: headers sent, response started, redirects,
 * completion, and errors. One native listener per stage covers the union of the installed
 * filters; each observer owns its registration and a bounded queue.
 */
export const observe = (
  native: Session,
  filter: Filter,
): Stream.Stream<WebRequestEvent, SewedError, MainContext> =>
  listen<WebRequestEvent>("Request", (offer) =>
    Effect.try({
      try: () => {
        const settings = decodeFilter(filter);
        const patterns = settings.urls.map(compilePattern);
        const types = settings.types === undefined ? undefined : new Set<string>(settings.types);
        const tap: Tap = {
          matches: (url, type) =>
            (types === undefined || types.has(type)) && patterns.some((allows) => allows(url)),
          urls: settings.urls,
          types: settings.types,
          offer,
        };
        const wiring = wiringOf(native);
        wiring.taps.add(tap);
        try {
          reinstallTaps(wiring);
        } catch (error) {
          // Both halves or neither, exactly as `intercept`'s own acquire path below: a tap
          // registered without its native listener is a tap nothing ever offers an event to, and
          // leaving it in `wiring.taps` would also poison every later `reinstallTaps` call with a
          // filter Electron already refused once.
          wiring.taps.delete(tap);
          restoreAfterRefusal("the request taps", () => reinstallTaps(wiring));
          // A refused *registration* is Electron rejecting the filter, not this module rejecting
          // it — `Native`, the same code `intercept` surfaces for the same event, thrown directly
          // so the outer catch's `Protocol` default below (for `decodeFilter`/`compilePattern`
          // rejecting the filter before it ever reaches Electron) does not also claim this one.
          throw new SewedError({
            code: "Native",
            message: "Could not register the native listener for a request observer",
            cause: error,
          });
        }
        return () => {
          wiring.taps.delete(tap);
          try {
            reinstallTaps(wiring);
          } catch (error) {
            // Every url pattern and type in the narrowed filter was validated by an earlier
            // successful registration, and narrowing cannot reintroduce either refusal cause: a
            // literal "other" never reaches Electron, and removing a tap drops patterns rather
            // than inventing one. (The narrowed filter object itself need not have been sent
            // verbatim before — removing the one tap that named "other" turns an unrestricted
            // filter into a typed one — which is why the claim is about its parts.) So this cannot
            // hit the refusal the acquire path above guards against; this is defensive. A release
            // finalizer must never throw (it runs inside `Effect.sync`, which does not catch), so
            // the failure is only logged, the same swallow-and-log shape
            // `internal/DecisionRegistry.ts` uses for a hook detach failure.
            Effect.runFork(
              Effect.logError(
                "Could not reinstall the request taps after removing an observer",
                error,
              ),
            );
          }
        };
      },
      catch: (cause) =>
        cause instanceof SewedError ? cause : protocolError("Invalid request filter", cause),
    }),
  );

/**
 * Recomputes all three native listeners from the installs a session currently holds, and is called
 * on every install and every removal: the union each listener's filter covers changes with both, so
 * a `Registry.hook`'s zero-to-one and one-to-zero edges would answer only two of the four moments
 * this has to. A stage with no install left is set to `null`, which is how Electron is told to stop
 * routing that stage through main at all.
 *
 * Every callback answers exactly once through `internal/NativeAnswer.ts`, whose closed form here is
 * `{ cancel: true }`: a resolution that cannot settle must not leave a request hanging, and a
 * request nobody could decide is one nobody established was safe to make.
 */
const reinstall = (wiring: Wiring, registry: Resolver<"requests"> | undefined) => {
  wiring.registry = registry;
  const { webRequest } = wiring.native;
  const decided = stageFilter(wiring, "request");
  const requests =
    wiring.gates.size === 0
      ? decided
      : unionFilter([
          ...[...wiring.installs].filter((install) => install.stage === "request"),
          gateFilter,
        ]);
  if (requests === undefined) {
    webRequest.onBeforeRequest(null);
  } else {
    webRequest.onBeforeRequest(requests, (details, callback) => {
      if (details.resourceType === "mainFrame") {
        for (const refuses of wiring.gates) {
          if (refuses({ url: details.url, webContentsId: details.webContentsId })) {
            callback({ cancel: true });
            return;
          }
        }
      }
      // Only a gate brought this request here: nobody installed a decider to ask.
      if (registry === undefined || decided === undefined) {
        callback({});
        return;
      }
      const base = requestOf(details);
      const read = new Map<string, Promise<Uint8Array>>();
      const carried: Upload = {
        parts: details.uploadData ?? [],
        blob: (id) => {
          const existing = read.get(id);
          if (existing !== undefined) {
            return existing;
          }
          const reading = wiring.native.getBlobData(id).then((buffer) => new Uint8Array(buffer));
          read.set(id, reading);
          return reading;
        },
      };
      // `readBody` is attached here, once, under the fixed default — every decider on this request
      // sees it, whether or not its own install named a `body` filter option. `intercept`'s own
      // wrapper below replaces it with one bound to the install's own option, only for the installs
      // that named one; the WeakMap is keyed by this exact object, which is also what every entry's
      // `.decide` receives, so `uploadFor` finds the same `carried` from either readBody.
      const event: RequestEvent = { ...base, readBody: readBodyFor(carried, undefined) };
      uploads.set(event, carried);
      nativeAnswerRun({
        label: DecidablesSession.Request.key,
        resolution: registry.resolveAsync(DecidablesSession.Request, event),
        reply: (answer) =>
          callback(
            answer.kind === "block"
              ? { cancel: true }
              : answer.kind === "redirect"
                ? { redirectURL: answer.url }
                : {},
          ),
        failed: () => callback({ cancel: true }),
      });
    });
  }
  const sending = stageFilter(wiring, "requestHeaders");
  if (sending === undefined || registry === undefined) {
    webRequest.onBeforeSendHeaders(null);
  } else {
    webRequest.onBeforeSendHeaders(sending, (details, callback) => {
      const event: RequestHeaders = {
        ...requestOf(details),
        headers: { ...details.requestHeaders },
      };
      nativeAnswerRun({
        label: DecidablesSession.RequestHeaders.key,
        resolution: registry.resolveChain(DecidablesSession.RequestHeaders, event),
        // `stop` holds `"block"` alone, so a stopped chain is a cancelled request. The identity
        // check is what lets a chain nobody changed answer Electron's own "no change" form instead
        // of handing the headers straight back: `resolveChain` returns the exact object it was
        // given when every decider passed.
        reply: (outcome) =>
          callback(
            outcome.kind === "stopped"
              ? { cancel: true }
              : outcome.event === event
                ? {}
                : { requestHeaders: { ...outcome.event.headers } },
          ),
        failed: () => callback({ cancel: true }),
      });
    });
  }
  const receiving = stageFilter(wiring, "responseHeaders");
  if (receiving === undefined || registry === undefined) {
    webRequest.onHeadersReceived(null);
  } else {
    webRequest.onHeadersReceived(receiving, (details, callback) => {
      const event: Response = {
        ...requestOf(details),
        statusLine: details.statusLine,
        statusCode: details.statusCode,
        headers: { ...(details.responseHeaders ?? {}) },
      };
      nativeAnswerRun({
        label: DecidablesSession.ResponseHeaders.key,
        resolution: registry.resolveChain(DecidablesSession.ResponseHeaders, event),
        reply: (outcome) => {
          if (outcome.kind === "stopped") {
            return callback({ cancel: true });
          }
          if (outcome.event === event) {
            return callback({});
          }
          callback({
            responseHeaders: Object.fromEntries(
              Object.entries(outcome.event.headers).map(([name, values]) => [name, [...values]]),
            ),
            statusLine: outcome.event.statusLine,
          });
        },
        failed: () => callback({ cancel: true }),
      });
    });
  }
};

/** Holds `refuses` over `native`'s top-level document requests until the returned function runs. */
export const gate = (native: Session, refuses: Gate): (() => void) => {
  const wiring = wiringOf(native);
  wiring.gates.add(refuses);
  reinstall(wiring, wiring.registry);
  return () => {
    wiring.gates.delete(refuses);
    reinstall(wiring, wiring.registry);
  };
};

/**
 * Installs one decider on one request stage, for the requests one filter selects, for the caller's
 * scope. This is the whole of `session.intercept`; see `internal/Session.ts` for the handle method
 * that binds the session and its `"requests"` registry into it.
 *
 * The filter is a parameter rather than a registry concept because it is a cost, not a key: a
 * listener over every URL routes every request in the session through main, and making the caller
 * name the scope at the call site is what keeps that visible — as the `Rules<R>` bundle this
 * replaces did. Which decidables are stages, what a filter selects, and the wrapper that makes a
 * decider answer {@link Decision.Pass} for a request its own filter does not select all live in
 * `internal/RequestStages.ts`, which has no Electron in it, so `@sewed/core/testing`'s owner stand-in
 * applies a feature's filter with this same code. The union filter above is only Electron's half of
 * the same question.
 *
 * Body assembly is the half that cannot move: it reads Electron's `uploadData` off this listener's
 * own details. It is per install and lives in the wrapper's `answer` step, so only a decider whose
 * filter asked for a body pays for one, the blob cache the listener put beside the event means a
 * blob is read once per request however many installs ask, and a body that cannot be read fails
 * *that* decider — which, on a stage declaring `failure: { kind: "block" }`, blocks the request
 * exactly as the hand-rolled listener this replaces did.
 *
 * The request stage's event also carries `readBody`, assembled lazily so an install over
 * `<all_urls>` pays for a body only on the request whose decider actually calls it. `reinstall`
 * attaches one under the fixed default to every request; an install that named its own `body`
 * option replaces it here with one bound to that option instead, so `readBody()` called with no
 * arguments answers what *this* install asked for.
 */
export const intercept = <Event, Answer, R>(
  native: Session,
  registry: Registry<"requests">,
  decidable: Decidable<Event, Answer, "async", Composition, "requests">,
  filter: Filter,
  decider: Decider<NoInfer<Event>, NoInfer<Answer>, R>,
): Effect.Effect<void, SewedError, MainContext | Scope.Scope | R> =>
  Effect.gen(function* () {
    // Native callbacks run their Effects with the services this program was given.
    const surrounding = yield* Effect.context<never>();
    yield* MainContext;
    const { ops, selects, urls, types, body: wanted } = yield* door(decidable, filter);
    const answer = answerOf(decider);
    const filtered = requestStagesFiltered<Event, Answer, R>(
      ops,
      selects,
      // `ops.stage !== "request"` covers the two header stages, where `RequestStages.door` already
      // refused a `body` filter option, so `wanted` is always `undefined` there — `answer` unchanged
      // is right for them either way. `wanted === undefined` on the request stage is the common
      // case: `event` already carries `readBody` under the fixed default, attached once in
      // `reinstall`, so `answer` unchanged is right there too. Only an install that named its own
      // `body` option needs anything done here at all.
      ops.stage !== "request" || wanted === undefined
        ? answer
        : (event) => {
            const carried = uploadFor(event);
            // Replaces the fixed-default `readBody` `reinstall` attached with one bound to this
            // install's own `body` option, so a decider that calls `readBody()` with no arguments
            // gets what its own install asked for rather than the global fallback.
            const withOwnDefault = { ...event, readBody: readBodyFor(carried, wanted) };
            // `Effect.promise` turns a rejection into a defect, which is what the registry's own
            // `consult` treats as a failed decider — so an unreadable body contributes this stage's
            // declared `failure` rather than silently handing a decider a body it never got. This is
            // the install-time `body` option's own eager path, unchanged; `readBody` is the lazy one,
            // with its own typed `Limit`/`Native` failures instead of a defect.
            return Effect.flatMap(
              Effect.promise(() => assembleBody(carried.parts, wanted, carried.blob)),
              (assembled) => answer({ ...withOwnDefault, body: assembled }),
            );
          },
    );
    const context = yield* Effect.context<R>();
    const wiring = wiringOf(native);
    const install: Install = { stage: ops.stage, urls, types };
    yield* Effect.acquireRelease(
      Effect.try({
        try: () => {
          const remove = registry.installOne(decidable, filtered, context);
          wiring.installs.add(install);
          try {
            reinstall(wiring, registry);
          } catch (error) {
            // Both halves or neither: a decider registered without its stage's native listener is
            // a decider nothing consults, which is the failure the whole wave exists to end. But
            // rolling this install back is not enough on its own: `reinstall` above may already
            // have handed Electron a refused filter, and {@link restoreAfterRefusal}'s doc comment
            // is why the surviving installs' native listener is re-registered here regardless.
            wiring.installs.delete(install);
            remove();
            restoreAfterRefusal(`the "${ops.stage}" stage's request listeners`, () =>
              reinstall(wiring, registry),
            );
            throw error;
          }
          return () => {
            remove();
            wiring.installs.delete(install);
            try {
              reinstall(wiring, registry);
            } catch (error) {
              // Every url pattern and type in the narrowed filter was validated by an earlier
              // successful registration, and narrowing cannot reintroduce either refusal cause: a
              // literal "other" never reaches Electron, and removing an install drops patterns
              // rather than inventing one. (The narrowed filter object itself need not have been
              // sent verbatim before — removing the one install that named "other" turns an
              // unrestricted filter into a typed one — which is why the claim is about its parts.)
              // So this cannot hit the refusal the acquire path above guards against; this is
              // defensive. A release finalizer must never throw (it runs inside `Effect.sync`,
              // which does not catch), so the failure is only logged, the same swallow-and-log
              // shape `internal/DecisionRegistry.ts` uses for a hook detach failure.
              Effect.runForkWith(surrounding)(
                Effect.logError(
                  `Could not reinstall the "${ops.stage}" stage's request listeners after removing a decider`,
                  error,
                ),
              );
            }
          };
        },
        catch: (cause) =>
          cause instanceof SewedError
            ? cause
            : new SewedError({
                code: "Native",
                message: `Could not install a request decider for ${decidable.key}`,
                cause,
              }),
      }),
      (remove) => Effect.sync(() => remove()),
    );
  });
