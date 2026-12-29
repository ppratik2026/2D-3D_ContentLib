import { bigLines } from '../remotion/engine/drama.js';
import { lufs, toLoudness } from './loudness.mjs';
import fs from 'fs';
import path from 'path';
// Step 4: background music (by category mood), ambience (by location), sound effects and dialogue,
// all generated/mixed in code into one track. Free: no samples needed. Music ducks under dialogue.
import { readWav, writeWav } from './wav.mjs';
import { dramaLines, laughTimes } from '../remotion/engine/acting.js';
import { roomSwitches, roomStateAt, ROOM_ACTS, pressAt, folkFromCrowd, thunderTimes } from '../remotion/engine/chalkroom.js';
import { spanOf, DT_SNAP } from '../remotion/engine/pose.js';
import { transIn } from '../remotion/engine/camfx.js';

const SR = 32000;
let seed = 12345; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const noise = () => rnd() * 2 - 1;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

function add(buf, sig, at, gain = 1) { const i0 = Math.floor(at * SR); for (let i = 0; i < sig.length; i++) { const j = i0 + i; if (j >= 0 && j < buf.length) buf[j] += sig[i] * gain; } }
function lowpass(x, a) { let s = 0; for (let i = 0; i < x.length; i++) { s += a * (x[i] - s); x[i] = s; } return x; }
function tone(freq, dur, { type = 'sine', attack = 0.005, decay = 3, harm = 0.3, detune = 0 } = {}) {
  const n = Math.floor(dur * SR), o = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / SR; const env = Math.min(1, t / attack) * Math.exp(-t * decay);
    let v;
    if (type === 'sine') v = Math.sin(2 * Math.PI * freq * t) + harm * Math.sin(4 * Math.PI * freq * t) * Math.exp(-t * 6);
    else if (type === 'saw') { const a = (freq * t) % 1, b = (freq * (1 + detune) * t) % 1; v = (a * 2 - 1 + b * 2 - 1) * 0.5; }
    else if (type === 'bell') v = Math.sin(2 * Math.PI * freq * t) + 0.5 * Math.sin(2 * Math.PI * freq * 2.76 * t) * Math.exp(-t * 4) + 0.25 * Math.sin(2 * Math.PI * freq * 5.4 * t) * Math.exp(-t * 8);
    else if (type === 'pluck') v = Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 9) + 0.4 * Math.sin(2 * Math.PI * freq * 2 * t) * Math.exp(-t * 14);
    o[i] = v * env; }
  return o;
}
function pad(freqs, dur, attack = 0.8) { const n = Math.floor(dur * SR), o = new Float32Array(n);
  for (const f of freqs) { const s = tone(f, dur, { type: 'saw', attack: 0.01, decay: 0, detune: 0.004 }); for (let i = 0; i < n; i++) o[i] += s[i] * 0.25; }
  lowpass(o, 0.04); for (let i = 0; i < n; i++) { const t = i / SR; o[i] *= Math.min(1, t / attack) * Math.min(1, (dur - t) / 0.6); } return o; }
function drum(kind) { const n = Math.floor((kind === 'kick' ? 0.35 : 0.12) * SR), o = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / SR; o[i] = kind === 'kick' ? Math.sin(2 * Math.PI * (50 + 90 * Math.exp(-t * 30)) * t) * Math.exp(-t * 9) : kind === 'snare' ? noise() * Math.exp(-t * 22) * 0.7 : noise() * Math.exp(-t * 60) * 0.35; }
  if (kind === 'hat') { let p = 0; for (let i = 0; i < n; i++) { const v = o[i]; o[i] = v - p; p = v; } } return o; }

const PROG = {
  major: [[0, 4, 7], [9, 0, 4], [5, 9, 0], [7, 11, 2]], minor: [[0, 3, 7], [8, 0, 3], [3, 7, 10], [10, 2, 5]],
  happy: [[0, 4, 7], [5, 9, 0], [7, 11, 2], [0, 4, 7]], tense: [[0, 3, 7], [0, 3, 7], [8, 0, 3], [7, 11, 2]], lift: [[0, 4, 7], [7, 11, 2], [9, 0, 4], [5, 9, 0]],
};
const MOODS = {
  romance:      { bpm: 72, key: 62, prog: 'major', inst: ['epiano', 'pad'], drums: false, gain: 0.5 },
  drama:        { bpm: 64, key: 57, prog: 'minor', inst: ['pad', 'piano'], drums: false, gain: 0.5 },
  comedy:       { bpm: 116, key: 65, prog: 'happy', inst: ['pluck', 'bass'], drums: 'light', gain: 0.45 },
  crime:        { bpm: 92, key: 52, prog: 'tense', inst: ['pulse', 'pad'], drums: 'tick', gain: 0.45 },
  thriller:     { bpm: 120, key: 50, prog: 'tense', inst: ['pulse16', 'pad'], drums: 'hits', gain: 0.45 },
  horror:       { bpm: 0, key: 45, prog: 'minor', inst: ['drone'], drums: false, gain: 0.55 },
  kids:         { bpm: 108, key: 67, prog: 'happy', inst: ['bell', 'bass'], drums: 'light', gain: 0.45 },
  motivational: { bpm: 96, key: 60, prog: 'lift', inst: ['arp', 'pad', 'bass'], drums: 'build', gain: 0.45 },
};

export function makeMusic(mood, dur) {
  const M = MOODS[mood] || MOODS.drama; const out = new Float32Array(Math.ceil(dur * SR)); seed = 777;
  if (M.bpm === 0) { // horror: drone + random bells + heartbeat
    for (let i = 0; i < out.length; i++) { const t = i / SR; out[i] = 0.25 * Math.sin(2 * Math.PI * 55 * t) + 0.2 * Math.sin(2 * Math.PI * 55.7 * t) + 0.12 * Math.sin(2 * Math.PI * 82.4 * t + Math.sin(t * 0.3) * 2); out[i] *= 0.6 + 0.4 * Math.sin(t * 0.21); }
    const wind = new Float32Array(out.length); for (let i = 0; i < wind.length; i++) wind[i] = noise(); lowpass(wind, 0.01); for (let i = 0; i < out.length; i++) out[i] += wind[i] * 1.5 * (0.5 + 0.5 * Math.sin(i / SR * 0.13));
    for (let t = 4; t < dur; t += 5 + rnd() * 7) add(out, tone(mtof(M.key + 24 + [0, 1, 6, 11][Math.floor(rnd() * 4)]), 4, { type: 'bell', decay: 0.9 }), t, 0.12);
    for (let t = 10; t < dur; t += 20 + rnd() * 15) for (let k = 0; k < 6; k++) { add(out, drum('kick'), t + k * 0.85, 0.35); add(out, drum('kick'), t + k * 0.85 + 0.22, 0.25); }
    return scale(out, M.gain);
  }
  const beat = 60 / M.bpm, bar = beat * 4, prog = PROG[M.prog];
  for (let b = 0, t = 0; t < dur; b++, t += bar) {
    const ch = prog[b % 4].map((x) => M.key + x); const build = Math.min(1, t / Math.max(20, dur * 0.6));
    for (const inst of M.inst) {
      if (inst === 'pad') add(out, pad(ch.map((m) => mtof(m - 12)), bar + 0.3), t, 0.35);
      if (inst === 'epiano') for (const h of [0, 2.5]) for (const m of ch) add(out, tone(mtof(m), beat * 3, { decay: 1.4 }), t + h * beat, 0.09);
      if (inst === 'piano') for (let k = 0; k < 4; k++) add(out, tone(mtof(ch[k % 3] + (k === 3 ? 12 : 0)), beat * 2, { decay: 2.2 }), t + k * beat, 0.08);
      if (inst === 'pluck') for (let k = 0; k < 8; k++) if (k % 3 !== 2) add(out, tone(mtof(ch[k % 3] + 12), 0.4, { type: 'pluck' }), t + k * beat / 2, 0.09);
      if (inst === 'bell') for (let k = 0; k < 8; k++) add(out, tone(mtof(ch[(k * 2) % 3] + 24), 0.8, { type: 'bell', decay: 4 }), t + k * beat / 2, 0.05);
      if (inst === 'bass') for (let k = 0; k < 4; k++) add(out, tone(mtof(ch[0] - 24 + (k % 2 ? 7 : 0)), beat * 0.9, { decay: 3, harm: 0.5 }), t + k * beat, 0.22);
      if (inst === 'pulse' || inst === 'pulse16') { const div = inst === 'pulse' ? 2 : 4; for (let k = 0; k < 4 * div; k++) add(out, tone(mtof(ch[0] - 24), beat / div, { type: 'pluck' }), t + k * beat / div, 0.2); }
      if (inst === 'arp') for (let k = 0; k < 8; k++) add(out, tone(mtof(ch[k % 3] + 12 * (k > 3 ? 1 : 0)), 0.5, { type: 'pluck' }), t + k * beat / 2, 0.07 + 0.05 * build);
      if (inst === 'drone') add(out, pad([mtof(ch[0] - 24)], bar + 0.3), t, 0.4);
    }
    if (M.drums === 'light') for (let k = 0; k < 4; k++) { add(out, drum(k % 2 ? 'snare' : 'kick'), t + k * beat, 0.18); add(out, drum('hat'), t + k * beat + beat / 2, 0.12); }
    if (M.drums === 'tick') for (let k = 0; k < 8; k++) add(out, drum('hat'), t + k * beat / 2, 0.1);
    if (M.drums === 'hits' && b % 2 === 0) { add(out, drum('kick'), t, 0.4); add(out, drum('kick'), t + beat * 2.5, 0.3); }
    if (M.drums === 'build' && build > 0.3) for (let k = 0; k < 4; k++) { add(out, drum('kick'), t + k * beat, 0.25 * build); if (k % 2) add(out, drum('snare'), t + k * beat, 0.15 * build); }
  }
  return scale(lowpass(out, 0.5), M.gain);
}
function scale(x, g) { let m = 1e-6; for (const v of x) m = Math.max(m, Math.abs(v)); for (let i = 0; i < x.length; i++) x[i] = (x[i] / m) * g; return x; }

