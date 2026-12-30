import type { Layer } from "effect";
import { Effect, Stream } from "effect";
import { capability } from "../Cookie.ts";
import type { Cookie, Change, Policy } from "../Cookie.ts";
import type { SewedError } from "../SewedError.ts";
import { memory as capabilityMemoryMemory } from "./CapabilityMemory.ts";
import type { Recorder } from "./CapabilityMemory.ts";
import { operations as cookiePolicyOperations } from "./CookiePolicy.ts";
import type { Core } from "./CookiePolicy.ts";

const stored: Cookie = {
  name: "session",
  value: "1",
  domain: "app.example",
  sameSite: "lax",
};
const foreign: Cookie = {
  name: "other",
  value: "2",
  domain: "other.example",
  sameSite: "lax",
};
const changes: ReadonlyArray<Change> = [
  { cookie: stored, cause: "explicit", removed: false },
  { cookie: foreign, cause: "explicit", removed: true },
];

// A core that stands in for a session's cookie store, including a change it must filter out. The
// policy above it is the very code the native Layer runs, so a test meets the rules a renderer
// would, without acquiring a session.
const core: Core<never> = {
  get: () => Effect.succeed([stored]),
  set: () => Effect.void,
  remove: () => Effect.void,
  flush: Effect.void,
  changes: Stream.fromIterable(changes),
};

/**
 * The cookie capability for tests: the same policy `Cookies.native` carries, no session and no
 * Electron, and a recorder listing the calls. An invalid policy still fails as the Layer builds.
 */
export const memory = (policy: Policy): Layer.Layer<typeof capability | Recorder, SewedError> =>
  capabilityMemoryMemory(capability, (implement) =>
    implement(
      Effect.map(cookiePolicyOperations(policy, core), (operations) => ({
        get: ({ filter }) => operations.get(filter),
        set: ({ details }) => operations.set(details),
        remove: ({ url, name }) => operations.remove(url, name),
        flush: () => operations.flush,
        changes: () => operations.changes,
      })),
    ),
  );
