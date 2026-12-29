// "Flat 2D Explainer" characters, drawn in code: big round head, dot eyes that blink, a mouth that talks,
// a pill body, stick arms and legs with round hands — like YouTube explainer cartoons. Outfits come from the role
// (police, judge, lawyer, doctor, waiter, thief …). Arms use 2-bone IK, so hands really reach a cup, a mouth or a hand.
// The object is shaped like the 3D actors (o, height, hipY, bones.Head / RightHand …) so the stage can use it the same way.
import * as THREE from 'three';
import { armTarget, faceFx, DOODLE_ADD, POSE_PRESETS } from './pose.js';
import { setMarks, faceDoodles } from './marks.js';
import { actingOf, saccade } from './acting.js';

export { hash, mat, INK, shade, rrect, outlined, circle, pill, bar, addPattern, patOpt };
const SKINS = ['#f1c79a', '#e5b07e', '#d79d6c', '#f6d2b0', '#c98d5e', '#eab98c'];
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967295; };
const mat = (c) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c), side: THREE.DoubleSide }); m.userData.outlineParameters = { visible: false }; return m; };
const INK = '#16161c';
const shade = (c, k = 0.72) => { const x = new THREE.Color(c); x.multiplyScalar(k); return '#' + x.getHexString(); }; // far-side limbs are a little darker

