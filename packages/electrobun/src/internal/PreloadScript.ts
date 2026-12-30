import { SewedError } from "@sewed/core";
import type { Connection, ConnectionBridge, Wire } from "@sewed/core/desktop";

import { headerSize, isArrayBuffer, makeFramer, readChannel } from "./ChannelFrame.ts";

interface PendingRequest {
  readonly resolve: (value: { readonly result: unknown; readonly chan?: number }) => void;
  readonly reject: (error: SewedError) => void;
}

interface ChannelEntry {
  readonly connId: string;
  readonly chan: number;
  receive?: ((message: unknown) => void) | undefined;
  onClose?: ((reason: SewedError) => void) | undefined;
  pending: Array<Wire>;
  closed: boolean;
}

export interface WebSocketBridgeOptions {
  readonly port: number;
  readonly token: string;
  readonly pageUrl?: () => string;
  readonly WebSocket?: typeof globalThis.WebSocket;
}

type BridgeJsonValue =
  | string
  | number
  | boolean
  | null
  | ReadonlyArray<BridgeJsonValue>
  | BridgeJsonObject;

interface BridgeJsonObject {
  readonly [key: string]: BridgeJsonValue | undefined;
}

type BridgeRequestPayload =
  | { readonly t: "hello"; readonly pageUrl: string }
  | { readonly t: "open"; readonly session: string; readonly slot: string; readonly connId: string }
  | { readonly t: "observe"; readonly session: string; readonly batch: string };

const isRecord = (value: unknown): value is BridgeJsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const errorOfCode = (code: unknown, message: string): SewedError =>
  new SewedError({
    code:
      code === "Startup" ||
      code === "Protocol" ||
      code === "Native" ||
      code === "Closed" ||
      code === "Limit" ||
      code === "Unknown"
        ? code
        : "Protocol",
    message,
  });

/**
 * Typed `ConnectionBridge` over Sewed's authenticated loopback WebSocket (`LoopbackServer`).
 * Runs in browser webviews (injected by `generatePreloadScript`) and directly in Node/Bun tests.
 */
