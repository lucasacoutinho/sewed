import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { Duplex } from "node:stream";
import { SewedError } from "@sewed/core";
import { DesktopBridge } from "@sewed/core/desktop";
import type { Connection, SessionBridge, Wire } from "@sewed/core/desktop";

const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MAX_FRAME_BYTES = DesktopBridge.maxMessageBytes + 1024;
const PROTOCOL_PREFIX = "sewed.";
const BINARY_DATA_TAG = 1;

interface SocketLike {
  sendText(data: string): void;
  sendBinary(data: Uint8Array): void;
  sendBinaryChannel(chan: number, payload: Uint8Array): void;
  close(code?: number, reason?: string): void;
}

interface ChannelPeer {
  readonly id: string;
  readonly chan: number;
  receive?: ((message: unknown) => void) | undefined;
  onClose?: ((reason: SewedError) => void) | undefined;
  pending: Wire[];
  closed: boolean;
}

interface RegisteredSurface {
  readonly token: string;
  readonly tokenBytes: Buffer;
  readonly bridge: SessionBridge;
  socket?: SocketLike | undefined;
  readonly channels: Map<number, ChannelPeer>;
  readonly channelById: Map<string, number>;
  nextChan: number;
  lastChan: number;
  lastPeer?: ChannelPeer | undefined;
}

type ControlMessage =
  | { readonly t: "hello"; readonly id: number; readonly pageUrl: string }
  | {
      readonly t: "open";
      readonly id: number;
      readonly session: string;
      readonly slot: string;
      readonly connId: string;
    }
  | { readonly t: "close"; readonly session: string; readonly connId: string }
  | { readonly t: "disconnect"; readonly session: string }
  | {
      readonly t: "observe";
      readonly id: number;
      readonly session: string;
      readonly batch: string;
    };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const parseControl = (raw: string): ControlMessage | undefined => {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!isRecord(value) || typeof value.t !== "string") return undefined;
  switch (value.t) {
    case "hello":
      return typeof value.id === "number" && typeof value.pageUrl === "string"
        ? { t: "hello", id: value.id, pageUrl: value.pageUrl }
        : undefined;
    case "open":
      return typeof value.id === "number" &&
        typeof value.session === "string" &&
        typeof value.slot === "string" &&
        typeof value.connId === "string"
        ? {
            t: "open",
            id: value.id,
            session: value.session,
            slot: value.slot,
            connId: value.connId,
          }
        : undefined;
    case "close":
      return typeof value.session === "string" && typeof value.connId === "string"
        ? { t: "close", session: value.session, connId: value.connId }
        : undefined;
    case "disconnect":
      return typeof value.session === "string"
        ? { t: "disconnect", session: value.session }
        : undefined;
    case "observe":
      return typeof value.id === "number" &&
        typeof value.session === "string" &&
        typeof value.batch === "string"
        ? { t: "observe", id: value.id, session: value.session, batch: value.batch }
        : undefined;
    default:
      return undefined;
  }
};

const encodeWsFrame = (opcode: number, payload: Buffer): Buffer => {
  const len = payload.byteLength;
  let headerLen = 2;
  if (len >= 65536) headerLen = 10;
  else if (len >= 126) headerLen = 4;
  const frame = Buffer.allocUnsafe(headerLen + len);
  frame[0] = 0x80 | opcode;
  if (len < 126) {
    frame[1] = len;
  } else if (len < 65536) {
    frame[1] = 126;
    frame.writeUInt16BE(len, 2);
  } else {
    frame[1] = 127;
    frame.writeBigUInt64BE(BigInt(len), 2);
  }
  payload.copy(frame, headerLen);
  return frame;
};

