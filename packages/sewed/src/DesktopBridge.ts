import { Effect, Layer } from "effect";
import type { Scope } from "effect";
import type { Bound } from "./Binding.ts";
export * as CloseGate from "./internal/CloseGate.ts";
export * as DecisionRegistry from "./internal/DecisionRegistry.ts";
import {
  ElectrobunContext,
  MainContext,
  electrobunIdentity,
  mainIdentity,
} from "./RuntimeContext.ts";
import { isBytes } from "./internal/Bytes.ts";
import { rendererSession, relayPacket } from "./internal/RendererSession.ts";
import type { Connect } from "./internal/RendererSession.ts";
import type { Connection } from "./internal/Transport.ts";
import type { Event } from "./Diagnostics.ts";
import { sink } from "./internal/Diagnostics.ts";
import type { Hello, Packet } from "./internal/Bridge.ts";

export type { Connection, Wire } from "./internal/Transport.ts";
export type {
  Bridge,
  BridgeConnection,
  ConnectionBridge,
  Hello,
  Packet,
  PortBridge,
} from "./internal/Bridge.ts";
export { maxMessageBytes } from "./internal/Transport.ts";
export { spawnSubprocess } from "./internal/SubprocessUtilityHost.ts";
export {
  formatUpdaterError,
  makeUpdaterHandle,
  validateUpdaterFeed,
  type UpdaterBackend,
  type UpdaterBackendEvent,
} from "./internal/UpdaterRuntime.ts";

/** Nominal `MainContext` layer provided by desktop host entrypoints. */
export const mainLayer: Layer.Layer<MainContext> = Layer.succeed(MainContext, mainIdentity);

/** Nominal `ElectrobunContext` layer provided by `@sewed/electrobun`. */
export const electrobunLayer: Layer.Layer<ElectrobunContext> = Layer.succeed(
  ElectrobunContext,
  electrobunIdentity,
);

export interface SessionBridgeOptions {
  readonly surfaceId: string | number;
  readonly onPacket?: (packet: typeof Packet.Type) => void;
}

/**
 * Runtime-agnostic host bridge for connection-oriented desktop runtimes (Electrobun, memory test
 * hosts, or custom webview adapters). Enforces the exact same bound-URL handshake, connection
 * limits, relay validation, diagnostics forwarding, and navigation teardown invariants as
 * Electron's `MainBridge`.
 */
export interface SessionBridge {
  readonly configure: (url: URL, bindings: ReadonlyArray<Bound>) => void;
  readonly hello: (pageUrl: string) => typeof Hello.Type;
  readonly open: (token: unknown, key: unknown, id: unknown, peer: Connection) => Promise<string>;
  readonly observe: (token: unknown, batch: unknown, processId?: number) => void;
  readonly closeConnection: (token: unknown, id: unknown, reason?: string) => void;
  readonly disconnect: (token: unknown) => void;
  readonly navigated: (inPlace: boolean, url?: string) => void;
  readonly dispose: (reason: Extract<Event, { _tag: "BindingClosed" }>["reason"]) => void;
}

const connectPeer =
  (peer: Connection): Connect =>
  (factory, closeConnection, isCurrent) =>
    Effect.gen(function* () {
      yield* Effect.addFinalizer(() => Effect.sync(() => peer.close()));
      if (factory.attach !== undefined) {
        const attached: Connection = {
          send: peer.send,
          close: () => closeConnection(),
          subscribe: (receive, onClose) =>
            peer.subscribe(receive, (reason) => {
              onClose(reason);
              closeConnection(reason.message);
            }),
          ...(peer.binaryHeadroom === undefined ? null : { binaryHeadroom: peer.binaryHeadroom }),
        };
        yield* factory.attach(attached);
      } else {
        const transport = yield* factory.connect;
        const unsubscribePeer = peer.subscribe(
          (message) => relayPacket(transport, closeConnection, message),
          (reason) => {
            closeConnection(reason.message);
          },
        );
        yield* Effect.addFinalizer(() => Effect.sync(unsubscribePeer));
        const unsubscribeOwner = transport.subscribe(
          (message) => {
            if (isCurrent()) {
              try {
                if (typeof message === "string" || isBytes(message)) {
                  peer.send(message);
                }
              } catch {
                closeConnection("Renderer connection closed");
              }
            }
          },
          (reason) => {
            closeConnection(reason.message);
          },
        );
        yield* Effect.addFinalizer(() => Effect.sync(unsubscribeOwner));
      }
    });

/** Creates a scoped host session bridge attached to the caller's Effect scope. */
export const make = (
  options: SessionBridgeOptions,
): Effect.Effect<SessionBridge, never, Scope.Scope> =>
  Effect.gen(function* () {
    const bridge = rendererSession(options, yield* Effect.scope, yield* sink);
    return {
      ...bridge,
      open(token, key, id, peer) {
        try {
          return bridge.open(token, key, id, connectPeer(peer));
        } catch (error) {
          peer.close();
          return Promise.reject(error);
        }
      },
    };
  });
