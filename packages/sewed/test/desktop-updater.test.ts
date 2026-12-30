import assert from "node:assert/strict";
import { test } from "node:test";
import { Deferred, Effect, Fiber, Stream } from "effect";
import { Updater as UpdaterContract } from "../src/index.ts";
import { Capability, NativeTheme, Updater } from "../src/desktop.ts";
import * as Testing from "../src/Testing.ts";

test("Updater URL helpers validate GitHub repos and feed URLs", () => {
  assert.equal(
    UpdaterContract.githubReleaseBaseUrl({
      provider: "github",
      owner: "lucasacoutinho",
      repo: "lbot",
    }),
    "https://github.com/lucasacoutinho/lbot/releases/latest/download",
  );
  assert.equal(
    UpdaterContract.electronUpdateFeedUrl(
      { provider: "github", owner: "acme", repo: "app" },
      "darwin",
      "arm64",
      "1.2.0",
    ),
    "https://update.electronjs.org/acme/app/darwin-arm64/1.2.0",
  );
  assert.throws(() =>
    UpdaterContract.githubReleaseBaseUrl({
      provider: "github",
      owner: "../evil",
      repo: "app",
    }),
  );
  assert.throws(() =>
    UpdaterContract.electronUpdateFeedUrl(
      { provider: "github", owner: "acme", repo: "../bad" },
      "win32",
      "x64",
      "1.0.0",
    ),
  );
});

test("Testing.desktop Updater drives check -> download -> onBeforeInstall -> install and capability RPC", async () => {
  const memory = Testing.desktop({ appName: "updater-test", appVersion: "1.0.0" });
  const events: string[] = [];

  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        memory.updater.setNextCheck({
          available: true,
          version: "1.1.0",
          releaseNotes: "Faster startup",
        });

        const handle = yield* Updater.make({
          feed: { provider: "github", owner: "acme", repo: "notes" },
          autoDownload: false,
          initialCheckDelayMs: null,
          checkIntervalMs: null,
          onBeforeInstall: () => {
            events.push("before-install");
          },
        });

        assert.equal((yield* handle.current).status, "idle");

        // Installing before an update is downloaded returns false safely.
        assert.equal(yield* handle.install, false);

        const owner = yield* Capability.serve(Updater.capability).pipe(
          Effect.provide(Updater.native(handle)),
        );
        assert.ok(owner !== undefined);

        yield* Effect.gen(function* () {
          const client = yield* Updater.capability;

          const afterCheck = yield* client.check();
          assert.equal(afterCheck.status, "available");
          assert.equal(afterCheck.availableVersion, "1.1.0");
          assert.equal(afterCheck.releaseNotes, "Faster startup");
          assert.equal(memory.updater.checkCalls, 1);

          const afterDownload = yield* client.download();
          assert.equal(afterDownload.status, "downloaded");
          assert.equal(afterDownload.availableVersion, "1.1.0");
          assert.equal(afterDownload.percent, 100);
          assert.equal(memory.updater.downloadCalls, 1);

          const applied = yield* client.install();
          assert.equal(applied, true);
          assert.deepEqual(events, ["before-install"]);
          assert.equal(memory.updater.installCalls, 1);
          assert.equal((yield* handle.current).status, "installing");
        }).pipe(Effect.provide(Updater.native(handle)));
      }),
    ).pipe(Effect.provide(memory.layer)),
  );
});

test("Updater autoDownload transitions from available through downloading to downloaded", async () => {
  const memory = Testing.desktop({ appName: "auto-dl-test", appVersion: "1.0.0" });

  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        memory.updater.setNextCheck({ available: true, version: "2.0.0" });
        const handle = yield* Updater.make({
          feed: { provider: "host" },
          autoDownload: true,
          initialCheckDelayMs: null,
          checkIntervalMs: null,
        });

        const waitForDownloaded = yield* handle.state.pipe(
          Stream.filter((s) => s.status === "downloaded"),
          Stream.runHead,
          Effect.forkScoped,
        );
        yield* handle.check;
        const downloaded = yield* Fiber.join(waitForDownloaded);
        assert.equal(downloaded._tag, "Some");
        if (downloaded._tag === "Some") {
          assert.equal(downloaded.value.availableVersion, "2.0.0");
          assert.equal(downloaded.value.percent, 100);
        }
        assert.equal(memory.updater.checkCalls, 1);
        assert.equal(memory.updater.downloadCalls, 1);
      }),
    ).pipe(Effect.provide(memory.layer)),
  );
});

test("Updater handles unsupported hosts, up-to-date checks, and invalid feeds", async () => {
  const memory = Testing.desktop({ appName: "unsupported-test", appVersion: "1.0.0" });

  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const badFeed = yield* Effect.flip(
          Updater.make({
            feed: { provider: "generic", url: "http://not-https.example/updates" },
            initialCheckDelayMs: null,
            checkIntervalMs: null,
          }),
        );
        assert.equal(badFeed.code, "Protocol");

        memory.updater.setSupported(false, "Updates are disabled in development builds.");
        const unsupported = yield* Updater.make({
          feed: { provider: "host" },
          initialCheckDelayMs: null,
          checkIntervalMs: null,
        });
        const state = yield* unsupported.current;
        assert.equal(state.status, "unsupported");
        assert.match(state.reason ?? "", /development/);

        const checked = yield* unsupported.check;
        assert.equal(checked.status, "unsupported");
        assert.equal(memory.updater.checkCalls, 0);

        memory.updater.setSupported(true);
        memory.updater.setNextCheck({ available: false });
        const upToDate = yield* Updater.make({
          feed: { provider: "host" },
          initialCheckDelayMs: null,
          checkIntervalMs: null,
        });
        const result = yield* upToDate.check;
        assert.equal(result.status, "up-to-date");
        assert.equal(result.checkedAt !== undefined, true);
      }),
    ).pipe(Effect.provide(memory.layer)),
  );
});

test("Portable NativeTheme reads state, updates source, and streams changes on Testing.desktop", async () => {
  const memory = Testing.desktop({ appName: "theme-test", darkColors: false });

  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const initial = yield* NativeTheme.current;
        assert.equal(initial.source, "system");
        assert.equal(initial.shouldUseDarkColors, false);

        const subscribed = yield* Deferred.make<void>();
        const collector = yield* Stream.take(NativeTheme.state, 3).pipe(
          Stream.tap(() => Deferred.succeed(subscribed, undefined)),
          Stream.runCollect,
          Effect.forkScoped,
        );
        yield* Deferred.await(subscribed);
        yield* NativeTheme.setSource("dark");
        memory.setNativeTheme({ shouldUseHighContrastColors: true });

        const collected = yield* Fiber.join(collector);
        assert.equal(collected.length, 3);
        assert.equal(collected[0]?.source, "system");
        assert.equal(collected[1]?.source, "dark");
        assert.equal(collected[1]?.shouldUseDarkColors, true);
        assert.equal(collected[2]?.shouldUseHighContrastColors, true);
      }),
    ).pipe(Effect.provide(memory.layer)),
  );
});
