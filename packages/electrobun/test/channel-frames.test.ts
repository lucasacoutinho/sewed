import assert from "node:assert/strict";
import { test } from "node:test";
import { startLoopbackServer } from "../src/internal/LoopbackServer.ts";
import { createWebSocketBridge } from "../src/internal/PreloadScript.ts";
import { headerSize, makeFramer, readChannel } from "../src/internal/ChannelFrame.ts";

const isUint8Array = (value: unknown): value is Uint8Array =>
  Object.prototype.toString.call(value) === "[object Uint8Array]";

void test("binary channel ids stay distinct across 16-bit rollover, including late frames", () => {
  const frame = makeFramer(1024);
  for (const chan of [1, 65_535, 65_536, 65_537, 2 ** 32 + 1, Number.MAX_SAFE_INTEGER]) {
    const size = headerSize(chan);
    const owned = new Uint8Array(size + 2);
    owned.set([7, 8], size);
    const encoded = frame(chan, owned.subarray(size));
    assert.equal(encoded.buffer, owned.buffer);
    assert.equal(readChannel(encoded), chan);
    const packet = new Uint8Array(32);
    packet.set(frame(chan, Uint8Array.of(7, 8)), 6);
    const view = packet.subarray(6, 6 + size + 2);
    assert.equal(readChannel(view), chan);
    assert.deepEqual([...view.subarray(size)], [7, 8]);
  }
  assert.equal(readChannel(Uint8Array.of(2, 0, 1)), undefined);
  const invalid = new Uint8Array(9);
  invalid[0] = 2;
  for (const chan of [0, 1, 65_535, 65_536.5, Infinity, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) {
    new DataView(invalid.buffer).setFloat64(1, chan, true);
    assert.equal(readChannel(invalid), undefined);
  }
});

void test(
  "a long-lived peer and new binary calls survive 65535 loopback opens",
  { timeout: 60_000 },
  async (t) => {
    const server = await startLoopbackServer();
    let closed = 0;
    const registered = server.register({
      hello: () => ({ session: "s", runtimeId: "r", tracing: false, bindings: [] }),
      open: async (_session, _slot, id, peer) => {
        peer.subscribe(
          (value) => {
            if (isUint8Array(value)) {
              peer.send(value);
            }
          },
          () => closed++,
        );
        return String(id);
      },
      closeConnection() {},
      configure() {},
      disconnect() {},
      dispose() {},
      navigated() {},
      observe() {},
    });
    const bridge = createWebSocketBridge({
      port: server.port,
      token: registered.token,
      pageUrl: () => "https://app.test/",
    });
    t.after(async () => {
      bridge.closeSocket();
      registered.unregister();
      await server.close();
    });
    await bridge.hello();
    const open = (n: number) =>
      bridge.open("s", "slot", `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`);
    const persistent = await open(0);
    const received: Array<unknown> = [];
    persistent.subscribe(
      (value) => received.push(value),
      () => {},
    );
    for (let start = 1; start <= 65_536; start += 32) {
      await Promise.all(
        Array.from({ length: 32 }, async (_, i) => {
          const conn = await open(start + i);
          conn.close();
        }),
      );
    }
    const wide = await open(65_537);
    assert.equal(wide.binaryHeadroom, 9);
    wide.subscribe(
      (value) => received.push(value),
      () => {},
    );
    persistent.send(Uint8Array.of(1));
    wide.send(Uint8Array.of(2));
    // The response follows both binary echoes on this socket.
    await bridge.observe("s", "drain");
    assert.deepEqual(received, [Uint8Array.of(1), Uint8Array.of(2)]);
    assert.equal(closed, 65_536);
    wide.close();
    persistent.close();
    await bridge.observe("s", "drain");
    assert.equal(closed, 65_538);
  },
);
