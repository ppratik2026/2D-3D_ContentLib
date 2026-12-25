// On-screen text (v1.20): name strips, titles, chapter cards, location stamps, breaking news, comic pops, neon, notes,
// quotes, digital timers, word-by-word, glitch, stickers, caption boxes, Hindi headings, sports bars, YouTube outline.
// Items: { text, sub, style, anim, x, y (0–1, centre; empty = style default), size (×), color, font, t0, t1 }
const DEV = 'U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+20A8, U+20B9, U+25CC, U+A830-A839, U+A8E0-A8FF';
const FILES = [['AVBebas', 'bebas-neue-latin-400'], ['AVBangers', 'bangers-latin-400'], ['AVOrbitron', 'orbitron-latin-700'], ['AVPacifico', 'pacifico-latin-400'], ['AVPlayfair', 'playfair-display-latin-700'],
  ['AVRozha', 'rozha-one-latin-400'], ['AVRozha', 'rozha-one-devanagari-400', DEV], ['AVMono', 'share-tech-mono-latin-400'], ['AVTeko', 'teko-latin-700'], ['AVTeko', 'teko-devanagari-700', DEV], ['AVYatra', 'yatra-one-latin-400'], ['AVYatra', 'yatra-one-devanagari-400', DEV]];
const TTF = [['AVPoppins', 'Poppins-Bold'], ['AVMukta', 'Mukta-Bold'], ['AVKalam', 'Kalam-Bold'], ['AVHind', 'Hind-SemiBold']];
let fontsP = null;
export function loadTextFonts() { if (fontsP) return fontsP; if (typeof FontFace === 'undefined') return (fontsP = Promise.resolve());
  const all = [...FILES.map(([f, n, u]) => new FontFace(f, `url(av://app/app/fonts/text/${n}.woff2)`, u ? { unicodeRange: u } : {})), ...TTF.map(([f, n]) => new FontFace(f, `url(av://app/app/fonts/${n}.ttf)`))];
  return (fontsP = Promise.all(all.map((ff) => ff.load().then((x) => document.fonts.add(x)).catch(() => {})))); }

export const FONTS = { poppins: 'AVPoppins', bebas: 'AVBebas', bangers: 'AVBangers', orbitron: 'AVOrbitron', pacifico: 'AVPacifico', playfair: 'AVPlayfair', rozha: 'AVRozha', mono: 'AVMono', teko: 'AVTeko', yatra: 'AVYatra', kalam: 'AVKalam', mukta: 'AVMukta', hind: 'AVHind' };
// style: label, font, default position, default animation, colour
export const TEXT_STYLES = {
  lower_third: { label: 'Name strip (lower third)', font: 'poppins', x: 0.27, y: 0.82, anim: 'slide_left', color: '#ffb84d' },
  title: { label: 'Cinematic title', font: 'bebas', x: 0.5, y: 0.45, anim: 'fade', color: '#ffffff' },
  chapter: { label: 'Chapter card (full screen)', font: 'playfair', x: 0.5, y: 0.5, anim: 'fade', color: '#f3e6c4' },
  location: { label: 'Location / time stamp', font: 'mono', x: 0.2, y: 0.88, anim: 'typewriter', color: '#ffffff' },
  news: { label: 'Breaking news band', font: 'teko', x: 0.5, y: 0.9, anim: 'slide_up', color: '#d7141a' },
  comic: { label: 'Comic pop (BOOM!)', font: 'bangers', x: 0.5, y: 0.4, anim: 'pop', color: '#ffd400' },
  neon: { label: 'Neon glow', font: 'pacifico', x: 0.5, y: 0.3, anim: 'flicker', color: '#ff3df2' },
  note: { label: 'Handwritten note', font: 'kalam', x: 0.75, y: 0.25, anim: 'pop', color: '#fff27a' },
  quote: { label: 'Quote', font: 'playfair', x: 0.5, y: 0.5, anim: 'fade', color: '#ffffff' },
  digital: { label: 'Digital timer / score', font: 'orbitron', x: 0.5, y: 0.18, anim: 'pop', color: '#39ff88' },
  kinetic: { label: 'Word by word (kinetic)', font: 'teko', x: 0.5, y: 0.5, anim: 'word', color: '#ffffff' },
  glitch: { label: 'Glitch text', font: 'teko', x: 0.5, y: 0.45, anim: 'glitch', color: '#ffffff' },
  sticker: { label: 'Sticker / emoji pill', font: 'poppins', x: 0.78, y: 0.2, anim: 'bounce', color: '#ffffff' },
  caption: { label: 'Caption box', font: 'poppins', x: 0.5, y: 0.12, anim: 'fade', color: '#ffffff' },
  hindi: { label: 'Hindi heading (gold)', font: 'rozha', x: 0.5, y: 0.42, anim: 'zoom', color: '#ffd36b' },
  sports: { label: 'Sports / score bar', font: 'teko', x: 0.3, y: 0.86, anim: 'slide_left', color: '#1e6bff' },
  outline: { label: 'Bold outline (YouTube)', font: 'poppins', x: 0.5, y: 0.14, anim: 'pop', color: '#ffffff' },
  thought: { label: 'Thought cloud', font: 'kalam', x: 0.7, y: 0.22, anim: 'pop', color: '#ffffff' } };
