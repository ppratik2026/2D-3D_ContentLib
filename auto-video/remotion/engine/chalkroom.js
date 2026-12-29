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
export const HZ = Math.round(H * 0.6); // v1.54.59 outside: where the far ground meets the sky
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
  // ---- v1.54.59 outside: they stand on the far ground line (HZ) or on the near ground (FLOOR) ----
  house: { label: '🏠 House', at: 'back', out: 1, w: 380, h: 340, draw(b, it, x0, s) { const w = 340 * s, hb = 230 * s, c = COLS[it.c] || ORANGE; x0 += 20 * s; b.rect(x0, HZ - hb, x0 + w, HZ, WHITE, 5, c, 90); b.poly([[x0 - 20 * s, HZ - hb], [x0 + w / 2, HZ - hb - 110 * s], [x0 + w + 20 * s, HZ - hb]], WHITE, 5, RED, 110);
      b.rect(x0 + w * 0.4, HZ - 120 * s, x0 + w * 0.6, HZ, WHITE, 4, BROWN, 140); const wy = HZ - 190 * s; for (const wx of [x0 + w * 0.12, x0 + w * 0.68]) { b.rect(wx, wy, wx + w * 0.2, wy + 70 * s, WHITE, 4, b.night ? YEL : BLUE, b.night ? 170 : 90); b.line([[wx + w * 0.1, wy], [wx + w * 0.1, wy + 70 * s]], WHITE, 3); if (b.night) b.glow(wx + w * 0.1, wy + 35 * s, 90 * s, LAMP); } } },
  shop: { label: '🏪 Shop', at: 'back', out: 1, w: 460, h: 360, draw(b, it, x0, s) { const w = 440 * s, c = COLS[it.c] || BLUE; x0 += 10 * s; const top = HZ - 250 * s; b.rect(x0, top, x0 + w, HZ, WHITE, 5, c, 80);
      b.rect(x0 + 30 * s, top + 70 * s, x0 + w - 30 * s, HZ - 40 * s, WHITE, 4, [26, 24, 30], 200); for (let k = 1; k < 3; k++) { const yy = top + 70 * s + k * 50 * s; b.line([[x0 + 40 * s, yy], [x0 + w - 40 * s, yy]], WHITE, 3); for (let q = 0; q < 6; q++) b.circle(x0 + (70 + q * 60) * s, yy - 14 * s, 12 * s, WHITE, 2, [ORANGE, RED, GREEN, YEL][(q + k) % 4], 0, 360); }
      b.rect(x0, HZ - 40 * s, x0 + w, HZ, WHITE, 4, BROWN, 140); const n = 6, aw = (w + 20 * s) / n; for (let q = 0; q < n; q++) b.poly([[x0 - 10 * s + q * aw, top], [x0 - 10 * s + (q + 1) * aw, top], [x0 - 10 * s + (q + 1) * aw + 6 * s, top + 60 * s], [x0 - 10 * s + q * aw - 6 * s, top + 60 * s]], WHITE, 3, q % 2 ? [235, 235, 235] : RED, 150);
      b.rect(x0 + 30 * s, top - 100 * s, x0 + w - 30 * s, top - 10 * s, WHITE, 4, YEL, 60); b.text(x0 + 50 * s, top - 92 * s, String(it.label || 'KIRANA STORE').slice(0, 16), WHITE, 58 * s); if (b.night) b.glow(x0 + w / 2, top + 90 * s, 200 * s, LAMP); } },
  school: { label: '🏫 School', at: 'back', out: 1, w: 860, h: 420, draw(b, it, x0, s) { const w = 820 * s; x0 += 20 * s; const top = HZ - 290 * s; b.rect(x0, top, x0 + w, HZ, WHITE, 5, COLS[it.c] || [236, 206, 128], 90); b.rect(x0 - 20 * s, top - 24 * s, x0 + w + 20 * s, top, WHITE, 5, RED, 110);
      b.rect(x0 + w * 0.3, top - 110 * s, x0 + w * 0.7, top - 24 * s, WHITE, 4, BLUE, 60); b.text(x0 + w * 0.33, top - 100 * s, String(it.label || 'SCHOOL').slice(0, 14), WHITE, 62 * s);
      for (let q = 0; q < 6; q++) { if (q === 2 || q === 3) continue; const wx = x0 + 40 * s + q * w / 6.3; b.rect(wx, top + 50 * s, wx + 90 * s, top + 140 * s, WHITE, 4, b.night ? YEL : BLUE, b.night ? 150 : 80); b.line([[wx + 45 * s, top + 50 * s], [wx + 45 * s, top + 140 * s]], WHITE, 3); }
      b.rect(x0 + w * 0.44, HZ - 160 * s, x0 + w * 0.56, HZ, WHITE, 4, BROWN, 150); const px = x0 + w + 70 * s; b.line([[px, HZ], [px, top - 140 * s]], WHITE, 5); b.poly([[px, top - 140 * s], [px + 110 * s, top - 115 * s], [px, top - 90 * s]], WHITE, 3, ORANGE, 160); } },
  wall: { label: '🧱 Boundary wall', at: 'back', out: 1, w: 640, h: 130, draw(b, it, x0, s) { const w = 640 * s, h = 120 * s, c = COLS[it.c] || [200, 110, 90]; b.rect(x0, HZ - h, x0 + w, HZ, WHITE, 5, c, 90); for (let r = 1; r < 3; r++) { const yy = HZ - h + r * h / 3; b.line([[x0, yy], [x0 + w, yy]], WHITE, 2, 1); for (let q = (r % 2) * 40; q < w; q += 80) b.line([[x0 + q, yy - h / 3], [x0 + q, yy]], WHITE, 2, 0.6); } b.rect(x0 - 6, HZ - h - 16, x0 + w + 6, HZ - h, WHITE, 4, [230, 230, 230], 70); } },
  tree: { label: '🌳 Tree', at: 'floor', out: 1, w: 340, h: 580, draw(b, it, x0, s) { const x = it.x; b.poly([[x - 28 * s, FLOOR], [x - 20 * s, FLOOR - 270 * s], [x + 20 * s, FLOOR - 270 * s], [x + 30 * s, FLOOR]], WHITE, 5, BROWN, 150);
      for (const [dx, dy, r] of [[-90, -330, 110], [90, -340, 115], [0, -440, 130], [-40, -300, 90], [60, -280, 85]]) b.circle(x + dx * s, FLOOR + dy * s, r * s, WHITE, 5, COLS[it.c] || GREEN, 0, 360); } },
  bench: { label: '🪑 Bench', at: 'floor', out: 1, w: 380, h: 190, draw(b, it, x0, s) { const w = 360 * s, c = COLS[it.c] || BROWN; x0 += 10 * s; b.rect(x0, SY - 10, x0 + w, SY + 14, WHITE, 5, c, 150); b.rect(x0 + 10, SY - 90, x0 + w - 10, SY - 50, WHITE, 5, c, 150);
      for (const lx of [x0 + 30, x0 + w - 30]) { b.line([[lx, SY + 14], [lx, FLOOR]], WHITE, 6); b.line([[lx, SY - 50], [lx, SY - 10]], WHITE, 5); } },
    seats: (it) => { const s = it.s || 1, sd = it.sd || []; return [[-0.24, 1], [0.24, -1]].map(([f, face], i) => ({ type: 'seat', x: (it.x + f * 360 * s + (sd[i] || 0)) / W, y: 0.88, face })); } },
  pole: { label: '🏮 Street light', at: 'floor', out: 1, w: 160, h: 640, draw(b, it) { const x = it.x, f = it.face || 1, top = FLOOR - 620; b.line([[x, FLOOR], [x, top]], WHITE, 7); b.line([[x, top], [x + f * 40, top - 20], [x + f * 80, top + 10]], WHITE, 5); b.poly([[x + f * 60, top + 10], [x + f * 100, top + 10], [x + f * 90, top + 40], [x + f * 70, top + 40]], WHITE, 4, YEL, b.night ? 220 : 90); b.glow(x + f * 80, top + 40, 260, LAMP, 'lamp'); }, noScale: true },
  car: { label: '🚗 Car (parked)', at: 'floor', out: 1, w: 500, h: 230, draw(b, it, x0, s) { const w = 480 * s, c = COLS[it.c] || RED, f = it.face || 1; x0 += 10 * s; const y1 = FLOOR - 40 * s; const bt = FLOOR - 140 * s;
      b.poly([[x0, y1], [x0, bt + 20 * s], [x0 + 20 * s, bt], [x0 + w - 20 * s, bt], [x0 + w, bt + 30 * s], [x0 + w, y1]], WHITE, 5, c, 150); const ca = f > 0 ? [x0 + w * 0.2, x0 + w * 0.32, x0 + w * 0.7, x0 + w * 0.82] : [x0 + w * 0.18, x0 + w * 0.3, x0 + w * 0.68, x0 + w * 0.8];
      b.poly([[ca[0], bt], [ca[1], bt - 80 * s], [ca[2], bt - 80 * s], [ca[3], bt]], WHITE, 5, c, 150); b.poly([[ca[0] + 18 * s, bt - 6 * s], [ca[1] + 6 * s, bt - 70 * s], [(ca[1] + ca[2]) / 2 - 6 * s, bt - 70 * s], [(ca[1] + ca[2]) / 2 - 6 * s, bt - 6 * s]], WHITE, 3, BLUE, 90); b.poly([[(ca[1] + ca[2]) / 2 + 6 * s, bt - 6 * s], [(ca[1] + ca[2]) / 2 + 6 * s, bt - 70 * s], [ca[2] - 6 * s, bt - 70 * s], [ca[3] - 18 * s, bt - 6 * s]], WHITE, 3, BLUE, 90);
      for (const wx of [x0 + w * 0.22, x0 + w * 0.78]) b.circle(wx, FLOOR - 42 * s, 42 * s, WHITE, 6, [40, 40, 46], 0, 360); b.circle(f > 0 ? x0 + w - 12 * s : x0 + 12 * s, bt + 40 * s, 12 * s, YEL, 3, YEL); } },
  stall: { label: '🛒 Thela (cart)', at: 'floor', out: 1, w: 400, h: 400, draw(b, it, x0, s) { const w = 360 * s, c = COLS[it.c] || ORANGE; x0 += 20 * s; const top = FLOOR - 190 * s; b.rect(x0, top, x0 + w, top + 80 * s, WHITE, 5, BROWN, 150);
      for (let q = 0; q < 9; q++) b.circle(x0 + 30 * s + q * 37 * s, top - 14 * s - (q % 2) * 18 * s, 20 * s, WHITE, 3, [ORANGE, RED, GREEN, YEL][q % 4], 0, 360); for (const wx of [x0 + w * 0.25, x0 + w * 0.75]) b.circle(wx, FLOOR - 52 * s, 52 * s, WHITE, 5, null, 0, 360); b.line([[x0 + w, top + 40 * s], [x0 + w + 60 * s, top + 10 * s]], WHITE, 5);
      const ux = x0 + w / 2, uy = FLOOR - 330 * s; b.line([[ux, top - 30 * s], [ux, uy]], WHITE, 4); b.circle(ux, uy, 150 * s, WHITE, 5, c, 180, 360, 62 * s); b.line([[ux - 150 * s, uy], [ux + 150 * s, uy]], WHITE, 4); for (const dx of [-75, 0, 75]) b.line([[ux, uy - 60 * s], [ux + dx * s, uy]], WHITE, 3, 0.4); } },
  bush: { label: '🌿 Bush', at: 'floor', out: 1, w: 240, h: 130, draw(b, it) { const x = it.x; for (const [dx, r] of [[-60, 55], [0, 70], [60, 55]]) b.circle(x + dx, FLOOR - r * 0.9, r, WHITE, 4, COLS[it.c] || GREEN, 180, 360); b.line([[x - 115, FLOOR], [x + 115, FLOOR]], WHITE, 4); }, noScale: true },
};
// the moving parts (drawn every frame in the video; in the builder picture they are drawn still)
export const LIVE = {
  // v1.54.61 the fridge door swings open (light inside, bottles); the stove burners flicker when someone cooks
  fridge(b, it, st) { const k = Math.max(0, Math.min(1, st.fridge || 0)); if (k <= 0.01) return; const s = it.s || 1, w = 210 * s, h = 470 * s, x0 = it.x - 220 * s / 2, top = FLOOR - h, mid = FLOOR - h * 0.66;
    b.rect(x0 + 8, top + 8, x0 + w - 8, mid - 4, WHITE, 4, [235, 245, 255], 255); for (const f of [0.45, 0.8]) b.line([[x0 + 14, top + (mid - top) * f], [x0 + w - 14, top + (mid - top) * f]], WHITE, 3);
    const cs = [RED, GREEN, ORANGE, BLUE]; for (let i = 0; i < 4; i++) { const bx = x0 + 30 * s + i * 42 * s, by = top + (mid - top) * 0.45; b.rect(bx, by - 52 * s, bx + 24 * s, by - 2, WHITE, 3, cs[i], 255); } b.circle(x0 + w * 0.35, top + (mid - top) * 0.8 - 22 * s, 22 * s, WHITE, 3, YEL, 180, 360, 9);
    const dw = w * (1 - 0.82 * k); b.rect(x0 - dw * 0.35 * k, top, x0 - dw * 0.35 * k + dw, mid, WHITE, 5, COLS[it.c] || [200, 210, 225], 255); b.line([[x0 - dw * 0.35 * k + 14, top + 40], [x0 - dw * 0.35 * k + 14, top + 110]], WHITE, 4); },
  kitchen(b, it, st) { const k = Math.max(0, Math.min(1, st.stove || 0)); if (k <= 0.01) return; const s = it.s || 1, w = 700 * s, x0 = it.x - 700 * s / 2, top = FLOOR - 250, gx = x0 + w * 0.25, t = st.t || 0;
    for (const d of [-45, 45]) { const fl = 0.75 + 0.25 * Math.sin(t * 17 + d); for (let j = -2; j <= 2; j++) b.line([[gx + d + j * 9, top - 30], [gx + d + j * 7, top - 30 - (18 + 10 * ((j + 3) % 2)) * fl * k]], [255, 140 + 40 * ((j + 2) % 2), 40], 4, 0.3); }
    b.circle(gx - 45, top - 58, 40, WHITE, 5, [120, 120, 130], 180, 360, 30); for (let j = 0; j < 3; j++) { const ph = (t * 0.6 + j / 3) % 1; b.circle(gx - 45 + Math.sin((ph + j) * 6) * 12, top - 100 - ph * 120, 10 + ph * 18, [230, 230, 240], 2, null, 0, 360, 10); } },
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
export const LAYER = { rug: 0, back: 0.5, wall: 1, ceil: 1, floor: 2 };
export const boxOf = (it) => { const D = ITEMS[it.k]; const s = D.noScale ? 1 : it.s || 1; const w = D.w * s, h = D.h * s;
  if (D.at === 'wall') return [it.x - w / 2, it.y, it.x + w / 2, it.y + h]; if (D.at === 'ceil') return [it.x - w / 2, 0, it.x + w / 2, h]; if (D.at === 'rug') return [it.x - w / 2, FLOOR, it.x + w / 2, FLOOR + h]; if (D.at === 'back') return [it.x - w / 2, HZ - h, it.x + w / 2, HZ]; return [it.x - w / 2, FLOOR - h, it.x + w / 2, FLOOR]; };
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
  if (L.out) outside(b, L, g, w, h); else { b.seed('floor'); b.line([[0, FLOOR], [W, FLOOR]], WHITE, 6); } if (!L.out && L.floor !== 'none') { for (let i = -8; i <= 8; i++) b.line([[W / 2 + i * 130, FLOOR], [W / 2 + i * 300, H + 10]], WHITE, 2, 1.2); if (L.floor === 'tiles') for (const yy of [FLOOR + 30, FLOOR + 72, H - 8]) b.line([[0, yy], [W, yy]], WHITE, 2, 1); }
  for (const it of sorted(L)) { const D = ITEMS[it.k]; b.seed(it.id || it.k); const s = D.noScale ? 1 : it.s || 1; D.draw(b, it, it.x - D.w * s / 2, s, !!o.base); }
  if (L.title) { b.seed('title'); b.text(80, 40, L.title, YEL, 70); }
  if (night && L.stars !== false && !L.out) { b.seed('stars'); for (const [x, y] of [[200, 110], [640, 70], [1240, 90], [1760, 120]]) b.text(x, y, '*', YEL, 60); }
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
// v1.54.59 outside: sky (sun / clouds or moon / stars), far ground line, and road, grass or mud ground
function outside(b, L, g, w, h) { const night = !!L.night, gr = L.ground || 'road';
  const sky = g.createLinearGradient(0, 0, 0, HZ * h / H); sky.addColorStop(0, night ? 'rgba(20,30,70,0.55)' : 'rgba(110,160,220,0.30)'); sky.addColorStop(1, night ? 'rgba(20,30,70,0.15)' : 'rgba(150,190,230,0.10)'); g.fillStyle = sky; g.fillRect(0, 0, w, HZ * h / H);
  const gc = { road: night ? 'rgba(10,10,16,0.35)' : 'rgba(60,60,70,0.30)', grass: night ? 'rgba(20,60,30,0.40)' : 'rgba(70,140,70,0.32)', mud: night ? 'rgba(50,35,20,0.40)' : 'rgba(150,110,60,0.30)' }[gr] || 'rgba(0,0,0,0.2)'; g.fillStyle = gc; g.fillRect(0, HZ * h / H, w, h - HZ * h / H);
  b.seed('sky'); if (night) { b.circle(1650, 140, 46, YEL, 5, YEL); b.glow(1650, 140, 200, [200, 210, 255]); for (const [x, y] of [[200, 110], [520, 60], [900, 140], [1240, 70], [1420, 200], [1840, 90], [760, 250]]) b.text(x, y, '*', YEL, 54); }
  else { b.circle(1700, 140, 60, YEL, 5, YEL, 0, 360); for (let q = 0; q < 8; q++) { const a = q * Math.PI / 4; b.line([[1700 + Math.cos(a) * 85, 140 + Math.sin(a) * 85], [1700 + Math.cos(a) * 120, 140 + Math.sin(a) * 120]], YEL, 4, 0.6); }
    for (const [cx, cy, sc] of [[380, 150, 1], [1080, 100, 0.8]]) { for (const [dx, r] of [[-70, 45], [0, 65], [70, 45]]) b.circle(cx + dx * sc, cy, r * sc, WHITE, 4, [235, 240, 250], 180, 360); b.line([[cx - 115 * sc, cy], [cx + 115 * sc, cy]], WHITE, 4); } }
  b.seed('ground'); b.line([[0, HZ], [W, HZ]], WHITE, 5);
  if (gr === 'road') { b.line([[0, HZ + 70], [W, HZ + 70]], WHITE, 4); for (let x = 0; x < W; x += 160) b.line([[x, HZ + 70], [x, HZ]], WHITE, 2, 0.5); b.line([[0, FLOOR + 50], [W, FLOOR + 50]], WHITE, 4); for (let x = 40; x < W; x += 220) b.line([[x, (HZ + 70 + FLOOR + 50) / 2 + 30], [x + 110, (HZ + 70 + FLOOR + 50) / 2 + 30]], YEL, 6, 0.6); }
  else if (gr === 'grass') { for (let q = 0; q < 70; q++) { const x = b.r() * W, y = HZ + 30 + b.r() * (H - HZ - 40); b.line([[x - 10, y], [x - 4, y - 18], [x, y], [x + 6, y - 22], [x + 10, y]], GREEN, 3, 0.4); } }
  else { for (let q = 0; q < 60; q++) { const x = b.r() * W, y = HZ + 30 + b.r() * (H - HZ - 40); b.circle(x, y, 4 + b.r() * 6, WHITE, 2, null, 0, 360); } b.line([[0, FLOOR + 40], [W, FLOOR + 40]], WHITE, 3); } }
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
  const has = { fridge: items.some((it) => it.k === 'fridge'), stove: items.some((it) => it.k === 'kitchen'), fan: items.some((it) => it.k === 'fan'), tv: tvs.length > 0, lamp: lampG.length > 0, clock: items.some((it) => it.k === 'clock'), door: items.some((it) => it.k === 'door') };
  function update(st) {
    const dark = 1 - Math.max(0, Math.min(1, st.lights ?? 1)); const key = [has.fan ? Math.round((st.fan || 0) * 40) : 0, has.clock ? Math.floor(st.t || 0) : 0, has.tv && st.tv > 0 ? Math.floor((st.t || 0) * 15) : 0, (st.tv || 0).toFixed(2), dark.toFixed(2), JSON.stringify(st.doors || {}), has.fridge ? (st.fridge || 0).toFixed(2) : 0, has.stove && st.stove > 0.01 ? Math.floor((st.t || 0) * 12) + ':' + st.stove.toFixed(2) : 0].join('|');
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
export const ROOM_ACTS = ['tv_on', 'tv_off', 'lights_off', 'lights_on', 'fan_on', 'fan_off', 'fridge_open', 'fridge_close'];
// v1.54.61 a story action done AT a thing in the room: the person walks there first (only if the room has that thing)
export const PROP_PLACE = { knock: 'doorside', fridge_open: 'fridge', fridge_close: 'fridge', cook: 'stove', chop: 'stove', doorbell: 'door', write_board: 'board' };
export const pressAt = (e) => e.t0 + Math.min(0.55, (e.t1 - e.t0) * 0.45);
export function roomSwitches(L, events) { const items = L?.items || []; const S = { tv: [], lights: [], fan: [], fridge: [], stove: [] }; const init = { tv: items.some((it) => it.k === 'tv' && it.on) ? 1 : 0, lights: 1, fan: items.some((it) => it.k === 'fan') && !items.some((it) => it.k === 'fan' && it.on === false) ? 1 : 0 };
  for (const e of events || []) { if (e.kind !== 'gesture') continue; if (e.name === 'fridge_open') { S.fridge.push([pressAt(e), 1]); if (!(events || []).some((x) => x.name === 'fridge_close' && x.t0 > e.t0)) S.fridge.push([e.t1 + 0.6, 0]); continue; } if (e.name === 'fridge_close') { S.fridge.push([pressAt(e), 0]); continue; }
    if ((e.name === 'cook' || e.name === 'chop') && items.some((it) => it.k === 'kitchen')) { if (e.name === 'cook') { S.stove.push([e.t0 + 0.3, 1]); S.stove.push([e.t1 + 0.5, 0]); } continue; }
    if (ROOM_ACTS.includes(e.name)) { const [what, v] = e.name.split('_'); S[what].push([pressAt(e), v === 'on' ? 1 : 0]); } }
  for (const k of Object.keys(S)) S[k].sort((a, b) => a[0] - b[0]); return { S, init }; }
const valAt = (list, v0, t, ramp) => { let v = v0, from = v0, at = -1e9; for (const [ti, to] of list) { if (ti > t) break; from = v; v = to; at = ti; } if (ramp <= 0 || at < -1e8) return v; return from + (v - from) * sm(at, at + ramp, t); };
export function roomStateAt(L, sw, t, t0) { const { S, init } = sw; const fanSpeed = (x) => valAt(S.fan, init.fan, x, 1.8);
  let a = 0; if (init.fan || S.fan.length) { const dt = 1 / 30; for (let x = t0; x < t; x += dt) a += fanSpeed(x) * Math.min(dt, t - x) * 7.5; }
  return { t: t - t0, fan: a, fanSpeed: fanSpeed(t), lights: valAt(S.lights, init.lights, t, 0.12), tv: valAt(S.tv, init.tv, t, 0.3), fridge: valAt(S.fridge || [], 0, t, 0.45), stove: valAt(S.stove || [], 0, t, 0.4) }; }
// v1.54.61 where a person stands to use a thing (fridge, stove, TV): marks next to the seats
export function propSpots(L) { const out = []; for (const it of L?.items || []) { const s = it.s || 1; if (it.k === 'fridge') out.push({ type: 'fridge', x: (it.x + 175 * s) / W, y: 0.88, face: -1 }); else if (it.k === 'kitchen') out.push({ type: 'stove', x: (it.x - 700 * s / 2 + 700 * s * 0.25 + 175) / W, y: 0.88, face: -1 }); /* beside the stove, so the flame shows */ else if (it.k === 'tv') out.push({ type: 'tv', x: (it.x - 330 * s) / W, y: 0.88, face: 1 }); } return out.map((m) => ({ ...m, x: Math.max(0.04, Math.min(0.96, m.x)) })); }

// ---- ready-made starting rooms ----
export const START = {
  living: { tone: 'board', floor: 'lines', items: [['window', 960, 170], ['sofa', 420], ['tv', 1530], ['clock', 1350, 150], ['photo', 1600, 160], ['rug', 1000], ['lamp', 80], ['plant', 1840], ['fan', 960]] },
  bedroom: { tone: 'blue', floor: 'lines', items: [['window', 1340, 170, { c: 'blue' }], ['bed', 640], ['almari', 1720], ['lamp', 1090], ['photo', 640, 200, { c: 'pink' }], ['door', 120]] },
  kitchen: { tone: 'green', floor: 'tiles', items: [['window', 960, 160, { c: 'none' }], ['kitchen', 900], ['fridge', 1500], ['calendar', 1720, 220], ['stool', 300], ['bulb', 960]] },
  empty: { tone: 'board', floor: 'lines', items: [] },
  street: { out: 1, ground: 'road', tone: 'board', items: [['house', 300], ['shop', 960, null, { label: 'KIRANA STORE' }], ['house', 1480, null, { c: 'blue' }], ['pole', 700], ['tree', 1810], ['bush', 130]] },
  park: { out: 1, ground: 'grass', tone: 'green', items: [['wall', 960], ['tree', 230], ['tree', 1690], ['bench', 960], ['pole', 1320], ['bush', 560], ['bush', 1450]] },
  school_ground: { out: 1, ground: 'mud', tone: 'board', items: [['school', 900], ['tree', 140], ['tree', 1800], ['bench', 1560]] },
  bazaar: { out: 1, ground: 'mud', tone: 'board', items: [['shop', 330, null, { label: 'KAPDA' }], ['shop', 960, null, { label: 'MITHAI', c: 'pink' }], ['shop', 1590, null, { label: 'FRUITS', c: 'green' }], ['stall', 620], ['stall', 1330, null, { c: 'red' }], ['pole', 1840]] } };
export const fromStart = (k) => { const S = START[k] || START.empty; let n = 0; return { tone: S.tone, floor: S.floor, ...(S.out ? { out: true, ground: S.ground } : {}), night: false, seed: Math.floor(Math.random() * 1e6), items: S.items.map(([kk, x, y, o]) => ({ id: `${kk}${++n}_${Date.now() % 1e5}`, k: kk, x, y: y ?? ITEMS[kk].y ?? 200, s: 1, face: 1, ...(o || {}) })) }; };

// ---- v1.54.58 put a new thing where it does not cover the others (builder "Add", rooms from words) ----
export function freeSpot(L, it) { const D = ITEMS[it.k]; const grp = (k) => (['rug', 'back'].includes(ITEMS[k].at) ? ITEMS[k].at : 'x'); const same = L.items.filter((o) => o !== it && grp(o.k) === grp(it.k));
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
  { const OUTW = [['school_ground', /\b(school ground|school ka maidan|playground|school ke bahar|school)\b/], ['bazaar', /\b(bazaar|bazar|market|mandi|haat|dukaane|dukanein)\b/], ['park', /\b(park|bagicha|bageecha|garden|udyan)\b/], ['street', /\b(gali|galli|street|road|sadak|mohalla|colony|bahar)\b/]];
    const hit = !/\b(classroom|class room|kamra|andar|inside)\b/.test(s) && OUTW.find(([, re]) => re.test(s)); if (hit) { const L = fromStart(hit[0]); L.night = !!night; L.seed = hash(s) % 1e6; L.words = String(text || '').slice(0, 200);
      const OUTI = [['tree', /\b(ped|tree|neem|peepal|pipal)\b/], ['bench', /\b(bench)\b/], ['car', /\b(car|gaadi|gadi)\b/], ['pole', /\b(pole|khamba|street ?light)\b/], ['shop', /\b(shop|dukaan|dukan|store)\b/], ['house', /\b(house|makaan|makan|ghar)\b/], ['stall', /\b(thela|thele|stall|cart|rehdi)\b/], ['bush', /\b(bush|jhaadi|jhadi)\b/], ['wall', /\b(wall|deewar|diwar)\b/]];
      let n = 0; for (const [k, re] of OUTI) if (re.test(s) && !L.items.some((it) => it.k === k)) { const it = { id: `${k}w${++n}_${L.seed % 1e5}`, k, x: W / 2, y: 200, s: 1, face: 1 }; freeSpot(L, it); L.items.push(it); }
      return L; } }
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

// ---- v1.54.59 festival decor on any background (Diwali, Holi, birthday, wedding) + chalk crowd in the back ----
export const DECOR = { diwali: '🪔 Diwali', holi: '🎨 Holi', birthday: '🎂 Birthday', wedding: '💐 Wedding', navratri: '💃 Navratri', ganesh: '🌺 Ganesh Chaturthi', eid: '🌙 Eid', christmas: '🎄 Christmas', rakhi: '🧵 Raksha Bandhan' };
export const FOLK = { guests: '🎉 Guests (clap, dance)', class: '🧒 Classroom kids', bazaar: '🛍 Bazaar people', watch: '👀 People watching', garba: '💃 Garba dancers', traffic: '🚗 Traffic (cars, autos, bikes)' };
// v1.54.60 the chalk crowd a story's crowd action asks for (null = the normal crowd)
export function folkFromCrowd(e, bean, chalkBg) { const md = e.mood === 'none' ? null : e.mood || 'watch'; if (!md) return null; const own = ['class', 'bazaar', 'guests', 'garba', 'traffic'].includes(md);
  if (!own && !(bean && chalkBg && ['watch', 'cheer', 'clap', 'dance', 'walk'].includes(md))) return null; return { kind: md === 'walk' ? 'bazaar' : md, n: Math.max(md === 'traffic' ? 3 : 4, Math.min(md === 'traffic' ? 8 : 24, Math.round((e.count || 8) * (own ? 1 : 1.5)))) }; }
// v1.54.60 lightning / thunder times in a storm scene (the same in the picture and the sound)
export function thunderTimes(sc) { const out = []; let k = sc.index * 7 + 3; for (let x = sc.start + 2.5; x < sc.end - 1; x += 7 + ((k = (k * 13 + 5) % 17) % 8)) out.push(x); return out; }
// v1.54.60 weather / evening words inside "room: …" (they change the scene, not the room)
export function weatherWords(text) { let rest = String(text || ''), weather = null, evening = false; const take = (re) => { if (!re.test(rest)) return false; rest = rest.replace(new RegExp(re.source, 'gi'), ' '); return true; };
  if (take(/\b(toofan|tufaan|tufan|toofaan|storm|aandhi|andhi|bijli)\b|तूफ़ान|तूफान|आंधी/i)) weather = 'storm'; if (take(/\b(baarish|barish|baarsh|rain|raining|barsaat|barsat)\b|बारिश|बरसात/i)) weather ||= 'rain'; if (take(/\b(kohra|kohraa|dhund|fog|foggy)\b|कोहरा|धुंध/i)) weather ||= 'fog'; if (take(/\b(snow|baraf|barf)\b|बर्फ/i)) weather ||= 'snow';
  if (take(/\b(shaam|sham|evening|sunset|dhalta)\b|शाम/i)) evening = true; rest = rest.replace(/\s*,\s*(,\s*)+/g, ', ').replace(/^[\s,]+|[\s,]+$/g, '').replace(/\s{2,}/g, ' '); return { weather, evening, rest }; }
export const WEATHER = { none: '☀️ Clear', rain: '🌧 Rain', storm: '⛈ Storm', snow: '❄️ Snow', fog: '🌫 Fog', wind: '💨 Wind' };
const swag = (x0, x1, y, sag, n) => Array.from({ length: n + 1 }, (_, i) => { const f = i / n; return [x0 + (x1 - x0) * f, y + sag * 4 * f * (1 - f)]; });
// a cloth banner with the festival words (readable over a window or a board)
function banner(b, cx, y, str, col, size) { b.d.font = `${size}px AVKalam, Kalam, cursive`; const w = b.d.measureText(str).width + 64, x0 = cx - w / 2, h = size * 1.35; b.line([[x0 + 20, 0], [x0 + 20, y]], WHITE, 3, 0.4); b.line([[x0 + w - 20, 0], [x0 + w - 20, y]], WHITE, 3, 0.4); b.poly([[x0, y], [x0 + w, y], [x0 + w - 18, y + h / 2], [x0 + w, y + h], [x0, y + h], [x0 + 18, y + h / 2]], WHITE, 4, [70, 44, 36], 235); b.text(x0 + 30, y + size * 0.12, str, col, size); }
function decorStill(b, kind) { // the parts that do not move (lights are drawn per frame)
  const lights = []; const mari = (pts, every = 1) => pts.forEach(([x, y], i) => { if (i % every) return; b.circle(x, y, 15, WHITE, 3, i % 2 ? ORANGE : YEL, 0, 360); });
  if (kind === 'diwali' || kind === 'wedding') { b.seed('toran'); for (const [a, c] of [[0, 960], [960, 1920]]) { const p = swag(a, c, 18, 70, 16); b.line(p, [200, 150, 90], 3, 0.5); mari(p); p.forEach(([x, y], i) => { if (i % 3 === 1) b.poly([[x - 12, y + 14], [x + 12, y + 14], [x, y + 58]], WHITE, 3, GREEN, 140); }); } }
  if (kind === 'diwali') { const p = swag(60, 1860, 150, 90, 40); b.line(p, [140, 140, 140], 2, 0.4); p.forEach(([x, y], i) => i % 2 || lights.push([x, y + 10, [YEL, RED, GREEN, BLUE, PINK][(i / 2) % 5]]));
    for (const side of [-1, 1]) for (let q = 0; q < 4; q++) { const x = side < 0 ? 60 + q * 58 : 1860 - q * 58, y = 1040 - (q % 2) * 18; b.circle(x, y, 26, WHITE, 3, ORANGE, 0, 180, 13); b.poly([[x - 7, y - 4], [x + 7, y - 4], [x, y - 34]], YEL, 2, YEL, 230); b.glow(x, y - 20, 90, LAMP); }
    b.seed('rangoli'); const rx = 400, ry = 1030; for (let r = 3; r >= 1; r--) b.circle(rx, ry, 34 * r, WHITE, 3, [PINK, YEL, BLUE][r - 1], 0, 360, 11 * r); }
  if (kind === 'wedding') { b.seed('garlands'); for (let q = 0; q < 9; q++) { const x = 110 + q * 212, len = 220 + (q % 3) * 60; const p = Array.from({ length: 9 }, (_, k) => [x + Math.sin(k * 0.8 + q) * 5, 90 + k * len / 8]); b.line(p, [200, 150, 90], 2, 0.3); mari(p); b.circle(x, 90 + len + 18, 12, WHITE, 2, RED, 0, 360); }
    const p = swag(40, 1880, 110, 50, 44); b.line(p, [140, 140, 140], 2, 0.4); p.forEach(([x, y], i) => i % 2 || lights.push([x, y + 8, [YEL, [255, 240, 200]][(i / 2) % 2]])); }
  if (kind === 'holi') { b.seed('holi'); const cols = [PINK, GREEN, YEL, BLUE, ORANGE, [190, 120, 230]];
    [[200, 160], [560, 90], [880, 230], [1240, 120], [1560, 210], [1800, 110], [380, 330], [1450, 360]].forEach(([x, y], i) => { const c = cols[i % cols.length]; const r0 = 60 + (i % 3) * 22; const pts = Array.from({ length: 14 }, (_, k) => { const a = k / 14 * Math.PI * 2, rr = r0 * (0.75 + 0.45 * b.r()); return [x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8]; }); b.hatch(pts, c, 150); for (let k = 0; k < 6; k++) b.circle(x + (b.r() - 0.5) * r0 * 3, y + (b.r() - 0.5) * r0 * 2.2, 5 + b.r() * 8, c, 2, c, 0, 360); });
    for (const [x, cs] of [[140, [PINK, GREEN, YEL]], [1780, [BLUE, ORANGE, PINK]]]) { b.circle(x, 1045, 110, WHITE, 4, [200, 200, 205], 0, 180, 24); cs.forEach((c, k) => b.circle(x - 60 + k * 60, 1040, 34, WHITE, 2, c, 180, 360, 22)); }
    b.text(760, 26, 'Happy Holi!', YEL, 72); }
  if (kind === 'birthday') { b.seed('bday'); const p = swag(30, 1890, 24, 80, 24); b.line(p, WHITE, 3, 0.5); p.forEach(([x, y], i) => { if (i === p.length - 1) return; const [x2, y2] = p[i + 1]; b.poly([[x, y], [x2, y2], [(x + x2) / 2, Math.max(y, y2) + 60]], WHITE, 3, [RED, YEL, BLUE, GREEN, PINK, ORANGE][i % 6], 170); });
    b.text(660, 170, 'HAPPY BIRTHDAY', YEL, 74);
    for (const [bx, dir] of [[150, 1], [1770, -1]]) { [[0, 0, RED], [60 * dir, 40, YEL], [-40 * dir, 70, BLUE], [30 * dir, 110, PINK]].forEach(([dx, dy, c]) => { const x = bx + dx, y = 300 + dy; b.line([[x, y + 62], [bx + dir * 10, 620]], WHITE, 2, 1.2); b.circle(x, y, 48, WHITE, 4, c, 0, 360, 62); b.line([[x - 16 * dir, y - 30], [x - 6 * dir, y - 40]], WHITE, 3, 0.2); }); }
    for (let q = 0; q < 26; q++) { const x = 300 + b.r() * 1320, y = 230 + b.r() * 120; b.line([[x, y], [x + 10, y + 14]], [RED, YEL, BLUE, GREEN, PINK][q % 5], 5, 0.2); } }
  if (kind === 'navratri') { b.seed('navratri'); const p = swag(30, 1890, 24, 70, 24); b.line(p, WHITE, 3, 0.5); p.forEach(([x, y], i) => { if (i === p.length - 1) return; const [x2, y2] = p[i + 1]; b.poly([[x, y], [x2, y2], [(x + x2) / 2, Math.max(y, y2) + 54]], WHITE, 3, [ORANGE, RED, YEL, PINK][i % 4], 170); });
    for (const [x, len, c] of [[230, 150, RED], [560, 230, ORANGE], [1360, 230, PINK], [1690, 150, YEL]]) { const y = 60 + len; b.line([[x, 70], [x, y - 40]], WHITE, 2, 0.4); b.poly([[x, y - 40], [x + 44, y], [x, y + 50], [x - 44, y]], WHITE, 4, c, 190); b.line([[x - 44, y], [x + 44, y]], WHITE, 3); for (let q = -1; q <= 1; q++) b.line([[x + q * 14, y + 50], [x + q * 18, y + 92]], YEL, 3, 0.5); lights.push([x, y, c]); b.glow(x, y, 120, LAMP); }
    banner(b, 960, 130, 'Shubh Navratri', YEL, 70); }
  if (kind === 'ganesh') { b.seed('ganesh'); const cx = 960, r = 330, top = 430; b.line([[cx - r, 1040], [cx - r, top]], WHITE, 7); b.line([[cx + r, 1040], [cx + r, top]], WHITE, 7);
    const arch = Array.from({ length: 25 }, (_, i) => { const a = Math.PI + i / 24 * Math.PI; return [cx + Math.cos(a) * r, top + Math.sin(a) * r * 0.9]; }); b.line(arch, WHITE, 7); mari(arch, 1); arch.forEach(([x, y], i) => i % 3 || lights.push([x, y + 26, [YEL, ORANGE, RED][(i / 3) % 3]]));
    for (const s of [-1, 1]) { const p = Array.from({ length: 9 }, (_, k) => [cx + s * r, top + 40 + k * 62]); mari(p); }
    for (const x of [190, 1730]) { b.circle(x, 1040, 120, WHITE, 4, [210, 190, 150], 0, 180, 26); for (let q = -2; q <= 2; q++) { const mx = x + q * 40, my = 1030 - Math.abs(q % 2) * 20; b.poly([[mx - 20, my], [mx + 20, my], [mx, my - 46]], WHITE, 3, [245, 235, 210], 220); } }
    banner(b, 960, 40, 'Ganpati Bappa Morya!', ORANGE, 66); }
  if (kind === 'eid') { b.seed('eid'); const p = swag(30, 1890, 24, 70, 24); b.line(p, WHITE, 3, 0.5); p.forEach(([x, y], i) => { if (i === p.length - 1) return; const [x2, y2] = p[i + 1]; b.poly([[x, y], [x2, y2], [(x + x2) / 2, Math.max(y, y2) + 54]], WHITE, 3, i % 2 ? GREEN : [240, 240, 240], 170); });
    const moon = (x, y, r) => { const o = Array.from({ length: 19 }, (_, i) => { const a = (60 + i / 18 * 240) * Math.PI / 180; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; }); const inn = Array.from({ length: 19 }, (_, i) => { const a = (300 - i / 18 * 240) * Math.PI / 180; return [x + r * 0.42 + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78]; }); b.poly([...o, ...inn], YEL, 4, YEL, 200); };
    moon(1660, 200, 90); b.text(1740, 140, '*', YEL, 70);
    for (const [x, len, c] of [[260, 180, GREEN], [600, 260, YEL], [1300, 260, GREEN]]) { const y = 60 + len; b.line([[x, 70], [x, y - 50]], WHITE, 2, 0.4); b.poly([[x - 20, y - 50], [x + 20, y - 50], [x + 36, y], [x + 20, y + 50], [x - 20, y + 50], [x - 36, y]], WHITE, 4, c, 190); b.line([[x, y + 50], [x, y + 80]], YEL, 4); lights.push([x, y, YEL]); b.glow(x, y, 120, LAMP); }
    banner(b, 960, 120, 'Eid Mubarak', YEL, 76); }
  if (kind === 'christmas') { b.seed('xmas'); const p = swag(30, 1890, 30, 60, 30); b.line(p, GREEN, 9, 0.8); p.forEach(([x, y], i) => { if (i % 3 === 1) b.circle(x, y + 22, 14, WHITE, 3, i % 2 ? RED : YEL, 0, 360); });
    const tx = 1660; for (const [y0, w0] of [[540, 150], [680, 210], [820, 270]]) b.poly([[tx, y0 - 170], [tx + w0, y0 + 60], [tx - w0, y0 + 60]], WHITE, 4, GREEN, 200); b.rect(tx - 34, 880, tx + 34, 960, WHITE, 4, BROWN, 200);
    b.poly(Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 22 : 52; return [tx + Math.cos(a) * rr, 372 + Math.sin(a) * rr]; }), YEL, 4, YEL, 230);
    for (let q = 0; q < 16; q++) { const yy = 430 + q * 30, half = 30 + (yy - 400) * 0.48, xx = tx + (q % 2 ? 1 : -1) * half * (0.2 + 0.6 * ((q * 7) % 5) / 5); lights.push([xx, yy, [RED, YEL, BLUE, PINK][q % 4]]); }
    for (const [x, w0, c] of [[1460, 110, RED], [1840, 90, BLUE], [230, 120, PINK], [380, 90, YEL]]) { b.rect(x - w0 / 2, 1040 - w0 * 0.8, x + w0 / 2, 1040, WHITE, 4, c, 190); b.line([[x, 1040 - w0 * 0.8], [x, 1040]], YEL, 5); b.line([[x - 20, 1040 - w0 * 0.8 - 20], [x, 1040 - w0 * 0.8], [x + 20, 1040 - w0 * 0.8 - 20]], YEL, 4); }
    banner(b, 960, 120, 'Merry Christmas', [255, 120, 110], 74); }
  if (kind === 'rakhi') { b.seed('rakhi'); const p = swag(40, 1880, 30, 80, 36); b.line(p, [200, 150, 90], 3, 0.5); mari(p); p.forEach(([x, y], i) => i % 4 || lights.push([x, y + 16, YEL]));
    const x = 230, y = 1010; b.circle(x, y, 150, WHITE, 5, [210, 190, 150], 0, 360, 34); b.circle(x - 60, y - 6, 24, WHITE, 3, ORANGE, 180, 360, 14); b.poly([[x - 66, y - 20], [x - 54, y - 20], [x - 60, y - 52]], YEL, 2, YEL, 230); b.glow(x - 60, y - 30, 90, LAMP);
    for (let q = 0; q < 8; q++) { const a = q * Math.PI / 4; b.circle(x + 40 + Math.cos(a) * 26, y - 8 + Math.sin(a) * 12, 12, WHITE, 2, PINK, 0, 360); } b.circle(x + 40, y - 8, 14, WHITE, 3, YEL, 0, 360); b.line([[x - 10, y + 8], [x + 120, y + 4]], RED, 4);
    for (let q = 0; q < 3; q++) b.circle(x + 70 + q * 26, y + 40, 14, WHITE, 2, [245, 235, 210], 0, 360);
    banner(b, 960, 130, 'Happy Raksha Bandhan', PINK, 66); }
  return lights; }

// chalk people (front view): v = look, m = what they do, f = frame (0 / 1), dir = where they look / walk
function folkFig(g, x, y, hp, v, m, f, dir, night, r) {
  const c = v.col, a = night ? 0.75 : 0.95, lw = Math.max(2, hp * 0.022); const R = () => (r() - 0.5) * lw * 0.8;
  const strk = (pts, col = WHITE, w = lw) => { for (let p = 0; p < 2; p++) { g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px + R(), py + R()) : g.moveTo(px + R(), py + R()))); g.strokeStyle = rgba(col, (p ? 0.5 : 0.9) * a); g.lineWidth = p ? w * 0.6 : w; g.stroke(); } };
  const kid = v.kid, sit = m === 'class'; const H0 = hp * (kid ? 0.72 : 1); const bw = H0 * 0.42, leg = H0 * 0.14; const top = y - H0 + (sit ? H0 * 0.18 : 0), bot = y - leg + (sit ? H0 * 0.18 : 0);
  const cap = []; const rr = bw / 2; for (let k = 0; k <= 12; k++) { const t = Math.PI + k / 12 * Math.PI; cap.push([x + Math.cos(t) * rr, top + rr + Math.sin(t) * rr]); } const body = [...cap, [x + rr, bot - rr * 0.4], [x + rr * 0.8, bot], [x - rr * 0.8, bot], [x - rr, bot - rr * 0.4]];
  g.save(); g.beginPath(); body.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath(); g.fillStyle = rgba(night ? c.map((q) => q * 0.5) : c.map((q) => q * 0.82), 0.92 * a); g.fill(); g.clip(); g.strokeStyle = rgba(c.map((q) => Math.min(255, q * 1.1)), 0.55 * a); g.lineWidth = lw * 0.7; g.beginPath(); for (let hx = x - bw - H0; hx < x + bw; hx += lw * 3) { g.moveTo(hx, bot); g.lineTo(hx + H0, top); } g.stroke();
  g.fillStyle = rgba([232, 196, 150], 0.9 * a); g.fillRect(x - bw, top, bw * 2, bw * 0.95); g.restore(); /* the face part of the bean */
  if (v.ghagra) { g.beginPath(); g.moveTo(x - rr * 0.95, bot - H0 * 0.26); g.lineTo(x + rr * 0.95, bot - H0 * 0.26); g.lineTo(x + rr * 1.35, bot + H0 * 0.04); g.lineTo(x - rr * 1.35, bot + H0 * 0.04); g.closePath(); g.fillStyle = rgba(night ? v.gc.map((q) => q * 0.5) : v.gc, 0.9 * a); g.fill(); strk([[x - rr * 1.35, bot + H0 * 0.04], [x + rr * 1.35, bot + H0 * 0.04]], YEL, lw * 1.2); }
  strk([...body, body[0]]); if (v.saree) strk([[x - rr * 0.9, top + bw * 1.1], [x + rr * 0.8, bot - rr * 0.6]], PINK, lw * 1.2);
  if (v.hair) strk([...Array.from({ length: 9 }, (_, k) => { const t = Math.PI * (1.05 + k / 8 * 0.9); return [x + Math.cos(t) * rr * 1.02, top + rr + Math.sin(t) * rr * 1.05]; })], [40, 30, 30], lw * 2.2);
  if (v.cap) strk([[x - rr * 0.8, top + rr * 0.25], [x + rr * 0.8, top + rr * 0.25]], v.capc || RED, lw * 3);
  const ey = top + bw * 0.55, ex = (m === 'walk' ? dir * bw * 0.12 : 0); for (const s of [-1, 1]) { g.fillStyle = rgba([30, 30, 34], a); g.beginPath(); g.arc(x + ex + s * bw * 0.14, ey, lw * 0.9, 0, 7); g.fill(); }
  strk([[x + ex - bw * 0.1, ey + bw * 0.2], [x + ex, ey + bw * 0.26], [x + ex + bw * 0.1, ey + bw * 0.2]], [40, 30, 30], lw * 0.6); if (v.old) strk([[x + ex - bw * 0.14, ey + bw * 0.15], [x + ex + bw * 0.14, ey + bw * 0.15]], WHITE, lw * 1.4);
  const sy = top + H0 * 0.42, hand = (s, px, py) => strk([[x + s * rr * 0.95, sy], [px, py]]);
  if (m === 'clap') { const gap = f ? bw * 0.05 : bw * 0.32; hand(-1, x - gap, sy + H0 * 0.12); hand(1, x + gap, sy + H0 * 0.12); if (f) strk([[x - bw * 0.3, sy - H0 * 0.05], [x - bw * 0.45, sy - H0 * 0.12]], YEL, lw * 0.7); }
  else if (m === 'garba') { const hl = [x - bw * 0.85, sy - H0 * (f ? 0.34 : 0.04)], hr = [x + bw * 0.85, sy - H0 * (f ? 0.04 : 0.34)]; hand(-1, ...hl); hand(1, ...hr); for (const [hx, hy, s] of [[hl[0], hl[1], -1], [hr[0], hr[1], 1]]) strk([[hx - s * bw * 0.05, hy + H0 * 0.04], [hx + s * bw * 0.22, hy - H0 * 0.2]], v.stick || YEL, lw * 1.4); }
  else if (m === 'dance') { const t2 = f ? 1 : -1; hand(-1, x - bw * 0.9, sy - H0 * (t2 > 0 ? 0.35 : 0.2)); hand(1, x + bw * 0.9, sy - H0 * (t2 > 0 ? 0.2 : 0.35)); }
  else if (m === 'wave') { hand(-1, x - rr * 1.2, sy + H0 * 0.3); hand(1, x + bw * (f ? 0.9 : 0.6), sy - H0 * 0.3); }
  else if (m === 'walk') { hand(-1, x - rr * 1.1 + (f ? 1 : -1) * bw * 0.25, sy + H0 * 0.32); hand(1, x + rr * 1.1 - (f ? 1 : -1) * bw * 0.25, sy + H0 * 0.32); if (v.bag) { const bx = x + rr * 1.1 - (f ? 1 : -1) * bw * 0.25; g.fillStyle = rgba(v.bagc || ORANGE, 0.7 * a); g.fillRect(bx - bw * 0.15, sy + H0 * 0.32, bw * 0.3, bw * 0.32); } }
  else if (sit) { hand(-1, x - rr * 1.2, sy + H0 * 0.22); if (f) hand(1, x + rr * 0.9, sy - H0 * 0.42); else hand(1, x + rr * 1.2, sy + H0 * 0.22); }
  else { hand(-1, x - rr * 1.15, sy + H0 * 0.32); hand(1, x + rr * 1.15, sy + H0 * 0.32); if (v.old) strk([[x + rr * 1.2, sy + H0 * 0.3], [x + rr * 1.3, y]], BROWN, lw * 1.2); }
  if (!sit) { const sp = m === 'walk' ? (f ? bw * 0.3 : bw * 0.08) : bw * 0.16; strk([[x - bw * 0.12, bot], [x - sp, y]]); strk([[x + bw * 0.12, bot], [x + sp, y]]); }
  else { const dy = bot - H0 * 0.04, dw = bw * 1.6; g.fillStyle = rgba(BROWN, 0.6 * a); g.fillRect(x - dw / 2, dy, dw, H0 * 0.08); strk([[x - dw / 2, dy], [x + dw / 2, dy], [x + dw / 2, dy + H0 * 0.08], [x - dw / 2, dy + H0 * 0.08], [x - dw / 2, dy]]); strk([[x - dw * 0.42, dy + H0 * 0.08], [x - dw * 0.42, y]]); strk([[x + dw * 0.42, dy + H0 * 0.08], [x + dw * 0.42, y]]); g.fillStyle = rgba([235, 235, 240], 0.8 * a); g.fillRect(x - bw * 0.3, dy - H0 * 0.03, bw * 0.6, H0 * 0.03); } }
