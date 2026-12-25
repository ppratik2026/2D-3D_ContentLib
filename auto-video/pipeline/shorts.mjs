// YouTube Shorts / Reels from a finished video: 9:16 (1080×1920), 15–60 s, crop to the centre (or a chosen side)
// or the whole picture on a blurred background, big subtitles in the lower third and an optional title on top.
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { FONTS_DIR } from './subs.mjs';

const tc = (s) => { s = Math.max(0, s); const cs = Math.round(s * 100); return `${Math.floor(cs / 360000)}:${String(Math.floor(cs / 6000) % 60).padStart(2, '0')}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`; };
const clean = (t) => String(t || '').replace(/[{}\\]/g, '').replace(/\s*\n\s*/g, ' ').trim();
const escF = (p) => p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
const hex = (h) => { const x = String(h || '#ffffff').replace('#', '').padEnd(6, 'f'); return `&H00${x.slice(4, 6)}${x.slice(2, 4)}${x.slice(0, 2)}`.toUpperCase(); };

function loadSubs(folder) { try { return JSON.parse(fs.readFileSync(path.join(folder, 'subtitles.json'), 'utf8')); } catch { return { style: {}, lines: [] }; } }

// the most "alive" parts of the video: many lines, questions / shouts, strong emotions
export function suggest(folder, len = 45) {
  const { lines } = loadSubs(folder); if (!lines.length) return [];
  const hot = (l) => 1 + (/[!?]/.test(l.hinglish || l.english || '') ? 0.6 : 0) + (/angry|surprised|scared|shock|happy/.test(l.emotion || '') ? 0.8 : 0);
  const out = [];
  for (const [i, l] of lines.entries()) { const a = Math.max(0, l.start - 0.4), b = a + len; let sc = 0; for (const m of lines.slice(i)) { if (m.start >= b) break; sc += hot(m); } out.push({ start: +a.toFixed(1), score: sc, text: clean(l.hinglish || l.english || l.hindi).slice(0, 80) }); }
  out.sort((x, y) => y.score - x.score); const picked = []; for (const c of out) { if (picked.every((p) => Math.abs(p.start - c.start) > len)) picked.push(c); if (picked.length >= 5) break; }
  return picked.sort((x, y) => x.start - y.start);
}

