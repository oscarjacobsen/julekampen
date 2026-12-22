// Trykkespill laget med vanlige elementer
import { el, $$ } from '../util.js';
import { sfx } from '../sound.js';
import { par, timers, hit } from './kit.js';

export function smekk(root, api) {
  const { r, level } = api, T = timers();
  const n = level === 0 ? 6 : 9;
  const box = el(`<div class="smekk n${n}">${Array.from({ length: n }, (_, i) => `<button class="pipe" data-i="${i}"><span class="who"></span><span class="brick"></span></button>`).join('')}</div>`);
  root.append(box);
  const holes = $$('.pipe', box).map((b) => ({ b, who: b.firstChild, kind: null, id: 0 }));
  let pts = 0;
  const up = [2000, 1150, 850][level], gap = [950, 640, 480][level], goal = [20, 30, 40][level];
  const hide = (h) => { h.kind = null; h.b.classList.remove('up'); };
  function spawn() {
    const free = holes.filter((h) => !h.kind);
    if (free.length) {
      const h = r.pick(free), k = r();
      h.kind = k < 0.09 ? 'gold' : k < (level === 0 ? 0.16 : 0.29) ? 'cat' : 'nisse';
      h.who.textContent = h.kind === 'gold' ? '🌟' : h.kind === 'cat' ? '🐈‍⬛' : r.pick(['🎅', '🤶', '🧑‍🎄']);
      h.b.classList.remove('bonk'); h.b.classList.add('up');
      const id = ++h.id;
      T.after(up, () => { if (h.id === id && h.kind) hide(h); });
    }
    T.after(gap * (0.7 + r() * 0.6), spawn);
  }
  box.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.pipe');
    if (!b) return;
    e.preventDefault();
    const h = holes[+b.dataset.i];
    if (!h.kind) return;
    const bad = h.kind === 'cat';
    pts = Math.max(0, pts + (bad ? -2 : h.kind === 'gold' ? 3 : 1));
    hit(!bad); b.classList.add('bonk'); T.after(130, () => hide(h)); h.kind = 'hit';
    api.live(par(pts, goal));
  });
  spawn();
  return { score: () => par(pts, goal), stop: T.clear };
}

export function memory(root, api) {
  const { r, level } = api, T = timers();
  const n = [4, 6, 8][level];
  const cards = r.shuffle(r.shuffle(['🎅', '🎄', '⛄', '🦌', '🎁', '🔔', '⭐', '🍪', '🧦', '🐧']).slice(0, n).flatMap((x) => [x, x]));
  const box = el(`<div class="memory n${n}">${cards.map((c, i) => `<button data-i="${i}"><span class="back"></span><span class="front">${c}</span></button>`).join('')}</div>`);
  root.append(box);
  let first = null, lock = false, found = 0, end = 0;
  const t0 = performance.now();
  const score = () => Math.round((found / n) * 600 + (found === n ? 400 * Math.min(1, Math.max(0, 1 - (end - 8) / (api.secs - 8))) : 0));
  box.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b || lock || b.classList.contains('open')) return;
    b.classList.add('open'); sfx.tap();
    if (!first) { first = b; return; }
    const a = first; first = null;
    if (cards[a.dataset.i] === cards[b.dataset.i]) {
      found++; a.classList.add('match'); b.classList.add('match'); hit(true);
      end = (performance.now() - t0) / 1000; api.live(score());
      if (found === n) T.after(700, api.done);
    } else { lock = true; T.after(level === 0 ? 1300 : 800, () => { a.classList.remove('open'); b.classList.remove('open'); lock = false; }); }
  };
  return { score, stop: T.clear };
}

export function lys(root, api) {
  const { r, level } = api, T = timers();
  const box = el(`<div class="lys"><p class="tip">Følg med …</p><div>${[0, 1, 2, 3].map((i) => `<button class="lamp l${i}" data-i="${i}"><i></i></button>`).join('')}</div></div>`);
  root.append(box);
  const lamps = $$('.lamp', box), tip = box.querySelector('.tip');
  const seq = [], start = [1, 2, 3][level], goal = [5, 7, 9][level];
  let at = 0, open = false, best = 0;
  for (let i = 0; i < start; i++) seq.push(r.int(4));
  const flash = (i, ms) => { lamps[i].classList.add('on'); sfx.tone(i); T.after(ms, () => lamps[i].classList.remove('on')); };
  function show() {
    open = false; at = 0; tip.textContent = 'Følg med …';
    const step = [750, 560, 430][level];
    seq.forEach((s, k) => T.after(500 + k * step, () => flash(s, step * 0.65)));
    T.after(500 + seq.length * step, () => { open = true; tip.textContent = 'Din tur!'; });
  }
  box.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.lamp');
    if (!b || !open) return;
    e.preventDefault();
    const i = +b.dataset.i;
    if (i === seq[at]) {
      flash(i, 180); at++;
      if (at === seq.length) {
        best = Math.max(best, seq.length); api.live(par(best, goal)); open = false; tip.textContent = 'Riktig!';
        if (best >= goal) { T.after(600, api.done); return; }
        seq.push(r.int(4)); T.after(550, show);
      }
    } else { open = false; hit(false); tip.textContent = 'Oi! Se en gang til.'; box.classList.add('shake'); T.after(900, () => { box.classList.remove('shake'); show(); }); }
  });
  show();
  return { score: () => par(best, goal), stop: T.clear };
}