// v1.54.60 chalk traffic: a car, auto, bike, cycle or bus seen from the side; q.dir = where it goes
function vehFig(g, x, y, hv, q, t, night, r) { const a = night ? 0.8 : 0.95, lw = Math.max(2, hv * 0.035), d = q.dir; const R = () => (r() - 0.5) * lw * 0.7;
  const P = (fx, fy) => [x + d * fx * hv, y - fy * hv]; const pts = (l) => l.map(([u, v]) => P(u, v));
  const strk = (l, col = WHITE, w = lw) => { for (let p = 0; p < 2; p++) { g.beginPath(); l.forEach(([px, py], i) => (i ? g.lineTo(px + R(), py + R()) : g.moveTo(px + R(), py + R()))); g.strokeStyle = rgba(col, (p ? 0.5 : 0.9) * a); g.lineWidth = p ? w * 0.6 : w; g.stroke(); } };
  const fill = (l, col, al = 0.88) => { g.beginPath(); l.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath(); g.fillStyle = rgba(night ? col.map((c) => c * 0.55) : col, al * a); g.fill(); };
  const shape = (l, col, al) => { const q2 = pts(l); fill(q2, col, al); strk([...q2, q2[0]]); };
  const wheel = (u, wr) => { const [cx, cy] = P(u, wr); g.fillStyle = rgba([28, 28, 32], 0.92 * a); g.beginPath(); g.arc(cx, cy, wr * hv, 0, 7); g.fill(); const ring = Array.from({ length: 13 }, (_, i) => [cx + Math.cos(i / 12 * 7) * wr * hv, cy + Math.sin(i / 12 * 7) * wr * hv]); strk(ring); const an = t * 9 * d; strk([[cx - Math.cos(an) * wr * hv * 0.8, cy - Math.sin(an) * wr * hv * 0.8], [cx + Math.cos(an) * wr * hv * 0.8, cy + Math.sin(an) * wr * hv * 0.8]], WHITE, lw * 0.6); };
  const rider = (u, base, col) => { const [hx, hy] = P(u, base + 0.62); const bw = hv * 0.2; g.fillStyle = rgba(night ? col.map((c) => c * 0.55) : col, 0.9 * a); g.beginPath(); g.ellipse(hx, hy + hv * 0.2, bw, hv * 0.3, 0, 0, 7); g.fill(); strk(Array.from({ length: 13 }, (_, i) => [hx + Math.cos(i / 12 * 7) * bw, hy + hv * 0.2 + Math.sin(i / 12 * 7) * hv * 0.3])); g.fillStyle = rgba([232, 196, 150], 0.9 * a); g.beginPath(); g.arc(hx, hy - hv * 0.14, bw * 0.75, 0, 7); g.fill(); strk(Array.from({ length: 13 }, (_, i) => [hx + Math.cos(i / 12 * 7) * bw * 0.75, hy - hv * 0.14 + Math.sin(i / 12 * 7) * bw * 0.75])); strk([P(u + 0.05, base + 0.55), P(u + 0.42, base + 0.42)]); };
  const lamp = (u, v) => { const [lx, ly] = P(u, v); g.fillStyle = rgba(YEL, 0.95); g.beginPath(); g.arc(lx, ly, hv * 0.06, 0, 7); g.fill(); if (night) { const rg = g.createRadialGradient(lx, ly, 0, lx, ly, hv * 0.9); rg.addColorStop(0, rgba(LAMP, 0.55)); rg.addColorStop(1, rgba(LAMP, 0)); g.fillStyle = rg; g.fillRect(lx - hv, ly - hv, hv * 2, hv * 2); } };
  const c = q.col;
  if (q.t === 'car') { shape([[-1.1, 0.18], [1.1, 0.18], [1.12, 0.5], [0.75, 0.56], [0.42, 0.92], [-0.55, 0.92], [-0.88, 0.56], [-1.12, 0.5]], c); shape([[0.36, 0.85], [0.62, 0.58], [0.04, 0.58], [0.04, 0.85]], [190, 220, 245], 0.8); shape([[-0.04, 0.85], [-0.04, 0.58], [-0.76, 0.58], [-0.5, 0.85]], [190, 220, 245], 0.8); wheel(0.66, 0.2); wheel(-0.66, 0.2); lamp(1.06, 0.42); }
  else if (q.t === 'bus') { shape([[-1.7, 0.18], [1.7, 0.18], [1.72, 1.2], [-1.7, 1.2]], c); for (let u = -1.45; u < 1.2; u += 0.42) shape([[u, 1.05], [u + 0.32, 1.05], [u + 0.32, 0.72], [u, 0.72]], [190, 220, 245], 0.8); shape([[1.3, 1.05], [1.6, 1.05], [1.6, 0.24], [1.3, 0.24]], [150, 150, 160], 0.7); wheel(1.05, 0.22); wheel(-1.1, 0.22); lamp(1.68, 0.4); }
  else if (q.t === 'auto') { shape([[-0.72, 0.2], [0.62, 0.2], [0.78, 0.5], [-0.72, 0.5]], GREEN); shape([[-0.72, 0.5], [0.66, 0.5], [0.5, 0.98], [-0.62, 0.98]], YEL, 0.9); shape([[-0.5, 0.9], [0.4, 0.9], [0.52, 0.56], [-0.5, 0.56]], [40, 40, 45], 0.6); rider(0.25, 0.02, q.rc); wheel(0.58, 0.17); wheel(-0.48, 0.17); lamp(0.76, 0.42); }
  else { const cyc = q.t === 'cycle'; wheel(0.5, cyc ? 0.24 : 0.22); wheel(-0.5, cyc ? 0.24 : 0.22); const base = cyc ? 0.24 : 0.22; if (cyc) strk(pts([[-0.5, base], [0, base], [0.42, 0.62], [-0.15, 0.62], [-0.5, base], [-0.2, 0.7], [0.5, base]]), c, lw * 1.2); else { shape([[-0.55, 0.3], [0.3, 0.3], [0.5, 0.55], [-0.35, 0.6]], c); strk(pts([[0.3, 0.42], [0.55, 0.78]])); lamp(0.55, 0.62); }
    rider(cyc ? -0.12 : -0.08, cyc ? 0.18 : 0.12, q.rc); } }
