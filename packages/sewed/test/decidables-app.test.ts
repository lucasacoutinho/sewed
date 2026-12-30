import assert from "node:assert/strict";
import { test } from "node:test";
import { Effect, Redacted, Schema } from "effect";
import { App } from "../src/Decidables.ts";
import { async as decisionAsync } from "../src/Decision.ts";
import { main } from "../src/Testing.ts";
import { make as appRuntimeMake } from "../src/internal/AppRuntime.ts";
import {
  make as registryMake,
  decide as registryDecide,
} from "../src/internal/DecisionRegistry.ts";

void test("two quit deciders both run and a denial is not widened by a later allow", async () => {
  const registry = registryMake({ owner: "app" });
  registry.install(
    App.Quit,
    decisionAsync(() => Effect.succeed("allow")),
  );
  registry.install(
    App.Quit,
    decisionAsync(() => Effect.succeed("deny")),
  );
  const answer = await Effect.runPromise(registry.resolveAsync(App.Quit, {}));
  assert.equal(answer, "deny");
});

const decodeFallback = Schema.decodeUnknownSync(
  Schema.Struct({
    App: Schema.Struct({
      LastWindowClosed: Schema.Struct({ fallback: Schema.Literals(["stay", "quit"]) }),
    }),
  }),
);

// Stubs process.platform and re-imports Decidables.ts under a cache-busting query so the module body
// (which reads process.platform once, at load) re-evaluates against the stub. This is what closes the
// blind spot the first report disclosed: a bare comparison against this process's own platform cannot
// tell "the real ternary" apart from a hardcoded constant that happens to match this OS, but exercising
// both branches on one machine can.
const loadLastWindowClosedFallback = async (platform: string) => {
  const original = Object.getOwnPropertyDescriptor(process, "platform");
  Object.defineProperty(process, "platform", { value: platform, configurable: true });
  try {
    const module = decodeFallback(await import(`../src/Decidables.ts?platform=${platform}`));
    return module.App.LastWindowClosed.fallback;
  } finally {
    if (original !== undefined) {
      Object.defineProperty(process, "platform", original);
    }
  }
};

void test("the last-window fallback follows the platform on both branches", async () => {
  assert.equal(await loadLastWindowClosedFallback("darwin"), "stay");
  assert.equal(await loadLastWindowClosedFallback("linux"), "quit");
  assert.equal(await loadLastWindowClosedFallback("win32"), "quit");
});

void test("a login decider that fails cancels its challenge and logs", async () => {
  const registry = registryMake({ owner: "app" });
  registry.install(
    App.Login,
    decisionAsync(() => Effect.die(new Error("login decider boom"))),
  );
  const challenge = {
    url: "https://example.com/",
    isProxy: false,
    scheme: "basic",
    host: "example.com",
    port: 443,
    realm: "Members",
    isRequestForNavigation: true,
  };
  const answer = await Effect.runPromise(registry.resolveAsync(App.Login, challenge));
  assert.deepEqual(answer, { kind: "cancel" });
});

// The only other login test covers the failure path, where the answer happens to be {kind:"cancel"} —
// the same value Schema.Redacted rejecting the password would also produce. Nothing before this test
// ever decoded a successful credentials answer, so a regression in that round-trip (resolveCore's
// decodeAnswer, or Schema.Redacted itself no longer accepting an already-Redacted value) would leave
// every login silently cancelled with the whole suite still green.
void test("a credentials answer survives resolution with its password still redacted", async () => {
  const registry = registryMake({ owner: "app" });
  registry.install(
    App.Login,
    decisionAsync(() =>
      Effect.succeed({
        kind: "credentials",
        username: "sewed",
        password: Redacted.make("hunter2"),
      }),
    ),
  );
  const challenge = {
    url: "https://example.com/",
    isProxy: false,
    scheme: "basic",
    host: "example.com",
    port: 443,
    realm: "Members",
    isRequestForNavigation: true,
  };
  const answer = await Effect.runPromise(registry.resolveAsync(App.Login, challenge));
  assert.equal(answer.kind, "credentials");
  if (answer.kind === "credentials") {
    assert.equal(Redacted.value(answer.password), "hunter2");
    // The redaction itself, not just the round-trip: the value is not the plaintext on its own face.
    assert.notEqual(String(answer.password), "hunter2");
  }
});

