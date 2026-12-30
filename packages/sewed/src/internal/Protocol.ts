import path from "node:path";
import { Context, Effect, Exit, Fiber, Schema, Scope } from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";
import type { Handle as SessionHandle } from "./Session.ts";
import { resolve as sessionResolve } from "./Session.ts";
import { MainContext } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import { Privileges as ProtocolPrivileges, Route } from "../Protocol.ts";
import type {
  Scheme as ProtocolScheme,
  SchemeDefinition as ProtocolSchemeDefinition,
  Handler as ProtocolHandler,
  WebHandler as ProtocolWebHandler,
} from "../Protocol.ts";
import { definition as schemeDefinition } from "./ProtocolStore.ts";
import { nativeError } from "./NativeOperation.ts";

export { Privileges, scheme } from "../Protocol.ts";
export type {
  Handler,
  Request,
  Response,
  Scheme,
  SchemeDefinition,
  WebHandler,
} from "../Protocol.ts";

// This module carries `serve`/`handle`/`serveWeb`/`handleWeb` — everything that only ever needs
// a session someone already resolved — and touches no Electron value import at module scope, so a
// test can import it directly under plain Node. `declare`'s own registration (`app.isReady()`,
// `protocol.registerSchemesAsPrivileged`) lives in `ProtocolSchemes.ts`, which imports back from
// here (`validateScheme`, `protocolError`) rather than the reverse, so nothing here ever pulls
// Electron in; `ProtocolMain.ts` is the one place that combines both for `@sewed/core/main`'s own barrel.
const schemePattern = /^[a-z][a-z0-9+.-]*$/;
const reservedSchemes = new Set([
  "about",
  "blob",
  "chrome",
  "chrome-extension",
  "chrome-search",
  "data",
  "devtools",
  "edge",
  "file",
  "ftp",
  "http",
  "https",
  "javascript",
  "mailto",
  "resource",
  "view-source",
  "ws",
  "wss",
]);
const privilegeKeys = new Set([
  "standard",
  "secure",
  "supportFetchAPI",
  "corsEnabled",
  "stream",
  "serviceWorkers",
  "codeCache",
]);

export const protocolError = (message: string, cause?: unknown) =>
  new SewedError({ code: "Protocol", message, ...(cause === undefined ? null : { cause }) });

/** Validates a scheme's own declared shape; `ProtocolSchemes.ts`'s `registerSchemes` shares it. */
export const validateScheme = (value: ProtocolScheme): ProtocolSchemeDefinition => {
  const details = schemeDefinition(value);
  if (details === undefined) {
    throw protocolError("Unknown protocol scheme definition");
  }
  if (!schemePattern.test(details.name) || details.name !== details.name.toLowerCase()) {
    throw protocolError(`Invalid protocol scheme name: ${details.name}`);
  }
  if (reservedSchemes.has(details.name)) {
    throw protocolError(`Reserved protocol scheme name: ${details.name}`);
  }
  for (const key of Object.keys(details.privileges)) {
    if (!privilegeKeys.has(key)) {
      throw protocolError(`Unsupported protocol privilege: ${key}`);
    }
  }
  if (details.privileges.codeCache === true && details.privileges.standard !== true) {
    throw protocolError("The codeCache privilege requires standard");
  }
  const privileges = ProtocolPrivileges.make(details.privileges);
  return { name: details.name, privileges };
};

const internalServerError = () =>
  new globalThis.Response("Internal Server Error", {
    status: 500,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });

interface ActiveRequest {
  readonly close: (reason?: unknown) => Promise<void>;
}

const maximumActiveRequests = 128;

const internalServiceUnavailable = () =>
  new globalThis.Response("Service Unavailable", {
    status: 503,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });

const closeScope = (scope: Scope.Closeable): Promise<void> =>
  Effect.runPromise(Scope.close(scope, Exit.void));