function folkPeople(kind, n, seed) { const r = rng(seed || 5); const COLF = [RED, BLUE, GREEN, PINK, ORANGE, YEL, [190, 120, 230], [120, 200, 200]]; const out = [];
  for (let i = 0; i < n; i++) { const fem = r() < 0.5; const v = { col: COLF[Math.floor(r() * COLF.length)], kid: kind === 'class' || r() < 0.15, hair: fem, saree: fem && kind !== 'class' && r() < 0.6, cap: !fem && r() < 0.3, capc: [RED, BLUE, [240, 240, 240]][i % 3], old: !fem && kind !== 'class' && r() < 0.15, bag: kind === 'bazaar' && r() < 0.6, bagc: [ORANGE, GREEN, PINK][i % 3] };
    let x, row = i % 2, m = 'stand', dir = 1, speed = 0;
    if (kind === 'class') { const side = i % 2 ? 1 : -1, k = Math.floor(i / 2); x = side < 0 ? 0.06 + (k % 3) * 0.09 : 0.94 - (k % 3) * 0.09; row = Math.floor(k / 3) % 2; m = 'class'; dir = -side; }
    else if (kind === 'garba') { m = 'garba'; v.ghagra = fem; v.gc = [RED, PINK, ORANGE, GREEN, YEL, [190, 120, 230]][i % 6]; v.saree = false; v.stick = [YEL, RED, GREEN, PINK][i % 4]; x = 0.5; speed = 0; }
    else if (kind === 'traffic') { const T = ['car', 'auto', 'bike', 'car', 'cycle', 'bus', 'auto', 'bike'][i % 8]; v.veh = T; v.rc = COLF[(i + 3) % COLF.length]; row = i % 2; dir = row ? -1 : 1; speed = { car: 0.09, bus: 0.06, auto: 0.075, bike: 0.11, cycle: 0.045 }[T] * (0.85 + r() * 0.3); x = (i * 0.37 + r() * 0.1) % 1.3; }
    else if (kind === 'bazaar') { x = (i + 0.5) / n; if (i % 3 === 2) m = 'stand'; else { m = 'walk'; dir = i % 2 ? -1 : 1; speed = 0.025 + r() * 0.02; } }
    else { x = 0.04 + 0.92 * (i + 0.5) / n + (r() - 0.5) * 0.03; m = kind === 'guests' ? (i % 3 === 1 ? 'dance' : 'clap') : kind === 'cheer' ? (i % 2 ? 'wave' : 'clap') : kind === 'dance' ? 'dance' : kind === 'clap' ? 'clap' : (i % 4 === 0 ? 'wave' : 'stand'); }
    out.push({ v, x, row, m, dir, speed, ph: r() * 3, rate: 2.4 + r() * 1.6, seed: Math.floor(r() * 1e6) }); }
  return out.sort((a, b) => a.row - b.row); }
