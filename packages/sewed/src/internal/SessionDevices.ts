import { Effect, Schema } from "effect";
import type { Stream } from "effect";
import { UsbClass } from "../Device.ts";
import type { Change } from "../Device.ts";
import type { MainContext } from "../RuntimeContext.ts";
import type { SewedError } from "../SewedError.ts";
import { hid, usb, serialPort } from "./DeviceSelection.ts";
import { fromEmitter } from "./Observation.ts";
import { originOfRaw, requesterOfContents, requesterOfFrame } from "./Origin.ts";
import { decoded } from "./ProtocolError.ts";
import { resolve } from "./SessionRegistry.ts";
import type { SessionIdentity as Handle } from "./SessionRegistry.ts";
import { operation } from "./SessionSettings.ts";

type Framed<D> = { readonly device: D; readonly frame: { readonly url: string } | null };
type Revoked<D> = { readonly device: D; readonly origin?: string };

/**
 * HID, USB and serial devices that appear or go away while a chooser request is pending, and
 * devices whose access a page gave up. Each observer owns its native listeners.
 */
export const deviceChanges = (handle: Handle): Stream.Stream<Change, SewedError, MainContext> =>
  fromEmitter<Change>("Device", () => resolve(handle), [
    ...(["added", "removed"] as const).flatMap((change) => [
      [
        `hid-device-${change}`,
        (_event: unknown, details: Framed<Electron.HIDDevice>): Change => ({
          kind: "hid",
          change,
          device: hid(details.device),
          origin: requesterOfFrame(details.frame).origin,
        }),
      ] as const,
      [
        `usb-device-${change}`,
        (_event: unknown, device: Electron.USBDevice, contents: Electron.WebContents): Change => ({
          kind: "usb",
          change,
          device: usb(device),
          origin: requesterOfContents(contents).origin,
        }),
      ] as const,
      [
        `serial-port-${change}`,
        (_event: unknown, port: Electron.SerialPort, contents: Electron.WebContents): Change => ({
          kind: "serial",
          change,
          port: serialPort(port),
          origin: requesterOfContents(contents).origin,
        }),
      ] as const,
    ]),
    [
      "hid-device-revoked",
      (_event: unknown, details: Revoked<Electron.HIDDevice>): Change => ({
        kind: "hid",
        change: "revoked",
        device: hid(details.device),
        origin: originOfRaw(details.origin),
      }),
    ],
    [
      "usb-device-revoked",
      (_event: unknown, details: Revoked<Electron.USBDevice>): Change => ({
        kind: "usb",
        change: "revoked",
        device: usb(details.device),
        origin: originOfRaw(details.origin),
      }),
    ],
    [
      "serial-port-revoked",
      (_event: unknown, details: Electron.SerialPortRevokedDetails): Change => ({
        kind: "serial",
        change: "revoked",
        port: serialPort(details.port),
        origin: originOfRaw(details.origin),
      }),
    ],
  ]);

const decodeClasses = Schema.decodeUnknownSync(Schema.NullOr(Schema.Array(UsbClass)));

/**
 * Sets which USB classes pages cannot reach. An empty list protects none; `null` restores
 * Chromium's own list.
 */
export const setUsbProtectedClasses = (
  handle: Handle,
  classes: ReadonlyArray<UsbClass> | null,
): Effect.Effect<void, SewedError, MainContext> =>
  Effect.andThen(
    decoded("Invalid USB protected classes", () => decodeClasses(classes)),
    (value) =>
      operation(handle, "Could not set USB protected classes", (native) => {
        native.setUSBProtectedClassesHandler(value === null ? null : () => [...value]);
      }),
  );
