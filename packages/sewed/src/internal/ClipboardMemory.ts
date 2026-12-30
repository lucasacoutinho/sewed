import type { Layer } from "effect";
import { Effect } from "effect";
import { capability } from "../Clipboard.ts";
import type { Format, Policy } from "../Clipboard.ts";
import type { SewedError } from "../SewedError.ts";
import { memory as capabilityMemoryMemory } from "./CapabilityMemory.ts";
import type { Recorder } from "./CapabilityMemory.ts";
import { operations as clipboardPolicyOperations } from "./ClipboardPolicy.ts";
import type { Core } from "./ClipboardPolicy.ts";

const present: ReadonlyArray<Format> = ["text", "html", "image"];

// A core that stands in for Electron: a clipboard holding one piece of text, reporting three
// formats. The policy above it is the very code the native Layer runs, so a test meets the rules a
// renderer would, on a machine with no desktop clipboard to reach.
const core: Core<never> = {
  read: (format) => Effect.succeed(format === "text" ? { kind: "text", text: "sewed" } : null),
  write: () => Effect.void,
  formats: Effect.succeed(present),
  clear: Effect.void,
};

/**
 * The clipboard capability for tests: the same policy `Clipboard.native` carries, no Electron, and
 * a recorder listing the calls. An invalid policy still fails as the Layer builds.
 */
export const memory = (policy: Policy): Layer.Layer<typeof capability | Recorder, SewedError> =>
  capabilityMemoryMemory(capability, (implement) =>
    implement(
      Effect.map(clipboardPolicyOperations(policy, core), (operations) => ({
        read: ({ format }) => operations.read(format),
        write: ({ content }) => operations.write(content),
        formats: () => operations.formats,
        clear: () => operations.clear,
      })),
    ),
  );
