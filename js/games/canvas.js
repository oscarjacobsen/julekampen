// Spill tegnet på lerret
import { el, clamp } from '../util.js';
import { sfx } from '../sound.js';
import { DRAW } from '../content.js';
import { stage, stamp, pops, par, hit } from './kit.js';

const snowGround = (x, S, h = 60) => { x.fillStyle = '#eef6f6'; x.beginPath(); x.moveTo(0, S.h); x.lineTo(0, S.h - h); x.quadraticCurveTo(110, S.h - h - 26, 220, S.h - h); x.quadraticCurveTo(320, S.h - h + 16, 400, S.h - h - 8); x.lineTo(400, S.h); x.fill(); };
const rr = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); };

export function fangst(root, api) {
  const { r, level } = api, goal = [26, 42, 54][level], P = pops();
  let sx = 200, pts = 0, next = 0; const items = [];
  const S = stage(root, (S, dt) => {
    const { x } = S, y = S.h - 70;
    snowGround(x, S, 44);
    next -= dt;
    if (next <= 0) {
      const k = r(), bad = k < [0.08, 0.2, 0.26][level], gold = !bad && k > 0.93;
      items.push({ x: 35 + r() * 330, y: -30, v: [150, 215, 260][level] * (0.8 + r() * 0.5) * (1 + S.t / 70), ch: bad ? '🪨' : gold ? '🌟' : r.pick(['🎁', '🎁', '🧸', '🍭', '🍊']), p: bad ? -3 : gold ? 3 : 1, a: r() * 6 });
      next = [0.75, 0.5, 0.4][level] * (0.7 + r() * 0.6);
    }
    const tx = clamp(S.ptr.x, 45, 355), v = tx - sx; sx += v * Math.min(1, dt * 16);
    const reach = [72, 54, 46][level];
    for (let i = items.length - 1; i >= 0; i--) {
      const o = items[i]; o.y += o.v * dt;
      if (o.y > y - 32 && o.y < y + 18 && Math.abs(o.x - sx) < reach) { pts = Math.max(0, pts + o.p); hit(o.p > 0); P.add(o.x, y - 45, o.p > 0 ? `+${o.p}` : `${o.p}`, o.p > 0); api.live(par(pts, goal)); items.splice(i, 1); continue; }
      if (o.y > S.h + 30) { items.splice(i, 1); continue; }
      stamp(x, o.ch, o.x, o.y, 42, Math.sin(S.t * 2 + o.a) * 0.3);
    }
    stamp(x, '🛷', sx, y, level === 0 ? 100 : 78, clamp(v / 300, -0.25, 0.25));
    P.draw(x, dt);
  });
  return { score: () => par(pts, goal), stop: S.stop };
}