export function finn(root, api) {
  const { r, level } = api, T = timers();
  const pairs = [['🎅', '🤶'], ['⛄', '🐧'], ['🦌', '🐐'], ['🎄', '🌲'], ['🍪', '🥮'], ['🎁', '🧧'], ['⭐', '🌟'], ['🔔', '🛎️'], ['🐻‍❄️', '🐻'], ['🧤', '🧦']];
  const easy = [['🎅', '🐸'], ['⛄', '🍎'], ['🦌', '🌻'], ['🎄', '🚗'], ['🎁', '🐟'], ['⭐', '🥦']];
  const goal = [9, 13, 16][level];
  let n = 0, lock = false;
  const box = el('<div class="finn"><p class="tip"></p><div class="grid"></div></div>');
  root.append(box);
  const grid = box.lastChild;
  let win = 0;
  function show() {
    const [a, b] = r.pick(level === 0 ? easy : pairs);
    const cols = level === 0 ? 2 + (n > 3) : Math.min(level === 1 ? 5 : 6, 3 + Math.floor(n / 3));
    const cells = cols * (cols + 1);
    win = r.int(cells);
    box.firstChild.innerHTML = `Finn <b>${a}</b>`;
    grid.style.setProperty('--c', cols);
    grid.innerHTML = Array.from({ length: cells }, (_, i) => `<button data-i="${i}">${i === win ? a : b}</button>`).join('');
  }
  grid.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button');
    if (!b || lock) return;
    e.preventDefault();
    if (+b.dataset.i === win) { n++; hit(true); api.live(par(n, goal)); if (n >= goal) api.done(); else show(); } else { hit(false); b.classList.add('wrong'); lock = true; T.after(level === 0 ? 200 : 700, () => { lock = false; }); }
  });
  show();
  return { score: () => par(n, goal), stop: T.clear };
}

export function lop(root, api) {
  const { level } = api, goal = [55, 105, 140][level];
  const box = el(`<div class="lop"><div class="track"><span class="deer">🦌</span><span class="flag">🏁</span></div>
    <div class="feet">${level === 0 ? '<button data-s="0" class="one">🐾</button>' : '<button data-s="0">🐾</button><button data-s="1">🐾</button>'}</div></div>`);
  root.append(box);
  const deer = box.querySelector('.deer');
  let n = 0, last = null, over = false;
  box.querySelector('.feet').addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button');
    if (!b || over) return;
    e.preventDefault();
    b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit');
    if (level > 0 && b.dataset.s === last) return;
    last = b.dataset.s; n++;
    if (n % 2) sfx.tap();
    deer.style.left = `${(n / goal) * 82}%`; deer.style.transform = `scaleX(-1) translateY(${n % 2 ? -9 : 0}px) rotate(${n % 2 ? 6 : -5}deg)`;
    api.live(par(n, goal));
    if (n >= goal) { over = true; sfx.fanfare(); setTimeout(api.done, 600); }
  });
  return { score: () => par(n, goal), stop() {} };
}

