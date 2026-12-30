import type { Layer } from "effect";
import { Effect, Stream } from "effect";
import { capability } from "../NativeTheme.ts";
import type { State, Options } from "../NativeTheme.ts";
import type { SewedError } from "../SewedError.ts";
import { memory as capabilityMemoryMemory } from "./CapabilityMemory.ts";
import type { Recorder } from "./CapabilityMemory.ts";
import { operations as nativeThemePolicyOperations } from "./NativeThemePolicy.ts";
import type { Core } from "./NativeThemePolicy.ts";

const system: State = {
  source: "system",
  shouldUseDarkColors: false,
  shouldUseHighContrastColors: false,
  shouldUseInvertedColorScheme: false,
  inForcedColorsMode: false,
  prefersReducedTransparency: false,
};

// A core that stands in for Electron. The policy above it is the very code the native Layer runs,
// so a test meets the rules a renderer would, on a machine with no desktop to theme.
const core: Core<never> = {
  state: Stream.make(system),
  setSource: () => Effect.void,
};

/**
 * The theme capability for tests: the same options `NativeTheme.native` carries, no Electron, and
 * a recorder listing the calls. Invalid options still fail as the Layer builds.
 */
export const memory = (
  options: Options = {},
): Layer.Layer<typeof capability | Recorder, SewedError> =>
  capabilityMemoryMemory(capability, (implement) =>
    implement(
      Effect.map(nativeThemePolicyOperations(options, core), (operations) => ({
        state: () => operations.state,
        setSource: ({ source }) => operations.setSource(source),
      })),
    ),
  );
