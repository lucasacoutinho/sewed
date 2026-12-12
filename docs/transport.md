# Stream results and handle failed requests

Return an Effect Stream from your handler. Sewed splits each batch into ordered messages of at most **256 KiB** each.

Each value must fit with its envelope. JSON counts UTF-8 bytes, including escaping and the request ID. [Binary protocols](binary-streams.md) count MessagePack bytes. For large byte sources, use `Binary.chunks` to produce smaller values before encoding.

<details>
<summary>How Sewed measures and validates each message</summary>

JSON and binary stream batches containing one value encode the complete envelope once and apply the same 256 KiB bound, including the request ID and array syntax. JSON values retain their array `toJSON` index; values omitted from JSON objects still become `null` in the array. An individual value that does not fit is refused, not fragmented. Multi-value batches retain exact per-value sizing and ordered acknowledged fragments.

JSON envelope checks avoid a temporary UTF-8 buffer when the text's UTF-16 length proves it fits: each code unit needs at most three UTF-8 bytes, including an unpaired surrogate. Near the limit they measure exact encoded bytes. Admission budgets and multi-value stream framing still count exact bytes; this shortcut changes neither the accepted messages nor their limits.

Exact JSON byte accounting uses `Buffer.byteLength` in Node runtimes, without allocating encoded byte arrays. Sandboxed renderers retain `TextEncoder`; binary packets use their existing byte length. Pending-request reservations and multi-value JSON stream framing use the same exact accounting, including multibyte Unicode and escaped values.

Connections that explicitly use JSON skip binary-byte detection on received packets. They still require string packets, enforce the encoded byte limit and validate every envelope. Binary connections and automatic codec selection retain their byte checks.

Envelope decoder adapters are created once per module. Request headers validate directly as Effect RPC's string-pair tuples, without copying the decoded envelope or each header row afterward. Invalid header rows remain request-local protocol failures; validation still runs for every packet.

</details>

<details>
<summary>Sending a large request to an owner</summary>

