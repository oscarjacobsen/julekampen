import { $, $$, el, esc, store, FIGS, face, okPic, rng, clamp } from './util.js';
import { hostRoom, joinRoom, newCode, newId } from './net.js';
import { Match, loop, INTRO, VOTE, PODIUM, SMALL } from './host.js';
import { TASKS, byId } from './games/index.js';
import { songList, SONG_SECS } from './games/quiz.js';
import { sfx, unlock, soundOn, toggleSound, say, playTune, stopTune } from './sound.js';

const app = $('#app');
const VERSION = $('meta[name=app-version]').content;
let match = null, room = null, conn = null; // vert
let S = null, pics = {}, art = {}, code = '', me = null, isHost = false, watching = false;
let view = null, viewKey = '', deadline = 0, game = null, sent = null, gone = false, lastMsg = 0, connecting = false, tries = 0, lock = null, net = { direct: false, relay: false }, epoch = 0, picV = {}, asked = {}, acked = null;

addEventListener('pointerdown', unlock, { passive: true });
addEventListener('click', unlock, { passive: true });
document.addEventListener('contextmenu', (e) => { if (e.target.closest('.arena')) e.preventDefault(); });
async function awake() { try { if (S && !lock) { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } } catch (e) { /* */ } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { awake(); room?.kick(); if (!isHost && S && Date.now() - lastMsg > 6000) reconnect(); } });
addEventListener('beforeunload', (e) => { if (isHost && S && !['lobby', 'final'].includes(S.phase)) e.preventDefault(); });

const link = () => { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('k', code); return u.href; };
const qr = (t) => { const q = window.qrcode(0, 'M'); q.addData(t); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); };
const mine = () => S?.players.find((p) => p.id === S.you);
const nr = (n) => Math.round(n).toLocaleString('nb-NO');
const left = () => Math.max(0, (deadline - performance.now()) / 1000);
const plural = (n) => `${n} ${n === 1 ? 'spiller' : 'spillere'}`;
function toast(t) { const o = el(`<div class="toast" role="status">${esc(t)}</div>`); document.body.append(o); setTimeout(() => o.remove(), 3200); }
function ask(title, body, yes) {
  return new Promise((r) => { const d = el(`<dialog class="ask"><h2>${esc(title)}</h2><p>${esc(body)}</p><div class="row"><button class="ghost" value="n">Avbryt</button><button class="primary" value="y">${esc(yes)}</button></div></dialog>`); document.body.append(d); d.onclick = (e) => { const b = e.target.closest('button'); if (b) { d.close(); d.remove(); r(b.value === 'y'); } }; d.oncancel = () => { d.remove(); r(false); }; d.showModal(); });
}
function set(html, cls = '') { app.className = cls; app.innerHTML = html; scrollTo(0, 0); return app; }

// ---------- forsiden ----------
const PITCH = 'Familiekampen for julaften';
function home() {
  leaveAll(); history.replaceState(null, '', location.pathname);
  const old = store.get('host'), fresh = old && Date.now() - old.at < 12 * 3600e3 && old.phase !== 'final';
  set(`<header class="hero"><h1><span>Jule</span><span>kampen</span></h1><p>${PITCH}</p></header>
    <main class="sheet home">
      <form id="join"><label for="code">Bli med i en kamp</label><div class="row"><input id="code" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="Kode" aria-label="Kode, fire siffer"><button class="primary">Bli med</button></div></form>
      ${fresh ? `<button class="wide gold" data-go="resume">Fortsett «${esc(old.opts.name)}» som vert</button>` : ''}
      <button class="wide green" data-go="create">Lag en ny kamp</button>
      <button class="wide ghost" data-go="watch">Vis en kamp på storskjerm</button>
      <p class="fine">Skann QR-koden hos verten, så kommer du rett inn. Ingen app og ingen konto.</p>
    </main><p class="ver">${esc(VERSION)}</p>`, 'p-home');
  $('#join').onsubmit = (e) => { e.preventDefault(); const c = $('#code').value.replace(/\D/g, ''); if (c.length !== 4) { toast('Koden har fire siffer.'); return; } code = c; register(); };
  app.onclick = (e) => {
    const g = e.target.closest('[data-go]')?.dataset.go;
    if (g === 'create') create();
    if (g === 'resume') host(old.opts, old);
    if (g === 'watch') { const c = $('#code').value.replace(/\D/g, ''); if (c.length !== 4) { toast('Skriv koden øverst først.'); $('#code').focus(); return; } code = c; watching = true; me = null; connect(); }
  };
}
function leaveAll() { epoch++; stopGame(); room?.close(); match?.close(); const c = conn; conn = null; c?.close(); room = match = null; S = null; view = null; viewKey = ''; pics = {}; picV = {}; asked = {}; art = {}; isHost = watching = gone = connecting = false; me = null; lock?.release?.(); lock = null; }

