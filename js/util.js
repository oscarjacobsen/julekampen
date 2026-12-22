export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Fast tilfeldighet: samme frø gir samme oppgave på alle mobilene
export function rng(seed) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.int = (n) => Math.floor(r() * n);
  r.pick = (l) => l[r.int(l.length)];
  r.shuffle = (l) => { const o = [...l]; for (let i = o.length - 1; i > 0; i--) { const j = r.int(i + 1); [o[i], o[j]] = [o[j], o[i]]; } return o; };
  return r;
}
export function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
export const store = {
  get(k, d = null) { try { const v = localStorage.getItem('jk-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('jk-' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem('jk-' + k); } catch (e) { /* */ } },
};
export const FIGS = ['🎅', '🤶', '🦌', '⛄', '🐧', '🧸', '🦊', '🐱', '🐶', '🦄', '🐰', '🐷', '🐸', '🐼', '🦉', '🐥', '🦖', '🐙', '🦋', '🤖', '👑', '🍪', '🚂', '⭐'];
const TINTS = ['#e8b23a', '#d9534a', '#4f9d74', '#5b8fc9', '#c98a5b', '#a56fb0', '#5fb3a8', '#e08aa0'];
export const tint = (id) => TINTS[(parseInt(String(id).replace(/\D/g, ''), 10) || 0) % TINTS.length];
export const okPic = (s) => typeof s === 'string' && s.length < 90000 && /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(s);
export function face(p, pics, cls = '') {
  const pic = pics?.[p.id];
  return `<span class="face ${cls}" style="--tint:${tint(p.id)}">${okPic(pic) ? `<img alt="" src="${pic}">` : `<i>${esc(p.fig)}</i>`}</span>`;
}
