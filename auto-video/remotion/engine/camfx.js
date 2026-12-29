// Shared camera helpers (2D + 3D engines, compositor): which shot is on screen, speed (slow motion / ramp / freeze),
// how each scene starts (transition), and the match cut (the new scene opens with the same framing as the last shot).
const DREAM = /\b(dream|dreams|dreaming|flashback|sapn[aeo]|khwab|khwaab|years ago|saal pehle|bachpan me|yaad aaya|imagin)/i; /* v1.54.17 into and out of a dream / flashback: ripple */
const dreamy = (sc) => !!sc && DREAM.test(`${sc.summary || ''} ${sc.title || ''}`);
export function transIn(tl, i) { return tl.edits?.trans?.[i] ?? tl.scenes?.[i]?.trans ?? ((tl.edits?.life?.autoDream ?? 1) > 0 && (dreamy(tl.scenes?.[i]) || dreamy(tl.scenes?.[i - 1])) ? 'dream' : null) ?? tl.transDefault ?? 'fade'; }
export const shotKey = (x) => (+x.t0).toFixed(2);
// v1.53 the app's automatic camera shots (close-ups on who speaks…) — none when the user turned Auto camera off; minus the ones deleted in the editor
/* v1.57 camera style for the automatic shots: auto (as made), calm (only wide + two-person, no close-ups), talk (close-up on whoever talks), drama (over-the-shoulder instead of two-person, close-ups on reactions) */
export const CAM_STYLES = { auto: 'Auto (as made)', calm: 'Calm: wide + two-person only', talk: 'Close-up on who talks', drama: 'Drama: shoulder shots + reactions' };
export function styleShot(tl, x) { const st = tl.edits?.camStyle; if (!st || st === 'auto' || !x) return x; const who = x.char;
  if (st === 'calm') return x.type === 'cu' || x.type === 'ots' || x.type === 'react' ? { ...x, type: who && x.listener ? 'two' : 'wide' } : x;
  if (st === 'talk') return who && x.type !== 'wide' ? { ...x, type: 'cu' } : x;
  if (st === 'drama') return x.type === 'two' && who && x.listener ? { ...x, type: 'ots' } : x;
  return x; }
import { bigLines } from './drama.js';
const PLAIN = new Set(['wide', 'two', 'speaker', 'ots', 'cu', 'react']); const BS = new WeakMap();
// v1.78 big moments: the camera goes slowly nearer to the speaker, then shows who hears it (never over a camera the script or you chose)
function withBig(tl, L) { if (!(Number(tl.edits?.finish?.drama) > 0) || tl.edits?.camStyle === 'calm') return L; const B = bigLines(tl); if (!B.length) return L; const c = BS.get(tl); if (c && c.B === B && c.S === tl.shots && c.n === (tl.shots || []).length && !tl.edits?.hideShots?.length && !tl.edits?.camStyle) return c.out;
  const add = B.flatMap((b) => b.shots).filter((s) => !(tl.shots || []).some((x) => x.t0 < s.t1 - 0.05 && x.t1 > s.t0 + 0.05 && (x.speed || !PLAIN.has(x.type)))); const out = add.length ? [...L, ...add] : L; BS.set(tl, { B, S: tl.shots, n: (tl.shots || []).length, out }); return out; }
export function autoShots(tl) { return withBig(tl, autoShots0(tl)); }
function autoShots0(tl) { if (tl.edits?.autoCam === false) return []; const hid = tl.edits?.hideShots; const L = hid?.length ? (tl.shots || []).filter((x) => !hid.includes(shotKey(x))) : tl.shots || []; return tl.edits?.camStyle && tl.edits.camStyle !== 'auto' ? L.map((x) => styleShot(tl, x)) : L; }
export function rawShot(tl, t) { let s = null; for (const x of autoShots(tl)) if (t >= x.t0 && t < x.t1) s = x; for (const x of tl.edits?.cams || []) if (t >= x.t0 && t < x.t1) s = x; return s; }
export function shotAt(tl, t) { if (tl._forceWide) return { type: 'wide' };
  const S = tl.scenes || []; for (let i = 1; i < S.length; i++) { const sc = S[i]; if (t < sc.start || t >= sc.start + 1.6) continue; if (transIn(tl, i) !== 'match') break; // match cut: copy the last framing of the previous scene
    const own = rawShot(tl, t); if (own && own.t0 > sc.start + 0.05) break; const prev = rawShot(tl, sc.start - 0.05); if (!prev || prev.type === 'wide') break;
    const pc = S[i - 1].cast || [], nc = (sc.cast || []).filter((c) => c !== 'narrator'); const k = pc.filter((c) => c !== 'narrator').indexOf(prev.char); const ch = nc[Math.max(0, k)] || nc[0];
    return { ...prev, t0: sc.start, t1: sc.start + 1.6, char: ch, listener: nc.find((c) => c !== ch), move: 'cut' }; }
  return rawShot(tl, t) || { type: 'wide' }; }
// visual time: slow motion, speed ramp and freeze frame bend the picture's clock inside one shot (sound stays normal)
export function warpTime(tl, t) { if (tl._forceWide) return t; const s = rawShot(tl, t); if (!s || !s.speed || !(s.t1 > s.t0)) return t; const a = s.t0, L = s.t1 - s.t0, u = Math.min(1, Math.max(0, (t - a) / L));
  if (s.speed === 'slow') return a + (t - a) * 0.4;
  if (s.speed === 'superslow') return a + (t - a) * 0.2;
  if (s.speed === 'freeze') return a + Math.min(t - a, Math.min(0.6, L * 0.3));
  if (s.speed === 'ramp') { const g = u < 0.3 ? u * 1.6 : u < 0.7 ? 0.48 + (u - 0.3) * 0.3 : 0.6 + (u - 0.7) * (0.4 / 0.3); return a + g * L; } // fast → slow → fast, ends on time
  return t; }