const frameBinaryWithHeadroom = (chan: number, payload: Uint8Array): Uint8Array | undefined => {
  if (
    payload.byteOffset === 3 &&
    payload.buffer instanceof ArrayBuffer &&
    payload.buffer.byteLength === payload.byteLength + 3
  ) {
    const framed = new Uint8Array(payload.buffer, 0, payload.byteLength + 3);
    if (framed[0] === 0 && framed[1] === 0 && framed[2] === 0) {
      framed[0] = BINARY_DATA_TAG;
      framed[1] = chan & 0xff;
      framed[2] = (chan >> 8) & 0xff;
      return framed;
    }
  }
  return undefined;
};

const packBinaryDataFrame = (chan: number, payload: Uint8Array): Uint8Array => {
  const inPlace = frameBinaryWithHeadroom(chan, payload);
  if (inPlace !== undefined) return inPlace;
  const frame = new Uint8Array(3 + payload.byteLength);
  frame[0] = BINARY_DATA_TAG;
  frame[1] = chan & 0xff;
  frame[2] = (chan >> 8) & 0xff;
  frame.set(payload, 3);
  return frame;
};

interface BunServeWs {
  readonly data: { readonly surface: RegisteredSurface; socket?: SocketLike | undefined };
  sendText(data: string, compress?: boolean): number;
  sendBinary(data: Uint8Array, compress?: boolean): number;
  close(code?: number, reason?: string): void;
}

interface BunServer {
  readonly port: number;
  stop(closeActiveConnections?: boolean): void;
}

interface BunGlobal {
  serve(options: {
    readonly hostname: string;
    readonly port: number;
    readonly fetch: (
      request: Request,
      server: {
        upgrade: (
          request: Request,
          options: { data: { surface: RegisteredSurface }; headers?: Record<string, string> },
        ) => boolean;
      },
    ) => Response | undefined;
    readonly websocket: {
      readonly maxPayloadLength: number;
      readonly perMessageDeflate?: boolean;
      readonly open: (ws: BunServeWs) => void;
      readonly message: (ws: BunServeWs, message: string | Buffer | Uint8Array) => void;
      readonly close: (ws: BunServeWs) => void;
    };
  }): BunServer;
}

const bunRuntime = (): BunGlobal | undefined => {
  const candidate = (globalThis as { readonly Bun?: unknown }).Bun;
  if (
    typeof candidate === "object" &&
    candidate !== null &&
    "serve" in candidate &&
    typeof (candidate as { serve?: unknown }).serve === "function"
  )
    return candidate as BunGlobal;
  return undefined;
};

/**
 * Authenticated loopback WebSocket server multiplexing Sewed JSON and raw binary MessagePack
 * frames between Electrobun views and main. Uses `Bun.serve` under Bun and a zero-dependency
 * RFC 6455 loopback server under Node so tests and runtimes share the exact same protocol.
 */
export interface LoopbackServer {
  readonly port: number;
  readonly register: (bridge: SessionBridge) => {
    readonly token: string;
    readonly sendPacket: (connection: string, error: string) => void;
    readonly unregister: () => void;
  };
  readonly close: () => Promise<void>;
}

