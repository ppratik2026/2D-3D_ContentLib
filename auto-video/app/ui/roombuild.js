// v1.54.56 Chalk room builder: pick a wall colour, drag a window / door / sofa / TV / almari … onto a chalk board,
// save it as a background. Seats (sofa, chair, bed, stool) and the door are marked by themselves — no AI.
const W = 1920, H = 1080, FLOOR = Math.round(H * 0.88);
const WHITE = [238, 236, 226], YEL = [247, 214, 92], PINK = [240, 140, 170], BLUE = [120, 180, 240], GREEN = [130, 210, 140], ORANGE = [244, 160, 80], RED = [230, 100, 90], BROWN = [200, 150, 100], LAMP = [255, 214, 120];
const COLS = { brown: BROWN, blue: BLUE, pink: PINK, green: GREEN, yellow: YEL, orange: ORANGE, red: RED, white: [230, 230, 240] };
const TONES = { board: ['⬛ Blackboard', [38, 42, 48]], green: ['🟩 Green board', [34, 58, 46]], blue: ['🟦 Blue wall', [36, 46, 72]], brown: ['🟫 Brown wall', [62, 48, 40]], maroon: ['🟥 Maroon wall', [66, 36, 46]], purple: ['🟪 Purple wall', [52, 42, 68]] };
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const cv = (w = W, h = H) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const hashS = (str) => { let h = 2166136261; for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

// ---- chalk pen (same look as the ready-made chalk places) ----
class Chalk {
  constructor(night) { this.night = night; this.ink = cv(); this.fills = cv(); this.d = this.ink.getContext('2d'); this.f = this.fills.getContext('2d'); this.glows = []; this.r = rng(7); for (const g of [this.d, this.f]) { g.lineJoin = 'round'; g.lineCap = 'round'; } }
  seed(n) { this.r = rng(hashS(n) || 1); }
  line(pts, c = WHITE, w = 5, wob = 2.2) {
    const dense = []; for (let i = 0; i + 1 < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]; const n = Math.max(2, Math.floor(Math.hypot(x1 - x0, y1 - y0) / 14)); for (let k = 0; k < n; k++) dense.push([x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n]); }
    dense.push(pts[pts.length - 1]);
    for (let p = 0; p < 2; p++) { const ph = this.r() * 6; const g = this.d; g.beginPath();
      dense.forEach(([x, y], i) => { const qx = x + Math.sin(i * 0.45 + ph) * wob + (this.r() - 0.5) * 1.6, qy = y + Math.cos(i * 0.37 + ph) * wob + (this.r() - 0.5) * 1.6; if (i) g.lineTo(qx, qy); else g.moveTo(qx, qy); });
      g.strokeStyle = rgba(c, p ? 0.59 : 0.9); g.lineWidth = p ? Math.max(2, w - 2) : w; g.stroke(); }
  }
  rect(x0, y0, x1, y1, c = WHITE, w = 5, fill = null) { if (fill) this.hatch([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], fill); this.line([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], c, w); }
  circle(cx, cy, r, c = WHITE, w = 5, fill = null, a0 = 0, a1 = 360, ry = null) { ry = ry || r; const n = Math.max(12, Math.floor(r / 3)); const pts = []; for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; pts.push([cx + r * Math.cos(a), cy + ry * Math.sin(a)]); } if (fill) this.hatch(pts, fill); this.line(pts, c, w); }
  hatch(poly, c, alpha = 70) {
    const g = this.f; const path = () => { g.beginPath(); poly.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
    path(); g.fillStyle = rgba(c, alpha / 255); g.fill(); g.save(); path(); g.clip(); g.strokeStyle = rgba(c, 95 / 255); g.lineWidth = 3;
    const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]); const y0 = Math.min(...ys), y1 = Math.max(...ys), hh = y1 - y0; g.beginPath();
    for (let x = Math.min(...xs) - hh; x < Math.max(...xs); x += 13) { g.moveTo(x, y1); g.lineTo(x + hh, y0); } g.stroke(); g.restore();
  }
  glow(x, y, r = 220, c = LAMP) { if (this.night) this.glows.push([x, y, r, c]); }
  text(x, y, s, c = WHITE, size = 60) { this.d.font = `${size}px AVKalam, Kalam, cursive`; this.d.textBaseline = 'top'; this.d.fillStyle = rgba(c, 0.92); this.d.fillText(s, x, y); }
}
let NOISE = null; // chalk grain (made once)
function grain() { if (NOISE) return NOISE; const mk = (lo) => { const c = cv(); const g = c.getContext('2d'); const im = g.createImageData(W, H); const r = rng(99); for (let i = 0; i < W * H; i++) { const v = Math.max(0, Math.min(255, 128 + (r() + r() + r() - 1.5) * 85)); im.data[i * 4 + 3] = Math.max(lo, v > 95 ? 255 : v * 2.2); } g.putImageData(im, 0, 0); return c; }; NOISE = { ink: mk(0), fill: mk(150) }; return NOISE; }

