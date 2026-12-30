import type { View as NativeView, WebContentsView } from "electron";
import { Cause, Deferred, Effect, Exit, Schema, Scope } from "effect";
import type { Stream } from "effect";
import { generateInstanceId } from "../InstanceId.ts";
import { MainContext } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import { Bounds as BoundsSchema } from "./Geometry.ts";
import { fromEmitter } from "./Observation.ts";
import { protocolError } from "./ProtocolError.ts";
import { nativeError } from "./NativeOperation.ts";

type Bounds = BoundsSchema;

export const viewIdentity: unique symbol = Symbol("sewed/ViewHandle");

/** Any Sewed view handle; windows and container views attach these. */
export interface Attachable {
  readonly [viewIdentity]: true;
  readonly id: string;
}

export interface AttachOptions {
  readonly bounds: Bounds;
  readonly visible?: boolean;
}

/** One-shot: `attachment.current`'s own answer, read fresh from the native view at the callback. */
export interface AttachmentSnapshot {
  readonly bounds: Bounds;
  readonly visible: boolean;
}

export interface Attachment {
  /** Fresh read of the native view's current bounds and visibility. */
  readonly current: Effect.Effect<AttachmentSnapshot, SewedError, MainContext>;
  readonly setBounds: (bounds: Bounds) => Effect.Effect<void, SewedError, MainContext>;
  readonly setVisible: (visible: boolean) => Effect.Effect<void, SewedError, MainContext>;
  /** The view's bounds each time they change, whoever changed them. */
  readonly boundsChanges: Stream.Stream<Bounds, SewedError, MainContext>;
  /** Blurs what is behind the view by a radius in pixels; zero removes the blur. */
  readonly setBackgroundBlur: (radius: number) => Effect.Effect<void, SewedError, MainContext>;
  /** Draws this attachment above its siblings by reordering it to the topmost position. */
  readonly raise: Effect.Effect<void, SewedError, MainContext>;
  readonly detach: Effect.Effect<void, SewedError, MainContext>;
}

interface NativeAttachment extends Attachment {
  readonly detachNative: () => void;
  readonly closeView: () => Effect.Effect<void, never, never>;
}

/** Private state behind every view handle; `isDestroyed` reports the native object's own death. */
export interface State {
  readonly native: NativeView;
  readonly lifetime: Scope.Closeable;
  readonly isDestroyed: () => boolean;
  phase: "Open" | "Closing" | "Closed";
  /** Where the view sits now, as the one thing its own closure needs: a way to leave. */
  attachment: { readonly detachNative: () => void } | undefined;
}

const states = new WeakMap<object, State>();
export const register = (handle: Attachable, state: State): void => {
  states.set(handle, state);
};

const decodeBounds = Schema.decodeUnknownSync(BoundsSchema);
const decodeVisible = Schema.decodeUnknownSync(Schema.Boolean);
const decodeAttachOptions = Schema.decodeUnknownSync(
  Schema.Struct({ bounds: BoundsSchema, visible: Schema.optionalKey(Schema.Boolean) }),
);

const closedError = (message: string) => new SewedError({ code: "Closed", message });
const limitError = (message: string) => new SewedError({ code: "Limit", message });

const stateOf = (handle: Attachable): State => {
  const state = states.get(handle);
  if (state === undefined) {
    throw protocolError("View was not created by Sewed");
  }
  return state;
};
const attachmentBounds = (bounds: Bounds): Bounds => {
  try {
    return decodeBounds(bounds);
  } catch (error) {
    throw protocolError("Invalid view bounds", error);
  }
};
const decodeBlurRadius = Schema.decodeUnknownSync(
  Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)),
);
const decodeBlur = (radius: number): number => {
  try {
    return decodeBlurRadius(radius);
  } catch (error) {
    throw protocolError("Invalid blur radius", error);
  }
};

const attachmentVisible = (visible: boolean): boolean => {
  try {
    return decodeVisible(visible);
  } catch (error) {
    throw protocolError("Invalid view visibility", error);
  }
};

