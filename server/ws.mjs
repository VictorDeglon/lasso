// The server side of WebSocket (RFC 6455), just what LASSO needs: text messages, ping/pong, close.
// No dependencies, so nothing third-party runs on the box. Strict by design: client frames must be masked,
// no extensions, no binary, a hard cap on message size and on what may sit unread in the buffer.
import { createHash } from 'node:crypto';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
let strictUtf8 = null;
try { strictUtf8 = new TextDecoder('utf-8', { fatal: true }); } catch (e) { /* no ICU: fall back to Buffer decoding */ }

// Answers the upgrade if the request is a well-formed WebSocket handshake; otherwise refuses it.
export function accept(req, socket, head, opts) {
  const key = req.headers['sec-websocket-key'];
  const up = String(req.headers.upgrade || '').toLowerCase();
  if (req.method !== 'GET' || up !== 'websocket' || req.headers['sec-websocket-version'] !== '13' || typeof key !== 'string' || !/^[A-Za-z0-9+/]{22}==$/.test(key)) {
    refuse(socket, 400, 'Bad Request'); return null;
  }
  const digest = createHash('sha1').update(key + GUID).digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${digest}\r\n\r\n`);
  socket.setNoDelay(true); // snapshots go out the moment they are written
  socket.setTimeout(0);
  const ws = new Conn(socket, opts || {});
  if (head && head.length) ws.feed(head);
  return ws;
}
export function refuse(socket, code, text) {
  try { socket.end(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); } catch (e) { /* gone */ }
  setTimeout(() => socket.destroy(), 500).unref();
}

export class Conn {
  constructor(socket, o) {
    this.s = socket; this.max = o.maxMessage || 8192;
    this.buf = null; this.frags = null; this.fragLen = 0;
    this.open = true; this.done = false; this.lastSeen = Date.now();
    this.onmessage = null; this.onclose = null;
    socket.on('data', d => this.feed(d));
    socket.on('close', () => this.finished());
    socket.on('error', () => this.finished());
    socket.on('end', () => this.close(1000));
  }
  get buffered() { return this.s.writableLength; }
  feed(d) {
    if (!this.open) return;
    this.lastSeen = Date.now();
    this.buf = this.buf && this.buf.length ? Buffer.concat([this.buf, d]) : d;
    while (this.open) {
      const b = this.buf;
      if (!b || b.length < 2) return;
      const fin = (b[0] & 0x80) !== 0, rsv = b[0] & 0x70, op = b[0] & 0x0f, masked = (b[1] & 0x80) !== 0;
      if (rsv || !masked) return this.close(1002);
      let len = b[1] & 0x7f, off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (b.length < 10) return; if (b.readUInt32BE(2) !== 0) return this.close(1009); len = b.readUInt32BE(6); off = 10; }
      if (len > this.max) return this.close(1009);
      if (b.length < off + 4 + len) return; // the rest of this frame hasn't arrived (and can't exceed max + 14 bytes)
      const mask = b.subarray(off, off + 4); off += 4;
      const data = Buffer.allocUnsafe(len);
      for (let i = 0; i < len; i++) data[i] = b[off + i] ^ mask[i & 3];
      this.buf = b.length > off + len ? b.subarray(off + len) : null;
      if (op >= 8) { // control frames: short and never fragmented
        if (!fin || len > 125) return this.close(1002);
        if (op === 8) return this.close(1000);
        if (op === 9) { this.frame(0xA, data); continue; }
        if (op === 0xA) continue;
        return this.close(1002);
      }
      if (op === 0) {
        if (!this.frags) return this.close(1002);
        this.frags.push(data); this.fragLen += len;
        if (this.fragLen > this.max) return this.close(1009);
        if (fin) { const all = Buffer.concat(this.frags); this.frags = null; this.text(all); }
        continue;
      }
      if (op === 1) {
        if (this.frags) return this.close(1002);
        if (fin) this.text(data); else { this.frags = [data]; this.fragLen = len; }
        continue;
      }
      return this.close(1003); // binary and anything else: not spoken here
    }
  }
  text(buf) {
    let s;
    if (strictUtf8) { try { s = strictUtf8.decode(buf); } catch (e) { return this.close(1007); } }
    else s = buf.toString('utf8');
    if (this.onmessage) this.onmessage(s);
  }
  send(str) { if (this.open) this.frame(1, Buffer.from(str, 'utf8')); }
  ping() { if (this.open) this.frame(9, Buffer.alloc(0)); }
  frame(op, p) {
    const n = p.length; let h;
    if (n < 126) { h = Buffer.allocUnsafe(2); h[1] = n; }
    else if (n < 65536) { h = Buffer.allocUnsafe(4); h[1] = 126; h.writeUInt16BE(n, 2); }
    else { h = Buffer.allocUnsafe(10); h[1] = 127; h.writeUInt32BE(0, 2); h.writeUInt32BE(n, 6); }
    h[0] = 0x80 | op;
    try { this.s.write(n < 4096 ? Buffer.concat([h, p]) : h); if (n >= 4096) this.s.write(p); } catch (e) { this.terminate(); }
  }
  close(code = 1000) {
    if (!this.open) return;
    const p = Buffer.allocUnsafe(2); p.writeUInt16BE(code, 0);
    this.frame(8, p);
    this.open = false;
    try { this.s.end(); } catch (e) { /* gone */ }
    setTimeout(() => this.s.destroy(), 1000).unref();
    this.finished();
  }
  terminate() { this.open = false; try { this.s.destroy(); } catch (e) { /* gone */ } this.finished(); }
  finished() {
    if (this.done) return;
    this.done = true; this.open = false; this.buf = null; this.frags = null;
    if (this.onclose) this.onclose();
  }
}