// ambience per location (loops of filtered noise + details)
function ambience(loc, tod, dur) {
  const n = Math.ceil(dur * SR), o = new Float32Array(n);
  if (loc === 'haveli') return stageAmbience('haunted', tod === 'night', dur); /* v1.79 */
  const w = new Float32Array(n); for (let i = 0; i < n; i++) w[i] = noise();
  if (loc === 'street') { lowpass(w, 0.02); for (let i = 0; i < n; i++) o[i] = w[i] * 3; for (let t = 1 + rnd() * 3; t < dur; t += 5 + rnd() * 6) { const car = new Float32Array(Math.floor(3 * SR)); for (let i = 0; i < car.length; i++) car[i] = noise() * Math.sin(Math.PI * i / car.length); lowpass(car, 0.05); add(o, car, t, 2.2); } }
  else if (loc === 'cafe' || loc === 'office' || loc === 'classroom' || loc === 'police') { const a = lowpass(Float32Array.from(w), 0.09), b = lowpass(Float32Array.from(w), 0.012); for (let i = 0; i < n; i++) o[i] = (a[i] - b[i]) * (loc === 'cafe' ? 2.2 : 1.2) * (0.7 + 0.3 * Math.sin(i / SR * 0.4)); if (loc === 'cafe') for (let t = 2 + rnd() * 4; t < dur; t += 4 + rnd() * 6) add(o, tone(2200 + rnd() * 900, 0.4, { type: 'bell', decay: 12 }), t, 0.05); }
  else if (loc === 'home' || loc === 'kitchen') { lowpass(w, 0.01); for (let i = 0; i < n; i++) o[i] = w[i] * 0.8; for (let t = 0; t < dur; t += 1) add(o, tone(1800, 0.03, { decay: 80 }), t, 0.02); }
  else if (loc === 'park' || loc === 'forest' || loc === 'doorstep') { lowpass(w, 0.03); for (let i = 0; i < n; i++) o[i] = w[i] * 1.6 * (0.6 + 0.4 * Math.sin(i / SR * 0.25));
    if (tod === 'night') { for (let t = 0; t < dur; t += 0.9 + rnd() * 0.5) for (let k = 0; k < 3; k++) add(o, tone(4300, 0.05, { decay: 40 }), t + k * 0.07, 0.02); }
    else for (let t = 1; t < dur; t += 2 + rnd() * 4) for (let k = 0; k < 3; k++) add(o, tone(2600 + rnd() * 1800, 0.12, { decay: 25 }), t + k * 0.13, 0.03); }
  else if (loc === 'alley') { lowpass(w, 0.008); for (let i = 0; i < n; i++) o[i] = w[i] * 2.5; for (let t = 3; t < dur; t += 6 + rnd() * 8) add(o, tone(900, 0.25, { decay: 15 }), t, 0.03); }
  return o;
}
// weather and creature sounds
function rainLoop(dur, heavy) { const n = Math.ceil(dur * SR), o = new Float32Array(n); let a = 0, b = 0; for (let i = 0; i < n; i++) { const w = noise(); a += 0.25 * (w - a); b += 0.02 * (w - b); o[i] = (w - a) * 0.5 + (a - b) * 0.8; if (rnd() < (heavy ? 0.004 : 0.002)) o[i] += noise() * 1.5; } for (let i = 0; i < n; i++) o[i] *= Math.min(1, i / SR / 0.8, (n - i) / SR / 0.8); return o; }
function thunder() { const n = Math.floor(4 * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; o[i] = noise() * (t < 0.08 ? 1.2 : Math.exp(-(t - 0.08) * 1.3) * (0.7 + 0.3 * Math.sin(t * 9))); } return lowpass(lowpass(o, 0.04), 0.08); }
function windLoop(dur) { const n = Math.ceil(dur * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = noise(); lowpass(o, 0.015); for (let i = 0; i < n; i++) { const t = i / SR; o[i] *= 3 * (0.5 + 0.5 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1)); } return o; }
function bark() { const o = new Float32Array(Math.floor(0.5 * SR)); for (const s of [0, 0.22]) add(o, tone(420 + rnd() * 80, 0.16, { type: 'saw', attack: 0.005, decay: 14, detune: 0.03 }), s, 0.6); return lowpass(o, 0.25); }
function owl() { const o = new Float32Array(Math.floor(1.6 * SR)); for (const [s, d] of [[0, 0.35], [0.5, 0.25], [0.8, 0.6]]) add(o, tone(380, d, { attack: 0.05, decay: 2 }), s, 0.5); return o; }
function heartbeat() { const o = new Float32Array(Math.floor(1.6 * SR)); for (const s of [0, 0.28, 0.8, 1.08]) add(o, tone(55, 0.25, { attack: 0.005, decay: 18, harm: 0.8 }), s, 0.9); return o; }
function crickets(dur) { const o = new Float32Array(Math.ceil(dur * SR)); for (let t = 0; t < dur; t += 0.7 + rnd() * 0.5) for (let k = 0; k < 4; k++) add(o, tone(4300 + rnd() * 300, 0.04, { decay: 50 }), t + k * 0.06, 0.03); return o; }
function birds(dur) { const o = new Float32Array(Math.ceil(dur * SR)); for (let t = 1; t < dur; t += 2 + rnd() * 4) for (let k = 0; k < 3; k++) add(o, tone(2600 + rnd() * 1800, 0.12, { decay: 25 }), t + k * 0.13, 0.03); return o; }
const PLACE_AMB = { house_out: 'village', kitchen: 'home', village_street: 'village', village_house_out: 'village', field: 'village', temple: 'village', river: 'village', forest: 'forest', haunted: 'haunted', haveli_inside: 'haunted', graveyard: 'haunted', road_night: 'haunted',
  market: 'street', city_street: 'street', railway: 'street', house_inside: 'home', rich_house: 'home', police: 'office', office: 'office', school: 'office', hospital: 'office', cafe: 'cafe', palace: 'office',
  jail: 'haunted', court: 'office', lab: 'office', bank: 'office', restaurant: 'cafe', hotel: 'home', shop: 'street', highway: 'street', lane: 'street', bus_stand: 'street', college: 'office', village_inside: 'home' };
function stageAmbience(kind, night, dur) {
  const n = Math.ceil(dur * SR), o = new Float32Array(n); const w = new Float32Array(n); for (let i = 0; i < n; i++) w[i] = noise();
  if (kind === 'village' || kind === 'forest' || kind === 'haunted') { lowpass(w, 0.02); for (let i = 0; i < n; i++) o[i] = w[i] * (kind === 'haunted' ? 2.2 : 1.2);
    if (night) { add(o, crickets(dur), 0, 1); for (let t = 4 + rnd() * 6; t < dur; t += 9 + rnd() * 12) add(o, kind === 'village' ? bark() : owl(), t, kind === 'village' ? 0.35 : 0.4); } else add(o, birds(dur), 0, 1); return o; }
  return ambience(kind === 'cafe' ? 'cafe' : kind === 'office' ? 'office' : kind === 'home' ? 'home' : 'street', night ? 'night' : 'day', dur);
}

function step(g = 1) { const n = Math.floor(0.09 * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; o[i] = (noise() * Math.exp(-t * 60) * 0.6 + Math.sin(2 * Math.PI * 95 * t) * Math.exp(-t * 40)) * g; } return lowpass(o, 0.3); }
function door() { const n = Math.floor(0.7 * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; o[i] = Math.sin(2 * Math.PI * (300 + 200 * Math.sin(t * 9)) * t) * Math.exp(-t * 5) * 0.15 + (t > 0.5 ? noise() * Math.exp(-(t - 0.5) * 30) : 0); } return lowpass(o, 0.2); }
function whoosh() { const n = Math.floor(0.8 * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = noise() * Math.sin(Math.PI * i / n) ** 2; return lowpass(o, 0.06); }
// vehicles, police and court sounds
function siren(dur, amb) { const n = Math.ceil(dur * SR), o = new Float32Array(n); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / SR; const f = amb ? (Math.floor(t / 0.55) % 2 ? 960 : 770) : 720 + 520 * (0.5 - 0.5 * Math.cos(2 * Math.PI * t / 1.6)); ph += 2 * Math.PI * f / SR; o[i] = (Math.sin(ph) + 0.35 * Math.sin(2 * ph) + 0.15 * Math.sin(3 * ph)) * Math.min(1, t / 0.3, (dur - t) / 0.4); }
  return lowpass(o, 0.35); }
function engine(dur, rev = 1) { const n = Math.ceil(dur * SR), o = new Float32Array(n); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / SR; const f = 38 + 18 * rev * Math.min(1, t / 1.5) + 3 * Math.sin(t * 2.3); ph += f / SR; const saw = (ph % 1) * 2 - 1; o[i] = (saw * 0.7 + noise() * 0.35) * Math.min(1, t / 0.4, (dur - t) / 0.6); }
  return lowpass(lowpass(o, 0.06), 0.1); }
function screech() { const n = Math.floor(1.1 * SR), o = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR; ph += 2 * Math.PI * (2600 - 900 * t) / SR; o[i] = (Math.sin(ph) * 0.5 + noise() * 0.5 * Math.sin(ph * 0.5)) * Math.min(1, t / 0.05) * Math.exp(-t * 1.6); } return o; }
function brake() { const o = screech(); for (let i = 0; i < o.length; i++) o[i] *= 0.45 * Math.exp(-i / SR * 2); return o; }
function carDoor(close) { const n = Math.floor(0.5 * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; o[i] = close ? (Math.sin(2 * Math.PI * 70 * t) * Math.exp(-t * 18) + noise() * Math.exp(-t * 45) * 0.6) : (noise() * Math.exp(-t * 30) * 0.4 + Math.sin(2 * Math.PI * 1400 * t) * Math.exp(-t * 40) * 0.2); } return lowpass(o, close ? 0.2 : 0.5); }
function metalClick() { const o = new Float32Array(Math.floor(0.6 * SR)); for (const [s, f] of [[0, 3200], [0.09, 4100], [0.16, 2700]]) add(o, tone(f, 0.25, { type: 'bell', decay: 30 }), s, 0.35); for (let i = 0; i < 400; i++) o[i] += noise() * 0.3 * Math.exp(-i / 80); return o; }
function gavel() { const o = new Float32Array(Math.floor(1.2 * SR)); for (const s of [0, 0.33, 0.66]) { const k = new Float32Array(Math.floor(0.15 * SR)); for (let i = 0; i < k.length; i++) { const t = i / SR; k[i] = Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 40) + noise() * Math.exp(-t * 90) * 0.5; } add(o, k, s, 0.8); } return o; }
function clank() { const o = new Float32Array(Math.floor(1.6 * SR)); for (const f of [210, 317, 488, 911]) add(o, tone(f, 1.5, { type: 'bell', decay: 3 }), 0, 0.18); for (let i = 0; i < 1500; i++) o[i] += noise() * 0.5 * Math.exp(-i / 300); return o; }
function thud() { const n = Math.floor(0.5 * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; o[i] = Math.sin(2 * Math.PI * (60 + 40 * Math.exp(-t * 20)) * t) * Math.exp(-t * 9) + noise() * Math.exp(-t * 30) * 0.4; } return lowpass(o, 0.25); }
function sizzle(dur) { const n = Math.ceil(dur * SR), o = new Float32Array(n); let a = 0; for (let i = 0; i < n; i++) { const w = noise(); a += 0.5 * (w - a); o[i] = (w - a) * (0.6 + 0.4 * Math.sin(i / SR * 3)) * (rnd() < 0.003 ? 3 : 1) * Math.min(1, i / SR / 0.3, (n - i) / SR / 0.3); } return o; }
function chopSnd(dur) { const o = new Float32Array(Math.ceil(dur * SR)); for (let t = 0.05; t < dur; t += 0.39) { const k = new Float32Array(Math.floor(0.08 * SR)); for (let i = 0; i < k.length; i++) { const x = i / SR; k[i] = (Math.sin(2 * Math.PI * 320 * x) * 0.6 + noise() * 0.5) * Math.exp(-x * 60); } add(o, k, t, 0.8); } return o; }
function sweepSnd(dur) { const o = new Float32Array(Math.ceil(dur * SR)); for (let t = 0; t < dur; t += 0.9) { const k = new Float32Array(Math.floor(0.5 * SR)); for (let i = 0; i < k.length; i++) k[i] = noise() * Math.sin(Math.PI * i / k.length); let a = 0; for (let i = 0; i < k.length; i++) { a += 0.4 * (k[i] - a); k[i] -= a; } add(o, k, t, 0.6); } return o; }
function templeBell(dur) { const o = new Float32Array(Math.ceil(dur * SR) + SR * 2); for (let t = 0; t < dur; t += 0.55) add(o, tone(1180, 1.6, { type: 'bell', decay: 2.2 }), t, 0.2); return o; }
function knockSnd() { const o = new Float32Array(Math.floor(1.0 * SR)); for (const s of [0, 0.22, 0.44]) { const k = new Float32Array(Math.floor(0.09 * SR)); for (let i = 0; i < k.length; i++) { const x = i / SR; k[i] = Math.sin(2 * Math.PI * 140 * x) * Math.exp(-x * 45) + noise() * Math.exp(-x * 120) * 0.4; } add(o, k, s, 0.9); } return o; }
function dhol(dur) { const o = new Float32Array(Math.ceil(dur * SR)); const b = 0.25; for (let i = 0, t = 0; t < dur; i++, t += b) { add(o, drum('kick'), t, i % 4 === 0 ? 0.5 : 0.25); if (i % 2) add(o, drum('snare'), t, 0.25); add(o, drum('hat'), t + b / 2, 0.12); } return o; }
function typing(dur) { const o = new Float32Array(Math.ceil(dur * SR)); for (let t = 0; t < dur; t += 0.07 + rnd() * 0.12) { const k = new Float32Array(Math.floor(0.02 * SR)); for (let i = 0; i < k.length; i++) k[i] = noise() * Math.exp(-i / SR * 300); add(o, k, t, 0.5); } return o; }
function hitSnd() { const o = thud(); for (let i = 0; i < 600; i++) o[i] += noise() * 0.7 * Math.exp(-i / 150); return o; }
function slapSnd() { const n = Math.floor(0.25 * SR), o = new Float32Array(n); let a = 0; for (let i = 0; i < n; i++) { const w = noise(); a += 0.3 * (w - a); o[i] = (w - a) * Math.exp(-i / SR * 40) * 1.6; } return o; }
function snore(dur) { const o = new Float32Array(Math.ceil(dur * SR)); for (let t = 0; t < dur; t += 2.6) { const k = new Float32Array(Math.floor(1.2 * SR)); let ph = 0; for (let i = 0; i < k.length; i++) { const x = i / SR; ph += 2 * Math.PI * (70 + 15 * Math.sin(x * 40)) / SR; k[i] = (Math.sin(ph) * 0.6 + noise() * 0.3) * Math.sin(Math.PI * x / 1.2); } add(o, lowpass(k, 0.15), t, 0.7); } return o; }
function moo() { const n = Math.floor(1.6 * SR), o = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR; const f = 120 + 40 * Math.sin(Math.min(1, t / 1.2) * Math.PI) - 25 * t; ph += 2 * Math.PI * f / SR; o[i] = (Math.sin(ph) + 0.6 * Math.sin(2 * ph) + 0.35 * Math.sin(3 * ph) + 0.2 * Math.sin(5 * ph)) * Math.sin(Math.PI * Math.min(1, t / 1.6)) * 0.6; } return lowpass(o, 0.2); }
function neigh() { const n = Math.floor(1.4 * SR), o = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR; const f = 900 - 500 * t + 120 * Math.sin(t * 60) * Math.exp(-t * 1.5); ph += 2 * Math.PI * f / SR; o[i] = (Math.sin(ph) * 0.6 + Math.sin(2.01 * ph) * 0.3 + noise() * 0.15) * Math.exp(-t * 1.6) * Math.min(1, t / 0.05); } return lowpass(o, 0.4); }
function hooves(dur, run) { const o = new Float32Array(Math.ceil(dur * SR)); const gap = run ? 0.2 : 0.32; for (let t = 0, i = 0; t < dur; t += gap, i++) { const k = new Float32Array(Math.floor(0.06 * SR)); const f = i % 2 ? 420 : 520; for (let j = 0; j < k.length; j++) { const x = j / SR; k[j] = Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 70) + noise() * Math.exp(-x * 150) * 0.4; } add(o, k, t, 0.8); add(o, k, t + 0.08, 0.5); } return o; }
function cycleBell() { const o = new Float32Array(Math.floor(1.2 * SR)); for (const s of [0, 0.18]) add(o, tone(2600, 0.9, { type: 'bell', decay: 4 }), s, 0.35); return o; }
function smallEngine(dur) { const n = Math.ceil(dur * SR), o = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR; ph += (28 + 10 * Math.min(1, t / 1.2)) / SR; const pulse = (ph % 1) < 0.25 ? 1 : -0.2; o[i] = (pulse * 0.6 + noise() * 0.25) * Math.min(1, t / 0.3, (dur - t) / 0.5); } return lowpass(lowpass(o, 0.12), 0.2); }
function cheer(dur) { const n = Math.ceil(dur * SR), o = new Float32Array(n); let a = 0, b = 0; for (let i = 0; i < n; i++) { const w = noise(); a += 0.08 * (w - a); b += 0.01 * (w - b); o[i] = (a - b) * 2.4 * (0.6 + 0.4 * Math.sin(i / SR * 1.3)); } for (let t = 0.5; t < dur; t += 0.8 + rnd()) add(o, tone(1400 + rnd() * 900, 0.25, { decay: 9 }), t, 0.05); return o; }
function shehnai(dur) { const o = new Float32Array(Math.ceil(dur * SR)); const scale = [0, 1, 4, 5, 7, 8, 11, 12]; const base = 62; let t = 0, k = 0;
  while (t < dur) { const step = [0, 2, 4, 5, 4, 2, 1, 0, 4, 5, 7, 5, 4, 2, 0, 0][k % 16]; const d = k % 4 === 3 ? 0.6 : 0.3; const f = mtof(base + scale[step % scale.length]); const n = Math.floor(d * SR); const s = new Float32Array(n); let ph = 0;
    for (let i = 0; i < n; i++) { const x = i / SR; ph += 2 * Math.PI * f * (1 + 0.012 * Math.sin(x * 34)) / SR; s[i] = (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.35 * Math.sin(3 * ph) + 0.25 * Math.sin(4 * ph)) * Math.min(1, x / 0.03, (d - x) / 0.04); }
    add(o, s, t, 0.18); t += d; k++; }
  return lowpass(o, 0.45); }