const operation = <A>(
  state: State,
  isCurrent: () => boolean,
  run: () => A,
): Effect.Effect<A, SewedError, MainContext> =>
  Effect.andThen(
    MainContext,
    Effect.try({
      try: () => {
        if (state.phase !== "Open" || state.isDestroyed() || !isCurrent()) {
          throw closedError("View attachment is closed");
        }
        return run();
      },
      catch: (cause) =>
        cause instanceof SewedError
          ? cause
          : nativeError("View attachment operation failed", cause),
    }),
  );

/** Adds a view under a native parent view; the returned record detaches or closes it. */
const attachNative = (
  handle: Attachable,
  parentView: NativeView,
  parentState: () => ParentState,
  bounds: Bounds,
  visible: boolean,
  onDetached: () => void,
): Effect.Effect<NativeAttachment, SewedError, MainContext> =>
  Effect.gen(function* () {
    yield* MainContext;
    const state = yield* Effect.try({
      try: () => stateOf(handle),
      catch: (cause) =>
        cause instanceof SewedError ? cause : protocolError("Could not resolve view handle", cause),
    });
    const nextBounds = yield* Effect.try({
      try: () => attachmentBounds(bounds),
      catch: (cause) =>
        cause instanceof SewedError ? cause : protocolError("Invalid view bounds", cause),
    });
    const nextVisible = yield* Effect.try({
      try: () => attachmentVisible(visible),
      catch: (cause) =>
        cause instanceof SewedError ? cause : protocolError("Invalid view visibility", cause),
    });
    if (state.phase !== "Open" || state.isDestroyed()) {
      return yield* closedError("View is closed");
    }
    if (state.attachment !== undefined) {
      return yield* protocolError("View is already attached to a parent");
    }
    if (parentState() !== "open") {
      return yield* closedError("Parent is closed");
    }

    let detached = false;
    const detachNative = () => {
      if (detached) {
        return;
      }
      detached = true;
      try {
        if (parentState() !== "destroyed") {
          parentView.removeChildView(state.native);
        }
      } finally {
        if (state.attachment?.detachNative === detachNative) {
          state.attachment = undefined;
        }
        onDetached();
      }
    };
    const isCurrent = () =>
      !detached && parentState() === "open" && state.attachment?.detachNative === detachNative;
    const record: NativeAttachment = {
      current: operation(state, isCurrent, (): AttachmentSnapshot => ({
        bounds: state.native.getBounds(),
        visible: state.native.getVisible(),
      })),
      setBounds: (value) =>
        operation(state, isCurrent, () => {
          state.native.setBounds(attachmentBounds(value));
        }),
      setVisible: (value) =>
        operation(state, isCurrent, () => {
          state.native.setVisible(attachmentVisible(value));
        }),
      boundsChanges: fromEmitter<Bounds>("View bounds", () => state.native, [
        ["bounds-changed", (): Bounds => ({ ...state.native.getBounds() })],
      ]),
      setBackgroundBlur: (radius) =>
        operation(state, isCurrent, () => {
          state.native.setBackgroundBlur(decodeBlur(radius));
        }),
      raise: operation(state, isCurrent, () => {
        parentView.addChildView(state.native);
      }),
      detach: Effect.andThen(
        MainContext,
        Effect.try({
          try: detachNative,
          catch: (cause) => nativeError("Could not detach view", cause),
        }),
      ),
      detachNative,
      closeView: () => Scope.close(state.lifetime, Exit.void),
    };
    // Native calls that throw synchronously, adapted here at the runtime edge.
    // @effect-diagnostics-next-line tryCatchInEffectGen:off
    try {
      parentView.addChildView(state.native);
      state.native.setBounds(nextBounds);
      state.native.setVisible(nextVisible);
    } catch (error) {
      // @effect-diagnostics-next-line tryCatchInEffectGen:off
      try {
        detachNative();
      } catch {
        // The failed native operation is the primary error; the wrapper state is cleared above.
      }
      return yield* nativeError("Could not attach view", error);
    }
    state.attachment = record;
    return record;
  });

/**
 * Where a parent stands: `closed` takes no new attachment but still has a native view to detach
 * children from; `destroyed` has none left to touch.
 */
export type ParentState = "open" | "closed" | "destroyed";