export function snoball(root, api) {
  const { r, level } = api, goal = [20, 34, 44][level], P = pops();
  let pts = 0; const balls = [], marks = [], splats = [];
  const add = (row) => { const dir = r() < 0.5 ? -1 : 1; marks.push({ row, dir, x: dir > 0 ? -40 : 440, v: [52, 85, 110][level] * (0.75 + r() * 0.6) * (1 + (2 - row) * 0.18), ch: r() < (level ? 0.2 : 0.08) ? '🐈' : r.pick(['⛄', '⛄', '🎅', '🐧']), a: r() * 6, down: 0 }); };
  const S = stage(root, (S, dt) => {
    const { x } = S, rows = [0.24, 0.44, 0.65].map((f) => f * S.h), size = [54, 66, 80].map((s) => (level === 0 ? s * 1.25 : s));
    for (let k = 0; k < 3; k++) {
      x.fillStyle = ['#8fb9c4', '#b8d5da', '#e6f1f2'][k]; x.beginPath(); x.moveTo(0, S.h);
      const y = rows[k] + size[k] * 0.32; x.lineTo(0, y); x.quadraticCurveTo(130, y - 22, 240, y); x.quadraticCurveTo(330, y + 14, 400, y - 6); x.lineTo(400, S.h); x.fill();
      if (marks.filter((m) => m.row === k).length < 2 && r() < dt * 2) add(k);
      for (const m of marks) if (m.row === k) { if (m.down) m.down += dt; else m.x += m.dir * m.v * dt; const j = Math.abs(Math.sin(S.t * 7 + m.a)) * 5; stamp(x, m.ch, m.x, rows[k] - j + (m.down ? m.down * 160 : 0), size[k], m.down ? m.down * 5 * m.dir : 0); }
    }
    for (let i = marks.length - 1; i >= 0; i--) if (marks[i].x < -60 || marks[i].x > 460 || marks[i].down > 0.5) marks.splice(i, 1);
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i]; b.t += dt / 0.32;
      const t = Math.min(1, b.t), bx = 200 + (b.x - 200) * t, by = S.h - 20 + (b.y - S.h + 20) * t - Math.sin(t * Math.PI) * 50;
      x.fillStyle = '#fff'; x.strokeStyle = '#9fc3cc'; x.lineWidth = 2; x.beginPath(); x.arc(bx, by, 22 - 10 * t, 0, 7); x.fill(); x.stroke();
      if (t === 1) {
        balls.splice(i, 1);
        const m = marks.filter((q) => !q.down && Math.abs(q.x - b.x) < size[q.row] * 0.56 && Math.abs(rows[q.row] - b.y) < size[q.row] * 0.6).sort((a, c) => c.row - a.row)[0];
        splats.push({ x: b.x, y: b.y, a: 1 });
        if (m) { const p = m.ch === '🐈' ? -2 : 3 - m.row; pts = Math.max(0, pts + p); m.down = 0.01; hit(p > 0); P.add(b.x, b.y - 30, p > 0 ? `+${p}` : `${p}`, p > 0); api.live(par(pts, goal)); }
      }
    }
    for (let i = splats.length - 1; i >= 0; i--) { const s = splats[i]; s.a -= dt * 2.5; if (s.a <= 0) { splats.splice(i, 1); continue; } x.globalAlpha = s.a; x.fillStyle = '#fff'; for (let k = 0; k < 7; k++) { x.beginPath(); x.arc(s.x + Math.cos(k) * 26 * (1.3 - s.a), s.y + Math.sin(k * 2.1) * 26 * (1.3 - s.a), 6, 0, 7); x.fill(); } x.globalAlpha = 1; }
    P.draw(x, dt);
  }, { down(p) { if (balls.length < 3) { balls.push({ x: p.x, y: p.y, t: 0 }); sfx.whoosh(); } } });
  for (let k = 0; k < 3; k++) { add(k); marks[k].x = 80 + 110 * k; }
  return { score: () => par(pts, goal), stop: S.stop };
}

export function grot(root, api) {
  const { level } = api, goal = [12, 30, 42][level];
  let turns = 0, last = null, spin = 0, vel = 0, over = false;
  const S = stage(root, (S, dt) => {
    const { x } = S, cx = 200, cy = S.h / 2, R = 165; vel *= 0.93; spin += vel * dt * 4;
    x.fillStyle = '#7f2f2a'; x.beginPath(); x.arc(cx, cy, R + 20, 0, 7); x.fill();
    x.fillStyle = '#a8443b'; rr(x, cx - R - 48, cy - 26, 46, 52, 18); x.fill(); rr(x, cx + R + 2, cy - 26, 46, 52, 18); x.fill();
    x.fillStyle = '#fbf1dc'; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
    x.strokeStyle = '#ecd9b4'; x.lineWidth = 9; x.lineCap = 'round';
    for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(cx, cy, 34 + k * 27, spin * (1 - k * 0.12) + k, spin * (1 - k * 0.12) + k + 2.2); x.stroke(); }
    x.save(); x.translate(cx, cy); x.rotate(spin * 0.5); x.fillStyle = '#ffd75e'; rr(x, -22, -18, 44, 36, 9); x.fill(); x.fillStyle = 'rgba(150,80,30,.45)'; for (let k = 0; k < 22; k++) { x.beginPath(); x.arc(Math.cos(k * 2.4) * (40 + k * 4), Math.sin(k * 2.4) * (40 + k * 4), 3, 0, 7); x.fill(); } x.restore();
    x.strokeStyle = 'rgba(255,255,255,.2)'; x.lineWidth = 12; x.beginPath(); x.arc(cx, cy, R + 34, 0, 7); x.stroke();
    x.strokeStyle = '#ffc93f'; x.beginPath(); x.arc(cx, cy, R + 34, -Math.PI / 2, -Math.PI / 2 + Math.min(1, turns / goal) * Math.PI * 2); x.stroke();
    const px = S.ptr.down ? clamp(S.ptr.x, 40, 360) : cx + 80, py = S.ptr.down ? S.ptr.y : cy + 40;
    stamp(x, '🥄', px + 26, py - 26, 92, Math.PI);
  }, {
    down() { last = null; },
    move(p) {
      if (!p.down || over) return;
      const dx = p.x - 200, dy = p.y - S.h / 2;
      if (Math.hypot(dx, dy) < 22) { last = null; return; }
      const a = Math.atan2(dy, dx);
      if (last != null) { let d = a - last; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; if (Math.abs(d) < 2) { const o = Math.floor(turns); turns += Math.abs(d) / (2 * Math.PI); vel += d * 1.6; if (Math.floor(turns) > o) { sfx.tap(); api.live(par(turns, goal)); } } }
      last = a;
      if (turns >= goal) { over = true; sfx.fanfare(); setTimeout(api.done, 500); }
    },
  });
  return { score: () => par(turns, goal), stop: S.stop };
}

