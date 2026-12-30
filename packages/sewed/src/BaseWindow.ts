import { BaseWindow as NativeBaseWindow } from "electron";
import { Effect, Schema } from "effect";
import type { Scope } from "effect";
import type {
  Options as WindowOptions,
  Parent,
  AttachOptions as WindowAttachOptions,
} from "./internal/Window.ts";
import { windows } from "./internal/Handles.ts";
import {
  nativeOptions,
  make as nativeMake,
  toPublic,
  register as nativeRegister,
  isOpen,
} from "./internal/Window.ts";
import { MainContext } from "./RuntimeContext.ts";
import { SewedError } from "./SewedError.ts";

export interface Options extends WindowOptions {
  /** Another Sewed window; with `modal: true` this window blocks it. */
  readonly parent?: Parent;
}

export type AttachOptions = WindowAttachOptions;

const create = (options: Options) =>
  Effect.gen(function* () {
    yield* MainContext;
    const native = yield* Effect.try({
      try: () => {
        const { parent, ...settings } = options;
        return new NativeBaseWindow(nativeOptions(settings, parent));
      },
      catch: (cause) =>
        cause instanceof SewedError
          ? cause
          : new SewedError({ code: "Native", message: "Could not create BaseWindow", cause }),
    });
    const handle = yield* nativeMake(native).pipe(
      Effect.onError(() =>
        Effect.sync(() => {
          if (!native.isDestroyed()) {
            native.destroy();
          }
        }),
      ),
    );
    const publicHandle = toPublic(handle);
    nativeRegister(publicHandle, native);
    return publicHandle;
  });

type HandleShape = Effect.Success<ReturnType<typeof create>>;

/** Handle for an acquired native `BaseWindow`. */
export interface Handle extends HandleShape {
  /** The identifier used by App.window. */
  id: HandleShape["id"];
}

export const make = (
  options: Options = {},
): Effect.Effect<Handle, SewedError, MainContext | Scope.Scope> =>
  Effect.tap(create(options), (handle) => {
    // Findable by id through `App.window` for as long as its scope holds it.
    const unpublish = windows.publish(handle.id, handle, () => !isOpen(handle));
    return Effect.addFinalizer(() => Effect.sync(unpublish));
  });

const decodeName = Schema.decodeUnknownSync(Schema.String.check(Schema.isMinLength(1)));

/**
 * Forgets the bounds and display mode persisted for the window of this `name`, so its next
 * creation starts from its options. Works for a browser window's name too.
 */
export const clearPersistedState = (name: string): Effect.Effect<void, SewedError, MainContext> =>
  Effect.andThen(
    Effect.try({
      try: () => decodeName(name),
      catch: (cause) => new SewedError({ code: "Protocol", message: "Invalid window name", cause }),
    }),
    (value) =>
      Effect.andThen(
        MainContext,
        Effect.try({
          try: () => NativeBaseWindow.clearPersistedState(value),
          catch: (cause) =>
            new SewedError({
              code: "Native",
              message: "Could not clear persisted window state",
              cause,
            }),
        }),
      ),
  );