// ---- the things you can put in a room ----
const SY = FLOOR - 112; // seat height of chairs and sofas
export const ITEMS = {
  window: { label: '🪟 Window', at: 'wall', w: 380, h: 300, y: 170, draw(b, it, x0, s) { const w = 380 * s, h = 300 * s, y = it.y; b.rect(x0, y, x0 + w, y + h, WHITE, 6, b.night ? [30, 50, 90] : BLUE); b.line([[x0 + w / 2, y], [x0 + w / 2, y + h]], WHITE, 4); b.line([[x0, y + h / 2], [x0 + w, y + h / 2]], WHITE, 4);
      if (b.night) { b.circle(x0 + w * 0.75, y + h * 0.25, 26 * s, YEL, 4, YEL); b.glow(x0 + w * 0.75, y + h * 0.25, 120 * s, [200, 210, 255]); } else { b.circle(x0 + w * 0.25, y + h * 0.7, 40 * s, GREEN, 4, null, 180, 360); b.circle(x0 + w * 0.6, y + h * 0.75, 55 * s, GREEN, 4, null, 180, 360); }
      if (it.c !== 'none') { const c = COLS[it.c] || PINK; for (const [sx, ex] of [[x0 - 40, x0 + 30], [x0 + w + 40, x0 + w - 30]]) { const p = [[sx, y - 20], [ex, y - 20], [(sx + ex) / 2 + (ex - sx) * 0.2, y + h + 30], [sx, y + h + 30]]; b.hatch(p, c, 60); b.line([...p, p[0]], c, 4); } b.line([[x0 - 70, y - 22], [x0 + w + 70, y - 22]], BROWN, 6); } } },
  door: { label: '🚪 Door', at: 'floor', w: 230, h: 440, draw(b, it, x0, s) { const w = 230 * s, h = 440 * s; b.rect(x0, FLOOR - h, x0 + w, FLOOR, WHITE, 6, COLS[it.c] || BROWN); b.rect(x0 + w * 0.15, FLOOR - h * 0.9, x0 + w * 0.85, FLOOR - h * 0.55, WHITE, 3); b.rect(x0 + w * 0.15, FLOOR - h * 0.45, x0 + w * 0.85, FLOOR - h * 0.1, WHITE, 3); b.circle(x0 + w * (it.face < 0 ? 0.12 : 0.88), FLOOR - h * 0.5, 11, YEL, 4, YEL); },
    seats: (it) => [{ type: 'door', x: it.x / W, y: 0.88 }] },
  sofa: { label: '🛋 Sofa', at: 'floor', w: 520, h: 290, draw(b, it, x0, s) { const c = COLS[it.c] || BLUE, w = 440 * s, x1 = x0 + 40 + w; x0 += 40;
      b.rect(x0, SY - 140, x1, SY - 10, WHITE, 6, c); b.rect(x0 - 40, SY - 60, x0 + 20, FLOOR - 30, WHITE, 6, c); b.rect(x1 - 20, SY - 60, x1 + 40, FLOOR - 30, WHITE, 6, c); b.rect(x0 + 20, SY - 10, x1 - 20, SY + 40, WHITE, 5, c);
      b.line([[(x0 + x1) / 2, SY - 10], [(x0 + x1) / 2, SY + 40]], WHITE, 4); b.rect(x0 + 20, SY + 40, x1 - 20, FLOOR - 30, WHITE, 5); for (const lx of [x0 - 20, x1 + 20]) b.line([[lx, FLOOR - 30], [lx, FLOOR]], WHITE, 6); },
    seats: (it) => { const s = it.s || 1, x0 = it.x - 220 * s; return [{ type: 'seat', x: (x0 + 0.33 * 440 * s) / W, y: 0.88, face: 1 }, { type: 'seat', x: (x0 + 0.86 * 440 * s) / W, y: 0.88, face: -1 }]; } },
  chair: { label: '🪑 Chair', at: 'floor', w: 140, h: 270, draw(b, it) { const f = it.face || 1, x = it.x, c = COLS[it.c] || BROWN, bx = x - f * 60; b.line([[bx, SY - 150], [bx, FLOOR]], WHITE, 6); b.line([[x + f * 55, SY], [x + f * 55, FLOOR]], WHITE, 6);
      b.rect(Math.min(bx, x + f * 60), SY - 14, Math.max(bx, x + f * 60), SY + 6, WHITE, 5, c); b.rect(Math.min(bx, bx + f * 14) - 4, SY - 150, Math.max(bx, bx + f * 14) + 4, SY - 20, WHITE, 4, c); },
    seats: (it) => [{ type: 'seat', x: it.x / W, y: 0.88, face: it.face || 1 }], noScale: true },
  stool: { label: '🪑 Stool (moodha)', at: 'floor', w: 130, h: 120, draw(b, it) { const x = it.x, c = COLS[it.c] || ORANGE; b.circle(x, SY, 62, WHITE, 5, c, 0, 360, 16); b.hatch([[x - 55, SY + 6], [x + 55, SY + 6], [x + 45, FLOOR], [x - 45, FLOOR]], c, 60); b.line([[x - 55, SY + 6], [x - 45, FLOOR], [x + 45, FLOOR], [x + 55, SY + 6]], WHITE, 5); b.line([[x - 50, SY + 50], [x + 50, SY + 50]], WHITE, 3); },
    seats: (it) => [{ type: 'seat', x: it.x / W, y: 0.88 }], noScale: true },
  table: { label: '🍽 Table', at: 'floor', w: 360, h: 175, draw(b, it, x0, s) { const w = 340 * s, top = FLOOR - 170; x0 += 10 * s; b.rect(x0, top, x0 + w, top + 22, WHITE, 5, COLS[it.c] || BROWN); for (const lx of [x0 + 20, x0 + w - 20]) b.line([[lx, top + 22], [lx, FLOOR]], WHITE, 6);
      if (it.cup !== false) { b.rect(x0 + w * 0.3, top - 34, x0 + w * 0.3 + 30, top, WHITE, 4, [230, 230, 240]); b.circle(x0 + w * 0.68, top - 6, 34, WHITE, 4, ORANGE, 180, 360, 20); } } },
  tv: { label: '📺 TV + stand', at: 'floor', w: 500, h: 470, draw(b, it, x0, s) { const w = 500 * s, cx = x0 + w / 2; b.rect(x0, FLOOR - 190, x0 + w, FLOOR, WHITE, 6, COLS[it.c] || BROWN); b.line([[cx, FLOOR - 190], [cx, FLOOR]], WHITE, 4);
      const tw = 340 * s; b.rect(cx - tw / 2, FLOOR - 470, cx + tw / 2, FLOOR - 250, WHITE, 6, b.night ? [110, 150, 200] : [60, 60, 70]); b.line([[cx - 30, FLOOR - 250], [cx - 60, FLOOR - 190]], WHITE, 4); b.line([[cx + 30, FLOOR - 250], [cx + 60, FLOOR - 190]], WHITE, 4); b.glow(cx, FLOOR - 360, 300, [150, 190, 255]); } },
  almari: { label: '🚪 Almari (wardrobe)', at: 'floor', w: 290, h: 570, draw(b, it, x0, s) { const w = 280 * s, h = 560 * s; b.rect(x0, FLOOR - h, x0 + w, FLOOR, WHITE, 6, COLS[it.c] || BROWN); b.line([[x0 + w / 2, FLOOR - h], [x0 + w / 2, FLOOR]], WHITE, 4); b.rect(x0 - 10, FLOOR - h - 24, x0 + w + 10, FLOOR - h, WHITE, 5, COLS[it.c] || BROWN);
      b.circle(x0 + w / 2 - 20, FLOOR - h * 0.5, 8, WHITE, 3); b.circle(x0 + w / 2 + 20, FLOOR - h * 0.5, 8, WHITE, 3); b.line([[x0 + 20, FLOOR - 70], [x0 + w - 20, FLOOR - 70]], WHITE, 3); } },
  bed: { label: '🛏 Bed', at: 'floor', w: 720, h: 340, draw(b, it, x0, s) { const f = it.face || 1, w = 680 * s, c = COLS[it.c] || PINK; const hx = f > 0 ? x0 : x0 + w + 40, bx0 = f > 0 ? x0 + 40 : x0, bx1 = bx0 + w;
      b.rect(hx, FLOOR - 330, hx + 40, FLOOR, WHITE, 6, BROWN); b.rect(bx0, FLOOR - 160, bx1, FLOOR - 90, WHITE, 6, [230, 230, 240]); b.rect(bx0, FLOOR - 90, bx1, FLOOR - 40, WHITE, 6, BROWN);
      const qx0 = f > 0 ? bx0 + w * 0.32 : bx0, qx1 = f > 0 ? bx1 : bx1 - w * 0.32; b.hatch([[qx0, FLOOR - 165], [qx1, FLOOR - 165], [qx1, FLOOR - 95], [qx0, FLOOR - 95]], c, 90);
      b.circle(f > 0 ? bx0 + 100 : bx1 - 100, FLOOR - 185, 75, WHITE, 5, [240, 240, 250], 0, 360, 32); for (const lx of [bx0 + 20, bx1 - 20]) b.line([[lx, FLOOR - 40], [lx, FLOOR]], WHITE, 6); },
    seats: (it) => [{ type: 'bed', x: it.x / W, y: 0.88 }, { type: 'seat', x: (it.x + (it.face || 1) * 40) / W, y: 0.88, face: it.face || 1 }] },
  fridge: { label: '🧊 Fridge', at: 'floor', w: 220, h: 480, draw(b, it, x0, s) { const w = 210 * s, h = 470 * s; b.rect(x0, FLOOR - h, x0 + w, FLOOR, WHITE, 6, COLS[it.c] || [200, 210, 225]); b.line([[x0, FLOOR - h * 0.66], [x0 + w, FLOOR - h * 0.66]], WHITE, 4); b.line([[x0 + w - 24, FLOOR - h * 0.9], [x0 + w - 24, FLOOR - h * 0.74]], WHITE, 5); b.line([[x0 + w - 24, FLOOR - h * 0.58], [x0 + w - 24, FLOOR - h * 0.4]], WHITE, 5); } },
  kitchen: { label: '🍳 Kitchen platform', at: 'floor', w: 700, h: 320, draw(b, it, x0, s) { const w = 700 * s, top = FLOOR - 250; b.rect(x0, top, x0 + w, FLOOR, WHITE, 6, COLS[it.c] || [150, 160, 170]); for (let i = 1; i < 4; i++) b.line([[x0 + w * i / 4, top + 30], [x0 + w * i / 4, FLOOR]], WHITE, 3); b.line([[x0, top + 30], [x0 + w, top + 30]], WHITE, 4);
      const gx = x0 + w * 0.25; b.rect(gx - 90, top - 26, gx + 90, top, WHITE, 5, [80, 80, 90]); for (const d of [-45, 45]) { b.circle(gx + d, top - 34, 26, WHITE, 3, null, 180, 360, 8); b.glow(gx + d, top - 34, 60, [120, 160, 255]); }
      b.circle(x0 + w * 0.7, top - 40, 50, WHITE, 5, [180, 180, 190], 180, 360, 40); b.line([[x0 + w * 0.7 + 50, top - 40], [x0 + w * 0.7 + 110, top - 60]], WHITE, 5); } },
  shelf: { label: '📚 Bookshelf', at: 'floor', w: 320, h: 480, draw(b, it, x0, s) { const w = 320 * s, h = 470 * s; b.rect(x0, FLOOR - h, x0 + w, FLOOR, WHITE, 6, COLS[it.c] || BROWN); const cs = [RED, BLUE, YEL, GREEN, PINK, ORANGE];
      for (let r = 0; r < 3; r++) { const yb = FLOOR - h + (r + 1) * h / 3.2; b.line([[x0, yb], [x0 + w, yb]], WHITE, 4); let bx = x0 + 18; for (let k = 0; k < 6 && bx < x0 + w - 40; k++) { const bw = 22 + (k * 7 + r * 5) % 16, bh = 70 + (k * 13 + r * 11) % 40; b.rect(bx, yb - bh, bx + bw, yb - 3, WHITE, 3, cs[(k + r) % cs.length]); bx += bw + 8; } } } },
  lamp: { label: '💡 Floor lamp', at: 'floor', w: 120, h: 390, draw(b, it) { const x = it.x, c = COLS[it.c] || YEL; b.line([[x, FLOOR], [x, FLOOR - 300]], WHITE, 5); b.line([[x - 40, FLOOR], [x + 40, FLOOR]], WHITE, 5); const p = [[x - 50, FLOOR - 300], [x + 50, FLOOR - 300], [x + 20, FLOOR - 380], [x - 20, FLOOR - 380]]; b.hatch(p, c); b.line([...p, p[0]], c, 5); b.glow(x, FLOOR - 340, 320, LAMP); }, noScale: true },
  plant: { label: '🪴 Plant', at: 'floor', w: 300, h: 260, draw(b, it) { const x = it.x; const p = [[x - 40, FLOOR], [x + 40, FLOOR], [x + 50, FLOOR - 90], [x - 50, FLOOR - 90]]; b.hatch(p, COLS[it.c] || ORANGE); b.line([...p, p[0]], COLS[it.c] || ORANGE, 5);
      for (const a of [-60, -25, 0, 25, 60]) { const r = (a - 90) * Math.PI / 180, tx = x + 140 * Math.cos(r), ty = FLOOR - 90 + 160 * Math.sin(r); b.line([[x, FLOOR - 90], [(x + tx) / 2 + 15, (FLOOR - 90 + ty) / 2], [tx, ty]], GREEN, 5); b.circle(tx, ty, 26, GREEN, 4, GREEN, 0, 360, 16); } }, noScale: true },
  rug: { label: '🟠 Rug (dari)', at: 'rug', w: 680, h: 90, draw(b, it, x0, s) { b.circle(it.x, FLOOR + 50, 340 * s, COLS[it.c] || ORANGE, 4, COLS[it.c] || ORANGE, 0, 360, 40); } },
  clock: { label: '🕒 Wall clock', at: 'wall', w: 100, h: 100, y: 150, draw(b, it) { const x = it.x, y = it.y + 50; b.circle(x, y, 48, WHITE, 5, [80, 80, 80]); b.line([[x, y], [x, y - 32]], WHITE, 4); b.line([[x, y], [x + 22, y + 8]], WHITE, 4); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; b.line([[x + 38 * Math.cos(a), y + 38 * Math.sin(a)], [x + 44 * Math.cos(a), y + 44 * Math.sin(a)]], WHITE, 3, 0.3); } }, noScale: true },
  photo: { label: '🖼 Photo frame', at: 'wall', w: 150, h: 120, y: 170, draw(b, it, x0, s) { const w = 150 * s, h = 120 * s, y = it.y, c = COLS[it.c] || YEL; b.rect(x0, y, x0 + w, y + h, c, 5); b.circle(x0 + w / 2, y + h * 0.42, Math.min(w, h) * 0.18, WHITE, 3); b.circle(x0 + w / 2, y + h * 0.95, Math.min(w, h) * 0.32, WHITE, 3, null, 180, 360); } },
  calendar: { label: '📅 Calendar', at: 'wall', w: 120, h: 160, y: 200, draw(b, it, x0) { const y = it.y; b.rect(x0, y, x0 + 120, y + 160, WHITE, 4, [230, 230, 240]); b.rect(x0, y, x0 + 120, y + 40, WHITE, 4, COLS[it.c] || RED); for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) b.line([[x0 + 16 + k * 26, y + 66 + r * 30], [x0 + 30 + k * 26, y + 66 + r * 30]], WHITE, 3, 0.4); b.circle(x0 + 60, y - 8, 7, WHITE, 3); }, noScale: true },
  fan: { label: '🌀 Ceiling fan', at: 'ceil', w: 420, h: 130, draw(b, it) { const x = it.x; b.line([[x, 0], [x, 90]], WHITE, 5); b.circle(x, 100, 26, WHITE, 5, [150, 150, 160], 0, 360, 14); for (const d of [-1, 1]) b.circle(x + d * 120, 104, 95, WHITE, 4, [200, 200, 210], 0, 360, 13); }, noScale: true },
  bulb: { label: '💡 Hanging bulb', at: 'ceil', w: 80, h: 160, draw(b, it) { const x = it.x; b.line([[x, 0], [x, 120]], WHITE, 3); b.circle(x, 138, 18, YEL, 4, YEL); b.glow(x, 140, 260, LAMP); }, noScale: true },
  mandir: { label: '🛕 Pooja corner', at: 'wall', w: 240, h: 230, y: 330, draw(b, it, x0) { const y = it.y; b.rect(x0, y + 60, x0 + 240, y + 230, WHITE, 5, ORANGE); b.line([[x0 - 10, y + 60], [x0 + 120, y], [x0 + 250, y + 60]], WHITE, 5); b.circle(x0 + 120, y + 150, 30, YEL, 4, YEL); b.circle(x0 + 60, y + 215, 12, YEL, 3, YEL, 180, 360); b.glow(x0 + 60, y + 205, 110, [255, 190, 90]); b.circle(x0 + 180, y + 215, 12, YEL, 3, YEL, 180, 360); b.glow(x0 + 180, y + 205, 110, [255, 190, 90]); }, noScale: true },
};
const LAYER = { rug: 0, wall: 1, ceil: 1, floor: 2 };
const boxOf = (it) => { const D = ITEMS[it.k]; const s = D.noScale ? 1 : it.s || 1; const w = D.w * s, h = D.h * s;
  if (D.at === 'wall') return [it.x - w / 2, it.y, it.x + w / 2, it.y + h]; if (D.at === 'ceil') return [it.x - w / 2, 0, it.x + w / 2, h]; if (D.at === 'rug') return [it.x - w / 2, FLOOR, it.x + w / 2, FLOOR + h]; return [it.x - w / 2, FLOOR - h, it.x + w / 2, FLOOR]; };

