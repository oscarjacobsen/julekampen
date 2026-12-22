// Kampmotoren. Kjører bare hos verten. Alle, også verten selv, er koblet til gjennom en «conn».
import { byId } from './games/index.js';
import { okPic, clamp } from './util.js';

export const INTRO = 9, VOTE = 30, PODIUM = 14;
const GRACE = 5;

export class Match {
  // opts: { name, tasks:[id], own:[{q,a}], auto }
  constructor(opts, { save = () => {}, now = () => Date.now(), saved = null } = {}) {
    Object.assign(this, { opts, save, now });
    this.players = new Map(); // pid -> spiller
    this.conns = new Set();
    this.pics = {}; this.art = {};
    this.phase = 'lobby'; this.i = -1; this.seed = 0; this.until = 0; this.next = 1; this.res = {}; this.votes = {};
    if (saved) {
      this.next = saved.next; this.i = saved.i; this.pics = saved.pics || {};
      for (const p of saved.players) this.players.set(p.pid, { ...p, seen: 0, conn: null });
      // et avbrutt spill begynner på nytt med samme oppgave
      if (saved.phase === 'lobby') this.phase = 'lobby';
      else if (['podium', 'final'].includes(saved.phase)) { this.phase = saved.phase; this.until = this.now() + PODIUM * 1000; } else { this.i--; this.start(); }
    }
    this.timer = setInterval(() => this.tick(), 250);
    this.beat = setInterval(() => this.push(), 3000);
  }
  get task() { return this.opts.tasks[this.i]; }
  get last() { return this.i === this.opts.tasks.length - 1; }
  online(p) { return !!p.conn && this.now() - p.seen < 12000; }
  view() {
    const ps = [...this.players.values()];
    const all = ps.map((p) => ({ id: p.id, name: p.name, fig: p.fig, level: p.level, score: p.score, gain: p.gain, on: this.online(p) })).sort((a, b) => b.score - a.score);
    all.forEach((p, k) => { p.rank = k && all[k - 1].score === p.score ? all[k - 1].rank : k + 1; });
    return {
      t: 'st', phase: this.phase, name: this.opts.name, i: this.i, n: this.opts.tasks.length, task: this.task, seed: this.seed, auto: this.opts.auto, last: this.last,
      left: Math.max(0, (this.until - this.now()) / 1000), players: all, done: ps.filter((p) => p.id in this.res).map((p) => p.id), voted: Object.keys(this.votes),
      live: this.phase === 'play' ? Object.fromEntries(ps.map((p) => [p.id, p.live || 0])) : undefined,
      data: this.task === 'egne' && ['intro', 'play'].includes(this.phase) ? this.opts.own : undefined,
      art: ['vote', 'podium'].includes(this.phase) ? Object.keys(this.art) : undefined,
      best: this.phase === 'podium' ? this.best : undefined,
    };
  }
  push() {
    const v = this.view();
    for (const c of this.conns) c.send({ ...v, you: c.player?.id || null });
  }
  soon() { if (!this.q) this.q = setTimeout(() => { this.q = null; this.push(); }, 120); }
  sendPics(c) { c.send({ t: 'pics', pics: this.pics }); if (this.phase === 'vote' || this.phase === 'podium') c.send({ t: 'art', art: this.art }); }
  persist() {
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
    if (m.t === 'watch') { this.conns.add(c); this.sendPics(c); this.soon(); return; }
    if (m.t === 'join') {
      const pid = String(m.pid || '').slice(0, 40); if (!pid) return;
      let q = this.players.get(pid);
      if (!q) {
        if (this.phase === 'final' || this.players.size >= 40) { c.send({ t: 'no', why: this.phase === 'final' ? 'Kampen er ferdig.' : 'Kampen er full.' }); return; }
        q = { pid, id: 'p' + this.next++, score: 0, gain: 0 }; this.players.set(pid, q);
      }
      if (q.conn && q.conn !== c) { const old = q.conn; old.player = null; this.conns.delete(old); old.send({ t: 'replaced' }); }
      q.name = String(m.name || 'Nisse').trim().slice(0, 16) || 'Nisse'; q.fig = String(m.fig || '🎅').slice(0, 8);
      q.level = clamp(m.level | 0, 0, 2); q.conn = c; q.seen = this.now(); c.player = q; this.conns.add(c);
      if (okPic(m.pic)) this.pics[q.id] = m.pic; else delete this.pics[q.id];
      for (const o of this.conns) if (o !== c) o.send({ t: 'pics', pics: { [q.id]: this.pics[q.id] || null } });
      this.sendPics(c); this.persist(); this.soon(); return;
    }
    if (m.t === 'ping') return;
    if (!p || m.i !== this.i) return;
    if (this.phase === 'play' && m.t === 'live') { p.live = clamp(+m.score || 0, 0, 1000); if (!this.lq) this.lq = setTimeout(() => { this.lq = null; if (this.phase === 'play') { const live = Object.fromEntries([...this.players.values()].map((x) => [x.id, x.live || 0])); for (const o of this.conns) o.send({ t: 'live', i: this.i, live }); } }, 1000); }
    if (this.phase === 'play' && m.seed === this.seed && m.t === 'res' && !(p.id in this.res)) {
      this.res[p.id] = p.live = Math.round(clamp(+m.score || 0, 0, 1000));
      if (okPic(m.pic)) this.art[p.id] = m.pic;
      this.soon();
    }
    if (this.phase === 'vote' && m.t === 'vote' && m.to !== p.id && this.art[m.to]) { this.votes[p.id] = m.to; this.soon(); }
  }
  kick(id) {
    for (const [pid, p] of this.players) if (p.id === id) { p.conn?.send({ t: 'kicked' }); if (p.conn) this.conns.delete(p.conn); this.players.delete(pid); delete this.pics[id]; }
    this.persist(); this.push();
  }
  // ---------- gang i kampen ----------
  go(phase, secs) { this.phase = phase; this.until = this.now() + secs * 1000; this.persist(); this.push(); }
  start() {
    this.i++; this.res = {}; this.votes = {}; this.art = {}; this.best = null; this.seed = (Math.random() * 2 ** 31) | 0;
    for (const p of this.players.values()) { p.live = 0; }
    this.go('intro', INTRO);
  }
  finishTask() {
    const t = byId(this.task);
    if (t.vote && this.phase === 'play' && Object.keys(this.art).length > 1) {
      for (const c of this.conns) c.send({ t: 'art', art: this.art });
      this.go('vote', VOTE); return;
    }
    if (t.vote) {
      const n = {}; Object.values(this.votes).forEach((v) => { n[v] = (n[v] || 0) + 1; });
      const max = Math.max(1, ...Object.values(n));
      for (const id of Object.keys(this.art)) this.res[id] = 300 + Math.round((700 * (n[id] || 0)) / max);
    }
    let best = 0; const f = this.last ? 2 : 1;
    for (const p of this.players.values()) { p.gain = (this.res[p.id] || 0) * f; p.score += p.gain; best = Math.max(best, p.gain); }
    this.best = best ? [...this.players.values()].filter((p) => p.gain === best).map((p) => p.id) : [];
    if (this.last) this.go('final', 0); else this.go('podium', PODIUM);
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
  close() { clearInterval(this.timer); clearInterval(this.beat); for (const c of this.conns) c.send({ t: 'closed' }); }
}
// To ender av en ledning i samme fane: verten er selv en vanlig deltaker
export function loop() {
  const a = { kind: 'local', open: true }, b = { kind: 'local', open: true };
  a.send = (o) => queueMicrotask(() => b.onmsg?.(structuredClone(o))); b.send = (o) => queueMicrotask(() => a.onmsg?.(structuredClone(o)));
  a.close = b.close = () => {};
  return [a, b];
}