function crackle(dur) { const n = Math.ceil(dur * SR), o = new Float32Array(n); let a = 0; for (let i = 0; i < n; i++) { const w = noise(); a += 0.03 * (w - a); o[i] = a * 2.5 * (0.7 + 0.3 * Math.sin(i / SR * 2)); if (rnd() < 0.0009) for (let j = 0; j < 200 && i + j < n; j++) o[i + j] += noise() * Math.exp(-j / 40) * 0.8; } for (let i = 0; i < n; i++) o[i] *= Math.min(1, i / SR / 1.0, (n - i) / SR / 1.0); return o; }
function boom() { const n = Math.floor(3.5 * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; o[i] = Math.sin(2 * Math.PI * (40 + 60 * Math.exp(-t * 6)) * t) * Math.exp(-t * 1.6) * 1.2 + noise() * Math.exp(-t * 2.2) * (t < 0.05 ? 1.5 : 0.8); } return lowpass(lowpass(o, 0.15), 0.3); }
function trainSnd(dur, horn) { const n = Math.ceil(dur * SR), o = new Float32Array(n); for (let t = 0; t < dur; t += 0.42) { add(o, step(1.4), t, 0.7); add(o, step(1.2), t + 0.12, 0.6); } let a = 0; for (let i = 0; i < n; i++) { a += 0.02 * (noise() - a); o[i] += a * 3; }
  if (horn) { const h = new Float32Array(Math.floor(1.8 * SR)); for (let i = 0; i < h.length; i++) { const t = i / SR; h[i] = (Math.sin(2 * Math.PI * 311 * t) + Math.sin(2 * Math.PI * 370 * t) + 0.5 * Math.sin(2 * Math.PI * 466 * t)) * Math.min(1, t / 0.08, (1.8 - t) / 0.3) * 0.3; } add(o, h, 0.2, 1); }
  for (let i = 0; i < n; i++) o[i] *= Math.min(1, i / SR / 0.8, (n - i) / SR / 0.8); return o; }
function paddle(dur) { const o = new Float32Array(Math.ceil(dur * SR)); for (let t = 0.3; t < dur; t += 1.05) { const k = new Float32Array(Math.floor(0.4 * SR)); let a = 0; for (let i = 0; i < k.length; i++) { a += 0.15 * (noise() - a); k[i] = a * Math.sin(Math.PI * i / k.length) * 2; } add(o, k, t, 0.7); } return o; }
function swimSnd(dur) { const o = new Float32Array(Math.ceil(dur * SR)); for (let t = 0; t < dur; t += 0.42) { const k = new Float32Array(Math.floor(0.25 * SR)); let a = 0; for (let i = 0; i < k.length; i++) { a += 0.3 * (noise() - a); k[i] = (noise() - a) * Math.exp(-i / SR * 14); } add(o, k, t, 0.6); } return o; }
function batHit() { const o = new Float32Array(Math.floor(0.3 * SR)); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = (Math.sin(2 * Math.PI * 900 * t) * 0.6 + Math.sin(2 * Math.PI * 1500 * t) * 0.3 + noise() * 0.3) * Math.exp(-t * 35); } return o; }
function bleat() { const n = Math.floor(0.9 * SR), o = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR; ph += 2 * Math.PI * (430 + 30 * Math.sin(t * 50)) / SR; o[i] = (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.3 * Math.sin(3 * ph)) * Math.sin(Math.PI * t / 0.9) * 0.5; } return lowpass(o, 0.4); }
function meow() { const n = Math.floor(0.7 * SR), o = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR; ph += 2 * Math.PI * (600 + 300 * Math.sin(Math.PI * t / 0.7)) / SR; o[i] = (Math.sin(ph) + 0.4 * Math.sin(2 * ph)) * Math.sin(Math.PI * t / 0.7) * 0.5; } return o; }
function trumpet() { const n = Math.floor(1.6 * SR), o = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR; ph += 2 * Math.PI * (520 + 80 * Math.sin(t * 7)) / SR; const saw = (ph / (2 * Math.PI)) % 1 * 2 - 1; o[i] = (saw * 0.6 + noise() * 0.2) * Math.min(1, t / 0.1, (1.6 - t) / 0.4); } return lowpass(o, 0.35); }
function heli(dur) { const n = Math.ceil(dur * SR), o = new Float32Array(n); let a = 0; for (let i = 0; i < n; i++) { const t = i / SR; a += 0.05 * (noise() - a); const wop = Math.pow(Math.max(0, Math.sin(2 * Math.PI * 11 * t)), 6); o[i] = a * 3 * (0.3 + wop) * Math.min(1, t / 0.6, (dur - t) / 0.8); } return lowpass(o, 0.3); }
function jet(dur) { const n = Math.ceil(dur * SR), o = new Float32Array(n); let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / SR; const w = noise(); a += 0.08 * (w - a); b += 0.01 * (w - b); o[i] = (a - b) * 3 * Math.sin(Math.PI * t / dur) ** 2; } return o; }
function popWhistle() { const o = new Float32Array(Math.floor(1.6 * SR)); let ph = 0; for (let i = 0; i < 0.6 * SR; i++) { const t = i / SR; ph += 2 * Math.PI * (1800 + 1600 * t) / SR; o[i] = Math.sin(ph) * 0.15 * Math.min(1, t / 0.05); } const pop = boom(); for (let i = 0; i < Math.min(pop.length, o.length - 0.6 * SR); i++) o[Math.floor(0.6 * SR) + i] += pop[i] * 0.35; for (let i = Math.floor(0.7 * SR); i < o.length; i++) if (rnd() < 0.004) o[i] += noise() * 0.6; return o; }
function hiss(dur) { const n = Math.ceil(dur * SR), o = new Float32Array(n); let a = 0; for (let i = 0; i < n; i++) { const w = noise(); a += 0.6 * (w - a); o[i] = (w - a) * 0.8 * Math.min(1, i / SR / 0.2, (n - i) / SR / 0.4) + (rnd() < 0.002 ? noise() : 0); } return o; }
function bdaySong(dur) { const o = new Float32Array(Math.ceil(dur * SR)); const N = [[67, 0.75], [67, 0.25], [69, 1], [67, 1], [72, 1], [71, 2], [67, 0.75], [67, 0.25], [69, 1], [67, 1], [74, 1], [72, 2], [67, 0.75], [67, 0.25], [79, 1], [76, 1], [72, 1], [71, 1], [69, 2], [77, 0.75], [77, 0.25], [76, 1], [72, 1], [74, 1], [72, 2]];
  const beat = 0.42; let t = 0.3; while (t < dur - 1) { for (const [m, d] of N) { if (t > dur - 0.5) break; add(o, tone(mtof(m), d * beat + 0.2, { type: 'bell', decay: 2.5 }), t, 0.16); add(o, tone(mtof(m - 12), d * beat, { decay: 3 }), t, 0.05); t += d * beat; } t += 1.2; } return o; }
function chatter() { const o = new Float32Array(Math.floor(1.0 * SR)); for (let s = 0; s < 0.9; s += 0.11) add(o, tone(900 + rnd() * 700, 0.08, { type: 'saw', decay: 30, detune: 0.05 }), s, 0.25); return lowpass(o, 0.5); }
function roar() { const n = Math.floor(2.0 * SR), o = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR; ph += 2 * Math.PI * (90 + 40 * Math.sin(Math.PI * t / 2)) / SR; const saw = ((ph / (2 * Math.PI)) % 1) * 2 - 1; o[i] = (saw * 0.6 + noise() * 0.5) * Math.sin(Math.PI * Math.min(1, t / 2)) ; } return lowpass(lowpass(o, 0.12), 0.25); }
function garbaMusic(dur) { const o = new Float32Array(Math.ceil(dur * SR)); const b = 0.18; for (let i = 0, t = 0; t < dur; i++, t += b) { const pos = i % 6; if (pos === 0 || pos === 3) add(o, drum('kick'), t, 0.5); if (pos === 2 || pos === 5) add(o, drum('snare'), t, 0.25); add(o, drum('hat'), t, 0.1); if (pos === 0) add(o, tone(mtof(74 + [0, 2, 4, 2][Math.floor(i / 6) % 4]), 0.6, { type: 'bell', decay: 3 }), t, 0.08); if (pos === 3) add(o, tone(2400, 0.1, { decay: 30 }), t, 0.1); } return o; }
function jingle(dur) { const o = new Float32Array(Math.ceil(dur * SR)); const N = [[64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2], [64, 1], [67, 1], [60, 1.5], [62, 0.5], [64, 4], [65, 1], [65, 1], [65, 1.5], [65, 0.5], [65, 1], [64, 1], [64, 1], [64, 0.5], [64, 0.5], [64, 1], [62, 1], [62, 1], [64, 1], [62, 2], [67, 2]]; const beat = 0.3; let t = 0.2;
  while (t < dur - 1) { for (const [m, d] of N) { if (t > dur - 0.5) break; add(o, tone(mtof(m + 12), d * beat + 0.3, { type: 'bell', decay: 2 }), t, 0.13); t += d * beat; } t += 0.8; } for (let x = 0; x < dur; x += 0.3) add(o, tone(5200, 0.12, { decay: 25 }), x, 0.03); return o; }