const serve = <E, R>(
  request: globalThis.Request,
  registrationContext: Context.Context<R | MainContext>,
  handler: ProtocolHandler<E, R>,
  active: Set<ActiveRequest>,
  reportCleanupFailure: (cause: unknown) => void,
): Promise<globalThis.Response> => {
  const requestScope = Scope.makeUnsafe("parallel");
  const requestValue = HttpServerRequest.fromWeb(request);
  const requestContext = Context.add(
    Context.add(registrationContext, Scope.Scope, requestScope),
    HttpServerRequest.HttpServerRequest,
    requestValue,
  );
  let fiber: Fiber.Fiber<HttpServerResponse.HttpServerResponse, E> | undefined;
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let readerCancellation: Promise<void> | undefined;
  let closing: Promise<void> | undefined;
  let resolveResponse: ((response: globalThis.Response) => void) | undefined;
  let removeAbortListener: (() => void) | undefined;
  const response = new Promise<globalThis.Response>((resolve) => {
    resolveResponse = resolve;
  });
  const resolveResponseOnce = (value: globalThis.Response) => {
    resolveResponse?.(value);
    resolveResponse = undefined;
  };
  const cancelReader = (reason?: unknown): Promise<void> => {
    if (reader === undefined) {
      return Promise.resolve();
    }
    if (readerCancellation === undefined) {
      readerCancellation = Promise.resolve().then(() => reader?.cancel(reason));
    }
    return readerCancellation;
  };
  const close = (reason?: unknown): Promise<void> => {
    if (closing !== undefined) {
      return closing;
    }
    closing = (async () => {
      removeAbortListener?.();
      removeAbortListener = undefined;
      const currentFiber = fiber;
      const interrupt =
        currentFiber === undefined
          ? Promise.resolve()
          : Promise.resolve().then(() =>
              Effect.runPromise(Fiber.interrupt(currentFiber).pipe(Effect.asVoid)),
            );
      const failures: Array<unknown> = [];
      try {
        const interruption = await Promise.allSettled([cancelReader(reason), interrupt]);
        for (const result of interruption) {
          if (result.status === "rejected") {
            failures.push(result.reason);
          }
        }
        const scopeClose = await Promise.allSettled([closeScope(requestScope)]);
        for (const result of scopeClose) {
          if (result.status === "rejected") {
            failures.push(result.reason);
          }
        }
      } finally {
        active.delete(resource);
        if (resolveResponse) {
          resolveResponseOnce(internalServerError());
        }
      }
      if (failures.length > 0) {
        throw nativeError("Could not clean up protocol request", failures);
      }
    })();
    return closing;
  };
  const resource: ActiveRequest = { close };
  active.add(resource);
  const observeClose = async (reason?: unknown): Promise<void> => {
    try {
      await close(reason);
    } catch (error) {
      reportCleanupFailure(error);
    }
  };
  const cancelUnacceptedBody = async (body: ReadableStream<Uint8Array>): Promise<void> => {
    const result = await Promise.allSettled([Promise.resolve().then(() => body.cancel())]);
    for (const value of result) {
      if (value.status === "rejected") {
        reportCleanupFailure(value.reason);
      }
    }
  };

  const finish = async (value: HttpServerResponse.HttpServerResponse) => {
    try {
      const nativeResponse = HttpServerResponse.toWeb(value, { context: requestContext });
      if (nativeResponse.body === null) {
        resolveResponseOnce(nativeResponse);
        await observeClose();
        return;
      }
      if (closing !== undefined) {
        await cancelUnacceptedBody(nativeResponse.body);
        await observeClose();
        return;
      }
      const currentReader = nativeResponse.body.getReader();
      reader = currentReader;
      if (closing !== undefined) {
        await observeClose();
        return;
      }
      const wrapped = new globalThis.ReadableStream<Uint8Array>({
        async pull(controller) {
          try {
            const next = await currentReader.read();
            if (next.done) {
              controller.close();
              await observeClose();
            } else {
              controller.enqueue(next.value);
            }
          } catch (error) {
            controller.error(new Error("Protocol response body failed"));
            await observeClose(error);
          }
        },
        async cancel(reason) {
          await observeClose(reason);
        },
      });
      if (closing !== undefined) {
        await observeClose();
        return;
      }
      resolveResponseOnce(
        new globalThis.Response(wrapped, {
          status: nativeResponse.status,
          statusText: nativeResponse.statusText,
          headers: nativeResponse.headers,
        }),
      );
    } catch (error) {
      reportCleanupFailure(nativeError("Could not convert protocol response", error));
      await observeClose();
    }
  };

  const abort = () => {
    void observeClose();
  };
  request.signal.addEventListener("abort", abort, { once: true });
  removeAbortListener = () => request.signal.removeEventListener("abort", abort);
  if (request.signal.aborted) {
    void observeClose();
    return response;
  }
  try {
    fiber = Effect.runForkWith(requestContext)(
      handler(requestValue).pipe(Scope.provide(requestScope)),
    );
    void Effect.runPromiseExit(Fiber.join(fiber)).then((exit) => {
      if (exit._tag === "Success") {
        void finish(exit.value);
      } else {
        void observeClose();
      }
    });
  } catch {
    void observeClose();
  }
  return response;
};