// ---------- lag kamp ----------
function create() {
  const d = store.get('opts', {}), chosen = new Set((d.tasks || TASKS.map((t) => t.id)).filter((id) => id !== 'egne'));
  let own = d.own || [], auto = d.auto ?? true;
  const mins = () => Math.max(1, Math.round([...chosen, ...(own.length ? ['egne'] : [])].reduce((s, id) => s + (id === 'egne' ? own.length * 9 : byId(id).secs * 0.85) + INTRO + PODIUM, 0) / 60));
  set(`<header class="top"><button class="back" data-x="back" aria-label="Tilbake">‹</button><h1>Ny kamp</h1></header>
    <main class="sheet"><label for="nm">Hva heter kampen?</label><input id="nm" maxlength="28" value="${esc(d.name || 'Julaften hos oss')}">
      <h2>Oppgaver</h2><div class="row"><button class="chip" data-x="all">Alle 20</button><button class="chip" data-x="ten">10 tilfeldige</button><button class="chip" data-x="five">5 raske</button></div>
      <div class="tasks">${TASKS.map((t) => `<label class="task"><input type="checkbox" value="${t.id}"><i>${t.icon}</i><span>${t.name}</span></label>`).join('')}</div>
      <h2>Spørsmål om familien</h2><p class="fine">Lag egne spørsmål, så blir de en ekstra oppgave. De lagres bare på denne enheten.</p><div id="own"></div><button class="wide ghost" data-x="add">Legg til spørsmål</button>
      <label class="switch"><input type="checkbox" id="auto" ${auto ? 'checked' : ''}><span>Gå videre av seg selv etter pallen</span></label>
    </main><footer class="bar"><p id="sum"></p><button class="primary" data-x="go">Åpne kampen</button></footer>`, 'p-create');
  const draw = () => {
    $$('.task input').forEach((i) => { i.checked = chosen.has(i.value); });
    const n = chosen.size + (own.length ? 1 : 0); $('#sum').textContent = `${n} ${n === 1 ? 'oppgave' : 'oppgaver'}, cirka ${mins()} min`; $('[data-x=go]').disabled = !n;
  };
  const drawOwn = () => { $('#own').innerHTML = own.map((q, k) => `<div class="ownq"><b>${esc(q.q)}</b><span>${q.a.map((a, i) => (i ? esc(a) : `<u>${esc(a)}</u>`)).join(', ')}</span><button data-del="${k}" aria-label="Slett spørsmålet">✕</button></div>`).join(''); draw(); };
  drawOwn();
  const keep = () => store.set('opts', { name: $('#nm').value.trim() || 'Julekampen', tasks: TASKS.map((t) => t.id).filter((id) => chosen.has(id)), own, auto: $('#auto').checked });
  app.onchange = (e) => { if (e.target.closest('.task')) { chosen[e.target.checked ? 'add' : 'delete'](e.target.value); draw(); } };
  app.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const pick = (l) => { chosen.clear(); l.forEach((t) => chosen.add(t.id)); draw(); };
    const x = b.dataset.x;
    if (b.dataset.del) { own.splice(+b.dataset.del, 1); drawOwn(); keep(); }
    if (x === 'back') { keep(); home(); }
    if (x === 'all') pick(TASKS);
    if (x === 'ten') pick(rng(Date.now()).shuffle(TASKS).slice(0, 10));
    if (x === 'five') pick(rng(Date.now()).shuffle(TASKS.filter((t) => t.secs <= 40)).slice(0, 5));
    if (x === 'add') {
      const f = el('<form class="ownform"><label>Spørsmål<input name="q" maxlength="90" required placeholder="Hva het bestefars første bil?"></label><label>Riktig svar<input name="a0" maxlength="32" required></label><label>Feil svar<input name="a1" maxlength="32" required></label><label>Feil svar (valgfritt)<input name="a2" maxlength="32"></label><label>Feil svar (valgfritt)<input name="a3" maxlength="32"></label><div class="row"><button type="button" class="ghost" data-x="no">Avbryt</button><button class="green">Lagre</button></div></form>');
      $('#own').append(f); b.hidden = true; f.q.focus();
      const end = () => { f.remove(); b.hidden = false; };
      f.querySelector('[data-x=no]').onclick = (ev) => { ev.stopPropagation(); end(); };
      f.onsubmit = (ev) => { ev.preventDefault(); if (own.length >= 12) { toast('Det er plass til tolv spørsmål.'); end(); return; } own.push({ q: f.q.value.trim(), a: [f.a0, f.a1, f.a2, f.a3].map((i) => i.value.trim()).filter(Boolean) }); end(); drawOwn(); keep(); };
    }
    if (x === 'go') { keep(); const o = store.get('opts') || {}; const tasks = [...o.tasks]; if (own.length) tasks.splice(Math.ceil(tasks.length / 2), 0, 'egne'); host({ name: o.name, own, auto: o.auto, tasks }); }
  };
}

