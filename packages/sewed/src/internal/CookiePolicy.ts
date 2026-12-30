import { Effect, Schema, Stream } from "effect";
import { Policy, Filter, Details } from "../Cookie.ts";
import type { Cookie, Change } from "../Cookie.ts";
import type { SewedError } from "../SewedError.ts";
import { decoded, protocolError } from "./ProtocolError.ts";
import { compile } from "../UrlRule.ts";

const decodePolicy = Schema.decodeUnknownSync(Policy);
const decodeFilter = Schema.decodeUnknownSync(Filter);
const decodeDetails = Schema.decodeUnknownSync(Details);

/**
 * The cookie store a capability reaches once its policy has allowed the call. `native` supplies an
 * acquired session's store; a test supplies its own. `R` is whatever that implementation requires,
 * so the policy above it stays free of any runtime requirement of its own.
 */
export interface Core<R> {
  readonly get: (filter: Filter) => Effect.Effect<ReadonlyArray<Cookie>, SewedError, R>;
  readonly set: (details: Details) => Effect.Effect<void, SewedError, R>;
  readonly remove: (url: string, name: string) => Effect.Effect<void, SewedError, R>;
  readonly flush: Effect.Effect<void, SewedError, R>;
  readonly changes: Stream.Stream<Change, SewedError, R>;
}

/**
 * The cookie operations a capability serves, each one already behind the policy. The policy checks
 * URLs and filters the change stream without changing any signature, so this is the core's shape
 * exactly. One declaration, so the two cannot drift.
 */
export type Operations<R> = Core<R>;

/**
 * Compiles the origin policy once and returns operations that check every URL before the core
 * runs. This is the only place the cookie rules live, so the native Layer, a served renderer call,
 * and the memory Layer cannot drift apart. Reads and writes need a URL inside the policy, the
 * change stream only carries cookies whose domain belongs to a policy origin, and flushing asks
 * the policy nothing. An invalid policy fails here, while the Layer is building.
 */
export const operations = <R>(
  policy: Policy,
  core: Core<R>,
): Effect.Effect<Operations<R>, SewedError> =>
  Effect.map(
    decoded("Invalid cookie policy", () =>
      decodePolicy(policy).map((rule) => ({
        matches: compile(rule),
        host: new URL(rule.origin).hostname.toLowerCase(),
      })),
    ),
    (rules) => {
      const allowedUrl = (raw: string | undefined) =>
        Effect.suspend(() => {
          const url = raw === undefined ? null : URL.parse(raw);
          return url !== null && rules.some((rule) => rule.matches(url))
            ? Effect.succeed(url.href)
            : Effect.fail(protocolError("Cookie URL is outside the capability's policy"));
        });
      const allowedCookie = (cookie: Cookie) => {
        const domain = (cookie.domain ?? "").replace(/^\./, "").toLowerCase();
        return (
          domain !== "" &&
          rules.some(
            (rule) =>
              rule.host === domain ||
              (cookie.hostOnly !== true && rule.host.endsWith(`.${domain}`)),
          )
        );
      };
      return {
        get: (filter) =>
          Effect.flatMap(
            decoded("Invalid cookie filter", () => decodeFilter(filter)),
            (value) => Effect.andThen(allowedUrl(value.url), () => core.get(value)),
          ),
        set: (details) =>
          Effect.flatMap(
            decoded("Invalid cookie details", () => decodeDetails(details)),
            (value) => Effect.andThen(allowedUrl(value.url), () => core.set(value)),
          ),
        remove: (url, name) => Effect.andThen(allowedUrl(url), () => core.remove(url, name)),
        flush: core.flush,
        changes: Stream.filter(core.changes, (change) => allowedCookie(change.cookie)),
      };
    },
  );
