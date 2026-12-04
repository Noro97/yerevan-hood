#!/usr/bin/env node
/**
 * Zero-dependency LAN Wireless Gamepad Microservice for Yerevan Hood.
 *
 * Serves the full-screen phone gamepad UI (`pad/index.html`) over Wi-Fi and relays
 * compact 4-byte binary button bitmasks over RFC 6455 WebSockets with TCP_NODELAY
 * (~2-5 ms LAN latency) to the desktop browser running the game on MacBook.
 *
 *   npm run pad   →  http://<LAN-IP>:8125/  (phone controller)
 *                    http://127.0.0.1:8125/pair  (MacBook QR pairing card)
 */
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  MSG_STATE, MSG_PING, MSG_PONG, MSG_RUMBLE, MSG_TELEMETRY,
  encodePadState, encodeStatus,
} from "../src/core/padProtocol.js";
import { renderQrSvg, renderQrTerminal } from "./qr.mjs";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const ALLOWED_STATIC = new Map([
  ["/pad/", "pad/index.html"],
  ["/pad/index.html", "pad/index.html"],
  ["/pad/pad.css", "pad/pad.css"],
  ["/pad/pad.js", "pad/pad.js"],
  ["/pad/manifest.webmanifest", "pad/manifest.webmanifest"],
  ["/pad/icon.svg", "pad/icon.svg"],
  ["/pad/apple-touch-icon.png", "pad/apple-touch-icon.png"],
  ["/pad/icon-192.png", "pad/icon-192.png"],
  ["/pad/icon-512.png", "pad/icon-512.png"],
  ["/src/core/padProtocol.js", "src/core/padProtocol.js"],
  ["/src/core/padRtc.js", "src/core/padRtc.js"],
  ["/src/core/i18n.js", "src/core/i18n.js"],
]);
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

/** Encodes a single unmasked server→client RFC 6455 WebSocket frame. */
export function encodeWsFrame(payload, opcode = 0x2) {
  const buf = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  const len = buf.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x80 | (opcode & 0x0f), len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, buf]);
}

/** Parses zero or more complete RFC 6455 frames from a stream buffer; returns `{ frames, rest }`. */
export function parseWsFrames(buffer) {
  const frames = [];
  let offset = 0;
  while (offset + 2 <= buffer.length) {
    const b0 = buffer[offset];
    const b1 = buffer[offset + 1];
    const opcode = b0 & 0x0f;
    const masked = Boolean(b1 & 0x80);
    let len = b1 & 0x7f;
    let pos = offset + 2;

    if (len === 126) {
      if (pos + 2 > buffer.length) break;
      len = buffer.readUInt16BE(pos);
      pos += 2;
    } else if (len === 127) {
      if (pos + 8 > buffer.length) break;
      len = Number(buffer.readBigUInt64BE(pos));
      pos += 8;
    }
    const maskLen = masked ? 4 : 0;
    if (pos + maskLen + len > buffer.length) break;

    let payload;
    if (masked) {
      const m0 = buffer[pos], m1 = buffer[pos + 1], m2 = buffer[pos + 2], m3 = buffer[pos + 3];
      pos += 4;
      payload = Buffer.allocUnsafe(len);
      for (let i = 0; i < len; i++) {
        const maskByte = i % 4 === 0 ? m0 : i % 4 === 1 ? m1 : i % 4 === 2 ? m2 : m3;
        payload[i] = buffer[pos + i] ^ maskByte;
      }
    } else {
      payload = Buffer.from(buffer.subarray(pos, pos + len));
    }
    frames.push({ opcode, payload });
    offset = pos + len;
  }
  return { frames, rest: offset === 0 ? buffer : buffer.subarray(offset) };
}

export function detectLanIp() {
  const nets = networkInterfaces();
  const preferred = ["en0", "en1", "wlan0", "eth0"];
  const names = [...preferred.filter((k) => nets[k]), ...Object.keys(nets).filter((k) => !preferred.includes(k))];
  for (const name of names) {
    for (const info of nets[name] ?? []) {
      if (info.family === "IPv4" && !info.internal) return info.address;
    }
  }
  return "127.0.0.1";
}

