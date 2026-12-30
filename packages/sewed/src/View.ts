import { View as NativeView } from "electron";
import { Effect } from "effect";
import type { Scope } from "effect";
import { MainContext } from "./RuntimeContext.ts";
import { SewedError } from "./SewedError.ts";
import { fromNative } from "./internal/View.ts";
import type { Options as NativeOptions, Handle as NativeHandle } from "./internal/View.ts";

export type {
  Attachable,
  AttachOptions,
  Attachment,
  AttachmentSnapshot,
  Handle,
  Options,
} from "./internal/View.ts";

/** Acquires a native container view for the caller's scope. */
export const make = (
  options: NativeOptions = {},
): Effect.Effect<NativeHandle, SewedError, MainContext | Scope.Scope> =>
  Effect.andThen(
    MainContext,
    Effect.try({
      try: () => new NativeView(),
      catch: (cause) => new SewedError({ code: "Native", message: "Could not create view", cause }),
    }),
  ).pipe(Effect.flatMap((native) => fromNative(native, options)));