export const TEXT_ANIMS = { auto: 'Style default', none: 'None', fade: 'Fade', pop: 'Pop', bounce: 'Bounce', slide_left: 'Slide from left', slide_up: 'Slide up', zoom: 'Zoom in', slide_right: 'Slide from right', slide_down: 'Drop in from above', zoom_out: 'Zoom out (big → normal)', blur_in: 'Blur → sharp', spin: 'Spin in', wipe: 'Wipe (left → right)', typewriter: 'Typewriter', word: 'Word by word', flicker: 'Neon flicker', glitch: 'Glitch' };

const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
// v1.54.44 the same motion choices as the start / end screen layers: easing, a way out, a gentle loop while it is on screen
const cl = (x) => Math.min(1, Math.max(0, x));
const bounceOut = (x) => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };
export const TEXT_EASE = { smooth: (x) => 1 - Math.pow(1 - cl(x), 3), soft: (x) => { x = cl(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }, slow: (x) => 1 - Math.pow(1 - cl(x), 5), bouncy: (x) => { x = cl(x); const c = 1.4; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); }, bounce: (x) => bounceOut(cl(x)), linear: cl };
const back = (x) => { x = Math.min(1, Math.max(0, x)); const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const hsh = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967295; };
function wrap(ctx, text, maxW) { const out = []; for (const para of String(text || '').split('\n')) { let line = ''; for (const w of para.split(/\s+/)) { const tt = line ? line + ' ' + w : w; if (ctx.measureText(tt).width > maxW && line) { out.push(line); line = w; } else line = tt; } out.push(line); } return out; }
function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

export function drawTexts(ctx, list, t, W, H, frame) { for (const it of list || []) if (t >= it.t0 && t < it.t1 && String(it.text || '').trim()) { ctx.save(); try { drawOne(ctx, it, t, W, H, frame); } catch {} ctx.restore(); } }

