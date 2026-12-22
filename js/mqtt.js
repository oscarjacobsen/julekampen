// Liten MQTT 3.1.1-klient over WebSocket (QoS 0). Brukes som reservevei når mobilene ikke får
// direkte kontakt med hverandre. Alt innhold krypteres i net.js før det sendes hit.
const te = new TextEncoder(), td = new TextDecoder();
const str = (s) => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(type, head, body = new Uint8Array(0)) {
  let n = head.length + body.length;
  const len = [];
  do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; len.push(b); } while (n);
  const out = new Uint8Array(1 + len.length + head.length + body.length);
  out[0] = type; out.set(len, 1); out.set(head, 1 + len.length); out.set(body, 1 + len.length + head.length);
  return out;
}

export function mqtt(url, topic, onMsg, onState = () => {}) {
  let ws, dead = false, up = false, buf = new Uint8Array(0), ping, wait = 1000, timer, lastIn = 0;
  function open() {
    if (dead) return;
    clearTimeout(timer);
    try { ws = new WebSocket(url, 'mqtt'); } catch (e) { return later(); }
    const me = ws;
    me.binaryType = 'arraybuffer';
    buf = new Uint8Array(0);
    const giveUp = setTimeout(() => { if (me === ws && !up) me.close(); }, 9000);
    me.onopen = () => {
      const id = 'jk' + Math.random().toString(36).slice(2, 14);
      me.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 40, ...str(id)]));
    };
    me.onmessage = (e) => {
      if (me !== ws) return;
      lastIn = Date.now();
      const d = new Uint8Array(e.data), b = new Uint8Array(buf.length + d.length);
      b.set(buf); b.set(d, buf.length); buf = b;
      parse();
    };
    me.onclose = () => {
      clearTimeout(giveUp);
      if (me !== ws) return;
      clearInterval(ping);
      if (up) { up = false; onState(false); }
      later();
    };
  }
  function later() { if (!dead) { clearTimeout(timer); timer = setTimeout(open, wait); wait = Math.min(wait * 1.7, 8000); } }
  function parse() {
    for (;;) {
      if (buf.length < 2) return;
      let n = 0, mul = 1, i = 1, b;
      do { if (i >= buf.length) return; b = buf[i++]; n += (b & 127) * mul; mul *= 128; } while (b & 128 && i < 6);
      if (buf.length < i + n) return;
      const type = buf[0] >> 4, body = buf.slice(i, i + n);
      buf = buf.slice(i + n);
      if (type === 2) {
        if (body[1] !== 0) { ws.close(); return; }
        ws.send(packet(0x82, [0, 1, ...str(topic), 0]));
      } else if (type === 9) {
        up = true; wait = 1000; onState(true);
        clearInterval(ping);
        ping = setInterval(() => {
          if (Date.now() - lastIn > 45000) { ws.close(); return; }
          if (ws.readyState === 1) ws.send(packet(0xc0, []));
        }, 15000);
      } else if (type === 3) {
        const t = (body[0] << 8) | body[1];
        onMsg(body.slice(2 + t), td.decode(body.slice(2, 2 + t)));
      }
    }
  }
  open();
  return {
    publish(to, bytes) { if (up && ws.readyState === 1) { ws.send(packet(0x30, str(to), bytes)); return true; } return false; },
    get up() { return up; },
    kick() { if (!dead && !up && (!ws || ws.readyState > 1)) open(); },
    close() { dead = true; clearTimeout(timer); clearInterval(ping); try { ws.close(); } catch (e) { /* */ } },
  };
}
