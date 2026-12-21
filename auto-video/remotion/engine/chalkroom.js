// v1.54.57 Chalk rooms, shared by the room builder (app/ui/roombuild.js) and the video engine (stage.js):
//  • drawRoom(L)  — the picture of a room layout (1920 × 1080 coordinates, any canvas size)
//  • liveRoom(L)  — the same room in the video: the fan turns, the clock ticks, the TV plays, the door opens,
//                   the lights go off — the still parts come from the saved picture, the moving parts are drawn per frame
//  • roomStateAt  — what the room does at a time (from the story actions tv_on / lights_off / fan_off …)
export const W = 1920, H = 1080, FLOOR = Math.round(H * 0.88);
const WHITE = [238, 236, 226], YEL = [247, 214, 92], PINK = [240, 140, 170], BLUE = [120, 180, 240], GREEN = [130, 210, 140], ORANGE = [244, 160, 80], RED = [230, 100, 90], BROWN = [200, 150, 100], LAMP = [255, 214, 120];
export const COLS = { brown: BROWN, blue: BLUE, pink: PINK, green: GREEN, yellow: YEL, orange: ORANGE, red: RED, white: [230, 230, 240] };
export const TONES = { board: ['⬛ Blackboard', [38, 42, 48]], green: ['🟩 Green board', [34, 58, 46]], blue: ['🟦 Blue wall', [36, 46, 72]], brown: ['🟫 Brown wall', [62, 48, 40]], maroon: ['🟥 Maroon wall', [66, 36, 46]], purple: ['🟪 Purple wall', [52, 42, 68]] };
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const cv = (w = W, h = H) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const hashS = (str) => { let h = 2166136261; for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a || 1e-6))); return t * t * (3 - 2 * t); };

// ---- chalk pen (same look as the ready-made chalk places); draws in 1920 × 1080 units on a canvas of any size ----
export class Chalk {
  constructor(night, w = W, h = H) { this.night = night; this.w = w; this.h = h; this.ink = cv(w, h); this.fills = cv(w, h); this.d = this.ink.getContext('2d'); this.f = this.fills.getContext('2d'); this.glows = []; this.r = rng(7); this.reset(); }
  reset() { for (const g of [this.d, this.f]) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.w, this.h); g.setTransform(this.w / W, 0, 0, this.h / H, 0, 0); g.lineJoin = 'round'; g.lineCap = 'round'; } this.glows = []; }
  seed(n) { this.r = rng(hashS(n) || 1); }
  line(pts, c = WHITE, w = 5, wob = 2.2) {
    const dense = []; for (let i = 0; i + 1 < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]; const n = Math.max(2, Math.floor(Math.hypot(x1 - x0, y1 - y0) / 14)); for (let k = 0; k < n; k++) dense.push([x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n]); }
    dense.push(pts[pts.length - 1]);
    for (let p = 0; p < 2; p++) { const ph = this.r() * 6; const g = this.d; g.beginPath();
      dense.forEach(([x, y], i) => { const qx = x + Math.sin(i * 0.45 + ph) * wob + (this.r() - 0.5) * 1.6, qy = y + Math.cos(i * 0.37 + ph) * wob + (this.r() - 0.5) * 1.6; if (i) g.lineTo(qx, qy); else g.moveTo(qx, qy); });
      g.strokeStyle = rgba(c, p ? 0.59 : 0.9); g.lineWidth = p ? Math.max(2, w - 2) : w; g.stroke(); }
  }
  rect(x0, y0, x1, y1, c = WHITE, w = 5, fill = null, alpha) { if (fill) this.hatch([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], fill, alpha); this.line([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], c, w); }
  circle(cx, cy, r, c = WHITE, w = 5, fill = null, a0 = 0, a1 = 360, ry = null) { ry = ry || r; const n = Math.max(12, Math.floor(r / 3)); const pts = []; for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; pts.push([cx + r * Math.cos(a), cy + ry * Math.sin(a)]); } if (fill) this.hatch(pts, fill); this.line(pts, c, w); }
  poly(p, c = WHITE, w = 5, fill = null, alpha) { if (fill) this.hatch(p, fill, alpha); this.line([...p, p[0]], c, w); }
  hatch(poly, c, alpha = 70) {
    const g = this.f; const path = () => { g.beginPath(); poly.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
    path(); g.fillStyle = rgba(c, alpha / 255); g.fill(); g.save(); path(); g.clip(); g.strokeStyle = rgba(c, 95 / 255); g.lineWidth = 3;
    const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]); const y0 = Math.min(...ys), y1 = Math.max(...ys), hh = y1 - y0; g.beginPath();
    for (let x = Math.min(...xs) - hh; x < Math.max(...xs); x += 13) { g.moveTo(x, y1); g.lineTo(x + hh, y0); } g.stroke(); g.restore();
  }
  // kind: 'fixed' (moon, diyas, gas) is part of the picture; 'lamp' and 'tv' can be switched off in the video
  glow(x, y, r = 220, c = LAMP, kind = 'fixed') { if (this.night || kind === 'tv') this.glows.push([x, y, r, c, kind]); }
  text(x, y, s, c = WHITE, size = 60) { this.d.font = `${size}px AVKalam, Kalam, cursive`; this.d.textBaseline = 'top'; this.d.fillStyle = rgba(c, 0.92); this.d.fillText(s, x, y); }
  // put the pen work on a canvas: fills and lines get the chalk grain
  paint(g, fillAlpha = 1) { const N = grain(this.w, this.h); const tmp = scratch(this.w, this.h); const tg = tmp.getContext('2d');
    for (const [src, n, a] of [[this.fills, N.fill, fillAlpha], [this.ink, N.ink, 1]]) { tg.globalCompositeOperation = 'copy'; tg.drawImage(src, 0, 0); tg.globalCompositeOperation = 'destination-in'; tg.drawImage(n, 0, 0); tg.globalCompositeOperation = 'source-over'; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = a; g.drawImage(tmp, 0, 0); g.restore(); } }
}
const NOISE = {}; // chalk grain per canvas size (made once)
function grain(w = W, h = H) { const key = w + 'x' + h; if (NOISE[key]) return NOISE[key]; const mk = (lo) => { const c = cv(w, h); const g = c.getContext('2d'); const im = g.createImageData(w, h); const r = rng(99); for (let i = 0; i < w * h; i++) { const v = Math.max(0, Math.min(255, 128 + (r() + r() + r() - 1.5) * 85)); im.data[i * 4 + 3] = Math.max(lo, v > 95 ? 255 : v * 2.2); } g.putImageData(im, 0, 0); return c; }; return (NOISE[key] = { ink: mk(0), fill: mk(150) }); }
const SCR = {}; const scratch = (w, h) => (SCR[w + 'x' + h] ||= cv(w, h));

