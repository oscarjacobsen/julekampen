import { store } from './util.js';
let ac = null;
let on = store.get('sound', true);
export const soundOn = () => on;
export function toggleSound() { on = !on; store.set('sound', on); if (!on) { stopTune(); window.speechSynthesis?.cancel(); } return on; }
export function unlock() {
  try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); } catch (e) { /* */ }
}
function note(f, t, d, type = 'triangle', v = 0.18, bus = null) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g); g.connect(bus || ac.destination); o.start(t); o.stop(t + d + 0.05);
}
const seq = (l, type, v) => { if (!on || !ac) return; let t = ac.currentTime + 0.01; for (const [f, d] of l) { if (f) note(f, t, d * 1.5, type, v); t += d; } };
export const sfx = {
  tap: () => seq([[520, 0.05]], 'triangle', 0.1),
  good: () => seq([[784, 0.07], [1175, 0.12]], 'triangle', 0.15),
  bad: () => seq([[210, 0.1], [150, 0.16]], 'sawtooth', 0.07),
  tick: () => seq([[880, 0.05]], 'square', 0.04),
  go: () => seq([[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.3]], 'triangle', 0.18),
  join: () => seq([[659, 0.08], [988, 0.18]], 'sine', 0.16),
  roll: () => seq(Array.from({ length: 22 }, (_, i) => [i % 2 ? 150 : 165, 0.05]), 'triangle', 0.13),
  fanfare: () => seq([[523, 0.14], [523, 0.09], [523, 0.09], [659, 0.2], [523, 0.14], [659, 0.14], [784, 0.5]], 'triangle', 0.2),
  tone: (i, d = 0.35) => seq([[[392, 494, 587, 784][i], d]], 'triangle', 0.2),
  whoosh: () => seq([[300, 0.03], [420, 0.03], [560, 0.04]], 'sine', 0.07),
};
// Melodi: [halvtoner fra C4, lengde i slag]
let bus = null;
export function playTune(notes, beat = 0.34) {
  unlock(); stopTune();
  if (!on || !ac) return;
  bus = ac.createGain(); bus.connect(ac.destination);
  let t = ac.currentTime + 0.08;
  for (const [n, d] of notes) {
    if (n != null) { const f = 261.63 * 2 ** (n / 12); note(f, t, d * beat * 1.6, 'triangle', 0.24, bus); note(f * 2, t, d * beat * 1.1, 'sine', 0.09, bus); }
    t += d * beat;
  }
}
export function stopTune() { try { bus?.disconnect(); } catch (e) { /* */ } bus = null; }
// Opplesing for dem som ikke kan lese
export function say(text) {
  const s = window.speechSynthesis;
  if (!on || !s) return;
  try {
    s.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'nb-NO'; u.rate = 0.95;
    const v = s.getVoices().find((x) => /^(nb|no|nn)/i.test(x.lang));
    if (v) u.voice = v;
    s.speak(u);
  } catch (e) { /* */ }
}
