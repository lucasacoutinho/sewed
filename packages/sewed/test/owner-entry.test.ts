import { Predicate } from "effect";
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
import { buildSync } from "esbuild";
import { binaryData, dataMessage, isFromChild, isFromMain } from "../lib/internal/SubprocessIpc.js";

const owner = { ownerId: "test", bindings: [], diagnostics: false, tracing: false };
const workerEntry = new URL("../lib/internal/worker-entry.js", import.meta.url);
const utilityEntry = new URL("../lib/internal/subprocess-utility-entry.js", import.meta.url);

void test("file launchers boot standalone owners without loading a second runtime", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sewed-owner-entry-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "package.json"), '{"type":"module"}');
  for (const name of ["OwnerEntry", "SubprocessIpc", "worker-entry", "subprocess-utility-entry"]) {
    copyFileSync(new URL(`../lib/internal/${name}.js`, import.meta.url), join(dir, name + ".js"));
  }
  for (const [kind, format] of [
    ["worker", "esm"],
    ["utility", "cjs"],
  ] as const) {
    const path = join(dir, kind + (format === "esm" ? ".mjs" : ".cjs"));
    buildSync({
      stdin: {
        resolveDir: import.meta.dirname,
        contents: `import { RpcGroup } from "effect/rpc";
          import {define} from "@sewed/core/${kind}";
          export default define(RpcGroup.make(), impl => impl({}));`,
      },
      platform: "node",
      bundle: true,
      format,
      outfile: path,
    });
    const data = { ...owner, url: pathToFileURL(path).href };
    const child =
      kind === "worker"
        ? new Worker(join(dir, "worker-entry.js"), { workerData: data, execArgv: [] })
        : fork(join(dir, "subprocess-utility-entry.js"), { execArgv: [] });
    t.after(async () => {
      if ("postMessage" in child) {
        await child.terminate();
      } else if (child.exitCode === null) {
        child.kill();
      }
    });
    const ready = once(child, "message");
    const exit = once(child, "exit");
    if (!("postMessage" in child)) {
      child.send({ _tag: "Init", ...data });
    }
    const [message] = await ready;
    assert.equal(message._tag, "Ready", JSON.stringify(message));
    if ("postMessage" in child) {
      child.postMessage({ _tag: "Shutdown" });
    } else {
      child.send({ _tag: "Shutdown" });
      // An acknowledgement can be in the same IPC read as Shutdown.
      child.send({ _tag: "DiagnosticsAck" });
    }
    assert.equal((await exit)[0], 0);
  }
});

void test("a worker rejects malformed bindings before importing the entry", async () => {
  const url = "data:text/javascript,throw new Error('entry was evaluated')";
  const child = new Worker(workerEntry, {
    workerData: { ...owner, url, bindings: [{}] },
    execArgv: [],
  });
  const exit = once(child, "exit");
  const [failure] = await once(child, "message");
  assert.equal(failure._tag, "Failed");
  assert.match(failure.message, /initialization data/);
  assert.equal((await exit)[0], 1);
});

void test("a subprocess rejects malformed initialization before evaluating its utility", async (t) => {
  const child = fork(utilityEntry, { execArgv: [] });
  t.after(() => {
    if (child.exitCode === null) {
      child.kill();
    }
  });
  const exit = once(child, "exit");
  const reply = once(child, "message");
  child.send({ ...owner, _tag: "Init", url: utilityEntry.href, binaryIpc: "yes" });
  const [failure] = await reply;
  assert.equal(failure._tag, "Failed");
  assert.match(failure.message, /initialization message/);
  assert.equal((await exit)[0], 1);
});

void test("shutdown interrupts an entry suspended in import", { timeout: 5000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sewed-import-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "stall.mjs");
  writeFileSync(
    path,
    `import {parentPort} from "node:worker_threads";
    if(parentPort) parentPort.postMessage("loading"); else process.send("loading");
    await new Promise(()=>{});`,
  );
  const data = { ...owner, url: pathToFileURL(path).href };
  const worker = new Worker(workerEntry, { workerData: data, execArgv: [] });
  const utility = fork(utilityEntry, { execArgv: [] });
  t.after(async () => {
    await worker.terminate();
    if (utility.exitCode === null) {
      utility.kill();
    }
  });
  const loaded = Promise.all([once(worker, "message"), once(utility, "message")]);
  const exits = Promise.all([once(worker, "exit"), once(utility, "exit")]);
  utility.send({ _tag: "Init", ...data });
  for (const [message] of await loaded) {
    assert.equal(message, "loading");
  }
  worker.postMessage({ _tag: "Shutdown" });
  utility.send({ _tag: "Shutdown" });
  for (const [code] of await exits) {
    assert.equal(code, 0);
  }
});

void test("subprocess IPC accepts diagnostics controls and rejects malformed ones", () => {
  const init = { _tag: "Init", url: utilityEntry.href, ownerId: "test", bindings: [] };
  assert.ok(isFromMain(init, false));
  assert.ok(isFromMain({ ...init, diagnostics: true, tracing: false }, false));
  assert.equal(isFromMain({ ...init, diagnostics: "yes" }, false), false);
  assert.equal(isFromMain({ ...init, tracing: 1 }, false), false);
  assert.ok(isFromMain({ _tag: "DiagnosticsAck" }, false));
  assert.ok(isFromChild({ _tag: "Diagnostics", events: [], dropped: 0 }, false));
  assert.equal(isFromChild({ _tag: "Diagnostics", events: {}, dropped: 0 }, false), false);
  assert.equal(isFromChild({ _tag: "Diagnostics", events: [] }, false), false);
});

void test("binary IPC honors negotiation and exposes only the selected byte range", () => {
  const input = Uint8Array.of(5, 1, 2, 3, 6).subarray(1, 4);
  const data = dataMessage(1, input, true);
  assert.ok(data._tag === "DataBin" && Predicate.isUint8Array(data.data));
  assert.deepEqual(new Uint8Array(data.data.buffer), Uint8Array.of(1, 2, 3));
  assert.ok(isFromChild(data, true) && isFromMain(data, true));
  assert.equal(isFromChild(data, false), false);
  assert.equal(isFromMain(data, false), false);
  assert.ok(!isFromChild({ ...data, chan: -1 }, true));
  assert.ok(!isFromMain({ ...data, data: [1, 2, 3] }, true));
  assert.ok(!isFromMain({ ...data, data: { [Symbol.toStringTag]: "Uint8Array" } }, true));
  const legacy = dataMessage(1, input, false);
  assert.ok(legacy._tag === "DataBin" && typeof legacy.data === "string");
  assert.deepEqual(binaryData(legacy.data), input);
});