function hum(dur) { const n = Math.ceil(dur * SR), o = new Float32Array(n); let a = 0; for (let i = 0; i < n; i++) { a += 0.02 * (noise() - a); o[i] = (a * 3 + Math.sin(2 * Math.PI * 110 * i / SR) * 0.05) * Math.min(1, i / SR / 1, (n - i) / SR / 1); } return o; }
function bubbles(dur) { const o = new Float32Array(Math.ceil(dur * SR)); for (let t = 0; t < dur; t += 0.15 + rnd() * 0.4) { let ph = 0; const k = new Float32Array(Math.floor(0.06 * SR)); const f0 = 400 + rnd() * 700; for (let i = 0; i < k.length; i++) { ph += 2 * Math.PI * f0 * (1 + i / k.length) / SR; k[i] = Math.sin(ph) * Math.exp(-i / k.length * 4); } add(o, k, t, 0.25); } const lo = new Float32Array(o.length); let a = 0; for (let i = 0; i < lo.length; i++) { a += 0.005 * (noise() - a); lo[i] = a * 4; } for (let i = 0; i < o.length; i++) o[i] += lo[i]; return o; }
// v1.54.32 detailed-script sounds: factory alarm, machine hum, paper rustle, tense hit
function alarmSnd(dur = 4) { const n = Math.floor(dur * SR), o = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR; const f = (Math.floor(t / 0.45) % 2) ? 620 : 880; ph += 2 * Math.PI * f / SR; const env = Math.min(1, t / 0.3) * Math.min(1, (dur - t) / 0.6); o[i] = (Math.sin(ph) > 0 ? 0.6 : -0.6) * 0.35 * env; } return lowpass(o, 0.25); }
function humSnd(dur = 6) { const n = Math.floor(dur * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; const env = Math.min(1, t / 1) * Math.min(1, (dur - t) / 1); o[i] = (Math.sin(2 * Math.PI * 55 * t) * 0.5 + Math.sin(2 * Math.PI * 110 * t) * 0.25 + Math.sin(2 * Math.PI * 7 * t) * 0.08 + noise() * 0.12) * env; } return lowpass(o, 0.08); }
function paperSnd() { const o = new Float32Array(Math.floor(0.7 * SR)); for (const [st, d] of [[0, 0.18], [0.22, 0.14], [0.42, 0.2]]) { const a = Math.floor(st * SR), b = Math.floor(d * SR); for (let i = 0; i < b; i++) o[a + i] += noise() * Math.sin(Math.PI * i / b) * (0.6 + 0.4 * Math.random()); } const h = new Float32Array(o.length); let p = 0; for (let i = 0; i < o.length; i++) { h[i] = o[i] - p; p = o[i]; } return h; }
function tenseHit() { const o = new Float32Array(Math.floor(2.2 * SR)); add(o, boom().slice(0, Math.floor(1.2 * SR)), 0, 0.5); for (const m of [38, 45, 50]) add(o, tone(mtof(m), 2, { type: 'bell', decay: 1.6 }), 0, 0.22); return o; }
function sting() { const o = new Float32Array(Math.floor(3 * SR)); for (const m of [50, 57, 62, 66]) add(o, tone(mtof(m), 3, { type: 'bell', decay: 1.1 }), 0, 0.15); return o; }

// v1.54.17 comedy sounds (all made in code)
// v1.54.60 crowd sounds: many soft voices without words, claps, horns, a vendor calling out
function babble(dur, { voices = 8, f0 = 150, spread = 0.35, rate = 4.5, talk = 0.7 } = {}) { const n = Math.ceil(dur * SR), o = new Float32Array(n);
  for (let v = 0; v < voices; v++) { const base = f0 * (1 - spread / 2 + rnd() * spread); let t = rnd() * 1.5;
    while (t < dur) { const syl = 3 + Math.floor(rnd() * 7); for (let s = 0; s < syl && t < dur; s++) { const d = (0.6 + rnd() * 0.8) / rate, k = Math.floor(d * SR), seg = new Float32Array(k); let ph = 0; const fA = base * (0.9 + rnd() * 0.25), fB = fA * (0.85 + rnd() * 0.3);
        for (let i = 0; i < k; i++) { const u = i / k; ph += (fA + (fB - fA) * u) / SR; seg[i] = ((ph % 1) * 2 - 1) * Math.sin(Math.PI * u) ** 0.8 + noise() * 0.08; }
        const y = reson(seg, 350 + rnd() * 450, 5), z = reson(seg, 900 + rnd() * 1400, 7); for (let i = 0; i < k; i++) seg[i] = y[i] + z[i] * 0.6; add(o, seg, t, 0.5 + rnd() * 0.5); t += d; }
      t += (0.3 + rnd() * 1.4) / talk; } }
  lowpass(o, 0.35); return scale(o, 1); }
function clap1() { const k = Math.floor(0.05 * SR), o = new Float32Array(k); for (let i = 0; i < k; i++) o[i] = noise() * Math.exp(-i / SR * 90); return reson(o, 1300 + rnd() * 1000, 1.3); }
function claps(dur, ppl = 10, cont = false) { const o = new Float32Array(Math.ceil(dur * SR)); let t = 0.3; while (t < dur) { const len = cont ? dur : 2 + rnd() * 2.5, rate = cont ? 1 / 0.36 : 2 + rnd() * 0.6;
    for (let p = 0; p < ppl; p++) { const off = rnd() * (cont ? 0.03 : 0.2); for (let x = t + off; x < Math.min(dur, t + len); x += (1 / rate) * (cont ? 1 : 0.95 + rnd() * 0.1)) add(o, clap1(), x, 0.3 + rnd() * 0.4); } t += len + (cont ? 0 : 3 + rnd() * 5); } return scale(o, 1); }
function horn(two = 0) { const d = two ? 0.2 : 0.38, reps = two ? 2 : 1; const o = new Float32Array(Math.floor(reps * (d + 0.14) * SR)); for (let r = 0; r < reps; r++) { const s0 = Math.floor(r * (d + 0.12) * SR); for (let i = 0; i < d * SR; i++) { const t = i / SR; o[s0 + i] += (Math.sign(Math.sin(2 * Math.PI * 420 * t)) + Math.sign(Math.sin(2 * Math.PI * 528 * t))) * 0.5 * Math.min(1, t / 0.01, (d - t) / 0.02); } } return scale(lowpass(o, 0.3), 1); }
function vendor() { const d = 1.1 + rnd() * 0.5, k = Math.floor(d * SR), seg = new Float32Array(k); let ph = 0; const f0 = 170 + rnd() * 60;
  for (let i = 0; i < k; i++) { const u = i / k; ph += f0 * (1 + 0.35 * Math.sin(Math.PI * Math.min(1, u * 1.6)) - 0.15 * u) / SR; seg[i] = ((ph % 1) * 2 - 1) * (0.55 + 0.45 * Math.abs(Math.sin(Math.PI * u * 3))) * Math.min(1, u / 0.05, (1 - u) / 0.15); }
  const y = reson(seg, 750, 5), z = reson(seg, 1150, 6); for (let i = 0; i < k; i++) seg[i] = y[i] + z[i] * 0.7; return scale(seg, 1); }
function reson(x, f, q) { const w = 2 * Math.PI * f / SR, r = Math.exp(-w / (2 * q)), a1 = 2 * r * Math.cos(w), a2 = -r * r; const o = new Float32Array(x.length); let y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const y = (1 - r) * x[i] + a1 * y1 + a2 * y2; o[i] = y; y2 = y1; y1 = y; } return o; }
function boing() { const n = Math.floor(0.9 * SR), o = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR; const f = 140 + 260 * Math.exp(-t * 5) + 55 * Math.sin(2 * Math.PI * 16 * t) * Math.exp(-t * 2.5); ph += 2 * Math.PI * f / SR; o[i] = (Math.sin(ph) + 0.3 * Math.sin(2 * ph)) * Math.min(1, t / 0.005) * Math.exp(-t * 3.2); } return o; }
function dhanHit() { const n = Math.floor(0.9 * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; const env = Math.min(1, t / 0.004) * Math.exp(-t * 4.5); let v = Math.sin(2 * Math.PI * (48 + 30 * Math.exp(-t * 25)) * t) * 1.1;
  for (const f of [110, 130.8, 155.6, 185]) { const a = (f * t) % 1; v += (a * 2 - 1) * 0.16; } v += noise() * Math.exp(-t * 40) * 0.8; o[i] = v * env; } return lowpass(o, 0.35); }
function dhanDhan() { const o = new Float32Array(Math.floor(1.6 * SR)); for (const s_ of [0, 0.22, 0.44]) add(o, dhanHit(), s_, s_ === 0.44 ? 1 : 0.8); return o; }
function laughTrack(dur = 2.2) { const n = Math.floor(dur * SR), o = new Float32Array(n);
  for (let v = 0; v < 14; v++) { const f0 = 150 + rnd() * 190, rate = 4.5 + rnd() * 2.5, t0 = rnd() * 0.35, len = 0.9 + rnd() * (dur - 1.3), g = 0.5 + rnd() * 0.5; const k = Math.floor(len * SR), src = new Float32Array(k); let ph = 0;
    for (let i = 0; i < k; i++) { const t = i / SR; const f = f0 * (1.08 - 0.12 * t / len); ph += f / SR; const syl = Math.max(0, Math.sin(Math.PI * ((t * rate) % 1))) ** 1.5; const breathy = noise() * 0.25; src[i] = (((ph % 1) * 2 - 1) + breathy) * syl * Math.min(1, t / 0.05, (len - t) / 0.3); }
    const a = reson(src, 750 + rnd() * 150, 6), b = reson(src, 1150 + rnd() * 200, 7); for (let i = 0; i < k; i++) src[i] = a[i] + b[i] * 0.7; add(o, src, t0, g * 0.5); }
  for (let i = 0; i < n; i++) o[i] *= Math.min(1, i / SR / 0.15, (n - i) / SR / 0.6); return o; }
function ding() { const o = tone(1568, 1.4, { type: 'bell', decay: 2.6 }); add(o, tone(2093, 1.2, { type: 'bell', decay: 3 }), 0.09, 0.6); return o; }
function wahWah() { const o = new Float32Array(Math.floor(2.6 * SR)); [[0, 62, 0.42], [0.48, 61, 0.42], [0.96, 60, 0.42], [1.44, 59, 1.0]].forEach(([s_, m, d], j) => { const k = Math.floor(d * SR), x = new Float32Array(k); let ph = 0;
  for (let i = 0; i < k; i++) { const t = i / SR; const f = mtof(m - 12) * (1 + (j === 3 ? 0.03 * Math.sin(2 * Math.PI * 6 * t) : 0)); ph += f / SR; const wah = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, t / (d * 0.6))); x[i] = ((ph % 1) * 2 - 1) * Math.min(1, t / 0.03, (d - t) / 0.08) * (0.4 + 0.6 * wah); }
  add(o, reson(x, 500 + 700 * 0.5, 2.5), s_, 0.9); add(o, x, s_, 0.15); }); return lowpass(o, 0.4); }
function tadaa() { const o = new Float32Array(Math.floor(1.8 * SR)); for (const m of [60, 64, 67]) { add(o, tone(mtof(m + 12), 0.18, { type: 'saw', decay: 6, detune: 0.004 }), 0, 0.12); add(o, tone(mtof(m + 12), 1.4, { type: 'saw', decay: 1.6, detune: 0.004 }), 0.2, 0.14); } return lowpass(o, 0.3); }
// v1.54.54 comedy: record scratch (freeze-frame gag) and slide whistle (double take)
function scratchSnd() { const d = 0.55, n = Math.floor(d * SR), src = new Float32Array(n); for (let i = 0; i < n; i++) src[i] = noise(); const o = new Float32Array(n); let f = 400;
  for (let c = 0; c < n; c += 64) { const t = c / SR; const u = t < 0.18 ? t / 0.18 : t < 0.3 ? 1 - (t - 0.18) / 0.12 * 0.8 : 0.2 + (t - 0.3) / 0.25 * 0.9; f = 250 + 2600 * u; const seg = reson(src.subarray(c, Math.min(n, c + 64)), f, 9); for (let i = 0; i < seg.length; i++) o[c + i] = seg[i] * 6 * Math.min(1, t / 0.01) * (t > 0.45 ? Math.max(0, (d - t) / 0.1) : 1); }
  add(o, popSnd(), 0, 0.4); return scale(o, 0.5); }
