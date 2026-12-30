import {
  BrowserWindow,
  screen,
  WebContentsView as NativeWebContentsView,
  session as nativeSession,
} from "electron";
import { Deferred, Effect, Exit, Schema, Scope, Stream } from "effect";
import type { Declaration } from "../Automation.ts";
import { WebContents } from "../Decidables.ts";
import { sync } from "../Decision.ts";
import type { Handle as DownloadHandle } from "../Download.ts";
import type { Blocked } from "../WebContents.ts";
import { Settings as PublicSettings } from "../GuestView.ts";
import type {
  Handle as PublicHandle,
  WebRtcPolicy as PublicWebRtcPolicy,
  Options as PublicOptions,
} from "../GuestView.ts";
import { generateInstanceId } from "../InstanceId.ts";
import { MainContext } from "../RuntimeContext.ts";
import type { SewedError } from "../SewedError.ts";
import { register as contentsRegistryRegister } from "./ContentsRegistry.ts";
import { make as contentsAutomationMake } from "./ContentsAutomation.ts";
import type { NoDeclaration } from "./ContentsAutomation.ts";
import { install, observe } from "./ContentsDownloads.ts";
import type { Governor } from "./ContentsDownloads.ts";
import { hook } from "./ContentsBluetooth.ts";
import { install as contentsInputInstall } from "./ContentsInput.ts";
import { guestFallbacks } from "./ContentsPosture.ts";
import { make as registryMake } from "./DecisionRegistry.ts";
import type { Registry } from "./DecisionRegistry.ts";
import { nativeImageOf } from "./ImageSource.ts";
import { make as guestNavigationMake } from "./GuestNavigation.ts";
import { install as contentsPopupsInstall } from "./ContentsPopups.ts";
import type { Handle as ContentsPopupsHandle } from "./ContentsPopups.ts";
import { contents as handlesContents } from "./Handles.ts";
import { listen } from "./Observation.ts";
import { make as observersMake } from "./Observers.ts";
import { fromNative, resolve as sessionResolve } from "./Session.ts";
import { contentsLifecycle, register, viewIdentity } from "./View.ts";
import { core, decoded, nativeError, onFreshTask } from "./WebContentsCore.ts";
import type { Core } from "./WebContentsCore.ts";

export {
  HostPolicy,
  InputPolicy,
  Settings,
  WebRtcPolicy,
  capability,
  protocol,
} from "../GuestView.ts";
export type { Options } from "../GuestView.ts";
export { native } from "./GuestHost.ts";

/** A guest view handle whose web contents is the shared core; see the root `Handle`. */
export type Handle<A extends Declaration = NoDeclaration> = PublicHandle<
  A,
  Core,
  ContentsPopupsHandle
>;

const decodeSettings = Schema.decodeUnknownSync(PublicSettings);
const webRtcOf = (policy: PublicWebRtcPolicy) =>
  policy === "publicInterfaceOnly"
    ? "default_public_interface_only"
    : policy === "disableNonProxiedUdp"
      ? "disable_non_proxied_udp"
      : "default";

/**
 * Acquires a view for a page the application does not own: no preload, no bridge, a navigation
 * policy fixed at creation (`Navigation.Rules`: URL rules or match patterns), denied webviews,
 * decider-gated popups and downloads, and the automation declared here. The view lives until the
 * scope closes or `close` runs; it is never recreated.
 */