export function klokka(root, api) {
  const { r, level } = api, rounds = 5;
  let k = 0, a = 2 + r() * 2, hold = 0, pts = 0, msg = '', dir = 1;
  const speed = () => [2.0, 3.3, 4.2][level] * (1 + k * 0.16);
  const S = stage(root, (S, dt) => {
    const { x } = S, cx = 200, cy = S.h * 0.46, R = 160;
    if (hold > 0) { hold -= dt; if (hold <= 0) { if (k >= rounds) { hold = 99; api.done(); } else { msg = ''; dir = r() < 0.5 ? -1 : 1; a = 1.6 + r() * 3; } } } else a = (a + dir * speed() * dt + Math.PI * 2) % (Math.PI * 2);
    x.fillStyle = '#c0922f'; x.beginPath(); x.arc(cx, cy, R + 16, 0, 7); x.fill(); x.fillStyle = '#fff8e9'; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
    const z = [0.5, 0.3, 0.22][level]; x.fillStyle = '#bfe0c8'; x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, R, -Math.PI / 2 - z, -Math.PI / 2 + z); x.fill();
    x.fillStyle = '#143b45'; x.font = '34px "Lilita One"'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let h = 1; h <= 12; h++) { const t = (h / 12) * Math.PI * 2 - Math.PI / 2; x.fillText(h, cx + Math.cos(t) * (R - 30), cy + Math.sin(t) * (R - 30)); }
    x.save(); x.translate(cx, cy); x.rotate(a); x.fillStyle = '#c92f38'; rr(x, -6, -R + 48, 12, R - 40, 6); x.fill(); x.beginPath(); x.moveTo(-15, -R + 56); x.lineTo(0, -R + 28); x.lineTo(15, -R + 56); x.fill(); x.restore();
    x.fillStyle = '#143b45'; x.beginPath(); x.arc(cx, cy, 13, 0, 7); x.fill();
    x.fillStyle = '#ffd35c'; x.font = '30px "Lilita One"'; x.fillText(msg || 'Trykk når viseren er på 12!', cx, cy + R + 56);
    x.textBaseline = 'alphabetic';
    for (let i = 0; i < rounds; i++) { x.fillStyle = i < k ? '#ffd35c' : 'rgba(255,255,255,.25)'; x.beginPath(); x.arc(cx - 60 + i * 30, cy + R + 95, 8, 0, 7); x.fill(); }
  }, {
    down() {
      if (hold > 0) return;
      const off = Math.min(a, Math.PI * 2 - a), tol = [1.3, 0.75, 0.55][level], q = clamp(1 - off / tol, 0, 1);
      pts += 200 * (off < 0.035 ? 1 : q); k++; hold = 1; msg = off < 0.05 ? 'Midt i blinken!' : q > 0.6 ? 'Veldig nær!' : q > 0.1 ? 'Ikke verst' : 'Å nei!'; hit(q > 0.4); api.live(Math.round(pts));
    },
  });
  return { score: () => Math.round(pts), stop: S.stop };
}