function slideWhistle(up = true) { const d = 0.45, n = Math.floor(d * SR), o = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR, u = t / d; const f = up ? 600 + 1500 * u * u : 2100 - 1500 * u; ph += 2 * Math.PI * f * (1 + 0.012 * Math.sin(2 * Math.PI * 7 * t)) / SR; o[i] = Math.sin(ph) * Math.min(1, t / 0.02, (d - t) / 0.05) * 0.8; } return o; }
// v1.54.54 doodle transition sounds: chalk duster rub, paper rip
function rubSnd(d = 0.6) { const n = Math.floor(d * SR), x = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; x[i] = noise() * (0.5 + 0.5 * Math.abs(Math.sin(2 * Math.PI * 7 * t))) * Math.min(1, t / 0.04, (d - t) / 0.12); } const a = reson(x, 2400, 1.2), b = lowpass(x.slice(), 0.25); for (let i = 0; i < n; i++) a[i] = a[i] * 3 + b[i] * 0.8; return scale(a, 0.5); }
function ripSnd(d = 0.5) { const n = Math.floor(d * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; const dens = 0.25 + 0.6 * Math.sin(Math.PI * t / d); o[i] = (rnd() < dens * 0.08 ? noise() * 2 : noise() * 0.25) * Math.min(1, t / 0.02, (d - t) / 0.06); } let p = 0; for (let i = 0; i < n; i++) { const h = o[i] - p; p = o[i]; o[i] = h; } return scale(o, 0.5); }
function popSnd() { const n = Math.floor(0.12 * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; o[i] = Math.sin(2 * Math.PI * (900 - 3500 * t) * t) * Math.exp(-t * 45); } return o; }
// v1.78 the voice sounds like the place it is spoken in: a long echo in an old haveli or an empty hall, a little room in a room, nothing around it outside, thin on the phone
export const SPACES = { hall: { t: 1.9, wet: 0.34, pre: 0.028, damp: 0.42 }, big: { t: 1.1, wet: 0.2, pre: 0.018, damp: 0.35 }, room: { t: 0.38, wet: 0.09, pre: 0.006, damp: 0.5 }, open: null };
export function spaceOf(tl, sc) { if (!sc) return null; const b = tl.backgrounds?.[sc.background]; const p = b?.place || sc.location || ''; if (/haveli_inside|corridor|warehouse|factory|parking$/.test(p) && (b ? b.indoor !== false : true)) return 'hall'; if (/^(jail|court|palace|interrogation)$/.test(p)) return 'big'; if (p === 'haveli' || (sc.old && p === 'home')) return 'hall';
  const inside = b ? !!(b.indoor || (b.builder && !b.builder.out) || /^(house_inside|rich_house|home|hotel|office|police|hospital|school|college|bank|restaurant|shop|lab|control_room)$/.test(p)) : ['home', 'kitchen', 'office', 'cafe', 'police', 'classroom'].includes(p); return inside ? 'room' : 'open'; }
function reverb(x, S) { const N = x.length + Math.floor((S.t + 0.1) * SR), w = new Float32Array(N), pre = Math.floor(S.pre * SR); const src = new Float32Array(N); let hp = 0; for (let i = 0; i < x.length; i++) { hp += 0.03 * (x[i] - hp); src[i] = x[i] - hp; } /* no boom in the echo */
  for (const d of [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0613]) { const D = Math.floor(d * SR), g = Math.pow(0.001, d / S.t), y = new Float32Array(N); let lp = 0; for (let i = pre; i < N; i++) { const b = i >= D ? y[i - D] : 0; lp += (1 - S.damp) * (b - lp); y[i] = src[i - pre] + g * lp; } for (let i = 0; i < N; i++) w[i] += y[i] / 6; }
  for (const d of [0.005, 0.0017]) { const D = Math.floor(d * SR), B = new Float32Array(D); for (let i = 0; i < N; i++) { const q = B[i % D], v = w[i] + 0.7 * q; w[i] = q - 0.7 * v; B[i % D] = v; } } return w; }
function biquad(x, type, f, q = 0.707) { const w = (2 * Math.PI * f) / SR, c = Math.cos(w), a = Math.sin(w) / (2 * q); const [b0, b1, b2] = type === 'hp' ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [(1 - c) / 2, 1 - c, (1 - c) / 2]; const a0 = 1 + a, o = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const y = (b0 * x[i] + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - a) * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; o[i] = y; } return o; }
const rms = (x) => { let e = 1e-12; for (const v of x) e += v * v; return Math.sqrt(e / Math.max(1, x.length)); };
export function placeVoice(s, kind, amount = 1) { if (!(amount > 0) || !kind) return s; const r0 = rms(s);
  if (kind === 'phone') { let y = biquad(biquad(biquad(biquad(s, 'hp', 380), 'hp', 380), 'lp', 3000), 'lp', 3000); const g = r0 / rms(y); for (let i = 0; i < y.length; i++) { const v = y[i] * g; y[i] = Math.tanh(v * 2.2) / 1.9; } y = biquad(y, 'lp', 3400); const k = (0.85 * r0) / rms(y); for (let i = 0; i < y.length; i++) y[i] *= k; return y; }
  if (kind === 'open') { const y = biquad(s, 'hp', 140), D = Math.floor(0.19 * SR), o = new Float32Array(s.length + 2 * D); const far = lowpass(y.slice(), 0.12); for (let i = 0; i < s.length; i++) { o[i] += y[i]; o[i + D] += far[i] * 0.07 * amount; } return o; }
  const S = SPACES[kind]; if (!S) return s; const w = reverb(s, S), g = (S.wet * amount * r0) / Math.max(1e-9, rms(w.subarray(0, s.length))); for (let i = 0; i < w.length; i++) w[i] = w[i] * g + (i < s.length ? s[i] : 0); return w; }
// v1.78 the music follows the story: it creeps up before something frightening and stops dead when it is said; it stops for the truth and comes back softly; it opens up on good news and love
export function storyGain(tl, n, amount = 1) { const g = new Float32Array(n).fill(1); if (!(amount > 0)) return { g, hits: [], risers: [] }; const hits = [], risers = []; const at = (t) => Math.max(0, Math.min(n, Math.floor(t * SR))); const ss = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }; const A = Math.min(1.5, amount);
  for (const b of bigLines(tl)) { const sc = tl.scenes.find((s) => s.index === b.sc); const s = b.l.start, e = b.l.end; const pause = Math.max(0.15, Math.min(0.6, Number(b.l.pause) || 0.25));
    if (b.kind === 'fear' || b.kind === 'truth' || b.kind === 'bad') { const up = b.kind === 'fear' ? 11 : 6, a = Math.max(sc.start, s - pause - up), z = s - pause; if (z - a > 1.5) { for (let i = at(a); i < at(z); i++) g[i] *= 1 + (b.kind === 'fear' ? 0.9 : 0.35) * A * ss((i / SR - a) / (z - a)); if (b.kind === 'fear') risers.push([Math.max(a, z - 5), z]); }
      const back = e + (b.kind === 'fear' ? 0.3 : 0.9); for (let i = at(z - 0.06); i < at(back + 3); i++) { const t = i / SR; const q = t < back ? Math.min(1, (t - z + 0.06) / 0.1) : 1 - ss((t - back) / 3); g[i] *= 1 - Math.min(1, A) * 0.97 * q; } hits.push([b.kind, b.kind === 'fear' ? e - 0.1 : b.hit]); }
    else if (b.kind === 'good' || b.kind === 'love') for (let i = at(s); i < at(e + 5); i++) { const t = i / SR; g[i] *= 1 + 0.55 * A * ss((t - s) / 1.5) * (1 - ss((t - e - 2) / 3)); }
    else for (let i = at(s - pause - 0.1); i < at(e + 1.5); i++) { const t = i / SR; g[i] *= 1 - 0.7 * Math.min(1, A) * ss((t - s + pause + 0.1) / 0.3) * (1 - ss((t - e) / 1.5)); } }
  return { g, hits, risers }; }
