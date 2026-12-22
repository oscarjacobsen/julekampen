// Selfie med filtre. Ansiktssporingen (MediaPipe) kjører på mobilen; bildet sendes bare til de andre i kampen.
import { el, clamp, $$ } from './util.js';
import { sfx } from './sound.js';

const N = 480;
const BASE = new URL('../vendor/mediapipe/', import.meta.url).href;
let loading = null;
function tracker() {
  loading ||= (async () => {
    const { FaceLandmarker } = await import(BASE + 'vision_bundle.mjs');
    const make = (delegate) => FaceLandmarker.createFromOptions({ wasmLoaderPath: BASE + 'vision_wasm_internal.js', wasmBinaryPath: BASE + 'vision_wasm_internal.wasm' }, { baseOptions: { modelAssetPath: BASE + 'face_landmarker.task', delegate }, runningMode: 'VIDEO', numFaces: 3 });
    try { return await make('GPU'); } catch (e) { return make('CPU'); }
  })();
  loading.catch(() => { loading = null; });
  return loading;
}

// ---------- tegning. Koordinater i ansiktet: bredden er 1, origo midt mellom øynene, y ned ----------
const at = (x, f, p, fn) => { x.save(); x.translate(p.x, p.y); x.rotate(f.a); x.scale(f.w, f.w); fn(x); x.restore(); };
const ball = (x, px, py, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); };
const oval = (x, px, py, a, b, c, rot = 0) => { x.fillStyle = c; x.beginPath(); x.ellipse(px, py, a, b, rot, 0, 7); x.fill(); };
function hat(x, main, dark, trim = '#fff') {
  x.fillStyle = main; x.beginPath(); x.moveTo(-0.6, 0); x.bezierCurveTo(-0.5, -0.65, -0.1, -0.95, 0.35, -0.85); x.bezierCurveTo(0.75, -0.75, 0.92, -0.4, 0.9, -0.1); x.bezierCurveTo(0.78, -0.35, 0.62, -0.45, 0.5, -0.42); x.bezierCurveTo(0.6, -0.25, 0.62, -0.1, 0.6, 0); x.fill();
  x.strokeStyle = dark; x.lineWidth = 0.03; x.beginPath(); x.moveTo(0.5, -0.42); x.quadraticCurveTo(0.3, -0.6, 0.12, -0.58); x.stroke();
  ball(x, 0.9, -0.06, 0.13, trim); ball(x, 0.86, -0.1, 0.05, 'rgba(255,255,255,.8)');
  x.fillStyle = trim; x.beginPath(); x.roundRect(-0.69, -0.13, 1.38, 0.27, 0.13); x.fill();
  for (let i = 0; i < 9; i++) ball(x, -0.6 + i * 0.15, 0.09, 0.075, trim);
}
function antler(x, s) {
  x.save(); x.scale(s, 1); x.strokeStyle = '#7a4a26'; x.lineCap = 'round'; x.lineWidth = 0.085;
  x.beginPath(); x.moveTo(0.22, 0.08); x.quadraticCurveTo(0.28, -0.35, 0.62, -0.72); x.stroke();
  x.lineWidth = 0.07; x.beginPath(); x.moveTo(0.3, -0.22); x.quadraticCurveTo(0.5, -0.22, 0.66, -0.36); x.moveTo(0.42, -0.48); x.quadraticCurveTo(0.38, -0.66, 0.3, -0.78); x.stroke(); x.restore();
}
const nose = (x, c, r = 0.135) => { ball(x, 0, 0, r, c); oval(x, -r * 0.35, -r * 0.4, r * 0.28, r * 0.18, 'rgba(255,255,255,.75)', -0.6); };
// fordi munnen skal synes, tegnes skjegget med hull (evenodd)
function beard(x, c, open) {
  x.fillStyle = c; x.beginPath(); x.moveTo(-0.52, -0.3); x.bezierCurveTo(-0.62, 0.3, -0.4, 0.75, 0, 0.88); x.bezierCurveTo(0.4, 0.75, 0.62, 0.3, 0.52, -0.3); x.bezierCurveTo(0.42, -0.05, 0.3, -0.16, 0, -0.14); x.bezierCurveTo(-0.3, -0.16, -0.42, -0.05, -0.52, -0.3);
  x.ellipse(0, 0.02 + open * 0.3, 0.15, 0.045 + open * 0.55, 0, 0, Math.PI * 2, true); x.fill('evenodd');
  x.fillStyle = '#fff'; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(0, -0.13); x.bezierCurveTo(s * 0.12, -0.24, s * 0.34, -0.16, s * 0.42, 0); x.bezierCurveTo(s * 0.26, 0, s * 0.1, 0, 0, -0.05); x.fill(); }
}
function eyes(x, f, k, src) {
  for (const e of [f.l, f.r]) {
    const r = f.w * 0.2, c = document.createElement('canvas'), n = (c.width = c.height = Math.ceil(r * 2)), y = c.getContext('2d');
    y.drawImage(src, e.x - r / k, e.y - r / k, (r * 2) / k, (r * 2) / k, 0, 0, n, n);
    y.globalCompositeOperation = 'destination-in'; const g = y.createRadialGradient(r, r, r * 0.62, r, r, r); g.addColorStop(0, '#000'); g.addColorStop(1, 'transparent'); y.fillStyle = g; y.fillRect(0, 0, n, n);
    x.drawImage(c, e.x - r, e.y - r);
  }
}
// Alveørene får samme farge som kinnet
let tone = '#e5ab88', toneAt = 0;
function cheek(src, f) {
  if (performance.now() - toneAt > 500) {
    toneAt = performance.now();
    const d = src.getContext('2d').getImageData(clamp(f.mid.x - f.w * 0.28, 0, N - 9), clamp(f.nose.y, 0, N - 9), 8, 8).data; let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
    tone = `rgb(${r / 64 | 0},${g / 64 | 0},${b / 64 | 0})`;
  }
  return tone;
}
export const FILTERS = [
  { id: 'nisse', icon: '🎅', name: 'Nisse', draw(x, f) { at(x, f, f.mouth, () => beard(x, '#f7f4ee', f.open)); at(x, f, f.top, () => hat(x, '#d3232f', '#9c141f')); } },
  { id: 'rein', icon: '🦌', name: 'Reinsdyr', draw(x, f) { at(x, f, f.top, () => { antler(x, 1); antler(x, -1); for (const s of [-1, 1]) { oval(x, s * 0.56, 0.12, 0.2, 0.09, '#8a5a35', s * -0.5); oval(x, s * 0.56, 0.12, 0.12, 0.05, '#e9b9a2', s * -0.5); } }); at(x, f, f.nose, () => { x.scale(1.25, 0.9); nose(x, '#3a2418', 0.1); }); } },
  { id: 'sno', icon: '⛄', name: 'Snømann', draw(x, f) {
    at(x, f, f.mid, () => { x.globalAlpha = 0.55; oval(x, 0, 0.3, 0.56, 0.74, '#fff'); x.globalAlpha = 1; for (const s of [-1, 1]) { x.globalAlpha = 0.5; oval(x, s * 0.3, 0.42, 0.1, 0.07, '#ff8d8d'); x.globalAlpha = 1; } });
    at(x, f, f.nose, () => { x.fillStyle = '#f27b1f'; x.beginPath(); x.moveTo(-0.06, -0.09); x.lineTo(0.62, 0.1); x.lineTo(-0.04, 0.1); x.arc(-0.05, 0, 0.095, 1.5, 4.7); x.fill(); x.strokeStyle = '#c65a0c'; x.lineWidth = 0.014; x.beginPath(); x.moveTo(0.12, -0.03); x.lineTo(0.11, 0.05); x.moveTo(0.27, 0.01); x.lineTo(0.26, 0.07); x.stroke(); });
    at(x, f, f.top, () => { x.fillStyle = '#1b262c'; x.beginPath(); x.roundRect(-0.68, -0.1, 1.36, 0.14, 0.06); x.fill(); x.beginPath(); x.roundRect(-0.43, -0.78, 0.86, 0.72, 0.05); x.fill(); x.fillStyle = '#d3232f'; x.fillRect(-0.43, -0.25, 0.86, 0.14); });
  } },
  { id: 'alv', icon: '🧝', name: 'Alv', draw(x, f, t, src) { const skin = cheek(src, f); at(x, f, f.mid, () => { for (const s of [-1, 1]) { x.save(); x.scale(s, 1); x.fillStyle = skin; x.beginPath(); x.moveTo(0.46, 0.12); x.quadraticCurveTo(0.72, -0.2, 0.98, -0.34); x.quadraticCurveTo(0.86, 0.12, 0.48, 0.34); x.fill(); x.fillStyle = 'rgba(120,40,30,.3)'; x.beginPath(); x.moveTo(0.54, 0.14); x.quadraticCurveTo(0.7, -0.05, 0.86, -0.16); x.quadraticCurveTo(0.76, 0.1, 0.54, 0.24); x.fill(); x.globalAlpha = 0.45; oval(x, 0.28, 0.36, 0.1, 0.07, '#ff7f8a'); x.restore(); } }); at(x, f, f.top, () => hat(x, '#218a4e', '#13592f', '#f6cf4a')); } },
  { id: 'pepper', icon: '🍪', name: 'Pepperkake', draw(x, f) { at(x, f, f.mid, () => { x.globalAlpha = 0.45; oval(x, 0, 0.27, 0.57, 0.77, '#a55d23'); x.globalAlpha = 1; x.strokeStyle = '#fff'; x.lineWidth = 0.035; x.lineCap = 'round'; x.beginPath(); for (let i = 0; i <= 60; i++) { const a = (i / 60) * Math.PI * 2, r = 1 + Math.sin(i * 1.57) * 0.05; x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 0.55 * r, 0.27 + Math.sin(a) * 0.75 * r); } x.stroke(); x.beginPath(); for (const s of [-1, 1]) { x.moveTo(s * 0.12, -0.17); x.quadraticCurveTo(s * 0.25, -0.28, s * 0.38, -0.17); } x.stroke(); for (const s of [-1, 1]) ball(x, s * 0.33, 0.42, 0.075, '#ff6f86'); }); at(x, f, f.nose, () => nose(x, '#d3232f', 0.085)); at(x, f, f.chin, () => { for (const s of [-1, 1]) { x.fillStyle = '#d3232f'; x.beginPath(); x.moveTo(0, 0.12); x.lineTo(s * 0.32, -0.04); x.lineTo(s * 0.32, 0.28); x.fill(); } ball(x, 0, 0.12, 0.08, '#f6cf4a'); }); } },
  { id: 'store', icon: '👀', name: 'Store øyne', draw(x, f, t, src) { eyes(x, f, 1.75, src); at(x, f, f.top, () => { x.strokeStyle = '#218a4e'; x.lineWidth = 0.07; x.beginPath(); x.arc(0, 0.5, 0.72, Math.PI * 1.17, Math.PI * 1.83); x.stroke(); ['#e3212c', '#f6cf4a', '#4b8cc4', '#f6cf4a', '#e3212c'].forEach((c, i) => { const a = Math.PI * (1.22 + i * 0.14); ball(x, Math.cos(a) * 0.72, 0.5 + Math.sin(a) * 0.72, 0.075, c); }); }); } },
  { id: 'engel', icon: '😇', name: 'Engel', draw(x, f, t) { at(x, f, f.top, () => { x.strokeStyle = '#ffd64d'; x.lineWidth = 0.075; x.shadowColor = '#ffe992'; x.shadowBlur = 24; x.beginPath(); x.ellipse(0, -0.28 + Math.sin(t * 2) * 0.03, 0.42, 0.12, 0, 0, 7); x.stroke(); x.shadowBlur = 0; }); at(x, f, f.mid, () => { for (let i = 0; i < 9; i++) { x.globalAlpha = 0.5 + 0.5 * Math.sin(t * 4 + i * 2); star(x, (i % 2 ? 1 : -1) * (0.24 + (i % 4) * 0.05), 0.26 + (i % 5) * 0.055, 0.034, '#ffd64d'); } x.globalAlpha = 1; }); } },
  { id: 'kul', icon: '😎', name: 'Kul tante', draw(x, f) { at(x, f, f.mid, () => { for (const s of [-1, 1]) { star(x, s * 0.25, 0, 0.27, '#e3212c'); star(x, s * 0.25, 0, 0.19, '#241a3d'); oval(x, s * 0.25 - 0.05, -0.06, 0.05, 0.025, 'rgba(255,255,255,.7)', -0.5); } x.strokeStyle = '#e3212c'; x.lineWidth = 0.04; x.beginPath(); x.moveTo(-0.08, -0.03); x.lineTo(0.08, -0.03); x.stroke(); }); at(x, f, f.mouth, () => { oval(x, 0, 0.02 + f.open * 0.2, 0.17, 0.05 + f.open * 0.4, 'rgba(214,20,52,.45)'); }); } },
  { id: 'tre', icon: '🎄', name: 'Juletre', draw(x, f, t) { at(x, f, f.top, () => { for (let k = 0; k < 3; k++) { const w = 0.72 - k * 0.18, y = 0.06 - k * 0.34; x.fillStyle = ['#17683a', '#1f7d47', '#2a9356'][k]; x.beginPath(); x.moveTo(-w, y); x.quadraticCurveTo(0, y + 0.14, w, y); x.lineTo(0, y - 0.6); x.fill(); } star(x, 0, -1.22, 0.16, '#ffd64d'); [[-0.4, 0], [0, 0.02], [0.4, 0], [-0.25, -0.33], [0.22, -0.34], [0, -0.62]].forEach(([a, b], i) => ball(x, a, b, 0.06, (Math.floor(t * 2) + i) % 2 ? '#e3212c' : '#ffd64d')); }); } },
  { id: 'katt', icon: '🐱', name: 'Julekatt', draw(x, f) { at(x, f, f.top, () => { for (const s of [-1, 1]) { x.save(); x.scale(s, 1); x.fillStyle = '#4a4552'; x.beginPath(); x.moveTo(0.1, 0.05); x.lineTo(0.44, -0.5); x.lineTo(0.62, 0.2); x.fill(); x.fillStyle = '#f2a3b1'; x.beginPath(); x.moveTo(0.24, 0.02); x.lineTo(0.43, -0.32); x.lineTo(0.52, 0.12); x.fill(); x.restore(); } }); at(x, f, f.nose, () => { x.fillStyle = '#ef6f86'; x.beginPath(); x.moveTo(-0.09, -0.05); x.lineTo(0.09, -0.05); x.lineTo(0, 0.06); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 0.018; for (const s of [-1, 1]) for (let k = -1; k < 2; k++) { x.beginPath(); x.moveTo(s * 0.17, 0.04 + k * 0.05); x.lineTo(s * 0.6, k * 0.12); x.stroke(); } }); at(x, f, f.chin, () => { x.fillStyle = '#d3232f'; x.beginPath(); x.roundRect(-0.45, 0.03, 0.9, 0.11, 0.05); x.fill(); ball(x, 0, 0.17, 0.09, '#f6cf4a'); x.fillStyle = '#7d5a10'; x.fillRect(-0.01, 0.17, 0.02, 0.09); }); } },
  { id: 'ingen', icon: '🚫', name: 'Uten', draw() {} },
];
function star(x, px, py, r, c) { x.fillStyle = c; x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.48 : r; x.lineTo(px + Math.cos(a) * q, py + Math.sin(a) * q); } x.closePath(); x.fill(); }

