import type { Array as Arr, Cause, Effect, Layer, Scope } from "effect";
import { McpTest } from "effect/ai";
import type { McpProtocol, McpServer } from "effect/ai";
import { defaultProtocols } from "./Http.ts";

export {
  Discovery,
  readDiscovery,
  writeDiscovery,
  removeDiscovery,
  clientConfigOf,
  type ClientConfig,
} from "./Discovery.ts";
export {
  PolicyMode,
  policy,
  type ToolAccess,
  type ApprovalRequest,
  type PolicyOptions,
  type PolicyController,
} from "./Policy.ts";
export {
  fromProtocol,
  fromCapability,
  stateResource,
  type UnaryTags,
  type UnarySuccess,
  type ProjectOptions,
  type StateResourceOptions,
} from "./Project.ts";
export {
  defaultProtocols,
  serveHttp,
  type HttpAuth,
  type ServeHttpOptions,
  type ServerHandle,
} from "./Http.ts";
export {
  nodeStdio,
  stdio,
  bridge,
  type NodeStdioOptions,
  type StdioOptions,
  type StdioHandle,
  type BridgeTarget,
  type BridgeOptions,
} from "./Stdio.ts";

export interface TestClientOptions<
  Protocols extends Arr.NonEmptyReadonlyArray<McpProtocol.ProtocolAdapter> =
    typeof defaultProtocols,
> {
  readonly name?: string;
  readonly version?: string;
  readonly instructions?: string;
  readonly protocols?: Protocols;
}

/**
 * Connects an in-memory typed MCP client to a registration layer for fast Node tests without
 * opening an HTTP port or stdio pipe.
 */
export const testClient = <
  RA = never,
  RE = never,
  RR = never,
  const Protocols extends Arr.NonEmptyReadonlyArray<McpProtocol.ProtocolAdapter> =
    typeof defaultProtocols,
>(
  registrations: Layer.Layer<RA, RE, RR>,
  options: TestClientOptions<Protocols> = {},
): Effect.Effect<
  McpTest.Client,
  Cause.IllegalArgumentError | RE,
  | Scope.Scope
  | Exclude<McpServer.McpRequest.Without<RR>, McpServer.McpServer>
  | McpServer.McpRequest.From<
      "Requires",
      Exclude<
        McpServer.McpRequest.Only<"Requires", RR>,
        McpServer.ProvidedServices<Arr.NonEmptyReadonlyArray<McpProtocol.ProtocolAdapter>>
      >
    >
> => {
  const protocols: Arr.NonEmptyReadonlyArray<McpProtocol.ProtocolAdapter> =
    options.protocols ?? defaultProtocols;
  return McpTest.makeClient(registrations, {
    protocols,
    ...(options.name === undefined ? null : { name: options.name }),
    ...(options.version === undefined ? null : { version: options.version }),
    ...(options.instructions === undefined ? null : { instructions: options.instructions }),
  });
};