/** Owns the attachments of one parent: caller scopes detach, parent closure closes the views. */
export const makeParent = (parent: {
  readonly view: () => NativeView;
  readonly state: () => ParentState;
}) => {
  interface Active {
    readonly native: NativeAttachment;
    readonly scope: Scope.Closeable;
  }
  const attachments = new Set<Active>();
  const closeAll = Effect.gen(function* () {
    let failure: Cause.Cause<never> = Cause.empty;
    // Closing a view detaches it, which removes it from the set.
    const open = [...attachments];
    for (const attachment of open) {
      const result = yield* Effect.exit(
        Effect.ensuring(attachment.native.closeView(), Scope.close(attachment.scope, Exit.void)),
      );
      if (result._tag === "Failure") {
        failure = Cause.combine(failure, result.cause);
      }
    }
    if (failure.reasons.length > 0) {
      return yield* Effect.failCause(failure);
    }
  });
  const attach = (
    view: Attachable,
    options: AttachOptions,
  ): Effect.Effect<Attachment, SewedError, MainContext | Scope.Scope> =>
    Effect.gen(function* () {
      yield* MainContext;
      const caller = yield* Effect.scope;
      const settings = yield* Effect.try({
        try: () => decodeAttachOptions(options),
        catch: (cause) => protocolError("Invalid view attachment", cause),
      });
      if (parent.state() !== "open") {
        return yield* closedError("Parent is closed");
      }
      const attachmentScope = yield* Scope.fork(caller);
      return yield* Effect.gen(function* () {
        // Native callbacks run their Effects with the services this program was given.
        const surrounding = yield* Effect.context<never>();
        const own: { attached?: Active } = {};
        let attachmentScopeClosing = false;
        const native = yield* attachNative(
          view,
          parent.view(),
          parent.state,
          settings.bounds,
          settings.visible ?? true,
          () => {
            if (own.attached !== undefined) {
              attachments.delete(own.attached);
              if (!attachmentScopeClosing) {
                Effect.runForkWith(surrounding)(Scope.close(attachmentScope, Exit.void));
              }
            }
          },
        );
        const attached: Active = { native, scope: attachmentScope };
        own.attached = attached;
        attachments.add(attached);
        yield* Scope.addFinalizer(
          attachmentScope,
          Effect.sync(() => {
            attachmentScopeClosing = true;
            try {
              native.detachNative();
            } finally {
              attachmentScopeClosing = false;
            }
          }),
        );
        const attachment: Attachment = {
          current: native.current,
          setBounds: native.setBounds,
          setVisible: native.setVisible,
          boundsChanges: native.boundsChanges,
          setBackgroundBlur: native.setBackgroundBlur,
          raise: native.raise,
          detach: Effect.ensuring(native.detach, Scope.close(attachmentScope, Exit.void)),
        };
        return attachment;
      }).pipe(Effect.onError(() => Scope.close(attachmentScope, Exit.void)));
    });
  return { attach, closeAll };
};

const detachOnClose = (state: State) => {
  try {
    state.attachment?.detachNative();
  } catch {
    // detachNative clears the attachment in finally, even if its parent is already gone.
  }
};

/** Install native cleanup before acquiring the document services. Observe destruction
 * after acquiring them, so the view detaches before the services and native contents close. */