export function flukt(root, api) {
  const { r, level } = api, goal = [26, 40, 48][level], P = pops();
  let y = 200, v = 0, pts = 0, next = 0, hurt = 0; const obs = [];
  const S = stage(root, (S, dt) => {
    const { x } = S, sp = [130, 180, 215][level] * (1 + S.t / 90);
    x.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i < 24; i++) { const sx = 400 - ((S.t * 22 + i * 57) % 420); x.fillRect(sx, (i * 97) % (S.h * 0.8), 2.5, 2.5); }
    x.fillStyle = '#eef6f6'; for (let i = 0; i < 5; i++) { const hx = 440 - ((S.t * sp * 0.6 + i * 130) % 650); x.beginPath(); x.ellipse(hx + 60, S.h + 6, 100, 46, 0, 0, 7); x.fill(); }
    v += (S.ptr.down ? -900 : 620) * dt; v = clamp(v, -290, 290); y += v * dt;
    if (y < 34) { y = 34; v = 0; } if (y > S.h - 50) { y = S.h - 50; v = 0; }
    next -= dt; hurt -= dt;
    if (next <= 0) {
      if (r() < [0.2, 0.4, 0.5][level]) obs.push({ x: 440, y: 50 + r() * (S.h - 130), ch: r.pick(['🌩️', '🌩️', '✈️']), bad: true, s: 58 });
      else { const c = 50 + r() * (S.h - 130), d = (r() - 0.5) * 60, n = 3 + r.int(2); for (let i = 0; i < n; i++) obs.push({ x: 440 + i * 46, y: clamp(c + d * i, 40, S.h - 60), ch: '⭐', s: 32 }); }
      next = [1.5, 1.05, 0.85][level];
    }
    for (let i = obs.length - 1; i >= 0; i--) {
      const o = obs[i]; o.x -= sp * dt;
      if (o.x < -40) { obs.splice(i, 1); continue; }
      const d = Math.hypot(o.x - 92, o.y - y);
      if (o.bad ? d < 42 && hurt <= 0 : d < (level === 0 ? 58 : 44)) { if (o.bad) { hurt = 1.1; pts = Math.max(0, pts - 3); hit(false); P.add(92, y - 40, '-3', false); } else { pts++; sfx.good(); } api.live(par(pts, goal)); obs.splice(i, 1); continue; }
      stamp(x, o.ch, o.x, o.y, o.s);
    }
    if (hurt <= 0 || Math.floor(S.t * 12) % 2) {
      x.save(); x.translate(92, y); x.rotate(v / 900); x.scale(-1, 1); stamp(x, '🛷', 26, 6, 52); stamp(x, '🎅', 28, -16, 34); stamp(x, '🦌', -34, 0, 50); x.restore();
    }
    P.draw(x, dt);
  });
  return { score: () => par(pts, goal), stop: S.stop };
}

export function taarn(root, api) {
  const { r, level } = api, goal = [9, 13, 17][level], H = 38, P = pops();
  const cols = ['#d9434a', '#2f8f63', '#e6b23c', '#4b8cc4', '#b8629b', '#e47f3c'];
  let cam = 0, blocks = [{ x: 200, w: [250, 210, 190][level] }], cur = null, fall = null, best = 0, wait = 0; const scraps = [];
  const top = () => blocks[blocks.length - 1];
  const fresh = () => { cur = { x: r() < 0.5 ? 40 : 360, w: top().w, d: 1 }; if (cur.x > 200) cur.d = -1; };
  fresh();
  const gift = (x, bx, by, w, i) => { x.fillStyle = cols[i % 6]; rr(x, bx - w / 2, by, w, H - 3, 5); x.fill(); x.fillStyle = 'rgba(255,255,255,.8)'; x.fillRect(bx - 5, by, 10, H - 3); };
  const S = stage(root, (S, dt) => {
    const { x } = S, base = S.h - 70; cam += (Math.max(0, blocks.length * H - S.h * 0.45) - cam) * Math.min(1, dt * 5);
    x.save(); x.translate(0, cam); snowGround(x, S, 34);
    blocks.forEach((b, i) => gift(x, b.x, base - i * H, b.w, i));
    const y = base - blocks.length * H;
    if (wait > 0) { wait -= dt; if (wait <= 0) fresh(); }
    if (cur) { cur.x += cur.d * [110, 175, 220][level] * (1 + blocks.length * 0.035) * dt; if (cur.x > 370) cur.d = -1; if (cur.x < 30) cur.d = 1; gift(x, cur.x, y - 46, cur.w, blocks.length); }
    if (fall) {
      fall.y += 620 * dt; gift(x, fall.x, Math.min(fall.y, y), fall.w, blocks.length);
      if (fall.y >= y) {
        const t = top(), l = Math.max(fall.x - fall.w / 2, t.x - t.w / 2), rt = Math.min(fall.x + fall.w / 2, t.x + t.w / 2), f = fall; fall = null;
        if (rt - l > 6) {
          let nx = (l + rt) / 2, w = rt - l; const perfect = Math.abs(f.x - t.x) < 7;
          if (perfect) { nx = t.x; w = Math.min(t.w + 6, 250); P.add(nx, y - 12, 'Perfekt!'); } else if (level === 0) { nx = f.x; w = f.w; } else scraps.push({ x: f.x < t.x ? l - (f.w - w) / 2 : rt + (f.w - w) / 2, y, w: f.w - w, v: 0, i: blocks.length });
          blocks.push({ x: nx, w: Math.max(w, 26) }); best = Math.max(best, blocks.length - 1); hit(true); api.live(par(best, goal));
          if (best >= goal) { cur = null; setTimeout(api.done, 500); return void x.restore(); }
          wait = 0.12;
        } else { hit(false); scraps.push({ x: f.x, y, w: f.w, v: 0, i: blocks.length }); P.add(200, y, 'Bom!', false); wait = 0.7; }
      }
    }
    for (let i = scraps.length - 1; i >= 0; i--) { const s = scraps[i]; s.v += 900 * dt; s.y += s.v * dt; gift(x, s.x, s.y, Math.max(4, s.w), s.i); if (s.y > S.h + 60) scraps.splice(i, 1); }
    P.draw(x, dt); x.restore();
  }, { down() { if (cur && !fall && best < goal) { fall = { x: cur.x, w: cur.w, y: S.h - 70 - blocks.length * H - 46 }; cur = null; sfx.tap(); } } });
  return { score: () => par(best, goal), stop: S.stop };
}

