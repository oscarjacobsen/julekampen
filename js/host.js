// Kampmotoren. Kjører bare hos verten. Alle, også verten selv, er koblet til gjennom en «conn».
import { byId } from './games/index.js';
import { okPic, clamp } from './util.js';

export const INTRO = 9, VOTE = 30, PODIUM = 14;
const GRACE = 5;
export const SMALL = 24; // opp til så mange får alle se hele lista
const TOP = 10, SHOW = 8, MAX = 250;
const shuffle = (l) => { const o = [...l]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };

export class Match {
  // opts: { name, tasks:[id], own:[{q,a}], auto }
  constructor(opts, { save = () => {}, now = () => Date.now(), saved = null } = {}) {
    Object.assign(this, { opts, save, now });
    this.players = new Map(); // pid -> spiller
    this.conns = new Set();
    this.pics = {}; this.picV = {}; this.art = {}; this.show = new Map(); this.v = 0; this.onCount = 0;
    this.phase = 'lobby'; this.i = -1; this.seed = 0; this.until = 0; this.next = 1; this.res = {}; this.votes = {}; this.best = [];
    if (saved) {
      this.next = saved.next; this.i = saved.i; this.pics = saved.pics || {}; for (const id in this.pics) this.picV[id] = 1;
      for (const p of saved.players) this.players.set(p.pid, { ...p, seen: 0, conn: null });
      // et avbrutt spill begynner på nytt med samme oppgave
      if (saved.phase === 'lobby') this.phase = 'lobby';
      else if (['podium', 'final'].includes(saved.phase)) { this.phase = saved.phase; this.until = this.now() + PODIUM * 1000; } else { this.i--; this.start(); }
    }
    this.timer = setInterval(() => this.tick(), 250);
    this.beat = setInterval(() => { for (const c of this.conns) c.send({ t: 'hb', v: this.v }); }, 4000);
  }
  get task() { return this.opts.tasks[this.i]; }
  get last() { return this.i === this.opts.tasks.length - 1; }
  online(p) { return !!p.conn && this.now() - p.seen < 16000; }
  // Felles tilstand. Store kamper: hver gjest får bare toppen, vinnerne og seg selv (se trim).
  view() {
    const ps = [...this.players.values()];
    const all = ps.map((p) => ({ id: p.id, name: p.name, fig: p.fig, level: p.level, score: p.score, gain: p.gain, on: this.online(p), pv: this.picV[p.id] || 0 })).sort((a, b) => b.score - a.score);
    all.forEach((p, k) => { p.rank = k && all[k - 1].score === p.score ? all[k - 1].rank : k + 1; });
    const done = ps.filter((p) => p.id in this.res).map((p) => p.id), voted = Object.keys(this.votes);
    return {
      t: 'st', v: this.v, phase: this.phase, name: this.opts.name, i: this.i, n: this.opts.tasks.length, task: this.task, seed: this.seed, auto: this.opts.auto, last: this.last,
      left: Math.max(0, (this.until - this.now()) / 1000), players: all, cnt: all.length, on: all.filter((p) => p.on).length, done, nd: done.length, voted, nv: voted.length,
      live: this.phase === 'play' ? this.lives() : undefined,
      data: this.task === 'egne' && ['intro', 'play'].includes(this.phase) ? this.opts.own : undefined,
      best: this.phase === 'podium' ? this.best.slice(0, 4) : undefined,
    };
  }
  lives() { return Object.fromEntries([...this.players.values()].map((p) => [p.id, p.live || 0])); }
  trim(v, c) {
    const me = c.player?.id;
    if (!me || c.kind === 'local' || v.cnt <= SMALL) return v;
    let l = v.players;
    if (v.phase === 'lobby') l = v.byJoin ||= [...l].sort((a, b) => +a.id.slice(1) - +b.id.slice(1)); // de første, så lista ligger i ro mens folk strømmer til
    else if (v.phase === 'play') l = v.byLive ||= [...l].sort((a, b) => v.live[b.id] - v.live[a.id]);
    const keep = new Set([...l.slice(0, TOP).map((p) => p.id), ...v.players.slice(0, 3).map((p) => p.id), ...(v.best || []), me]), has = (id) => keep.has(id);
    const { byJoin, byLive, ...o } = v;
    return { ...o, players: v.players.filter((p) => has(p.id)), done: v.done.filter(has), voted: v.voted.filter(has), live: v.live && Object.fromEntries([...keep].map((id) => [id, v.live[id] || 0])) };
  }
  push(only) {
    if (!only) this.v++;
    const v = this.view();
    for (const c of only ? [only] : this.conns) { const { byJoin, byLive, ...o } = this.trim(v, c); c.send({ ...o, you: c.player?.id || null }); }
  }
  soon() { if (!this.q) this.q = setTimeout(() => { this.q = null; this.push(); }, this.players.size <= SMALL ? 120 : 300 + this.players.size * 8); }
  // Tegninger: i små kamper ser alle alt, i store får hver spiller åtte å velge mellom
  share() {
    const ids = shuffle(Object.keys(this.art)), all = ids.length <= SHOW + 5; this.show.clear();
    [...this.players.values()].forEach((p) => { const at = ids.indexOf(p.id), k = at < 0 ? Math.floor(Math.random() * ids.length) : at + 1; this.show.set(p.id, all ? ids : Array.from({ length: SHOW }, (_, j) => ids[(k + j) % ids.length])); });
    [...this.conns].forEach((c, k) => (this.players.size <= SMALL ? this.sendArt(c) : setTimeout(() => this.sendArt(c), k * 30)));
  }
  sendArt(c) {
    let ids = null;
    if (this.phase === 'vote') ids = c.player ? this.show.get(c.player.id) || [] : Object.keys(this.art).slice(0, 24);
    if (this.phase === 'podium') ids = this.best.slice(0, 1).filter((id) => this.art[id]);
    if (ids?.length) c.send({ t: 'art', i: this.i, art: Object.fromEntries(ids.map((id) => [id, this.art[id]])) });
  }
  later() { if (!this.pq) this.pq = setTimeout(() => this.persist(), 1500); }
  persist() {
    clearTimeout(this.pq); this.pq = null;
    this.save({ opts: this.opts, next: this.next, i: this.i, phase: this.phase, pics: this.pics, at: Date.now(), players: [...this.players.values()].map(({ conn, seen, live, ...p }) => p) });
  }
  // ---------- tilkoblinger ----------
  connect(c) {
    c.onmsg = (m) => { try { this.msg(c, m); } catch (e) { console.warn(e); } };
    c.onclose = () => { this.conns.delete(c); if (c.player?.conn === c) { c.player.conn = null; this.soon(); } };
  }
  msg(c, m) {
    if (!m || typeof m !== 'object') return;
    const p = c.player;
    if (p) p.seen = this.now();
    if (m.t === 'watch') { this.conns.add(c); this.push(c); this.sendArt(c); return; }
    if (m.t === 'join') {
      const pid = String(m.pid || '').slice(0, 40); if (!pid) return;
      let q = this.players.get(pid);
      if (!q) {
        if (this.phase === 'final' || this.players.size >= MAX) { c.send({ t: 'no', why: this.phase === 'final' ? 'Kampen er ferdig.' : 'Kampen er full.' }); return; }
        q = { pid, id: 'p' + this.next++, score: 0, gain: 0 }; this.players.set(pid, q);
      }
      if (q.conn && q.conn !== c) { const old = q.conn; old.player = null; this.conns.delete(old); old.send({ t: 'replaced' }); }
      q.name = String(m.name || 'Nisse').trim().slice(0, 16) || 'Nisse'; q.fig = String(m.fig || '🎅').slice(0, 8);
      q.level = clamp(m.level | 0, 0, 2); q.conn = c; q.seen = this.now(); c.player = q; this.conns.add(c);
      const pic = okPic(m.pic) ? m.pic : null;
      if (pic !== (this.pics[q.id] || null)) { if (pic) { this.pics[q.id] = pic; this.picV[q.id] = (this.picV[q.id] || 0) + 1; } else { delete this.pics[q.id]; this.picV[q.id] = 0; } }
      this.push(c); this.sendArt(c); this.later(); this.soon(); return;
    }
    if (m.t === 'ping') return;
    if (m.t === 'sync') { this.push(c); return; }
    if (m.t === 'need' && Array.isArray(m.ids)) { const ids = m.ids.slice(0, 12).filter((id) => this.pics[id]); if (ids.length) c.send({ t: 'pics', pics: Object.fromEntries(ids.map((id) => [id, this.pics[id]])), pv: Object.fromEntries(ids.map((id) => [id, this.picV[id]])) }); return; }
    if (!p || m.i !== this.i) return;
    if (this.phase === 'play' && m.t === 'live') {
      p.live = clamp(+m.score || 0, 0, 1000);
      if (!this.lq) this.lq = setTimeout(() => {
        this.lq = null; if (this.phase !== 'play') return;
        const live = this.lives(), big = this.players.size > SMALL, top = big && Object.fromEntries(Object.entries(live).sort((a, b) => b[1] - a[1]).slice(0, TOP));
        // de som fortsatt spiller, viser ikke løpet og trenger det ikke
        for (const o of this.conns) if (!o.player || o.player.id in this.res) o.send({ t: 'live', i: this.i, live: big && o.player && o.kind !== 'local' ? { ...top, [o.player.id]: live[o.player.id] } : live });
      }, this.players.size > SMALL ? 2000 : 1000);
    }
    if (this.phase === 'play' && m.seed === this.seed && m.t === 'res' && !(p.id in this.res)) {
      this.res[p.id] = p.live = Math.round(clamp(+m.score || 0, 0, 1000));
      if (okPic(m.pic)) this.art[p.id] = m.pic;
      c.send({ t: 'ack', i: this.i, seed: this.seed }); this.soon();
    }
    if (this.phase === 'vote' && m.t === 'vote' && m.to !== p.id && this.show.get(p.id)?.includes(m.to)) { this.votes[p.id] = m.to; this.soon(); }
  }
  kick(id) {
    for (const [pid, p] of this.players) if (p.id === id) { p.conn?.send({ t: 'kicked' }); if (p.conn) { this.conns.delete(p.conn); p.conn.player = null; } this.players.delete(pid); delete this.pics[id]; }
    this.persist(); this.push();
  }
  // ---------- gang i kampen ----------
  go(phase, secs) { this.phase = phase; this.until = this.now() + secs * 1000; this.persist(); this.push(); }
  start() {
    this.i++; this.res = {}; this.votes = {}; this.art = {}; this.show.clear(); this.best = []; this.seed = (Math.random() * 2 ** 31) | 0;
    for (const p of this.players.values()) { p.live = 0; }
    this.go('intro', INTRO);
  }
  finishTask() {
    const t = byId(this.task);
    if (t.vote && this.phase === 'play' && Object.keys(this.art).length > 1) {
      this.go('vote', VOTE); this.share(); return;
    }
    if (t.vote) {
      const n = {}; Object.values(this.votes).forEach((v) => { n[v] = (n[v] || 0) + 1; });
      // andelen av stemmene blant dem som faktisk fikk se tegningen
      const seen = {}; for (const [who, ids] of this.show) if (this.votes[who]) for (const id of ids) if (id !== who) seen[id] = (seen[id] || 0) + 1;
      const share = (id) => (n[id] || 0) / Math.max(3, seen[id] || 0), max = Math.max(...Object.keys(this.art).map(share)) || 1;
      for (const id of Object.keys(this.art)) this.res[id] = 300 + Math.round((700 * share(id)) / max);
    }
    let best = 0; const f = this.last ? 2 : 1;
    for (const p of this.players.values()) { p.gain = (this.res[p.id] || 0) * f; p.score += p.gain; best = Math.max(best, p.gain); }
    this.best = best ? [...this.players.values()].filter((p) => p.gain === best).map((p) => p.id) : [];
    if (this.last) this.go('final', 0); else { this.go('podium', PODIUM); if (t.vote) for (const c of this.conns) this.sendArt(c); }
  }
  // Vertens knapp: gå videre fra der vi er
  advance() {
    if (this.phase === 'lobby') { if (this.players.size) this.start(); } else if (this.phase === 'intro') this.play();
    else if (this.phase === 'play') { if (this.now() < this.until) { this.until = this.now(); this.push(); } } // alle leverer det de har
    else if (this.phase === 'vote') this.finishTask();
    else if (this.phase === 'podium') this.start();
  }
  play() { this.go('play', byId(this.task).secs); }
  tick() {
    const on = [...this.players.values()].filter((p) => this.online(p)).length;
    if (on !== this.onCount) { this.onCount = on; this.soon(); }
    const over = this.now() - this.until;
    if (this.phase === 'intro' && over >= 0) this.play();
    else if (this.phase === 'play') {
      const on = [...this.players.values()].filter((p) => this.online(p));
      if (over > GRACE * 1000 || (on.length && on.every((p) => p.id in this.res))) this.finishTask();
    } else if (this.phase === 'vote') {
      const on = [...this.players.values()].filter((p) => this.online(p) && Object.keys(this.art).some((a) => a !== p.id));
      if (over >= 0 || (on.length && on.every((p) => p.id in this.votes))) this.finishTask();
    } else if (this.phase === 'podium' && this.opts.auto && over >= 0) this.start();
  }
  again() { this.i = -1; this.res = {}; this.art = {}; for (const p of this.players.values()) { p.score = 0; p.gain = 0; } this.go('lobby', 0); }
  setAuto(v) { this.opts.auto = v; if (this.phase === 'podium') this.until = this.now() + 5000; this.push(); }
  close() { clearInterval(this.timer); clearInterval(this.beat); clearTimeout(this.q); clearTimeout(this.pq); clearTimeout(this.lq); for (const c of this.conns) c.send({ t: 'closed' }); }
}
// To ender av en ledning i samme fane: verten er selv en vanlig deltaker
export function loop() {
  const a = { kind: 'local', open: true }, b = { kind: 'local', open: true };
  a.send = (o) => queueMicrotask(() => b.onmsg?.(structuredClone(o))); b.send = (o) => queueMicrotask(() => a.onmsg?.(structuredClone(o)));
  a.close = b.close = () => {};
  return [a, b];
}