// one layer for a scene: decor + crowd + weather (w × h = the visible 16:9 part of the background)
// v1.54.60 o.weather (rain / storm / snow / fog) and o.evening: in a built room only its windows show the sky; outside the whole sky changes; o.flashes = lightning times in the scene
export function sceneLayer(o, w = 1280, h = 720) { const out = cv(w, h); const g = out.getContext('2d'); const k = w / W; const night = !!o.night;
  let still = null, lights = []; if (o.decor && DECOR[o.decor]) { const b = new Chalk(night, w, h); lights = decorStill(b, o.decor); still = cv(w, h); b.paint(still.getContext('2d'), 1);
    const gl = b.glows.length ? glowLayer(b.glows.map((x) => [x[0], x[1], x[2], x[3]]), w, h, Math.round(20 * k)) : null; if (gl) { const sg = still.getContext('2d'); sg.globalCompositeOperation = 'lighter'; sg.globalAlpha = 0.5; sg.drawImage(gl, 0, 0); } }
  const fk = o.folk && o.folk.kind ? o.folk : null; const people = fk ? folkPeople(fk.kind, Math.max(2, Math.min(fk.kind === 'traffic' ? 8 : 24, fk.n || 10)), fk.seed || 7) : [];
  const gFar = (o.gFar ?? 0.874) * H, gNear = (o.gNear ?? 0.91) * H, hN = (o.hNear ?? 0.4) * H; const moving = people.some((q) => q.speed || q.m === 'garba');
  const wx = ['rain', 'storm', 'snow', 'fog'].includes(o.weather) ? o.weather : null, eve = !!o.evening && !night; const room = o.room || null; const outdoor = room ? !!room.out : !!o.outdoor;
  const wins = room && !room.out ? (room.items || []).filter((it) => it.k === 'window').map((it) => { const s = it.s || 1, x0 = it.x - 190 * s; return [x0 + 8, it.y + 8, x0 + 380 * s - 8, it.y + 300 * s - 8]; }) : [];
  const skyY = room?.out ? HZ : H * 0.55; const sky = !!(wx || eve) && (outdoor || wins.length); const flashes = (o.flashes || []).map(Number); const drops = []; { const r = rng(4242); for (let i = 0; i < 170; i++) drops.push([r(), r(), 0.7 + r() * 0.6]); }
  const flashAt = (t) => { let f = 0; for (const x of flashes) { const d = t - x; if (d >= 0 && d < 0.7) f = Math.max(f, Math.exp(-d * 9) + (d > 0.16 ? 0.7 * Math.exp(-(d - 0.16) * 12) : 0)); } return Math.min(1, f); };
  function weatherIn(t, x0, y0, x1, y1, inside) { const f = wx === 'storm' ? flashAt(t) : 0; g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
    if (eve) { const lg = g.createLinearGradient(0, y0, 0, y1); lg.addColorStop(0, 'rgba(255,150,80,0.5)'); lg.addColorStop(1, 'rgba(255,110,140,0.32)'); g.fillStyle = lg; g.fillRect(x0, y0, x1 - x0, y1 - y0); if (inside) { g.fillStyle = 'rgba(255,190,90,0.85)'; g.beginPath(); g.arc(x0 + (x1 - x0) * 0.7, y1 - (y1 - y0) * 0.18, Math.min(x1 - x0, y1 - y0) * 0.16, 0, 7); g.fill(); } }
    if (wx === 'rain' || wx === 'storm') { g.fillStyle = `rgba(55,62,80,${inside ? 0.55 : 0.38})`; g.fillRect(x0, y0, x1 - x0, y1 - y0); }
    if (!inside && y0 === 0 && (wx === 'rain' || wx === 'storm' || wx === 'snow')) { const cl = wx === 'snow' ? [150, 155, 170] : [62, 66, 82]; for (let q = 0; q < 9; q++) { const cx = (q + 0.5) / 9 * W + Math.sin(q * 2.3 + t * 0.05) * 40, cy = 70 + (q % 3) * 45, rx = 230 + (q % 2) * 60, ry = 90 + (q % 3) * 14; g.fillStyle = `rgba(${cl.join(',')},0.9)`; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(225,228,236,0.45)'; g.lineWidth = 4; g.beginPath(); g.ellipse(cx, cy + 4, rx * 0.96, ry * 0.9, 0, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); } }
    if (wx === 'snow') { g.fillStyle = `rgba(215,220,232,${inside ? 0.35 : 0.16})`; g.fillRect(x0, y0, x1 - x0, y1 - y0); }
    if (wx === 'fog') for (let q = 0; q < 4; q++) { const yy = y0 + (y1 - y0) * (0.2 + q * 0.22), xx = ((t * 18 * (q % 2 ? 1 : -1) + q * 400) % 2400 + 2400) % 2400 - 240; const rg = g.createRadialGradient(xx, yy, 0, xx, yy, 520); rg.addColorStop(0, `rgba(225,228,235,${inside ? 0.55 : 0.4})`); rg.addColorStop(1, 'rgba(225,228,235,0)'); g.fillStyle = rg; g.fillRect(xx - 520, yy - 520, 1040, 1040); }
    if (f > 0 && inside) { g.fillStyle = `rgba(235,240,255,${0.85 * f})`; g.fillRect(x0, y0, x1 - x0, y1 - y0); }
    if (inside && (wx === 'rain' || wx === 'storm')) { const v = wx === 'storm' ? 1.5 : 1; g.strokeStyle = `rgba(205,220,245,${inside ? 0.75 : 0.6})`; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); for (const [u, w2, s] of drops) { const xx = x0 + (((u + t * 0.06 * v * s) % 1) * 1.15 - 0.075) * (x1 - x0), yy = y0 + ((w2 + t * 1.2 * v * s) % 1) * (y1 - y0 + 60) - 30, L = 34 * s * (inside ? 0.8 : 1); g.moveTo(xx, yy); g.lineTo(xx - L * 0.22 * v, yy + L); } g.stroke(); }
    if (inside && wx === 'snow') { g.fillStyle = 'rgba(245,247,252,0.9)'; for (const [u, w2, s] of drops) { const yy = y0 + ((w2 + t * 0.12 * s) % 1) * (y1 - y0), xx = x0 + ((u + Math.sin(t * 0.9 + w2 * 9) * 0.02) % 1) * (x1 - x0); g.beginPath(); g.arc(xx, yy, 4 + s * 3, 0, 7); g.fill(); } }
    g.restore(); }
  let last = ''; function update(t = 0) { const live = moving || (wins.length && !outdoor && wx) || wx === 'fog'; const key = (live ? Math.floor(t * 12) : 0) + '|' + Math.floor(t * 4); if (key === last) return false; last = key;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); if (still) g.drawImage(still, 0, 0); g.setTransform(k, 0, 0, h / H, 0, 0);
    if (sky) { if (outdoor) { weatherIn(t, 0, 0, W, skyY, false); if (wx === 'rain' || wx === 'storm' || wx === 'snow') { g.fillStyle = wx === 'snow' ? 'rgba(220,225,235,0.1)' : 'rgba(30,36,52,0.22)'; g.fillRect(0, skyY, W, H - skyY); } else if (eve) { g.fillStyle = 'rgba(255,160,80,0.1)'; g.fillRect(0, skyY, W, H - skyY); } }
      else { for (const [x0, y0, x1, y1] of wins) weatherIn(t, x0, y0, x1, y1, true); const f = wx === 'storm' ? flashAt(t) : 0; g.fillStyle = wx === 'rain' || wx === 'storm' ? `rgba(18,22,38,${0.16 - 0.1 * f})` : eve ? 'rgba(255,160,80,0.09)' : 'rgba(0,0,0,0)'; g.fillRect(0, 0, W, H); } }
    const ph = Math.floor(t * 4); lights.forEach(([x, y, c], i) => { const on = (i + ph) % 3 !== 0; g.fillStyle = rgba(on ? c : [90, 90, 95], on ? 0.95 : 0.7); g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); if (on) { const rg = g.createRadialGradient(x, y, 0, x, y, night ? 46 : 26); rg.addColorStop(0, rgba(c, night ? 0.55 : 0.3)); rg.addColorStop(1, rgba(c, 0)); g.fillStyle = rg; g.fillRect(x - 50, y - 50, 100, 100); } });
    const list = people.map((q, i) => { if (q.m === 'garba') { const n = people.length, th = i / n * Math.PI * 2 + t * 0.45, z = Math.sin(th); return { q, x: 0.5 + 0.36 * Math.cos(th), fy: gFar - 0.035 * H + z * 0.03 * H, hp: hN * (0.5 + 0.08 * z), dir: Math.cos(th) > 0 ? -1 : 1 }; }
      if (q.v.veh) { const x = ((q.x + q.dir * q.speed * t) % 1.3 + 1.3) % 1.3 - 0.15; return { q, x, fy: gFar - (q.row ? 0.07 : 0.025) * H, hp: hN * (q.row ? 0.26 : 0.3), dir: q.dir }; }
      const fy = gFar + (q.row ? 0.022 : 0.004) * H; const hp = hN * (q.m === 'class' ? 0.6 + q.row * 0.06 : 0.5 + q.row * 0.06); /* further back than the main people: smaller */
      let x = q.x; if (q.speed) x = ((x + q.dir * q.speed * t) % 1.1 + 1.1) % 1.1 - 0.05; return { q, x, fy, hp, dir: q.dir }; }).sort((a, b) => a.fy - b.fy);
    for (const { q, x, fy, hp, dir } of list) { const fr = Math.floor(t * q.rate + q.ph) % 2; if (q.v.veh) { vehFig(g, x * W, fy, hp, { t: q.v.veh, col: q.v.col, rc: q.v.rc, dir }, t, night, rng(q.seed + fr)); continue; }
      folkFig(g, x * W, fy, hp, q.v, q.m === 'class' ? 'class' : q.m, q.m === 'class' ? (Math.floor(t / 1.7 + q.ph) % 3 === 0 ? 1 : 0) : q.m === 'garba' ? Math.floor(t * 2.2 + (q.ph > 1.5 ? 1 : 0)) % 2 : fr, dir, night, rng(q.seed + fr)); }
    g.setTransform(1, 0, 0, 1, 0, 0); return true; }
  return { canvas: out, update, has: !!(still || people.length || sky) }; }
