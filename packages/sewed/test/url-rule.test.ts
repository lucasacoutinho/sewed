import assert from "node:assert/strict";
import { test } from "node:test";
import { register as standardSchemesRegister } from "../src/internal/StandardSchemes.ts";
import { compile, originOf } from "../src/UrlRule.ts";

void test("rules for an unregistered custom scheme are rejected as opaque", () => {
  assert.throws(
    () => compile({ kind: "origin", origin: "sewed-unregistered://app" }),
    /canonical non-opaque origin/,
  );
  assert.throws(
    () => compile({ kind: "document", url: "sewed-unregistered://app/" }),
    /document rule requires/,
  );
});

void test("a registered standard scheme has a host origin that origin and document rules can name", () => {
  standardSchemesRegister(["sewed-standard"]);
  assert.equal(originOf(new URL("sewed-standard://app/settings?tab=1")), "sewed-standard://app");
  const origin = compile({ kind: "origin", origin: "sewed-standard://app" });
  assert.equal(origin(new URL("sewed-standard://app/settings")), true);
  assert.equal(origin(new URL("sewed-standard://other/")), false);
  const document = compile({ kind: "document", url: "sewed-standard://app/" });
  assert.equal(document(new URL("sewed-standard://app/#section")), true);
  assert.equal(document(new URL("sewed-standard://app/other")), false);
});

void test("an origin rule for a registered scheme must still be canonical", () => {
  standardSchemesRegister(["sewed-canonical"]);
  assert.throws(
    () => compile({ kind: "origin", origin: "sewed-canonical://app/path" }),
    /canonical/,
  );
});

void test("web origins keep their standard origin", () => {
  assert.equal(originOf(new URL("http://127.0.0.1:4100/path")), "http://127.0.0.1:4100");
  const origin = compile({ kind: "origin", origin: "https://example.com" });
  assert.equal(origin(new URL("https://example.com/a")), true);
  assert.equal(origin(new URL("https://example.com.evil.test/")), false);
});
