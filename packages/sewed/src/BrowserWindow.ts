import { windows } from "./internal/Handles.ts";
import type { Handle as ContentsPopupsHandle } from "./internal/ContentsPopups.ts";
import type { Handle as ContentsWebviewsHandle } from "./internal/ContentsWebviews.ts";
import { BrowserWindow as NativeWindow, session as nativeSession } from "electron";
import { Deferred, Effect, Schema } from "effect";
import type { Scope } from "effect";
import { preloadPath } from "./PreloadPath.ts";
import { Declaration } from "./Automation.ts";
import { make as contentsAutomationMake } from "./internal/ContentsAutomation.ts";
import { resolve as sessionResolve, fromNative } from "./internal/Session.ts";
import type { Handle as SessionHandle } from "./internal/Session.ts";
import type {
  Options as WindowOptions,
  Parent,
  AttachOptions as WindowAttachOptions,
} from "./internal/Window.ts";
import {
  nativeOptions,
  make as windowMake,
  toPublic,
  register as windowRegister,
  isOpen,
} from "./internal/Window.ts";
import { decoded } from "./internal/WebContentsCore.ts";
import { MainContext } from "./RuntimeContext.ts";
import { SewedError } from "./SewedError.ts";
import { dialogs } from "./internal/Dialog.ts";
import { menus } from "./internal/Menu.ts";

const decodeBoolean = Schema.decodeUnknownSync(Schema.Boolean);
const decodeAutomation = Schema.decodeUnknownSync(Declaration);

export interface Options<A extends Declaration = Record<never, never>> extends WindowOptions {
  readonly session?: SessionHandle;
  /** Whether Chromium throttles timers and animations while the window is hidden or occluded. */
  readonly backgroundThrottling?: boolean;
  /**
   * Renders the page offscreen: nothing is drawn in a window, and `webContents.frames` delivers
   * each frame instead.
   */
  readonly offscreen?: boolean;
  /**
   * Lets the page use `<webview>`. Each attachment is still denied unless a
   * `Decidables.WebContents.WebviewAttach` decider allows it.
   */
  readonly webviewTag?: boolean;
  /** Another Sewed window; with `modal: true` this window blocks it. */
  readonly parent?: Parent;
  /**
   * Automation for development tooling, declared by the composition that creates the window.
   * Undeclared members do not exist on the handle, so a composition that omits it has none.
   */
  readonly automation?: A;
}

export type AttachOptions = WindowAttachOptions;
/** A `<webview>` a window's page attached, as the owned handle `webContents.webviews` delivers. */
export type Webview = ContentsWebviewsHandle;
/** A window a page opened with `window.open`, as the owned handle `webContents.popups` delivers. */
export type Popup = ContentsPopupsHandle;

const create = <const A extends Declaration>(options: Options<A>) =>
  Effect.gen(function* () {
    yield* MainContext;
    const {
      session,
      parent,
      backgroundThrottling,
      offscreen,
      webviewTag,
      automation,
      ...settings
    } = options;
    const throttling =
      backgroundThrottling === undefined
        ? undefined
        : yield* decoded("Invalid background throttling", () =>
            decodeBoolean(backgroundThrottling),
          );
    const allowsWebviews =
      webviewTag === undefined
        ? false
        : yield* decoded("Invalid webview flag", () => decodeBoolean(webviewTag));
    const rendersOffscreen =
      offscreen === undefined
        ? false
        : yield* decoded("Invalid offscreen flag", () => decodeBoolean(offscreen));
    if (automation !== undefined) {
      yield* decoded("Invalid window automation", () => decodeAutomation(automation));
    }
    const native = yield* Effect.try({
      try: () =>
        new NativeWindow({
          ...nativeOptions(settings, parent),
          webPreferences: {
            preload: preloadPath(),
            contextIsolation: true,
            sandbox: true,
            nodeIntegration: false,
            ...(throttling === undefined ? null : { backgroundThrottling: throttling }),
            ...(rendersOffscreen ? { offscreen: true } : null),
            ...(allowsWebviews ? { webviewTag: true } : null),
            session: sessionResolve(
              session === undefined ? fromNative(nativeSession.defaultSession) : session,
            ),
          },
        }),
      catch: (cause) =>
        cause instanceof SewedError
          ? cause
          : new SewedError({ code: "Native", message: "Could not create window", cause }),
    });
    const common = yield* windowMake(native, native.webContents).pipe(
      Effect.onError(() =>
        Effect.sync(() => {
          if (!native.isDestroyed()) {
            native.destroy();
          }
        }),
      ),
    );
    const contents = common.webContents;
    if (contents === undefined) {
      return yield* new SewedError({
        code: "Native",
        message: "BrowserWindow WebContents was not created",
      });
    }
    const fenced = contentsAutomationMake(automation, native.webContents, {
      isClosed: () => native.isDestroyed() || Deferred.isDoneUnsafe(common.closed),
      closedError: () => new SewedError({ code: "Closed", message: "Window is closed" }),
    });
    yield* Effect.addFinalizer(() => Effect.sync(fenced.release));
    const handle = {
      ...toPublic(common),
      webContents: contents,
      dialog: dialogs(native, common.closed),
      menu: menus(native),
      automation: fenced.automation,
    };
    windowRegister(handle, native);
    return handle;
  });

type HandleShape<A extends Declaration = Record<never, never>> = Effect.Success<
  ReturnType<typeof create<A>>
>;

/** Handle for an acquired native `BrowserWindow`. */
export interface Handle<A extends Declaration = Record<never, never>> extends HandleShape<A> {
  /** The identifier used by App.window. */
  id: HandleShape<A>["id"];
}

export const make = <const A extends Declaration = Record<never, never>>(
  options: Options<A> = {},
): Effect.Effect<Handle<A>, SewedError, MainContext | Scope.Scope> =>
  Effect.tap(create(options), (handle) => {
    // Findable by id through `App.window` for as long as its scope holds it.
    const unpublish = windows.publish(handle.id, handle, () => !isOpen(handle));
    return Effect.addFinalizer(() => Effect.sync(unpublish));
  });