export function tell(root, api) {
  const { r, level } = api, T = timers();
  const box = el('<div class="tell"><p class="tip"></p><div class="plate"></div><div class="opts nums"></div></div>');
  root.append(box);
  const [tip, plate, ops] = box.children, rounds = 5;
  let k = 0, pts = 0, open = false, n = 0, t0 = 0;
  function show() {
    if (k >= rounds) { api.done(); return; }
    n = level === 0 ? 1 + r.int(5) : level === 1 ? 4 + k + r.int(4) : 7 + k * 2 + r.int(5);
    const cols = Math.ceil(Math.sqrt(n * 1.7)), rows = Math.ceil((n * 1.5) / cols);
    const spots = r.shuffle(Array.from({ length: cols * rows }, (_, i) => i)).slice(0, n);
    const ch = r.pick(['🍪', '🧁', '🍩', '🍰', '🍬']);
    plate.innerHTML = spots.map((s) => `<i style="left:${((s % cols) + 0.5 + (r() - 0.5) * 0.35) / cols * 100}%;top:${(Math.floor(s / cols) + 0.5 + (r() - 0.5) * 0.35) / rows * 100}%;font-size:${Math.min(3.4, 9 / cols + 1)}rem;rotate:${r.int(70) - 35}deg">${ch}</i>`).join('');
    plate.classList.remove('gone'); tip.textContent = 'Hvor mange er det?'; ops.innerHTML = '';
    const ask = () => {
      if (level > 0) { plate.classList.add('gone'); tip.textContent = 'Hvor mange var det?'; }
      const set = new Set([n]);
      while (set.size < (level === 0 ? 3 : 4)) { const v = n + r.int(level === 0 ? 5 : 7) - (level === 0 ? 2 : 3); if (v > 0) set.add(v); }
      ops.innerHTML = [...set].sort((a, b) => a - b).map((v) => `<button data-v="${v}">${v}</button>`).join('');
      open = true; t0 = performance.now();
    };
    T.after(level === 0 ? 400 : level === 1 ? 2600 : 2100, ask);
  }
  ops.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b || !open) return;
    open = false;
    const ok = +b.dataset.v === n, near = Math.abs(+b.dataset.v - n) === 1;
    pts += ok ? 200 - Math.min(60, (performance.now() - t0) / 100) : near ? 60 : 0;
    b.classList.add(ok ? 'yes' : 'no'); $$('button', ops).find((x) => +x.dataset.v === n).classList.add('yes');
    plate.classList.remove('gone'); tip.textContent = `Det var ${n}!`; hit(ok); api.live(Math.round(pts)); k++; T.after(1300, show);
  };
  show();
  return { score: () => Math.round(pts), stop: T.clear };
}

export function reaksjon(root, api) {
  const { r, level } = api, T = timers();
  const box = el('<button class="lykt"><span class="head">🏮</span><b></b></button>');
  root.append(box);
  const txt = box.querySelector('b'), rounds = 5, base = [650, 360, 270][level], span = [2200, 900, 600][level];
  let k = 0, state = '', t0 = 0, pts = 0;
  function arm() {
    if (k >= rounds) { api.done(); return; }
    state = 'wait'; box.className = 'lykt'; txt.textContent = 'Vent til lykta tennes …';
    T.after(1200 + r() * 2600, () => { if (state !== 'wait') return; state = 'go'; box.className = 'lykt lit'; txt.textContent = 'TRYKK!'; sfx.tick(); t0 = performance.now(); });
  }
  box.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (state === 'go') {
      const ms = performance.now() - t0;
      pts += 200 * Math.min(1, Math.max(0.1, 1 - (ms - base) / span)); state = 'rest'; k++;
      txt.textContent = `${(ms / 1000).toFixed(2).replace('.', ',')} sekunder`; hit(true); api.live(Math.round(pts)); T.after(1100, arm);
    } else if (state === 'wait' && level > 0) { state = 'rest'; k++; T.clear(); box.className = 'lykt early'; txt.textContent = 'For tidlig!'; hit(false); T.after(1200, arm); }
  });
  arm();
  return { score: () => Math.round(pts), stop: T.clear };
}

export function sorter(root, api) {
  const { r, level } = api, T = timers(), goal = [16, 34, 46][level];
  const box = el(`<div class="sorter"><div class="belt"></div><div class="sacks"><button data-k="r"><i>❤️</i><span>Rød</span></button><button data-k="g"><i>🌲</i><span>Grønn</span></button></div></div>`);
  root.append(box);
  const belt = box.firstChild;
  let n = 0, lock = false;
  const q = Array.from({ length: 4 }, () => (r() < 0.5 ? 'r' : 'g'));
  const draw = () => { belt.innerHTML = q.map((k, i) => `<div class="gift ${k}" style="--i:${i}"><i>${k === 'r' ? '❤️' : '🌲'}</i></div>`).join(''); };
  let sx = null;
  function put(k) {
    if (lock) return;
    const ok = q[0] === k;
    n = Math.max(0, n + (ok ? 1 : level === 0 ? 0 : -1)); hit(ok); api.live(par(n, goal));
    if (ok) { belt.firstChild.classList.add(k === 'r' ? 'left' : 'right'); q.shift(); q.push(r() < 0.5 ? 'r' : 'g'); lock = true; T.after(110, () => { lock = false; draw(); }); if (n >= goal) api.done(); } else { lock = true; belt.classList.add('shake'); T.after(450, () => { lock = false; belt.classList.remove('shake'); }); }
  }
  box.querySelector('.sacks').addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (b) { e.preventDefault(); put(b.dataset.k); } });
  belt.addEventListener('pointerdown', (e) => { sx = e.clientX; });
  box.addEventListener('pointerup', (e) => { if (sx == null) return; const d = e.clientX - sx; sx = null; if (Math.abs(d) > 30) put(d < 0 ? 'r' : 'g'); });
  draw();
  return { score: () => par(n, goal), stop: T.clear };
}