function riser(d) { const n = Math.floor(d * SR), o = new Float32Array(n); let p1 = 0, p2 = 0; for (let i = 0; i < n; i++) { const t = i / SR, q = t / d; const f = 110 * Math.pow(2, 1.2 * q); p1 += f / SR; p2 += (f * 1.012) / SR; const tr = 0.65 + 0.35 * Math.sin(2 * Math.PI * (4 + 7 * q) * t); o[i] = (Math.sin(2 * Math.PI * p1) + Math.sin(2 * Math.PI * p2) + 0.5 * Math.sin(4 * Math.PI * p1) + noise() * 0.25 * q) * q * q * tr * Math.min(1, (d - t) / 0.03); } return lowpass(o, 0.35); }
function bigThud() { const n = Math.floor(1.8 * SR), o = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { const t = i / SR; p += (38 + 45 * Math.exp(-t * 9)) / SR; o[i] = Math.sin(2 * Math.PI * p) * Math.exp(-t * 2.4) * Math.min(1, t / 0.008); } return o; }
// tl.mix (timeline editor): { voice, music, sfx: volumes 0..1.5 (0 = mute), mutedLines: [line ids], lineVol: {id: v}, mood, musicWav: file, musicFrom, sceneMusic: {i: wav or "none"}, sfxList: [{t, gen or file, vol}] }
export function mixAll(tl, mood, outFile) {
  const dur = tl.duration, n = Math.ceil(dur * SR), mix = new Float32Array(n); const MX = tl.mix || {}; const vol = (k) => (MX[k] == null ? 1 : Math.max(0, Math.min(1.5, Number(MX[k]))));
  if (MX.mood) mood = MX.mood; const FIN = tl.edits?.finish || {}; const LIP = Math.max(-0.3, Math.min(0.3, (Number(FIN.lip) || 0) / 1000)); /* v1.77 the Finishing panel */ const SPC = Math.max(0, Math.min(2, Number(FIN.space) || 0)), FLOW = MX.bgOn === false && !tl.edits?.music?.length ? 0 : Math.max(0, Math.min(1.5, Number(FIN.flow) || 0));
  // dialogue + duck curve
  const duck = new Float32Array(n).fill(1);
  for (const l of tl.lines) {
    let w; try { w = readWav(l.file); } catch (e) { if (e.code === 'ENOENT') throw new Error(`The voice of line ${l.id + 1} (${l.char}) is missing (${path.basename(String(l.file))}). Close any other VM Cartoon Studio window, then press Retry.`); throw e; }
    const ratio = w.rate / SR; const s = new Float32Array(Math.floor(w.samples.length / ratio));
    for (let i = 0; i < s.length; i++) s[i] = w.samples[Math.floor(i * ratio)];
    if ((MX.mutedLines || []).includes(l.id)) continue;
    const even = FIN.level === false ? 1 : (() => { const L = lufs(s, SR); return Number.isFinite(L) ? Math.max(0.4, Math.min(4, Math.pow(10, (-20 - L) / 20))) : 1; })(); /* v1.77 every voice equally loud */
    const sp_ = SPC > 0 ? (l.via === 'phone' ? 'phone' : spaceOf(tl, tl.scenes.find((q) => l.start >= q.start - 0.01 && l.start < q.end))) : null; /* v1.78 */
    add(mix, sp_ ? placeVoice(s, sp_, SPC) : s, l.start + LIP, 0.95 * even * vol('voice') * (MX.lineVol?.[l.id] ?? 1));
    const a = Math.floor((l.start - 0.25) * SR), b = Math.floor((l.end + 0.35) * SR);
    for (let i = Math.max(0, a); i < Math.min(n, b); i++) duck[i] = 0.32;
  }
  // v1.54.16 a soft breath before a line (after a pause) and cloth rustle when someone strikes a pose — Life & motion → Breaths (0 = off)
  { const BR = Math.max(0, Number(tl.edits?.life?.breath ?? 1)); if (BR > 0) { const byChar = {}; const breath = (len) => { const k = Math.floor(len * SR), o = new Float32Array(k); let a = 0, b = 0; for (let i = 0; i < k; i++) { const w = noise(); a += 0.12 * (w - a); b += 0.5 * (a - b); const q = i / k; o[i] = (a - b * 0.6) * Math.sin(Math.PI * q) ** 1.5; } return o; };
    for (const l of [...tl.lines].sort((x, y) => x.start - y.start)) { if ((MX.mutedLines || []).includes(l.id)) continue; const prev = byChar[l.char]; byChar[l.char] = l.end; if (l.start < 0.5 || (prev != null && l.start - prev < 0.9)) continue; add(mix, breath(0.34), l.start - 0.4, 0.09 * BR * vol('voice')); }
    for (const p of tl.edits?.poses || []) { const sc = tl.scenes[p.scene]; if (!sc || p.line) continue; const k = Math.floor(0.22 * SR), o = new Float32Array(k); let a = 0; for (let i = 0; i < k; i++) { a += 0.35 * (noise() - a); o[i] = a * Math.sin(Math.PI * i / k); } add(mix, o, sc.start + (Number(p.at) || 0), 0.05 * BR); } } }
  lowpass(duck, 0.0004);
  let music; if (MX.musicWav) { try { const w = readWav(MX.musicWav); const r = w.rate / SR; music = new Float32Array(n); const len = Math.floor(w.samples.length / r); for (let i = 0; i < n; i++) music[i] = w.samples[Math.floor((i % Math.max(1, len)) * r)] * 0.7; } catch { music = null; } } /* your own music file (loops) */
  if (MX.bgOn === false) music = new Float32Array(n); /* v1.50 no background music (only the Music-track clips you add) */
  music ||= makeMusic(mood, dur); const mv = vol('music');
  // editor: another music for some scenes (library track, looped, soft fades) or no music in a scene
  const loadLoop = (f) => { try { const w = readWav(f); const r = w.rate / SR; return { s: w.samples, r, len: Math.max(1, Math.floor(w.samples.length / r)) }; } catch { return null; } };
  for (const sc of tl.scenes) { const sm_ = MX.sceneMusic?.[sc.index]; if (!sm_) continue; const a = Math.max(0, Math.floor(sc.start * SR)), b = Math.min(n, Math.floor(sc.end * SR)); const L = sm_ === 'none' ? null : loadLoop(sm_);
    for (let i = a; i < b; i++) { const tt = (i - a) / SR, left = (b - i) / SR; const f = Math.min(1, tt / 1, left / 1); const own = L ? L.s[Math.floor(((i - a) % L.len) * L.r)] * 0.7 : 0; music[i] = music[i] * (1 - f) + own * f; } }
  // v1.45 Music track clips: { t0, t1, kind: 'cut' (no music) | 'vol' (louder / softer) | 'track' (this music from 'from' s), file, vol, from }
  for (const c of tl.edits?.music || []) { const a = Math.max(0, Math.floor(c.t0 * SR)), b = Math.min(n, Math.floor(c.t1 * SR)); if (b <= a) continue; const fd = Math.max(0.02, Math.min(0.6, (c.t1 - c.t0) / 4)); const v = Math.max(0, Math.min(2, Number(c.vol ?? (c.kind === 'vol' ? 0.4 : 1))));
    const L = c.kind === 'track' && c.file ? loadLoop(c.file) : null; const off = Math.floor((Number(c.from) || 0) * SR);
    for (let i = a; i < b; i++) { const f = Math.min(1, (i - a) / SR / fd, (b - i) / SR / fd); if (c.kind === 'cut') music[i] *= 1 - f; else if (c.kind === 'vol') music[i] *= 1 - f + f * v; else if (L) { const own = L.s[Math.floor(((i - a + off) % L.len) * L.r)] * 0.7 * v; music[i] = music[i] * (1 - f) + own * f; } } }
  const SG = storyGain(tl, n, FLOW);
  for (let i = 0; i < n; i++) { const t = i / SR; const fade = Math.min(1, t / 1.5, (dur - t) / 2.5); mix[i] += music[i] * duck[i] * fade * 0.8 * mv * SG.g[i]; }
  if (FLOW > 0) { for (const [a, b] of SG.risers) add(mix, riser(b - a), a, 0.05 * FLOW * Math.min(1, mv)); for (const [k, t] of SG.hits) add(mix, bigThud(), t, (k === 'fear' ? 0.34 : 0.22) * FLOW * Math.min(1, mv)); }
  const fvol = vol('sfx'); const base = fvol !== 1 ? mix.slice() : null; /* everything added after this line is ambience / effects */
  comicSnd: // v1.54.17 comedy sounds that come with the comic effects (Life & motion → Comic effects, 0 = off; kept in clean sound like the breaths)
  { const CM = Math.max(0, Number(tl.edits?.life?.comicSfx ?? 1)); { const g_ = vol('sfx') * CM;
    if (Number(tl.edits?.life?.dzoom ?? 1) > 0) for (const d of dramaLines(tl)) add(mix, dhanDhan(), d.t, 0.5 * vol('sfx')); if (!(CM > 0)) break comicSnd;
    for (const x of laughTimes(tl, mood)) add(mix, laughTrack(2.2), x, 0.22 * g_);
    for (const c of tl.cues || []) if (c.kind === 'fall') add(mix, boing(), c.t + 0.1, 0.32 * g_);
    if (MX.clean !== false) for (const sc of tl.scenes) for (const e of sc.events || []) { if (e.kind === 'faint') add(mix, boing(), e.t0 + 0.7, 0.32 * g_); if (e.kind === 'slap') add(mix, slapSnd(), e.t0 + (e.t1 - e.t0) * 0.62, 0.6 * g_); if (e.kind === 'fight') for (let x = e.t0 + (e.t1 - e.t0) * 0.4; x < e.t1 - 0.3; x += 0.68) add(mix, hitSnd(), x, 0.45 * g_); }
    for (const a of tl.edits?.acts || []) { const sc = tl.scenes[a.scene]; if (!sc) continue; const t0 = sc.start + (Number(a.at) || 0), t1 = t0 + Math.max(0.4, Number(a.dur) || 1);
      if (a.name === 'slap') add(mix, slapSnd(), t0 + (t1 - t0) * 0.62, 0.6 * g_); else if (a.name === 'punch' || a.name === 'kick') for (let x = t0 + 0.35; x < t1 - 0.1; x += 0.7) add(mix, hitSnd(), x, 0.45 * g_); else if (a.name === 'push') add(mix, whoosh(), t0 + (t1 - t0) * 0.35, 0.3 * g_);
      else if (a.name === 'get_in' || a.name === 'get_out') { const gi = a.name === 'get_in'; add(mix, carDoor(false), t0 + (t1 - t0) * (gi ? 0.5 : 0.02), 0.6 * g_); add(mix, carDoor(true), t0 + (t1 - t0) * (gi ? 0.9 : 0.65), 0.7 * g_); }
      else if (a.name === 'drive_away' || a.name === 'drive_in' || a.name === 'drive_along') add(mix, engine(t1 - t0), t0, 0.3 * g_); else if (a.name === 'horn') add(mix, horn(1), t0, 0.5 * g_); } /* v1.60 vehicle moves from the editor */
    /* v1.76 a dance has its beat (dhol; disco: a steady drum) and a punch / kick its hit — also with clean sound, like the slap. People dancing together share one beat */
    { const D = []; for (const p of [...(tl.edits?.posesTaken ? [] : tl.poses || []), ...(tl.edits?.poses || [])]) { const sc = tl.scenes[p.scene]; if (!sc || !/^(bhangra|thumka|garba|disco)$/.test(p.anim || '')) continue; const [t0, t1] = spanOf(tl, sc, p); if (t1 > t0) D.push([t0, t1, p.anim === 'disco']); }
      if (MX.clean !== false) for (const sc of tl.scenes) for (const e of sc.events || []) if (e.kind === 'gesture' && e.name === 'dance') D.push([e.t0, e.t1, false]);
      D.sort((x, y) => x[0] - y[0]); const M_ = []; for (const d of D) { const l = M_.at(-1); if (l && d[0] < l[1] + 0.3) l[1] = Math.max(l[1], d[1]); else M_.push([...d]); }
      const fourFloor = (dur) => { const o = new Float32Array(Math.ceil(dur * SR)); for (let t = 0, i = 0; t < dur; t += 0.25, i++) { if (i % 2 === 0) add(o, drum('kick'), t, 0.55); else add(o, drum('hat'), t, 0.5); if (i % 4 === 2) add(o, drum('snare'), t, 0.3); } return o; };
      for (const [t0, t1, di] of M_) { const b = di ? fourFloor(t1 - t0) : dhol(t1 - t0), f = 0.25 * SR; for (let i = 0; i < b.length; i++) b[i] *= Math.min(1, i / f, (b.length - i) / f) * (0.35 + 0.65 * duck[Math.min(n - 1, Math.floor(t0 * SR) + i)]); add(mix, b, t0, 0.5 * g_); }
      if (MX.clean !== false) for (const c of tl.cues || []) if (c.kind === 'hit' && !tl.scenes.some((q) => (q.events || []).some((e) => e.kind === 'fight' && c.t >= e.t0 && c.t <= e.t1))) add(mix, hitSnd(), c.t, 0.5 * g_); }
    let crEnd = -9; for (const p of [...(tl.edits?.posesTaken ? [] : tl.poses || []), ...(tl.edits?.poses || [])].sort((a_, b_) => (a_.scene - b_.scene) || ((a_.at || 0) - (b_.at || 0)))) { const sc = tl.scenes[p.scene]; if (!sc || !p.anim) continue; const [t0, t1] = spanOf(tl, sc, p); /* v1.54.54 comedy timing poses bring their sound */
      if (p.anim === 'doubletake') { add(mix, slideWhistle(true), t0 + DT_SNAP - 0.12, 0.28 * g_); add(mix, popSnd(), t0 + DT_SNAP, 0.5 * g_); }
      else if (p.anim === 'idea') add(mix, ding(), t0 + 0.12, 0.45 * g_);
      else if (p.anim === 'awkward') { if (t0 < crEnd - 0.5) continue; const L = Math.max(1, t1 - t0); add(mix, scale(crickets(L), 0.5), t0, g_); crEnd = t1; }
      else if (p.anim === 'facepalm') add(mix, slapSnd(), t0 + 0.62, 0.3 * g_); }
    let lastRun = -9; for (const c of tl.cues || []) if (c.kind === 'run' && c.t - lastRun > 3) { add(mix, whoosh(), c.t - 0.15, 0.3 * g_); lastRun = c.t; } } }
  { const TS = { chalk: () => rubSnd(0.6), tear: () => ripSnd(0.5), page: () => scale(paperSnd(), 0.5), iris: () => slideWhistle(false) }; const g_ = 0.32 * vol('sfx'); /* v1.54.54 doodle transitions bring their sound */
    for (let i = 1; i < (tl.scenes || []).length; i++) { const k = transIn(tl, i); if (TS[k]) add(mix, TS[k](), tl.scenes[i].start - (k === 'iris' ? 0.45 : 0.5), g_); }
    for (const sp of tl.edits?.splits || []) if (TS[sp.kind]) add(mix, TS[sp.kind](), Number(sp.t) - 0.45, g_); }
  // v1.54.60 scene sounds that come from what you put in the scene (built room, chalk crowd, festival decor, weather): kept in clean sound too (Life & motion → Room, crowd & weather sounds; 0 = off)
  sceneSnd: { const SS = Math.max(0, Number(tl.edits?.life?.sceneSfx ?? 1)); if (!(SS > 0)) break sceneSnd; const snd0 = mix.slice();
    // v1.54.57 rooms from the chalk room builder: the fan hums, the clock ticks, the TV talks, switches click
    for (const sc of tl.scenes) { const bi = tl.backgrounds?.[sc.background]; const L = bi?.builder; if (!L) continue; /* v1.54.61 old rooms too */ const items = L.items || [];
      const ev = [...(sc.events || []), ...(tl.edits?.acts || []).filter((a) => a.scene === sc.index).map((a) => { const t0 = sc.start + (Number(a.at) || 0); return { kind: 'gesture', name: a.name, t0, t1: t0 + Math.max(0.4, Number(a.dur) || 1.4) }; })];
      const sw = roomSwitches(L, ev); const d = sc.end - sc.start; const n = Math.ceil(d * SR);
      if (items.some((it) => it.k === 'fan')) { const o = new Float32Array(n); let a = 0, b = 0, v = 0; for (let i = 0; i < n; i++) { const t = sc.start + i / SR; if (i % 441 === 0) v = roomStateAt(L, sw, t, t - 1e-3).fanSpeed; a += 0.03 * (noise() - a); b += 0.004 * (noise() - b); o[i] = (a * 0.6 + b * 2) * v * (0.8 + 0.2 * Math.sin(2 * Math.PI * 4 * (t - sc.start))) * Math.min(1, i / SR / 0.4, (n - i) / SR / 0.4); } add(mix, o, sc.start, 0.5); }
      if (items.some((it) => it.k === 'clock')) for (let t = sc.start + 0.3; t < sc.end - 0.1; t += 1) { const o = new Float32Array(Math.floor(0.03 * SR)); for (let i = 0; i < o.length; i++) o[i] = noise() * Math.exp(-i / (0.004 * SR)); add(mix, o, t, 0.05); }
      if (items.some((it) => it.k === 'tv')) { const tvOn = (t) => { let v = sw.init.tv; for (const [ti, to] of sw.S.tv) if (ti <= t) v = to; return v; }; const o = new Float32Array(n); let a = 0, ph = 0; for (let i = 0; i < n; i++) { const t = sc.start + i / SR; if (!tvOn(t)) continue; a += 0.05 * (noise() - a); const syl = 0.5 + 0.5 * Math.sin(2 * Math.PI * 4.3 * t + Math.sin(t * 1.7) * 3); ph += (180 + 40 * Math.sin(t * 2.3)) / SR; o[i] = (a * 1.2 * syl + Math.sin(2 * Math.PI * ph) * 0.05 * syl) * 0.9; } add(mix, lowpass(o, 0.25), sc.start, 0.22); }
      for (const e of ev) if (e.kind === 'gesture' && ROOM_ACTS.includes(e.name)) { const at = pressAt(e); const o = new Float32Array(Math.floor(0.05 * SR)); const f = e.name.startsWith('tv') ? 2400 : 900; for (let i = 0; i < o.length; i++) o[i] = (noise() * 0.6 + Math.sin(2 * Math.PI * f * i / SR)) * Math.exp(-i / (0.006 * SR)); add(mix, o, at, 0.45); } }
    // v1.54.61 room actions: the doorbell (ding-dong), the fridge door (seal pop + hum, soft thud), the stove (sizzle) in a built kitchen
    for (const sc of tl.scenes) for (const e of sc.events || []) { if (e.kind !== 'gesture') continue; const at = pressAt(e);
      if (e.name === 'doorbell') { add(mix, tone(1319, 0.9, { type: 'bell', decay: 2.2 }), at, 0.42); add(mix, tone(1047, 1.3, { type: 'bell', decay: 2.4 }), at + 0.42, 0.42); }
      if (e.name === 'fridge_open') { const o = new Float32Array(Math.floor(0.12 * SR)); for (let i = 0; i < o.length; i++) o[i] = noise() * Math.exp(-i / (0.02 * SR)); add(mix, o, at, 0.3); const hd = Math.max(0.5, e.t1 - at + 0.6), hm = new Float32Array(Math.floor(hd * SR)); for (let i = 0; i < hm.length; i++) { const tt = i / SR; hm[i] = Math.sin(2 * Math.PI * 110 * tt) * 0.5 * Math.min(1, tt / 0.3, (hd - tt) / 0.3); } add(mix, hm, at, 0.05); }
      if (e.name === 'fridge_close') { const o = new Float32Array(Math.floor(0.18 * SR)); for (let i = 0; i < o.length; i++) o[i] = (Math.sin(2 * Math.PI * 70 * i / SR) + noise() * 0.4) * Math.exp(-i / (0.03 * SR)); add(mix, o, at, 0.45); }
      if (e.name === 'cook' && (tl.backgrounds?.[sc.background]?.builder?.items || []).some((it) => it.k === 'kitchen')) add(mix, sizzle(Math.max(0.5, e.t1 - e.t0)), e.t0 + 0.3, 0.1); }
    if (SS !== 1) for (let i = 0; i < n; i++) mix[i] = snd0[i] + (mix[i] - snd0[i]) * SS; /* the built-room sounds follow the slider too */
    // chalk crowd + festival sounds, softer under the dialogue (kids go almost quiet)
    const duckAt = (i, p) => Math.pow(Math.max(0.05, duck[Math.min(n - 1, Math.max(0, i))]), p);
    const put = (buf, at, gain, p = 0.8) => { const i0 = Math.floor(at * SR); for (let i = 0; i < buf.length; i++) { const j = i0 + i; if (j >= 0 && j < n) mix[j] += buf[i] * gain * duckAt(j, p); } };
    const fadeIO = (x, a = 0.8) => { const L = x.length / SR; for (let i = 0; i < x.length; i++) { const tt = i / SR; x[i] *= Math.min(1, tt / a, (L - tt) / a); } return x; };
    const decorOf = (sc) => { const d = tl.edits?.decor?.[sc.index]; return d === 'none' ? null : d || sc.decor || null; };
    for (const sc of tl.scenes) { const bi = tl.backgrounds?.[sc.background] || {}; const chalkBg = (bi.tags || []).includes('chalk'); const spans = []; const fe = tl.edits?.folk?.[sc.index];
      if (fe) { if (fe.kind && fe.kind !== 'none') spans.push([sc.start, sc.end, fe.kind]); }
      else { const cr = (sc.events || []).filter((e) => e.kind === 'crowd').sort((p, q) => p.t0 - q.t0); cr.forEach((e, i) => { const fo = folkFromCrowd(e, tl.bean, chalkBg); if (fo) spans.push([e.t0, i + 1 < cr.length ? cr[i + 1].t0 : sc.end, fo.kind]); }); }
      const dec = decorOf(sc);
      for (const [a, b, kind] of spans) { const d = Math.max(0.5, b - a + 0.4);
        if (kind === 'guests') { put(fadeIO(babble(d, { voices: 9, f0: 165, rate: 4.4 })), a, 0.15 * SS); put(fadeIO(claps(d, 10)), a, 0.16 * SS, 0.6); if (dec === 'wedding') put(fadeIO(dhol(d)), a, 0.16 * SS, 0.6); }
        else if (kind === 'class') put(fadeIO(babble(d, { voices: 10, f0: 290, rate: 6, talk: 1.3, spread: 0.3 })), a, 0.16 * SS, 2.2);
        else if (kind === 'bazaar') { put(fadeIO(babble(d, { voices: 10, f0: 150, rate: 4.2, talk: 0.9 })), a, 0.16 * SS); for (let x = a + 1 + rnd() * 2; x < b - 1; x += 4 + rnd() * 4) put(vendor(), x, 0.1 * SS); for (let x = a + 3 + rnd() * 3; x < b - 0.5; x += 7 + rnd() * 6) put(rnd() < 0.5 ? cycleBell() : horn(1), x, 0.05 * SS); }
        else if (kind === 'garba') { put(fadeIO(garbaMusic(d)), a, 0.4 * SS, 0.6); put(fadeIO(claps(d, 6, true)), a, 0.05 * SS, 0.6); }
        else if (kind === 'traffic') { for (let x = a + 0.3; x < b - 0.6; x += 1.8 + rnd() * 2.2) { const L = 2.6 + rnd(); const e2 = rnd() < 0.5 ? smallEngine(L) : engine(L, 1.2); for (let i = 0; i < e2.length; i++) e2[i] *= Math.sin(Math.PI * i / e2.length) ** 2; put(e2, x, 0.16 * SS); } for (let x = a + 1.5 + rnd() * 2; x < b - 0.5; x += 4 + rnd() * 5) put(horn(rnd() < 0.5 ? 1 : 0), x, 0.07 * SS); }
        else put(fadeIO(babble(d, { voices: 7, f0: 160, rate: 4, talk: 0.6 })), a, ['cheer', 'clap'].includes(kind) ? 0.09 * SS : 0.06 * SS); }
      if (dec && !(sc.events || []).some((e) => e.kind === dec)) { const a = sc.start, b = sc.end, d = b - a + 0.4;
        if (dec === 'diwali') for (let x = a + 1.5 + rnd() * 2; x < b - 1; x += 4 + rnd() * 5) put(popWhistle(), x, 0.09 * SS);
        else if (dec === 'holi') { put(fadeIO(dhol(d)), a, 0.12 * SS, 0.6); put(fadeIO(cheer(d)), a, 0.03 * SS); }
        else if (dec === 'wedding' && !spans.some((p) => p[2] === 'guests')) put(fadeIO(shehnai(d)), a, 0.12 * SS, 0.6);
        else if (dec === 'navratri' && !spans.some((p) => p[2] === 'garba')) put(fadeIO(garbaMusic(d)), a, 0.22 * SS, 0.6);
        else if (dec === 'ganesh') { put(fadeIO(dhol(d)), a, 0.12 * SS, 0.6); for (let x = a + 1; x < b - 1; x += 6 + rnd() * 4) put(templeBell(1.5), x, 0.12 * SS); }
        else if (dec === 'christmas') put(fadeIO(jingle(d)), a, 0.18 * SS, 0.6);
        else if (dec === 'eid' || dec === 'rakhi') put(fadeIO(shehnai(d)), a, 0.06 * SS, 0.6); }
      // rain / storm / wind / snow of the scene (thunder at the lightning)
      const d = sc.end - sc.start + 0.6; const wv = sc.weather;
      if (wv === 'rain' || wv === 'storm') { const indoor = !!(bi.builder && !bi.builder.out); const r_ = rainLoop(d, wv === 'storm'); if (indoor) lowpass(r_, 0.25); add(mix, fadeIO(r_, 0.6), sc.start - 0.3, (wv === 'storm' ? 0.22 : 0.16) * (indoor ? 0.7 : 1) * SS); if (wv === 'storm') for (const x of thunderTimes(sc)) add(mix, thunder(), x + 0.35, 0.55 * SS); }
      if (['wind', 'storm', 'snow', 'fog'].includes(wv)) add(mix, fadeIO(windLoop(d), 0.6), sc.start - 0.3, (wv === 'fog' ? 0.08 : 0.12) * SS); }
  }
  const clean = MX.clean !== false; const pre = clean ? mix.slice() : null; /* v1.51 clean sound: only your dialogue, your music and the sounds you add yourself */
  // v1.54.16 room tone: a very soft air bed indoors so silence never sounds dead
  for (const sc of tl.scenes) { const bi = tl.backgrounds?.[sc.background] || {}; const indoor = /room|home|house|office|class|court|shop|cafe|kitchen|hospital|station|jail|bed|hall|indoor/i.test(`${bi.place || ''} ${(bi.tags || []).join(' ')} ${bi.name || ''} ${sc.location || ''}`) || (sc.location === 'haveli' && !bi.place); if (!indoor) continue;
    const k = Math.ceil((sc.end - sc.start) * SR), o = new Float32Array(k); let a = 0; for (let i = 0; i < k; i++) { a += 0.01 * (noise() - a); o[i] = a * Math.min(1, i / SR / 0.5, (k - i) / SR / 0.5); } add(mix, o, sc.start, 0.12); }
  // ambience per scene
  for (const sc of tl.scenes) {
    const d = sc.end - sc.start + 0.6; const fade = (x) => { for (let i = 0; i < x.length; i++) { const tt = i / SR; x[i] *= Math.min(1, tt / 0.6, (x.length / SR - tt) / 0.6); } return x; };
    if (sc.weather === 'underwater') add(mix, fade(bubbles(d)), sc.start - 0.3, 0.3);
    for (const e of sc.events || []) if (e.kind === 'gesture' && e.name === 'shock' && /horror|thriller|crime|mystery/.test(mood)) add(mix, heartbeat(), e.t0, 0.5);
    for (const e of sc.events || []) if (e.kind === 'gesture' && e.name === 'gavel') add(mix, gavel(), e.t0 + 0.25, 0.7);
    for (const e of sc.events || []) { if (e.kind !== 'gesture') continue; const d = e.t1 - e.t0;
      if (e.name === 'cook') add(mix, sizzle(d), e.t0, 0.12); if (e.name === 'chop') add(mix, chopSnd(d), e.t0, 0.35); if (e.name === 'sweep') add(mix, sweepSnd(d), e.t0, 0.18);
      if (e.name === 'aarti') add(mix, templeBell(d), e.t0, 0.5); if (e.name === 'knock') add(mix, knockSnd(), e.t0 + 0.2, 0.7); if (e.name === 'dance') add(mix, dhol(d), e.t0, 0.5); if (e.name === 'type') add(mix, typing(d), e.t0, 0.25); }
    if (tl.backgrounds?.[sc.background]?.seats?.some((m) => m.type === 'cell')) add(mix, clank(), sc.start + 0.3, 0.4);
  }
  // editor: sound effects dropped on the timeline (library files or built-in sounds)
  const GEN = { door: () => door(), knock: () => knockSnd(), thud: () => thud(), whoosh: () => whoosh(), sting: () => sting(), slap: () => slapSnd(), boom: () => boom(), bark: () => bark(), meow: () => meow(), cheer: () => cheer(3), clank: () => clank(), gavel: () => gavel(), click: () => metalClick(), screech: () => screech(), brake: () => brake(), cardoor: () => carDoor(true), heartbeat: () => heartbeat(), step: () => step(), thunder: () => thunder(), bell: () => templeBell(2), boing: () => boing(), dhandhan: () => dhanDhan(), laugh: () => laughTrack(2.4), ding: () => ding(), crickets: () => scale(crickets(3), 0.45), wahwah: () => wahWah(), tadaa: () => scale(tadaa(), 0.8), pop: () => popSnd(), alarm: (d) => alarmSnd(d || 4), hum: (d) => humSnd(d || 6), paper: () => paperSnd(), hit: () => tenseHit(), scratch: () => scratchSnd(), slide: () => slideWhistle(true), slidedown: () => slideWhistle(false) };
  for (const c of tl.cues || []) if (c.kind === 'gen' && GEN[c.name]) add(mix, GEN[c.name](c.dur), c.t, c.gain || 0.85); // [SFX: …] from the script
  for (const x of MX.sfxList || []) { let buf = null; if (x.gen && GEN[x.gen]) buf = GEN[x.gen](); else if (x.file) { try { const w = readWav(x.file); const r = w.rate / SR; buf = new Float32Array(Math.floor(w.samples.length / r)); for (let i = 0; i < buf.length; i++) buf[i] = w.samples[Math.floor(i * r)]; } catch {} } if (buf) add(mix, buf, x.t, 0.8 * (Number(x.vol) || 1)); }
  const roomTone = (g) => { for (const sc of tl.scenes) { const place = tl.backgrounds?.[sc.background]?.place; const a = place ? stageAmbience(PLACE_AMB[place] || 'street', sc.time_of_day === 'night', sc.end - sc.start + 0.6) : ambience(sc.location, sc.time_of_day, sc.end - sc.start + 0.6); for (let i = 0; i < a.length; i++) { const t = i / SR; a[i] *= 0.18 * g * Math.min(1, t / 0.6, (a.length / SR - t) / 0.6); } add(mix, a, sc.start - 0.3); } }; if (!clean) roomTone(1);
  // v1.31 footsteps for the editor's own walks (timed by walking style), volume from Life & motion
  const FOOT = Math.max(0, Number(tl.edits?.life?.foot ?? 1)); { const GAP = { sneak: [0.75, 0.35], march: [0.42, 1.4], angry: [0.42, 1.4], tired: [0.62, 0.8], skip: [0.36, 1], happy: [0.45, 1], robot: [0.5, 1.2], brisk: [0.4, 1.1], stroll: [0.6, 0.8], limp: [0.7, 1] };
    if (FOOT > 0) for (const w of tl.edits?.walks || []) { const sc = tl.scenes[w.scene]; if (!sc) continue; const t0 = sc.start + (Number(w.at) || 0), t1 = t0 + Math.max(0.4, Number(w.dur) || 2); const [g, v] = w.run ? [0.3, 1.3] : GAP[w.style] || [0.52, 1]; for (let t = t0 + 0.1; t < t1 - 0.05; t += g) add(mix, step(), t, 0.32 * v * FOOT); } }
  // effects
  if (!tl._part) add(mix, sting(), 0.2, 0.9); /* only at the very start of the movie */
  for (const c of tl.cues) {
    if (c.kind === 'scene' && c.t > 4) add(mix, whoosh(), c.t - 0.5, 0.25);
    if (c.kind === 'door' && c.location !== 'street' && c.location !== 'park' && c.location !== 'forest' && c.location !== 'alley') add(mix, door(), c.t, 0.6);
    if (c.kind === 'walk' || c.kind === 'run') { const gap = c.kind === 'run' ? 0.3 : 0.52; for (let t = c.t; t < c.t1; t += gap) add(mix, step(), t, (c.kind === 'run' ? 0.45 : 0.32) * FOOT); }
    if (c.kind === 'siren') add(mix, siren(c.t1 - c.t, c.amb), c.t, 0.13);
    if (c.kind === 'engine') add(mix, engine(c.t1 - c.t), c.t, 0.3);
    if (c.kind === 'chase_car') { const d = c.t1 - c.t; add(mix, engine(d + 0.4, 1.6), c.t, 0.38); add(mix, engine(d + 0.4, 1.3), c.t + 0.2, 0.25); if (c.police) add(mix, siren(d + 0.3), c.t, 0.16); }
    if (c.kind === 'chase_foot') for (let t = c.t; t < c.t1; t += 0.16) add(mix, step(), t, 0.4);
    if (c.kind === 'screech') add(mix, screech(), c.t, 0.32);
    if (c.kind === 'brake') add(mix, brake(), c.t, 0.3);
    if (c.kind === 'car_door') add(mix, carDoor(false), c.t, 0.5);
    if (c.kind === 'car_door_close') add(mix, carDoor(true), c.t, 0.7);
    if (c.kind === 'cuff') add(mix, metalClick(), c.t, 0.8);
    if (c.kind === 'gavel') add(mix, gavel(), c.t, 0.7);
    if (c.kind === 'clank') add(mix, clank(), c.t, 0.5);
    if (c.kind === 'grab' || c.kind === 'fall') add(mix, thud(), c.t, 0.6);
    if (c.kind === 'hit') add(mix, hitSnd(), c.t, 0.55);
    if (c.kind === 'garba') add(mix, garbaMusic(c.t1 - c.t), c.t, 0.55); if (c.kind === 'jingle') add(mix, jingle(c.t1 - c.t), c.t, 0.8); if (c.kind === 'ride') add(mix, c.vkind === 'plane' ? hum(c.t1 - c.t) : trainSnd(c.t1 - c.t, false), c.t, c.vkind === 'plane' ? 0.3 : 0.2); if (c.kind === 'eidcheer') add(mix, cheer(c.t1 - c.t), c.t, 0.08);
    if (c.kind === 'heli') add(mix, heli(c.t1 - c.t), c.t, 0.45); if (c.kind === 'jet') add(mix, jet(c.t1 - c.t), c.t, 0.4);
    if (c.kind === 'holi') { const d = c.t1 - c.t; add(mix, dhol(d), c.t, 0.4); add(mix, cheer(d), c.t, 0.12); }
    if (c.kind === 'diwali') for (let x = c.t + 0.4; x < c.t1 - 1; x += 1.3) add(mix, popWhistle(), x, 0.3);
    if (c.kind === 'anaar') add(mix, hiss(c.t1 - c.t), c.t, 0.35); if (c.kind === 'bang') add(mix, boom(), c.t, 0.6); if (c.kind === 'bday') { add(mix, bdaySong(c.t1 - c.t), c.t, 1.0); add(mix, cheer(c.t1 - c.t), c.t, 0.06); }
    if (c.kind === 'kick') add(mix, thud(), c.t, 0.5); if (c.kind === 'chatter') add(mix, chatter(), c.t, 0.5); if (c.kind === 'roar') add(mix, roar(), c.t, 0.7);
    if (c.kind === 'fire') add(mix, crackle((c.t1 || c.t + 5) - c.t), c.t, 0.3); if (c.kind === 'boom') add(mix, boom(), c.t, 1.0);
    if (c.kind === 'train') add(mix, trainSnd(c.t1 - c.t, c.horn), c.t, 0.45); if (c.kind === 'paddle') add(mix, paddle(c.t1 - c.t), c.t, 0.35); if (c.kind === 'swim') add(mix, swimSnd(c.t1 - c.t), c.t, 0.35);
    if (c.kind === 'bat') add(mix, batHit(), c.t, 0.7); if (c.kind === 'kids') add(mix, cheer(c.t1 - c.t), c.t, 0.08); if (c.kind === 'chirps') add(mix, birds(c.t1 - c.t), c.t, 1.4);
    if (c.kind === 'bleat') add(mix, bleat(), c.t, 0.5); if (c.kind === 'meow') add(mix, meow(), c.t, 0.4); if (c.kind === 'trumpet') add(mix, trumpet(), c.t, 0.5);
    if (c.kind === 'moo') add(mix, moo(), c.t, 0.6); if (c.kind === 'neigh') add(mix, neigh(), c.t, 0.5); if (c.kind === 'bark') add(mix, bark(), c.t, 0.55);
    if (c.kind === 'hooves') add(mix, hooves(c.t1 - c.t, c.run), c.t, 0.3); if (c.kind === 'bell') add(mix, cycleBell(), c.t + 0.2, 0.6); if (c.kind === 'engine_small') add(mix, smallEngine(c.t1 - c.t), c.t, 0.3);
    if (c.kind === 'baraat') { const d = c.t1 - c.t; add(mix, dhol(d), c.t, 0.55); add(mix, shehnai(d), c.t, 0.5); add(mix, cheer(d), c.t, 0.12); }
    if (c.kind === 'slap') add(mix, slapSnd(), c.t, 0.8);
    if (c.kind === 'heartbeat') for (let x = c.t; x < c.t1; x += 0.85) { add(mix, thud(), x, 0.45); add(mix, thud(), x + 0.22, 0.3); }
    if (c.kind === 'dreamhum') { const d = c.t1 - c.t, n = Math.floor(d * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) { const tt = i / SR; o[i] = (Math.sin(2 * Math.PI * 110 * tt) * 0.5 + Math.sin(2 * Math.PI * 164.8 * tt) * 0.3 + Math.sin(2 * Math.PI * 220.5 * tt) * 0.2) * Math.min(1, tt / 0.8, (d - tt) / 0.8) * 0.35; } add(mix, o, c.t, 0.5); }
    if (c.kind === 'whoosh2') add(mix, whoosh(), c.t, 0.5);
    if (c.kind === 'swish') { const o = new Float32Array(Math.floor(0.35 * SR)); let f = 0; for (let i = 0; i < o.length; i++) { f += 0.3 * (noise() - f); o[i] = f * Math.sin(Math.PI * i / o.length) ** 2; } add(mix, o, c.t, 0.5); }
    if (c.kind === 'cheer' && c.angry) add(mix, cheer(c.t1 - c.t), c.t, 0.22);
    if (c.kind === 'snore') add(mix, snore(c.t1 - c.t), c.t, 0.35);
    if (c.kind === 'sit' || c.kind === 'stand') { const s = new Float32Array(Math.floor(0.3 * SR)); for (let i = 0; i < s.length; i++) s[i] = noise() * Math.sin(Math.PI * i / s.length); add(mix, lowpass(s, 0.1), c.t + 0.3, 0.25); }
  }
  if (clean) { mix.set(pre); for (const c of tl.cues || []) if (c.kind === 'gen' && GEN[c.name]) add(mix, GEN[c.name](c.dur), c.t, c.gain || 0.85);
    for (const x of MX.sfxList || []) { let buf = null; if (x.gen && GEN[x.gen]) buf = GEN[x.gen](); else if (x.file) { try { const w = readWav(x.file); const r = w.rate / SR; buf = new Float32Array(Math.floor(w.samples.length / r)); for (let i = 0; i < buf.length; i++) buf[i] = w.samples[Math.floor(i * r)]; } catch {} } if (buf) add(mix, buf, x.t, 0.8 * (Number(x.vol) || 1)); } }
  /* v1.77 Finishing panel: a soft room / street sound and footsteps also with clean sound, so no part of the video is dead silent */
  if (clean) { const RT = Math.max(0, Math.min(2, Number(FIN.room) || 0)), ST = Math.max(0, Math.min(2, Number(FIN.steps) || 0)); if (RT > 0) { roomTone(RT * 0.8); const h = new Float32Array(n); let y = 0; for (let i = 0; i < n; i++) { y += 0.02 * (noise() - y); h[i] = y; } add(mix, h, 0, 0.035 * RT); }
    if (ST > 0) for (const c of tl.cues || []) { const gap = { walk: 0.52, run: 0.3, chase_foot: 0.16 }[c.kind]; if (gap) for (let t = c.t; t < c.t1; t += gap) add(mix, step(), t, (c.kind === 'walk' ? 0.34 : 0.45) * ST); if (c.kind === 'door' && !/^(street|park|forest|alley)$/.test(c.location || '')) add(mix, door(), c.t, 0.35 * ST); } }
  if (base) for (let i = 0; i < n; i++) mix[i] = base[i] + (mix[i] - base[i]) * fvol;
  let m = 1e-6; for (const v of mix) m = Math.max(m, Math.abs(v)); const LD = FIN.loud == null ? -14 : Number(FIN.loud); /* -14 = YouTube, 0 = as it is */ if (LD < 0) toLoudness(mix, SR, LD); else { const g = Math.min(1, 0.9 / m); for (let i = 0; i < n; i++) mix[i] *= g; }
  writeWav(outFile, [mix], SR);
}

