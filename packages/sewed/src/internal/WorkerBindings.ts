import { MessagePort } from "node:worker_threads";
import { Context, Effect, Schema } from "effect";
import { makeBound } from "../Binding.ts";
import type { Bound } from "../Binding.ts";
import { Event } from "../Diagnostics.ts";
import { connectPort, nodePort } from "./NodePort.ts";
import { make as diagnosticsQueueMake } from "./DiagnosticsQueue.ts";
import { serveConnections } from "./BindingRelay.ts";

export const WorkerData = Schema.Struct({
  url: Schema.String,
  ownerId: Schema.String,
  diagnostics: Schema.Boolean,
  tracing: Schema.Boolean,
  bindings: Schema.Array(Schema.Struct({ key: Schema.String, ownerId: Schema.String })),
});

export const DiagnosticsBatch = Schema.TaggedStruct("Diagnostics", {
  events: Schema.Array(Event).check(Schema.isMaxLength(64)),
  dropped: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});

export const FromWorker = Schema.Union([
  Schema.TaggedStruct("Ready", {}),
  Schema.TaggedStruct("Failed", { message: Schema.String }),
  DiagnosticsBatch,
  Schema.TaggedStruct("Open", { key: Schema.String, port: Schema.instanceOf(MessagePort) }),
]);

export const ToWorker = Schema.Union([
  Schema.TaggedStruct("Shutdown", {}),
  Schema.TaggedStruct("DiagnosticsAck", {}),
  Schema.TaggedStruct("Connect", { port: Schema.instanceOf(MessagePort) }),
]);

export type DiagnosticsMessage = typeof DiagnosticsBatch.Type;
export interface DiagnosticsControlMessage {
  readonly _tag: "Diagnostics";
  readonly events: ReadonlyArray<Event>;
  readonly dropped: number;
}
export interface DiagnosticsParent {
  readonly postMessage: (message: DiagnosticsControlMessage) => void;
}

export const forwardDiagnostics = (parent: DiagnosticsParent) =>
  diagnosticsQueueMake<Event>((events, dropped) => {
    parent.postMessage({ _tag: "Diagnostics", events, dropped });
  });

export const remoteBindings = (
  parent: MessagePort,
  bindings: typeof WorkerData.Type.bindings,
): ReadonlyArray<Bound> =>
  bindings.map(({ key, ownerId }) =>
    makeBound(Context.Service(key), ownerId, {
      connect: connectPort((port) => {
        parent.postMessage({ _tag: "Open", key, port } satisfies typeof FromWorker.Type, [port]);
      }),
    }),
  );

export const serveBindings = (bindings: ReadonlyArray<Bound>) =>
  Effect.map(
    serveConnections(bindings),
    (serve) =>
      ({ key, port }: Extract<typeof FromWorker.Type, { readonly _tag: "Open" }>) =>
        serve(key, nodePort(port)),
  );