// Punktene vi trenger, regnet om til lerretet (speilvendt)
function fromMarks(m, map) {
  const p = (i) => map(m[i]), l = p(33), r = p(263), a0 = p(234), b0 = p(454), up = p(13), dn = p(14);
  const L = l.x < r.x ? l : r, R = l.x < r.x ? r : l, A = a0.x < b0.x ? a0 : b0, B = a0.x < b0.x ? b0 : a0;
  const w = Math.max(Math.hypot(B.x - A.x, B.y - A.y), Math.hypot(R.x - L.x, R.y - L.y) * 1.35);
  const eye = (i, j) => { const u = p(i), v = p(j); return { x: (u.x + v.x) / 2, y: (u.y + v.y) / 2 }; };
  return { a: Math.atan2(R.y - L.y, R.x - L.x), w, l: eye(33, 133), r: eye(263, 362), mid: { x: (L.x + R.x) / 2, y: (L.y + R.y) / 2 }, nose: p(1), mouth: { x: (up.x + dn.x) / 2, y: up.y }, chin: p(152), top: p(10), open: clamp(Math.hypot(up.x - dn.x, up.y - dn.y) / w, 0, 0.5) };
}
// Uten sporing: et tenkt ansikt som kan dras og skaleres
function fake(px, py, w) { const q = (dx, dy) => ({ x: px + dx * w, y: py + dy * w }); return { a: 0, w, l: q(-0.22, 0), r: q(0.22, 0), mid: q(0, 0), nose: q(0, 0.32), mouth: q(0, 0.58), chin: q(0, 0.95), top: q(0, -0.45), open: 0 }; }
function mix(a, b, k) { if (!a) return b; const o = { ...b }; for (const n of ['l', 'r', 'mid', 'nose', 'mouth', 'chin', 'top']) o[n] = { x: a[n].x + (b[n].x - a[n].x) * k, y: a[n].y + (b[n].y - a[n].y) * k }; o.w = a.w + (b.w - a.w) * k; let d = b.a - a.a; if (Math.abs(d) > 1) d = 0; o.a = a.a + d * k; o.open = a.open + (b.open - a.open) * 0.6; return o; }