// ---------- vert ----------
function host(opts, saved = null) {
  leaveAll(); isHost = true; code = saved?.code || newCode();
  let warned = false;
  match = new Match(opts, { saved, save: (s) => { if (!store.set('host', { ...s, code }) && !warned) { warned = true; store.set('host', { ...s, pics: {}, code }); } } });
  match.persist();
  room = hostRoom(code, (c) => match?.connect(c), (n) => { net = n; view?.net?.(); });
  const [a, b] = loop(); match.connect(a); wire(b);
  history.replaceState(null, '', location.pathname);
  const was = saved && store.get('me-' + code);
  if (was) { me = was; b.send(joinMsg()); } else { watching = true; b.send({ t: 'watch' }); }
}

// ---------- registrering ----------
const joinMsg = () => ({ t: 'join', pid: me.pid, name: me.name, fig: me.fig, level: me.level, pic: me.pic || undefined });
function register(onDone, onBack) {
  const d = store.get('profile', {}); let fig = d.fig || rng(Date.now()).pick(FIGS.slice(0, 12)), pic = d.pic || null, level = d.level ?? 2;
  set(`<header class="top"><button class="back" data-x="back" aria-label="Tilbake">‹</button><h1>Hvem er du?</h1><span class="code">${esc(code)}</span></header>
    <main class="sheet reg"><div class="me"><div id="pv"></div><div><button class="green" data-x="selfie">📸 Ta selfie med filter</button><button class="ghost small" data-x="nopic" hidden>Bruk figuren i stedet</button></div></div>
      <label for="nm">Navn</label><input id="nm" maxlength="16" autocomplete="off" value="${esc(d.name || '')}" placeholder="Skriv navnet ditt">
      <h2>Hvor vanskelig?</h2><div class="levels">${[['🧸', 'Liten', '3–6 år'], ['⭐', 'Barn', '7–12 år'], ['🔥', 'Voksen', '13 år og opp']].map(([i, n, a], k) => `<button data-l="${k}"><i>${i}</i><b>${n}</b><span>${a}</span></button>`).join('')}</div>
      <p class="fine">Små spillere får enklere oppgaver som leses høyt, så alle kan vinne.</p>
      <h2>Velg figur</h2><div class="figs">${FIGS.map((f) => `<button data-f="${f}" aria-label="Figur ${f}">${f}</button>`).join('')}</div></main>
    <footer class="bar"><button class="primary" data-x="go">Jeg er klar!</button></footer>`, 'p-reg');
  const draw = () => { $('#pv').innerHTML = face({ id: 'p1', fig }, pic ? { p1: pic } : {}, 'xl'); $('[data-x=nopic]').hidden = !pic; $$('.figs button').forEach((b) => b.classList.toggle('on', b.dataset.f === fig)); $$('.levels button').forEach((b) => b.classList.toggle('on', +b.dataset.l === level)); };
  draw();
  app.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.f) { fig = b.dataset.f; pic = null; sfx.tap(); draw(); }
    if (b.dataset.l) { level = +b.dataset.l; sfx.tap(); draw(); }
    const x = b.dataset.x;
    if (x === 'back') { if (onBack) onBack(); else home(); }
    if (x === 'nopic') { pic = null; draw(); }
    if (x === 'selfie') { b.disabled = true; try { const { takeSelfie } = await import('./selfie.js'); const p = await takeSelfie(); if (p) { pic = p; draw(); } } catch (er) { console.warn(er); toast('Selfie virker ikke her. Velg en figur.'); } b.disabled = false; }
    if (x === 'go') {
      const name = $('#nm').value.trim(); if (!name) { toast('Skriv navnet ditt først.'); $('#nm').focus(); return; }
      const pid = store.get('me-' + code)?.pid || newId(); me = { pid, name, fig, level, pic };
      store.set('profile', { name, fig, level, pic }); store.set('me-' + code, me); watching = false; sfx.join();
      if (onDone) onDone(); else connect();
    }
  };
}

