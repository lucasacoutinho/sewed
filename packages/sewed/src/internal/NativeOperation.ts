import { Effect } from "effect";
import { MainContext } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";

export const nativeError = (message: string, cause: unknown) =>
  new SewedError({ code: "Native", message, cause });

// Native calls preserve failures already classified by the platform adapter.
export const operation = <A>(
  message: string,
  run: () => A,
): Effect.Effect<A, SewedError, MainContext> =>
  Effect.andThen(
    MainContext,
    Effect.try({
      try: run,
      catch: (cause) => (cause instanceof SewedError ? cause : nativeError(message, cause)),
    }),
  );
export const asynchronous = <A>(
  message: string,
  run: () => Promise<A>,
): Effect.Effect<A, SewedError, MainContext> =>
  Effect.andThen(
    MainContext,
    Effect.tryPromise({
      try: run,
      catch: (cause) => (cause instanceof SewedError ? cause : nativeError(message, cause)),
    }),
  );
