// Tester kampmotoren uten nettleser: node tests/match.mjs
import assert from 'node:assert';
import { Match, loop } from '../js/host.js';
import { TASKS } from '../js/games/index.js';
import { QUIZ, TRUTH, REBUS } from '../js/content.js';

assert.equal(TASKS.length, 20); assert.equal(new Set(TASKS.map((t) => t.id)).size, 20);
for (const l of QUIZ) { assert(l.length >= 6); l.forEach((q) => assert.equal(new Set(q).size, 5, q[0])); }
for (const l of TRUTH) assert(l.length >= 8);
REBUS.forEach((q) => assert.equal(new Set(q).size, 5, q[0]));

let t = 1e6, saved; const flush = () => new Promise((r) => setTimeout(r, 5));
const m = new Match({ name: 'Test', tasks: ['smekk', 'tegn', 'lop'], own: [], auto: true }, { now: () => t, save: (s) => { saved = JSON.parse(JSON.stringify(s)); } });
clearInterval(m.timer); clearInterval(m.beat);
const join = (name) => { const [a, b] = loop(); const c = { b, log: [] }; m.connect(a); b.onmsg = (x) => { if (x.t === 'st') c.st = x; else c.log.push(x); }; b.send({ t: 'join', pid: 'pid-' + name, name, fig: '🎅', level: 2 }); return c; };
const A = join('A'), B = join('B'), C = join('C'); await flush();
assert.equal(m.players.size, 3);
const all = [A, B, C], alive = () => all.forEach((x) => x.b.send({ t: 'ping' }));
const go = async (s) => { t += s * 1000; alive(); await flush(); m.tick(); await flush(); };
const res = async (scores, pic) => { all.forEach((c, k) => c.b.send({ t: 'res', i: m.i, seed: m.seed, score: scores[k], pic })); await flush(); m.tick(); await flush(); };

m.advance(); await flush(); assert.equal(A.st.phase, 'intro');
await go(10); assert.equal(A.st.phase, 'play');
A.b.send({ t: 'res', i: 0, seed: m.seed + 1, score: 900 }); await flush(); assert.equal(A.st.done.length, 0, 'gammelt svar skal ikke telle');
await res([500, 99999, 100]); assert.equal(A.st.phase, 'podium');
assert.deepEqual(A.st.players.map((p) => [p.name, p.score, p.rank]), [['B', 1000, 1], ['A', 500, 2], ['C', 100, 3]]);
await go(15); await go(10); assert.equal(A.st.task, 'tegn'); assert.equal(A.st.phase, 'play');
await res([300, 300, 300], 'data:image/jpeg;base64,AAAA'); assert.equal(A.st.phase, 'vote');
A.b.send({ t: 'vote', i: 1, to: A.st.you }); await flush(); assert.equal(Object.keys(m.votes).length, 0, 'ikke stemme på seg selv');
A.b.send({ t: 'vote', i: 1, to: 'p3' }); B.b.send({ t: 'vote', i: 1, to: 'p3' }); C.b.send({ t: 'vote', i: 1, to: 'p1' }); await flush(); m.tick(); await flush();
assert.equal(A.st.phase, 'podium'); assert.deepEqual(A.st.players.map((p) => [p.name, p.gain]), [['B', 300], ['A', 650], ['C', 1000]]);
await go(15); await go(10); assert.equal(A.st.phase, 'play');
// verten faller ut midt i siste oppgave: poengene beholdes og oppgaven starter på nytt
const m2 = new Match(saved.opts, { saved, now: () => t }); clearInterval(m2.timer); clearInterval(m2.beat);
assert.equal(m2.phase, 'intro'); assert.equal(m2.task, 'lop'); assert.deepEqual([...m2.players.values()].map((p) => p.score), [1150, 1300, 1100]);
// to svarer, én er borte: kampen går videre etter fristen, og siste oppgave teller dobbelt
A.b.send({ t: 'res', i: 2, seed: m.seed, score: 1000 }); B.b.send({ t: 'res', i: 2, seed: m.seed, score: 10 }); await flush();
await go(20 + 6); assert.equal(A.st.phase, 'final'); assert.equal(A.st.players[0].name, 'A'); assert.equal(A.st.players[0].score, 3150);
console.log('Kampmotoren er i orden.');

// stor kamp: 150 spillere, hver gjest får kort liste, åtte tegninger og riktig plassering
{
  const g = new Match({ name: 'Stor', tasks: ['tegn', 'lop'], own: [], auto: true }, { now: () => t }); clearInterval(g.timer); clearInterval(g.beat);
  const l = Array.from({ length: 150 }, (_, k) => { const [a, b] = loop(); a.kind = 'relay'; const c = { b }; g.connect(a); b.onmsg = (x) => { c[x.t] = x; }; b.send({ t: 'join', pid: 'q' + k, name: 'N' + k, fig: '🎅', level: 2 }); return c; });
  await flush(); g.advance(); g.play(); await flush();
  assert.equal(l[80].st.cnt, 150); assert(l[80].st.players.length <= 15); assert(JSON.stringify(l[80].st).length < 4000);
  l.forEach((c) => c.b.send({ t: 'res', i: 0, seed: g.seed, score: 300, pic: 'data:image/jpeg;base64,AAAA' })); await flush(); g.tick(); await new Promise((r) => setTimeout(r, 5000));
  assert.equal(g.phase, 'vote'); const seen = {};
  l.forEach((c) => { const ids = Object.keys(c.art.art); assert.equal(ids.length, 8); assert(!ids.includes(c.st.you)); ids.forEach((id) => { seen[id] = (seen[id] || 0) + 1; }); });
  assert(Object.values(seen).every((n) => n === 8), 'alle tegninger vises like ofte');
  l.forEach((c) => c.b.send({ t: 'vote', i: 0, to: Object.keys(c.art.art)[0] })); await flush(); g.tick(); await flush();
  assert.equal(g.phase, 'podium'); assert(l[149].st.players.some((p) => p.id === l[149].st.you)); g.close();
  console.log('Stor kamp er i orden.');
}