// ---------- tilkobling for gjester ----------
async function connect() {
  if (connecting) return; connecting = true; const ep = epoch;
  if (!S) {
    set('<main class="wait"><div class="spin">❄️</div><h1>Kobler til …</h1><p id="cx">Finner kampen</p><button class="ghost" data-x="home">Avbryt</button></main>', 'p-wait');
    app.onclick = (e) => { if (e.target.closest('[data-x=home]')) home(); };
  } else offline(true);
  try {
    const c = await joinRoom(code); connecting = false;
    if (ep !== epoch) { c.close(); return; }
    tries = 0; wire(c); c.send(watching ? { t: 'watch' } : joinMsg()); lastMsg = Date.now();
  } catch (e) {
    connecting = false; if (ep !== epoch) return;
    if (S && ++tries < 40) { setTimeout(() => ep === epoch && reconnect(), 1500); return; }
    set(`<main class="wait"><h1>Fant ikke kampen ${esc(code)}</h1><p>Sjekk koden, og at vertens skjerm er på.</p><button class="primary" data-x="re">Prøv igjen</button><button class="ghost" data-x="home">Til forsiden</button></main>`, 'p-wait');
    app.onclick = (ev) => { const x = ev.target.closest('button')?.dataset.x; if (x === 're') connect(); if (x === 'home') home(); };
  }
}
function reconnect() { if (gone || isHost || connecting) return; const c = conn; conn = null; c?.close(); connect(); }
function offline(on) { let o = $('.offline'); if (on && !o) document.body.append(el('<div class="offline" role="status">Kobler til igjen …</div>')); if (!on) o?.remove(); }
// Mister mange forbindelsen samtidig, spres nye forsøk utover noen sekunder
function wire(c) {
  conn = c;
  c.onclose = () => { if (conn === c) { conn = null; if (!gone) setTimeout(reconnect, 600 + Math.random() * Math.min(4000, (S?.cnt || 0) * 40)); } };
  c.onmsg = (m) => {
    if (conn !== c) return; lastMsg = Date.now();
    if (m.t === 'st') { offline(false); state(m); wantPics(); } else if (m.t === 'hb') { if (S && m.v !== S.v) c.send({ t: 'sync' }); } else if (m.t === 'ack') acked = m.seed; else if (m.t === 'pics') { for (const k in m.pics) if (okPic(m.pics[k])) { pics[k] = m.pics[k]; picV[k] = m.pv[k]; } view?.pics?.(); wantPics(); } else if (m.t === 'art') { art = m.art || {}; view?.art?.(); } else if (m.t === 'live') { if (S && m.i === S.i) { S.live = m.live; view?.live?.(); } } else if (['kicked', 'closed', 'replaced', 'no'].includes(m.t)) {
      const t = { kicked: 'Verten tok deg ut av kampen.', closed: 'Verten avsluttet kampen.', replaced: 'Du er med fra et annet vindu.', no: m.why }[m.t];
      if (m.t === 'closed' && S?.phase === 'final') { gone = true; return; }
      gone = true; stopGame(); offline(false); set(`<main class="wait"><h1>${esc(t)}</h1><button class="primary" data-x="home">Til forsiden</button></main>`, 'p-wait'); app.onclick = (e) => { if (e.target.closest('button')) home(); };
    }
  };
}
// Henter bare bildene som faktisk skal vises, noen om gangen
function wantPics() {
  if (!S || !conn) return;
  const now = Date.now(), ids = [];
  for (const p of S.players) { if (!p.pv) delete pics[p.id]; else if (picV[p.id] !== p.pv && now - (asked[p.id] || 0) > 9000) ids.push(p.id); }
  const l = ids.slice(0, 10); if (!l.length) return;
  l.forEach((id) => { asked[id] = now; }); conn.send({ t: 'need', ids: l });
}
setInterval(() => {
  if (!conn || gone) return;
  conn.send({ t: 'ping' });
  // svaret sendes på nytt til verten har kvittert
  if (sent && S?.phase === 'play' && sent.i === S.i && sent.seed === S.seed && acked !== sent.seed) conn.send(sent);
  wantPics();
  if (!isHost && S && Date.now() - lastMsg > 14000) reconnect();
}, 4000);

