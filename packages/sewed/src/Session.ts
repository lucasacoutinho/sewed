import { isAbsolute } from "node:path";
import { session } from "electron";
import { Effect } from "effect";
import { MainContext } from "./RuntimeContext.ts";
import { SewedError } from "./SewedError.ts";
import { fromNative, partitionKey, decodePartition } from "./internal/Session.ts";
import type { Partition as NativePartition, Handle } from "./internal/Session.ts";

export type { Handle, Partition } from "./internal/Session.ts";
export type { Handle as Cookies } from "./internal/Cookies.ts";
export type { SpellChecker } from "./internal/SessionSettings.ts";
export type { ServiceWorkers } from "./internal/ServiceWorkers.ts";

const acquire = (run: () => Electron.Session): Effect.Effect<Handle, SewedError, MainContext> =>
  Effect.andThen(
    MainContext,
    Effect.try({
      try: () => fromNative(run()),
      catch: (cause) =>
        new SewedError({ code: "Native", message: "Could not acquire browser session", cause }),
    }),
  );

/**
 * Selects a native browser session by kind and name. Every session query, setting, observer, and
 * policy door lives on the returned handle.
 */
export const fromPartition = (
  partition: NativePartition,
): Effect.Effect<Handle, SewedError, MainContext> =>
  acquire(() => session.fromPartition(partitionKey(decodePartition(partition))));

/**
 * A persistent session stored at an absolute directory of the application's choosing, instead of
 * under the user data directory by partition name. `cache: false` keeps its HTTP cache off disk.
 */
export const fromPath = (
  directory: string,
  options: { readonly cache?: boolean } = {},
): Effect.Effect<Handle, SewedError, MainContext> =>
  Effect.andThen(
    Effect.try({
      try: () => {
        if (typeof directory !== "string" || !isAbsolute(directory)) {
          throw new SewedError({ code: "Protocol", message: "Session path must be absolute" });
        }
        if (options.cache !== undefined && typeof options.cache !== "boolean") {
          throw new SewedError({ code: "Protocol", message: "Invalid session cache flag" });
        }
        return directory;
      },
      catch: (cause) =>
        cause instanceof SewedError
          ? cause
          : new SewedError({ code: "Protocol", message: "Invalid session path", cause }),
    }),
    (value) =>
      acquire(() =>
        session.fromPath(value, options.cache === undefined ? undefined : { cache: options.cache }),
      ),
  );

export const defaultSession: Effect.Effect<Handle, SewedError, MainContext> = acquire(
  () => session.defaultSession,
);