export const make = <const A extends Declaration = NoDeclaration>(
  options: PublicOptions<A>,
): Effect.Effect<Handle<A>, SewedError, MainContext | Scope.Scope> =>
  Effect.gen(function* () {
    yield* MainContext;
    const { session, automation, ...rest } = options;
    const settings = yield* decoded("Invalid guest view options", () =>
      decodeSettings(automation === undefined ? rest : { ...rest, automation }),
    );
    const parent = yield* Effect.scope;
    const lifetime = yield* Scope.fork(parent);
    const blocked = observersMake<Blocked>("Blocked");
    const policy = yield* decoded("Invalid navigation policy", () =>
      guestNavigationMake(settings.navigation),
    );
    // The guest's own posture — see `ContentsPosture.guestFallbacks`'s own doc for why this lives in
    // its own importable module rather than inline here.
    // The Bluetooth chooser attaches only while its decidable has a decider, which cannot be before
    // the view below exists; hence the thunks, and the annotation their self-reference needs.
    const registry: Registry<"contents"> = registryMake({
      owner: "contents",
      fallbacks: guestFallbacks(settings.input),
      hooks: [
        hook(
          () => nativeView.webContents,
          () => registry,
        ),
      ],
    });
    // The guest's own navigation policy, fixed at creation: a permanent decider on this view's own
    // registry, so will-navigate, will-redirect, and webview attaches the page starts are decided by
    // it. There is no way to loosen it later — `setNavigationPolicy` is gone, matching this wave's
    // move from a mutable single slot to a composable, install-time decision. Reuses `policy.allows`
    // rather than compiling `settings.navigation` a second time through `Decision.policy`, so the
    // guest's own `navigate` and this decider always agree on the exact same compiled rule set.
    registry.install(
      WebContents.Navigation,
      sync((event: { readonly url: string }) => {
        const target = URL.parse(event.url);
        return target !== null && policy.allows(target) ? "allow" : "deny";
      }),
    );
    const nativeView = yield* Effect.try({
      try: () => {
        const selected = session === undefined ? fromNative(nativeSession.defaultSession) : session;
        const view = new NativeWebContentsView({
          webPreferences: {
            contextIsolation: true,
            sandbox: true,
            nodeIntegration: false,
            webSecurity: true,
            webviewTag: false,
            session: sessionResolve(selected),
            ...(settings.backgroundThrottling === undefined
              ? null
              : { backgroundThrottling: settings.backgroundThrottling }),
          },
        });
        if (settings.webRtc !== undefined) {
          view.webContents.setWebRTCIPHandlingPolicy(webRtcOf(settings.webRtc));
        }
        return view;
      },
      catch: (cause) => nativeError("Could not create guest view", cause),
    }).pipe(Effect.onError(() => Scope.close(lifetime, Exit.void)));
    const contents = nativeView.webContents;
    const view = yield* contentsLifecycle(nativeView, lifetime, "Could not close guest view");

    return yield* Effect.gen(function* () {
      const popups = contentsPopupsInstall(contents, yield* Effect.context<MainContext>());
      yield* Scope.addFinalizer(lifetime, Effect.sync(popups.release));
      const { contents: web, control } = yield* core(contents, {
        registry,
        popup: popups.create,
        blocked: (kind, url) => blocked.publish({ kind, url }),
        imageOf: nativeImageOf,
        displayScaleFactor: () => {
          const window = BrowserWindow.fromWebContents(contents);
          return window === null
            ? screen.getPrimaryDisplay().scaleFactor
            : screen.getDisplayMatching(window.getBounds()).scaleFactor;
        },
      }).pipe(Scope.provide(lifetime));
      yield* view.observe;
      const id = yield* generateInstanceId();
      const unregister = contentsRegistryRegister(contents.id, id);
      const fenced = contentsAutomationMake(automation, contents, control);
      const governor: Governor = {
        sourceId: id,
        onBlocked: (url) => blocked.publish({ kind: "download", url }),
        // Filled from the registry, not from a caller's function: any number of deciders may be
        // installed through `webContents.decide(Decidables.WebContents.Download, ...)`, and
        // `resolveSync` composes them restrictively, contributing the guest's own "deny" fallback
        // (declared above) when none answers or the winner fails to decode.
        decide: (offer) => registry.resolveSync(WebContents.Download, offer),
      };
      const uninstallDownloads = install(contents.session, contents.id, governor);
      // Installed at construction rather than hooked to the first decider the way a window's own
      // gate is: `settings.input` is a posture with no decider behind it, so a guest built with
      // `input: "block"` must block from its first keystroke. See `ContentsInput.hook`.
      const input = contentsInputInstall(contents, registry);
      // Runs first among the lifetime's finalizers: registries, downloads, debugger, then streams.
      yield* Scope.addFinalizer(
        lifetime,
        Effect.sync(() => {
          uninstallDownloads();
          unregister();
          fenced.release();
          input.uninstall();
          blocked.finish();
        }),
      );
      const navigate = (url: string) =>
        Effect.andThen(
          decoded("Invalid navigation URL", () => policy.check(url)),
          (target) =>
            control.asynchronous("Could not load page", () =>
              onFreshTask(() => contents.loadURL(target.href)),
            ),
        );
      /**
       * The downloads this guest started and `Decidables.WebContents.Download` accepted. The
       * governor installed at construction outlives every subscription, so the guest keeps deciding
       * and keeps publishing to `blocked` whether or not anything is subscribed. A subscription
       * registers as an observer beside it and only receives, so overlapping subscriptions each
       * keep their own stream and one ending leaves the others receiving.
       */
      const downloads: Stream.Stream<DownloadHandle, SewedError, MainContext> = Stream.unwrap(
        Effect.gen(function* () {
          yield* MainContext;
          if (control.isClosed()) {
            return Stream.fail(control.closedError());
          }
          return listen<DownloadHandle>("Downloads", (offer) =>
            Effect.sync(() => observe(contents.session, contents.id, offer)),
          ).pipe(Stream.interruptWhen(Deferred.await(view.closed)));
        }),
      );
      const handle: Handle<A> = {
        [viewIdentity]: true,
        id,
        webContents: web,
        navigate,
        blocked: blocked.stream,
        popups: popups.popups,
        downloads,
        automation: fenced.automation,
        close: view.close,
        awaitClosed: view.awaitClosed,
      };
      register(handle, view.state);
      yield* Scope.addFinalizer(
        lifetime,
        Effect.sync(handlesContents.publish(id, web, () => contents.isDestroyed())),
      );
      if (contents.isDestroyed()) {
        view.onDestroyed();
      }
      return handle;
    }).pipe(Effect.onError(() => Scope.close(lifetime, Exit.void)));
  });