const createLoopbackCore = () => {
  const surfaces = new Map<string, RegisteredSurface>();

  const findSurface = (
    protocolHeader: string | null | undefined,
  ):
    | {
        readonly surface: RegisteredSurface;
        readonly protocol: string;
      }
    | undefined => {
    if (!protocolHeader) return undefined;
    for (const part of protocolHeader.split(",")) {
      const candidate = part.trim();
      if (!candidate.startsWith(PROTOCOL_PREFIX)) continue;
      const presented = candidate.slice(PROTOCOL_PREFIX.length);
      if (presented.length !== 64) continue;
      const presentedBytes = Buffer.from(presented, "utf8");
      for (const surface of surfaces.values()) {
        if (
          surface.tokenBytes.byteLength === presentedBytes.byteLength &&
          timingSafeEqual(surface.tokenBytes, presentedBytes)
        ) {
          return { surface, protocol: candidate };
        }
      }
    }
    return undefined;
  };

  const closeAllChannels = (surface: RegisteredSurface, reason: string) => {
    const error = new SewedError({ code: "Closed", message: reason });
    for (const peer of surface.channels.values()) {
      if (peer.closed) continue;
      peer.closed = true;
      peer.pending.length = 0;
      peer.onClose?.(error);
    }
    surface.channels.clear();
    surface.channelById.clear();
    surface.lastChan = -1;
    surface.lastPeer = undefined;
  };

  const lookupPeer = (surface: RegisteredSurface, chan: number): ChannelPeer | undefined => {
    if (chan === surface.lastChan && surface.lastPeer !== undefined && !surface.lastPeer.closed)
      return surface.lastPeer;
    const peer = surface.channels.get(chan);
    if (peer !== undefined && !peer.closed) {
      surface.lastChan = chan;
      surface.lastPeer = peer;
      return peer;
    }
    return undefined;
  };

  const detachSocket = (surface: RegisteredSurface, socket: SocketLike) => {
    if (surface.socket !== socket) return;
    surface.socket = undefined;
    closeAllChannels(surface, "Renderer disconnected");
    surface.bridge.dispose("renderer-disconnected");
  };

  const handleText = (surface: RegisteredSurface, socket: SocketLike, text: string) => {
    if (text.length > 3 && text.charCodeAt(0) === 68 && text.charCodeAt(1) === 58) {
      let sep = 2;
      let chan = 0;
      const len = text.length;
      while (sep < len) {
        const code = text.charCodeAt(sep);
        if (code === 58) break;
        if (code < 48 || code > 57) return;
        chan = chan * 10 + (code - 48);
        sep++;
      }
      if (sep < 3 || sep >= len) return;
      const peer = lookupPeer(surface, chan);
      if (peer === undefined) return;
      const payload = text.slice(sep + 1);
      if (peer.receive !== undefined) peer.receive(payload);
      else peer.pending.push(payload);
      return;
    }
    if (!text.startsWith("C:")) return;
    const message = parseControl(text.slice(2));
    if (message === undefined) {
      socket.close(1008, "Invalid control message");
      return;
    }
    switch (message.t) {
      case "hello": {
        try {
          const result = surface.bridge.hello(message.pageUrl);
          socket.sendText(`C:${JSON.stringify({ t: "ok", id: message.id, result })}`);
        } catch (cause) {
          const error =
            cause instanceof SewedError
              ? cause
              : new SewedError({ code: "Protocol", message: "Renderer handshake failed", cause });
          socket.sendText(
            `C:${JSON.stringify({ t: "err", id: message.id, code: error.code, message: error.message })}`,
          );
        }
        return;
      }
      case "open": {
        const chan = surface.nextChan++;
        if (chan > 0xffff) {
          socket.sendText(
            `C:${JSON.stringify({ t: "err", id: message.id, code: "Limit", message: "Channel limit exceeded" })}`,
          );
          return;
        }
        const peerState: ChannelPeer = {
          id: message.connId,
          chan,
          pending: [],
          closed: false,
        };
        const textPrefix = `D:${chan}:`;
        const connection: Connection = {
          binaryHeadroom: 3,
          send(wire) {
            if (peerState.closed || surface.socket !== socket)
              throw new SewedError({ code: "Closed", message: "Renderer connection closed" });
            if (typeof wire === "string") {
              socket.sendText(`${textPrefix}${wire}`);
            } else {
              socket.sendBinaryChannel(chan, wire);
            }
          },
          subscribe(receive, onClose) {
            if (peerState.closed) {
              onClose(new SewedError({ code: "Closed", message: "Renderer connection closed" }));
              return () => {};
            }
            peerState.receive = receive;
            peerState.onClose = onClose;
            if (peerState.pending.length > 0) {
              const buffered = peerState.pending.splice(0, peerState.pending.length);
              for (const item of buffered) receive(item);
            }
            return () => {
              peerState.receive = undefined;
              peerState.onClose = undefined;
            };
          },
          close() {
            if (peerState.closed) return;
            peerState.closed = true;
            peerState.pending.length = 0;
            surface.channels.delete(chan);
            surface.channelById.delete(message.connId);
            peerState.onClose?.(
              new SewedError({ code: "Closed", message: "Binding connection closed" }),
            );
          },
        };
        surface.channels.set(chan, peerState);
        surface.channelById.set(message.connId, chan);
        void surface.bridge.open(message.session, message.slot, message.connId, connection).then(
          (openedId) => {
            if (surface.socket === socket && !peerState.closed) {
              socket.sendText(
                `C:${JSON.stringify({ t: "ok", id: message.id, result: openedId, chan })}`,
              );
            }
          },
          (cause) => {
            connection.close();
            if (surface.socket === socket) {
              const error =
                cause instanceof SewedError
                  ? cause
                  : new SewedError({ code: "Closed", message: "Binding open failed", cause });
              socket.sendText(
                `C:${JSON.stringify({ t: "err", id: message.id, code: error.code, message: error.message })}`,
              );
            }
          },
        );
        return;
      }
      case "close": {
        const chan = surface.channelById.get(message.connId);
        if (chan !== undefined) {
          const peer = surface.channels.get(chan);
          if (peer !== undefined && !peer.closed) {
            peer.closed = true;
            peer.pending.length = 0;
            surface.channels.delete(chan);
            surface.channelById.delete(message.connId);
            peer.onClose?.(new SewedError({ code: "Closed", message: "Renderer closed binding" }));
          }
        }
        surface.bridge.closeConnection(message.session, message.connId);
        return;
      }
      case "disconnect": {
        closeAllChannels(surface, "Renderer disconnected");
        surface.bridge.disconnect(message.session);
        return;
      }
      case "observe": {
        try {
          surface.bridge.observe(message.session, message.batch, process.pid);
          socket.sendText(`C:${JSON.stringify({ t: "ok", id: message.id, result: null })}`);
        } catch (cause) {
          const error =
            cause instanceof SewedError
              ? cause
              : new SewedError({ code: "Protocol", message: "Invalid observations", cause });
          socket.sendText(
            `C:${JSON.stringify({ t: "err", id: message.id, code: error.code, message: error.message })}`,
          );
        }
        return;
      }
    }
  };

  const handleBinary = (surface: RegisteredSurface, bytes: Uint8Array) => {
    if (bytes.byteLength < 3 || bytes[0] !== BINARY_DATA_TAG) return;
    const chan = (bytes[1] ?? 0) | ((bytes[2] ?? 0) << 8);
    const peer = lookupPeer(surface, chan);
    if (peer === undefined) return;
    const payload = bytes.subarray(3);
    if (peer.receive !== undefined) peer.receive(payload);
    else peer.pending.push(new Uint8Array(payload));
  };

  const register = (bridge: SessionBridge) => {
    const token = randomBytes(32).toString("hex");
    const surface: RegisteredSurface = {
      token,
      tokenBytes: Buffer.from(token, "utf8"),
      bridge,
      channels: new Map(),
      channelById: new Map(),
      nextChan: 1,
      lastChan: -1,
    };
    surfaces.set(token, surface);
    return {
      token,
      sendPacket(connection: string, error: string) {
        const chan = surface.channelById.get(connection);
        if (chan !== undefined) {
          const peer = surface.channels.get(chan);
          if (peer !== undefined && !peer.closed) {
            peer.closed = true;
            peer.pending.length = 0;
            surface.channels.delete(chan);
            surface.channelById.delete(connection);
          }
        }
        try {
          surface.socket?.sendText(
            `C:${JSON.stringify({ t: "packet", connId: connection, error })}`,
          );
        } catch {
          // Ignore send failures on already-closing sockets.
        }
      },
      unregister() {
        surfaces.delete(token);
        closeAllChannels(surface, "Window closed");
        try {
          surface.socket?.close(1000, "Window closed");
        } catch {
          // Ignore close errors.
        }
        surface.socket = undefined;
      },
    };
  };

  return {
    surfaces,
    findSurface,
    closeAllChannels,
    detachSocket,
    handleText,
    handleBinary,
    register,
  };
};