function rrect(w, h, r) { const s = new THREE.Shape(); const x = -w / 2, y = -h / 2; r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
// a filled shape with a dark outline behind it
function outlined(geoFill, geoLine, color, z = 0) { const g = new THREE.Group(); const line = new THREE.Mesh(geoLine, mat(INK)); line.position.z = z - 0.002; const fill = new THREE.Mesh(geoFill, mat(color)); fill.position.z = z; g.add(line, fill); g.userData.fill = fill; return g; }
const circle = (r, color, ow = 0.018, z = 0) => outlined(new THREE.CircleGeometry(r, 40), new THREE.CircleGeometry(r + ow, 40), color, z);
const pill = (w, h, color, ow = 0.018, z = 0, r = null) => outlined(new THREE.ShapeGeometry(rrect(w, h, r ?? Math.min(w, h) / 2), 10), new THREE.ShapeGeometry(rrect(w + ow * 2, h + ow * 2, (r ?? Math.min(w, h) / 2) + ow), 10), color, z);
const PAT = {}; /* v1.54.29 cloth patterns: a small tile multiplied with the cloth colour; UVs of the shapes are in world units */
function patTex(p) { if (PAT[p] !== undefined) return PAT[p]; if (typeof document === 'undefined') return (PAT[p] = null); const N = 64, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d'); x.fillStyle = ['bandhani', 'stars'].includes(p) ? '#9a9a9a' : '#fff'; x.fillRect(0, 0, N, N); x.fillStyle = 'rgba(0,0,0,0.32)'; /* v1.58 light motifs sit on a slightly darker cloth so they show */
  if (p === 'stripes') x.fillRect(0, 0, N * 0.35, N); else if (p === 'hstripes') x.fillRect(0, 0, N, N * 0.35);
  else if (p === 'checks') { x.fillRect(0, 0, N * 0.5, N); x.fillRect(0, 0, N, N * 0.5); x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(0, 0, N * 0.5, N * 0.5); }
  else if (p === 'dots') { x.beginPath(); x.arc(N * 0.25, N * 0.25, N * 0.13, 0, 7); x.arc(N * 0.75, N * 0.75, N * 0.13, 0, 7); x.fill(); }
  else if (p === 'jeans') { x.fillStyle = 'rgba(255,255,255,0)'; for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(0,0,0,${0.05 + ((i * 37) % 11) / 90})`; x.fillRect((i * 29) % N, (i * 53) % N, 2, 5); } x.fillStyle = 'rgba(0,0,0,0.12)'; for (let i = 0; i < N; i += 6) x.fillRect(i, 0, 1, N); }
  else if (p === 'flowers') { const fl = (cx, cy, r) => { for (let k = 0; k < 5; k++) { const a = k * 1.2566; x.beginPath(); x.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, r * 0.72, 0, 7); x.fill(); } x.fillStyle = 'rgba(255,255,255,0.9)'; x.beginPath(); x.arc(cx, cy, r * 0.55, 0, 7); x.fill(); x.fillStyle = 'rgba(0,0,0,0.32)'; }; fl(N * 0.27, N * 0.27, N * 0.08); fl(N * 0.77, N * 0.72, N * 0.08); } /* v1.58 more cloth patterns */
  else if (p === 'gingham') { x.fillStyle = 'rgba(0,0,0,0.2)'; for (let i = 0; i < 4; i++) { x.fillRect(i * N / 4, 0, N / 8, N); x.fillRect(0, i * N / 4, N, N / 8); } x.fillStyle = 'rgba(0,0,0,0.2)'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) x.fillRect(i * N / 4, j * N / 4, N / 8, N / 8); }
  else if (p === 'plaid') { x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(0, N * 0.1, N, N * 0.3); x.fillRect(N * 0.1, 0, N * 0.3, N); x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(0, N * 0.68, N, N * 0.05); x.fillRect(N * 0.68, 0, N * 0.05, N); x.fillStyle = 'rgba(255,255,255,0.5)'; x.fillRect(0, N * 0.84, N, N * 0.025); x.fillRect(N * 0.84, 0, N * 0.025, N); }
  else if (p === 'bandhani') { x.fillStyle = '#fff'; const pts = [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75], [0, 0.5], [0.5, 0], [1, 0.5], [0.5, 1]]; for (const [u, v] of pts) { x.beginPath(); x.arc(u * N, v * N, N * 0.062, 0, 7); x.fill(); } x.fillStyle = 'rgba(0,0,0,0.25)'; for (const [u, v] of pts) { x.beginPath(); x.arc(u * N, v * N, N * 0.022, 0, 7); x.fill(); } }
  else if (p === 'diamonds') { x.beginPath(); x.moveTo(N / 2, 0); x.lineTo(N, N / 2); x.lineTo(N / 2, N); x.lineTo(0, N / 2); x.closePath(); x.fill(); x.strokeStyle = 'rgba(255,255,255,0.6)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, 0); x.lineTo(N, N); x.moveTo(N, 0); x.lineTo(0, N); x.stroke(); }
  else if (p === 'zigzag') { x.strokeStyle = 'rgba(0,0,0,0.34)'; x.lineWidth = N * 0.1; for (const y0 of [N * 0.25, N * 0.75]) { x.beginPath(); x.moveTo(-N * 0.25, y0 + N * 0.12); for (let k = 0; k <= 4; k++) x.lineTo(k * N / 4, y0 + (k % 2 ? -1 : 1) * N * 0.12); x.stroke(); } }
  else if (p === 'leaves') { const lf = (cx, cy, a) => { x.save(); x.translate(cx, cy); x.rotate(a); x.beginPath(); x.ellipse(0, 0, N * 0.13, N * 0.05, 0, 0, 7); x.fill(); x.restore(); }; lf(N * 0.28, N * 0.3, 0.7); lf(N * 0.75, N * 0.72, -0.6); lf(N * 0.78, N * 0.22, 2.2); lf(N * 0.22, N * 0.8, -2.4); }
  else if (p === 'stars') { const st = (cx, cy, r) => { x.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.closePath(); x.fill(); }; x.fillStyle = '#fff'; st(N * 0.27, N * 0.3, N * 0.17); st(N * 0.76, N * 0.75, N * 0.17); }
  else return (PAT[p] = null);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return (PAT[p] = t); }
const PAT_SIZE = { flowers: 2.4, leaves: 2.4, stars: 2.2, bandhani: 1.7, diamonds: 1.4, zigzag: 1.5, plaid: 2.2 }; /* v1.58 motifs need a bigger tile to read */
// v1.58.1 a pattern in its own colour: the tile is painted in the cloth colour with the design in the chosen colour (the mesh then shows the tile as it is)
const hexRGB = (h) => { const s = String(h || '').replace('#', ''); return s.length === 6 ? [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)) : null; };
function patTex2(p, cloth, c2) { const key = p + '|' + cloth + '|' + c2; if (PAT[key] !== undefined) return PAT[key]; const base = patTex(p); const A = hexRGB(cloth), B = hexRGB(c2); if (!base || !A || !B) return (PAT[key] = null);
  const src = base.image, N = src.width, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d'); x.drawImage(src, 0, 0); const im = x.getImageData(0, 0, N, N), d = im.data;
  const L = new Float32Array(N * N), hist = new Map(); for (let i = 0; i < N * N; i++) { const l = Math.round((d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3); L[i] = l; hist.set(l, (hist.get(l) || 0) + 1); }
  let bg = 255, bc = -1; for (const [l, c] of hist) if (c > bc) { bc = c; bg = l; } let mx = 1; for (let i = 0; i < N * N; i++) mx = Math.max(mx, Math.abs(L[i] - bg));
  for (let i = 0; i < N * N; i++) { const w = Math.abs(L[i] - bg) / mx; for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.round(A[k] * (1 - w) + B[k] * w); d[i * 4 + 3] = 255; } x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return (PAT[key] = t); }
function addPattern(root, p, per, skip, opt = {}) { const t = p && p !== 'none' ? patTex(p) : null; if (!t) return; const sz = (PAT_SIZE[p] || 1) * (Number(opt.size) || 1);
  root.traverse((m) => { if (!m.isMesh || !m.material || (skip && skip(m))) return; let tt = null; if (opt.color) { const t2 = patTex2(p, '#' + m.material.color.getHexString(), opt.color); if (t2) { tt = t2.clone(); m.material.color.set('#ffffff'); } } tt ||= t.clone(); tt.needsUpdate = true; tt.repeat.set(1 / (per * sz), 1 / (per * sz)); m.material.map = tt; m.material.needsUpdate = true; }); }
const patOpt = (ch, part) => ({ color: /^#[0-9a-f]{6}$/i.test(ch?.[part + '_pattern_color'] || '') ? ch[part + '_pattern_color'] : null, size: { small: 0.6, big: 1.6 }[ch?.pattern_size] || 1 });
const bar = (w, h, color, z = 0) => { const m = new THREE.Mesh(new THREE.ShapeGeometry(rrect(w, h, Math.min(w, h) / 2), 6), mat(color)); m.position.z = z; return m; };

function outfit(ch) { // colours and extras from the role
  const r = `${ch.role || ''} ${ch.name || ''}`.toLowerCase();
  const o = { top: ch.top_color || '#3a6ea5', legs: INK, coat: null, cap: null, stripes: null, vest: null, bow: null, bands: false, robe: false, badge: false, belt: false, glasses: false, mask: false, apron: null };
  if (/police|inspector|constable|havaldar|si\b|sub-inspector|officer/.test(r)) Object.assign(o, { top: '#b59a63', legs: '#8c7548', cap: '#8c7548', badge: true, belt: true });
  else if (/judge|magistrate|jaj/.test(r)) Object.assign(o, { top: '#1c1c22', robe: true, bands: true, glasses: true });
  else if (/lawyer|advocate|vakil/.test(r)) Object.assign(o, { top: '#f4f4f2', coat: '#1c1c22', bands: true, legs: '#2b2b30' });
  else if (/doctor|nurse/.test(r)) Object.assign(o, { coat: '#f7f7f5' });
  else if (/waiter|server|barista/.test(r)) Object.assign(o, { top: '#f7f7f5', vest: '#2b3a55', bow: '#c0283a' });
  else if (/thief|chor|pickpocket|robber|criminal|accused/.test(r)) Object.assign(o, { top: '#2b2b30', stripes: '#e9e9ee', cap: '#2b2b30', mask: true });
  else if (/teacher|professor|clerk|scientist/.test(r)) o.glasses = true;
  if (ch.age === 'old') o.glasses = o.glasses || hash(ch.id) > 0.5;
  // designer (v1.24): explicit outfit / accessories
  const of = ch.outfit; if (of && of !== 'auto') { Object.assign(o, { coat: null, vest: null, stripes: null, robe: false, bands: false, badge: false, belt: false, bow: null, kurta: false, legs: INK });
    if (of === 'coat') o.coat = ch.coat_color || '#1c1c22'; if (of === 'vest') { o.vest = ch.coat_color || '#2b3a55'; } if (of === 'stripes') o.stripes = ch.coat_color || '#e9e9ee'; if (of === 'police') Object.assign(o, { top: '#b59a63', legs: '#8c7548', badge: true, belt: true, cap: o.cap ?? '#8c7548' });
    if (of === 'robe') Object.assign(o, { robe: true, bands: true }); if (of === 'kurta') o.kurta = true; if (of === 'apron') o.apron = ch.coat_color || '#f4f1ea'; if (of === 'jacket') o.coat = ch.coat_color || '#3d4f6e'; }
  if (ch.top_color) o.top = ch.top_color;
  { const IN = ch.stick_clothes, hx = (v) => (/^#[0-9a-f]{6}$/i.test(v || '') && !/^#(1c1c22|2f3a4f)$/i.test(v) ? v : null); /* v1.67.1 Indian clothes in Flat 2D too (the same choice as the Stickman) */
    if (['kurta', 'kurta_long', 'salwar', 'nehru', 'dhoti'].includes(IN)) Object.assign(o, { kurta: true, coat: null, vest: null, stripes: null });
    if (IN === 'sherwani' || IN === 'bandhgala') Object.assign(o, { top: hx(ch.coat_color) || (IN === 'sherwani' ? '#f1e3c4' : '#2b2f45'), coat: null, vest: null, stripes: null, _coatTop: true });
    if (IN === 'nehru') o.vest = hx(ch.coat_color) || '#5b3a29';
    if (IN === 'school_boy' || IN === 'school_girl') o._school = true;
    const LG = { salwar: '#f3e6c8', sherwani: '#f4efe2', kurta_long: '#f4efe2', nehru: '#f4efe2', kurta: '#f4efe2', dhoti: '#f4f1e8', school_boy: '#24345a', school_girl: '#24345a', bandhgala: '#2b2f45' }[IN]; if (LG) o.legs = LG;
    if (o._coatTop) o.top = hx(ch.coat_color) || (IN === 'sherwani' ? '#f1e3c4' : '#2b2f45'); if (o._school && !(ch.top_color && ch.top_color !== '#3a6ea5')) o.top = '#f4f4f4'; }
  if (ch.glasses) o.glasses = ch.glasses === 'none' ? false : ch.glasses; if (ch.hat) o.cap = ch.hat === 'cap' ? ch.hat_color || '#c0283a' : null; if (ch.tie && ch.tie !== 'none') o.bow = ch.tie === 'bow' ? ch.tie_color || '#c0283a' : null;
  return o;
}

// v1.29 walking styles (2D): step length, foot lift, arm swing, lean, sway, bounce, head, crouch…
export const WALK_STYLES = {
  normal: { label: '🚶 Normal' },
  stroll: { label: '🌿 Relaxed stroll', step: 0.85, swing: 0.6, lean: -0.02 },
  brisk: { label: '⚡ Fast / in a hurry', step: 1.25, swing: 1.6, lean: 0.09, lift: 1.2 },
  sneak: { label: '🤫 Sneaking (tiptoe)', step: 0.7, lift: 2.4, crouch: 0.35, lean: 0.12, hands: 'front' },
  march: { label: '🎖 March (soldier)', step: 1.0, lift: 2.8, swing: 2.0, stiff: true, lean: -0.03 },
  swagger: { label: '😎 Swagger (cool)', step: 0.95, swing: 0.35, sway: 0.07, headBob: 1, lean: -0.06 },
  proud: { label: '🦚 Proud (chest out)', step: 1.0, swing: 0.8, lean: -0.1 },
  tired: { label: '😩 Tired / old', step: 0.65, lift: 0.5, swing: 0.25, lean: 0.2, headDown: 0.3, crouch: 0.12 },
  kid: { label: '🧒 Kid (quick, bouncy)', step: 0.75, lift: 1.7, hop: 1.8, swing: 1.3, lean: 0.02, headBob: 0.6 },
  sad: { label: '😔 Sad (head down)', step: 0.75, swing: 0.2, headDown: 0.45, lean: 0.06 },
  happy: { label: '😄 Happy bounce', step: 1.0, swing: 1.3, hop: 1, lift: 1.5 },
  skip: { label: '🤸 Skipping', step: 1.1, lift: 2.6, hop: 1.8, swing: 1.6 },
  limp: { label: '🦵 Limping', step: 0.7, limp: 1, swing: 0.4, lean: 0.05 },
  wobbly: { label: '🥴 Wobbly (dizzy)', step: 0.8, wobble: 1, sway: 0.1, swing: 0.9 },
  catwalk: { label: '💃 Catwalk (model)', step: 1.05, sway: 0.05, swing: 0.7, lean: -0.05, headBob: 0.5 },
  robot: { label: '🤖 Robot', step: 0.8, stiff: true, swing: 1.4, lift: 1.4, jerk: 1 },
  scared: { label: '😨 Scared (looks around)', step: 0.8, crouch: 0.2, hands: 'chest', look: 1, lean: 0.08 },
  angry: { label: '😠 Angry stomp', step: 1.1, lift: 2.0, swing: 1.4, lean: 0.12, stiff: true },
  thinking: { label: '🤔 Thinking (hands behind)', step: 0.7, swing: 0, hands: 'back', headDown: 0.15 },
  elder: { label: '👴 Buzurg (slow, with stick)', step: 0.5, lift: 0.4, swing: 0.15, lean: 0.12, headDown: 0.12, crouch: 0.06, sway: 0.03, cane: true },
  waddle: { label: '🐧 Waddle (penguin)', step: 0.5, lift: 0.55, swing: 0.25, sway: 0.16, waddle: 1 },
  cartoon_run: { label: '🌀 Cartoon run (wheel legs)', step: 0.55, lift: 1.4, swing: 2.4, lean: 0.28, wheel: 1 } };
export function createFlatActor(scene, ch, tex) { if (ch && ch.age === 'baby') ch = { ...ch, age: 'child' }; /* v1.54.53 a baby is drawn as a small child in the flat style */
  const kid = ch.age === 'child', old = ch.age === 'old', fem = ch.gender === 'female';
  const H = (kid ? 1.15 : old ? 1.55 : fem ? 1.6 : 1.68) * Math.max(0.6, Math.min(1.4, Number(ch.size) || 1)); const k = H / 1.68; /* size: user height adjust */ const O = outfit(ch);
  const skin = /^#[0-9a-f]{6}$/i.test(ch.skin_color || '') ? ch.skin_color : SKINS[Math.floor(hash(ch.id + 'skin') * SKINS.length)]; const hairC = old ? '#d9d9de' : ch.hair_color || '#1c1612';
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body); // body: bob / lean / sit offset
  const legLen = 0.56 * k, thigh = legLen * 0.5, shin = legLen * 0.5, armU = 0.25 * k, armL = 0.24 * k, torsoH = 0.5 * k, torsoW = 0.36 * k * Math.max(0.75, Math.min(1.35, Number(ch.width) || 1)) /* v1.54.16 body width: slim … heavy */, headR = 0.235 * k * (kid ? 1.1 : 1);
  const hipY = legLen, chestY = hipY + torsoH, headY = chestY + headR * 0.82;
  const a = { flat: true, o: root, height: H, hipY, bones: {}, face: [], hasLipSync: true, ch, id: ch.id, H, legLen, _step: O.robe || (fem && /saree|sari|lehenga|ghaghra/i.test(`${ch.look || ''} ${ch.role || ''} ${ch.outfit || ''}`)) ? 0.72 : 1 }; /* long dress: shorter steps */
  // legs (back leg first, behind the body)
  const mkLimb = (len1, len2, w, color, z, handColor, foot) => { const top = new THREE.Group(); top.position.z = z; const up = bar(w, len1 + w, color); up.position.y = -len1 / 2; top.add(up);
    const knee = new THREE.Group(); knee.position.y = -len1; top.add(knee); const lo = bar(w, len2 + w, color); lo.position.y = -len2 / 2; knee.add(lo); const end = new THREE.Group(); end.position.y = -len2; knee.add(end);
    if (foot) { const f = pill(0.13 * k, 0.07 * k, ch.shoes_color || INK, 0.0, 0.001, 0.03 * k); f.position.set(0.035 * k, -0.015, 0); end.add(f); } else { const hnd = circle(0.045 * k, handColor, 0.014, 0.002); end.add(hnd); }
    return { top, knee, end }; };
  const userLeg = /^#[0-9a-f]{6}$/i.test(ch.bottom_color || '') && !/^#(2f3a4f|2b2b30)$/i.test(ch.bottom_color); /* v1.54.29 a pants colour picked in the designer always wins (it was ignored for women and outfits) */
  const legColor = O.robe ? INK : userLeg ? ch.bottom_color : O.legs !== INK ? O.legs : fem ? '#3b3b48' : ch.bottom_color || '#2f3a4f'; const lw = 0.068 * k;
  const legB = mkLimb(thigh, shin, lw, shade(legColor, 0.68), -0.03, null, true), legF = mkLimb(thigh, shin, lw, legColor, 0.03, null, true);
  legB.top.position.set(-0.05 * k, hipY, -0.03); legF.top.position.set(0.05 * k, hipY, 0.03); body.add(legB.top, legF.top);
  if (!O.robe && ch.bottom_pattern && ch.bottom_pattern !== 'none') { const sc = new THREE.Color(ch.shoes_color || INK); for (const L of [legB, legF]) addPattern(L.top, ch.bottom_pattern, 0.055 * k, (m) => m.material.color.equals(sc), patOpt(ch, 'bottom')); } /* v1.54.29 pants pattern */
  const armW = 0.056 * k; const sleeve = O.coat || O.top;
  const armB = mkLimb(armU, armL, armW, O.robe ? INK : INK, -0.05, skin, false), armF = mkLimb(armU, armL, armW, INK, 0.06, skin, false);
  for (const arm of [armB, armF]) { arm.hand = arm.end.children[0]; arm.hands = {}; const fing = (len, ang, x = 0, wd = 0.024) => { const g = new THREE.Group(); g.rotation.z = ang; const f = pill(wd * k, len, skin, 0.012, -0.001); f.position.set(x, -len / 2 - 0.02 * k, 0); g.add(f); return g; }; /* v1.54.16 hand shapes */
    const palm = new THREE.Group(); [-0.45, -0.15, 0.15, 0.45].forEach((an, i) => palm.add(fing(i === 0 || i === 3 ? 0.062 * k : 0.075 * k, an))); palm.add(fing(0.05 * k, 1.25)); const point = new THREE.Group(); point.add(fing(0.085 * k, 0), fing(0.04 * k, 1.0));
    const thumb = new THREE.Group(); const th = fing(0.085 * k, 0, 0, 0.034); thumb.add(th); thumb.userData.th = th;
    /* v1.54.20 more finger shapes: V sign, three fingers, OK sign, open palm held up (stop) */ const two = new THREE.Group(); two.add(fing(0.09 * k, -0.22), fing(0.09 * k, 0.22), fing(0.04 * k, 1.1));
    const three = new THREE.Group(); three.add(fing(0.085 * k, -0.32), fing(0.09 * k, 0), fing(0.085 * k, 0.32), fing(0.04 * k, 1.15));
    const ok = new THREE.Group(); { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03 * k, 0.011 * k, 6, 16), new THREE.MeshBasicMaterial({ color: INK })); ring.position.set(-0.035 * k, -0.04 * k, 0.002); ok.add(ring, fing(0.075 * k, 0.1), fing(0.08 * k, 0.35), fing(0.07 * k, 0.6)); }
    const stop = new THREE.Group(); [-0.38, -0.13, 0.13, 0.38].forEach((an, i) => stop.add(fing(i === 0 || i === 3 ? 0.075 * k : 0.09 * k, an, 0, 0.027))); stop.add(fing(0.06 * k, 1.3, 0, 0.027));
    for (const [n, g] of Object.entries({ palm, point, thumb, two, three, ok, stop })) { g.visible = false; arm.end.add(g); arm.hands[n] = g; } }
  const shX = torsoW * 0.42; armB.top.position.set(-shX, chestY - 0.06 * k, -0.05); armF.top.position.set(shX, chestY - 0.06 * k, 0.06); body.add(armB.top, armF.top);
  // sleeves (short coloured part at the shoulder)
  for (const arm of [armB, armF]) { const sl = bar(armW * 2.1, armU * 0.55, arm === armB ? shade(sleeve, 0.8) : sleeve, 0.003); sl.position.y = -armU * 0.25; arm.top.add(sl); }
  // torso
  const torso = new THREE.Group(); torso.position.set(0, hipY + torsoH / 2 - 0.01, 0); body.add(torso);
  const tH = O.robe ? torsoH + legLen * 0.55 : O.kurta ? torsoH + legLen * 0.32 : torsoH; const tY = O.robe ? -legLen * 0.27 : O.kurta ? -legLen * 0.16 : 0;
  const t0 = pill(torsoW, tH, O.coat || O.top, 0.02, 0, torsoW * 0.45); t0.position.y = tY; torso.add(t0); if (ch.top_pattern && ch.top_pattern !== 'none') addPattern(t0, ch.top_pattern, 0.07 * k, (m) => m.material.color.equals(new THREE.Color(INK)), patOpt(ch, 'top')); /* v1.54.29 shirt pattern */
  const deco = new THREE.Group(); torso.add(deco); const torsoMain = torso; { const torso = deco; // front details (hidden in back view)
  if (O.stripes) for (let i = 0; i < 5; i++) { const s = bar(torsoW * 0.92, 0.035 * k, O.stripes, 0.004); s.position.y = -tH / 2 + 0.08 * k + i * 0.08 * k; torso.add(s); }
  if (O.coat) { const inner = pill(torsoW * 0.36, tH * 0.92, O.top, 0.01, 0.005, 0.05); inner.position.y = 0.01; torso.add(inner); }
  if (O.vest) { const v = pill(torsoW * 0.82, tH * 0.72, O.vest, 0.01, 0.006, 0.08); v.position.y = -0.04; torso.add(v); const shirt = bar(torsoW * 0.18, tH * 0.7, O.top, 0.008); shirt.position.y = -0.03; torso.add(shirt); }
  if (O.bow) { const b1 = circle(0.028 * k, O.bow, 0.008, 0.01); b1.position.set(-0.03 * k, tH / 2 - 0.05 * k, 0); const b2 = circle(0.028 * k, O.bow, 0.008, 0.01); b2.position.set(0.03 * k, tH / 2 - 0.05 * k, 0); torso.add(b1, b2); }
  if (O.bands) { for (const dx of [-0.018, 0.018]) { const b = bar(0.03 * k, 0.11 * k, '#f7f7f5', 0.01); b.position.set(dx * k, tH / 2 - 0.08 * k + tY, 0); torso.add(b); } }
  if (O.badge) { const b = circle(0.025 * k, '#e8b923', 0.006, 0.01); b.position.set(-torsoW * 0.22, tH * 0.2, 0); torso.add(b); }
  if (ch.tie === 'tie') { const tc = ch.tie_color || '#c0283a'; const knot = pill(0.05 * k, 0.04 * k, tc, 0.006, 0.012); knot.position.y = tH / 2 - 0.05 * k + tY; torso.add(knot); const tl_ = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[-0.022, 0], [0.022, 0], [0.03, -0.2], [0, -0.24], [-0.03, -0.2]].map(([x, y]) => new THREE.Vector2(x * k, y * k)))), mat(tc)); tl_.position.set(0, tH / 2 - 0.07 * k + tY, 0.011); torso.add(tl_); (a._sw ||= []).push([tl_, 1.0]); }
  if (O.apron) { const ap = pill(torsoW * 0.8, tH * 0.85 + legLen * 0.25, O.apron, 0.01, 0.009, 0.05); ap.position.y = -0.08 * k; torso.add(ap); }
  if (O.belt) { const b = bar(torsoW, 0.04 * k, '#3a2b1c', 0.007); b.position.y = -tH / 2 + 0.06 * k; torso.add(b); }
  if (!O.robe && !O.coat && !O.vest && !O.stripes && !O.badge) { const v = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[-0.05, 0], [0, -0.08], [0.05, 0], [0.04, 0], [0, -0.06], [-0.04, 0]].map(([x, y]) => new THREE.Vector2(x * k, y * k)))), mat(INK)); v.position.set(0, tH / 2 - 0.01, 0.006); torso.add(v); }
  if (fem && !O.robe && !O.coat && ch.age !== 'child' && ch.dupatta !== 'no' && !O._school && !['lehenga', 'salwar', 'anarkali'].includes(ch.stick_clothes)) { const dup = bar(0.05 * k, tH * 0.95, ch.dupatta_color || ch.bottom_color || '#f2c418', 0.008); dup.rotation.z = 0.55; dup.userData.r0 = 0.55; dup.position.set(0.02, 0.02, 0); torso.add(dup); (a._sw ||= []).push([dup, 0.35]); (a._dupMs ||= []).push(dup); }
  if (fem && ch.age !== 'child' && (ch.stick_clothes === 'saree' || /saree|sari/i.test(`${ch.look || ''} ${ch.role || ''} ${ch.outfit || ''}`))) { const pg = new THREE.Group(); pg.position.set(-torsoW * 0.38, tH / 2 - 0.03 * k + tY, -0.012); pg.rotation.z = -0.22; pg.userData.r0 = -0.22; const pl = pill(0.075 * k, tH * 0.85, ch.bottom_color || '#e0457b', 0.006, 0, 0.03 * k); pl.position.y = -tH * 0.42; pg.add(pl); torsoMain.add(pg); (a._sw ||= []).push([pg, 1.25]); a._pallu = pg; } /* v1.54.17 saree pallu flows behind */
  if (ch.shawl && ch.shawl !== 'no') { const sc_ = /^#[0-9a-f]{6}$/i.test(ch.shawl_color || '') ? ch.shawl_color : '#8d6e63'; const sh = pill(torsoW * 1.24, torsoH * 0.42, sc_, 0.016, 0.047, torsoH * 0.18); sh.position.y = torsoH / 2 - torsoH * 0.16; torsoMain.add(sh); const en = pill(0.075 * k, torsoH * 0.72, shade(sc_, 0.88), 0.014, 0.0475, 0.03 * k); en.position.set(torsoW * 0.22, torsoH / 2 - torsoH * 0.48, 0); torsoMain.add(en); for (let i = 0; i < 4; i++) { const fr = bar(0.006 * k, 0.04 * k, shade(sc_, 0.7), 0.0478); fr.position.set(torsoW * 0.22 + (i - 1.5) * 0.016 * k, torsoH / 2 - torsoH * 0.86, 0); torsoMain.add(fr); } } /* v1.68.2 winter shawl over the shoulders */
  }
  // head
  const head = new THREE.Group(); head.position.set(0, headY, 0.08); body.add(head);
  const back = new THREE.Group(); head.add(back); // hair behind the head (long hair / bun)
  if (fem && !kid) { const hb = pill(headR * 2.15, headR * (old ? 2.1 : 2.7), hairC, 0.018, -0.02, headR); hb.position.y = old ? -0.02 : -headR * 0.38; back.add(hb); }
  if (fem && (kid || old)) { const bun = circle(headR * 0.42, hairC, 0.015, -0.025); bun.position.set(-headR * 0.75, headR * 0.6, 0); back.add(bun); }
  const skull = circle(headR, skin, 0.022, 0); head.add(skull);
  const face = new THREE.Group(); face.position.z = 0.01; head.add(face);
  const nose = circle(headR * 0.16, skin, 0.014, -0.004); nose.position.set(headR * 0.97, -headR * 0.05, 0); nose.visible = false; head.add(nose); a._nose = nose; // shows only in side view
  const eyes = [], lids = []; for (const dx of [-0.38, 0.38]) { const e = new THREE.Mesh(new THREE.CircleGeometry(0.03 * k, 18), mat(INK)); e.position.set(dx * headR, 0.04 * k, 0.004); face.add(e); eyes.push(e);
    const lid = new THREE.Mesh(new THREE.PlaneGeometry(0.075 * k, 0.07 * k), mat(skin)); lid.position.set(dx * headR, 0.075 * k, 0.006); lid.scale.y = 0.01; face.add(lid); lids.push(lid);
    const shut = new THREE.Mesh(new THREE.TorusGeometry(0.032 * k, 0.007 * k, 6, 16, Math.PI * 0.85), mat(INK)); shut.visible = false; face.add(shut); lid.userData.shut = shut; /* v1.54.50 closed eyes show as a line (laughing / sleepy / blink), not an empty face */ }
  const brows = [-0.38, 0.38].map((dx) => { const b = bar(0.07 * k, 0.016 * k, INK, 0.007); b.position.set(dx * headR, 0.115 * k, 0); face.add(b); return b; });
  const cheeks = []; for (const dx of [-0.6, 0.6]) { const c = new THREE.Mesh(new THREE.CircleGeometry(0.032 * k, 14), new THREE.MeshBasicMaterial({ color: 0xff8a8a, transparent: true, opacity: 0.45 })); c.material.userData.outlineParameters = { visible: false }; c.position.set(dx * headR, -0.035 * k, 0.003); face.add(c); cheeks.push(c); }
  // v1.26 face extras: tears, sweat drop, anger mark (shown by poses / expressions)
  const fxMat = (c, o = 1) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c), transparent: o < 1, opacity: o }); m.userData.outlineParameters = { visible: false }; return m; };
  const drop = (r, c) => { const s = new THREE.Shape(); s.moveTo(0, r * 1.9); s.quadraticCurveTo(r * 1.05, r * 0.2, r * 0.9, -r * 0.3); s.absarc(0, -r * 0.3, r * 0.9, 0, Math.PI, true); s.quadraticCurveTo(-r * 1.05, r * 0.2, 0, r * 1.9); return new THREE.Mesh(new THREE.ShapeGeometry(s, 12), fxMat(c, 0.92)); };
  const tears = [-0.38, 0.38].map((dx) => { const d = drop(0.02 * k, '#6fc3ff'); d.position.set(dx * headR, -0.01 * k, 0.009); d.visible = false; face.add(d); return d; });
  const sweat = drop(0.035 * k, '#8fd3ff'); sweat.position.set(headR * 0.8, headR * 0.55, 0.03); sweat.visible = false; head.add(sweat);
  const anger = new THREE.Group(); for (let i = 0; i < 4; i++) { const v = bar(0.075 * k, 0.018 * k, '#e0242c', 0); v.rotation.z = (i * Math.PI) / 2 + Math.PI / 4; v.position.set(Math.cos((i * Math.PI) / 2) * 0.03 * k, Math.sin((i * Math.PI) / 2) * 0.03 * k, 0); anger.add(v); } anger.position.set(headR * 0.7, headR * 0.85, 0.035); anger.visible = false; head.add(anger);
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.045 * k, 0.009 * k, 6, 18, Math.PI * 0.9), mat(INK)); smile.rotation.z = Math.PI * 1.05; smile.position.set(0, -0.055 * k, 0.006); face.add(smile);
  const mouthO = new THREE.Group(); mouthO.position.set(0, -0.085 * k, 0.006); face.add(mouthO); const mo = new THREE.Mesh(new THREE.CircleGeometry(0.04 * k, 20), mat('#3a1416')); const tongue = new THREE.Mesh(new THREE.CircleGeometry(0.022 * k, 14), mat('#e05a6a')); tongue.position.set(0, -0.015 * k, 0.001); mouthO.add(mo, tongue); { const teeth = new THREE.Mesh(new THREE.PlaneGeometry(0.06 * k, 0.014 * k), mat('#ffffff')); teeth.position.set(0, 0.024 * k, 0.0015); mouthO.add(teeth); a._teeth = teeth; }
  const beardK = ch.beard || 'auto'; if (beardK === 'beard' || beardK === 'stubble') { const bd = new THREE.Mesh(new THREE.CircleGeometry(headR * 0.95, 32, Math.PI * 1.08, Math.PI * 0.84), new THREE.MeshBasicMaterial({ color: new THREE.Color(old ? '#d9d9de' : hairC), transparent: beardK === 'stubble', opacity: beardK === 'stubble' ? 0.35 : 1 })); bd.material.userData.outlineParameters = { visible: false }; bd.position.set(0, -headR * 0.05, 0.005); face.add(bd); }
  if ((beardK === 'mustache' || beardK === 'beard') || (beardK === 'auto' && ch.gender === 'male' && (ch.age === 'adult' || old) && hash(ch.id + 'm') > 0.45)) { const mu = new THREE.Mesh(new THREE.ShapeGeometry(rrect(0.11 * k, 0.03 * k, 0.015 * k)), mat(old ? '#d9d9de' : hairC)); mu.position.set(0, -0.035 * k, 0.007); face.add(mu); }
  if (fem && !kid) { const bindi = new THREE.Mesh(new THREE.CircleGeometry(0.012 * k, 10), mat('#d61f26')); bindi.position.set(0, 0.11 * k, 0.007); face.add(bindi); }
  if (O.glasses === 'sunglasses') { for (const dx of [-0.38, 0.38]) { const g = new THREE.Mesh(new THREE.ShapeGeometry(rrect(0.13 * k, 0.085 * k, 0.03 * k)), mat('#111118')); g.position.set(dx * headR, 0.04 * k, 0.009); face.add(g); } const br = bar(0.1 * k, 0.012 * k, '#111118', 0.009); br.position.set(0, 0.05 * k, 0); face.add(br); }
  else if (O.glasses === 'square') for (const dx of [-0.38, 0.38]) { const sq = new THREE.Shape(); const w_ = 0.065 * k, h_ = 0.05 * k; sq.moveTo(-w_, -h_); sq.lineTo(w_, -h_); sq.lineTo(w_, h_); sq.lineTo(-w_, h_); sq.lineTo(-w_, -h_); const hole = new THREE.Path(); const i_ = 0.012 * k; hole.moveTo(-w_ + i_, -h_ + i_); hole.lineTo(-w_ + i_, h_ - i_); hole.lineTo(w_ - i_, h_ - i_); hole.lineTo(w_ - i_, -h_ + i_); hole.lineTo(-w_ + i_, -h_ + i_); sq.holes.push(hole); const g = new THREE.Mesh(new THREE.ShapeGeometry(sq), mat(INK)); g.position.set(dx * headR, 0.04 * k, 0.008); face.add(g); }
  else if (O.glasses) for (const dx of [-0.38, 0.38]) { const g = new THREE.Mesh(new THREE.RingGeometry(0.048 * k, 0.062 * k, 24), mat(INK)); g.position.set(dx * headR, 0.04 * k, 0.008); face.add(g); }
  if (O.mask) { const m = bar(headR * 1.75, 0.075 * k, INK, 0.0065); m.position.set(0, 0.045 * k, 0); face.add(m); for (const e of eyes) e.material = mat('#f4f4f2'); }
  // hair on top (front)
  const hairTop = new THREE.Mesh(new THREE.CircleGeometry(headR * 1.04, 40, Math.PI * 0.08, Math.PI * 0.84), mat(hairC)); hairTop.position.set(0, headR * 0.4, 0.012); hairTop.scale.set(0.96, 0.62, 1); head.add(hairTop);
  const hairLine = new THREE.Mesh(new THREE.CircleGeometry(headR * 1.08, 40, Math.PI * 0.06, Math.PI * 0.88), mat(INK)); hairLine.position.set(0, headR * 0.4, 0.011); hairLine.scale.set(0.96, 0.64, 1); head.add(hairLine);
  const hst = ch.hair_style || 'auto';
  if (hst === 'bald') { hairTop.visible = hairLine.visible = false; a._bald = true; }
  if (hst === 'long' && !(fem && !kid)) { const hb = pill(headR * 2.1, headR * 2.5, hairC, 0.018, -0.02, headR); hb.position.y = -headR * 0.35; back.add(hb); }
  if (hst === 'bun') { const bun = circle(headR * 0.42, hairC, 0.015, -0.025); bun.position.set(0, headR * 1.05, 0); back.add(bun); }
  if (hst === 'ponytail') { const pt = pill(headR * 0.45, headR * 1.3, hairC, 0.015, -0.025, headR * 0.2); pt.position.set(-headR * 0.95, -headR * 0.1, 0); pt.rotation.z = -0.35; back.add(pt); }
  if (hst === 'spiky') for (let i = 0; i < 5; i++) { const sp = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[-0.06, 0], [0.06, 0], [0, 0.13]].map(([x, y]) => new THREE.Vector2(x * headR * 2.2, y * headR * 2.2)))), mat(hairC)); sp.position.set((i - 2) * headR * 0.36, headR * (0.72 + (i % 2) * 0.08), 0.0128); sp.rotation.z = (i - 2) * -0.25; head.add(sp); }
  { const hs = hst === 'auto' ? Math.floor(hash(ch.id + 'hair') * 3) : hst === 'short' ? 1 : 0; if (!fem && !old && hs > 0) { const tuft = circle(headR * (hs === 1 ? 0.32 : 0.24), hairC, 0.014, 0.0125); tuft.position.set(headR * (hs === 1 ? 0.45 : -0.2), headR * (hs === 1 ? 0.78 : 0.95), 0); head.add(tuft); a._tuft = tuft; } }
  if (old && ch.gender === 'male') { hairTop.visible = hairLine.visible = false; for (const dx of [-0.95, 0.95]) { const s = circle(headR * 0.25, hairC, 0.01, -0.005); s.position.set(dx * headR, 0, 0); head.add(s); } }
  const hatT = ch.hat || ''; const hatC = ch.hat_color || '#c0283a'; const fhA_ = head.children.length;
  if (hatT === 'beanie') { const bn = new THREE.Mesh(new THREE.CircleGeometry(headR * 1.08, 40, 0, Math.PI), mat(hatC)); bn.position.set(0, headR * 0.35, 0.02); head.add(bn); const rim = pill(headR * 2.2, headR * 0.3, shade(hatC, 0.8), 0.016, 0.021, headR * 0.12); rim.position.set(0, headR * 0.38, 0); head.add(rim); }
  if (hatT === 'turban') { for (let i = 0; i < 3; i++) { const t_ = pill(headR * (2.25 - i * 0.3), headR * 0.42, i % 2 ? shade(hatC, 0.85) : hatC, 0.016, 0.02 + i * 0.001, headR * 0.2); t_.position.set(0, headR * (0.55 + i * 0.28), 0); head.add(t_); } }
  if (hatT === 'topi') { const tp = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[-1.0, 0], [1.0, 0], [0.8, 0.42], [-0.8, 0.42]].map(([x, y]) => new THREE.Vector2(x * headR, y * headR)))), mat(ch.hat_color || '#f4f4f2')); tp.position.set(0, headR * 0.62, 0.02); head.add(tp); }
  if (hatT === 'fedora') { const br = pill(headR * 2.7, headR * 0.18, INK, 0.012, 0.021, headR * 0.08); br.position.set(0, headR * 0.7, 0); head.add(br); const cr = pill(headR * 1.6, headR * 0.7, hatC, 0.016, 0.02, headR * 0.25); cr.position.set(0, headR * 1.0, 0); head.add(cr); const bd = bar(headR * 1.6, headR * 0.13, INK, 0.0205); bd.position.set(0, headR * 0.82, 0); head.add(bd); } a._hatMs = head.children.slice(fhA_);
  // v1.67.1 Indian clothes and jewellery (Flat 2D): long parts hang in front of the legs; the choice is the designer's "Clothes" (same as the Stickman)
  { const IN = ch.stick_clothes, GOLD = '#e0b23a', hx = (v) => (/^#[0-9a-f]{6}$/i.test(v || '') && !/^#(1c1c22|2f3a4f)$/i.test(v) ? v : null); const coatC = O.top, topC = O.top, ow_ = 0.012;
    const panel = (col, w0, w1, y0, y1, pat, z = 0.042, seam = true) => { const S = (o) => new THREE.Shape([new THREE.Vector2(-w0 - o, y0 + (seam ? 0 : o)), new THREE.Vector2(w0 + o, y0 + (seam ? 0 : o)), new THREE.Vector2(w1 + o, y1 - o), new THREE.Vector2(-w1 - o, y1 - o)]);
      const g = new THREE.Group(); const ln = new THREE.Mesh(new THREE.ShapeGeometry(S(ow_)), mat(INK)); const fl = new THREE.Mesh(new THREE.ShapeGeometry(S(0)), mat(col)); fl.position.z = 0.001; ln.position.y = fl.position.y = -y0; g.add(ln, fl); if (pat && pat !== 'none') addPattern(fl, pat, 0.07 * k, null, patOpt(ch, pat === ch.top_pattern ? 'top' : 'bottom')); g.position.set(0, y0, z); body.add(g);
      const len = y0 - y1; if (len > legLen * 0.3) (a._cloth ||= []).push({ g, amp: Math.min(1, len / legLen), flare: Math.max(0, w1 - w0) / Math.max(0.01, w0) }); /* v1.68.1 the cloth hangs from its top: it swings with the steps */
      return { add: (m) => { m.position.y -= y0; g.add(m); } }; };
    const gbar = (g, y, w, h, col = GOLD) => { const b_ = bar(w, h, col, 0.002); b_.position.y = y; g.add(b_); };
    const btns = (parent, x, y0, n, gap, col = GOLD, z = 0.012) => { for (let i = 0; i < n; i++) { const b_ = circle(0.011 * k, col, 0, z); b_.position.set(x, y0 - i * gap, 0); parent.add(b_); } };
    const tTop = tH / 2 + tY, kneeY = hipY - thigh, ankY = 0.06 * k, hw = torsoW / 2;
    const longC = IN === 'nehru' ? (ch.top_color || '#f4f1e8') : topC;
    if (IN === 'kurta_long' || IN === 'nehru' || IN === 'salwar') { const yb = IN === 'salwar' ? hipY - thigh * 1.25 : kneeY - 0.02 * k; const g = panel(longC, hw * 0.96, hw + (IN === 'salwar' ? 0.06 : 0.035) * k, hipY + lw * 0.9, yb, ch.top_pattern); for (const sx of [-1, 1]) { const sl = bar(0.008 * k, 0.09 * k, INK, 0.002); sl.position.set(sx * hw * 0.85, yb + 0.045 * k, 0); g.add(sl); } a._step = Math.min(a._step, 0.9); }
    if (IN === 'sherwani') { const g = panel(coatC, hw * 0.96, hw + 0.05 * k, hipY + lw * 0.9, kneeY - 0.05 * k, null); gbar(g, kneeY - 0.04 * k, (hw + 0.05 * k) * 2, 0.018 * k); btns(g, 0, hipY - legLen * 0.25, 2, 0.07 * k, GOLD, 0.003); btns(deco, 0, tTop - 0.07 * k, 6, 0.07 * k); a._step = Math.min(a._step, 0.85); }
    if (IN === 'sherwani' || IN === 'bandhgala' || IN === 'nehru') { const c_ = pill(0.11 * k, 0.04 * k, IN === 'nehru' ? O.vest : coatC, 0.008, 0.013, 0.015 * k); c_.position.y = tTop - 0.015 * k; deco.add(c_); if (IN !== 'sherwani') btns(deco, IN === 'nehru' ? 0.012 * k : 0, tTop - 0.08 * k, IN === 'nehru' ? 4 : 6, 0.065 * k, IN === 'nehru' ? '#d9c27a' : '#d4d4d8'); }
    if (IN === 'dhoti') { const dc = hx(ch.bottom_color) || '#f4f1e8'; for (const L of [legB, legF]) { const pc = L === legB ? shade(dc, 0.88) : dc; const p_ = pill(lw * 2.6, thigh + lw * 1.4, pc, 0.01, 0.004, lw * 1.1); p_.position.y = -thigh / 2 + lw * 0.3; L.top.add(p_); const q_ = pill(lw * 2.2, shin * 0.55, pc, 0.01, 0.004, lw * 0.9); q_.position.y = -shin * 0.27; L.knee.add(q_); } const g = panel(dc, 0.05 * k, 0.035 * k, hipY + 0.02 * k, kneeY + 0.02 * k, null); for (const dx of [-0.015, 0.015]) { const f_ = bar(0.005 * k, thigh * 0.9, shade(dc, 0.8), 0.002); f_.position.set(dx * k, hipY - thigh * 0.45, 0); g.add(f_); } gbar(g, kneeY + 0.03 * k, 0.08 * k, 0.012 * k, '#c9a227'); }
    if (IN === 'lungi') { const lc = hx(ch.bottom_color) || '#2e6db4'; const g = panel(lc, hw * 0.92, hw + 0.06 * k, hipY + 0.03 * k, ankY + 0.04 * k, ch.bottom_pattern && ch.bottom_pattern !== 'none' ? ch.bottom_pattern : 'plaid'); const f_ = bar(0.008 * k, legLen * 0.9, shade(lc, 0.6), 0.002); f_.rotation.z = 0.1; f_.position.set(0.03 * k, hipY - legLen * 0.45, 0); g.add(f_); a._step = Math.min(a._step, 0.55); a._lungi = a._cloth?.[a._cloth.length - 1]?.g; }
    if (IN === 'salwar') for (const L of [legB, legF]) { const pc = L === legB ? shade(O.legs, 0.85) : O.legs; const q_ = pill(lw * 1.9, shin * 0.85, pc, 0.01, 0.004, lw * 0.9); q_.position.y = -shin * 0.45; L.knee.add(q_); }
    if (IN === 'anarkali') { const g = panel(topC, hw * 0.92, hw + 0.2 * k, hipY + torsoH * 0.3, hipY - legLen * 0.78, ch.top_pattern); gbar(g, hipY - legLen * 0.78 + 0.015 * k, (hw + 0.2 * k) * 2 - 0.01, 0.025 * k); gbar(g, hipY + torsoH * 0.3 - 0.012 * k, hw * 1.8, 0.018 * k); a._step = Math.min(a._step, 0.75); }
    const skirtC = hx(ch.bottom_color) || (IN === 'lehenga' ? '#c2185b' : shade(topC, 0.85));
    if (IN === 'lehenga') { const g = panel(skirtC, hw * 0.9, hw + 0.2 * k, hipY + 0.05 * k, ankY + 0.03 * k, ch.bottom_pattern); gbar(g, ankY + 0.05 * k, (hw + 0.2 * k) * 2 - 0.01, 0.03 * k); gbar(g, ankY + 0.1 * k, (hw + 0.19 * k) * 2 - 0.01, 0.01 * k); gbar(g, hipY + 0.035 * k, hw * 1.8, 0.018 * k); a._step = Math.min(a._step, 0.7); }
    if ((IN === 'saree' || IN === 'saree_front') && fem) { const sc_ = topC; const g = panel(sc_, hw * 0.9, hw + 0.07 * k, hipY + 0.04 * k, ankY + 0.03 * k, ch.top_pattern); gbar(g, ankY + 0.05 * k, (hw + 0.07 * k) * 2 - 0.01, 0.025 * k, hx(ch.bottom_color) || '#f2c230'); a._step = Math.min(a._step, 0.72);
      if (IN === 'saree_front') { const pl = pill(0.08 * k, tH * 1.1, shade(sc_, 0.7), 0.01, 0.0135, 0.03 * k); pl.position.set(torsoW * 0.2, tY + tH * 0.0, 0); deco.add(pl); } }
    if (['salwar', 'anarkali', 'lehenga'].includes(IN) && ch.dupatta !== 'no') { const dc = ch.dupatta_color || (IN === 'lehenga' ? '#f6b6c8' : '#f2a93b'); if (IN === 'lehenga') { const d_ = pill(0.09 * k, tH * 1.05, dc, 0.01, 0.0135, 0.035 * k); d_.rotation.z = 0.5; d_.position.set(0, tY, 0); deco.add(d_); (a._dupMs ||= []).push(d_); } else for (const sx of [-1, 1]) { const d_ = pill(0.055 * k, tH * 0.6, dc, 0.01, 0.0135, 0.025 * k); d_.rotation.z = sx * 0.6; d_.position.set(sx * torsoW * 0.18, tTop - tH * 0.28, 0); deco.add(d_); (a._dupMs ||= []).push(d_); }
      for (const sx of [-1, 1]) { const L_ = torsoH + legLen * 0.35, eg = new THREE.Group(); eg.position.set(sx * (hw + 0.02 * k), chestY + 0.03 * k, -0.045); const e_ = pill(0.07 * k, L_, dc, 0.01, 0, 0.03 * k); e_.position.y = -L_ / 2; eg.add(e_); body.add(eg); (a._sw ||= []).push([eg, 0.55]); } }
    if (IN === 'school_girl') { const pv = pill(torsoW * 0.7, tH * 0.6, '#24345a', 0.008, 0.0095, 0.04 * k); pv.position.y = tY - tH * 0.18; deco.add(pv); const g = panel('#24345a', hw * 0.95, hw + 0.06 * k, hipY + 0.03 * k, kneeY + 0.01 * k, null); for (const dx of [-0.05, 0, 0.05]) { const f_ = bar(0.005 * k, thigh * 0.8, '#1a2644', 0.002); f_.position.set(dx * k, hipY - thigh * 0.45, 0); g.add(f_); } }
    if (O._school && ch.tie !== 'tie') { const tc = ch.tie_color || '#b3202f'; const knot = pill(0.05 * k, 0.04 * k, tc, 0.006, 0.012); knot.position.y = tTop - 0.05 * k; deco.add(knot); const tl_ = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[-0.022, 0], [0.022, 0], [0.03, -0.2], [0, -0.24], [-0.03, -0.2]].map(([x, y]) => new THREE.Vector2(x * k, y * k)))), mat(tc)); tl_.position.set(0, tTop - 0.07 * k, 0.011); deco.add(tl_); }
    // jewellery
    if (ch.earrings === 'studs' || ch.earrings === 'jhumka') for (const sx of [-1, 1]) { const g = new THREE.Group(); g.position.set(sx * headR * 0.97, -headR * 0.28, 0.012); head.add(g); g.add(circle(0.014 * k, GOLD, 0.004, 0)); if (ch.earrings === 'jhumka') { const d_ = new THREE.Mesh(new THREE.CircleGeometry(0.026 * k, 16, 0, Math.PI), mat(GOLD)); d_.rotation.z = Math.PI; d_.position.y = -0.022 * k; g.add(d_); } }
    if (ch.nath === 'yes') { const n_ = new THREE.Mesh(new THREE.TorusGeometry(0.018 * k, 0.004 * k, 6, 16), mat(GOLD)); n_.position.set(headR * 0.22, -0.04 * k, 0.008); face.add(n_); }
    if (ch.tilak === 'tilak') { const t_ = pill(0.014 * k, 0.05 * k, '#e5541b', 0, 0.0075, 0.007 * k); t_.position.set(0, 0.15 * k, 0); face.add(t_); } else if (ch.tilak === 'tripundra') for (let i = 0; i < 3; i++) { const t_ = bar(0.09 * k, 0.007 * k, '#f3efe6', 0.0075); t_.position.set(0, (0.14 + i * 0.014) * k, 0); face.add(t_); }
    if (ch.gajra === 'yes') for (let i = 0; i < 8; i++) { const an = Math.PI * (0.5 + i * 0.07); const f_ = circle(0.016 * k, '#fbfaf2', 0.004, -0.015); f_.position.set(Math.cos(an) * headR * 1.02, Math.sin(an) * headR * 1.02, 0); back.add(f_); }
    if (ch.necklace && ch.necklace !== 'none') { const nG = new THREE.Group(); nG.position.set(0, tTop - 0.01 * k, 0.0137); deco.add(nG); if (ch.necklace === 'gold') { const t_ = new THREE.Mesh(new THREE.TorusGeometry(0.075 * k, 0.011 * k, 6, 24, Math.PI), mat(GOLD)); t_.rotation.z = Math.PI; nG.add(t_); } else { const col = ch.necklace === 'mala' ? '#7a4a24' : INK; for (const sx of [-1, 1]) for (let i = 0; i <= 7; i++) { const q = i / 7; const b_ = circle((ch.necklace === 'mala' ? 0.01 : 0.005) * k, col, 0, 0); b_.position.set(sx * 0.065 * k * (1 - q), -0.15 * k * q, 0); nG.add(b_); } const pd = circle(0.018 * k, ch.necklace === 'mala' ? col : GOLD, 0.004, 0.001); pd.position.y = -0.16 * k; nG.add(pd); } }
    if (ch.bangles === 'gold' || ch.bangles === 'glass') for (const arm of [armF, armB]) for (let i = 0; i < 3; i++) { const b_ = bar(0.055 * k, 0.012 * k, ch.bangles === 'gold' ? GOLD : ['#e53935', '#43a047', '#1e88e5'][i], 0.004); b_.position.y = -armL * 0.82 + i * 0.016 * k; arm.knee.add(b_); }
    if (ch.footwear && ch.footwear !== 'shoes') { const FC = { mojari: '#c9962a', kolhapuri: '#8b5a2b', chappal: '#5d4037', barefoot: skin }[ch.footwear]; if (FC) for (const L of [legB, legF]) L.end.children.forEach((m_) => { m_.traverse((q) => { if (q.isMesh && q.material?.color && !q.material.color.equals(new THREE.Color(INK))) q.material = mat(FC); else if (q.isMesh && (ch.shoes_color || INK) === INK) q.material = mat(FC); }); if (ch.footwear === 'chappal' || ch.footwear === 'kolhapuri') m_.scale.y = 0.6; }); }
    const fh0_ = head.children.length; /* v1.68.2 hat meshes, so a 'hat off' move can take them off */
    if (ch.hat === 'safa') { for (let i = 0; i < 4; i++) { const t_ = pill(headR * (2.3 - i * 0.32), headR * 0.4, i % 2 ? shade(ch.hat_color || '#e8a317', 0.85) : (ch.hat_color || '#e8a317'), 0.016, 0.02 + i * 0.001, headR * 0.2); t_.position.set(0, headR * (0.55 + i * 0.25), 0); head.add(t_); } const kg = circle(0.025 * k, '#e53950', 0.006, 0.026); kg.position.set(0, headR * 0.95, 0); head.add(kg); const fe = pill(0.03 * k, 0.14 * k, '#fff3c4', 0.008, 0.0255, 0.015 * k); fe.rotation.z = -0.3; fe.position.set(headR * 0.18, headR * 1.35, 0); head.add(fe); } (a._hatMs ||= []).push(...head.children.slice(fh0_));
    if (ch.hat === 'ribbon') for (const sx of [-1, 1]) { const w_ = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(sx * 0.07 * k, 0.04 * k), new THREE.Vector2(sx * 0.07 * k, -0.04 * k)])), mat(ch.hat_color || '#e53950')); w_.position.set(headR * 0.5, headR * 0.85, 0.025); head.add(w_); }
  }
  const bagT = ch.bag || 'none', bagC = ch.bag_color || '#6b3e22';
  if (bagT === 'backpack') { const bp = pill(torsoW * 0.9, torsoH * 0.85, bagC, 0.018, -0.07, 0.06 * k); bp.position.set(-torsoW * 0.35, chestY - torsoH * 0.5, 0); body.add(bp); const st = bar(0.035 * k, torsoH * 0.8, shade(bagC, 0.7), 0.015); st.position.set(torsoW * 0.18, chestY - torsoH * 0.42, 0); body.add(st); a._bagBack = bp; (a._sw ||= []).push([bp, 0.2]); }
  if (bagT === 'sling') { const st = bar(0.035 * k, torsoH * 1.25, shade(bagC, 0.75), 0.016); st.rotation.z = 0.62; st.position.set(0, chestY - torsoH * 0.45, 0); body.add(st); const bg = pill(0.16 * k, 0.13 * k, bagC, 0.012, 0.017, 0.03 * k); bg.position.set(-torsoW * 0.42, hipY + 0.04 * k, 0); body.add(bg); (a._sw ||= []).push([bg, 0.5]); }
  if (bagT === 'purse') { const pu = pill(0.13 * k, 0.1 * k, bagC, 0.012, 0.005, 0.03 * k); pu.position.set(0, -0.06 * k, 0); armB.end.add(pu); (a._sw ||= []).push([pu, 0.9]); const hd = new THREE.Mesh(new THREE.RingGeometry(0.035 * k, 0.045 * k, 16, 1, 0, Math.PI), mat(INK)); hd.position.set(0, -0.02 * k, 0.006); armB.end.add(hd); }
  if (O.cap) { const fc0_ = head.children.length; const cap = pill(headR * 2.1, headR * 0.55, O.cap, 0.018, 0.02, headR * 0.25); cap.position.set(0, headR * 0.78, 0); head.add(cap); const peak = bar(headR * 1.0, headR * 0.12, INK, 0.021); peak.position.set(headR * 0.65, headR * 0.5, 0); head.add(peak); (a._hatMs ||= []).push(...head.children.slice(fc0_)); }
  // back view (for over-the-shoulder shots): full hair, no face
  if (fem || hst === 'long' || hst === 'ponytail') (a._sw ||= []).push([back, 0.45]);
  const backHair = new THREE.Group(); backHair.visible = false; head.add(backHair); { for (const dx of [-1, 1]) { const ear = circle(headR * 0.2, skin, 0.012, 0.025); ear.position.set(dx * headR * 0.95, -headR * 0.05, 0); backHair.add(ear); } const bh = circle(headR * 1.0, hairC, 0.022, 0.03); backHair.add(bh); if (fem && !kid) { const bh2 = pill(headR * 2.0, headR * 2.3, hairC, 0.02, 0.031, headR); bh2.position.y = -headR * 0.45; backHair.add(bh2); } }
  // bones for props / camera
  const mk = (parent, x, y) => { const g = new THREE.Group(); g.position.set(x, y, 0); parent.add(g); return g; };
  a.bones.Head = mk(head, 0, -headR * 0.2); a.bones.RightHand = armF.end; a.bones.LeftHand = armB.end; a.bones.RightFoot = legF.end; a.bones.LeftFoot = legB.end; a.bones.Hips = mk(body, 0, hipY);
  a.parts = { cheeks, tears, sweat, anger, deco, root, body, head, face, back, backHair, hairTop, hairLine, eyes, lids, brows, smile, mouthO, armF, armB, legF, legB, torso, shoulderF: armF.top.position.clone(), shoulderB: armB.top.position.clone(), armU, armL, chestY, headY, headR, thigh, shin, k };
  if (ch.puppet && tex && Object.keys(tex).length) applyPuppet(a, ch, tex);
  a._stick = !kid && ((old && ch.stick !== 'none') || ch.stick === 'yes'); /* v1.54.55 walking stick */
  scene.add(root); return a;
}

// v1.28 your own PNG character: the drawing is hidden and your pictures ride on the same bones, so every walk, pose, action and turn still works.
// ch.puppet = { mode: 'single' | 'parts', files: { single | head, body, armU, armL, legU, legL }, headScale, headY, bodyScale, mouth, mouthY }
function applyPuppet(a, ch, tex) { const P = a.parts, k = P.k, pz = ch.puppet || {}; const num = (v, d) => (Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : d);
  a.o.traverse((m) => { if (m.isMesh) for (const x of [].concat(m.material)) x.visible = false; }); a.puppet = true;
  const plane = (t, h, parent, y, z = 0.004, tint) => { if (!t?.image) return null; const asp = (t.image.width || 1) / (t.image.height || 1); const mt = new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.04, side: THREE.DoubleSide, toneMapped: false }); if (tint) mt.color.set(tint); mt.userData.outlineParameters = { visible: false };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(h * asp, h), mt); m.position.set(0, y, z); parent.add(m); return m; };
  if (pz.mode === 'single') { const t = tex.single || tex.body; const hh = a.H * num(pz.bodyScale, 1); a._single = plane(t, hh, P.body, hh / 2, 0.2); return; }
  const e = 0.05 * k, dim = 0xc4c4c4;
  for (const [L, back] of [[P.legB, true], [P.legF, false]]) { plane(tex.legU || tex.legL, P.thigh + e, L.top, -P.thigh / 2, 0.004, back && dim); plane(tex.legL || tex.legU, P.shin + e * 1.8, L.knee, -P.shin / 2 - e * 0.45, 0.004, back && dim); }
  for (const [A, back] of [[P.armB, true], [P.armF, false]]) { plane(tex.armU || tex.armL, P.armU + e, A.top, -P.armU / 2, 0.004, back && dim); plane(tex.armL || tex.armU, P.armL + e * 1.6, A.knee, -P.armL / 2 - e * 0.35, 0.004, back && dim); }
  const torsoH = P.chestY - a.hipY; plane(tex.body, torsoH * 1.18 * num(pz.bodyScale, 1), P.torso, 0.01 * k, 0.004);
  plane(tex.head, P.headR * 2.5 * num(pz.headScale, 1), P.head, P.headR * (0.12 + num(pz.headY, 0)), 0.03);
  if (pz.mouth) { for (const m of [P.smile, P.mouthO, ...P.mouthO.children]) for (const x of [].concat(m.material || [])) x.visible = true; P.face.position.z = 0.05; P.face.position.y = num(pz.mouthY, 0) * P.headR; } }

// 2-bone IK in the plane: returns shoulder and elbow angles so the hand reaches (dx, dy) from the shoulder (elbow bends "down/back")
function ik(dx, dy, L1, L2, flip) { const d = Math.min(L1 + L2 - 1e-4, Math.max(1e-4, Math.hypot(dx, dy))); const a2 = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2))));
  const base = Math.atan2(dx, -dy); const off = Math.asin(Math.max(-1, Math.min(1, (L2 * Math.sin(a2)) / d))); return flip ? { sh: base + off, el: -(Math.PI - a2) } : { sh: base - off, el: Math.PI - a2 }; } /* flip: the elbow bends the other way (front view, far-side arm) */
const sm = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };

// hand targets (facing right, metres, relative to the shoulder) for gestures; null = arm hangs (slight swing)
// v1.68.2 pallu / dupatta over the head: a band over the hair in front, a hood behind the head falling to the shoulders. Pivot at the top of the head so it unrolls down.
function coverFor(a) { const P = a.parts, ch = a.ch || {}, R = P.headR; const ok = (v) => (/^#[0-9a-f]{6}$/i.test(v || '') && !/^#(1c1c22|2f3a4f)$/i.test(v) ? v : null);
  const sar = ch.stick_clothes === 'saree' || ch.stick_clothes === 'saree_front'; const col = ok(ch.dupatta_color) || (sar ? (a.stickman ? shade(ch.top_color || '#c2185b', 0.6) : ok(ch.bottom_color) || '#e0457b') : ok(ch.top_color) || '#e0457b');
  const g = new THREE.Group(); g.position.set(0, R * 1.12, 0); P.head.add(g); const add = (geo, c, z) => { const m = new THREE.Mesh(geo, mat(c)); m.position.set(0, -R * 1.12, z); g.add(m); return m; };
  const hood = new THREE.Shape(); hood.absarc(0, 0, R * 1.2, 0, Math.PI, false); hood.lineTo(-R * 1.25, -R * 1.55); hood.lineTo(R * 1.25, -R * 1.55); hood.closePath(); const zb = P.beanG ? -0.25 : 0; add(new THREE.ShapeGeometry(hood, 24), shade(col, 0.82), -0.07 + zb);
  const hoodL = new THREE.Shape(); hoodL.absarc(0, 0, R * 1.26, 0, Math.PI, false); hoodL.lineTo(-R * 1.31, -R * 1.6); hoodL.lineTo(R * 1.31, -R * 1.6); hoodL.closePath(); add(new THREE.ShapeGeometry(hoodL, 24), INK, -0.071 + zb);
  add(new THREE.RingGeometry(R * 1.1, R * 1.17, 32, 1, Math.PI * 0.06, Math.PI * 0.88), INK, 0.033); add(new THREE.RingGeometry(R * 0.8, R * 1.12, 32, 1, Math.PI * 0.07, Math.PI * 0.86), col, 0.034); add(new THREE.RingGeometry(R * 0.8, R * 0.87, 32, 1, Math.PI * 0.07, Math.PI * 0.86), '#e0b23a', 0.035);
  return g; }
function gesture(name, kk, t, ph, P) {
  const s = P.k; const T = (x, y) => ({ x: x * s, y: y * s }); const g = { F: null, B: null, lean: 0, tilt: 0, face: null };
  const mouth = { x: P.headR * 0.55 - P.shoulderF.x, y: P.headY - 0.08 * s - P.shoulderF.y };
  switch (name) {
    case 'drink': { const lift = sm(0, 0.3, ph) * (1 - sm(0.72, 1, ph)); g.F = { x: lerp(0.16 * s, mouth.x, lift), y: lerp(-0.2 * s, mouth.y, lift) }; g.tilt = -0.12 * lift; g.cup = true; break; }
    case 'hold_cup': g.F = T(0.17, -0.22); g.cup = true; break;
    case 'scratch_head': g.F = { x: P.headR * 0.15 - P.shoulderF.x + Math.sin(t * 16) * 0.012 * s, y: P.headY + P.headR * 0.75 - P.shoulderF.y + Math.cos(t * 16) * 0.008 * s }; g.tilt = 0.12; g.face = 'confused'; break; /* v1.54.17 little habits */
    case 'adjust_glasses': { const push = Math.sin(Math.min(1, ph * 3) * Math.PI) * 0.01 * s; g.F = { x: P.headR * 0.78 - P.shoulderF.x, y: P.headY + 0.015 * s - P.shoulderF.y + push }; break; }
    case 'check_watch': g.B = T(0.3, -0.02); g.F = T(0.26, 0.0); g.tilt = 0.28; break;
    case 'twirl_mustache': { const a_ = t * 9; g.F = { x: mouth.x + 0.02 * s + Math.cos(a_) * 0.012 * s, y: mouth.y + 0.035 * s + Math.sin(a_) * 0.01 * s }; g.face = 'proud'; g.tilt = -0.06; break; }
    case 'wave': g.F = T(0.08 + Math.sin(t * 10) * 0.07, 0.38); g.face = 'happy'; break;
    case 'point': g.F = T(0.46, 0.06); break;
    case 'fridge_open': { const pl = sm(0.15, 0.35, ph) * (1 - sm(0.45, 0.6, ph)); g.F = T(0.46 - 0.1 * sm(0.3, 0.45, ph), 0.02); g.B = T(0.1, -0.3); g.tilt = 0.06 - 0.08 * pl; break; } /* v1.54.61 pull the fridge door, look inside */
    case 'fridge_close': { const pu = sm(0.2, 0.5, ph); g.F = T(0.3 + 0.18 * pu, 0.0); g.tilt = 0.08 * pu; break; }
    case 'doorbell': { const pr = sm(0.2, 0.35, ph) * (1 - sm(0.5, 0.65, ph)); g.F = T(0.42 + 0.04 * pr, 0.28); g.tilt = 0.04; break; }
    case 'write_board': g.F = T(0.4 + Math.sin(t * 9) * 0.04, 0.42 + Math.sin(t * 5) * 0.05); g.B = T(0.12, -0.25); g.tilt = 0.05; break;
    case 'tv_on': case 'tv_off': { const pr = sm(0.3, 0.45, ph) * (1 - sm(0.6, 0.8, ph)); g.F = T(0.44 + 0.03 * pr, -0.02); g.tilt = 0.05; break; } /* v1.54.57 remote at the TV */
    case 'lights_off': case 'lights_on': case 'fan_on': case 'fan_off': { const up = sm(0, 0.3, ph) * (1 - sm(0.75, 1, ph)); g.F = T(0.38 + 0.04 * sm(0.3, 0.45, ph), 0.14 * up); break; } /* the switch on the wall */
    case 'think': g.F = { x: mouth.x - 0.02 * s, y: mouth.y - 0.06 * s }; g.tilt = 0.12; break;
    case 'scroll_phone': g.F = T(0.22, -0.1 + Math.sin(t * 0.7) * 0.004); g.B = T(0.3, -0.12); g.tilt = 0.2; g.look = 0.9; g.phone = true; break;
    case 'phone': g.F = { x: P.headR * 0.95 - P.shoulderF.x, y: P.headY - P.shoulderF.y }; break;
    case 'shock': g.F = T(0.12, 0.28); g.B = T(-0.12, 0.28); g.face = 'surprised'; g.lean = -0.06; break;
    case 'hands_up': g.F = T(0.08, 0.46); g.B = T(-0.08, 0.46); g.face = 'scared'; break;
    case 'clap': { const c = Math.abs(Math.sin(t * 9)); g.F = T(0.12 + 0.05 * c, -0.04); g.B = T(0.32 - 0.05 * c, -0.04); g.face = 'happy'; break; }
    case 'namaste': case 'pray': g.F = T(0.02, -0.12); g.B = T(0.29, -0.12); g.tilt = 0.1; break;
    case 'pallu_head': case 'pallu_down': case 'hat_off': case 'hat_on': { const up = sm(0.04, 0.38, ph) * (1 - sm(0.66, 0.96, ph)); const top = { x: P.headR * 0.12 - P.shoulderF.x, y: P.headY + P.headR * 0.95 - P.shoulderF.y }; g.F = { x: lerp(0.15 * s, top.x, up), y: lerp(-0.26 * s, top.y, up) }; if (name[0] === 'p') { const tb = { x: -P.headR * 0.5 - P.shoulderF.x, y: P.headY + P.headR * 0.6 - P.shoulderF.y }; const u2 = sm(0.1, 0.42, ph) * (1 - sm(0.6, 0.9, ph)); g.B = { x: lerp(0.08 * s, tb.x, u2), y: lerp(-0.26 * s, tb.y, u2) }; } g.tilt = 0.05 * up; break; } /* v1.68.2 clothes moves */
    case 'dupatta_adjust': { const to = sm(0.04, 0.34, ph) * (1 - sm(0.62, 0.92, ph)); const sb = { x: P.shoulderB.x - P.shoulderF.x + 0.02 * s, y: P.shoulderB.y - P.shoulderF.y + 0.01 * s }; const fl = Math.sin(Math.min(1, Math.max(0, (ph - 0.42) / 0.2)) * Math.PI) * 0.06 * s; g.F = { x: lerp(0.15 * s, sb.x, to) - fl, y: lerp(-0.26 * s, sb.y, to) + fl * 0.6 }; g.tilt = -0.06 * to; break; }
    case 'pallu_tuck': { const a1 = sm(0.04, 0.3, ph), a2 = sm(0.36, 0.62, ph), a3 = sm(0.7, 0.96, ph); const sb = { x: P.shoulderB.x - P.shoulderF.x + 0.02 * s, y: P.shoulderB.y - P.shoulderF.y }; const w_ = T(0.06, -0.34), r_ = T(0.15, -0.26); const p1 = { x: lerp(r_.x, sb.x, a1), y: lerp(r_.y, sb.y, a1) }; const p2 = { x: lerp(p1.x, w_.x, a2), y: lerp(p1.y, w_.y, a2) }; g.F = { x: lerp(p2.x, r_.x, a3), y: lerp(p2.y, r_.y, a3) }; g.tilt = 0.08 * a2 * (1 - a3); break; }
    case 'lungi_fold': case 'lungi_down': { const bend = sm(0.02, 0.3, ph) * (1 - sm(0.72, 0.98, ph)); const lift = sm(0.34, 0.62, ph); const y_ = lerp(-0.48, -0.3, lift); g.F = { x: lerp(0.15 * s, 0.14 * s, bend), y: lerp(-0.26 * s, y_ * s, bend) }; g.B = { x: lerp(0.08 * s, -0.02 * s, bend), y: lerp(-0.26 * s, y_ * s, bend) }; g.lean = 0.16 * bend * (1 - lift * 0.6); g.tilt = 0.14 * bend; break; }
    case 'salute': g.F = { x: P.headR * 0.3 - P.shoulderF.x, y: P.headY + 0.08 * s - P.shoulderF.y }; break;
    case 'cry': g.F = { x: mouth.x, y: mouth.y + 0.06 * s }; g.B = { x: mouth.x + 0.25 * s, y: mouth.y + 0.06 * s }; g.face = 'sad'; g.tilt = 0.15; break;
    case 'angry': g.F = T(0.1, -0.3); g.B = T(-0.05, -0.3); g.face = 'angry'; g.lean = 0.05; break;
    case 'laugh': g.face = 'happy'; g.tilt = -0.1 + Math.sin(t * 14) * 0.04; break;
    case 'nod': g.tilt = Math.sin(t * 7) * 0.12; break;
    case 'look_around': g.look = Math.sin(t * 2.2); break;
    case 'grab': g.F = T(0.42, 0.02); g.lean = 0.08; g.face = 'angry'; break;
    case 'cuff': g.F = T(0.36, -0.12); g.B = T(0.55, -0.12); g.lean = 0.06; break;
    case 'give': case 'receive': case 'serve': g.F = T(0.38, -0.08); if (name === 'serve') g.B = T(0.58, -0.08); break;
    case 'punch': { const c = Math.max(0, Math.sin(t * 9)), d = Math.max(0, Math.sin(t * 9 + Math.PI)); g.F = T(0.2 + 0.3 * c, 0.05); g.B = T(0.4 + 0.3 * d, 0.05); g.face = 'angry'; g.lean = 0.08; break; }
    case 'kick': { const w = Math.sin(Math.min(1, ph / 0.3) * Math.PI); g.kick = w; g.face = 'angry'; g.F = T(0.1, -0.2); g.B = T(-0.2, 0.0); break; }
    case 'handshake': g.F = T(0.4, -0.12 + Math.sin(t * 12) * 0.025); g.face = 'happy'; break; /* v1.54.20 two-person moves */
    case 'shoulder_hand': g.F = T(0.42, 0.2); g.face = 'happy'; break;
    case 'ear_pull': g.F = T(0.34, 0.42 + 0.03 * Math.sin(t * 9)); g.face = 'angry'; break; case 'ear_ouch': g.B = T(0.2, 0.05); g.face = 'sad'; break;
    case 'high_five': { const w = sm(0.25, 0.5, ph); g.F = T(0.3 + 0.12 * w, 0.4 + 0.05 * w); g.face = 'happy'; g.lean = 0.05 * w; break; } /* v1.56.5 */
    case 'slip': g.F = T(0.05, 0.5); g.B = T(-0.15, 0.45); g.lean = -0.3; g.face = 'scared'; break;
    case 'dust_off': { const b = Math.sin(t * 14) * 0.05; g.F = T(0.12, -0.38 + b); g.B = T(0.2, -0.4 - b); g.lean = 0.14; g.face = 'sad'; break; }
    case 'pranam_feet': g.F = T(0.42, -0.42); g.B = T(0.3, -0.38); g.lean = 0.42; g.crouch = 0.09; g.face = 'happy'; break;
    case 'bless': g.F = T(0.4, 0.12); g.face = 'happy'; g.tilt = 0.1; break;
    case 'hold_cheek': g.F = { x: mouth.x + 0.07 * s, y: mouth.y - 0.01 * s }; g.face = 'sad'; g.tilt = 0.18; g.lean = -0.06; break;
    case 'hit_back': g.lean = -0.18; g.face = 'scared'; g.F = T(0.2, 0.25); g.B = T(0.05, 0.3); break;
    case 'write': g.B = T(0.32, -0.12); g.F = T(0.3 + Math.sin(t * 11) * 0.02, -0.04); g.tilt = 0.15; break;
    case 'read': case 'file': g.F = T(0.3, -0.05); g.B = T(0.48, -0.05); g.tilt = 0.12; break;
    case 'pickpocket': g.F = T(0.42, -0.42 + Math.sin(t * 6) * 0.02); g.lean = 0.12; g.face = 'sly'; break;
    case 'gavel': { const h = Math.max(0, Math.sin(t * 9)); g.F = T(0.32, -0.05 + 0.22 * h); break; }
    case 'sip': { const lift = sm(0, 0.25, ph) * (1 - sm(0.75, 1, ph)); g.F = { x: lerp(0.17 * s, mouth.x, lift), y: lerp(-0.22 * s, mouth.y, lift) }; g.tilt = -0.15 * lift; g.cup = true; g.sipping = lift > 0.9; break; }
    case 'cower': g.F = T(0.12, 0.36); g.B = T(0.26, 0.4); g.face = 'scared'; g.lean = -0.16; g.crouch = 0.12; break;
    case 'hug': g.F = T(0.42, 0.04); g.B = T(0.5, 0.06); g.lean = 0.06; g.face = 'happy'; break;
    case 'push': g.F = T(0.5, 0.08); g.B = T(0.62, 0.08); g.lean = 0.12; break;
    case 'door_open': g.F = T(0.44, 0.0); g.lean = 0.1; break; /* v1.73 reaches for the car door */
    case 'duck_in': g.F = T(0.34, 0.3); g.B = T(0.22, -0.12); g.lean = 0.45; g.tilt = 0.18; break; /* v1.73 ducks under the roof, a hand on the car */
    case 'pick_up': { const d = sm(0, 0.38, ph) * (1 - sm(0.62, 0.95, ph)); const rch = -(P.armU + P.armL) * 0.98; g.F = { x: lerp(0.12 * s, 0.36 * s, d), y: lerp(ph > 0.5 ? -0.12 * s : -0.3 * s, rch, d) }; g.lean = 0.32 * d; g.squat = d; g.ball = ph < 0.5 ? 'ground' : 'hand'; break; } /* v1.73 bends, picks a stone up */
    case 'throw': { const w = sm(0, 0.35, ph), r = sm(0.35, 0.47, ph), bk = sm(0.72, 1, ph); const x = lerp(lerp(lerp(0.16, -0.3, w), 0.55, r), 0.14, bk), y = lerp(lerp(lerp(-0.12, 0.28, w), 0.12, r), -0.22, bk); g.F = T(x, y); g.B = T(lerp(0.1, 0.35, w * (1 - r)), -0.1); g.lean = -0.18 * w * (1 - r) + 0.3 * r * (1 - bk); g.ball = ph < 0.42 ? 'hand' : 'fly'; g.flyQ = (ph - 0.42) / 0.5; break; } /* v1.73 wind up, throw, follow through */
    case 'knockback': { const fl = sm(0, 0.5, ph); g.F = T(0.1, 0.55); g.B = T(0.3, 0.5); g.lean = -0.35 - 0.3 * fl; g.face = 'shocked'; g.air = Math.sin(Math.PI * Math.min(1, ph)) * 0.32; g.legsUp = fl; break; } /* v1.73 thrown back by a hit */
    case 'slap': { const w = sm(0.3, 0.55, ph); g.F = T(0.15 + 0.35 * w, 0.4 - 0.35 * w); g.face = 'angry'; break; }
    case 'dance': g.F = T(0.2, 0.42 + Math.sin(t * 6) * 0.05); g.B = T(-0.2, 0.42 - Math.sin(t * 6) * 0.05); g.face = 'happy'; g.tilt = Math.sin(t * 6) * 0.1; break;
    case 'eat': { const up = Math.max(0, Math.sin(t * 3)); g.B = T(0.3, -0.18); g.F = { x: lerp(0.3 * s, mouth.x, up), y: lerp(-0.12 * s, mouth.y, up) }; break; }
    case 'cook': case 'chop': case 'type': g.F = T(0.36 + Math.sin(t * 8) * 0.03, -0.2); g.B = T(0.48, -0.2); break;
    case 'examine': case 'torch': case 'test_tube': g.F = T(0.38, 0.05); g.tilt = 0.1; break;
    case 'blow': g.lean = 0.08; g.face = 'happy'; break;
    case 'cut': g.F = T(0.36, -0.15 + Math.abs(Math.sin(t * 4)) * 0.05); g.B = T(0.48, -0.15); break;
    case 'climb': g.F = T(0.08, 0.4 + Math.sin(t * 6) * 0.08); g.B = T(0.18, 0.4 - Math.sin(t * 6) * 0.08); break;
    case 'aarti': { const a = t * 3; g.F = T(0.32 + Math.cos(a) * 0.08, -0.05 + Math.sin(a) * 0.08); break; }
    case 'put_down': g.F = T(0.36, -0.26); g.lean = 0.05; break;
    case 'hold_hand': g.F = T(0.2, -0.42); break;
    case 'hold_hand_b': g.B = T(-0.2, -0.42); break;
    default: break;
  }
  return g;
}
const lerp = (a, b, k) => a + (b - a) * k;
// v1.55.1 stickman: every change glides — arms, head tilt, brows and the mouth curve follow their targets with a soft spring (ease in + ease out)
function stickSmooth(a, t, walking) { const P = a.parts, S = (a._sm ||= { t: null, m: {} }); const dt = S.t == null ? -1 : t - S.t; if (dt !== 0) S.t = t; const snap = dt < 0 || dt > 0.25;
  const spK = a._gsp > 1 ? a._gsp : 1; /* v1.58.1 a fast action: the joints follow faster too */ const spr = (key, tgt, w) => { w *= spK; let q = S.m[key]; if (!q || snap) { S.m[key] = { x: tgt, v: 0 }; return tgt; } if (dt === 0) return q.x; const n = Math.max(1, Math.ceil(dt / 0.006)), h = dt / n; for (let i = 0; i < n; i++) { q.v += (w * w * (tgt - q.x) - 2 * w * q.v) * h; q.x += q.v * h; } return q.x; };
  const wA = walking ? 40 : 10.5; for (const [nm, A] of [['F', P.armF], ['B', P.armB]]) { A.top.rotation.z = spr('s' + nm, A.top.rotation.z, wA); A.knee.rotation.z = spr('e' + nm, A.knee.rotation.z, wA * 1.15); }
  P.head.rotation.z = spr('ht', P.head.rotation.z, 9); P.brows.forEach((b, i) => { b.rotation.z = spr('br' + i, b.rotation.z, 11); b.position.y = spr('by' + i, b.position.y, 11); });
  const MC = a._mouthC; if (!MC) return; const lineOn = P.smile.visible || (P.smileNeutral && P.smileNeutral.visible);
  const up = P.smile.visible && Math.abs(P.smile.rotation.z - (P.smileUp ?? 0)) < 0.6; const tgt = !P.smile.visible ? 0.08 : up ? (P.smile.scale.x > 1.05 ? 1.2 : 0.95) : -0.75;
  const c = spr('mc', lineOn ? tgt : (S.m.mc?.x ?? tgt), 9); const op = spr('mo', lineOn ? 1 : 0, 30); MC.m.visible = op > 0.5; if (lineOn) { P.smile.visible = false; if (P.smileNeutral) P.smileNeutral.visible = false; }
  MC.m.position.x = P.smile.position.x; const key = Math.round(c * 60); if (MC.built !== key) { MC.built = key; const N = 14, top = [], bot = []; for (let i = 0; i <= N; i++) { const x = -MC.w + (2 * MC.w * i) / N, y = -c * MC.h * (1 - (x / MC.w) ** 2) + c * MC.h * 0.45; top.push(new THREE.Vector2(x, y + MC.th / 2)); bot.push(new THREE.Vector2(x, y - MC.th / 2)); }
    const sh = new THREE.Shape([...top, ...bot.reverse()]); MC.m.geometry.dispose(); MC.m.geometry = new THREE.ShapeGeometry(sh); } }
// v1.71 stickman polish: each arm / leg is drawn as one soft line (rounded at the elbow / knee, a little thicker in the middle),
// a quick smear behind a hand or foot that moves very fast, and a little squeeze when the stickman turns between side and front view.
const RB_N = 16, _v3 = new THREE.Vector3();
function limbRibbon(A, lw, on) {
  let R = A._rb; if (!R) { const g = new THREE.BufferGeometry(); const pos = new Float32Array(RB_N * 6); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const idx = []; for (let i = 0; i < RB_N - 1; i++) { const a0 = 2 * i; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); } g.setIndex(idx);
    const m = new THREE.Mesh(g, mat(INK)); m.position.z = 0.0005; m.frustumCulled = false; A.top.add(m); R = A._rb = { m, g, pos, segU: A.top.children[0], segL: A.knee.children[0], U: -A.knee.position.y, L: -A.end.position.y, key: null }; }
  R.m.visible = on; R.segU.visible = R.segL.visible = !on; if (!on) return;
  const k = A.knee.rotation.z, key = Math.round(k * 400); if (R.key === key) return; R.key = key;
  const U = R.U, L = R.L, sk = Math.sin(k), ck = Math.cos(k), r = Math.min(U, L) * 0.45 * Math.min(1, Math.abs(k) / 0.5);
  const P = []; for (let i = 0; i < 4; i++) P.push([0, -(U - r) * i / 3]);
  const ax = 0, ay = -U + r, bx = r * sk, by = -U - r * ck; for (let j = 1; j <= 8; j++) { const q = j / 8, w0 = (1 - q) * (1 - q), w1 = 2 * q * (1 - q), w2 = q * q; P.push([w0 * ax + w1 * 0 + w2 * bx, w0 * ay + w1 * -U + w2 * by]); }
  const ex = L * sk, ey = -U - L * ck; for (let j = 1; j <= 4; j++) { const q = j / 4; P.push([bx + (ex - bx) * q, by + (ey - by) * q]); }
  const len = [0]; for (let i = 1; i < P.length; i++) len.push(len[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const tot = len[len.length - 1] || 1;
  let nx = 1, ny = 0; for (let i = 0; i < RB_N; i++) { const a_ = P[Math.max(0, i - 1)], b_ = P[Math.min(RB_N - 1, i + 1)]; const tx = b_[0] - a_[0], ty = b_[1] - a_[1], tl_ = Math.hypot(tx, ty); if (tl_ > 1e-6) { nx = -ty / tl_; ny = tx / tl_; }
    const w = lw * (0.8 + 0.34 * Math.sin(Math.PI * len[i] / tot)) / 2; const o = i * 6; R.pos[o] = P[i][0] + nx * w; R.pos[o + 1] = P[i][1] + ny * w; R.pos[o + 2] = 0; R.pos[o + 3] = P[i][0] - nx * w; R.pos[o + 4] = P[i][1] - ny * w; R.pos[o + 5] = 0; }
  R.g.attributes.position.needsUpdate = true; }
const _w1 = new THREE.Vector3(), _w2 = new THREE.Vector3(), _w3 = new THREE.Vector3();
function propFX(a, P, g, gait, WS, gaitP, k, st) { /* v1.73 a stone that is picked up / thrown, and the elder's walking stick */
  const hand = P.armF?.end; if (!hand || !a.o) return; if (!g.ball && st.holding === 'stone') g = { ...g, ball: 'hand' }; const want = g.ball || (WS?.cane && !a._stick && gait ? 'cane' : null);
  if (!want) { if (a._ball) a._ball.visible = false; if (a._cane) a._cane.visible = false; a._rel = null; return; }
  a.o.updateMatrixWorld(true); hand.getWorldPosition(_w1); a.o.getWorldPosition(_w2); P.head ? P.head.getWorldPosition(_w3) : _w3.copy(_w2).setY(_w2.y + 1);
  const hW = Math.max(0.05, _w3.y - _w2.y), dir = Math.sign(_w1.x - _w2.x) || 1;
  if (g.ball) { if (!a._ball) { const b = new THREE.Group(); const o_ = new THREE.Mesh(new THREE.CircleGeometry(1, 20), mat('#111111')); const i_ = new THREE.Mesh(new THREE.CircleGeometry(0.72, 20), mat('#8a7a66')); i_.position.z = 0.01; b.add(o_, i_); a._ball = b; a.o.add(b); }
    const B_ = a._ball; B_.visible = true; let wx = _w1.x, wy = _w1.y;
    if (g.ball === 'ground') { wx = _w2.x + dir * 0.3 * hW; wy = _w2.y + 0.03 * hW; a._rel = null; }
    else if (g.ball === 'fly') { if (!a._rel) a._rel = { x: _w1.x, y: _w1.y, d: dir }; const q = Math.max(0, g.flyQ || 0); wx = a._rel.x + a._rel.d * 2.2 * hW * q; wy = a._rel.y + 0.55 * hW * q - 1.4 * hW * q * q; if (q > 1) B_.visible = false; }
    else a._rel = null;
    _w3.set(wx, wy, _w1.z + 0.01); a.o.worldToLocal(_w3); B_.position.set(_w3.x, _w3.y, (P.body?.position.z || 0) + 0.2); const sc = 0.045 * k; B_.scale.set(sc, sc, 1); }
  else if (a._ball) a._ball.visible = false;
  if (want === 'cane') { if (!a._cane) { const c_ = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat('#6b4a2b')); a._cane = c_; a.o.add(c_); }
    const C_ = a._cane; C_.visible = true; const ph_ = ((gaitP % 1) + 1) % 1, ahead = _w1.x + dir * 0.16 * hW; let cs = a._ct; if (!cs || Math.abs(cs.x - _w1.x) > 0.6 * hW) cs = a._ct = { x: ahead, from: ahead, ph: ph_ }; if (ph_ < cs.ph - 0.5) { cs.from = cs.x; cs.x = ahead; } cs.ph = ph_; /* v1.74 the stick is planted, stays put while the person walks past it, then lifts and moves ahead once each stride */
    const mv_ = Math.min(1, ph_ / 0.22), e_ = mv_ * mv_ * (3 - 2 * mv_); const tipX = mv_ < 1 ? lerp(cs.from, cs.x, e_) : cs.x, tipY = _w2.y + (mv_ < 1 ? Math.sin(Math.PI * mv_) * 0.05 * hW : 0);
    const top = _w3.set(_w1.x, _w1.y + 0.02 * hW, _w1.z); a.o.worldToLocal(top); const tx = top.x, ty = top.y; const tip = _w3.set(tipX, tipY, _w1.z); a.o.worldToLocal(tip);
    const dx = tip.x - tx, dy = tip.y - ty, L = Math.hypot(dx, dy); C_.position.set((tip.x + tx) / 2, (tip.y + ty) / 2, (P.body?.position.z || 0) + 0.15); C_.rotation.z = Math.atan2(dy, dx); C_.scale.set(L, 0.022 * k, 1); }
  else if (a._cane) a._cane.visible = false; }
function stickPolish(a, t, st, face, gait, emo) { const P = a.parts, LF = st.life || {}; if (!P?.armF) return;
  const lw = a._lw; if (lw) { const on = (LF.stCurve ?? 1) > 0; for (const A of [P.armF, P.armB, P.legF, P.legB]) limbRibbon(A, lw, on); }
  const S = (a._pol ||= { t: null, p: {}, m: {}, f: null, ft: -9 }); const dt = S.t == null ? -1 : t - S.t; if (dt !== 0) S.t = t; const okDt = dt > 0 && dt < 0.1;
  if (S.f != null && S.f !== face && okDt) S.ft = t; S.f = face; { const q = (t - S.ft) / 0.16; if (q >= 0 && q < 1) a.o.scale.x *= 1 - 0.1 * Math.sin(Math.PI * Math.min(1, q * 1.4 + 0.3)) * (1 - q); } /* turn squeeze */
  { const shk = /^(surprised|shocked|scared|panic)$/.test(emo || ''); if (shk && !S.shk && okDt) S.pt = t; S.shk = shk; const q = S.pt != null ? (t - S.pt) / 0.6 : 9; const pop = (LF.stPop ?? 1) > 0 && q >= 0 && q < 1 ? (q < 0.18 ? 1 + 0.85 * Math.sin(Math.PI / 2 * q / 0.18) : 1 + 0.85 * Math.exp(-(q - 0.18) * 5) * Math.cos((q - 0.18) * 14)) : 1;
    for (const e of P.eyes || []) { e.userData.s0 ??= e.scale.clone(); e.scale.set(e.userData.s0.x * pop, e.userData.s0.y * pop, e.userData.s0.z); } } /* v1.72 eyes pop out for a moment when shocked */
  const smOn = (LF.stSmear ?? 1) > 0; if (!smOn) { for (const k_ in S.m) S.m[k_].visible = false; S.p = {}; return; }
  a.o.updateMatrixWorld(true); const H = a.H || a.height || 1.7;
  for (const [nm, A, z] of [['F', P.armF, 0.059], ['B', P.armB, -0.051], ['lF', P.legF, 0.039], ['lB', P.legB, -0.041]]) {
    A.end.getWorldPosition(_v3); a.o.worldToLocal(_v3); const x = _v3.x, y = _v3.y, pr = S.p[nm]; S.p[nm] = { x, y }; let m = S.m[nm];
    let k_ = 0; if (pr && okDt && !(nm[0] === 'l' && gait)) { const sp = Math.hypot(x - pr.x, y - pr.y) / dt, thr = 2.3 * H; if (sp > thr) k_ = Math.min(1, (sp - thr) / (1.5 * thr)); }
    if (!k_) { if (m) m.visible = false; continue; }
    if (!m) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(36), 3)); const ix_ = []; for (let l = 0; l < 3; l++) ix_.push(l * 4, l * 4 + 1, l * 4 + 2, l * 4, l * 4 + 2, l * 4 + 3); g.setIndex(ix_); const mt = new THREE.MeshBasicMaterial({ color: new THREE.Color(INK), transparent: true, depthWrite: false, side: THREE.DoubleSide }); mt.userData.outlineParameters = { visible: false }; m = S.m[nm] = new THREE.Mesh(g, mt); m.frustumCulled = false; a.o.add(m); }
    const dx = x - pr.x, dy = y - pr.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, nx = -uy, ny = ux, lw_ = H * 0.0045, ps = m.geometry.attributes.position.array; const ln_ = Math.min(H * 0.5, d * 1.6);
    [[-1, 0.75], [0, 1], [1, 0.6]].forEach(([o, f], l) => { const cx = x - ux * H * 0.05 + nx * o * H * 0.028, cy = y - uy * H * 0.05 + ny * o * H * 0.028, tx = cx - ux * ln_ * f, ty = cy - uy * ln_ * f; ps.set([cx + nx * lw_, cy + ny * lw_, z, cx - nx * lw_, cy - ny * lw_, z, tx - nx * lw_ * 0.3, ty - ny * lw_ * 0.3, z, tx + nx * lw_ * 0.3, ty + ny * lw_ * 0.3, z], l * 12); }); /* three speed lines behind the hand / foot */ m.geometry.attributes.position.needsUpdate = true; m.material.opacity = 0.35 + 0.45 * k_; m.visible = true; } }
// v1.56.3 listening stickmen: while someone else talks they do not stand like a pole — now and then a hand goes to the hip,
// both hands to the hips, a hand to the chin or the arms are folded, held for a few seconds, then back down.
const LISTEN_P = ['hands_hips', 'hand_hip', 'chin', 'arms_crossed', 'hand_hip', 'chin'];
function listenPose(a, t, seed) { if (!a._lph) { let r = Math.floor(seed * 1e6 + 99) % 2147483647 || 11; const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647; const L = []; let t0 = 1.5 + rnd() * 3;
    for (let i = 0; i < 200; i++) { const d = 3 + rnd() * 3.5; L.push({ t0, d, k: LISTEN_P[Math.floor(rnd() * LISTEN_P.length)] }); t0 += d + 3 + rnd() * 5; } a._lph = L; }
  const L = a._lph; let cur = null; for (const p of L) { if (p.t0 > t) break; if (t < p.t0 + p.d) { cur = p; break; } } if (!cur) return null;
  const q = Math.min(1, (t - cur.t0) / 0.6, (cur.t0 + cur.d - t) / 0.6); if (q <= 0) return null; const w = q * q * (3 - 2 * q);
  const pr = cur.k === 'hand_hip' ? { open: true, armF: { ang: 28, ext: 0.42 } } : POSE_PRESETS[cur.k]; if (!pr) return null; const { emotion, mouth, eyes, label, ...rest } = pr; return { ...rest, w }; }
// v1.56.1 human talking gestures (stickmen): gesture phrases like a real speaker — the hands rise (prepare), make a few
// beats on the words (stroke), hold, then go back down or flow into the next gesture; sometimes both hands rest.
const TALK_G = ['rest', 'explain', 'open', 'beat', 'explain', 'chest', 'open', 'rest', 'beat', 'shrug', 'explain', 'open'];
function talkPhrases(a, seed) { if (a._tph) return a._tph; let r = Math.floor(seed * 1e6) % 2147483647 || 7; const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647; const L = []; let t0 = -rnd() * 1.5, prev = '';
  for (let i = 0; i < 400; i++) { let ty = TALK_G[Math.floor(rnd() * TALK_G.length)]; if (ty === prev && ty !== 'beat') ty = 'beat'; if (ty === 'shrug' && rnd() < 0.5) ty = 'open'; const d = ty === 'rest' ? 0.7 + rnd() * 0.8 : 1.1 + rnd() * 1.1; L.push({ t0, d, ty, side: rnd() < 0.72 ? 'F' : 'B', beat: 1.6 + rnd() * 0.9, amp: 0.7 + rnd() * 0.6 }); t0 += d; prev = ty; }
  return (a._tph = L); }
function talkPose(ty, side, front, Lr, dS, U, Lo) { const P_ = (x, y) => ({ x: x * Lr, y: y * Lr });
  if (front) { /* front view: upper arm close to the body, forearm out to the side ("L"), like a person seen from the front */
    const fk = (a1, a2, sgn) => { const x = U * Math.sin(a1) + Lo * Math.sin(a1 + a2), y = -U * Math.cos(a1) - Lo * Math.cos(a1 + a2); return sgn > 0 ? { x, y } : { x: -dS - x, y }; };
    const A = { rest: [0.07, 0.12], low: [0.1, 0.4], explain: [0.2, 1.28], open: [0.26, 1.05], beat: [0.16, 0.95], shrug: [0.36, 1.45], count: [0.22, 1.9] };
    let f = A.rest, b = A.rest, hF = '', hB = '';
    if (ty === 'explain' || ty === 'chest') { if (side === 'F') { f = A.explain; b = A.low; hF = 'palm'; } else { b = A.explain; f = A.low; hB = 'palm'; } }
    else if (ty === 'open') { f = b = A.open; hF = hB = 'palm'; } else if (ty === 'beat') { f = b = A.beat; } else if (ty === 'shrug') { f = b = A.shrug; hF = hB = 'palm'; } else if (ty === 'count') { f = A.count; b = A.low; hF = 'two'; }
    return { F: fk(f[0], f[1], 1), B: fk(b[0], b[1], -1), hF, hB, sh: ty === 'shrug' ? 1 : 0 }; }
  const hangF = P_(0.05, -0.97), hangB = P_(0.02, -0.97); const B_ = (x, y) => P_(x * 0.85, y); /* side view: the far hand stays a bit behind */
  let F = hangF, B = hangB, hF = '', hB = '', sh = 0;
  if (ty === 'explain') { if (side === 'F') { F = P_(0.55, -0.36); hF = 'palm'; B = B_(0.1, -0.86); } else { B = P_(0.48, -0.4); hB = 'palm'; F = P_(0.18, -0.86); } }
  else if (ty === 'open') { F = P_(0.55, -0.38); B = P_(0.44, -0.44); hF = hB = 'palm'; }
  else if (ty === 'beat') { F = P_(0.44, -0.48); B = P_(0.36, -0.52); }
  else if (ty === 'chest') { F = P_(0.2, -0.34); hF = 'palm'; B = B_(0.08, -0.9); }
  else if (ty === 'shrug') { F = P_(0.45, -0.36); B = P_(0.36, -0.38); hF = hB = 'palm'; sh = 1; }
  else if (ty === 'count') { F = P_(0.48, -0.36); hF = 'two'; B = B_(0.1, -0.86); }
  return { F, B, hF, hB, sh }; }
function humanTalk(a, P, t, st, front, seed, em) { const Lr = P.armU + P.armL, dS = P.shoulderF.x - P.shoulderB.x; const L = talkPhrases(a, seed); const tt = t + seed * 7;
  let i = 0; { let lo = 0, hi = L.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (L[m].t0 <= tt) lo = m; else hi = m - 1; } i = lo; } const cur = L[i], prv = L[Math.max(0, i - 1)];
  const ez = (q) => { q = Math.max(0, Math.min(1, q)); return q * q * (3 - 2 * q); };
  const pc = talkPose(cur.ty, cur.side, front, Lr, dS, P.armU, P.armL), pp = talkPose(prv.ty, prv.side, front, Lr, dS, P.armU, P.armL); const into = ez((tt - cur.t0) / 0.42); /* prepare: ease from the last gesture into this one */
  const q = Math.min(1, st.talk * 1.6); const hang = talkPose('rest', 'F', front, Lr, dS, P.armU, P.armL); const mix = (A, B_, k_) => ({ x: A.x + (B_.x - A.x) * k_, y: A.y + (B_.y - A.y) * k_ });
  let F = mix(pp.F, pc.F, into), B = mix(pp.B, pc.B, into); F = mix(hang.F, F, q); B = mix(hang.B, B, q);
  if (cur.ty !== 'rest' && into > 0.6) { const ph = (tt - cur.t0 - 0.42) * cur.beat; const b = Math.pow(Math.max(0, Math.sin(ph * Math.PI * 2)), 3) * (0.045 + 0.06 * em) * cur.amp * Lr * q; /* beats: a quick small drop of the hand on the words, then back up */
    if (cur.ty === 'beat' || cur.ty === 'open' || cur.ty === 'count') { F.y -= b; B.y -= b * 0.8; } else if (cur.side === 'F') F.y -= b; else B.y -= b; const dr = Math.sin(tt * 0.9 + seed) * 0.015 * Lr; F.x += dr; B.x -= dr * 0.6; }
  const sh = (pp.sh + (pc.sh - pp.sh) * into) * q; return { F, B, hF: into > 0.5 ? pc.hF : pp.hF, hB: into > 0.5 ? pc.hB : pp.hB, shrug: sh, flip: front }; }
// v1.55 human walk (stickman): hip and knee angles of a real walk over one cycle (heel strike at 0), the planted foot never slides
const HG_HIP = [[0, 24], [0.12, 19], [0.3, 4], [0.5, -16], [0.6, -10], [0.75, 16], [0.88, 27], [1, 24]], HG_KNEE = [[0, 3], [0.13, 17], [0.3, 5], [0.45, 7], [0.6, 40], [0.72, 62], [0.86, 26], [0.96, 3], [1, 3]], HG_ROT = [[0, -0.3], [0.1, 0], [0.42, 0], [0.55, 0.35], [0.62, 0.7], [0.72, 0.25], [0.9, -0.1], [1, -0.3]];
const HGK = (pts, u) => { u = ((u % 1) + 1) % 1; for (let i = 1; i < pts.length; i++) if (u <= pts[i][0]) { const [u0, v0] = pts[i - 1], [u1, v1] = pts[i]; const q = (u - u0) / (u1 - u0); return v0 + (v1 - v0) * (1 - Math.cos(Math.PI * q)) / 2; } return pts[0][1]; };
const HG_T = new Map();
function humanGait(d, rt) { // d: distance walked in leg lengths, rt: thigh / leg
  const D = Math.PI / 180; const leg = (u) => ({ h: HGK(HG_HIP, u) * D, k: HGK(HG_KNEE, u) * D, r: HGK(HG_ROT, u) }); const at = (L) => [rt * Math.sin(L.h) + (1 - rt) * Math.sin(L.h - L.k), rt * Math.cos(L.h) + (1 - rt) * Math.cos(L.h - L.k)];
  const key = Math.round(rt * 1000); let T = HG_T.get(key);
  if (!T) { const N = 400, cum = [0]; let prev = null; for (let i = 0; i <= N; i++) { const A = at(leg(i / N)), B = at(leg(i / N + 0.5)); if (prev) { const dx = A[1] >= B[1] ? prev[0][0] - A[0] : prev[1][0] - B[0]; cum.push(cum[i - 1] + Math.max(0, dx)); } prev = [A, B]; } T = { cum, N, L: cum[N] }; HG_T.set(key, T); }
  const n = Math.floor(d / T.L), rem = d - n * T.L; let lo = 0, hi = T.N; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T.cum[m] <= rem) lo = m; else hi = m; }
  const f = T.cum[hi] > T.cum[lo] ? Math.min(1, Math.max(0, (rem - T.cum[lo]) / (T.cum[hi] - T.cum[lo]))) : 0; const ph = (lo + f) / T.N; const F = leg(ph), B = leg(ph + 0.5);
  return { ph, F, B, hh: Math.max(at(F)[1], at(B)[1]) }; }

// v1.54.19 hand spots for two-hand poses seen from the front: [x (× size), y, 'h' = from the head centre in head sizes | otherwise from the shoulders (× size)]
let flipB = false, flipF = false;
// one hand at a spot on the head (any view): [x in head sizes towards the face side, y in head sizes from the head centre]
const HEAD_SPOTS = { mouth: [0.55, -0.42], chin: [0.45, -0.75], brow: [0.62, 0.3], head: [-1.2, 0.6], cheek: [0.75, -0.3] };
const HAND_SPOTS = { mouth: { F: [0.035, -0.42, 'h'], B: [-0.035, -0.46, 'h'], over: true, out: true }, namaste: { F: [0.02, -0.12], B: [-0.02, -0.12] }, cross: { F: [0.12, -0.13], B: [-0.12, -0.15] }, cover_face: { F: [0.07, -0.05, 'h'], B: [-0.07, -0.05, 'h'], over: true },
  ears: { F: [0.25, 0.0, 'h'], B: [-0.25, 0.0, 'h'], over: true }, belly: { F: [0.05, -0.34], B: [-0.06, -0.3] }, clasp: { F: [0.03, -0.1], B: [-0.03, -0.12] }, heart: { F: [0.07, -0.07], B: [0.01, -0.09] },
  beg: { F: [0.03, -0.2], B: [-0.03, -0.2] }, cheeks: { F: [0.17, -0.45, 'h'], B: [-0.17, -0.45, 'h'], over: true }, palms_out: { F: [0.17, -0.05], B: [-0.17, -0.05], out: true } };
export function poseFlat(a, t, st) {
  const P = a.parts; a.o.visible = st.visible !== false; if (!a.o.visible) return;
  const yaw = st.yaw || 0; const face = Math.abs(yaw) < 0.45 ? 0 : Math.sign(yaw); // 0 = front view
  a._fBend = 0;
  a.o.position.copy(st.pos || new THREE.Vector3()); { const sq = st.turning ? Math.max(0, 1 - Math.abs(Math.abs(yaw) - 0.45) / 0.3) : 0; const q_ = sq * sq * (3 - 2 * sq); a.o.scale.set((face < 0 ? -1 : 1) * (1 - 0.3 * q_), 1 + 0.025 * q_, 1); } /* v1.54.35 a 2D turn: the body narrows right where the drawing changes from the front to the side, so the change reads as a turn, not a jump */
  const back = !!st.back; P.face.visible = !back; P.backHair.visible = back; P.deco.visible = !back; P.back.visible = !back; P.hairTop.visible = P.hairLine.visible = !back && !(a.ch.age === 'old' && a.ch.gender === 'male' && !a._keepTop); if (a._tuft) a._tuft.visible = !back; if (a._side) a._side.visible = !back;
  if (P.beanG) { const G = P.beanG, f = face === 0 ? 1 : 0; /* v1.54.33 bean seen from the front (or back): legs apart with the feet under them, an arm on each side — no crossed-looking legs */
    const sx = f ? G.W * 0.47 : G.W * 0.27, sb = f ? -sx : -G.shX; P.shoulderF.x = sx; P.shoulderB.x = sb; P.armF.top.position.x = sx; P.armB.top.position.x = sb; /* 3/4 view: the near arm hangs at the front edge of the bean, not across its middle */ P.armB.top.position.z = f ? 0.055 : -0.05; }
  { const fv = face === 0; /* v1.54.39 seen from the front (or back): both arms hang at the two sides in front of the body, and the far arm / leg take the same colour as the near ones (no arm hidden behind the body, no darker leg) */
    if (!a._fl) { const ink = new THREE.Color(INK), fills = (g) => { const o = []; g.traverse((m) => { if (m.isMesh && m.material && m.material.color && !m.material.color.equals(ink)) o.push(m); }); return o; };
      const pair = (gB, gF) => { const b = fills(gB), f = fills(gF); return b.length === f.length ? b.map((m, i) => [m, m.material, f[i].material]) : []; };
      a._fl = { sw: [...pair(P.armB.top, P.armF.top), ...pair(P.legB.top, P.legF.top)], bz: P.beanG ? -0.05 : P.armB.top.position.z, fx: P.armF.top.position.x, bx: P.armB.top.position.x, on: null }; }
    const FL = a._fl; if (FL.on !== fv) { FL.on = fv; for (const [m, mB, mF] of FL.sw) m.material = fv ? mF : mB; }
    P.armB.top.position.z = P.armB.top.userData.z0 = fv ? Math.abs(FL.fz ??= P.armF.top.position.z) * 0.9 : FL.bz;
    if (FL.on2 !== fv) { FL.on2 = fv; P.armB.top.traverse((m) => { if (m.userData.bLine) m.visible = fv; }); }
    if (!P.beanG) { const lx = fv ? 0.08 * P.k : 0.05 * P.k; P.legF.top.position.x = lx; P.legB.top.position.x = -lx; for (const L of [P.legF, P.legB]) { const ft = L.end.children[0]; if (ft) { ft.position.x = fv ? 0 : 0.035 * P.k; ft.scale.x = fv ? 0.75 : 1; } } } /* v1.54.39 front view: feet apart, each shoe right under its leg */
    if (!P.beanG) { const sx = fv ? Math.abs(FL.fx) * 1.12 : null; P.shoulderF.x = P.armF.top.position.x = fv ? sx : FL.fx; P.shoulderB.x = P.armB.top.position.x = fv ? -sx : FL.bx; } }
  if (a._pallu) a._pallu.visible = (st.life?.flutter ?? 1) > 0;
  const AC = (a._act ||= actingOf(a.ch)); const LF = st.life || {}; const LIdle = (LF.idle ?? 1) * AC.idle, LSq = LF.squash ?? 1, LSw = LF.swing ?? 1, LOv = LF.overshoot ?? 1; const seed = hash(a.id) * 10;
  if (a.stickman && ((st.life?.stListen ?? 1) > 0) && !st.talk && !st.pose && !st.gesture?.name && !st.walk && !st.run && !st.sit && !st.lie && !st.ride && !st.cuffed && !st.tk && !st.holdF && !st.holdB && !st.carryF && !st.carryB && !st.startle && !st.struggle) { const lp = listenPose(a, t, seed); if (lp) st = { ...st, pose: lp }; } /* v1.56.3 listener habits */
  const k = P.k, w = st.walk || 0, r = st.run || 0; const moving = Math.max(w, r); const WS0 = WALK_STYLES[st.walkStyle || a.ch?.walk_style || (a._stick ? 'elder' : '')] || null; const WS = !r && w ? WS0 : r && WS0?.wheel ? WS0 : null; /* v1.54.53 a cartoon runner keeps wheel legs when running too */
  const dist = st.walkDist != null ? st.walkDist : t * 1.2; const ph = (dist / (r ? 1.4 : 0.85)) * Math.PI * 2 + a.id.length;
  // legs
  const PZ0 = st.pose && st.pose.w > 0.3 && !st.lie ? st.pose : null, pSit = PZ0 && !st.poseSeat && (PZ0.sit === 'chair' || PZ0.sit === 'floor') ? Math.min(1, PZ0.w) : 0; /* v1.54.22 poseSeat: sitting on a chair in the picture (st.sit does it) */ /* v1.54.20 sitting poses */
  const sit = Math.max(st.sit || 0, pSit), ride = st.ride || 0; let hipF = 0, hipB = 0, kneeF = 0, kneeB = 0;
  const seat = Math.max(sit, ride);
  if (P.beanG) { const G = P.beanG, f = face === 0 ? 1 : 0, still = !moving && seat < 0.5 && !st.lie; /* v1.54.33 a standing bean keeps its legs apart (front and 3/4 view) — they no longer overlap like crossed legs */
    const lx = still ? (f ? 0.15 : 0.12) * G.k : G.legX; P.legF.top.position.x = lx; P.legB.top.position.x = -lx; const fx = still && f ? 0 : G.footX; for (const L of [P.legF, P.legB]) { const ft = L.end.children[0]; if (ft) { ft.position.x = fx; ft.scale.y = still && f ? 0.8 : 1; } } }
  // gait with planted feet: each foot stays on the ground while the body passes over it (no sliding), then swings forward with a lift
  let skSw = 0, drop = 0, gaitP = 0, gait = false, rollF = 0, rollB = 0; a._hgOn = null;
  const settle_ = !moving ? Math.min(1, st.settle || 0) : 0; if ((moving || settle_ > 0.02) && seat < 0.5 && !st.lie) { gait = true; const run = r > 0; const legL = P.thigh + P.shin; const S = (run ? 0.95 : 0.6) * legL * (WS?.step || 1) * (a._step || 1) * (AC.speed < 0.8 ? 0.85 : 1), sF = run ? 0.38 : 0.62, L = S / sF, lift = (run ? 0.18 : 0.065) * k * (WS?.lift ?? 1) * (a.stickman && (st.slopeLean || 0) > 0.02 ? 2.4 : 1) * (a._step < 1 ? 0.4 + 0.6 * a._step : 1); // short cartoon steps: the standing leg stays almost straight
    gaitP = (((dist / L) + (a.id.length % 7) * 0.13) % 1 + 1) % 1; if (WS?.jerk) gaitP = Math.floor(gaitP * 8) / 8;
    const foot = (u) => { u = ((u % 1) + 1) % 1; if (u < sF) return { x: S / 2 - (u / sF) * S, y: 0, st: true }; const v = (u - sF) / (1 - sF); const e = v * v * (3 - 2 * v); return { x: -S / 2 + e * S, y: lift * Math.sin(Math.PI * v), st: false }; };
    const fF = foot(gaitP), fB = foot(gaitP + 0.5); const roll = (u) => { u = ((u % 1) + 1) % 1; if (u < 0.14) return 0.32 * (1 - u / 0.14); if (u < sF && u > sF - 0.16) return -0.55 * ((u - (sF - 0.16)) / 0.16); if (u >= sF) { const v = (u - sF) / (1 - sF); return -0.55 * (1 - Math.min(1, v * 3)) + 0.18 * Math.sin(Math.PI * v); } return 0; }; rollF = roll(gaitP); rollB = roll(gaitP + 0.5); const reach = legL * 0.995; let hh = Infinity;
    for (const f of [fF, fB]) if (f.st) hh = Math.min(hh, Math.sqrt(Math.max(0.01, reach * reach - f.x * f.x)));
    if (hh === Infinity) hh = reach + lift * 0.35; // both feet in the air (running)
    hh = Math.min(hh, legL); drop = legL - hh; const ank = 0.03 * k;
    const legIK = (f, rl = 0) => { const sol = ik(-f.x, f.y + ank + (a.stickman && f.st ? (Math.max(0, -rl) * 0.2 + Math.max(0, rl) * 0.07) * legL : 0) - hh, P.thigh, P.shin); return [-sol.sh, -sol.el]; }; /* v1.71 stickman: heel lifts on the toe at push-off, toe stays on the ground */
    [hipF, kneeF] = legIK(fF, rollF); [hipB, kneeB] = legIK(fB, rollB);
    if (P.humanG && !WS && !run) { const ag_ = (a.ch?.age === 'old' ? 0.72 : 1) * Math.min(1, a._step || 1); /* v1.68.1 long clothes (lungi, lehenga, saree…): smaller steps so the legs stay inside */ /* v1.56.5 elders: shorter, slower steps */ const hg = humanGait(dist / legL / (ag_ < 1 ? 0.8 : 1) + (a.id.length % 7) * 0.2, P.thigh / legL); hipF = hg.F.h * ag_; kneeF = -hg.F.k * ag_; hipB = hg.B.h * ag_; kneeB = -hg.B.k * ag_; rollF = -hg.F.r; rollB = -hg.B.r; drop = legL * (1 - hg.hh); gaitP = hg.ph; if (moving) a._hgOn = [hipF, hipB]; } /* v1.55 stickman: the human walk */
    if (!run && (a._step || 1) < 0.95 && !P.beanG) { skSw = Math.sin(gaitP * Math.PI * 2) * 0.03 * (moving ? 1 : settle_); } /* v1.69.4 long skirt / saree: a soft side-to-side sway with the short steps */
    if (!moving) { const q_ = settle_ * settle_; hipF *= q_; kneeF *= q_; hipB *= q_; kneeB *= q_; drop *= q_; rollF *= q_; rollB *= q_; gait = false; } } /* v1.54.36 slowing down at the end of a walk: the stride closes smoothly instead of snapping to standing */ hipF = lerp(hipF, ride ? 1.1 : 1.55, seat); hipB = lerp(hipB, ride ? 1.0 : 1.5, seat); kneeF = lerp(kneeF, -1.55, seat); kneeB = lerp(kneeB, -1.55, seat); if (ride > 0.02 && st.rideType && st.rideType !== 'horse') { const LL = P.thigh + P.shin, ty = st.rideType; /* v1.64 riders' feet rest on the footpegs / floorboard / pedals instead of hanging to the ground */
    const pg = ty === 'scooter' ? [0.5, -0.3, 0.44, -0.31] : ty === 'cycle' ? [0.14, -0.56, 0.14, -0.56] : st.pillion ? [0.22, -0.36, 0.16, -0.37] : [0.3, -0.37, 0.22, -0.38];
    let [fxF, fyF, fxB, fyB] = pg; if (ty === 'cycle') { const ph_ = st.moving ? t * 8 : 0.6, R_ = 0.16; fxF += Math.cos(ph_) * R_; fyF += Math.sin(ph_) * R_; fxB += Math.cos(ph_ + Math.PI) * R_; fyB += Math.sin(ph_ + Math.PI) * R_; } /* pedalling */
    const sF = ik(-fxF * LL, fyF * LL, P.thigh, P.shin), sB = ik(-fxB * LL, fyB * LL, P.thigh, P.shin); hipF = lerp(hipF, -sF.sh, ride); kneeF = lerp(kneeF, -sF.el, ride); hipB = lerp(hipB, -sB.sh, ride); kneeB = lerp(kneeB, -sB.el, ride); } if (PZ0?.sit === 'floor') { hipF = lerp(hipF, 1.85, pSit); kneeF = lerp(kneeF, -3.45, pSit); hipB = lerp(hipB, 1.62, pSit); kneeB = lerp(kneeB, -3.2, pSit); } if (PZ0?.legs === 'cross' && seat > 0.5) { hipF += 0.4; kneeF -= 0.62; } if (PZ0?.sit === 'floor' && PZ0?.legs === 'knees') { hipF = lerp(hipF, 2.25, pSit); kneeF = lerp(kneeF, -1.3, pSit); hipB = lerp(hipB, 2.15, pSit); kneeB = lerp(kneeB, -1.2, pSit); } /* v1.73 on the floor, knees pulled up */ /* v1.54.21 floor: knees up, shins folded back flat (cross-legged); chair: one thigh over the other, the shin hangs */ /* floor: legs folded; one leg over the other */
  if (P.humanG && seat < 0.5 && !st.lie && !r && !(WS && moving)) { const q = moving ? 0 : 1 - (settle_ > 0.02 ? settle_ * settle_ : 0); if (q > 0) { const fs_ = face === 0 ? 0.45 : 1; hipF += 0.13 * q * fs_; hipB -= 0.12 * q * fs_; kneeF -= 0.03 * q; kneeB -= 0.04 * q; } } /* v1.55 a standing stickman keeps the feet a little apart */
  const gsp = st.gesture?.speed; a._gsp = gsp || 1; const g = gesture(st.gesture?.name || (st.talk ? 'talk' : ''), st.gesture?.k ?? 1, gsp ? st.gesture.t0 + (t - st.gesture.t0) * gsp : t, st.gesture?.ph ?? ((t * 0.5) % 1), P); /* v1.58.1 a faster / slower action moves the hands faster / slower */
  { const GB = st.gesture?.blend; if (GB) { const gA = gesture(GB.a.name, 1, t, GB.a.ph, P), gZ = gesture(GB.b.name, 1, t, GB.b.ph, P), u = GB.u, hg = { x: 0.03 * P.k, y: -(P.armU + P.armL) * 0.97 }; const mx = (p, q) => (!p && !q ? null : { x: lerp((p || hg).x, (q || hg).x, u), y: lerp((p || hg).y, (q || hg).y, u) }); Object.assign(g, u < 0.5 ? gA : gZ); g.F = mx(gA.F, gZ.F); g.B = mx(gA.B, gZ.B); g.tilt = lerp(gA.tilt || 0, gZ.tilt || 0, u); g.lean = lerp(gA.lean || 0, gZ.lean || 0, u); } } /* v1.69.1 one action flows into the next */
  if (g.crouch && !seat) { hipF += 0.55; hipB += 0.45; kneeF -= 1.0; kneeB -= 0.9; } if (g.squat && !seat) { const q_ = g.squat; hipF += 1.35 * q_; kneeF -= 2.4 * q_; hipB += 1.15 * q_; kneeB -= 2.2 * q_; } /* v1.74 a real squat: knees bend, feet stay down */
  if (WS?.wheel && gait && seat < 0.5 && !st.lie) { const ph_ = gaitP * Math.PI * 4; hipF = Math.sin(ph_) * 1.35; hipB = Math.sin(ph_ + Math.PI) * 1.35; kneeF = -0.35 - 0.9 * Math.max(0, Math.cos(ph_)); kneeB = -0.35 - 0.9 * Math.max(0, Math.cos(ph_ + Math.PI)); } /* v1.54.53 wheel legs: a fast circle of legs */
  { const sk = st.skid || 0; if (sk > 0 && seat < 0.5 && !st.lie && face !== 0) { hipF = lerp(hipF, 0.75, sk); kneeF = lerp(kneeF, -0.05, sk); hipB = lerp(hipB, -0.15, sk); kneeB = lerp(kneeB, -0.75, sk); } } /* v1.54.53 skid stop: the front heel digs in */
  if (WS?.crouch && !seat) { const c_ = WS.crouch; hipF += 0.55 * c_; hipB += 0.45 * c_; kneeF -= 1.0 * c_; kneeB -= 0.9 * c_; }
  if (g.kick) { hipF = -0.5 + 1.8 * g.kick; kneeF = -0.9 * (1 - g.kick); }
  if (st.lie) { hipF = hipB = kneeF = kneeB = 0; }
  P.legF.top.rotation.z = hipF; P.legF.knee.rotation.z = kneeF; P.legB.top.rotation.z = hipB; P.legB.knee.rotation.z = kneeB;
  P.legF.top.rotation.x = P.legB.top.rotation.x = P.legF.knee.rotation.x = P.legB.knee.rotation.x = 0; a._frontSit = 0;
  if (face === 0 && seat > 0.5 && ride < 0.5 && !st.lie) { const sg_ = back ? 1 : -1; /* v1.54.34 sitting seen from the front: the thighs come towards the camera (short), the shins hang straight down, knees apart */
    if (PZ0?.sit === 'floor' && pSit > 0.5) { const BF_ = P.beanG ? [1.3, -2.9] : [1.42, -2.55]; /* v1.54.35 bean: thighs less wide, shins tucked in */ hipF = BF_[0]; kneeF = BF_[1]; hipB = -BF_[0]; kneeB = -BF_[1]; P.legF.top.rotation.z = hipF; P.legF.knee.rotation.z = kneeF; P.legB.top.rotation.z = hipB; P.legB.knee.rotation.z = kneeB; } /* cross-legged: thighs out to both sides, shins crossed in front */
    else { const th = 1.3; hipF = hipB = kneeF = kneeB = 0; for (const L of [P.legF, P.legB]) { L.top.rotation.z = 0; L.knee.rotation.z = 0; L.top.rotation.x = sg_ * th; L.knee.rotation.x = -sg_ * th; } a._frontSit = 1; if (PZ0?.legs === 'cross') { const cq = [-0.6, 1.0]; /* v1.54.36 one leg over the other, seen from the front */ P.legF.top.rotation.z = cq[0]; P.legF.knee.rotation.z = cq[1]; P.legF.top.rotation.x = sg_ * 0.9; P.legF.top.position.z = Math.abs(P.legF.top.position.z) + 0.03; } } }
  P.legF.end.rotation.z = seat > 0.5 ? 0 : -(hipF + kneeF) + rollF; P.legB.end.rotation.z = seat > 0.5 ? 0 : -(hipB + kneeB) + rollB; // soles stay flat
  // body bob / lean / sit drop
  P.body.position.y = gait ? -drop : Math.sin(t * 1.7 + a.id.length) * 0.0045 * k; /* idle: slow breathing */ P.body.position.y -= seat * (P.thigh * (a._frontSit ? 0.73 : 0.95)) + (g.crouch || 0) * k + (g.squat ? P.thigh * (1 - Math.cos(1.25 * g.squat)) + P.shin * (1 - Math.cos(1.1 * g.squat)) : 0) + (PZ0?.sit === 'floor' ? pSit * P.shin * 0.9 : 0);
  { const on = PZ0?.sit === 'chair' && pSit > 0.5 && !st.sit; if (on && !a._stool) { const sg = new THREE.Group(), W_ = '#a8683c', D_ = '#7a4826'; /* v1.54.21 a real chair: seat, back rest, two legs */
      const top_ = pill(0.46 * k, 0.06 * k, W_, 0.014, 0.002, 0.02 * k); top_.position.x = -0.04 * k;
      const back = pill(0.07 * k, 0.5 * k, W_, 0.014, -0.002, 0.03 * k); back.position.set(-0.24 * k, 0.25 * k, 0);
      const rail = pill(0.2 * k, 0.06 * k, D_, 0.012, -0.001, 0.025 * k); rail.position.set(-0.2 * k, 0.36 * k, 0);
      const l1 = pill(0.045 * k, 1, D_, 0.012, -0.003, 0.006 * k), l2 = pill(0.045 * k, 1, D_, 0.012, -0.003, 0.006 * k); l1.position.x = -0.24 * k; l2.position.x = 0.15 * k;
      sg.add(back, rail, top_, l1, l2); sg.userData.legs = [l1, l2]; P.root.add(sg); a._stool = sg; }
    const onF = (on || (st.sit > 0.5 && (st.anchor?.chair || /chair|stool|kursi/i.test(st.anchor?.label || st.anchor?.name || '')))) && !!a._frontSit; /* v1.54.64 only a real chair gets the drawn chair — not a sofa / bench / bed in the picture (a seat place there is just 'seat') */ /* v1.54.35 also on a chair from the background picture: from the front a front chair is drawn under the person */ if (onF && !a._stoolF) { const sg = new THREE.Group(), W_ = '#a8683c', D_ = '#7a4826', cw = Math.max(0.5 * k, (P.beanG ? P.beanG.W : 0.36 * k) * 1.35); /* v1.54.34 the same chair seen from the front: back rest behind the body, seat, two legs */
      const bk = pill(cw * 0.9, 0.5 * k, W_, 0.014, -0.16, 0.05 * k); bk.position.y = 0.27 * k; const st_ = pill(cw, 0.07 * k, W_, 0.014, -0.15, 0.025 * k);
      const l1 = pill(0.05 * k, 1, D_, 0.012, -0.165, 0.008 * k), l2 = pill(0.05 * k, 1, D_, 0.012, -0.165, 0.008 * k); l1.position.x = -cw * 0.42; l2.position.x = cw * 0.42; sg.add(bk, st_, l1, l2); sg.userData.legs = [l1, l2]; P.root.add(sg); a._stoolF = sg; }
    if (a._stoolF) { a._stoolF.visible = onF; if (onF) { const hy = P.body.position.y + P.legF.top.position.y - 0.02 * k; a._stoolF.position.set(0, hy, 0); a._stoolF.userData.legs.forEach((l) => { l.scale.y = Math.max(0.05, hy); l.position.y = -hy / 2; }); } }
    if (a._stool) { a._stool.visible = on && !onF; if (on && !onF) { const hy = P.body.position.y + P.legF.top.position.y - 0.045 * k; a._stool.position.set(0, hy, -0.12); a._stool.userData.legs.forEach((l) => { l.scale.y = Math.max(0.05, hy); l.position.y = -hy / 2; }); } } } /* a plain stool under a person who sits in a pose */ P.body.rotation.z = -(g.lean + (st.slopeLean || 0) + (moving ? (r ? 0.14 : 0.04) : 0) + (st.struggle ? Math.sin(t * 13) * 0.08 * st.struggle : 0)); P.body.rotation.z += skSw;
  const still = !moving && !seat && !st.lie; if (still && LIdle) { P.body.position.x = Math.sin(t * 0.55 + seed) * 0.012 * k * LIdle; P.body.rotation.z += Math.sin(t * 0.5 + seed * 1.7) * 0.012 * LIdle; } else P.body.position.x = 0; /* v1.31 idle: weight shift */
  { const sk = st.skid || 0; if (sk > 0 && !st.lie) { P.body.rotation.z += 0.32 * sk * (face === 0 ? 0 : 1); P.body.position.y -= 0.03 * k * sk; } } /* v1.54.53 skid: lean back */
  { const on = !!(WS?.wheel && gait && seat < 0.5 && !st.lie); if (on && !a._wheel) { const G_ = new THREE.Group(); const R_ = (P.thigh + P.shin) * 0.62; for (const [r_, op] of [[R_, 0.55], [R_ * 0.72, 0.35]]) { const m_ = new THREE.Mesh(new THREE.TorusGeometry(r_, 0.006 * k, 4, 32, Math.PI * 1.4), new THREE.MeshBasicMaterial({ color: 0x8a8f99, transparent: true, opacity: op, depthWrite: false })); m_.material.userData.outlineParameters = { visible: false }; G_.add(m_); } P.body.add(G_); a._wheel = G_; }
    if (a._wheel) { a._wheel.visible = on; if (on) { a._wheel.position.set(P.legF.top.position.x * 0.5, P.legF.top.position.y - (P.thigh + P.shin) * 0.5, -0.03); a._wheel.rotation.z = -gaitP * Math.PI * 8; } } } /* v1.54.53 speed swirl behind the wheel legs */
  if (WS) { const ph2 = Math.sin(gaitP * Math.PI * 2); P.body.rotation.z -= (WS.lean || 0) + (WS.sway || 0) * ph2 + (WS.wobble ? Math.sin(t * 2.3) * 0.1 : 0); if (WS.crouch) P.body.position.y -= WS.crouch * 0.1 * k; if (WS.hop) P.body.position.y += Math.abs(ph2) * WS.hop * 0.035 * k; if (WS.limp) P.body.position.y -= Math.max(0, ph2) * 0.03 * k; }
  // arms: IK to targets, or swing / hang
  const gk = st.gesture?.k ?? 1;
  const arm = (side, target) => { const A = side === 'F' ? P.armF : P.armB; const S = side === 'F' ? P.shoulderF : P.shoulderB;
    let sh, el; if (target) { const tx_ = target.x + (side === 'B' ? (P.shoulderF.x - S.x) : 0); let sol = ik(tx_, target.y, P.armU, P.armL, side === 'B' ? flipB : flipF); if (a.stickman && face === 0 && !st.lie) { const s2 = ik(tx_, target.y, P.armU, P.armL, !(side === 'B' ? flipB : flipF)); const o_ = side === 'B' ? -1 : 1; const ox1 = Math.sin(sol.sh) * o_ > 0.01, ox2 = Math.sin(s2.sh) * o_ > 0.01; if (ox1 && ox2 ? Math.cos(s2.sh) > Math.cos(sol.sh) + 1e-3 : ox2 || (!ox1 && Math.sin(s2.sh) * o_ > Math.sin(sol.sh) * o_)) sol = s2; } /* v1.56.3 Stickman seen from the front: the elbow never folds in across the body; of two outward elbows the lower one wins */ sh = sol.sh * gk; el = sol.el * gk; }
    else { const sw = gait ? Math.cos(gaitP * Math.PI * 2) * (side === 'F' ? -1 : 1) * (r ? 0.95 : 0.45) * (WS?.swing ?? 1) : 0; sh = sw + (side === 'F' ? 0.08 : -0.08) + (still ? Math.sin(t * 0.9 + seed + (side === 'F' ? 0 : 2)) * 0.03 * LIdle : 0); el = gait ? (r ? 1.5 : 0.3 + 0.15 * Math.max(0, sw)) : 0.12; if (seat > 0.5 && !moving) { if (a._frontSit) { sh = side === 'F' ? 0.1 : -0.1; el = 0.12; } else { sh = 0.55; el = 0.9; } } } /* v1.54.35 sitting from the front: hands rest at the sides, not reaching out to one side */
    if (a._hgOn && gait && !target) { const s_ = -((side === 'F' ? a._hgOn[0] : a._hgOn[1]) - 0.087) * 0.8; sh = s_ + (side === 'F' ? 0.04 : -0.04); el = 0.24 + Math.max(0, s_) * 0.7; } /* v1.55 stickman: each arm swings against its own leg */
    if (WS?.stiff && gait && !target) el = 0.04; A.top.rotation.z = sh; A.knee.rotation.z = el; };
  let F = g.F, B = g.B;
  if (WS?.hands && gait && !F && !B) { if (WS.hands === 'front') { F = { x: 0.2 * k, y: -0.16 * k }; B = { x: 0.26 * k, y: -0.14 * k }; } else if (WS.hands === 'chest') { F = { x: 0.08 * k, y: -0.06 * k }; B = { x: 0.12 * k, y: -0.05 * k }; } else if (WS.hands === 'back') { F = { x: -0.14 * k, y: -0.3 * k }; B = { x: -0.06 * k, y: -0.3 * k }; } }
  let shapeF = '', shapeB = ''; const em = (st.emph || 0) * (st.talk ? 1 : 0);
  let htFlip = false, htShrug = 0; if (P.humanG && st.talk && (LF.stTalk ?? 1) > 0 && !F && !B && !g.B && !gait && seat < 0.5 && !st.lie && !(st.tk && st.tk.k > 0.05)) { const fr_ = face === 0 && !back; const h_ = humanTalk(a, P, t, st, fr_, seed, em); F = h_.F; B = h_.B; shapeF = h_.hF; shapeB = h_.hB; htFlip = h_.flip; htShrug = h_.shrug; } /* v1.56.1 stickmen talk with real gesture phrases */
  if (st.talk && !F) { const sp = AC.speed, gm = AC.gest, c = Math.sin(t * 3.1 * sp), d = Math.sin(t * 5.3 * sp); F = { x: (0.2 + 0.06 * c * gm + 0.07 * em * gm) * k, y: (-0.14 + 0.07 * d * gm + 0.13 * em * gm) * k }; if (em > 0.45) shapeF = 'palm'; /* v1.54.16 the hand rises on stressed words */
    const tk = st.tk; if (tk && tk.k > 0) { const q = tk.k * Math.min(1, st.talk * 2); const T2 = tk.kind === 'open' ? { x: 0.27 * k, y: -0.03 * k } : tk.kind === 'chest' ? { x: 0.04 * k, y: -0.15 * k } : { x: 0.43 * k, y: -0.02 * k };
      F = { x: lerp(F.x, T2.x, q), y: lerp(F.y, T2.y, q) }; if (q > 0.4) shapeF = tk.kind === 'point' ? 'point' : 'palm'; if (tk.kind === 'open' && !B) { B = { x: lerp(0.03 * k, 0.33 * k, q), y: lerp(-(P.armU + P.armL) * 0.97, -0.05 * k, q) }; if (q > 0.4) shapeB = 'palm'; } } }
  if (st.cuffed) { F = { x: 0.14 * k, y: -0.3 * k }; B = { x: 0.3 * k, y: -0.3 * k }; }
  if (st.carryF && !g.F) F = st.carryF > 1 ? { x: 0.4 * k, y: -0.12 * k } : { x: 0.2 * k, y: -0.3 * k }; if (st.carryB && !g.B) B = st.carryB > 1 ? { x: 0.42 * k, y: -0.1 * k } : { x: 0.24 * k, y: -0.28 * k }; /* v1.26 holding something / giving it */
  const toSh = (q) => ({ x: q.x - P.shoulderF.x, y: q.y - P.shoulderF.y - P.body.position.y }); // root-local point → shoulder target
  if (st.holdF) F = toSh(st.holdF); if (st.holdB) B = toSh(st.holdB);
  a._stickOn = false; if (a._stick && seat < 0.5 && !st.lie && !g.F && !st.holdF && !st.carryF && !st.cuffed && !(st.pose && st.pose.w > 0.3 && st.pose.armF)) { /* v1.54.55 dadi / dada: the near hand rests on the stick; talking moves to the other hand */
    if (st.talk && F && !B && !g.B) B = { x: F.x + 0.03 * k, y: F.y }; const sw = gait ? Math.sin(gaitP * Math.PI * 2) * 0.035 * k : 0; F = { x: 0.25 * k + sw, y: -(P.armU + P.armL) * 0.52 }; shapeF = 'fist'; a._stickOn = true; }
  const PZ = st.pose && st.pose.w > 0 ? st.pose : null; let bFront = false, hOver = false; flipB = htFlip; flipF = false; /* v1.56.1 front view talking: the far arm is the mirror of the near one */ // editor pose: arms where the user put them
  if (PZ) { const Lr = P.armU + P.armL, w_ = PZ.w + ((PZ.wa ?? PZ.w) - PZ.w) * LOv; /* v1.31 anticipation + overshoot on the arms */ const hang = { x: 0.03 * k, y: -Lr * 0.97 }; const mix = (b0, tg) => ({ x: lerp(b0.x, tg.x, w_), y: lerp(b0.y, tg.y, w_) });
    const front = face === 0 && !back; const dS = P.shoulderF.x - P.shoulderB.x; /* v1.54.15 front view: one arm on each side — spread out (open poses) or in front of the body */
    const fr = (arm, sideSign) => { const tg = armTarget(arm, Lr); const out = arm.back || PZ.open || (arm.ext ?? 1) >= 0.75; if (!out && !PZ.armB && !PZ.hands && !PZ.spotF) return { x: sideSign * (0.06 * k + Math.abs(tg.x) * 0.22), y: tg.y + 0.02 * k }; /* v1.54.34 one hand showing a sign (thumbs up, OK, count …) from the front: raised beside the body, not across the face */ return { x: sideSign * (out ? Math.abs(tg.x) : -tg.x * 0.75), y: tg.y }; };
    const Fpre = F; if (PZ.armF) F = mix(F || hang, front ? fr(PZ.armF, 1) : armTarget(PZ.armF, Lr));
    if (PZ.armB && front && !(PZ.armB.back || PZ.open || (PZ.armB.ext ?? 1) >= 0.75) && w_ > 0.3) bFront = true; /* hands together in front: the far arm comes in front of the body */
    if (PZ.armB) { const tg = front ? fr(PZ.armB, -1) : armTarget(PZ.armB, Lr); if (!front && PZ.armF && !(PZ.armB.back || PZ.open || (PZ.armB.ext ?? 1) >= 0.75)) { tg.x += dS * 0.82; tg.y += 0.02 * k; } /* side view: the far hand peeks out next to the near one */ B = mix(B || hang, { x: (!front && PZ.armB.back ? -tg.x : tg.x) - dS, y: tg.y }); } /* v1.54.14 back: the far arm opens backwards, so both arms show from the side */
    if (PZ.spotF && HEAD_SPOTS[PZ.spotF]) { const [hx, hy] = HEAD_SPOTS[PZ.spotF], hr = P.headR; const tg_ = { x: (front ? hx * 0.35 : hx) * hr - P.shoulderF.x, y: P.headY + hy * hr - P.shoulderF.y }; if (PZ.spotF === 'head') { B = mix(B || hang, tg_); F = Fpre; } else { F = mix(F || hang, tg_); if (w_ > 0.5) hOver = true; } } /* on the head: the far arm goes up the back of the head, so it never crosses the face */ /* v1.54.19 finger on the lips, hand on the chin, salute at the brow … */
    if (front && PZ.hands && HAND_SPOTS[PZ.hands]) { const sp = HAND_SPOTS[PZ.hands], sy = P.shoulderF.y, hy = P.headY, hr = P.headR, at = ([x, y, base]) => ({ x: x * k + (base === 'h' ? 0 : 0) - P.shoulderF.x, y: (base === 'h' ? hy + y * hr : sy + y * k) - P.shoulderF.y }); /* v1.54.19 exact hand spots for two-hand poses (front view) */
      F = mix(F || hang, at(sp.F)); B = mix(B || hang, at(sp.B)); bFront = w_ > 0.3; flipB = w_ > 0.3; if (sp.out && w_ > 0.3) { flipB = false; flipF = true; } /* v1.78 hands held out: the elbows go outwards, not across the chest */ if (sp.over && w_ > 0.5) hOver = true; }
    if (front && P.beanG && PZ.sit === 'floor' && !PZ.hands && !PZ.spotF && !PZ.anim && (PZ.armF?.ang ?? 0) <= 40 && (PZ.armB?.ang ?? 0) <= 40) { const hx_ = 0.05 * k, hy_ = -Lr * 0.97; F = mix(Fpre || hang, { x: hx_, y: hy_ }); B = mix(B || hang, { x: -hx_ - dS, y: hy_ }); bFront = false; flipB = false; } /* v1.54.35 bean cross-legged from the front: the arms rest down at the sides (no elbows sticking out) */
    { const dl = ((PZ.lean || 0) * 0.35 + (PZ.nod || 0) * 0.25) * w_; if (dl && front) { a._fBend = dl; P.body.position.y -= Math.max(0, dl) * 0.06 * k; } else if (dl) { /* v1.54.34 front view: bow / lean is a dip of the head and shoulders towards the camera, not a tilt to one side */ /* v1.54.15 bend at the waist: the feet stay on the floor */ const h = P.legF.top.position.y, r0 = P.body.rotation.z, r1 = r0 - dl;
      P.body.position.x += -h * Math.sin(r0) + h * Math.sin(r1); P.body.position.y += h * Math.cos(r0) - h * Math.cos(r1); P.body.rotation.z = r1; P.legF.top.rotation.z += dl; P.legB.top.rotation.z += dl; } } if (PZ.crouch && !seat && !PZ.kneel) { const c_ = PZ.crouch * w_, m_ = front ? -1 : 1; /* v1.54.34 front: knees bend out to both sides */ P.body.position.y -= c_ * 0.11 * k; P.legF.top.rotation.z += 0.6 * c_; P.legB.top.rotation.z += m_ * (front ? 0.6 : 0.5) * c_; P.legF.knee.rotation.z -= 1.1 * c_; P.legB.knee.rotation.z -= m_ * (front ? 1.1 : 1.0) * c_; P.legF.end.rotation.z += 0.5 * c_; P.legB.end.rotation.z += m_ * 0.5 * c_; }
    if (PZ.kneel && !seat && front) { const c_ = PZ.kneel * w_, sh_ = P.shin || 0.28 * k; /* v1.54.34 kneel seen from the front: one foot planted (thigh towards the camera), the other knee on the floor (shin goes back) */ P.body.position.y -= c_ * sh_ * 0.9; P.legF.top.rotation.x = -1.2 * c_; P.legF.knee.rotation.x = 1.2 * c_; P.legB.knee.rotation.x = 1.45 * c_; }
    else if (PZ.kneel && !seat) { const c_ = PZ.kneel * w_, sh_ = P.shin || 0.28 * k; /* v1.54.19 kneel: the back knee on the floor, the front foot flat */
      P.body.position.y -= c_ * sh_ * 0.95; P.legF.top.rotation.z += 1.45 * c_; P.legF.knee.rotation.z -= 1.45 * c_; P.legB.top.rotation.z += 0.05 * c_; P.legB.knee.rotation.z -= 1.5 * c_; P.legB.end.rotation.z += 1.2 * c_; }
    if (PZ.jump) a.o.position.y += PZ.jump * 0.22 * k * w_;
    if (PZ.anim && (w_ > 0.2 || /^(bhangra|thumka|garba|disco)$/.test(PZ.anim))) { const an_ = PZ.anim; /* v1.54.20 moving poses: they repeat while the pose lasts */
      if (an_ === 'clap' && F && B) { const c_ = Math.abs(Math.sin(t * 8)) * w_, sg = Math.sign(F.x - B.x) || 1; F = { x: F.x + sg * c_ * 0.07 * k, y: F.y }; B = { x: B.x - sg * c_ * 0.07 * k, y: B.y }; }
      if (an_ === 'bye' && F) F = { x: F.x + Math.sin(t * 9) * 0.08 * k * w_, y: F.y };
      if (an_ === 'jump') { const ph_ = Math.abs(Math.sin(t * 5.5)); a.o.position.y += ph_ * 0.2 * k * w_; if (LSq) { const sq_ = Math.max(0, 1 - ph_ / 0.22) * 0.13 * w_ * LSq, sx_ = ph_ > 0.22 ? Math.abs(Math.cos(t * 5.5)) * 0.07 * w_ * LSq : 0; a.o.scale.y *= 1 - sq_ + sx_; a.o.scale.x *= 1 + sq_ * 0.6 - sx_ * 0.5; } } /* v1.71 squash on landing, stretch on the way up */
      if (an_ === 'stomp') { const u1 = Math.max(0, Math.sin(t * 7)) * w_, u2 = Math.max(0, Math.sin(t * 7 + Math.PI)) * w_; P.legF.top.rotation.z += 0.55 * u1; P.legF.knee.rotation.z -= 0.9 * u1; P.legB.top.rotation.z += 0.55 * u2; P.legB.knee.rotation.z -= 0.9 * u2; P.body.position.y += (u1 + u2) * 0.012 * k; }
      if (an_ === 'laugh') { const b_ = Math.abs(Math.sin(t * 11)) * w_; P.body.position.y += b_ * 0.018 * k; P.body.rotation.z += Math.sin(t * 5.5) * 0.04 * w_; } /* v1.56.3 shaking with laughter */
      if (an_ === 'shiver') { P.body.position.x += Math.sin(t * 47) * 0.006 * k * w_; P.body.rotation.z += Math.sin(t * 39) * 0.015 * w_; } /* v1.56.3 trembling */
      if (an_ === 'bhangra') { const b_ = Math.sin(t * 7.5) * w_, up_ = Math.max(0, b_); P.body.position.y += Math.abs(b_) * 0.03 * k; P.body.rotation.z += Math.sin(t * 3.75) * 0.06 * w_; if (F) F = { x: F.x, y: F.y + b_ * 0.07 * k }; if (B) B = { x: B.x, y: B.y + b_ * 0.07 * k }; P.legF.top.rotation.z += 0.7 * up_; P.legF.knee.rotation.z -= 1.1 * up_; } /* v1.73 bhangra: shoulders pump, one knee kicks up */
      if (an_ === 'thumka') { const p_ = Math.pow(Math.max(0, Math.sin(t * 4.2)), 6) * w_; P.body.position.x += p_ * 0.1 * k; P.body.rotation.z += 0.3 * p_ - 0.05 * w_; P.legB.top.rotation.z -= 0.35 * p_; P.legF.knee.rotation.z -= 0.35 * p_; if (B) B = { x: B.x - p_ * 0.06 * k, y: B.y }; P.head.rotation.z += 0.15 * p_; } /* v1.73 thumka: a sharp hip jerk on the beat */
      if (an_ === 'garba') { const c_ = Math.abs(Math.sin(t * 6)) * w_, sg = F && B ? Math.sign(F.x - B.x) || 1 : 1; if (F && B) { F = { x: F.x + sg * c_ * 0.15 * k, y: F.y + Math.sin(t * 3) * 0.14 * k }; B = { x: B.x - sg * c_ * 0.15 * k, y: B.y + Math.sin(t * 3) * 0.14 * k }; } const st_ = Math.sin(t * 3) * w_; P.body.rotation.z += st_ * 0.14; P.body.position.y += Math.abs(Math.sin(t * 6)) * 0.02 * k * w_; P.legF.top.rotation.z += 0.6 * Math.max(0, st_); P.legF.knee.rotation.z -= 0.9 * Math.max(0, st_); P.legB.top.rotation.z -= 0.45 * Math.max(0, -st_); P.legB.knee.rotation.z -= 0.5 * Math.max(0, -st_); } /* v1.73 garba: clap and step */
      if (an_ === 'disco') { const on_ = Math.sin(t * 4) > 0 ? 1 : 0; if (F) F = on_ ? { x: 0.3 * k, y: 0.42 * k } : { x: 0.2 * k, y: -0.32 * k }; P.body.rotation.z += (on_ ? -0.12 : 0.08) * w_; P.body.position.y += Math.abs(Math.sin(t * 8)) * 0.015 * k; } /* v1.73 disco point: up, down */
      if (an_ === 'sway') { P.body.rotation.z += Math.sin(t * 3) * 0.12 * w_; P.body.position.x += Math.sin(t * 3) * 0.02 * k * w_; } } }
  const sitTr = (st.sit || 0) > 0.03 && (st.sit || 0) < 0.97 && !st.lie && !moving && face !== 0 && !st.pose ? Math.sin(Math.PI * st.sit) : 0; /* v1.69.1 sitting down / getting up from a chair: lean forward over the knees, hands on the thighs */
  if (sitTr > 0.05) { const Lr_ = P.armU + P.armL, q_ = Math.min(1, sitTr * 1.4); if (!F) F = { x: lerp(0.03 * k, 0.2 * k, q_), y: lerp(-Lr_ * 0.97, -Lr_ * 0.7, q_) }; if (!B) B = { x: lerp(0.02 * k, 0.24 * k, q_), y: lerp(-Lr_ * 0.97, -Lr_ * 0.72, q_) }; }
  { const xb = (AC.hunch || 0) * (seat > 0.5 || st.lie ? 0 : 1) + (AC.lean || 0) - (st.startle || 0) * 0.22 - (seat > 0.5 ? (st.seatLean || 0) * 0.35 : 0) + sitTr * 0.34; /* v1.54.29 leaning back on the seat */ if (xb && !st.lie) { /* v1.54.16 personality (elder bends, proud leans back) + startle jolt, bent at the waist */ const h = P.legF.top.position.y, r0 = P.body.rotation.z, r1 = r0 - xb;
    P.body.position.x += -h * Math.sin(r0) + h * Math.sin(r1); P.body.position.y += h * Math.cos(r0) - h * Math.cos(r1); P.body.rotation.z = r1; P.legF.top.rotation.z += xb; P.legB.top.rotation.z += xb; } }
  if (st.startle) { P.body.position.y += st.startle * 0.018 * k; if (!F) F = { x: 0.16 * k * st.startle, y: (-0.4 + 0.3 * st.startle) * k }; if (!B) B = { x: 0.2 * k * st.startle, y: (-0.4 + 0.3 * st.startle) * k }; }
  if (AC.bounce && still && !st.talk) P.body.position.y += Math.abs(Math.sin(t * 4.2 + seed)) * 0.012 * k * AC.bounce;
  if (g.air) a.o.position.y += g.air * k * (st.gesture?.k ?? 1); if (g.legsUp && !seat) { const u_ = g.legsUp * (st.gesture?.k ?? 1); P.legF.top.rotation.z += 0.9 * u_; P.legF.knee.rotation.z -= 0.5 * u_; P.legB.top.rotation.z += 0.5 * u_; P.legB.knee.rotation.z -= 0.7 * u_; } /* v1.74 knocked off the feet */
  if (WS?.cane && !a._stick && gait && !F && !g.F) F = { x: 0.3 * k, y: -0.36 * k }; /* v1.73 elder: the hand on the walking stick */
  arm('F', F); arm('B', B); if (face === 0 && !F && !B && !moving) { P.armB.top.rotation.z = -P.armF.top.rotation.z; P.armB.knee.rotation.z = -P.armF.knee.rotation.z; } { const fg = Math.max(-1, Math.min(1, Number(st.feetGap) || 0)), hg = Math.max(-1, Math.min(1, Number(st.handGap) || 0)); /* v1.54.41 gap between the feet and between the hands (editor: person / pose sliders) */
    if (fg && !moving && !gait && seat < 0.5 && !st.lie && ride < 0.5 && !(PZ && PZ.w > 0.3 && (PZ.crouch || PZ.kneel || PZ.sit || PZ.anim || PZ.legs)) && !g.kick && !g.crouch) { const fr_ = face === 0;
      const th = fr_ ? (fg > 0 ? fg * 0.22 : P.beanG ? fg * 0.1 : 0) : Math.max(0, fg) * 0.2; if (fr_ && fg < 0 && !P.beanG) { P.legF.top.position.x *= 1 + 0.4 * fg; P.legB.top.position.x *= 1 + 0.4 * fg; }
      P.legF.top.rotation.z += th; P.legB.top.rotation.z -= th; P.legF.end.rotation.z -= th; P.legB.end.rotation.z += th; P.body.position.y -= (P.thigh + P.shin) * (1 - Math.cos(th)); }
    if (hg && !st.lie && !st.cuffed) { const th = hg * (face === 0 ? (hg > 0 ? 0.32 : 0.1) : 0.16); if (!F) P.armF.top.rotation.z += th; if (!B) P.armB.top.rotation.z -= th; } } /* v1.54.39 front view, hands down: the two arms are mirror images (the far elbow no longer bends inwards) */ { const T_ = P.armB.top; T_.userData.z0 ??= T_.position.z; T_.position.z = hOver && bFront ? 0.16 : bFront ? 0.075 : T_.userData.z0; const U_ = P.armF.top; U_.userData.z0 ??= U_.position.z; U_.position.z = hOver ? 0.165 : U_.userData.z0; } /* hands over the face are drawn in front of the head */
  { const GH = { high_five: 'palm', dust_off: 'palm', slip: 'palm', handshake: 'palm', bless: 'stop', hold_cheek: 'palm', shoulder_hand: 'palm', ear_pull: 'fist', point: 'point', wave: 'palm', namaste: 'palm', pray: 'palm', clap: 'palm', hands_up: 'palm', salute: 'palm', angry: 'fist', punch: 'fist', shock: 'palm', cower: 'palm' }; const gn = st.gesture?.name; /* v1.54.16 hand shapes */
    const pzOn = PZ && PZ.w > 0.5; const hF = (pzOn && PZ.handF) || (gn && GH[gn]) || shapeF, hB = (pzOn && PZ.handB) || (gn && GH[gn] && gn !== 'point' ? GH[gn] : '') || shapeB;
    for (const [A, hs0] of [[P.armF, hF], [P.armB, hB]]) { if (!A.hands) continue; let hs = hs0 || (A.hands.relax && (LF.stFingers ?? 1) > 0 ? 'relax' : ''); if (hs === 'relax' && a._torsoBox) { const TB = a._torsoBox; P.body.updateMatrixWorld(true); const hv = A.end.getWorldPosition(new THREE.Vector3()); P.body.worldToLocal(hv); if (Math.abs(hv.x) < TB.x && hv.y > TB.y0 && hv.y < TB.y1) hs = ''; } /* v1.56.2 Stickman: fingers always visible */ for (const [n, gq] of Object.entries(A.hands)) gq.visible = n === hs && !st.lie; A.hand.scale.setScalar(hs === 'fist' || hs === 'thumb' ? 1.15 : hs === 'stop' ? 1.2 : 1);
      if (['thumb', 'two', 'three', 'ok', 'stop'].includes(hs) && A.hands[hs]) A.hands[hs].rotation.z = Math.PI - (P.body.rotation.z + A.top.rotation.z + A.knee.rotation.z); } } /* these hand shapes always point up */
  // head: tilt, nod, look; face
  P.head.rotation.z = -(g.tilt || 0) - (PZ ? (PZ.tilt || 0) * 0.45 * PZ.w - (PZ.wobble ? Math.sin(t * 9) * 0.13 * PZ.wobble * PZ.w : 0) : 0) + (st.talk ? (Math.sin(t * 2.3 + seed) * 0.6 + Math.sin(t * 3.7 + seed * 1.3) * 0.4) * 0.035 * st.talk : 0) /* v1.69.1 talking head moves are uneven, not a metronome */ + (gait ? Math.sin(gaitP * Math.PI * 4) * (r ? 0.05 : 0.03) : 0) + (still ? Math.sin(t * 0.83 + seed * 2) * 0.02 * LIdle : 0) - (st.nod || 0) * 0.16;
  if (!back) P.head.rotation.z += (AC.chin || 0) - em * 0.09 * AC.gest + (st.startle || 0) * 0.12; /* v1.54.16 stressed words: a small nod; shy: head down; proud: chin up */
  if (WS) P.head.rotation.z += -(WS.headDown || 0) * 0.5 + (WS.headBob ? Math.sin(gaitP * Math.PI * 4) * 0.07 * WS.headBob : 0) + (WS.look ? Math.sin(t * 3.1) * 0.18 : 0);
  P.head.position.y = P.headY + (gait ? -Math.cos(gaitP * Math.PI * 4) * 0.008 * k : 0); if (a._fBend > 0) P.head.position.y -= a._fBend * 0.13 * k; /* v1.54.34 front bow: the head dips */ P.torso.rotation.z = gait ? Math.sin(gaitP * Math.PI * 2) * 0.035 : 0;
  const FX = P.fx || { eyeX: 0.38 * P.headR, eyeY: 0.04 * k, lidY: 0.075 * k, lidDrop: 0.035 * k, browY: 0.115 * k, browUp: 0.025 * k, browBase: 0, smileY: -0.055 * k, frownY: -0.095 * k, look: 0.07 * k, shift: P.headR * 0.16, mouthShift: 0.04 * k };
  const side = face !== 0 && !back; if (a._nose) a._nose.visible = side; const tq = face === 0 && !back ? Math.min(1, Math.abs(yaw) / 0.45) : 0; P.face.position.x = side ? FX.shift : tq * FX.shift * 0.6 * Math.sign(yaw || 1); P.torso.scale.x = 1 - 0.1 * tq; /* v1.32 three-quarter view while turning */
  const emoKey = (PZ && PZ.emotion && PZ.w > 0.5 ? PZ.emotion : null) || g.face || st.emotion || 'neutral'; const fe = faceFx(emoKey, PZ); const DFk = Number(LF.doodle ?? (P.beanG ? 1 : 0)) || 0;
  if (DFk > 0 && DOODLE_ADD[emoKey]) { const ad = DOODLE_ADD[emoKey]; if (ad.eyeFx && !fe.eyeFx) fe.eyeFx = ad.eyeFx; if (ad.streams && !fe.streams) fe.streams = ad.streams; if (ad.blines && !fe.blines) fe.blines = ad.blines; if (ad.marks) fe.marks = [...new Set([...fe.marks, ...ad.marks])]; } /* v1.54.53 doodle faces: heart eyes, tear streams, shock lines … */
  if (fe.streams) fe.marks = fe.marks.filter((m) => m !== 'tears'); /* v1.54.19 a pose's own face wins over a gesture's */ const emo = fe.base; const tired = emo === 'tired' || emo === 'sleepy' || emo === 'bored'; /* v1.54.15 one face table for every character */
  const LD = st.lookDir || ''; const sac = !LD && !back ? saccade(a.id, t) : { x: 0, y: 0 }; const scr = face < 0 ? -1 : 1; if (fe.tilt && !back) P.head.rotation.z -= fe.tilt * 0.45;
  if (LD === 'up' || LD === 'roll_eyes') P.head.rotation.z += 0.16 * (face === 0 ? 0 : 1); else if (LD === 'down') P.head.rotation.z -= 0.24;
  const per = 3.3 + a.id.length * 0.31, q = (t + a.id.length * 1.7) % per; const blink0 = q < 0.14 ? 1 - Math.abs(q - 0.07) / 0.07 : 0; const E_ = (a._emoC ||= { k: emoKey, t: -9, last: -9 }); if (E_.k !== emoKey) { if (Math.abs(t - E_.last) < 0.2) E_.t = t; E_.k = emoKey; } E_.last = t; const eb = t - E_.t >= 0 && t - E_.t < 0.16 ? 1 - Math.abs(t - E_.t - 0.08) / 0.08 : 0; /* v1.69.4 a quick blink hides the jump when the face changes from one feeling to another */
  const blink = emo === 'sleep' || g.sipping ? 1 : Math.max(blink0, eb, tired ? 0.5 : 0);
  if (P.bags) P.bags.visible = tired && !back;
  const tq_ = (t + seed * 5) % 5.5, tGl = st.talk && g.look == null && st.look == null && !LD && !PZ && tq_ < 0.8 ? Math.sin((Math.PI * tq_) / 0.8) * Math.min(1, st.talk * 2) : 0; /* v1.69.1 a short thinking glance away (up and to the side) while talking */
  const gq = ((t + seed * 3) % 7), glance = (face === 0 ? 0.3 : -0.4) * tGl * (Math.floor((t + seed * 5) / 5.5) % 2 ? 1 : -1) + (still && !st.talk && g.look == null && st.look == null && !LD ? (gq < 1.2 ? Math.sin((Math.PI * gq) / 1.2) : 0) * (Math.floor((t + seed * 3) / 7) % 2 ? 1 : -1) * (face === 0 ? 0.2 : 0.6) * LIdle : 0); /* v1.54.40 front view: only a small glance, the face stays towards the camera */
  const lookD = LD === 'left' ? -scr : LD === 'right' ? scr : LD === 'around' ? Math.sin(t * 2.2) : LD === 'side_eye' ? (face === 0 ? 1 : -0.9) : LD === 'roll_eyes' ? Math.cos(t * 2.4) * 0.5 : LD === 'camera' ? (face === 0 ? 0 : -0.35) : null;
  const look = Math.max(-1.2, Math.min(1.2, glance + sac.x + (AC.look && lookD == null ? AC.look : 0) + (lookD != null ? lookD : g.look != null ? g.look : face === 0 ? 0 : 0.45) + (PZ ? (PZ.turn || 0) * PZ.w * (face < 0 ? -1 : 1) : 0)));
  const eyeDy = ((LD === 'up' ? 0.022 : LD === 'roll_eyes' ? 0.03 : LD === 'down' ? -0.02 : 0) + sac.y * 0.012 + tGl * 0.012 + (AC.look ? -0.008 : 0)) * k; /* v1.54.16 tiny eye movements */ P.eyes.forEach((e, i) => { e.userData.y0 ??= e.position.y; e.position.x = (i ? 1 : -1) * FX.eyeX + look * FX.look; e.position.y = e.userData.y0 + eyeDy; });
  const eyeMode = (st.startle || 0) > 0.25 ? 'wide' : fe.eyes || (LD === 'side_eye' ? 'half' : ''); P.lids.forEach((l, i) => { const bl = eyeMode === 'closed' ? 1 : eyeMode === 'wink' ? (i ? 0 : 1) : eyeMode === 'wide' ? 0 : eyeMode === 'half' ? Math.max(0.5, blink) : blink; l.scale.y = Math.max(0.01, bl); l.position.x = P.eyes[i].position.x; l.position.y = FX.lidY - bl * FX.lidDrop; const sh = l.userData.shut; if (sh) { sh.visible = bl > 0.65; if (sh.visible) { const up = emo === 'happy' || emo === 'laugh' || eyeMode === 'wink'; const r_ = (P.eyes[i].geometry?.parameters?.radius || 0.03 * k) * (P.eyes[i].geometry?.parameters?.radius ? Math.max(P.eyes[i].scale.x, P.eyes[i].scale.y) : 1); sh.position.set(P.eyes[i].position.x, P.eyes[i].position.y + (up ? -0.35 : 0.25) * r_, (l.position.z || 0.006) + 0.001); sh.rotation.z = up ? Math.PI * 0.075 : Math.PI * 1.075; } } });
  const browA = FX.browBase + (fe.browTilt != null ? fe.browTilt * 0.4 : emo === 'angry' ? 0.3 : emo === 'sad' || emo === 'scared' || emo === 'worried' ? -0.38 : emo === 'surprised' ? -0.1 : tired ? -0.05 : 0);
  const bOne = fe.browOne || (LD === 'side_eye' ? 0.6 : 0); P.brows.forEach((b, i) => { b.rotation.z = (i ? 1 : -1) * browA; b.position.x = P.eyes[i].position.x; b.position.y = FX.browY + (emo === 'surprised' ? FX.browUp : 0) - (tired ? FX.browUp * 0.4 : 0) + (fe.browUp ? fe.browUp * FX.browUp * 1.4 : 0) + (bOne && i === 1 ? FX.browUp * 1.6 * bOne : 0) + eyeDy * 0.6 + (em * 0.8 + (st.startle || 0) + (st.talk ? Math.max(0, Math.sin(t * 1.9 + seed * 2.1)) * 0.35 * Math.min(1, st.talk * 2) : 0)) * FX.browUp; }); /* v1.69.1 brows rise a little now and then while talking */
  if (P.tears) { const on = !back; P.tears.forEach((d, i) => { d.visible = on && !!fe.tears; if (d.visible) { const q = ((t * 0.9 + i * 0.37) % 1); d.position.x = P.eyes[i].position.x; d.position.y = FX.eyeY - 0.03 * k - q * 0.09 * k; d.material.opacity = 0.95 * (1 - q * 0.7); } });
    P.sweat.visible = !!fe.sweat; if (P.sweat.visible) P.sweat.position.y = P.headR * (0.55 - ((t * 0.35) % 1) * 0.4); P.anger.visible = !back && !!fe.anger; if (P.anger.visible) P.anger.scale.setScalar(1 + 0.12 * Math.sin(t * 9));
    P.cheeks.forEach((c) => { const bl = fe.blush || 0; if (a.stickman) { c.visible = !back && bl > 0.05; c.material.opacity = 0.8 * Math.min(1, bl); c.scale.set(1 + bl * 0.5, 0.6 + bl * 0.15, 1); return; } c.material.opacity = 0.45 + 0.45 * bl; c.scale.set(1 + bl * 0.9, 1 + bl * 0.5, 1); }); /* v1.56.3 Stickman: pink cheeks only when blushing */
    { /* v1.54.20 face details: tongue out, puffed cheeks, biting the lip */ const tg_ = (fe.tongue || 0) > 0.3 && !back, pf_ = (fe.puff || 0) > 0.3 && !back, bt_ = (fe.bite || 0) > 0.3 && !back;
      if ((tg_ || pf_ || bt_) && !a._fd) { const kk = P.k || 1; const tongue = pill(0.05 * kk, 0.065 * kk, '#e05a6a', 0.01, 0.007); tongue.position.set(0, -0.112 * kk, 0.004); const bite = new THREE.Mesh(new THREE.PlaneGeometry(0.05 * kk, 0.016 * kk), new THREE.MeshBasicMaterial({ color: 0xffffff })); bite.position.set(0, -0.074 * kk, 0.009); const puck = new THREE.Mesh(new THREE.CircleGeometry(0.014 * kk, 12), new THREE.MeshBasicMaterial({ color: 0x3a1416 })); puck.position.set(0, -0.08 * kk, 0.009); P.face.add(tongue, bite, puck); a._fd = { tongue, bite, puck }; }
      if (a._fd) { a._fd.tongue.visible = tg_; a._fd.bite.visible = bt_; a._fd.puck.visible = pf_; if (pf_) { P.smile.visible = false; if (P.smileNeutral) P.smileNeutral.visible = false; P.mouthO.visible = false; P.cheeks.forEach((c) => { c.scale.set(2.1, 1.8, 1); c.material.opacity = 0.85; if (a.stickman) c.visible = true; }); } } } }
  if (!P.tears && P.cheeks) P.cheeks.forEach((c) => { const bl = back ? 0 : fe.blush || 0; c.visible = bl > 0.05; c.material.opacity = 0.75 * Math.min(1, bl); c.scale.set(1 + bl * 0.4, 0.6, 1); }); /* v1.54.53 bean blush */
  faceDoodles(a, P, { eyeKind: back ? '' : fe.eyeFx || '', streams: back ? 0 : fe.streams || 0, blines: back ? 0 : fe.blines || 0 }, t);
  setMarks(a, P.head, back ? fe.marks.filter((m) => m === 'hearts' || m === 'zzz' || m === 'question') : fe.marks, new THREE.Vector3(0, 0, 0.02), P.headR, t, face === 0 ? 0 : 1, P.tears ? ['tears', 'sweat', 'anger'] : []);
  const mouth = st.mouth || 0; const open = Math.max(mouth, fe.mouth || 0, emo === 'surprised' || emo === 'scared' ? 0.5 : emo === 'happy' && g.face === 'happy' ? 0.25 : 0);
  const down = emo === 'sad' || emo === 'angry' || emo === 'worried'; P.smile.visible = open < 0.12; const smUp = emo === 'happy' || emo === 'laugh' || !!fe.smirk; P.smile.rotation.z = down ? (P.smileDown ?? Math.PI * 0.05) : smUp ? (P.smileUp ?? Math.PI * 1.05) : (P.smileFlat ?? Math.PI * 1.05); if (P.smileDown == null) P.smile.scale.y = down ? 0.75 : smUp ? 1 : 0.32; /* v1.54.19 a real frown for sad / angry / worried, a flat mouth when neutral (the two angles were the same before) */ P.smile.position.y = down ? FX.frownY : FX.smileY; if (fe.smirk) P.smile.rotation.z += 0.35 * fe.smirk;
  if (P.smileNeutral) { const neutral = !down && !(emo === 'happy' || emo === 'laugh' || fe.smirk) && open < 0.12; P.smileNeutral.visible = neutral; if (neutral) P.smile.visible = false; P.smileNeutral.position.x = look * FX.mouthShift; }
  P.smile.position.x = look * FX.mouthShift + (fe.smirk ? 0.025 * k * fe.smirk : 0);
  const vw = st.vw || 0, vr = st.vr || 0; /* mouth shape from the sound: wide (ee / s) or round (oo / o) */
  if (a._teeth) a._teeth.visible = !back && ((vw > 0.25 && open > 0.2) || ((emo === 'angry' || emo === 'laugh' || fe.base === 'laugh') && open > 0.15)); /* v1.54.16 angry / laughing: teeth show */
  if (st.vw != null && mouth < 0.05 && (st.talk || 0) > 0.2 && P.smileNeutral && !down) { P.smileNeutral.visible = true; P.smile.visible = false; } /* lips pressed together between words (m, b, p) */
  P.mouthO.visible = open >= 0.12; P.mouthO.scale.set((0.8 + open * 0.4) * (1 + vw * 0.5 - vr * 0.38), (0.25 + open * 1.0) * (1 - vw * 0.25 + vr * 0.3), 1); P.mouthO.position.x = look * FX.mouthShift; if (P.mouthOv) { const neg_ = /^(sad|angry|furious|scared|surprised|shocked|worried|cry|sobbing|panic|disgust|confused|nervous|tired|sleepy|gloomy|scold)$/.test(emo) || /^(scared|shocked|surprised|furious|panic|sobbing|cry|angry|scold|worried)$/.test(emoKey); const flat_ = !neg_ && !smUp && !fe.smirk && !/^(happy|laugh|love|shy|proud|excited)/.test(emoKey) && g.face !== 'happy'; /* v1.78 ordinary talk: a small oval, not a laughing mouth */ P.mouthOv.visible = P.mouthO.visible && (neg_ || flat_); P.mouthOv.scale.copy(P.mouthO.scale); if (flat_) { P.mouthOv.scale.x *= 0.92; P.mouthOv.scale.y *= 0.72; } P.mouthOv.position.x = P.mouthO.position.x; if (neg_ || flat_) P.mouthO.visible = false; } /* v1.56.3 Stickman: an O-shaped open mouth for fear, shock, anger and crying (the big D is for laughing) */
  if (LSq && PZ && (PZ.jump || PZ.crouch) && PZ._d) { const q = (t - PZ._t0) / Math.max(0.3, PZ._d); const land = (x) => Math.max(0, 1 - Math.abs(x) / 0.08); const s_ = (land(q - 0.04) + land(q - 0.94)) * 0.12 * LSq - (PZ.jump ? Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (q - 0.1) / 0.8)))) * 0.08 * LSq * PZ.jump : 0); a.o.scale.y *= 1 - s_; a.o.scale.x *= 1 + s_ * 0.6; } /* v1.31 squash & stretch */
  if (LSw && (a._sw || a._cloth)) { const sp = (a._sp ||= { t, ang: 0, v: 0 }); let dt = t - sp.t; if (dt < 0 || dt > 0.25) { sp.ang = 0; sp.v = 0; dt = 0; sp.yaw = null; } sp.t = t; const yw_ = Number(st.yaw) || 0, dy_ = dt > 0 && sp.yaw != null ? (yw_ - sp.yaw) / dt : 0; sp.yaw = yw_; /* v1.69.1 turning: the cloth swishes the other way and catches up */ /* v1.31 hair / tie / bag / dupatta swing (spring) */
    const tgt = (-(w ? 0.16 : 0) - (r ? 0.32 : 0) + (gait ? Math.sin(gaitP * Math.PI * 4) * 0.07 : 0) + (st.talk ? Math.sin(t * 5) * 0.02 : 0) - P.body.rotation.z * 0.8 + (PZ?.jump ? -0.25 * PZ.w : 0) + (st.nod || 0) * 0.1 + Math.max(-0.4, Math.min(0.4, -dy_ * 0.06))) * LSw;
    for (let i = 0, n = Math.ceil(dt / 0.01); i < n; i++) { const h = dt / n; sp.v += (60 * (tgt - sp.ang) - 7 * sp.v) * h; sp.ang += sp.v * h; } const FLU = LF.flutter ?? 1; const wind = Math.max(0, Number(st.wind) || 0) * FLU; const fl = (wind * 0.5 + (w || r ? 0.35 : 0.08)) * LSw * Math.min(1, FLU); /* v1.54.17 flutter: always a little, more when walking, a lot in the wind */
    a._sw?.forEach(([m, gain], i) => { m.rotation.z = (m.userData.r0 ?? 0) + sp.ang * gain + (Math.sin(t * 6.3 + i * 1.7 + seed) * 0.05 + Math.sin(t * 11.7 + i) * 0.025) * fl * Math.min(1.3, gain * 1.4) - wind * 0.18 * gain; }); }
  if (a._cloth) { const sw_ = a._sp?.ang || 0, ph = gait ? gaitP * Math.PI * 4 : 0, mv = gait ? 1 : 0; /* v1.68.1 long Indian clothes: the hem swings with each step and opens a little, then settles (spring) */
    for (const c of a._cloth) { c.g.rotation.z = (sw_ * 0.22 + Math.sin(ph) * 0.03 * mv + Math.sin(t * 1.6 + seed) * 0.004) * c.amp * LSw; const jw_ = PZ?.jump ? PZ.w || 0 : 0, rn_ = st.run ? 1 : 0; c.g.scale.x = 1 + (Math.abs(Math.sin(ph)) * (0.035 + 0.03 * rn_) * mv + (st.wind ? Math.sin(t * 3.1) * 0.02 : 0) + 0.04 * rn_ + 0.12 * jw_ + Math.abs(sw_) * 0.06) * (1 + c.flare * 0.2) * c.amp; /* v1.69.1 running / jumping / turning: the hem opens more */ const sq_ = Math.min(1, Math.max(0, seat)); c.g.scale.y = (1 - (c.amp >= 0.7 ? 0.38 : 0.6) * sq_ * sq_ * (3 - 2 * sq_)) * (1 - 0.07 * jw_); /* sitting: a long skirt still falls to the shins, a short kurta folds on the lap */ } }
  { const C_ = st.cloth || {}; /* v1.68.2 clothes moves keep their result: pallu over the head, hat off, lungi folded up, pallu tucked */
    if (a._lungi) { const f_ = C_.fold || 0; if (!a._cloth?.some((c) => c.g === a._lungi)) { const q_ = Math.min(1, Math.max(0, seat)); a._lungi.scale.y = 1 - 0.45 * q_ * q_ * (3 - 2 * q_); } if (f_ > 0) a._lungi.scale.y *= 1 - 0.44 * f_; }
    if (a._hatMs?.length) { const off = (C_.hatOff || 0) > 0.5; for (const m of a._hatMs) m.visible = !off; if (a._hairU) for (const m of a._hairU) m.visible = off; }
    if (a._pallu) a._pallu.scale.y = 1 - 0.55 * (C_.tuck || 0);
    if (a._tuckS) { const tk = C_.tuck || 0; for (const m of a._tuckS.ms) { m.rotation.z = m.userData.r0 - 0.22 * tk; m.scale.x = 1 - 0.5 * tk; m.scale.y = 1 - 0.18 * tk; } a._tuckS.knot.visible = tk > 0.05; a._tuckS.knot.scale.setScalar(Math.max(0.05, tk) * 1.45); } /* v1.69.1 Stickman pallu tucked: the sash pulls tighter and a fold shows at the waist */
    if (a._dupMs?.length) { const g_ = st.gesture, ph_ = g_?.name === 'dupatta_adjust' ? (g_.ph ?? -1) : -1, tg = ph_ >= 0 ? Math.sin(Math.min(1, Math.max(0, (ph_ - 0.38) / 0.26)) * Math.PI) : 0; const fs = (a._dfs ||= { t, v: 0, x: 0 }); let dt = t - fs.t; if (dt < 0 || dt > 0.25) { fs.x = tg; fs.v = 0; dt = 0; } fs.t = t; for (let i = 0, n = Math.ceil(dt / 0.01); i < n; i++) { const h = dt / n; fs.v += (110 * (tg - fs.x) - 9 * fs.v) * h; fs.x += fs.v * h; } /* v1.69.1 dupatta adjust: the cloth lifts with the flick, then settles with a small bounce */
      for (const m of a._dupMs) { const u_ = m.userData; u_.b ??= { r: m.rotation.z, y: m.position.y, sx: m.scale.x, dyn: !!a._sw?.some(([x]) => x === m) }; if (u_.b.dyn) m.rotation.z += fs.x * 0.3; else m.rotation.z = u_.b.r + fs.x * 0.2 * Math.sign(u_.b.r || 1) + (gait ? (r ? 0.2 : 0.09) * (1 + 0.35 * Math.sin(t * (r ? 11 : 6.5) + m.id)) : 0); /* v1.69.4 walking / running: the dupatta ends trail back and flutter */ m.position.y = u_.b.y + fs.x * 0.018 * P.k; m.scale.x = u_.b.sx * (1 + 0.14 * fs.x); } }
    const cv = C_.cover || 0; if (cv > 0.001 && !a._cover) a._cover = coverFor(a); if (a._cover) { const cg = a._cover, R_ = P.headR, b_ = (cg.userData.b ??= { x: cg.position.x, y: cg.position.y }), e_ = cv * cv * (3 - 2 * cv), o_ = 1 - e_; cg.visible = cv > 0.02; cg.scale.y = Math.max(0.02, 0.3 + 0.7 * e_); cg.scale.x = 0.82 + 0.18 * e_; cg.position.set(b_.x - o_ * R_ * 0.55, b_.y - o_ * R_ * 1.35, cg.position.z); cg.rotation.z = o_ * 0.55; } } /* v1.69.1 the pallu comes up from behind the shoulder and over the head (and back down the same way) */
  if (a._single) { a._single.rotation.z = gait ? Math.sin(gaitP * Math.PI * 2) * 0.05 : (st.talk ? Math.sin(t * 4.1) * 0.015 : 0); a._single.scale.y = 1 + (st.mouth || 0) * 0.035; a._single.position.y = a._single.geometry.parameters.height / 2 + (gait ? Math.abs(Math.sin(gaitP * Math.PI * 2)) * 0.03 * P.k : 0); }
  if (a._glasses || a._bindi) { const mx = (P.eyes[0].position.x + P.eyes[1].position.x) / 2; if (a._glasses) a._glasses.position.x = mx; if (a._bindi) a._bindi.position.x = mx; } if (a._must) a._must.position.x = P.smile.position.x; /* v1.54.53 bean accessories follow the eyes / mouth */
  if (a._skirt && (a._skc ??= !!a._cloth?.some((c) => c.g === a._skirt))) a._skirt.visible = true; /* v1.68.2 lungi / lehenga stay on when lying (they turn with the body) */ else if (a._skirt) { a._skirt.visible = !st.lie; { const q_ = Math.min(1, Math.max(0, seat)); a._skirt.scale.y = 1 - 0.7 * q_ * q_ * (3 - 2 * q_); } } /* v1.68.1 sitting down: the skirt folds smoothly instead of jumping */
  if (a._tail && !st.lie) a._tail.rotation.z += (/happy|laugh|excited|love/.test(emoKey) ? Math.sin(t * 16) * 0.4 : Math.sin(t * 2.2 + seed) * 0.08); /* v1.54.53 pet tail wags when happy */
  if (st.jelly != null && LSq) { const d_ = st.jelly, s_ = Math.sin(d_ * 26) * Math.exp(-d_ * 5) * 0.16 * LSq; a.o.scale.y *= 1 - s_; a.o.scale.x *= 1 + s_ * 0.75; } /* v1.54.53 jelly wobble when hit */
  if (P.beanG && DFk > 0 && (emoKey === 'excited' || emoKey === 'star_eyes') && !moving && seat < 0.5 && !st.lie && !st.talk) { const b_ = Math.sin(t * 8 + seed); a.o.position.y += Math.max(0, b_) * 0.04 * k; const q_ = Math.max(0, -b_); a.o.scale.y *= 1 - q_ * 0.08 * LSq; a.o.scale.x *= 1 + q_ * 0.06 * LSq; } /* v1.54.53 excited bean: happy bounce with squash */
  { const BO = Number(LF.boil) || 0; if (BO > 0) { const fr = Math.floor(t * 8), rn = (n) => hash(a.id + '|' + fr + '|' + n) - 0.5; P.body.rotation.z += rn(1) * 0.025 * BO; P.head.rotation.z += rn(2) * 0.035 * BO; P.head.position.x += rn(3) * 0.008 * k * BO; a.o.scale.x *= 1 + rn(4) * 0.014 * BO; a.o.scale.y *= 1 + rn(5) * 0.014 * BO; } } /* v1.54.53 hand-drawn boil: a tiny redraw jitter 8 times a second */
  if (a.stickman && st.getUp > 0 && st.getUp < 1 && !st.lie) { /* v1.72 getting up from the ground: sit up, pull the knees in with a hand on the ground, stand */
    const g = st.getUp, ez = (q) => { q = Math.max(0, Math.min(1, q)); return q * q * (3 - 2 * q); }, T = P.thigh, Sh = P.shin, hipY = a.hipY, ank = 0.03 * k;
    const eA = ez(g / 0.4), eB = ez((g - 0.4) / 0.3), eC = ez((g - 0.7) / 0.3);
    const crF = [1.95, -2.5], crB = [1.7, -2.2]; const legA = (cr) => g < 0.4 ? [Math.PI / 2, 0] : g < 0.7 ? [lerp(Math.PI / 2, cr[0], eB), lerp(0, cr[1], eB)] : [lerp(cr[0], 0, eC), lerp(cr[1], 0, eC)];
    const rel = (w, kn) => ({ x: T * Math.sin(w) + Sh * Math.sin(w + kn), y: -(T * Math.cos(w) + Sh * Math.cos(w + kn)) });
    const [wF, kF] = legA(crF), [wB, kB] = legA(crB); const th = g < 0.4 ? lerp(Math.PI / 2, 0.3, eA) : g < 0.7 ? lerp(0.3, -0.45, eB) : lerp(-0.45, 0, eC);
    const rF = rel(wF, kF), rB = rel(wB, kB), cF = rel(crF[0], crF[1]); const hy = Math.max(-rF.y, -rB.y) + ank; const x0 = 0.85 - hipY, xC = -cF.x;
    const hx = g < 0.4 ? x0 : g < 0.7 ? lerp(x0, xC, eB) : (xC + cF.x) - rF.x;
    P.body.rotation.z = th; P.body.position.set(hx + hipY * Math.sin(th), hy - hipY * Math.cos(th), P.body.position.z);
    for (const [L, w, kn] of [[P.legF, wF, kF], [P.legB, wB, kB]]) { L.top.rotation.z = w - th; L.knee.rotation.z = kn; L.end.rotation.z = g < 0.4 ? 0 : g < 0.7 ? lerp(0, -(w + kn), eB) : -(w + kn); }
    const aF = g < 0.4 ? lerp(0, -0.35, eA) : g < 0.7 ? lerp(-0.35, 0.55, eB) : lerp(0.55, 0.05, eC), aB = g < 0.4 ? lerp(0, -0.75, eA) : g < 0.7 ? lerp(-0.75, -0.25, eB) : lerp(-0.25, -0.05, eC);
    P.armF.top.rotation.z = aF - th; P.armF.knee.rotation.z = 0.15; P.armB.top.rotation.z = aB - th; P.armB.knee.rotation.z = 0.1; P.head.rotation.z = g < 0.7 ? -0.25 * Math.sin(Math.PI * g / 0.7) : 0; }
  propFX(a, P, g, gait, WS, gaitP, k, st);
  if (a.stickman) stickSmooth(a, t, gait || moving > 0);
  if (a.stickman) stickPolish(a, t, st, face, gait || moving > 0, emoKey);
  if (a.stickman) { const fr_ = face === 0; if (a._ear) a._ear.visible = !fr_ && !back; if (a._brim) { a._brim.m.position.x = fr_ ? 0 : a._brim.x; a._brim.m.position.y = fr_ ? a._brim.fy : a._brim.y; a._brim.m.scale.set(fr_ ? 1.45 : 1, fr_ ? 0.75 : 1, 1); } } /* v1.55 stickman seen from the front: no ear, the cap's brim faces the camera */
  if (st.turnK != null && st.turnK < 1) a.o.scale.x *= Math.max(0.12, st.turnK); /* v1.32 turning round before walking the other way */
  a.o.updateMatrixWorld(true);
}

// flat props: a coffee mug with steam, a wallet
export function makeFlatCup(color = '#f4f1ea') {
  const g = new THREE.Group(); const body = pill(0.1, 0.12, color, 0.012, 0, 0.025); body.position.set(0.0, 0.05, 0); g.add(body);
  const band = bar(0.1, 0.022, '#b5472f', 0.003); band.position.set(0, 0.05, 0); g.add(band);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.011, 6, 16), mat(INK)); handle.position.set(0.06, 0.055, -0.001); g.add(handle);
  const top = new THREE.Mesh(new THREE.CircleGeometry(0.046, 20), mat('#6b3e22')); top.scale.y = 0.25; top.position.set(0, 0.108, 0.004); g.add(top);
  const steam = []; for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 4, 10, Math.PI), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 })); s.material.userData.outlineParameters = { visible: false }; s.position.set(-0.025 + i * 0.025, 0.14, 0.005); g.add(s); steam.push(s); }
  g.userData.set = (t, hot = 1) => steam.forEach((s, i) => { const q = (t * 0.7 + i * 0.33) % 1; s.position.y = 0.13 + q * 0.09; s.rotation.z = Math.sin(t * 3 + i) * 0.6 + (i % 2 ? Math.PI : 0); s.material.opacity = 0.65 * Math.sin(q * Math.PI) * hot; });
  return g;
}
export function makeFlatWallet() { const g = new THREE.Group(); const w = pill(0.13, 0.09, '#6b3e22', 0.012, 0, 0.015); g.add(w); const f = bar(0.12, 0.02, '#8a5530', 0.003); f.position.y = 0.015; g.add(f); const n = bar(0.07, 0.035, '#5aa55a', -0.002); n.position.set(0.02, 0.045, 0); g.add(n); return g; }
