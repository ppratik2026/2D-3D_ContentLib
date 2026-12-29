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
  else if (kind === 'shock') { /* v1.54.53 shock lines: short strokes bursting out on one side */ g.strokeStyle = '#1c1c22'; g.lineWidth = 12; for (const [a0, r0, r1] of [[-0.55, 30, 58], [0, 26, 60], [0.55, 30, 58]]) { g.beginPath(); g.moveTo(20 + Math.cos(a0) * r0, 64 + Math.sin(a0) * r0); g.lineTo(20 + Math.cos(a0) * (r1 + 40), 64 + Math.sin(a0) * (r1 + 40)); g.stroke(); } }
  else if (kind === 'gloom') { /* v1.54.53 gloomy lines hanging over the head */ g.strokeStyle = '#5b5f9e'; g.lineWidth = 7; for (let i = 0; i < 5; i++) { const x = 18 + i * 23; g.beginPath(); g.moveTo(x, 8 + (i % 2) * 10); g.lineTo(x, 100 - (i % 2) * 18); g.stroke(); } }
  else if (kind === 'bulb') { /* v1.54.54 idea bulb with light rays */ g.strokeStyle = '#ffcf26'; g.lineWidth = 7; for (let i = 0; i < 7; i++) { const a_ = Math.PI + (i * Math.PI) / 6; g.beginPath(); g.moveTo(64 + Math.cos(a_) * 44, 54 + Math.sin(a_) * 44); g.lineTo(64 + Math.cos(a_) * 60, 54 + Math.sin(a_) * 60); g.stroke(); }
    g.beginPath(); g.arc(64, 54, 30, Math.PI * 0.78, Math.PI * 2.22); g.lineTo(78, 92); g.lineTo(50, 92); g.closePath(); g.fillStyle = '#fff27a'; g.fill(); ink(6); g.stroke(); g.fillStyle = '#9aa0ad'; g.fillRect(50, 94, 28, 16); g.strokeRect(50, 94, 28, 16); g.beginPath(); g.moveTo(50, 102); g.lineTo(78, 102); g.stroke();
    g.strokeStyle = '#e0a000'; g.lineWidth = 4; g.beginPath(); g.moveTo(56, 88); g.lineTo(58, 64); g.lineTo(64, 72); g.lineTo(70, 64); g.lineTo(72, 88); g.stroke(); g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.ellipse(52, 44, 6, 10, 0.5, 0, Math.PI * 2); g.fill(); }
  else if (kind === 'dots') { /* v1.54.54 awkward "..." */ for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(28 + i * 36, 70, 12, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill(); ink(5); g.stroke(); } }
  else { /* sweat / tears: a drop */ g.beginPath(); g.moveTo(64, 10); g.bezierCurveTo(70, 40, 104, 66, 104, 86); g.arc(64, 86, 40, 0, Math.PI); g.bezierCurveTo(24, 66, 58, 40, 64, 10); g.closePath(); g.fillStyle = kind === 'tears' ? '#6cc4ff' : '#9fdcff'; g.fill(); ink(6); g.stroke(); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(50, 84, 7, 12, 0.3, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (TEX[kind] = t);
}
function sprite(kind) { const m = new THREE.SpriteMaterial({ map: tex(kind), transparent: true, depthTest: false, depthWrite: false }); m.userData.outlineParameters = { visible: false }; const s = new THREE.Sprite(m); s.renderOrder = 999; return s; }

// v1.77 the stickers stay inside the picture: in a close-up the "?" over the head was cut by the top edge — it comes down beside the face instead
const _w = new THREE.Vector3(), _e = new THREE.Vector3(), _h = new THREE.Vector3();
export function fitMarks(actors, cam) { cam.updateMatrixWorld(true); for (const a of actors) { const M = a?._marks; if (!M || !M.g.visible || !M.head) continue; let on = true; for (let p = M.g; p; p = p.parent) if (!p.visible) { on = false; break; } if (!on) continue;
    let ready = false; for (const k in M.s) { if (k === 'tears' || k === 'sweat' || k === 'gloom' || k === 'shock') continue; for (const s of M.s[k]) { if (!s.visible) continue; if (!ready) { M.g.updateWorldMatrix(true, true); ready = true; }
        const hs = Math.abs(s.scale.y) * 0.5; s.getWorldPosition(_w); const c = _w.clone().project(cam); if (Math.abs(c.z) > 1) continue; _e.set(0, hs, 0).transformDirection(cam.matrixWorld); const up = _e.multiplyScalar(hs * M.g.getWorldScale(_h).y); const hy = Math.abs(_w.clone().add(up).project(cam).y - c.y), hx = hy * (cam.projectionMatrix.elements[0] / cam.projectionMatrix.elements[5]);
        const lim = 0.955; let dy = Math.min(0, lim - (c.y + hy)); let dx = 0; const hc = _h.set(M.head.x, M.head.y, M.head.z).applyMatrix4(M.g.matrixWorld).project(cam); if (Math.abs(hc.x) > 1.02) { s.visible = false; continue; } /* its person is outside the picture: no lonely sticker at the edge */ const u = hy / Math.max(1e-4, s.scale.y * 0.5) * M.R, ux = u * (hx / hy); /* the head's radius on the picture */
        if (dy < 0) { const below = c.y + dy - hy < hc.y + u * 1.05; if (below && Math.abs(c.x - hc.x) < ux * 1.15 + hx) { const sd = Math.sign(c.x - hc.x) || 1; dx = hc.x + sd * (ux * 1.15 + hx) - c.x; } }
        let nx = c.x + dx; if (Math.abs(nx) + hx > lim) { const other = 2 * hc.x - nx; nx = dx && Math.abs(other) + hx <= lim ? other : Math.max(-lim + hx, Math.min(lim - hx, nx)); dx = nx - c.x; } if (!dx && !dy) continue;
        const p = new THREE.Vector3(c.x + dx, c.y + dy, c.z).unproject(cam); s.position.copy(M.g.worldToLocal(p)); s.updateMatrixWorld(true); } } } }
// a: the actor; parent: the group the stickers live in; head: head centre in parent space; R: head radius in parent space;
// fwd: +1 / -1 which way the face looks along parent x (0 = towards the camera); skip: kinds the character draws itself
export function setMarks(a, parent, kinds, head, R, t, fwd = 0, skip = []) {
  const want = (kinds || []).filter((k) => !skip.includes(k)); let M = a._marks;
  if (!M || M.parent !== parent) { if (M) M.g.parent?.remove(M.g); M = a._marks = { parent, g: new THREE.Group(), s: {} }; parent.add(M.g); }
  for (const [k, list] of Object.entries(M.s)) if (!want.includes(k)) list.forEach((s, i) => { if (!(k === 'sparkle' && i >= 2 && want.includes('orbit'))) s.visible = false; });
  if (!want.includes('orbit') && want.includes('sparkle')) (M.s.sparkle || []).forEach((s, i) => { if (i >= 2) s.visible = false; });
  const pop = (M.pop ||= {}); for (const k of Object.keys(pop)) if (!want.includes(k) || t < pop[k]) delete pop[k]; for (const k of want) pop[k] ??= t; /* v1.54.53 a sticker pops in (grows past its size and settles) */
  M.head = head; M.R = R; if (!want.length) return;
  M.g.updateWorldMatrix(true, false); const ws = new THREE.Vector3(); M.g.getWorldScale(ws); const sx = Math.sign(ws.x) || 1;
  const put = (k, i, x, y, size, op = 1, z = 0) => { const L = (M.s[k] ||= []); while (L.length <= i) { const s = sprite(k); L.push(s); M.g.add(s); } const s = L[i]; s.visible = op > 0.02; s.material.opacity = op; s.position.set(head.x + x, head.y + y, head.z + 0.05 + z); const d_ = t - (pop[k] ?? -9), pk = d_ < 0.35 ? Math.max(0.05, 1 + Math.sin(d_ * 18) * Math.exp(-d_ * 9) * 0.5 - Math.max(0, 0.12 - d_) * 6) : 1; s.scale.set(size * sx * pk, size * pk, 1); };
  const side = fwd || 1;
  for (const k of want) {
    if (k === 'hearts') for (let i = 0; i < 3; i++) { const q = (t * 0.55 + i / 3) % 1; put(k, i, (i - 1) * R * 0.9 + Math.sin(t * 3 + i) * R * 0.12, R * (0.9 + q * 1.4), R * (0.55 - 0.15 * q), Math.sin(Math.PI * q)); }
    else if (k === 'zzz') for (let i = 0; i < 3; i++) { const q = (t * 0.45 + i / 3) % 1; put(k, i, side * R * (0.7 + q * 0.9), R * (0.8 + q * 1.3), R * (0.35 + q * 0.35), Math.sin(Math.PI * q)); }
    else if (k === 'question') put(k, 0, side * R * 0.75, R * 1.45 + Math.sin(t * 3) * R * 0.08, R * 0.85, 1);
    else if (k === 'exclaim') { const q = (t * 1.6) % 1; put(k, 0, side * R * 0.7, R * 1.45, R * (0.8 + 0.12 * Math.sin(q * Math.PI * 2)), 1); }
    else if (k === 'sparkle') for (let i = 0; i < 2; i++) { const q = (t * 1.3 + i * 0.5) % 1; put(k, i, (i ? 1 : -1) * R * 1.15, R * (0.5 + i * 0.35), R * 0.5 * Math.sin(Math.PI * q), 1); }
    else if (k === 'anger') put(k, 0, side * R * 0.7, R * 0.85, R * (0.55 + 0.08 * Math.sin(t * 9)), 1);
    else if (k === 'shock') { const j = Math.floor(t * 12) % 2 ? 1.06 : 1; put(k, 0, R * 1.45, R * 0.3, R * 1.3 * j, 1); put(k, 1, -R * 1.45, R * 0.3, R * 1.3 * j, 1); M.s[k][1].scale.x *= -1; /* mirrored on the other side */ }
    else if (k === 'gloom') put(k, 0, 0, R * 1.2 + Math.sin(t * 1.5) * R * 0.04, R * 1.4, 0.85);
    else if (k === 'orbit') for (let i = 0; i < 3; i++) { const an = t * 4.5 + i * 2.094; const L = (M.s.sparkle ||= []); const j = 2 + i; while (L.length <= j) { const s_ = sprite('sparkle'); s_.visible = false; L.push(s_); M.g.add(s_); } const s_ = L[j]; s_.visible = true; s_.material.opacity = 1; s_.position.set(head.x + Math.cos(an) * R * 1.2, head.y + R * 0.95 + Math.sin(an) * R * 0.3, head.z + 0.05 + Math.sin(an) * 0.01); s_.scale.set(R * 0.45 * sx, R * 0.45, 1); }
    else if (k === 'bulb') { const fl = Math.floor(t * 10) % 7 === 0 ? 0.75 : 1; put(k, 0, side * R * 0.3, R * 1.65 + Math.sin(t * 2.5) * R * 0.05, R * 1.35, fl); }
    else if (k === 'dots') { const q = Math.min(1, ((t * 0.8) % 1.6)); put(k, 0, side * R * 0.95, R * 1.4, R * 1.15, q < 0.15 ? q / 0.15 : 1); }
    else if (k === 'sweat') { const q = (t * 0.35) % 1; put(k, 0, -side * R * 0.95, R * (0.6 - q * 0.5), R * 0.38, 1 - q * 0.6); }
    else if (k === 'tears') for (let i = 0; i < 2; i++) { const q = (t * 0.9 + i * 0.5) % 1; put(k, i, (i ? 1 : -1) * R * 0.42 + (fwd ? side * R * 0.3 : 0), -R * (0.1 + q * 0.6), R * 0.22, 0.95 * (1 - q * 0.7), R * 0.6); }
  }
}

// v1.54.53 doodle eyes (heart / spiral / star), tear streams and blush lines, drawn on the face itself so they turn with the head.
const FTEX = {};
function ftex(kind) {
  if (FTEX[kind]) return FTEX[kind];
  const c = document.createElement('canvas'); c.width = 128; c.height = kind === 'stream' ? 256 : 128; const g = c.getContext('2d'); g.lineJoin = g.lineCap = 'round';
  if (kind === 'heart') { g.beginPath(); g.moveTo(64, 116); g.bezierCurveTo(6, 74, 4, 22, 38, 16); g.bezierCurveTo(54, 14, 62, 28, 64, 38); g.bezierCurveTo(66, 28, 74, 14, 90, 16); g.bezierCurveTo(124, 22, 122, 74, 64, 116); g.closePath(); g.fillStyle = '#ff2e63'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#1c1c22'; g.stroke(); g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.ellipse(40, 42, 11, 7, -0.6, 0, Math.PI * 2); g.fill(); }
  else if (kind === 'spiral') { g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill(); g.lineWidth = 7; g.strokeStyle = '#1c1c22'; g.stroke(); g.beginPath(); for (let i = 0; i <= 120; i++) { const a = i * 0.21, r = 2 + i * 0.42; g[i ? 'lineTo' : 'moveTo'](64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.lineWidth = 7; g.stroke(); }
  else if (kind === 'star') { g.fillStyle = '#1c1c22'; g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.fill(); g.fillStyle = '#ffe14d'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 19 : 46; g[i ? 'lineTo' : 'moveTo'](64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.closePath(); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(88, 38, 9, 0, Math.PI * 2); g.fill(); }
  else if (kind === 'stream') { /* tiles from top to bottom: a wavy blue river of tears */ g.fillStyle = '#6cc4ff'; g.strokeStyle = '#1c1c22'; g.lineWidth = 6; const edge = (x0, ph) => { const pts = []; for (let y = 0; y <= 256; y += 8) pts.push([x0 + Math.sin((y / 256) * Math.PI * 4 + ph) * 10, y]); return pts; }; const L = edge(34, 0), R_ = edge(94, 1.3);
    g.beginPath(); L.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); [...R_].reverse().forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fill(); for (const E of [L, R_]) { g.beginPath(); E.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 5; for (const y0 of [30, 110, 190]) { g.beginPath(); g.moveTo(52, y0); g.lineTo(54, y0 + 34); g.stroke(); } }
  else if (kind === 'blines') { g.strokeStyle = '#e8435a'; g.lineWidth = 9; for (let i = 0; i < 3; i++) { const x = 30 + i * 30; g.beginPath(); g.moveTo(x + 14, 34); g.lineTo(x - 6, 94); g.stroke(); } }
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; if (kind === 'stream') { tx.wrapT = THREE.RepeatWrapping; } return (FTEX[kind] = tx);
}
function fplane(kind) { const m = new THREE.MeshBasicMaterial({ map: kind === 'stream' ? ftex(kind).clone() : ftex(kind), transparent: true, depthWrite: false }); if (kind === 'stream') { m.map.needsUpdate = true; m.map.wrapT = THREE.RepeatWrapping; } m.userData.outlineParameters = { visible: false }; return new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); }
// eyeKind: '' | 'heart' | 'spiral' | 'star'; streams / blush: 0..1. Hides the normal eyes (and lids) while doodle eyes show.
export function faceDoodles(a, P, { eyeKind = '', streams = 0, blines = 0 }, t) {
  const D = (a._fdd ||= { eyes: [], streams: [], bl: [] }); const eyes = P.eyes || []; const R = (i) => (eyes[i]?.geometry?.parameters?.radius ? eyes[i].geometry.parameters.radius * Math.max(eyes[i].scale.x, eyes[i].scale.y) : 0.03 * (P.k || 1)); /* v1.56.3 scaled eyes (Stickman ovals) */
  const get = (list, i, kind) => { if (!list[i] || list[i].userData.kind !== kind) { if (list[i]) P.face.remove(list[i]); const m = fplane(kind); m.userData.kind = kind; P.face.add(m); list[i] = m; } return list[i]; };
  eyes.forEach((e, i) => { const on = !!eyeKind; const m = on ? get(D.eyes, i, eyeKind) : D.eyes[i]; if (m) m.visible = on; if (!m) return; e.visible = !on; const lid = P.lids?.[i]; if (lid) { lid.visible = !on; if (lid.userData.shut && on) lid.userData.shut.visible = false; }
    if (!on) return; const r = R(i); const beat = eyeKind === 'heart' ? 1 + 0.12 * Math.max(0, Math.sin(t * 9)) : eyeKind === 'star' ? 1 + 0.06 * Math.sin(t * 14 + i) : 1; const sz = r * (eyeKind === 'spiral' ? 2.6 : 3.1) * beat;
    m.scale.set(sz, sz, 1); m.position.set(e.position.x, e.position.y, (e.position.z || 0) + 0.012); m.rotation.z = eyeKind === 'spiral' ? (i ? -1 : 1) * t * 7 : 0; });
  eyes.forEach((e, i) => { const on = streams > 0.05 && P.face.visible; const m = on ? get(D.streams, i, 'stream') : D.streams[i]; if (m) m.visible = on; if (!on) return; const r = R(i), H = (P.headR || 0.15) * 1.25 * streams, W = r * 1.5;
    m.scale.set(W, H, 1); m.position.set(e.position.x + (i ? 1 : -1) * r * 0.25, e.position.y - r * 0.6 - H / 2, (e.position.z || 0) + 0.011); m.material.map.repeat.set(1, Math.max(0.5, H / (W * 2))); m.material.map.offset.y = (t * 1.6) % 1; });
  eyes.forEach((e, i) => { const on = blines > 0.05 && P.face.visible; const m = on ? get(D.bl, i, 'blines') : D.bl[i]; if (m) m.visible = on; if (!on) return; const r = R(i), sz = r * 2.4; m.scale.set(sz, sz * 0.8, 1); m.position.set(e.position.x + (i ? 1 : -1) * r * 0.9, e.position.y - r * 2.1, (e.position.z || 0) + 0.01); m.material.opacity = Math.min(1, blines); });
}
