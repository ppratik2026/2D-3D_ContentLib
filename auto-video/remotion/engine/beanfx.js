// v1.80 Bean, finer: real little hands with finger shapes, soft bent arms and legs, joints that glide, a wrist that follows a moment later,
// and hands that show what the words say ("main" → own chest, "wahan" → over there, "bada" → this big …), at the moment the word is spoken.
import * as THREE from 'three';
import { mat, rrect } from './flat.js';

export const LINE = '#2a2326'; // one soft dark line for the whole Bean
const m2 = (geo, c, z) => { const m = new THREE.Mesh(geo, mat(c)); m.position.z = z; return m; };
export function merge(list) { const pos = [], idx = []; let n = 0; for (const g of list) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) pos.push(p.getX(i), p.getY(i), 0); const ix = g.index; if (ix) for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + n); else for (let i = 0; i < p.count; i++) idx.push(i + n); n += p.count; g.dispose(); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(idx); return o; }

// ---- hands: a round palm, three fingers and a thumb (thumb on the +x side, fingers towards −y) ----
export function addHand(A, R, skin, ol) {
  A.arm = true; const wr = new THREE.Group(); wr.position.y = -R * 0.45; A.end.add(wr); A.wrist = wr; const w = R * 0.6;
  const cap = (len, ang, x, y, g, wd = w) => { const q = new THREE.ShapeGeometry(rrect(wd + g * 2, len + wd + g * 2, wd / 2 + g), 6); q.translate(0, -len / 2, 0); q.rotateZ(ang); q.translate(x * R, y * R, 0); return q; };
  const make = (fs, ring, kn) => { const g = new THREE.Group(); const L = (e) => { const o = fs.map(([len, ang, x, y, wd]) => cap(len * R, ang, x, y, e, (wd || 0.6) * R)); if (ring) { const r = new THREE.RingGeometry(R * 0.24 - e, R * 0.62 + e, 20); r.translate(ring[0] * R, ring[1] * R, 0); o.push(r); } return merge(o); }; g.add(m2(L(ol), LINE, 0.0012), m2(L(0), skin, 0.0034)); if (kn) for (const x of kn) { const l = m2(new THREE.ShapeGeometry(rrect(R * 0.09, R * 0.5, R * 0.045), 3), LINE, 0.0038); l.position.set(x * R, -0.62 * R, 0.0038); g.add(l); } g.visible = false; wr.add(g); return g; };
  A.hand = new THREE.Group(); A.hand.add(m2(new THREE.CircleGeometry(R + ol, 22), LINE, 0.0011), m2(new THREE.CircleGeometry(R, 22), skin, 0.003)); wr.add(A.hand);
  A.hands = { relax: make([[0.62, -0.12, -0.52, -0.5], [0.78, 0, 0.02, -0.55], [0.66, 0.12, 0.55, -0.45], [0.5, 0.75, 0.72, 0.05]]),
    palm: make([[0.95, -0.42, -0.5, -0.5], [1.1, -0.04, 0.0, -0.6], [0.98, 0.34, 0.5, -0.5], [0.75, 1.15, 0.62, 0.05]]),
    point: make([[1.45, 0.02, 0.42, -0.5], [0.2, 0, -0.5, -0.55], [0.22, 0, -0.04, -0.62], [0.45, 0.9, 0.6, 0.1]], null, [-0.28, 0.12]),
    fist: make([[0.12, 0, -0.52, -0.5], [0.14, 0, 0, -0.6], [0.12, 0, 0.52, -0.5], [0.5, -1.2, 0.5, -0.1, 0.5]], null, [-0.27, 0.0, 0.27]),
    thumb: make([[1.15, 0.05, -0.1, -0.45, 0.66], [0.25, 1.57, 0.55, -0.45, 0.46], [0.25, 1.57, 0.6, 0.02, 0.46], [0.25, 1.57, 0.5, 0.48, 0.46]]),
    two: make([[1.35, -0.24, -0.28, -0.5], [1.35, 0.24, 0.28, -0.5], [0.4, 0.95, 0.62, 0.15]]), three: make([[1.25, -0.38, -0.45, -0.5], [1.4, 0, 0, -0.6], [1.25, 0.38, 0.45, -0.5]]),
    ok: make([[1.15, -0.35, -0.5, -0.45], [1.25, 0, -0.02, -0.6]], [0.75, -0.85]), stop: make([[1.0, -0.3, -0.52, -0.5], [1.15, 0, 0, -0.6], [1.0, 0.3, 0.52, -0.5], [0.75, 1.1, 0.62, 0.05]]),
    small: make([[0.8, 0, -0.45, -0.5, 0.55], [0.5, 1.57, -0.45, -1.35, 0.5], [0.75, 1.45, 0.3, -0.35, 0.5]]) }; }