// A Web handler may pass the signal upstream to fetch. Keep it alive until the page
// finishes reading. Only cancellation, failure or teardown should abort the request.
const serveWeb = (
  request: globalThis.Request,
  handler: ProtocolWebHandler,
  active: Set<ActiveRequest>,
): Promise<globalThis.Response> => {
  const controller = new AbortController();
  let body: "Pending" | ReadableStreamDefaultReader<Uint8Array> | "Settled" = "Pending";
  const onNativeAbort = () => close(request.signal.reason);
  const settle = () => {
    if (body === "Settled") {
      return;
    }
    body = "Settled";
    request.signal.removeEventListener("abort", onNativeAbort);
    active.delete(resource);
  };
  const close = (reason?: unknown) => {
    if (body === "Settled") {
      return;
    }
    const reader = body;
    settle();
    controller.abort(reason);
    // Aborting an upstream fetch may already have errored its reader.
    if (reader !== "Pending") {
      void reader.cancel(reason).catch(() => {});
    }
  };
  const resource: ActiveRequest = { close: (reason) => Promise.resolve(close(reason)) };
  active.add(resource);
  if (request.signal.aborted) {
    close(request.signal.reason);
    return Promise.resolve(internalServerError());
  }
  request.signal.addEventListener("abort", onNativeAbort, { once: true });
  const scopedRequest = new globalThis.Request(request, { signal: controller.signal });

  return (async () => {
    try {
      const result = await handler(scopedRequest);
      if (controller.signal.aborted) {
        await result.body?.cancel(controller.signal.reason).catch(() => {});
        return new globalThis.Response(null, {
          status: result.status,
          statusText: result.statusText,
          headers: result.headers,
        });
      }
      if (result.body === null) {
        settle();
        return result;
      }
      const reader = result.body.getReader();
      body = reader;
      const wrapped = new globalThis.ReadableStream<Uint8Array>({
        async pull(sink) {
          try {
            const next = await reader.read();
            if (controller.signal.aborted) {
              sink.error(controller.signal.reason);
              return;
            }
            if (next.done) {
              sink.close();
              settle();
            } else {
              sink.enqueue(next.value);
            }
          } catch {
            sink.error(new Error("Protocol response body failed"));
            settle();
          }
        },
        cancel(reason) {
          close(reason);
        },
      });
      return new globalThis.Response(wrapped, {
        status: result.status,
        statusText: result.statusText,
        headers: result.headers,
      });
    } catch {
      close();
      return internalServerError();
    }
  })();
};

type Handler<E, R> =
  | { readonly kind: "Web"; readonly run: ProtocolWebHandler }
  | { readonly kind: "Effect"; readonly run: ProtocolHandler<E, R> };

