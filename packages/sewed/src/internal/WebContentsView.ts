import * as Handles from "./Handles.ts";
import { WebContentsView as NativeWebContentsView, session as nativeSession } from "electron";
import { Effect, Exit, Schema, Scope } from "effect";
import { preloadPath } from "../PreloadPath.ts";
import { generateInstanceId } from "../InstanceId.ts";
import type * as Public from "../WebContentsView.ts";
import { MainContext } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import * as ContentsRegistry from "./ContentsRegistry.ts";
import * as Session from "./Session.ts";
import { type Attachable, contentsLifecycle, register, viewIdentity } from "./View.ts";
import { webContents } from "./WebContents.ts";
import { protocolError } from "./ProtocolError.ts";
import { decoded } from "./WebContentsCore.ts";

type Contents = Effect.Success<ReturnType<typeof webContents>>["contents"];

const decodeBoolean = Schema.decodeUnknownSync(Schema.Boolean);

export interface Handle extends Attachable {
  readonly webContents: Contents;
  readonly close: Effect.Effect<void, SewedError, MainContext>;
  readonly awaitClosed: Effect.Effect<void, never, MainContext>;
}

export const make = (
  options: Public.Options = {},
): Effect.Effect<Handle, SewedError, MainContext | Scope.Scope> =>
  Effect.gen(function* () {
    yield* MainContext;
    const { backgroundThrottling } = options;
    const throttling =
      backgroundThrottling === undefined
        ? undefined
        : yield* decoded("Invalid background throttling", () =>
            decodeBoolean(backgroundThrottling),
          );
    const parent = yield* Effect.scope;
    const lifetime = yield* Scope.fork(parent);
    const native = yield* Effect.try({
      try: () => {
        if (options.cloneOf !== undefined) {
          // The clone's preferences are its original's, which this module fixed when it made it.
          if (options.session !== undefined || throttling !== undefined)
            throw protocolError(
              "A cloned view takes its session and preferences from its original",
            );
          const original = Handles.contentsOfView(options.cloneOf);
          if (original === undefined)
            throw protocolError("The view to clone is not a Sewed WebContentsView");
          if (original.isDestroyed())
            throw new SewedError({ code: "Closed", message: "The view to clone is closed" });
          return new NativeWebContentsView({ webContents: original.clone() });
        }
        const session =
          options.session === undefined
            ? Session.fromNative(nativeSession.defaultSession)
            : options.session;
        return new NativeWebContentsView({
          webPreferences: {
            preload: preloadPath(),
            contextIsolation: true,
            sandbox: true,
            nodeIntegration: false,
            ...(throttling === undefined ? {} : { backgroundThrottling: throttling }),
            session: Session.resolve(session),
          },
        });
      },
      catch: (cause) =>
        cause instanceof SewedError
          ? cause
          : new SewedError({ code: "Native", message: "Could not create WebContentsView", cause }),
    }).pipe(Effect.onError(() => Scope.close(lifetime, Exit.void)));
    const nativeContents = native.webContents;
    const view = yield* contentsLifecycle(native, lifetime, "Could not close WebContentsView");

    return yield* Effect.gen(function* () {
      const { contents } = yield* webContents(nativeContents).pipe(Scope.provide(lifetime));
      yield* view.observe;
      const id = yield* generateInstanceId();
      const unregister = ContentsRegistry.register(nativeContents.id, id);
      yield* Scope.addFinalizer(lifetime, Effect.sync(unregister));
      const handle: Handle = {
        [viewIdentity]: true,
        id,
        webContents: contents,
        close: view.close,
        awaitClosed: view.awaitClosed,
      };
      register(handle, view.state);
      Handles.registerView(handle, nativeContents);
      yield* Scope.addFinalizer(
        lifetime,
        Effect.sync(Handles.contents.publish(id, contents, () => nativeContents.isDestroyed())),
      );
      if (nativeContents.isDestroyed()) view.onDestroyed();
      return handle;
    }).pipe(Effect.onError(() => Scope.close(lifetime, Exit.void)));
  });
