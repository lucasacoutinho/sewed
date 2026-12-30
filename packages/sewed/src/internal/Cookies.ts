import type { Session } from "electron";
import { Effect, Schema } from "effect";
import type { Stream } from "effect";
import { Filter, Details } from "../Cookie.ts";
import type { Cookie, Change, Cause } from "../Cookie.ts";
import type { MainContext } from "../RuntimeContext.ts";
import type { SewedError } from "../SewedError.ts";
import { fromEmitter } from "./Observation.ts";
import { decoded } from "./ProtocolError.ts";
import { asynchronous } from "./NativeOperation.ts";

const decodeFilter = Schema.decodeUnknownSync(Filter);
const decodeDetails = Schema.decodeUnknownSync(Details);
const decodeUrl = Schema.decodeUnknownSync(Schema.String.check(Schema.isMinLength(1)));
const decodeName = Schema.decodeUnknownSync(Schema.String.check(Schema.isMinLength(1)));

export interface Handle {
  readonly get: (filter?: Filter) => Effect.Effect<ReadonlyArray<Cookie>, SewedError, MainContext>;
  readonly set: (details: Details) => Effect.Effect<void, SewedError, MainContext>;
  readonly remove: (url: string, name: string) => Effect.Effect<void, SewedError, MainContext>;
  readonly flush: Effect.Effect<void, SewedError, MainContext>;
  /** Every observer owns its listener and a queue of 128 changes; overflow fails it with `Limit`. */
  readonly changes: Stream.Stream<Change, SewedError, MainContext>;
}

const project = (cookie: Electron.Cookie): Cookie => ({
  name: cookie.name,
  value: cookie.value,
  sameSite: cookie.sameSite,
  ...(cookie.domain === undefined ? null : { domain: cookie.domain }),
  ...(cookie.hostOnly === undefined ? null : { hostOnly: cookie.hostOnly }),
  ...(cookie.path === undefined ? null : { path: cookie.path }),
  ...(cookie.secure === undefined ? null : { secure: cookie.secure }),
  ...(cookie.httpOnly === undefined ? null : { httpOnly: cookie.httpOnly }),
  ...(cookie.session === undefined ? null : { session: cookie.session }),
  ...(cookie.expirationDate === undefined ? null : { expirationDate: cookie.expirationDate }),
});

export const make = (native: Session): Handle => {
  return {
    get: (filter = {}) =>
      Effect.andThen(
        decoded("Invalid cookie filter", () => decodeFilter(filter)),
        (value) =>
          asynchronous("Could not read cookies", async () =>
            (await native.cookies.get(value)).map(project),
          ),
      ),
    set: (details) =>
      Effect.andThen(
        decoded("Invalid cookie details", () => decodeDetails(details)),
        (value) => asynchronous("Could not set cookie", () => native.cookies.set(value)),
      ),
    remove: (url, name) =>
      Effect.andThen(
        decoded("Invalid cookie reference", () => [decodeUrl(url), decodeName(name)] as const),
        ([target, key]) =>
          asynchronous("Could not remove cookie", () => native.cookies.remove(target, key)),
      ),
    flush: asynchronous("Could not flush cookies", () => native.cookies.flushStore()),
    changes: fromEmitter<Change>("Cookie", () => native.cookies, [
      [
        "changed",
        (_event: unknown, cookie: Electron.Cookie, cause: Cause, removed: boolean) => ({
          cookie: project(cookie),
          cause,
          removed,
        }),
      ],
    ]),
  };
};
