import path from "node:path";
import { contentTracing } from "electron";
import { Effect, Schema } from "effect";
import type { Scope } from "effect";
import { Options as ContentTracingOptions } from "../ContentTracing.ts";
import type { BufferUsage as ContentTracingBufferUsage } from "../ContentTracing.ts";
import { MainContext } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import { make as tracingRecordingMake } from "./TracingRecording.ts";
import { nativeError } from "./NativeOperation.ts";

export { BufferUsage, Mode, NativeHeapProfiling, Options } from "../ContentTracing.ts";

const decodeOptions = Schema.decodeUnknownSync(ContentTracingOptions);
const recorder = tracingRecordingMake(contentTracing);

export const categories: Effect.Effect<
  ReadonlyArray<string>,
  SewedError,
  MainContext
> = Effect.andThen(
  MainContext,
  Effect.tryPromise({
    try: () => contentTracing.getCategories(),
    catch: (cause) => nativeError("Could not read trace categories", cause),
  }),
);

export const bufferUsage: Effect.Effect<ContentTracingBufferUsage, SewedError, MainContext> =
  Effect.andThen(
    MainContext,
    Effect.tryPromise({
      try: async () => {
        const usage = await contentTracing.getTraceBufferUsage();
        return { value: usage.value, percentage: usage.percentage };
      },
      catch: (cause) => nativeError("Could not read trace buffer usage", cause),
    }),
  );

export interface Handle {
  /** Stops recording and returns the trace file; a second stop fails with `Closed`. */
  readonly stop: Effect.Effect<string, SewedError, MainContext>;
}

/**
 * Records a Chromium trace for the scope's lifetime and writes it to an absolute path. Stop early
 * with `stop`; closing the scope stops a recording that is still running.
 */
export const record = (
  file: string,
  options: ContentTracingOptions = {},
): Effect.Effect<Handle, SewedError, MainContext | Scope.Scope> =>
  Effect.gen(function* () {
    yield* MainContext;
    const settings = yield* Effect.try({
      try: () => {
        if (!path.isAbsolute(file)) {
          throw new SewedError({ code: "Protocol", message: "Trace path must be absolute" });
        }
        return { file: path.resolve(file), ...decodeOptions(options) };
      },
      catch: (cause) =>
        cause instanceof SewedError
          ? cause
          : new SewedError({ code: "Protocol", message: "Invalid trace options", cause }),
    });
    const handle = yield* recorder.record(settings.file, {
      ...(settings.included === undefined ? null : { included_categories: [...settings.included] }),
      ...(settings.excluded === undefined ? null : { excluded_categories: [...settings.excluded] }),
      ...(settings.mode === undefined ? null : { recording_mode: settings.mode }),
      ...(settings.bufferKb === undefined ? null : { trace_buffer_size_in_kb: settings.bufferKb }),
      ...(settings.argumentFilter === undefined
        ? null
        : { enable_argument_filter: settings.argumentFilter }),
      ...(settings.nativeHeapProfiling === undefined
        ? null
        : { nativeHeapProfiling: { ...settings.nativeHeapProfiling } }),
    });
    return {
      stop: Effect.andThen(MainContext, handle.stop),
    };
  });
