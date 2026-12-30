import type { Layer } from "effect";
import { Effect, Stream } from "effect";
import { capability } from "../Notification.ts";
import type { Event } from "../Notification.ts";
import type { SewedError } from "../SewedError.ts";
import { memory as capabilityMemoryMemory } from "./CapabilityMemory.ts";
import type { Recorder } from "./CapabilityMemory.ts";
import { operations as notificationPolicyOperations } from "./NotificationPolicy.ts";
import type { Core } from "./NotificationPolicy.ts";

const lifetime: ReadonlyArray<Event> = [{ kind: "shown" }, { kind: "clicked" }, { kind: "closed" }];

// A core that stands in for Electron: one notification that is shown, clicked, and closed. The
// options check above it is the very code the native Layer runs, so a test meets the rules a
// renderer would, on a machine with no desktop to notify.
const core: Core<never> = { show: () => Stream.fromIterable(lifetime) };

/**
 * The notification capability for tests: the same options check `Notification.native` carries, no
 * Electron, and a recorder listing the calls.
 */
export const memory = (): Layer.Layer<typeof capability | Recorder, SewedError> =>
  capabilityMemoryMemory(capability, (implement) =>
    implement(
      Effect.map(notificationPolicyOperations(core), (operations) => ({
        show: (options) => operations.show(options),
      })),
    ),
  );