// ---- the things you can put in a room ----
// draw(b, it, x0, s, base): base = true leaves out the moving part (it is drawn by LIVE in the video)
const SY = FLOOR - 112; // seat height of chairs and sofas
const tvBox = (it) => { const s = it.s || 1, w = 500 * s, cx = it.x, tw = 340 * s; return { cx, tw, x0: cx - tw / 2, x1: cx + tw / 2, y0: FLOOR - 470, y1: FLOOR - 250, w }; };
const doorBox = (it) => { const s = it.s || 1, w = 230 * s, h = 440 * s, x0 = it.x - w / 2; return { x0, x1: x0 + w, y0: FLOOR - h, y1: FLOOR, w, h }; };
export const ITEMS = {
  window: { label: '🪟 Window', at: 'wall', w: 380, h: 300, y: 170, draw(b, it, x0, s) { const w = 380 * s, h = 300 * s, y = it.y; b.rect(x0, y, x0 + w, y + h, WHITE, 6, b.night ? [30, 50, 90] : BLUE); b.line([[x0 + w / 2, y], [x0 + w / 2, y + h]], WHITE, 4); b.line([[x0, y + h / 2], [x0 + w, y + h / 2]], WHITE, 4);
      if (b.night) { b.circle(x0 + w * 0.75, y + h * 0.25, 26 * s, YEL, 4, YEL); b.glow(x0 + w * 0.75, y + h * 0.25, 120 * s, [200, 210, 255]); } else { b.circle(x0 + w * 0.25, y + h * 0.7, 40 * s, GREEN, 4, null, 180, 360); b.circle(x0 + w * 0.6, y + h * 0.75, 55 * s, GREEN, 4, null, 180, 360); }
      if (it.c !== 'none') { const c = COLS[it.c] || PINK; for (const [sx, ex] of [[x0 - 40, x0 + 30], [x0 + w + 40, x0 + w - 30]]) { const p = [[sx, y - 20], [ex, y - 20], [(sx + ex) / 2 + (ex - sx) * 0.2, y + h + 30], [sx, y + h + 30]]; b.hatch(p, c, 60); b.line([...p, p[0]], c, 4); } b.line([[x0 - 70, y - 22], [x0 + w + 70, y - 22]], BROWN, 6); } } },
  door: { label: '🚪 Door', at: 'floor', w: 230, h: 440, draw(b, it, x0, s, base) { const D = doorBox(it); b.rect(D.x0, D.y0, D.x1, D.y1, WHITE, 6, b.night ? [10, 12, 20] : [24, 26, 34], 235); /* the doorway (seen when it opens) */ if (!base) LIVE.door(b, it, { doors: {} }); },
    seats: (it) => [{ type: 'door', x: it.x / W, y: 0.88, id: it.id }] },
  sofa: { label: '🛋 Sofa', at: 'floor', w: 520, h: 290, draw(b, it, x0, s) { const c = COLS[it.c] || BLUE, w = 440 * s, x1 = x0 + 40 + w; x0 += 40;
      b.rect(x0, SY - 140, x1, SY - 10, WHITE, 6, c); b.rect(x0 - 40, SY - 60, x0 + 20, FLOOR - 30, WHITE, 6, c); b.rect(x1 - 20, SY - 60, x1 + 40, FLOOR - 30, WHITE, 6, c); b.rect(x0 + 20, SY - 10, x1 - 20, SY + 40, WHITE, 5, c);
      b.line([[(x0 + x1) / 2, SY - 10], [(x0 + x1) / 2, SY + 40]], WHITE, 4); b.rect(x0 + 20, SY + 40, x1 - 20, FLOOR - 30, WHITE, 5); for (const lx of [x0 - 20, x1 + 20]) b.line([[lx, FLOOR - 30], [lx, FLOOR]], WHITE, 6); },
    // two places; sd = your own shift of each place (drag the yellow dot); cover = the cushion front is drawn in front of the sitter (sitting IN the sofa)
    seats: (it) => { const s = it.s || 1, x0 = it.x - 220 * s, sd = it.sd || []; const cw = 0.5 * 440 * s / W; return [[0.3, 1], [0.78, -1]].map(([f, face], i) => ({ type: 'seat', x: (x0 + f * 440 * s + (sd[i] || 0)) / W, y: 0.88, face, cover: (SY - 6) / H, w: cw, tight: 1, cx0: (x0 + 20) / W, cx1: (x0 + 440 * s - 20) / W })); } },
  chair: { label: '🪑 Chair', at: 'floor', w: 140, h: 270, draw(b, it) { const f = it.face || 1, x = it.x, c = COLS[it.c] || BROWN, bx = x - f * 60; b.line([[bx, SY - 150], [bx, FLOOR]], WHITE, 6); b.line([[x + f * 55, SY], [x + f * 55, FLOOR]], WHITE, 6);
      b.rect(Math.min(bx, x + f * 60), SY - 14, Math.max(bx, x + f * 60), SY + 6, WHITE, 5, c); b.rect(Math.min(bx, bx + f * 14) - 4, SY - 150, Math.max(bx, bx + f * 14) + 4, SY - 20, WHITE, 4, c); },
    seats: (it) => [{ type: 'seat', x: (it.x + ((it.sd || [])[0] || 0)) / W, y: 0.88, face: it.face || 1 }], noScale: true },
  stool: { label: '🪑 Stool (moodha)', at: 'floor', w: 130, h: 120, draw(b, it) { const x = it.x, c = COLS[it.c] || ORANGE; b.circle(x, SY, 62, WHITE, 5, c, 0, 360, 16); b.hatch([[x - 55, SY + 6], [x + 55, SY + 6], [x + 45, FLOOR], [x - 45, FLOOR]], c, 60); b.line([[x - 55, SY + 6], [x - 45, FLOOR], [x + 45, FLOOR], [x + 55, SY + 6]], WHITE, 5); b.line([[x - 50, SY + 50], [x + 50, SY + 50]], WHITE, 3); },
    seats: (it) => [{ type: 'seat', x: (it.x + ((it.sd || [])[0] || 0)) / W, y: 0.88 }], noScale: true },
  table: { label: '🍽 Table', at: 'floor', w: 360, h: 175, draw(b, it, x0, s) { const w = 340 * s, top = FLOOR - 170; x0 += 10 * s; b.rect(x0, top, x0 + w, top + 22, WHITE, 5, COLS[it.c] || BROWN); for (const lx of [x0 + 20, x0 + w - 20]) b.line([[lx, top + 22], [lx, FLOOR]], WHITE, 6);
      if (it.cup !== false) { b.rect(x0 + w * 0.3, top - 34, x0 + w * 0.3 + 30, top, WHITE, 4, [230, 230, 240]); b.circle(x0 + w * 0.68, top - 6, 34, WHITE, 4, ORANGE, 180, 360, 20); } } },
  tv: { label: '📺 TV + stand', at: 'floor', w: 500, h: 470, draw(b, it, x0, s, base) { const w = 500 * s, cx = x0 + w / 2; b.rect(x0, FLOOR - 190, x0 + w, FLOOR, WHITE, 6, COLS[it.c] || BROWN); b.line([[cx, FLOOR - 190], [cx, FLOOR]], WHITE, 4);
      const T = tvBox(it); const on = !base && it.on; b.rect(T.x0, T.y0, T.x1, T.y1, WHITE, 6, on ? [110, 150, 200] : [40, 42, 50], on ? 120 : 200); b.line([[cx - 30, FLOOR - 250], [cx - 60, FLOOR - 190]], WHITE, 4); b.line([[cx + 30, FLOOR - 250], [cx + 60, FLOOR - 190]], WHITE, 4); b.glow(cx, FLOOR - 360, 300, [150, 190, 255], 'tv'); } },
  almari: { label: '🚪 Almari (wardrobe)', at: 'floor', w: 290, h: 570, draw(b, it, x0, s) { const w = 280 * s, h = 560 * s; b.rect(x0, FLOOR - h, x0 + w, FLOOR, WHITE, 6, COLS[it.c] || BROWN); b.line([[x0 + w / 2, FLOOR - h], [x0 + w / 2, FLOOR]], WHITE, 4); b.rect(x0 - 10, FLOOR - h - 24, x0 + w + 10, FLOOR - h, WHITE, 5, COLS[it.c] || BROWN);
      b.circle(x0 + w / 2 - 20, FLOOR - h * 0.5, 8, WHITE, 3); b.circle(x0 + w / 2 + 20, FLOOR - h * 0.5, 8, WHITE, 3); b.line([[x0 + 20, FLOOR - 70], [x0 + w - 20, FLOOR - 70]], WHITE, 3); } },
  bed: { label: '🛏 Bed', at: 'floor', w: 720, h: 340, draw(b, it, x0, s) { const f = it.face || 1, w = 680 * s, c = COLS[it.c] || PINK; const hx = f > 0 ? x0 : x0 + w + 40, bx0 = f > 0 ? x0 + 40 : x0, bx1 = bx0 + w;
      b.rect(hx, FLOOR - 330, hx + 40, FLOOR, WHITE, 6, BROWN); b.rect(bx0, FLOOR - 160, bx1, FLOOR - 90, WHITE, 6, [230, 230, 240]); b.rect(bx0, FLOOR - 90, bx1, FLOOR - 40, WHITE, 6, BROWN);
      const qx0 = f > 0 ? bx0 + w * 0.32 : bx0, qx1 = f > 0 ? bx1 : bx1 - w * 0.32; b.hatch([[qx0, FLOOR - 165], [qx1, FLOOR - 165], [qx1, FLOOR - 95], [qx0, FLOOR - 95]], c, 90);
      b.circle(f > 0 ? bx0 + 100 : bx1 - 100, FLOOR - 185, 75, WHITE, 5, [240, 240, 250], 0, 360, 32); for (const lx of [bx0 + 20, bx1 - 20]) b.line([[lx, FLOOR - 40], [lx, FLOOR]], WHITE, 6); },
    // the bed: a person lies on the mattress (not on the floor), the quilt is drawn over them, the head stays on the pillow
    seats: (it) => { const f = it.face || 1, s = it.s || 1, w = 680 * s, x0 = it.x - 360 * s, bx0 = f > 0 ? x0 + 40 : x0, bx1 = bx0 + w; const qx0 = f > 0 ? bx0 + w * 0.3 : bx0, qx1 = f > 0 ? bx1 : bx1 - w * 0.3;
      return [{ type: 'bed', x: (bx0 + bx1) / 2 / W, y: (FLOOR - 150) / H, w: w / W, face: f, cover: (FLOOR - 162) / H, tight: 1, cx0: qx0 / W, cx1: qx1 / W, quilt: 1, qb: (FLOOR - 92) / H, qc: it.c || 'pink', id: it.id }, { type: 'seat', x: (it.x - f * 200 * s + ((it.sd || [])[1] || 0)) / W, y: 0.88, face: f }]; } },
  fridge: { label: '🧊 Fridge', at: 'floor', w: 220, h: 480, draw(b, it, x0, s) { const w = 210 * s, h = 470 * s; b.rect(x0, FLOOR - h, x0 + w, FLOOR, WHITE, 6, COLS[it.c] || [200, 210, 225]); b.line([[x0, FLOOR - h * 0.66], [x0 + w, FLOOR - h * 0.66]], WHITE, 4); b.line([[x0 + w - 24, FLOOR - h * 0.9], [x0 + w - 24, FLOOR - h * 0.74]], WHITE, 5); b.line([[x0 + w - 24, FLOOR - h * 0.58], [x0 + w - 24, FLOOR - h * 0.4]], WHITE, 5); } },
  kitchen: { label: '🍳 Kitchen platform', at: 'floor', w: 700, h: 320, draw(b, it, x0, s) { const w = 700 * s, top = FLOOR - 250; b.rect(x0, top, x0 + w, FLOOR, WHITE, 6, COLS[it.c] || [150, 160, 170]); for (let i = 1; i < 4; i++) b.line([[x0 + w * i / 4, top + 30], [x0 + w * i / 4, FLOOR]], WHITE, 3); b.line([[x0, top + 30], [x0 + w, top + 30]], WHITE, 4);
      const gx = x0 + w * 0.25; b.rect(gx - 90, top - 26, gx + 90, top, WHITE, 5, [80, 80, 90]); for (const d of [-45, 45]) { b.circle(gx + d, top - 34, 26, WHITE, 3, null, 180, 360, 8); b.glow(gx + d, top - 34, 60, [120, 160, 255]); }
      b.circle(x0 + w * 0.7, top - 40, 50, WHITE, 5, [180, 180, 190], 180, 360, 40); b.line([[x0 + w * 0.7 + 50, top - 40], [x0 + w * 0.7 + 110, top - 60]], WHITE, 5); } },
  shelf: { label: '📚 Bookshelf', at: 'floor', w: 320, h: 480, draw(b, it, x0, s) { const w = 320 * s, h = 470 * s; b.rect(x0, FLOOR - h, x0 + w, FLOOR, WHITE, 6, COLS[it.c] || BROWN); const cs = [RED, BLUE, YEL, GREEN, PINK, ORANGE];
      for (let r = 0; r < 3; r++) { const yb = FLOOR - h + (r + 1) * h / 3.2; b.line([[x0, yb], [x0 + w, yb]], WHITE, 4); let bx = x0 + 18; for (let k = 0; k < 6 && bx < x0 + w - 40; k++) { const bw = 22 + (k * 7 + r * 5) % 16, bh = 70 + (k * 13 + r * 11) % 40; b.rect(bx, yb - bh, bx + bw, yb - 3, WHITE, 3, cs[(k + r) % cs.length]); bx += bw + 8; } } } },
  lamp: { label: '💡 Floor lamp', at: 'floor', w: 120, h: 390, draw(b, it) { const x = it.x, c = COLS[it.c] || YEL; b.line([[x, FLOOR], [x, FLOOR - 300]], WHITE, 5); b.line([[x - 40, FLOOR], [x + 40, FLOOR]], WHITE, 5); const p = [[x - 50, FLOOR - 300], [x + 50, FLOOR - 300], [x + 20, FLOOR - 380], [x - 20, FLOOR - 380]]; b.hatch(p, c); b.line([...p, p[0]], c, 5); b.glow(x, FLOOR - 340, 320, LAMP, 'lamp'); }, noScale: true },
  plant: { label: '🪴 Plant', at: 'floor', w: 300, h: 260, draw(b, it) { const x = it.x; const p = [[x - 40, FLOOR], [x + 40, FLOOR], [x + 50, FLOOR - 90], [x - 50, FLOOR - 90]]; b.hatch(p, COLS[it.c] || ORANGE); b.line([...p, p[0]], COLS[it.c] || ORANGE, 5);
      for (const a of [-60, -25, 0, 25, 60]) { const r = (a - 90) * Math.PI / 180, tx = x + 140 * Math.cos(r), ty = FLOOR - 90 + 160 * Math.sin(r); b.line([[x, FLOOR - 90], [(x + tx) / 2 + 15, (FLOOR - 90 + ty) / 2], [tx, ty]], GREEN, 5); b.circle(tx, ty, 26, GREEN, 4, GREEN, 0, 360, 16); } }, noScale: true },
  rug: { label: '🟠 Rug (dari)', at: 'rug', w: 680, h: 90, draw(b, it, x0, s) { b.circle(it.x, FLOOR + 50, 340 * s, COLS[it.c] || ORANGE, 4, COLS[it.c] || ORANGE, 0, 360, 40); } },
  clock: { label: '🕒 Wall clock', at: 'wall', w: 100, h: 100, y: 150, draw(b, it, x0, s, base) { const x = it.x, y = it.y + 50; b.circle(x, y, 48, WHITE, 5, [80, 80, 80]); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; b.line([[x + 38 * Math.cos(a), y + 38 * Math.sin(a)], [x + 44 * Math.cos(a), y + 44 * Math.sin(a)]], WHITE, 3, 0.3); } if (!base) LIVE.clock(b, it, { t: 0 }); }, noScale: true },
  photo: { label: '🖼 Photo frame', at: 'wall', w: 150, h: 120, y: 170, draw(b, it, x0, s) { const w = 150 * s, h = 120 * s, y = it.y, c = COLS[it.c] || YEL; b.rect(x0, y, x0 + w, y + h, c, 5); b.circle(x0 + w / 2, y + h * 0.42, Math.min(w, h) * 0.18, WHITE, 3); b.circle(x0 + w / 2, y + h * 0.95, Math.min(w, h) * 0.32, WHITE, 3, null, 180, 360); } },
  calendar: { label: '📅 Calendar', at: 'wall', w: 120, h: 160, y: 200, draw(b, it, x0) { const y = it.y; b.rect(x0, y, x0 + 120, y + 160, WHITE, 4, [230, 230, 240]); b.rect(x0, y, x0 + 120, y + 40, WHITE, 4, COLS[it.c] || RED); for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) b.line([[x0 + 16 + k * 26, y + 66 + r * 30], [x0 + 30 + k * 26, y + 66 + r * 30]], WHITE, 3, 0.4); b.circle(x0 + 60, y - 8, 7, WHITE, 3); }, noScale: true },
  fan: { label: '🌀 Ceiling fan', at: 'ceil', w: 420, h: 130, draw(b, it, x0, s, base) { const x = it.x; b.line([[x, 0], [x, 90]], WHITE, 5); if (!base) LIVE.fan(b, it, { fan: 0.6 }); else b.circle(x, 100, 26, WHITE, 5, [150, 150, 160], 0, 360, 14); }, noScale: true },
  bulb: { label: '💡 Hanging bulb', at: 'ceil', w: 80, h: 160, draw(b, it, x0, s, base) { const x = it.x; b.line([[x, 0], [x, 120]], WHITE, 3); if (!base) LIVE.bulb(b, it, { lights: 1 }); b.glow(x, 140, 260, LAMP, 'lamp'); }, noScale: true },
  mandir: { label: '🛕 Pooja corner', at: 'wall', w: 240, h: 230, y: 330, draw(b, it, x0) { const y = it.y; b.rect(x0, y + 60, x0 + 240, y + 230, WHITE, 5, ORANGE); b.line([[x0 - 10, y + 60], [x0 + 120, y], [x0 + 250, y + 60]], WHITE, 5); b.circle(x0 + 120, y + 150, 30, YEL, 4, YEL); b.circle(x0 + 60, y + 215, 12, YEL, 3, YEL, 180, 360); b.glow(x0 + 60, y + 205, 110, [255, 190, 90]); b.circle(x0 + 180, y + 215, 12, YEL, 3, YEL, 180, 360); b.glow(x0 + 180, y + 205, 110, [255, 190, 90]); }, noScale: true },
};
// the moving parts (drawn every frame in the video; in the builder picture they are drawn still)
export const LIVE = {
  fan(b, it, st) { const x = it.x, a0 = st.fan || 0; const bl = [0, 1, 2].map((j) => { const a = a0 + j * 2.0944; return { c: Math.cos(a), s: Math.sin(a) }; }).sort((p, q) => p.s - q.s);
    for (const { c, s } of bl) { if (s >= 0) continue; b.circle(x + 70 * c, 103 + 3 * s, 10 + 64 * Math.abs(c), WHITE, 3, [170, 170, 182], 0, 360, 11 + 3 * s); }
    b.circle(x, 100, 26, WHITE, 5, [150, 150, 160], 0, 360, 14);
    for (const { c, s } of bl) { if (s < 0) continue; b.circle(x + 70 * c, 106 + 3 * s, 10 + 64 * Math.abs(c), WHITE, 4, [205, 205, 215], 0, 360, 12 + 3 * s); } },
  clock(b, it, st) { const x = it.x, y = it.y + 50, t = st.t || 0, h0 = hashS(it.id || 'c') % 720; const sec = Math.floor(t + (h0 % 60)), mn = h0 % 60 + t / 60, hr = Math.floor(h0 / 60) + mn / 60;
    const hand = (a, r, c, w) => b.line([[x, y], [x + r * Math.sin(a), y - r * Math.cos(a)]], c, w, 0.3);
    hand(hr / 12 * 6.2832, 22, WHITE, 5); hand(mn / 60 * 6.2832, 34, WHITE, 4); hand(sec / 60 * 6.2832, 38, RED, 2); },
  door(b, it, st) { const D = doorBox(it), k = Math.max(0, Math.min(1, st.doors?.[it.id] || 0)), c = COLS[it.c] || BROWN; const hingeL = (it.face || 1) > 0; const hx = hingeL ? D.x0 : D.x1, dir = hingeL ? 1 : -1;
    const wl = D.w * (1 - 0.82 * Math.sin(k * 1.4)), lift = D.h * 0.07 * Math.sin(k * 1.4); const fx = hx + dir * wl;
    b.poly([[hx, D.y0], [fx, D.y0 - lift], [fx, D.y1 + lift * 0.4], [hx, D.y1]], WHITE, 6, c, 200);
    if (k < 0.5) { const px0 = hx + dir * wl * 0.15, px1 = hx + dir * wl * 0.85; b.rect(Math.min(px0, px1), D.y0 + D.h * 0.1, Math.max(px0, px1), D.y0 + D.h * 0.45, WHITE, 3); b.rect(Math.min(px0, px1), D.y0 + D.h * 0.55, Math.max(px0, px1), D.y0 + D.h * 0.9, WHITE, 3); }
    b.circle(hx + dir * wl * 0.88, D.y0 + D.h * 0.5, 11, YEL, 4, YEL); },
  bulb(b, it, st) { const on = (st.lights ?? 1) > 0.5; b.circle(it.x, 138, 18, on ? YEL : [150, 150, 150], 4, on ? YEL : [90, 90, 95]); },
  tv() {}, // the screen is drawn by tvScreen (it glows, so it is drawn after the room gets dark)
};
export const LAYER = { rug: 0, wall: 1, ceil: 1, floor: 2 };
export const boxOf = (it) => { const D = ITEMS[it.k]; const s = D.noScale ? 1 : it.s || 1; const w = D.w * s, h = D.h * s;
  if (D.at === 'wall') return [it.x - w / 2, it.y, it.x + w / 2, it.y + h]; if (D.at === 'ceil') return [it.x - w / 2, 0, it.x + w / 2, h]; if (D.at === 'rug') return [it.x - w / 2, FLOOR, it.x + w / 2, FLOOR + h]; return [it.x - w / 2, FLOOR - h, it.x + w / 2, FLOOR]; };
