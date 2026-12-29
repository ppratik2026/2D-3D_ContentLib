// Subtitles as a separate, editable layer: the video is rendered clean, then subtitles.ass (styled with the
// bundled fonts) is burned in with ffmpeg/libass. Editing text or style later only re-burns (minutes, not a re-render).
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

export const FONTS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'app', 'fonts');
export const FONTS = { // name shown → libass family + bold flag (all have Latin + Devanagari)
  Poppins: { family: 'Poppins', bold: 1, file: 'Poppins-Bold.ttf' },
  Mukta: { family: 'Mukta', bold: 1, file: 'Mukta-Bold.ttf' },
  Hind: { family: 'Hind SemiBold', bold: 0, file: 'Hind-SemiBold.ttf' },
  Kalam: { family: 'Kalam', bold: 1, file: 'Kalam-Bold.ttf' },
};
// size = % of video height
const BASE = { font: 'Poppins', size: 5.2, color: '#ffffff', nameColor: '#ffd166', outline: '#000000', outlineW: 3, box: true, boxColor: '#000000', boxOpacity: 0.6,
  position: 'bottom', margin: 6, showName: true, lang: 'hinglish', karaoke: false, karaokeColor: '#ffd400', italic: false, secondColor: '#cfe8ff', upper: false };
export const PRESETS = {
  classic: { ...BASE },
  youtube: { ...BASE, font: 'Poppins', size: 6.4, box: false, outlineW: 5, nameColor: '#ffd400' },
  karaoke: { ...BASE, karaoke: true, nameColor: '#7fd3ff' },
  pop: { ...BASE, pop: true, box: false, outlineW: 5, size: 7, showName: false, upper: true, karaokeColor: '#ffd400', position: 'bottom', margin: 14 }, /* v1.54.17 Shorts / Reels: 3-4 words at a time, the spoken word big and yellow */
  cinematic: { ...BASE, font: 'Hind', size: 4.4, box: false, outlineW: 1.5, showName: false, italic: true, color: '#f3efe6' },
  dual: { ...BASE, lang: 'dual', size: 4.8 },
  hindi: { ...BASE, font: 'Mukta', lang: 'hindi', size: 5.6 },
  kids: { ...BASE, font: 'Kalam', size: 6.2, box: false, outlineW: 5, color: '#fff7c2', nameColor: '#ff8fc7' },
  none: { ...BASE, off: true },
};
export function styleFrom(subs, custom) { return { ...(PRESETS[subs] || PRESETS.classic), ...(custom || {}) }; }

const hex2ass = (hex, alpha = 0) => { const h = String(hex || '#ffffff').replace('#', '').padEnd(6, 'f'); const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255).toString(16).padStart(2, '0'); return `&H${a}${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}`.toUpperCase(); };
const tc = (s) => { s = Math.max(0, s); const cs = Math.round(s * 100); const h = Math.floor(cs / 360000), m = Math.floor(cs / 6000) % 60, x = Math.floor(cs / 100) % 60, c = cs % 100; return `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}.${String(c).padStart(2, '0')}`; };
const clean = (t) => String(t || '').replace(/[{}\\]/g, '').replace(/\s*\n\s*/g, ' ').trim();