// ---- an arm / leg as one soft shape: round at the elbow / knee, thicker above, thinner at the wrist; an optional short sleeve over it ----
const N = 60;
export function addLimb(A, { U, L, w0, w1, c, ol, sleeve = 0, sleeveC = c, z = 0 }) {
  const mk = (col, dz) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); const ix = []; for (let i = 0; i < N - 1; i++) { const a = 2 * i; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix); const m = m2(g, col, z + dz); m.frustumCulled = false; A.top.add(m); return m; };
  const disc = (col, dz) => { const m = m2(new THREE.CircleGeometry(1, 20), col, z + dz); A.top.add(m); return m; }; /* keeps a sharp elbow round */
  A._lb = { U, L, w0, w1, ol, sleeve, dl: disc(LINE, 0.0003), df: disc(c, 0.0009), seg: [A.top.children[0], A.knee.children[0]], line: mk(LINE, 0.0002), fill: mk(c, 0.0008), sl: sleeve ? mk(LINE, 0.0011) : null, sf: sleeve ? mk(sleeveC, 0.0014) : null, key: null }; }
function strip(m, P, D, tot, grow, W, q0, q1, flatEnd) { const a = m.geometry.attributes.position.array; const at = (d) => { let i = 1; while (i < P.length - 1 && D[i] < d) i++; const s = (d - D[i - 1]) / (D[i] - D[i - 1] || 1); const A_ = P[i - 1], B_ = P[i]; return [A_[0] + (B_[0] - A_[0]) * s, A_[1] + (B_[1] - A_[1]) * s, B_[0] - A_[0], B_[1] - A_[1]]; };
  const C = 9, M = N - 2 * C; const d0 = q0 * tot, d1 = q1 * tot; let nx = 1, ny = 0;
  for (let i = 0; i < N; i++) { let d, off = 0, hw; if (i < C) { const f = (Math.PI / 2) * (1 - i / C); d = d0; hw = W(q0) / 2 + grow; off = -Math.sin(f) * hw; hw *= Math.cos(f); } else if (i >= N - C) { const f = (Math.PI / 2) * ((i - (N - C) + 1) / C); d = d1; hw = W(q1) / 2 + grow; if (flatEnd) { off = grow; } else { off = Math.sin(f) * hw; hw *= Math.cos(f); } } else { d = d0 + (d1 - d0) * ((i - C) / (M - 1)); hw = W(d / tot) / 2 + grow; }
    const cl = (v) => Math.max(1e-6, Math.min(tot - 1e-6, v)), [x, y] = at(cl(d)), eps = tot * 0.022, a0 = at(cl(d - eps)), a1 = at(cl(d + eps)), tx = a1[0] - a0[0], ty = a1[1] - a0[1]; /* direction over a short stretch: a round outline, no corners */ const l = Math.hypot(tx, ty) || 1; const ux = tx / l, uy = ty / l; nx = -uy; ny = ux; const cx = x + ux * off, cy = y + uy * off; const o = i * 6; a[o] = cx + nx * hw; a[o + 1] = cy + ny * hw; a[o + 2] = 0; a[o + 3] = cx - nx * hw; a[o + 4] = cy - ny * hw; a[o + 5] = 0; }
  m.geometry.attributes.position.needsUpdate = true; }