const sorted = (L) => (L.items || []).filter((it) => ITEMS[it.k]).map((it, i) => [it, i]).sort((p, q) => LAYER[ITEMS[p[0].k].at] - LAYER[ITEMS[q[0].k].at] || p[1] - q[1]).map((p) => p[0]);

function glowLayer(list, w, h, blur) { const gl = cv(w, h); const gg = gl.getContext('2d'); gg.fillStyle = '#000'; gg.fillRect(0, 0, w, h); gg.setTransform(w / W, 0, 0, h / H, 0, 0); gg.globalCompositeOperation = 'lighter';
  for (const [x, y, r, c] of list) { const rg = gg.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, rgba(c, 0.75)); rg.addColorStop(0.5, rgba(c, 0.22)); rg.addColorStop(1, rgba(c, 0)); gg.fillStyle = rg; gg.fillRect(x - r, y - r, r * 2, r * 2); }
  const out = cv(w, h); const og = out.getContext('2d'); og.filter = `blur(${blur}px)`; og.drawImage(gl, 0, 0); return out; }

// the picture of a room. o.base: without the moving parts and without the lamp / TV light (the video adds them)
export function drawRoom(L, out, o = {}) {
  const w = out.width, h = out.height, k = w / W; const night = !!L.night; const tone0 = (TONES[L.tone] || TONES.board)[1]; const tone = night ? [tone0[0] * 0.62, tone0[1] * 0.66, tone0[2] * 0.85 + 12].map(Math.round) : tone0;
  const g = out.getContext('2d'); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.filter = 'none';
  const lg = g.createLinearGradient(0, 0, 0, h); for (const [p, kk] of [[0, 0.95], [0.5, 1.07], [1, 0.95]]) lg.addColorStop(p, `rgb(${tone.map((c) => Math.round(c * kk)).join(',')})`); g.fillStyle = lg; g.fillRect(0, 0, w, h);
  { const r = rng(hashS('smudge' + (L.seed || 1))); g.filter = `blur(${Math.round(60 * k)}px)`; g.setTransform(k, 0, 0, h / H, 0, 0); for (let i = 0; i < 26; i++) { const x = r() * W, y = r() * H, rr = 80 + r() * 180; g.fillStyle = `rgba(200,200,200,${(6 + r() * 10) / 255 * 2.4})`; g.beginPath(); g.ellipse(x, y, rr, rr * 0.5, 0, 0, Math.PI * 2); g.fill(); } g.filter = 'none'; g.setTransform(1, 0, 0, 1, 0, 0); }
  const b = new Chalk(night, w, h);
  b.seed('floor'); b.line([[0, FLOOR], [W, FLOOR]], WHITE, 6); if (L.floor !== 'none') { for (let i = -8; i <= 8; i++) b.line([[W / 2 + i * 130, FLOOR], [W / 2 + i * 300, H + 10]], WHITE, 2, 1.2); if (L.floor === 'tiles') for (const yy of [FLOOR + 30, FLOOR + 72, H - 8]) b.line([[0, yy], [W, yy]], WHITE, 2, 1); }
  for (const it of sorted(L)) { const D = ITEMS[it.k]; b.seed(it.id || it.k); const s = D.noScale ? 1 : it.s || 1; D.draw(b, it, it.x - D.w * s / 2, s, !!o.base); }
  if (L.title) { b.seed('title'); b.text(80, 40, L.title, YEL, 70); }
  if (night && L.stars !== false) { b.seed('stars'); for (const [x, y] of [[200, 110], [640, 70], [1240, 90], [1760, 120]]) b.text(x, y, '*', YEL, 60); }
  const N = grain(w, h); const fl = cv(w, h); const fg = fl.getContext('2d'); fg.drawImage(b.fills, 0, 0); fg.globalCompositeOperation = 'destination-in'; fg.drawImage(N.fill, 0, 0);
  const ik = cv(w, h); const ig = ik.getContext('2d'); ig.drawImage(b.ink, 0, 0); ig.globalCompositeOperation = 'destination-in'; ig.drawImage(N.ink, 0, 0);
  g.globalAlpha = night ? 0.8 : 1; g.drawImage(fl, 0, 0); g.globalAlpha = 1;
  const glows = b.glows.filter((x) => (o.base ? x[4] === 'fixed' : x[4] !== 'tv' || night || (L.items || []).some((it) => it.k === 'tv' && it.on)));
  if (glows.length) { g.globalCompositeOperation = 'screen'; g.drawImage(glowLayer(glows, w, h, Math.round(25 * k)), 0, 0); g.globalCompositeOperation = 'source-over'; }
  g.drawImage(ik, 0, 0);
  if (!o.base) for (const it of sorted(L)) if (it.k === 'tv' && it.on) { g.save(); tvScreen(g, it, { t: 2, tv: 1 }, k); g.restore(); }
  if (night) { const vg = g.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.75); vg.addColorStop(0, 'rgba(0,0,10,0)'); vg.addColorStop(1, 'rgba(0,0,10,0.45)'); g.fillStyle = vg; g.fillRect(0, 0, w, h); }
  g.restore(); return out;
}
// places to sit / lie / walk in, for the engine (x, y as parts of the picture)
export function seatsOf(L) { const out = []; for (const it of L.items || []) { const D = ITEMS[it.k]; if (D?.seats) out.push(...D.seats(it)); } return out.map((s) => ({ ...s, x: +Math.max(0.01, Math.min(0.99, s.x)).toFixed(4) })); }

