import { Effect, Layer } from "effect";
import type { SewedError } from "../SewedError.ts";
import { capability, Grants as ShellGrants } from "../Shell.ts";
import type { Options } from "../Shell.ts";
import { memory as capabilityMemoryMemory } from "./CapabilityMemory.ts";
import type { Recorder } from "./CapabilityMemory.ts";
import { operations as shellPolicyOperations, handlers } from "./ShellPolicy.ts";
import type { Core } from "./ShellPolicy.ts";

export { Grants } from "../Shell.ts";

// A core that stands in for Electron. The policy above it is the very code the native Layer runs,
// so a test meets the rules a renderer would, on a machine with no desktop to open anything on.
const core: Core<never> = {
  openExternal: () => Effect.void,
  openPath: () => Effect.succeed({ opened: true, message: "" }),
  showItemInFolder: () => Effect.void,
  trashItem: () => Effect.void,
  beep: Effect.void,
};

/**
 * The shell capability for tests, and the scoped grant beside it: the same policy `Shell.native`
 * carries, no Electron, and a recorder listing the calls. Both services come from the one
 * `ShellPolicy.operations` call below, so a grant admitted here is honoured by the very operations
 * a bound test client calls, exactly as it is in production. An invalid policy or a relative root
 * still fails as the Layer builds.
 */
export const memory = (
  options: Options,
): Layer.Layer<typeof capability | ShellGrants | Recorder, SewedError> =>
  Layer.unwrap(
    Effect.map(shellPolicyOperations(options, core), ({ operations, allow }) =>
      Layer.mergeAll(
        capabilityMemoryMemory(capability, handlers(operations)),
        Layer.succeed(ShellGrants, { allow }),
      ),
    ),
  );
