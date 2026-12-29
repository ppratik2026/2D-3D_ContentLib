// v1.77 the finished MP4 is looked at once more, like a viewer would: is it loud enough, is there a hole in the sound, is the picture black
// or too dark, is the head of the person talking cut off. Nothing is changed here — the findings are shown with a one-click fix.
import { spawn } from 'node:child_process';
import { lufs } from './loudness.mjs';
import { darkAt } from '../app/render/compose.js';

const RATE = 24000;
function raw(ff, args, onData) { return new Promise((ok, bad) => { const p = spawn(ff, ['-v', 'error', ...args, '-'], { windowsHide: true }); let err = ''; p.stdout.on('data', onData); p.stderr.on('data', (d) => { if (err.length < 4000) err += d; }); p.on('error', bad); p.on('close', (c) => (c === 0 ? ok() : bad(new Error(err.trim().slice(-300) || 'ffmpeg ' + c)))); }); }
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const spans = (list, step, join) => { const out = []; for (const t of list) { const l = out[out.length - 1]; if (l && t - l[1] <= join) l[1] = t + step; else out.push([t, t + step]); } return out; };

// heads: [{ t, char, x, y }] where the head of the person talking is on the picture (0–1), measured while the video was made (optional)
export async function checkMp4({ ffmpegPath, file, tl = {}, heads = [], names = {} }) {
  const issues = []; const add = (kind, t, t1, title, text) => issues.push({ kind, t: +t.toFixed(2), t1: +t1.toFixed(2), title, text });
  // ---- sound
  const bufs = []; await raw(ffmpegPath, ['-i', file, '-map', '0:a:0?', '-ac', '1', '-ar', String(RATE), '-f', 's16le'], (d) => bufs.push(d));
  const B = Buffer.concat(bufs); const n = B.length >> 1; const x = new Float32Array(n); let peak = 0; for (let i = 0; i < n; i++) { const v = B.readInt16LE(i * 2) / 32768; x[i] = v; const a = Math.abs(v); if (a > peak) peak = a; }
  const L = n > RATE ? lufs(x, RATE) : -Infinity; const want = Number(tl.edits?.finish?.loud ?? -14);
  if (!Number.isFinite(L)) add('mute', 0, 0, 'No sound', 'the video has no sound at all');
  else if (L < (want < 0 ? Math.min(-16.5, want - 2.5) : -20)) add('quiet', 0, 0, 'Sound is low', `${L.toFixed(1)} LUFS — YouTube plays videos at about -14, so this one sounds quieter than others`);
  if (Number.isFinite(L)) { const H = RATE / 10; const q = []; for (let i = 0; i + H <= n; i += H) { let s = 0; for (let j = i; j < i + H; j++) s += x[j] * x[j]; if (Math.sqrt(s / H) < 0.0012) q.push(i / RATE); }
    const end = n / RATE; for (const [a, b] of spans(q, 0.1, 0.15)) if (b - a >= 1.5 && a > 0.3 && b < end - 0.6) add('silence', a, b, 'Complete silence', `${(b - a).toFixed(1)} s with no sound at all — feels like the sound broke`); }
  // ---- picture (one small grey picture per second; every frame is read, because a key frame often sits right in a fade between two scenes)
  const W = 64, HH = 36, F = W * HH; let left = Buffer.alloc(0); const lum = [], sd = [];
  await raw(ffmpegPath, ['-i', file, '-map', '0:v:0', '-an', '-vf', `fps=1:round=down,scale=${W}:${HH}:flags=area,format=gray`, '-f', 'rawvideo'], (d) => { left = left.length ? Buffer.concat([left, d]) : d; while (left.length >= F) { let s = 0, s2 = 0; for (let i = 0; i < F; i++) { const v = left[i]; s += v; s2 += v * v; } const m = s / F; lum.push(m); sd.push(Math.sqrt(Math.max(0, s2 / F - m * m))); left = left.subarray(F); } });
  const sceneOf = (t) => (tl.scenes || []).find((s) => t >= s.start && t < s.end); const black = [], dark = [];
  const total = tl.duration || lum.length; lum.forEach((m, t) => { if (t < 1 || t > total - 2.5) return; if (m < 6 && sd[t] < 4) black.push(t); else if (m < 24) { const sc = sceneOf(t); if (sc && darkAt(tl, sc, t) > 0.3 && m >= 12) return; /* dark on purpose, still readable */ dark.push(t); } });
  for (const [a, b] of spans(black, 1, 1.5)) if (b - a >= 2) add('black', a, b, 'Black picture', `${b - a} s with nothing to see`);
  for (const [a, b] of spans(dark, 1, 2.5)) if (b - a >= 3) add('dark', a, b, 'Too dark', `${b - a} s are so dark that faces are hard to see on a phone`);
  // ---- heads
  for (const h of heads) if (h.y < 0.05 || h.y > 0.97 || h.x < 0.02 || h.x > 0.98) add('head', h.t, h.t1 ?? h.t + 1, 'Head cut off', `${names[h.char] || h.char} talks, but the head is outside the picture`);
  issues.sort((a, b) => a.t - b.t); const cap = {}; const list = issues.filter((i) => (cap[i.kind] = (cap[i.kind] || 0) + 1) <= 12);
  return { when: new Date().toISOString(), lufs: Number.isFinite(L) ? +L.toFixed(1) : null, peak: +(20 * Math.log10(Math.max(1e-5, peak))).toFixed(1), bright: lum.length ? Math.round(lum.reduce((p, c) => p + c, 0) / lum.length) : null, seconds: +(n / RATE).toFixed(1), heads: heads.length, issues: list };
}
export const qcLine = (q) => (!q ? '' : q.issues.length ? `⚠ ${q.issues.length} thing${q.issues.length > 1 ? 's' : ''} to look at: ${[...new Set(q.issues.map((i) => i.title.toLowerCase()))].join(', ')} (first at ${mmss(q.issues[0].t)})` : `✓ Checked: sound ${q.lufs} LUFS, no silence, picture and heads fine`);
// the moments to look at: the middle of each spoken line (at most `max`, spread over the video)
export function headTimes(tl, max = 240) { const L = (tl.lines || []).filter((l) => l.char && l.char !== 'narrator' && l.end > l.start); const k = Math.max(1, Math.ceil(L.length / max)); return L.filter((_, i) => i % k === 0).map((l) => ({ t: +((l.start + l.end) / 2).toFixed(2), t0: l.start, t1: l.end, char: l.char })); }