/**
 * Waits for a positive condition instead of sleeping a fixed time, the same barrier
 * `decidables-navigation.test.ts` uses for the close gate and for the same reason: `gate.request()`
 * forks its resolution, and a fixed sleep as a barrier is a flake this wave has already had to fix
 * once.
 */
const waitUntil = (condition: () => boolean, label: string): Promise<void> =>
  new Promise((resolve, reject) => {
    const deadline = Date.now() + 5000;
    const poll = (): void => {
      if (condition()) {
        return resolve();
      }
      if (Date.now() > deadline) {
        return reject(new Error(`Timed out waiting for ${label}`));
      }
      setTimeout(poll, 2);
    };
    poll();
  });

void test("a crashing quit guard denies the quit", async () => {
  let approvals = 0;
  let allowed = 0;
  const owner = appRuntimeMake(() => {
    approvals += 1;
    return true;
  });
  const decide = registryDecide(owner.registry, { isClosed: owner.isClosed });
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        // `App.Quit` declares `failure: "deny"`: a broken quit guard keeps the application running
        // rather than letting it quit, which is what the wave's base did before composition replaced
        // the single guard. `internal/CloseGate.ts`'s own catchCause covers the *gate* failing,
        // which is a different thing and is why this needs saying at the decidable.
        yield* decide(
          App.Quit,
          decisionAsync(() =>
            Effect.sync((): "allow" => {
              throw new Error("quit guard boom");
            }),
          ),
        );
        // The barrier, installed second: the crash and its log are both upstream of it, so nothing
        // asynchronous is left between the walk finishing and the gate's approve check.
        yield* decide(
          App.Quit,
          decisionAsync(() =>
            Effect.sync(() => {
              allowed += 1;
              return "allow" as const;
            }),
          ),
        );
        owner.gate.request();
        yield* Effect.promise(() =>
          waitUntil(() => allowed === 1, "both quit deciders to have run"),
        );
      }),
    ).pipe(Effect.provide(main)),
  );
  assert.equal(approvals, 0, "a crashing quit guard must not let the application quit");
});

void test("a certificate decider that rejects is not widened by one that trusts", async () => {
  const registry = registryMake({ owner: "app" });
  const certificate = {
    fingerprint: "AA:BB:CC",
    subjectName: "example.com",
    issuerName: "Example CA",
    validStart: 0,
    validExpiry: 1_000_000,
  };
  registry.install(
    App.CertificateError,
    decisionAsync(() => Effect.succeed("trust")),
  );
  registry.install(
    App.CertificateError,
    decisionAsync(() => Effect.succeed("reject")),
  );
  const answer = await Effect.runPromise(
    registry.resolveAsync(App.CertificateError, {
      url: "https://example.com/",
      hostname: "example.com",
      certificate,
    }),
  );
  assert.equal(answer, "reject");
});

// The hostname matcher App.ts used to run inline, and the *.-suffix and lowercasing semantics it
// guaranteed, now live in Certificate.Policy itself — see policies.test.ts's "a certificate policy
// matches exact and *.-suffix hostnames, case-insensitively", moved there because it pins
// Certificate.Policy's own behavior rather than anything specific to this decidable.

void test("with no certificate decider installed, Chromium's rejection stands", async () => {
  const registry = registryMake({ owner: "app" });
  const certificate = {
    fingerprint: "AA:BB:CC",
    subjectName: "example.com",
    issuerName: "Example CA",
    validStart: 0,
    validExpiry: 1_000_000,
  };
  const answer = await Effect.runPromise(
    registry.resolveAsync(App.CertificateError, {
      url: "https://example.com/",
      hostname: "example.com",
      certificate,
    }),
  );
  assert.equal(answer, "reject");
});
