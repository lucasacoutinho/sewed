import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import path from "node:path";
import { test } from "node:test";
import { Effect, Fiber, Stream } from "effect";
import type { Scope } from "effect";
import { Session as DecidablesSession } from "../src/Decidables.ts";
import { async as decisionAsync } from "../src/Decision.ts";
import type { MainContext } from "../src/RuntimeContext.ts";
import type { SewedError } from "../src/SewedError.ts";
import type { FileSystemAccess } from "../src/SessionStorage.ts";
import { main } from "../src/Testing.ts";
import { fromNative } from "../src/internal/Session.ts";
import {
  clearData as sessionDataClearData,
  sharedDictionaryUsage,
  sharedDictionaries,
  clearSharedDictionaries,
  setSpellCheckerDictionaryDownloadUrl,
  allowNtlmCredentialsForDomains,
  setCodeCachePath as sessionDataSetCodeCachePath,
  spellCheckerDictionaries,
  extensionEvents,
  extensions as sessionDataExtensions,
} from "../src/internal/SessionData.ts";
import { sessionDouble } from "./electron-doubles.ts";

const extension = { id: "abc", name: "Helper", version: "1.2.3", url: "chrome-extension://abc/" };

/** A structural session: the library reads these members, and each command records its call. */
const fakeSession = () => {
  const calls: Array<Array<unknown>> = [];
  const extensions = Object.assign(new EventEmitter(), {
    getAllExtensions: () => [{ ...extension, manifest: {}, path: "/ext" }],
  });
  const emitter = Object.assign(new EventEmitter(), {
    setPermissionCheckHandler: () => {},
    setPermissionRequestHandler: () => {},
    setDevicePermissionHandler: () => {},
    extensions,
    clearData: (options: unknown) => {
      calls.push(["clearData", options]);
      return Promise.resolve();
    },
    getSharedDictionaryUsageInfo: () =>
      Promise.resolve([
        { frameOrigin: "https://a.example", topFrameSite: "https://a.example", totalSizeBytes: 9 },
      ]),
    getSharedDictionaryInfo: (key: unknown) => {
      calls.push(["getSharedDictionaryInfo", key]);
      return Promise.resolve([
        {
          id: "d1",
          dictionaryUrl: "https://a.example/dict",
          match: "/*",
          matchDestinations: ["document"],
          hash: "ff",
          size: 9,
          expirationDuration: 60,
          responseTime: new Date(1000),
          lastFetchTime: new Date(2000),
          lastUsedTime: new Date(3000),
        },
      ]);
    },
    clearSharedDictionaryCache: () => {
      calls.push(["clearSharedDictionaryCache"]);
      return Promise.resolve();
    },
    clearSharedDictionaryCacheForIsolationKey: (key: unknown) => {
      calls.push(["clearSharedDictionaryCacheForIsolationKey", key]);
      return Promise.resolve();
    },
    setSpellCheckerDictionaryDownloadURL: (url: string) => calls.push(["dictionaryUrl", url]),
    allowNTLMCredentialsForDomains: (domains: string) => calls.push(["ntlm", domains]),
    setCodeCachePath: (path: string) => calls.push(["codeCache", path]),
  });
  return { emitter, extensions, calls, handle: fromNative(sessionDouble(emitter)) };
};

const run = <A, E>(effect: Effect.Effect<A, E, MainContext>) =>
  Effect.runPromise(Effect.provide(effect, main));
const refused = async (effect: Effect.Effect<unknown, SewedError, MainContext>) =>
  (await run(Effect.flip(effect))).code;

void test("clearData passes decoded options and refuses contradictory ones", async () => {
  const fake = fakeSession();
  await run(sessionDataClearData(fake.handle));
  await run(
    sessionDataClearData(fake.handle, {
      dataTypes: ["cookies", "cache"],
      origins: ["https://a.example"],
      originMatchingMode: "origin-in-all-contexts",
    }),
  );
  assert.deepEqual(fake.calls, [
    ["clearData", {}],
    [
      "clearData",
      {
        dataTypes: ["cookies", "cache"],
        origins: ["https://a.example"],
        originMatchingMode: "origin-in-all-contexts",
      },
    ],
  ]);
  assert.equal(
    await refused(
      sessionDataClearData(fake.handle, {
        origins: ["https://a.example"],
        excludeOrigins: ["https://b.example"],
      }),
    ),
    "Protocol",
  );
  const invalid = sessionDataClearData(fake.handle, {
    // @ts-expect-error not a data type
    dataTypes: ["history"],
  });
  assert.equal(await refused(invalid), "Protocol");
});

void test("shared dictionaries are read as plain data and cleared by key or all at once", async () => {
  const fake = fakeSession();
  const key = { frameOrigin: "https://a.example", topFrameSite: "https://a.example" };
  assert.deepEqual(await run(sharedDictionaryUsage(fake.handle)), [{ ...key, totalSizeBytes: 9 }]);
  const [dictionary] = await run(sharedDictionaries(fake.handle, key));
  assert.deepEqual(dictionary, {
    id: "d1",
    dictionaryUrl: "https://a.example/dict",
    match: "/*",
    matchDestinations: ["document"],
    hash: "ff",
    size: 9,
    expirationDuration: 60,
    responseTime: 1000,
    lastFetchTime: 2000,
    lastUsedTime: 3000,
  });
  await run(clearSharedDictionaries(fake.handle));
  await run(clearSharedDictionaries(fake.handle, key));
  assert.deepEqual(fake.calls.slice(1), [
    ["clearSharedDictionaryCache"],
    ["clearSharedDictionaryCacheForIsolationKey", key],
  ]);
  assert.equal(
    await refused(sharedDictionaries(fake.handle, { frameOrigin: "", topFrameSite: "x" })),
    "Protocol",
  );
});