function bendLimb(A, on) { const B = A._lb; if (!B) return; if (Math.abs(A.top.rotation.x) > 0.02 || Math.abs(A.knee.rotation.x) > 0.02 || (!A.arm && Math.abs(A.knee.rotation.z) > 2.45)) on = false; /* turned towards the camera or folded flat: the two straight parts */ for (const m of B.seg) m.visible = !on; B.fill.visible = on; B.line.visible = on; const ab = Math.abs(A.knee.rotation.z), cr = on && ab > 1.9; B.df.visible = B.dl.visible = cr; if (B.sf) B.sf.visible = B.sl.visible = on; if (!on) return;
  const k = A.knee.rotation.z, key = Math.round(k * 300); if (B.key === key) return; B.key = key; const { U, L, w0, w1 } = B; const sk = Math.sin(k), ck = Math.cos(k), r = Math.min(U, L) * 0.45 * Math.min(1, Math.abs(k) / 0.7);
  const P = [[0, 0], [0, -(U - r) * 0.5], [0, -(U - r)]]; const bx = r * sk, by = -U - r * ck, ay = -U + r; for (let j = 1; j <= 18; j++) { const q = j / 18, a = (1 - q) * (1 - q), b = 2 * q * (1 - q), c = q * q; P.push([c * bx, a * ay + b * -U + c * by]); } P.push([(bx + L * sk) / 2, (by - U - L * ck) / 2], [L * sk, -U - L * ck]);
  { const R_ = (w0 + w1) / 4, q = P[11], g = 0.99; B.df.position.x = B.dl.position.x = q[0]; B.df.position.y = B.dl.position.y = q[1]; B.df.scale.setScalar(R_ * g); B.dl.scale.setScalar(R_ * g + B.ol); }
  const D = [0]; for (let i = 1; i < P.length; i++) D.push(D[i - 1] + Math.max(1e-6, Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]))); const tot = D[D.length - 1]; const W = (q) => w0 + (w1 - w0) * q;
  strip(B.line, P, D, tot, B.ol, W, 0, 1); strip(B.fill, P, D, tot, 0, W, 0, 1); if (B.sf) { const W2 = (q) => W(q) * 1.14; strip(B.sl, P, D, tot, B.ol, W2, 0, B.sleeve, true); strip(B.sf, P, D, tot, 0, W2, 0, B.sleeve, true); } }