// ---------- tilstand ----------
function state(m) {
  if (gone) return; const p0 = S?.cnt || 0; S = m;
  const key = `${m.phase}:${m.i}:${m.seed}:${m.you ? 1 : 0}`;
  if (key !== viewKey) {
    viewKey = key; deadline = performance.now() + m.left * 1000; stopGame(); stopTune(); document.querySelector('.fx')?.remove();
    view = { lobby, intro, play, vote, podium, final }[m.phase]() || {}; awake();
  } else { if (m.phase === 'podium' || (m.phase === 'play' && m.left < 0.2)) deadline = performance.now() + m.left * 1000; view?.up?.(); }
  if (m.phase === 'lobby' && m.cnt > p0 && p0) sfx.join();
}
const hud = (t = '') => `<header class="hud"><span class="step">${S.i >= 0 ? `${S.i + 1}/${S.n}` : ''}</span><b>${t}</b><span class="tools">${isHost ? '<button data-h="menu" aria-label="Vertsmeny">⚙️</button>' : ''}<button data-h="snd" aria-label="Lyd av og på">${soundOn() ? '🔊' : '🔇'}</button></span></header>`;
document.addEventListener('click', (e) => {
  const h = e.target.closest('[data-h]')?.dataset.h; if (!h) return;
  if (h === 'snd') { toggleSound(); $$('[data-h=snd]').forEach((b) => { b.textContent = soundOn() ? '🔊' : '🔇'; }); }
  if (h === 'next') { e.target.closest('button').disabled = true; match?.advance(); }
  if (h === 'menu') menu();
});
function menu() {
  const from = viewKey; // knappen gjelder bare det som var på skjermen da menyen ble åpnet
  const d = el(`<dialog class="ask menu"><h2>Vertsmeny</h2><p>Kode <b>${esc(code)}</b>. Nye spillere kan bli med når som helst.</p><div class="qr small">${qr(link())}</div>
    <button class="wide green" value="next">${{ intro: 'Start oppgaven nå', play: 'Avslutt oppgaven nå', vote: 'Avslutt avstemningen', podium: 'Neste oppgave' }[S.phase] || 'Lukk'}</button>
    <button class="wide ghost" value="auto">Gå videre av seg selv: ${S.auto ? 'på' : 'av'}</button>
    <details><summary>Ta ut en spiller</summary>${S.players.map((p) => `<button class="wide ghost" value="k-${p.id}">${esc(p.name)}</button>`).join('')}</details>
    <button class="wide ghost" value="end">Avslutt kampen</button><button class="wide primary" value="x">Lukk</button></dialog>`);
  document.body.append(d); d.showModal(); d.onclose = () => d.remove();
  d.onclick = async (e) => { const v = e.target.closest('button')?.value; if (!v) return; d.close(); if (v === 'next' && viewKey === from && !['lobby', 'final'].includes(S.phase)) match.advance(); if (v === 'auto') match.setAuto(!S.auto); if (v.startsWith('k-')) match.kick(v.slice(2)); if (v === 'end' && await ask('Avslutte kampen?', 'Poengene blir borte for alle.', 'Avslutt')) { store.del('host'); home(); } };
}