const startBunLoopbackServer = (bun: BunGlobal): LoopbackServer => {
  const {
    surfaces,
    findSurface,
    closeAllChannels,
    detachSocket,
    handleText,
    handleBinary,
    register,
  } = createLoopbackCore();
  // Bun's uWebSockets copies sendBinary() synchronously into its native write buffer,
  // so a shared scratch buffer avoids allocating a fresh 64 KiB+ frame on messages without headroom.
  let bunScratch = new Uint8Array(64 * 1024 + 3);
  const server = bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request, srv) {
      const url = new URL(request.url);
      if (url.pathname !== "/sewed") return new Response("Not Found", { status: 404 });
      const matched = findSurface(request.headers.get("sec-websocket-protocol"));
      if (matched === undefined) return new Response("Forbidden", { status: 403 });
      const upgraded = srv.upgrade(request, {
        data: { surface: matched.surface },
        headers: { "Sec-WebSocket-Protocol": matched.protocol },
      });
      return upgraded ? undefined : new Response("Upgrade failed", { status: 400 });
    },
    websocket: {
      maxPayloadLength: MAX_FRAME_BYTES,
      perMessageDeflate: false,
      open(ws) {
        const socket: SocketLike = {
          sendText: (data) => {
            ws.sendText(data, false);
          },
          sendBinary: (data) => {
            ws.sendBinary(data, false);
          },
          sendBinaryChannel: (chan, payload) => {
            const inPlace = frameBinaryWithHeadroom(chan, payload);
            if (inPlace !== undefined) {
              ws.sendBinary(inPlace, false);
              return;
            }
            const total = 3 + payload.byteLength;
            if (total <= MAX_FRAME_BYTES) {
              if (bunScratch.byteLength < total) bunScratch = new Uint8Array(total);
              bunScratch[0] = BINARY_DATA_TAG;
              bunScratch[1] = chan & 0xff;
              bunScratch[2] = (chan >> 8) & 0xff;
              bunScratch.set(payload, 3);
              ws.sendBinary(bunScratch.subarray(0, total), false);
            } else {
              ws.sendBinary(packBinaryDataFrame(chan, payload), false);
            }
          },
          close: (code, reason) => {
            ws.close(code, reason);
          },
        };
        ws.data.socket = socket;
        const surface = ws.data.surface;
        if (surface.socket !== undefined) {
          surface.socket.close(1000, "Replaced");
          closeAllChannels(surface, "Renderer reconnected");
        }
        surface.socket = socket;
      },
      message(ws, message) {
        const socket = ws.data.socket;
        if (socket === undefined) return;
        if (typeof message === "string") handleText(ws.data.surface, socket, message);
        else
          handleBinary(
            ws.data.surface,
            message instanceof Uint8Array
              ? message
              : new Uint8Array(
                  (message as ArrayBufferView).buffer,
                  (message as ArrayBufferView).byteOffset,
                  (message as ArrayBufferView).byteLength,
                ),
          );
      },
      close(ws) {
        const socket = ws.data.socket;
        if (socket !== undefined) detachSocket(ws.data.surface, socket);
      },
    },
  });
  return {
    port: server.port,
    register,
    close: async () => {
      for (const surface of surfaces.values()) {
        closeAllChannels(surface, "Host closed");
        surface.socket?.close(1000, "Host closed");
      }
      surfaces.clear();
      server.stop(true);
    },
  };
};

