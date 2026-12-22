import { QUIZ, TRUTH, REBUS, SHADOWS, SONGS } from '../content.js';
import { el, esc } from '../util.js';
import { say, playTune, stopTune } from '../sound.js';
import { timers, hit } from './kit.js';

// Felles motor. qs: [{ q, big?, opts:[{t, ok, cls}], speak }]
function run(root, api, qs, { limit = 10, fixed = false, onShow } = {}) {
  const T = timers();
  let n = 0, pts = 0, t0 = 0, open = false;
  const each = 1000 / qs.length;
  function show() {
    if (n >= qs.length) { api.done(); return; }
    const q = qs[n];
    const pic = q.opts.every((o) => o.pic);
    root.innerHTML = '';
    const box = el(`<div class="quiz">
      <p class="count">${n + 1} av ${qs.length}</p>
      <div class="q ${q.dark ? 'dark' : ''}">${q.big ? `<b class="big">${esc(q.big)}</b>` : ''}${q.q ? `<span>${esc(q.q)}</span>` : ''}${q.speak ? '<button class="say" aria-label="Les høyt">🔊</button>' : ''}</div>
      <div class="opts ${pic ? 'pics' : ''} n${q.opts.length}">${q.opts.map((o, i) => `<button data-i="${i}" class="o${i} ${o.cls || ''}">${o.pre ? `<i>${esc(o.pre)}</i>` : ''}<span>${esc(o.t)}</span></button>`).join('')}</div>
    </div>`);
    root.append(box);
    if (q.speak) { say(q.speak); box.querySelector('.say').onclick = () => say(q.speak); }
    onShow?.(q, box);
    t0 = performance.now(); open = true;
    box.querySelector('.opts').onclick = (e) => {
      const b = e.target.closest('button');
      if (!b || !open) return;
      open = false;
      const o = q.opts[+b.dataset.i], s = (performance.now() - t0) / 1000;
      if (o.ok) { pts += each * (0.6 + 0.4 * Math.max(0, 1 - Math.max(0, s - 1.2) / limit)); b.classList.add('yes'); } else { b.classList.add('no'); box.querySelectorAll('.opts button')[q.opts.findIndex((x) => x.ok)].classList.add('yes'); }
      box.querySelector('.opts').classList.add('shut');
      hit(o.ok); api.live(Math.round(pts));
      if (!fixed) next(o.ok ? 850 : 1700);
    };
    if (fixed) {
      T.after(fixed * 1000 - 1500, () => { open = false; box.querySelector('.opts').classList.add('shut'); box.querySelectorAll('.opts button')[q.opts.findIndex((x) => x.ok)].classList.add('yes'); });
      next(fixed * 1000);
    }
  }
  const next = (ms) => T.after(ms, () => { n++; show(); });
  show();
  return { score: () => Math.round(pts), stop() { T.clear(); stopTune(); window.speechSynthesis?.cancel(); } };
}
const opts = (r, l, pic) => r.shuffle(l.map((t, i) => ({ t, ok: i === 0, pic })));

export function quiz(root, api) {
  const { r, level } = api;
  const qs = r.shuffle(QUIZ[level]).slice(0, 6).map(([q, ...a]) => ({ q, speak: level === 0 ? q : null, opts: opts(r, a, level === 0) }));
  return run(root, api, qs, { limit: level === 0 ? 20 : 12 });
}
export function own(root, api) {
  const qs = (api.data || []).map((d) => ({ q: d.q, speak: api.level === 0 ? d.q : null, opts: opts(api.r, d.a.filter(Boolean)) }));
  return run(root, api, qs, { limit: 14 });
}
export function truth(root, api) {
  const { r, level } = api;
  const qs = r.shuffle(TRUTH[level]).slice(0, 8).map(([q, ok, big]) => ({
    q, big, speak: level === 0 ? q : null,
    opts: [{ t: level === 0 ? 'Ja' : 'Sant', pre: '👍', ok, cls: 'ja' }, { t: level === 0 ? 'Nei' : 'Tull', pre: '👎', ok: !ok, cls: 'nei' }],
  }));
  return run(root, api, qs, { limit: level === 0 ? 14 : 8 });
}
export function rebus(root, api) {
  const { r, level } = api;
  if (level === 0) {
    const all = r.shuffle(SHADOWS);
    const qs = all.slice(0, 6).map((s) => ({ big: s, dark: true, speak: 'Hvem er det som gjemmer seg her?', opts: opts(r, [s, ...r.shuffle(all.filter((x) => x !== s)).slice(0, 3)], true) }));
    return run(root, api, qs, { limit: 16 });
  }
  const qs = r.shuffle(REBUS).slice(0, 7).map(([big, ...a]) => ({ big, opts: opts(r, a) }));
  return run(root, api, qs, { limit: level === 1 ? 12 : 8 });
}
// Sangene går i takt hos alle, så det holder at én enhet spiller høyt
export const SONG_SECS = 11;
export const songList = (r) => r.shuffle(SONGS).slice(0, 4);
export function songs(root, api) {
  const { r, level } = api;
  const list = songList(r);
  const qs = list.map((s) => ({ big: '🎵', q: 'Hvilken sang er dette?', tune: s[2], opts: r.shuffle([s, ...r.shuffle(SONGS.filter((x) => x !== s)).slice(0, level === 0 ? 1 : 3)]).map((x) => ({ t: x[0], pre: x[1], ok: x === s })) }));
  return run(root, api, qs, {
    limit: 9, fixed: SONG_SECS,
    onShow(q, box) {
      if (api.speaker) playTune(q.tune);
      const b = el('<button class="ghost small">🔊 Spill av på denne mobilen</button>');
      b.onclick = () => playTune(q.tune);
      box.querySelector('.q').append(b);
    },
  });
}
