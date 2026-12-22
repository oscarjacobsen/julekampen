// Felles verktøy for spillene. Hvert spill er en funksjon (root, api) => { score(), stop(), pic?() }
// api: { r (tilfeldighet), level 0–2, secs, done(), live(poeng), data, speaker }
import { sfx } from '../sound.js';
import { clamp } from '../util.js';

const sprites = new Map();
export function sprite(ch, size) {
  const px = Math.max(8, Math.round(size)), k = ch + px;
  if (sprites.has(k)) return sprites.get(k);
  const c = document.createElement('canvas'), d = 2;
  c.width = c.height = Math.ceil(px * 1.3 * d);
  const x = c.getContext('2d');
  x.scale(d, d); x.font = `${px}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(ch, px * 0.65, px * 0.7);
  sprites.set(k, c);
  return c;
}
export function stamp(x, ch, px, py, size, rot = 0) {
  const s = sprite(ch, size), w = size * 1.3;
  if (rot) { x.save(); x.translate(px, py); x.rotate(rot); x.drawImage(s, -w / 2, -w / 2, w, w); x.restore(); } else x.drawImage(s, px - w / 2, py - w / 2, w, w);
}
// Lerret som fyller spillflaten. Alt tegnes i enheter der bredden alltid er 400.
export function stage(root, tick, on = {}) {
  const c = document.createElement('canvas');
  c.className = 'stage';
  root.append(c);
  const x = c.getContext('2d');
  const S = { x, c, w: 400, h: 600, t: 0, ptr: { x: 200, y: 300, down: false }, stop };
  let raf, last = 0, k = 1, dead = false;
  function size() {
    const b = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    if (!b.width) return;
    c.width = Math.round(b.width * d); c.height = Math.round(b.height * d);
    k = b.width / 400; S.h = b.height / k; S.scale = k * d;
    on.size?.(S);
  }
  const ro = new ResizeObserver(size); ro.observe(c); size();
  const pos = (e) => { const b = c.getBoundingClientRect(); S.ptr.x = (e.clientX - b.left) / k; S.ptr.y = (e.clientY - b.top) / k; };
  c.addEventListener('pointerdown', (e) => { e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (x2) { /* */ } pos(e); S.ptr.down = true; on.down?.(S.ptr); });
  c.addEventListener('pointermove', (e) => { pos(e); on.move?.(S.ptr); });
  const up = () => { S.ptr.down = false; on.up?.(S.ptr); };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  function loop(ts) {
    if (dead) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016); last = ts; S.t += dt;
    x.setTransform(S.scale, 0, 0, S.scale, 0, 0); x.clearRect(0, 0, 400, S.h);
    tick(S, dt);
  }
  function stop() { dead = true; cancelAnimationFrame(raf); ro.disconnect(); }
  raf = requestAnimationFrame(loop);
  return S;
}
// Små tekster som spretter opp der noe skjedde
export function pops() {
  const l = [];
  return {
    add: (x, y, text, good = true) => l.push({ x, y, text, good, a: 1 }),
    draw(x, dt) {
      x.textAlign = 'center'; x.font = '26px "Lilita One"'; x.lineWidth = 5; x.lineJoin = 'round';
      for (let i = l.length - 1; i >= 0; i--) {
        const p = l[i]; p.a -= dt * 1.3; p.y -= dt * 50;
        if (p.a <= 0) { l.splice(i, 1); continue; }
        x.globalAlpha = Math.min(1, p.a * 2); x.strokeStyle = '#0b2530'; x.fillStyle = p.good ? '#ffd35c' : '#ff9d8f';
        x.strokeText(p.text, p.x, p.y); x.fillText(p.text, p.x, p.y); x.globalAlpha = 1;
      }
    },
  };
}
export const par = (n, target) => Math.round(clamp(n / target, 0, 1) * 1000);
export function timers() {
  const l = new Set();
  return { after(ms, f) { const t = setTimeout(() => { l.delete(t); f(); }, ms); l.add(t); return t; }, clear() { l.forEach(clearTimeout); l.clear(); } };
}
export const hit = (good) => { (good ? sfx.good : sfx.bad)(); if (!good) navigator.vibrate?.(60); };
