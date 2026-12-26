// Cartoon vehicles for the 2D Cartoon Stage, built from code (no model files, no licences):
// car, taxi, police jeep, ambulance, auto rickshaw, van. Units are metres; the vehicle drives towards +x and
// shows its side to the camera (+z). Window openings are real holes, so the people sitting inside are visible.
import * as THREE from 'three';

import { makeAnimal } from './creatures.js';
export const VEHICLE_TYPES = ['car', 'taxi', 'police_jeep', 'ambulance', 'auto', 'van', 'suv', 'sports', 'ev', 'bus', 'truck', 'erickshaw', 'bike', 'scooter', 'cycle', 'horse', 'boat', 'train', 'helicopter', 'plane'];
const OPEN = new Set(['bike', 'scooter', 'cycle', 'horse', 'boat']);

// v1.63 points may carry a corner radius as a third number: [x, y, r] — smooth, modern body lines
function trace(path, pts) { const n = pts.length;
  for (let i = 0; i < n; i++) { const [x, y, r = 0] = pts[i]; const P = pts[(i - 1 + n) % n], N = pts[(i + 1) % n];
    if (!r) { i ? path.lineTo(x, y) : path.moveTo(x, y); continue; }
    const d1 = Math.hypot(P[0] - x, P[1] - y) || 1, d2 = Math.hypot(N[0] - x, N[1] - y) || 1; const a = Math.min(r, d1 / 2), b = Math.min(r, d2 / 2);
    const ax = x + ((P[0] - x) / d1) * a, ay = y + ((P[1] - y) / d1) * a, bx = x + ((N[0] - x) / d2) * b, by = y + ((N[1] - y) / d2) * b;
    i ? path.lineTo(ax, ay) : path.moveTo(ax, ay); path.quadraticCurveTo(x, y, bx, by); }
  path.closePath(); return path; }
function shapeOf(pts, holes = []) { const s = trace(new THREE.Shape(), pts); for (const h of holes) s.holes.push(trace(new THREE.Path(), h)); return s; }
const texCache = {}; function canvasTex(key, w, h, draw) { if (texCache[key]) return texCache[key]; const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; texCache[key] = t; return t; }
// v1.65 paint shading: a soft shine band up high, darker lower body (texture mapped in vehicle metres)
function shadeTex() { return canvasTex('shade', 4, 256, (x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0.0)'); gr.addColorStop(0.08, 'rgba(255,255,255,0.45)'); gr.addColorStop(0.16, 'rgba(255,255,255,0.1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.14)'); gr.addColorStop(0.53, 'rgba(255,255,255,0.0)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.0)'); gr.addColorStop(0.75, 'rgba(0,0,0,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0.3)'); x.fillStyle = gr; x.fillRect(0, 0, w, h); }); }
function blobTex() { return canvasTex('blob', 128, 32, (x, w, h) => { const gr = x.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,0.42)'); gr.addColorStop(0.7, 'rgba(0,0,0,0.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.save(); x.scale(1, h / w); x.beginPath(); x.arc(w / 2, w / 2, w / 2, 0, Math.PI * 2); x.fill(); x.restore(); }); }
function glowTex(col) { return canvasTex('glow' + col, 64, 64, (x, w, h) => { const gr = x.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, h); }); }
function beamTex() { return canvasTex('beam', 256, 64, (x, w, h) => { const gr = x.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(255,244,190,0.55)'); gr.addColorStop(1, 'rgba(255,244,190,0)'); x.fillStyle = gr; x.beginPath(); x.moveTo(0, h * 0.42); x.lineTo(w, 0); x.lineTo(w, h); x.lineTo(0, h * 0.58); x.fill(); }); }
function mapped(geo, x0, y0, w, h) { const uv = geo.attributes.uv, pos = geo.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) - x0) / w, (pos.getY(i) - y0) / h); uv.needsUpdate = true; return geo; }
let glassT = null; function glassTex() { if (glassT) return glassT; const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = 'rgba(150,200,235,0.16)'; x.fillRect(0, 0, 256, 256); x.fillStyle = 'rgba(255,255,255,0.28)'; x.beginPath(); x.moveTo(60, 0); x.lineTo(110, 0); x.lineTo(40, 256); x.lineTo(-10, 256); x.fill(); x.fillStyle = 'rgba(255,255,255,0.14)'; x.beginPath(); x.moveTo(130, 0); x.lineTo(150, 0); x.lineTo(80, 256); x.lineTo(60, 256); x.fill();
  glassT = new THREE.CanvasTexture(c); glassT.colorSpace = THREE.SRGBColorSpace; glassT.wrapS = glassT.wrapT = THREE.RepeatWrapping; glassT.repeat.set(0.8, 0.8); return glassT; }
function grow(pts, d) { const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length, cy = pts.reduce((a, q) => a + q[1], 0) / pts.length;
  return pts.map(([x, y, r = 0]) => { const l = Math.hypot(x - cx, y - cy) || 1; return [x + ((x - cx) / l) * d, y + ((y - cy) / l) * d, r ? r + d : 0]; }); }
