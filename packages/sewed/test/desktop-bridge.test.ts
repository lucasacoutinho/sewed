import assert from "node:assert/strict";
import { test } from "node:test";
import { Effect, Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";
import { Binding, Decidables, Decision, Renderer, SewedError } from "../src/index.ts";
import { App, BrowserWindow, DesktopBridge, host } from "../src/desktop.ts";
import * as Testing from "../src/Testing.ts";
import { pair } from "../src/internal/Transport.ts";

test("Renderer.view validates views:// paths and rejects traversal", () => {
  const valid = Renderer.view("mainview/index.html");
  assert.equal(valid.url.href, "views://mainview/index.html");
  assert.throws(() => Renderer.view("../secret/index.html"), /Invalid view path/);
  assert.throws(() => Renderer.view("/absolute/index.html"), /Invalid view path/);
  assert.throws(() => Renderer.view("onlyhost"), /Invalid view path/);
  assert.throws(() => Renderer.view("mainview/../other/index.html"), /Invalid view path/);
});

test("DesktopBridge enforces bound document, same-document navigation, and teardown", async () => {
  const Ping = RpcGroup.make(Rpc.make("ping", { success: Schema.String, error: SewedError }));
  const Slot = Binding.slot("bridge-ping", Ping);

  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const owner = yield* host(Ping, (implement) =>
          implement({ ping: () => Effect.succeed("pong") }),
        );
        const packets: Array<{ readonly connection: string; readonly error: string }> = [];
        let duringTeardown: Promise<string> | undefined;
        const bridge = yield* DesktopBridge.make({
          surfaceId: "test-surface",
          onPacket: (packet) => {
            packets.push(packet);
            // A synchronous close callback must not be able to reopen the retired session.
            duringTeardown = bridge.open(hello.session, Slot.key, packet.connection, pair()[1]);
          },
        });
        bridge.configure(new URL("views://mainview/index.html"), [Binding.to(Slot, owner)]);

        assert.throws(
          () => bridge.hello("https://evil.example/index.html"),
          /Unbound renderer document/,
        );

        const hello = bridge.hello("views://mainview/index.html#tab-1");
        assert.equal(hello.bindings.length, 1);

        const [clientConn, serverConn] = pair();
        const connId = "11111111-1111-4111-8111-111111111111";
        const opened = yield* Effect.promise(() =>
          bridge.open(hello.session, Slot.key, connId, serverConn),
        );
        assert.equal(opened, connId);

        // Same-document navigation preserves session.
        bridge.navigated(true, "views://mainview/index.html?page=2");
        assert.equal(packets.length, 0);

        // Full navigation tears down active connection and notifies renderer.
        bridge.navigated(false);
        assert.equal(packets.length, 1);
        assert.equal(packets[0]?.connection, connId);
        yield* Effect.promise(() => {
          assert.ok(duringTeardown);
          return assert.rejects(duringTeardown, /Invalid binding connection/);
        });
        clientConn.close();
      }),
    ).pipe(Effect.provide(Testing.main)),
  );
});

test("Testing.desktop supports App.decide quit veto and Window.Close veto", async () => {
  const memory = Testing.desktop({ appName: "veto-test" });

  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        let allowClose = false;
        const win = yield* BrowserWindow.make({ title: "Guarded" });
        yield* win.decide(
          Decidables.Window.Close,
          Decision.async(() => Effect.succeed(allowClose ? "allow" : "deny")),
        );
        yield* win.close;
        yield* Effect.sleep("15 millis");
        assert.equal(yield* win.closed, false);

        allowClose = true;
        yield* win.close;
        yield* win.awaitClosed;
        assert.equal(yield* win.closed, true);
        assert.equal((yield* App.windows).length, 0);

        const defaultEntry = yield* App.renderer();
        assert.equal(defaultEntry.url.href, "memory://renderer/index.html");
        const namedEntry = yield* App.renderer("settings");
        assert.equal(namedEntry.url.href, "memory://renderer/settings/index.html");
        const badEntry = yield* Effect.flip(App.renderer("../escape"));
        assert.equal(badEntry.code, "Protocol");
        const assetUrl = yield* App.asset("worker.mjs");
        assert.equal(assetUrl.protocol, "file:");
        const badAsset = yield* Effect.flip(App.asset("../escape.mjs"));
        assert.equal(badAsset.code, "Protocol");
      }),
    ).pipe(Effect.provide(memory.layer)),
  );
});
