import { Effect, Schema, Stream, SubscriptionRef } from "effect";
import type { Scope, Layer } from "effect";
import { fromHandlers } from "../Capability.ts";
import type { UpdaterHandle } from "../DesktopHost.ts";
import { MainContext } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import { Feed, capability } from "../Updater.ts";
import type { State, Options } from "../Updater.ts";

export const DEFAULT_INITIAL_CHECK_DELAY_MS = 15_000;
export const DEFAULT_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

export type UpdaterBackendEvent =
  | { readonly kind: "checking" }
  | {
      readonly kind: "available";
      readonly version?: string;
      readonly releaseNotes?: string;
    }
  | { readonly kind: "up-to-date" }
  | { readonly kind: "downloading"; readonly percent?: number }
  | {
      readonly kind: "downloaded";
      readonly version?: string;
      readonly releaseNotes?: string;
    }
  | { readonly kind: "cancelled" }
  | { readonly kind: "installing" }
  | { readonly kind: "error"; readonly message: string };

export interface UpdaterBackend {
  readonly currentVersion: string;
  readonly supported: boolean;
  readonly unsupportedReason?: string;
  readonly check: (
    emit: (event: UpdaterBackendEvent) => void,
  ) => Promise<{ readonly startedDownload?: boolean; readonly available?: boolean } | void>;
  readonly download: (emit: (event: UpdaterBackendEvent) => void) => Promise<void>;
  readonly install: () => Promise<boolean> | boolean;
  readonly subscribe?: (emit: (event: UpdaterBackendEvent) => void) => () => void;
  readonly dispose?: () => void;
}

const decodeFeed = Schema.decodeUnknownSync(Feed);

const clampPercent = (value: number | undefined): number | undefined => {
  if (value === undefined || !Number.isFinite(value)) {
    return undefined;
  }
  return Math.max(0, Math.min(100, Math.round(value)));
};

const normalizeText = (value: string | undefined, maxLength: number): string | undefined => {
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLength) : undefined;
};

