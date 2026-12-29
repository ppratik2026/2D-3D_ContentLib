import { transIn, rawShot, autoShots } from '../../remotion/engine/camfx.js';
import { thunderTimes } from '../../remotion/engine/chalkroom.js';
import { drawTexts, textsOf, loadTextFonts, FONTS } from './textfx.js';
// Canvas-2D compositor for the Chrome renderer: 3D frame + look (filters, grain, vignette, bars) + subtitles + title/end cards.
// Same looks and subtitle styles as the Remotion version (remotion/Story.jsx).
const FONT = '"Poppins","Noto Sans","Noto Sans Devanagari","Nirmala UI","Mangal","Segoe UI","DejaVu Sans",Arial,sans-serif';
const LOOK_FILTER = {
  none: 'none', vivid: 'saturate(1.35) contrast(1.06)', film: 'contrast(1.07) saturate(0.92) sepia(0.1)',
  oldfilm: 'sepia(0.85) contrast(1.18) saturate(0.9)', noir: 'grayscale(1) contrast(1.35) brightness(0.95)',
  dreamy: 'brightness(1.03) saturate(0.95) contrast(0.97)', horror: 'saturate(0.55) contrast(1.08) brightness(0.97)',
};
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerpk = (t, a, b) => clamp((t - a) / (b - a));

// v1.32 colour grading per scene (CSS filters, strength a = 0…2)
export const GRADES = { warm: { label: '☀️ Warm', f: (a) => `sepia(${0.22 * a}) saturate(${1 + 0.15 * a}) hue-rotate(${-6 * a}deg)` }, cool: { label: '❄️ Cool', f: (a) => `saturate(${1 - 0.1 * a}) hue-rotate(${12 * a}deg) brightness(${1 - 0.03 * a})` },
  night: { label: '🌙 Night blue', f: (a) => `brightness(${1 - 0.32 * a}) saturate(${1 - 0.28 * a}) hue-rotate(${18 * a}deg) contrast(${1 + 0.1 * a})` }, flashback: { label: '📜 Flashback (old)', f: (a) => `sepia(${0.6 * a}) contrast(${1 - 0.1 * a}) brightness(${1 + 0.05 * a})` },
  vivid: { label: '🌈 Vivid', f: (a) => `saturate(${1 + 0.45 * a}) contrast(${1 + 0.1 * a})` }, bw: { label: '⚫ Black & white', f: (a) => `grayscale(${Math.min(1, a)}) contrast(${1 + 0.15 * a})` },
  dramatic: { label: '🎭 Dramatic', f: (a) => `contrast(${1 + 0.3 * a}) saturate(${1 - 0.15 * a}) brightness(${1 - 0.08 * a})` }, dreamy: { label: '💭 Dreamy (soft)', f: (a) => `brightness(${1 + 0.08 * a}) saturate(${1 + 0.1 * a}) blur(${0.6 * a}px)` },
  sunset: { label: '🌇 Golden hour', f: (a) => `sepia(${0.3 * a}) saturate(${1 + 0.3 * a}) hue-rotate(${-15 * a}deg)` }, horror: { label: '👻 Horror green', f: (a) => `grayscale(${0.5 * a}) contrast(${1 + 0.35 * a}) brightness(${1 - 0.2 * a}) hue-rotate(${80 * a}deg)` } };
Object.assign(GRADES, { tense: { label: '🎬 Tense (dark, cold)', f: (a) => `contrast(${1 + 0.2 * a}) saturate(${1 - 0.25 * a}) brightness(${1 - 0.1 * a})` },
  forensic: { label: '🔬 Forensic (clean, crisp)', f: (a) => `saturate(${1 - 0.2 * a}) contrast(${1 + 0.12 * a}) brightness(${1 + 0.04 * a}) hue-rotate(${3 * a}deg)` },
  suspense: { label: '🕵️ Suspense (grey, dark)', f: (a) => `saturate(${1 - 0.4 * a}) contrast(${1 + 0.15 * a}) brightness(${1 - 0.12 * a})` },
  emotional: { label: '💛 Emotional (soft warm)', f: (a) => `sepia(${0.14 * a}) saturate(${1 + 0.06 * a}) brightness(${1 + 0.02 * a}) contrast(${1 - 0.04 * a})` } }); // v1.54.32 from a script's Camera "Look"
// the "Look" of a script line (Camera → Look: Tense Cinematic …) → a grade
export function gradeOfLook(look) { const s = String(look || '').toLowerCase(); if (!s) return null;
  const p = /black.?(and|&).?white|b\/w|monochrome/.test(s) ? 'bw' : /horror|creepy/.test(s) ? 'horror' : /flashback|memory|old film/.test(s) ? 'flashback' : /dream/.test(s) ? 'dreamy' : /night|moon/.test(s) ? 'night' : /golden|sunset/.test(s) ? 'sunset'
    : /forensic|clinical|evidence|investigat|procedural/.test(s) ? 'forensic' : /suspense|psycholog|mystery|eerie|uneasy/.test(s) ? 'suspense' : /emotion|warm|nostalg|tender|heart|realism/.test(s) ? 'emotional'
    : /tense|thriller|noir|dark|gritty|cold/.test(s) ? 'tense' : /dramatic|reveal|intense|climax|confront/.test(s) ? 'dramatic' : /bright|happy|vivid|colou?rful/.test(s) ? 'vivid' : /cinematic|film/.test(s) ? 'tense' : null;
  return p ? { preset: p, amount: 0.85 } : null; }
const lineGrade = (tl, sc, t) => { if (sc.index == null) return null; const L = tl.lines || []; for (let i = 0; i < L.length; i++) { const l = L[i]; if (l.scene !== sc.index || !l.look) continue; const nx = L.slice(i + 1).find((x) => x.scene === sc.index); if (t >= l.start - 0.2 && t < (nx ? nx.start - 0.2 : sc.end ?? 1e9)) return gradeOfLook(l.look); } return null; };
export const SUBPREV = { on: false }; // the editor shows the subtitles in its preview (the export burns them in afterwards)
// v1.77 the light of the scene: sc.light = 'dark' / 'dim' (from the words, or chosen in the editor); "puts the light on / off" changes it on the spot. 0 = bright, 1 = dark
const LIGHTS = { normal: 0, dim: 0.5, dark: 1 };
export function darkAt(tl, sc, t) { if (!sc || sc.index == null) return 0; const own = !!tl.backgrounds?.[sc.background]?.builder; const set = tl.edits?.light?.[sc.index]; let v = LIGHTS[set || sc.light] || 0, from = v, at = -1e9; if ((set || sc.light) === 'normal') return 0;
  for (const e of sc.events || []) { const g = e.kind === 'gesture' && (e.name === 'lights_on' || e.name === 'lights_off'); if (!g && e.kind !== 'light') continue; const x = g ? e.t0 + Math.min(0.55, (e.t1 - e.t0) * 0.45) : e.t0; if (x > t) continue; const to = g ? (e.name === 'lights_on' ? 0 : own ? v : 1) : e.on ? 0 : 1; if (x >= at) { from = v; v = to; at = x; } }
  const k = clamp((t - at) / 0.18); return (from + (v - from) * k) * clamp(Number(tl.edits?.finish?.dark ?? 0.8)); }
