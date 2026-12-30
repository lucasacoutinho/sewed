import type { Layer } from "effect";
import { Effect, Stream } from "effect";
import { capability } from "../PowerMonitor.ts";
import type { State } from "../PowerMonitor.ts";
import type { SewedError } from "../SewedError.ts";
import { memory as capabilityMemoryMemory } from "./CapabilityMemory.ts";
import type { Recorder } from "./CapabilityMemory.ts";
import { operations as powerMonitorPolicyOperations } from "./PowerMonitorPolicy.ts";
import type { Core } from "./PowerMonitorPolicy.ts";

const snapshot: State = {
  onBattery: false,
  idleSeconds: 0,
  idleState: "active",
  thermal: "nominal",
};

// A core that stands in for Electron. The threshold check above it is the very code the native
// Layer runs, so a test meets the rules a renderer would, on a machine with no power to report.
const core: Core<never> = {
  state: () => Effect.succeed(snapshot),
  events: Stream.make({ kind: "suspend" }),
};

/**
 * The power capability for tests: the same threshold check `PowerMonitor.native` carries, no
 * Electron, and a recorder listing the calls.
 */
export const memory = (): Layer.Layer<typeof capability | Recorder, SewedError> =>
  capabilityMemoryMemory(capability, (implement) =>
    implement(
      Effect.map(powerMonitorPolicyOperations(core), (operations) => ({
        state: ({ idleThresholdSeconds }) => operations.state(idleThresholdSeconds),
        events: () => operations.events,
      })),
    ),
  );