/**
 * Starts the loopback server synchronously when running under Bun (`Bun.serve`), returning
 * `undefined` on Node where binding the HTTP server is asynchronous.
 */
export const startLoopbackServerSync = (): LoopbackServer | undefined => {
  const bun = bunRuntime();
  return bun === undefined ? undefined : startBunLoopbackServer(bun);
};

export const startLoopbackServer = async (): Promise<LoopbackServer> => {
  const bun = bunRuntime();
  if (bun !== undefined) return startBunLoopbackServer(bun);

  const {
    surfaces,
    findSurface,
    closeAllChannels,
    detachSocket,
    handleText,
    handleBinary,
    register,
  } = createLoopbackCore();

  // Pure Node RFC 6455 loopback server for Node tests and non-Bun verification.
  const openNodeSockets = new Set<Duplex>();
  const server: Server = createServer((_req, res) => {
    res.writeHead(404);
    res.end();
  });

  server.on("upgrade", (req: IncomingMessage, rawSocket: Duplex, head: Buffer) => {
    const url = req.url ?? "";
    const key = req.headers["sec-websocket-key"];
    const matched = findSurface(
      Array.isArray(req.headers["sec-websocket-protocol"])
        ? req.headers["sec-websocket-protocol"].join(", ")
        : req.headers["sec-websocket-protocol"],
    );
    if (url !== "/sewed" || typeof key !== "string" || matched === undefined) {
      rawSocket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      rawSocket.destroy();
      return;
    }
    const accept = createHash("sha1").update(`${key}${WS_GUID}`).digest("base64");
    rawSocket.write(
      `HTTP/1.1 101 Switching Protocols\r\n` +
        `Upgrade: websocket\r\n` +
        `Connection: Upgrade\r\n` +
        `Sec-WebSocket-Accept: ${accept}\r\n` +
        `Sec-WebSocket-Protocol: ${matched.protocol}\r\n\r\n`,
    );
    if ("setNoDelay" in rawSocket && typeof rawSocket.setNoDelay === "function")
      rawSocket.setNoDelay(true);
    openNodeSockets.add(rawSocket);

    const { surface } = matched;
    let closed = false;
    const socket: SocketLike = {
      sendText(data) {
        if (closed) return;
        rawSocket.write(encodeWsFrame(0x1, Buffer.from(data, "utf8")));
      },
      sendBinary(data) {
        if (closed) return;
        rawSocket.write(
          encodeWsFrame(0x2, Buffer.from(data.buffer, data.byteOffset, data.byteLength)),
        );
      },
      sendBinaryChannel(chan, payload) {
        if (closed) return;
        const frame = packBinaryDataFrame(chan, payload);
        rawSocket.write(
          encodeWsFrame(0x2, Buffer.from(frame.buffer, frame.byteOffset, frame.byteLength)),
        );
      },
      close(code = 1000, reason = "") {
        if (closed) return;
        closed = true;
        const reasonBytes = Buffer.from(reason, "utf8");
        const body = Buffer.allocUnsafe(2 + reasonBytes.byteLength);
        body.writeUInt16BE(code, 0);
        reasonBytes.copy(body, 2);
        try {
          rawSocket.end(encodeWsFrame(0x8, body));
        } catch {
          rawSocket.destroy();
        }
      },
    };

    if (surface.socket !== undefined) {
      surface.socket.close(1000, "Replaced");
      closeAllChannels(surface, "Renderer reconnected");
    }
    surface.socket = socket;

    let buffer: Buffer = head.byteLength > 0 ? Buffer.from(head) : Buffer.alloc(0);
    let fragmentedOpcode = 0;
    let fragments: Buffer[] = [];
    let fragmentedBytes = 0;

    const drain = () => {
      while (buffer.byteLength >= 2) {
        const b0 = buffer[0]!;
        const b1 = buffer[1]!;
        const fin = (b0 & 0x80) !== 0;
        const opcode = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        let payloadLen = b1 & 0x7f;
        let offset = 2;
        if (payloadLen === 126) {
          if (buffer.byteLength < 4) return;
          payloadLen = buffer.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (buffer.byteLength < 10) return;
          const big = buffer.readBigUInt64BE(2);
          if (big > BigInt(MAX_FRAME_BYTES)) {
            socket.close(1009, "Message too big");
            return;
          }
          payloadLen = Number(big);
          offset = 10;
        }
        if (payloadLen > MAX_FRAME_BYTES) {
          socket.close(1009, "Message too big");
          return;
        }
        const maskLen = masked ? 4 : 0;
        if (buffer.byteLength < offset + maskLen + payloadLen) return;
        const payload = Buffer.allocUnsafe(payloadLen);
        if (masked) {
          const m0 = buffer[offset]!;
          const m1 = buffer[offset + 1]!;
          const m2 = buffer[offset + 2]!;
          const m3 = buffer[offset + 3]!;
          const dataStart = offset + 4;
          for (let i = 0; i < payloadLen; i++) {
            const mask = i % 4 === 0 ? m0 : i % 4 === 1 ? m1 : i % 4 === 2 ? m2 : m3;
            payload[i] = buffer[dataStart + i]! ^ mask;
          }
        } else {
          buffer.copy(payload, 0, offset, offset + payloadLen);
        }
        buffer = buffer.subarray(offset + maskLen + payloadLen);

        if (opcode === 0x8) {
          socket.close(1000);
          return;
        }
        if (opcode === 0x9) {
          rawSocket.write(encodeWsFrame(0xa, payload));
          continue;
        }
        if (opcode === 0xa) continue;

        let effectiveOpcode = opcode;
        let completePayload = payload;
        if (opcode === 0x0) {
          if (fragmentedOpcode === 0) {
            socket.close(1002, "Unexpected continuation frame");
            return;
          }
          fragmentedBytes += payload.byteLength;
          if (fragmentedBytes > MAX_FRAME_BYTES) {
            socket.close(1009, "Message too big");
            return;
          }
          fragments.push(payload);
          if (!fin) continue;
          effectiveOpcode = fragmentedOpcode;
          completePayload = Buffer.concat(fragments);
          fragmentedOpcode = 0;
          fragments = [];
          fragmentedBytes = 0;
        } else if (!fin) {
          fragmentedOpcode = opcode;
          fragments = [payload];
          fragmentedBytes = payload.byteLength;
          continue;
        }

        if (effectiveOpcode === 0x1) {
          handleText(surface, socket, completePayload.toString("utf8"));
        } else if (effectiveOpcode === 0x2) {
          handleBinary(
            surface,
            new Uint8Array(
              completePayload.buffer,
              completePayload.byteOffset,
              completePayload.byteLength,
            ),
          );
        }
      }
    };

    rawSocket.on("data", (chunk: Buffer) => {
      buffer = buffer.byteLength === 0 ? chunk : Buffer.concat([buffer, chunk]);
      drain();
    });
    const finish = () => {
      closed = true;
      openNodeSockets.delete(rawSocket);
      detachSocket(surface, socket);
    };
    rawSocket.once("close", finish);
    rawSocket.once("error", finish);
    if (buffer.byteLength > 0) drain();
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });

  const address = server.address();
  if (address === null || typeof address === "string") {
    server.close();
    throw new SewedError({ code: "Startup", message: "Could not bind loopback WebSocket server" });
  }

  return {
    port: address.port,
    register,
    close: () =>
      new Promise<void>((resolve) => {
        for (const surface of surfaces.values()) {
          closeAllChannels(surface, "Host closed");
          surface.socket?.close(1000, "Host closed");
        }
        surfaces.clear();
        for (const socket of openNodeSockets) socket.destroy();
        openNodeSockets.clear();
        server.close(() => resolve());
      }),
  };
};