// long movies (up to 2 hours): mix in parts of about 10 minutes (cut at scene changes) so memory stays small, then join
export function mixAuto(tl, mood, outFile) {
  if (tl.duration <= 900) return mixAll(tl, mood, outFile);
  const parts = []; let a = 0;
  for (const sc of tl.scenes) if (sc.start - a >= 600) { parts.push([a, sc.start]); a = sc.start; }
  parts.push([a, tl.duration]);
  const files = [];
  parts.forEach(([t0, t1], i) => {
    const inPart = (t) => t >= t0 - 1e-6 && t < t1 - 1e-6; const sh = (o, keys) => { const c = { ...o }; for (const k of keys) if (typeof c[k] === 'number') c[k] -= t0; return c; };
    const sub = { ...tl, _part: i > 0, duration: t1 - t0,
      lines: tl.lines.filter((l) => inPart(l.start)).map((l) => sh(l, ['start', 'end'])),
      scenes: tl.scenes.filter((sc) => inPart(sc.start)).map((sc) => ({ ...sh(sc, ['start', 'end']), events: (sc.events || []).map((e) => sh(e, ['t0', 't1'])) })),
      cues: (tl.cues || []).filter((c) => inPart(c.t)).map((c) => sh(c, ['t', 't1'])), mix: { ...(tl.mix || {}), sfxList: (tl.mix?.sfxList || []).filter((x) => inPart(x.t)).map((x) => sh(x, ['t'])) } };
    const f = outFile.replace(/\.wav$/i, `.part${i}.wav`); mixAll(sub, mood, f); files.push(f);
  });
  // join the parts (same format: 16-bit mono) into one WAV
  const datas = files.map((f) => { const b = fs.readFileSync(f); let p = 12; while (p + 8 <= b.length) { const id = b.toString('ascii', p, p + 4), sz = b.readUInt32LE(p + 4); if (id === 'data') return b.subarray(p + 8, p + 8 + sz); p += 8 + sz + (sz & 1); } return Buffer.alloc(0); });
  const total = datas.reduce((n, d) => n + d.length, 0); const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + total, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(total, 40);
  const fd = fs.openSync(outFile, 'w'); fs.writeSync(fd, h); for (const d of datas) fs.writeSync(fd, d); fs.closeSync(fd);
  for (const f of files) fs.rmSync(f, { force: true });
}