export const createWebSocketBridge = (
  options: WebSocketBridgeOptions,
): ConnectionBridge & { readonly closeSocket: () => void } => {
  const WS = options.WebSocket ?? globalThis.WebSocket;
  const pageUrl =
    options.pageUrl ??
    (() => (typeof globalThis.location === "object" ? globalThis.location.href : "about:blank"));

  let socket: WebSocket | undefined;
  let openPromise: Promise<WebSocket> | undefined;
  let nextId = 1;
  let session: string | undefined;
  let observing = false;

  const pending = new Map<number, PendingRequest>();
  const channels = new Map<number, ChannelEntry>();
  const channelById = new Map<string, number>();
  let lastChan = -1;
  let lastEntry: ChannelEntry | undefined;
  const frame = makeFramer(256 * 1024 + 9);

  const lookupChannel = (chan: number): ChannelEntry | undefined => {
    if (chan === lastChan && lastEntry !== undefined && !lastEntry.closed) {
      return lastEntry;
    }
    const entry = channels.get(chan);
    if (entry !== undefined && !entry.closed) {
      lastChan = chan;
      lastEntry = entry;
      return entry;
    }
    return undefined;
  };

  const failAll = (reason: SewedError) => {
    for (const waiter of pending.values()) {
      waiter.reject(reason);
    }
    pending.clear();
    for (const entry of channels.values()) {
      if (entry.closed) {
        continue;
      }
      entry.closed = true;
      entry.pending.length = 0;
      entry.onClose?.(reason);
    }
    channels.clear();
    channelById.clear();
    lastChan = -1;
    lastEntry = undefined;
    session = undefined;
  };

  const ensureSocket = (): Promise<WebSocket> => {
    if (socket !== undefined && socket.readyState === WS.OPEN) {
      return Promise.resolve(socket);
    }
    if (openPromise !== undefined) {
      return openPromise;
    }
    openPromise = new Promise<WebSocket>((resolve, reject) => {
      const ws = new WS(`ws://127.0.0.1:${options.port}/sewed`, `sewed.${options.token}`);
      ws.binaryType = "arraybuffer";
      socket = ws;
      let settled = false;

      ws.addEventListener("open", () => {
        settled = true;
        resolve(ws);
      });

      ws.addEventListener("message", (event) => {
        const data: unknown = event.data;
        if (typeof data === "string") {
          if (data.length > 3 && data.charCodeAt(0) === 68 && data.charCodeAt(1) === 58) {
            let sep = 2;
            let chan = 0;
            const len = data.length;
            while (sep < len) {
              const code = data.charCodeAt(sep);
              if (code === 58) {
                break;
              }
              if (code < 48 || code > 57) {
                return;
              }
              chan = chan * 10 + (code - 48);
              sep++;
            }
            if (sep < 3 || sep >= len) {
              return;
            }
            const entry = lookupChannel(chan);
            if (entry === undefined) {
              return;
            }
            const payload = data.slice(sep + 1);
            if (entry.receive !== undefined) {
              entry.receive(payload);
            } else {
              entry.pending.push(payload);
            }
            return;
          }
          if (!data.startsWith("C:")) {
            return;
          }
          let parsed: unknown;
          try {
            parsed = JSON.parse(data.slice(2));
          } catch {
            return;
          }
          if (!isRecord(parsed) || typeof parsed.t !== "string") {
            return;
          }
          if (parsed.t === "ok" && typeof parsed.id === "number") {
            const waiter = pending.get(parsed.id);
            if (waiter !== undefined) {
              pending.delete(parsed.id);
              waiter.resolve({
                result: parsed.result,
                ...(typeof parsed.chan === "number" ? { chan: parsed.chan } : null),
              });
            }
          } else if (parsed.t === "err" && typeof parsed.id === "number") {
            const waiter = pending.get(parsed.id);
            if (waiter !== undefined) {
              pending.delete(parsed.id);
              waiter.reject(
                errorOfCode(
                  parsed.code,
                  typeof parsed.message === "string" ? parsed.message : "Bridge request failed",
                ),
              );
            }
          } else if (parsed.t === "packet" && typeof parsed.connId === "string") {
            const chan = channelById.get(parsed.connId);
            if (chan !== undefined) {
              const entry = channels.get(chan);
              if (entry !== undefined && !entry.closed) {
                entry.closed = true;
                entry.pending.length = 0;
                channels.delete(chan);
                channelById.delete(parsed.connId);
                entry.onClose?.(
                  new SewedError({
                    code: "Closed",
                    message:
                      typeof parsed.error === "string" ? parsed.error : "Binding connection closed",
                  }),
                );
              }
            }
          }
          return;
        }
        if (isArrayBuffer(data)) {
          const bytes = new Uint8Array(data);
          const chan = readChannel(bytes);
          if (chan === undefined) {
            return;
          }
          const entry = lookupChannel(chan);
          if (entry === undefined) {
            return;
          }
          const payload = bytes.subarray(headerSize(chan));
          if (entry.receive !== undefined) {
            entry.receive(payload);
          } else {
            entry.pending.push(new Uint8Array(payload));
          }
        }
      });

      ws.addEventListener("error", () => {
        if (!settled) {
          settled = true;
          openPromise = undefined;
          socket = undefined;
          reject(
            new SewedError({
              code: "Startup",
              message: "Could not connect renderer to Sewed Electrobun host",
            }),
          );
        }
      });

      ws.addEventListener("close", () => {
        const closedError = new SewedError({
          code: "Closed",
          message: "Renderer bridge disconnected",
        });
        if (!settled) {
          settled = true;
          reject(closedError);
        }
        if (socket === ws) {
          socket = undefined;
          openPromise = undefined;
        }
        failAll(closedError);
      });
    });
    return openPromise;
  };

  const request = async (
    payload: BridgeRequestPayload,
  ): Promise<{ readonly result: unknown; readonly chan?: number }> => {
    const ws = await ensureSocket();
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      try {
        ws.send(`C:${JSON.stringify({ ...payload, id })}`);
      } catch (error) {
        pending.delete(id);
        reject(new SewedError({ code: "Closed", message: "Renderer socket closed", cause: error }));
      }
    });
  };

  const bridge: ConnectionBridge & { readonly closeSocket: () => void } = {
    kind: "connection",
    async hello() {
      failAll(new SewedError({ code: "Closed", message: "Renderer reconnecting" }));
      const { result } = await request({ t: "hello", pageUrl: pageUrl() });
      if (isRecord(result) && typeof result.session === "string") {
        session = result.session;
      }
      return result;
    },
    async open(token, slot, connId) {
      if (token !== session || channels.size >= 128 || channelById.has(connId)) {
        throw new SewedError({ code: "Protocol", message: "Invalid binding connection request" });
      }
      const { chan } = await request({ t: "open", session: token, slot, connId });
      if (
        typeof chan !== "number" ||
        !Number.isSafeInteger(chan) ||
        chan <= 0 ||
        channels.has(chan)
      ) {
        throw new SewedError({ code: "Protocol", message: "Host did not assign a channel" });
      }
      const entry: ChannelEntry = { connId, chan, pending: [], closed: false };
      channels.set(chan, entry);
      channelById.set(connId, chan);

      const close = () => {
        if (entry.closed) {
          return;
        }
        entry.closed = true;
        entry.pending.length = 0;
        channels.delete(chan);
        channelById.delete(connId);
        if (socket !== undefined && socket.readyState === WS.OPEN && session === token) {
          try {
            socket.send(`C:${JSON.stringify({ t: "close", session: token, connId })}`);
          } catch {
            // Socket already closing.
          }
        }
        entry.onClose?.(new SewedError({ code: "Closed", message: "Binding connection closed" }));
      };

      const textPrefix = `D:${chan}:`;
      const connection: Connection = {
        binaryHeadroom: headerSize(chan),
        send(wire) {
          if (entry.closed || socket === undefined || socket.readyState !== WS.OPEN) {
            throw new SewedError({ code: "Closed", message: "Binding connection closed" });
          }
          if (typeof wire === "string") {
            socket.send(`${textPrefix}${wire}`);
          } else {
            socket.send(frame(chan, wire));
          }
        },
        subscribe(receive, onClose) {
          if (entry.closed) {
            onClose(new SewedError({ code: "Closed", message: "Binding connection closed" }));
            return () => {};
          }
          entry.receive = receive;
          entry.onClose = onClose;
          if (entry.pending.length > 0) {
            const queued = entry.pending.splice(0, entry.pending.length);
            for (const item of queued) {
              receive(item);
            }
          }
          return () => {
            entry.receive = undefined;
            entry.onClose = undefined;
          };
        },
        close,
      };
      return connection;
    },
    async observe(token, batch) {
      if (
        token !== session ||
        observing ||
        typeof batch !== "string" ||
        batch.length > 256 * 1024
      ) {
        throw new SewedError({ code: "Protocol", message: "Invalid diagnostic batch" });
      }
      observing = true;
      try {
        await request({ t: "observe", session: token, batch });
      } finally {
        observing = false;
      }
    },
    disconnect(token) {
      if (token !== session) {
        return;
      }
      if (socket !== undefined && socket.readyState === WS.OPEN) {
        try {
          socket.send(`C:${JSON.stringify({ t: "disconnect", session: token })}`);
        } catch {
          // Socket already closing.
        }
      }
      failAll(new SewedError({ code: "Closed", message: "Renderer disconnected" }));
    },
    closeSocket() {
      try {
        socket?.close(1000, "Closed");
      } catch {
        // Ignore close errors.
      }
      socket = undefined;
      openPromise = undefined;
    },
  };

  return bridge;
};

