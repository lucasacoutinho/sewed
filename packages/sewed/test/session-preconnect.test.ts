import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { Effect, Exit, Scope } from "effect";
import { Session as DecidablesSession } from "../src/Decidables.ts";
import { sync } from "../src/Decision.ts";
import { main } from "../src/Testing.ts";
import { fromNative } from "../src/internal/Session.ts";
import { sessionDouble } from "./electron-doubles.ts";

const fakeSession = () =>
  Object.assign(new EventEmitter(), {
    setPermissionCheckHandler: () => {},
    setPermissionRequestHandler: () => {},
    setDevicePermissionHandler: () => {},
    setCertificateVerifyProc: () => {},
    setDisplayMediaRequestHandler: () => {},
  });

const preconnectPrevented = (session: EventEmitter) => {
  const state = { prevented: false };
  session.emit(
    "preconnect",
    { preventDefault: () => (state.prevented = true) },
    "https://example.com/",
    true,
  );
  return state.prevented;
};

void test("sessions allow preconnect with no decider installed, and a decider's own scope governs it", async () => {
  const fake = fakeSession();
  const handle = fromNative(sessionDouble(fake));
  assert.equal(preconnectPrevented(fake), false, "the decidable's own fallback allows it");
  const scope = await Effect.runPromise(Scope.make());
  await Effect.runPromise(
    handle
      .decide(
        DecidablesSession.Preconnect,
        sync(() => "deny"),
      )
      .pipe(Scope.provide(scope), Effect.provide(main)),
  );
  assert.equal(preconnectPrevented(fake), true, "an installed deny decider prevents it");
  await Effect.runPromise(Scope.close(scope, Exit.void));
  assert.equal(
    preconnectPrevented(fake),
    false,
    "closing the decider's own scope removes it, restoring the fallback",
  );
});
