import type { Scope, Stream } from "effect";
import { Effect } from "effect";
import type {
  DesktopCapturer as CaptureData,
  InAppPurchase as StoreData,
  MainContext,
  Menu,
  SewedError,
  SystemPreferences as PreferencesData,
  TouchBar as TouchBarData,
} from "@sewed/core";
import { Decidables, Decision, Renderer } from "@sewed/core";
import type { BrowserWindow } from "@sewed/core/main";
import {
  DesktopCapturer,
  InAppPurchase,
  PushNotifications,
  Session,
  SystemPreferences,
} from "@sewed/core/main";

declare const window: BrowserWindow.Handle;
declare const session: Session.Handle;
const entry = Renderer.entry(new URL("file:///renderer.html"), { bindings: [] });

// System preferences are queries and one change stream.
const animation: Effect.Effect<PreferencesData.Animation, SewedError, MainContext> =
  SystemPreferences.animation;
const appearance: Effect.Effect<PreferencesData.Appearance, SewedError, MainContext> =
  SystemPreferences.appearance;
const media: Effect.Effect<PreferencesData.MediaAccess, SewedError, MainContext> =
  SystemPreferences.mediaAccess("camera");
const ask: Effect.Effect<boolean, SewedError, MainContext> =
  SystemPreferences.askForMediaAccess("microphone");
const changes: Stream.Stream<PreferencesData.Change, SewedError, MainContext> =
  SystemPreferences.changes;
void animation;
void appearance;
void media;
void ask;
void changes;
// @ts-expect-error Screen access cannot be requested, only queried.
SystemPreferences.askForMediaAccess("screen");
// @ts-expect-error Preferences are main-owned.
Renderer.run(entry, SystemPreferences.animation);

// Desktop capture lists sources; the session decider chooses one, installed on the session's own
// registry through Decidables.Session.DisplayMedia — there is no dedicated setter, and no null-
// removal path: closing the decider's own scope is what removes it.
const sources: Effect.Effect<
  ReadonlyArray<CaptureData.Source>,
  SewedError,
  MainContext
> = DesktopCapturer.sources({ types: ["screen"], thumbnailSize: { width: 64, height: 64 } });
const policy: Effect.Effect<void, SewedError, MainContext | Scope.Scope> = session.decide(
  Decidables.Session.DisplayMedia,
  // A decider's own Effect never carries a typed failure (`Decision.async`'s signature is
  // `Effect<Answer | Pass, never, R>`), so a fallible native call such as `DesktopCapturer.sources`
  // must have its error channel emptied first — `Effect.orDie` here, matching how a synchronous
  // throw is already treated: the decidable's own restrictive `deny` fallback wins instead.
  Decision.async((request) =>
    Effect.map(DesktopCapturer.sources({ types: ["screen"] }), (found) =>
      request.userGesture && found[0] !== undefined
        ? ({ kind: "source", id: found[0].id, audio: "loopback" } satisfies CaptureData.Decision)
        : Decision.Pass,
    ).pipe(Effect.orDie),
  ),
);
void sources;
void policy;
// @ts-expect-error setDisplayMedia is gone; screen sharing is now Decidables.Session.DisplayMedia.
void Session.setDisplayMedia;
// @ts-expect-error Capture source types are a closed set.
DesktopCapturer.sources({ types: ["tab"] });

// Task 6b: DesktopCapturer.Request.origin is null for an opaque requesting document (file:, data:,
// an unregistered scheme), the same treatment Decidables.Session.Permission's own origin already
// gets — closing the one other member of that family rather than leaving it sampled.
const opaqueOriginRequest: CaptureData.Request = {
  origin: null,
  videoRequested: true,
  audioRequested: false,
  userGesture: true,
};
void opaqueOriginRequest;

// The touch bar is data on the window handle with an interaction stream.
const bar: TouchBarData.Options = {
  items: [
    { kind: "button", id: "save", label: "Save" },
    { kind: "spacer", size: "flexible" },
    { kind: "slider", id: "volume", minValue: 0, maxValue: 100, value: 50 },
    {
      kind: "popover",
      id: "more",
      label: "More",
      items: [{ kind: "segmented", id: "mode", segments: [{ label: "A" }, { label: "B" }] }],
    },
  ],
  escapeItem: { kind: "label", label: "Done" },
};
const setBar: Effect.Effect<void, SewedError, MainContext> = window.touchBar.set(bar);
const interactions: Stream.Stream<TouchBarData.Interaction, SewedError, MainContext> =
  window.touchBar.interactions;
void setBar;
void interactions;
// @ts-expect-error Touch bar item kinds are a closed set.
window.touchBar.set({ items: [{ kind: "dial", id: "x" }] });

// Share sheet and store surfaces keep main placement.
const share: Effect.Effect<void, SewedError, MainContext> = window.menu.share(
  { urls: ["https://example.com"] },
  { x: 10, y: 10 },
);
const sharing: Menu.SharingItem = { texts: ["hello"] };
// A role list has its own type, exported from the root Menu namespace beside the item it builds.
const roleNames: ReadonlyArray<Menu.RoleName> = ["undo", "redo", "editMenu"];
const roleItem: Menu.Role = { kind: "role", role: "undo" };
void roleNames;
void roleItem;
// @ts-expect-error A role name is a closed set; Electron does not define this one.
const badRole: Menu.RoleName = "notARole";
void badRole;
const payments: Effect.Effect<boolean, SewedError, MainContext> = InAppPurchase.canMakePayments;
const products: Effect.Effect<
  ReadonlyArray<StoreData.Product>,
  SewedError,
  MainContext
> = InAppPurchase.products(["pro"]);
const purchase: Effect.Effect<boolean, SewedError, MainContext> = InAppPurchase.purchase("pro", 2);
const transactions: Stream.Stream<
  ReadonlyArray<StoreData.Transaction>,
  SewedError,
  MainContext
> = InAppPurchase.transactions;
const token: Effect.Effect<string, SewedError, MainContext> = PushNotifications.register;
const pushes: Stream.Stream<unknown, SewedError, MainContext> = PushNotifications.notifications;
void share;
void sharing;
void payments;
void products;
void purchase;
void transactions;
void token;
void pushes;
// @ts-expect-error Store operations are main-owned.
const storeWithoutMain: Effect.Effect<boolean, SewedError> = InAppPurchase.canMakePayments;
void storeWithoutMain;
const scopeless: Effect.Effect<void, SewedError, MainContext | Scope.Scope> = Effect.scoped(share);
void scopeless;