// the quilt drawn over someone asleep on a built bed (a hump of cloth; the head stays out on the pillow)
export function drawQuilt(c = 'pink', night = false) { const w = 640, h = 280; const out = cv(w, h); const g = out.getContext('2d'); const col = COLS[c] || PINK;
  const P = [[20, 1075]]; for (let i = 0; i <= 24; i++) { const a = i / 24; const x = 40 + a * 1840; const pl = Math.pow(Math.max(0, Math.min(1, a / 0.14, (1 - a) / 0.06)), 0.5); const y = 1075 - pl * (760 + 90 * Math.sin(a * 9) - 120 * a); P.push([x, Math.min(1075, y + 60)]); } /* flat on top like a sheet over a body, a fold or two */ P.push([1900, 1075]);
  g.setTransform(w / W, 0, 0, h / H, 0, 0); g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = rgba(col.map((v) => Math.round(v * (night ? 0.35 : 0.5))), 1); g.fill(); g.setTransform(1, 0, 0, 1, 0, 0);
  const b = new Chalk(night, w, h); b.seed('quilt' + c); b.poly(P, WHITE, 12, col, 150); for (let k = 1; k < 4; k++) b.line([[40 + k * 460, 1060], [40 + k * 460 + 60, 330]], WHITE, 6, 3); b.paint(g, 1); return out; }