// ---------- venterommet ----------
function lobby() {
  const u = link();
  set(`${hud(esc(S.name))}<main class="lobby ${isHost || watching ? 'big' : ''}">${isHost || watching ? `<section class="invite"><div class="qr">${qr(u)}</div><div><p>Skann med kameraet, eller gå til <b>${esc(location.host + location.pathname)}</b> og skriv</p><strong class="digits">${esc(code)}</strong>${navigator.share ? '<button class="ghost small" data-x="share">Del lenken</button>' : '<button class="ghost small" data-x="copy">Kopier lenken</button>'}<p class="net"></p></div></section>` : '<section class="in"><h1>Du er med!</h1><p>Vent til verten starter kampen.</p></section>'}
    <h2 id="cnt"></h2><ul class="crowd"></ul></main>${isHost ? '<footer class="bar"><button class="ghost" data-x="me"></button><button class="primary" data-h="next">Start kampen</button></footer>' : ''}`, 'p-lobby');
  const up = () => {
    $('#cnt').textContent = S.cnt ? `${plural(S.cnt)} klare` : 'Venter på de første spillerne';
    const more = S.cnt - S.players.length; $('.crowd').classList.toggle('many', S.players.length > SMALL);
    $('.crowd').innerHTML = [...S.players].sort((a, b) => +a.id.slice(1) - +b.id.slice(1)).map((p) => `<li class="${p.on ? '' : 'off'}">${face(p, pics, 'l')}<span>${esc(p.name)}</span></li>`).join('') + (more > 0 ? `<li class="more">+${more}</li>` : '');
    if (isHost) { $('[data-h=next]').disabled = !S.players.length; $('[data-x=me]').textContent = mine() ? 'Endre meg' : 'Jeg vil også spille'; }
  };
  const netUp = () => { const n = $('.net'); if (n && isHost) n.textContent = net.direct || net.relay ? '✓ Klar til å ta imot spillere' : 'Kobler til nettet …'; };
  app.onclick = async (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (x === 'share') navigator.share({ title: 'Julekampen', text: `Bli med i «${S.name}»! Kode ${code}`, url: u }).catch(() => {});
    if (x === 'copy') { try { await navigator.clipboard.writeText(u); toast('Lenken er kopiert.'); } catch (er) { toast(u); } }
    if (x === 'me') { const back = () => { viewKey = ''; state(S); }; view = {}; register(() => { conn.send(joinMsg()); back(); }, back); }
  };
  up(); netUp(); return { up, pics: up, net: netUp };
}

// ---------- oppgaven presenteres ----------
function intro() {
  const t = byId(S.task), p = mine(), kid = p?.level === 0;
  set(`${hud(esc(S.name))}<main class="intro"><div class="medal"><i>${t.icon}</i></div>${S.last ? '<p class="double">Siste oppgave gir dobbel poengsum!</p>' : ''}<h1>${t.name}</h1><p class="how">${kid ? t.kid : t.how}</p><div class="cdown" aria-live="polite"></div></main>`, 'p-intro');
  if (kid) say(`${t.name}. ${t.kid}`);
  let last = 99; const iv = setInterval(() => { const n = Math.ceil(left()); if (n !== last) { last = n; const c = $('.cdown'); if (c) { c.textContent = n > 3 ? 'Gjør deg klar' : n || 'Kjør!'; c.classList.toggle('num', n <= 3); if (n <= 3 && n > 0) sfx.tick(); } } }, 100);
  game = { stop: () => clearInterval(iv) };
  return {};
}

// ---------- selve oppgaven ----------
function stopGame() { try { game?.stop(); } catch (e) { console.warn(e); } game = null; }
function play() {
  const t = byId(S.task), p = mine();
  if (sent && sent.i === S.i && sent.seed === S.seed) return raceView(t);
  if (!p || left() < 5) return raceView(t);
  sent = null;
  set(`${hud(t.name)}<div class="timer"><i></i></div><main class="arena" data-task="${t.id}"></main>`, 'p-play');
  sfx.go();
  const root = $('.arena'), secs = left(); let g = null, over = false, ls = -1, liveNow = 0, liveSent = 0;
  const finish = () => {
    if (over) return; over = true;
    let score = 0, pic; try { score = g.score(); pic = g.pic?.(); } catch (e) { console.warn(e); }
    const m = { t: 'res', i: S.i, seed: S.seed, score: Math.round(clamp(score || 0, 0, 1000)), pic: pic || undefined };
    sent = m; stopGame(); conn?.send(m); view = raceView(t);
  };
  const iv = setInterval(() => {
    const l = left(); const b = $('.timer i'); if (b) { b.style.width = `${(l / t.secs) * 100}%`; b.parentNode.classList.toggle('low', l < 6); }
    const n = Math.ceil(l); if (n <= 5 && n !== ls && n > 0) sfx.tick(); ls = n;
    if (l <= 0) finish();
  }, 200);
  const lv = setInterval(() => { if (liveNow !== liveSent) { liveSent = liveNow; conn?.send({ t: 'live', i: S.i, score: liveNow }); } }, 1500);
  const wrap = { stop() { clearInterval(iv); clearInterval(lv); try { g?.stop(); } catch (e) { console.warn(e); } } };
  game = wrap;
  g = t.run(root, { r: rng(S.seed), level: p.level, secs, data: S.data, speaker: isHost, live: (v) => { liveNow = v; }, done: () => finish() });
  if (over) g.stop();
  return {};
}
// Løpet: vises på storskjerm og for dem som er ferdige
function raceView(t) {
  const res = sent && sent.i === S.i && sent.seed === S.seed ? sent : null;
  set(`${hud(t.name)}<div class="timer"><i></i></div><main class="race">${res ? (t.vote ? '<h1>Fin tegning!</h1><p>Snart stemmer alle på favoritten.</p>' : `<h1>${nr(res.score * (S.last ? 2 : 1))} poeng</h1><p>Venter på de andre …</p>`) : `<div class="medal s"><i>${t.icon}</i></div><p>${mine() ? 'Du blir med fra neste oppgave.' : t.how}</p>`}<p class="cnt"></p><ul></ul></main>`, 'p-race');
  let songT = [];
  if (!mine() && isHost && t.id === 'sang' && t.secs - left() < 2) songList(rng(S.seed)).forEach((s, k) => songT.push(setTimeout(() => playTune(s[2]), k * SONG_SECS * 1000 + 200)));
  const iv = setInterval(() => { const b = $('.timer i'); if (b) b.style.width = `${(left() / t.secs) * 100}%`; }, 250);
  game = { stop() { clearInterval(iv); songT.forEach(clearTimeout); stopTune(); } };
  const up = () => { const ul = $('.race ul'); if (!ul) return; $('.race .cnt').textContent = `${S.nd} av ${S.on} er ferdige`; const l = S.live || {}; ul.innerHTML = [...S.players].sort((a, b) => (l[b.id] || 0) - (l[a.id] || 0)).slice(0, 12).map((p) => `<li class="${S.done.includes(p.id) ? 'ok' : ''} ${p.on ? '' : 'off'}">${face(p, pics)}<span>${esc(p.name)}</span><div><i style="width:${(l[p.id] || 0) / 10}%"></i></div><b>${S.done.includes(p.id) ? '✓' : ''}</b></li>`).join(''); };
  up(); return { up, live: up, pics: up };
}