// ---- after the pose: limbs, wrists, cloth and a soft body ----
const UPR = new Set(['thumb', 'two', 'three', 'ok', 'stop']);
export function beanPost(a, t, st, face, gait, seat) { const P = a.parts, LF = st.life || {}, k = P.k, S = (a._bp ||= { t: null }); const dt = S.t == null ? -1 : t - S.t; if (dt !== 0) S.t = t; const snap = dt < 0 || dt > 0.25; const det = (LF.bnDetail ?? 1) > 0, soft = (LF.bnSmooth ?? 1) > 0;
  if (S.det !== det) { S.det = det; for (const m of a._det || []) m.visible = det; for (const m of a._plain || []) m.visible = !det; } if (!det && a._teeth) a._teeth.visible = false; if (!soft && a._mouthC) a._mouthC.m.visible = false; { const h = (LF.bnHands ?? 1) > 0; for (const A of [P.armF, P.armB]) if (A.wrist) A.wrist.visible = h; }
  const curve = (LF.bnCurve ?? 1) > 0; for (const A of [P.armF, P.armB, P.legF, P.legB]) bendLimb(A, curve);
  /* standing and walking: the legs come out from under the belly; sitting: the thighs are in front */
  if (!a._pet && !a._frontG) { const f = seat > 0.35 || st.lie || st.ride > 0.3 || st.pose?.kneel || st.pose?.sit; if (!(face === 0 && st.pose?.legs === 'cross')) P.legF.top.position.z = f ? 0.04 : -0.012; P.legB.top.position.z = f && face === 0 ? 0.036 : -0.03;
    const nearB = face !== 0 && !st.back && !a.shadow && !st.lie && !(st.ride > 0.3) && !st.pose?.kneel && st.pose?.sit !== 'floor' && st.pose?.legs !== 'cross' && !(f && a._cloth?.length); if (nearB) { P.legB.top.position.z = f ? 0.04 : -0.012; P.legF.top.position.z = -0.03; } /* v1.80.12 turned to a side: the leg under the near arm is the near leg — it passes in front of the other one */
    const lk = face === 0 ? 0 : nearB ? 1 : 2; if (a._fl && a._fl.lk !== lk) { a._fl.lk = lk; for (const [m, mB, mF, m2] of a._fl.leg) { m.material = lk === 2 ? mB : mF; if (m2) m2.material = lk === 1 ? mB : mF; } } }
  for (const [nm, A, sd] of [['F', P.armF, 1], ['B', P.armB, -1]]) { if (!A.wrist) continue; const w = P.body.rotation.z + A.top.rotation.z + A.knee.rotation.z; let hs = null; for (const n in A.hands) if (A.hands[n].visible) hs = n;
    for (const n of UPR) if (A.hands[n]) A.hands[n].rotation.z = n === hs ? Math.PI - w : 0;
    /* which side the thumb is on: up, or towards the body when the hand hangs / is raised in front of us. It turns over like a real wrist. */
    const dx = face === 0 ? -sd * 0.8 : 0.2, dy = face === 0 ? 0.6 : 0.97, dot = Math.cos(w) * dx + Math.sin(w) * dy; const s = (S['f' + nm] ??= dot >= 0 ? 1 : -1); if (snap) S['f' + nm] = dot >= 0 ? 1 : -1; else if (dot * s < -0.2) S['f' + nm] = -s; const tg = UPR.has(hs) ? (face === 0 ? -sd : 1) : S['f' + nm];
    const step = dt > 0 && !snap ? Math.min(1, dt * 14) : snap ? 1 : 0; const m = (S['m' + nm] = snap || S['m' + nm] == null ? tg : S['m' + nm] + (tg - S['m' + nm]) * step); A.wrist.scale.x = Math.abs(m) < 0.25 ? 0.25 * Math.sign(m || 1) : m;
    /* the hand trails a little behind a fast arm and settles */
    const q = (S['w' + nm] ||= { w, x: 0, v: 0 }); if (snap) { q.x = q.v = 0; } else if (dt > 0) { let d = w - q.w; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; const tgt = soft && !st.holdF && !st.carryF ? Math.max(-0.5, Math.min(0.5, (-d / dt) * 0.075)) : 0; const n = Math.ceil(dt / 0.006), h = dt / n; for (let i = 0; i < n; i++) { q.v += (380 * (tgt - q.x) - 26 * q.v) * h; q.x += q.v * h; } } q.w = w; A.wrist.rotation.z = q.x * (hs === 'point' ? 0.4 : 1); }
  if (P.deco) P.deco.position.x = face === 0 ? 0 : P.beanG.W * 0.13;
  if (!st.lie) for (const c of a._cloth || []) c.g.rotation.z -= P.body.rotation.z * 0.8; /* long clothes hang straight down when the person leans */
  { const y = P.body.position.y, q = (S.y ||= { x: y, v: 0 }); if (snap) { q.x = y; q.v = 0; } else if (dt > 0) { const n = Math.ceil(dt / 0.006), h = dt / n; for (let i = 0; i < n; i++) { q.v += (520 * (y - q.x) - 24 * q.v) * h; q.x += q.v * h; } } const e = soft && !st.lie ? Math.max(-0.045, Math.min(0.045, ((y - q.x) * 1.5) / k)) * (LF.squash ?? 1) : 0; a.o.scale.y *= 1 + e; a.o.scale.x *= 1 - e * 0.7; } } /* the soft body gives a little on every step, when it lands and when it sits down */