// ---- the TV picture: cricket, news, cartoon, serial (changes every few seconds) ----
const CH = ['cricket', 'news', 'cartoon', 'serial'];
function tvScreen(g, it, st, k) { const T = tvBox(it); const on = Math.max(0, Math.min(1, st.tv ?? 0)); if (on <= 0) return; const t = st.t || 0;
  const ch = it.ch && CH.includes(it.ch) ? it.ch : CH[Math.floor((t + (hashS(it.id || 'tv') % 7)) / 6) % CH.length];
  g.save(); g.setTransform(k, 0, 0, k, 0, 0); const x0 = T.x0 + 7, y0 = T.y0 + 7, x1 = T.x1 - 7, y1 = T.y1 - 7, w = x1 - x0, h = y1 - y0;
  /* switching on: a bright line that opens up (old TV) */ const open = sm(0, 1, on); const hh = h * open; const cy = (y0 + y1) / 2;
  g.beginPath(); g.rect(x0, cy - hh / 2, w, Math.max(2, hh)); g.clip();
  const F = (c, a = 1) => { g.fillStyle = typeof c === 'string' ? c : rgba(c, a); };
  if (ch === 'cricket') { F([70, 150, 80]); g.fillRect(x0, y0, w, h); F([196, 170, 110]); g.fillRect(x0 + w * 0.42, y0 + h * 0.25, w * 0.16, h * 0.75); F('#fff'); g.fillRect(x0 + w * 0.48, y0 + h * 0.3, 3, 18); const q = (t * 0.9) % 1; g.beginPath(); g.arc(x0 + w * 0.5, y0 + h * (0.95 - 0.6 * q), 5, 0, 7); F([230, 60, 50]); g.fill();
    F([235, 235, 235]); g.fillRect(x0 + w * 0.47, y0 + h * 0.62, 10, 26); F([40, 40, 60]); g.fillRect(x0 + 8, y0 + 8, 74, 20); F('#fff'); g.font = 'bold 15px sans-serif'; g.fillText('IND 2' + (Math.floor(t / 3) % 90 + 10) + '/3', x0 + 12, y0 + 24); }
  else if (ch === 'news') { F([30, 60, 130]); g.fillRect(x0, y0, w, h); F([235, 200, 170]); g.beginPath(); g.arc(x0 + w * 0.35, y0 + h * 0.42, h * 0.16, 0, 7); g.fill(); F([60, 60, 80]); g.fillRect(x0 + w * 0.22, y0 + h * 0.58, w * 0.26, h * 0.3); F([255, 255, 255]); g.fillRect(x0 + w * 0.6, y0 + h * 0.2, w * 0.32, h * 0.35);
    F([200, 30, 40]); g.fillRect(x0, y1 - h * 0.18, w, h * 0.18); F('#fff'); g.font = 'bold 18px sans-serif'; g.fillText('BREAKING NEWS • AAJ KI TAAZA KHABAR • ', x0 + w - ((t * 70) % (w + 420)), y1 - h * 0.05); F([30, 60, 130]); g.fillRect(x0 + w * 0.62, y0 + h * 0.24, w * 0.28, h * 0.08); }
  else if (ch === 'cartoon') { F([255, 214, 102]); g.fillRect(x0, y0, w, h); for (let i = 0; i < 3; i++) { const bx = x0 + w * (0.2 + 0.3 * i), by = y0 + h * (0.6 - 0.3 * Math.abs(Math.sin(t * 3 + i))); F([[230, 80, 120], [80, 160, 230], [120, 200, 90]][i]); g.beginPath(); g.arc(bx, by, h * 0.13, 0, 7); g.fill(); F('#fff'); g.beginPath(); g.arc(bx - 6, by - 6, 5, 0, 7); g.arc(bx + 8, by - 6, 5, 0, 7); g.fill(); } }
  else { F([150, 90, 140]); g.fillRect(x0, y0, w, h); F([255, 225, 230, 0.25]); g.fillRect(x0, y0, w, h * 0.5); const z = 1 + 0.06 * Math.sin(t * 0.8);
    for (const [fx, c] of [[0.33, [230, 90, 140]], [0.67, [80, 110, 190]]]) { F([235, 200, 170]); g.beginPath(); g.arc(x0 + w * fx, y0 + h * 0.42, h * 0.13 * z, 0, 7); g.fill(); F(c); g.fillRect(x0 + w * fx - h * 0.13, y0 + h * 0.55, h * 0.26, h * 0.45); } }
  /* scan lines + a little flicker */ F([255, 255, 255], 0.05 + 0.04 * Math.sin(t * 50)); for (let y = y0; y < y1; y += 4) g.fillRect(x0, y, w, 1);
  if (on < 1) { F([255, 255, 255], 0.9 * (1 - on)); g.fillRect(x0, y0, w, h); }
  g.restore(); }