export function makeComposer(W, H) {
  const grains = Array.from({ length: 6 }, (_, k) => { const c = document.createElement('canvas'); c.width = W / 2; c.height = H / 2; const x = c.getContext('2d'); const d = x.createImageData(c.width, c.height);
    let s = 1234 + k * 777; for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; const v = (s / 2147483647) * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); return c; });
  const vignette = (ctx, a) => { const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
  const grain = (ctx, frame, a) => { ctx.save(); ctx.globalAlpha = a; ctx.globalCompositeOperation = 'overlay'; ctx.drawImage(grains[frame % grains.length], 0, 0, W, H); ctx.restore(); };

  function wrap(ctx, text, maxW) { const words = String(text).split(/\s+/); const lines = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; } if (cur) lines.push(cur); return lines; }
  function box(ctx, x, y, w, h, r, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }

  // v1.45 editor preview of the subtitles that will be burned in (dialogue with your changes + your own subtitles)
  function subPreview(ctx, tl, t) { if (!SUBPREV.on || tl.edits?.subsOn === false) return; const lang = tl.bubbleLang || tl.buildOpts?.language || 'hinglish'; const txt = (l) => l.sub ?? (lang === 'hindi' ? l.hindi || l.hinglish : lang === 'english' ? l.english || l.hinglish : l.hinglish || l.hindi);
    let s = null; for (const x of tl.edits?.subs || []) if (t >= x.t0 && t < x.t1) s = { text: x.text, a: Math.min(1, (t - x.t0) / 0.1, (x.t1 - t) / 0.1), v: x.var };
    if (!s) { const l = tl.lines.find((x) => t >= x.start && t < x.end + 0.15 && !x.subHide); if (l) s = { text: txt(l), name: l.char === 'narrator' ? '' : tl.story.characters.find((c) => c.id === l.char)?.name, a: 1, v: l.subVar }; }
    if (!s || !String(s.text || '').trim()) return; const v = s.v || {}; const P = SUBLOOK[v.preset] || {}; const col = v.color || P.color || '#fff'; const SV = SUBPREV.vx != null ? (tl.edits?.render?.subV || {}) : null; /* v1.56.11 the 9:16 subtitle: same size and height as the tall video */ const sz = (SV ? H * 0.041 * (Number(SV.size) || 1) : 34) * (P.size || 1); const lh = sz * 1.3; let text = String(s.text); if (P.upper) text = text.toUpperCase(); if (P.pop) text = text.split(/\s+/).slice(0, 4).join(' ');
    ctx.save(); ctx.globalAlpha = Math.max(0, s.a); ctx.font = `${P.italic ? 'italic ' : ''}700 ${Math.round(sz)}px ${P.font ? `"${P.font}",` : ''}${FONT}`; ctx.textAlign = 'center'; const VW = SUBPREV.vx != null ? (W * 1080) / 3413 : W, CX = SUBPREV.vx != null ? SUBPREV.vx * (W - VW) + VW / 2 : W / 2; /* v1.54.69 editor 9:16 view: the subtitle inside the tall window */ const lines = wrap(ctx, text, VW * 0.86); const pos = v.position || 'bottom';
    const bottom = SV && pos === 'bottom' ? H * (Number(SV.y) || 0.755) : pos === 'top' ? H * 0.08 + lh * lines.length : pos === 'middle' ? H * 0.5 + (lh * (lines.length - 1)) / 2 : H * 0.92 - (P.pop ? H * 0.06 : 0);
    lines.forEach((ln, i) => { const y = bottom - (lines.length - 1 - i) * lh; if (P.box || SV?.box) { const w = ctx.measureText(ln).width; ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(CX - w / 2 - 12, y - sz, w + 24, lh); } else { ctx.lineWidth = P.thin ? 3 : 7; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.strokeText(ln, CX, y); } ctx.fillStyle = col; ctx.fillText(ln, CX, y); }); ctx.restore(); }
  const SUBLOOK = { classic: { box: true }, youtube: { size: 1.25, color: '#fff' }, karaoke: { box: true, color: '#ffd400' }, pop: { size: 1.4, upper: true, pop: true, color: '#ffd400' }, cinematic: { size: 0.85, italic: true, thin: true, color: '#f3efe6' }, kids: { size: 1.2, font: 'Kalam', color: '#fff7c2' }, hindi: { size: 1.1, font: 'Mukta', box: true } };
  function subtitle(ctx, tl, t) {
    const style = tl.subs; if (style === 'none') return;
    const l = tl.lines.find((x) => t >= x.start - 0.05 && t < x.end + 0.25); if (!l) return;
    const who = tl.story.characters.find((c) => c.id === l.char); const nar = l.char === 'narrator'; const name = who ? who.name : l.char;
    const a = Math.min(lerpk(t, l.start - 0.05, l.start + 0.1), 1 - lerpk(t, l.end + 0.1, l.end + 0.25));
    const text = style === 'hindi' ? l.hindi : l.hinglish; const bottom = H * (tl.look === 'film' ? 0.9 : 0.93);
    ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    if (nar && style !== 'none') { ctx.font = `italic 600 36px ${FONT}`; const lines = wrap(ctx, text, W * 0.82); const lh = 46; const bw = Math.max(...lines.map((x) => ctx.measureText(x).width)) + 40;
      box(ctx, W / 2 - bw / 2, bottom - 38 - (lines.length - 1) * lh, bw, lines.length * lh + 16, 8, 'rgba(20,14,0,0.62)'); ctx.fillStyle = '#ffe9a8'; lines.forEach((ln, i) => ctx.fillText(ln, W / 2, bottom - (lines.length - 1 - i) * lh)); }
    else if (style === 'youtube') { ctx.font = `900 46px ${FONT}`; const lines = wrap(ctx, `${name}: ${text}`, W * 0.86); lines.forEach((ln, i) => { const y = bottom - (lines.length - 1 - i) * 54;
        ctx.lineWidth = 8; ctx.strokeStyle = '#000'; ctx.lineJoin = 'round'; ctx.strokeText(ln, W / 2, y); ctx.fillStyle = i === 0 ? '#fff' : '#fff'; ctx.fillText(ln, W / 2, y); });
      // name in yellow on the first line
      const first = lines[0]; if (first.startsWith(name + ':')) { const full = ctx.measureText(first).width, nw = ctx.measureText(name + ': ').width; const y = bottom - (lines.length - 1) * 54; ctx.textAlign = 'left'; ctx.lineWidth = 8; ctx.strokeText(name + ':', W / 2 - full / 2, y); ctx.fillStyle = '#ffd400'; ctx.fillText(name + ':', W / 2 - full / 2, y); void nw; } }
    else if (style === 'cinematic') { ctx.font = `italic 30px ${FONT}`; const lines = wrap(ctx, text, W * 0.8); ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 8; ctx.fillStyle = '#f3efe6'; lines.forEach((ln, i) => ctx.fillText(ln, W / 2, bottom - (lines.length - 1 - i) * 38)); }
    else if (style === 'karaoke') { ctx.font = `800 40px ${FONT}`; const words = text.split(/\s+/); const pre = name + ': '; const tw = ctx.measureText(pre + text).width; const total = words.reduce((s, w) => s + w.length + 1, 0);
      const p = clamp((t - l.start) / Math.max(0.3, l.end - l.start)) * total; box(ctx, W / 2 - tw / 2 - 18, bottom - 46, tw + 36, 62, 12, 'rgba(0,0,0,0.55)');
      ctx.textAlign = 'left'; let x = W / 2 - tw / 2; ctx.fillStyle = '#7fd3ff'; ctx.fillText(pre, x, bottom); x += ctx.measureText(pre).width; let acc = 0;
      for (const w of words) { ctx.fillStyle = acc <= p ? '#ffd400' : '#ffffff'; acc += w.length + 1; ctx.fillText(w + ' ', x, bottom); x += ctx.measureText(w + ' ').width; } }
    else if (style === 'dual') { ctx.font = `800 36px ${FONT}`; const top = `${name}: ${l.hinglish}`; const w1 = ctx.measureText(top).width; ctx.font = `26px ${FONT}`; const w2 = ctx.measureText(l.english).width; const bw = Math.min(W * 0.92, Math.max(w1, w2) + 36);
      box(ctx, W / 2 - bw / 2, bottom - 82, bw, 100, 10, 'rgba(0,0,0,0.55)'); ctx.font = `800 36px ${FONT}`; ctx.fillStyle = '#fff'; ctx.fillText(top, W / 2, bottom - 38, W * 0.9); ctx.font = `26px ${FONT}`; ctx.fillStyle = '#cfe8ff'; ctx.fillText(l.english, W / 2, bottom + 2, W * 0.9); }
    else { ctx.font = `700 36px ${FONT}`; const lines = wrap(ctx, `${name}: ${text}`, W * 0.84); const lh = 46; const bw = Math.max(...lines.map((x) => ctx.measureText(x).width)) + 36;
      box(ctx, W / 2 - bw / 2, bottom - 38 - (lines.length - 1) * lh, bw, lines.length * lh + 16, 8, 'rgba(0,0,0,0.6)');
      lines.forEach((ln, i) => { const y = bottom - (lines.length - 1 - i) * lh; ctx.fillStyle = '#fff'; ctx.fillText(ln, W / 2, y); });
      const first = lines[0]; if (first.startsWith(name + ':')) { const full = ctx.measureText(first).width; ctx.textAlign = 'left'; ctx.fillStyle = '#ffd166'; ctx.fillText(name + ':', W / 2 - full / 2, bottom - (lines.length - 1) * lh); } }
    ctx.restore();
  }
  function sceneCard(ctx, tl, t) { // "Agle din…" cards inside the story
    for (const c of tl.cards || []) { if (t < c.t0 || t >= c.t1) continue; const o = Math.min(lerpk(t, c.t0, c.t0 + 0.35), 1 - lerpk(t, c.t1 - 0.35, c.t1));
      ctx.save(); ctx.globalAlpha = o; ctx.fillStyle = 'rgba(5,6,10,0.82)'; ctx.fillRect(0, 0, W, H); ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = `800 60px ${FONT}`; ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 16;
      const lines = wrap(ctx, c.text, W * 0.8); lines.forEach((ln, i) => ctx.fillText(ln, W / 2, H / 2 + 20 - (lines.length - 1) * 36 + i * 72)); ctx.restore(); }
  }
  // v1.54.17 mood colour: a scene with no colour of its own gets a soft look from its lines (sad → cool blue, happy → warm, angry / scared → dramatic). Life & motion → Mood colour (0 = off)
  const MOODC = new Map();
  function moodGrade(tl, sc) { const A = Number(tl.edits?.life?.moodColor ?? 1); if (!(A > 0) || sc.index == null) return null; const n = {}; let tot = 0, sig = ''; for (const l of tl.lines || []) if (l.scene === sc.index && l.char !== 'narrator') { tot++; const e = String(l.emotion || 'neutral'); sig += e[0] + e[1]; if (e !== 'neutral') n[e] = (n[e] || 0) + 1; }
    const key = A + '|' + sig + '|' + sc.time_of_day; const c = MOODC.get(sc.index); if (c && c.key === key && c.tl === tl) return c.g;
    const [top, cnt] = Object.entries(n).sort((a, b) => b[1] - a[1])[0] || []; let g = null;
    if (top && cnt >= 2 && cnt / Math.max(1, tot) >= 0.4) { const M = { happy: ['warm', 0.4], laugh: ['warm', 0.4], sad: ['cool', 0.9], angry: ['dramatic', 0.5], scared: ['dramatic', 0.6], worried: ['cool', 0.35] }[top]; if (M && !(M[0] === 'warm' && sc.time_of_day === 'night')) g = { preset: M[0], amount: M[1] * Math.min(2, A) }; }
    MOODC.set(sc.index, { key, tl, g }); return g; }
  // between scenes: fade through black (default), white flash, wipe, or a hard cut (Timeline editor → scene → "Into this scene")
  function transition(ctx, tl, t) { const D = 0.35;
    for (const sp of tl.edits?.splits || []) { const kind = sp.kind || 'fade'; if (kind === 'cut') continue; const s0 = Number(sp.t); const DD = Math.max(0.15, (Number(sp.dur) || 0.8) / 2); if (!(Math.abs(t - s0) < DD)) continue; if (DOODLE_T.has(kind)) doodleTrans(ctx, kind, t, s0, DD); else paintTrans(ctx, kind, t, s0, DD); return; } /* v1.54.30 split inside a scene */
    for (let i = 1; i < (tl.scenes || []).length; i++) { const s0 = tl.scenes[i].start; const kind = transIn(tl, i);
      if (kind === 'dream') { const DD = 0.9; if (Math.abs(t - s0) >= DD) continue; const k = 1 - Math.abs(t - s0) / DD; const e = k * k * (3 - 2 * k); /* v1.54.17 dream / flashback: the picture ripples and melts into white */
        try { const rows = 36, rh = Math.ceil(H / rows); const snap = ctx.getImageData(0, 0, W, H); const tmp = (transition._c ||= document.createElement('canvas')); tmp.width = W; tmp.height = H; tmp.getContext('2d').putImageData(snap, 0, 0);
          for (let r = 0; r < rows; r++) { const dx = Math.sin(r * 0.55 + t * 9) * 38 * e; ctx.drawImage(tmp, 0, r * rh, W, rh, dx, r * rh, W, rh); } } catch {}
        ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = Math.min(1, e * 1.1); const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.7); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#dfe8ff'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore(); return; }
      if (DOODLE_T.has(kind)) { const DD = 0.6; if (Math.abs(t - s0) >= DD) continue; doodleTrans(ctx, kind, t, s0, DD); return; }
      if (Math.abs(t - s0) >= D) continue; if (['cut', 'match', 'whip', 'zoom', 'glitch'].includes(kind)) return;
      const k = 1 - Math.abs(t - s0) / D; ctx.save();
      if (kind === 'wipe') { ctx.fillStyle = '#000'; const w = W * k; if (t < s0) ctx.fillRect(0, 0, w, H); else ctx.fillRect(W - w, 0, w, H); }
      else { ctx.globalAlpha = Math.min(1, k * 1.05); ctx.fillStyle = kind === 'white' ? '#fff' : '#000'; ctx.fillRect(0, 0, W, H); }
      ctx.restore(); return; } }
  // v1.54.54 doodle transitions: chalk duster wipe, paper tear, iris circle, page turn. Before the cut the cover comes in; after it, it goes on and uncovers the new scene.
  const DOODLE_T = new Set(['chalk', 'tear', 'iris', 'page']);
  function chalkTex() { const k = W + 'x' + H; if (chalkTex.k === k) return chalkTex.c; const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#2c3a33'; g.fillRect(0, 0, W, H);
    let sd = 7; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${0.02 + r() * 0.05})`; g.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 2); }
    g.lineCap = 'round'; for (let i = 0; i < 14; i++) { g.strokeStyle = `rgba(235,240,230,${0.015 + r() * 0.025})`; g.lineWidth = (40 + r() * 90) * H / 1080; g.beginPath(); const x0 = r() * W, y0 = r() * H, L = (200 + r() * 500) * W / 1920, a0 = (r() - 0.5) * 0.6; g.moveTo(x0, y0); g.quadraticCurveTo(x0 + L * 0.5, y0 + (r() - 0.5) * 120, x0 + Math.cos(a0) * L, y0 + Math.sin(a0) * L); g.stroke(); } /* soft duster smudges */
    chalkTex.k = k; chalkTex.c = c; return c; }
  function doodleTrans(ctx, kind, t, s0, D) { const out = t < s0; const raw = out ? 1 - (s0 - t) / D : 1 - (t - s0) / D; const p = Math.max(0, Math.min(1, raw)), e = p * p * (3 - 2 * p), kH = H / 1080; ctx.save(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
    if (kind === 'iris') { const R = Math.hypot(W, H) / 2 * (1 - e) + (e > 0.995 ? -1 : 0); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.rect(0, 0, W, H); if (R > 0) ctx.arc(W / 2, H * 0.45, R, 0, Math.PI * 2, true); ctx.fill('evenodd');
      if (R > 4) { ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5 * kH; ctx.beginPath(); ctx.arc(W / 2, H * 0.45, R, 0, Math.PI * 2); ctx.stroke(); } ctx.restore(); return; }
    /* the cover's edge x: coming in it moves left→right over the old picture; going out it keeps moving right, uncovering the new one from the left */
    const bx = out ? e * (W + 160 * kH) - 80 * kH : W + 80 * kH - e * (W + 160 * kH), sideX = out ? 0 : W;
    const edge = (y) => (kind === 'tear' ? (Math.sin(y * 0.09) * 9 + Math.sin(y * 0.031 + 1.3) * 16 + ((Math.round(y * 7919) % 23) - 11)) * kH : kind === 'chalk' ? Math.sin(y * 0.012 + s0) * 26 * kH : 0);
    ctx.beginPath(); ctx.moveTo(sideX, -10); for (let y = -10; y <= H + 10; y += 12 * kH) ctx.lineTo(bx + edge(y), y); ctx.lineTo(bx + edge(H + 10), H + 10); ctx.lineTo(sideX, H + 10); ctx.closePath();
    if (kind === 'chalk') { ctx.save(); ctx.clip(); ctx.drawImage(chalkTex(), 0, 0); ctx.restore(); /* the duster at the edge */ const dy = H * 0.5 + Math.sin(t * 9) * H * 0.25; ctx.save(); ctx.translate(bx + edge(dy) + (out ? 30 : -30) * kH, dy); ctx.rotate(0.12);
        ctx.fillStyle = '#8a5a2b'; ctx.fillRect(-60 * kH, -150 * kH, 120 * kH, 300 * kH); ctx.fillStyle = '#3d4a5c'; ctx.fillRect(out ? -60 * kH : 30 * kH, -150 * kH, 30 * kH, 300 * kH); ctx.strokeStyle = '#2a1a0c'; ctx.lineWidth = 5 * kH; ctx.strokeRect(-60 * kH, -150 * kH, 120 * kH, 300 * kH);
        ctx.fillStyle = 'rgba(240,240,230,0.35)'; for (let i = 0; i < 18; i++) { ctx.beginPath(); ctx.arc((out ? -80 : 80) * kH + Math.sin(i * 3.1 + t * 20) * 30 * kH, (i - 9) * 18 * kH, (4 + (i % 4) * 3) * kH, 0, Math.PI * 2); ctx.fill(); } ctx.restore(); }
    else if (kind === 'tear') { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 18 * kH; ctx.shadowOffsetX = (out ? 6 : -6) * kH; ctx.fillStyle = '#f3ead6'; ctx.fill(); ctx.restore(); ctx.save(); ctx.clip();
        ctx.strokeStyle = 'rgba(120,100,70,0.12)'; ctx.lineWidth = 2; for (let i = 0; i < 40; i++) { ctx.beginPath(); const y = (i / 40) * H; ctx.moveTo(0, y); ctx.lineTo(W, y + 3); ctx.stroke(); } ctx.restore();
        ctx.strokeStyle = '#fffaf0'; ctx.lineWidth = 7 * kH; ctx.beginPath(); for (let y = -10, f = true; y <= H + 10; y += 12 * kH, f = false) ctx[f ? 'moveTo' : 'lineTo'](bx + edge(y) + (out ? 3 : -3) * kH, y); ctx.stroke(); }
    else { /* page turn: a notebook page with a curl shadow */ ctx.save(); ctx.clip(); ctx.fillStyle = '#fbf8ef'; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = 'rgba(80,130,220,0.35)'; ctx.lineWidth = 2 * kH; for (let y = 120 * kH; y < H; y += 44 * kH) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(220,60,60,0.5)'; ctx.beginPath(); ctx.moveTo(150 * kH, 0); ctx.lineTo(150 * kH, H); ctx.stroke(); ctx.restore();
        const cw = 90 * kH * Math.sin(Math.PI * e), g = ctx.createLinearGradient(bx, 0, bx + (out ? -cw : cw), 0); g.addColorStop(0, 'rgba(0,0,0,0.35)'); g.addColorStop(0.35, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(200,200,190,0.95)');
        ctx.fillStyle = g; ctx.fillRect(Math.min(bx, bx + (out ? -cw : cw)), 0, cw, H); ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(out ? bx : bx - 22 * kH, 0, 22 * kH, H); }
    ctx.restore(); }
  function paintTrans(ctx, kind, t, s0, D) { const k = 1 - Math.abs(t - s0) / D; const e = k * k * (3 - 2 * k);
    if (kind === 'dream') { try { const rows = 36, rh = Math.ceil(H / rows); const snap = ctx.getImageData(0, 0, W, H); const tmp = (transition._c ||= document.createElement('canvas')); tmp.width = W; tmp.height = H; tmp.getContext('2d').putImageData(snap, 0, 0);
        for (let r = 0; r < rows; r++) { const dx = Math.sin(r * 0.55 + t * 9) * 38 * e; ctx.drawImage(tmp, 0, r * rh, W, rh, dx, r * rh, W, rh); } } catch {}
      ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = Math.min(1, e * 1.1); ctx.fillStyle = '#eef2ff'; ctx.fillRect(0, 0, W, H); ctx.restore(); return; }
    ctx.save(); if (kind === 'wipe') { ctx.fillStyle = '#000'; const w = W * k; if (t < s0) ctx.fillRect(0, 0, w, H); else ctx.fillRect(W - w, 0, w, H); }
    else { ctx.globalAlpha = Math.min(1, k * 1.05); ctx.fillStyle = kind === 'white' ? '#fff' : '#000'; ctx.fillRect(0, 0, W, H); } ctx.restore(); }
  // v1.54.7 start / end screens: text, font, colours, size and background from the editor (tl.edits.cards); length / removal from buildOpts
  const cardFont = (C) => (C.font && FONTS[C.font] ? `"${FONTS[C.font]}",${FONT}` : FONT);
  const spaced = (x) => String(x || '').toUpperCase().split('').join(' ');
  // v1.54.42 start / end screen layers: any number of headings / paragraphs, each with its own font, size, colour, style, place (drag in the editor) and wait time
  // v1.54.43 smooth motion: easing, more ways in (letters, words, blur, bounce, wipe, spin), ways out, gentle motion while on screen, background zoom / pan
  const LKIND = { heading: { size: 76, bold: true, shadow: true }, para: { size: 36 }, small: { size: 26, spacing: 4, color: '#ffd166' } };
  const EASE = { smooth: (x) => 1 - Math.pow(1 - x, 3), soft: (x) => x * x * (3 - 2 * x), bouncy: (x) => { const c = 1.70158, y = x - 1; return 1 + (c + 1) * y * y * y + c * y * y; }, slow: (x) => 1 - Math.pow(1 - x, 5), linear: (x) => x };
  const bounceOut = (x) => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };
  function inFx(an, p, ez, kH) { const e = clamp(ez); const f = { a: e, dx: 0, dy: 0, s: 1, r: 0, b: 0 }; /* where a layer (or one letter / word) is while it comes in */
    if (an === 'none' || an === 'type') f.a = 1; else if (an === 'up' || an === 'letters' || an === 'words') f.dy = (1 - ez) * 50 * kH; else if (an === 'down') f.dy = -(1 - ez) * 50 * kH;
    else if (an === 'left') f.dx = -(1 - ez) * 120 * kH; else if (an === 'right') f.dx = (1 - ez) * 120 * kH; else if (an === 'zoom') f.s = 0.8 + 0.2 * ez; else if (an === 'zoomout') f.s = 1.35 - 0.35 * ez;
    else if (an === 'pop') { f.s = 0.3 + 0.7 * EASE.bouncy(p); f.a = clamp(p * 3); } else if (an === 'blur') { f.b = (1 - e) * 18 * kH; f.s = 1.06 - 0.06 * ez; } else if (an === 'bounce') { f.dy = -(1 - bounceOut(p)) * 120 * kH; f.a = clamp(p * 4); }
    else if (an === 'spin') { f.r = (1 - ez) * -0.35; f.s = 0.6 + 0.4 * ez; } else if (an === 'wipe') f.a = 1; return f; }
  function outFx(an, q, kH) { const f = { a: 1 - q, dx: 0, dy: 0, s: 1, b: 0 }; if (an === 'up') f.dy = -q * 50 * kH; else if (an === 'down') f.dy = q * 50 * kH; else if (an === 'left') f.dx = -q * 120 * kH; else if (an === 'right') f.dx = q * 120 * kH;
    else if (an === 'zoom') f.s = 1 + 0.25 * q; else if (an === 'shrink') f.s = 1 - 0.3 * q; else if (an === 'blur') f.b = q * 18 * kH; return f; }
  function drawLayers(ctx, list, t0, t1, t, o) { const boxes = []; const kH = H / 1080; const scr = Math.max(0.5, t1 - t0);
    list.forEach((L, i) => { if (!L || L.hidden || !String(L.text || '').trim()) return; const K = LKIND[L.kind] || LKIND.para; const at = Math.max(0, Number(L.at) || 0); const lt = t - t0 - at; if (lt < 0) return;
      const until = Number(L.until) > 0 ? Number(L.until) : 0; if (until && t - t0 >= until) return; const an = L.anim || 'fade', D = Math.max(0.1, Number(L.inSec) || 0.6); const EZ = EASE[L.ease] || EASE.smooth;
      const p = clamp(lt / D), ez = EZ(p); const endT = until || scr, oa = L.out || (until ? 'fade' : 'none'), oD = Math.max(0.1, Number(L.outSec) || 0.5); const q = oa === 'none' ? 0 : EASE.soft(clamp((t - t0 - (endT - oD)) / oD));
      const size = Math.max(8, Number(L.size) || K.size) * kH; const bold = L.bold ?? K.bold; const F = L.font && FONTS[L.font] ? `"${FONTS[L.font]}",${FONT}` : FONT;
      ctx.save(); ctx.font = `${L.italic ? 'italic ' : ''}${bold ? '800' : '400'} ${Math.round(size)}px ${F}`; ctx.textBaseline = 'middle';
      const sp = (Number(L.spacing ?? K.spacing) || 0) * kH; const unit = an === 'letters' || an === 'words'; try { ctx.letterSpacing = (unit ? 0 : sp) + 'px'; } catch {}
      let txt = String(L.text); if (L.caps) txt = txt.toUpperCase(); if (an === 'type') { const n = Math.floor(txt.length * clamp(lt / Math.max(0.3, txt.length * 0.045))); txt = txt.slice(0, n); }
      const maxW = W * clamp(Number(L.width) || 0.9, 0.1, 1); const lines = txt.split('\n').flatMap((pp) => (pp.trim() ? wrap(ctx, pp, maxW) : [''])); const lh = size * (Number(L.lineH) || 1.25);
      const al = L.align || 'center'; const bx = W * (L.x ?? 0.5), byc = H * (L.y ?? 0.5); const hgt = lh * lines.length;
      const uw = (u) => ctx.measureText(u).width + (an === 'letters' ? sp : 0); const lw = (ln) => (unit ? (an === 'letters' ? [...ln] : ln.split(/(\s+)/)).reduce((a, u) => a + uw(u), 0) : ctx.measureText(ln).width);
      let wMax = 0; for (const ln of lines) wMax = Math.max(wMax, lw(ln)); const bx0 = al === 'center' ? bx - wMax / 2 : al === 'right' ? bx - wMax : bx; const by0 = byc - hgt / 2;
      boxes.push({ i, x0: bx0 / W, y0: by0 / H, x1: (bx0 + wMax) / W, y1: (by0 + hgt) / H });
      const fi = unit ? { a: 1, dx: 0, dy: 0, s: 1, r: 0, b: 0 } : inFx(an, p, ez, kH), fo = outFx(oa, q, kH); /* gentle motion while the layer is on screen; it fades in with the layer so nothing jumps */
      const lp = L.loop || 'none', la = clamp(lt / (D + 0.4)) * (Number(L.loopAmt) || 1), lsp = Number(L.loopSpeed) || 1, tt = (t - t0) * lsp; let ldy = 0, ls = 1, lr = 0, glow = 0;
      if (lp === 'float') ldy = Math.sin(tt * Math.PI * 2 / 3) * 8 * kH * la; else if (lp === 'pulse') ls = 1 + 0.035 * Math.sin(tt * Math.PI * 2 / 1.6) * la; else if (lp === 'sway') lr = 0.03 * Math.sin(tt * Math.PI * 2 / 3.2) * la;
      else if (lp === 'drift') ls = 1 + 0.06 * la * EASE.soft(clamp((t - t0 - at) / Math.max(0.5, endT - at))); else if (lp === 'glow') glow = (0.5 + 0.5 * Math.sin(tt * Math.PI * 2 / 2)) * la;
      const A = o * (L.alpha ?? 1) * fi.a * fo.a; if (A <= 0.002) { ctx.restore(); return; }
      const cx = bx0 + wMax / 2 + fi.dx + fo.dx, cy = byc + fi.dy + fo.dy + ldy; ctx.translate(cx, cy); ctx.rotate(fi.r + lr); const S_ = fi.s * fo.s * ls; ctx.scale(S_, S_); ctx.translate(-(bx0 + wMax / 2), -byc);
      const bl = fi.b + fo.b; if (bl > 0.3) ctx.filter = `blur(${bl.toFixed(1)}px)`;
      if (an === 'wipe') { const pd = size * 0.6; ctx.beginPath(); ctx.rect(bx0 - pd, by0 - pd, (wMax + pd * 2) * clamp(ez), hgt + pd * 2); ctx.clip(); }
      ctx.globalAlpha = A; if (L.box) { const pd = size * 0.35; ctx.save(); ctx.globalAlpha = A * (L.boxA ?? 0.6); box(ctx, bx0 - pd, by0 - pd * 0.6, wMax + pd * 2, hgt + pd * 1.2, pd * 0.6, L.box); ctx.restore(); }
      const col = L.color || K.color || '#ffffff'; let fill = col;
      if (lp === 'shimmer') { const ph = ((tt / 2.6) % 1) * 1.6 - 0.3; const g = ctx.createLinearGradient(bx0, 0, bx0 + wMax, 0); const s0 = clamp(ph - 0.12), s1 = clamp(ph), s2 = clamp(ph + 0.12); g.addColorStop(0, col); if (s0 > 0) g.addColorStop(s0, col); g.addColorStop(s1, '#ffffff'); if (s2 < 1) g.addColorStop(s2, col); g.addColorStop(1, col); fill = g; }
      const shadow = L.shadow ?? K.shadow; const paint = (u, x, y, a) => { ctx.globalAlpha = a;
        if (glow > 0) { ctx.shadowColor = L.glowColor || col; ctx.shadowBlur = size * (0.2 + 0.6 * glow); } else if (shadow) { ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = size * 0.25; ctx.shadowOffsetY = size * 0.04; }
        if (Number(L.outline) > 0) { ctx.lineJoin = 'round'; ctx.strokeStyle = L.outlineColor || '#000'; ctx.lineWidth = Number(L.outline) * kH * 2; ctx.strokeText(u, x, y); }
        ctx.fillStyle = fill; ctx.fillText(u, x, y); ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; };
      let k = 0; const stg = Number(L.stagger) || (an === 'letters' ? 0.035 : 0.12);
      lines.forEach((ln, j) => { const ly = by0 + lh * (j + 0.5);
        if (!unit) { ctx.textAlign = al; paint(ln, bx, ly, A); return; }
        ctx.textAlign = 'left'; const w_ = lw(ln); let x = al === 'center' ? bx - w_ / 2 : al === 'right' ? bx - w_ : bx;
        for (const u of an === 'letters' ? [...ln] : ln.split(/(\s+)/)) { const w1 = uw(u); if (u.trim()) { const pu = clamp((lt - k * stg) / D), f = inFx('up', pu, EZ(pu), kH); if (f.a > 0.002) { ctx.save(); ctx.translate(x + w1 / 2, ly + f.dy); const zs = 0.85 + 0.15 * clamp(EZ(pu)); ctx.scale(zs, zs); paint(u, -w1 / 2, 0, A * f.a); ctx.restore(); } k++; } x += w1; } });
      ctx.restore(); });
    return boxes; }
  function bgMotion(ctx, C, p, o) { if (bgMotion.off) return; const m = C.bgMove; if (!m || m === 'none') return; const a = (Number(C.bgMoveAmt) || 0.08) * o, e = EASE.soft(clamp(p)); let s = 1, dx = 0; /* v1.54.43 slow zoom / pan of the picture behind the start / end screen */
    if (m === 'zoomin') s = 1 + a * e; else if (m === 'zoomout') s = 1 + a * (1 - e); else if (m === 'panleft' || m === 'panright') { s = 1 + a; dx = (m === 'panleft' ? 0.5 - e : e - 0.5) * a * W; }
    if (s === 1 && !dx) return; const c = (bgMotion._c ||= document.createElement('canvas')); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const x = c.getContext('2d'); x.clearRect(0, 0, W, H); x.drawImage(ctx.canvas, 0, 0, W, H);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.translate(W / 2 + dx, H / 2); ctx.scale(s, s); ctx.drawImage(c, -W / 2, -H / 2, W, H); ctx.restore(); }
  const CB = (globalThis.__avCardBoxes ||= { title: [], end: [] });
  function titleCard(ctx, tl, t) { const C = tl.edits?.cards?.title || {}; if (tl.buildOpts?.titleSec === 0 || C.off) return;
    const T0 = tl.scenes?.[0]?.start ?? 3.2; const o = 1 - EASE.soft(clamp(lerpk(t, T0 - 0.7, T0))); if (o <= 0) return; /* v1.54.43 softer fade into scene 1 */ const s = tl.story; const sc = (1 + 0.06 * clamp(t / T0)) * (Number(C.size) || 1) * (chalkLook(tl, C) ? 1.35 : 1); const F = cardFont(C);
    const top = C.top ?? (String(tl.categoryLabel || '') + (tl.episodeLabel ? ' · ' + tl.episodeLabel : '')); const title = C.title ?? s.title;
    const sub = C.sub ?? (s.title_hindi && s.title_hindi.trim().toLowerCase() !== String(s.title).trim().toLowerCase() ? s.title_hindi : '');
    const CK = chalkLook(tl, C); bgMotion(ctx, C, t / Math.max(0.5, T0), o); ctx.save(); if (CK) chalkBg(ctx, o); else { ctx.globalAlpha = o * (C.bgA ?? 0.78); ctx.fillStyle = C.bg || '#05060a'; ctx.fillRect(0, 0, W, H); } ctx.globalAlpha = o;
    if (Array.isArray(C.layers)) { ctx.restore(); ctx.save(); if (CK) chalkClip(ctx, t); CB.title = drawLayers(ctx, C.layers, 0, T0, t, o); ctx.restore(); if (CK) chalkStick(ctx, t, o); return; } CB.title = [];
    if (CK) chalkClip(ctx, t); ctx.translate(W / 2, H / 2); ctx.scale(sc, sc); ctx.textAlign = 'center';
    const F2 = CK && !C.font ? `"${FONTS.kalam}",${FONT}` : F, fs = (c) => (CK ? chalkPat(c) : c);
    if (top) { ctx.fillStyle = fs(C.topColor || '#ffd166'); ctx.font = `${CK ? '700 30px' : '26px'} ${F2}`; ctx.fillText(CK ? top : spaced(top), 0, -70, W * 0.9); }
    if (title) { ctx.fillStyle = fs(C.color || (CK ? '#f6f4ea' : '#fff')); ctx.font = `${CK ? '700 84px' : '900 76px'} ${F2}`; if (!CK) { ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 20; } ctx.fillText(title, 0, 10, W * 0.9);
      if (CK) { const tw = Math.min(W * 0.9, ctx.measureText(title).width); ctx.strokeStyle = fs('#ffd166'); ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); for (let x = -tw / 2; x <= tw / 2; x += 8) ctx[x === -tw / 2 ? 'moveTo' : 'lineTo'](x, 44 + Math.sin(x * 0.05) * 3); ctx.stroke(); } }
    if (sub) { ctx.shadowBlur = 0; ctx.fillStyle = fs(C.subColor || (CK ? '#9fe0ff' : C.color || '#fff')); ctx.font = `40px ${F2}`; ctx.globalAlpha = o * 0.9; ctx.fillText(sub, 0, CK ? 98 : 70, W * 0.9); }
    ctx.restore(); if (CK) chalkStick(ctx, t, o);
  }
  // v1.54.54 chalk board start / end screens: board + wooden frame, words written on with chalk (left → right) and a chalk stick doing the writing
  function chalkLook(tl, C) { return (C.look ?? (/^bg_chalk_/.test(tl.scenes?.[0]?.background || '') ? 'chalk' : '')) === 'chalk'; }
  function chalkPat(col) { const P = (chalkPat.m ||= {}); if (P[col]) return P[col]; const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, 96, 96);
    g.globalCompositeOperation = 'destination-out'; let sd = 11; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 520; i++) { g.fillStyle = `rgba(0,0,0,${0.25 + r() * 0.6})`; g.fillRect(r() * 96, r() * 96, 1 + r() * 2.5, 1 + r() * 1.5); }
    return (P[col] = g.createPattern(c, 'repeat')); }
  function chalkBg(ctx, o) { const kH = H / 1080; ctx.globalAlpha = o; ctx.drawImage(chalkTex(), 0, 0); const b = 34 * kH; ctx.fillStyle = '#8a5a2b'; ctx.fillRect(0, 0, W, b); ctx.fillRect(0, H - b, W, b); ctx.fillRect(0, 0, b, H); ctx.fillRect(W - b, 0, b, H);
    ctx.strokeStyle = '#5c3a17'; ctx.lineWidth = 6 * kH; ctx.strokeRect(b, b, W - 2 * b, H - 2 * b); ctx.strokeRect(3 * kH, 3 * kH, W - 6 * kH, H - 6 * kH);
    ctx.fillStyle = '#6e461f'; ctx.fillRect(W * 0.25, H - b - 14 * kH, W * 0.5, 16 * kH); /* the chalk tray with two pieces */ ctx.fillStyle = '#f4f1e6'; ctx.fillRect(W * 0.3, H - b - 24 * kH, 70 * kH, 11 * kH); ctx.fillStyle = '#ffd166'; ctx.fillRect(W * 0.62, H - b - 24 * kH, 55 * kH, 11 * kH);
    ctx.strokeStyle = chalkPat('#ffd166'); ctx.lineWidth = 4 * kH; for (const [x, y, s] of [[0.1, 0.16, 1], [0.88, 0.2, 0.8], [0.12, 0.8, 0.7], [0.9, 0.78, 1.1]]) { ctx.save(); ctx.translate(W * x, H * y); ctx.beginPath(); for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = (i % 2 ? 14 : 34) * s * kH; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); } ctx.stroke(); ctx.restore(); } }
  const chalkX = (lt) => W * (0.08 + 0.92 * EASE.soft(clamp((lt - 0.25) / 1.7)));
  function chalkClip(ctx, lt) { ctx.beginPath(); ctx.rect(0, 0, chalkX(lt), H); ctx.clip(); }
  function chalkStick(ctx, lt, o) { if (lt < 0.2 || lt > 2.1) return; const kH = H / 1080, x = chalkX(lt), y = H * 0.5 + Math.sin(lt * 17) * H * 0.07; ctx.save(); ctx.globalAlpha = o * Math.min(1, (2.1 - lt) * 4); ctx.translate(x, y); ctx.rotate(-0.7);
    ctx.fillStyle = '#f4f1e6'; ctx.fillRect(0, -9 * kH, 90 * kH, 18 * kH); ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(0, 3 * kH, 90 * kH, 6 * kH); ctx.fillStyle = '#e9dfc4'; ctx.beginPath(); ctx.ellipse(90 * kH, 0, 5 * kH, 9 * kH, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
  function endCard(ctx, tl, t) { const C = tl.edits?.cards?.end || {}; const ES = tl.buildOpts?.endSec; if (ES === 0 || C.off) return; const es = ES == null || ES === '' ? 3.0 : Math.max(1, Math.min(30, +ES));
    const o = EASE.soft(clamp(lerpk(t, tl.duration - es, tl.duration - es + 0.7))); if (o <= 0) return; const F = cardFont(C); const k = Number(C.size) || 1; const msg = C.text ?? tl.story.moral; const fin = C.end ?? 'THE END';
    const CK = chalkLook(tl, C), lt = t - (tl.duration - es), fs = (c) => (CK ? chalkPat(c) : c), F2 = CK && !C.font ? `"${FONTS.kalam}",${FONT}` : F;
    bgMotion(ctx, C, (t - (tl.duration - es)) / es, o); ctx.save(); if (CK) chalkBg(ctx, o); else { ctx.globalAlpha = o * (C.bgA ?? 0.85); ctx.fillStyle = C.bg || '#000'; ctx.fillRect(0, 0, W, H); } ctx.globalAlpha = o; ctx.textAlign = 'center'; ctx.fillStyle = fs(C.color || (CK ? '#f6f4ea' : '#fff')); if (Array.isArray(C.layers)) { ctx.restore(); ctx.save(); if (CK) chalkClip(ctx, lt); CB.end = drawLayers(ctx, C.layers, tl.duration - es, tl.duration, t, o); ctx.restore(); if (CK) chalkStick(ctx, lt, o); return; } CB.end = []; if (CK) chalkClip(ctx, lt);
    let y = H / 2; if (msg) { ctx.font = `700 ${Math.round(40 * k)}px ${F2}`; const lines = wrap(ctx, msg, W * 0.8); y = H / 2 - (lines.length - 1) * 28 * k; lines.forEach((ln, i) => ctx.fillText(ln, W / 2, y + i * 56 * k)); y += lines.length * 56 * k; }
    if (fin) { ctx.fillStyle = fs(C.endColor || '#ffd166'); ctx.font = `${CK ? '700 ' : ''}${Math.round((CK ? 44 : 30) * k)}px ${F2}`; ctx.fillText(CK ? fin : spaced(fin).replace(/ {3}/g, '   '), W / 2, y + 30 * k); } ctx.restore(); if (CK) chalkStick(ctx, lt, o);
  }

  // ---------- weather & horror effects ----------
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  const sceneAt = (tl, t) => { let s = tl.scenes[0]; for (const sc of tl.scenes) if (t >= sc.start - 0.001) s = sc; return s; };
  function flashAt(tl, t) { let f = 0; const sc = sceneAt(tl, t); const T = sc?.weather === 'storm' ? thunderTimes(sc) : []; /* v1.54.60 also a storm picked in the editor */ for (const ct of T) { const d = t - ct; if (d >= 0 && d < 0.12) f = Math.max(f, 0.9); else if (d >= 0.2 && d < 0.3) f = Math.max(f, 0.5); } return f; }
  function shakeAt(tl, sc, t, frame) { let k = 0; for (const e of sc.events || []) if (e.kind === 'gesture' && e.name === 'shock' && t >= e.t0 && t < e.t0 + 0.6) k = 1; for (const c of tl.cues || []) if (c.kind === 'thunder' && t >= c.t && t < c.t + 0.5) k = Math.max(k, 0.7);
    return k ? [(hash(frame, 1) - 0.5) * 12 * k, (hash(frame, 2) - 0.5) * 8 * k] : [0, 0]; }
  function rain(ctx, frame, n, a) { ctx.save(); ctx.strokeStyle = `rgba(200,212,255,${a})`; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let i = 0; i < n; i++) { const x = hash(i, 7) * (W + 200) - 100, sp = 0.6 + hash(i, 9) * 0.8, y = ((hash(i, 3) * H + frame * 38 * sp) % (H + 60)) - 30; ctx.moveTo(x + (y / H) * 40, y); ctx.lineTo(x + (y / H) * 40 + 7, y + 22 * sp); } ctx.stroke(); ctx.restore(); }
  function fog(ctx, t) { ctx.save(); for (let i = 0; i < 4; i++) { const x = ((t * (12 + i * 6) + i * 400) % (W + 800)) - 400, y = H * (0.55 + 0.12 * Math.sin(i * 2 + t * 0.2)); const g = ctx.createRadialGradient(x, y, 20, x, y, 460);
      g.addColorStop(0, 'rgba(210,218,228,0.32)'); g.addColorStop(1, 'rgba(210,218,228,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); } ctx.restore(); }
  function wind(ctx, frame) { ctx.save(); for (let i = 0; i < 40; i++) { const sp = 0.5 + hash(i, 4); const x = ((hash(i, 5) * W + frame * 14 * sp) % (W + 40)) - 20, y = hash(i, 6) * H * 0.9 + Math.sin(frame * 0.1 + i) * 12;
      ctx.fillStyle = i % 3 ? 'rgba(120,90,50,0.7)' : 'rgba(80,110,40,0.7)'; ctx.beginPath(); ctx.ellipse(x, y, 4, 2, frame * 0.2 + i, 0, Math.PI * 2); ctx.fill(); } ctx.restore(); }

  function rollAt(tl, t) { if (tl._forceWide) return 0; let s = null; for (const x of autoShots(tl)) if (t >= x.t0 && t < x.t1) s = x; for (const x of tl.edits?.cams || []) if (t >= x.t0 && t < x.t1) s = x; if (!s) return 0;
    const K = s.t1 > s.t0 ? Math.min(1, Math.max(0, (t - s.t0) / (s.t1 - s.t0))) : 0; const hh = Math.sin(t * 1.3) * 0.012 + Math.sin(t * 3.1) * 0.004;
    const r = s.type === 'dutch' ? 0.13 * (s.dir === 'left' ? -1 : 1) : s.type === 'handheld' ? hh : s.type === 'selfie' ? hh * 1.6 + 0.04 : s.type === 'pov' ? hh * 0.8 : s.type === 'fpv' ? Math.sin(t * 1.9) * 0.06 : s.type === 'spiral' ? 0.28 * K * (s.dir === 'left' ? -1 : 1) + 0.0001
      : ['orbit', 'arc', 'aerial_orbit', 'bullet_time'].includes(s.type) ? Math.sin(K * Math.PI * 2) * 0.03 + 0.0001 : s.type === 's_curve' ? Math.sin(K * Math.PI * 2) * 0.025 + 0.0001 : 0; if (!r) return 0;
    const into = s.move === 'cut' ? 1 : Math.min(1, (t - s.t0) / 0.6), out = s.move === 'cut' ? 1 : Math.min(1, (s.t1 - t) / 0.6); const k = Math.min(into, out); return r * (k * k * (3 - 2 * k)); }
  // v1.19 transitions that move the picture: whip (slide + motion blur), zoom (punch through), glitch (digital break-up)
  function transFx(tl, t) { const D = 0.32; for (let i = 1; i < (tl.scenes || []).length; i++) { const s0 = tl.scenes[i].start; if (Math.abs(t - s0) >= D) continue; const kind = transIn(tl, i); if (!['whip', 'zoom', 'glitch'].includes(kind)) return null;
      const k = 1 - Math.abs(t - s0) / D; const before = t < s0; return { kind, k: k * k, before }; } return null; }
  function glitch(ctx, k, frame) { const n = 6 + Math.floor(k * 10); for (let i = 0; i < n; i++) { const y = Math.floor(hash(i, frame) * H), h = 6 + Math.floor(hash(i, frame + 7) * 40); const dx = (hash(i, frame + 3) - 0.5) * 120 * k;
      try { ctx.drawImage(ctx.canvas, 0, y, W, h, dx, y, W, h); } catch {} }
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.35 * k; ctx.fillStyle = frame % 2 ? '#ff0040' : '#00e5ff'; ctx.fillRect(0, Math.floor(hash(3, frame) * H), W, 4 + 20 * k); ctx.restore(); }
  // v1.19 looks on a shot: silhouette, mirror, through the window; freeze-frame flash
  function shotLook(ctx, tl, t, frame) { const s = rawShot(tl, t); if (!s || tl._forceWide) return;
    if (s.type === 'silhouette') { ctx.save(); ctx.globalCompositeOperation = 'multiply'; const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#ffd08a'); g.addColorStop(0.55, '#f08a3c'); g.addColorStop(1, '#5a1a05'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'screen'; const sun = ctx.createRadialGradient(W * 0.62, H * 0.32, 10, W * 0.62, H * 0.32, H * 0.5); sun.addColorStop(0, 'rgba(255,230,170,0.55)'); sun.addColorStop(1, 'rgba(255,230,170,0)'); ctx.fillStyle = sun; ctx.fillRect(0, 0, W, H); ctx.restore(); vignette(ctx, 0.4); }
    if (s.type === 'mirror') { ctx.save(); ctx.globalCompositeOperation = 'screen'; const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0.35, 'rgba(255,255,255,0)'); g.addColorStop(0.45, 'rgba(255,255,255,0.18)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(0.6, 'rgba(255,255,255,0.1)'); g.addColorStop(0.66, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
      ctx.save(); ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 46; ctx.strokeRect(23, 23, W - 46, H - 46); ctx.strokeStyle = '#c9a66b'; ctx.lineWidth = 6; ctx.strokeRect(46, 46, W - 92, H - 92); ctx.restore(); }
    if (s.type === 'window') { ctx.save(); ctx.fillStyle = '#1b1410'; const m = 120; ctx.fillRect(0, 0, W, m * 0.8); ctx.fillRect(0, H - m * 0.8, W, m * 0.8); ctx.fillRect(0, 0, m * 1.4, H); ctx.fillRect(W - m * 1.4, 0, m * 1.4, H); ctx.fillRect(W / 2 - 9, 0, 18, H); ctx.fillRect(0, H / 2 - 9, W, 18);
      ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = 'rgba(180,200,230,0.07)'; ctx.fillRect(m * 1.4, m * 0.8, W - m * 2.8, H - m * 1.6); ctx.restore(); }
    if (s.speed === 'freeze') { const d = t - s.t0, fz = Math.min(0.6, (s.t1 - s.t0) * 0.3); if (d >= fz && d < fz + 0.25) { ctx.save(); ctx.globalAlpha = 1 - (d - fz) / 0.25; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); } if (d >= fz) grain(ctx, frame, 0.12); }
    if (s.speed === 'slow' || s.speed === 'superslow') vignette(ctx, 0.18); }
  function blurAt(tl, t) { if (tl._forceWide) return 0; let s = null; for (const x of autoShots(tl)) if (t >= x.t0 && t < x.t1) s = x; for (const x of tl.edits?.cams || []) if (t >= x.t0 && t < x.t1) s = x; if (!s) return 0; const d = t - s.t0;
    if (s.type === 'whip_pan') return d < 0.35 ? 14 * (1 - d / 0.35) : 0; if (s.type === 'crash_zoom') return d < 0.3 ? 5 * (1 - d / 0.3) : 0; if (s.type === 'rack_focus') return d < 1.4 ? 7 * (1 - Math.min(1, Math.max(0, (d - 0.2) / 1.0))) : 0; if (s.type === 'fpv') return 0.8; return 0; }
  // v1.45 effect clips on the timeline (Effects track): edits.vfx = [{ t0, t1, kind, amt }] — eased in / out
  function vfxAt(tl, t, frame) { const L = tl.edits?.vfx; const V = { f: '', z: 1, dx: 0, dy: 0, flash: 0, glitch: 0, vig: 0, black: 0, white: 0, bars: 0 }; if (!L?.length || tl._noVfx) return V;
    for (const x of L) { if (!(t >= x.t0 && t < x.t1)) continue; const a = Math.max(0, Math.min(2, Number(x.amt ?? 1))); const u = (t - x.t0) / Math.max(0.05, x.t1 - x.t0); const e = Math.min(1, (t - x.t0) / 0.25, (x.t1 - t) / 0.25); const k = e * a;
      switch (x.kind) {
        case 'shake': V.dx += (hash(frame, 11) - 0.5) * 22 * k; V.dy += (hash(frame, 12) - 0.5) * 16 * k; V.z = Math.max(V.z, 1 + 0.04 * k); break;
        case 'flash': { const d = t - x.t0; V.flash = Math.max(V.flash, d < 0.45 ? (1 - d / 0.45) * Math.min(1, a) : 0); break; }
        case 'bw': V.f += ` grayscale(${Math.min(1, k)})`; break;
        case 'flashback': V.f += ` sepia(${0.7 * Math.min(1, k)}) contrast(${1 - 0.08 * k}) brightness(${1 + 0.05 * k})`; V.vig = Math.max(V.vig, 0.35 * k); break;
        case 'blur': V.f += ` blur(${(5 * k).toFixed(1)}px)`; break;
        case 'dream': V.f += ` blur(${(1.5 * k).toFixed(1)}px) brightness(${1 + 0.1 * k}) saturate(${1 + 0.2 * k})`; V.white = Math.max(V.white, 0.12 * k); break;
        case 'zoomin': V.z *= 1 + 0.18 * a * (u * u * (3 - 2 * u)); break;
        case 'zoomout': V.z *= 1 + 0.18 * a * (1 - u * u * (3 - 2 * u)); break;
        case 'punch': { const d = t - x.t0; V.z *= 1 + 0.22 * a * (d < 0.12 ? d / 0.12 : Math.max(0, 1 - (d - 0.12) / 0.35)); break; }
        case 'pulse': V.z *= 1 + 0.045 * k * Math.max(0, Math.sin(t * Math.PI * 2 * 1.2)) ** 4; V.vig = Math.max(V.vig, 0.3 * k); V.f += ` saturate(${1 + 0.2 * k})`; break;
        case 'glitch': V.glitch = Math.max(V.glitch, 0.6 * k); break;
        case 'vignette': V.vig = Math.max(V.vig, 0.6 * k); break;
        case 'dark': V.f += ` brightness(${1 - 0.45 * Math.min(1, k)})`; break;
        case 'fadeblack': V.black = Math.max(V.black, Math.min(1, u * 1.15) * Math.min(1, a)); break;
        case 'fadein': V.black = Math.max(V.black, (1 - Math.min(1, u * 1.15)) * Math.min(1, a)); break;
        case 'bars': V.bars = Math.max(V.bars, e * Math.min(1, a)); break;
        case 'thunder': { const d = (t - x.t0) % 2.2; V.flash = Math.max(V.flash, d < 0.1 ? 0.85 * a : d > 0.2 && d < 0.28 ? 0.45 * a : 0); V.f += ` brightness(${1 - 0.25 * Math.min(1, k)})`; break; }
      } }
    return V; }
  loadTextFonts();
  return function compose(ctx, src, tl, t, frame) { const VX = vfxAt(tl, t, frame);
    const look = tl.look || 'none'; const sc = sceneAt(tl, t) || {}; const [dx, dy] = shakeAt(tl, sc, t, frame); const zoomPad = dx || dy ? 1.02 : 1;
    const GR = tl.edits?.grade?.[sc.index] ?? lineGrade(tl, sc, t) ?? moodGrade(tl, sc); ctx.save(); let f = LOOK_FILTER[look] || 'none'; if (GR && GRADES[GR.preset]) f = (f === 'none' ? '' : f + ' ') + GRADES[GR.preset].f(Number(GR.amount ?? 1)); if (look === 'oldfilm') f += ` brightness(${1 + 0.06 * Math.sin(frame * 1.3)})`; { const bl = blurAt(tl, t); if (bl > 0.3) f = (f === 'none' ? '' : f + ' ') + `blur(${bl.toFixed(1)}px)`; } const tf = transFx(tl, t); const sh_ = tl._forceWide ? null : rawShot(tl, t); if (tf && tf.kind !== 'glitch') f = (f === 'none' ? '' : f + ' ') + `blur(${(tf.kind === 'whip' ? 18 : 7) * tf.k}px)`; if (sh_?.type === 'silhouette') f = (f === 'none' ? '' : f + ' ') + 'brightness(0.78) contrast(2.3) saturate(0.35)';
    if (VX.f) f = (f === 'none' ? '' : f) + VX.f; ctx.filter = f || 'none'; if (VX.z !== 1 || VX.dx || VX.dy) { ctx.translate(W / 2 + VX.dx, H / 2 + VX.dy); ctx.scale(VX.z, VX.z); ctx.translate(-W / 2, -H / 2); } if (sh_?.type === 'mirror') { ctx.translate(W, 0); ctx.scale(-1, 1); }
    if (tf?.kind === 'whip') ctx.translate((tf.before ? -1 : 1) * W * 0.45 * tf.k, 0); if (tf?.kind === 'zoom') { const z = 1 + (tf.before ? 0.7 : 0.45) * tf.k; ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2); }
    const roll = rollAt(tl, t); if (roll) { const z = Math.cos(Math.abs(roll)) + (W / H) * Math.sin(Math.abs(roll)); ctx.translate(W / 2 + dx, H / 2 + dy); ctx.rotate(roll); ctx.scale(z * zoomPad, z * zoomPad); ctx.drawImage(src, -W / 2, -H / 2, W, H); } else ctx.drawImage(src, dx - (W * (zoomPad - 1)) / 2, dy - (H * (zoomPad - 1)) / 2, W * zoomPad, H * zoomPad); ctx.restore();
    { const dk = darkAt(tl, sc, t); if (dk > 0.01) { const m = (c) => Math.round(255 - (255 - c) * dk); ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = `rgb(${m(46)},${m(58)},${m(112)})`; ctx.fillRect(0, 0, W, H); ctx.restore(); vignette(ctx, 0.45 * dk); } }
    if (GR) { if (Number(GR.vignette) > 0) vignette(ctx, Math.min(0.9, Number(GR.vignette) * 0.45)); if (Number(GR.grain) > 0) grain(ctx, frame, Math.min(0.5, Number(GR.grain) * 0.12)); }
    const bR = tl.backgrounds?.[sc.background]?.builder; const inRoom = !!(bR && !bR.out); const wx = inRoom && ['rain', 'storm', 'snow', 'fog'].includes(sc.weather) ? 'none' : sc.weather || 'none'; /* v1.54.60 inside a built chalk room the weather is only in its windows */
    if (wx === 'rain' || wx === 'storm') { ctx.fillStyle = 'rgba(20,30,60,0.18)'; ctx.fillRect(0, 0, W, H); rain(ctx, frame, wx === 'storm' ? 320 : 200, wx === 'storm' ? 0.45 : 0.32); }
    if (wx === 'underwater') { ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = 'rgba(40,140,190,0.55)'; ctx.fillRect(0, 0, W, H); ctx.restore(); ctx.save(); ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 6; i++) { const x0 = ((i * 260 + Math.sin(t * 0.4 + i) * 60) % (W + 200)) - 100; const g = ctx.createLinearGradient(x0, 0, x0 + 120, H); g.addColorStop(0, 'rgba(200,240,255,0.18)'); g.addColorStop(1, 'rgba(200,240,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x0 + 90, 0); ctx.lineTo(x0 + 260, H); ctx.lineTo(x0 + 120, H); ctx.fill(); } ctx.restore();
      ctx.save(); ctx.strokeStyle = 'rgba(230,248,255,0.75)'; ctx.lineWidth = 1.5; for (let i = 0; i < 50; i++) { const sp = 0.5 + hash(i, 3); const x = hash(i, 4) * W + Math.sin(frame * 0.05 + i) * 8; const y = H - ((hash(i, 5) * H + frame * 2.2 * sp) % (H + 20)); ctx.beginPath(); ctx.arc(x, y, 2 + sp * 4, 0, Math.PI * 2); ctx.stroke(); } ctx.restore(); }
    if (wx === 'snow') { ctx.save(); ctx.fillStyle = 'rgba(255,255,255,0.9)'; for (let i = 0; i < 160; i++) { const sp = 0.4 + hash(i, 2) * 0.6; const x = ((hash(i, 8) * W + Math.sin(frame * 0.03 + i) * 30) % W + W) % W, y = ((hash(i, 1) * H + frame * 3 * sp) % (H + 20)) - 10; ctx.beginPath(); ctx.arc(x, y, 1.5 + sp * 2.5, 0, Math.PI * 2); ctx.fill(); } ctx.restore(); }
    if (wx === 'fog') fog(ctx, t); if (wx === 'wind') wind(ctx, frame);
    const fl = flashAt(tl, t) * (inRoom ? 0.25 : 1); if (fl) { ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = `rgba(225,232,255,${fl * 0.7})`; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    if (look === 'film') { vignette(ctx, 0.35); grain(ctx, frame, 0.18); if (W > H) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H * 0.08); ctx.fillRect(0, H * 0.92, W, H * 0.08); } } /* v1.54.66 no cinema bars on a 9:16 video */
    if (look === 'oldfilm') { vignette(ctx, 0.6); grain(ctx, frame, 0.45); const fl = 0.08 * Math.sin(frame * 1.7) + 0.05 * Math.sin(frame * 4.1); if (fl > 0) { ctx.fillStyle = `rgba(255,240,200,${fl})`; ctx.fillRect(0, 0, W, H); }
      if (frame % 11 < 3) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect((frame * 397) % W, 0, 2, H); } }
    if (look === 'noir') { vignette(ctx, 0.55); grain(ctx, frame, 0.22); }
    if (look === 'dreamy') { const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H); g.addColorStop(0, 'rgba(255,230,240,0)'); g.addColorStop(1, 'rgba(255,225,235,0.28)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    if (look === 'horror') { vignette(ctx, 0.62); ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = 'rgba(20,60,90,0.16)'; ctx.fillRect(0, 0, W, H); ctx.restore(); grain(ctx, frame, 0.18); }
    if (look === 'vivid') vignette(ctx, 0.2);
    for (const b of tl.blacks || []) if (t >= b.t0 && t < b.t1) { ctx.save(); ctx.globalAlpha = Math.min(1, (t - b.t0) / 0.12, b.toEnd ? 1 : (b.t1 - t) / 0.3); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    shotLook(ctx, tl, t, frame); { const tf2 = transFx(tl, t); if (tf2?.kind === 'glitch') glitch(ctx, tf2.k, frame); if (tf2?.kind === 'zoom' || tf2?.kind === 'whip') { ctx.save(); ctx.globalAlpha = 0.25 * tf2.k; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); } }
    if (VX.vig) vignette(ctx, Math.min(0.9, VX.vig)); if (VX.glitch) glitch(ctx, VX.glitch, frame); if (VX.white) { ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = `rgba(255,255,255,${VX.white})`; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    if (VX.bars) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H * 0.1 * VX.bars); ctx.fillRect(0, H - H * 0.1 * VX.bars, W, H * 0.1 * VX.bars); }
    if (VX.flash) { ctx.save(); ctx.globalAlpha = Math.min(1, VX.flash); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); } if (VX.black) { ctx.save(); ctx.globalAlpha = Math.min(1, VX.black); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    if (SUBPREV.vx != null && W > H) { const VW = (W * 1080) / 3413; ctx.save(); ctx.translate(SUBPREV.vx * (W - VW), 0); ctx.scale(VW / 1080, H / 1920); drawTexts(ctx, textsOf(tl), t, 1080, 1920, frame); ctx.restore(); } /* v1.56.11 editor 9:16 view: the texts as the tall video draws them */ else drawTexts(ctx, textsOf(tl), t, W, H, frame);
    transition(ctx, tl, t); subtitle(ctx, tl, t); subPreview(ctx, tl, t); sceneCard(ctx, tl, t);
    { const tall = (fn, C) => { if (SUBPREV.vx == null || W <= H || Array.isArray(C?.layers)) return fn(ctx, tl, t); const w0 = W, h0 = H, VW = (W * 1080) / 3413; ctx.save(); ctx.translate(SUBPREV.vx * (W - VW), 0); ctx.scale(VW / 1080, H / 1920); W = 1080; H = 1920; bgMotion.off = true; try { fn(ctx, tl, t); } finally { W = w0; H = h0; bgMotion.off = false; ctx.restore(); } }; /* v1.75 editor 9:16 view: the start / end screen as the tall video draws it (the title was cut on both sides) */
      tall(titleCard, tl.edits?.cards?.title); tall(endCard, tl.edits?.cards?.end); }
  };
}