export function frost(root, api) {
  const { r, level } = api, goal = [2, 4, 5][level], scenes = r.shuffle([['🎅', '🎁'], ['⛄', '❄️'], ['🦌', '🌲'], ['🐧', '⭐'], ['🐻‍❄️', '🔔'], ['🎄', '🧸']]);
  let n = 0, clear = 0, wait = 0;
  const f = document.createElement('canvas'); f.width = 300; f.height = 420; const fx = f.getContext('2d', { willReadFrequently: true });
  const G = 15; let cells = new Set();
  const total = (300 / G) * (420 / G);
  function freeze() {
    fx.globalCompositeOperation = 'source-over'; const g = fx.createLinearGradient(0, 0, 300, 420); g.addColorStop(0, '#dff1f6'); g.addColorStop(1, '#a9cfdc'); fx.fillStyle = g; fx.fillRect(0, 0, 300, 420);
    fx.strokeStyle = 'rgba(255,255,255,.8)'; fx.lineWidth = 2;
    for (let i = 0; i < 26; i++) { const cx = r() * 300, cy = r() * 420, s = 10 + r() * 22; for (let k = 0; k < 6; k++) { fx.beginPath(); fx.moveTo(cx, cy); fx.lineTo(cx + Math.cos(k * 1.047) * s, cy + Math.sin(k * 1.047) * s); fx.stroke(); } }
    cells = new Set(); clear = 0;
  }
  freeze();
  const box = (S) => { const h = Math.min(S.h - 40, 504), w = h / 1.4; return { w, h, x: 200 - w / 2, y: (S.h - h) / 2 }; };
  let lx = null, ly = 0; const rad = [40, 30, 25][level];
  const rub = (p) => {
    if (!p.down || wait > 0) return;
    const b = box(S), px = ((p.x - b.x) / b.w) * 300, py = ((p.y - b.y) / b.h) * 420;
    if (lx == null) { lx = px; ly = py; }
    fx.globalCompositeOperation = 'destination-out'; fx.lineWidth = rad * 2; fx.lineCap = 'round'; fx.beginPath(); fx.moveTo(lx, ly); fx.lineTo(px + 0.1, py); fx.stroke();
    const steps = Math.ceil(Math.hypot(px - lx, py - ly) / 8) + 1;
    for (let s = 0; s <= steps; s++) { const ax = lx + ((px - lx) * s) / steps, ay = ly + ((py - ly) * s) / steps; for (let i = Math.floor((ax - rad) / G); i <= (ax + rad) / G; i++) for (let j = Math.floor((ay - rad) / G); j <= (ay + rad) / G; j++) if (i >= 0 && j >= 0 && i < 300 / G && j < 420 / G && Math.hypot((i + 0.5) * G - ax, (j + 0.5) * G - ay) < rad) cells.add(i * 100 + j); }
    lx = px; ly = py; clear = cells.size / total;
    if (clear > 0.93) { n++; clear = 0; wait = 0.8; fx.globalCompositeOperation = 'source-over'; fx.clearRect(0, 0, 300, 420); hit(true); if (n >= goal) setTimeout(api.done, 700); }
    api.live(par(n + clear, goal));
  };
  const S = stage(root, (S, dt) => {
    const { x } = S, b = box(S), sc = scenes[n % scenes.length], cur = wait > 0 ? scenes[(n - 1) % scenes.length] : sc;
    x.fillStyle = '#6b3f26'; rr(x, b.x - 14, b.y - 14, b.w + 28, b.h + 28, 12); x.fill();
    const g = x.createLinearGradient(0, b.y, 0, b.y + b.h); g.addColorStop(0, '#f6c667'); g.addColorStop(1, '#d9773b'); x.fillStyle = g; x.fillRect(b.x, b.y, b.w, b.h);
    stamp(x, cur[0], 200, b.y + b.h * 0.5, b.w * 0.55, Math.sin(S.t * 3) * 0.06); stamp(x, cur[1], b.x + b.w * 0.2, b.y + b.h * 0.16, 44); stamp(x, cur[1], b.x + b.w * 0.8, b.y + b.h * 0.85, 44);
    if (wait > 0) { wait -= dt; if (wait <= 0) { freeze(); lx = null; } } else x.drawImage(f, b.x, b.y, b.w, b.h);
    x.fillStyle = '#6b3f26'; x.globalAlpha = 0.55; x.fillRect(b.x, b.y + b.h / 2 - 4, b.w, 8); x.fillRect(196, b.y, 8, b.h); x.globalAlpha = 1;
  }, { down(p) { lx = null; rub(p); }, move: rub, up() { lx = null; } });
  return { score: () => par(n + clear, goal), stop: S.stop };
}