// ---- the room in the video ----
// st = { t, fan (angle), lights 0..1, tv 0..1, doors: { itemId: 0..1 } }
export function liveRoom(L, baseImg, w = 1280, h = 720) {
  const out = cv(w, h); const g = out.getContext('2d'); const k = w / W; const night = !!L.night; const items = sorted(L);
  const dry = new Chalk(night, 16, 9); for (const it of items) { const D = ITEMS[it.k]; const s = D.noScale ? 1 : it.s || 1; D.draw(dry, it, it.x - D.w * s / 2, s, true); }
  const lampG = dry.glows.filter((x) => x[4] === 'lamp'), tvG = dry.glows.filter((x) => x[4] === 'tv');
  const lampL = lampG.length ? glowLayer(lampG, w, h, Math.round(25 * k)) : null, tvL = tvG.length ? glowLayer(tvG, w, h, Math.round(25 * k)) : null;
  const pen = new Chalk(night, w, h); const moving = items.filter((it) => LIVE[it.k] && it.k !== 'tv'); const tvs = items.filter((it) => it.k === 'tv'); let last = '';
  const has = { fan: items.some((it) => it.k === 'fan'), tv: tvs.length > 0, lamp: lampG.length > 0, clock: items.some((it) => it.k === 'clock'), door: items.some((it) => it.k === 'door') };
  function update(st) {
    const dark = 1 - Math.max(0, Math.min(1, st.lights ?? 1)); const key = [has.fan ? Math.round((st.fan || 0) * 40) : 0, has.clock ? Math.floor(st.t || 0) : 0, has.tv && st.tv > 0 ? Math.floor((st.t || 0) * 15) : 0, (st.tv || 0).toFixed(2), dark.toFixed(2), JSON.stringify(st.doors || {})].join('|');
    if (key === last) return false; last = key;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.drawImage(baseImg, 0, 0, w, h);
    pen.reset(); for (const it of moving) { pen.seed((it.id || it.k) + 'live'); LIVE[it.k](pen, it, st); } pen.paint(g, night ? 0.8 : 1);
    if (dark > 0) { g.fillStyle = `rgba(4,6,18,${dark * (night ? 0.62 : 0.34)})`; g.fillRect(0, 0, w, h); }
    for (const it of tvs) tvScreen(g, it, st, k);
    g.globalCompositeOperation = 'screen'; if (lampL && night) { g.globalAlpha = 1 - dark; if (g.globalAlpha > 0.01) g.drawImage(lampL, 0, 0); } if (tvL && (st.tv || 0) > 0) { g.globalAlpha = Math.min(1, st.tv) * (night ? 0.85 : 0.35) * (0.85 + 0.15 * Math.sin((st.t || 0) * 7)); g.drawImage(tvL, 0, 0); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; return true; }
  update({ t: 0, fan: 0, lights: 1, tv: tvs.some((it) => it.on) ? 1 : 0, doors: {} });
  return { canvas: out, update, has, doorIds: items.filter((it) => it.k === 'door').map((it) => it.id) };
}

// ---- what the room does at time t (pure: used by the engine and by the sound mixer) ----
// events: the scene's story actions ({ kind: 'gesture', name, t0, t1 }); the switch is pressed a little after the gesture starts
export const ROOM_ACTS = ['tv_on', 'tv_off', 'lights_off', 'lights_on', 'fan_on', 'fan_off'];
export const pressAt = (e) => e.t0 + Math.min(0.55, (e.t1 - e.t0) * 0.45);
export function roomSwitches(L, events) { const items = L?.items || []; const S = { tv: [], lights: [], fan: [] }; const init = { tv: items.some((it) => it.k === 'tv' && it.on) ? 1 : 0, lights: 1, fan: items.some((it) => it.k === 'fan') && !items.some((it) => it.k === 'fan' && it.on === false) ? 1 : 0 };
  for (const e of events || []) if (e.kind === 'gesture' && ROOM_ACTS.includes(e.name)) { const [what, v] = e.name.split('_'); S[what].push([pressAt(e), v === 'on' ? 1 : 0]); }
  for (const k of Object.keys(S)) S[k].sort((a, b) => a[0] - b[0]); return { S, init }; }
const valAt = (list, v0, t, ramp) => { let v = v0, from = v0, at = -1e9; for (const [ti, to] of list) { if (ti > t) break; from = v; v = to; at = ti; } if (ramp <= 0 || at < -1e8) return v; return from + (v - from) * sm(at, at + ramp, t); };
export function roomStateAt(L, sw, t, t0) { const { S, init } = sw; const fanSpeed = (x) => valAt(S.fan, init.fan, x, 1.8);
  let a = 0; if (init.fan || S.fan.length) { const dt = 1 / 30; for (let x = t0; x < t; x += dt) a += fanSpeed(x) * Math.min(dt, t - x) * 7.5; }
  return { t: t - t0, fan: a, fanSpeed: fanSpeed(t), lights: valAt(S.lights, init.lights, t, 0.12), tv: valAt(S.tv, init.tv, t, 0.3) }; }

// ---- ready-made starting rooms ----
export const START = {
  living: { tone: 'board', floor: 'lines', items: [['window', 960, 170], ['sofa', 420], ['tv', 1530], ['clock', 1350, 150], ['photo', 1600, 160], ['rug', 1000], ['lamp', 80], ['plant', 1840], ['fan', 960]] },
  bedroom: { tone: 'blue', floor: 'lines', items: [['window', 1340, 170, { c: 'blue' }], ['bed', 640], ['almari', 1720], ['lamp', 1090], ['photo', 640, 200, { c: 'pink' }], ['door', 120]] },
  kitchen: { tone: 'green', floor: 'tiles', items: [['window', 960, 160, { c: 'none' }], ['kitchen', 900], ['fridge', 1500], ['calendar', 1720, 220], ['stool', 300], ['bulb', 960]] },
  empty: { tone: 'board', floor: 'lines', items: [] } };
export const fromStart = (k) => { const S = START[k] || START.empty; let n = 0; return { tone: S.tone, floor: S.floor, night: false, seed: Math.floor(Math.random() * 1e6), items: S.items.map(([kk, x, y, o]) => ({ id: `${kk}${++n}_${Date.now() % 1e5}`, k: kk, x, y: y ?? ITEMS[kk].y ?? 200, s: 1, face: 1, ...(o || {}) })) }; };

// ---- v1.54.58 put a new thing where it does not cover the others (builder "Add", rooms from words) ----
export function freeSpot(L, it) { const D = ITEMS[it.k]; const same = D.at === 'rug' ? L.items.filter((o) => o !== it && ITEMS[o.k].at === 'rug') : L.items.filter((o) => o !== it && ITEMS[o.k].at !== 'rug');
  const ys = D.at === 'wall' ? [it.y, 150, 260, 90] : [it.y]; let best = null;
  for (const y of ys) for (let x = D.w / 2 + 20; x <= W - D.w / 2 - 20; x += 40) { const t = { ...it, x, y }; const [a0, b0, a1, b1] = boxOf(t); let cov = 0;
    for (const o of same) { const [c0, d0, c1, d1] = boxOf(o); cov += Math.max(0, Math.min(a1, c1) - Math.max(a0, c0)) * Math.max(0, Math.min(b1, d1) - Math.max(b0, d0)); }
    const score = cov + Math.abs(x - (it.want ?? W / 2)) * 2; if (!best || score < best.s) best = { s: score, x, y }; }
  if (best) { it.x = best.x; it.y = best.y; } delete it.want; return it; }

// ---- v1.54.58 a room from a few words: "chhota ghar, sofa, TV, mandir, raat" → a builder layout ----
const WORDS = [ // [item, words, how many, where it likes to be (x)]
  ['bed', /\b(bed|palang|palung|khaat|khat|charpai|charpaai|bistar|bedroom|sone ka kamra)\b/, 1, 640], ['kitchen', /\b(kitchen|rasoi|rasoda|platform|stove|gas|chulha|chula)\b/, 1, 900],
  ['sofa', /\b(sofa|couch|settee|divan|diwan)\b/, 1, 520], ['tv', /\b(tv|t\.v\.?|television|tele ?vision)\b/, 1, 1500], ['almari', /\b(almari|almira|almirah|wardrobe|cupboard)\b/, 1, 1720],
  ['fridge', /\b(fridge|refrigerator|frij)\b/, 1, 1500], ['shelf', /\b(shelf|bookshelf|books?|kitab|kitaab|library)\b/, 1, 1650], ['table', /\b(table|mez|mej|dining|desk|padhai)\b/, 1, 1000],
  ['chair', /\b(chairs?|kursi|kursiyan)\b/, 1, 1250], ['stool', /\b(stool|moodha|mudha|peedha|pidha)\b/, 1, 300], ['lamp', /\b(lamp|lalten|lantern)\b/, 1, 90], ['plant', /\b(plant|paudha|paudhe|gamla|tulsi)\b/, 1, 1840],
  ['rug', /\b(rug|dari|durrie|carpet|chatai)\b/, 1, 960], ['clock', /\b(clock|ghadi|ghari)\b/, 1, 1350], ['photo', /\b(photo|frame|tasveer|tasvir|picture)\b/, 1, 1600], ['calendar', /\b(calendar|calender)\b/, 1, 1720],
  ['mandir', /\b(mandir|pooja|puja|temple|bhagwan|bhagvan|bhagwan ji)\b/, 1, 1700], ['fan', /\b(fan|pankha|pankhaa)\b/, 1, 960], ['bulb', /\b(bulb|light|batti)\b/, 1, 960],
  ['window', /\b(window|khidki|khidkee)\b/, 1, 960], ['door', /\b(door|darwaza|darwaja|darvaza|darvaja|gate|entrance)\b/, 1, 120]];
const COLW = { red: 'red', laal: 'red', lal: 'red', blue: 'blue', neela: 'blue', nila: 'blue', green: 'green', hara: 'green', pink: 'pink', gulabi: 'pink', yellow: 'yellow', peela: 'yellow', pila: 'yellow', orange: 'orange', brown: 'brown', bhura: 'brown', white: 'white', safed: 'white' };
const hash = (s) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export function roomFromWords(text, o = {}) {
  const s = ' ' + String(text || '').toLowerCase().replace(/[,;:/|+&]/g, ' , ').replace(/\s+/g, ' ') + ' ';
  const night = o.night ?? /\b(night|raat|rat ko|andhera|midnight)\b/.test(s);
  const small = /\b(chhota|chota|chhoti|choti|small|tiny|garib|gareeb|poor|kholi|jhopdi|jhonpdi|chawl)\b/.test(s), rich = /\b(bada|badi|big|rich|amir|ameer|bungalow|bangla|haveli|luxury)\b/.test(s);
  const want = WORDS.filter(([, re]) => re.test(s)).map(([k, , , x]) => [k, x]);
  const kind = want.some(([k]) => k === 'bed') || /\b(bedroom|sone)\b/.test(s) ? 'bedroom' : want.some(([k]) => k === 'kitchen') ? 'kitchen' : 'living';
  const L = want.length ? { tone: kind === 'bedroom' ? 'blue' : kind === 'kitchen' ? 'green' : 'board', floor: kind === 'kitchen' ? 'tiles' : 'lines', night: false, seed: 0, items: [] } : fromStart(kind);
  L.night = !!night; L.seed = hash(s) % 1e6; L.words = String(text || '').slice(0, 200);
  for (const [k, re] of [['maroon', /\b(maroon|laal deewar|red wall)\b/], ['green', /\b(green wall|hari deewar|hara kamra)\b/], ['blue', /\b(blue wall|neeli deewar)\b/], ['brown', /\b(brown wall|lakdi|wooden)\b/], ['purple', /\b(purple|jamuni)\b/]]) if (re.test(s)) L.tone = k;
  if (/\b(tiles?|marble)\b/.test(s)) L.floor = 'tiles'; else if (/\b(plain floor|kachcha|mitti)\b/.test(s)) L.floor = 'plain';
  if (want.length) { const has = (k) => want.some(([x]) => x === k);
    if (!has('window')) want.push(['window', kind === 'bedroom' ? 1340 : 960]); if (!has('door')) want.push(['door', 120]); /* every room: a window and a door to come in by */
    if (!small && !has('fan') && !has('bulb')) want.push([kind === 'kitchen' ? 'bulb' : 'fan', 960]); if (small && !has('bulb') && !has('fan')) want.push(['bulb', 960]);
    if (rich) for (const [k, x] of [['lamp', 90], ['plant', 1840], ['rug', 960], ['photo', 1600], ['clock', 1350]]) if (!has(k)) want.push([k, x]);
    const order = (k) => ({ floor: 0, rug: 2, wall: 1, ceil: 1 })[ITEMS[k].at] ?? 0; const big = (k) => -(ITEMS[k].w || 0);
    want.sort((a, b) => (a[0] === 'door' ? -1 : b[0] === 'door' ? 1 : order(a[0]) - order(b[0]) || big(a[0]) - big(b[0])));
    let n = 0; for (const [k, x] of want) { const D = ITEMS[k]; const it = { id: `${k}${++n}_${L.seed % 1e5}`, k, x, y: D.y ?? 200, s: 1, face: 1 };
      const cm = new RegExp(`\\b(${Object.keys(COLW).join('|')})\\s+(\\w+\\s+)?` + (WORDS.find((w) => w[0] === k)?.[1].source.replace(/^\\b\(|\)\\b$/g, '') || k)).exec(s); if (cm && ['sofa', 'chair', 'stool', 'bed', 'lamp', 'window', 'almari'].includes(k)) it.c = COLW[cm[1]];
      if (k === 'door') { it.x = 120; } else if (D.at === 'ceil') { it.x = n % 2 ? 960 : 700; } else { it.want = x; freeSpot(L, it); }
      if (k === 'tv' && /\b(tv (chal|on)|tv chalu|watching tv|tv dekh)/.test(s)) it.on = true; if (k === 'bed' && it.x > W / 2) it.face = -1;
      L.items.push(it); } }
  return L; }
