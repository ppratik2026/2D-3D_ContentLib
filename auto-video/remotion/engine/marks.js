// v1.54.15 expression stickers next to the head (hearts, ?, !, zzz, sparkle, anger mark, sweat drop, tears).
// They are camera-facing sprites, so they work on every character: flat 2D, 3D models and picture (cut-out) characters.
import * as THREE from 'three';

const TEX = {};
function tex(kind) {
  if (TEX[kind]) return TEX[kind];
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.lineJoin = g.lineCap = 'round';
  const ink = (w = 7) => { g.lineWidth = w; g.strokeStyle = '#1c1c22'; };
  if (kind === 'hearts') { g.beginPath(); g.moveTo(64, 112); g.bezierCurveTo(10, 72, 8, 26, 40, 22); g.bezierCurveTo(54, 20, 62, 32, 64, 40); g.bezierCurveTo(66, 32, 74, 20, 88, 22); g.bezierCurveTo(120, 26, 118, 72, 64, 112); g.closePath(); g.fillStyle = '#ff3d6e'; g.fill(); ink(6); g.stroke(); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(40, 44, 9, 6, -0.6, 0, Math.PI * 2); g.fill(); }
  else if (kind === 'question' || kind === 'exclaim' || kind === 'zzz') { g.font = `900 ${kind === 'zzz' ? 92 : 112}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const ch = kind === 'question' ? '?' : kind === 'exclaim' ? '!' : 'Z';
    g.lineWidth = 14; g.strokeStyle = '#1c1c22'; g.strokeText(ch, 64, 70); g.fillStyle = kind === 'question' ? '#ffd23f' : kind === 'exclaim' ? '#ff4d3a' : '#8fb8ff'; g.fillText(ch, 64, 70); }
  else if (kind === 'sparkle') { g.fillStyle = '#ffe14d'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? 16 : 58; g[i ? 'lineTo' : 'moveTo'](64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.closePath(); g.fill(); ink(5); g.stroke(); }
  else if (kind === 'anger') { g.strokeStyle = '#e0242c'; g.lineWidth = 16; for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + Math.PI / 4; g.beginPath(); g.moveTo(64 + Math.cos(a) * 18, 64 + Math.sin(a) * 18); g.quadraticCurveTo(64 + Math.cos(a + 0.6) * 44, 64 + Math.sin(a + 0.6) * 44, 64 + Math.cos(a) * 54, 64 + Math.sin(a) * 54); g.stroke(); } }
  else { /* sweat / tears: a drop */ g.beginPath(); g.moveTo(64, 10); g.bezierCurveTo(70, 40, 104, 66, 104, 86); g.arc(64, 86, 40, 0, Math.PI); g.bezierCurveTo(24, 66, 58, 40, 64, 10); g.closePath(); g.fillStyle = kind === 'tears' ? '#6cc4ff' : '#9fdcff'; g.fill(); ink(6); g.stroke(); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(50, 84, 7, 12, 0.3, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (TEX[kind] = t);
}
function sprite(kind) { const m = new THREE.SpriteMaterial({ map: tex(kind), transparent: true, depthTest: false, depthWrite: false }); m.userData.outlineParameters = { visible: false }; const s = new THREE.Sprite(m); s.renderOrder = 999; return s; }

// a: the actor; parent: the group the stickers live in; head: head centre in parent space; R: head radius in parent space;
// fwd: +1 / -1 which way the face looks along parent x (0 = towards the camera); skip: kinds the character draws itself
export function setMarks(a, parent, kinds, head, R, t, fwd = 0, skip = []) {
  const want = (kinds || []).filter((k) => !skip.includes(k)); let M = a._marks;
  if (!M || M.parent !== parent) { if (M) M.g.parent?.remove(M.g); M = a._marks = { parent, g: new THREE.Group(), s: {} }; parent.add(M.g); }
  for (const [k, list] of Object.entries(M.s)) if (!want.includes(k)) list.forEach((s) => (s.visible = false));
  if (!want.length) return;
  M.g.updateWorldMatrix(true, false); const ws = new THREE.Vector3(); M.g.getWorldScale(ws); const sx = Math.sign(ws.x) || 1;
  const put = (k, i, x, y, size, op = 1, z = 0) => { const L = (M.s[k] ||= []); while (L.length <= i) { const s = sprite(k); L.push(s); M.g.add(s); } const s = L[i]; s.visible = op > 0.02; s.material.opacity = op; s.position.set(head.x + x, head.y + y, head.z + 0.05 + z); s.scale.set(size * sx, size, 1); };
  const side = fwd || 1;
  for (const k of want) {
    if (k === 'hearts') for (let i = 0; i < 3; i++) { const q = (t * 0.55 + i / 3) % 1; put(k, i, (i - 1) * R * 0.9 + Math.sin(t * 3 + i) * R * 0.12, R * (0.9 + q * 1.4), R * (0.55 - 0.15 * q), Math.sin(Math.PI * q)); }
    else if (k === 'zzz') for (let i = 0; i < 3; i++) { const q = (t * 0.45 + i / 3) % 1; put(k, i, side * R * (0.7 + q * 0.9), R * (0.8 + q * 1.3), R * (0.35 + q * 0.35), Math.sin(Math.PI * q)); }
    else if (k === 'question') put(k, 0, side * R * 0.75, R * 1.45 + Math.sin(t * 3) * R * 0.08, R * 0.85, 1);
    else if (k === 'exclaim') { const q = (t * 1.6) % 1; put(k, 0, side * R * 0.7, R * 1.45, R * (0.8 + 0.12 * Math.sin(q * Math.PI * 2)), 1); }
    else if (k === 'sparkle') for (let i = 0; i < 2; i++) { const q = (t * 1.3 + i * 0.5) % 1; put(k, i, (i ? 1 : -1) * R * 1.15, R * (0.5 + i * 0.35), R * 0.5 * Math.sin(Math.PI * q), 1); }
    else if (k === 'anger') put(k, 0, side * R * 0.7, R * 0.85, R * (0.55 + 0.08 * Math.sin(t * 9)), 1);
    else if (k === 'sweat') { const q = (t * 0.35) % 1; put(k, 0, -side * R * 0.95, R * (0.6 - q * 0.5), R * 0.38, 1 - q * 0.6); }
    else if (k === 'tears') for (let i = 0; i < 2; i++) { const q = (t * 0.9 + i * 0.5) % 1; put(k, i, (i ? 1 : -1) * R * 0.42 + (fwd ? side * R * 0.3 : 0), -R * (0.1 + q * 0.6), R * 0.22, 0.95 * (1 - q * 0.7), R * 0.6); }
  }
}