void test("session settings validate their input", async () => {
  const fake = fakeSession();
  await run(setSpellCheckerDictionaryDownloadUrl(fake.handle, "https://d.example/dict/"));
  await run(allowNtlmCredentialsForDomains(fake.handle, ["*.example.com", "intranet"]));
  await run(sessionDataSetCodeCachePath(fake.handle, "/var/cache/app"));
  assert.deepEqual(fake.calls, [
    ["dictionaryUrl", "https://d.example/dict/"],
    ["ntlm", "*.example.com,intranet"],
    // Resolved, so on Windows it gains the drive of the working directory.
    ["codeCache", path.resolve("/var/cache/app")],
  ]);
  const { handle } = fake;
  assert.equal(
    await refused(setSpellCheckerDictionaryDownloadUrl(handle, "https://d.example/dict")),
    "Protocol",
  );
  assert.equal(
    await refused(setSpellCheckerDictionaryDownloadUrl(handle, "not a url")),
    "Protocol",
  );
  assert.equal(await refused(allowNtlmCredentialsForDomains(handle, [])), "Protocol");
  assert.equal(
    await refused(allowNtlmCredentialsForDomains(handle, ["a.example,b.example"])),
    "Protocol",
  );
  assert.equal(await refused(sessionDataSetCodeCachePath(handle, "cache")), "Protocol");
});

void test("dictionary and extension events are observed while a stream runs", async () => {
  const fake = fakeSession();
  const [dictionaries, extensions, listed] = await run(
    Effect.gen(function* () {
      const first = yield* Effect.forkChild(
        Stream.runCollect(Stream.take(spellCheckerDictionaries(fake.handle), 2)),
      );
      const second = yield* Effect.forkChild(
        Stream.runCollect(Stream.take(extensionEvents(fake.handle), 2)),
      );
      while (
        fake.emitter.listenerCount("spellcheck-dictionary-initialized") === 0 ||
        fake.extensions.listenerCount("extension-ready") === 0
      ) {
        yield* Effect.yieldNow;
      }
      fake.emitter.emit("spellcheck-dictionary-download-begin", {}, "pt-BR");
      fake.emitter.emit("spellcheck-dictionary-download-failure", {}, "pt-BR");
      fake.extensions.emit("extension-loaded", {}, extension);
      fake.extensions.emit("extension-unloaded", {}, extension);
      return [
        [...(yield* Fiber.join(first))],
        [...(yield* Fiber.join(second))],
        yield* sessionDataExtensions(fake.handle),
      ] as const;
    }),
  );
  assert.deepEqual(dictionaries, [
    { kind: "download-begin", language: "pt-BR" },
    { kind: "download-failure", language: "pt-BR" },
  ]);
  assert.deepEqual(extensions, [
    { kind: "loaded", extension },
    { kind: "unloaded", extension },
  ]);
  assert.deepEqual(listed, [extension]);
});

void test("a restricted path is asked of the session's decider, and denied without a sound answer", async () => {
  const fake = fakeSession();
  const seen: Array<FileSystemAccess> = [];
  const ask = (install: Effect.Effect<void, SewedError, MainContext | Scope.Scope>) =>
    Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          yield* install;
          const state = { prevented: false };
          const answer = yield* Effect.promise(
            () =>
              new Promise<string>((resolve) => {
                fake.emitter.emit(
                  "file-system-access-restricted",
                  { preventDefault: () => (state.prevented = true) },
                  {
                    origin: "https://a.example",
                    path: "/home/user",
                    isDirectory: true,
                    frame: { url: "https://a.example/app" },
                    webContents: null,
                  },
                  resolve,
                );
              }),
          );
          return { answer, prevented: state.prevented };
        }),
      ).pipe(Effect.provide(main)),
    );
  assert.equal(fake.emitter.listenerCount("file-system-access-restricted"), 0);
  const allowed = await ask(
    fake.handle.decide(
      DecidablesSession.FileSystemAccess,
      decisionAsync((event) => {
        seen.push(event);
        return Effect.succeed("allow" as const);
      }),
    ),
  );
  assert.deepEqual(allowed, { answer: "allow", prevented: true });
  assert.equal(seen[0]?.origin, "https://a.example");
  assert.equal(seen[0]?.path, "/home/user");
  assert.equal(seen[0]?.isDirectory, true);
  const broken = await ask(
    fake.handle.decide(
      DecidablesSession.FileSystemAccess,
      decisionAsync(() => Effect.die(new Error("restricted path decider boom"))),
    ),
  );
  assert.equal(broken.answer, "deny");
  assert.equal(fake.emitter.listenerCount("file-system-access-restricted"), 0);
});