// draws a room layout at 1920 × 1080 (the picture that is saved)
export function drawRoom(L, out) {
  const night = !!L.night; const tone0 = (TONES[L.tone] || TONES.board)[1]; const tone = night ? [tone0[0] * 0.62, tone0[1] * 0.66, tone0[2] * 0.85 + 12].map(Math.round) : tone0;
  const g = out.getContext('2d'); g.save(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.filter = 'none';
  const lg = g.createLinearGradient(0, 0, 0, H); for (const [p, k] of [[0, 0.95], [0.5, 1.07], [1, 0.95]]) lg.addColorStop(p, `rgb(${tone.map((c) => Math.round(c * k)).join(',')})`); g.fillStyle = lg; g.fillRect(0, 0, W, H);
  { const r = rng(hashS('smudge' + (L.seed || 1))); g.filter = 'blur(60px)'; for (let i = 0; i < 26; i++) { const x = r() * W, y = r() * H, rr = 80 + r() * 180; g.fillStyle = `rgba(200,200,200,${(6 + r() * 10) / 255 * 2.4})`; g.beginPath(); g.ellipse(x, y, rr, rr * 0.5, 0, 0, Math.PI * 2); g.fill(); } g.filter = 'none'; }
  const b = new Chalk(night);
  // floor
  b.seed('floor'); if (L.floor !== 'none') { b.line([[0, FLOOR], [W, FLOOR]], WHITE, 6); for (let i = -8; i <= 8; i++) b.line([[W / 2 + i * 130, FLOOR], [W / 2 + i * 300, H + 10]], WHITE, 2, 1.2); if (L.floor === 'tiles') for (const yy of [FLOOR + 30, FLOOR + 72, H - 8]) b.line([[0, yy], [W, yy]], WHITE, 2, 1); }
  else b.line([[0, FLOOR], [W, FLOOR]], WHITE, 6);
  const items = (L.items || []).map((it, i) => [it, i]).sort((p, q) => LAYER[ITEMS[p[0].k]?.at] - LAYER[ITEMS[q[0].k]?.at] || p[1] - q[1]).map((p) => p[0]);
  for (const it of items) { const D = ITEMS[it.k]; if (!D) continue; b.seed(it.id || it.k); const s = D.noScale ? 1 : it.s || 1; D.draw(b, it, it.x - D.w * s / 2, s); }
  if (L.title) { b.seed('title'); b.text(80, 40, L.title, YEL, 70); }
  if (night && L.stars !== false) { b.seed('stars'); for (const [x, y] of [[200, 110], [640, 70], [1240, 90], [1760, 120]]) b.text(x, y, '*', YEL, 60); }
  // grain, glow, ink
  const N = grain(); const fl = cv(); const fg = fl.getContext('2d'); fg.drawImage(b.fills, 0, 0); fg.globalCompositeOperation = 'destination-in'; fg.drawImage(N.fill, 0, 0);
  const ik = cv(); const ig = ik.getContext('2d'); ig.drawImage(b.ink, 0, 0); ig.globalCompositeOperation = 'destination-in'; ig.drawImage(N.ink, 0, 0);
  g.globalAlpha = night ? 0.8 : 1; g.drawImage(fl, 0, 0); g.globalAlpha = 1;
  if (b.glows.length) { const gl = cv(); const gg = gl.getContext('2d'); gg.fillStyle = '#000'; gg.fillRect(0, 0, W, H); gg.globalCompositeOperation = 'lighter';
    for (const [x, y, r, c] of b.glows) { const rg = gg.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, rgba(c, 0.75)); rg.addColorStop(0.5, rgba(c, 0.22)); rg.addColorStop(1, rgba(c, 0)); gg.fillStyle = rg; gg.fillRect(x - r, y - r, r * 2, r * 2); }
    g.globalCompositeOperation = 'screen'; g.filter = 'blur(25px)'; g.drawImage(gl, 0, 0); g.filter = 'none'; g.globalCompositeOperation = 'source-over'; }
  g.drawImage(ik, 0, 0);
  if (night) { const vg = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.75); vg.addColorStop(0, 'rgba(0,0,10,0)'); vg.addColorStop(1, 'rgba(0,0,10,0.45)'); g.fillStyle = vg; g.fillRect(0, 0, W, H); }
  g.restore(); return out;
}
export function seatsOf(L) { const out = []; for (const it of L.items || []) { const D = ITEMS[it.k]; if (D?.seats) out.push(...D.seats(it)); } return out.map((s) => ({ ...s, x: +Math.max(0.01, Math.min(0.99, s.x)).toFixed(4) })); }