export const drawTheme = (r) => r.pick(DRAW);
export function tegn(root, api) {
  const colors = ['#1d2b33', '#d9363e', '#f0842c', '#f6c433', '#2f9a5c', '#3b86c8', '#8b5bb5', '#8a5a3a', '#ffffff'];
  const box = el(`<div class="tegn"><p class="tip">Tegn ${drawTheme(api.r)}!</p><canvas width="480" height="480"></canvas>
    <div class="pens">${colors.map((c, i) => `<button data-c="${c}" style="background:${c}" class="${i ? '' : 'on'}" aria-label="Farge"></button>`).join('')}</div>
    <div class="row"><button data-w="7" class="ghost">Tynn</button><button data-w="20" class="ghost">Tykk</button><button data-x="undo" class="ghost">Angre</button><button data-x="ok" class="primary">Ferdig</button></div></div>`);
  root.append(box);
  const c = box.querySelector('canvas'), x = c.getContext('2d');
  let col = colors[0], w = api.level === 0 ? 20 : 7, cur = null, drawn = false; const undo = [];
  x.fillStyle = '#fffdf6'; x.fillRect(0, 0, 480, 480); x.lineCap = x.lineJoin = 'round';
  const pos = (e) => { const b = c.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * 480, ((e.clientY - b.top) / b.height) * 480]; };
  c.onpointerdown = (e) => { e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (q) { /* */ } undo.push(x.getImageData(0, 0, 480, 480)); if (undo.length > 8) undo.shift(); cur = pos(e); drawn = true; line(cur[0] + 0.1, cur[1]); };
  function line(a, b) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(cur[0], cur[1]); x.lineTo(a, b); x.stroke(); cur = [a, b]; }
  c.onpointermove = (e) => { if (cur) line(...pos(e)); };
  c.onpointerup = c.onpointercancel = () => { cur = null; };
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.c) { col = b.dataset.c; box.querySelectorAll('.pens button').forEach((q) => q.classList.toggle('on', q === b)); }
    if (b.dataset.w) w = +b.dataset.w;
    if (b.dataset.x === 'undo' && undo.length) x.putImageData(undo.pop(), 0, 0);
    if (b.dataset.x === 'ok') api.done();
  });
  return { score: () => (drawn ? 300 : 0), stop() {}, pic() { if (!drawn) return null; const s = document.createElement('canvas'); s.width = s.height = 260; s.getContext('2d').drawImage(c, 0, 0, 260, 260); return s.toDataURL('image/jpeg', 0.72); } };
}