// ---------- avstemning ----------
function vote() {
  const p = mine(); let my = null;
  set(`${hud('Hvem tegnet best?')}<div class="timer"><i></i></div><main class="gallery"><p>${p ? 'Trykk på favoritten din. Du kan ikke stemme på deg selv.' : 'Stem på mobilen din!'}</p><div></div><p class="vc"></p></main>`, 'p-vote');
  if (p?.level === 0) say('Trykk på den tegningen du liker best!');
  const box = $('.gallery div');
  const draw = () => { box.innerHTML = Object.entries(art).filter(([, a]) => okPic(a)).map(([id, a]) => `<button data-v="${id}" class="${id === my ? 'on' : ''}" ${id === S.you || !p ? 'disabled' : ''}><img alt="Tegning" src="${a}">${id === S.you ? '<span>Din</span>' : ''}</button>`).join(''); up(); };
  const up = () => { $('.vc').textContent = `${S.nv} av ${S.on} har stemt`; };
  box.onclick = (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; my = b.dataset.v; sfx.good(); conn?.send({ t: 'vote', i: S.i, to: my }); $$('button', box).forEach((q) => q.classList.toggle('on', q === b)); };
  const iv = setInterval(() => { const b = $('.timer i'); if (b) b.style.width = `${(left() / VOTE) * 100}%`; if (my && !S.voted.includes(S.you)) conn?.send({ t: 'vote', i: S.i, to: my }); }, 1000);
  game = { stop: () => clearInterval(iv) }; draw(); return { art: draw, up };
}