export const contentsLifecycle = (
  native: WebContentsView,
  lifetime: Scope.Closeable,
  closeError: string,
) =>
  Effect.gen(function* () {
    const contents = native.webContents;
    const surrounding = yield* Effect.context<never>();
    const closed = yield* Deferred.make<void>();
    const state: State = {
      native,
      lifetime,
      phase: "Open",
      isDestroyed: () => contents.isDestroyed(),
      attachment: undefined,
    };
    let closing: Promise<void> | undefined;
    const closeNative = (): Promise<void> => {
      if (closing) {
        return closing;
      }
      if (contents.isDestroyed()) {
        return Promise.resolve();
      }
      closing = new Promise<void>((resolve, reject) => {
        const done = () => resolve();
        contents.once("destroyed", done);
        try {
          contents.close();
        } catch (error) {
          contents.off("destroyed", done);
          reject(error);
        }
      }).catch((error: unknown) => {
        closing = undefined;
        throw error;
      });
      return closing;
    };
    yield* Scope.addFinalizer(lifetime, Effect.promise(closeNative));

    const onDestroyed = () => {
      const previous = state.phase;
      if (previous === "Closed") {
        return;
      }
      state.phase = "Closed";
      detachOnClose(state);
      Deferred.doneUnsafe(closed, Effect.void);
      if (previous === "Open") {
        Effect.runForkWith(surrounding)(Scope.close(lifetime, Exit.void));
      }
    };
    const observe = Effect.gen(function* () {
      contents.once("destroyed", onDestroyed);
      yield* Scope.addFinalizer(
        lifetime,
        Effect.sync(() => {
          if (state.phase === "Open") {
            state.phase = "Closing";
          }
          detachOnClose(state);
          if (contents.isDestroyed()) {
            contents.off("destroyed", onDestroyed);
          }
        }),
      );
    });
    return {
      state,
      observe,
      onDestroyed,
      closed,
      close: Effect.gen(function* () {
        yield* MainContext;
        yield* Effect.tryPromise({
          try: closeNative,
          catch: (cause) => nativeError(closeError, cause),
        });
        yield* Scope.close(lifetime, Exit.void);
      }),
      awaitClosed: Effect.andThen(MainContext, Deferred.await(closed)),
    };
  });

/** Plain views have no native destruction event. Their scope completes the transition. */
export const lifecycle = <N extends NativeView>(native: N, isDestroyed: () => boolean) =>
  Effect.gen(function* () {
    yield* MainContext;
    const parent = yield* Effect.scope;
    const lifetime = yield* Scope.fork(parent);
    const closed = yield* Deferred.make<void>();
    const state: State = {
      native,
      lifetime,
      isDestroyed,
      phase: "Open",
      attachment: undefined,
    };
    const id = yield* generateInstanceId();
    yield* Scope.addFinalizer(
      lifetime,
      Effect.sync(() => {
        state.phase = "Closing";
        detachOnClose(state);
        state.phase = "Closed";
        Deferred.doneUnsafe(closed, Effect.void);
      }),
    );
    const operation = <A>(run: () => A): Effect.Effect<A, SewedError, MainContext> =>
      Effect.andThen(
        MainContext,
        Effect.try({
          try: () => {
            if (state.phase !== "Open") {
              throw closedError("View is closed");
            }
            return run();
          },
          catch: (cause) =>
            cause instanceof SewedError ? cause : nativeError("View operation failed", cause),
        }),
      );
    return {
      id,
      state,
      lifetime,
      operation,
      close: Effect.andThen(MainContext, Scope.close(lifetime, Exit.void)),
      awaitClosed: Effect.andThen(MainContext, Deferred.await(closed)),
    };
  });

/** A color as Electron spells one; shared by every surface that paints a background. */
export const decodeColor = Schema.decodeUnknownSync(Schema.String.check(Schema.isMinLength(1)));
const decodeRadius = Schema.decodeUnknownSync(
  Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)),
);
const decodeOptions = Schema.decodeUnknownSync(
  Schema.Struct({
    backgroundColor: Schema.optionalKey(Schema.String.check(Schema.isMinLength(1))),
    borderRadius: Schema.optionalKey(Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0))),
    visible: Schema.optionalKey(Schema.Boolean),
  }),
);

export interface Options {
  readonly backgroundColor?: string;
  readonly borderRadius?: number;
  readonly visible?: boolean;
}

/** A container view: it attaches child views and is itself attachable. */
export interface Handle extends Attachable {
  readonly attach: (
    view: Attachable,
    options: AttachOptions,
  ) => Effect.Effect<Attachment, SewedError, MainContext | Scope.Scope>;
  readonly setBackgroundColor: (color: string) => Effect.Effect<void, SewedError, MainContext>;
  readonly setBorderRadius: (radius: number) => Effect.Effect<void, SewedError, MainContext>;
  readonly setVisible: (visible: boolean) => Effect.Effect<void, SewedError, MainContext>;
  readonly close: Effect.Effect<void, SewedError, MainContext>;
  readonly awaitClosed: Effect.Effect<void, never, MainContext>;
}