function arch(cx, r, y0, n = 9) { const out = []; for (let i = 0; i <= n; i++) { const a = (Math.PI * i) / n; /* right → left */ out.push([cx + Math.cos(a) * r, y0 + Math.sin(a) * r]); } return out; }
function textTex(text, bg, fg, w = 512, h = 128) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); } x.fillStyle = fg; x.font = `900 ${Math.round(h * 0.62)}px "Arial Black", Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function crossTex() { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#d61f26'; x.fillRect(46, 14, 36, 100); x.fillRect(14, 46, 100, 36); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// side profiles: [lower body points, cabin outline, window holes, door rect [x0,x1,y0,y1], seats [[x,y]], wheels [x], wheel radius, length]
const SPEC = { /* v1.63 modern shapes: low bonnet, raked windscreen, sloping roof, rounded corners, big wheels */
  car: () => { const r = 0.37, y0 = 0.3;
    const body = [[-2.2, 0.42, 0.1], [-2.22, 0.86, 0.18], [-2.0, 1.02, 0.2], [1.1, 1.02, 0.15], [2.05, 0.86, 0.2], [2.22, 0.62, 0.12], [2.18, 0.42, 0.08], [1.9, y0], ...arch(1.4, 0.47, y0), [-0.93, y0], ...arch(-1.4, 0.47, y0), [-1.92, y0]];
    const cab = [[-1.95, 1.0], [-1.7, 1.3, 0.25], [-1.0, 1.52, 0.35], [0.3, 1.52, 0.3], [1.25, 1.0]];
    const holes = [[[-1.62, 1.07, 0.06], [-1.38, 1.33, 0.15], [-0.85, 1.45, 0.08], [-0.14, 1.45, 0.04], [-0.14, 1.07, 0.04]], [[-0.02, 1.07, 0.04], [-0.02, 1.45, 0.04], [0.32, 1.45, 0.1], [1.02, 1.07, 0.05]]];
    return { y0, ar: 0.47, body, cab, holes, door: [-0.05, 1.02, 0.36, 1.02], doorRear: [-1.05, -0.05, 0.36, 1.02], seats: [[0.35, 0.5], [-0.7, 0.5]], wheels: [1.4, -1.4], r, len: 4.44, depth: 1.8, top: 1.52, hl: [1.92, 0.83, -0.3], tl: [-2.05, 0.9] }; },
  jeep: () => { const r = 0.4, y0 = 0.36;
    const body = [[-2.1, 0.5, 0.1], [-2.12, 1.1, 0.12], [1.0, 1.14, 0.1], [2.0, 1.02, 0.2], [2.15, 0.7, 0.12], [2.1, 0.5, 0.08], [1.92, y0], ...arch(1.38, 0.5, y0), [-0.88, y0], ...arch(-1.38, 0.5, y0), [-1.88, y0]];
    const cab = [[-2.1, 1.1], [-2.05, 1.78, 0.2], [-1.8, 1.95, 0.2], [0.55, 1.95, 0.25], [1.15, 1.12]];
    const holes = [[[-1.9, 1.2, 0.05], [-1.86, 1.72, 0.1], [-1.7, 1.84, 0.06], [-1.0, 1.84, 0.04], [-1.0, 1.2, 0.04]], [[-0.9, 1.2, 0.04], [-0.9, 1.84, 0.04], [-0.05, 1.84, 0.04], [-0.05, 1.2, 0.04]], [[0.05, 1.2, 0.04], [0.05, 1.84, 0.04], [0.55, 1.84, 0.08], [1.0, 1.2, 0.04]]];
    return { y0, ar: 0.5, body, cab, holes, door: [0.0, 1.05, 0.45, 1.14], doorRear: [-0.9, 0.0, 0.45, 1.14], seats: [[0.4, 0.6], [-0.45, 0.6], [-1.4, 0.6]], wheels: [1.38, -1.38], r, len: 4.3, depth: 1.85, top: 1.95, hl: [1.95, 0.98, -0.15], tl: [-2.0, 1.0], rails: true }; },
  van: () => { const r = 0.37, y0 = 0.34;
    const body = [[-2.4, 0.48, 0.08], [-2.42, 1.15, 0.1], [1.3, 1.15, 0.1], [2.3, 1.0, 0.25], [2.42, 0.66, 0.12], [2.38, 0.48, 0.08], [2.2, y0], ...arch(1.62, 0.47, y0), [-1.15, y0], ...arch(-1.62, 0.47, y0), [-2.2, y0]];
    const cab = [[-2.42, 1.15], [-2.4, 2.18, 0.22], [-2.1, 2.34, 0.2], [0.75, 2.34, 0.3], [1.55, 1.3, 0.2], [1.55, 1.15]];
    const holes = [[[-2.15, 1.35, 0.06], [-2.15, 2.0, 0.12], [-1.95, 2.1, 0.06], [-1.35, 2.1, 0.06], [-1.35, 1.35, 0.06]], [[-1.2, 1.35, 0.06], [-1.2, 2.1, 0.06], [-0.05, 2.1, 0.06], [-0.05, 1.35, 0.06]], [[0.15, 1.25, 0.05], [0.15, 2.12, 0.05], [0.72, 2.12, 0.12], [1.38, 1.32, 0.05], [1.38, 1.25]]];
    return { y0, ar: 0.47, body, cab, holes, door: [0.1, 1.45, 0.42, 1.15], doorRear: [-0.9, 0.05, 0.42, 1.15], seats: [[0.62, 0.6], [-0.45, 0.6]], wheels: [1.62, -1.62], r, len: 4.84, depth: 1.95, top: 2.34, hl: [2.15, 0.93, -0.35], tl: [-2.32, 1.0] }; },
  auto: () => { const r = 0.26, y0 = 0.24;
    const body = [[-1.3, 0.42, 0.06], [-1.3, 0.92, 0.06], [0.55, 0.92], [1.1, 1.05, 0.1], [1.3, 0.8, 0.12], [1.25, 0.4, 0.06], [1.22, y0], ...arch(0.88, 0.3, y0), [-0.6, y0], ...arch(-0.95, 0.32, y0), [-1.25, y0]];
    const cab = [[-1.35, 0.92], [-1.35, 1.75, 0.15], [-0.9, 1.92, 0.2], [0.6, 1.92, 0.2], [1.1, 1.3, 0.12], [1.1, 1.05], [0.55, 0.92]];
    const holes = [[[-1.2, 1.0, 0.05], [-1.2, 1.72, 0.12], [-0.85, 1.82, 0.12], [0.5, 1.82, 0.12], [0.95, 1.28, 0.08], [0.95, 1.08], [0.5, 1.0]]];
    return { y0, ar: 0.31, body, cab, holes, door: null, doorRear: null, seats: [[0.55, 0.52], [-0.55, 0.5]], wheels: [0.9, -0.95], r, len: 2.65, depth: 1.35, top: 1.92, hl: [1.16, 0.95, -0.9], tl: [-1.27, 0.78], rick: true }; },
  // v1.65 new modern vehicles
  suv: () => { const r = 0.42, y0 = 0.36;
    const body = [[-2.2, 0.5, 0.1], [-2.22, 1.12, 0.14], [1.1, 1.16, 0.1], [2.1, 1.0, 0.25], [2.25, 0.72, 0.12], [2.2, 0.5, 0.08], [1.98, y0], ...arch(1.42, 0.53, y0), [-0.89, y0], ...arch(-1.42, 0.53, y0), [-1.95, y0]];
    const cab = [[-2.2, 1.12], [-2.1, 1.7, 0.25], [-1.7, 1.9, 0.3], [0.4, 1.92, 0.35], [1.3, 1.14]];
    const holes = [[[-1.95, 1.22, 0.05], [-1.85, 1.66, 0.12], [-1.6, 1.8, 0.06], [-1.0, 1.8, 0.04], [-1.0, 1.22, 0.04]], [[-0.9, 1.22, 0.04], [-0.9, 1.8, 0.04], [-0.05, 1.8, 0.04], [-0.05, 1.22, 0.04]], [[0.05, 1.22, 0.04], [0.05, 1.8, 0.04], [0.42, 1.8, 0.1], [1.12, 1.22, 0.05]]];
    return { y0, ar: 0.55, body, cab, holes, door: [0.0, 1.1, 0.45, 1.16], doorRear: [-0.9, 0.0, 0.45, 1.16], seats: [[0.4, 0.62], [-0.45, 0.62], [-1.4, 0.62]], wheels: [1.42, -1.42], r, len: 4.5, depth: 1.9, top: 1.92, hl: [2.05, 0.98, -0.2], tl: [-2.12, 1.02], rails: true }; },
  sports: () => { const r = 0.36, y0 = 0.26;
    const body = [[-2.25, 0.4, 0.1], [-2.28, 0.78, 0.12], [-1.9, 0.88, 0.2], [1.0, 0.86, 0.15], [2.1, 0.66, 0.25], [2.3, 0.48, 0.12], [2.25, 0.34, 0.06], [1.95, y0], ...arch(1.45, 0.46, y0), [-1.04, y0], ...arch(-1.5, 0.46, y0), [-2.0, y0]];
    const cab = [[-2.1, 0.86], [-1.2, 1.22, 0.4], [-0.3, 1.32, 0.3], [0.2, 1.28, 0.2], [1.25, 0.86]];
    const holes = [[[-1.5, 0.93, 0.04], [-1.0, 1.14, 0.1], [-0.55, 1.2, 0.04], [-0.55, 0.93, 0.03]], [[-0.42, 0.93, 0.03], [-0.42, 1.22, 0.04], [0.12, 1.22, 0.12], [1.05, 0.92, 0.04]]];
    return { y0, ar: 0.46, body, cab, holes, door: [-0.5, 0.95, 0.3, 0.86], doorRear: null, seats: [[0.15, 0.38], [-0.6, 0.4]], wheels: [1.45, -1.5], r, len: 4.58, depth: 1.85, top: 1.32, hl: [2.12, 0.64, -0.45], tl: [-2.2, 0.76], wing: true }; },
  ev: () => { const v = SPEC.car(); v.ev = true; v.cab = [[-2.05, 1.0], [-1.3, 1.42, 0.4], [-0.6, 1.52, 0.35], [0.3, 1.52, 0.3], [1.25, 1.0]]; v.holes[0] = [[-1.5, 1.07, 0.06], [-1.0, 1.38, 0.15], [-0.6, 1.45, 0.08], [-0.14, 1.45, 0.04], [-0.14, 1.07, 0.04]]; v.hl = [2.0, 0.8, -0.35]; return v; },
  bus: () => { const r = 0.5, y0 = 0.4;
    const body = [[-3.6, 0.55, 0.1], [-3.6, 1.4, 0.05], [3.55, 1.4, 0.05], [3.62, 0.55, 0.12], [3.4, y0], ...arch(2.45, 0.62, y0), [-1.83, y0], ...arch(-2.45, 0.62, y0), [-3.4, y0]];
    const cab = [[-3.6, 1.4], [-3.6, 3.0, 0.2], [-3.4, 3.2, 0.2], [3.3, 3.2, 0.3], [3.6, 2.9, 0.2], [3.62, 1.4]];
    const holes = []; for (let i = 0; i < 4; i++) { const x0 = -3.35 + i * 1.32; holes.push([[x0, 1.65, 0.06], [x0, 2.85, 0.06], [x0 + 1.15, 2.85, 0.06], [x0 + 1.15, 1.65, 0.06]]); }
    holes.push([[2.0, 1.55, 0.05], [2.0, 2.95, 0.08], [3.25, 2.95, 0.15], [3.45, 2.6, 0.08], [3.45, 1.55, 0.05]]);
    const lo = (q) => [q[0], q[1] > 1.41 ? 1.4 + (q[1] - 1.4) * 0.74 : q[1], q[2] || 0]; /* a little lower, so it fits the frame next to people */
    return { y0, ar: 0.66, body, cab: cab.map(lo), holes: holes.map((h) => h.map(lo)), door: [1.15, 1.9, 0.5, 1.4], doorRear: null, seats: [[2.7, 1.2], [1.0, 1.25], [-0.3, 1.25], [-1.6, 1.25], [-2.9, 1.25]], wheels: [2.45, -2.45], r, len: 7.22, depth: 2.5, top: 2.75, hl: [3.56, 0.95, -1.45], tl: [-3.56, 1.05], bus: true, stripeY: 1.12 }; },
  truck: () => { const r = 0.45, y0 = 0.4;
    const body = [[-2.8, 0.55, 0.05], [-2.8, 1.15, 0.05], [2.55, 1.15, 0.1], [2.65, 0.6, 0.08], [2.4, y0], ...arch(1.75, 0.56, y0), [-1.24, y0], ...arch(-1.8, 0.56, y0), [-2.7, y0]];
    const cab = [[0.9, 1.15], [0.9, 2.3, 0.15], [1.1, 2.4, 0.1], [1.9, 2.4, 0.2], [2.55, 1.4, 0.15], [2.55, 1.15]];
    const holes = [[[1.05, 1.3, 0.05], [1.05, 2.25, 0.05], [1.85, 2.25, 0.12], [2.38, 1.4, 0.05]]];
    return { y0, ar: 0.6, body, cab, holes, door: [1.0, 2.45, 0.45, 1.15], doorRear: null, seats: [[1.6, 0.92], [1.25, 0.94]], wheels: [1.75, -1.8], r, len: 5.45, depth: 2.0, top: 2.5, hl: [2.6, 0.9, -1.3], tl: [-2.75, 0.95], cargo: [-2.8, 1.17, 1.15, 2.5] }; },
  erickshaw: () => { const r = 0.3, y0 = 0.28;
    const body = [[-1.4, 0.45, 0.06], [-1.4, 0.95, 0.06], [0.7, 0.95], [1.25, 1.0, 0.12], [1.4, 0.75, 0.12], [1.35, 0.42, 0.06], [1.34, y0], ...arch(1.0, 0.34, y0), [-0.66, y0], ...arch(-1.0, 0.34, y0), [-1.34, y0]];
    const cab = [[-1.45, 0.95], [-1.45, 2.0, 0.1], [-1.3, 2.1, 0.1], [0.95, 2.1, 0.15], [1.25, 1.35, 0.1], [1.25, 1.0], [0.7, 0.95]];
    const holes = [[[-1.3, 1.05, 0.05], [-1.3, 1.95, 0.08], [0.85, 1.95, 0.1], [1.1, 1.35, 0.06], [1.1, 1.05], [0.7, 1.05]]];
    return { y0, ar: 0.36, body, cab, holes, door: null, doorRear: null, seats: [[0.65, 0.55], [-0.5, 0.55]], wheels: [1.0, -1.0], r, len: 2.85, depth: 1.3, top: 2.1, hl: [1.33, 0.85, -1.2], tl: [-1.38, 0.8], rick: true }; },
};
SPEC.taxi = SPEC.car; SPEC.police_jeep = SPEC.jeep; SPEC.ambulance = () => { const v = SPEC.van(); v.holes.shift(); return v; }; /* the ambulance keeps a plain back for its red cross */

const LOOK = {
  car: { body: null, cab: null, trim: '#1c1c22' },
  taxi: { body: '#f2c418', cab: '#f2c418', trim: '#1c1c22', sign: ['TAXI', '#1c1c22', '#f2c418'] },
  police_jeep: { body: '#f4f4f2', cab: '#f4f4f2', trim: '#1d3f8f', stripe: '#1d3f8f', text: ['POLICE', null, '#1d3f8f'], lights: ['#ff2a2a', '#2a6bff'] },
  ambulance: { body: '#f7f7f5', cab: '#f7f7f5', trim: '#d61f26', stripe: '#d61f26', text: ['AMBULANCE', null, '#d61f26'], cross: true, lights: ['#ff2a2a', '#ff2a2a'] },
  auto: { body: '#2f8f3a', cab: '#1d1d1f', trim: '#f2c418', stripe: '#f2c418' },
  van: { body: null, cab: null, trim: '#1c1c22' },
  suv: { body: null, cab: null, trim: '#1c1c22' }, sports: { body: null, cab: null, trim: '#1c1c22' }, ev: { body: null, cab: null, trim: '#1c1c22', ev: true },
  bus: { body: null, cab: null, trim: '#1c1c22', stripe: '#f2f2ee' }, truck: { body: null, cab: null, trim: '#1c1c22' }, erickshaw: { body: '#1f9e8f', cab: '#22252b', trim: '#f2c418', stripe: '#f2f2ee' },
};

// two-wheelers and the riding horse: riders sit on top, fully visible
function makeOpen(type, color, grad) {
  const g = new THREE.Group(); const toon = (c) => new THREE.MeshToonMaterial({ color: new THREE.Color(c), gradientMap: grad });
  const tube = (mat, r, x0, y0, x1, y1, z = 0) => { const len = Math.hypot(x1 - x0, y1 - y0); const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); m.rotation.z = Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2; g.add(m); return m; };
  const wheels = []; const wheel = (x, r, spokes) => { const w = new THREE.Group(); w.position.set(x, r, 0.0);
    const tyre = new THREE.Mesh(new THREE.TorusGeometry(r * 0.9, r * 0.12, 8, 28), toon('#18181b')); w.add(tyre);
    if (spokes === 'alloy') { const NO_ = (m) => { m.material.userData.outlineParameters = { visible: false }; return m; }; // v1.63 alloy wheel with a disc brake
      tyre.geometry.dispose(); tyre.geometry = new THREE.TorusGeometry(r * 0.86, r * 0.16, 10, 32);
      const rim = NO_(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r * 0.7, 0.1, 24), toon('#2a2c32'))); rim.rotation.x = Math.PI / 2; w.add(rim);
      const disc = NO_(new THREE.Mesh(new THREE.TorusGeometry(r * 0.38, r * 0.06, 6, 24), toon('#a9adb5'))); disc.position.z = 0.06; w.add(disc);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const sk = NO_(new THREE.Mesh(new THREE.BoxGeometry(r * 0.62, r * 0.12, 0.12), toon(spokeCol))); sk.position.set(Math.cos(a) * r * 0.34, Math.sin(a) * r * 0.34, 0.01); sk.rotation.z = a; w.add(sk); }
      const cap = NO_(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.12, r * 0.12, 0.13, 12), toon('#c9ccd3'))); cap.rotation.x = Math.PI / 2; w.add(cap); }
    else if (spokes) for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(r * 1.75, 0.012, 0.012), toon('#b9bcc4')); s.rotation.z = (i * Math.PI) / 6; s.userData.outlineParameters = { visible: false }; w.add(s); }
    else { const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, 0.1, 16), toon('#9aa0aa')); hub.rotation.x = Math.PI / 2; w.add(hub); const sp = new THREE.Mesh(new THREE.BoxGeometry(r * 1.1, 0.05, 0.12), toon('#5a5d66')); sp.userData.outlineParameters = { visible: false }; w.add(sp); }
    g.add(w); wheels.push(w); return w; };
  const c = color || ({ bike: '#d0312d', scooter: '#1e88e5', cycle: '#2f6fb5' })[type] || '#c0392b'; let spokeCol = '#c9ccd3';
  const NO = (m) => { (m.material.userData ||= {}).outlineParameters = { visible: false }; return m; }; const glow = (col) => new THREE.MeshBasicMaterial({ color: new THREE.Color(col), toneMapped: false });
  const slab = (pts, depth, mat, z = 0) => { const geo = new THREE.ExtrudeGeometry(shapeOf(pts), { depth, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 6 }); geo.translate(0, 0, z - depth / 2); const m = new THREE.Mesh(geo, mat); g.add(m); return m; };
  const plate = (pts, mat, z) => { const m = NO(new THREE.Mesh(new THREE.ShapeGeometry(shapeOf(pts), 6), mat)); m.position.z = z; g.add(m); return m; };
  const box = (w, h, d, mat, x, y, z = 0, rz = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.z = rz; g.add(m); return m; }; const body = toon(c), dark = toon('#2a2a2e'), steel = toon('#b9bcc4'), seatM = toon('#1c1c1f');
  let seats, len, top, r = 0.3, horse = null;
  if (type === 'cycle') { r = 0.34; for (const w of [wheel(-0.52, r, true), wheel(0.52, r, true)]) { w.children[0].geometry.dispose(); w.children[0].geometry = new THREE.TorusGeometry(r * 0.9, r * 0.1, 8, 28); const rim = NO(new THREE.Mesh(new THREE.TorusGeometry(r * 0.78, 0.012, 6, 28), toon(c))); w.add(rim); } // v1.63 modern bicycle: chunky tyres, coloured rims, LED lamp
    const lamp = NO(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.05), glow('#eaf7ff'))); lamp.position.set(0.47, 1.0, 0.05); g.add(lamp); const rl = NO(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.04), glow('#ff2b3a'))); rl.position.set(-0.66, 0.82, 0); g.add(rl);
    tube(body, 0.03, -0.52, r, -0.08, r); tube(body, 0.03, -0.08, r, -0.18, 0.88); tube(body, 0.026, -0.52, r, -0.18, 0.84); tube(body, 0.03, -0.18, 0.84, 0.42, 0.9); tube(body, 0.034, -0.08, r, 0.42, 0.9); tube(dark, 0.026, 0.42, 0.95, 0.52, r);
    tube(steel, 0.015, 0.42, 0.9, 0.38, 1.08); tube(dark, 0.02, 0.3, 1.08, 0.5, 1.1, 0); const sd = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.12), seatM); sd.position.set(-0.2, 0.92, 0); g.add(sd);
    const crank = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.015, 6, 16), steel); crank.position.set(-0.08, r, 0.05); g.add(crank); const rack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.14), steel); rack.position.set(-0.5, 0.8, 0); g.add(rack);
    seats = [[-0.2, 0.92], [-0.52, 0.84]]; len = 1.75; top = 1.1; }
  else if (type === 'scooter') { r = 0.27; spokeCol = '#d7d9de'; wheel(-0.62, r, 'alloy'); wheel(0.62, r, 'alloy'); // v1.63 modern electric scooter: smooth two-tone body, LED lamps, digital dash
    slab([[-1.0, 0.44, 0.08], [-1.02, 0.66, 0.12], [-0.86, 0.8, 0.1], [-0.2, 0.8, 0.08], [-0.08, 0.5, 0.06], [0.36, 0.5, 0.05], [0.5, 1.02, 0.08], [0.7, 1.1, 0.06], [0.8, 0.62, 0.12], [0.86, 0.44, 0.08], [0.62, 0.36, 0.05], [-0.3, 0.36, 0.05]], 0.42, body);
    const two = toon('#2b2e35'); plate([[-0.9, 0.5, 0.05], [-0.92, 0.66, 0.06], [-0.32, 0.7, 0.05], [-0.26, 0.5, 0.04]], two, 0.235); plate([[0.42, 0.52, 0.03], [0.53, 0.98, 0.05], [0.6, 0.98, 0.03], [0.5, 0.52, 0.02]], two, 0.235);
    box(0.44, 0.04, 0.4, two, 0.14, 0.52); const sd = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.6, 4, 10), seatM); sd.rotation.z = Math.PI / 2 - 0.04; sd.position.set(-0.52, 0.86, 0); sd.scale.set(0.8, 1, 1.25); g.add(sd);
    NO(box(0.05, 0.24, 0.01, glow('#eaf7ff'), 0.74, 0.84, 0.245, -0.35)); NO(box(0.025, 0.2, 0.01, glow('#7fd8ff'), 0.69, 0.83, 0.245, -0.35)); NO(box(0.1, 0.04, 0.01, glow('#ff2b3a'), -0.95, 0.7, 0.245, 0.3)); // LED front strip, DRL, tail
    tube(dark, 0.03, 0.62, 1.06, 0.58, 1.22); tube(dark, 0.024, 0.45, 1.24, 0.7, 1.24); box(0.1, 0.06, 0.16, toon('#16181d'), 0.62, 1.27); NO(box(0.005, 0.04, 0.11, glow('#4fc3ff'), 0.57, 1.27)); // handlebar + screen
    const hl = NO(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.2), glow('#eaf7ff'))); hl.position.set(0.72, 1.15, 0); g.add(hl); for (const z of [0.2, -0.2]) tube(dark, 0.01, 0.55, 1.24, 0.5, 1.36, z);
    seats = [[-0.35, 0.9], [-0.72, 0.92]]; len = 1.9; top = 1.3; }
  else if (type === 'bike') { r = 0.32; spokeCol = '#1f2126'; wheel(-0.68, r, 'alloy'); wheel(0.68, r, 'alloy'); // v1.63 modern street bike: sharp tank, rising tail, gold forks, LED lights
    for (const w of wheels) w.children.filter((m) => m.geometry?.type === 'BoxGeometry').forEach((m) => m.material.color.set(c));
    slab([[-0.1, 0.78, 0.05], [0.0, 0.98, 0.08], [0.38, 1.02, 0.1], [0.52, 0.9, 0.06], [0.36, 0.72, 0.04]], 0.32, body); // tank
    plate([[0.08, 0.74], [0.36, 0.74, 0.02], [0.5, 0.88, 0.02], [0.32, 0.6, 0.02]], toon('#22252b'), 0.18); // tank shroud
    slab([[-0.98, 1.0, 0.04], [-0.55, 0.9, 0.04], [-0.12, 0.84, 0.03], [-0.12, 0.76], [-0.6, 0.78], [-0.98, 0.93, 0.03]], 0.2, body); // rising tail
    slab([[-0.62, 0.9], [-0.1, 0.85], [-0.08, 0.92, 0.03], [-0.6, 0.98, 0.04]], 0.24, seatM); // seat
    const eng = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.3), toon('#3a3d44')); eng.position.set(0.02, 0.52, 0); g.add(eng); for (let k = 0; k < 4; k++) NO(box(0.36, 0.012, 0.31, toon('#9aa0aa'), 0.02, 0.44 + k * 0.05));
    slab([[-0.22, 0.38], [0.3, 0.38, 0.03], [0.36, 0.5], [-0.15, 0.5]], 0.26, toon('#1f2126')); // belly pan
    tube(toon('#a9adb5'), 0.04, -0.15, 0.38, -0.38, 0.33, 0.12); // short exhaust
    tube(toon('#a9adb5'), 0.03, -0.68, r, -0.05, 0.5, 0.14); tube(toon('#d4a63a'), 0.02, -0.3, 0.55, -0.12, 0.8); // swing arm + mono shock
    for (const z of [0.1, -0.1]) tube(toon('#d4a63a'), 0.03, 0.68, r, 0.48, 0.98, z); // gold forks
    box(0.3, 0.04, 0.16, body, 0.66, r + 0.33, 0, -0.35); // front mudguard
    tube(dark, 0.022, 0.38, 1.08, 0.58, 1.1); box(0.14, 0.12, 0.2, toon('#16181d'), 0.56, 0.98); NO(box(0.01, 0.07, 0.17, glow('#eaf7ff'), 0.635, 0.98)); NO(box(0.01, 0.02, 0.17, glow('#7fd8ff'), 0.635, 0.915)); // LED headlight
    NO(box(0.08, 0.03, 0.01, glow('#ff2b3a'), -0.93, 0.96, 0.125, -0.2));
    seats = [[-0.2, 0.92], [-0.58, 0.95]]; len = 2.1; top = 1.12; }
  else if (type === 'boat') { const hull = new THREE.Shape([[-1.6, 0.55], [-1.3, 0.05], [1.2, 0.05], [1.75, 0.6], [1.5, 0.62], [-1.4, 0.6]].map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(hull, { depth: 0.9, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 }); geo.translate(0, 0, -0.45); g.add(new THREE.Mesh(geo, toon(color || '#8b5a32')));
    const band = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.08, 0.95), toon('#f2c418')); band.position.set(0.05, 0.5, 0); band.userData.outlineParameters = { visible: false }; g.add(band);
    seats = [[0.35, 0.42], [-0.55, 0.42]]; len = 3.3; top = 0.62; r = 0.3; }
  else { horse = makeAnimal('horse', 7, { grad, color: color || '#f3f1ec' }); g.add(horse.group);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.74), toon('#c0283a')); cloth.position.set(-0.05, horse.back - 0.12, 0); g.add(cloth);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 0.76), toon('#e8b923')); trim.position.set(-0.05, horse.back - 0.36, 0); trim.userData.outlineParameters = { visible: false }; g.add(trim);
    seats = [[-0.05, horse.back + 0.05]]; len = horse.len; top = horse.height; }
  return { type, group: g, wheels, lights: [], door: null, len, top, seats, wheelR: r, doorX: seats[0][0], open: true,
    set(t, { spin = 0, moving = 0 } = {}) { for (const w of wheels) w.rotation.z = -spin / r; if (horse) horse.set(t, { phase: spin * 2.6, moving, run: 0 }); if (type === 'boat') g.rotation.z = Math.sin(t * 1.4) * 0.025; } , sitPose: type === 'boat', floatY: type === 'boat' ? -0.22 : 0 };
}

// passenger train: engine + 3 coaches, windows with people visible, seats inside; drives in, stops, leaves
function makeTrain(color, grad) {
  const g = new THREE.Group(); const toon = (c) => new THREE.MeshToonMaterial({ color: new THREE.Color(c), gradientMap: grad });
  const body = color || '#1d5fa8', roof = '#c9ccd4'; const D = 2.8; const wheels = []; const seats = []; const doors = [];
  const ext = (shape, depth, mat, x = 0) => { const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 }); geo.translate(x, 0, -depth / 2); const m = new THREE.Mesh(geo, mat); g.add(m); return m; };
  const P = (pts) => pts.map(([x, y]) => new THREE.Vector2(x, y));
  const coach = (x0, len) => { const s = new THREE.Shape(P([[x0, 0.9], [x0 + len, 0.9], [x0 + len, 3.6], [x0, 3.6]]));
    for (let i = 0; i < 4; i++) { const wx = x0 + 1.1 + i * ((len - 2.2) / 4); s.holes.push(new THREE.Path(P([[wx, 2.0], [wx + 1.1, 2.0], [wx + 1.1, 2.9], [wx, 2.9]]))); seats.push([wx + 0.55, 1.55]); }
    ext(s, D, toon(body)); const r = new THREE.Mesh(new THREE.BoxGeometry(len + 0.1, 0.25, D + 0.1), toon(roof)); r.position.set(x0 + len / 2, 3.7, 0); g.add(r);
    const st = new THREE.Mesh(new THREE.BoxGeometry(len, 0.18, 0.03), toon('#f2c418')); st.position.set(x0 + len / 2, 1.45, D / 2 + 0.06); st.userData.outlineParameters = { visible: false }; g.add(st);
    const fl = new THREE.Mesh(new THREE.BoxGeometry(len * 0.95, 0.1, D * 0.8), toon('#2a2a30')); fl.position.set(x0 + len / 2, 1.2, 0); g.add(fl);
    const dr = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.3, 0.05), toon('#14467e')); dr.position.set(x0 + 0.55, 2.05, D / 2 + 0.06); g.add(dr); doors.push(x0 + 0.55);
    for (const wx of [x0 + 1.2, x0 + 2.2, x0 + len - 2.2, x0 + len - 1.2]) { const w = new THREE.Group(); w.position.set(wx, 0.42, D / 2 - 0.2); const ty = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.2, 16), toon('#2a2a2e')); ty.rotation.x = Math.PI / 2; w.add(ty); const sp = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 0.22), toon('#8a8d96')); sp.userData.outlineParameters = { visible: false }; w.add(sp); g.add(w); wheels.push(w); } };
  // engine
  const eng = new THREE.Shape(P([[0, 0.9], [7.2, 0.9], [8.0, 1.6], [8.0, 3.0], [7.2, 3.6], [0, 3.6]])); eng.holes.push(new THREE.Path(P([[5.6, 2.2], [6.9, 2.2], [6.9, 3.0], [5.6, 3.0]]))); ext(eng, D, toon('#c0283a'));
  const er = new THREE.Mesh(new THREE.BoxGeometry(7.3, 0.25, D + 0.1), toon(roof)); er.position.set(3.6, 3.7, 0); g.add(er); const hl = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16), new THREE.MeshBasicMaterial({ color: 0xfff3c4, toneMapped: false })); hl.position.set(8.02, 2.4, 0); hl.rotation.y = Math.PI / 2; g.add(hl);
  for (const wx of [1.2, 2.4, 5.2, 6.4]) { const w = new THREE.Group(); w.position.set(wx, 0.42, D / 2 - 0.2); const ty = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.2, 16), toon('#2a2a2e')); ty.rotation.x = Math.PI / 2; w.add(ty); g.add(w); wheels.push(w); }
  for (let i = 0; i < 3; i++) coach(-8.7 * (i + 1), 8.4);
  g.children.forEach((m) => { m.position.x -= 0; });
  return { type: 'train', group: g, wheels, lights: [], door: null, len: 34.8, top: 3.8, seats, wheelR: 0.42, doorX: doors[0], floor: 1.25, doors,
    set(t, { spin = 0 } = {}) { for (const w of wheels) w.rotation.z = -spin / 0.42; } };
}

// helicopter (lands, people get in / out, rotor spins) and aeroplane (flies past in the sky)
function makeAir(type, color, grad) {
  const g = new THREE.Group(); const toon = (c) => new THREE.MeshToonMaterial({ color: new THREE.Color(c), gradientMap: grad });
  const V2 = (pts) => pts.map(([x, y]) => new THREE.Vector2(x, y)); let rotor = null, tailRotor = null, seats, len, top, doorX, floor;
  const ext = (shape, depth, mat) => { const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 8 }); geo.translate(0, 0, -depth / 2); const m = new THREE.Mesh(geo, mat); g.add(m); return m; };
  if (type === 'helicopter') { const body = new THREE.Shape(V2([[-1.3, 0.55], [1.2, 0.55], [2.0, 1.0], [2.05, 1.6], [1.4, 2.25], [-1.3, 2.25], [-1.6, 1.8], [-1.6, 0.9]]));
    body.holes.push(new THREE.Path(V2([[0.2, 1.2], [1.75, 1.2], [1.75, 1.65], [1.3, 2.05], [0.2, 2.05]]))); body.holes.push(new THREE.Path(V2([[-1.1, 1.25], [-0.05, 1.25], [-0.05, 2.0], [-1.1, 2.0]])));
    ext(body, 1.5, toon(color || '#d63a4a')); const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 3.2, 10), toon(color || '#d63a4a')); boom.rotation.z = Math.PI / 2 - 0.08; boom.position.set(-3.1, 1.75, 0); g.add(boom);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.8, 0.08), toon('#f2f2f2')); fin.position.set(-4.6, 2.1, 0); g.add(fin);
    tailRotor = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.04), toon('#2a2a2e')); tailRotor.position.set(-4.65, 2.1, 0.12); g.add(tailRotor);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.35, 8), toon('#2a2a2e')); mast.position.set(0, 2.42, 0); g.add(mast);
    rotor = new THREE.Group(); rotor.position.set(0, 2.62, 0); for (const r of [0, Math.PI / 2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.04, 0.22), toon('#2a2a2e')); b.rotation.y = r; rotor.add(b); } g.add(rotor);
    for (const z of [0.6, -0.6]) { const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.8, 8), toon('#2a2a2e')); sk.rotation.z = Math.PI / 2; sk.position.set(0.1, 0.05, z); g.add(sk); for (const x of [-0.7, 0.8]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), toon('#2a2a2e')); st.position.set(x, 0.3, z); g.add(st); } }
    const fl = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, 1.2), toon('#2a2a30')); fl.position.set(0.2, 0.95, 0); g.add(fl);
    seats = [[1.0, 1.0], [-0.55, 1.0]]; len = 7; top = 2.7; doorX = -0.55; floor = 1.0; }
  else { const fus = new THREE.Mesh(new THREE.CapsuleGeometry(1.6, 22, 8, 18), toon('#f4f4f2')); fus.rotation.z = Math.PI / 2; fus.position.y = 3.2; g.add(fus);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(22, 0.35, 3.25), toon(color || '#1d5fa8')); stripe.position.set(0, 2.7, 0); stripe.userData.outlineParameters = { visible: false }; g.add(stripe);
    for (let i = 0; i < 16; i++) { const w = new THREE.Mesh(new THREE.CircleGeometry(0.22, 12), toon('#2a3a52')); w.position.set(-8 + i * 1.1, 3.55, 1.62); w.userData.outlineParameters = { visible: false }; g.add(w); }
    const wing = new THREE.Mesh(new THREE.BoxGeometry(5, 0.25, 22), toon('#d8dbe2')); wing.position.set(0.5, 2.6, 0); wing.rotation.y = 0.0; g.add(wing);
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.6, 2.4, 14), toon('#b9bcc4')); eng.rotation.z = Math.PI / 2; eng.position.set(1.4, 1.7, 4.2); g.add(eng);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(2.8, 4, 0.25), toon(color || '#1d5fa8')); tail.position.set(-11.5, 5.8, 0); tail.rotation.z = 0.35; g.add(tail);
    const tw = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.2, 7), toon('#d8dbe2')); tw.position.set(-11.6, 3.6, 0); g.add(tw);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 2.0), toon('#2a3a52')); nose.position.set(12.3, 3.9, 0); g.add(nose);
    seats = [[6, 3]]; len = 27; top = 7.5; doorX = 6; floor = 2.4; }
  return { type, group: g, wheels: [], lights: [], door: null, len, top, seats, wheelR: 0.4, doorX, floor, air: true,
    set(t, { moving = 0 } = {}) { if (rotor) { rotor.rotation.y = moving ? t * 40 : 0.4; tailRotor.rotation.x = moving ? t * 60 : 0; } } };
}

export function makeVehicle(type, color, grad, opt = {}) {
  if (type === 'helicopter' || type === 'plane') return makeAir(type, color, grad);
  if (type === 'train') return makeTrain(color, grad);
  if (OPEN.has(type)) return makeOpen(type, color, grad);
  const sp = (SPEC[type] || SPEC.car)(); const look = LOOK[type] || LOOK.car;
  if (opt.tall && !sp.rick) { const y0 = Math.min(...sp.cab.map((q) => q[1])), f = 1.9; const up = (q) => [q[0], q[1] > y0 + 0.03 ? y0 + (q[1] - y0) * f : q[1], q[2] || 0]; sp.cab = sp.cab.map(up); sp.holes = sp.holes.map((h) => h.map(up)); sp.top = y0 + (sp.top - y0) * f; sp.seats = sp.seats.map(([x, y]) => [x, y + 0.26]); sp.tall = true; } /* v1.60 cartoon (2D) people have big heads: a taller cabin and bigger windows, and they sit higher, so shoulders, arms and hands show */
  const g = new THREE.Group(); const toon = (c, extra = {}) => new THREE.MeshToonMaterial({ color: new THREE.Color(c), gradientMap: grad, ...extra });
  const bodyCol = look.body || color || '#c0392b', cabCol = look.cab || bodyCol;
  const D = sp.depth;
  const ext = (shape, depth, mat) => { const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2, curveSegments: 6 }); geo.translate(0, 0, -depth / 2); const m = new THREE.Mesh(geo, mat); g.add(m); return m; };
  ext(shapeOf(sp.body), D, toon(bodyCol));
  ext(shapeOf(sp.cab, sp.holes), D - 0.12, toon(cabCol));
  // v1.63 modern details: black window trim, shoulder line, dark lower cladding, mirror, roof rails
  const NO = (m) => { m.userData.outlineParameters = { visible: false }; return m; };
  const flat = (c, extra = {}) => NO(new THREE.MeshBasicMaterial({ color: new THREE.Color(c), toneMapped: false, ...extra })); const glow = (c) => flat(c);
  const side0 = D / 2 + 0.06; const cabZ = (D - 0.12) / 2 + 0.056;
  for (const h of sp.holes || []) { const ring = trace(new THREE.Shape(), grow(h, 0.1)); ring.holes.push(trace(new THREE.Path(), h)); const m = new THREE.Mesh(new THREE.ShapeGeometry(ring, 8), NO(toon('#16181d'))); m.position.z = cabZ; g.add(m);
    const gl = new THREE.Mesh(new THREE.ShapeGeometry(trace(new THREE.Shape(), h), 8), NO(new THREE.MeshBasicMaterial({ map: glassTex(), transparent: true, depthWrite: false, toneMapped: false }))); gl.position.z = cabZ + 0.002; g.add(gl); } /* tinted glass with a soft shine; people inside stay visible */
  if ((sp.holes || []).length > 1) { const a = sp.holes[sp.holes.length - 2], b = sp.holes[sp.holes.length - 1]; const xa = Math.max(...a.map((q) => q[0])), xb = Math.min(...b.map((q) => q[0])); const ya = Math.min(...b.map((q) => q[1])), yb = Math.max(...b.map((q) => q[1]));
    const m = new THREE.Mesh(new THREE.BoxGeometry(xb - xa + 0.12, yb - ya + 0.12, 0.005), NO(toon('#16181d'))); m.position.set((xa + xb) / 2, (ya + yb) / 2, cabZ + 0.001); g.add(m); } // black B-pillar
  const bodyTop = Math.max(...sp.body.map((q) => q[1])); const lite = '#' + new THREE.Color(bodyCol).lerp(new THREE.Color('#ffffff'), 0.42).getHexString();
  { const m = new THREE.Mesh(new THREE.BoxGeometry(sp.len * 0.74, 0.028, 0.01), flat(lite)); m.position.set(-0.05, bodyTop - (sp.rick ? 0.12 : 0.16), side0 - 0.005); g.add(m); } // shoulder line catching the light
  if (!sp.rick) { const xa = sp.wheels[1] + sp.r * 1.3, xb = sp.wheels[0] - sp.r * 1.3; const yb = Math.min(...sp.body.map((q) => q[1]));
    const m = new THREE.Mesh(new THREE.BoxGeometry(xb - xa, 0.12, 0.02), NO(toon('#1d1f24'))); m.position.set((xa + xb) / 2, yb + 0.05, side0 - 0.01); g.add(m);
    const fw_ = sp.holes[sp.holes.length - 1]; const pm = fw_.reduce((a, q) => (q[0] > a[0] ? q : a)); const mir = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.12), NO(toon('#16181d'))); mir.position.set(pm[0] - 0.1, pm[1] + 0.05, side0 + 0.04); g.add(mir); }
  if (sp.rails) for (const x of [-1.7, 0.3]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, D * 0.7), NO(toon('#1d1f24'))); m.position.set(x, sp.top + 0.04, 0); g.add(m); } // roof rails
  if (sp.rails) { const m = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.05, 0.06), NO(toon('#1d1f24'))); m.position.set(-0.7, sp.top + 0.09, D * 0.3); g.add(m); }
  // dark interior floor + seat backs, so the inside does not look hollow
  const inner = new THREE.Mesh(new THREE.BoxGeometry(sp.len * 0.8, 0.08, D * 0.8), toon('#2a2a30')); inner.position.set(0, 0.72, 0); g.add(inner);
  for (const [sx] of sp.seats) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.7, D * 0.7), toon('#3a3a44')); b.position.set(sx - 0.42, 0.95, -0.15); b.userData.outlineParameters = { visible: false }; g.add(b); }
  // v1.60 steering wheel + dashboard in front of the driver (seen through the front window), with two grip points for the driver's hands
  let steer = null, gripF = null, gripB = null;
  if (!sp.rick && sp.holes && sp.holes.length) { const fw = sp.holes[sp.holes.length - 1]; const yb = Math.min(...fw.map((q) => q[1])); const sx0 = sp.seats[0][0];
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, D * 0.75), toon('#26262c')); dash.position.set(sx0 + 0.78, yb - 0.02, 0); dash.userData.outlineParameters = { visible: false }; g.add(dash);
    steer = new THREE.Group(); steer.position.set(sx0 + (sp.tall ? 0.4 : 0.5), yb + (sp.tall ? 0.14 : 0.07), D * 0.18); steer.rotation.z = -0.45; g.add(steer); /* leaning back towards the driver, like a real wheel seen from the side */
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.032, 8, 28), toon('#17171b')); rim.rotation.y = Math.PI / 2 * 0.72; rim.userData.outlineParameters = { visible: false }; steer.add(rim);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.34, 8), toon('#2b2b31')); col.rotation.z = Math.PI / 2; col.position.set(0.18, -0.02, 0); col.userData.outlineParameters = { visible: false }; steer.add(col);
    gripF = new THREE.Object3D(); gripF.position.set(0.03, 0.15, 0.06); steer.add(gripF); gripB = new THREE.Object3D(); gripB.position.set(-0.03, -0.02, -0.08); steer.add(gripB); }
  // stripe / text / signs
  const side = D / 2 + 0.06;
  if (look.stripe) { const s = new THREE.Mesh(new THREE.BoxGeometry(sp.len * 0.92, 0.1, 0.02), toon(look.stripe)); s.position.set(0, sp.stripeY ?? (sp.rick ? 0.5 : 0.62), side); s.userData.outlineParameters = { visible: false }; g.add(s); }
  if (look.text) { const [txt, bg, fg] = look.text; const m = new THREE.Mesh(new THREE.PlaneGeometry(type === 'ambulance' ? 2.0 : 1.3, 0.32), new THREE.MeshBasicMaterial({ map: textTex(txt, bg, fg, txt.length > 6 ? 900 : 512), transparent: true, toneMapped: false }));
    m.position.set(type === 'ambulance' ? -0.9 : -0.85, type === 'ambulance' ? 0.82 : 0.86, side + 0.01); m.userData.outlineParameters = { visible: false }; g.add(m); }
  if (look.cross) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), new THREE.MeshBasicMaterial({ map: crossTex(), toneMapped: false })); m.position.set(-1.6, 1.7, side - 0.02); m.userData.outlineParameters = { visible: false }; g.add(m); }
  if (look.sign) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.3), new THREE.MeshBasicMaterial({ map: textTex(...look.sign, 256, 96), toneMapped: false })); m.position.set(-0.15, sp.top + 0.12, 0); g.add(m); }
  // siren light bar
  const lights = [];
  if (look.lights) { const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.5), toon('#222226')); /* v1.63 slim LED bar */ base.position.set(-0.2, sp.top + 0.06, 0); g.add(base);
    look.lights.forEach((c, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.11, 0.42), new THREE.MeshBasicMaterial({ color: new THREE.Color(c), toneMapped: false })); m.position.set(-0.42 + i * 0.44, sp.top + 0.14, 0); m.userData.base = new THREE.Color(c); g.add(m); lights.push(m); }); }
  // lamps
  const lamp = (c, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.3), new THREE.MeshBasicMaterial({ color: c, toneMapped: false })); m.position.set(x, y, D / 2 - 0.2); m.userData.outlineParameters = { visible: false }; g.add(m); };
  lamp(0xfff3c4, sp.len / 2 + 0.02, sp.rick ? 0.95 : 0.78); lamp(0xd8231d, -sp.len / 2 - 0.02, 0.82);
  if (sp.hl) { const [hx, hy, hr] = sp.hl; const h = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 0.01), flat('#eaf7ff')); h.position.set(hx, hy, side0 + 0.004); h.rotation.z = hr; g.add(h); // v1.63 slim LED headlight + light-blue DRL under it
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.01), flat('#7fd8ff')); d.position.set(hx - 0.02, hy - 0.075, side0 + 0.004); d.rotation.z = hr; g.add(d); }
  if (sp.tl) { const [tx, ty] = sp.tl; const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.01), flat('#ff2b3a')); m.position.set(tx + 0.12, ty, side0 + 0.004); g.add(m); } // LED tail strip
  // wheels with a visible spoke so the turning shows
  const wheels = [];
  for (const wx of sp.wheels) for (const wz of [D / 2 - 0.12, -D / 2 + 0.12]) {
    const w = new THREE.Group(); w.position.set(wx, sp.r, wz);
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(sp.r, sp.r, 0.24, 20), toon('#18181b')); tyre.rotation.x = Math.PI / 2; w.add(tyre);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(sp.r * 0.7, sp.r * 0.7, 0.26, 24), NO(toon('#c9ccd3'))); rim.rotation.x = Math.PI / 2; w.add(rim); // v1.63 5-spoke alloy wheel
    const well = new THREE.Mesh(new THREE.CylinderGeometry(sp.r * 0.6, sp.r * 0.6, 0.27, 24), NO(toon('#2a2c32'))); well.rotation.x = Math.PI / 2; w.add(well);
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; const sk = new THREE.Mesh(new THREE.BoxGeometry(sp.r * 0.58, sp.r * 0.16, 0.285), NO(toon('#d7d9de'))); sk.position.set(Math.cos(a) * sp.r * 0.3, Math.sin(a) * sp.r * 0.3, 0); sk.rotation.z = a; w.add(sk); }
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(sp.r * 0.15, sp.r * 0.15, 0.3, 14), NO(toon('#2a2c32'))); cap.rotation.x = Math.PI / 2; w.add(cap);
    g.add(w); wheels.push(w);
  }
  // door (front, near side): swings open towards the camera around its front edge
  let door = null;
  if (sp.door) { const [x0, x1, y0, y1] = sp.door; const hinge = new THREE.Group(); hinge.position.set(x1, 0, side - 0.03); const p = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, 0.05), toon(bodyCol)); p.position.set(-(x1 - x0) / 2, (y0 + y1) / 2, 0); hinge.add(p);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.03), toon('#e4e6ea')); /* v1.63 flush handle */ handle.position.set(-(x1 - x0) + 0.2, y1 - 0.16, 0.04); handle.userData.outlineParameters = { visible: false }; hinge.add(handle); g.add(hinge); door = hinge; }
  if (sp.doorRear) { const [x0, x1, y0, y1] = sp.doorRear; const sm = new THREE.Mesh(new THREE.BoxGeometry(0.018, y1 - y0 - 0.06, 0.01), flat('#00000055'.slice(0, 7), { transparent: true, opacity: 0.35 })); sm.position.set(x0, (y0 + y1) / 2, side0 - 0.005); g.add(sm);
    const hd = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.03), NO(toon('#e4e6ea'))); hd.position.set(x1 - 0.25, y1 - 0.16, side0 + 0.01); g.add(hd); }
  // v1.65 more detail: paint shading, wheel wells, calipers, tyre walls, light housings, bumpers, grille, wiper, antenna, fuel lid, ground shadow
  const xs = sp.body.map((q) => q[0]), ys = sp.body.map((q) => q[1]); const bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys); const cy1 = sp.top;
  const shadeM = () => NO(new THREE.MeshBasicMaterial({ map: shadeTex(), transparent: true, depthWrite: false, toneMapped: false }));
  { const m = new THREE.Mesh(mapped(new THREE.ShapeGeometry(shapeOf(sp.body), 8), bx0, by0, bx1 - bx0, cy1 - by0), shadeM()); m.position.z = D / 2 + 0.051; g.add(m);
    const c_ = new THREE.Mesh(mapped(new THREE.ShapeGeometry(shapeOf(sp.cab, sp.holes), 8), bx0, by0, bx1 - bx0, cy1 - by0), shadeM()); c_.position.z = cabZ - 0.002; g.add(c_); }
  const ar = sp.ar || sp.r * 1.27;
  for (const wx of sp.wheels) { const well = new THREE.Mesh(new THREE.CircleGeometry(ar - 0.01, 24, 0, Math.PI), NO(toon('#0e0f12'))); well.position.set(wx, sp.y0 ?? sp.r * 0.85, D / 2 - 0.3); g.add(well); // dark wheel well
    const cal = new THREE.Mesh(new THREE.BoxGeometry(sp.r * 0.22, sp.r * 0.34, 0.004), NO(toon(type === 'police_jeep' ? '#2a6bff' : '#d6312b'))); cal.position.set(wx - sp.r * 0.3, sp.r * 1.28, D / 2 - 0.12 + 0.139); cal.rotation.z = 0.7; g.add(cal); } // brake caliper behind the spokes
  for (const w of wheels) { const ring = new THREE.Mesh(new THREE.TorusGeometry(sp.r * 0.85, sp.r * 0.025, 4, 32), NO(toon('#3a3c42'))); ring.position.z = 0.121; w.add(ring); } // tyre wall
  if (sp.hl) { const [hx, hy, hr] = sp.hl; const hs = new THREE.Mesh(new THREE.ShapeGeometry(shapeOf([[-0.24, -0.09, 0.06], [0.24, -0.09, 0.06], [0.24, 0.07, 0.06], [-0.24, 0.07, 0.06]]), 6), NO(toon('#1b1e24'))); hs.position.set(hx, hy - 0.01, side0 + 0.001); hs.rotation.z = hr; g.add(hs);
    const pj = new THREE.Mesh(new THREE.CircleGeometry(0.035, 16), NO(glow('#ffffff'))); pj.position.set(hx + 0.12 * Math.cos(hr), hy + 0.12 * Math.sin(hr) - 0.03, side0 + 0.006); g.add(pj); } // smoked housing + projector
  if (!sp.rick) { const lip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.09, 0.012), NO(toon('#1d1f24'))); lip.position.set(bx1 - 0.26, by0 + 0.16, side0 + 0.002); g.add(lip); // front bumper lip
    const dif = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.012), NO(toon('#1d1f24'))); dif.position.set(bx0 + 0.22, by0 + 0.16, side0 + 0.002); g.add(dif); const refl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.013), NO(glow('#b3121f'))); refl.position.set(bx0 + 0.16, by0 + 0.16, side0 + 0.003); g.add(refl); // rear diffuser + reflector
    if (!look.ev) { const gr = new THREE.Mesh(new THREE.ShapeGeometry(shapeOf([[-0.16, -0.06, 0.04], [0.16, -0.06, 0.04], [0.16, 0.06, 0.04], [-0.16, 0.06, 0.04]]), 6), NO(toon('#121317'))); gr.position.set(bx1 - 0.3, by0 + 0.3, side0 + 0.002); g.add(gr);
      for (let k = 0; k < 3; k++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.008, 0.004), NO(toon('#4a4d55'))); l.position.set(bx1 - 0.3, by0 + 0.27 + k * 0.03, side0 + 0.004); g.add(l); } } // air intake / grille
    const fw_ = sp.holes[sp.holes.length - 1]; const pb = fw_.reduce((a, q) => (q[1] < a[1] || (q[1] === a[1] && q[0] > a[0]) ? q : a)); const wp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.018, 0.004), NO(toon('#121317'))); wp.position.set(pb[0] - 0.24, pb[1] + 0.05, cabZ + 0.006); wp.rotation.z = 0.18; g.add(wp); // wiper
    const pr = sp.cab.reduce((a, q) => (q[1] >= cy1 - 0.02 && q[0] < a[0] ? q : a), [1e9, 0]); if (pr[0] < 1e8) { const fin = new THREE.Mesh(new THREE.ShapeGeometry(shapeOf([[0, 0], [0.22, 0], [0.04, 0.09, 0.03]]), 4), NO(toon('#16181d'))); fin.position.set(pr[0] + 0.12, cy1 - 0.005, 0.25); g.add(fin); } // shark-fin antenna
    const fl = new THREE.Mesh(new THREE.ShapeGeometry(shapeOf([[-0.07, -0.06, 0.03], [0.07, -0.06, 0.03], [0.07, 0.06, 0.03], [-0.07, 0.06, 0.03]]), 4), NO(toon('#' + new THREE.Color(bodyCol).multiplyScalar(0.86).getHexString()))); fl.position.set(bx0 + 0.5, bodyTop - 0.14, side0 + 0.001); g.add(fl); } // fuel / charging lid
  if (!sp.rick) { const hs_ = sp.holes.flat(); const hy0 = Math.min(...hs_.map((q) => q[1])), hx0 = Math.min(...hs_.map((q) => q[0])), hx1 = Math.max(...hs_.map((q) => q[0])); const belt = new THREE.Mesh(new THREE.BoxGeometry(hx1 - hx0 + 0.1, 0.03, 0.006), NO(toon('#dfe3ea'))); belt.position.set((hx0 + hx1) / 2, hy0 - 0.035, cabZ + 0.012); g.add(belt); } // chrome window line
  if (sp.cargo) { const [x0, y0c, x1, y1c] = sp.cargo; const box = new THREE.Shape(); trace(box, [[x0, y0c, 0.03], [x1, y0c, 0.03], [x1, y1c, 0.06], [x0, y1c, 0.06]]); ext(box, D, toon('#eceae4'));
    for (let k = 1; k < 6; k++) { const rb = new THREE.Mesh(new THREE.BoxGeometry(0.04, y1c - y0c - 0.12, 0.01), NO(toon('#c9c6bd'))); rb.position.set(x0 + ((x1 - x0) * k) / 6, (y0c + y1c) / 2, D / 2 + 0.06); g.add(rb); }
    const lg = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 - 0.3, 0.06, 0.01), NO(toon(bodyCol))); lg.position.set((x0 + x1) / 2, y1c - 0.16, D / 2 + 0.065); g.add(lg); } // cargo box with ribs
  if (sp.wing) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.06), NO(toon('#16181d'))); st.position.set(-1.98, 0.98, D / 2 - 0.2); g.add(st); const wg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, D * 0.9), NO(toon('#16181d'))); wg.position.set(-2.0, 1.1, 0); wg.rotation.z = 0.08; g.add(wg); } // rear wing
  if (sp.ev || look.ev) { const fb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.025, 0.01), NO(glow('#eaf7ff'))); fb.position.set(bx1 - 0.35, (sp.hl?.[1] ?? 0.8) + 0.06, side0 + 0.007); fb.rotation.z = -0.25; g.add(fb); const rb_ = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.01), NO(glow('#ff2b3a'))); rb_.position.set(bx0 + 0.25, (sp.tl?.[1] ?? 0.9) - 0.02, side0 + 0.007); g.add(rb_);
    for (const w of wheels) { const cv = new THREE.Mesh(new THREE.CircleGeometry(sp.r * 0.68, 28), NO(toon('#d9dce2'))); cv.position.z = 0.142; w.add(cv); const ln = new THREE.Mesh(new THREE.BoxGeometry(sp.r * 1.2, sp.r * 0.06, 0.002), NO(toon('#9aa0aa'))); ln.position.z = 0.144; w.add(ln); } } // EV light bars + aero wheel covers
  if (sp.bus) { const dz = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.3, 0.01), NO(new THREE.MeshBasicMaterial({ map: glassTex(), transparent: true, depthWrite: false, toneMapped: false }))); dz.position.set(1.52, 2.0, cabZ + 0.004); dz.scale.y = 0.75; g.add(dz);
    const dest = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.012), NO(glow('#ffb627'))); dest.position.set(2.7, 2.62, cabZ + 0.012); g.add(dest); } // bus door glass, roof line, destination board
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(sp.len * 1.12, 0.34), NO(new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false }))); shadow.position.set(0, 0.02, D / 2 - 0.26); shadow.scale.y = 0.75; g.add(shadow); // soft shadow on the ground
  // v1.65 smart lights: indicators, brake glow, headlight beam at night
  const amber = (x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.012), NO(glow('#ffa31a'))); m.position.set(x, y, side0 + 0.008); m.visible = false; g.add(m); return m; };
  const ind = []; if (sp.hl) ind.push(amber(sp.hl[0] - 0.2, sp.hl[1] - 0.09)); if (sp.tl) ind.push(amber(sp.tl[0] + 0.12, sp.tl[1] - 0.08)); if (!sp.rick) { const fw2 = sp.holes[sp.holes.length - 1]; const pm2 = fw2.reduce((a, q) => (q[0] > a[0] ? q : a)); ind.push(amber(pm2[0] - 0.1, pm2[1] + 0.02)); ind[ind.length - 1].position.z = side0 + 0.105; }
  const glowM = (c, sz) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz), NO(new THREE.MeshBasicMaterial({ map: glowTex(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))); m.visible = false; g.add(m); return m; };
  const brakeG = sp.tl ? glowM('rgba(255,40,40,0.9)', 0.7) : null; if (brakeG) brakeG.position.set(sp.tl[0] + 0.1, sp.tl[1], side0 + 0.02);
  const indG = ind.map((m) => { const q = glowM('rgba(255,170,40,0.9)', 0.36); q.position.copy(m.position); q.position.z += 0.01; return q; });
  let beam = null; if (sp.hl) { beam = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.0), NO(new THREE.MeshBasicMaterial({ map: beamTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))); beam.position.set(sp.hl[0] + 1.65, sp.hl[1] - 0.12, side0 + 0.03); beam.visible = false; g.add(beam); }
  const hlGlow = sp.hl ? glowM('rgba(255,250,220,0.9)', 0.6) : null; if (hlGlow) hlGlow.position.set(sp.hl[0], sp.hl[1], side0 + 0.02);
  // body on its own group so it can lean (squat when pulling away, dip when braking); wheels and shadow stay put
  const bodyG = new THREE.Group(); for (const ch of [...g.children]) if (!wheels.includes(ch) && ch !== shadow) bodyG.add(ch); g.add(bodyG); bodyG.position.y = sp.r * 0.9; for (const ch of bodyG.children) ch.position.y -= sp.r * 0.9;
  return {
    type, bodyCol, group: g, wheels, lights, door, len: sp.len, top: sp.top, seats: sp.seats, wheelR: sp.r, steer, gripF, gripB,
    doorX: sp.door ? (sp.door[0] + sp.door[1]) / 2 : sp.seats[1] ? sp.seats[1][0] : 0, // where people get in
    set(t, { spin = 0, door: d = 0, siren = false, moving = 0, brake = 0, blink = 0, pitch = 0, night = false } = {}) {
      for (const w of wheels) w.rotation.z = -spin / sp.r;
      bodyG.rotation.z = pitch * 0.035 + (moving ? Math.sin(t * 31) * 0.0012 : 0); bodyG.position.y = sp.r * 0.9 + (moving ? Math.abs(Math.sin(t * 13)) * 0.006 : 0); /* v1.65 lean + a little engine/road shake */
      const bl = !!blink && Math.floor(t * 3) % 2 === 0; ind.forEach((m, i) => { m.visible = bl; indG[i].visible = bl; });
      if (brakeG) brakeG.visible = !!brake; if (beam) beam.visible = !!night; if (hlGlow) hlGlow.visible = !!night;
      if (steer) steer.rotation.x = moving ? Math.sin(t * 1.7) * 0.06 + Math.sin(t * 4.3) * 0.025 : 0; /* small steering corrections while driving */
      if (door) door.rotation.y = -1.15 * d;
      lights.forEach((m, i) => { const on = siren && Math.floor(t * 6 + i) % 2 === 0; m.material.color.copy(m.userData.base).multiplyScalar(on ? 1.6 : 0.35); });
    },
  };
}