// v1.54.17 word times inside a line: spread over the voiced part (v0..v1 from the voice), longer words take longer
export function wordTimes(words, l) { const a = l.v0 ?? l.start, b = Math.max(a + 0.2, l.v1 ?? l.end); const wt = words.map((w) => w.replace(/[^\p{L}\p{N}]/gu, '').length + 1.5); const tot = wt.reduce((x, y) => x + y, 0) || 1; let t = a; return words.map((w, i) => { const s_ = t; t += ((b - a) * wt[i]) / tot; return [s_, t]; }); }
// lines: [{start,end,char,name,hinglish,hindi,english}]
// v1.54.30 a line can have its own style: l.var = { preset, color, position } (Timeline editor → click a subtitle)
export function lineStyle(st, v) { if (!v || (!v.preset && !v.color && !v.position)) return st; const b = v.preset && PRESETS[v.preset] && v.preset !== 'none' ? { ...PRESETS[v.preset], lang: st.lang === 'dual' && PRESETS[v.preset].lang !== 'dual' ? 'hinglish' : PRESETS[v.preset].lang === 'hindi' ? 'hindi' : st.lang } : { ...st };
  if (/^#[0-9a-f]{6}$/i.test(v.color || '')) { b.color = v.color; if (b.karaoke || b.pop) b.karaokeColor = v.color; } if (['top', 'middle', 'bottom'].includes(v.position)) b.position = v.position; return b; }
export function makeASS(lines, st, W = 1280, H = 720) {
  const geo = (s) => { const F = FONTS[s.font] || FONTS.Poppins; const fs_ = Math.round((s.size / 100) * H * (F.scale || 1.4)); return { F, fs_ }; }; // libass size ≈ line height, glyphs look smaller
  const { fs_ } = geo(st);
  const styleOf = (name, s, size, italic, prim_, sec_) => { const { F } = geo(s); const align = s.position === 'top' ? 8 : s.position === 'middle' ? 5 : 2; const mv = Math.round((s.margin / 100) * H); const border = s.box ? 3 : 1; const back = s.box ? hex2ass(s.boxColor, 1 - s.boxOpacity) : hex2ass('#000000', 0.45);
    return `Style: ${name},${F.family},${size},${prim_},${sec_},${hex2ass(s.box ? s.boxColor : s.outline, s.box ? 1 - s.boxOpacity : 0)},${back},${F.bold ? -1 : 0},${italic ? -1 : 0},0,0,100,100,0,0,${border},${s.box ? Math.max(4, Math.round(size * 0.18)) : s.outlineW},${s.box ? 0 : 1},${align},${Math.round(W * 0.07)},${Math.round(W * 0.07)},${mv},1`; };
  const mainStyle = (name, s) => styleOf(name, s, geo(s).fs_, s.italic, s.karaoke ? hex2ass(s.karaokeColor) : hex2ass(s.color), hex2ass(s.color));
  const vars = new Map(); for (const l of lines) { const s2 = lineStyle(st, l.var); if (s2 !== st) { const k = 'V' + (vars.size + 1); const key = JSON.stringify(s2); const had = [...vars.values()].find((x) => x.key === key); l._st = had ? had : { name: k, s: s2, key }; if (!had) vars.set(k, l._st); } }
  const out = [`[Script Info]`, `ScriptType: v4.00+`, `PlayResX: ${W}`, `PlayResY: ${H}`, `WrapStyle: 0`, `ScaledBorderAndShadow: yes`, ``,
    `[V4+ Styles]`, `Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding`,
    mainStyle('Default', st), styleOf('Narr', st, Math.round(fs_ * 0.92), true, hex2ass('#ffe9a8'), hex2ass('#ffe9a8')), ...[...vars.values()].map((v) => mainStyle(v.name, v.s)), ``,
    `[Events]`, `Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text`];
  if (st.off) return out.join('\n') + '\n';
  const st0 = st, fs0 = fs_;
  for (const l of lines) { const st = l._st ? l._st.s : st0; const fs_ = l._st ? geo(st).fs_ : fs0; const SN = l._st ? l._st.name : null; delete l._st;
    const nar = l.char === 'narrator';
    let text = clean(st.lang === 'hindi' ? l.hindi || l.hinglish : st.lang === 'english' ? l.english || l.hinglish : l.hinglish || l.hindi);
    if (st.upper) text = text.toUpperCase();
    if (st.pop && !nar) { const words = text.split(/\s+/).filter(Boolean); const wt = wordTimes(words, l); const hl = hex2ass(st.karaokeColor || '#ffd400'); const N = words.length % 4 === 1 && words.length > 4 ? (words.length % 3 === 1 ? 5 : 3) : 4; /* v1.76 no single word left over */
      for (let c0 = 0; c0 < words.length; c0 += N) { const ch = words.slice(c0, c0 + N); ch.forEach((_, j) => { const i = c0 + j; const t0 = i === 0 ? l.start : wt[i][0]; const t1 = j === ch.length - 1 ? (c0 + N >= words.length ? l.end + 0.15 : wt[i][1]) : wt[i + 1][0];
        const body = ch.map((w, k) => (k === j ? `{\\c${hl}\\fscx118\\fscy118}${w}{\\r}` : w)).join(' '); out.push(`Dialogue: 0,${tc(t0)},${tc(Math.max(t0 + 0.05, t1))},${SN || 'Default'},,0,0,0,,${body}`); }); }
      continue; }
    if (st.karaoke && !nar) { const words = text.split(/\s+/); const wt = wordTimes(words, l); const lead = Math.max(0, Math.round((wt[0][0] - l.start) * 100));
      text = (lead ? `{\\k${lead}}` : '') + words.map((w, i) => `{\\kf${Math.max(1, Math.round((wt[i][1] - wt[i][0]) * 100))}}${w}`).join(' '); }
    const name = st.showName && !nar && l.name ? `{\\c${hex2ass(st.nameColor)}}${clean(l.name)}:{\\r} ` : '';
    const second = st.lang === 'dual' && l.english ? `\\N{\\fs${Math.round(fs_ * 0.72)}\\c${hex2ass(st.secondColor)}}${clean(l.english)}` : '';
    out.push(`Dialogue: 0,${tc(l.start)},${tc(l.end + 0.15)},${SN || (nar ? 'Narr' : 'Default')},,0,0,0,,${name}${text}${second}`);
  }
  return out.join('\n') + '\n';
}
export function linesFromTimeline(tl) {
  const names = Object.fromEntries((tl.story?.characters || []).map((c) => [c.id, c.name]));
  const vb = (l) => { const m = l.mouth || []; let i0 = m.findIndex((v) => v > 0.08), i1 = -1; for (let i = m.length - 1; i >= 0; i--) if (m[i] > 0.08) { i1 = i; break; } return i0 >= 0 && i1 > i0 ? { v0: +(l.start + i0 / 30).toFixed(2), v1: +Math.min(l.end, l.start + (i1 + 1) / 30).toFixed(2) } : {}; };
  const out = tl.lines.filter((l) => !l.subHide).map((l) => ({ id: l.id, char: l.char, name: names[l.char] || l.char, start: +l.start.toFixed(2), end: +l.end.toFixed(2), ...vb(l), ...(l.sub != null ? { hinglish: l.sub, hindi: l.sub, english: '' } : { hinglish: l.hinglish, hindi: l.hindi, english: l.english }), ...(l.subVar ? { var: l.subVar } : {}) })).filter((l) => String(l.hinglish || l.hindi || '').trim());
  (tl.edits?.subs || []).forEach((x, i) => { if (String(x.text || '').trim() && x.t1 > x.t0) out.push({ id: 'm' + i, char: '_sub', name: '', start: +(+x.t0).toFixed(2), end: +Math.max(+x.t0 + 0.2, +x.t1 - 0.15).toFixed(2), hinglish: String(x.text), hindi: String(x.text), english: '', ...(x.var ? { var: x.var } : {}) }); }); // v1.45 your own subtitles
  return out.sort((a, b) => a.start - b.start);
}
export function writeSRT(lines, file, lang = 'hinglish') {
  const ts = (s) => { const ms = Math.round(s * 1000); const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, x = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
  fs.writeFileSync(file, lines.map((l, i) => `${i + 1}\n${ts(l.start)} --> ${ts(l.end)}\n${l.char === 'narrator' ? '' : l.name + ': '}${lang === 'hindi' ? l.hindi : lang === 'english' ? l.english : l.hinglish}\n`).join('\n'));
}
const escF = (p) => p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
// burn: clean.mp4 + subtitles.ass → out.mp4 (audio copied)
export function burnSubs({ ffmpegPath, folder, clean = 'video_clean.mp4', ass = 'subtitles.ass', out = 'final.mp4', onProgress = () => {}, duration = 0 }) {
  return new Promise((ok, fail) => {
    const tmp = out + '.part.mp4';
    const args = ['-y', '-i', clean, '-vf', `ass='${ass}':fontsdir='${escF(FONTS_DIR)}'`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart', '-f', 'mp4', tmp];
    const p = spawn(ffmpegPath, args, { cwd: folder }); let err = '';
    p.stderr.on('data', (d) => { const s = String(d); err = (err + s).slice(-3000); const m = s.match(/time=(\d+):(\d+):(\d+\.\d+)/); if (m && duration) onProgress(Math.min(1, (+m[1] * 3600 + +m[2] * 60 + +m[3]) / duration)); });
    p.on('error', fail);
    p.on('close', (c) => { if (c !== 0) return fail(new Error('Burning subtitles failed: ' + err.slice(-600))); try { fs.renameSync(path.join(folder, tmp), path.join(folder, out)); ok(); } catch (e) { fail(e); } });
  });
}
// write the editable subtitle files for a finished video folder and burn them
export async function applySubs({ ffmpegPath, folder, lines, style, W, H, duration, onProgress }) {
  fs.writeFileSync(path.join(folder, 'subtitles.json'), JSON.stringify({ style, lines }, null, 2));
  fs.writeFileSync(path.join(folder, 'subtitles.ass'), makeASS(lines, style, W, H));
  writeSRT(lines, path.join(folder, 'subtitles.srt'), style.lang === 'hindi' ? 'hindi' : style.lang === 'english' ? 'english' : 'hinglish');
  if (style.off) { fs.copyFileSync(path.join(folder, 'video_clean.mp4'), path.join(folder, 'final.mp4')); return; }
  await burnSubs({ ffmpegPath, folder, duration, onProgress });
}