A request travelling the other way is framed only when its operation declares `Binary.bulk(rpc, { field, maxBytes })`. The client encodes that request once and sends slices of the encoded packet; the owner concatenates them and decodes the whole request, allowing the named field its declared bound and the rest of the request one envelope on top of it. Every other packet, including each individual slice, keeps the 256 KiB limit. A bulk operation requires a binary protocol, so its field crosses the wire as the bytes the transport measures rather than as base64 text. See [bulk requests](binary-streams.md#bulk-requests).

Owners capture bulk declarations when their runtime starts. A protocol without bulk requests omits the bulk-field predicate; one without bulk answers omits the reply's request-tag and bound lookups. Ordinary envelope limits, request identity checks, byte admission and cleanup still apply to every call. Declared bulk operations retain their field or answer bound, including when a packet fits one ordinary envelope.

</details>

## Flow control and lifetime

The owner waits for an acknowledgment after each fragment. The last one uses Effect RPC’s normal acknowledgment to allow the next batch. This confirms the client queue accepted the data. Your application may still be processing it.

```mermaid
sequenceDiagram
    accDescr: The owner sends two fragments. The client acknowledges each one before the owner can send more.
    participant Owner
    participant Client as Client queue
    Owner->>Client: First fragment
    Client-->>Owner: Fragment accepted
    Owner->>Client: Last fragment
    Client-->>Owner: Batch accepted
    Owner->>Client: Next batch
```

Interrupting a request releases the current wait and the handler’s scope. Other requests keep running. If a connection closes mid-request, [check the failure](#oversized-values-and-defects) before trying again. Sewed never replays a request.

<details>
<summary>Connections and renderer ports</summary>

Renderer, worker and utility bindings to main owners attach their native MessagePort directly to the selected owner, without an intermediate in-process connection or a second envelope decode. The owner still validates each packet and enforces canonical encoding, request identities and admission limits. Renderer session and main-frame checks still apply. Consumer disconnect, owner shutdown and binding environment closure retire the attachment and release connection capacity. Bindings to worker and utility owners retain the validating main relay to their explicit owning runtime.

Renderer RPC packets use a scoped DOM MessagePort handed off by the preload, without crossing `contextBridge` for each request or reply. Main-frame, document, session, slot and connection checks still authorize the port. The renderer accepts a handoff only from its current window, for its current session and an outstanding connection ID; duplicate, stale and cancelled transfers close their ports. `contextBridge` retains handshakes, connection-close notifications, diagnostics and file-path disclosure. Each runtime still validates envelopes and payloads, and document revocation still closes the native connection.

</details>

<details>
<summary>Queues, ordering and cancellation</summary>

Terminal responses for unary requests with no queued shared messages deliver directly without allocating a per-request queue or reader fiber; if a unary schema decoder suspends asynchronously, it runs as a tracked fiber interrupted on request cancellation or scope closure so sibling requests remain unblocked. Stream requests allocate their two-entry bounded response queue and scoped reader lazily on the first chunk, preserving strict chunk-to-exit ordering and backpressure. Re-entrant replies arriving during an in-process send, or replies arriving behind queued shared messages, retain the shared inbox ordering path. Connection failure still outranks answers received during failure delivery.

Client packet encoding and ordinary transport sends run inside a lazy Effect without allocating a generator iterator. The sent marker is recorded as soon as the native send returns. A send that throws fails its unsent request `Closed`; calls already sent on that connection fail `Unknown`. A close nested inside the send still precedes that observation and reports `Closed`. Typed failures are delivered before connection closure can interrupt their callers. Worker-thread ports transfer standalone binary packet buffers to avoid structured-clone copying.

Payload schema decoding belongs to the admitted request's lifetime. When the server inbox is empty and not already dispatching, incoming requests and control messages dispatch directly without a queue wakeup or scoped wrapper fiber; queued or re-entrant arrivals still drain in order through the bounded inbox. If an asynchronous payload decoder suspends, the owner tracks its fiber so interruption, disconnection, or owner shutdown cancels decoding while other requests and control messages stay usable. Owners that have neither a diagnostics sink nor a custom Effect tracer disable server RPC span creation. Queued requests keep their own admission identity, including when a peer immediately reuses a cancelled request ID.

</details>

<details>
<summary>Bulk transfers and memory limits</summary>

A bulk request's slices follow the same discipline in the client's direction: one slice is in flight, and the owner acknowledges each one before the next is sent. The final slice carries no acknowledgment of its own, because the request's own response ends it. One bulk request is in flight per connection, so an owner holds at most one assembly; ordinary requests on that connection are sent between slices rather than behind them.

Each owner also admits at most 128 MiB of pending encoded request bytes across its connections. Partial transfers reserve bytes as they arrive; completed requests keep that reservation until their response ends or their connection closes. An exhausted budget answers `Limit` with `reason: "transport/pending-bytes-limit"` before the handler runs. Cancelling a partial transfer releases its reservation. A client connection applies the same 128 MiB aggregate budget to bulk answers until they are delivered or retired; exceeding it closes that connection with a `Limit` diagnosis. Already-sent calls report `Unknown` with that cause. These budgets measure encoded data retained by transport, not application allocations or total JavaScript heap usage.

Pending-byte reservations share their `grow` and `release` methods instead of constructing callbacks per reservation. Each reservation keeps its own held-byte count and release state against its owner's or connection's budget. Growth that would exceed the budget changes neither count; release subtracts the held bytes once, and a released reservation cannot grow again.

Only the current intermediate acknowledgment is retained for each active request. Interruption or connection closure releases that wait and the handler's scope. Other requests keep their own lifetimes. No request is replayed and no owner is replaced. A bulk request interrupted or disconnected before its final slice leaves no assembly behind, and the one lost before delivery reports that in its failure rather than leaving it open.

Framing bounds individual outgoing messages. It does not bound the size of a batch constructed by an application or the memory needed by its schema codec. The JSON transport still copies values across the runtime boundary.

</details>

<details>
<summary>Validating MessagePack values</summary>

Binary decoding compacts packets whose byte view covers only part of a backing buffer and snapshots shared backing storage. Retained byte fields therefore cannot keep an unrelated oversized buffer alive. An ordinary packet that already owns exactly its encoded bytes is decoded without that copy. Canonical validation uses a sound single-pass byte-and-value verifier for the common MessagePack subset (minimal integer, string, binary, array, and map16 headers, valid UTF-8, exact `Object.keys` order, and finite non-integer IEEE-754 floats) and falls back to full re-encoding and byte comparison for extensions, non-ASCII keys, `__proto__` keys, and any mismatch. Node runtimes use `node:buffer` `isUtf8` and `Buffer.compare`; sandboxed renderers verify UTF-8 against `TextDecoder`'s replacement marker or byte checks and compare four-byte words on fallback.

Each binary packet is parsed as one complete MessagePack value, without collecting a multi-message result array. Empty, incomplete and trailing-value packets remain invalid. Canonical validation and request attribution still apply after parsing; a failed parse does not corrupt later decoding.

</details>

## How clients share a connection

Deferred clients reuse one connection per slot. The first caller starts the connection in the runtime scope. Interrupting that caller stops its wait while other callers can still use the connection. If setup fails, all waiting calls receive the failure. The next call can start a new connection.

A per-call connection repeats the renderer handshake for every request. Both modes report the same failure reasons and preserve the Effect RPC client error as `cause`.

## Oversized values and defects

For an operation that may return a large value, include `SewedError` in the operation's `error` schema. A schema that excludes it can turn a transport error into `Protocol` with a message such as `<tag>: Expected never`. The connection remains usable.

| What happened                                                                           | What the caller receives                             | Recovery                                                               |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------- |
| The outgoing request exceeded its byte limit.                                           | `Limit`. A bulk operation names the field and bound. | Reduce the payload before sending.                                     |
| The connection closed while the request was queued or the bulk transfer was incomplete. | `Closed` with `transport/closed-before-send`.        | The handler never received a complete request. Restore the connection. |
| The request left but the connection closed before the reply arrived.                    | `Unknown` with `transport/lost-after-send`.          | Check whether the operation took effect.                               |
| The handler produced a value that exceeded the reply limit.                             | `Unknown` with `transport/answer-over-limit`.        | The handler ran. Retrieve the result another way.                      |

Sewed does not replay a request. A stream may have delivered earlier values before a later value exceeds the limit. In that case Sewed interrupts the handler so its finalizers run.

### What a client reuses

Deferred bindings prepare their acquisition Effect once and replay it for each operation. The shared value is the program, not its execution result: `Binding.pending` still resolves its context on every Effect or Stream execution, and per-call connections still open in the current invocation's scope. Runtime placement and closed-client checks remain per-call; schema and middleware services come from the executing caller.

Operation wrappers prepare fixed protocol metadata, stream classification and refusal adapters when the client is built. They do not cache inputs, encoded payloads, caller services or operation results. Payload and answer validation, middleware, caller context, headers, resource admission and closed-owner checks still apply to the current invocation, including when an Effect or Stream is executed again.

Owner replies also remain lazy Effects: client lookup, encoding, native writes and request retirement happen on execution. Single-frame replies do not construct a generator iterator. Acknowledged streams and bulk answers retain suspendable programs with per-request acknowledgment cleanup; a declared bulk answer that fits one envelope takes the single-frame path.

`SewedError.cause` retains the original diagnostic locally. When the error crosses a runtime boundary, its cause is encoded as JSON data. Native and Effect error objects carry their name, message and nested cause without a stack trace. Already structured diagnostics preserve their fields, including transport codes and reasons, when another owner forwards them. Forwarding operations must declare `SewedError` in their error schema.

Handler defects also stay with their request, including when a worker forwards a downstream failure. Sewed selects Effect RPC's request-scoped defect handling so a failed handler does not end unrelated requests on the same connection. Declared domain errors retain their protocol schema. The same client and owner can handle later valid calls.

A message that parses but does not decode stays with the request it names, too. On the client, an answer or a stream value that is not canonical MessagePack, or that parses but does not match its envelope, fails the one request whose `requestId` it carries with `SewedError` code `Protocol`, `reason: "transport/undecodable-answer"`, and the client tells the owner to stop that request, as an interruption would. The handler ran, so the caller must not retry it. On the owner, a request that parses and names an identity not already open on the connection, but does not decode, is answered with `Protocol`, `reason: "transport/undecodable-request"`: the handler did not run. A bulk request or bulk answer whose assembled packet does not decode fails its own request in the same way. The connection and every other call on it continue. Routes that use a validating main relay forward such a packet to the endpoint that fails it, rather than closing on it.

Request IDs preserve their wire type: the number `1` and the string `"1"` are different identities. Naming an active request by its other wire type is a protocol violation, reported at once in place of a call that would wait forever. A reply that does so fails that one call with `Protocol`. A mismatched acknowledgment, a bulk answer whose assembled reply does not carry its parts' own ID, or a request or control message the owner receives that way ends the affected connection. Terminal failure delivers typed errors before unsubscribing and closing the connection, including for direct `Binding.client` callers whose environment remains open.

A packet that does not parse at all, is not exactly one message, names no request the receiver is tracking, or names a request already running on the owner cannot be attributed. It ends the connection, and the requests open on it fail as for any lost connection. So does a bulk part, or a part's acknowledgment, that does not decode: both ends are still pacing that transfer, and ending the connection is what retires the assembly on both. Connection I/O failures also end the affected connection. These are different from a valid request whose handler returns an oversized value.

The implementation follows the [Effect RPC server's acknowledgment and defect contract](https://github.com/Effect-TS/effect/blob/main/packages/effect/src/rpc/RpcServer.ts). Tests withhold acknowledgments, interrupt waiting handlers, check exact byte boundaries, and deliver more fragments than the transport inbox can hold at once. The external playground's `pnpm benchmark:transport` exercises real workers, renderer IPC and worker dependencies, including escaped Unicode and failed requests sharing a client with successful work.
