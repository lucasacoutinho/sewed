import { Effect, Schema } from "effect";
import type { Scope, Stream } from "effect";
import { SecondInstance } from "../Launch.ts";
import { SewedError } from "../SewedError.ts";
import { make as launchQueueMake } from "./LaunchQueue.ts";

/**
 * Another process already holds the single-instance lock. Electron forwarded this process's
 * arguments, working directory and claim data to it inside the lock request, so nothing is lost;
 * what remains is for the program to decide how this process exits.
 */
export class SecondaryInstance extends Schema.TaggedError<SecondaryInstance>()(
  "SecondaryInstance",
  {},
) {
  override get message(): string {
    return "Another process holds the single-instance lock; this launch was forwarded to it";
  }
}

export interface Options {
  /** A JSON object forwarded to the primary process when this one turns out to be secondary. */
  readonly data?: Schema.JsonObject;
}

/** The claimed single instance: the launches of later processes, for as long as the claim's scope lives. */
export interface Instance {
  readonly launches: Stream.Stream<SecondInstance, SewedError>;
}

type Listener = (
  event: unknown,
  argv: Array<string>,
  workingDirectory: string,
  additionalData: unknown,
) => void;

/** The slice of Electron's `app` a claim uses; `App.ts` hands this module the real one. */
export interface Native {
  requestSingleInstanceLock(data?: Schema.JsonObject): boolean;
  releaseSingleInstanceLock(): void;
  on(event: "second-instance", listener: Listener): void;
  off(event: "second-instance", listener: Listener): void;
}

const decodeData = Schema.decodeUnknownSync(Schema.JsonObject);
const decodeLaunch = Schema.decodeUnknownSync(SecondInstance);

/** Runs every step even when one throws, then throws the first failure. */
const runAll = (steps: ReadonlyArray<() => void>): void => {
  const [step, ...rest] = steps;
  if (step === undefined) {
    return;
  }
  try {
    step();
  } catch (error) {
    try {
      runAll(rest);
    } catch {
      // Only the first failure is reported.
    }
    throw error;
  }
  runAll(rest);
};

/**
 * The single-instance claim over one native `app`. One claim may be held at a time; a second
 * fails `Limit` rather than asking Electron, which would answer `true` to the holder and leave two
 * scopes believing they own one lock.
 */
export const make = (native: Native) => {
  let held = false;
  const claim = (
    options: Options = {},
  ): Effect.Effect<Instance, SewedError | SecondaryInstance, Scope.Scope> =>
    Effect.acquireRelease(
      Effect.suspend(
        (): Effect.Effect<
          { readonly instance: Instance; readonly release: () => void },
          SewedError | SecondaryInstance
        > => {
          if (held) {
            return Effect.fail(
              new SewedError({ code: "Limit", message: "The single instance is already claimed" }),
            );
          }
          let data: Schema.JsonObject;
          try {
            data = decodeData(options.data ?? {});
          } catch (error) {
            return Effect.fail(
              new SewedError({ code: "Protocol", message: "Invalid instance data", cause: error }),
            );
          }
          let primary: boolean;
          try {
            primary = native.requestSingleInstanceLock(data);
          } catch (error) {
            return Effect.fail(
              new SewedError({
                code: "Native",
                message: "Could not request the single-instance lock",
                cause: error,
              }),
            );
          }
          if (!primary) {
            return Effect.fail(new SecondaryInstance({}));
          }
          const queue = launchQueueMake("Second-instance launch", decodeLaunch);
          const listener: Listener = (_event, argv, workingDirectory, additionalData) =>
            queue.offer({
              arguments: argv,
              workingDirectory,
              additionalData: additionalData ?? null,
            });
          try {
            native.on("second-instance", listener);
          } catch (error) {
            native.releaseSingleInstanceLock();
            return Effect.fail(
              new SewedError({
                code: "Native",
                message: "Could not observe second instances",
                cause: error,
              }),
            );
          }
          held = true;
          return Effect.succeed({
            instance: { launches: queue.launches },
            // Every step runs even if an earlier one throws, and `held` always ends up false:
            // a broken `off` or `releaseSingleInstanceLock` must not leave the claim stuck forever.
            // The first failure still propagates, as the finalizer's own defect, once the state is
            // consistent.
            release: () =>
              runAll([
                () => native.off("second-instance", listener),
                queue.end,
                () => native.releaseSingleInstanceLock(),
                () => {
                  held = false;
                },
              ]),
          });
        },
      ),
      ({ release }) => Effect.sync(release),
    ).pipe(Effect.map(({ instance }) => instance));
  return { claim };
};