// ready-made starting rooms
const START = {
  living: { tone: 'board', floor: 'lines', items: [['window', 960, 170], ['sofa', 420], ['tv', 1530], ['clock', 1350, 150], ['photo', 1600, 160], ['rug', 1000], ['lamp', 80], ['plant', 1840], ['fan', 960]] },
  bedroom: { tone: 'blue', floor: 'lines', items: [['window', 1340, 170, { c: 'blue' }], ['bed', 640], ['almari', 1720], ['lamp', 1090], ['photo', 640, 200, { c: 'pink' }], ['door', 120]] },
  kitchen: { tone: 'green', floor: 'tiles', items: [['window', 960, 160, { c: 'none' }], ['kitchen', 900], ['fridge', 1500], ['calendar', 1720, 220], ['stool', 300], ['bulb', 960]] },
  empty: { tone: 'board', floor: 'lines', items: [] } };
const fromStart = (k) => { const S = START[k] || START.empty; let n = 0; return { tone: S.tone, floor: S.floor, night: false, seed: Math.floor(Math.random() * 1e6), items: S.items.map(([kk, x, y, o]) => ({ id: `${kk}${++n}_${Date.now() % 1e5}`, k: kk, x, y: y ?? ITEMS[kk].y ?? 200, s: 1, face: 1, ...(o || {}) })) }; };