// ---------- pallen ----------
const top3 = () => S.players.filter((p) => p.score > 0).slice(0, 3);
// resten av lista: i store kamper bare de øverste og deg selv
const others = () => { const l = S.players.filter((q) => !top3().includes(q)); return l.length <= SMALL ? l : l.filter((q, k) => k < 9 || q.id === S.you); };
const steps = (l) => [1, 0, 2].map((k) => { const p = l[k]; return `<div class="spot s${k + 1} ${p ? '' : 'none'}">${p ? `${face(p, pics, 'xl')}<b>${esc(p.name)}</b><span>${nr(p.score)}</span>` : ''}<div class="block"><em>${p ? p.rank : k + 1}</em></div></div>`; }).join('');
function podium() {
  const t = byId(S.task), p = mine(), best = S.players.filter((q) => S.best?.includes(q.id));
  set(`${hud(`Pallen etter ${S.i + 1} av ${S.n}`)}<main class="podium"><div class="stand">${steps(top3())}</div>
    ${p ? `<p class="you">Du fikk <b>${nr(p.gain)}</b> poeng og er på <b>${p.rank}. plass</b>${S.cnt > SMALL ? ` av ${S.cnt}` : ''}</p>` : ''}${best.length && best.length <= 3 ? `<p class="winner">${t.icon} Best i ${t.name}: <b>${best.map((q) => esc(q.name)).join(' og ')}</b></p>` : ''}<div class="prize"></div>
    <ol class="rest" start="4"></ol><p class="nextup"></p></main>${isHost ? '<footer class="bar"><button class="primary" data-h="next">Neste oppgave</button></footer>' : ''}`, 'p-podium');
  const up = () => { $('.stand').innerHTML = steps(top3()); $('.rest').innerHTML = others().map((q) => `<li class="${q.id === S.you ? 'me' : ''}"><em>${q.rank}</em>${face(q, pics)}<span>${esc(q.name)}</span><b>${nr(q.score)}</b><small>+${nr(q.gain)}</small></li>`).join(''); };
  const artUp = () => { const w = best[0]; if (t.vote && w && okPic(art[w.id])) $('.prize').innerHTML = `<img alt="Vinnertegningen" src="${art[w.id]}">`; };
  const iv = setInterval(() => { const n = $('.nextup'); if (n) n.textContent = S.auto ? `Neste oppgave om ${Math.ceil(left())}` : isHost ? '' : 'Venter på verten …'; }, 250);
  sfx.roll(); const f = setTimeout(() => { sfx.fanfare(); confetti(60); }, 1500);
  game = { stop() { clearInterval(iv); clearTimeout(f); } };
  up(); artUp(); let sig = JSON.stringify(S.players.map((q) => [q.id, q.score])); return { up() { const n = JSON.stringify(S.players.map((q) => [q.id, q.score])); if (n !== sig) { sig = n; up(); } }, pics: up, art: artUp };
}
function final() {
  const l = top3(), w = S.players.filter((p) => p.rank === 1 && p.score > 0), p = mine();
  set(`${hud(esc(S.name))}<main class="podium final"><p class="and">Vinneren av Julekampen er …</p><h1 class="champ">${w.map((q) => esc(q.name)).join(' og ') || 'Ingen!'}</h1><div class="stand">${steps(l)}</div>${p ? `<p class="you">Du kom på <b>${p.rank}. plass</b>${S.cnt > SMALL ? ` av ${S.cnt}` : ''} med <b>${nr(p.score)}</b> poeng</p>` : ''}<ol class="rest" start="4">${others().map((q) => `<li class="${q.id === S.you ? 'me' : ''}"><em>${q.rank}</em>${face(q, pics)}<span>${esc(q.name)}</span><b>${nr(q.score)}</b></li>`).join('')}</ol></main>
    <footer class="bar">${isHost ? '<button class="ghost" data-x="end">Avslutt</button><button class="primary" data-x="again">Ny runde, samme gjeng</button>' : '<button class="ghost" data-x="home">Til forsiden</button>'}</footer>`, 'p-podium p-final');
  sfx.roll(); const T = [setTimeout(() => sfx.roll(), 1300), setTimeout(() => { sfx.fanfare(); confetti(160); }, 4300), setTimeout(() => confetti(120), 7000)];
  game = { stop: () => T.forEach(clearTimeout) };
  app.onclick = async (e) => { const x = e.target.closest('[data-x]')?.dataset.x; if (x === 'again') match.again(); if (x === 'home') home(); if (x === 'end' && await ask('Avslutte?', 'Resultatlista forsvinner fra vertens skjerm.', 'Avslutt')) { store.del('host'); home(); } };
  return { pics() { $('.stand').innerHTML = steps(top3()); } };
}
function confetti(n) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const f = el(`<div class="fx" aria-hidden="true">${Array.from({ length: n }, () => `<i style="left:${Math.random() * 100}%;--d:${(Math.random() * 1.2).toFixed(2)}s;--s:${(2.4 + Math.random() * 2).toFixed(2)}s;--x:${Math.round(Math.random() * 160 - 80)}px;background:${['#ffd35c', '#e2404a', '#3fae74', '#fff8e9', '#6fb6d8'][Math.floor(Math.random() * 5)]}"></i>`).join('')}</div>`);
  document.body.append(f); setTimeout(() => f.remove(), 6000);
}

// ---------- oppstart ----------
const k = new URLSearchParams(location.search).get('k');
if (/^\d{4}$/.test(k || '')) { code = k; const was = store.get('me-' + code); if (was) { me = was; connect(); } else register(); } else home();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