/**
 * Builds a container view's handle over an *already-constructed* native view: `View.make` (the
 * root module) is the only caller in production, and it is the one that does `new NativeView()`
 * — construction stays in the owning runtime, this module stays Electron-value-free, and a test
 * hands this a structural fake instead (`view.test.ts`).
 */
export const fromNative = (
  native: NativeView,
  options: Options = {},
): Effect.Effect<Handle, SewedError, MainContext | Scope.Scope> =>
  Effect.gen(function* () {
    yield* MainContext;
    const settings = yield* Effect.try({
      try: () => decodeOptions(options),
      catch: (cause) => protocolError("Invalid view options", cause),
    });
    yield* Effect.try({
      try: () => {
        if (settings.backgroundColor !== undefined) {
          native.setBackgroundColor(settings.backgroundColor);
        }
        if (settings.borderRadius !== undefined) {
          native.setBorderRadius(settings.borderRadius);
        }
        if (settings.visible !== undefined) {
          native.setVisible(settings.visible);
        }
      },
      catch: (cause) => nativeError("Could not apply view options", cause),
    });
    const base = yield* lifecycle(native, () => false);
    const children = makeParent({
      view: () => native,
      state: () => (base.state.phase !== "Open" ? "closed" : "open"),
    });
    yield* Scope.addFinalizer(
      base.lifetime,
      Effect.sync(() => {
        base.state.phase = "Closing";
      }).pipe(Effect.andThen(children.closeAll)),
    );
    const handle: Handle = {
      [viewIdentity]: true,
      id: base.id,
      attach: children.attach,
      setBackgroundColor: (color) =>
        base.operation(() => {
          native.setBackgroundColor(decodeColor(color));
        }),
      setBorderRadius: (radius) =>
        base.operation(() => {
          native.setBorderRadius(decodeRadius(radius));
        }),
      setVisible: (visible) =>
        base.operation(() => {
          native.setVisible(decodeVisible(visible));
        }),
      close: base.close,
      awaitClosed: base.awaitClosed,
    };
    register(handle, base.state);
    containers.add(handle);
    return handle;
  });

const containers = new WeakSet<object>();

/**
 * A window's root view, replaceable by a container view the program owns for a scope. Only a
 * container can be one: a root whose web contents is destroyed leaves the window holding a dead
 * view, and replacing that view takes the Electron process down (probed), while a container has
 * no web contents and lives exactly as long as its scope. The root that was there returns when
 * the scope closes or the view does.
 */
export const makeRoot = (window: {
  readonly get: () => NativeView;
  readonly set: (view: NativeView) => void;
  readonly state: () => ParentState;
}) => {
  let held: string | undefined;
  return {
    /** The Sewed id of the container that is the root now, or `null` for the window's own. */
    contentViewId: Effect.andThen(
      MainContext,
      Effect.sync((): string | null => held ?? null),
    ),
    setContentView: (view: Handle): Effect.Effect<void, SewedError, MainContext | Scope.Scope> =>
      Effect.andThen(
        MainContext,
        Effect.acquireRelease(
          Effect.try({
            try: () => {
              if (window.state() !== "open") {
                throw closedError("Window is closed");
              }
              const state = states.get(view);
              if (state === undefined || !containers.has(view)) {
                throw protocolError("A window's content view must be a Sewed container view");
              }
              if (state.phase !== "Open") {
                throw closedError("View is closed");
              }
              if (state.attachment !== undefined) {
                throw protocolError("View is already attached to a parent");
              }
              if (held !== undefined) {
                throw limitError("The window's content view is already replaced");
              }
              const previous = window.get();
              window.set(state.native);
              let left = false;
              const detachNative = () => {
                if (left) {
                  return;
                }
                left = true;
                held = undefined;
                if (state.attachment?.detachNative === detachNative) {
                  state.attachment = undefined;
                }
                if (window.state() !== "destroyed") {
                  window.set(previous);
                }
              };
              state.attachment = { detachNative };
              held = view.id;
              return detachNative;
            },
            catch: (cause) =>
              cause instanceof SewedError
                ? cause
                : nativeError("Could not set the window's content view", cause),
          }),
          (leave) => Effect.sync(leave),
        ),
      ),
  };
};