// ---- the window ----
let M = null;
function ui() {
  if (M) return M; M = document.createElement('div'); M.className = 'modal'; M.id = 'roomB'; M.style.zIndex = 70; M.hidden = true;
  M.innerHTML = `<div class="card" style="width:min(1380px,97vw);max-height:96vh;overflow:auto;padding:12px 14px">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px"><b style="font-size:17px">🧱 Chalk room builder</b><span class="small muted">click a thing to add it · drag it · seats for sofa / chair / bed / stool are set by themselves</span><span style="flex:1"></span><button id="rbClose">✕</button></div>
    <div style="display:grid;grid-template-columns:220px 1fr;gap:12px">
      <div id="rbSide" style="display:flex;flex-direction:column;gap:6px;max-height:80vh;overflow:auto"></div>
      <div><canvas id="rbCv" width="1920" height="1080" style="width:100%;border-radius:10px;cursor:grab;background:#222;touch-action:none"></canvas>
        <div id="rbSel" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px;min-height:34px"></div>
        <div style="display:flex;gap:8px;align-items:center;margin-top:8px"><label class="small">Name <input id="rbName" style="width:240px"></label><span style="flex:1"></span><button id="rbSave" class="primary">💾 Save as background</button></div></div></div></div>`;
  document.body.appendChild(M); return M;
}
let L = null, sel = null, onSave = null, editId = null, drag = null, raf = 0;
const $r = (q) => M.querySelector(q);
function side() {
  const chip = (attr, v, lab, on) => `<button type="button" ${attr}="${v}" style="text-align:left;padding:5px 8px;${on ? 'outline:2px solid #ffd54a' : ''}">${lab}</button>`;
  $r('#rbSide').innerHTML = `<b class="small">Start from</b><div style="display:grid;grid-template-columns:1fr 1fr;gap:4px">${[['living', '🛋 Drawing room'], ['bedroom', '🛏 Bedroom'], ['kitchen', '🍳 Kitchen'], ['empty', '⬜ Empty']].map(([k, l]) => chip('data-rbstart', k, l)).join('')}</div>
    <b class="small">Wall</b><div style="display:grid;grid-template-columns:1fr 1fr;gap:4px">${Object.entries(TONES).map(([k, [l]]) => chip('data-rbtone', k, l, L.tone === k)).join('')}</div>
    <b class="small">Floor</b><div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px">${[['lines', 'Lines'], ['tiles', 'Tiles'], ['none', 'Plain']].map(([k, l]) => chip('data-rbfloor', k, l, (L.floor || 'lines') === k)).join('')}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px">${chip('data-rbnight', '0', '☀️ Day', !L.night)}${chip('data-rbnight', '1', '🌙 Night', L.night)}</div>
    <b class="small">Add</b>${Object.entries(ITEMS).map(([k, D]) => chip('data-rbadd', k, D.label)).join('')}`;
}
function selBar() {
  const it = (L.items || []).find((x) => x.id === sel); const D = it && ITEMS[it.k];
  $r('#rbSel').innerHTML = !it ? '<span class="small muted">Click a thing in the picture to change it. Drag to move it.</span>' : `<b>${D.label}</b>
    <button data-rbop="flip">↔ Turn</button>${D.noScale ? '' : '<button data-rbop="smaller">➖ Smaller</button><button data-rbop="bigger">➕ Bigger</button>'}
    <select data-rbop="color">${['', ...Object.keys(COLS), ...(it.k === 'window' ? ['none'] : [])].map((c) => `<option value="${c}"${(it.c || '') === c ? ' selected' : ''}>${c ? (c === 'none' ? 'no curtains' : c) : 'colour: normal'}</option>`).join('')}</select>
    <button data-rbop="copy">📋 Copy</button><button data-rbop="front">⬆ In front</button><button data-rbop="del" style="color:#ff8080">🗑 Remove</button>`;
}
function paint() { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const c = $r('#rbCv'); drawRoom(L, c); const g = c.getContext('2d'); const it = L.items.find((x) => x.id === sel); if (it) { const [x0, y0, x1, y1] = boxOf(it); g.save(); g.setLineDash([14, 10]); g.strokeStyle = '#ffd54a'; g.lineWidth = 4; g.strokeRect(x0 - 8, y0 - 8, x1 - x0 + 16, y1 - y0 + 16); g.restore(); }
  /* seat markers (not saved in the picture) */ g.save(); for (const s of seatsOf(L)) { const x = s.x * W; g.fillStyle = s.type === 'door' ? 'rgba(120,200,255,.9)' : 'rgba(255,213,74,.95)'; g.beginPath(); g.arc(x, FLOOR + 22, 12, 0, Math.PI * 2); g.fill(); g.font = 'bold 26px sans-serif'; g.fillText(s.type === 'door' ? '🚪' : s.type === 'bed' ? '🛏' : s.face > 0 ? '→' : s.face < 0 ? '←' : '•', x + 16, FLOOR + 32); } g.restore(); }); }
