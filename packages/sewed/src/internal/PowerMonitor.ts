import { powerMonitor } from "electron";
import { Effect, Schema } from "effect";
import type { Stream, Layer } from "effect";
import { fromHandlers } from "../Capability.ts";
import {
  IdleThreshold as PowerMonitorIdleThreshold,
  ThermalState as PowerMonitorThermalState,
  capability as powerMonitorCapability,
} from "../PowerMonitor.ts";
import type { State as PowerMonitorState, Event as PowerMonitorEvent } from "../PowerMonitor.ts";
import { MainContext } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import { fromEmitter } from "./Observation.ts";
import { operations as powerMonitorPolicyOperations } from "./PowerMonitorPolicy.ts";
import type { Core } from "./PowerMonitorPolicy.ts";

export {
  Event,
  IdleState,
  IdleThreshold,
  State,
  ThermalState,
  capability,
  protocol,
} from "../PowerMonitor.ts";

const decodeThreshold = Schema.decodeUnknownSync(PowerMonitorIdleThreshold);
const decodeThermal = Schema.decodeUnknownSync(PowerMonitorThermalState);

const operation = <A>(run: () => A): Effect.Effect<A, SewedError, MainContext> =>
  Effect.andThen(
    MainContext,
    Effect.try({
      try: run,
      catch: (cause) =>
        cause instanceof SewedError
          ? cause
          : new SewedError({ code: "Native", message: "Power monitor operation failed", cause }),
    }),
  );

export const state = (
  idleThresholdSeconds: number,
): Effect.Effect<PowerMonitorState, SewedError, MainContext> =>
  Effect.andThen(
    Effect.try({
      try: () => decodeThreshold(idleThresholdSeconds),
      catch: (cause) =>
        new SewedError({ code: "Protocol", message: "Invalid idle threshold", cause }),
    }),
    (threshold) =>
      operation(() => ({
        onBattery: powerMonitor.isOnBatteryPower(),
        idleSeconds: powerMonitor.getSystemIdleTime(),
        idleState: powerMonitor.getSystemIdleState(threshold),
        thermal: powerMonitor.getCurrentThermalState(),
      })),
  );

/** Every observer owns its listeners and a bounded queue; overflow fails that observer with `Limit`. */
export const events: Stream.Stream<PowerMonitorEvent, SewedError, MainContext> =
  fromEmitter<PowerMonitorEvent>("Power monitor", () => powerMonitor, [
    ["suspend", () => ({ kind: "suspend" })],
    ["resume", () => ({ kind: "resume" })],
    ["on-ac", () => ({ kind: "power-source", onBattery: false })],
    ["on-battery", () => ({ kind: "power-source", onBattery: true })],
    ["lock-screen", () => ({ kind: "screen", locked: true })],
    ["unlock-screen", () => ({ kind: "screen", locked: false })],
    ["user-did-become-active", () => ({ kind: "user", active: true })],
    ["user-did-resign-active", () => ({ kind: "user", active: false })],
    ["shutdown", () => ({ kind: "shutdown" })],
    [
      "thermal-state-change",
      (details: { readonly state: unknown }) => ({
        kind: "thermal",
        state: decodeThermal(details.state),
      }),
    ],
    [
      "speed-limit-change",
      (details: { readonly limit: unknown }) => ({
        kind: "speed-limit",
        limit: Number(details.limit),
      }),
    ],
  ]);

// Electron only ever sees an idle threshold the schema accepted.
const core: Core<MainContext> = { state, events };

/**
 * The power capability for main. The rules live in this Layer, not in a separate host, so
 * `Capability.serve(PowerMonitor.capability)` gives a document exactly the checks a main-side call
 * obeys.
 */
export const native = (): Layer.Layer<typeof powerMonitorCapability, SewedError, MainContext> =>
  fromHandlers(powerMonitorCapability, (implement) =>
    implement(
      Effect.map(powerMonitorPolicyOperations(core), (operations) => ({
        state: ({ idleThresholdSeconds }) => operations.state(idleThresholdSeconds),
        events: () => operations.events,
      })),
    ),
  );