function isLoopback(addr = "") {
  return addr === "127.0.0.1" || addr === "::1" || addr === "::ffff:127.0.0.1";
}

function pairPageHtml(lanUrl, hostsCount, padsCount) {
  const svg = renderQrSvg(lanUrl);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Yerevan Hood — Phone Gamepad Pairing</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #120d1d; color: #f6ecff; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  .card { width: min(440px, 90vw); padding: 28px; border-radius: 18px; background: #1a112b; border: 2px solid #7254a0; box-shadow: 0 24px 60px rgba(0,0,0,.6); text-align: center; }
  h1 { margin: 0 0 6px; font-size: 24px; color: #ffd98a; letter-spacing: 1.5px; }
  p { margin: 0 0 18px; color: #cab8e0; font-size: 14px; }
  .qr { width: 240px; height: 240px; margin: 0 auto 16px; border-radius: 14px; overflow: hidden; border: 3px solid #ffd98a; }
  .qr svg { width: 100%; height: 100%; display: block; }
  .url { font: 700 16px/1.4 ui-monospace, monospace; color: #ffe59c; background: #0e0818; padding: 10px 14px; border-radius: 10px; border: 1px solid #4d376d; word-break: break-all; }
  .status { margin-top: 14px; font-size: 13px; color: #9fd8ff; }
</style></head><body>
  <div class="card">
    <h1>YEREVAN HOOD PAD</h1>
    <p>Scan with your phone camera on the same Wi-Fi</p>
    <div class="qr">${svg}</div>
    <div class="url">${lanUrl}</div>
    <div class="status" id="st">MacBook game: ${hostsCount > 0 ? "Connected" : "Waiting"} · Phones: ${padsCount}</div>
  </div>
  <script>
    setInterval(async () => {
      try {
        const d = await (await fetch("/health")).json();
        document.getElementById("st").textContent = "MacBook game: " + (d.hosts > 0 ? "Connected" : "Waiting") + " · Phones: " + d.pads;
      } catch {}
    }, 1500);
  </script>
</body></html>`;
}

/** Starts the LAN WebSocket gamepad bridge and phone controller static server. */
export function startPadServer({ port = 8125, host = "0.0.0.0" } = {}) {
  const hosts = new Set();
  const pads = new Set();
  let lastTelemetry = null;

  const sendBinary = (sock, payload) => {
    if (!sock.destroyed && sock.writable) sock.write(encodeWsFrame(payload, 0x2));
  };
  const broadcastStatusToPads = () => {
    const frame = encodeWsFrame(encodeStatus(hosts.size > 0), 0x2);
    for (const p of pads) if (!p.destroyed && p.writable) p.write(frame);
  };
  const relayToHosts = (payload) => {
    const frame = encodeWsFrame(payload, 0x2);
    for (const h of hosts) if (!h.destroyed && h.writable) h.write(frame);
  };
  const relayToPads = (payload) => {
    const frame = encodeWsFrame(payload, 0x2);
    for (const p of pads) if (!p.destroyed && p.writable) p.write(frame);
  };

  let lanUrl = "";

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    if (url.pathname === "/health") {
      const origin = req.headers.origin ?? "";
      const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
      if (/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin)) {
        headers["Access-Control-Allow-Origin"] = origin;
      }
      res.writeHead(200, headers);
      res.end(JSON.stringify({ ok: true, hosts: hosts.size, pads: pads.size, lanUrl }));
      return;
    }
    if (url.pathname === "/pair") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(pairPageHtml(lanUrl, hosts.size, pads.size));
      return;
    }
    if (url.pathname === "/" || url.pathname === "/index.html" || url.pathname === "/pad") {
      res.writeHead(302, { Location: "/pad/" + url.search });
      res.end();
      return;
    }
    const cleanPath = normalize(decodeURIComponent(url.pathname));
    const rel = ALLOWED_STATIC.get(cleanPath);
    if (!rel) {
      res.writeHead(404).end("Not found");
      return;
    }
    try {
      const body = await readFile(join(ROOT, rel));
      res.writeHead(200, {
        "Content-Type": TYPES[extname(rel)] ?? "application/octet-stream",
        "Cache-Control": "no-store",
      });
      res.end(body);
    } catch {
      res.writeHead(404).end("Not found");
    }
  });

  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url, "http://x");
    const role = url.searchParams.get("role");
    const key = req.headers["sec-websocket-key"];
    if (url.pathname !== "/ws" || !key || (role !== "host" && role !== "pad")) {
      socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
      socket.destroy();
      return;
    }
    // Only local MacBook browser can attach as game host
    if (role === "host" && !isLoopback(socket.remoteAddress)) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }

    const accept = createHash("sha1").update(key + WS_GUID).digest("base64");
    socket.setNoDelay(true);
    socket.setKeepAlive(true, 10000);
    socket.write(
      "HTTP/1.1 101 Switching Protocols\r\n" +
      "Upgrade: websocket\r\n" +
      "Connection: Upgrade\r\n" +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
    );

    const group = role === "host" ? hosts : pads;
    group.add(socket);
    if (role === "host") {
      broadcastStatusToPads();
    } else {
      sendBinary(socket, encodeStatus(hosts.size > 0));
      if (hosts.size > 0 && lastTelemetry) sendBinary(socket, lastTelemetry);
    }

    let pending = head?.length ? Buffer.from(head) : Buffer.alloc(0);
    const onFrame = ({ opcode, payload }) => {
      if (opcode === 0x8) {
        socket.end(encodeWsFrame(Buffer.alloc(0), 0x8));
        return;
      }
      if (opcode === 0x9) {
        if (!socket.destroyed && socket.writable) socket.write(encodeWsFrame(payload, 0xA));
        return;
      }
      if (opcode !== 0x2 || !payload.length) return;
      const type = payload[0];
      if (role === "pad") {
        if (type === MSG_STATE && payload.length >= 4) {
          relayToHosts(payload);
        } else if (type === MSG_PING && payload.length >= 5) {
          const pong = Buffer.from(payload);
          pong[0] = MSG_PONG;
          sendBinary(socket, pong);
        }
      } else if (role === "host" && type === MSG_RUMBLE && payload.length >= 2) {
        relayToPads(payload);
      } else if (role === "host" && type === MSG_TELEMETRY && payload.length >= 6) {
        lastTelemetry = Buffer.from(payload);
        relayToPads(payload);
      }
    };

    const consume = (chunk) => {
      pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
      const { frames, rest } = parseWsFrames(pending);
      pending = rest;
      for (const f of frames) onFrame(f);
    };
    if (pending.length) {
      const { frames, rest } = parseWsFrames(pending);
      pending = rest;
      for (const f of frames) onFrame(f);
    }

    socket.on("data", consume);
    const cleanup = () => {
      if (!group.delete(socket)) return;
      if (role === "pad" && pads.size === 0) {
        // Guarantee zero stuck buttons if the phone disconnects or locks
        relayToHosts(encodePadState(0, 0));
      } else if (role === "host") {
        if (hosts.size === 0) lastTelemetry = null;
        broadcastStatusToPads();
      }
    };
    socket.on("close", cleanup);
    socket.on("error", cleanup);
  });

  return new Promise((ok) => {
    server.listen(port, host, () => {
      const actualPort = server.address().port;
      const ip = detectLanIp();
      lanUrl = `http://${ip}:${actualPort}/pad/`;
      ok({
        port: actualPort,
        ip,
        lanUrl,
        pairUrl: `http://127.0.0.1:${actualPort}/pair`,
        close: () => new Promise((done) => {
          for (const s of [...hosts, ...pads]) s.destroy();
          server.close(done);
        }),
      });
    });
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PAD_PORT ?? 8125);
  const { lanUrl, pairUrl } = await startPadServer({ port });
  console.log(`\nYerevan Hood Wireless Phone Gamepad ready!`);
  console.log(`  Phone controller : ${lanUrl}`);
  console.log(`  Mac QR pair page : ${pairUrl}\n`);
  console.log(renderQrTerminal(lanUrl));
  console.log(`\nOpen the game on MacBook (http://127.0.0.1:8124/) — it links automatically.\n`);
}
