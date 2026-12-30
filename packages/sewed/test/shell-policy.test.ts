import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { Cause, Effect, Schema } from "effect";
import { SewedError } from "../src/SewedError.ts";
import { compile, operations as shellPolicyOperations } from "../src/internal/ShellPolicy.ts";
import type { Core } from "../src/internal/ShellPolicy.ts";
import { register as standardSchemesRegister } from "../src/internal/StandardSchemes.ts";
import { Policy } from "../src/Shell.ts";

void test("the shell policy accepts one exact mailto address and rejects lists and bare names", () => {
  const decode = Schema.decodeUnknownExit(Policy);
  assert.equal(decode([{ kind: "mailto", address: "support@jobwright.io" }])._tag, "Success");
  assert.equal(decode([{ kind: "mailto", address: "support" }])._tag, "Failure");
  assert.equal(
    decode([{ kind: "mailto", address: "a@example.com,b@example.com" }])._tag,
    "Failure",
  );
  assert.equal(decode([{ kind: "mailto", address: "a@b@example.com" }])._tag, "Failure");
});

void test("a mailto rule allows one exact recipient with a subject or body and nothing else", () => {
  const allows = compile([
    { kind: "mailto", address: "support@jobwright.io" },
    { kind: "origin", origin: "https://jobwright.io" },
  ]);
  assert.equal(allows(new URL("mailto:Support@Jobwright.io?subject=Crash%20report&body=Hi")), true);
  assert.equal(allows(new URL("mailto:support%40jobwright.io")), true);
  assert.equal(allows(new URL("mailto:support@jobwright.io,other@example.com")), false);
  assert.equal(allows(new URL("mailto:other@example.com")), false);
  assert.equal(allows(new URL("mailto:?to=support@jobwright.io")), false);
  assert.equal(allows(new URL("mailto:support@jobwright.io?cc=other@example.com")), false);
  assert.equal(allows(new URL("mailto:support@jobwright.io?BCC=other@example.com")), false);
  assert.equal(allows(new URL("mailto:support@jobwright.io?to=other@example.com")), false);
  assert.equal(allows(new URL("https://jobwright.io/help")), true);
  assert.equal(allows(new URL("https://example.com/")), false);
});

void test("a match pattern grants every http and https URL, ports and IP literals included, and nothing else", () => {
  const allows = compile(["*://*/*"]);
  for (const url of [
    "https://jobs.example/listing?id=1",
    "http://example.com/",
    "https://example.com:8443/x",
    "http://127.0.0.1:4100/",
    "https://[::1]/",
  ]) {
    assert.equal(allows(new URL(url)), true, url);
  }
  for (const url of [
    "javascript:alert(1)",
    "file:///etc/passwd",
    "data:text/html,x",
    "mailto:a@b.c",
    "ftp://example.com/",
    // A file-scheme URL never matches, traversal payload or not: `file` never compiles as a
    // pattern scheme, so no policy can grant it through this glob.
    "file:///tmp/..%2f..%2fetc/passwd",
    // Scheme-wrapping does not borrow the wrapped scheme's grant: the URL's own protocol is
    // `blob:`/`filesystem:`, neither of which is `http:` or `https:`.
    "blob:https://example.com/x",
    "filesystem:https://example.com/x",
  ]) {
    assert.equal(allows(new URL(url)), false, url);
  }
});

void test("the shell refuses a pattern that grants a scheme the OS should not get", () => {
  for (const pattern of [
    "<all_urls>",
    "javascript://x/*",
    "data://x/*",
    "ftp://*/*",
    // `file` is refused even though it is otherwise syntactically valid: a pattern's path is
    // matched against the URL as written, and a percent-encoded separator such as `..%2f` reaches
    // it undecoded, so `file:///tmp/*` would grant a traversal outside `/tmp`.
    "file:///tmp/*",
    // No colon at all must not be sliced with `indexOf(":")` returning -1; it is refused directly.
    "https",
    "httpsX",
  ]) {
    assert.throws(() => compile([pattern]), TypeError, pattern);
  }
  assert.doesNotThrow(() => compile(["https://*.example.com/*"]));
});

void test("a pattern on a registered standard scheme compiles and matches", () => {
  standardSchemesRegister(["sewed-shell-standard"]);
  const allows = compile(["sewed-shell-standard://app/*"]);
  assert.equal(allows(new URL("sewed-shell-standard://app/settings")), true);
  assert.equal(allows(new URL("sewed-shell-standard://other/")), false);
});

void test("openExternal refuses a URL carrying credentials whatever the rule", async () => {
  const calls: Array<string> = [];
  const core: Core<never> = {
    openExternal: (href) =>
      Effect.sync(() => {
        calls.push(href);
      }),
    openPath: () => Effect.succeed({ opened: true, message: "" }),
    showItemInFolder: () => Effect.void,
    trashItem: () => Effect.void,
    beep: Effect.void,
  };
  const { operations } = await Effect.runPromise(
    shellPolicyOperations(
      { policy: ["*://*/*", { kind: "origin", origin: "https://example.com" }] },
      core,
    ),
  );
  for (const url of ["https://user:pass@example.com/", "https://example.com@evil.example/"]) {
    const exit = await Effect.runPromiseExit(operations.openExternal(url));
    assert.equal(exit._tag, "Failure", url);
    if (exit._tag === "Failure") {
      const error = Cause.squash(exit.cause);
      assert.ok(error instanceof SewedError, url);
      assert.equal(error.code, "Protocol", url);
      assert.match(error.message, /credentials/, url);
    }
  }
  assert.deepEqual(calls, []);
});

void test("path roots contain their children, including the filesystem root, without sibling prefixes", async () => {
  const opened: Array<string> = [];
  const core: Core<never> = {
    openExternal: () => Effect.void,
    openPath: (target) =>
      Effect.sync(() => {
        opened.push(target);
        return { opened: true, message: "" };
      }),
    showItemInFolder: () => Effect.void,
    trashItem: () => Effect.void,
    beep: Effect.void,
  };
  const filesystemRoot = path.parse(process.cwd()).root;
  const rootOperations = await Effect.runPromise(
    shellPolicyOperations({ policy: [], paths: [filesystemRoot] }, core),
  );
  const child = path.join(filesystemRoot, "sewed-shell-policy-child");
  await Effect.runPromise(rootOperations.operations.openPath(child));
  assert.deepEqual(opened, [path.resolve(child)]);

  const root = path.join(filesystemRoot, "sewed-shell-policy-root");
  const sibling = `${root}-sibling`;
  const scopedOperations = await Effect.runPromise(
    shellPolicyOperations({ policy: [], paths: [root] }, core),
  );
  const exit = await Effect.runPromiseExit(
    scopedOperations.operations.openPath(path.join(sibling, "file.txt")),
  );
  assert.equal(exit._tag, "Failure");
  if (exit._tag === "Failure") {
    const error = Cause.squash(exit.cause);
    assert.ok(error instanceof SewedError);
    assert.equal(error.code, "Protocol");
  }
  assert.deepEqual(opened, [path.resolve(child)]);
});
