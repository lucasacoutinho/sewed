import type { IpcMainEvent, IpcMainInvokeEvent, WebContents } from "electron";
import { MessageChannelMain } from "electron";
import { Effect, Scope } from "effect";
import { electronPort } from "./ElectronPort.ts";
import { rendererSession, relayPacket } from "./RendererSession.ts";
import { SewedError } from "../SewedError.ts";
import type { Sink } from "./Diagnostics.ts";

export const mainBridge = (
  contents: WebContents,
  parent: Scope.Scope,
  diagnostics: Sink["Service"] | undefined,
) => {
  const ipc = contents.ipc;
  const bridge = rendererSession(
    {
      surfaceId: contents.id,
      onPacket: (packet) => {
        if (!contents.isDestroyed()) {
          contents.send("sewed:packet", packet);
        }
      },
    },
    parent,
    diagnostics,
  );
  const senderMainFrame = (event: IpcMainEvent | IpcMainInvokeEvent) => {
    const frame = event.senderFrame;
    return frame !== null && !contents.isDestroyed() && frame === contents.mainFrame
      ? frame
      : undefined;
  };
  // Every IPC request must originate in this WebContents' live main frame.
  const checkedToken = (event: IpcMainEvent | IpcMainInvokeEvent, token: unknown) =>
    senderMainFrame(event) === undefined ? undefined : token;
  ipc.handle("sewed:hello", (event) => {
    const frame = senderMainFrame(event);
    if (frame === undefined) {
      throw new SewedError({ code: "Protocol", message: "Unbound renderer document" });
    }
    return bridge.hello(frame.url);
  });
  ipc.handle("sewed:observe", (event, token: unknown, batch: unknown) =>
    bridge.observe(checkedToken(event, token), batch, () => contents.getOSProcessId()),
  );
  ipc.handle("sewed:open", (event, token: unknown, key: unknown, id: unknown) =>
    bridge.open(checkedToken(event, token), key, id, (factory, closeConnection, isCurrent) => {
      const disconnected = () => closeConnection();
      return Effect.gen(function* () {
        const channel = new MessageChannelMain();
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            channel.port1.close();
            channel.port2.close();
          }),
        );
        channel.port1.on("close", disconnected);
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            channel.port1.off("close", disconnected);
          }),
        );
        if (factory.attach !== undefined) {
          yield* factory.attach(electronPort(channel.port1));
        } else {
          const transport = yield* factory.connect;
          const receive = (event: Electron.MessageEvent) =>
            relayPacket(transport, closeConnection, event.data);
          channel.port1.on("message", receive);
          yield* Effect.addFinalizer(() =>
            Effect.sync(() => {
              channel.port1.off("message", receive);
            }),
          );
          const unsubscribe = transport.subscribe(
            (message) => {
              if (isCurrent() && !contents.isDestroyed()) {
                try {
                  channel.port1.postMessage(message);
                } catch {
                  closeConnection("Renderer port closed");
                }
              }
            },
            (reason) => {
              closeConnection(reason.message);
            },
          );
          yield* Effect.addFinalizer(() => Effect.sync(unsubscribe));
          channel.port1.start();
        }
        return (session: string, connection: string) =>
          contents.postMessage("sewed:port", { session, connection }, [channel.port2]);
      });
    }),
  );
  ipc.on("sewed:close", (event, token: unknown, id: unknown) =>
    bridge.closeConnection(checkedToken(event, token), id),
  );
  ipc.on("sewed:disconnect", (event, token: unknown) =>
    bridge.disconnect(checkedToken(event, token)),
  );
  const navigation = (
    _event: Electron.Event,
    _url: string,
    inPlace: boolean,
    mainFrame: boolean,
  ) => {
    if (mainFrame && !inPlace) {
      bridge.dispose("navigation");
    }
  };
  const inPageNavigation = (_event: Electron.Event, url: string, mainFrame: boolean) => {
    if (mainFrame) {
      bridge.navigated(true, url);
    }
  };
  const gone = () => bridge.dispose("renderer-gone");
  const destroyed = () => bridge.dispose("scope-closed");
  contents.on("did-start-navigation", navigation);
  contents.on("did-navigate-in-page", inPageNavigation);
  contents.on("render-process-gone", gone);
  contents.on("destroyed", destroyed);
  const removeObservations = () => ipc.removeHandler("sewed:observe");
  Effect.runSync(
    Scope.addFinalizer(
      parent,
      Effect.sync(() => {
        bridge.dispose("scope-closed");
        contents.off("did-start-navigation", navigation);
        contents.off("did-navigate-in-page", inPageNavigation);
        contents.off("render-process-gone", gone);
        contents.off("destroyed", destroyed);
        for (const channel of ["sewed:hello", "sewed:open"]) {
          ipc.removeHandler(channel);
        }
        // A closing document may still have one diagnostic batch in flight.
        if (contents.isDestroyed()) {
          removeObservations();
        } else {
          contents.once("destroyed", removeObservations);
        }
        for (const channel of ["sewed:close", "sewed:disconnect"]) {
          ipc.removeAllListeners(channel);
        }
      }),
    ),
  );
  return { configure: bridge.configure };
};