function drawOne(ctx, it, t, W, H, frame) {
  const S = TEXT_STYLES[it.style] || TEXT_STYLES.caption; const anim = !it.anim || it.anim === 'auto' ? S.anim : it.anim; const p = t - it.t0, q = it.t1 - t, dur = it.t1 - it.t0;
  const inS = Math.max(0.1, Number(it.inSec) || 0.45); const EZ = TEXT_EASE[it.ease] || ease; const k = EZ(p / inS); const outS = Math.max(0.1, Number(it.outSec) || 0.3); const qo = it.out && it.out !== 'fade' && it.out !== 'none' ? 1 - cl(q / outS) : 0; /* 0 → 1 while it leaves */
  const out = anim === 'none' && !it.out ? 1 : it.out === 'none' ? 1 : Math.min(1, q / outS); const col = it.color || S.color; const fam = `${FONTS[it.font] || FONTS[S.font]}, AVMukta, AVHind, sans-serif`;
  const V_ = W < H; /* v1.56.11 a 9:16 video: the text's own size / place there */ const sz = (V_ ? Number(it.sizeV ?? (it.size || 1) * 0.55) : (it.size || 1)) * H; const x = (V_ && it.xV != null ? it.xV : (it.x ?? S.x)) * W, y = (V_ && it.yV != null ? it.yV : (it.y ?? S.y)) * H; let text = String(it.text);
  // entry animation → alpha / scale / offset
  let a = anim === 'none' ? 1 : Math.min(k, out), sc = 1, dx = 0, dy = 0;
  if (anim === 'pop') sc = 0.3 + 0.7 * back(p / 0.35); if (anim === 'bounce') { sc = 0.3 + 0.7 * back(p / 0.4); dy = -Math.abs(Math.sin(p * 5)) * Math.exp(-p * 2.2) * 0.05 * H; }
  if (anim === 'zoom') sc = 1.6 - 0.6 * k; if (anim === 'slide_left') dx = -(1 - k) * W * 0.5; if (anim === 'slide_up') dy = (1 - k) * H * 0.25;
  if (anim === 'slide_right') dx = (1 - k) * W * 0.5; if (anim === 'slide_down') dy = -(1 - k) * H * 0.25; if (anim === 'zoom_out') sc = 0.35 + 0.65 * k; let rot = anim === 'spin' ? (1 - k) * Math.PI * 1.5 : 0; if (anim === 'spin') sc *= 0.3 + 0.7 * k;
  // the way out
  if (qo > 0) { const e2 = (TEXT_EASE[it.ease] || ease)(qo); if (it.out === 'up') dy -= e2 * H * 0.18; if (it.out === 'down') dy += e2 * H * 0.18; if (it.out === 'left') dx -= e2 * W * 0.5; if (it.out === 'right') dx += e2 * W * 0.5; if (it.out === 'zoom') sc *= 1 + e2 * 0.7; if (it.out === 'shrink') sc *= 1 - e2 * 0.9; a *= 1 - e2; }
  // a gentle loop while on screen
  const la = Number(it.loopAmt ?? 1), lw = (Number(it.loopSpeed) || 1) * Math.PI * 2 * 0.5; let glow = 0, shim = 0;
  if (it.loop === 'float') dy += Math.sin(p * lw) * 0.012 * H * la; if (it.loop === 'pulse') sc *= 1 + 0.045 * la * Math.sin(p * lw * 1.4); if (it.loop === 'sway') rot += 0.045 * la * Math.sin(p * lw); if (it.loop === 'drift') sc *= 1 + 0.05 * la * cl(p / Math.max(1, dur)); if (it.loop === 'glow') glow = (0.55 + 0.45 * Math.sin(p * lw * 1.3)) * la; if (it.loop === 'shimmer') shim = 0.12 * la * (0.5 + 0.5 * Math.sin(p * lw * 2));
  if (anim === 'flicker') a *= p < 0.8 ? (hsh(frame, 7) > 0.45 ? 1 : 0.15) : hsh(frame, 9) > 0.03 ? 1 : 0.4;
  if (anim === 'typewriter') { const n = Math.floor(p * 18); text = text.slice(0, n) + (Math.floor(p * 2.5) % 2 && n < text.length + 8 ? '▌' : ''); }
  ctx.globalAlpha = Math.max(0, Math.min(1, a * (1 - shim))); ctx.translate(x + dx, y + dy); if (rot) ctx.rotate(rot); ctx.scale(sc, sc); ctx.textBaseline = 'middle';
  const blurPx = (anim === 'blur_in' ? (1 - k) * 14 : 0) + (it.out === 'blur' ? qo * 14 : 0); if (blurPx > 0.2) ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
  if (anim === 'wipe' && k < 1) { ctx.beginPath(); ctx.rect(-W * 0.55, -H, W * 1.1 * k, H * 2); ctx.clip(); }
  if (glow > 0) { ctx.shadowColor = it.glowColor || it.color || S.color || '#fff'; ctx.shadowBlur = 8 + 26 * glow; }
  const glitch = anim === 'glitch' && (p < 0.6 || hsh(frame, 3) > 0.9);
  const words = (ctx, base) => { if (anim !== 'word') return null; const ws = text.split(/\s+/); const shown = Math.min(ws.length, Math.floor(p / 0.32) + 1); return ws.slice(0, shown).join(' '); };

  switch (it.style) {
    case 'lower_third': { ctx.font = `700 ${sz * 0.055}px ${fam}`; const w1 = ctx.measureText(text).width; ctx.font = `600 ${sz * 0.034}px ${fam}`; const w2 = it.sub ? ctx.measureText(it.sub).width : 0; const w = Math.max(w1, w2) + sz * 0.06; const h1 = sz * 0.075, h2 = it.sub ? sz * 0.05 : 0;
      ctx.fillStyle = col; ctx.fillRect(-w / 2 - sz * 0.012, -h1 / 2, sz * 0.012, h1 + h2); ctx.fillStyle = 'rgba(12,14,22,0.88)'; ctx.fillRect(-w / 2, -h1 / 2, w * Math.min(1, p / 0.4 + 0.05), h1);
      if (h2) { ctx.fillStyle = col; ctx.fillRect(-w / 2, h1 / 2, w * Math.min(1, p / 0.55), h2); }
      ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.font = `700 ${sz * 0.055}px ${fam}`; ctx.fillText(text, -w / 2 + sz * 0.03, 0); if (it.sub) { ctx.fillStyle = '#111'; ctx.font = `600 ${sz * 0.034}px ${fam}`; ctx.fillText(it.sub, -w / 2 + sz * 0.03, h1 / 2 + h2 / 2); } break; }
    case 'title': { ctx.textAlign = 'center'; const sp = 0.02 + 0.06 * (1 - k); ctx.font = `400 ${sz * 0.16}px ${fam}`; ctx.letterSpacing = `${sp * sz * 0.16}px`; ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = sz * 0.03; ctx.fillStyle = col;
      const L = wrap(ctx, text.toUpperCase(), W * 0.85); L.forEach((l, i) => ctx.fillText(l, 0, (i - (L.length - 1) / 2) * sz * 0.16)); if (it.sub) { ctx.letterSpacing = `${sz * 0.006}px`; ctx.font = `600 ${sz * 0.035}px ${FONTS.poppins}, AVMukta, sans-serif`; ctx.fillText(it.sub.toUpperCase(), 0, (L.length / 2) * sz * 0.16 + sz * 0.04); } break; }
    case 'chapter': { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = Math.min(k, out); ctx.fillStyle = '#0b0b0e'; ctx.fillRect(0, 0, W, H); ctx.translate(x, y); ctx.textAlign = 'center'; ctx.fillStyle = col;
      if (it.sub) { ctx.font = `700 ${sz * 0.035}px ${fam}`; ctx.letterSpacing = `${sz * 0.012}px`; ctx.fillText(it.sub.toUpperCase(), 0, -sz * 0.1); } ctx.letterSpacing = '0px'; ctx.font = `700 ${sz * 0.09}px ${fam}`; const L = wrap(ctx, text, W * 0.8); L.forEach((l, i) => ctx.fillText(l, 0, (i - (L.length - 1) / 2) * sz * 0.1));
      ctx.strokeStyle = col; ctx.globalAlpha *= 0.6; ctx.lineWidth = 2; const lw = W * 0.18 * k; ctx.beginPath(); ctx.moveTo(-lw, sz * 0.1 + (L.length - 1) * sz * 0.05); ctx.lineTo(lw, sz * 0.1 + (L.length - 1) * sz * 0.05); ctx.stroke(); break; }
    case 'location': { ctx.textAlign = 'left'; ctx.font = `400 ${sz * 0.042}px ${fam}`; ctx.shadowColor = '#000'; ctx.shadowBlur = 6; ctx.fillStyle = col; const L = text.split('\n'); L.forEach((l, i) => ctx.fillText(l, -W * 0.15, i * sz * 0.05)); if (it.sub) { ctx.font = `400 ${sz * 0.03}px ${fam}`; ctx.globalAlpha *= 0.8; ctx.fillText(it.sub, -W * 0.15, L.length * sz * 0.05); } break; }
    case 'news': { ctx.setTransform(1, 0, 0, 1, 0, dy); const bh = sz * 0.075, by = y - bh / 2; ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fillRect(0, by, W, bh); ctx.fillStyle = col; const lab = (it.sub || 'BREAKING NEWS').toUpperCase(); ctx.font = `700 ${sz * 0.06}px ${fam}`; const lw = ctx.measureText(lab).width + sz * 0.06;
      ctx.fillStyle = '#111'; ctx.textAlign = 'left'; ctx.save(); ctx.beginPath(); ctx.rect(lw, by, W - lw, bh); ctx.clip(); const tw = ctx.measureText(text).width; const sx = W - ((p * W * 0.18) % (tw + W)); ctx.fillText(text, sx, by + bh / 2 + sz * 0.005); ctx.restore();
      ctx.fillStyle = col; ctx.fillRect(0, by - sz * 0.01, lw, bh + sz * 0.02); ctx.fillStyle = '#fff'; ctx.fillText(lab, sz * 0.03, by + bh / 2 + sz * 0.005); break; }
    case 'comic': { ctx.rotate(-0.08 + Math.sin(p * 9) * 0.02 * Math.exp(-p * 2)); ctx.font = `400 ${sz * 0.15}px ${fam}`; ctx.textAlign = 'center'; const w = ctx.measureText(text).width; const R = Math.max(w * 0.62, sz * 0.14);
      ctx.beginPath(); for (let i = 0; i < 24; i++) { const ang = (i / 24) * Math.PI * 2, r = i % 2 ? R * 0.78 : R * 1.05; ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r * 0.62); } ctx.closePath(); ctx.fillStyle = '#e8262f'; ctx.fill(); ctx.lineWidth = sz * 0.008; ctx.strokeStyle = '#111'; ctx.stroke();
      ctx.lineJoin = 'round'; ctx.lineWidth = sz * 0.022; ctx.strokeStyle = '#111'; ctx.strokeText(text, 0, 0); ctx.fillStyle = col; ctx.fillText(text, 0, 0); break; }
    case 'neon': { ctx.textAlign = 'center'; ctx.font = `400 ${sz * 0.11}px ${fam}`; for (const b of [40, 20, 8]) { ctx.shadowColor = col; ctx.shadowBlur = b; ctx.fillStyle = col; ctx.fillText(text, 0, 0); } ctx.shadowBlur = 0; ctx.fillStyle = '#fff'; ctx.globalAlpha *= 0.85; ctx.fillText(text, 0, 0); break; }
    case 'note': { ctx.rotate(0.05); ctx.font = `700 ${sz * 0.05}px ${fam}`; const L = wrap(ctx, text, W * 0.28); const w = Math.max(...L.map((l) => ctx.measureText(l).width)) + sz * 0.08, h = L.length * sz * 0.065 + sz * 0.07;
      ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 6; ctx.fillStyle = col; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.shadowColor = 'transparent'; ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(-sz * 0.05, -h / 2 - sz * 0.015, sz * 0.1, sz * 0.03);
      ctx.fillStyle = '#2b2b2b'; ctx.textAlign = 'center'; L.forEach((l, i) => ctx.fillText(l, 0, -h / 2 + sz * 0.065 + i * sz * 0.065)); break; }
    case 'quote': { ctx.textAlign = 'center'; ctx.font = `700 ${sz * 0.06}px ${fam}`; const L = wrap(ctx, text, W * 0.7); const h = L.length * sz * 0.08 + sz * 0.12; const w = Math.max(...L.map((l) => ctx.measureText(l).width)) + sz * 0.2;
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; rrect(ctx, -w / 2, -h / 2, w, h, sz * 0.02); ctx.fill(); ctx.fillStyle = col; ctx.globalAlpha *= 0.5; ctx.font = `700 ${sz * 0.2}px ${fam}`; ctx.fillText('“', -w / 2 + sz * 0.06, -h / 2 + sz * 0.06); ctx.globalAlpha /= 0.5;
      ctx.font = `700 ${sz * 0.06}px ${fam}`; L.forEach((l, i) => ctx.fillText(l, 0, (i - (L.length - 1) / 2) * sz * 0.08 - (it.sub ? sz * 0.02 : 0))); if (it.sub) { ctx.font = `600 ${sz * 0.032}px ${FONTS.poppins}, AVMukta, sans-serif`; ctx.globalAlpha *= 0.8; ctx.fillText('— ' + it.sub, 0, h / 2 - sz * 0.045); } break; }
    case 'digital': { ctx.textAlign = 'center'; ctx.font = `700 ${sz * 0.075}px ${fam}`; const w = ctx.measureText(text).width + sz * 0.08, h = sz * 0.12; ctx.fillStyle = 'rgba(5,10,8,0.85)'; rrect(ctx, -w / 2, -h / 2, w, h, sz * 0.015); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
      ctx.shadowColor = col; ctx.shadowBlur = 16; ctx.fillStyle = col; ctx.fillText(text, 0, sz * 0.004); if (it.sub) { ctx.shadowBlur = 0; ctx.font = `700 ${sz * 0.026}px ${fam}`; ctx.fillText(it.sub.toUpperCase(), 0, h / 2 + sz * 0.03); } break; }
    case 'kinetic': { ctx.textAlign = 'center'; const ws = text.split(/\s+/); const shown = Math.min(ws.length, Math.floor(p / 0.3) + 1); ctx.font = `700 ${sz * 0.13}px ${fam}`; const L = wrap(ctx, ws.join(' '), W * 0.8); let n = 0;
      L.forEach((l, li) => { const lw = l.split(' '); let cx = -ctx.measureText(l).width / 2; for (const w_ of lw) { const idx = n++; const ww = ctx.measureText(w_ + ' ').width; if (idx < shown) { const age = p - idx * 0.3; ctx.save(); ctx.translate(cx + ww / 2, (li - (L.length - 1) / 2) * sz * 0.13); const s_ = 0.4 + 0.6 * back(age / 0.25); ctx.scale(s_, s_); ctx.fillStyle = idx % 3 === 2 ? (it.color || '#ffb84d') : '#fff'; ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 10; ctx.fillText(w_, 0, 0); ctx.restore(); } cx += ww; } }); break; }
    case 'glitch': { ctx.textAlign = 'center'; ctx.font = `700 ${sz * 0.14}px ${fam}`; const j = glitch ? sz * 0.012 : 0; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = '#ff0040'; ctx.fillText(text, -j - (glitch ? hsh(frame, 1) * 8 : 0), 0); ctx.fillStyle = '#00e5ff'; ctx.fillText(text, j, glitch ? 3 : 0); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = col; ctx.fillText(text, 0, 0);
      if (glitch) for (let i = 0; i < 3; i++) { const yy = (hsh(frame, i + 4) - 0.5) * sz * 0.12; ctx.clearRect && 0; ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(-W / 2, yy, W, 2); } break; }
    case 'sticker': { ctx.rotate(-0.06); ctx.font = `700 ${sz * 0.05}px ${fam}`; const tx = text; const w = ctx.measureText(tx).width + sz * 0.08, h = sz * 0.085; ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 5; ctx.fillStyle = col; rrect(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fill(); ctx.shadowColor = 'transparent';
      ctx.lineWidth = sz * 0.006; ctx.strokeStyle = '#111'; ctx.stroke(); ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.fillText(tx, 0, sz * 0.003); break; }
    case 'caption': { ctx.textAlign = 'center'; ctx.font = `700 ${sz * 0.045}px ${fam}`; const L = wrap(ctx, words(ctx) ?? text, W * 0.8); const w = Math.max(...L.map((l) => ctx.measureText(l).width)) + sz * 0.06, h = L.length * sz * 0.06 + sz * 0.03; ctx.fillStyle = 'rgba(0,0,0,0.65)'; rrect(ctx, -w / 2, -h / 2, w, h, sz * 0.012); ctx.fill(); ctx.fillStyle = col; L.forEach((l, i) => ctx.fillText(l, 0, (i - (L.length - 1) / 2) * sz * 0.06)); break; }
    case 'hindi': { ctx.textAlign = 'center'; ctx.font = `400 ${sz * 0.13}px ${fam}`; const L = wrap(ctx, text, W * 0.85); const g = ctx.createLinearGradient(0, -sz * 0.08, 0, sz * 0.08); g.addColorStop(0, '#fff4c2'); g.addColorStop(0.5, col); g.addColorStop(1, '#a8650d');
      ctx.lineJoin = 'round'; L.forEach((l, i) => { const yy = (i - (L.length - 1) / 2) * sz * 0.16; ctx.lineWidth = sz * 0.014; ctx.strokeStyle = '#3a1d00'; ctx.strokeText(l, 0, yy); ctx.shadowColor = 'rgba(255,200,80,0.6)'; ctx.shadowBlur = 18; ctx.fillStyle = g; ctx.fillText(l, 0, yy); ctx.shadowBlur = 0; }); if (it.sub) { ctx.font = `700 ${sz * 0.04}px ${FONTS.mukta}, sans-serif`; ctx.fillStyle = '#fff'; ctx.fillText(it.sub, 0, (L.length / 2) * sz * 0.16 + sz * 0.03); } break; }
    case 'sports': { ctx.transform(1, 0, -0.18, 1, 0, 0); ctx.font = `700 ${sz * 0.07}px ${fam}`; const w1 = ctx.measureText(text).width + sz * 0.06; ctx.font = `700 ${sz * 0.07}px ${fam}`; const w2 = it.sub ? ctx.measureText(it.sub).width + sz * 0.06 : 0; const h = sz * 0.085, w = w1 + w2;
      ctx.fillStyle = col; ctx.fillRect(-w / 2, -h / 2, w1 * Math.min(1, p / 0.35 + 0.05), h); if (w2) { ctx.fillStyle = '#ffcc00'; ctx.fillRect(-w / 2 + w1, -h / 2, w2 * Math.min(1, Math.max(0, p - 0.2) / 0.3), h); }
      ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.fillText(text.toUpperCase(), -w / 2 + sz * 0.03, sz * 0.006); if (w2) { ctx.fillStyle = '#111'; ctx.fillText(it.sub.toUpperCase(), -w / 2 + w1 + sz * 0.03, sz * 0.006); } break; }
    case 'outline': { ctx.textAlign = 'center'; ctx.font = `800 ${sz * 0.08}px ${fam}`; const L = wrap(ctx, words(ctx) ?? text, W * 0.85); ctx.lineJoin = 'round';
      L.forEach((l, i) => { const yy = (i - (L.length - 1) / 2) * sz * 0.095; ctx.lineWidth = sz * 0.018; ctx.strokeStyle = '#000'; ctx.strokeText(l, 0, yy); ctx.fillStyle = i % 2 ? (it.sub ? '#ffd400' : col) : col; ctx.fillText(l, 0, yy); }); break; }
    case 'thought': { ctx.font = `700 ${sz * 0.045}px ${fam}`; const L = wrap(ctx, text, W * 0.25); const w = Math.max(...L.map((l) => ctx.measureText(l).width)) + sz * 0.1, h = L.length * sz * 0.06 + sz * 0.08; ctx.fillStyle = col; ctx.strokeStyle = '#222'; ctx.lineWidth = 3;
      ctx.beginPath(); const n = 12; for (let i = 0; i < n; i++) { const ang = (i / n) * Math.PI * 2; ctx.moveTo(Math.cos(ang) * w * 0.5 + h * 0.2, Math.sin(ang) * h * 0.5); ctx.arc(Math.cos(ang) * w * 0.48, Math.sin(ang) * h * 0.48, h * 0.2, 0, Math.PI * 2); } ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, 0, w * 0.5, h * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      for (const [cx_, cy_, r_] of [[-w * 0.35, h * 0.75, h * 0.12], [-w * 0.48, h * 1.05, h * 0.07]]) { ctx.beginPath(); ctx.arc(cx_, cy_, r_, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = '#222'; ctx.textAlign = 'center'; L.forEach((l, i) => ctx.fillText(l, 0, (i - (L.length - 1) / 2) * sz * 0.06)); break; }
    default: { ctx.textAlign = 'center'; ctx.font = `700 ${sz * 0.06}px ${fam}`; ctx.fillStyle = col; ctx.fillText(text, 0, 0); }
  }
}
// where the texts of a timeline are (script texts are kept per scene so they follow the timing after new voices)
export function textsOf(tl) { const S = tl.scenes || []; const abs = (x) => { const sc = S[x.scene]; return sc ? { ...x, t0: sc.start + (x.at || 0), t1: sc.start + (x.at || 0) + (x.dur || 3) } : null; };
  return [...(tl.edits?.textsTaken ? [] : tl.texts || []), ...(tl.edits?.texts || [])].map(abs).filter(Boolean); }