export const formatUpdaterError = (cause: unknown): string => {
  const raw =
    cause instanceof Error
      ? cause.message
      : typeof cause === "string"
        ? cause
        : "Unexpected update error";
  return (
    raw
      .replaceAll(/\bBearer\s+\S+/gi, "Bearer [redacted]")
      .replaceAll(/([?&#](?:token|access_token|auth|sig|signature)=)[^\s&]+/gi, "$1[redacted]")
      .trim()
      .slice(0, 400) || "Unexpected update error"
  );
};

const statesEqual = (a: State, b: State): boolean =>
  a.status === b.status &&
  a.currentVersion === b.currentVersion &&
  a.availableVersion === b.availableVersion &&
  a.releaseNotes === b.releaseNotes &&
  a.percent === b.percent &&
  a.checkedAt === b.checkedAt &&
  a.error === b.error &&
  a.reason === b.reason;

const unrefTimer = (timer: ReturnType<typeof setTimeout>): void => {
  if (typeof timer === "object" && timer !== null && "unref" in timer) {
    const fn = (timer as { unref?: () => void }).unref;
    if (typeof fn === "function") {
      fn.call(timer);
    }
  }
};

export const validateUpdaterFeed = (feed: Feed | undefined): Effect.Effect<Feed, SewedError> =>
  feed === undefined
    ? Effect.succeed({ provider: "host" } satisfies Feed)
    : Effect.try({
        try: () => decodeFeed(feed),
        catch: (cause) =>
          new SewedError({
            code: "Protocol",
            message: "Invalid updater feed configuration",
            cause,
          }),
      });

/**
 * Shared state machine, concurrency guard, and background scheduler backing `Updater.make`
 * across Electron, Electrobun, and `Testing.desktop()`.
 */
export const makeUpdaterHandle = (
  backend: UpdaterBackend,
  options: Options = {},
): Effect.Effect<UpdaterHandle, SewedError, MainContext | Scope.Scope> =>
  Effect.gen(function* () {
    yield* MainContext;
    const surrounding = yield* Effect.context<never>();
    const currentVersion = options.currentVersion ?? backend.currentVersion;
    const autoDownload = options.autoDownload ?? true;

    if (options.enabled === false || !backend.supported) {
      const reason =
        options.enabled === false
          ? (options.disabledReason ?? "Auto-updates are disabled")
          : backend.unsupportedReason;
      const unsupported: State = {
        status: "unsupported",
        currentVersion,
        ...(reason === undefined ? null : { reason }),
      };
      const ref = yield* SubscriptionRef.make(unsupported);
      return {
        state: Stream.unwrap(Effect.as(MainContext, SubscriptionRef.changes(ref))),
        current: Effect.andThen(MainContext, SubscriptionRef.get(ref)),
        check: Effect.andThen(MainContext, SubscriptionRef.get(ref)),
        download: Effect.andThen(MainContext, SubscriptionRef.get(ref)),
        install: Effect.andThen(MainContext, Effect.succeed(false)),
      };
    }

    const ref = yield* SubscriptionRef.make<State>({ status: "idle", currentVersion });
    let disposed = false;
    let activeCheck: Promise<State> | undefined;
    let activeDownload: Promise<State> | undefined;
    let installing = false;

    const getState = (): State => Effect.runSyncWith(surrounding)(SubscriptionRef.get(ref));

    const transition = (next: State): void => {
      if (disposed) {
        return;
      }
      const prev = getState();
      if (statesEqual(prev, next)) {
        return;
      }
      Effect.runSyncWith(surrounding)(SubscriptionRef.set(ref, next));
    };

    const emit = (event: UpdaterBackendEvent): void => {
      if (disposed) {
        return;
      }
      const prev = getState();
      const now = Date.now();
      switch (event.kind) {
        case "checking": {
          if (prev.status === "downloaded" || prev.status === "downloading") {
            return;
          }
          transition({
            status: "checking",
            currentVersion,
            ...(prev.checkedAt === undefined ? null : { checkedAt: prev.checkedAt }),
          });
          return;
        }
        case "available": {
          if (prev.status === "downloaded") {
            return;
          }
          const availableVersion = normalizeText(event.version, 64);
          const releaseNotes = normalizeText(event.releaseNotes, 4000);
          transition({
            status: "available",
            currentVersion,
            ...(availableVersion === undefined ? null : { availableVersion }),
            ...(releaseNotes === undefined ? null : { releaseNotes }),
            checkedAt: now,
          });
          return;
        }
        case "up-to-date": {
          if (prev.status === "downloaded" || prev.status === "downloading") {
            return;
          }
          transition({ status: "up-to-date", currentVersion, checkedAt: now });
          return;
        }
        case "downloading": {
          if (prev.status === "downloaded") {
            return;
          }
          const percent = clampPercent(event.percent) ?? prev.percent ?? 0;
          transition({
            status: "downloading",
            currentVersion,
            ...(prev.availableVersion === undefined
              ? null
              : { availableVersion: prev.availableVersion }),
            ...(prev.releaseNotes === undefined ? null : { releaseNotes: prev.releaseNotes }),
            percent,
            ...(prev.checkedAt === undefined ? null : { checkedAt: prev.checkedAt }),
          });
          return;
        }
        case "downloaded": {
          const availableVersion = normalizeText(event.version, 64) ?? prev.availableVersion;
          const releaseNotes = normalizeText(event.releaseNotes, 4000) ?? prev.releaseNotes;
          transition({
            status: "downloaded",
            currentVersion,
            ...(availableVersion === undefined ? null : { availableVersion }),
            ...(releaseNotes === undefined ? null : { releaseNotes }),
            percent: 100,
            checkedAt: prev.checkedAt ?? now,
          });
          return;
        }
        case "cancelled": {
          transition({ status: "idle", currentVersion, checkedAt: now });
          return;
        }
        case "installing": {
          transition({
            status: "installing",
            currentVersion,
            ...(prev.availableVersion === undefined
              ? null
              : { availableVersion: prev.availableVersion }),
            ...(prev.releaseNotes === undefined ? null : { releaseNotes: prev.releaseNotes }),
            percent: 100,
            ...(prev.checkedAt === undefined ? null : { checkedAt: prev.checkedAt }),
          });
          return;
        }
        case "error": {
          installing = false;
          transition({
            status: "error",
            currentVersion,
            checkedAt: now,
            error: formatUpdaterError(event.message),
          });
          return;
        }
      }
    };

    const runDownload = (): Promise<State> => {
      if (disposed) {
        return Promise.resolve(getState());
      }
      if (activeDownload !== undefined) {
        return activeDownload;
      }
      const state = getState();
      if (state.status !== "available") {
        return Promise.resolve(state);
      }

      emit({ kind: "downloading", percent: state.percent ?? 0 });
      const run = Promise.resolve()
        .then(() => backend.download(emit))
        .catch((error: unknown) => {
          emit({ kind: "error", message: formatUpdaterError(error) });
        })
        .finally(() => {
          if (activeDownload === run) {
            activeDownload = undefined;
          }
        })
        .then(() => getState());
      activeDownload = run;
      return run;
    };

    const runCheck = (): Promise<State> => {
      if (disposed) {
        return Promise.resolve(getState());
      }
      if (activeCheck !== undefined) {
        return activeCheck;
      }
      const state = getState();
      if (
        state.status === "downloaded" ||
        state.status === "downloading" ||
        state.status === "installing" ||
        activeDownload !== undefined
      ) {
        return Promise.resolve(state);
      }

      emit({ kind: "checking" });
      const run = Promise.resolve()
        .then(() => backend.check(emit))
        .then((outcome) => {
          if (disposed) {
            return;
          }
          const after = getState();
          if (after.status === "checking" && outcome?.available === false) {
            emit({ kind: "up-to-date" });
          } else if (
            after.status === "available" &&
            autoDownload &&
            outcome?.startedDownload !== true
          ) {
            void runDownload();
          }
        })
        .catch((error: unknown) => {
          emit({ kind: "error", message: formatUpdaterError(error) });
        })
        .finally(() => {
          if (activeCheck === run) {
            activeCheck = undefined;
          }
        })
        .then(() => getState());
      activeCheck = run;
      return run;
    };

    const runInstall = async (): Promise<boolean> => {
      if (disposed) {
        return false;
      }
      const state = getState();
      if (state.status !== "downloaded") {
        return false;
      }
      if (installing) {
        return true;
      }
      installing = true;
      try {
        options.onBeforeInstall?.();
        if (disposed) {
          return false;
        }
        emit({ kind: "installing" });
        const applied = await Promise.resolve(backend.install());
        if (!applied) {
          installing = false;
        }
        return applied;
      } catch (error) {
        installing = false;
        emit({ kind: "error", message: formatUpdaterError(error) });
        return false;
      }
    };

    const unsubscribe = backend.subscribe?.(emit);

    const initialDelay =
      options.initialCheckDelayMs === undefined
        ? DEFAULT_INITIAL_CHECK_DELAY_MS
        : options.initialCheckDelayMs;
    const checkInterval =
      options.checkIntervalMs === undefined ? DEFAULT_CHECK_INTERVAL_MS : options.checkIntervalMs;

    let initialTimer: ReturnType<typeof setTimeout> | undefined;
    let periodicTimer: ReturnType<typeof setInterval> | undefined;

    if (initialDelay !== null && initialDelay >= 0) {
      initialTimer = setTimeout(() => {
        initialTimer = undefined;
        if (!disposed) {
          void runCheck();
        }
      }, initialDelay);
      unrefTimer(initialTimer);
    }
    if (checkInterval !== null && checkInterval > 0) {
      periodicTimer = setInterval(() => {
        if (disposed) {
          return;
        }
        const current = getState();
        if (
          current.status !== "downloaded" &&
          current.status !== "downloading" &&
          current.status !== "installing" &&
          activeDownload === undefined
        ) {
          void runCheck();
        }
      }, checkInterval);
      unrefTimer(periodicTimer);
    }

    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        disposed = true;
        if (initialTimer !== undefined) {
          clearTimeout(initialTimer);
        }
        if (periodicTimer !== undefined) {
          clearInterval(periodicTimer);
        }
        try {
          unsubscribe?.();
        } catch {
          // Best-effort unsubscribe during scope teardown.
        }
        try {
          backend.dispose?.();
        } catch {
          // Best-effort backend disposal during scope teardown.
        }
      }),
    );

    return {
      state: Stream.unwrap(Effect.as(MainContext, SubscriptionRef.changes(ref))),
      current: Effect.andThen(MainContext, SubscriptionRef.get(ref)),
      check: Effect.andThen(MainContext, Effect.promise(runCheck)),
      download: Effect.andThen(MainContext, Effect.promise(runDownload)),
      install: Effect.andThen(MainContext, Effect.promise(runInstall)),
    };
  });

/** Serves an acquired `UpdaterHandle` as a Sewed `Updater.capability` layer. */
export const updaterNativeLayer = (
  handle: UpdaterHandle,
): Layer.Layer<typeof capability, SewedError, MainContext> =>
  fromHandlers(capability, (implement) =>
    implement(
      Effect.succeed({
        state: () => handle.state,
        current: () => handle.current,
        check: () => handle.check,
        download: () => handle.download,
        install: () => handle.install,
      }),
    ),
  );
