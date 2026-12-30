import { Schema } from "effect";
import { definePolicy, Pass } from "./Decision.ts";
import { Rule, compile as urlRuleCompile, ruleKey, originOf } from "./UrlRule.ts";
import { Pattern, compilePattern } from "./WebRequest.ts";

/**
 * A navigation rule: an origin/document rule (`UrlRule.Rule`) or a Chromium match pattern
 * (`WebRequest.Pattern`, such as `https://*.example.com/*`). One shape replaces the two separate
 * navigation schemas `WebContents.NavigationPolicy` and `GuestView.NavigationPolicy` used to be,
 * so a policy compiled from it works identically wherever a navigation decidable is gated by one.
 */
export const Rules = Schema.Array(Schema.Union([Rule, Pattern]));
export type Rules = typeof Rules.Type;

/**
 * Compiles validated rule data into URL predicates, in order. Each rule already validated itself at
 * decode time (`UrlRule.Rule`'s discriminated shapes, `WebRequest.Pattern`'s own filter), so this
 * never throws on a value that decoded successfully.
 */
export const compile = (rules: Rules): ReadonlyArray<(url: URL) => boolean> =>
  rules.map((rule) => (typeof rule === "string" ? compilePattern(rule) : urlRuleCompile(rule)));

/**
 * Whether `withoutHash` (an input with no `#` character) is already in canonical WHATWG
 * `http://` or `https://` form under one of `allowedOrigins`, meaning `URL.parse(withoutHash)` is
 * guaranteed to yield the exact same string. Any non-canonical or unusual input returns `false`
 * so the caller falls back to `URL.parse`.
 */
const isCanonicalHttpDocument = (
  withoutHash: string,
  allowedOrigins: ReadonlySet<string>,
): boolean => {
  let authStart: number;
  if (withoutHash.startsWith("https://")) {
    authStart = 8;
  } else if (withoutHash.startsWith("http://")) {
    authStart = 7;
  } else {
    return false;
  }
  const slash = withoutHash.indexOf("/", authStart);
  if (slash === -1) {
    return false;
  }
  if (!allowedOrigins.has(withoutHash.slice(0, slash))) {
    return false;
  }
  const len = withoutHash.length;
  let i = slash;
  while (i < len) {
    const c = withoutHash.charCodeAt(i);
    if (c === 0x3f) {
      i++;
      while (i < len) {
        const q = withoutHash.charCodeAt(i);
        if (
          q <= 0x20 ||
          q >= 0x7f ||
          q === 0x22 ||
          q === 0x23 ||
          q === 0x27 ||
          q === 0x3c ||
          q === 0x3e
        ) {
          return false;
        }
        i++;
      }
      return true;
    }
    if (
      c <= 0x20 ||
      c >= 0x7f ||
      c === 0x22 ||
      c === 0x23 ||
      c === 0x3c ||
      c === 0x3e ||
      c === 0x5c ||
      c === 0x60 ||
      c === 0x7b ||
      c === 0x7d
    ) {
      return false;
    }
    if (c === 0x2f && i + 1 < len) {
      const next = withoutHash.charCodeAt(i + 1);
      if (next === 0x2e || next === 0x25) {
        return false;
      }
    }
    i++;
  }
  return true;
};

/**
 * A navigation policy: it names the least it needs from an event — a `url` — so it installs on both
 * `WebContents.Navigation` (whose event also carries `kind`) and `WebContents.Popup`. An unparseable
 * URL is a miss, answered {@link Decision.Pass} like every other miss, per the policy rule in
 * `Decision.Policy`'s own doc.
 */
export const Policy = definePolicy({
  rules: Rules,
  compile: (rules) => {
    const origins = new Set<string>();
    const documents = new Set<string>();
    const documentHttpOrigins = new Set<string>();
    const patterns: Array<(url: URL) => boolean> = [];
    for (const rule of rules) {
      if (typeof rule === "string") {
        patterns.push(compilePattern(rule));
      } else if (rule.kind === "origin") {
        origins.add(ruleKey(rule));
      } else {
        const key = ruleKey(rule);
        documents.add(key);
        if (key.startsWith("https://") || key.startsWith("http://")) {
          const slash = key.indexOf("/", key.charCodeAt(4) === 0x3a ? 7 : 8);
          if (slash !== -1) {
            documentHttpOrigins.add(key.slice(0, slash));
          }
        }
      }
    }
    const documentsOnly = origins.size === 0 && patterns.length === 0;
    return (event: { readonly url: string }) => {
      if (documents.size > 0) {
        const raw = event.url;
        const hash = raw.indexOf("#");
        const withoutHash = hash === -1 ? raw : raw.slice(0, hash);
        // Every key in `documents` is a canonical URL without a fragment, and WHATWG URL parsing
        // accepts every `#...` fragment suffix on an already-valid URL without changing its prefix.
        if (documents.has(withoutHash)) {
          return "allow";
        }
        if (
          documentsOnly &&
          documentHttpOrigins.size > 0 &&
          isCanonicalHttpDocument(withoutHash, documentHttpOrigins)
        ) {
          return Pass;
        }
      }
      const url = URL.parse(event.url);
      if (url === null) {
        return Pass;
      }
      if (origins.size > 0 && origins.has(originOf(url))) {
        return "allow";
      }
      if (patterns.some((matches) => matches(url))) {
        return "allow";
      }
      if (documents.size === 0) {
        return Pass;
      }
      url.hash = "";
      return documents.has(url.href) ? "allow" : Pass;
    };
  },
});