const register = <E, R>(
  session: SessionHandle,
  value: ProtocolScheme,
  handler: Handler<E, R>,
): Effect.Effect<void, SewedError, MainContext | R | Scope.Scope> =>
  Effect.gen(function* () {
    yield* MainContext;
    const details = yield* Effect.try({
      try: () => validateScheme(value),
      catch: (cause) =>
        cause instanceof SewedError
          ? cause
          : protocolError("Could not validate protocol scheme", cause),
    });
    const nativeSession = yield* Effect.try({
      try: () => sessionResolve(session),
      catch: (cause) => nativeError("Could not resolve protocol session", cause),
    });
    const context = yield* Effect.context<R | MainContext>();
    let active: Set<ActiveRequest> | "Closed" = new Set();
    let firstCleanupFailure: SewedError | undefined;
    let cleanupFailureCount = 0;
    const reportCleanupFailure = (cause: unknown) => {
      cleanupFailureCount++;
      firstCleanupFailure ??=
        cause instanceof SewedError
          ? cause
          : nativeError("Could not clean up protocol request", cause);
    };
    const nativeHandler = (request: globalThis.Request) => {
      if (active === "Closed") {
        return Promise.resolve(internalServerError());
      }
      if (active.size >= maximumActiveRequests) {
        return Promise.resolve(internalServiceUnavailable());
      }
      return handler.kind === "Web"
        ? serveWeb(request, handler.run, active)
        : serve(request, context, handler.run, active, reportCleanupFailure);
    };
    yield* Effect.acquireRelease(
      Effect.try({
        try: () => {
          nativeSession.protocol.handle(details.name, nativeHandler);
        },
        catch: (cause) => nativeError("Could not install protocol handler", cause),
      }),
      () =>
        Effect.promise(async () => {
          if (active === "Closed") {
            return;
          }
          const pending = active;
          active = "Closed";
          let unhandleError: unknown;
          try {
            nativeSession.protocol.unhandle(details.name);
          } catch (error) {
            unhandleError = error;
          }
          const requests = await Promise.allSettled([...pending].map((request) => request.close()));
          for (const result of requests) {
            if (result.status === "rejected") {
              reportCleanupFailure(result.reason);
            }
          }
          if (unhandleError !== undefined || cleanupFailureCount > 0) {
            throw nativeError(
              "Could not clean up protocol registration",
              handler.kind === "Web"
                ? { unhandleError, failureCount: cleanupFailureCount }
                : { unhandleError, firstCleanupFailure, cleanupFailureCount },
            );
          }
        }),
    );
  });

export const handleWeb = (
  session: SessionHandle,
  value: ProtocolScheme,
  handler: ProtocolWebHandler,
): Effect.Effect<void, SewedError, MainContext | Scope.Scope> =>
  register<never, never>(session, value, { kind: "Web", run: handler });

export const handle = <E, R>(
  session: SessionHandle,
  value: ProtocolScheme,
  handler: ProtocolHandler<E, R>,
): Effect.Effect<void, SewedError, MainContext | R | Scope.Scope> =>
  register(session, value, { kind: "Effect", run: handler });

const decodeRoutes = Schema.decodeUnknownSync(Schema.NonEmptyArray(Route));

/**
 * Serves a scheme from directories on disk with no handler: Chromium streams the files itself,
 * so no request waits on the main process. A route with a `host` wins over one without, then the
 * longest `path` prefix; a path outside its route's `root`, a missing file, and any method but
 * `GET` and `HEAD` fail as a missing file. Scoped: closing the scope stops serving. A scheme has
 * a handler or routes, not both. Electron marks this experimental.
 */
export const serveFiles = (
  session: SessionHandle,
  value: ProtocolScheme,
  routes: ReadonlyArray<Route>,
): Effect.Effect<void, SewedError, MainContext | Scope.Scope> =>
  Effect.gen(function* () {
    yield* MainContext;
    const settings = yield* Effect.try({
      try: () => {
        const details = validateScheme(value);
        const decodedRoutes = decodeRoutes(routes);
        for (const route of decodedRoutes) {
          if (!path.isAbsolute(route.root)) {
            throw protocolError("A route's root must be absolute");
          }
        }
        return { name: details.name, routes: decodedRoutes };
      },
      catch: (cause) =>
        cause instanceof SewedError ? cause : protocolError("Invalid protocol routes", cause),
    });
    const nativeSession = yield* Effect.try({
      try: () => sessionResolve(session),
      catch: (cause) => nativeError("Could not resolve protocol session", cause),
    });
    yield* Effect.acquireRelease(
      Effect.try({
        try: () => {
          nativeSession.protocol.registerSource(settings.name, {
            routes: settings.routes.map(({ host, path: prefix, root, index, headers }) => ({
              ...(host === undefined && prefix === undefined
                ? null
                : {
                    match: {
                      ...(host === undefined ? null : { host }),
                      ...(prefix === undefined ? null : { path: prefix }),
                    },
                  }),
              source: {
                type: "directory",
                root: path.resolve(root),
                ...(index === undefined ? null : { index }),
                ...(headers === undefined ? null : { headers: { ...headers } }),
              },
            })),
          });
        },
        catch: (cause) => nativeError("Could not register protocol routes", cause),
      }),
      () =>
        Effect.sync(() => {
          try {
            nativeSession.protocol.unhandle(settings.name);
          } catch {
            // The session is already gone, and its registration with it.
          }
        }),
    );
  });
