import { Schema } from "effect";
import type { Effect, Stream } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";
import type { Of as AutomationOf } from "./Automation.ts";
import { Declaration as AutomationDeclaration } from "./Automation.ts";
import { protocol as binaryProtocol } from "./Binary.ts";
import { define as capabilityDefine } from "./Capability.ts";
import type { Handle as DownloadHandle } from "./Download.ts";
import { Rules } from "./Navigation.ts";
import type { Handle as SessionHandle } from "./internal/Session.ts";
import type { Attachable } from "./internal/View.ts";
import type { MainContext } from "./RuntimeContext.ts";
import { SewedError } from "./SewedError.ts";
import {
  State,
  CaptureOptions,
  Capture,
  Zoom,
  ZoomFactor,
  History,
  Settled,
  FindText,
  FindOptions,
  FindResult,
  FindStop,
} from "./WebContents.ts";
import type { Blocked } from "./WebContents.ts";

export const WebRtcPolicy = Schema.Literals([
  "default",
  "publicInterfaceOnly",
  "disableNonProxiedUdp",
]);
export type WebRtcPolicy = typeof WebRtcPolicy.Type;

/** Whether keyboard and mouse input reaches the guest page. */
export const InputPolicy = Schema.Literals(["allow", "block"]);
export type InputPolicy = typeof InputPolicy.Type;

export const Settings = Schema.Struct({
  navigation: Rules,
  webRtc: Schema.optionalKey(WebRtcPolicy),
  input: Schema.optionalKey(InputPolicy),
  backgroundThrottling: Schema.optionalKey(Schema.Boolean),
  automation: Schema.optionalKey(AutomationDeclaration),
});
export type Settings = typeof Settings.Type;

export interface Options<A extends AutomationDeclaration> extends Omit<Settings, "automation"> {
  readonly session?: SessionHandle;
  readonly automation?: A;
}

/** What this capability serves beyond state, focus, zoom, find, and history. */
export const HostPolicy = Schema.Struct({ navigate: Schema.Boolean, capture: Schema.Boolean });
export type HostPolicy = typeof HostPolicy.Type;

export const protocol = binaryProtocol(
  RpcGroup.make(
    Rpc.make("state", { success: State, stream: true, error: SewedError }),
    Rpc.make("focus", { error: SewedError }),
    Rpc.make("navigate", { payload: { url: Schema.String }, error: SewedError }),
    Rpc.make("capture", {
      payload: CaptureOptions,
      success: Capture,
      error: SewedError,
    }),
    Rpc.make("zoom", { success: Zoom, stream: true, error: SewedError }),
    Rpc.make("setZoom", { payload: { factor: ZoomFactor }, error: SewedError }),
    Rpc.make("history", { success: History, stream: true, error: SewedError }),
    Rpc.make("back", { success: Settled, error: SewedError }),
    Rpc.make("forward", { success: Settled, error: SewedError }),
    /** One request is one search: its results end when the search stops, and interrupting it stops the search. */
    Rpc.make("find", {
      payload: {
        text: FindText,
        options: Schema.optionalKey(FindOptions),
      },
      success: FindResult,
      stream: true,
      error: SewedError,
    }),
    Rpc.make("findNext", { payload: { forward: Schema.Boolean }, error: SewedError }),
    Rpc.make("stopFind", { payload: { action: FindStop }, error: SewedError }),
  ),
);

/**
 * A guest's hosted tab as one capability. Like a window's controls, it belongs to an owner:
 * `GuestView.native(guest, policy)` in `@sewed/core/main` carries the host policy for one acquired view,
 * and `Capability.client` reaches it from a document. The policy still decides `navigate` and
 * `capture`; everything else on the protocol is always served.
 */
export const capability = capabilityDefine("guest-tab", protocol);

/** A view that hosts a page the application does not own: no preload, no bridge, no bindings. */
export interface Handle<
  A extends AutomationDeclaration = Record<never, never>,
  Core = unknown,
  Popup = unknown,
> extends Attachable {
  readonly id: string;
  readonly webContents: Core;
  readonly navigate: (url: string) => Effect.Effect<void, SewedError, MainContext>;
  readonly blocked: Stream.Stream<Blocked, SewedError, MainContext>;
  /** The downloads this guest's page started and a decider accepted; a denied one never appears here. */
  readonly downloads: Stream.Stream<DownloadHandle, SewedError, MainContext>;
  /**
   * The windows this guest's page opens with `window.open`, each as an owned handle. None opens
   * unless a `Decidables.WebContents.Popup` decider on `webContents` allows it.
   */
  readonly popups: Stream.Stream<Popup, SewedError, MainContext>;
  readonly automation: AutomationOf<A>;
  readonly close: Effect.Effect<void, SewedError, MainContext>;
  readonly awaitClosed: Effect.Effect<void, never, MainContext>;
}
