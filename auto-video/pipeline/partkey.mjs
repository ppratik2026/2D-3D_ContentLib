// v1.57 re-render only what changed: a finished video is drawn in parts that follow the scenes. Each part gets a key made from
// everything that can change its pictures (its scenes and their neighbours, their lines, their edits, the video-wide settings, the files they use
// and the render code itself). A part whose key was drawn before is taken from the cache instead of being drawn again.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { transIn } from '../remotion/engine/camfx.js';
import { bigLines } from '../remotion/engine/drama.js';

const MARGIN = 0.4; // seconds: lines, shots and camera moves this close to a part are counted in it too (a transition cover is 0.35 s)
const NO_PICTURE = new Set(['mix', 'voicesMap', 'voiceDir', 'subsPreset']); // sound / subtitles: added after the pictures
const NO_PICTURE_EDITS = new Set(['music', 'mix', 'subs', 'subsOn', 'big']); /* big: keyed by line, counted below as the big moments of the part */
const NO_PICTURE_FINISH = new Set(['loud', 'level', 'room', 'steps', 'lip', 'qc', 'space', 'flow']); // v1.77 Finishing: sound settings do not change the pictures
const num = (v) => v !== null && v !== '' && v !== undefined && Number.isFinite(+v);

// parts: one per scene; short scenes are joined until a part is at least minSec long; nothing is longer than maxF frames
export function partRanges(tl, N, fps, { minSec = 20, maxF = 3600 } = {}) {
  const cuts = [...new Set((tl.scenes || []).map((s) => Math.round((+s.start || 0) * fps)).filter((f) => f > 0 && f < N))].sort((x, y) => x - y);
  const edges = [0, ...cuts, N]; const out = []; let a = 0;
  for (let i = 1; i < edges.length; i++) { const b = edges[i]; if (b - a < minSec * fps && b < N) continue; for (let s = a; s < b; s += maxF) out.push([s, Math.min(b, s + maxF)]); a = b; }
  if (out.length > 1) { const [la, lb] = out[out.length - 1]; if (lb - la < 3 * fps) { out.pop(); out[out.length - 1][1] = lb; } } /* a tiny last piece joins the one before */
  return out;
}

function filt(v, scIdx, t0, t1) {
  if (Array.isArray(v)) {
    if (!v.length) return v;
    const objs = v.every((x) => x && typeof x === 'object' && !Array.isArray(x));
    if (objs && v.every((x) => num(x.scene))) return v.filter((x) => scIdx.has(+x.scene));
    if (objs && v.every((x) => num(x.t0) && num(x.t1))) return v.filter((x) => +x.t0 < t1 && +x.t1 > t0);
    if (objs && v.every((x) => num(x.start) && num(x.end))) return v.filter((x) => +x.start < t1 && +x.end > t0);
    return v;
  }
  if (v && typeof v === 'object') { const ks = Object.keys(v); if (ks.length && ks.every((k) => /^\d+$/.test(k))) { const o = {}; for (const k of ks) if (scIdx.has(+k)) o[k] = v[k]; return o; } }
  return v;
}

export function partSnapshot(tl, a, b, fps) {
  const A = a / fps, B = b / fps, t0 = A - MARGIN, t1 = B + MARGIN; const S = tl.scenes || []; const idx = (s, i) => (num(s.index) ? +s.index : i);
  const own = S.map((s, i) => [s, i]).filter(([s]) => +s.start < B - 1e-6 && +s.end > A + 1e-6); const scIdx = new Set(own.map(([s, i]) => idx(s, i)));
  /* the cut at each end: the cover of the transition is drawn on both sides of it, so its kind matters; a match cut copies the last framing of the scene before */
  const first = own.length ? own[0][1] : -1, last = own.length ? own[own.length - 1][1] : -1; const edge = {};
  if (first > 0) { edge.in = transIn(tl, first); if (edge.in === 'match') scIdx.add(idx(S[first - 1], first - 1)); }
  if (last >= 0 && last + 1 < S.length) edge.out = transIn(tl, last + 1);
  const snap = { __edge: edge }; { const B_ = bigLines(tl).filter((b) => scIdx.has(+b.sc)).map((b) => [b.id, b.kind, b.listener]); if (B_.length) snap.__big = B_; }
  for (const [k, v] of Object.entries({ ...tl, edits: tl.edits || {} })) { /* no edits yet = empty edits */
    if (NO_PICTURE.has(k)) continue;
    if (k === 'scenes') snap.scenes = S.filter((s, i) => scIdx.has(idx(s, i)));
    else if (k === 'lines') snap.lines = (v || []).filter((l) => (num(l.scene) && scIdx.has(+l.scene)) || (+l.start < t1 && +l.end > t0)).map((l) => { const { file, ...r } = l; return r; });
    else if (k === 'edits') { const e = {}; for (const [ek, ev] of Object.entries(v || {})) if (!NO_PICTURE_EDITS.has(ek)) { const f = ek === 'finish' && ev ? Object.fromEntries(Object.entries(ev).filter(([q]) => !NO_PICTURE_FINISH.has(q))) : filt(ev, scIdx, t0, t1); if (f && typeof f === 'object' && !Object.keys(f).length) continue; /* an empty edit is the same as none */ e[ek] = f; } snap.edits = e; }
    else snap[k] = filt(v, scIdx, t0, t1);
  }
  snap.__range = [a, b];
  return snap;
}

// every picture / model / data file a part uses: its size and change time are part of the key (a background painted over, a character redrawn)
function fileStamps(snap, dataDir) {
  const seen = new Set(); const out = [];
  const walk = (v) => { if (typeof v === 'string') { if (/\.(png|jpe?g|webp|gif|svg|vrm|glb|gltf|fbx|json|mp4|webm)$/i.test(v) && !seen.has(v)) { seen.add(v); const f = path.resolve(dataDir, v.replace(/^av:\/\/data\//, '').replace(/^\/+/, '')); if (f.startsWith(path.resolve(dataDir))) { try { const st = fs.statSync(f); out.push([v, st.size, Math.round(st.mtimeMs)]); } catch { out.push([v, 0, 0]); } } } } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(snap); return out.sort((x, y) => (x[0] < y[0] ? -1 : 1));
}

export function partKey(tl, a, b, fps, { dataDir, codeHash = '' } = {}) {
  const snap = partSnapshot(tl, a, b, fps);
  const h = crypto.createHash('sha1'); h.update(codeHash); h.update(JSON.stringify(snap)); if (dataDir) h.update(JSON.stringify(fileStamps(snap, dataDir)));
  return h.digest('hex');
}

export function codeHashOf(files) { const h = crypto.createHash('sha1'); for (const f of files) { try { h.update(fs.readFileSync(f)); } catch { h.update('missing:' + f); } } return h.digest('hex').slice(0, 16); }

// the cache keeps the newest parts up to maxBytes
export function pruneCache(dir, maxBytes = 4e9) {
  let list = []; try { list = fs.readdirSync(dir).filter((f) => f.endsWith('.mp4')).map((f) => { const p = path.join(dir, f); const st = fs.statSync(p); return { p, size: st.size, t: st.mtimeMs }; }); } catch { return; }
  list.sort((x, y) => y.t - x.t); let sum = 0; for (const x of list) { sum += x.size; if (sum > maxBytes) { try { fs.unlinkSync(x.p); } catch {} } }
}