// Åpner selfieskjermen. Gir en liten JPEG (data-URL) eller null hvis man avbryter.
export function takeSelfie() {
  return new Promise((resolve) => {
    const box = el(`<div class="selfie"><div class="cam"><canvas width="${N}" height="${N}"></canvas><p class="hint">Starter kameraet …</p><b class="cd"></b></div>
      <label class="size" hidden>Størrelse <input type="range" min="120" max="420" value="230"></label>
      <div class="filters">${FILTERS.map((f, i) => `<button data-i="${i}" class="${i ? '' : 'on'}"><i>${f.icon}</i><span>${f.name}</span></button>`).join('')}</div>
      <div class="row live"><button class="ghost" data-x="cancel">Avbryt</button><button class="shutter" data-x="shoot" aria-label="Ta bilde"></button><label class="ghost filebtn">Velg bilde<input type="file" accept="image/*" hidden></label></div>
      <div class="row done" hidden><button class="ghost" data-x="again">Ta nytt</button><button class="primary" data-x="use">Bruk bildet</button></div></div>`);
    document.body.append(box);
    const c = box.querySelector('canvas'), x = c.getContext('2d', { willReadFrequently: false }), hint = box.querySelector('.hint'), cd = box.querySelector('.cd'), size = box.querySelector('.size');
    const video = document.createElement('video'); video.playsInline = true; video.muted = true; video.setAttribute('playsinline', '');
    const raw = document.createElement('canvas'); raw.width = raw.height = N; const rx = raw.getContext('2d');
    let stream = null, src = null, mirror = true, lm = null, fi = 0, faces = [], lost = 0, raf = 0, frozen = false, over = false, busy = false, lastTs = 0; const man = { x: N / 2, y: N * 0.45, w: 230 }; const flakes = [];
    const finish = (v) => { over = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); box.remove(); resolve(v); };
    const say = (t) => { hint.textContent = t; hint.hidden = !t; };
    async function camera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } }, audio: false });
        if (over) { stream.getTracks().forEach((t) => t.stop()); return; }
        video.srcObject = stream; await video.play(); src = video; mirror = true; if (!lm) say('Henter filtrene …'); else say('');
      } catch (e) { say('Får ikke brukt kameraet. Tillat kamera i nettleseren, eller trykk «Velg bilde».'); }
    }
    tracker().then((t) => { lm = t; if (src) say(''); }).catch((e) => { console.warn('[selfie]', e); size.hidden = false; say('Dra filteret på plass med fingeren.'); setTimeout(() => say(''), 3500); });
    camera();
    function frame(ts) {
      if (over) return; raf = requestAnimationFrame(frame);
      if (!src || frozen) return;
      const sw = src.videoWidth || src.width, sh = src.videoHeight || src.height; if (!sw) return;
      const s = Math.min(sw, sh), ox = (sw - s) / 2, oy = (sh - s) / 2;
      rx.save(); if (mirror) { rx.translate(N, 0); rx.scale(-1, 1); } rx.drawImage(src, ox, oy, s, s, 0, 0, N, N); rx.restore();
      x.drawImage(raw, 0, 0);
      if (lm) {
        try {
          lastTs = Math.max(lastTs + 1, Math.round(ts));
          const r = lm.detectForVideo(raw, lastTs).faceLandmarks;
          if (r.length) { lost = 0; const map = (q) => ({ x: q.x * N, y: q.y * N }); const nu = r.map((m) => fromMarks(m, map)).sort((a, b) => a.mid.x - b.mid.x); faces = nu.map((f, i) => mix(nu.length === faces.length ? faces[i] : null, f, 0.65)); } else if (++lost > 12) faces = [];
        } catch (e) { console.warn('[selfie]', e); lm = null; size.hidden = false; }
      }
      const list = lm ? faces : [fake(man.x, man.y, man.w)], t = ts / 1000;
      for (const f of list) { FILTERS[fi].draw(x, f, t, raw); if (f.open > 0.13 && FILTERS[fi].id !== 'ingen' && flakes.length < 50) flakes.push({ x: f.mouth.x, y: f.mouth.y, vx: (Math.random() - 0.5) * 7, vy: -2 - Math.random() * 5, r: 8 + Math.random() * 16, a: 1 }); }
      x.textAlign = 'center';
      for (let i = flakes.length - 1; i >= 0; i--) { const k = flakes[i]; k.x += k.vx; k.y += k.vy; k.vy += 0.2; k.a -= 0.014; if (k.a <= 0) { flakes.splice(i, 1); continue; } x.globalAlpha = k.a; x.fillStyle = '#fff'; x.font = `${k.r * 1.8}px sans-serif`; x.fillText('❄', k.x, k.y); x.globalAlpha = 1; }
    }
    raf = requestAnimationFrame(frame);
    const drag = (e) => { if (e.buttons || e.pointerType === 'touch') { const b = c.getBoundingClientRect(); man.x = ((e.clientX - b.left) / b.width) * N; man.y = ((e.clientY - b.top) / b.height) * N; } };
    c.addEventListener('pointerdown', drag); c.addEventListener('pointermove', drag);
    size.querySelector('input').oninput = (e) => { man.w = +e.target.value; };
    box.querySelector('input[type=file]').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { const bm = await createImageBitmap(f, { imageOrientation: 'from-image' }); stream?.getTracks().forEach((t) => t.stop()); stream = null; const k = Math.min(1, 1200 / Math.max(bm.width, bm.height)); const cc = document.createElement('canvas'); cc.width = bm.width * k; cc.height = bm.height * k; cc.getContext('2d').drawImage(bm, 0, 0, cc.width, cc.height); src = cc; mirror = false; faces = []; say(''); } catch (x2) { say('Kunne ikke lese bildet.'); }
    };
    const show = (done) => { box.querySelector('.live').hidden = done; box.querySelector('.done').hidden = !done; box.querySelector('.filters').classList.toggle('dim', done); frozen = done; };
    box.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.i && !frozen) { fi = +b.dataset.i; sfx.tap(); $$('.filters button', box).forEach((q) => q.classList.toggle('on', q === b)); b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }
      if (b.dataset.x === 'cancel') finish(null);
      if (b.dataset.x === 'again') { show(false); if (!stream && !src) camera(); }
      if (b.dataset.x === 'shoot' && src && !busy) { busy = true; if (stream) for (const n of [3, 2, 1]) { cd.textContent = n; sfx.tick(); await new Promise((r) => setTimeout(r, 650)); if (over) return; } cd.textContent = ''; box.classList.add('flash'); setTimeout(() => box.classList.remove('flash'), 300); show(true); busy = false; }
      if (b.dataset.x === 'use') { const s = document.createElement('canvas'); s.width = s.height = 200; const q = s.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, 200, 200); finish(s.toDataURL('image/jpeg', 0.75)); }
    });
  });
}