function assFor({ lines, lang, start, dur, title, font, sv = {} }) {
  const F = font || (lang === 'hindi' ? 'Mukta' : 'Poppins'); const W = 1080, H = 1920; const k = Math.min(2, Math.max(0.6, Number(sv.size) || 1)), mv = Math.round(H * (1 - Math.min(0.92, Math.max(0.3, Number(sv.y) || 0.755)))), bs = sv.box ? '3,4,0' : '1,6,2'; /* v1.56.11 9:16 subtitle size / height / dark box */
  const head = ['[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${W}`, `PlayResY: ${H}`, 'WrapStyle: 0', 'ScaledBorderAndShadow: yes', '', '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Sub,${F},${Math.round(78 * k)},${hex('#ffffff')},${hex('#ffffff')},${sv.box ? '&H66000000' : '&H00000000'},&H64000000,-1,0,0,0,100,100,0,0,${bs},2,70,70,${mv},1`,
    `Style: Name,${F},${Math.round(56 * k)},${hex('#ffd166')},${hex('#ffd166')},&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,5,2,2,70,70,${mv + Math.round(130 * k)},1`,
    `Style: Title,${F},84,${hex('#ffd400')},${hex('#ffd400')},&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,7,3,8,60,60,170,1`,
    '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'];
  const ev = []; if (title) ev.push(`Dialogue: 0,${tc(0)},${tc(dur)},Title,,0,0,0,,${clean(title)}`);
  for (const l of lines) { const a = l.start - start, b = l.end - start; if (b <= 0 || a >= dur) continue; const txt = clean(lang === 'hindi' ? l.hindi : lang === 'english' ? l.english : l.hinglish);
    ev.push(`Dialogue: 0,${tc(a)},${tc(Math.min(dur, b))},Sub,,0,0,0,,${txt}`); if (l.char !== 'narrator' && l.name) ev.push(`Dialogue: 0,${tc(a)},${tc(Math.min(dur, b))},Name,,0,0,0,,${clean(l.name)}`); }
  return [...head, ...ev].join('\n');
}

// → path of the new short
// v1.54.62 'follow': the 9:16 window glides to whoever talks, starting a moment before their line. segs = [{ t0, t1, x }] (seconds from the short's start, x 0–1 on the 16:9 picture)
export const sourceOf = (folder, subs = true) => (fs.existsSync(path.join(folder, 'video_clean.mp4')) && subs ? path.join(folder, 'video_clean.mp4') : path.join(folder, 'final.mp4')); /* the clean copy has no intro / outro */
export function followPts(segs) { const F = (x) => Math.max(0, Math.min(1, (x - 0.158) / 0.684)); const S = (segs || []).filter((g) => g.x != null && isFinite(g.x)).sort((a, b) => a.t0 - b.t0); if (!S.length) return [[0, 0.5]];
  let cur = F(S[0].x); const pts = [[0, cur]];
  for (const g of S) { const tgt = F(g.x); if (Math.abs(tgt - cur) < 0.1) continue; const last = pts[pts.length - 1][0]; const ta = Math.max(last, g.t0 - 0.35), tb = Math.max(ta + 0.25, Math.min(g.t0 + 0.2, ta + 0.55)); pts.push([ta, cur], [tb, tgt]); cur = tgt; }
  return pts.map(([t, f]) => [+t.toFixed(3), +f.toFixed(4)]); }
export function followExpr(segs) { if (!(segs || []).some((g) => g.x != null && isFinite(g.x))) return '0.5'; const pts = followPts(segs);
  let e = pts[pts.length - 1][1].toFixed(3); for (let i = pts.length - 2; i >= 0; i--) { const [ta, fa] = pts[i], [tb, fb] = pts[i + 1]; const seg = tb - ta > 0.01 && Math.abs(fb - fa) > 0.001 ? `${fa.toFixed(3)}+(${(fb - fa).toFixed(3)})*(t-${ta.toFixed(2)})/${(tb - ta).toFixed(2)}` : fa.toFixed(3); e = `if(lt(t,${tb.toFixed(2)}),${seg},${e})`; }
  return e; }
// v1.54.66 a real 9:16 render (picture only, drawn at 1080×1920) + the video's sound + big 9:16 subtitles → shorts/vertical_full_follow.mp4
export async function verticalFromRaw({ ffmpegPath, folder, raw, onProgress = () => {} }) {
  const src = sourceOf(folder, true); const dir = path.join(folder, 'shorts'); fs.mkdirSync(dir, { recursive: true }); const out = path.join(dir, 'vertical_full_follow.mp4');
  const S = loadSubs(folder); const ass = path.join(dir, 'short.ass'); const dur = 36000; let sv = {}; try { sv = JSON.parse(fs.readFileSync(path.join(folder, 'timeline.json'), 'utf8')).edits?.render?.subV || {}; } catch {}
  fs.writeFileSync(ass, assFor({ lines: S.style?.off ? [] : S.lines /* v1.56.14 subtitles turned off stay off in the 9:16 video */, lang: S.style?.lang || 'hinglish', start: 0, dur, title: '', font: S.style?.font, sv }));
  const total = Number(S.duration) || 0;
  await new Promise((ok, fail) => { const p = spawn(ffmpegPath, ['-y', '-i', raw, '-i', src, '-filter_complex', `[0:v]ass='${escF(ass)}':fontsdir='${escF(FONTS_DIR)}'[v]`, '-map', '[v]', '-map', '1:a?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', out], { cwd: dir });
    let err = ''; p.stderr.on('data', (d) => { const s = String(d); err = (err + s).slice(-2000); const m = s.match(/time=(\d+):(\d+):(\d+\.\d+)/); if (m && total) onProgress(Math.min(1, (+m[1] * 3600 + +m[2] * 60 + +m[3]) / total)); });
    p.on('error', fail); p.on('close', (c) => (c === 0 ? ok() : fail(new Error('Making the 9:16 video failed: ' + err.slice(-400))))); });
  return out;
}
export async function makeShort({ ffmpegPath, folder, start = 0, dur = 45, mode = 'crop', focus = 0.5, subs = true, title = '', track = null, onProgress = () => {} }) {
  const whole = !(dur > 0); if (whole) dur = 36000;
  const src = sourceOf(folder, subs);
  const dir = path.join(folder, 'shorts'); fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, whole ? `vertical_full${mode === 'follow' ? '_follow' : ''}.mp4` : `short_${String(Math.round(start)).padStart(5, '0')}s_${Math.round(dur)}s${mode === 'follow' ? '_follow' : ''}.mp4`);
  const S = loadSubs(folder); const ass = path.join(dir, 'short.ass');
  fs.writeFileSync(ass, assFor({ lines: subs && !S.style?.off ? S.lines : [], lang: S.style?.lang || 'hinglish', start, dur, title, font: S.style?.font }));
  const f = Math.max(0, Math.min(1, focus));
  const vf = mode === 'fit'
    ? `[0:v]split[a][b];[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24:2,eq=brightness=-0.08[bg];[b]scale=1080:-2[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2-120,ass='${escF(ass)}':fontsdir='${escF(FONTS_DIR)}'[v]`
    : `[0:v]crop=ih*9/16:ih:'(iw-ih*9/16)*(${mode === 'follow' ? followExpr(track) : f.toFixed(3)})':0,scale=1080:1920,ass='${escF(ass)}':fontsdir='${escF(FONTS_DIR)}'[v]`;
  await new Promise((ok, fail) => { const p = spawn(ffmpegPath, ['-y', '-ss', String(start), ...(whole ? [] : ['-t', String(dur)]), '-i', src, '-filter_complex', vf, '-map', '[v]', '-map', '0:a?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out], { cwd: dir });
    let err = ''; p.stderr.on('data', (d) => { const s = String(d); err = (err + s).slice(-2000); const m = s.match(/time=(\d+):(\d+):(\d+\.\d+)/); if (m) onProgress(Math.min(1, (+m[1] * 3600 + +m[2] * 60 + +m[3]) / dur)); });
    p.on('error', fail); p.on('close', (c) => (c === 0 ? ok() : fail(new Error('Making the short failed: ' + err.slice(-400))))); });
  return out;
}
export const listShorts = (folder) => { const d = path.join(folder, 'shorts'); return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.mp4')).sort() : []; };
