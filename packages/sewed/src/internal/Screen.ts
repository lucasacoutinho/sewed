import { screen } from "electron";
import { Cause, Effect, Queue, Schema, Stream } from "effect";
import { MainContext } from "../RuntimeContext.ts";
import { Point as ScreenPoint, Bounds as ScreenBounds } from "../Screen.ts";
import type { Display as ScreenDisplay, Change as ScreenChange } from "../Screen.ts";
import { SewedError } from "../SewedError.ts";
import { only } from "./Platform.ts";
export { Bounds, Change, Display, Point } from "../Screen.ts";

const decodePoint = Schema.decodeUnknownSync(ScreenPoint);
const decodeBounds = Schema.decodeUnknownSync(ScreenBounds);

const operation = <A>(run: () => A): Effect.Effect<A, SewedError, MainContext> =>
  Effect.andThen(
    MainContext,
    Effect.try({
      try: run,
      catch: (cause) =>
        cause instanceof SewedError
          ? cause
          : new SewedError({ code: "Native", message: "Screen operation failed", cause }),
    }),
  );

const display = (value: Electron.Display): ScreenDisplay => ({
  id: value.id,
  label: value.label,
  bounds: { ...value.bounds },
  workArea: { ...value.workArea },
  scaleFactor: value.scaleFactor,
  rotation: value.rotation,
  internal: value.internal,
});

export const displays: Effect.Effect<
  ReadonlyArray<ScreenDisplay>,
  SewedError,
  MainContext
> = operation(() => screen.getAllDisplays().map(display));

export const primary = operation(() => display(screen.getPrimaryDisplay()));

export const cursor: Effect.Effect<ScreenPoint, SewedError, MainContext> = operation(() => ({
  ...screen.getCursorScreenPoint(),
}));

export const nearest = (point: ScreenPoint) =>
  operation(() => display(screen.getDisplayNearestPoint(decodePoint(point))));

export const matching = (bounds: ScreenBounds) =>
  operation(() => display(screen.getDisplayMatching(decodeBounds(bounds))));

const converted = (convert: (point: Electron.Point) => Electron.Point) => (point: ScreenPoint) =>
  Effect.andThen(
    Effect.try({
      try: () => decodePoint(point),
      catch: (cause) => new SewedError({ code: "Protocol", message: "Invalid point", cause }),
    }),
    (value): Effect.Effect<ScreenPoint, SewedError, MainContext> =>
      operation(() => {
        only(["win32", "linux"], "Point conversion");
        return { ...convert(value) };
      }),
  );

/**
 * Converts a point in device-independent pixels to the screen's physical pixels, on Linux and
 * Windows, where the two differ on a scaled display.
 */
export const dipToScreenPoint = converted((point) => screen.dipToScreenPoint(point));

/** Converts a point in the screen's physical pixels to device-independent pixels. */
export const screenToDipPoint = converted((point) => screen.screenToDipPoint(point));

const convertedRect =
  (convert: (rect: Electron.Rectangle) => Electron.Rectangle) => (bounds: ScreenBounds) =>
    Effect.andThen(
      Effect.try({
        try: () => decodeBounds(bounds),
        catch: (cause) => new SewedError({ code: "Protocol", message: "Invalid bounds", cause }),
      }),
      (value): Effect.Effect<ScreenBounds, SewedError, MainContext> =>
        operation(() => {
          only(["win32"], "Rectangle conversion");
          return { ...convert(value) };
        }),
    );

/** Converts a rectangle in device-independent pixels to the screen's physical pixels, on Windows. */
export const dipToScreenRect = convertedRect((rect) => screen.dipToScreenRect(null, rect));

/** Converts a rectangle in the screen's physical pixels to device-independent pixels, on Windows. */
export const screenToDipRect = convertedRect((rect) => screen.screenToDipRect(null, rect));

export const changes: Stream.Stream<ScreenChange, SewedError, MainContext> = Stream.callback<
  ScreenChange,
  SewedError,
  MainContext
>(
  (queue) => {
    const offer = (change: ScreenChange) => {
      if (!Queue.offerUnsafe(queue, change)) {
        Queue.failCauseUnsafe(
          queue,
          Cause.fail(new SewedError({ code: "Limit", message: "Screen event queue is full" })),
        );
      }
    };
    const onAdded = (_event: Electron.Event, value: Electron.Display) => {
      offer({ kind: "added", display: display(value) });
    };
    const onRemoved = (_event: Electron.Event, value: Electron.Display) => {
      offer({ kind: "removed", display: display(value) });
    };
    const onMetrics = (_event: Electron.Event, value: Electron.Display, metrics: Array<string>) => {
      offer({ kind: "metrics", display: display(value), metrics: [...metrics] });
    };
    return Effect.gen(function* () {
      yield* MainContext;
      yield* Effect.acquireRelease(
        operation(() => screen.on("display-added", onAdded)),
        () =>
          Effect.sync(() => {
            screen.off("display-added", onAdded);
          }),
      );
      yield* Effect.acquireRelease(
        operation(() => screen.on("display-removed", onRemoved)),
        () =>
          Effect.sync(() => {
            screen.off("display-removed", onRemoved);
          }),
      );
      yield* Effect.acquireRelease(
        operation(() => screen.on("display-metrics-changed", onMetrics)),
        () =>
          Effect.sync(() => {
            screen.off("display-metrics-changed", onMetrics);
          }),
      );
    }).pipe(Effect.catchCause((cause) => Queue.failCause(queue, cause)));
  },
  { bufferSize: 128 },
);
