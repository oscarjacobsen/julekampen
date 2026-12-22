// Nettverk. Verten har rommet, alle andre kobler seg til verten. To veier brukes samtidig:
//  1) direkte mellom enhetene (WebRTC via PeerJS)
//  2) via en åpen meldingstjener (MQTT), ende-til-ende-kryptert (ECDH + AES-GCM), når direkte ikke går
// Begge gir samme grensesnitt: { send(obj), close(), onmsg, onclose, kind }
import { mqtt } from './mqtt.js';

const PRE = 'julekampen-v1-';
let cfg = {};
try { cfg = JSON.parse(localStorage.getItem('julekampen-net') || '{}') || {}; } catch (e) { /* */ }
const BROKERS = cfg.brokers || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const peerOpts = () => ({ debug: 0, ...(cfg.peer || {}) });
const usePeer = () => cfg.peer !== false && !!window.Peer && !!window.RTCPeerConnection;

const te = new TextEncoder(), td = new TextDecoder();
const topicHost = (code) => `${PRE}${code}/h`;
const topicGuest = (code, id) => `${PRE}${code}/g/${id}`;
const b64 = (u8) => { let s = ''; u8.forEach((b) => (s += String.fromCharCode(b))); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const newCode = () => String(1000 + Math.floor(Math.random() * 9000));
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

// ---------- kryptering ----------
const genKeys = () => crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
const pubOf = async (k) => b64(new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey)));
async function shared(k, pub) {
  const p = await crypto.subtle.importKey('raw', unb64(pub), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  return crypto.subtle.deriveKey({ name: 'ECDH', public: p }, k.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function seal(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(obj))));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv); out.set(ct, 12);
  return out;
}
const unseal = async (key, u8) => JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8.slice(0, 12) }, key, u8.slice(12))));

// Meldinger på meldingstjeneren: 1 byte type, 16 tegn avsender-id, resten innhold.
// 'H' = hei (offentlig nøkkel), 'D' = kryptert data, 'R' = ukjent, si hei på nytt
function frame(type, id, body) {
  const head = te.encode(type + id), out = new Uint8Array(17 + body.length);
  out.set(head); out.set(body, 17);
  return out;
}
const unframe = (u8) => ({ type: String.fromCharCode(u8[0]), id: td.decode(u8.slice(1, 17)), body: u8.slice(17) });

function relayConn(broker, to, id, key) {
  let out = Promise.resolve(), inn = Promise.resolve();
  const c = {
    kind: 'relay', onmsg: null, onclose: null, open: true,
    send(o) { if (c.open) out = out.then(async () => { broker.publish(to, frame('D', id, await seal(key, o))); }).catch(() => {}); },
    recv(u8) { inn = inn.then(async () => { const o = await unseal(key, u8); c.onmsg?.(o); }).catch((e) => console.warn('[net]', e)); },
    close() { if (c.open) { c.open = false; c.onclose?.(); } },
  };
  return c;
}
function peerConn(dc, after) {
  const c = {
    kind: 'direct', onmsg: null, onclose: null, open: true,
    send(o) { try { if (dc.open) dc.send(JSON.stringify(o)); } catch (e) { console.warn('[net]', e); } },
    close() { if (!c.open) return; c.open = false; try { dc.close(); } catch (e) { /* */ } after?.(); c.onclose?.(); },
  };
  dc.on('data', (d) => { let o; try { o = JSON.parse(d); } catch (e) { return; } c.onmsg?.(o); });
  dc.on('close', () => c.close());
  dc.on('error', () => c.close());
  return c;
}

// Hvor mange verten tar imot direkte. Resten sendes til meldingstjeneren, så mobilen til verten ikke kveles.
const DIRECT = cfg.direct ?? (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? 30 : 60);