/**
 * Generates a zero-dependency browser preload script injected into an Electrobun `BrowserWindow`.
 * Captures the loopback port and 256-bit per-window token inside a private closure and defines an
 * immutable `window.sewed` implementing Sewed's `ConnectionBridge`.
 */
export const generatePreloadScript = (port: number, token: string): string =>
  `(() => {
  if (typeof window === "undefined" || window !== window.top) return;
  const PORT = ${JSON.stringify(port)};
  const TOKEN = ${JSON.stringify(token)};
  let ws;
  let opening;
  let nextId = 1;
  let session;
  let observing = false;
  let prefetchedHello;
  let helloCalled = false;
  const pending = new Map();
  const channels = new Map();
  const channelById = new Map();
  let lastChan = -1;
  let lastCh;
  let txScratch = new Uint8Array(16387);
  const lookup = (chan) => {
    if (chan === lastChan && lastCh && !lastCh.closed) return lastCh;
    const ch = channels.get(chan);
    if (ch && !ch.closed) { lastChan = chan; lastCh = ch; return ch; }
    return undefined;
  };
  const makeError = (code, message) => {
    const err = new Error(message);
    err._tag = "SewedError";
    err.code = code;
    return err;
  };
  const failAll = (err) => {
    prefetchedHello = undefined;
    for (const w of pending.values()) w.reject(err);
    pending.clear();
    for (const c of channels.values()) {
      if (c.closed) continue;
      c.closed = true;
      c.pending.length = 0;
      if (c.onClose) c.onClose(err);
    }
    channels.clear();
    channelById.clear();
    lastChan = -1;
    lastCh = undefined;
    session = undefined;
  };
  const sendControl = (s, payload) => {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      try { s.send("C:" + JSON.stringify({ ...payload, id })); }
      catch { pending.delete(id); reject(makeError("Closed", "Renderer socket closed")); }
    });
  };
  const ensure = () => {
    if (ws && ws.readyState === 1) return Promise.resolve(ws);
    if (opening) return opening;
    opening = new Promise((resolve, reject) => {
      const s = new WebSocket("ws://127.0.0.1:" + PORT + "/sewed", "sewed." + TOKEN);
      s.binaryType = "arraybuffer";
      ws = s;
      let settled = false;
      s.addEventListener("open", () => {
        settled = true;
        resolve(s);
        if (!helloCalled && !session && typeof location === "object" && location.href !== "about:blank") {
          const href = location.href;
          const promise = sendControl(s, { t: "hello", pageUrl: href });
          promise.catch(() => {});
          prefetchedHello = { href, promise };
        }
      });
      s.addEventListener("message", (ev) => {
        const d = ev.data;
        if (typeof d === "string") {
          if (d.length > 3 && d.charCodeAt(0) === 68 && d.charCodeAt(1) === 58) {
            let sep = 2;
            let chan = 0;
            const len = d.length;
            while (sep < len) {
              const code = d.charCodeAt(sep);
              if (code === 58) break;
              if (code < 48 || code > 57) return;
              chan = chan * 10 + (code - 48);
              sep++;
            }
            if (sep < 3 || sep >= len) return;
            const ch = lookup(chan);
            if (!ch) return;
            const body = d.slice(sep + 1);
            if (ch.receive) ch.receive(body); else ch.pending.push(body);
            return;
          }
          if (!d.startsWith("C:")) return;
          let msg;
          try { msg = JSON.parse(d.slice(2)); } catch { return; }
          if (!msg || typeof msg.t !== "string") return;
          if (msg.t === "ok") {
            const w = pending.get(msg.id);
            if (w) { pending.delete(msg.id); w.resolve(msg); }
          } else if (msg.t === "err") {
            const w = pending.get(msg.id);
            if (w) { pending.delete(msg.id); w.reject(makeError(msg.code || "Protocol", msg.message || "Bridge error")); }
          } else if (msg.t === "packet") {
            const cid = channelById.get(msg.connId);
            if (cid !== undefined) {
              const ch = channels.get(cid);
              if (ch && !ch.closed) {
                ch.closed = true;
                ch.pending.length = 0;
                channels.delete(cid);
                channelById.delete(msg.connId);
                if (ch.onClose) ch.onClose(makeError("Closed", msg.error || "Binding closed"));
              }
            }
          }
          return;
        }
        if (d instanceof ArrayBuffer) {
          const bytes = new Uint8Array(d);
          let channel;
          if (bytes[0] === 1 && bytes.length >= 3) channel = bytes[1] | (bytes[2] << 8);
          else if (bytes[0] === 2 && bytes.length >= 9) {
            channel = new DataView(d).getFloat64(1, true);
            if (!Number.isSafeInteger(channel) || channel <= 65535) return;
          } else return;
          const ch = lookup(channel);
          if (!ch) return;
          const view = bytes.subarray(channel <= 65535 ? 3 : 9);
          if (ch.receive) ch.receive(view); else ch.pending.push(new Uint8Array(view));
        }
      });
      s.addEventListener("error", () => {
        if (!settled) { settled = true; opening = undefined; ws = undefined; reject(makeError("Startup", "Could not connect to Sewed host")); }
      });
      s.addEventListener("close", () => {
        const err = makeError("Closed", "Renderer bridge disconnected");
        if (!settled) { settled = true; reject(err); }
        if (ws === s) { ws = undefined; opening = undefined; }
        failAll(err);
      });
    });
    return opening;
  };
  const req = async (payload) => sendControl(await ensure(), payload);
  const bridge = Object.freeze({
    kind: "connection",
    async hello() {
      helloCalled = true;
      const prefetched = prefetchedHello;
      prefetchedHello = undefined;
      if (prefetched && prefetched.href === location.href && ws && ws.readyState === 1) {
        const reply = await prefetched.promise;
        if (reply.result && typeof reply.result.session === "string") session = reply.result.session;
        return reply.result;
      }
      failAll(makeError("Closed", "Renderer reconnecting"));
      const reply = await req({ t: "hello", pageUrl: location.href });
      if (reply.result && typeof reply.result.session === "string") session = reply.result.session;
      return reply.result;
    },
    async open(token, slot, connId) {
      if (token !== session || channels.size >= 128 || channelById.has(connId))
        throw makeError("Protocol", "Invalid binding connection");
      const reply = await req({ t: "open", session: token, slot, connId });
      const chan = reply.chan;
      if (!Number.isSafeInteger(chan) || chan <= 0 || channels.has(chan))
        throw makeError("Protocol", "Invalid binding channel");
      const entry = { connId, chan, pending: [], closed: false, receive: undefined, onClose: undefined };
      channels.set(chan, entry);
      channelById.set(connId, chan);
      const close = () => {
        if (entry.closed) return;
        entry.closed = true;
        entry.pending.length = 0;
        channels.delete(chan);
        channelById.delete(connId);
        if (ws && ws.readyState === 1 && session === token) {
          try { ws.send("C:" + JSON.stringify({ t: "close", session: token, connId })); } catch {}
        }
        if (entry.onClose) entry.onClose(makeError("Closed", "Binding closed"));
      };
      const textPrefix = "D:" + chan + ":";
      const size = chan <= 65535 ? 3 : 9;
      const header = new Uint8Array(size);
      if (size === 3) header.set([1, chan & 255, chan >> 8]);
      else {
        header[0] = 2;
        new DataView(header.buffer).setFloat64(1, chan, true);
      }
      return {
        binaryHeadroom: size,
        send(wire) {
          if (entry.closed || !ws || ws.readyState !== 1) throw makeError("Closed", "Binding closed");
          if (typeof wire === "string") { ws.send(textPrefix + wire); return; }
          const total = size + wire.byteLength;
          if (wire.byteOffset === size && wire.buffer instanceof ArrayBuffer && wire.buffer.byteLength === total) {
            const framed = new Uint8Array(wire.buffer);
            let i = 0;
            while (i < size && framed[i] === 0) i++;
            if (i === size) {
              framed.set(header);
              ws.send(framed);
              return;
            }
          }
          if (total <= 262153 && txScratch.byteLength < total) txScratch = new Uint8Array(total);
          const frame = total <= txScratch.byteLength ? txScratch.subarray(0, total) : new Uint8Array(total);
          frame.set(header);
          frame.set(wire, size);
          ws.send(frame);
        },
        subscribe(receive, onClose) {
          if (entry.closed) { onClose(makeError("Closed", "Binding closed")); return () => {}; }
          entry.receive = receive;
          entry.onClose = onClose;
          if (entry.pending.length > 0) {
            const queued = entry.pending.splice(0, entry.pending.length);
            for (const item of queued) receive(item);
          }
          return () => { entry.receive = undefined; entry.onClose = undefined; };
        },
        close,
      };
    },
    async observe(token, batch) {
      if (token !== session || observing || typeof batch !== "string" || batch.length > 262144)
        throw makeError("Protocol", "Invalid diagnostic batch");
      observing = true;
      try { await req({ t: "observe", session: token, batch }); }
      finally { observing = false; }
    },
    disconnect(token) {
      if (token !== session) return;
      if (ws && ws.readyState === 1) {
        try { ws.send("C:" + JSON.stringify({ t: "disconnect", session: token })); } catch {}
      }
      failAll(makeError("Closed", "Renderer disconnected"));
    },
  });
  Object.defineProperty(window, "sewed", { value: bridge, configurable: false, writable: false });
  if (typeof location === "object" && location.href !== "about:blank") {
    ensure().catch(() => {});
  }
})();`;