const toW = (e) => { const r = $r('#rbCv').getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
// put a new thing where it covers the least of what is already there (rugs only look at rugs)
function freeSpot(it) { const D = ITEMS[it.k]; const same = D.at === 'rug' ? L.items.filter((o) => ITEMS[o.k].at === 'rug') : L.items.filter((o) => ITEMS[o.k].at !== 'rug');
  const ys = D.at === 'wall' ? [it.y, 150, 260, 90] : [it.y]; let best = null;
  for (const y of ys) for (let x = D.w / 2 + 20; x <= W - D.w / 2 - 20; x += 40) { const t = { ...it, x, y }; const [a0, b0, a1, b1] = boxOf(t); let cov = 0;
    for (const o of same) { const [c0, d0, c1, d1] = boxOf(o); cov += Math.max(0, Math.min(a1, c1) - Math.max(a0, c0)) * Math.max(0, Math.min(b1, d1) - Math.max(b0, d0)); }
    const score = cov + Math.abs(x - W / 2) * 2; if (!best || score < best.s) best = { s: score, x, y }; }
  if (best) { it.x = best.x; it.y = best.y; } }
function hit(x, y) { const its = [...L.items].map((it, i) => [it, i]).sort((p, q) => LAYER[ITEMS[q[0].k].at] - LAYER[ITEMS[p[0].k].at] || q[1] - p[1]); for (const [it] of its) { const [x0, y0, x1, y1] = boxOf(it); if (x >= x0 - 10 && x <= x1 + 10 && y >= y0 - 10 && y <= y1 + 10) return it; } return null; }
function bind() {
  M.onclick = (e) => { const t = e.target;
    if (t.closest('#rbClose')) { M.hidden = true; return; }
    const st = t.closest('[data-rbstart]'); if (st) { if (L.items.length && !confirm('Start again from this room? Things you placed will go.')) return; L = fromStart(st.dataset.rbstart); sel = null; side(); selBar(); paint(); return; }
    const tn = t.closest('[data-rbtone]'); if (tn) { L.tone = tn.dataset.rbtone; side(); paint(); return; }
    const fl = t.closest('[data-rbfloor]'); if (fl) { L.floor = fl.dataset.rbfloor; side(); paint(); return; }
    const nt = t.closest('[data-rbnight]'); if (nt) { L.night = nt.dataset.rbnight === '1'; side(); paint(); return; }
    const ad = t.closest('[data-rbadd]'); if (ad) { const k = ad.dataset.rbadd, D = ITEMS[k]; const n = L.items.filter((x) => x.k === k).length; const it = { id: `${k}${Date.now() % 1e7}`, k, x: Math.min(W - D.w / 2, Math.max(D.w / 2, W / 2 + (n % 5 - 2) * 140)), y: D.y ?? 200, s: 1, face: 1 }; freeSpot(it); L.items.push(it); sel = it.id; selBar(); paint(); return; }
    const op = t.closest('[data-rbop]'); if (op && op.tagName !== 'SELECT') { const i = L.items.findIndex((x) => x.id === sel); if (i < 0) return; const it = L.items[i]; const o = op.dataset.rbop;
      if (o === 'flip') it.face = -(it.face || 1); else if (o === 'smaller') it.s = Math.max(0.6, +(((it.s || 1) - 0.1).toFixed(2))); else if (o === 'bigger') it.s = Math.min(1.6, +(((it.s || 1) + 0.1).toFixed(2)));
      else if (o === 'copy') { const c = { ...it, id: `${it.k}${Date.now() % 1e7}`, x: Math.min(W - 60, it.x + 160) }; L.items.push(c); sel = c.id; } else if (o === 'front') { L.items.splice(i, 1); L.items.push(it); } else if (o === 'del') { L.items.splice(i, 1); sel = null; }
      selBar(); paint(); return; }
    if (t.closest('#rbSave')) save(); };
  M.onchange = (e) => { const op = e.target.closest('select[data-rbop="color"]'); if (!op) return; const it = L.items.find((x) => x.id === sel); if (!it) return; if (op.value) it.c = op.value; else delete it.c; paint(); };
  const c = $r('#rbCv');
  c.onpointerdown = (e) => { const [x, y] = toW(e); const it = hit(x, y); sel = it ? it.id : null; selBar(); paint(); if (it) { drag = { it, dx: x - it.x, dy: y - (it.y ?? 0) }; c.setPointerCapture(e.pointerId); c.style.cursor = 'grabbing'; } };
  c.onpointermove = (e) => { if (!drag) return; const [x, y] = toW(e); const D = ITEMS[drag.it.k]; const s = D.noScale ? 1 : drag.it.s || 1; drag.it.x = Math.round(Math.min(W - 20, Math.max(20, x - drag.dx))); if (D.at === 'wall') drag.it.y = Math.round(Math.min(FLOOR - D.h * s - 10, Math.max(10, y - drag.dy))); paint(); };
  c.onpointerup = () => { drag = null; c.style.cursor = 'grab'; };
  window.addEventListener('keydown', (e) => { if (M.hidden || !sel || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '')) return; if (e.key === 'Delete' || e.key === 'Backspace') { L.items = L.items.filter((x) => x.id !== sel); sel = null; selBar(); paint(); e.preventDefault(); } });
}
async function save() {
  const name = ($r('#rbName').value || '').trim() || 'My chalk room'; const out = drawRoom(L, Object.assign(document.createElement('canvas'), { width: W, height: H })); /* a clean picture: no selection box, no seat dots */
  const btn = $r('#rbSave'); btn.disabled = true; btn.textContent = 'Saving…';
  try { const b = await window.api.call('bg:saveDrawn', { id: editId, name, data: out.toDataURL('image/jpeg', 0.9), night: !!L.night, seats: seatsOf(L), builder: { v: 1, ...L } }); M.hidden = true; onSave && (await onSave(b)); }
  catch (e) { alert('Could not save: ' + (e.message || e)); } finally { btn.disabled = false; btn.textContent = '💾 Save as background'; }
}
// open({ edit: background with .builder (optional), onSave(b) })
export function openRoomBuilder(o = {}) {
  ui(); if (!M._bound) { bind(); M._bound = true; }
  editId = o.edit?.builder ? o.edit.id : null; L = editId ? JSON.parse(JSON.stringify(o.edit.builder)) : fromStart('living'); delete L.v; L.items ||= []; sel = null; onSave = o.onSave || null;
  $r('#rbName').value = editId ? o.edit.name || '' : ''; $r('#rbSave').textContent = '💾 Save as background'; M.hidden = false; side(); selBar(); paint();
}
window.AVRoomBuilder = { open: openRoomBuilder, drawRoom, seatsOf, ITEMS };