// ---------- vert ----------
export function hostRoom(code, onConn, onState) {
  let peer = null, dead = false, timer, peerUp = false;
  const direct = new Set();
  const report = () => onState?.({ direct: peerUp, relay: brokers.some((b) => b.up) });

  function startPeer() {
    if (dead || !usePeer()) return;
    clearTimeout(timer);
    try { peer?.destroy(); } catch (e) { /* */ }
    const p = (peer = new window.Peer(PRE + code, peerOpts()));
    const again = (ms) => { if (p === peer && !dead) { clearTimeout(timer); timer = setTimeout(startPeer, ms); } };
    p.on('open', () => { if (p === peer) { peerUp = true; report(); } });
    p.on('connection', (dc) => dc.on('open', () => {
      if (direct.size >= DIRECT && !dc.metadata?.force) { dc.send(JSON.stringify({ t: 'busy' })); setTimeout(() => dc.close(), 1500); return; }
      const c = peerConn(dc, () => direct.delete(c));
      direct.add(c); c.send({ t: 'hi' }); onConn(c);
    }));
    p.on('disconnected', () => { if (p !== peer || dead) return; peerUp = false; report(); setTimeout(() => { if (p === peer && !dead && !p.destroyed) { try { p.reconnect(); } catch (e) { again(500); } } }, 1500); });
    p.on('error', (e) => {
      if (p !== peer || dead || e.type === 'peer-unavailable' || e.type === 'webrtc') return;
      peerUp = false; report();
      // mistet bare signaltjeneren: behold spillerne som alt er koblet til
      const live = Object.values(p.connections || {}).some((l) => l.some((d) => d.open));
      if (live && !p.destroyed) setTimeout(() => { try { if (p.disconnected && !p.destroyed) p.reconnect(); } catch (x) { /* */ } }, 4000);
      else again(e.type === 'unavailable-id' ? 3000 : 5000);
    });
  }

  let keys = null;
  const ready = genKeys().then(async (k) => { keys = { k, pub: await pubOf(k) }; });
  const brokers = BROKERS.map((url) => {
    const conns = new Map();
    const b = mqtt(url, topicHost(code), async (u8) => {
      if (u8.length < 17) return;
      const { type, id, body } = unframe(u8);
      if (!/^[0-9a-f]{16}$/.test(id)) return;
      const to = topicGuest(code, id);
      if (type === 'H') {
        await ready;
        const pub = td.decode(body);
        let e = conns.get(id);
        if (!e || e.pub !== pub) {
          let key;
          try { key = await shared(keys.k, pub); } catch (x) { return; }
          const now = conns.get(id);
          if (now && now.pub === pub) e = now;
          else { now?.c.close(); e = { pub, c: relayConn(b, to, id, key) }; conns.set(id, e); onConn(e.c); }
        }
        b.publish(to, frame('H', id, te.encode(keys.pub)));
      } else if (type === 'D') {
        const e = conns.get(id);
        if (e && e.c.open) e.c.recv(body); else b.publish(to, frame('R', id, new Uint8Array(0)));
      }
    }, report);
    return b;
  });
  startPeer();
  return {
    kick() { brokers.forEach((b) => b.kick()); if (usePeer() && (!peer || peer.destroyed)) startPeer(); },
    close() { dead = true; clearTimeout(timer); brokers.forEach((b) => b.close()); try { peer?.destroy(); } catch (e) { /* */ } },
  };
}

// ---------- gjest ----------
// Prøver direkte først, og meldingstjenerne kort etter. Den første som får svar vinner.
export function joinRoom(code, { timeout = 20000 } = {}) {
  return new Promise((resolve, reject) => {
    let done = false, relayed = false;
    const cleanup = [];
    const timers = [];
    const win = (c, mine) => {
      if (done) { c.close(); return; }
      done = true; timers.forEach(clearTimeout);
      cleanup.forEach((f) => f !== mine && f());
      resolve(c);
    };
    timers.push(setTimeout(() => { done = true; cleanup.forEach((f) => f()); reject(new Error('Fant ikke kampen')); }, timeout));

    if (usePeer()) {
      const tryPeer = (force) => {
        if (done) return;
        const p = new window.Peer(peerOpts());
        const kill = () => { try { p.destroy(); } catch (e) { /* */ } };
        cleanup.push(kill);
        p.on('error', () => { if (!done) { kill(); timers.push(setTimeout(() => tryPeer(force), 2500)); } });
        p.on('open', () => {
          if (done) return;
          const dc = p.connect(PRE + code, { reliable: true, metadata: { force } });
          dc.on('open', () => {
            const c = peerConn(dc, kill);
            c.onmsg = (m) => {
              c.onmsg = null;
              if (m.t === 'hi') { win(c, kill); p.disconnect(); return; } // signaltjeneren trengs ikke mer
              kill(); relay(); timers.push(setTimeout(() => tryPeer(true), 9000)); // fullt: ta meldingstjeneren, eller press på hvis den er stengt
            };
          });
        });
      };
      tryPeer(false);
    }
    if (usePeer()) timers.push(setTimeout(relay, 2000)); else relay();
    async function relay() {
      if (done || relayed) return;
      relayed = true;
      const k = await genKeys(), pub = te.encode(await pubOf(k));
      for (const url of BROKERS) {
        if (done) return;
        const id = newId();
        let conn = null, hostPub = null, hi;
        const hello = () => b.publish(topicHost(code), frame('H', id, pub));
        const kill = () => { clearInterval(hi); b.close(); };
        const b = mqtt(url, topicGuest(code, id), async (u8) => {
          const m = unframe(u8);
          if (m.type === 'H') {
            const hp = td.decode(m.body);
            if (conn || hostPub === hp) return;
            hostPub = hp;
            let key;
            try { key = await shared(k, hp); } catch (e) { hostPub = null; return; }
            clearInterval(hi);
            conn = relayConn(b, topicHost(code), id, key);
            const close = conn.close;
            conn.close = () => { kill(); close(); };
            win(conn, kill);
          } else if (m.type === 'D') conn?.recv(m.body);
          else if (m.type === 'R') conn?.close();
        }, (up) => { if (up && !conn) hello(); });
        hi = setInterval(() => { if (!conn) hello(); }, 1500);
        cleanup.push(kill);
      }
    }
  });
}
