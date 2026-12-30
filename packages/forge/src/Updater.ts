import { app, autoUpdater } from "electron";
import { Effect, Schema, Stream, SubscriptionRef } from "effect";
import type { Scope } from "effect";
import { MainContext, SewedError } from "@sewed/core";
import { Feed, GithubRepository, feedUrl } from "./UpdaterSchema.ts";
import type { State } from "./UpdaterSchema.ts";

export { Feed, GithubRepository, State, feedUrl } from "./UpdaterSchema.ts";

const decodeFeed = Schema.decodeUnknownSync(Feed);
const decodeRepository = Schema.decodeUnknownSync(GithubRepository);
const decodeVersion = Schema.decodeUnknownSync(Schema.String.check(Schema.isMinLength(1)));

/** The feed for the running application's platform, architecture, and version. */
export const githubFeed = (
  repository: GithubRepository,
): Effect.Effect<Feed, SewedError, MainContext> =>
  Effect.andThen(
    Effect.try({
      try: () => decodeRepository(repository),
      catch: (cause) =>
        new SewedError({ code: "Protocol", message: "Invalid GitHub repository", cause }),
    }),
    (value) =>
      Effect.andThen(MainContext, () =>
        Effect.try({
          try: () => ({
            url: feedUrl(value, process.platform, process.arch, decodeVersion(app.getVersion())),
          }),
          catch: (cause) =>
            new SewedError({
              code: "Native",
              message: "Could not read the application version",
              cause,
            }),
        }),
      ),
  );

export interface Handle {
  /** Replays the current state and follows the updater's events. */
  readonly state: Stream.Stream<State, SewedError, MainContext>;
  readonly current: Effect.Effect<State, SewedError, MainContext>;
  readonly check: Effect.Effect<void, SewedError, MainContext>;
  /** Restarts into the downloaded update; `Protocol` unless the state is downloaded. */
  readonly install: Effect.Effect<void, SewedError, MainContext>;
  readonly feed: Effect.Effect<string, SewedError, MainContext>;
}

const nativeError = (message: string, cause: unknown) =>
  new SewedError({ code: "Native", message, cause });
const operation = <A>(message: string, run: () => A) =>
  Effect.andThen(
    MainContext,
    Effect.try({
      try: run,
      catch: (cause) => (cause instanceof SewedError ? cause : nativeError(message, cause)),
    }),
  );
let active = false;

/**
 * Points Electron's updater at a feed for the scope's lifetime and observes it. One updater is
 * active at a time, and Linux has no updater, so `make` fails with `Native` there.
 */
export const make = (feed: Feed): Effect.Effect<Handle, SewedError, MainContext | Scope.Scope> =>
  Effect.gen(function* () {
    // Native callbacks run their Effects with the services this program was given.
    const surrounding = yield* Effect.context<never>();
    yield* MainContext;
    const settings = yield* Effect.try({
      try: () => decodeFeed(feed),
      catch: (cause) => new SewedError({ code: "Protocol", message: "Invalid update feed", cause }),
    });
    if (process.platform === "linux") {
      return yield* nativeError("Updates are unavailable on this platform", undefined);
    }
    const state = yield* SubscriptionRef.make<State>({ status: "idle" });
    const set = (value: State) => {
      Effect.runSyncWith(surrounding)(SubscriptionRef.set(state, value));
    };
    const onChecking = () => set({ status: "checking" });
    const onAvailable = () => set({ status: "available" });
    const onNotAvailable = () => set({ status: "not-available" });
    const onDownloaded = (
      _event: unknown,
      releaseNotes: string,
      releaseName: string,
      releaseDate: Date,
      updateUrl: string,
    ) =>
      set({
        status: "downloaded",
        releaseName,
        releaseNotes,
        releaseDate: releaseDate.toISOString(),
        updateUrl,
      });
    const onBeforeQuit = () => set({ status: "installing" });
    const onError = (error: Error) => set({ status: "error", message: error.message });
    yield* Effect.acquireRelease(
      Effect.suspend(() =>
        active
          ? Effect.fail(new SewedError({ code: "Limit", message: "An updater is already active" }))
          : Effect.try({
              try: () => {
                autoUpdater.on("checking-for-update", onChecking);
                autoUpdater.on("update-available", onAvailable);
                autoUpdater.on("update-not-available", onNotAvailable);
                autoUpdater.on("update-downloaded", onDownloaded);
                autoUpdater.on("before-quit-for-update", onBeforeQuit);
                autoUpdater.on("error", onError);
                autoUpdater.setFeedURL({
                  url: settings.url,
                  ...(settings.headers === undefined ? null : { headers: { ...settings.headers } }),
                  ...(settings.serverType === undefined
                    ? null
                    : { serverType: settings.serverType }),
                });
                active = true;
              },
              catch: (cause) => nativeError("Could not configure the updater", cause),
            }),
      ),
      () =>
        Effect.sync(() => {
          autoUpdater.off("checking-for-update", onChecking);
          autoUpdater.off("update-available", onAvailable);
          autoUpdater.off("update-not-available", onNotAvailable);
          autoUpdater.off("update-downloaded", onDownloaded);
          autoUpdater.off("before-quit-for-update", onBeforeQuit);
          autoUpdater.off("error", onError);
          active = false;
        }),
    );
    return {
      state: Stream.unwrap(Effect.as(MainContext, SubscriptionRef.changes(state))),
      current: Effect.andThen(MainContext, SubscriptionRef.get(state)),
      check: operation("Could not check for updates", () => {
        autoUpdater.checkForUpdates();
      }),
      install: Effect.andThen(SubscriptionRef.get(state), (value) =>
        value.status === "downloaded"
          ? operation("Could not install the update", () => {
              autoUpdater.quitAndInstall();
            })
          : Effect.fail(
              new SewedError({ code: "Protocol", message: "No downloaded update to install" }),
            ),
      ),
      feed: operation("Could not read the update feed", () => autoUpdater.getFeedURL()),
    };
  });
