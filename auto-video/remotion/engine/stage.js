// 2D Cartoon Stage: a painted background image + characters drawn flat (toon shading, black outline) standing on
// the background's ground line, like Indian 2D cartoon story channels. Orthographic camera: x 0..AR, y 0..1 (image space).
// Also: vehicles (drive in / get in / chase), foot chases, catching + handcuffs, place markers (judge, desk, witness box,
// bed, jail cell…) with "cover" patches cut from the background so people stand behind desks and benches.
import * as THREE from 'three';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import { loadActorKit, createActor, poseActor, headPos, handPos, footPos } from './actors.js';
import { makeVehicle } from './vehicles.js';
import { storyEvents } from './storyev.js';
import { createFlatActor, poseFlat, makeFlatCup, makeFlatWallet } from './flat.js';
import { createBeanActor } from './bean.js';
import { createStickActor } from './stick.js';
const stickCh = (tl, ch) => (ch.look_style === 'stick2' || ch.look_style === 'stick' || !tl.stick ? ch : { ...ch, _stickV: tl.stickV === 2 ? 2 : 1 }); /* v1.56 Stickman 1 / 2: the video style decides, a character's own choice wins */
const isStickCh = (tl, ch) => tl.stick || ((ch.look_style === 'stick' || ch.look_style === 'stick2') && tl.flat && !tl.bean);
import { liveRoom, roomSwitches, roomStateAt, propSpots, drawQuilt, drawRoom, sceneLayer, DECOR, folkFromCrowd, thunderTimes } from './chalkroom.js';
import { setupMoves, isMove } from './moves.js';
import { shotAt as sharedShot, autoShots } from './camfx.js';
import { emphAt, talkKind, startle, dramaLines } from './acting.js';
import { makeImpact, makePuff, makeDust, makeStreak, makeStar, hitMoments, HIT_WORDS } from './comic.js';
import { spanOf, poseAt, poseTurn, autoPoseAt, autoPoseOf } from './pose.js';
import { loadFonts, makeBubble, makeBattery, makeBigText, makeNote, makeAura, makeDreamCloud, makeDot, makeFlatDog } from './doodle.js';
import { makeAnimal, makeExtra, makeSafa, makeBirds } from './creatures.js';
import { makeKite, makeCurve, makeFestPack, makeFish, makeWeeds } from './effects.js';
import { makeFire, makeExplosion, makeSplash, makeProps, makeLine, makeFireworks, makeDiyas, makeLights, makePowder, makeSpark, makeFestProps } from './effects.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const CLOTH_FX = { pallu_head: ['cover', 1], pallu_down: ['cover', 0], hat_off: ['hatOff', 1], hat_on: ['hatOff', 0], lungi_fold: ['fold', 1], lungi_down: ['fold', 0], pallu_tuck: ['tuck', 1] };
const sm = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;
const poseAny = (a, t, pp) => (a.flat ? poseFlat(a, t, pp) : poseActor(a, t, pp));
const CUP = /coffee|cup|tea|chai|glass|juice/i;
const FACE = 1.05;
const warned = new Set();
const hs01 = (s) => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) / 4294967295; };
// v1.30 easing for editor walks: linear (steady), smooth (slow start and stop), in (speeds up), out (slows down)
const A_ = 0.22, natS = (k) => { const v = 1 / (1 - A_ / 2); return k < A_ ? (v * k * k) / (2 * A_) : v * (k - A_ / 2); }, natB = (k) => { const v = 1 / (1 - A_); return k < A_ ? (v * k * k) / (2 * A_) : k > 1 - A_ ? 1 - (v * (1 - k) * (1 - k)) / (2 * A_) : v * (k - A_ / 2); }; /* v1.59.1 natural start / stop: speed grows (or fades) over the first (last) 22%, then stays even */
const easeK = (m, k) => (m === 'smooth' ? k * k * (3 - 2 * k) : m === 'in' ? k * k : m === 'out' ? 1 - (1 - k) * (1 - k) : m === 'start' ? natS(k) : m === 'stop' ? 1 - natS(1 - k) : m === 'both' ? natB(k) : k); // yaw for a 3/4 side view
const SIT_TYPES = new Set(['seat', 'desk', 'judge']);
// v1.69.1 an editor walk with no speed curve: a gentle start and stop, except where it joins another walk of the same person (patterns keep going)
const natEase = (w, WL) => { const a0 = Number(w.at) || 0, a1 = a0 + Math.max(0.4, Number(w.dur) || 2); if (w.line) return 'steady'; let pre = false, nxt = false; for (const o of WL) { if (o === w || o.char !== w.char || o.line) continue; const b0 = Number(o.at) || 0, b1 = b0 + Math.max(0.4, Number(o.dur) || 2); if (Math.abs(b1 - a0) < 0.15) pre = true; if (Math.abs(b0 - a1) < 0.15) nxt = true; } return pre && nxt ? 'steady' : pre ? 'stop' : nxt ? 'start' : 'both'; };
// who goes to which marker at the start of a scene (by the character's role)
const ROLE = [
  ['judge', /judge|magistrate|jaj|nyayadhish|न्याय/i], ['bed', /patient|injured|sick|ghayal|bimar|marij|मरीज़|घायल/i],
  ['cell', /thief|chor|criminal|accused|prisoner|qaidi|kaidi|suspect|culprit|murderer|robber|dacoit|daku|चोर|मुजरिम/i],
  ['witness', /accused|thief|chor|criminal|suspect|witness|gawah|culprit|murderer|robber|चोर|गवाह/i],
  ['board', /teacher|professor|sir$|madam|master|principal|शिक्षक/i],
  ['desk', /inspector|officer|doctor|teacher|principal|boss|manager|clerk|judge|sho|commissioner|dcp|acp|receptionist/i],
  ['counter', /scientist|forensic|lab|chemist|shopkeeper|dukandar|cashier|doctor|pharmacist|receptionist|banker|waiter|barista|chaiwala|cafe owner|bartender/i],
];

export async function createStageEngine({ canvas, width, height, tl, url, view = null, live = false }) {
  const perf = tl.perf || {}; const AR = width / height; /* v1.54.66 a real 9:16 render: the picture is the same 16:9 world, but only a 9:16 window of it is drawn, at full 1080×1920 sharpness, and the window slides to whoever talks */ const VIEW = view ? { w: view.w, h: view.h, fw: Math.round(view.h * width / height), x: 0.5 } : null; let vMode = !!VIEW; /* v1.56.9 9:16 has its own background size / position (edits.bgV) */ const toView = (c) => { if (VIEW) c.setViewOffset(VIEW.fw, VIEW.h, Math.round(VIEW.x * (VIEW.fw - VIEW.w)), 0, VIEW.w, VIEW.h); };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: perf.aa !== false, preserveDrawingBuffer: !live });
  renderer.setPixelRatio(perf.scale || 1); renderer.setSize(VIEW ? VIEW.w : width, VIEW ? VIEW.h : height, false); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  renderer.localClippingEnabled = true;
  const outline = new OutlineEffect(renderer, { defaultThickness: tl.flat ? 0.0032 : 0.0012, defaultColor: tl.flat ? [0.086, 0.086, 0.11] : [0.05, 0.04, 0.04] });
  await loadFonts();
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000);
  const cam = new THREE.OrthographicCamera(0, AR, 1, 0, 0.1, 400); cam.position.set(0, 0, 50); cam.lookAt(0, 0, 0);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 1.6); const key = new THREE.DirectionalLight(0xffffff, 1.3); key.position.set(-1, 2, 3); scene.add(hemi, key, key.target);
  const grad = (() => { const d = new Uint8Array([110, 200, 255]); const t = new THREE.DataTexture(d, 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
  const toon = (c) => new THREE.MeshToonMaterial({ color: new THREE.Color(c), gradientMap: grad });
  const noOutline = (m) => { (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => (x.userData.outlineParameters = { visible: false })); return m; };

  // backgrounds (cover-fit into 16:9; mirrored repeat so chases can scroll them)
  const tl_ = new THREE.TextureLoader(); const bgTex = {}, fit = {}; const TALLS = new Set(Object.values(tl.edits?.bgTall || {})), tallFit = {}; const KT = (9 / 16) / AR; const sqx = (x) => 0.5 + (x - 0.5) * KT;
  const BGI = (sc) => { if (vMode) { const id = tl.edits?.bgTall?.[sc.index]; if (id && tallFit[id] && bgTex[id]) return id; } return sc.background; }; const tallOn = (sc) => BGI(sc) !== sc.background; const POS = (sc) => (vMode && tl.edits?.posV?.[sc.index]) || tl.edits?.pos?.[sc.index]; /* v1.56.11 where people stand: its own copy for 9:16 */ /* v1.56.10 9:16 only: this scene's own tall picture */
  // big pictures (4K) are scaled to 2560 px wide: the video is 1280×720 and long films can use many backgrounds (GPU memory)
  const loadBg = async (u) => { const img = await new Promise((ok, fail) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => fail(new Error('background not found: ' + u)); i.src = u; });
    let src = img; if (img.width > 2560) { const c = document.createElement('canvas'); c.width = 2560; c.height = Math.round((img.height * 2560) / img.width); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); src = c; }
    const t = new THREE.Texture(src); t.needsUpdate = true; return t; };
  if (Object.values(tl.backgrounds || {}).some((b) => b.pending || (b.builder && !b.liveFile))) await document.fonts.load('40px AVKalam').catch(() => {});
  const drawn = (b, base) => drawRoom(b.builder, Object.assign(document.createElement('canvas'), { width: 1920, height: 1080 }), base ? { base: true } : {}); /* v1.54.58 a room built from words: drawn here until the app saves its picture */
  for (const [id, b] of Object.entries(tl.backgrounds || {})) { const t = b.pending && b.builder ? Object.assign(new THREE.Texture(drawn(b)), { needsUpdate: true }) : await loadBg(url(b.file)); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.wrapS = THREE.MirroredRepeatWrapping;
    const ia = t.image.width / t.image.height; if (TALLS.has(id) || b.tall) { /* v1.56.10 a tall picture made for the 9:16 video: shown whole in the middle 9:16 window, nothing stretched */ const w = 9 / 16; let u0 = 0, u1 = 1, v0 = 0, v1 = 1; if (ia >= w) { const q = w / ia; u0 = 0.5 - q / 2; u1 = 0.5 + q / 2; } else { const q = ia / w; v0 = 0.5 - q / 2; v1 = 0.5 + q / 2; }
      const rx = (u1 - u0) / (w / AR); t.wrapS = THREE.ClampToEdgeWrapping; t.repeat.set(rx, v1 - v0); t.offset.set(u0 - rx * (0.5 - w / (2 * AR)), v0); tallFit[id] = true; }
    else if (ia > AR) { t.repeat.set(AR / ia, 1); t.offset.set((1 - AR / ia) / 2, 0); } else { t.repeat.set(1, ia / AR); t.offset.set(0, (1 - ia / AR) / 2); }
    bgTex[id] = t; fit[id] = { rx: t.repeat.x, ry: t.repeat.y, ox: t.offset.x, oy: t.offset.y }; }
  // v1.54.57 rooms made in the chalk room builder: the fan turns, the clock ticks, the TV plays, the door opens, the lights go off
  const lives = {}; for (const [id, b] of Object.entries(tl.backgrounds || {})) { if (!b.builder || !bgTex[id]) continue; /* v1.54.61 rooms saved before v1.54.57 have no still-parts picture: draw it from the saved layout, so they move too */ try { const t0 = (b.pending || !b.liveFile) ? { image: drawn(b, true) } : await loadBg(url(b.liveFile)); const R = liveRoom(b.builder, t0.image, 1280, 720); t0.dispose?.();
      const t = new THREE.CanvasTexture(R.canvas); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.wrapS = THREE.MirroredRepeatWrapping; t.repeat.copy(bgTex[id].repeat); t.offset.copy(bgTex[id].offset); bgTex[id].dispose?.(); bgTex[id] = t; lives[id] = { R, tex: [t], sw: new Map() }; } catch (e) { console.warn('live room', e.message); } }
  const liveTex = (id, t) => { if (lives[id]) lives[id].tex.push(t); return t; };
  // v1.54.59 festival decor + chalk crowd for a scene, put on top of its background (behind the people)
  const layers = {}; let curLayer = null; const decorOf = (sc) => { const d = tl.edits?.decor?.[sc.index]; return d === 'none' ? null : DECOR[d] ? d : DECOR[sc.decor] ? sc.decor : null; };
  function layerFor(sc, S, t, srcChanged) { const id = BGI(sc), base = bgTex[id]; if (!base?.image) return null; const dec = decorOf(sc), fe = tl.edits?.folk?.[sc.index], fk = fe ? (fe.kind && fe.kind !== 'none' ? fe : null) : S.FX.folk || null; const bb = tl.backgrounds[id] || {};
    const wx = ['rain', 'storm', 'snow', 'fog'].includes(sc.weather) ? sc.weather : null, eve = sc.time_of_day === 'evening'; const wxOn = (wx || eve) && (bb.builder || isOut(sc)); if (!dec && !fk && !wxOn) return null; /* v1.54.60 weather + evening */
    const key = `${id}|${dec || ''}|${fk ? fk.kind + ':' + fk.n : ''}|${wxOn ? (wx || '') + (eve ? 'eve' : '') : ''}|${sc.index}`; let Lr = layers[key];
    if (!Lr) { const src = base.image, sw = Math.min(1600, src.width), sh = Math.round((src.height * sw) / src.width); const c = Object.assign(document.createElement('canvas'), { width: sw, height: sh }); const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace; tx.minFilter = THREE.LinearFilter; tx.generateMipmaps = false; tx.wrapS = base.wrapS; tx.repeat.copy(base.repeat); tx.offset.copy(base.offset); const f = fit[id], b = tl.backgrounds[id] || {};
      const vx = f.ox * sw, vw = f.rx * sw, vy = (1 - f.oy - f.ry) * sh, vh = f.ry * sh; const night = sc.time_of_day === 'night' || b.time === 'night';
      const SL = sceneLayer({ decor: dec, folk: fk && { ...fk, seed: 11 + sc.index * 7 }, night, gFar: b.groundFar, gNear: b.groundNear, hNear: b.heightNear, ...(wxOn ? { weather: wx, evening: eve, room: b.builder || null, outdoor: isOut(sc), flashes: wx === 'storm' ? thunderTimes(sc).map((x) => x - sc.start) : [] } : {}) }, Math.max(64, Math.round(Math.min(1280, vw))), Math.max(36, Math.round(Math.min(720, vh))));
      Lr = layers[key] = { key, id, c, g: c.getContext('2d'), tex: [tx], SL, vx, vy, vw, vh, sw, sh, first: true }; }
    const tt_ = Math.max(0, t - sc.start), ch = Lr.SL.update(live ? Math.floor(tt_ * 8) / 8 : tt_); /* v1.69.3 editor preview: the crowd / decor picture is redrawn 8 times a second (export keeps 12) */ if (ch || srcChanged || Lr.first) { const full = Lr.first || srcChanged; Lr.first = false; if (full) Lr.g.drawImage(base.image, 0, 0, Lr.sw, Lr.sh); else { const im = base.image, q = im.width / Lr.sw, x0 = Math.max(0, Math.floor(Lr.vx)), y0 = Math.max(0, Math.floor(Lr.vy)), w0 = Math.min(Lr.sw - x0, Math.ceil(Lr.vw) + 1), h0 = Math.min(Lr.sh - y0, Math.ceil(Lr.vh) + 1); Lr.g.drawImage(im, x0 * q, y0 * q, w0 * q, h0 * q, x0, y0, w0, h0); } /* v1.69.1 crowd / decor frames redraw only the part of the picture under the layer */ Lr.g.drawImage(Lr.SL.canvas, Lr.vx, Lr.vy, Lr.vw, Lr.vh); for (const x of Lr.tex) x.needsUpdate = true; }
    Lr.tex[0].offset.copy(base.offset); return Lr; }
  // v1.26 props: your own PNG pictures (chair, table, bed…) placed in a scene, at a depth row, so people can be in front of or behind them
  const propTex = {}; const propMesh = new WeakMap(); const propAll = new Set();
  const loadProp = async (file) => { if (propTex[file]) return propTex[file]; const t = await loadBg(url(file)); t.colorSpace = THREE.SRGBColorSpace; propTex[file] = t; return t; };
  for (const p of tl.edits?.props || []) { try { await loadProp(p.file); } catch (e) { console.warn('prop', e.message); } }
  /* v1.70 stairs and slopes (2D): drawn on the floor row; people walking over them go up / down and lean into the climb */
  const stairPool = new Map(); const stairsOf = (sc) => (tl.edits?.stairs?.[sc.index] || []).filter((s) => s && s.kind && !s.d3);
  function stairGroup(s, W, H) { const g = new THREE.Group(); const dir = s.dir < 0 ? -1 : 1, run = W * 0.8, n = s.kind === 'slope' ? 1 : Math.max(2, Math.min(20, Math.round(Number(s.steps) || 6))), d = Math.min(H * 0.22, W * 0.06);
    const X = (x) => (dir > 0 ? x : W - x); const mat = (c) => { const m = new THREE.MeshBasicMaterial({ color: c, toneMapped: false, side: THREE.DoubleSide }); m.userData.outlineParameters = { visible: false }; return m; };
    const poly = (pts, c, z) => { const sh = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? sh.lineTo(X(x), y) : sh.moveTo(X(x), y))); const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), mat(c)); m.position.z = z; g.add(m); };
    const front = s.color || (s.kind === 'slope' ? '#b89f7c' : '#c3ae8f'), top = '#e2d3b8', edge = '#6a5843';
    const P = [[0, 0]]; if (s.kind === 'slope') P.push([run, H]); else for (let i = 0; i < n; i++) { P.push([(i * run) / n, ((i + 1) * H) / n], [((i + 1) * run) / n, ((i + 1) * H) / n]); } P.push([W, H], [W, 0]); poly(P, front, 0);
    if (s.kind === 'slope') poly([[0, 0], [run, H], [run + d * 0.6, H + d], [d * 0.6, d]], top, -0.001); else for (let i = 0; i < n; i++) { const xa = (i * run) / n, xb = ((i + 1) * run) / n, y = ((i + 1) * H) / n; poly([[xa, y], [xb, y], [xb + d * 0.6, y + d], [xa + d * 0.6, y + d]], top, -0.001); }
    poly([[run, H], [W, H], [W + d * 0.6, H + d], [run + d * 0.6, H + d]], top, -0.001);
    const th = Math.max(0.0025, H * 0.02); for (let i = 1; i < P.length - 1; i++) { const [x0, y0] = P[i - 1], [x1, y1] = P[i]; if (i === 1 && s.kind !== 'slope') continue; const L = Math.hypot(x1 - x0, y1 - y0); if (L < 1e-5) continue; const m = new THREE.Mesh(new THREE.PlaneGeometry(L, th), mat(edge)); m.position.set((X(x0) + X(x1)) / 2, (y0 + y1) / 2, 0.001); m.rotation.z = Math.atan2(y1 - y0, X(x1) - X(x0)); g.add(m); }
    if (s.rail) { const ra = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(run, H), th * 1.6), mat(edge)); ra.position.set(X(run / 2), H / 2 + H * 0.55 + d, -0.002); ra.rotation.z = Math.atan2(H, dir * run); g.add(ra); for (const u of [0.05, 0.5, 0.95]) { const p_ = new THREE.Mesh(new THREE.PlaneGeometry(th * 1.4, H * 0.55), mat(edge)); p_.position.set(X(run * u), H * u + H * 0.275 + d, -0.002); g.add(p_); } }
    return g; }
  function drawStairs(sc, b) { for (const g of stairPool.values()) g.visible = false; stairsOf(sc).forEach((s, i) => { const fy = rowY(b, s.row ?? 0.3), H = heightAt(b, fy) * (Number(s.h) || 0.4), W = (Number(s.len) || 0.25) * AR; const key = `${sc.index}:${i}`, sig = [s.kind, s.steps, s.dir, s.rail, s.color, H.toFixed(4), W.toFixed(4)].join('|'); let g = stairPool.get(key);
      if (!g || g.userData.sig !== sig) { if (g) { scene.remove(g); g.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); } g = stairGroup(s, W, H); g.userData.sig = sig; scene.add(g); stairPool.set(key, g); }
      g.visible = true; g.position.set(((s.x ?? 0.5) - (Number(s.len) || 0.25) / 2) * AR, 1 - fy, zOf(fy) - 0.03); }); }
  function stairLift(sc, b, x, row) { let best = null; for (const s of stairsOf(sc)) { const r_ = stairLift1(s, b, x, row); if (r_ && (!best || r_.lift > best.lift)) best = r_; } return best; } /* overlapping pieces: the highest one under the feet wins */
  function stairLift1(s, b, x, row) { { if (Math.abs((row ?? 0) - (s.row ?? 0.3)) > 0.09) return null; const W = Number(s.len) || 0.25; let u = (x - ((s.x ?? 0.5) - W / 2)) / W; if (u < -0.01 || u > 1.01) return null; const dir = s.dir < 0 ? -1 : 1; if (dir < 0) u = 1 - u; u = Math.max(0, Math.min(1, u));
      const q = Math.min(1, u / 0.8); let k; if (s.kind === 'slope') k = q; else { const n = Math.max(2, Math.min(20, Math.round(Number(s.steps) || 6))); const f = Math.min(n - 1e-6, q * n), i = Math.floor(f); k = q >= 1 ? 1 : (i + sm(0, 0.45, f - i)) / n; }
      const fy = rowY(b, s.row ?? 0.3), H = heightAt(b, fy) * (Number(s.h) || 0.4), d = Math.min(H * 0.22, W * AR * 0.06); const off = 1 - sm(0.95, 1.01, (x - ((s.x ?? 0.5) - W / 2)) / W * (dir > 0 ? 1 : -1) + (dir > 0 ? 0 : 1)); /* stepping off the top end: a short hop down, not a fall */ return { lift: (k * H + d * 0.5 * Math.min(1, u / 0.05)) * off, up: dir, on: u > 0.01 && u < 0.8 }; } }
  function drawProps(sc, b) { for (const m of propAll) m.visible = false;
    for (const p of tl.edits?.props || []) { if (p.scene !== sc.index) continue; const tex = propTex[p.file]; if (!tex) { loadProp(p.file).catch(() => {}); continue; }
      let m = propMesh.get(p); if (!m || m.userData.file !== p.file) { const mt = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.04, toneMapped: false }); mt.userData.outlineParameters = { visible: false }; m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mt); m.userData.file = p.file; scene.add(m); propMesh.set(p, m); propAll.add(m); }
      const fy = rowY(b, p.row ?? 0.3); const h = heightAt(b, fy) * (Number(p.scale) || 0.6); const asp = tex.image.width / tex.image.height; m.scale.set(h * asp * (p.flip ? -1 : 1), h, 1); m.position.set((p.x ?? 0.5) * AR, 1 - fy + h / 2 - h * (Number(p.sink) || 0), p.front ? 47 : zOf(fy) - 0.02); m.visible = true; } }
  // v1.26 things in a hand (your PNG): held for a while or during a line, and handed to another person at the end ("give")
  for (const h of tl.edits?.holds || []) { try { await loadProp(h.file); } catch (e) { console.warn('hold', e.message); } }
  const holdMesh = new WeakMap(); const holdAll = new Set();
  function holdsNow(sc, t) { const out = []; for (const h of tl.edits?.holds || []) { if (h.scene !== sc.index) continue; const [t0, t1] = spanOf(tl, sc, h); const GIVE = 0.6;
      if (t >= t0 && t < t1) out.push({ h, who: h.char, hand: h.hand || 'F', reach: h.to && t > t1 - GIVE ? 2 : 1 });
      else if (h.to && t >= t1 && t < t1 + GIVE) out.push({ h, who: h.char, hand: h.hand || 'F', reach: 2, pass: (t - t1) / GIVE }, { h, who: h.to, hand: 'F', reach: 2, recv: true });
      else if (h.to && t >= t1 + GIVE && t < t1 + GIVE + Math.max(0.5, Number(h.toDur) || 3)) out.push({ h, who: h.to, hand: 'F', reach: 1 }); }
    return out; }
  const handNode = (a, hand) => a.flat || !a.vrm ? a.bones?.[hand === 'B' ? 'LeftHand' : 'RightHand'] : a.vrm.humanoid.getRawBoneNode(hand === 'B' ? 'leftHand' : 'rightHand');
  function drawHolds(sc, t, vis) { for (const m of holdAll) m.visible = false;
    for (const x of holdsNow(sc, t)) { if (x.recv) continue; const h = x.h; const a = actors[x.who]; if (!a || !vis.includes(x.who)) continue; const tex = propTex[h.file]; if (!tex) { loadProp(h.file).catch(() => {}); continue; } const n = handNode(a, x.hand); if (!n) continue;
      let m = holdMesh.get(h); if (!m) { const mt = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.04, toneMapped: false, side: THREE.DoubleSide }); mt.userData.outlineParameters = { visible: false }; m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mt); scene.add(m); holdMesh.set(h, m); holdAll.add(m); }
      a.o.updateMatrixWorld(true); const p = new THREE.Vector3(); n.getWorldPosition(p);
      const g3 = !a.flat && !tl.bean; if (g3) { const fs = n.children.filter((c) => /index|middle|ring|little|pinky/i.test(c.name || '')); if (fs.length) { const m_ = new THREE.Vector3(); for (const c of fs) m_.add(c.getWorldPosition(new THREE.Vector3())); m_.divideScalar(fs.length); p.lerp(m_, 0.7); } } /* v1.54.26 3D: the prop sits in the palm, not at the wrist */
      if (x.pass != null && h.to && actors[h.to] && vis.includes(h.to)) { const q = new THREE.Vector3(); handNode(actors[h.to], 'F')?.getWorldPosition(q); const k = x.pass * x.pass * (3 - 2 * x.pass); p.lerp(q, k); }
      const sz = (Number(h.scale) || 0.3) * (holders[x.who]?.h.scale.y || 1) * (a.height || 1.6) * (g3 ? 0.6 : 1); /* v1.54.26 3D hands are smaller than flat ones */ const asp = tex.image.width / tex.image.height; const face = (holders[x.who]?.h.scale.x || 1) * (a.o.scale.x || 1) < 0 ? -1 : 1;
      m.scale.set(sz * asp * face * (h.flip ? -1 : 1), sz, 1); m.position.set(p.x, p.y + sz * (h.dy != null && h.dy !== '' ? Number(h.dy) || 0 : g3 ? 0.08 : 0.25), p.z + (g3 ? -0.012 * (holders[x.who]?.h.scale.y || 1) : x.hand === 'B' ? -0.03 : 0.03)); /* v1.54.27 3D: just behind the palm, so the curled fingers show in front of it */ m.visible = true; } }
  const bgMat = new THREE.MeshBasicMaterial({ toneMapped: false }); bgMat.userData.outlineParameters = { visible: false };
  bgMat.alphaTest = 0.5; bgMat.transparent = false; // backgrounds with see-through windows (PNG alpha) show the moving view behind
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(AR, 1), bgMat); bg.position.set(AR / 2, 0.5, -100); scene.add(bg);
  /* v1.56.8 a background made smaller (or moved) leaves empty edges: a soft, darker, bigger copy of the same picture fills them */ const bgFillMat = new THREE.MeshBasicMaterial({ color: 0x8a8f98, toneMapped: false }); bgFillMat.userData.outlineParameters = { visible: false }; const bgFill = new THREE.Mesh(new THREE.PlaneGeometry(AR, 1), bgFillMat); bgFill.position.set(AR / 2, 0.5, -101); bgFill.scale.set(1.15, 1.15, 1); bgFill.visible = false; scene.add(bgFill);
  // v1.32 depth of field: a blurred copy of the background (GPU blur of the same picture) fades in on close shots
  const bgBMat = new THREE.ShaderMaterial({ uniforms: { map: { value: null }, uvT: { value: new THREE.Matrix3() }, op: { value: 0 }, px: { value: new THREE.Vector2(0.004, 0.007) } }, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; uniform mat3 uvT; uniform float op; uniform vec2 px; varying vec2 vUv; void main() { vec2 q = (uvT * vec3(vUv, 1.0)).xy; vec4 c = vec4(0.0); float w = 0.0; for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) { float k = exp(-float(i * i + j * j) / 8.0); c += texture2D(map, q + vec2(float(i), float(j)) * px) * k; w += k; } gl_FragColor = vec4(c.rgb / w, op);\n#include <colorspace_fragment>\n}' });
  bgBMat.userData.outlineParameters = { visible: false }; const bgB = new THREE.Mesh(new THREE.PlaneGeometry(AR, 1), bgBMat); bgB.position.set(AR / 2, 0.5, -99.95); bgB.visible = false; scene.add(bgB);
  const CLOSE_SHOTS = new Set(['cu', 'ecu', 'mcu', 'ots', 'react', 'insert', 'focus_pull', 'rack', 'rack_focus', 'split_diopter', 'selfie', 'pov', 'push']);
  // v1.33.3 "in front of people": a box of the background picture (a table, counter, wall…) drawn in front of the people who are farther back than its bottom edge
  const forePool = []; function drawFore(sc) { const L = tl.edits?.fore?.[sc.index] || []; const base = bgMat.map; forePool.forEach((m) => (m.visible = false)); if (!base || base !== bgTex[BGI(sc)]) return;
    L.forEach((f, i) => { let m = forePool[i]; if (!m) { const mt = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, alphaTest: 0.5 }); mt.userData.outlineParameters = { visible: false }; m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mt); bg.add(m); forePool[i] = m; }
      const W0 = Math.min(f.x0, f.x1) * AR, W1 = Math.max(f.x0, f.x1) * AR, T0 = 1 - Math.min(f.y0, f.y1), T1 = 1 - Math.max(f.y0, f.y1); /* box in stage space → this background's own space (it may be zoomed / moved) */
      const sx = bg.scale.x || 1, sy = bg.scale.y || 1; const u0 = Math.max(0, ((W0 - bg.position.x) / sx + AR / 2) / AR), u1 = Math.min(1, ((W1 - bg.position.x) / sx + AR / 2) / AR), v0 = Math.max(0, 0.5 - (T0 - bg.position.y) / sy), v1 = Math.min(1, 0.5 - (T1 - bg.position.y) / sy); if (u1 - u0 < 0.003 || v1 - v0 < 0.003) return;
      let tx = m.userData.tx; if (!tx || tx.source !== base.source) { tx = base.clone(); tx.needsUpdate = true; m.userData.tx = tx; m.material.map = tx; m.material.needsUpdate = true; }
      tx.repeat.set(base.repeat.x * (u1 - u0), base.repeat.y * (v1 - v0)); tx.offset.set(base.offset.x + base.repeat.x * u0, base.offset.y + base.repeat.y * (1 - v1));
      const dfy = Number(f.depth ?? Math.max(f.y0, f.y1)); m.scale.set((u1 - u0) * AR, v1 - v0, 1); m.position.set(((u0 + u1) / 2) * AR - AR / 2, 0.5 - (v0 + v1) / 2, zOf(dfy) + 100 + 0.05); m.visible = true; }); }
  // v1.32 background life: clouds, birds, leaves, cars, butterflies, fireflies, dust, steam, rain, snow — per scene: add / remove / speed / amount
  const AMB_TYPES = ['clouds', 'birds', 'leaves', 'cars', 'butterflies', 'fireflies', 'dust', 'steam', 'rain', 'snow'];
  function isOut(sc) { const bi = tl.backgrounds?.[BGI(sc)] || {}; if (bi.builder) return !!bi.builder.out; const s = `${bi.place || ''} ${(bi.tags || []).join(' ')} ${bi.name || ''} ${BGI(sc) || ''}`.toLowerCase(); return /street|road|park|garden|village|market|city|outside|_out|beach|field|forest|roof|ground|bus|station|temple|farm/.test(s) && !/_in\b|inside|room|office|class|kitchen/.test(s); }
  function ambAuto(sc) { const night = sc.time_of_day === 'night'; const L = []; const bi = tl.backgrounds?.[BGI(sc)] || {}; const s = `${bi.place || ''} ${(bi.tags || []).join(' ')} ${bi.name || ''} ${BGI(sc) || ''}`.toLowerCase();
    const out = isOut(sc);
    const wet = ['rain', 'storm', 'snow'].includes(sc.weather); if (out) { if (!night && !wet) L.push({ type: 'clouds' }, { type: 'birds' }); else if (!wet) L.push({ type: 'fireflies' }); if (/park|garden|forest|village|field|farm/.test(s)) { L.push({ type: 'leaves' }); if (!night && !wet) L.push({ type: 'butterflies' }); } if (/street|road|city|market|bus/.test(s)) L.push({ type: 'cars' }); }
    else { L.push({ type: 'dust' }); if (/cafe|kitchen|tea|restaurant|dhaba|canteen/.test(s)) L.push({ type: 'steam' }); } return L; }
  const ambOf = (sc) => (tl.edits?.ambient?.[sc.index] ?? ambAuto(sc)).filter((x) => x && x.on !== false && AMB_TYPES.includes(x.type));
  const ambPool = {}; const ambMat = (c, o = 1) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c), transparent: true, opacity: o, depthWrite: false, toneMapped: false }); m.userData.outlineParameters = { visible: false }; return m; };
  let ambR = 0.5; const AMB_MAKE = { clouds: () => { const g = new THREE.Group(); for (const [x, y, r] of [[0, 0, 0.5], [0.45, 0.08, 0.4], [-0.45, 0.05, 0.38], [0.2, 0.25, 0.35]]) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24), ambMat('#ffffff', 0.88)); m.position.set(x, y, 0); g.add(m); } return g; },
    birds: () => { const g = new THREE.Group(); for (const s_ of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.1), ambMat('#2a2a33')); w.position.x = s_ * 0.28; w.userData.s = s_; g.add(w); } return g; },
    leaves: () => new THREE.Mesh(new THREE.CircleGeometry(0.5, 10), ambMat(['#6aa84f', '#e69138', '#c27c0e', '#93c47d'][Math.floor(ambR * 4)], 0.9)),
    cars: () => { const g = new THREE.Group(); const c = ['#d9534f', '#4a7fc1', '#f0c419', '#ffffff', '#5cb85c'][Math.floor(ambR * 5)]; const b = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.32), ambMat(c)); b.position.y = 0.3; const tp = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.22), ambMat(c)); tp.position.set(-0.05, 0.55, 0); const wn = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.14), ambMat('#bfe3ff')); wn.position.set(-0.05, 0.55, 0.001); g.add(b, tp, wn); for (const x of [-0.3, 0.3]) { const w = new THREE.Mesh(new THREE.CircleGeometry(0.11, 16), ambMat('#222')); w.position.set(x, 0.12, 0.002); g.add(w); } return g; },
    butterflies: () => { const g = new THREE.Group(); const c = ['#ff7eb6', '#ffd166', '#7ad3ff', '#b28dff'][Math.floor(ambR * 4)]; for (const s_ of [-1, 1]) { const w = new THREE.Mesh(new THREE.CircleGeometry(0.5, 12), ambMat(c, 0.95)); w.position.x = s_ * 0.45; g.add(w); } return g; },
    fireflies: () => new THREE.Mesh(new THREE.CircleGeometry(0.5, 10), ambMat('#fff59a', 1)),
    dust: () => new THREE.Mesh(new THREE.CircleGeometry(0.5, 8), ambMat('#ffffff', 0.35)),
    steam: () => new THREE.Mesh(new THREE.CircleGeometry(0.5, 16), ambMat('#f4f4f4', 0.5)),
    rain: () => new THREE.Mesh(new THREE.PlaneGeometry(0.06, 1), ambMat('#8fb4e8', 0.7)),
    snow: () => new THREE.Mesh(new THREE.CircleGeometry(0.5, 8), ambMat('#ffffff', 0.95)) };
  /* v1.57 the colour of a car / butterfly / leaf comes from its type and number, not chance: the same in the editor, in every export and in every part */
  const ambGet = (type, i) => { const L = (ambPool[type] ||= []); while (L.length <= i) { let h = 2166136261; for (const ch of type + ':' + L.length) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); ambR = ((h >>> 0) % 10007) / 10007; const m = AMB_MAKE[type](); scene.add(m); L.push(m); } return L[i]; };
  function drawAmbient(sc, b, t, cx) { for (const L of Object.values(ambPool)) for (const m of L) m.visible = false; const pan = cx - AR / 2; const used = {};
    for (const it of ambOf(sc)) { const ty = it.type, sp = Math.max(0.05, Number(it.speed) || 1), am = Math.max(0.1, Number(it.amount) || 1); const base = { clouds: 4, birds: 3, leaves: 8, cars: 2, butterflies: 3, fireflies: 10, dust: 14, steam: 6, rain: 70, snow: 50 }[ty]; const n = Math.max(1, Math.round(base * am)); const o0 = used[ty] || 0; used[ty] = o0 + n;
      for (let i = 0; i < n; i++) { const m = ambGet(ty, o0 + i); const r1 = hs01(ty + i), r2 = hs01(ty + i + 'b'), r3 = hs01(ty + i + 'c'); m.visible = true; m.rotation.z = 0; const wrap = (v, a) => ((v % a) + a) % a;
        if (ty === 'clouds') { const s_ = 0.09 + r3 * 0.08; m.scale.set(s_, s_ * 0.7, 1); m.position.set((wrap(r1 * 1.4 + t * 0.012 * sp * (0.6 + r2), 1.4) - 0.2) * AR + pan * 0.3, 0.82 + r2 * 0.12, -99.5); }
        else if (ty === 'birds') { const s_ = 0.04 + r3 * 0.02; m.scale.set(s_, s_, 1); m.position.set((wrap(r1 + t * 0.05 * sp * (0.8 + r2 * 0.4), 1.4) - 0.2) * AR + pan * 0.25, 0.78 + r2 * 0.14 + Math.sin(t * 2 + i) * 0.01, -99.4); const fl = Math.sin(t * 14 * sp + i * 1.7) * 0.6; m.children.forEach((w) => (w.rotation.z = w.userData.s * (0.3 + fl))); }
        else if (ty === 'leaves') { const s_ = 0.016 + r3 * 0.01; m.scale.set(s_, s_ * 0.55, 1); m.position.set(wrap(r2 * AR + Math.sin(t * 1.3 * sp + i) * 0.05 + t * 0.02 * sp - pan * 0.35, AR), 1.05 - wrap(t * 0.06 * sp + r1, 1.15), 45); m.rotation.z = t * 2 * sp + i; }
        else if (ty === 'cars') { const fy = rowY(b, 1); const s_ = (heightAt(b, fy) / 1.7) * 0.55; const dir = r2 > 0.5 ? 1 : -1; m.scale.set(s_ * dir, s_, 1); m.position.set((wrap(r1 + dir * t * 0.1 * sp, 1.4) - 0.2) * AR, 1 - fy + 0.005, zOf(fy) - 0.8); }
        else if (ty === 'butterflies') { const s_ = 0.014 + r3 * 0.006; m.scale.set(s_ * (0.25 + 0.75 * Math.abs(Math.sin(t * 16 * sp + i * 2))), s_, 1); m.position.set(wrap(r1 * AR + Math.sin(t * 0.35 * sp + i) * 0.18 * AR - pan * 0.2, AR), 0.32 + r2 * 0.3 + Math.sin(t * 1.7 * sp + i) * 0.04, 43); }
        else if (ty === 'fireflies') { const s_ = 0.007 + r3 * 0.004; m.scale.set(s_, s_, 1); m.material.opacity = 0.25 + 0.75 * Math.max(0, Math.sin(t * 2 * sp + i * 3)); m.position.set(wrap(r1 * AR + Math.sin(t * 0.3 * sp + i * 2) * 0.06 - pan * 0.2, AR), 0.22 + r2 * 0.5 + Math.sin(t * 0.5 * sp + i) * 0.03, 43); }
        else if (ty === 'dust') { const s_ = 0.004 + r3 * 0.003; m.scale.set(s_, s_, 1); m.material.opacity = 0.25 + 0.2 * Math.sin(t * 0.7 + i); m.position.set(wrap(r1 * AR + t * 0.006 * sp * (r3 - 0.5) * AR - pan * 0.3, AR), 0.3 + wrap(r2 + t * 0.01 * sp, 0.65), 44); }
        else if (ty === 'steam') { const q = wrap(t * 0.33 * sp + i / n, 1); const s_ = 0.022 + q * 0.055; m.scale.set(s_, s_, 1); m.material.opacity = 0.5 * (1 - q) * Math.min(1, q * 6); m.position.set((Number(it.x ?? 0.3)) * AR + Math.sin(q * 6 + i) * 0.012, 1 - (Number(it.y ?? 0.55)) + q * 0.16, 9.5); }
        else if (ty === 'rain') { m.scale.set(0.045, 0.065, 1); m.rotation.z = 0.15; m.position.set(wrap(r1 * AR + t * 0.05 * sp * AR - pan * 0.4, AR), 1.05 - wrap(t * 1.1 * sp + r2, 1.15), 46); }
        else if (ty === 'snow') { const s_ = 0.006 + r3 * 0.005; m.scale.set(s_, s_, 1); m.position.set(wrap(r2 * AR + Math.sin(t * 0.8 + i) * 0.02 - pan * 0.4, AR), 1.05 - wrap(t * 0.07 * sp + r1, 1.15), 46); } } } }

  const B0 = (sc) => tl.backgrounds?.[BGI(sc)] || { groundNear: 0.93, groundFar: 0.74, heightNear: 0.62, seats: [] };
  const bgEdit = (sc) => { const e = (vMode ? tl.edits?.bgV : tl.edits?.bg)?.[sc.index]; return e && (Math.abs((Number(e.zoom) || 1) - 1) > 0.001 || e.dx || e.dy || (e.people && Math.abs(e.people - 1) > 0.001) || e.gn != null || e.gf != null) ? { z: Math.min(2.5, Math.max(0.4, Number(e.zoom) || 1)), /* v1.56.8 smaller than 1 too */ dx: Number(e.dx) || 0, dy: Number(e.dy) || 0, p: Math.min(2, Math.max(0.4, Number(e.people) || 1)), gn: e.gn != null ? +e.gn : null, gf: e.gf != null ? +e.gf : null } : null; }; /* v1.56.11 + people size and the floor lines */
  const bCache = new Map();
  const B = (sc) => { const b0 = B0(sc); const e = bgEdit(sc); if (!e) return b0; const key = (vMode ? 'v' : 'h') + sc.index + '|' + BGI(sc) + '|' + e.z + '|' + e.dx + '|' + e.dy + '|' + e.p + '|' + e.gn + '|' + e.gf; if (bCache.has(key)) return bCache.get(key);
    const tx = (x) => (x - 0.5) * e.z + 0.5 + e.dx, ty = (y) => (y == null ? y : (y - 0.5) * e.z + 0.5 + e.dy);
    const gN = e.gn ?? ty(b0.groundNear), gF = Math.min(gN - 0.02, e.gf ?? ty(b0.groundFar)); const b = { ...b0, groundNear: gN, groundFar: gF, heightNear: b0.heightNear * e.z * e.p, seats: (b0.seats || []).map((m) => ({ ...m, x: tx(m.x), y: ty(m.y), ...(m.cover != null ? { cover: ty(m.cover) } : {}), ...(m.tableY != null ? { tableY: ty(m.tableY) } : {}), ...(m.w ? { w: m.w * e.z } : {}), ...(m.cx0 != null ? { cx0: tx(m.cx0), cx1: tx(m.cx1) } : {}) })) };
    bCache.set(key, b); return b; };
  const marks = (b) => [...(b.seats || []).map((m, i) => ({ type: 'seat', ...m, i })), ...(b.builder ? propSpots(b.builder).map((m, i) => ({ ...m, i: 900 + i })) : [])]; /* v1.54.61 + where to stand at the fridge / stove / TV */
  const farScaleOf = (b) => Math.max(0.45, 1 - (b.groundNear - b.groundFar) * 1.9);
  const heightAt = (b, feetY) => b.heightNear * (1 + (farScaleOf(b) - 1) * Math.min(1, Math.max(0, (b.groundNear - feetY) / Math.max(0.01, b.groundNear - b.groundFar))));
  const rowY = (b, row) => b.groundNear + (b.groundFar - b.groundNear) * row;
  const zOf = (feetY) => 10 + feetY * 20;

  // cover patches (a piece of the background drawn in front of the person: desk, judge's bench, witness box, bed) + jail bars
  const coverGroups = {};
  for (const [id, b] of Object.entries(tl.backgrounds || {})) {
    const g = new THREE.Group(); g.visible = false; scene.add(g); coverGroups[id] = g; const f = fit[id]; if (!f) continue;
    const tex = liveTex(id, bgTex[id].clone()); tex.repeat.set(1, 1); tex.offset.set(0, 0); tex.needsUpdate = true;
    const wK = tallFit[id] ? KT : 1; for (const m0 of marks(b)) { const m = wK === 1 ? m0 : { ...m0, x: sqx(m0.x), ...(m0.w ? { w: m0.w * wK } : {}), ...(m0.cx0 != null ? { cx0: sqx(m0.cx0), cx1: sqx(m0.cx1) } : {}) }; /* a tall picture: its places sit in the middle window */
      const w = m.w || (({ judge: 0.26, desk: 0.22, bed: 0.3, witness: 0.12, counter: 0.22, cell: 0.24 })[m.type] || 0) * wK;
      if (m.type === 'cell') { // iron bars in front of the prisoner
        const top = m.cover ?? Math.max(0.02, m.y - heightAt(b, m.y) * 1.3); const x0 = (m.x - w / 2) * AR, x1 = (m.x + w / 2) * AR; const n = Math.max(5, Math.round((x1 - x0) / 0.045));
        const mat = toon('#2b2d33'); const z = zOf(m.y) + 0.6;
        for (let k = 0; k <= n; k++) { const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, m.y - top, 8), mat); bar.position.set(lerp(x0, x1, k / n), 1 - (top + m.y) / 2, z); g.add(bar); }
        for (const yy of [top + 0.015, lerp(top, m.y, 0.45), m.y - 0.02]) { const h = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 + 0.02, 0.012, 0.012), mat); h.position.set((x0 + x1) / 2, 1 - yy, z); g.add(h); }
        continue;
      }
      if (m.cover == null || !w || m.type === 'window' || m.type === 'climb') continue;
      const x0 = m.cx0 ?? m.x - w / 2, x1 = m.cx1 ?? m.x + w / 2, y0 = m.cover, y1 = Math.min(1, m.y + (m.type === 'bed' ? (m.quilt ? 0.06 : 0.2) : 0.04)); /* v1.54.57 cx0 / cx1: the part to draw in front (sofa cushions, the quilt without the pillow) */
      if (m.cx0 != null && g.children.some((o) => o.userData.cx === x0 + ':' + x1 + ':' + y0)) continue; /* two places on one sofa share the cushion patch */
      const geo = new THREE.PlaneGeometry((x1 - x0) * AR, y1 - y0); const uv = geo.attributes.uv;
      for (let k = 0; k < uv.count; k++) { const u = uv.getX(k) ? x1 : x0, v = uv.getY(k) ? y0 : y1; uv.setXY(k, f.ox + f.rx * u, f.oy + f.ry * (1 - v)); }
      const p = noOutline(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }))); p.position.set(((x0 + x1) / 2) * AR, 1 - (y0 + y1) / 2, zOf(m.y) + (m.tight ? 0.08 : 0.6)); /* tight: only the one sitting / lying there is behind it — people walking in front of the sofa stay in front */ p.userData.cx = x0 + ':' + x1 + ':' + y0; g.add(p);
    }
  }

  // v1.54.57 built beds: a quilt over the one asleep (drawn in front of them, the head stays out on the pillow)
  const quilts = []; for (const [id, L0] of Object.entries(lives)) { const b = tl.backgrounds[id]; for (const m of marks(b)) { if (!m.quilt) continue; const tx = new THREE.CanvasTexture(drawQuilt(m.qc, !!b.builder.night)); tx.colorSpace = THREE.SRGBColorSpace;
      const thick = heightAt(b, b.groundNear) * 0.42, top = m.y - thick, bot = m.qb ?? m.y + 0.05; const q = noOutline(new THREE.Mesh(new THREE.PlaneGeometry((m.cx1 - m.cx0) * AR, bot - top), new THREE.MeshBasicMaterial({ map: tx, transparent: true, toneMapped: false })));
      q.position.set(((m.cx0 + m.cx1) / 2) * AR, 1 - (top + bot) / 2, zOf(m.y) + 0.1); q.visible = false; coverGroups[id].add(q); quilts.push({ id, i: m.i, q }); } }
  // actors
  const kit = tl.flat ? null : await loadActorKit(url); const actors = {}; const holders = {};
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }); shadowMat.userData.outlineParameters = { visible: false };
  const roleOf = {};
  const ptex = {}; if (tl.flat || tl.bean) for (const ch of tl.story.characters) if (ch.puppet?.files) { const o = {}; for (const [k, f] of Object.entries(ch.puppet.files)) { if (!f) continue; try { const t = await loadBg(url(f)); t.colorSpace = THREE.SRGBColorSpace; o[k] = t; } catch (e) { console.warn('puppet', e.message); } } ptex[ch.id] = o; } /* v1.28 PNG characters */
  for (const ch of tl.story.characters) {
    if (ch.hidden || ch.id === 'narrator') continue;
    roleOf[ch.id] = `${ch.role || ''} ${ch.name || ''}`;
    const cast = (tl.cast && tl.cast[ch.id]) || { file: 'assets/AvatarSample_C.vrm', type: 'vrm' };
    let a; if (ptex[ch.id] && Object.keys(ptex[ch.id]).length) a = createFlatActor(scene, ch, ptex[ch.id]); else if (isStickCh(tl, ch)) a = createStickActor(scene, stickCh(tl, ch)); /* v1.55 stickman style */ else if (tl.bean || ch.look_style === 'bean') a = createBeanActor(scene, ch); /* v1.54.3 "Always a Bean" characters in 2D Flat and 3D videos too */ else if (tl.flat) a = createFlatActor(scene, ch); else try { a = await createActor(kit, scene, ch, cast, { simpleMat: grad, toon: grad }); } catch (e) { console.warn(e.message); a = await createActor(kit, scene, ch, ch.gender === 'female' ? { file: 'assets/AvatarSample_A.vrm', type: 'vrm' } : { file: 'assets/AvatarSample_C.vrm', type: 'vrm' }, { simpleMat: grad }); }
    const h = new THREE.Group(); scene.add(h); const pivot = new THREE.Group(); h.add(pivot); pivot.add(a.o); const sh = new THREE.Mesh(new THREE.CircleGeometry(0.32, 24), shadowMat); sh.rotation.x = -Math.PI / 2; sh.scale.set(1, 0.45, 1); sh.position.y = 0.01; h.add(sh);
    const clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e5); a.o.traverse((m) => { if (m.isMesh) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => { x.clippingPlanes = [clip]; }); });
    if (a.shadow) { const au = makeAura('#ff3a26'); au.scale.set(a.height * 1.25, a.height * 1.5, 1); au.position.set(0, a.height * 0.52, -0.3); au.renderOrder = -1; h.add(au); a.aura = au; } /* inner voice: black figure in a red glow */
    actors[ch.id] = a; holders[ch.id] = { h, pivot, sh, clip }; h.visible = false;
  }
  const MV = await setupMoves({ tl, actors, url, scene, castOf: (id) => tl.cast?.[id] }); /* v1.47 moves library (3D actors only) */
  // v1.27 costume change per scene: a second drawing of the same person with other clothes (2D styles)
  const baseActor = { ...actors }; const variants = {};
  for (const [si, m] of Object.entries(tl.edits?.looks || {})) for (const [id, look] of Object.entries(m || {})) { const ch = tl.story.characters.find((c) => c.id === id); if (!ch || !holders[id] || !(tl.flat || tl.bean) || !look || !Object.keys(look).length) continue;
    const v = ptex[id] && Object.keys(ptex[id]).length ? createFlatActor(scene, { ...ch, ...look }, ptex[id]) : (isStickCh(tl, ch) ? (sc_, c_) => createStickActor(sc_, stickCh(tl, c_)) : tl.bean || ch.look_style === 'bean' ? createBeanActor : createFlatActor)(scene, { ...ch, ...look }); v.o.parent?.remove(v.o); holders[id].pivot.add(v.o); v.o.visible = false; const clip = holders[id].clip; v.o.traverse((x) => { if (x.isMesh) (Array.isArray(x.material) ? x.material : [x.material]).forEach((q) => { q.clippingPlanes = [clip]; }); }); (variants[id] ||= {})[si] = v; }
  // v1.27 appear / disappear (fade, pop, spin, cut) and front / back layer
  function showFx(sc, id, t) { const L = (tl.edits?.shows || []).filter((x) => x.scene === sc.index && x.char === id).sort((a, b) => a.at - b.at); if (!L.length) return null; let on = L[0].mode !== 'appear', k = 1, fx = 'cut';
    for (const x of L) { const t0 = sc.start + (Number(x.at) || 0), d = x.fx === 'cut' ? 0.001 : Math.max(0.15, Number(x.dur) || 0.6); if (t < t0) break; const q = Math.min(1, (t - t0) / d); fx = x.fx || 'fade'; if (x.mode === 'appear') { on = true; k = q; } else { on = q < 1; k = 1 - q; } }
    return { on, k, fx }; }
  function setAlpha(a, k) { if (k >= 1 && !a._alphaOn) return; if (!a._mats) { a._mats = []; a.o.traverse((m) => { if (m.isMesh) for (const x of [].concat(m.material)) a._mats.push([x, x.transparent, x.opacity]); }); } for (const [x, tr, op] of a._mats) { x.transparent = tr || k < 1; x.opacity = op * k; } a._alphaOn = k < 1; }
  // vehicles
  const vehicles = {};
  const allVeh = [...(tl.vehicles || []), ...(tl.edits?.vehicles || []).filter((v) => !(tl.vehicles || []).some((w) => w.key === v.key))]; /* v1.60 vehicles added in the editor */
  for (const v of allVeh) { const m = makeVehicle(v.type, v.color, grad, { tall: !!(tl.flat || tl.bean || tl.stick) }); m.front ??= m.type === 'train' ? 8.1 : m.len / 2; m.rear ??= m.type === 'train' ? 26.2 : m.len / 2; m.group.visible = false; scene.add(m.group); vehicles[v.key] = m; }
  // animals, crowd people, baraat extras
  const animals = {}; for (const a of (tl.animals || []).filter((x) => x.type !== 'birds')) { const m = tl.bean && a.type === 'dog' ? makeFlatDog(['#e3b66a', '#f1ede2', '#9a7452', '#c98a4a'][(a.seed || 1) % 4]) : makeAnimal(a.type, a.seed || 1, { grad }); m.group.visible = false; scene.add(m.group); animals[a.key] = m; }
  const extras = []; for (let i = 0; i < Math.min(14, tl.crowdMax || 0); i++) { const e = tl.flat ? flatExtra(i) : makeExtra(i + 1, grad); e.group.visible = false; scene.add(e.group); extras.push(e); }
  // flat style crowd: the same code-drawn people (they face the camera, dance / cheer / clap / watch / walk)
  function flatExtra(i) { const TOPS = ['#d9534f', '#3f7fbf', '#3f9b5a', '#e67ab4', '#f39c32', '#7a4fb3', '#2f8f8f', '#c0583f', '#5aa5c9']; const fem = i % 2 === 1;
    const ch = { id: 'extra' + i + 'x'.repeat(i % 5), name: '', gender: fem ? 'female' : 'male', age: i % 7 === 3 ? 'old' : i % 6 === 5 ? 'child' : 'adult', role: 'crowd', top_color: TOPS[i % TOPS.length], bottom_color: ['#2f3a4f', '#f2c418', '#5a3a2a', '#e8e0d0'][i % 4] };
    const a = (tl.stick ? (sc_, c_) => createStickActor(sc_, stickCh(tl, c_)) : tl.bean ? createBeanActor : createFlatActor)(new THREE.Group(), ch); const g = new THREE.Group(); a.o.parent?.remove(a.o); g.add(a.o);
    if (tl.bean && a.materials) { const fog = new THREE.Color('#4a4c56'), f = i % 2 ? 0.58 : 0.4; for (const q of a.materials) q.m.color.copy(q.base).lerp(fog, f); } /* people further back are dimmer (depth) */
    return { flat: true, group: g, set(t, mood_) { const mood = mood_ && mood_.mood ? mood_.mood : mood_; const dist = mood_ && mood_.dist != null ? mood_.dist : t * 0.3; const walk = mood === 'walk'; const dir = (mood_ && mood_.dir) || 1; const name = { dance: 'dance', cheer: (i + Math.floor(t * 0.5)) % 3 ? 'wave' : 'clap', clap: 'clap', watch: i % 4 === 0 ? 'point' : '', queue: i % 3 === 1 ? 'scroll_phone' : '' }[mood] || '';
      poseFlat(a, t + i * 0.37, { yaw: walk ? 1.4 * dir : mood === 'queue' ? 1.15 * dir : ((i % 3) - 1) * 0.3, walk: walk ? 1 : 0, walkDist: walk ? dist + i * 0.37 : null, gesture: name ? { name, k: 1, ph: ((t + i * 0.3) * 0.5) % 1 } : null, emotion: mood === 'watch' || mood === 'walk' || mood === 'queue' ? (tl.bean ? 'tired' : 'neutral') : 'happy', mouth: mood === 'cheer' ? Math.abs(Math.sin(t * 6 + i)) * 0.6 : 0 }); } }; }
  const safa = makeSafa(grad); safa.visible = false; scene.add(safa);
  const confetti = []; { const cols = [0xff4d6d, 0xffd166, 0x06d6a0, 0x4cc9f0, 0xf72585, 0xffffff]; for (let i = 0; i < 46; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.018), new THREE.MeshBasicMaterial({ color: cols[i % cols.length], side: THREE.DoubleSide, depthTest: false, toneMapped: false })); m.userData.outlineParameters = { visible: false }; m.visible = false; m.position.z = 44; scene.add(m); confetti.push(m); } }
  // cinematic rig (far away from the stage): the speaker faces a perspective camera, the listener's shoulder in front,
  // a blurred copy of the background behind them — over-the-shoulder, close-up and reaction shots like TV serials
  const rigCam = new THREE.PerspectiveCamera(30, AR, 0.05, 80); const RIG = new THREE.Vector3(1000, 0, 0);
  const blurTex = {}; for (const [id, t0] of Object.entries(bgTex)) { const img = t0.image; const cv = document.createElement('canvas'); cv.width = 800; cv.height = 450; const x = cv.getContext('2d'); x.filter = 'blur(10px) saturate(1.08)';
    const ia = img.width / img.height; const sw = ia > AR ? img.height * AR : img.width, sh = ia > AR ? img.height : img.width / AR; x.drawImage(img, (img.width - sw) / 2, (img.height - sh) * 0.35, sw, sh * 0.75, -20, -20, 840, 490); const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; blurTex[id] = tx; }
  const board = new THREE.Mesh(new THREE.PlaneGeometry(26, 15), new THREE.MeshBasicMaterial({ toneMapped: false })); board.material.userData.outlineParameters = { visible: false }; board.position.set(RIG.x, 1.9, -6); scene.add(board);
  const board2 = new THREE.Mesh(new THREE.PlaneGeometry(26, 15), new THREE.MeshBasicMaterial({ toneMapped: false })); board2.material.userData.outlineParameters = { visible: false }; board2.visible = false; scene.add(board2); // the moving view behind see-through windows
  const bench = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.78, 0.4), toon('#7a4a2a')); bench.position.set(RIG.x, 0.39, 0.55); bench.visible = false; scene.add(bench);
  const benchTop = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.07, 0.55), toon('#5a3520')); benchTop.position.set(RIG.x, 0.8, 0.55); benchTop.visible = false; scene.add(benchTop);
  if (tl.flat) { bench.scale.y = 0.62; bench.position.y = 0.39 * 0.62; benchTop.position.y = 0.8 * 0.62; } // flat people sit lower
  // camera angles for chases: drone (top view) and front view use roads drawn here, so no extra background is needed
  const mkCanvasTex = (w, h, draw) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d'); draw(x, w, h); const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = THREE.RepeatWrapping; return { tx, cv, x }; };
  const drone = mkCanvasTex(2048, 1152, (x, w, h) => { x.fillStyle = '#5fa84a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { x.fillStyle = i % 2 ? '#58a044' : '#66b050'; x.fillRect(i * 52, 0, 26, h); }
    x.fillStyle = '#c9c2a8'; x.fillRect(0, h * 0.3, w, h * 0.4); x.fillStyle = '#4a4d55'; x.fillRect(0, h * 0.33, w, h * 0.34); x.fillStyle = '#f4f1e6'; x.fillRect(0, h * 0.345, w, 6); x.fillRect(0, h * 0.655 - 6, w, 6);
    for (let i = 0; i < 20; i++) x.fillRect(i * 110 + 20, h * 0.5 - 4, 60, 8); for (let i = 0; i < 18; i++) for (const yy of [0.15, 0.85]) { const cx = i * 118 + (yy > 0.5 ? 60 : 0), cy = h * yy + Math.sin(i * 7) * 40; x.fillStyle = '#2f7d32'; x.beginPath(); x.arc(cx, cy, 52, 0, 7); x.fill(); x.strokeStyle = '#1d4f1f'; x.lineWidth = 5; x.stroke(); x.fillStyle = '#3f9442'; x.beginPath(); x.arc(cx - 12, cy - 12, 26, 0, 7); x.fill(); } });
  drone.tx.repeat.set(1, 1);
  const front = mkCanvasTex(1600, 900, () => {});
  const drawFront = (t) => { const x = front.x, w = 1600, h = 900; const g = x.createLinearGradient(0, 0, 0, h * 0.42); g.addColorStop(0, '#7cc0f0'); g.addColorStop(1, '#d8ecf8'); x.fillStyle = g; x.fillRect(0, 0, w, h * 0.42);
    x.fillStyle = '#7aa884'; x.beginPath(); x.moveTo(0, h * 0.42); for (let i = 0; i <= 8; i++) x.lineTo((i / 8) * w, h * (0.32 + (i % 2) * 0.07)); x.lineTo(w, h * 0.42); x.fill(); x.fillStyle = '#62a84c'; x.fillRect(0, h * 0.42, w, h * 0.58);
    x.fillStyle = '#4a4d55'; x.beginPath(); x.moveTo(w * 0.47, h * 0.42); x.lineTo(w * 0.53, h * 0.42); x.lineTo(w * 1.05, h); x.lineTo(-w * 0.05, h); x.fill(); x.strokeStyle = '#f4f1e6'; x.lineWidth = 6; x.beginPath(); x.moveTo(w * 0.475, h * 0.42); x.lineTo(0, h); x.moveTo(w * 0.525, h * 0.42); x.lineTo(w, h); x.stroke();
    x.fillStyle = '#f4f1e6'; for (let i = 0; i < 8; i++) { const k = ((i / 8) + t * 0.9) % 1; const kk = k * k; const y0 = h * 0.42 + kk * h * 0.58, y1 = h * 0.42 + Math.min(1, (k + 0.05) ** 2) * h * 0.58; const half = (yy) => 3 + ((yy - h * 0.42) / (h * 0.58)) * 14; x.beginPath(); x.moveTo(w / 2 - half(y0), y0); x.lineTo(w / 2 + half(y0), y0); x.lineTo(w / 2 + half(y1), y1); x.lineTo(w / 2 - half(y1), y1); x.fill(); }
    for (let i = 0; i < 10; i++) { const k = ((i / 10) + t * 0.9) % 1; const kk = k * k; const y = h * 0.42 + kk * h * 0.58; const side = i % 2 ? 1 : -1; const xx = w / 2 + side * (w * 0.06 + kk * w * 0.7); const r = 8 + kk * 120; x.fillStyle = '#6b4426'; x.fillRect(xx - r * 0.12, y - r * 1.2, r * 0.24, r * 1.2); x.fillStyle = '#2f7d32'; x.beginPath(); x.arc(xx, y - r * 1.4, r * 0.7, 0, 7); x.fill(); }
    front.tx.needsUpdate = true; };
  // v1.5: garba, rakhi, Eid, Christmas, travel windows, underwater
  const FPK = makeFestPack(toon); const pool = {}; const take = (kind, id, make) => { const k = kind + ':' + id; if (!pool[k]) { pool[k] = make(); scene.add(pool[k]); } return pool[k]; };
  const xtree = FPK.tree(); xtree.visible = false; scene.add(xtree); const moon = FPK.moon(); moon.visible = false; moon.position.z = 6; scene.add(moon);
  const lanterns = [0xff8c2a, 0xffd23f, 0x06d6a0, 0xf72585, 0x4cc9f0, 0xff8c2a, 0xffd23f].map((c) => { const l = FPK.lantern(c); l.visible = false; scene.add(l); return l; });
  const fish = makeFish(9); fish.group.visible = false; fish.group.position.z = 44; scene.add(fish.group); const weeds = makeWeeds(10); weeds.group.visible = false; weeds.group.position.z = 46; scene.add(weeds.group);
  const winCv = document.createElement('canvas'); winCv.width = 2048; winCv.height = 512; const winTex = new THREE.CanvasTexture(winCv); winTex.colorSpace = THREE.SRGBColorSpace; winTex.wrapS = THREE.RepeatWrapping; let winKind = null;
  const drawWin = (kind) => { if (winKind === kind) return; winKind = kind; const x = winCv.getContext('2d'), w = 2048, h = 512; const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, kind === 'plane' ? '#4f8fd8' : '#7cc0f0'); g.addColorStop(1, kind === 'plane' ? '#cfe6fb' : '#e2f1fb'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    if (kind === 'plane') { for (let i = 0; i < 14; i++) { x.fillStyle = 'rgba(255,255,255,0.9)'; const cx = i * 150 + 40, cy = 120 + (i % 4) * 80; for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(cx + k * 30, cy + (k % 2) * 10, 28 + k * 4, 0, 7); x.fill(); } } }
    else { x.fillStyle = '#7aa884'; x.beginPath(); x.moveTo(0, h * 0.55); for (let i = 0; i <= 16; i++) x.lineTo((i / 16) * w, h * (0.42 + (i % 2) * 0.1)); x.lineTo(w, h); x.lineTo(0, h); x.fill(); x.fillStyle = '#62a84c'; x.fillRect(0, h * 0.62, w, h);
      if (kind === 'bus' || kind === 'car') for (let i = 0; i < 16; i++) { x.fillStyle = ['#d9a441', '#c0574a', '#5a87b8', '#e2c9a0'][i % 4]; const bh = 120 + (i % 3) * 60; x.fillRect(i * 128, h * 0.7 - bh, 110, bh); x.fillStyle = '#fff6c8'; for (let r = 0; r < 4; r++) x.fillRect(i * 128 + 15 + (r % 2) * 50, h * 0.7 - bh + 20 + Math.floor(r / 2) * 40, 30, 22); }
      else for (let i = 0; i < 18; i++) { const cx = i * 114 + 30; x.fillStyle = '#6b4426'; x.fillRect(cx - 6, h * 0.5, 12, 90); x.fillStyle = '#2f7d32'; x.beginPath(); x.arc(cx, h * 0.48, 40, 0, 7); x.fill(); if (i % 3 === 0) { x.fillStyle = '#555'; x.fillRect(cx + 50, h * 0.28, 6, h * 0.5); } } }
    winTex.needsUpdate = true; };
  const winMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: winTex, toneMapped: false })); winMesh.material.userData.outlineParameters = { visible: false }; winMesh.visible = false; scene.add(winMesh);
  // effects + game props (v1.2)
  const fires = Array.from({ length: 3 }, () => { const f = makeFire(); f.group.visible = false; scene.add(f.group); return f; });
  const booms = Array.from({ length: 2 }, () => { const f = makeExplosion(); f.group.visible = false; scene.add(f.group); return f; });
  const splashes = Array.from({ length: 3 }, () => { const f = makeSplash(); f.group.visible = false; scene.add(f.group); return f; });
  const birds = makeBirds(9, grad); birds.group.visible = false; scene.add(birds.group);
  const GP = makeProps(toon); for (const p of Object.values(GP)) { p.visible = false; scene.add(p); }
  const kiteLine = makeCurve(16, 0xf4f4f4); kiteLine.obj.visible = false; kiteLine.obj.position.z = 45; scene.add(kiteLine.obj); const kite = makeKite(); kite.group.visible = false; scene.add(kite.group);
  const charkhi = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 12), toon('#d63a4a')); charkhi.rotation.x = Math.PI / 2; charkhi.visible = false; scene.add(charkhi);
  const puffs = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.01, 10), new THREE.MeshBasicMaterial({ color: 0x9a9aa0, transparent: true, opacity: 0.5, depthWrite: false })); m.material.userData.outlineParameters = { visible: false }; m.visible = false; scene.add(m); return m; });
  // v1.60 dust puffs behind the rear wheel and speed lines behind a moving vehicle
  const vfx = Array.from({ length: 10 }, (_, i) => { const line = i >= 6; const m = new THREE.Mesh(line ? new THREE.PlaneGeometry(1, 0.06) : new THREE.CircleGeometry(0.5, 12), new THREE.MeshBasicMaterial({ color: line ? 0xffffff : 0xcbb79a, transparent: true, opacity: 0.6, depthWrite: false })); m.userData.outlineParameters = { visible: false }; m.material.userData.outlineParameters = { visible: false }; m.visible = false; scene.add(m); return m; });
  // v1.62 inside-the-car shot: a back plane (car inside, rear window with the road going away) and a front plane (windscreen frame, dashboard, wheel)
  const inCv = [0, 1].map(() => { const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720; const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(AR, 1), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false })); m.userData.outlineParameters = { visible: false }; m.material.userData.outlineParameters = { visible: false }; m.visible = false; scene.add(m); return { cv, tx, m }; });
  const shadeC = (hex, f) => { const c = new THREE.Color(hex); c.multiplyScalar(f); return '#' + c.getHexString(); };
  function drawInside(I, t, col, vt = 'car') { const [B, F] = inCv; const W = 1280, H = 720; const mv = I.moving ? 1 : 0; const rick = vt === 'auto' || vt === 'erickshaw', big = vt === 'bus' || vt === 'truck'; /* v1.65 each kind of vehicle has its own inside */
    { const g = B.cv.getContext('2d'); g.clearRect(0, 0, W, H); g.fillStyle = '#3b3f46'; g.fillRect(0, 0, W, H); // car inside, back
      const rx0 = W * 0.3, rx1 = W * 0.7, ry0 = H * 0.12, ry1 = H * 0.5; g.save(); g.beginPath(); g.roundRect(rx0, ry0, rx1 - rx0, ry1 - ry0, 30); g.clip();
      g.fillStyle = '#9fd8f5'; g.fillRect(rx0, ry0, rx1 - rx0, ry1 - ry0); const hz = ry0 + (ry1 - ry0) * 0.55, vx = W / 2; g.fillStyle = '#8bc34a'; g.fillRect(rx0, hz, rx1 - rx0, ry1 - hz);
      g.fillStyle = '#7a7a7a'; g.beginPath(); g.moveTo(vx - 8, hz); g.lineTo(vx + 8, hz); g.lineTo(rx1 - 40, ry1); g.lineTo(rx0 + 40, ry1); g.fill();
      for (let i = 0; i < 6; i++) { const q = ((i / 6) + t * 0.45 * mv) % 1; const y = hz + (ry1 - hz) * (1 - q) ** 2; g.fillStyle = '#f5f5f5'; const w = 3 + 10 * (1 - q) ** 2; g.fillRect(vx - w / 2, y, w, 4 + 18 * (1 - q) ** 2); } // lane marks going away
      for (let i = 0; i < 8; i++) { const q = ((i / 8) + t * 0.45 * mv) % 1, n = (1 - q) ** 2; const side = i % 2 ? 1 : -1; const x = vx + side * (14 + n * (rx1 - rx0) * 0.75), y = hz + (ry1 - hz) * n, r = 6 + n * 60; g.fillStyle = '#6d4c2f'; g.fillRect(x - r * 0.12, y - r * 1.1, r * 0.24, r * 1.1); g.fillStyle = i % 3 ? '#2e9e4f' : '#43b860'; g.beginPath(); g.arc(x, y - r * 1.25, r * 0.6, 0, Math.PI * 2); g.fill(); } // trees going away
      g.restore(); g.lineWidth = 10; g.strokeStyle = '#2a2d33'; g.beginPath(); g.roundRect(rx0, ry0, rx1 - rx0, ry1 - ry0, 30); g.stroke();
      g.fillStyle = '#d5d7dc'; g.fillRect(0, 0, W, H * 0.07); g.fillStyle = '#1c2a36'; g.beginPath(); g.roundRect(W * 0.33, 4, W * 0.34, H * 0.05, 10); g.fill(); g.fillStyle = 'rgba(160,215,245,0.5)'; g.fillRect(W * 0.35, 8, W * 0.3, H * 0.02); // v1.63 light headliner + panoramic glass roof
      for (const sx of [0.435, 0.565]) { g.fillStyle = '#2b2d33'; g.beginPath(); g.roundRect(W * sx - 85, H * 0.3, 170, H * 0.75, [60, 60, 18, 18]); g.fill(); g.fillStyle = '#3d4047'; g.beginPath(); g.roundRect(W * sx - 34, H * 0.34, 68, H * 0.7, 26); g.fill();
        g.strokeStyle = '#e0533d'; g.lineWidth = 3; g.setLineDash([7, 6]); g.beginPath(); g.moveTo(W * sx - 40, H * 0.38); g.lineTo(W * sx - 40, H); g.moveTo(W * sx + 40, H * 0.38); g.lineTo(W * sx + 40, H); g.stroke(); g.setLineDash([]); } // sporty seats with the headrest built in, coloured stitching
      if (vt === 'bus') { g.fillStyle = '#3b3f46'; g.fillRect(0, H * 0.07, W, H * 0.25); g.fillStyle = '#4a4e56'; g.beginPath(); g.moveTo(W * 0.47, H * 0.3); g.lineTo(W * 0.53, H * 0.3); g.lineTo(W * 0.62, H); g.lineTo(W * 0.38, H); g.fill(); /* aisle */ for (let r = 1; r <= 4; r++) { const f = 0.45 + r * 0.16, yy = H * (0.26 + r * 0.06); for (const sd of [-1, 1]) { const cx = W / 2 + sd * (70 + 150 * f); g.fillStyle = '#1f4f9c'; g.beginPath(); g.roundRect(cx - 120 * f, yy, 240 * f, H * 0.14 * f, 16 * f); g.fill(); g.fillStyle = r % 2 ? '#2f6fd1' : '#2a66c4'; g.beginPath(); g.roundRect(cx - 112 * f, yy + 6 * f, 224 * f, H * 0.11 * f, 12 * f); g.fill(); g.fillStyle = '#c9ced6'; g.fillRect(cx - sd * 120 * f - 4, yy - 6 * f, 8 * f, 14 * f); } } // rows of bus seats behind
        g.strokeStyle = '#c9ced6'; g.lineWidth = 6; g.beginPath(); g.moveTo(W * 0.08, H * 0.1); g.lineTo(W * 0.92, H * 0.1); g.stroke(); for (const x of [0.2, 0.32, 0.68, 0.8]) { g.beginPath(); g.moveTo(W * x, H * 0.1); g.lineTo(W * x, H * 0.16); g.stroke(); g.beginPath(); g.arc(W * x, H * 0.18, 12, 0, Math.PI * 2); g.stroke(); } } // grab rail + hanging handles
      if (vt === 'truck') { g.fillStyle = '#eceae4'; g.beginPath(); g.roundRect(rx0, ry0, rx1 - rx0, ry1 - ry0, 30); g.fill(); g.strokeStyle = '#c9c6bd'; g.lineWidth = 6; for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(rx0 + ((rx1 - rx0) * k) / 6, ry0 + 8); g.lineTo(rx0 + ((rx1 - rx0) * k) / 6, ry1 - 8); g.stroke(); } g.lineWidth = 10; g.strokeStyle = '#2a2d33'; g.beginPath(); g.roundRect(rx0, ry0, rx1 - rx0, ry1 - ry0, 30); g.stroke(); } // the cargo box fills the rear window
      if (rick) { g.fillStyle = vt === 'auto' ? '#1d1d1f' : '#22252b'; g.fillRect(0, 0, W, H * 0.1); g.strokeStyle = '#f2c418'; g.lineWidth = 4; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(0, H * 0.095); g.lineTo(W, H * 0.095); g.stroke(); g.setLineDash([]); } // canopy roof with stitching
      if (vt === 'sports') { g.fillStyle = '#1b1c20'; g.fillRect(0, 0, W, H * 0.11); } // low black roof lining
      B.tx.needsUpdate = true; }
    { const g = F.cv.getContext('2d'); g.clearRect(0, 0, W, H); const c0 = col || '#c0392b', c1 = shadeC(c0, 0.75); // windscreen frame in the car colour
      for (const sd of [-1, 1]) { const X_ = (f) => (sd < 0 ? W * f : W * (1 - f)); // v1.63 side windows with the world rushing past, dark door trim around them
        g.save(); g.beginPath(); g.moveTo(X_(0), H * 0.1); g.lineTo(X_(0.19), H * 0.1); g.lineTo(X_(0.245), H * 0.55); g.lineTo(X_(0), H * 0.55); g.closePath(); g.clip(); g.fillStyle = '#a9dcf5'; g.fillRect(0, 0, W, H); g.fillStyle = '#7cbf4a'; g.fillRect(0, H * 0.36, W, H); g.fillStyle = 'rgba(255,255,255,0.5)';
        for (let k = 0; k < 7; k++) { const q = ((k / 7) + t * 0.9 * mv * sd) % 1; const xx = sd < 0 ? W * 0.25 * ((q + 1) % 1) : W - W * 0.25 * ((q + 1) % 1); g.fillRect(xx - 30, H * (0.4 + 0.02 * (k % 3)), 60 + 40 * mv, 3); }
        g.fillStyle = '#2f9e4f'; for (let k = 0; k < 3; k++) { const q = ((k / 3) + t * 0.6 * mv * sd + 3) % 1; const xx = sd < 0 ? W * 0.25 * q : W - W * 0.25 * q; g.beginPath(); g.arc(xx, H * 0.3, 34, 0, Math.PI * 2); g.fill(); } g.restore();
        g.fillStyle = '#2a2d33'; g.beginPath(); g.moveTo(X_(0), H * 0.55); g.lineTo(X_(0.245), H * 0.55); g.lineTo(X_(0.26), H * 0.62); g.lineTo(X_(0), H * 0.62); g.fill(); g.fillRect(sd < 0 ? 0 : W * 0.81, 0, W * 0.19, H * 0.1); }
      g.fillStyle = rick ? '#22252b' : '#2a2d33'; g.fillRect(0, 0, W, H * (vt === 'sports' ? 0.12 : 0.07)); if (!rick) { g.fillStyle = c0; g.fillRect(0, 0, W, 6); }
      g.fillStyle = '#1f2227'; g.fillRect(0, H * 0.06, W, 10); g.fillStyle = 'rgba(255,255,255,0.10)'; g.beginPath(); g.moveTo(W * 0.3, H * 0.08); g.lineTo(W * 0.38, H * 0.08); g.lineTo(W * 0.3, H * 0.4); g.lineTo(W * 0.27, H * 0.4); g.fill(); // glass shine
      g.fillStyle = '#1f2227'; g.beginPath(); g.moveTo(W * 0.2, 0); g.lineTo(W * 0.235, 0); g.lineTo(W * 0.285, H * 0.62); g.lineTo(W * 0.26, H * 0.62); g.fill(); g.beginPath(); g.moveTo(W * 0.8, 0); g.lineTo(W * 0.765, 0); g.lineTo(W * 0.715, H * 0.62); g.lineTo(W * 0.74, H * 0.62); g.fill(); // black A-pillar trim
      g.fillStyle = '#1b1d21'; g.fillRect(W * 0.495, H * 0.07, W * 0.01, 10); g.beginPath(); g.roundRect(W * 0.45, H * 0.085, W * 0.1, 26, 13); g.fill(); g.fillStyle = 'rgba(190,225,255,0.35)'; g.beginPath(); g.roundRect(W * 0.455, H * 0.09, W * 0.09, 16, 8); g.fill(); // frameless mirror
      g.fillStyle = '#26292f'; g.beginPath(); g.moveTo(0, H * 0.6); g.quadraticCurveTo(W / 2, H * 0.53, W, H * 0.6); g.lineTo(W, H); g.lineTo(0, H); g.fill(); // dashboard
      g.fillStyle = '#3a3e46'; g.beginPath(); g.moveTo(0, H * 0.69); g.quadraticCurveTo(W / 2, H * 0.63, W, H * 0.69); g.lineTo(W, H * 0.72); g.quadraticCurveTo(W / 2, H * 0.66, 0, H * 0.72); g.fill(); // soft-touch trim band
      g.strokeStyle = 'rgba(90,200,255,0.9)'; g.lineWidth = 4; g.beginPath(); g.moveTo(W * 0.02, H * 0.725); g.quadraticCurveTo(W / 2, H * 0.665, W * 0.98, H * 0.725); g.stroke(); // ambient light line
      g.fillStyle = '#15171b'; for (const x of [0.53, 0.86]) { g.beginPath(); g.roundRect(W * x - 55, H * 0.645, 110, 14, 7); g.fill(); } // slim vents
      if (big) { g.fillStyle = '#1f2227'; g.fillRect(0, H * 0.86, W, H * 0.14); } else if (rick) { g.fillStyle = c0; g.fillRect(0, H * 0.8, W, H * 0.2); g.fillStyle = c1; g.fillRect(0, H * 0.8, W, 8); } else { g.fillStyle = c0; g.fillRect(0, H * 0.84, W, H * 0.16); g.fillStyle = c1; g.fillRect(0, H * 0.84, W, 8); } g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(W * 0.1, H * 0.87, W * 0.8, 6); // bonnet edge with a shine
      const sw = vt === 'ev' ? 210 : 130, sh = vt === 'ev' ? 120 : 80, sx_ = W * (vt === 'ev' ? 0.62 : 0.59) - sw / 2, sy_ = H * (vt === 'ev' ? 0.6 : 0.64); if (!rick) { g.fillStyle = '#0d0f13'; g.beginPath(); g.roundRect(sx_ - 6, sy_ - 6, sw + 12, sh + 12, 16); g.fill(); g.fillStyle = '#16314a'; g.beginPath(); g.roundRect(sx_, sy_, sw, sh, 12); g.fill(); // floating touchscreen with a map
      g.save(); g.beginPath(); g.roundRect(sx_, sy_, sw, sh, 12); g.clip(); g.strokeStyle = '#2c5578'; g.lineWidth = 3; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(sx_ - 20 + k * 50, sy_); g.lineTo(sx_ + 30 + k * 40, sy_ + sh); g.stroke(); } g.strokeStyle = '#4fc3ff'; g.lineWidth = 6; g.beginPath(); g.moveTo(sx_ + 40, sy_ + sh); g.quadraticCurveTo(sx_ + 70, sy_ + 50, sx_ + 150, sy_ + 30 - ((t * 20 * mv) % 30)); g.stroke(); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(sx_ + 40, sy_ + sh - 30); g.lineTo(sx_ + 52, sy_ + sh - 8); g.lineTo(sx_ + 28, sy_ + sh - 8); g.fill(); g.restore();
      }
      const wx = W * 0.435, wy = H * 0.66, wr = big ? 135 : 118, tl_ = mv ? Math.sin(t * 1.7) * 0.06 + Math.sin(t * 4.3) * 0.025 : 0;
      if (!rick) { const cx_ = wx - 100, cy_ = H * 0.555; g.fillStyle = '#0d0f13'; g.beginPath(); g.roundRect(cx_, cy_, 200, 70, 14); g.fill(); g.fillStyle = '#7fe0ff'; g.font = '700 34px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(mv ? 58 + Math.round(Math.sin(t * 0.7) * 4) : 0), wx, cy_ + 30); g.font = '600 13px Arial, sans-serif'; g.fillStyle = '#9aa7b4'; g.fillText('km/h', wx, cy_ + 56);
        g.strokeStyle = '#2c3a48'; g.lineWidth = 6; g.beginPath(); g.arc(wx - 66, cy_ + 38, 20, Math.PI * 0.8, Math.PI * 2.2); g.stroke(); g.strokeStyle = '#59e38b'; g.beginPath(); g.arc(wx - 66, cy_ + 38, 20, Math.PI * 0.8, Math.PI * (0.8 + 1.1)); g.stroke(); g.strokeStyle = '#2c3a48'; g.beginPath(); g.arc(wx + 66, cy_ + 38, 20, Math.PI * 0.8, Math.PI * 2.2); g.stroke(); g.strokeStyle = '#4fc3ff'; g.beginPath(); g.arc(wx + 66, cy_ + 38, 20, Math.PI * 0.8, Math.PI * (0.8 + (mv ? 0.9 : 0.2))); g.stroke(); } // digital driver display
      if (rick) { const hy = H * 0.585; g.save(); g.translate(wx, hy); g.rotate(tl_ * 0.6); g.lineCap = 'round'; g.strokeStyle = '#1b1d21'; g.lineWidth = 22; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, H * 0.3); g.stroke(); // handlebar stem
        g.strokeStyle = '#9aa1ad'; g.lineWidth = 14; g.beginPath(); g.moveTo(-140, 8); g.quadraticCurveTo(0, -26, 140, 8); g.stroke(); g.strokeStyle = '#15171a'; g.lineWidth = 26; for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(sd * 100, 2); g.lineTo(sd * 145, 10); g.stroke(); } // bar + rubber grips
        g.fillStyle = '#0d0f13'; g.beginPath(); g.arc(0, -8, 40, 0, Math.PI * 2); g.fill(); g.fillStyle = vt === 'erickshaw' ? '#59e38b' : '#ffd27a'; g.font = '700 24px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(mv ? 24 + Math.round(Math.sin(t * 0.7) * 2) : 0), 0, -10); // round meter
        if (vt === 'erickshaw') { g.fillStyle = '#59e38b'; for (let k = 0; k < 4; k++) g.fillRect(-22 + k * 12, 16, 9, 6); } g.restore(); } // battery bars
      else { g.save(); g.translate(wx, wy); if (big) g.scale(1, 0.62); g.rotate(tl_); g.lineCap = 'round'; g.lineWidth = 24; g.strokeStyle = '#15171a'; g.beginPath(); g.arc(0, 0, wr, Math.PI / 2 + 0.55, Math.PI / 2 - 0.55 + Math.PI * 2); g.closePath(); g.stroke(); // flat-bottom wheel
      g.lineWidth = 4; g.strokeStyle = '#3b3f47'; g.beginPath(); g.arc(0, 0, wr - 8, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); g.lineWidth = 18; g.strokeStyle = '#1d1f23'; g.beginPath(); g.moveTo(-wr + 6, 10); g.lineTo(-30, 14); g.moveTo(wr - 6, 10); g.lineTo(30, 14); g.moveTo(0, 30); g.lineTo(0, wr * 0.86); g.stroke();
      g.fillStyle = '#1d1f23'; g.beginPath(); g.roundRect(-40, -16, 80, 52, 18); g.fill(); g.strokeStyle = '#b8bec8'; g.lineWidth = 3; g.beginPath(); g.arc(0, 10, 11, 0, Math.PI * 2); g.stroke(); g.fillStyle = '#9aa1ad'; g.fillRect(-wr + 18, 4, 18, 6); g.fillRect(wr - 36, 4, 18, 6); g.restore(); } // hub + buttons
      F.tx.needsUpdate = true; } }
  const fworks = makeFireworks(5); fworks.group.visible = false; fworks.group.position.z = 6; scene.add(fworks.group);
  const diyas = makeDiyas(16); diyas.group.visible = false; scene.add(diyas.group); const lights = makeLights(44); lights.group.visible = false; lights.group.position.z = 46; scene.add(lights.group);
  const powder = makePowder(30); powder.group.visible = false; powder.group.position.z = 45; scene.add(powder.group);
  const sparks = [0, 1, 2].map(() => { const sp = makeSpark(18); sp.group.visible = false; sp.group.position.z = 46; scene.add(sp.group); return sp; }); const anaar = makeSpark(40, 0xffd27a); anaar.group.visible = false; scene.add(anaar.group);
  const FP = makeFestProps(toon); for (const p of Object.values(FP)) { p.visible = false; scene.add(p); } const spray = makeLine(0xff3d8b); spray.obj.visible = false; scene.add(spray.obj);
  const sticks = {}; const stickFor = (id) => { if (!sticks[id]) { const g = new THREE.Group(); const M = (c) => new THREE.MeshBasicMaterial({ color: c });
      const ink = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 1).translate(0, -0.5, 0), M(0x1c1c22)); ink.position.z = -0.002; const wood = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 1).translate(0, -0.5, 0), M(0x8a5a2b)); const tip = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05).translate(0, 0.025, 0), M(0x1c1c22)); tip.position.z = 0.001;
      const crookI = new THREE.Mesh(new THREE.RingGeometry(0.045, 0.095, 20, 1, 0, Math.PI), M(0x1c1c22)); crookI.position.z = -0.002; const crook = new THREE.Mesh(new THREE.RingGeometry(0.055, 0.085, 20, 1, 0, Math.PI), M(0x8a5a2b));
      const shaft = new THREE.Group(); shaft.add(ink, wood); const top = new THREE.Group(); top.add(crookI, crook); g.add(shaft, top, tip); g.userData = { shaft, top, tip }; scene.add(g); sticks[id] = g; } return sticks[id]; }; /* v1.54.55 dadi / dada walking stick */
  const umbrellas = {}; const umbrellaFor = (id) => { if (!umbrellas[id]) { const u = makeProps(toon).umbrella; scene.add(u); umbrellas[id] = u; } return umbrellas[id]; };
  // props held in the hand
  const P = {};
  P.cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.09, 12), toon('#ffffff'));
  P.drink = P.sip = P.hold_cup = P.cup;
  P.phone = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.15, 0.015), toon('#15151a'));
  P.scroll_phone = (() => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.012), toon('#15151a')); const scr = noOutline(new THREE.Mesh(new THREE.PlaneGeometry(0.055, 0.105), new THREE.MeshBasicMaterial({ color: 0xbfe0ff, toneMapped: false }))); scr.position.z = 0.007; g.add(b, scr); return g; })();
  P.file = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.02), toon('#d9a441'));
  P.write = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.015), toon('#f1efe6'));
  P.read = P.file;
  P.examine = (() => { const g = new THREE.Group(); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.011, 8, 24), toon('#3a2b1c')); const glass = noOutline(new THREE.Mesh(new THREE.CircleGeometry(0.058, 20), new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.45 }))); const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.11, 8), toon('#3a2b1c')); hd.position.y = -0.11; g.add(ring, glass, hd); return g; })();
  P.test_tube = (() => { const g = new THREE.Group(); const t = noOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.15, 10), new THREE.MeshBasicMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.6 }))); const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.07, 10), new THREE.MeshBasicMaterial({ color: 0x3fd47a })); liq.position.y = -0.035; g.add(t, liq); return g; })();
  P.gavel = (() => { const g = new THREE.Group(); const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.13, 12), toon('#6b3d1f')); hd.rotation.z = Math.PI / 2; hd.position.y = 0.09; const st = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.2, 8), toon('#6b3d1f')); g.add(hd, st); return g; })();
  P.torch = (() => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.16, 10), toon('#2a2a30')); b.rotation.z = Math.PI / 2; const beam = noOutline(new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.6, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff6c8, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }))); beam.rotation.z = Math.PI / 2; beam.position.x = 0.88; g.add(b, beam); return g; })();
  const grp = (...ms) => { const g = new THREE.Group(); ms.forEach((m) => g.add(m)); return g; };
  const mesh = (geo, c, x = 0, y = 0, z = 0, rz = 0, rx = 0) => { const m = new THREE.Mesh(geo, typeof c === 'string' ? toon(c) : c); m.position.set(x, y, z); m.rotation.z = rz; m.rotation.x = rx; return m; };
  P.cook = grp(mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.05, 20), '#2b2b30', 0.16, -0.02, 0), mesh(new THREE.BoxGeometry(0.2, 0.025, 0.03), '#3a2b1c', 0.0, 0, 0));
  P.chop = grp(mesh(new THREE.BoxGeometry(0.26, 0.06, 0.012), '#e3e7ee', 0.17, 0, 0), mesh(new THREE.BoxGeometry(0.11, 0.045, 0.03), '#3a2b1c', 0, 0, 0));
  P.eat = grp(mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.02, 20), '#f4f4f2', 0, 0, 0, 0, Math.PI / 2 - 0.4), mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.025, 14), '#e0a95a', 0, 0.015, 0.01, 0, Math.PI / 2 - 0.4)); P.eat.userData.hand = 'Left';
  P.serve = grp(mesh(new THREE.BoxGeometry(0.34, 0.02, 0.22), '#b98a4c', 0, 0, 0), mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.08, 12), '#ffffff', -0.07, 0.05, 0), mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.08, 12), '#ffffff', 0.07, 0.05, 0));
  P.sweep = grp(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 8), '#c9a15a', 0, -0.3, 0), mesh(new THREE.ConeGeometry(0.1, 0.32, 10), '#d8c27a', 0, -0.85, 0)); P.sweep.userData.rot = 0.35;
  P.aarti = grp(mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.015, 24), '#d4a017', 0, 0, 0), mesh(new THREE.ConeGeometry(0.02, 0.06, 8), new THREE.MeshBasicMaterial({ color: 0xffa31a, toneMapped: false }), 0, 0.045, 0), mesh(new THREE.SphereGeometry(0.02, 8, 8), '#e0402a', 0.07, 0.02, 0));
  P.type = grp(mesh(new THREE.BoxGeometry(0.34, 0.02, 0.24), '#3a3d45', 0, 0, 0), mesh(new THREE.BoxGeometry(0.34, 0.22, 0.015), '#3a3d45', 0, 0.11, -0.12, 0, -0.25), mesh(new THREE.PlaneGeometry(0.3, 0.18), new THREE.MeshBasicMaterial({ color: 0x9fd0ff, toneMapped: false }), 0, 0.11, -0.11, 0, -0.25)); P.type.userData.mid = true;
  P.give = grp(mesh(new THREE.BoxGeometry(0.14, 0.12, 0.12), '#d63a4a', 0, 0, 0), mesh(new THREE.BoxGeometry(0.15, 0.025, 0.125), '#ffd166', 0, 0, 0));
  P.money = mesh(new THREE.BoxGeometry(0.16, 0.08, 0.02), '#5aa55a');
  P.receive = P.give; P.laddu = FPK.laddu();
  for (const p of Object.values(P)) { p.visible = false; scene.add(p); }
  const cuffs = {}; const cuffMesh = () => { const g = new THREE.Group(); const m = toon('#c9ccd4'); for (const dx of [-0.05, 0.05]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.009, 8, 20), m); r.position.x = dx; g.add(r); } const c = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.008, 0.008), m); g.add(c); g.visible = false; scene.add(g); return g; };
  // speed lines for chases
  const speed = []; { const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthTest: false }); m.userData.outlineParameters = { visible: false }; for (let i = 0; i < 16; i++) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.25 + (i % 4) * 0.08, 0.003), m); l.visible = false; l.position.z = 45; scene.add(l); speed.push(l); } }

  // ---------- director: the full state of a scene at time t ----------
  const sceneAt = (t) => { let s = tl.scenes[0]; for (const sc of tl.scenes) if (t >= sc.start - 0.001) s = sc; return s; };
  const lineAt = (t) => tl.lines.find((l) => t >= l.start && t < l.end) || null;
  function spots(ids, squeeze, busy = []) { // stand spots: x in 0..1, row 0 (front) .. 1 (back); avoids places taken near the front
    const n = ids.length; const out = {}; const lo = squeeze ? 0.14 : 0.2, hi = squeeze ? 0.58 : 0.8;
    let xs = []; for (let x = 0.1; x <= 0.9001; x += 0.01) if (!busy.some(([a, b]) => x > a - 0.05 && x < b + 0.05) && (!squeeze || x < 0.6)) xs.push(+x.toFixed(2));
    const plain = !busy.length || xs.length < 8;
    ids.forEach((id, i) => { const two = n > 4; const row = two ? (i % 2) * 0.55 : 0; const k = two ? Math.floor(i / 2) : i, m = two ? Math.ceil(n / 2) : n;
      let x; if (plain) x = m === 1 ? (lo + hi) / 2 : lo + ((hi - lo) * k) / (m - 1); else { const a = Math.max(0, Math.round(xs.length * 0.12)), b = Math.min(xs.length - 1, Math.round(xs.length * 0.88)); x = xs[m === 1 ? Math.round((a + b) / 2) : Math.round(a + ((b - a) * k) / (m - 1))]; }
      out[id] = { x: x + (two && i % 2 ? 0.06 : 0), row }; });
    return out;
  }
  const C_OK = (w) => !!actors[w.char];
  // editor actions (palette): gestures / sit / stand / lie … placed on the Actions track, relative to the scene start
  const PAIR_ACTS = new Set(['hug', 'handshake', 'shoulder_hand', 'pranam_feet', 'slap', 'push', 'fight', 'high_five']); /* v1.54.20 editor actions with “With” = a second person: they walk up to each other */
  const MOVE_ACTS = new Set(['sit', 'stand', 'lie', 'sleep', 'faint', 'exit', 'enter', 'run_exit', 'slip', 'get_in', 'get_out', 'drive_away', 'drive_in', 'drive_along', 'car_inside']); /* v1.60 vehicle moves from the editor */
  const evCache = new Map();
  function evOf(sc) { const acts = (tl.edits?.acts || []).filter((a) => a.scene === sc.index && sc.cast.includes(a.char)); const hid = (tl.edits?.hideEvents || []).filter((k) => k.startsWith(sc.index + '|')); const base = storyEvents(tl, sc); /* v1.54.44 hidden / moved story actions, together-entries */ if (!acts.length) return MV.expand(sc, base, sc.end); const key = JSON.stringify(hid) + JSON.stringify(tl.edits?.evMoves || {}) + JSON.stringify(tl.edits?.soloEnter || {}) + (tl.edits?.groupWalk === false) + sc.index + JSON.stringify(acts); if (evCache.get(sc.index)?.key === key) return evCache.get(sc.index).ev;
    const ev = [...base, ...acts.map((a) => ({ kind: MOVE_ACTS.has(a.name) ? a.name : a.target && PAIR_ACTS.has(a.name) && sc.cast.includes(a.target) ? a.name : 'gesture', name: a.name, char: a.char, t0: spanOf(tl, sc, a)[0], t1: Math.max(spanOf(tl, sc, a)[0] + 0.4, spanOf(tl, sc, a)[1]), target: a.target || null, speed: a.speed, react: a.react, ...(a.vehicle ? { vehicle: a.vehicle } : {}) }))].sort((x, y) => x.t0 - y.t0);
    const ev2 = MV.expand(sc, ev, sc.end); evCache.set(sc.index, { key, ev: ev2 }); return ev2; }
  const plan = new Map(); // per scene: things that do not depend on t
  function planOf(sc) {
    if (plan.has(sc)) return plan.get(sc);
    const b = B(sc); const ms = marks(b); const ev = [...evOf(sc), ...(tl.edits?.walks || []).filter((w) => w.scene === sc.index && C_OK(w) && sc.cast.includes(w.char)).map((w, _i, WL) => ({ kind: 'walk_to', char: w.char, toX: w.toX, toRow: w.toRow, run: w.run, face: w.face, style: w.style, ease: w.ease || natEase(w, WL), t0: spanOf(tl, sc, w)[0], t1: w.line ? spanOf(tl, sc, w)[0] + Math.max(0.4, w.dur || 2) : sc.start + w.at + Math.max(0.4, w.dur || 2) }))].sort((x, y) => x.t0 - y.t0); /* editor walks are relative to the scene start */
    const vkeys = [...new Set(ev.map((e) => e.vehicle).concat(ev.map((e) => e.chaser)).filter(Boolean))].filter((k) => vehicles[k]);
    const chase = ev.some((e) => e.kind === 'car_chase' || e.kind === 'foot_chase');
    const involved = new Set(ev.filter((e) => e.kind === 'car_chase' || e.kind === 'foot_chase').flatMap((e) => [e.char, ...(e.chasers || [])]));
    const akeys = [...new Set(ev.filter((e) => e.kind === 'animal').map((e) => e.animal))].filter((k) => animals[k] || k === 'birds');
    const inside = {}; // characters who start the scene inside a vehicle
    for (const e of ev) if (e.kind === 'baraat' && e.char && e.vehicle && !(e.char in inside)) inside[e.char] = { key: e.vehicle, seat: 0 };
    for (const e of ev) { if (e.kind === 'drive_in' || e.kind === 'car_chase') { [e.char, ...(e.with || [])].forEach((id, i) => { if (id && !(id in inside)) inside[id] = { key: e.vehicle, seat: i }; }); if (e.kind === 'car_chase' && e.chaser) (e.chasers || []).forEach((id, i) => { if (!(id in inside)) inside[id] = { key: e.chaser, seat: i }; }); } }
    // markers taken by role at the start (only for people standing in the scene at the start)
    const anchor = {}; const used = new Set();
    for (const [type, re] of ROLE) for (const m of ms.filter((x) => x.type === type)) {
      if (used.has(m.i)) continue; const id = sc.initial.find((c) => !anchor[c] && !(c in inside) && !(sc.standing || []).includes(c) && re.test(roleOf[c] || '')); if (id) { anchor[id] = m; used.add(m.i); }
    }
    const parked = vkeys.some((k) => { const f = ev.find((e) => e.vehicle === k || e.chaser === k); return f && f.kind !== 'drive_in' && f.kind !== 'car_chase'; });
    const free = sc.cast.filter((c) => !anchor[c]); const busy = [...new Set([...Object.values(anchor), ...ms.filter((m) => ['counter', 'desk', 'judge', 'witness', 'bed', 'cell'].includes(m.type))])].map((m) => { const w = m.w || 0.12; return [m.x - w / 2, m.x + w / 2]; }); /* nobody stands inside a counter / desk / bench painting */ const sp = spots(free, parked, busy);
    // when a chase ends, the next movement of the scene
    for (const e of ev) if (['car_chase', 'foot_chase', 'baraat', 'game', 'swim', 'birthday', 'garba', 'beat'].includes(e.kind)) { const nx = ev.find((x) => x.t0 >= e.t1 - 0.01 && x !== e && !['gesture', 'animal', 'crowd', 'fire', 'fire_out', 'holi', 'diwali', 'cracker', 'fly_by', 'eid', 'christmas', 'moving_view'].includes(x.kind)); e._until = Math.max(e.t1, nx ? nx.t0 : sc.end - 0.4); }
    const p = { b, ms, ev, vkeys, akeys, chase, involved, inside, anchor, sp, parked }; plan.set(sc, p); return p;
  }
  const PARK = { x: 0.8, row: 1 }; const VSCALE = 0.85;
  /* v1.56.11 the 9:16 window per scene: follow who talks (the export's own path), stay in the middle, or keep everyone in */
  /* v1.56.14 with Auto camera off the 9:16 window stays in the middle unless a scene says otherwise */ const vcamMode = (sc) => tl.edits?.vcam?.[sc.index] || (tl.edits?.autoCam === false ? 'center' : undefined);
  let vcamLast = null; function vcamX(sc, S, t) { if (tallOn(sc) || S?.inside) return 0.5; /* v1.62 the inside-car shot keeps both seats in the 9:16 window */ const m = vcamMode(sc); if (m === 'center') return 0.5; if (m !== 'both') return null;
    const xs = Object.values(S.C).filter((c) => c.visible && !c.inV && c.x > -0.05 && c.x < 1.05).map((c) => c.x); if (!xs.length) return 0.5; const cx = (Math.min(...xs) + Math.max(...xs)) / 2; let f = Math.max(0, Math.min(1, (cx - 0.158) / 0.684));
    if (vcamLast && vcamLast.sc === sc.index && t > vcamLast.t && t - vcamLast.t < 0.2) f = vcamLast.f + (f - vcamLast.f) * 0.15; vcamLast = { sc: sc.index, t, f }; return f; }
  const AR_ = AR; function stateAt(sc, t) { const TQ = tallOn(sc); const AR = TQ ? AR_ * KT : AR_; /* v1.56.10 a tall 9:16 picture: people are placed as if the picture were the whole world, then put inside the middle window */
    const p = planOf(sc); const b = p.b;
    const C = {}, V = {}; let scroll = 0, inside = null, chasing = null, shake = 0, crowd = { mood: null, count: 0 }, baraat = null; const A = {}; const FX = { fires: [], booms: [], game: null, splash: [] }; const links = {};
    for (const k of p.akeys) { const f = p.ev.find((e) => e.kind === 'animal' && e.animal === k); const type = animals[k]?.type || k; const home = type === 'dog' || type === 'cat' || type === 'monkey' ? { x: 0.08, row: 0.1 } : type === 'goat' ? { x: 0.12, row: 0.5 } : { x: 0.16, row: 0.92 };
      A[k] = { visible: f && f.act !== 'enter', x: home.x, row: home.row, home, face: home.x < 0.5 ? 1 : -1, move: 0, run: 0, head: null, act: null }; }
    p.vkeys.forEach((k, i) => { const f = p.ev.find((e) => e.vehicle === k || e.chaser === k); const visible = f && !['drive_in', 'car_chase', 'baraat', 'fly_by'].includes(f.kind); const ev_ = (tl.edits?.vehicles || []).find((w) => w.key === k); const park = ev_ && Number.isFinite(ev_.x) ? ev_.x : [0.78, 0.3, 0.55][i % 3]; V[k] = { visible, park, alt: 0, fly: null, x: park, row: PARK.row, spin: 0, door: 0, siren: false, bob: 0, used: 0 }; });
    for (const id of sc.cast) { if (!actors[id] || !holders[id]) { if (!warned.has(id)) { warned.add(id); console.warn('no character drawing for', id, '— skipped'); } continue; } /* narrator / hidden / unknown names in a scene's cast */
      const s = p.sp[id] || { x: 0.5, row: 0 }; const an = p.anchor[id];
      C[id] = { visible: sc.initial.includes(id), x: an ? an.x : s.x, row: s.row, home: s, feetY: an ? an.y : null, face: s.x < 0.5 ? 1 : -1, walk: 0, run: 0, sit: an && SIT_TYPES.has(an.type) ? 1 : 0, lie: 0, anchor: an || null, inV: null, inK: 0, cuffed: false, grab: null, struggle: 0 };
      if (an && an.type === 'bed') C[id].lie = 1;
      if (p.inside[id]) { C[id].inV = p.inside[id]; C[id].inK = 1; C[id].visible = false; }
      const pe = POS(sc)?.[id]; if (pe && !p.inside[id]) { const cc = C[id]; // timeline editor: where this person is at the start of the scene
        if (pe.seat != null && pe.seat >= 0) { const m = p.ms[pe.seat]; if (m) { cc.anchor = m; cc.x = m.x; cc.feetY = m.y; cc.sit = SIT_TYPES.has(m.type) ? 1 : 0; cc.lie = m.type === 'bed' ? 1 : 0; } }
        else { if (pe.seat === -1) { cc.anchor = null; cc.feetY = null; cc.sit = 0; cc.lie = 0; } if (pe.seat === -2) { cc.anchor = null; cc.feetY = null; cc.sit = 1; cc.lie = 0; } /* sitting right here (no seat in the picture) */ if (pe.x != null) { cc.x = pe.x; cc.edX = true; } if (pe.row != null) cc.row = pe.row; cc.home = { x: cc.x, row: cc.row }; }
        if (pe.face) cc.face = pe.face; if (pe.hidden) cc.visible = false; }
    }
    const feet = (c) => c.feetY ?? rowY(b, c.row);
    const vFeet = (v) => rowY(b, v.row);
    const vScale = (v) => (heightAt(b, vFeet(v)) / 1.7) * VSCALE;
    const doorX = (k, seat) => { const v = V[k], m = vehicles[k]; const s = vScale(v); return v.x + (doorWorld(m, seat) * s) / AR; };
    const side = (x) => (x < 0.5 ? -0.1 : 1.1);
    const grpStart = {}; /* v1.54.47 where a group stood when it started to leave (this frame) */
    const grpForm = (G, dir, dx, r0) => { /* v1.54.47 the formation of people walking together, from the editor's gap settings (edits.groupGap[scene]) */
      const GG = tl.edits?.groupGap?.[sc.index] || {}; const dr = Number(GG.depth ?? 0.19), sd = Number(GG.side ?? 0);
      if (GG.shape === 'v') { const rk = G.i === 0 ? 0 : Math.ceil(G.i / 2) * (G.i % 2 ? 1 : -1); const mid = Math.min(Math.max(r0, Math.ceil((G.n - 1) / 2) * dr), 0.92 - Math.ceil((G.n - 1) / 2) * dr); return { row: Math.max(0, mid + rk * dr), offA: -dir * Math.abs(rk) * dx * Math.max(0.35, Math.abs(sd) || 0.6) }; } /* leader in front, the others behind on both sides */
      if (G.n >= 3 && GG.side == null && GG.depth == null) { /* v1.56.6 a big group (3+): a loose line across the picture, each one a little deeper and half a body apart, a small zig-zag so nobody hides anybody */
        const d3 = Math.min(0.12, 0.6 / (G.n - 1)), rT = Math.min(r0, Math.max(0, 0.9 - (G.n - 1) * d3)); const zz = (G.i % 2 ? 0.08 : -0.08) * dx;
        return { row: rT + G.i * d3, offA: dir * (((G.n - 1) / 2 - G.i) * dx * 0.8 * Number(GG.spread ?? 1) + zz) }; }
      const rTop = Math.min(r0, Math.max(0, 0.92 - (G.n - 1) * dr)); return { row: rTop + G.i * dr, offA: dir * G.i * dx * sd }; };
    const gapOf = (cc) => (0.5 * heightAt(b, feet(cc))) / AR; // one comfortable step apart
    function applyLinks() { for (const [f, l] of Object.entries(links)) { const L = C[l.to], F = C[f]; if (!L || !F) continue; L.linkLead = { id: f, mode: l.mode }; F.link = { id: l.to, mode: l.mode };
      if (L.inV || F.inV) continue; if (L.walk || L.run) l.dir = L.face; const dir = l.dir || L.face || 1; const g = gapOf(L);
      F.visible = L.visible; F.anchor = null; F.sit = 0; F.lie = 0; F.walk = L.walk; F.run = L.run; F.walkDist = L.walkDist; F.feetY = L.feetY != null ? L.feetY + (l.mode === 'hand' ? -0.012 : 0.012) : null; F.row = L.row + (l.mode === 'hand' ? 0.05 : -0.04);
      if (l.mode === 'hand') { F.x = L.x - dir * g * (tl.bean ? 1.4 : 0.78); F.face = dir; if (L.walk || L.run) F.keepFace = L.keepFace = true; } else { F.x = L.x + dir * g * 0.62; F.face = dir; if (!L.walk && !L.run) L.face = F.x > L.x ? 1 : -1; F.keepFace = L.keepFace = true; } } }
    for (const e of p.ev) {
      if (t < e.t0) break; const until = e._until ?? e.t1; const k = Math.min(1, (t - e.t0) / Math.max(0.01, e.t1 - e.t0)), done = t >= e.t1;
      const c = C[e.char];
      const go = (cc, x0, x1, run, kk = k) => { const fy0 = (cc.frontal ? 0.15 : FACE) * (cc.face || 1); if (kk < 1 && Math.abs(x1 - x0) > 0.005 && t - e.t0 < 0.45) cc._turnIn = { t0: e.t0, from: cc._turnIn?.from ?? fy0 }; else if (kk >= 1 && Math.abs(x1 - x0) > 0.005 && t - e.t1 < 0.45) cc._turnOut = { t1: e.t1, from: (x1 > x0 ? 1 : -1) * 1.4 }; /* v1.54.34 turn smoothly into the walk and out of it */ cc.x = lerp(x0, x1, kk); cc.walkDist = (Math.abs(x1 - x0) * kk * AR) / Math.max(0.05, heightAt(b, feet(cc)) / 1.7); if (kk < 1 && Math.abs(x1 - x0) > 0.005) { cc.face = x1 > x0 ? 1 : -1; cc[run ? 'run' : 'walk'] = 1; } else cc.walk = cc.run = 0; };
      const free = (cc) => { cc.anchor = null; cc.feetY = null; cc.sit = 0; cc.lie = 0; cc.swim = 0; cc.climbed = null; };
      applyLinks();
      if (e.char && links[e.char] && !['hold_hands', 'escort', 'gesture', 'let_go', 'beat', 'handcuff'].includes(e.kind)) { const L0 = links[e.char]; delete links[e.char]; if (C[e.char]) C[e.char].link = null; if (C[L0.to]) C[L0.to].linkLead = null; } // the one being led moves on their own
      if (e.kind === 'gesture') { if (C[e.char] && ['drink', 'sip', 'hold_cup'].includes(e.name)) C[e.char].holding = 'cup'; if (C[e.char] && e.name === 'put_down' && t >= e.t0 + 0.5) C[e.char].holding = C[e.char].sit > 0.5 && C[e.char].anchor?.tableY != null ? 'cup' : null; /* at a table the cup stays on the table */ continue; }
      if (e.kind === 'animal' && e.animal === 'birds') { const a = A.birds; if (a && e.act === 'fly') { a.fly = { t0: e.t0, t1: e.t1 }; } continue; }
      if (e.kind === 'animal') { const a = A[e.animal]; if (!a) continue; const side = (x) => (x < 0.5 ? -0.15 : 1.15); const on = !done;
        if (e.act === 'enter') { a.visible = true; const x0 = side(a.home.x); a.x = lerp(x0, a.home.x, k); a.face = a.home.x > x0 ? 1 : -1; a.move = on ? 1 : 0; }
        else if (e.act === 'exit' || e.act === 'run') { const x0 = a.x, x1 = e.act === 'run' ? (a.face > 0 ? 1.2 : -0.2) : side(x0); a.x = lerp(x0, x1, k); a.face = x1 > x0 ? 1 : -1; a.move = on ? 1 : 0; a.run = e.act === 'run' && on ? 1 : 0; if (done) a.visible = false; }
        else if (e.act === 'leash' && C[e.target]) { a.visible = true; a.leash = e.target; }
        else if (e.act === 'follow' && C[e.target]) { const tc = C[e.target]; a.visible = true; const x0 = a.x, x1 = tc.x + (x0 < tc.x ? -0.09 : 0.09); a.x = lerp(x0, x1, sm(0, 1, k)); a.row = tc.row + 0.05; a.face = x1 > x0 ? 1 : -1; a.move = on ? 1 : 0; }
        else if (on) { a.visible = true; a.act = e.act === 'jump' || e.act === 'chatter' ? 'jump' : ['bark', 'moo', 'neigh', 'bleat', 'meow', 'trumpet', 'roar'].includes(e.act) ? 'bark' : e.act === 'sit' ? 'sit' : null; a.head = e.act === 'graze' ? 'down' : ['moo', 'neigh', 'trumpet', 'bleat'].includes(e.act) ? 'up' : null; }
        else if (e.act === 'sit') a.act = 'sit';
        continue; }
      if (e.kind === 'fly_by') { const v = V[e.vehicle]; if (v) { v.visible = t < e.t1; v.fly = { k }; v.spin = k * 40; v.bob = 1; } continue; }
      if (e.kind === 'eid') { FX.eid = { k: sm(e.t0, e.t0 + 1.5, t) }; continue; }
      if (e.kind === 'christmas') { FX.xmas = { k: sm(e.t0, e.t0 + 1.5, t), caps: e.caps !== false }; continue; }
      if (e.kind === 'moving_view') { FX.moving = { kind: e.vkind || 'train' }; shake = Math.max(shake, 0.25); continue; }
      if (e.kind === 'holi') { FX.holi = { k: sm(e.t0, e.t0 + 3, t), t0: e.t0 }; continue; }
      if (e.kind === 'diwali') { FX.diwali = { k: sm(e.t0, e.t0 + 1.5, t), lights: e.lights !== false, fireworks: e.fireworks !== false, diyas: e.diyas !== false }; continue; }
      if (e.kind === 'cracker') { FX.crackers = [...(FX.crackers || []), { x: { left: 0.25, center: 0.5, right: 0.75 }[e.where] ?? 0.62, type: e.type || 'anaar', dt: t - e.t0, d: e.t1 - e.t0 }]; if (e.type === 'bomb' && t - e.t0 > 1 && t - e.t0 < 1.5) shake = 0.8; continue; }
      if (e.kind === 'fire') { const tc = e.target && C[e.target]; FX.fires.push({ x: tc ? tc.x + 0.13 : e.x ?? 0.72, row: tc ? tc.row + 0.1 : 0.35, k: sm(e.t0, e.t0 + 1.2, t), size: e.size || 1 }); continue; }
      if (e.kind === 'fire_out') { for (const f of FX.fires) f.k *= 1 - sm(e.t0, e.t1, t); continue; }
      if (e.kind === 'explosion') { const tc = e.target && C[e.target]; const x = tc ? tc.x + 0.18 : e.x ?? 0.65; FX.booms.push({ x, row: 0.45, dt: t - e.t0 }); if (t - e.t0 < 1.2) shake = 1.6;
        for (const c2 of Object.values(C)) if (c2.visible && Math.abs(c2.x - x) < 0.35 && t - e.t0 < 2.2) c2._g = { name: 'shock', k: sm(e.t0, e.t0 + 0.2, t) * (1 - sm(e.t0 + 1.8, e.t0 + 2.2, t)) };
        if (!e.small) FX.fires.push({ x, row: 0.5, k: sm(e.t0 + 0.3, e.t0 + 1.5, t) * 0.9, size: 1.3 }); continue; }
      if (e.kind === 'crowd') { const md = e.mood === 'none' ? null : e.mood || 'watch'; const chalkBg = (tl.backgrounds?.[BGI(sc)]?.tags || []).includes('chalk'); /* v1.54.59 chalk crowd: classroom kids, bazaar people, wedding guests; v1.54.60 garba, traffic */
        const fo = folkFromCrowd(e, tl.bean, chalkBg); if (fo) { FX.folk = fo; crowd = { mood: null, count: 0 }; continue; }
        FX.folk = null; crowd = { mood: md, count: Math.min(extras.length, e.count || 8) }; continue; }
      if (e.kind === 'baraat') { const v = V[e.vehicle]; const until = e._until ?? e.t1; const active = t < until; const tt = Math.min(t, until);
        if (v) { v.visible = true; v.row = 0.55; v.x = 0.6 + 0.02 * Math.sin((tt - e.t0) * 0.6); v.spin = (tt - e.t0) * 1.1; v.bob = active ? 1 : 0; }
        (e.with || []).filter((id) => C[id]).forEach((id, i, arr) => { const cc = C[id]; cc.visible = true; cc.inV = null; cc.anchor = null; cc.feetY = null; cc.row = 0; cc.x = arr.length === 1 ? 0.3 : 0.14 + (0.32 * i) / (arr.length - 1); if (active) cc._g = { name: 'dance', k: 1 }; });
        crowd = { mood: active ? 'dance' : 'watch', count: Math.max(crowd.count, Math.min(extras.length, 10)) }; scroll += (tt - e.t0) * 0.05; baraat = { groom: e.char, active }; continue; }
      if (!c && !['drive_away'].includes(e.kind)) continue;
      switch (e.kind) {
        case 'enter': c.visible = true; free(c);
          if (e._grp && e._grp.n > 1) { /* v1.54.44 people who come in together: same start, same pace, side by side, feet in step with the first one */
            const G = e._grp; const M = G.ids.map((id) => C[id]).filter(Boolean); const L = C[G.lead] || c; const cx = M.reduce((a_, o) => a_ + o.home.x, 0) / Math.max(1, M.length); const r0 = L.home.row ?? 0;
            const dir = cx < 0.5 ? 1 : -1; const xs = dir > 0 ? -0.1 : 1.1; const hh = heightAt(b, rowY(b, r0)); const dx = ((tl.bean ? 0.62 : 0.42) * hh) / AR;
            /* v1.54.45 shoulder to shoulder: (almost) the same x, each one a step deeper into the picture — not one behind the other */
            const GG = tl.edits?.groupGap?.[sc.index] || {}; const { row, offA } = grpForm(G, dir, dx, r0); c.row = row;
            let lx = cx; const half = ((G.n - 1) / 2) * dx * Number(tl.edits?.groupGap?.[sc.index]?.spread ?? 1); if (lx - half < 0.08) lx = 0.08 + half; if (lx + half > 0.92) lx = 0.92 - half;
            /* walking: the formation the editor chose (side by side by default) */ const spr = Number(GG.spread ?? 1); const big_ = G.n >= 3 && GG.side == null && GG.depth == null && GG.shape !== 'v'; const offS = big_ ? offA : dir * ((G.n - 1) / 2 - G.i) * dx * spr; /* v1.56.7 a big group stops right where it walks: no shuffling sideways (or backwards) at the end */ /* standing: a little apart so nobody hides anybody */
            const own_ = big_ ? (() => { /* v1.56.7 a big group walks in already in the order they will stand, a comfortable step apart (so nobody is pushed aside when they stop) */
              const ord = M.slice().sort((p_, q_) => p_.home.x - q_.home.x); const rk_ = Math.max(0, ord.indexOf(c)); const sp = Math.min(0.84 / (G.n - 1), (tl.bean ? 0.6 : 0.47) * hh / AR * Number(GG.spread ?? 1));
              const hf = ((G.n - 1) / 2) * sp; const lc = Math.min(0.92 - hf, Math.max(0.08 + hf, lx)); return lc - lx + (rk_ - (G.n - 1) / 2) * sp; })() : null; /* v1.56.7 a big group walks in already in the order they will stand, each one walks straight to their own spot */ go(c, xs, lx, false); c.x += big_ ? own_ : lerp(offA, offS, sm(0.72, 1, k)); c.walkDist = (Math.abs(lx - xs) * k * AR) / Math.max(0.05, hh / 1.7) + (G.n >= 3 ? G.i * 0.29 : 0); c.inGroup = !done ? G.lead : null; if (done) c.home = { x: lx + (big_ ? own_ : offS), row }; c.leaving = !done; break; }
          { const dm = lives[BGI(sc)] && p.ms.find((m) => m.type === 'door'); if (dm) { /* v1.54.57 in through the door of a built room: it opens, they step in, it closes behind them */
            const q1 = 0.26, kd = Math.min(1, k / q1); (FX.doors ||= {})[dm.id] = Math.max(FX.doors[dm.id] || 0, sm(0, 0.3, kd) * (1 - sm(q1 + 0.12, q1 + 0.26, k)));
            if (k < q1) { c.x = dm.x; c.feetY = lerp(dm.y - 0.03, dm.y, sm(0.3, 1, kd)); c.fade = 1 - sm(0.25, 0.75, kd); c.walk = 1; c.face = c.home.x >= dm.x ? 1 : -1; c.walkDist = kd * 0.8; }
            else { const kk = (k - q1) / (1 - q1); go(c, dm.x, c.home.x, false, kk); c.walkDist += 0.8; c.feetY = kk < 1 ? lerp(dm.y, rowY(b, c.row ?? 0), sm(0, 0.6, kk)) : null; }
            c.leaving = !done; break; } }
          go(c, side(c.home.x), c.home.x, false); c.leaving = !done; break;
        case 'exit': case 'run_exit': { if (c.anchor && c.anchor.type === 'door' && e.kind === 'exit') { const m = c.anchor; c.walk = done ? 0 : 1; c.back = true; c.x = m.x; c.feetY = lerp(m.y, m.y - 0.035, k); c.walkDist = k * 1.2; c.fade = sm(0.55, 1, k); if (done) c.visible = false; break; }
          if (e._grp && e._grp.n > 1) { /* v1.54.47 people who leave together: they gather into the same formation as when walking in, then walk out side by side, in step */
            const G = e._grp; const gk = G.ids.join(',') + '@' + e.t0; const S0 = (grpStart[gk] ||= G.ids.map((id) => { const o = C[id]; return o ? { x: o.x, row: o.row ?? 0, fy: o.feetY } : { x: 0.5, row: 0 }; }));
            const GGx = tl.edits?.groupGap?.[sc.index] || {}; if (G.n >= 3 && GGx.side == null && GGx.depth == null && GGx.shape !== 'v') { /* v1.56.7 a big group leaves keeping its line: everyone turns to the way out and walks at the same pace, nobody bunches up or runs */
              const m_ = S0[G.i]; const xs_ = S0.map((o) => o.x); const dir_ = (xs_.reduce((a_, v) => a_ + v, 0) / xs_.length) < 0.5 ? -1 : 1; const D = dir_ > 0 ? 1.14 - Math.min(...xs_) : -0.14 - Math.max(...xs_); const hh_ = heightAt(b, rowY(b, m_.row));
              free(c); c.feetY = null; c.leaving = true; c.row = m_.row; c.x = m_.x + D * sm(0, 1, k); c.face = dir_; c[e.kind === 'run_exit' ? 'run' : 'walk'] = done ? 0 : 1; c.walkDist = (Math.abs(D) * sm(0, 1, k) * AR) / Math.max(0.05, hh_ / 1.7) + G.i * 0.29; c.inGroup = !done ? G.lead : null; if (done) c.visible = false; break; }
            const me = S0[G.i]; const gx0 = S0.reduce((a_, o) => a_ + o.x, 0) / S0.length; const r0 = Math.min(...S0.map((o) => o.row)); const dir = gx0 < 0.5 ? -1 : 1; const hh = heightAt(b, rowY(b, r0)); const dx = ((tl.bean ? 0.62 : 0.42) * hh) / AR;
            const rk = G.n >= 3 ? (() => { const o_ = S0.map((o, i) => [o.x * dir, i]).sort((p_, q_) => q_[0] - p_[0]); const r_ = []; o_.forEach(([, i], j) => { r_[i] = j; }); return r_; })() : null; /* v1.56.6 a big group: the one nearest the way out walks in front */ const FM = G.ids.map((_, i) => grpForm({ ...G, i: rk ? rk[i] : i }, dir, dx, r0)); const { row, offA } = FM[G.i]; const span = (G.n + 1) * dx; const xe = dir > 0 ? 1.1 + span : -0.1 - span;
            /* the meeting point is where the one nearest the door already is: nobody walks backwards, the one in front waits for the others */
            const gx = dir > 0 ? Math.max(...S0.map((o, i) => o.x - FM[i].offA)) : Math.min(...S0.map((o, i) => o.x - FM[i].offA));
            const dAll = S0.map((o, i) => Math.abs(gx + FM[i].offA - o.x)); const dMax = Math.max(...dAll), dB = Math.abs(xe - gx); const tA = Math.min(0.5, Math.max(0.12, dMax / Math.max(0.001, dMax + dB)));
            free(c); c.feetY = null; c.leaving = true; const kA = sm(0, tA, k), kB = sm(tA, 1, k); const ax = gx + offA; const run = e.kind === 'run_exit';
            const dA = dAll[G.i]; const wd = (d_) => (d_ * AR) / Math.max(0.05, hh / 1.7);
            if (kB <= 0) { c.x = lerp(me.x, ax, kA); c.row = lerp(me.row, row, kA); if (kA < 1 && dA > 0.004) { c.face = dir; c[run ? 'run' : 'walk'] = 1; } else { c.face = dir; c.walk = c.run = 0; } /* the one in front turns to the door and waits */ c.walkDist = wd(dA * kA); }
            else { c.row = row; c.x = lerp(ax, xe + offA, kB); c.face = dir; c[run ? 'run' : 'walk'] = done ? 0 : 1; c.walkDist = lerp(wd(dA), 0, sm(tA, tA + 0.12, k)) + wd(dB * kB) + (G.n >= 3 ? G.i * 0.29 : 0); /* steps fall into time with the others */ }
            c.inGroup = !done ? G.lead : null; if (done) c.visible = false; break; }
          { const dm = e.kind === 'exit' && lives[BGI(sc)] && p.ms.find((m) => m.type === 'door'); if (dm) { /* v1.54.57 out through the door of a built room: walk to it, it opens, through, it closes */
            c.leaving = true; const x0 = c.x, y0 = feet(c); free(c); const q1 = Math.min(0.7, Math.max(0.3, Math.abs(dm.x - x0) * 1.6)); const wd0 = (Math.abs(dm.x - x0) * AR) / Math.max(0.05, heightAt(b, dm.y) / 1.7);
            if (k < q1) { const kk = k / q1; go(c, x0, dm.x, false, kk); c.feetY = lerp(y0, dm.y, kk); } else { const kd = (k - q1) / (1 - q1); c.x = dm.x; c.walk = done ? 0 : 1; c.back = true; c.feetY = lerp(dm.y, dm.y - 0.03, kd); c.walkDist = wd0 + kd * 0.8; c.fade = sm(0.25, 0.85, kd); }
            (FX.doors ||= {})[dm.id] = Math.max(FX.doors[dm.id] || 0, sm(q1 - 0.1, q1, k) * (1 - sm(0.88, 1, k))); if (done) c.visible = false; break; } }
          c.leaving = true; const x0 = c.x, fy = c.feetY; free(c); c.feetY = fy; go(c, x0, side(x0), e.kind === 'run_exit'); if (done) c.visible = false; break; }
        case 'walk_to': { const tc = e.target && C[e.target]; const x0 = c.x; if (e.toX != null) { const r0 = c.row; free(c); c.visible = true; const f0 = c.face; const ke = easeK(e.ease, k); go(c, x0, e.toX, !!e.run, ke); /* v1.54.34 the old squeeze turn is replaced by the smooth turn (_turnIn) */ if (!done && e.style) c.wstyle = e.style; if (e.toRow != null) c.row = lerp(r0, e.toRow, ke); if (done && e.face) c.face = e.face; break; } /* editor: walk to a spot */ const x1 = tc ? tc.x + (x0 < tc.x ? -0.11 : 0.11) : c.home.x; const rA = c.row ?? 0; free(c); c.row = lerp(rA, tc ? tc.row : c.home.row, sm(0, 0.6, k)); /* v1.59.1 glide to the new row, no jump */ go(c, x0, x1, false); if (k < 1) { const lo = Math.min(x0, x1) + 0.03, hi = Math.max(x0, x1) - 0.03, r1 = c.row; if (Object.entries(C).some(([oid, o]) => o !== c && oid !== e.target && o.visible && !o.inV && o.x > lo && o.x < hi && Math.abs((o.row ?? 0) - r1) < 0.2)) c.row = r1 - 0.22 * Math.sin(Math.PI * Math.min(1, Math.max(0, k))); } /* v1.54.37 someone stands in the way: walk past in front of them (not through them) */ if (done && tc) c.face = tc.x > c.x ? 1 : -1; break; }
        case 'go_to': { const m = p.ms.find((x) => x.type === e.place) || (e.soft ? null : p.ms.find((x) => x.type === 'seat')); if (!m) break; const x0 = c.x, y0 = feet(c); c.anchor = null; c.lie = 0;
          const kw = sm(0, 0.75, k); c.x = lerp(x0, m.x, kw); c.feetY = lerp(y0, m.y, kw); if (kw < 1 && Math.abs(m.x - x0) > 0.005) { c.face = m.x > x0 ? 1 : -1; c.walk = 1; } else c.walk = 0;
          c.sit = SIT_TYPES.has(m.type) ? sm(0.75, 1, k) : 0; c.lie = m.type === 'bed' ? sm(0.75, 1, k) : 0; if (done) { c.anchor = m; if (e.soft && m.face) c.face = m.face; } break; }
        case 'sit': { const s = p.ms.filter((x) => x.type === 'seat' && !Object.values(C).some((o) => o !== c && o.anchor === x && o.sit > 0)).sort((u, v) => Math.abs(u.x - c.x) - Math.abs(v.x - c.x))[0]; if (s) { const x0 = c.x, y0 = feet(c), far = Math.abs(s.x - x0) > 0.03; const kw = far ? sm(0, 0.6, k) : 1; c.x = lerp(x0, s.x, kw); c.feetY = lerp(y0, s.y, kw); if (far && kw < 1) { c.walk = 1; c.face = s.x > x0 ? 1 : -1; c.walkDist = (Math.abs(s.x - x0) * kw * AR) / Math.max(0.05, heightAt(b, feet(c)) / 1.7); } else c.walk = 0; c.sit = far ? sm(0.62, 1, k) : sm(0.3, 1, k); c.anchor = s; c._sitting = true; } break; }
        case 'stand': if (c.lie > 0 && tl.stick) { if (!done) { c.getUp = Math.max(0.001, sm(0, 0.95, k)); c.lie = 0; } else c.lie = 0; } /* v1.72 stickman gets up: sits, kneels, stands */ else if (c.lie > 0) c.lie = 1 - sm(0, 0.8, k); else if (c.sit > 0) c.sit = 1 - sm(0, 0.7, k); if (done) { c.anchor = c.anchor && !SIT_TYPES.has(c.anchor.type) && c.anchor.type !== 'bed' ? c.anchor : null; if (!c.anchor) c.feetY = c.feetY; } break;
        case 'faint': case 'lie': c.lie = sm(0, 0.6, k); c.sit = 0; c.walk = c.run = 0; break;
        case 'slip': { c.sit = 0; c.walk = c.run = 0; const down = k > 0.17 && k < (tl.stick ? 0.46 : 0.66); c.lie = down ? 1 : 0; if (tl.stick && !done && k >= 0.46 && k < 0.8) c.getUp = Math.max(0.001, (k - 0.46) / 0.34); if (!done && k <= 0.17) c._g = { name: 'slip', k: sm(0, 0.08, k) }; if (!done && k >= (tl.stick ? 0.8 : 0.66)) c._g = { name: 'dust_off', k: sm(tl.stick ? 0.8 : 0.66, tl.stick ? 0.85 : 0.72, k) * (1 - sm(0.95, 1, k)) }; break; } /* v1.56.5 slips (feet fly, arms up), lies flat with stars, gets up and dusts off */
        case 'drive_in': { const v = V[e.vehicle]; if (!v) break; v.visible = true; const mv = vehicles[e.vehicle]; if (mv.air) v.alt = 0.55 * (1 - sm(0.45, 1, k)); v.row = PARK.row; const s0 = vScale(v); if (mv.type === 'train') v.park = 0.5 - (mv.doors[0] * s0) / AR; const xs = -(mv.front * s0) / AR - 0.05; const kk = 1 - (1 - k) * (1 - k); v.x = lerp(xs, v.park, kk); v.spin += (v.x - xs) * AR / s0; v.siren = vehicles[e.vehicle].lights.length > 0 && !done; v.bob = done ? 0 : 1; v.blink = !done && k > 0.45 ? 1 : 0; v.brake = !done && k > 0.55 ? 1 : 0; v.pitch = done ? 0 : k > 0.55 ? -sm(0.55, 0.8, k) * (1 - sm(0.9, 1, k)) : 0.4; /* v1.65 indicator + brake light while pulling in, nose dips */ break; }
        case 'drive_away': { const v = V[e.vehicle]; if (!v) break; const x0 = v.x; const air = vehicles[e.vehicle].air; if (air) v.alt = 0.7 * sm(0, 0.6, k); v.x = lerp(x0, 1.05 + (vehicles[e.vehicle].rear * vScale(v)) / AR, air ? sm(0.3, 1, k) ** 2 : k * k); v.spin += (v.x - x0) * AR / vScale(v); v.siren = vehicles[e.vehicle].lights.length > 0; v.bob = 1; v.blink = k < 0.35 ? 1 : 0; v.pitch = sm(0, 0.15, k) * (1 - sm(0.5, 0.9, k)); /* v1.65 indicator on pulling out, the body squats back as it speeds up */ if (done) v.visible = false; break; }
        case 'car_inside': { const v = V[e.vehicle]; if (!v || t >= e.t1 || vehicles[e.vehicle]?.open) break; /* no inside shot on a bike / scooter / cycle */ /* v1.62 shot from in front of the windscreen: the people in the car, facing us */
          inside = { key: e.vehicle, t0: e.t0, t1: e.t1, moving: v.bob || (v.x > 0.02 && v.x < 1.02 && p.ev.some((o) => o.vehicle === e.vehicle && (o.kind === 'drive_along' || o.kind === 'drive_away') && o.t0 <= t && t < o.t1)) };
          for (const id of Object.keys(C)) { const o = C[id]; if (o.inV && o.inV.key === e.vehicle && o.inK > 0.9) { o.frontal = true; o.face = 1; o.walk = 0; } } break; }
        case 'drive_along': { const v = V[e.vehicle]; if (!v) break; /* v1.62 side tracking: the car stays in the picture, the world slides past */
          const D = Math.max(0.5, e.t1 - e.t0), r = Math.min(0.9, D / 3), u = Math.min(t, e.t1) - e.t0; const d = u < r ? (u * u) / (2 * r) : u < D - r ? u - r / 2 : D - r - ((D - u) ** 2) / (2 * r);
          const x0 = v.x; v.visible = true; v.x = lerp(x0, 0.5, sm(0, 0.3, k)); v.spin += d * 14 / vScale(v) + (v.x - x0) * AR / vScale(v); v.bob = t < e.t1 - 0.05 ? 1 : 0; v.door = 0; const live = t < e.t1; v.pitch = live ? (u < r ? Math.sin(Math.PI * u / r) : u > D - r ? -Math.sin(Math.PI * (u - (D - r)) / r) : 0) : 0; v.brake = live && u > D - r ? 1 : 0; v.blink = live && u < r * 0.8 ? 1 : 0; /* v1.65 squat, brake dip, indicator */
          const fs = tl.flat ? 0.42 : 0.22; scroll += d * fs; for (const an of Object.values(A)) an.x -= d * fs; for (const [k2, o] of Object.entries(V)) if (k2 !== e.vehicle && o.visible) o.x -= d * fs; /* v1.63 parked vehicles stay with the world and slide away too */ for (const id of Object.keys(C)) if (!C[id].inV) C[id].visible = false; break; }
        case 'get_in': { const v = V[e.vehicle]; if (!v) break;
          if (!v.visible || v.x < 0.05) { if (!v._back) v._back = { x0: v.visible ? v.x : -0.8 }; v.visible = true; v.row = 0.9; const tx = Math.min(0.85, Math.max(0.35, c.x + 0.12)); const kk = sm(0, 0.35, k); v.x = lerp(v._back.x0, tx, 1 - (1 - kk) * (1 - kk)); v.spin += (v.x - v._back.x0) * AR / vScale(v); v.siren = kk < 1 && vehicles[e.vehicle].lights.length > 0; v.bob = kk < 1 ? 1 : 0; v.brake = kk > 0.5 && kk < 1 ? 1 : 0; v.pitch = kk > 0.5 && kk < 1 ? -0.7 : 0; } const seat = Object.values(C).filter((o) => o.inV && o.inV.key === e.vehicle).length; const dx = doorX(e.vehicle, seat); const x0 = c.x, y0 = feet(c);
          free(c); const kw = sm(0, 0.5, k); c.x = lerp(x0, dx, kw); c.feetY = lerp(y0, vFeet(v) + 0.025, kw); if (kw < 1) { c.face = dx > x0 ? 1 : -1; c.walk = 1; } else c.walk = 0;
          v.door = Math.max(v.door, sm(0.45, 0.6, k) * (1 - sm(0.85, 1, k))); if (k > 0.52) { c.inV = { key: e.vehicle, seat }; c.inK = sm(0.52, 0.85, k); } break; } /* v1.60 steps in as soon as the door is open */
        case 'get_out': { const v = V[e.vehicle] || (c.inV && V[c.inV.key]); if (!v || !c.inV) break; const kk = c.inV.key; const seat = c.inV.seat; const dx = doorX(kk, seat);
          v.door = Math.max(v.door, sm(0, 0.15, k) * (1 - sm(0.6, 0.8, k))); c.visible = true; c.inK = 1 - sm(0.15, 0.45, k); if (k >= 0.45) { c.inV = null; c.x = lerp(dx, dx - 0.1, sm(0.45, 1, k)); c.feetY = lerp(vFeet(v) + 0.025, vFeet(v) + 0.06, sm(0.45, 1, k)); c.face = -1; c.walk = k < 1 ? 1 : 0; } else { c.x = dx; } break; }
        case 'car_chase': { const r = V[e.vehicle], q = e.chaser && V[e.chaser]; const active = t < until; const tt = Math.min(t, until);
          for (const [v, base, amp, ph] of [[r, 0.7, 0.04, 0], [q, 0.27, 0.05, 1.7]]) { if (!v) continue; v.visible = true; v.row = 1; v.x = base + amp * Math.sin((tt - e.t0) * 0.9 + ph); v.spin = (tt - e.t0) * 14 / vScale(v); v.bob = active ? 1 : 0; }
          if (q) q.siren = vehicles[e.chaser].lights.length > 0; if (r && !active) r.siren = false;
          for (const id of Object.keys(C)) if (!C[id].inV && !p.involved.has(id)) C[id].visible = false;
          if (active) { chasing = { kind: 'car', runner: e.vehicle, chaser: e.chaser }; shake = 1; }
          scroll += (tt - e.t0) * 0.42; break; }
        case 'foot_chase': { const active = t < until; const tt = Math.min(t, until); const ch = [e.char, ...(e.chasers || [])].filter((id) => C[id]);
          ch.forEach((id, i) => { const cc = C[id]; free(cc); cc.inV = null; cc.visible = true; cc.face = 1; cc.run = active ? 1 : 0; cc.walk = 0; cc.row = i === 0 ? 0 : (i % 2) * 0.45; cc.x = i === 0 ? 0.68 + 0.04 * Math.sin((tt - e.t0) * 1.1) : 0.36 - 0.1 * (i - 1) + 0.05 * Math.sin((tt - e.t0) * 0.8 + i); });
          for (const id of Object.keys(C)) if (!ch.includes(id) && !C[id].inV) C[id].visible = false;
          if (active) { chasing = { kind: 'foot', runner: e.char }; crowd = { mood: null, count: 0 }; } const fs = tl.flat ? 0.42 : 0.22; scroll += (tt - e.t0) * fs; for (const an of Object.values(A)) an.x -= (tt - e.t0) * fs; /* animals stay on the ground that scrolls */ for (const v of Object.values(V)) { v.x -= (tt - e.t0) * fs; v.siren = false; v.bob = 0; if (v.x < -0.8) v.visible = false; } break; }
        case 'catch': { const tc = C[e.target]; if (!tc) break; const x0 = c.x; free(c); c.row = tc.row; const x1 = tc.x - (x0 < tc.x ? 0.1 : -0.1); const kw = sm(0, 0.55, k); c.x = lerp(x0, x1, kw); c.run = kw < 1 ? 1 : 0; c.walk = 0; c.face = x1 >= x0 ? 1 : -1;
          tc.run = 0; tc.walk = 0; if (k > 0.5) { c.grab = e.target; tc.struggle = 1 - sm(0.9, 1, k) * 0.5; c.face = tc.x > c.x ? 1 : -1; tc.face = -c.face; } break; }
        case 'handcuff': { const tc = C[e.target]; if (!tc) break; const g = Object.values(C).find((o) => o !== c && o.grab === e.target);
          for (const o of Object.values(C)) if (o.grab === e.target && k > 0.25) { o.grab = null; if (o !== c) { o.x += (o.x < tc.x ? -0.04 : 0.04) * sm(0.25, 0.4, k); } } const sideX = g ? (g.x < tc.x ? 1 : -1) : (c.x < tc.x ? -1 : 1); const x0 = c.x, x1 = tc.x + sideX * 0.1;
          if (Math.abs(x1 - x0) > 0.01) { free(c); c.row = tc.row; const kw = sm(0, 0.3, k); c.x = lerp(x0, x1, kw); c.walk = kw < 1 ? 1 : 0; } c.grab = null; c.face = tc.x > c.x ? 1 : -1; tc.struggle = 0.4 * (1 - sm(0.4, 0.6, k)); if (k >= 0.5) tc.cuffed = true; c._cuff = k > 0.3 && !done; break; }
        case 'hug': case 'fight': case 'push': case 'slap': case 'give': case 'handshake': case 'shoulder_hand': case 'pranam_feet': case 'high_five': { const tc = C[e.target]; if (!tc) break; const seated = e.kind === 'give' && c.sit > 0.5; const x0 = c.x, rP = c.row ?? 0; if (!seated) free(c); const gap = (e.kind === 'hug' ? 0.06 : e.kind === 'fight' ? 0.09 : e.kind === 'handshake' ? 0.1 : e.kind === 'high_five' ? 0.17 : e.kind === 'shoulder_hand' ? 0.075 : e.kind === 'pranam_feet' ? 0.19 : 0.085) * (!tl.flat && !tl.bean && /^(handshake|shoulder_hand|slap)$/.test(e.kind) ? 1.6 : !tl.flat && !tl.bean && e.kind === 'pranam_feet' ? 0.8 : 1); /* v1.54.26 3D bodies are wider: an arm's length apart */
          const x1 = seated ? x0 : tc.x + (x0 < tc.x ? -gap : gap); let kw = sm(0, 0.35, k); { const UW = (tl.edits?.walks || []).filter((w) => w.scene === sc.index && w.char === e.char && w.toX != null && sc.start + (+w.at || 0) < Math.min(t, e.t1) && sc.start + (+w.at || 0) + (+w.dur || 1) > e.t0); /* only walks inside this story move's time */ /* v1.59.1 your own walk wins over a story move; after it, glide over */
            if (UW.some((w) => t <= sc.start + (+w.at || 0) + (+w.dur || 1) + 0.02)) kw = 0; else if (UW.length) { const wEnd = Math.max(...UW.map((w) => sc.start + (+w.at || 0) + (+w.dur || 1))); const gd = Math.max(0.6, 9 * Math.hypot(x1 - x0, (tc.row - rP) * 0.6)); kw = Math.min(kw, sm(wEnd, wEnd + gd, t)); } } /* glide at walking speed */
          c.x = lerp(x0, x1, kw); if (!seated) c.row = lerp(rP, tc.row, kw); /* v1.59.1 walk up on a slant instead of jumping to their row */ c.walk = kw < 1 && Math.abs(x1 - x0) > 0.01 ? 1 : 0; if (kw >= 1) { c.face = tc.x > c.x ? 1 : -1; tc.face = -c.face; }
          const act = k > 0.35 && !done; const kk = sm(0.35, 0.45, k) * (1 - sm(0.92, 1, k)); if (k > 0.15 && !done && e.kind !== 'give') { c._touch = true; tc._touch = true; } /* v1.54.26 two people doing something together may stand close (3D bodies are wide) */
          if (e.kind === 'hug' && act) { c._g = { name: 'hug', k: kk }; tc._g = { name: 'hug', k: kk }; tc.walk = tc.run = 0; }
          if (e.kind === 'fight' && act) { c._g = { name: 'punch', k: kk }; tc._g = { name: Math.floor(t * 3) % 2 ? 'punch' : 'hit_back', k: kk }; c.struggle = 0.3; tc.struggle = 0.5; shake = 0.6; }
          if (e.kind === 'push') { if (act) c._g = { name: 'push', k: kk }; if (k > 0.5) { tc.x += (tc.x > c.x ? 1 : -1) * 0.09 * sm(0.5, 0.75, k); tc.struggle = done ? 0 : 0.6; } }
          if (e.kind === 'slap' && act) { c._g = { name: 'slap', k: kk }; if (k > 0.6) tc._g = k < 0.74 ? { name: 'hit_back', k: sm(0.6, 0.66, k) } : { name: 'hold_cheek', k: sm(0.74, 0.8, k) * (1 - sm(0.95, 1, k)) }; } /* v1.54.20 after the slap: a hand on the cheek */
          if (e.kind === 'handshake' && act) { c._g = { name: 'handshake', k: kk }; tc._g = { name: 'handshake', k: kk }; tc.walk = tc.run = 0; }
          if (e.kind === 'shoulder_hand' && act) c._g = { name: 'shoulder_hand', k: kk };
          if (e.kind === 'high_five' && act) { c._g = { name: 'high_five', k: kk }; tc._g = { name: 'high_five', k: kk }; tc.walk = tc.run = 0; }
          if (e.kind === 'pranam_feet' && act) { c._g = { name: 'pranam_feet', k: kk, to: e.target }; if (k > 0.5) tc._g = { name: 'bless', k: sm(0.5, 0.6, k) * (1 - sm(0.92, 1, k)), to: e.char }; }
          if (e.kind === 'give' && CUP.test(e.item || '') && k > 0.7) tc.holding = 'cup';
          if (e.kind === 'give' && act) { const handoff = k > 0.7; c._g = { name: 'give', k: kk, item: handoff ? null : e.item || 'give' }; tc._g = { name: 'receive', k: sm(0.5, 0.6, k) * (1 - sm(0.92, 1, k)), item: handoff ? e.item || 'give' : null }; }
          break; }
        case 'swim': { const x0 = c.x; free(c); c.visible = true; c.swim = 1; const dir = x0 < 0.5 ? 1 : -1; const until = e._until ?? e.t1; const tt = Math.min(t, until); c.x = x0 + dir * Math.min(0.6, (tt - e.t0) * 0.06); c.face = dir; c.row = 0.85; FX.splash.push({ id: e.char }); break; }
        case 'climb': { const m = p.ms.find((x) => x.type === 'climb'); const x0 = c.x, y0 = feet(c); const tx = m ? m.x : x0; const top = m ? m.y : y0 - heightAt(b, y0) * 0.75; free(c);
          const kw = sm(0, 0.25, k); c.x = lerp(x0, tx, kw); c.walk = kw < 1 && Math.abs(tx - x0) > 0.01 ? 1 : 0; c.feetY = lerp(y0, top, sm(0.25, 1, k)); if (k > 0.25 && !done) c._g = { name: 'climb', k: 1 }; c.climbed = { x: tx, ground: y0, top, ladder: !m }; if (done) c.face = tx < 0.5 ? 1 : -1; break; }
        case 'climb_down': { const cl = c.climbed; if (!cl) break; c.feetY = lerp(cl.top, cl.ground, sm(0, 0.85, k)); if (!done) c._g = { name: 'climb', k: 1 }; if (done) { c.climbed = null; c.feetY = null; } else c.climbed = cl; break; }
        case 'game': { const until = e._until ?? e.t1; const active = t < until; const kids = [e.char, ...(e.with || [])].filter((id) => C[id]); kids.forEach((id) => { const cc = C[id]; free(cc); cc.inV = null; cc.visible = true; cc.row = 0; });
          FX.game = { game: e.game, kids, t0: e.t0, active, until };
          const P0 = (i, x, face, row = 0) => { const cc = C[kids[i]]; if (!cc) return; cc.x = x; cc.face = face; cc.row = row; };
          if (e.game === 'cricket') { P0(0, 0.7, -1); P0(1, 0.26, 1); kids.slice(2).forEach((id, i) => P0(i + 2, 0.42 + i * 0.12, -1, 0.7)); const ph = ((t - e.t0) % 3.2) / 3.2;
            if (active) { C[kids[0]]._g = { name: 'bat', k: 1, ph }; if (kids[1]) { C[kids[1]]._g = { name: 'bowl', k: 1, ph }; C[kids[1]].walk = ph < 0.3 ? 1 : 0; C[kids[1]].x = 0.2 + Math.min(0.3, ph) * 0.25; } kids.slice(2).forEach((id) => { C[id]._g = { name: ph > 0.65 && ph < 0.95 ? 'clap' : 'look_around', k: 1 }; }); } }
          else if (e.game === 'football') { P0(0, 0.22, 1); P0(1, 0.58, -1); kids.slice(2).forEach((id, i) => P0(i + 2, 0.4 + i * 0.16, -1, 0.65)); const ph = ((t - e.t0) % 2.4) / 2.4; const a = Math.floor((t - e.t0) / 2.4) % 2 === 0;
            const cyc = Math.floor((t - e.t0) / 2.4), shotCyc = Math.max(1, Math.floor(((e._until ?? e.t1) - e.t0) / 2.4) - 1); const goalNow = cyc > shotCyc || (cyc === shotCyc && ph > 0.85); if (cyc === shotCyc) { const sh = a ? kids[0] : kids[1]; if (C[sh]) C[sh].face = 1; } if (active && goalNow) kids.forEach((id) => { if (C[id]) C[id]._g = { name: 'hands_up', k: 1 }; });
            if (active && !goalNow) { const kk = a ? kids[0] : kids[1]; if (C[kk]) C[kk]._g = { name: 'kick', k: 1, ph }; const ot = a ? kids[1] : kids[0]; if (C[ot]) C[ot].walk = ph > 0.5 ? 1 : 0; kids.slice(2).forEach((id) => { C[id].run = 1; C[id].x += Math.sin(t * 1.3) * 0.05; }); } }
          else if (e.game === 'kabaddi') { const ph = ((t - e.t0) % 6) / 6; const rx = ph < 0.35 ? lerp(0.25, 0.6, ph / 0.35) : ph < 0.45 ? 0.6 : ph < 0.75 ? lerp(0.6, 0.25, (ph - 0.45) / 0.3) : 0.25;
            P0(0, rx, ph < 0.45 ? 1 : -1); if (active && C[kids[0]]) { C[kids[0]].run = ph < 0.35 || (ph > 0.45 && ph < 0.75) ? 1 : 0; C[kids[0]]._g = { name: 'raid', k: 1 }; }
            kids.slice(1).forEach((id, i) => { const base = 0.68 + (i % 3) * 0.09; const chase = ph > 0.4 && ph < 0.7 ? -0.08 * Math.sin(((ph - 0.4) / 0.3) * Math.PI) : 0; P0(i + 1, base + chase, -1, (i % 2) * 0.4); if (active) C[id]._g = { name: ph > 0.35 && ph < 0.5 ? 'grab' : 'catch', k: 1 }; }); }
          else if (e.game === 'ball') { P0(0, 0.3, 1); P0(1, 0.66, -1); kids.slice(2).forEach((id, i) => P0(i + 2, 0.48, 1, 0.7)); const ph = ((t - e.t0) % 2.8) / 2.8; if (active) { const a = ph < 0.5; C[kids[0]]._g = { name: a ? 'throw' : 'catch', k: 1, ph: a ? ph * 2 : 0 }; if (kids[1]) C[kids[1]]._g = { name: a ? 'catch' : 'throw', k: 1, ph: a ? 0 : (ph - 0.5) * 2 }; } }
          else if (e.game === 'skip') { P0(0, 0.5, 1); kids.slice(1).forEach((id, i) => P0(i + 1, 0.25 + i * 0.5, i ? -1 : 1, 0.3)); if (active) { C[kids[0]]._g = { name: 'skip', k: 1 }; C[kids[0]].jump = Math.abs(Math.sin((t - e.t0) * Math.PI * 1.5)); kids.slice(1).forEach((id) => { C[id]._g = { name: 'clap', k: 1 }; }); } }
          else if (e.game === 'kite') { P0(0, 0.3, 1); kids.slice(1).forEach((id, i) => P0(i + 1, 0.55 + i * 0.13, -1, (i % 2) * 0.4)); if (active) { C[kids[0]]._g = { name: 'kite', k: 1 }; kids.slice(1).forEach((id) => { C[id]._g = { name: 'point', k: 1 }; }); } }
          else { const n = kids.length; kids.forEach((id, i) => { const cc = C[id]; const a = (t - e.t0) * 1.1 + (i * Math.PI * 2) / n - (i === 0 ? 0.5 : 0); cc.x = 0.5 + Math.cos(a) * 0.3; cc.row = 0.35 + Math.sin(a) * 0.35; cc.face = -Math.sin(a) > 0 ? 1 : -1; cc.run = active ? 1 : 0; cc._g = active ? { name: 'laugh', k: 1 } : null; }); }
          break; }
        case 'birthday': { const until = e._until ?? e.t1; const D = Math.max(4, until - e.t0); const q = Math.min(1, (t - e.t0) / D); const active = t < until;
          { const x0 = c.x, r0 = c.row; free(c); c.visible = true; const kk = sm(e.t0, e.t0 + 1.8, t); c.x = lerp(x0, 0.5, kk); c.row = lerp(r0, 0.5, kk); if (kk < 1 && Math.abs(0.5 - x0) > 0.01) { c.walk = 1; c.face = 0.5 > x0 ? 1 : -1; c.walkDist = (Math.abs(0.5 - x0) * kk * AR) / (heightAt(b, feet(c)) / 1.7); } else { c.face = 1; c.frontal = true; } }
          const others = Object.entries(C).filter(([id, o]) => id !== e.char && o.visible && !o.inV);           const kIn = sm(e.t0, e.t0 + 1.8, t); others.forEach(([id, o], i) => { const x0 = o.x, r0 = o.row; free(o); const side = i % 2 ? 1 : -1; const r = Math.floor(i / 2); const tx = 0.5 + side * (0.19 + r * 0.12); o.x = lerp(x0, tx, kIn); o.row = lerp(r0, 0.32 + r * 0.25, kIn); if (kIn < 1 && Math.abs(tx - x0) > 0.01) { o.walk = 1; o.face = tx > x0 ? 1 : -1; o.walkDist = (Math.abs(tx - x0) * kIn * AR) / (heightAt(b, feet(o)) / 1.7); } else o.face = side > 0 ? -1 : 1; });
          const phase = q < 0.42 ? 'song' : q < 0.55 ? 'blow' : q < 0.76 ? 'cut' : 'feed'; FX.birthday = { char: e.char, active, phase, q, blown: q >= 0.52, cut: q >= 0.66, t0: e.t0, feedTo: others[0]?.[0] };
          if (active) { c._g = phase === 'blow' ? { name: 'blow', k: 1 } : phase === 'cut' ? { name: 'cut', k: 1 } : phase === 'feed' ? { name: 'give', k: 1 } : { name: 'laugh', k: 1 };
            others.forEach(([id, o], i) => { o._g = phase === 'feed' && i === 0 ? { name: 'receive', k: 1 } : { name: 'clap', k: 1 }; }); if (phase === 'feed' && others[0]) { const o = others[0][1]; const kf = sm(0.76, 0.82, q); const x0 = o.x; o.x = lerp(x0, 0.62, kf); o.row = lerp(o.row, 0.45, kf); if (kf < 1) { o.walk = 1; o.face = 0.62 > x0 ? 1 : -1; } else o.face = -1; } }
          break; }
        case 'garba': { const until = e._until ?? e.t1; const active = t < until; const ds = [e.char, ...(e.with || [])].filter((id) => C[id]); const n = ds.length;
          ds.forEach((id, i) => { const cc = C[id]; free(cc); cc.inV = null; cc.visible = true; const a0 = (i / n) * Math.PI * 2, sp = 0.45; const a = a0 + (Math.min(t, until) - e.t0) * sp; cc.x = 0.5 + Math.cos(a) * 0.26; cc.row = 0.4 + Math.sin(a) * 0.36;
            cc.face = -Math.sin(a) > 0 ? 1 : -1; cc.walk = active ? 1 : 0; cc.walkDist = (Math.min(t, until) - e.t0) * sp * 0.26 * AR / Math.max(0.05, heightAt(b, feet(cc)) / 1.7); if (active) cc._g = { name: 'dandiya', k: 1 }; });
          FX.garba = { active, ds }; if (active) crowd = { mood: 'dance', count: Math.max(crowd.count, Math.min(extras.length, 8)) }; break; }
        case 'rakhi': { const tc = C[e.target]; if (!tc) break; const q = k; const x0 = c.x; free(c); c.row = tc.row; const x1 = tc.x + (x0 < tc.x ? -0.085 : 0.085); const kw = sm(0, 0.18, q); c.x = lerp(x0, x1, kw); c.walk = kw < 1 && Math.abs(x1 - x0) > 0.01 ? 1 : 0;
          if (kw >= 1) { c.face = tc.x > c.x ? 1 : -1; tc.face = -c.face; }
          if (!done) { if (q > 0.2 && q < 0.4) c._g = { name: 'aarti', k: 1 }; if (q >= 0.4 && q < 0.65) { c._g = { name: 'cuff', k: 1 }; tc._g = { name: 'give', k: 1 }; } if (q >= 0.65 && q < 0.82) { c._g = { name: 'give', k: 1, item: 'laddu' }; tc._g = { name: 'receive', k: 1 }; } if (q >= 0.82) { tc._g = { name: 'give', k: 1, item: 'give' }; c._g = { name: 'receive', k: 1 }; } }
          if (q >= 0.55) tc.rakhi = true; break; }
        case 'hold_hands': if (C[e.target]) { links[e.target] = { to: e.char, mode: 'hand', dir: c.face }; } break;
        case 'let_go': for (const [f, l] of Object.entries(links)) if (f === e.char || l.to === e.char || f === e.target) { delete links[f]; if (C[f]) C[f].link = null; if (C[l.to]) C[l.to].linkLead = null; } break;
        case 'escort': { const tc = C[e.target]; if (!tc) break; for (const [f, l] of Object.entries(links)) if (f === e.target) { delete links[f]; if (C[l.to]) C[l.to].linkLead = null; }
          const gap = gapOf(tc) * 0.8; const x0 = c.x; const x1 = tc.x + (x0 < tc.x ? -gap : gap); if (Math.abs(x1 - x0) > 0.01 && !done) { free(c); c.row = tc.row; go(c, x0, x1, false, sm(0, 0.8, k)); } c.face = tc.x > c.x ? 1 : -1; tc.face = c.face;
          if (k >= 0.6) links[e.target] = { to: e.char, mode: 'arm', dir: c.face }; break; }
        case 'pickpocket': { const tc = C[e.target]; if (!tc) break; const back = -(tc.face || 1); const x0 = c.x; let x1 = tc.x + back * gapOf(tc) * 0.62; if (x1 < 0.07 || x1 > 0.93) x1 = tc.x - back * gapOf(tc) * 0.62; free(c); c.row = tc.sit ? tc.row : tc.row + 0.05; c.feetY = tc.feetY != null ? tc.feetY - 0.01 : null;
          const kw = sm(0, 0.38, k); c.x = lerp(x0, x1, kw); if (kw < 1 && Math.abs(x1 - x0) > 0.01) { c.face = x1 > x0 ? 1 : -1; c.walk = 1; c.walkDist = (Math.abs(x1 - x0) * kw * AR) / Math.max(0.05, heightAt(b, feet(c)) / 1.7); } else { c.walk = 0; c.face = tc.x > c.x ? 1 : -1; }
          c._touch = tc._touch = true; if (k < 0.9) tc.keepFace = true; if (!done && k > 0.38 && k < 0.8) c._g = { name: 'pickpocket', k: sm(0.38, 0.45, k) * (1 - sm(0.74, 0.8, k)) }; if (!done && k >= 0.8) c._g = { name: 'look_around', k: 1 };
          FX.wallet = { from: e.target, to: e.char, q: k, owner: k < 0.6 ? e.target : e.char, hidden: k > 0.86 }; break; }
        case 'beat': { const until = e._until ?? e.t1; const active = t < until; const ws = (e.with || []).filter((id) => C[id]); c._touch = true; if (c.sit) { c.sit = 0; c.anchor = null; } { const x0 = c.x, cx = Math.min(0.68, Math.max(0.32, x0)); const kc = sm(e.t0, e.t0 + 0.8, t); if (Math.abs(cx - x0) > 0.01) { free(c); c.x = lerp(x0, cx, kc); if (kc < 1) { c.walk = 1; c.face = cx > x0 ? 1 : -1; } else c.walk = 0; } for (const o of Object.values(C)) if (o.grab === e.char) o.grab = null; } // pull the victim to the middle so everybody fits
          ws.forEach((id, i) => { const w = C[id]; w._touch = true; const sideW = i % 2 ? 1 : -1; const r = Math.floor(i / 2); const tx = c.x + sideW * gapOf(c) * (0.72 + r * 0.55); const x0 = w.x; free(w); w.visible = true; w.inV = null; w.row = c.row + (r ? 0.08 * (i % 2 ? 1 : -1) : 0);
            const kw = sm(e.t0, e.t0 + 0.9, t); w.x = lerp(x0, tx, kw); if (kw < 1 && Math.abs(tx - x0) > 0.01) { w.run = 1; w.face = tx > x0 ? 1 : -1; } else { w.run = 0; w.face = c.x > w.x ? 1 : -1; }
            if (active && kw >= 1) { const cyc = Math.floor((t - e.t0) * 1.1 + i * 0.7) % 3; w._g = { name: cyc === 2 && r === 0 ? 'kick' : cyc === 1 ? 'slap' : 'punch', k: 1, ph: ((t - e.t0) * 1.6 + i * 0.37) % 1 }; } else if (!active) w._g = { name: 'angry', k: 1 - sm(until, until + 1.5, t) }; });
          if (active && t > e.t0 + 0.9) { c._g = { name: 'cower', k: 1 }; c.struggle = 0.8; c.x += Math.sin(t * 17) * 0.004; shake = Math.max(shake, 0.5); } else if (!active) { c._g = { name: 'cower', k: 1 - sm(until, until + 2.5, t) }; c.struggle = 0; }
          break; }
        case 'thoughts': { const until = e._until ?? e.t1; if (t < until + 0.5) { FX.thoughts = { char: e.char, t0: e.t0, until, items: e.items || [] }; if (t < until) { c.worry = true; c._g = { name: 'cower', k: sm(e.t0, e.t0 + 0.6, t) * 0.6 }; } } break; }
        case 'dream': { const until = e._until ?? e.t1; if (t < until + 0.6) FX.dream = { char: e.char, t0: e.t0, until, bg: e.dreamBg, with: e.with || [] }; break; }
        case 'sleep': { const bed = p.ms.find((m) => m.type === 'bed'); if (bed && !c.inV && !(c.anchor && c.anchor.type === 'bed')) { /* walk to the bed, then lie down on it */ const x0 = c.x, x1 = bed.x - (bed.w || 0.3) * 0.3; const wd = Math.min(3.5, Math.abs(x1 - x0) * 4.5); const kw = wd > 0.05 ? Math.min(1, (t - e.t0) / wd) : 1;
            if (kw < 1) { free(c); go(c, x0, x1, false, kw); break; } c.anchor = bed; c.feetY = bed.y; c.x = bed.x; if (bed.quilt) c.face = -(bed.face || 1); /* head on the pillow */ c.sit = 0; c.walk = c.run = 0; c.lie = sm(e.t0 + wd, e.t0 + wd + 0.6, t); c.sleeping = true; break; }
          c.lie = sm(0, 0.6, k); c.sit = 0; c.walk = c.run = 0; c.sleeping = true; break; }
        default: break;
      }
    }
    applyLinks();
    for (const a of Object.values(A)) if (a.leash && C[a.leash]) { const o = C[a.leash]; a.visible = o.visible && !o.inV; const dir = o.face || 1; const g = gapOf(o) * 0.95; a.x = o.x + dir * g; a.row = o.row - 0.04; a.face = dir; a.move = o.walk || o.run ? 1 : 0; a.run = o.run ? 1 : 0; a.dist = (o.x * AR) / Math.max(0.05, heightAt(b, feet(o)) / 1.7) * dir; } /* the dog walks a little ahead of the owner on its leash */
    for (const c0 of Object.values(C)) if (c0.visible && !c0.inV && !c0.leaving && !c0.link && !chasing && !c0.anchor && !c0.edX) c0.x = Math.min(0.9, Math.max(0.1, c0.x)); /* stay inside the picture (only entering / leaving people use the edges) */
    // keep people apart (except those touching on purpose)
    for (const [id, c] of Object.entries(C)) { if (!c.visible || c.inV || c.lie || c.sit > 0.05 || c.anchor || c.walk || c.run) continue; /* v1.54.22 a sitting pose uses a free chair in the picture: walk to it, then sit down */
      let pz = poseAt(tl, sc, id, t); let after = false;
      if (!pz) { let last = null; for (const q of tl.edits?.poses || []) { if (q.scene !== sc.index || q.char !== id || q.sit !== 'chair') continue; const [q0, q1] = spanOf(tl, sc, q); if (q1 <= t && (!last || q1 > last[1])) last = [q0, q1]; } if (last) { pz = { sit: 'chair', _t0: last[0], _d: last[1] - last[0] }; after = true; } } /* after the pose: stand up next to that chair, don't jump back */
      if (!pz || pz.sit !== 'chair') continue;
      const s_ = p.ms.filter((x) => x.type === 'seat' && !Object.values(C).some((o) => o !== c && o.anchor === x && o.sit > 0)).sort((u, v) => Math.abs(u.x - c.x) - Math.abs(v.x - c.x))[0]; if (!s_) continue;
      const x0 = c.x, y0 = feet(c), dist = Math.abs(s_.x - x0), walkT = dist > 0.02 ? 0.25 + dist / 0.2 : 0, u = t - pz._t0; if (walkT > pz._d - 1.2) continue; /* v1.54.23 any free chair in the scene, if there is time to walk there and sit */
      if (after) { c.x = s_.x; c.feetY = s_.y; continue; }
      if (u < walkT) { const kk = sm(0, 1, u / walkT); c.x = lerp(x0, s_.x, kk); c.feetY = lerp(y0, s_.y, kk); c.walk = 1; c.face = s_.x > x0 ? 1 : -1; c.walkDist = (dist * kk * AR) / Math.max(0.05, heightAt(b, feet(c)) / 1.7); c._seatWalk = true; }
      else { c.x = s_.x; c.feetY = s_.y; c.walk = 0; c.anchor = s_; c.sit = Math.min(sm(0, 0.45, u - walkT), Math.min(1, (pz._t0 + pz._d - t) / 0.35)); c._poseSeat = true; } }
    { const TOUCH = new Set(['hug', 'punch', 'hit_back', 'grab', 'cuff', 'give', 'receive', 'push', 'slap', 'aarti', 'dandiya']); const touching = new Set(Object.entries(C).filter(([, c]) => c.grab || c._cuff || c.link || c.linkLead || c._touch || (c._g && TOUCH.has(c._g.name))).map(([id]) => id));
      const L = Object.entries(C).filter(([, c]) => c.visible && !c.inV && !c.lie && !c.swim && !c.climbed); /* seated people stay put, standing people step away from them */
      const OV = tl.edits?.overlap?.[sc.index]; const closeAll = OV === true || OV?.all; const closeOne = (id) => !!(OV && OV.people && OV.people[id]); /* v1.33.1 people allowed to stand / sit / walk close together */
      for (let it = 0; it < 5; it++) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const [ia, A1] = L[i], [ib, B1] = L[j]; if (touching.has(ia) && touching.has(ib)) continue; if (A1.inGroup && A1.inGroup === B1.inGroup) continue; /* v1.54.45 walking in together */ if (closeAll || closeOne(ia) || closeOne(ib)) continue;
        const fa = feet(A1), fb = feet(B1); if (Math.abs(fa - fb) > 0.3) continue; if ((A1.walk || A1.run || B1.walk || B1.run) && Math.abs((A1.row ?? 0) - (B1.row ?? 0)) > 0.12) continue; /* v1.59.1 someone walking past in front / behind: no shove (it made them swap places in one frame) */ const mv_ = A1.walk || A1.run || B1.walk || B1.run; const wRow = mv_ ? Math.max(0, Math.min(1, (0.12 - Math.abs((A1.row ?? 0) - (B1.row ?? 0))) / 0.08)) : Math.min(1, (0.3 - Math.abs(fa - fb)) / 0.12); /* v1.59.1 the push grows as they come to the same depth (no sudden shove) */ const gap = ((tl.bean ? 0.55 : 0.42) * Math.max(heightAt(b, fa), heightAt(b, fb))) / AR * (A1.sit > 0.5 || B1.sit > 0.5 ? 1.45 : 1); /* seated legs stick out */ const dx = B1.x - A1.x; if (Math.abs(dx) >= gap) continue;
        const push = ((gap - Math.abs(dx)) / 2) * wRow; const sgn = dx === 0 ? (ia < ib ? 1 : -1) : Math.sign(dx); const am = A1.anchor ? 0 : 1, bm = B1.anchor ? 0 : 1; const tot = Math.max(1, am + bm);
        const lo_ = TQ ? 0.14 : 0.08; A1.x = Math.max(lo_, Math.min(1 - lo_, A1.x - sgn * push * 2 * (am / tot))); B1.x = Math.max(lo_, Math.min(1 - lo_, B1.x + sgn * push * 2 * (bm / tot))); /* v1.56.10 a tall picture: keep the whole body inside */ } }
    if (TQ) { for (const o of [...Object.values(C), ...Object.values(V), ...Object.values(A)]) if (o && typeof o.x === 'number') o.x = sqx(o.x); }
    return { C, V, A, FX, scroll, inside, chasing, shake, crowd, baraat };
  }
  const TINT = { day: [0xffffff, 1.6, 1.3], morning: [0xfff1dc, 1.5, 1.2], evening: [0xffd2a0, 1.3, 1.0], night: [0x9fb2ff, 0.85, 0.55] };

  // outline switches set on meshes → copy onto their materials (OutlineEffect reads the material)
  scene.traverse((o) => { if (o.isMesh && o.userData.outlineParameters) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => (m.userData.outlineParameters = o.userData.outlineParameters)); });
  // flat 2D people: hands that really hold another hand / an arm / a pocket, mugs with steam, the stolen wallet
  const flatProps = {}; const fprop = (k, make) => { if (!flatProps[k]) { flatProps[k] = make(); scene.add(flatProps[k]); } return flatProps[k]; };
  const mirrorOf = (yaw) => (Math.abs(yaw) < 0.45 ? 1 : Math.sign(yaw));
  const toLocal = (id, W, mir) => { const H = holders[id].h; const s = H.scale.x; return { x: ((W.x - H.position.x) / s) * mir, y: (W.y - H.position.y) / s }; };
  const holdY = (id) => { const H = holders[id].h; return H.position.y + 0.56 * actors[id].parts.k * H.scale.x; };
  let flatState = null;
  function flatExtras(id, c, a, pp, t, S) {
    const mir = mirrorOf(pp.yaw); const vis = flatState.vis; const st = flatState.st;
    const L = c.linkLead, F = c.link;
    if (S.inside && c.inV && c.inV.key === S.inside.key && c.inV.seat === 0) { pp.holdF = toLocal(id, V3(AR * 0.435 - 0.13, 0.43, 25), mir); pp.holdB = toLocal(id, V3(AR * 0.435 + 0.13, 0.43, 25), mir); } else if (c.inV && c.inV.seat === 0 && c.inK > 0.7) { const m_ = vehicles[c.inV.key]; if (m_ && m_.steer) { m_.group.updateMatrixWorld(true); pp.holdF = toLocal(id, m_.gripF.getWorldPosition(V3()), mir); pp.holdB = toLocal(id, m_.gripB.getWorldPosition(V3()), mir); } } /* v1.60 the driver's hands on the steering wheel */
    if (!c.inV && !c.lie) {
      if (L && L.mode === 'hand' && vis.includes(L.id) && actors[L.id].flat && !st[L.id].inV) { const o = holders[L.id].h, h = holders[id].h; const W = V3((h.position.x + o.position.x) / 2, (holdY(id) + holdY(L.id)) / 2, 0); pp.holdB = toLocal(id, W, mir); }
      if (F && F.mode === 'hand' && vis.includes(F.id) && actors[F.id].flat && !st[F.id].inV) { const o = holders[F.id].h, h = holders[id].h; const W = V3((h.position.x + o.position.x) / 2, (holdY(id) + holdY(F.id)) / 2, 0); pp.holdF = toLocal(id, W, mir); }
      if (L && L.mode === 'arm' && vis.includes(L.id) && actors[L.id].flat && !st[L.id].inV) { const th = actors[L.id], H = holders[L.id].h; const tm = st[L.id].face || 1; const P_ = th.parts; const W = V3(H.position.x + (-P_.shoulderB.x * 0.6) * tm * H.scale.x, H.position.y + (P_.shoulderB.y - P_.armU * 0.55) * H.scale.x, 0); pp.holdF = toLocal(id, W, mir); pp.gesture = null; }
    }
    const W_ = S.FX.wallet; if (W_ && W_.to === id && W_.q > 0.38 && W_.q < 0.62 && vis.includes(W_.from)) { const vH = holders[W_.from].h; const vm = st[W_.from].face || 1; const vk = actors[W_.from].parts?.k || 1; const W = V3(vH.position.x - 0.1 * vk * vm * vH.scale.x, vH.position.y + (st[W_.from].sit > 0.5 ? 0.36 : 0.5) * vk * vH.scale.x, 0); pp.holdF = toLocal(id, W, mir); }
    const gname = pp.gesture?.name; const an = c.anchor; const atTable = c.sit > 0.5 && an && an.type === 'seat' && an.tableY != null && !c.inV;
    if (atTable) { const H = holders[id].h, s = H.scale.x, k_ = a.parts.k || 1, dir = c.face || 1; const top = 1 - an.tableY; const tableCup = ((an.cup || an.stool) && !flatState.served) || c.holding === 'cup'; /* a cafe table has cups, unless the waiter brings them in this scene */ const sipping = ['drink', 'sip'].includes(gname);
      const cupX = H.position.x + dir * 0.36 * k_ * s; if (tableCup && !sipping) flatState.tableCups.push({ id, x: cupX, y: top, z: H.position.z + 0.15 * s, s, mir: dir }); /* the cup stands on the table until it is picked up */
      if (!gname && !pp.holdF && !pp.talk) { pp.holdF = toLocal(id, V3(cupX - dir * 0.075 * s, top + 0.03 * s, 0), mir); pp.holdB = toLocal(id, V3(H.position.x + dir * 0.24 * k_ * s, top + 0.012 * s, 0), mir); } /* hands rest on the table */
      if (!sipping) { flatState.cups.push({ id, mir, show: false }); return; } }
    if (!pp.holdF) for (const [k_, an_] of Object.entries(S.A)) if (an_.leash === id && an_.visible && animals[k_]?.group.userData.collar) { const col = new THREE.Vector3(); animals[k_].group.updateMatrixWorld(true); animals[k_].group.userData.collar.getWorldPosition(col); const H = holders[id].h; const s = H.scale.x;
      pp.holdF = toLocal(id, V3(lerp(H.position.x, col.x, 0.42), H.position.y + 0.62 * (a.parts.k || 1) * s, 0), mir); flatState.leash = { id, k: k_, col }; } /* holding the dog's leash */
    if (c.holding === 'cup' && !gname && !pp.holdF && !c.walk && !c.run) { const u = (t + hs01(id + 'cup') * 7) % 7; pp.gesture = !pp.talk && (tl.edits?.life?.sips ?? 1) > 0 && u > 4.4 && u < 6.6 ? { name: 'sip', k: 1, ph: (u - 4.4) / 2.2 } : { name: 'hold_cup', k: 1 }; } /* v1.54.17 a sip now and then while listening */
    flatState.cups.push({ id, mir, show: (c.holding === 'cup' || ['drink', 'sip', 'hold_cup'].includes(pp.gesture?.name) || (c._g?.item && CUP.test(c._g.item))) && !c.inV, ph: pp.gesture?.ph, sip: ['drink', 'sip'].includes(pp.gesture?.name) });
  }
  function placeFlatProps(t, S, vis) {
    for (const m of Object.values(flatProps)) m.visible = false;
    for (const q of flatState.tableCups || []) { if (!vis.includes(q.id)) continue; const m = fprop('tcup:' + q.id, () => makeFlatCup()); m.visible = true; m.scale.set(q.s * q.mir * 0.9, q.s * 0.9, q.s); m.rotation.z = 0; m.position.set(q.x, q.y + 0.006 * q.s, q.z); m.userData.set?.(t, 1); }
    const LS = flatState.leash; if (LS && vis.includes(LS.id)) { const m = fprop('leash', () => { const g = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x8a2a22, toneMapped: false })); g.userData.outlineParameters = { visible: false }; g.material.userData.outlineParameters = { visible: false }; return g; }); const hp = handPos(actors[LS.id]); const s = holders[LS.id].h.scale.x;
      const dx = LS.col.x - hp.x, dy = LS.col.y - hp.y; m.visible = true; m.scale.set(Math.hypot(dx, dy), 0.018 * s, 1); m.rotation.z = Math.atan2(dy, dx); m.position.set((hp.x + LS.col.x) / 2, (hp.y + LS.col.y) / 2 - 0.004, Math.max(hp.z, LS.col.z) + 0.2); }
    for (const q of flatState.cups) { if (!q.show || !vis.includes(q.id)) continue; const m = fprop('cup:' + q.id, () => makeFlatCup()); const hp = handPos(actors[q.id]); const s = holders[q.id].h.scale.x;
      m.visible = true; m.scale.set(s * q.mir, s, s); const lift = q.sip && q.ph != null ? sm(0.18, 0.3, q.ph) * (1 - sm(0.72, 0.85, q.ph)) : 0; m.rotation.z = q.mir * 0.75 * lift; m.position.set(hp.x - 0.05 * s * Math.sin(m.rotation.z), hp.y - 0.055 * s, hp.z + 0.09 * s); m.userData.set(t, 1 - lift * 0.6); }
    const W_ = S.FX.wallet; if (W_ && !W_.hidden) { const who = W_.owner; if (vis.includes(who)) { const m = fprop('wallet', () => makeFlatWallet()); const s = holders[who].h.scale.x; m.visible = true; m.scale.setScalar(s);
      if (who === W_.from) { const H = holders[who].h; const vm = st_(who).face || 1; const vk = actors[who].parts?.k || 1; m.position.set(H.position.x - 0.1 * vk * vm * s, H.position.y + (st_(who).sit > 0.5 ? 0.36 : 0.5) * vk * s, H.position.z + 0.12 * s); m.scale.setScalar(s * 0.8); }
      else { const hp = handPos(actors[who]); m.position.set(hp.x, hp.y + 0.03 * s, hp.z + 0.08 * s); } } }
  }
  let st_ = () => ({});
  const sharpTex = {};
  // odometer: how far each person really moved on the ground (body + scrolling ground), so the feet never slide
  const odo = {};
  const RUNM = {};
  function odometer(id, t, S) { const H = holders[id].h; const s = Math.max(1e-4, H.scale.x); const gx = H.position.x + (S.scroll || 0) * AR, gy = H.position.z * 0.05;
    const o = odo[id]; if (!o || t <= o.t || t - o.t > 0.25) { odo[id] = { t, gx, gy, d: o ? o.d : 0, v: 0, ok: false }; return odo[id]; }
    const dd = Math.hypot(gx - o.gx, (gy - o.gy) * 2.2) / s; o.v = o.v * 0.55 + (dd / (t - o.t)) * 0.45; o.d += dd; o.t = t; o.gx = gx; o.gy = gy; o.ok = true; return o; }
  // flat style: vehicles, animals and props lose their 3D shading (flat colours + a dark outline), like vector cartoons
  const flatMats = new Map();
  function flattenScene() { scene.traverse((o) => { if (!o.isMesh || o === bg || o === board) return; const ms = Array.isArray(o.material) ? o.material : [o.material];
    const nm = ms.map((m) => { if (!m || m.isMeshBasicMaterial || m.isShaderMaterial) return m; let f = flatMats.get(m); if (!f) { f = new THREE.MeshBasicMaterial({ color: m.color ? m.color.clone() : 0xffffff, map: m.map || null, transparent: m.transparent, opacity: m.opacity, side: m.side, depthWrite: m.depthWrite, depthTest: m.depthTest, clippingPlanes: m.clippingPlanes || null, toneMapped: false });
      if (m.emissive && m.emissive.getHex() && m.emissiveIntensity) f.color.add(m.emissive.clone().multiplyScalar(m.emissiveIntensity * 0.6));
      f.userData.outlineParameters = m.userData.outlineParameters || { thickness: 0.0032 }; flatMats.set(m, f); } return f; });
    o.material = Array.isArray(o.material) ? nm : nm[0]; }); }
  // v1.16 extra camera angles: extreme close-up, medium, full body, push in, pull out, pan, follow, dutch tilt, handheld, low / high angle
  const ALIAS = { dolly_in: 'push', dolly_out: 'pull', tracking: 'follow', top_down: 'high', top: 'high', tilt: 'tilt_up' };
  const EXTRA = new Set(['ecu', 'medium', 'full', 'push', 'pull', 'pan', 'follow', 'dutch', 'handheld', 'low', 'high', 'static', 'tilt_up', 'tilt_down', 'truck', 'orbit', 'aerial_orbit', 'crane_up', 'crane_down', 'crash_zoom', 'dolly_zoom', 'whip_pan', 'fpv', 'rack_focus', 'bullet_time', 'pov', 'selfie', 'spiral', 'side_tracking', 's_curve', 'reverse_tracking', 'arc', 'free', 'snap_zoom_out', 'yoyo', 'focus_pull', 'split_diopter', 'insert', 'silhouette', 'mirror', 'window', 'dolly_in', 'dolly_out', 'tracking', 'top_down', 'top', 'tilt']);
  function extraCam(s0, vis, st, t, sc) { if (!EXTRA.has(s0.type)) return null; const s = ALIAS[s0.type] ? { ...s0, type: ALIAS[s0.type] } : s0; const who = s.char && vis.includes(s.char) ? s.char : vis[0]; const k = s.t1 > s.t0 ? sm(s.t0, s.t1, t) : 0; let zoom = 1, cx = AR / 2, cy = 0.5, roll = 0;
    const hp = who ? headPos(actors[who]) : null; const fy = who ? (st[who].feetY ?? 0.8) : 0.8; const fullC = hp ? (hp.y + (1 - fy)) / 2 : 0.5;
    if (s.type === 'ecu' && hp) { zoom = 3.6; cx = hp.x; cy = hp.y - 0.02; }
    else if (s.type === 'medium' && hp) { zoom = 1.5; cx = hp.x; cy = hp.y - 0.17; }
    else if (s.type === 'full' && hp) { zoom = 1.22; cx = hp.x; cy = fullC; }
    else if (s.type === 'push') { zoom = lerp(1.05, hp ? 2.2 : 1.5, k); cx = hp ? lerp(AR / 2, hp.x, k) : AR / 2; cy = hp ? lerp(0.5, hp.y - 0.08, k) : 0.5; }
    else if (s.type === 'pull') { zoom = lerp(hp ? 2.2 : 1.5, 1.02, k); cx = hp ? lerp(hp.x, AR / 2, k) : AR / 2; cy = hp ? lerp(hp.y - 0.08, 0.5, k) : 0.5; }
    else if (s.type === 'pan') { zoom = 1.45; const hw = AR / 2 / zoom; const dir = s.dir === 'left' ? -1 : 1; cx = dir > 0 ? lerp(hw, AR - hw, k) : lerp(AR - hw, hw, k); cy = 0.5; }
    else if (s.type === 'follow' && hp) { zoom = 1.55; cx = hp.x; cy = hp.y - 0.14; }
    else if (s.type === 'dutch') { zoom = hp ? 1.6 : 1.25; cx = hp ? hp.x : AR / 2; cy = hp ? hp.y - 0.12 : 0.5; roll = 0.13 * (s.dir === 'left' ? -1 : 1); }
    else if (s.type === 'handheld') { zoom = hp ? 1.45 : 1.12; cx = (hp ? hp.x : AR / 2) + Math.sin(t * 1.7) * 0.012 + Math.sin(t * 4.3) * 0.004; cy = (hp ? hp.y - 0.15 : 0.5) + Math.sin(t * 2.3) * 0.008; roll = Math.sin(t * 1.3) * 0.012; }
    else if (s.type === 'low' && hp) { zoom = 1.45; cx = hp.x; cy = hp.y - 0.04; roll = 0.0; } // the person looks tall: frame from the feet up, head near the top
    else if (s.type === 'high' && hp) { zoom = 1.45; cx = hp.x; cy = (1 - fy) + 0.12; } // looking down: more floor, head lower in the frame
    // ---- v1.18 camera moves ----
    else if (s.type === 'static') { zoom = 1; cx = AR / 2; cy = 0.5; }
    else if ((s.type === 'tilt_up' || s.type === 'tilt_down') && hp) { zoom = 1.75; cx = hp.x; const feet = (1 - fy) + 0.13, head = hp.y - 0.05; const kk = s.type === 'tilt_up' ? k : 1 - k; cy = lerp(feet, head, kk); }
    else if (s.type === 'truck') { zoom = 1.35; const hw = AR / 2 / zoom; const dir = s.dir === 'left' ? -1 : 1; const mid = hp ? hp.x : AR / 2; cx = Math.min(AR - hw, Math.max(hw, mid + dir * lerp(-0.18, 0.18, k))); cy = hp ? hp.y - 0.16 : 0.5; }
    else if ((s.type === 'orbit' || s.type === 'arc' || s.type === 'bullet_time') && hp) { const a = (s.type === 'bullet_time' ? 0.5 : 1) * Math.PI * 2 * k; zoom = s.type === 'bullet_time' ? 2.0 : 1.65 + Math.sin(a) * 0.12; cx = hp.x + Math.sin(a) * 0.06; cy = hp.y - 0.13 + Math.cos(a) * 0.01; }
    else if (s.type === 'aerial_orbit') { const a = Math.PI * 2 * k; zoom = 1.12; cx = AR / 2 + Math.sin(a) * 0.08; cy = 0.56 + Math.cos(a) * 0.02; }
    else if (s.type === 'crane_up' || s.type === 'crane_down') { const kk = s.type === 'crane_up' ? k : 1 - k; zoom = lerp(1.85, 1.0, kk); cx = hp ? lerp(hp.x, AR / 2, kk) : AR / 2; cy = hp ? lerp((1 - fy) + 0.16, 0.5, kk) : 0.5; }
    else if (s.type === 'crash_zoom') { const kk = sm(s.t0, s.t0 + 0.3, t); zoom = lerp(1.05, hp ? 3.3 : 2, kk); cx = hp ? lerp(AR / 2, hp.x, kk) : AR / 2; cy = hp ? lerp(0.5, hp.y - 0.03, kk) : 0.5; }
    else if (s.type === 'dolly_zoom' && hp) { zoom = 1.9; cx = hp.x; cy = hp.y - 0.1; } // the background stretches (see renderAt)
    else if (s.type === 'whip_pan') { const kk = sm(s.t0, s.t0 + 0.35, t); zoom = 1.6; const tx = hp ? hp.x : AR / 2; const from = (s.dir === 'left' ? 1 : -1) * 0.9 + tx; cx = lerp(from, tx, kk); cy = hp ? hp.y - 0.14 : 0.5; }
    else if (s.type === 'fpv') { zoom = lerp(1.0, hp ? 2.6 : 2, k * k); cx = hp ? lerp(AR / 2, hp.x, k) + Math.sin(t * 2.2) * 0.02 : AR / 2; cy = hp ? lerp(0.62, hp.y - 0.08, k) : 0.5; }
    else if (s.type === 'rack_focus' && hp) { zoom = 1.6; cx = hp.x; cy = hp.y - 0.14; } // the focus pull is a blur in the compositor
    else if (s.type === 'pov') { const tgt = (s.listener && vis.includes(s.listener) ? s.listener : vis.filter((x) => x !== who).sort((p_, q) => Math.abs(st[p_].x - st[who]?.x) - Math.abs(st[q].x - st[who]?.x))[0]) || who; if (!tgt) return null; const tp = headPos(actors[tgt]); zoom = 2.1; cx = tp.x + Math.sin(t * 1.4) * 0.008; cy = tp.y - 0.07 + Math.sin(t * 2.1) * 0.006; }
    else if (s.type === 'selfie' && hp) { zoom = 2.1; cx = hp.x + Math.sin(t * 1.6) * 0.01; cy = hp.y - 0.09 + Math.sin(t * 2.4) * 0.007; }
    else if (s.type === 'spiral') { zoom = lerp(1.1, hp ? 2.5 : 1.8, k); cx = hp ? lerp(AR / 2, hp.x, k) : AR / 2; cy = hp ? lerp(0.5, hp.y - 0.08, k) : 0.5; }
    else if (s.type === 'side_tracking' && hp) { zoom = 1.5; cx = hp.x + 0.12 * (s.dir === 'left' ? -1 : 1); cy = hp.y - 0.15; }
    else if (s.type === 's_curve' && hp) { zoom = 1.5 + Math.sin(k * Math.PI * 2) * 0.15; cx = hp.x + Math.sin(k * Math.PI * 2) * 0.07; cy = hp.y - 0.15; }
    else if (s.type === 'free' && hp) { zoom = Math.max(1, Math.min(3.5, 4.5 / Math.max(1.2, Number(s.dist) || 3))); cx = hp.x; cy = hp.y - 0.06 - 0.25 / zoom; }
    else if (s.type === 'snap_zoom_out') { const kk = sm(s.t0, s.t0 + 0.3, t); zoom = lerp(hp ? 3.3 : 2, 1.0, kk); cx = hp ? lerp(hp.x, AR / 2, kk) : AR / 2; cy = hp ? lerp(hp.y - 0.03, 0.5, kk) : 0.5; }
    else if (s.type === 'yoyo') { const z = Math.sin(k * Math.PI); zoom = lerp(1.05, hp ? 2.8 : 1.8, z); cx = hp ? lerp(AR / 2, hp.x, z) : AR / 2; cy = hp ? lerp(0.5, hp.y - 0.05, z) : 0.5; }
    else if ((s.type === 'focus_pull' || s.type === 'split_diopter') && hp) { const other = (s.listener && vis.includes(s.listener) ? s.listener : vis.filter((x) => x !== who).sort((p_, q) => Math.abs(st[p_].x - st[who].x) - Math.abs(st[q].x - st[who].x))[0]); const ho = other ? headPos(actors[other]) : hp;
      if (s.type === 'split_diopter') { zoom = 1.45; cx = (hp.x + ho.x) / 2; cy = (hp.y + ho.y) / 2 - 0.12; } else { const kk = sm(0.42, 0.58, k); zoom = 1.75; cx = lerp(hp.x, ho.x, kk); cy = lerp(hp.y, ho.y, kk) - 0.12; } }
    else if (s.type === 'insert' && hp) { const l = handPos(actors[who], 'Left'), r = handPos(actors[who], 'Right'); const hx = r.y > l.y ? r : l; zoom = 3.0; cx = hx.x; cy = hx.y + 0.02; }
    else if ((s.type === 'silhouette' || s.type === 'mirror') && hp) { zoom = 1.55; cx = hp.x; cy = hp.y - 0.16; }
    else if (s.type === 'window') { zoom = hp ? 1.35 : 1.1; cx = hp ? hp.x : AR / 2; cy = hp ? hp.y - 0.2 : 0.5; }
    else if (s.type === 'reverse_tracking' && hp) { zoom = lerp(1.95, 1.45, k); cx = hp.x; cy = hp.y - 0.13; }
    else return null;
    return { zoom, cx, cy, roll }; }
  // where the camera of a simple shot looks (for smooth moves)
  function camOf(s, vis, st, t, sc) { let zoom = 1 + 0.04 * sm(sc.start, sc.end ?? sc.start + 20, t), cx = AR / 2, cy = 0.5;
    if (s.char && vis.includes(s.char)) { const hp = headPos(actors[s.char]);
      if (s.type === 'speaker') { zoom = 1.75; cx = hp.x; cy = hp.y - 0.12; }
      else if (s.type === 'two') { const o = s.listener && s.listener !== s.char && vis.includes(s.listener) ? s.listener : vis.filter((x) => x !== s.char).sort((p_, q) => Math.abs(st[p_].x - st[s.char].x) - Math.abs(st[q].x - st[s.char].x))[0]; const ho = o ? headPos(actors[o]) : hp; zoom = 1.35; cx = (hp.x + ho.x) / 2; cy = (hp.y + ho.y) / 2 - 0.15; { const top_ = Math.max(hp.y, ho.y) + 0.08; if (cy + 0.5 / zoom < top_) cy = top_ - 0.5 / zoom; } } /* v1.70.1 one of them higher up (stairs): keep both heads in the picture */
      else if (['ots', 'cu', 'react'].includes(s.type)) { const lid = s.listener && vis.includes(s.listener) && Math.abs(st[s.listener].x - st[s.char].x) <= 0.36 ? s.listener : null;
        if (s.type === 'ots' && lid) { const ho = headPos(actors[lid]); zoom = 1.75; cx = hp.x * 0.62 + ho.x * 0.38; cy = Math.max(hp.y, ho.y) - 0.13; } else { zoom = 2.3; cx = hp.x; cy = hp.y - 0.07; } } }
    const ex = extraCam(s, vis, st, t, sc); if (ex) return ex;
    return { zoom, cx, cy }; }
  function renderAt(t) {
    if (tl.flat) flattenScene();
    const sc = sceneAt(t); const p = planOf(sc); const b = p.b; const tex = bgTex[BGI(sc)] || null; if (bgMat.map !== tex && !(curLayer && curLayer.id === BGI(sc) && bgMat.map === curLayer.tex[0])) { bgMat.map = tex; bgMat.needsUpdate = true; }
    const S = stateAt(sc, t); if (VIEW) { const vx = vcamX(sc, S, t); if (vx != null) VIEW.x = vx; }
    if (tex) { const f = fit[BGI(sc)]; tex.offset.x = f.ox + S.scroll * f.rx; }
    drawFore(sc);
    for (const [id, g] of Object.entries(coverGroups)) g.visible = id === BGI(sc);
    let vz = 1; if (!tl._forceWide) { let s_ = null; for (const x of autoShots(tl)) if (t >= x.t0 && t < x.t1) s_ = x; for (const x of tl.edits?.cams || []) if (t >= x.t0 && t < x.t1) s_ = x; if (s_?.type === 'dolly_zoom') vz = 1 + 0.45 * sm(s_.t0, s_.t1, t); }
    { const e0 = bgEdit(sc); const e = vz !== 1 ? { z: (e0?.z || 1) * vz, dx: e0?.dx || 0, dy: e0?.dy || 0 } : e0; const g = coverGroups[BGI(sc)]; bgFill.visible = !!(e && (e.z < 0.999 || e.dx || e.dy)) && !!bgMat.map; if (bgFill.visible && bgFillMat.map !== bgMat.map) { bgFillMat.map = bgMat.map; bgFillMat.needsUpdate = true; } if (e) { bg.scale.set(e.z, e.z, 1); bg.position.set(AR / 2 + e.dx * AR, 0.5 - e.dy, -100); if (g) { g.scale.set(e.z, e.z, 1); g.position.set((AR / 2) * (1 - e.z) + e.dx * AR, 0.5 * (1 - e.z) - e.dy, 0); } } else { bg.scale.set(1, 1, 1); bg.position.set(AR / 2, 0.5, -100); if (g) { g.scale.set(1, 1, 1); g.position.set(0, 0, 0); } } } /* editor: background zoom / move */
    { const g_ = coverGroups[BGI(sc)]; if (g_ && S.scroll) g_.position.x -= S.scroll * AR * bg.scale.x; } /* v1.62 front cut-outs (logs, bushes) slide with the background when the world scrolls */
    const LR = lives[BGI(sc)]; let roomDark = 0, lrCh = false; if (LR) { let sw = LR.sw.get(sc); if (!sw) { sw = roomSwitches(tl.backgrounds[BGI(sc)].builder, p.ev); LR.sw.set(sc, sw); } const st = roomStateAt(null, sw, t, sc.start); st.doors = S.FX.doors || {}; roomDark = 1 - st.lights; if (LR.R.update(st)) { lrCh = true; for (const x of LR.tex) x.needsUpdate = true; } } /* v1.54.57 the room moves */
    curLayer = layerFor(sc, S, t, lrCh); { const want = curLayer ? curLayer.tex[0] : tex; if (bgMat.map !== want) { bgMat.map = want; bgMat.needsUpdate = true; } } /* v1.54.59 decor + crowd */
    for (const Q of quilts) { if (Q.id !== BGI(sc)) { Q.q.visible = false; continue; } const c = Object.values(S.C).find((o) => o.visible && o.anchor?.type === 'bed' && o.anchor.i === Q.i && o.lie > 0.3); Q.q.visible = !!c; if (c) { Q.q.material.opacity = sm(0.3, 0.85, c.lie); Q.q.material.color.setScalar(1 - 0.55 * roomDark); } }
    let tint = TINT[sc.time_of_day] || TINT.day; if (roomDark > 0.01) { const c0 = new THREE.Color(tint[0]).lerp(new THREE.Color(sc.time_of_day === 'night' ? 0x39405c : 0x8a90a8), roomDark); tint = [c0.getHex(), tint[1] * (1 - 0.45 * roomDark), tint[2] * (1 - 0.5 * roomDark)]; } /* lights off: the people get darker too */ hemi.color.set(tint[0]); hemi.intensity = tint[1]; key.color.set(tint[0]); key.intensity = tint[2]; for (const a_ of Object.values(actors)) if (a_?.flat && a_._tint !== tint[0]) { a_._tint = tint[0]; const tc = new THREE.Color(0xffffff).lerp(new THREE.Color(tint[0]), 0.4); a_.o.traverse((o) => { const m = o.material; if (!o.isMesh || !m?.color || m.isSpriteMaterial) return; m.userData.c0 ??= m.color.clone(); m.color.copy(m.userData.c0).multiply(tc); }); } /* v1.54.16 flat people take the scene's light colour (evening warm, night blue) */
    const line = lineAt(t);
    // vehicles
    vfx.forEach((p_) => (p_.visible = false)); const IN = S.inside; inCv.forEach((o, i) => { o.m.visible = !!IN; if (IN) o.m.position.set(AR / 2, 0.5 + (IN.moving ? Math.abs(Math.sin(t * 17)) * 0.002 : 0), i ? 30 : 20); });
    if (IN) drawInside(IN, t, vehicles[IN.key]?.bodyCol || '#c0392b', vehicles[IN.key]?.type);
    for (const [k, m] of Object.entries(vehicles)) { const v = S.V[k]; m.group.visible = !!(v && v.visible) && !IN; if (!m.group.visible) continue;
      m.group.rotation.x = 0; m.group.rotation.y = 0; const fy = rowY(b, v.row); const s = (heightAt(b, fy) / 1.7) * VSCALE; m.group.scale.setScalar(s); m.group.position.set(v.x * AR, 1 - fy + (v.alt || 0) + (m.floatY || 0) * s + (v.bob && !m.floatY && !m.air ? Math.abs(Math.sin(t * 17 + k.length)) * 0.004 : 0), zOf(fy) - 0.4); if (v.fly) { const ss = s * 0.22; m.group.scale.setScalar(ss); m.group.position.set(-0.4 * AR + v.fly.k * 2.0 * AR, 0.74 + Math.sin(v.fly.k * 3) * 0.02, 4); } m.set(t, { spin: v.spin, door: v.door, siren: v.siren, moving: v.bob ? 1 : 0, brake: v.brake || 0, blink: v.blink || 0, pitch: v.pitch || 0, night: sc.time_of_day === 'night' });
      if (v.bob && !m.air && !v.fly && m.type !== 'train' && m.type !== 'boat' && m.type !== 'horse' && m.type !== 'cycle') { const rear = v.x * AR - (m.rear ?? m.len / 2) * s, gy = 1 - fy, z0 = zOf(fy) - 0.4 + (m.len ? 0.5 : 0) * s; /* puffs (6) and lines (4) */
        for (let i = 0; i < 6; i++) { const p_ = vfx[i]; const life = (t * 1.6 + i / 6) % 1; p_.visible = true; const r_ = (0.12 + life * 0.35) * s; p_.scale.set(r_, r_ * 0.8, 1); p_.position.set(rear + 0.25 * s - life * 0.9 * s, gy + (0.12 + life * 0.25 + (i % 2) * 0.05) * s, z0 + 0.02 * i); p_.material.opacity = 0.55 * (1 - life); }
        for (let i = 0; i < 4; i++) { const p_ = vfx[6 + i]; const life = (t * 2.3 + i * 0.27) % 1; p_.visible = true; p_.scale.set((0.5 + 0.4 * (i % 2)) * s, 0.5 * s, 1); p_.position.set(rear - (0.3 + life * 1.1) * s, gy + (0.55 + i * 0.28) * s, z0 + 0.03); p_.material.opacity = 0.7 * Math.sin(Math.PI * life); } } }
    // characters
    for (const id of Object.keys(actors)) holders[id].h.visible = false;
    for (const id of Object.keys(variants)) { const want = variants[id][sc.index] || baseActor[id]; if (actors[id] !== want) { actors[id].o.visible = false; actors[id] = want; } }
    const st = S.C; const vis = []; const yawOf = {}; const ppOf = {};
    for (const [id, c] of Object.entries(st)) {
      if (!holders[id] || !actors[id]) continue; const { h, pivot, sh, clip } = holders[id]; const a = actors[id]; clip.constant = 1e5;
      let show = c.visible; let px, py, pz, sc_;
      if (c.inV && S.V[c.inV.key]) { const v = S.V[c.inV.key], m = vehicles[c.inV.key]; show = v.visible && (c.visible || c.inK > 0 || true); const fy = rowY(b, v.row); const s = (heightAt(b, fy) / 1.7) * VSCALE; const seat = m.seats[Math.min(c.inV.seat, m.seats.length - 1)];
        const dX = v.x * AR + (c.inK < 1 ? (doorWorld(m, c.inV.seat) * (1 - c.inK) + seat[0] * c.inK) : seat[0]) * s; px = dX; py = 1 - fy + (seat[1] - 0.5) * s * c.inK + (v.bob ? Math.abs(Math.sin(t * 17 + c.inV.key.length)) * 0.004 : 0); pz = zOf(fy) - 0.4 + lerp(1.1, -0.05, sm(0, 0.2, c.inK)) * s; sc_ = lerp(heightAt(b, fy) / 1.7, s, sm(0, 0.6, c.inK)); c.face = 1; c.sit = sm(0, 0.55, c.inK); if (c.inK < 1) py -= Math.sin(Math.PI * c.inK) * 0.32 * s; /* ducks under the roof while getting in */ { const ch_ = tl.story.characters.find((z) => z.id === id); if (tl.flat && !tl.bean && ch_ && !isStickCh(tl, ch_) && ch_.look_style !== 'bean') py += 0.28 * s * c.inK; } /* flat people: big head, short body - sit higher so shoulders show */ /* v1.60 getting in: behind the body (door) at once, so the legs never hang over the car, and the size changes smoothly */ c.walk = 0; sh.visible = false;
        if (c.inK > 0.98) c.visible = true; if (v.alt) py += v.alt; if (v.fly) show = false;
        if (m.sitPose) { py = 1 - fy + (m.floatY || 0) * s + (seat[1] - 0.5) * s * c.inK; pz = zOf(fy) - 0.4 + lerp(0.6, 0, c.inK) * s; c.sit = c.inK; c.ride = 0; if (v.bob && c.inV.seat === 0) c._g = { name: 'row', k: 1 }; clip.constant = -(1 - fy + (m.floatY || 0) * s + 0.12 * s); }
        else if (m.open) { // riders sit on top: no clipping; hips on the seat, ride pose
          const hip = a.hipY * (s * 1.7 * (a.height / 1.7) / a.height) * 0.94; py = 1 - fy + lerp(0, seat[1] * s - hip, c.inK) + (v.bob ? Math.abs(Math.sin(t * 17)) * 0.004 : 0); pz = zOf(fy) - 0.4 + lerp(0.6, m.type === 'horse' ? 0.05 : 0.32, c.inK) * s; /* v1.64 the rider sits astride, in front of the bike's side, so the legs and feet on the footpegs show */ c.sit = 0; c.ride = c.inK; c.pillion = c.inV.seat > 0; c.rideType = m.type;
        } else clip.constant = -(1 - fy + (v.alt || 0) + (m.floor ?? 0.36) * s); }
      else { const fy = c.feetY ?? rowY(b, c.row); sc_ = c.anchor && c.anchor.type === 'bed' ? (c.anchor.quilt ? heightAt(b, b.groundNear) / 1.7 : ((c.anchor.w || 0.3) * AR * 0.8) / 1.7) : heightAt(b, fy) / 1.7; /* a built bed: the sleeper keeps their own size */ px = c.x * AR; py = 1 - fy; pz = zOf(fy); sh.visible = c.lie < 0.5; c._slopeLean = 0; if (!c.lie && !c.swim && !c.climbed && !(c.sit > 0.05)) { const L_ = stairLift(sc, b, c.x, c.row); if (L_) { py += L_.lift; const mv_ = Math.min(1, (c.walk || 0) + (c.run || 0)); if (L_.on && mv_ > 0.05) c._slopeLean = ((c.face || 1) * L_.up > 0 ? 0.13 : -0.06) * mv_; } } /* v1.70 on stairs / a slope */ const pa = POS(sc)?.[id]; if (pa && c.sit > 0.05 && !c.lie) { const u = sc_ * 1.7 * Math.min(1, c.sit); px += (Number(pa.sdx) || 0) * u * (c.face || 1); py += (Number(pa.sdy) || 0) * u; } } /* v1.54.29 seat adjust: forward / back, up / down */
      if (S.inside && c.inV && c.inV.key === S.inside.key) { const sn = c.inV.seat; const ch_ = tl.story.characters.find((z) => z.id === id); const kind_ = tl.bean || ch_?.look_style === 'bean' ? 'bean' : ch_ && isStickCh(tl, ch_) ? 'stick' : 'flat'; const [ks, ky] = { stick: [0.48, -0.06], flat: [0.5, 0.06], bean: [0.33, 0.17] }[kind_]; /* each style has its own body: keep the face above the wheel, under the roof */
        px = AR * (sn === 0 ? 0.435 : 0.565); sc_ = ks; py = ky + (S.inside.moving ? Math.abs(Math.sin(t * 17 + sn)) * 0.003 + Math.sin(t * 1.3 + sn) * 0.002 : 0); pz = 25 + sn * 0.01; clip.constant = 1e5; sh.visible = false; c.sit = 0; show = true; } else if (S.inside) show = false; /* v1.62 inside the car */
      if (c.swim && !c.inV) { py -= 0.02 * sc_ * 1.7; if (sc.weather !== 'underwater') clip.constant = -(py + 0.13 * sc_); else py += 0.12; }
      if (c.jump) py += c.jump * 0.05 * sc_ * 1.7; if (S.FX.moving && !c.walk) py += Math.abs(Math.sin(t * 9 + px * 7)) * 0.0025;
      if (sc.weather === 'underwater' && !c.inV) { py += 0.01 + Math.sin(t * 1.3 + px * 5) * 0.006; }
      const sf = showFx(sc, id, t); if (sf && !sf.on) show = false;
      if (!show) continue; h.visible = true; vis.push(id);
      const childK = a.height / 1.7; h.scale.setScalar((sc_ * 1.7 * childK) / a.height); const wk = Number(a.ch?.width) || 1; if (wk !== 1) h.scale.x *= Math.max(0.7, Math.min(1.4, wk)); const lay = Number(tl.edits?.layer?.[sc.index]?.[id]) || 0; h.position.set(px, py, pz + lay * 3 + (sc.cast.indexOf(id) % 8) * 0.004); /* tiny fixed order so people at the same depth never flicker */ h.rotation.y = 0;
      { const k = sf ? sf.k : 1; setAlpha(a, (sf && (sf.fx === 'fade' || sf.fx === 'spin') ? k : 1) * (c.fade > 0 ? Math.max(0, 1 - c.fade) : 1)); /* v1.54.57 c.fade: going through a door */ if (sf && k < 1) { if (sf.fx === 'pop') { const e = k < 1 ? 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2) : 1; h.scale.multiplyScalar(Math.max(0.01, e)); } if (sf.fx === 'spin') { h.scale.x *= Math.cos((1 - k) * Math.PI * 3); h.scale.y *= 0.4 + 0.6 * k; } } sh.material = shadowMat; sh.scale.set(k, 0.45 * k, 1); }
      // lying down: roll the body flat, head towards the left
      pivot.rotation.z = c.swim ? -c.face * Math.PI / 2 * 0.92 : c.lie * Math.PI / 2; pivot.position.set(c.swim ? -c.face * 0.8 : c.lie * 0.85, c.swim ? 0.15 : c.lie * 0.12, 0);
    }
    // animals
    for (const [k, m] of Object.entries(animals)) { const a = S.A[k]; m.group.visible = !!(a && a.visible); if (!m.group.visible) continue; const fy = rowY(b, a.row); const sc2 = heightAt(b, fy) / 1.7;
      m.group.scale.setScalar(sc2); m.group.position.set(a.x * AR, 1 - fy, zOf(fy) + 0.05); m.group.rotation.y = a.face > 0 ? -0.3 : Math.PI + 0.3; if (m.flat) { m.group.rotation.y = 0; m.group.scale.set(sc2 * a.face, sc2, sc2); } m.set(t, { phase: a.leash ? (a.dist || 0) * 9 : t * (a.run ? 12 : 7), moving: a.move, run: a.run, head: a.head, act: a.act }); }
    // crowd people in the back rows (they face the camera)
    extras.forEach((e, i) => { const on = !!S.crowd.mood && i < S.crowd.count; e.group.visible = on; if (!on) return; const n = S.crowd.count; const row = 0.72 + (i % 2) * 0.28; const fy = rowY(b, row);
      const walk = S.crowd.mood === 'walk'; const dir = e.flat && walk && i % 2 ? -1 : 1; const spd = (tl.flat ? 0.05 : 0.03) * (1 + (i % 3) * 0.12); let x = ((i + 0.5) / n) * 0.94 + 0.03 + (walk ? dir * ((t * spd) % 1.1) : 0); let fy2 = fy, qd = 1;
      const ctr = S.crowd.mood === 'queue' ? p.ms.find((m) => m.type === 'counter') : null; if (ctr) { qd = ctr.x > 0.5 ? 1 : -1; x = ctr.x - qd * ((ctr.w || 0.2) / 2 + 0.05 + i * (tl.bean ? 0.1 : 0.075)); fy2 = b.groundNear - 0.03 - (i % 2) * 0.015; }
      const sc2 = heightAt(b, fy2) / 1.7;
      e.group.scale.setScalar(sc2); e.group.position.set((((x % 1.1) + 1.1) % 1.1) * AR, 1 - fy2, zOf(fy2) - 0.2); e.group.rotation.y = e.flat ? 0 : walk ? 0 : -Math.PI / 2 + Math.sin(i) * 0.25; e.set(t, e.flat && walk ? { mood: 'walk', dir, dist: (t * spd * AR) / Math.max(0.05, sc2) } : e.flat && ctr ? { mood: 'queue', dir: qd } : S.crowd.mood); });
    // baraat: groom's safa + confetti
    confetti.forEach((m, i) => { m.visible = !!(S.baraat && S.baraat.active); if (!m.visible) return; const y = 1.05 - (((t * (0.09 + (i % 5) * 0.012)) + i * 0.137) % 1.15); m.position.x = ((i * 0.618) % 1) * AR + Math.sin(t * 1.7 + i) * 0.02; m.position.y = y; m.rotation.set(t * 2 + i, t * 3 + i * 0.5, 0); });
    // talk / look / gestures
    flatState = { vis, st, cups: [], tableCups: [], leash: null, served: p.ev.some((e) => e.kind === 'give' && CUP.test(e.item || '')) }; st_ = (id) => st[id] || {};
    const LIFE = tl.edits?.life || {}; let lastLine = null; for (const x of tl.lines) if (x.scene === sc.index && x.start <= t) lastLine = x;
    // v1.47 pair moves on the stage: both turn side-on to each other; handshake partners / the attacker step to the right distance
    const mvNow = evOf(sc).filter((e) => e.kind === 'gesture' && isMove(e.name) && t >= e.t0 && t < e.t1); const pairK = {};
    for (const e of mvNow) { if (!e.target || !vis.includes(e.char) || !vis.includes(e.target) || actors[e.char].flat || actors[e.target].flat) continue; const f = Math.min(0.35, (e.t1 - e.t0) / 4); const k = sm(e.t0, e.t0 + f, t) * (1 - sm(e.t1 - f, e.t1, t));
      const A = st[e.char], B = st[e.target]; pairK[e.char] = { k: Math.max(k, pairK[e.char]?.k || 0), face: B.x > A.x ? 1 : -1 }; pairK[e.target] = { k: Math.max(k, pairK[e.target]?.k || 0), face: A.x > B.x ? 1 : -1 };
      if (e._x) continue; const meta = MV.metaOf(e.name.slice(3)); const kind = meta && MV.pairKind(meta.name); if (kind !== 'meet' && kind !== 'strike') continue;
      const hA = holders[e.char].h, hB = holders[e.target].h, a_ = actors[e.char], b_ = actors[e.target]; const dir = hB.position.x > hA.position.x ? 1 : -1;
      if (kind === 'meet') { const need = (meta.rh?.f ?? 0.45) * a_.hipY * hA.scale.y + (meta.rh?.f ?? 0.45) * b_.hipY * hB.scale.y; const M = (hA.position.x + hB.position.x) / 2; hA.position.x += (M - dir * need / 2 - hA.position.x) * k; hB.position.x += (M + dir * need / 2 - hB.position.x) * k; }
      else { const need = (meta.hit?.f ?? 0.6) * a_.hipY * hA.scale.y + 0.12 * b_.hipY * hB.scale.y; hA.position.x += (hB.position.x - dir * need - hA.position.x) * k; } }
    for (const id of Object.keys(actors)) if (!vis.includes(id)) MV.placeProps(id, actors[id], null);
    for (const id of vis) {
      const c = st[id]; const a = actors[id]; const speaking = line && line.char === id;
      const others = vis.filter((x) => x !== id);
      const lookId = c.grab || (line && line.char !== id && vis.includes(line.char) ? line.char : lastLine && lastLine.char !== id && vis.includes(lastLine.char) ? lastLine.char : others[0]);
      let seatLock = false; if (c.sit > 0.5 && c.anchor && c.anchor.type === 'seat' && c.anchor.face) { c.face = c.anchor.face; seatLock = true; } else if (c.sit > 0.5 && c.anchor && c.anchor.type === 'seat') { const mate = vis.filter((o) => o !== id && st[o].sit > 0.5 && st[o].anchor && st[o].anchor.type === 'seat').sort((p_, q) => Math.abs(st[p_].x - c.x) - Math.abs(st[q].x - c.x))[0]; if (mate && Math.abs(st[mate].x - c.x) < 0.4) { c.face = st[mate].x > c.x ? 1 : -1; seatLock = true; } } // people at a table face each other
      if (!seatLock && !c.walk && !c.run && !c.inV && lookId && !c.lie && !c.swim && !c.frontal && !c.keepFace) c.face = st[lookId].x > c.x ? 1 : -1;
      let lookTurn = null; if (!seatLock && !c.walk && !c.run && !c.inV && lookId && !c.lie && !c.swim && !c.frontal && !c.keepFace && !c.grab && !(c._turnOut && t - c._turnOut.t1 < 0.4)) { /* v1.54.36 turning to look at the next speaker is smooth (0.35 s), not a flip */
        const lookAtT = (tt) => { const ln = lineAt(tt); let ll = null; for (const x of tl.lines) if (x.scene === sc.index && x.start <= tt) ll = x; return ln && ln.char !== id && vis.includes(ln.char) ? ln.char : ll && ll.char !== id && vis.includes(ll.char) ? ll.char : others[0]; };
        let ts = null; for (const x of tl.lines) { if (x.scene !== sc.index) continue; for (const b_ of [x.start, x.end]) if (b_ <= t && b_ > t - 0.35 && b_ > sc.start + 0.05 && (ts == null || b_ > ts)) ts = b_; }
        if (ts != null) { const pid = lookAtT(ts - 0.01); if (pid && st[pid] && pid !== id) { const pf = st[pid].x > c.x ? 1 : -1; if (pf !== c.face) lookTurn = { from: pf, q: (t - ts) / 0.35 }; } } }
      const frontal = c.frontal ? 0.15 : c.anchor && (c.anchor.type === 'judge' || c.anchor.type === 'desk' || c.anchor.type === 'board') ? 0.4 : 1;
      if (pairK[id]?.k > 0.5) c.face = pairK[id].face;
      let yaw = c.swim ? c.face * Math.PI / 2 : c.lie || c.getUp > 0 ? Math.PI / 2 : (c.walk || c.run) && !c.inV ? c.face * 1.4 : c.inV ? (c.ride ? Math.PI / 2 - 0.35 : 1.3) : c.face * FACE * frontal;
      if (pairK[id] && !a.flat) yaw += (pairK[id].face * Math.PI / 2 - yaw) * pairK[id].k;
      c._turning = 0; { const ez = (q) => q * q * (3 - 2 * q); if ((c.walk || c.run) && c._turnIn && !c.inV && !c.swim) { const rv_ = tl.stick && Math.abs(c._turnIn.from) > 0.45 && Math.sign(c._turnIn.from) !== Math.sign(yaw); const q = (t - c._turnIn.t0) / (rv_ ? 0.56 : 0.4); if (q < 1) { let fr_ = c._turnIn.from; { const TF_ = tl.edits?.talkFace?.[sc.index] || (tl.stick ? 'cam' : 'each'); if (TF_ === 'cam') { const t0_ = c._turnIn.t0; let tc_ = 0; for (const x of tl.lines) { if (x.scene !== sc.index || x.char !== id || x.start > t0_ + 0.3 || x.end < t0_ - 0.6) continue; tc_ = Math.max(tc_, ez(Math.max(0, Math.min(1, (t0_ - x.start + 0.15) / 0.4))) * (1 - ez(Math.max(0, Math.min(1, (t0_ - x.end - 0.1) / 0.45))))); } if (tc_ > 0) fr_ = lerp(fr_, Math.sign(fr_ || 1) * 0.12, tc_); } } /* v1.69.1 a walk that starts while talking to the camera turns from the front view, not from a side view first */ yaw = lerp(fr_, yaw, rv_ ? (q < 0.36 ? 0.5 * ez(Math.max(0, q) / 0.36) : q < 0.64 ? 0.5 : 0.5 + 0.5 * ez((q - 0.64) / 0.36)) : ez(Math.max(0, q))); c._turning = 1; /* v1.71 stickman turning round: stays a moment in the front view */ } } else if (!c.walk && !c.run && c._turnOut && !c.lie && !c.inV) { const q = (t - c._turnOut.t1) / 0.4; if (q < 1) { yaw = lerp(c._turnOut.from, yaw, ez(Math.max(0, q))); c._turning = 1; } } if (lookTurn && lookTurn.q < 1 && !c.walk && !c.run && !(pairK[id]?.k > 0.05)) { const e_ = ez(Math.max(0, lookTurn.q)); yaw = lerp(lookTurn.from * Math.abs(yaw), yaw, e_); c._turning = 1; } } /* v1.54.34 smooth turn: front → walking side, and back to front after the walk */
      let talkCam = 0; { const TF = tl.edits?.talkFace?.[sc.index] || (tl.stick ? 'cam' : 'each'); /* v1.55.2 the speaker turns to the camera while talking (smoothly in and out) */
        if (TF === 'cam' && !c.walk && !c.run && !c.inV && !c.lie && !c.swim && !c.back && !c.grab && !(pairK[id]?.k > 0.05)) { const ez = (q) => { q = Math.max(0, Math.min(1, q)); return q * q * (3 - 2 * q); };
          for (const x of tl.lines) { if (x.scene !== sc.index || x.char !== id || x.start > t + 0.3 || x.end < t - 0.6) continue; talkCam = Math.max(talkCam, ez((t - x.start + 0.15) / 0.4) * (1 - ez((t - x.end - 0.1) / 0.45))); }
          if (talkCam > 0) { yaw = lerp(yaw, (c.face || 1) * 0.12, talkCam); if (talkCam > 0.3) c._turning = 0; } } }
      const odo_ = a.flat ? odometer(id, t, S) : null; const odoD = odo_ ? odo_.d : null;
      if (odo_ && odo_.ok && !c.inV && !c.lie && !c.swim && !(c.sit > 0.5) && !c.climbed) { const v = odo_.v; // legs follow the real speed: no marching on the spot, no sliding
        if (v < 0.22) { if (c.walk || c.run) c._settle = Math.max(0, v / 0.22); c.walk = 0; c.run = 0; } else if (c.run || v > 2.6) { c.run = 1; c.walk = 0; } else { c.walk = 1; c.run = 0; } }
      let skid = 0, runIn = 0; if (odo_ && !c.inV && !c.lie && !c.swim && !(c.sit > 0.5)) { const R_ = (RUNM[id] ||= { fast: null, run0: null, t: -1 }); if (t < R_.t || t - R_.t > 0.3) { R_.fast = null; R_.run0 = null; } R_.t = t; /* v1.54.53 a fast stop skids (lean back, heel forward, dust); a run starts with a puff of dust */
        if (odo_.ok && odo_.v > 2.3) R_.fast = t; if (c.run) { if (R_.run0 == null) R_.run0 = t; runIn = t - R_.run0 < 0.4 ? 1 : 0; } else R_.run0 = null;
        if (!c.walk && !c.run && R_.fast != null && t - R_.fast < 0.45) skid = 1 - (t - R_.fast) / 0.48; }
      const pp = { slopeLean: c._slopeLean || 0, settle: c._settle || 0, turning: !!c._turning, turnK: c.turnK ?? null, life: LIFE, walkStyle: c.wstyle || null, visible: true, back: !!c.back, pos: V3(0, 0, 0), yaw: c.back ? 0 : yaw, lie: c.lie > 0.5, getUp: c.getUp || 0, walk: c.lie ? 0 : c.walk, run: c.lie ? 0 : c.run, sit: c.lie ? 0 : c.sit, drop: Math.max(0.2, a.hipY - 0.5), cuffed: c.cuffed, struggle: c.struggle, swim: c.swim, walkDist: a.flat ? odoD : c.walkDist ?? (c.run || c.walk ? t * 1.3 : null), ride: c.ride || 0, pillion: c.pillion, rideType: c.rideType, moving: !!(c.inV && S.V[c.inV.key]?.bob), jelly: jellyOf(sc, id, t), skid, runIn };
      pp.look = lookId && !c.lie && !c.frontal && talkCam < 0.5 ? headPos(actors[lookId]).clone() : null; pp.wind = sc.weather === 'wind' || sc.weather === 'storm' ? 1 : sc.weather === 'rain' || sc.weather === 'snow' ? 0.35 : 0;
      if (speaking) { const f = Math.floor((t - line.start) * 30); { const M_ = line.mouth, m0 = M_[f] || 0, mA = M_[f - 1] ?? m0, mB = M_[f + 1] ?? m0; pp.mouth = Math.min(1, (0.25 * mA + 0.5 * m0 + 0.25 * mB) * (a.flat ? 0.84 : 1)); } /* v1.69.1 calmer 2D mouth: no single-frame flapping, opens a little less wide */ pp.vw = line.vw?.[f] || 0; pp.vr = line.vr?.[f] || 0; pp.talk = c.walk || c.run || c.cuffed || c.inV || c.lie ? 0 : 0.5 * sm(line.start, line.start + 0.3, t) * (1 - sm(line.end - 0.3, line.end, t)); pp.emotion = line.emotion; pp.emph = emphAt(line, t); pp.tk = talkKind(line, t); if (/surprised|scared|shocked/.test(line.emotion || '')) pp.startle = startle(t - line.start); } /* v1.54.16 acting while speaking */
      else if (line && line.char !== id && vis.includes(line.char) && (LIFE.listen ?? 1) > 0 && !c.walk && !c.run && !c.lie) { const L_ = LIFE.listen ?? 1; const sd = hs01(id + '|' + line.id); let nod = 0; /* v1.31 listeners nod and react */
        if (L_ >= 0.5 && st[line.char] && t > line.start + 0.2 + sd * 0.3) pp.lookDir = st[line.char].x > c.x ? 'right' : 'left'; /* v1.69.4 listeners' eyes go to whoever is talking (a face edit still wins) */ for (let i = 0; i < 20; i++) { const ti = line.start + 0.7 + sd * 0.6 + i * (1.6 + sd); if (ti > line.end - 0.2) break; const q = (t - ti) / 0.45; if (q > 0 && q < 1) nod = Math.max(nod, Math.sin(Math.PI * q)); } pp.nod = nod * L_;
        const RE = { happy: 'happy', laugh: 'happy', sad: 'sad', angry: 'worried', scared: 'scared', surprised: 'surprised', worried: 'worried' }[line.emotion]; if (RE && L_ >= 0.5 && t > line.start + 0.5) pp.emotion = RE; if (L_ >= 0.5 && /surprised|scared|shocked/.test(line.emotion || '')) pp.startle = startle(t - line.start - 0.45) * 0.7; } /* listeners react a moment later */
      else if (lastLine && lastLine.char === id && t - lastLine.end < 2) pp.emotion = lastLine.emotion;
      const g = evOf(sc).filter((e) => e.kind === 'gesture' && e.char === id && t >= e.t0 && t < e.t1 && !isMove(e.name)).pop(); { const ml = MV.movesFor(a, mvNow.filter((e) => e.char === id), t); if (ml) pp.moves = ml; } if (!g) { let kT = 1; for (const e of evOf(sc)) { if (e.kind !== 'gesture' || e.char !== id || isMove(e.name)) continue; if (t >= e.t1 && t < e.t1 + 0.35) kT = Math.min(kT, sm(e.t1, e.t1 + 0.35, t)); else if (t < e.t0 && t >= e.t0 - 0.35) kT = Math.min(kT, 1 - sm(e.t0 - 0.35, e.t0, t)); } if (kT < 1) pp.gesture = { name: '', k: kT, ph: (t * 0.5) % 1 }; } /* v1.59.1 talking hands fade out before an action and back in after it (no snap) */
      { let cl = null; for (const e of evOf(sc)) { const cv_ = e.kind === 'gesture' && e.char === id && CLOTH_FX[e.name]; if (!cv_ || t < e.t0) continue; const D_ = e.t1 - e.t0, m_ = e.t0 + D_ * 0.5, q_ = e.name === 'pallu_head' ? sm(e.t0 + D_ * 0.12, e.t0 + D_ * 0.42, t) : e.name === 'pallu_down' ? sm(e.t0 + D_ * 0.6, e.t0 + D_ * 0.88, t) : sm(m_ - 0.18, m_ + 0.18, t); /* v1.69.1 the pallu follows the hand: up from the shoulder while the hand rises, down while it lowers */ cl ||= {}; cl[cv_[0]] = (cl[cv_[0]] || 0) * (1 - q_) + cv_[1] * q_; } if (cl) pp.cloth = cl; } /* v1.68.2 clothes moves: the change happens when the hand gets there and stays for the scene */
      if (g) pp.gesture = { name: g.name, k: sm(g.t0, g.t0 + 0.3, t) * (1 - sm(g.t1 - 0.3, g.t1, t)), ph: (t - g.t0) / Math.max(0.01, g.t1 - g.t0), ...(g.speed && g.speed !== 1 ? { speed: g.speed, t0: g.t0 } : {}) }; /* v1.58.1 Speed of a 2D action */
      if (a.flat && (g || !c._g)) { const GE = evOf(sc).filter((e) => e.kind === 'gesture' && e.char === id && !isMove(e.name)).sort((x, y) => x.t0 - y.t0); for (let i = 0; i + 1 < GE.length; i++) { const A = GE[i], B_ = GE[i + 1], gap = B_.t0 - A.t1; if (gap < -0.05 || gap > 0.4 || A.speed || B_.speed) continue; const DA = A.t1 - A.t0, DB = B_.t1 - B_.t0, tA = A.t1 - Math.min(0.3 * DA, 0.45), tB = B_.t0 + Math.min(0.3 * DB, 0.45); if (t < tA || t > tB) continue; const kf = (e, tt) => sm(e.t0, e.t0 + 0.3, tt) * (1 - sm(e.t1 - 0.3, e.t1, tt)); const u = sm(tA, tB, t), kA = kf(A, tA), kB = kf(B_, tB);
        pp.gesture = { name: u < 0.5 ? A.name : B_.name, k: kA + (kB - kA) * u, ph: u < 0.5 ? (tA - A.t0) / DA : (tB - B_.t0) / DB, blend: { a: { name: A.name, ph: (tA - A.t0) / DA }, b: { name: B_.name, ph: (tB - B_.t0) / DB }, u } }; break; } } /* v1.69.1 two actions back to back: the hands go straight from one to the next instead of dropping to the sides in between */
      if (c.grab) pp.gesture = { name: 'grab', k: 1 }; if (c._cuff) pp.gesture = { name: 'cuff', k: 1 }; if (c._g && c._g.k > 0) { pp.gesture = c._g; const ta = c._g.to && !a.flat && !tl.bean && actors[c._g.to]; if (ta && vis.includes(c._g.to) && (c._g.name === 'pranam_feet' || c._g.name === 'bless')) { try { const P_ = c._g.name === 'bless' ? headPos(ta).add(V3(0, 0.1 * (holders[c._g.to]?.h.scale.y || 1), 0)) : footPos(ta, 'Right').lerp(footPos(ta, 'Left'), 0.5).add(V3(0, 0.06 * (holders[c._g.to]?.h.scale.y || 1), 0)); pp.gesture = { ...c._g, at: P_ }; } catch (e_) {} } } /* v1.54.27 3D: the hand really reaches the feet / the head */ if (c.swim && !c.inV) pp.gesture = { name: 'swim', k: 1 }; if (c.sleeping && c.lie > 0.5) pp.emotion = 'sleep';
      // v1.54.17 little habits while just listening: scratch the head, fix the glasses, check the watch, twirl the moustache (Life & motion → Little habits)
      { const HB = Number(LIFE.habits ?? 1); if (HB > 0 && !speaking && !pp.gesture && !c.walk && !c.run && !c.lie && !c.inV && !c.swim && !c.cuffed && !c.grab && c.holding !== 'cup' && !c._g && t - sc.start > 1.5 && sc.end - t > 1) {
        const off = hs01(id + 'h') * 9; const wi = Math.floor((t + off) / 9); const u = (t + off) - wi * 9; const ch_ = a.ch || {};
        if (u > 3 && u < 5.2 && hs01(id + '|' + sc.index + '|' + wi) < Math.min(0.85, 0.4 * HB) && !poseAt(tl, sc, id, t)) { const opts = ['scratch_head', 'check_watch'];
          if (ch_.glasses || (a.flat && a.parts?.glasses) || /teacher|professor|clerk|scientist|judge/i.test(ch_.role || '') || ch_.age === 'old') opts.push('adjust_glasses');
          if ((ch_.beard && ch_.beard !== 'none') || (ch_.gender !== 'female' && ch_.age === 'old')) opts.push('twirl_mustache', 'twirl_mustache');
          const name = opts[Math.floor(hs01(id + wi + 'o') * opts.length) % opts.length]; pp.gesture = { name, k: sm(3, 3.35, u) * (1 - sm(4.85, 5.2, u)), ph: (u - 3) / 2.2 }; } } }
      if (c.worry) pp.emotion = 'worried';
      for (const fe of tl.edits?.faces || []) { if (fe.scene !== sc.index || fe.char !== id) continue; const [a0, a1] = spanOf(tl, sc, fe); if (t < a0 || t >= a1) continue; if (fe.emotion) { pp.emotion = fe.emotion; if (/surprised|scared|shocked/.test(fe.emotion)) pp.startle = Math.max(pp.startle || 0, startle(t - a0)); } if (fe.lookDir) { pp.lookDir = fe.lookDir; pp.look = null; if (fe.lookDir === 'camera' && !a.flat) pp.look = headPos(a).add(V3(0, 0, 8)); } if (fe.lookAt && actors[fe.lookAt] && vis.includes(fe.lookAt)) pp.look = headPos(actors[fe.lookAt]).clone(); } /* editor expression / look track */
      if (c._poseSeat) pp.poseSeat = true; { let pz = c._seatWalk ? null : poseAt(tl, sc, id, t); if (!pz && !c._seatWalk && a.flat && (LIFE.stAuto ?? (tl.stick ? 1 : 0)) > 0 && !c.walk && !c.run && !c.lie && !c.inV && !(c.sit > 0.3) && !c.cuffed) { const al = tl.lines.find((l) => l.char === id && l.scene === sc.index && t >= l.start - 0.1 && t <= l.end + 0.25); if (al) pz = autoPoseAt(al, t); } /* v1.56.4 auto acting (Stickman by default; other flat styles when switched on) */ if (pz && (pz.lean || 0) > 0.25 && !pz.sit) { const ft_ = (o) => o.feetY ?? rowY(b, o.row); const fc = ft_(c); const g0 = ((tl.bean ? 0.55 : 0.42) * heightAt(b, fc)) / AR; let d = 9; for (const o of Object.values(st)) if (o !== c && o.visible && !o.inV && !o.lie && Math.abs(ft_(o) - fc) < 0.3 && Math.sign(o.x - c.x) === Math.sign(c.face || 1)) d = Math.min(d, Math.abs(o.x - c.x)); if (d < g0 * 1.9) pz = { ...pz, lean: pz.lean * Math.max(0.2, Math.min(1, (d - g0) / (g0 * 0.9))) }; } /* v1.54.37 a bend / lean pose with someone close in front bends less (the head does not go into their face) */ if (pz) { pp.pose = pz; if (pz.emotion && pz.w > 0.5) pp.emotion = pz.emotion; if (pz.mouth) pp.mouth = Math.max(pp.mouth || 0, pz.mouth * pz.w);
        { const deg = poseTurn(pz, sc, t); if (deg != null && pz.w > 0.5) { if (a.flat) { const d = deg > 180 ? deg - 360 : deg; pp.back = Math.abs(d) >= 135; pp.yaw = pp.back ? 0 : Math.sign(d) * FACE * Math.min(1, Math.abs(d) / 90); } else { pp.back = false; pp.yaw = (deg * Math.PI) / 180; } } }
        if (pz.sit && pz.w > 0.5 && !a.flat) { pp.sit = Math.max(pp.sit || 0, c._poseSeat ? c.sit : 1); if (!pz.facing && poseTurn(pz, sc, t) == null && !c.walk) { pp.back = false; pp.yaw = (c.x < 0.5 ? 1 : -1) * 0.7; } /* v1.54.22 sitting in 3D: a 3/4 view towards the camera; v1.54.23 always turned towards the middle of the frame */ if (pz.sit === 'chair' && !c.anchor && !(c.sit > 0.5)) pp.chair = true; if (pz.sit === 'floor') { pp.floorSit = true; pp.drop = Math.max(pp.drop, a.hipY - 0.09); } } /* v1.54.20 sitting poses (3D: sit where they are) */
        const together = !pz.facing && !pz.sit && pz.armB && !(pz.armB.back || pz.open || (pz.armB.ext ?? 1) >= 0.75) && !c.walk && !c.run && !c.lie && !c.inV; /* v1.54.19 hands together in front (namaste, arms crossed, cover face …): face the camera so both hands show */
        if (together && pz.w > 0.02 && poseTurn(pz, sc, t) == null && !pp.back) { pp.yaw = lerp(pp.yaw, 0, Math.min(1, pz.w)); }
        if (pz.facing && (pz.w > 0.5 || (pz.facing === 'front' && pz.w > 0.02)) && poseTurn(pz, sc, t) == null) { if (pz.facing === 'back') { pp.back = true; pp.yaw = 0; } else if (pz.facing === 'front') { pp.back = false; pp.yaw = lerp(pp.yaw, 0, Math.min(1, pz.w)); if (!pz.gaze && !pz.look && pz.w > 0.5) pp.look = null; } /* v1.54.40 facing the camera: the face looks at the camera too, not round at the speaker */ else { pp.back = false; pp.yaw = (pz.facing === 'right' ? 1 : -1) * FACE; } } } }
      if (pp.pose?.gaze && pp.pose.w > 0.3 && actors[pp.pose.gaze] && vis.includes(pp.pose.gaze)) { pp.look = headPos(actors[pp.pose.gaze]).clone(); if (!c.walk && !c.run && poseTurn(pp.pose, sc, t) == null && !pp.pose.facing) { pp.back = false; pp.yaw = (st[pp.pose.gaze].x > c.x ? 1 : -1) * Math.abs(pp.yaw || FACE); } } /* v1.26 eyes follow a person */
      { const pa = POS(sc)?.[id]; if (pa?.slean && c.sit > 0.05) pp.seatLean = Number(pa.slean) * Math.min(1, c.sit); } /* v1.54.29 leaning back on the seat */ { const ch_ = a.ch || {}, pz_ = pp.pose; let fg = Number(ch_.feet) || 0, hg = Number(ch_.hands) || 0; if (pz_ && pz_.w > 0) { const w_ = Math.min(1, pz_.w); if (pz_.feet != null) fg = lerp(fg, Number(pz_.feet) || 0, w_); if (pz_.hands_gap != null) hg = lerp(hg, Number(pz_.hands_gap) || 0, w_); } if (fg) pp.feetGap = fg; if (hg) pp.handGap = hg; } /* v1.54.41 gap between the feet / hands: the person's own setting, a pose can change it */
      for (const h_ of holdsNow(sc, t)) { if (h_.who === id) { if (h_.hand === 'B') pp.carryB = h_.reach || 1; else pp.carryF = h_.reach || 1; } }
      if (a.flat) flatExtras(id, c, a, pp, t, S);
      if (pp.pose && (pp.pose.armF || pp.pose.armB)) { if (pp.pose.armF) pp.holdF = null; if (pp.pose.armB) pp.holdB = null; }
      poseAny(a, t, pp); yawOf[id] = pp.yaw; ppOf[id] = pp; if (!a.flat) MV.placeProps(id, a, pp.moves, pp.pos, pp.yaw, a.o.parent);
    }
    drawHolds(sc, t, vis);
    safa.visible = false; if (S.baraat && vis.includes(S.baraat.groom)) { const hp = headPos(actors[S.baraat.groom]); const hs = holders[S.baraat.groom].h.scale.x; safa.visible = true; safa.position.set(hp.x, hp.y + 0.15 * hs, hp.z + 0.01); safa.scale.setScalar(hs * 1.05); }
    if (tl.flat) placeFlatProps(t, S, vis);
    // props + handcuffs
    for (const p_ of Object.values(P)) p_.visible = false;
    for (const id of vis) { const ev = evOf(sc).find((e) => e.kind === 'gesture' && e.char === id && t >= e.t0 && t < e.t1); const g = st[id]._g?.item ? { name: st[id]._g.item === 'money' ? 'money' : st[id]._g.item === 'laddu' ? 'laddu' : CUP.test(st[id]._g.item) ? 'cup' : 'give' } : ev || (st[id]._g && P[st[id]._g.name] && !['give', 'receive'].includes(st[id]._g.name) ? { name: st[id]._g.name } : null); const pr = g && P[g.name]; if (!pr || pr.visible) continue; if (actors[id].flat && pr === P.cup) continue;
      const hp = pr.userData.mid ? handPos(actors[id], 'Left').add(handPos(actors[id])).multiplyScalar(0.5) : handPos(actors[id], pr.userData.hand || 'Right'); const s = holders[id].h.scale.x; pr.visible = true; pr.position.copy(hp); pr.scale.setScalar(s * (actors[id].height / 1.7)); pr.position.z += 0.02;
      if (pr.userData.rot) { pr.rotation.set(0, 0, pr.userData.rot * st[id].face); continue; }
      pr.rotation.set(0, 0, g.name === 'torch' ? (st[id].face > 0 ? -0.35 : Math.PI + 0.35) : 0); if (g.name === 'gavel') pr.rotation.z = 0.6; }
    for (const [id, c] of Object.entries(st)) { if (!c.cuffed && !cuffs[id]) continue; cuffs[id] ||= cuffMesh(); const m = cuffs[id]; m.visible = c.cuffed && vis.includes(id) && !c.inV; if (!m.visible) continue;
      const l = handPos(actors[id], 'Left'), r = handPos(actors[id], 'Right'); m.position.copy(l).add(r).multiplyScalar(0.5); m.position.z += 0.03; m.scale.setScalar(holders[id].h.scale.x * 1.3); m.rotation.set(0, 0, Math.atan2(r.y - l.y, r.x - l.x)); }
    // fire, explosions, splashes
    fires.forEach((f, i) => { const d = S.FX.fires[i]; f.group.visible = !!(d && d.k > 0.01); if (!f.group.visible) return; const fy = rowY(b, d.row); const sc2 = heightAt(b, fy) * 1.2 * d.size; f.group.position.set(d.x * AR, 1 - fy, zOf(fy) + 0.3); f.group.scale.setScalar(sc2); f.set(t + i * 3.1, d.k); });
    booms.forEach((f, i) => { const d = S.FX.booms[i]; f.group.visible = !!d; if (!d) return; const fy = rowY(b, d.row); f.group.position.set(d.x * AR, 1 - fy + 0.1, 46); f.group.scale.setScalar(heightAt(b, fy) * 1.1); f.set(d.dt); });
    splashes.forEach((f, i) => { const d = S.FX.splash[i]; f.group.visible = !!(d && vis.includes(d.id)); if (!f.group.visible) return; const h_ = holders[d.id].h; f.group.position.set(h_.position.x + st[d.id].face * 0.05, h_.position.y + 0.01, h_.position.z + 0.3); f.group.scale.setScalar(h_.scale.x * 3); f.set(t + i); });
    // birds crossing the sky
    { const a = S.A.birds; const fl = a?.fly; birds.group.visible = !!(fl && t >= fl.t0 && t < fl.t1); if (birds.group.visible) { const k = (t - fl.t0) / (fl.t1 - fl.t0); birds.group.position.set(-0.15 + k * (AR + 0.3), 0.82 + Math.sin(k * 3) * 0.03, 47); birds.set(t); } }
    // game props
    for (const p_ of Object.values(GP)) p_.visible = false; kiteLine.obj.visible = false; kite.group.visible = false; charkhi.visible = false;
    for (const [id, c] of Object.entries(st)) if (c.climbed?.ladder && vis.includes(id)) { const L = GP.ladder; L.visible = true; const fy = c.climbed.ground; const s2 = heightAt(b, fy) / 1.7; L.position.set(c.climbed.x * AR, 1 - fy, zOf(fy) - 0.05); L.scale.setScalar(s2); }
    { const G = S.FX.game; if (G && G.active) { const k0 = G.kids[0], k1 = G.kids[1]; const hs = (id) => holders[id].h.scale.x;
        if (G.game === 'cricket' && vis.includes(k0)) { const ph = ((t - G.t0) % 3.2) / 3.2; const bat = GP.bat; bat.visible = true; const hp = handPos(actors[k0]); bat.position.copy(hp); bat.scale.setScalar(hs(k0)); bat.rotation.set(0, 0, st[k0].face > 0 ? -0.4 : 0.4);
          const stp = GP.stumps; stp.visible = true; const h0 = holders[k0].h; stp.position.set(h0.position.x + 0.09 * AR * (st[k0].face > 0 ? -1 : 1) * 0.5, h0.position.y, h0.position.z - 0.1); stp.scale.setScalar(hs(k0));
          const ball = GP.ball; ball.scale.setScalar(hs(k0) * 1.2); const from = k1 && vis.includes(k1) ? handPos(actors[k1]) : hp.clone().add(V3(-0.6, 0.05, 0)); const to = hp.clone().add(V3(0, -0.04, 0));
          if (ph > 0.45 && ph < 0.62) { const q = (ph - 0.45) / 0.17; ball.visible = true; ball.position.lerpVectors(from, to, q); ball.position.y = lerp(from.y, to.y, q) + (q < 0.7 ? 0 : -0.04 * Math.sin(((q - 0.7) / 0.3) * Math.PI)); }
          else if (ph >= 0.62 && ph < 0.95) { const q = (ph - 0.62) / 0.33; ball.visible = true; ball.position.set(to.x - st[k0].face * q * 0.9, to.y + q * 0.5 - q * q * 0.1, to.z + 0.1); } }
        if (G.game === 'ball' && k1 && vis.includes(k0) && vis.includes(k1)) { const ph = ((t - G.t0) % 2.8) / 2.8; const a = ph < 0.5; const q = ((ph % 0.5) / 0.5 - 0.3) / 0.6; if (q > 0 && q < 1) { const p0 = handPos(actors[a ? k0 : k1]), p1 = handPos(actors[a ? k1 : k0]); const ball = GP.ball; ball.visible = true; ball.scale.setScalar(hs(k0) * 2); ball.position.lerpVectors(p0, p1, q); ball.position.y += Math.sin(q * Math.PI) * 0.12; ball.position.z += 0.1; } }
        if (G.game === 'skip' && vis.includes(k0)) { const rope = GP.rope; rope.visible = true; const h0 = holders[k0].h; rope.position.set(h0.position.x, h0.position.y + 0.85 * hs(k0) + (st[k0].jump || 0) * 0.05 * hs(k0) * 1.7, h0.position.z); rope.scale.set(hs(k0) * 0.55, hs(k0), hs(k0)); rope.rotation.set(0, (t - G.t0) * Math.PI * 3, 0); }
        if (G.game === 'kite' && vis.includes(k0)) { const hp = handPos(actors[k0]); const kp = V3(Math.min(AR - 0.1, hp.x + 0.75 + Math.sin(t * 0.7) * 0.06), 0.84 + Math.sin(t * 1.1) * 0.035, 45); kite.group.visible = true; kite.group.position.copy(kp); kite.group.scale.setScalar(0.075); kite.set(t); kiteLine.obj.visible = true; kiteLine.set(V3(hp.x, hp.y, 0), V3(kp.x, kp.y - 0.04, 0), 0.06);
          const lh = handPos(actors[k0], 'Left'); charkhi.visible = true; charkhi.position.set(lh.x, lh.y, lh.z + 0.02); charkhi.scale.setScalar(holders[k0].h.scale.x); } } }
    // umbrellas (gesture "umbrella", or everyone outdoors when told by a "umbrella" event)
    for (const [id, u] of Object.entries(umbrellas)) u.visible = false;
    for (const id of vis) { const ev = evOf(sc).find((e) => e.kind === 'gesture' && e.name === 'umbrella' && e.char === id && t >= e.t0 && t < e.t1); if (!ev) continue; const u = umbrellaFor(id); u.visible = true; const hp = handPos(actors[id]); u.position.set(hp.x, hp.y - 0.02 * holders[id].h.scale.x, hp.z + 0.05); u.scale.setScalar(holders[id].h.scale.x); u.rotation.set(0, 0, -st[id].face * 0.12); }
    for (const g of Object.values(sticks)) g.visible = false;
    for (const id of vis) { const a_ = actors[id]; const c_ = st[id]; if (!a_?._stick || !c_ || c_.sit > 0.5 || c_.lie > 0.5 || c_.inV || c_.back) continue; const g = stickFor(id); const sc_ = holders[id].h.scale.x; const hx_ = holders[id].h.position.x, gy = holders[id].h.position.y; let hp = handPos(a_);
      const ff_ = c_.face || 1, Hs = (a_.height || 1.7) * sc_; if (!a_._stickOn) hp = { x: hx_ + ff_ * 0.26 * Hs, y: gy + 0.35 * Hs, z: hp.z }; /* the hand is busy (talking, a pose): the stick stands where the hand usually holds it */ /* the hand is busy (talking, a pose): the stick stays standing beside the person */ const L_ = hp.y - gy;
      if (!(L_ > 0.05)) continue; g.visible = true; const f_ = c_.face || 1; const lean = (c_.walk ? 0.06 : 0.03) * sc_ * f_; const len = Math.hypot(L_, lean); const ang = Math.atan2(lean, L_); /* the tip a little ahead of the hand */
      g.position.set(hp.x, hp.y, hp.z + 0.03); g.userData.shaft.scale.set(sc_, len, 1); g.userData.shaft.rotation.z = ang; g.userData.tip.scale.setScalar(sc_); g.userData.tip.position.set(lean, -len * Math.cos(ang) + 0.0, 0); g.userData.tip.position.y = -L_;
      g.userData.top.scale.set(sc_ * -f_, sc_, 1); g.userData.top.position.set(f_ * 0.07 * sc_, 0, 0); }
    // Holi: everyone gets colour (emissive tint), gulal clouds around people, pichkari spray
    { const H_ = S.FX.holi; const cols = [0xff3d8b, 0x2ecc71, 0xffd400, 0x3b82f6, 0xa855f7, 0xff7a00]; let i = 0;
      for (const [id, a] of Object.entries(actors)) { const k = H_ && vis.includes(id) ? H_.k * 0.18 : 0; const col = new THREE.Color(cols[i++ % cols.length]); a.o.traverse((m) => { if (m.isMesh) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => { if (x.emissive) { x.emissive.copy(col); x.emissiveIntensity = k; } }); }); }
      powder.group.visible = !!H_; if (H_) powder.set(t, AR, vis.map((id) => ({ x: holders[id].h.position.x, y: holders[id].h.position.y + 0.95 * holders[id].h.scale.x * 1.7 })));
      FP.pichkari.visible = false; spray.obj.visible = false; for (const id of vis) { const ev = evOf(sc).find((e) => e.kind === 'gesture' && e.name === 'pichkari' && e.char === id && t >= e.t0 && t < e.t1); if (!ev) continue; const hp = handPos(actors[id]); const hs = holders[id].h.scale.x; FP.pichkari.visible = true; FP.pichkari.position.copy(hp); FP.pichkari.scale.setScalar(hs); FP.pichkari.rotation.set(0, 0, st[id].face > 0 ? 0 : Math.PI); spray.obj.visible = true; spray.set(V3(hp.x + st[id].face * 0.36 * hs, hp.y, 45), V3(hp.x + st[id].face * (0.25 + 0.05 * Math.sin(t * 9)), hp.y - 0.08, 45)); break; } }
    // Diwali: diyas along the front, string lights, fireworks; sparklers in hands; crackers on the ground
    { const D = S.FX.diwali; diyas.group.visible = !!(D && D.diyas); lights.group.visible = !!(D && D.lights); fworks.group.visible = !!(D && D.fireworks);
      if (diyas.group.visible) { const fy = b.groundNear - 0.005; diyas.items.forEach((d, i) => { const x = ((i + 0.5) / diyas.items.length) * AR; d.position.set(x, 1 - fy, zOf(fy) + 2); d.scale.setScalar(heightAt(b, fy) * 0.55); }); diyas.set(t); }
      if (lights.group.visible) lights.set(t, AR); if (fworks.group.visible) fworks.set(t, AR);
      let n = 0; for (const sp of sparks) sp.group.visible = false; FP.sparkler.visible = false; FP.diya.visible = false;
      for (const id of vis) { const ev = evOf(sc).find((e) => e.kind === 'gesture' && (e.name === 'sparkler' || e.name === 'diya') && e.char === id && t >= e.t0 && t < e.t1); if (!ev) continue; const hp = handPos(actors[id]); const hs = holders[id].h.scale.x;
        if (ev.name === 'diya') { FP.diya.visible = true; FP.diya.position.set(hp.x, hp.y + 0.01, hp.z + 0.03); FP.diya.scale.setScalar(hs); continue; }
        if (n < sparks.length) { FP.sparkler.visible = true; FP.sparkler.position.set(hp.x, hp.y, hp.z + 0.02); FP.sparkler.scale.setScalar(hs); FP.sparkler.rotation.z = -st[id].face * 0.7; const sp = sparks[n++]; sp.group.visible = true; sp.group.position.set(hp.x - st[id].face * Math.sin(0.7) * 0.35 * hs + st[id].face * 0.0, hp.y + Math.cos(0.7) * 0.35 * hs, 46); sp.group.scale.setScalar(hs * 1.7); sp.set(t + n); } }
      anaar.group.visible = false; for (const cr of S.FX.crackers || []) { if (cr.dt < 0 || cr.dt > cr.d) continue; const fy = b.groundNear - 0.02; if (cr.type === 'anaar') { anaar.group.visible = true; anaar.group.position.set(cr.x * AR, 1 - fy, 46); anaar.group.scale.setScalar(heightAt(b, fy) * 1.6); anaar.set(t, true); }
        else { const bm = booms[1]; bm.group.visible = cr.dt > 1 && cr.dt < 2.5; if (bm.group.visible) { bm.group.position.set(cr.x * AR, 1 - fy + 0.03, 46); bm.group.scale.setScalar(heightAt(b, fy) * 0.35); bm.set(cr.dt - 1); } } } }
    // birthday: cake in front of the person, balloons, confetti; candles go out at the end
    { const B_ = S.FX.birthday; FP.cake.visible = FP.balloons.visible = FP.table.visible = FP.knife.visible = FP.slice.visible = false; puffs.forEach((p_) => (p_.visible = false));
      if (B_ && vis.includes(B_.char)) { const h_ = holders[B_.char].h; const hs = h_.scale.x; const tfy = rowY(b, 0.22); const ts = heightAt(b, tfy) / 1.7;
        FP.table.visible = true; FP.table.position.set(0.5 * AR, 1 - tfy, zOf(tfy) + 0.5); FP.table.scale.setScalar(ts);
        FP.cake.visible = true; FP.cake.position.set(0.5 * AR, 1 - tfy + 0.8 * ts, zOf(tfy) + 0.6); FP.cake.scale.setScalar(ts * 0.95); FP.cake.rotation.set(0.35, 0, 0);
        for (const cdl of FP.cake.userData.candles) cdl.children[1].visible = !B_.blown;
        if (B_.phase === 'blow' || (B_.blown && B_.q < 0.6)) puffs.forEach((p_, i) => { const life = ((t * 0.8) + i * 0.25) % 1; p_.visible = true; p_.position.set(0.5 * AR + (i - 1.5) * 0.012 * ts * 10 + life * 0.01, 1 - tfy + 1.35 * ts + life * 0.06, zOf(tfy) + 0.7); p_.scale.setScalar(1 + life * 2); p_.material.opacity = 0.5 * (1 - life); });
        if (B_.phase === 'cut') { const ct = Math.max(0, Math.sin(t * 4)); FP.knife.visible = true; FP.knife.position.set(0.5 * AR + 0.06 * ts * 3, 1 - tfy + (1.25 - 0.25 * ct) * ts, zOf(tfy) + 0.9); FP.knife.scale.setScalar(ts * 1.6); FP.knife.rotation.set(0, 0, -1.25); }
        if (B_.cut) { FP.slice.visible = true; const fe = B_.phase === 'feed' ? handPos(actors[B_.char]) : null; if (fe) FP.slice.position.set(fe.x, fe.y + 0.01, fe.z + 0.6); else FP.slice.position.set(0.5 * AR + 0.1 * ts * 3, 1 - tfy + 0.95 * ts, zOf(tfy) + 0.7); FP.slice.scale.setScalar(ts * 1.3); } FP.balloons.visible = true; FP.balloons.position.set(0.12 * AR, 0.82 + Math.sin(t * 1.2) * 0.01, 45); FP.balloons.scale.setScalar(1.6);
        confetti.forEach((m, i) => { m.visible = B_.active && i % 2 === 0; if (!m.visible) return; const y = 1.05 - (((t * (0.08 + (i % 5) * 0.01)) + i * 0.137) % 1.15); m.position.set(((i * 0.618) % 1) * AR, y, 44); m.rotation.set(t * 2 + i, t * 3, 0); }); } }
    // football / kabaddi props
    { const G = S.FX.game; FP.football.visible = FP.goal.visible = FP.line.visible = false;
      if (G && G.game === 'football' && G.active && vis.includes(G.kids[0]) && G.kids[1] && vis.includes(G.kids[1])) { const ph = ((t - G.t0) % 2.4) / 2.4; const a = Math.floor((t - G.t0) / 2.4) % 2 === 0; const h0 = holders[a ? G.kids[0] : G.kids[1]].h, h1_ = holders[a ? G.kids[1] : G.kids[0]].h;
        const kk = a ? G.kids[0] : G.kids[1], rr = a ? G.kids[1] : G.kids[0]; const f0 = footPos(actors[kk]), f1 = footPos(actors[rr]); const dir = Math.sign(h1_.position.x - h0.position.x) || 1; const br = 0.11 * h0.scale.x;
        const cyc = Math.floor((t - G.t0) / 2.4), shotCyc = Math.max(1, Math.floor((G.until - G.t0) / 2.4) - 1); const lastShot = cyc >= shotCyc; const gx = 0.93 * AR; const q = Math.max(0, Math.min(1, (ph - 0.3) / 0.55)); let bx, by;
        if (cyc > shotCyc) { bx = gx - 0.02; by = h0.position.y + br; } else if (ph < 0.3) { bx = f0.x + (lastShot ? 1 : dir) * 0.06 * h0.scale.x * 1.7; by = h0.position.y + br; } else if (lastShot) { bx = lerp(f0.x + 0.06, gx, q); by = h0.position.y + br + Math.sin(q * Math.PI) * 0.12; } else { bx = lerp(f0.x + dir * 0.06 * h0.scale.x * 1.7, f1.x - dir * 0.05 * h0.scale.x * 1.7, q); by = h0.position.y + br; }
        FP.football.visible = true; FP.football.position.set(bx, by, Math.max(h0.position.z, h1_.position.z) + 0.2); FP.football.scale.setScalar(h0.scale.x); FP.football.rotation.z = -q * 14 * dir;
        const gfy = b.groundNear - 0.02; FP.goal.visible = true; FP.goal.position.set(0.95 * AR, 1 - gfy, zOf(gfy) - 0.5); FP.goal.scale.setScalar(heightAt(b, gfy) / 1.7); FP.goal.rotation.y = -0.5; if (lastShot && q > 0.95) FP.goal.children[3].scale.x = 1 + Math.sin(t * 30) * 0.15; }
      if (G && G.game === 'kabaddi') { const fy = b.groundNear - 0.08; FP.line.visible = true; FP.line.position.set(0.5 * AR, 1 - fy, zOf(fy) - 1); FP.line.scale.set(1, (b.groundNear - b.groundFar + 0.1) * 4, 1); } }
    // v1.5 festivals / travel / underwater
    { for (const m of Object.values(pool)) m.visible = false;
      if (S.FX.garba?.active) for (const id of S.FX.garba.ds) { if (!vis.includes(id)) continue; const sticks = [take('dl', id, FPK.dandiya), take('dr', id, FPK.dandiya)]; ['Left', 'Right'].forEach((sd, i) => { const hp = handPos(actors[id], sd); const m = sticks[i]; m.visible = true; m.position.set(hp.x, hp.y, hp.z + 0.03); m.scale.setScalar(holders[id].h.scale.x); m.rotation.z = (i ? -1 : 1) * (0.7 + Math.sin(t * 6) * 0.3); }); }
      for (const id of vis) if (st[id].rakhi && !st[id].inV) { const r = take('rk', id, FPK.rakhi); const hp = handPos(actors[id]); r.visible = true; r.position.set(hp.x, hp.y + 0.006, hp.z + 0.04); r.scale.setScalar(holders[id].h.scale.x * 1.1); }
      const X = S.FX.xmas; xtree.visible = !!X; if (X) { const fy = rowY(b, 0.85); const s2 = heightAt(b, fy) / 1.7; xtree.position.set(0.86 * AR, 1 - fy, zOf(fy)); xtree.scale.setScalar(s2 * X.k); xtree.userData.lights.forEach((l, i) => { l.material.opacity = (Math.floor(t * 3) + i) % 3 ? 1 : 0.3; });
        if (X.caps) for (const id of vis) { const cap = take('cap', id, FPK.santa); const hp = headPos(actors[id]); const hs = holders[id].h.scale.x; cap.visible = true; cap.position.set(hp.x, hp.y + 0.16 * hs, hp.z + 0.01); cap.scale.setScalar(hs); cap.rotation.z = -st[id].face * 0.25; } }
      lights.group.visible = lights.group.visible || !!X || !!S.FX.garba?.active; if (X || S.FX.garba?.active) lights.set(t, AR);
      const E = S.FX.eid; moon.visible = !!E; lanterns.forEach((l, i) => { l.visible = !!E; if (E) { l.position.set(((i + 0.5) / lanterns.length) * AR, 0.9 - (i % 2) * 0.03 + Math.sin(t * 1.2 + i) * 0.004, 46); l.scale.setScalar(0.9); } }); if (E) { moon.position.set(0.82 * AR, 0.86, 6); moon.scale.setScalar(1.3); }
      const holes = !!b.windowHoles; const M = S.FX.moving || (holes ? { kind: b.windowView || 'train', still: true } : null); const wm = M && p.ms.find((m) => m.type === 'window'); winMesh.visible = !!wm; if (wm) { drawWin(M.kind); const w = wm.w || 0.3, top = wm.cover ?? wm.y - 0.25; winMesh.position.set(wm.x * AR, 1 - (top + wm.y) / 2, holes ? -101 : -99); winMesh.scale.set(w * AR, wm.y - top, 1); winTex.offset.x = M.still ? 0.3 : (t * (M.kind === 'plane' ? 0.03 : 0.25)) % 1; winTex.repeat.x = Math.min(1, (w * AR) / (wm.y - top) / 4); }
      const UW = sc.weather === 'underwater'; fish.group.visible = weeds.group.visible = UW; if (UW) { fish.set(t, AR); weeds.set(t, AR); } }
    // speed lines
    for (let i = 0; i < speed.length; i++) { const l = speed[i]; l.visible = !!S.chasing; if (!l.visible) continue; const sp = S.chasing.kind === 'car' ? 3.2 : 1.8; const y = 0.15 + ((i * 0.618) % 1) * 0.75; l.position.x = AR + 0.3 - ((t * sp + i * 0.37) % 1) * (AR + 0.6); l.position.y = y; }
    // camera: wide / two-shot / speaker / vehicle / hands (cuts, like TV cartoons)
    let shot = sharedShot(tl, t); /* editor camera choices win; match cut */
    let zoom = tl._forceWide ? 1 : 1 + 0.04 * sm(sc.start, sc.end ?? sc.start + 20, t), cx = AR / 2, cy = 0.5;
    if ((shot.type === 'speaker' || shot.type === 'two') && shot.char && vis.includes(shot.char)) {
      const hp = headPos(actors[shot.char]);
      if (shot.type === 'speaker') { zoom = 1.75; cx = hp.x; cy = hp.y - 0.12; }
      else { const o = vis.filter((x) => x !== shot.char).sort((p_, q) => Math.abs(st[p_].x - st[shot.char].x) - Math.abs(st[q].x - st[shot.char].x))[0]; const ho = o ? headPos(actors[o]) : hp; zoom = 1.35; cx = (hp.x + ho.x) / 2; cy = (hp.y + ho.y) / 2 - 0.15; { const top_ = Math.max(hp.y, ho.y) + 0.08; if (cy + 0.5 / zoom < top_) cy = top_ - 0.5 / zoom; } } /* v1.70.1 one of them higher up (stairs): keep both heads in the picture */
    } else if (shot.type === 'wheels' && vehicles[shot.vehicle]?.group.visible) { const m = vehicles[shot.vehicle]; const s = m.group.scale.x; const wx = (m.wheels[0]?.position.x ?? m.len * 0.3); zoom = 3.4; cx = m.group.position.x + wx * s; cy = m.group.position.y + (m.wheelR || 0.3) * s * 1.6;
    } else if ((shot.type === 'drone' || shot.type === 'front') && S.chasing && S.chasing.kind === 'car') { // special views: swap the road, turn the vehicles
      for (const id of Object.keys(actors)) holders[id].h.visible = false; for (const e_ of extras) e_.group.visible = false; for (const a_ of Object.values(animals)) a_.group.visible = false;
      const keys = [S.chasing.runner, S.chasing.chaser].filter((k) => vehicles[k]);
      if (shot.type === 'drone') { bgMat.map = drone.tx; drone.tx.offset.x = (t * 0.9) % 1; bgMat.needsUpdate = true;
        keys.forEach((k, i) => { const m = vehicles[k]; const v = S.V[k]; m.group.visible = true; const s = 0.06; m.group.scale.setScalar(s); m.group.rotation.set(Math.PI / 2, 0, 0); m.group.position.set((v.x - 0.05) * AR, 0.5 + (i ? -0.08 : 0.08), 40 + i); m.set(t, { spin: v.spin, siren: v.siren, moving: 1 }); });
        for (const k of Object.keys(vehicles)) if (!keys.includes(k)) vehicles[k].group.visible = false; }
      else { drawFront(t); bgMat.map = front.tx; front.tx.offset.x = 0; bgMat.needsUpdate = true; const main = shot.vehicle && vehicles[shot.vehicle] ? shot.vehicle : keys[0];
        keys.forEach((k) => { const m = vehicles[k]; const v = S.V[k]; const isMain = k === main; m.group.visible = true; const s = isMain ? 0.11 : 0.05; m.group.scale.setScalar(s); m.group.rotation.set(0.12, -Math.PI / 2, 0); m.group.position.set(AR / 2 + (isMain ? 0.03 : -0.02) + Math.sin(t * 2) * 0.01, isMain ? 0.06 : 0.36, isMain ? 40 : 30); m.set(t, { spin: v.spin, siren: v.siren, moving: 1 }); });
        for (const k of Object.keys(vehicles)) if (!keys.includes(k)) vehicles[k].group.visible = false; }
      for (const l of speed) l.visible = shot.type === 'front' ? false : l.visible;
      zoom = 1; cx = AR / 2; cy = 0.5;
    } else if (shot.type === 'vehicle' && vehicles[shot.vehicle]?.group.visible) { const m = vehicles[shot.vehicle]; zoom = 1.6; cx = m.group.position.x; cy = m.group.position.y + m.top * m.group.scale.x * 0.55; }
    else if (shot.type === 'hands' && shot.char && vis.includes(shot.char)) { const l = handPos(actors[shot.char], 'Left'), r = handPos(actors[shot.char], 'Right'); zoom = 2.8; cx = (l.x + r.x) / 2; cy = (l.y + r.y) / 2 + 0.02; }
    if (tl.flat && ['ots', 'cu', 'react'].includes(shot.type) && shot.char && vis.includes(shot.char) && !S.chasing) { // flat style: close shots are zooms into the real scene (2D cartoon framing)
      let who = shot.char; let lid = shot.listener && vis.includes(shot.listener) ? shot.listener : null;
      if (lid && Math.abs(st[lid].x - st[who].x) > 0.36) { if (shot.type === 'react') who = lid; lid = null; } // far apart: stay on the speaker
      const hp = headPos(actors[who]); const push = 1 + 0.05 * sm(shot.t0, shot.t1, t);
      if (shot.type === 'ots' && lid) { const ho = headPos(actors[lid]); zoom = 1.75 * push; cx = hp.x * 0.62 + ho.x * 0.38; cy = Math.max(hp.y, ho.y) - 0.13; }
      else { zoom = 2.3 * push; cx = hp.x; cy = hp.y - 0.07; } }
    let roll = 0; { const ex = !tl._forceWide && !S.chasing ? extraCam(shot, vis, st, t, sc) : null; if (ex) ({ zoom, cx, cy, roll } = ex); }
    if (!S.chasing && !tl._forceWide && shot.t0 != null && shot.move !== 'cut' && t - shot.t0 < 0.9 && (tl.flat || shot.move === 'smooth' || EXTRA.has(shot.type)) && !['crash_zoom', 'whip_pan', 'static', 'snap_zoom_out'].includes(shot.type) && shot.move !== 'cut') { // smooth camera move from the previous shot (zoom / pan) instead of a hard cut
      let prev = null; const tp = shot.t0 - 0.02; for (const x of autoShots(tl)) if (tp >= x.t0 && tp < x.t1) prev = x; for (const x of tl.edits?.cams || []) if (tp >= x.t0 && tp < x.t1) prev = x;
      const pc = prev && sceneAt(tp) === sc ? camOf(prev, vis, st, t, sc) : null;
      if (pc && (shot.move === 'smooth' || Math.abs(pc.zoom - zoom) > 0.3)) { const k = sm(shot.t0, shot.t0 + 0.9, t); zoom = lerp(pc.zoom, zoom, k); cx = lerp(pc.cx, cx, k); cy = lerp(pc.cy, cy, k); roll = lerp(pc.roll || 0, roll, k); } }
    // v1.54.17 "dhan-dhan-dhan": three quick zooms onto the shocked face, a short hold, then back to the shot
    let dzOn = false; { const dz = !tl._forceWide && !S.chasing ? dramaLines(tl).find((d) => d.scene === sc.index && t >= d.t - 0.02 && t < d.t + 2.3) : null;
      if (dz && vis.includes(dz.char)) { dzOn = true; const hp = headPos(actors[dz.char]); const u = Math.max(0, t - dz.t); const st_ = u < 0.22 ? 0 : u < 0.44 ? 1 : 2; const pop = 1 + 0.07 * Math.max(0, 1 - (u - [0, 0.22, 0.44][st_]) / 0.1);
        const back = sm(1.7, 2.3, u); zoom = lerp([1.45, 2.0, 2.75][st_] * pop, zoom, back); cx = lerp(hp.x, cx, back); cy = lerp(hp.y - 0.035, cy, back); roll = lerp(0, roll, back); } }
    if (S.shake) { cx += Math.sin(t * 23) * 0.003; cy += Math.sin(t * 31) * 0.003; }
    { const pz_ = tl.edits?.life?.punchZoom ?? (tl.stick ? 1 : 0); if (pz_ > 0 && !tl._forceWide && !S.chasing) { const ln_ = lineAt(t); const ap_ = ln_ && autoPoseOf(ln_); if (ap_ && ap_ !== 'shy_head') { const u_ = t - ln_.start; const b_ = sm(0, 0.14, u_) * (1 - sm(0.9, 1.4, u_)); if (b_ > 0) zoom *= 1 + 0.16 * b_ * Math.min(2, pz_); } } } /* v1.56.5 punchline zoom: a quick small push-in on laughing / shocked / angry lines */
    if (S.inside) { zoom = 1; cx = AR / 2; cy = 0.5; } /* v1.62 the inside-car shot is framed by itself */
    const hw = AR / 2 / zoom, hh = 0.5 / zoom; cx = Math.min(AR - hw, Math.max(hw, cx)); cy = Math.min(1 - hh, Math.max(hh, cy)); if (tallOn(sc)) { const e_ = bgEdit(sc); const half = (9 / 32) * (e_?.z || 1), c0 = AR / 2 + (e_?.dx || 0) * AR, ww = 9 / 32 / zoom; cx = half >= ww ? Math.min(c0 + half - ww, Math.max(c0 - half + ww, cx)) : c0; cx = Math.min(AR - hw, Math.max(hw, cx)); } /* v1.56.10 a tall picture: the 9:16 window never leaves it */
    { const LF_ = tl.edits?.life || {}; const cb = LF_.camBreath ?? 1; if (cb && zoom > 1.05 && !tl._forceWide) { cx += Math.sin(t * 0.37) * 0.004 * cb; cy += Math.sin(t * 0.51 + 1) * 0.003 * cb; cx = Math.min(AR - hw, Math.max(hw, cx)); cy = Math.min(1 - hh, Math.max(hh, cy)); } /* v1.32 a camera that breathes a little */
      drawAmbient(sc, b, t, cx); if (S.inside) for (const L of Object.values(ambPool)) for (const m of L) m.visible = false; /* v1.62 nothing outside floats over the inside-car shot */ const dof = LF_.dof ?? 1; /* v1.54.13 a camera clip can set its own background blur (shot.blur in %, 0 = none, 100 = normal, 200 = strong); else the Life & motion amount on close shots */
      const ownB = shot.blur != null && shot.blur !== '' && isFinite(+shot.blur) ? Math.max(0, Math.min(3, +shot.blur / 100)) : null; const amtB = ownB ?? Math.max(0, Math.min(3, +dof || 0));
      const dk = tl._forceWide || amtB <= 0 || (ownB == null && (!CLOSE_SHOTS.has(shot.type) || zoom < 1.2)) ? 0 : sm(shot.t0 ?? 0, (shot.t0 ?? 0) + 0.5, t) * Math.min(1, amtB); bgBMat.uniforms.px.value.set(0.004 * Math.max(1, amtB), 0.007 * Math.max(1, amtB)); const bm = bgMat.map; bgB.visible = dk > 0.02 && !!bm && bm === bgTex[BGI(sc)];
      if (bgB.visible) { bgBMat.uniforms.map.value = bm; bm.updateMatrix(); bgBMat.uniforms.uvT.value.copy(bm.matrix); bgBMat.uniforms.op.value = dk; bgB.position.set(bg.position.x, bg.position.y, -99.95); bgB.scale.copy(bg.scale); } }
    void roll; cam.left = cx - hw; cam.right = cx + hw; cam.top = cy + hh; cam.bottom = cy - hh; cam.updateProjectionMatrix(); /* dutch / handheld tilt is added by the compositor */
    // cinematic shots (fall back to the stage camera when the people are in vehicles, lying, swimming…)
    const cine = !tl.flat && !dzOn && ['ots', 'cu', 'react'].includes(shot.type) && shot.char && vis.includes(shot.char) && !st[shot.char].inV && !st[shot.char].lie && !st[shot.char].swim && !st[shot.char].climbed && !S.chasing;
    if (cine) { const sid = shot.char; const lid = shot.listener && vis.includes(shot.listener) && !st[shot.listener].inV && !st[shot.listener].lie ? shot.listener : null; const ots = shot.type === 'ots' && lid;
      for (const id of Object.keys(actors)) holders[id].h.visible = id === sid || (ots && id === lid);
      const side = lid ? (st[lid].x < st[sid].x ? -1 : 1) : (st[sid].face > 0 ? -1 : 1); // where the listener is (camera side)
      const place = (id, pos, yaw) => { const { h, pivot } = holders[id]; h.scale.setScalar(1); h.position.copy(pos); pivot.rotation.z = 0; pivot.position.set(0, 0, 0); h.rotation.y = actors[id].flat ? 0 : yaw - (yawOf[id] || 0); h.updateMatrixWorld(true); };
      const lSat = lid && st[lid].sit > 0.5; place(sid, RIG.clone(), side * 0.38); if (ots) place(lid, RIG.clone().add(V3(side * (tl.flat ? 0.82 : 0.6), lSat ? 0.35 : 0, tl.flat ? 0.55 : 1.25)), Math.PI + side * 0.5);
      // re-pose with the new positions: the speaker looks at the listener (or near the camera), the listener at the speaker
      const repose = (id, target) => { const pp = ppOf[id]; if (!pp) return; pp.look = target; if (actors[id].flat) { pp.holdF = pp.holdB = null; pp.back = id !== sid; pp.yaw = id === sid ? side * 0.2 : -side; pp.walk = pp.run = 0; } poseAny(actors[id], t, pp); if (actors[id].flat) pp.back = false; };
      repose(sid, lid && ots ? headPos(actors[lid]) : V3(RIG.x + side * 0.6, headPos(actors[sid]).y, 2.5)); if (ots) repose(lid, headPos(actors[sid]));
      if (tl.flat) { for (const q of flatState.cups) if (q.id === sid || q.id === lid) q.mir = mirrorOf(ppOf[q.id]?.yaw || 0); else q.show = false; placeFlatProps(t, { FX: {} }, [sid, lid].filter(Boolean)); }
      const sat = st[sid].anchor && (st[sid].anchor.type === 'judge' || st[sid].anchor.type === 'desk'); bench.visible = benchTop.visible = !!sat;
      board.material.map = blurTex[BGI(sc)] || null; board.material.needsUpdate = true; board.material.color.set(tint[0]).lerp(new THREE.Color(0xffffff), 0.55);
      const hp = headPos(actors[sid]); const look = hp.clone().add(V3(0, -0.04, 0));
      look.y = hp.y + 0.02; if (ots) { rigCam.fov = 30; rigCam.position.set(RIG.x + side * (tl.flat ? 0.5 : 0.95), Math.max(hp.y, headPos(actors[lid]).y) + 0.08, 2.9); }
      else { rigCam.fov = shot.type === 'react' ? 24 : 26; rigCam.position.set(RIG.x + side * 0.45, hp.y + 0.06, 2.15); look.y = hp.y - 0.06; }
      rigCam.aspect = AR; rigCam.updateProjectionMatrix(); rigCam.lookAt(look);
      if (bgTex[BGI(sc)]) { // close shots: the real background, sharp, cropped around the people talking (no blur)
        const id = BGI(sc), sk = curLayer ? curLayer.key : id; sharpTex[sk] ||= (() => { const c = curLayer ? curLayer.tex[0].clone() : liveTex(id, bgTex[id].clone()); if (curLayer) curLayer.tex.push(c); c.wrapS = c.wrapT = THREE.ClampToEdgeWrapping; c.needsUpdate = true; return c; })(); const tx = sharpTex[sk]; const f = fit[id];
        const fyS = st[sid].feetY ?? rowY(b, st[sid].row); const hS = heightAt(b, fyS); const cw = ots ? 0.62 : 0.44, ch = cw;
        let cx = ots && lid ? (st[sid].x * 0.65 + st[lid].x * 0.35) : st[sid].x, cy = fyS - hS * 0.62; cx = Math.min(1 - cw / 2, Math.max(cw / 2, cx)); cy = Math.min(1 - ch / 2, Math.max(ch / 2, cy));
        tx.repeat.set(f.rx * cw, f.ry * ch); tx.offset.set(f.ox + f.rx * (cx - cw / 2), f.oy + f.ry * (1 - (cy + ch / 2)));
        board.material.map = tx; board.material.color.set(tint[0]); board.material.needsUpdate = true;
        const D = 7, hh_ = 2 * D * Math.tan((rigCam.fov * Math.PI) / 360) * 1.02; const dir = V3(0, 0, -1).applyQuaternion(rigCam.quaternion);
        board.position.copy(rigCam.position).addScaledVector(dir, D); board.quaternion.copy(rigCam.quaternion); board.scale.set((hh_ * AR) / 26, hh_ / 15, 1);
        board.material.alphaTest = 0.5; board2.visible = !!b.windowHoles; if (b.windowHoles) { drawWin(b.windowView || 'train'); board2.material.map = winTex; board2.position.copy(rigCam.position).addScaledVector(dir, D + 0.3); board2.quaternion.copy(rigCam.quaternion); board2.scale.copy(board.scale); } }
      else board2.visible = false;
      toView(rigCam); outline.render(scene, rigCam); return; }
    bench.visible = benchTop.visible = false;
    if (shot.type === 'cake' && S.FX.birthday) { const tfy = rowY(b, 0.22); const ts = heightAt(b, tfy) / 1.7; zoom = 2.6; cx = 0.5 * AR; cy = 1 - tfy + 1.0 * ts; const hw2 = AR / 2 / zoom, hh2 = 0.5 / zoom; cam.left = cx - hw2; cam.right = cx + hw2; cam.top = cy + hh2; cam.bottom = cy - hh2; cam.updateProjectionMatrix(); }
    drawProps(sc, b); drawStairs(sc, b); doodles(t, S, sc, b, line, vis, st); comicFx(t, sc, vis, st, ppOf, S);
    toView(cam); outline.render(scene, cam);
  }
  // ---- Bean Night doodles: speech bubbles, battery meter, big words, red worry notes, dream cloud (all styles can use them) ----
  const DD = { bubble: new Map(), big: new Map(), notes: new Map(), dream: new Map(), dots: [], battery: null, dim: null }; const OVZ = 48;
  const ddAll = () => [...DD.bubble.values(), ...DD.big.values(), ...DD.notes.values(), ...DD.dream.values(), ...DD.dots, DD.battery, DD.dim].filter(Boolean);
  const keep = (map, key, make, max = 40) => { let m = map.get(key); if (!m) { m = make(); scene.add(m); map.set(key, m); if (map.size > max) { const [k0, m0] = map.entries().next().value; if (k0 !== key) { scene.remove(m0); m0.material.map?.dispose(); m0.material.dispose(); map.delete(k0); } } } return m; };
  const lineText = (l) => { const lg = tl.bubbleLang || 'hinglish'; return String((lg === 'hindi' ? l.hindi : lg === 'english' ? l.english : l.hinglish) || l.hinglish || l.hindi || l.english || '').trim(); };
  const isShadow = (id) => !!actors[id]?.shadow;
  const battEv = tl.scenes.flatMap((x) => x.events.filter((e) => e.kind === 'battery')).sort((a_, b_) => a_.t0 - b_.t0);
  function topOf(id) { const hp = headPos(actors[id]); const s = holders[id].h.scale.x; const r = actors[id].parts?.headR || 0.15; return { x: hp.x, y: hp.y + r * s * 1.45, s }; }
  function put(m, x, y, h, sc = 1, z = OVZ) { const vw = cam.right - cam.left, vh = cam.top - cam.bottom; const w = h * m.userData.aspect; const mg = vh * 0.02;
    x = Math.min(cam.right - w / 2 - mg, Math.max(cam.left + w / 2 + mg, x)); y = Math.min(cam.top - h / 2 - mg, Math.max(cam.bottom + h / 2 + mg, y)); m.visible = true; m.scale.set(w * sc, h * sc, 1); m.position.set(x, y, z); return { x, y, w, h, vw }; }
  function doodles(t, S, sc, b, line, vis, st) {
    for (const m of ddAll()) m.visible = false; const vh = cam.top - cam.bottom, px = vh / 720; // one output pixel (720p) in world units
    for (const id of vis) if (actors[id].aura) actors[id].aura.material.opacity = 0.7 + Math.sin(t * 2.4) * 0.15;
    const pop = (t0) => { const q = Math.min(1, Math.max(0, (t - t0) / 0.22)); return q < 1 ? 0.6 + 0.55 * Math.sin(q * Math.PI * 0.75) : 1; };
    // battery meter (above that person, or the top-left corner)
    let battTop = null; const be = battEv.filter((e) => e.t0 <= t && e.t0 >= sc.start - 0.01).pop();
    if (be && t < be.t0 + 3.4) { const prev = battEv[battEv.indexOf(be) - 1]; const v0 = prev ? prev.value : be.value; const v = lerp(v0, be.value, sm(be.t0 + 0.2, be.t0 + 1.0, t)); DD.battery ||= (() => { const m = makeBattery(); scene.add(m); return m; })(); DD.battery.userData.set(Math.round(v), be.color);
      const fade = 1 - sm(be.t0 + 3.0, be.t0 + 3.4, t); DD.battery.material.opacity = fade; const h = 70 * px; if (be.char && vis.includes(be.char)) { const tp = topOf(be.char); battTop = { id: be.char, y: tp.y + h }; put(DD.battery, tp.x, tp.y + h * 0.55, h, pop(be.t0)); } else put(DD.battery, cam.left + h * 2, cam.top - h, h, pop(be.t0)); }
    // speech bubble: the line in chunks above the speaker (inner voice: red glowing words); narrator at the bottom
    if (tl.bean && line) { const txt = lineText(line); const words = txt.split(/\s+/).filter(Boolean); const per = 9; const n = Math.max(1, Math.ceil(words.length / per)); const q = Math.min(n - 1, Math.floor(((t - line.start) / Math.max(0.1, line.end - line.start)) * n));
      const chunk = words.slice(q * per, (q + 1) * per).join(' '); const who = line.char; const red = isShadow(who);
      if (chunk) { const m = keep(DD.bubble, `${line.id}:${q}`, () => makeBubble(chunk, { red })); const H_ = (red ? 0.85 : 0.55) * px * (m.material.map.image.height); const t0 = q === 0 ? line.start : -9;
        if (who !== 'narrator' && vis.includes(who)) { const tp = topOf(who); const y0 = battTop && battTop.id === who ? battTop.y + 10 * px : tp.y + 14 * px; put(m, tp.x, y0 + H_ / 2, H_, pop(t0)); m.material.opacity = 1 - sm(line.end - 0.08, line.end + 0.12, t); }
        else put(m, (cam.left + cam.right) / 2, cam.bottom + H_ / 2 + 30 * px, H_, 1); } }
    // big words ("GO!")
    for (const e of sc.events) if (e.kind === 'big_text' && t >= e.t0 && t < e.t1) { const m = keep(DD.big, e.text + '|' + (e.color || ''), () => makeBigText(e.text, e.color || '#f2f2f2')); put(m, (cam.left + cam.right) / 2, (cam.top + cam.bottom) / 2 + vh * 0.12, vh * 0.3, pop(e.t0) * (1 + 0.04 * Math.sin((t - e.t0) * 9))); m.material.opacity = 1 - sm(e.t1 - 0.3, e.t1, t); }
    // worry attack: red sticky notes appear one by one around the person, the room goes dark
    const TH = S.FX.thoughts; if (TH && vis.includes(TH.char)) { const items = TH.items.length ? TH.items : ['sab dekh rahe hain', 'late ho gaya', 'galat ho jayega', 'kya sochenge log', 'main fail hoon', 'peeche mudo', 'bhaag jao', 'sab hasenge'];
      const N = Math.min(18, Math.max(10, items.length)); const dur = Math.max(1.5, TH.until - TH.t0); const out = 1 - sm(TH.until, TH.until + 0.45, t); const hp = headPos(actors[TH.char]);
      DD.dim ||= (() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x050002, transparent: true, depthWrite: false, toneMapped: false })); m.userData.outlineParameters = { visible: false }; m.material.userData.outlineParameters = { visible: false }; scene.add(m); return m; })();
      DD.dim.visible = true; DD.dim.material.opacity = 0.5 * sm(TH.t0, TH.t0 + 0.8, t) * out; DD.dim.scale.set(AR * 2, 2, 1); DD.dim.position.set(AR / 2, 0.5, 5);
      for (let i = 0; i < N; i++) { const at = TH.t0 + 0.3 + i * Math.min(0.32, (dur * 0.7) / N); if (t < at) continue; const m = keep(DD.notes, TH.char + ':' + i + ':' + items[i % items.length], () => makeNote(items[i % items.length], i), 60);
        const ang = i * 2.39996 + 0.4, rad = 0.3 + 0.6 * ((i * 0.618) % 1); const vw = cam.right - cam.left; const x = hp.x + Math.cos(ang) * rad * vw * 0.42 + Math.sin(t * 1.3 + i) * 4 * px, y = hp.y + Math.sin(ang) * rad * vh * 0.42 + Math.cos(t * 1.1 + i * 2) * 4 * px;
        put(m, x, y, 128 * px, pop(at) * out, OVZ - 1 + i * 0.01); m.rotation.z = (((i * 0.37) % 1) - 0.5) * 0.5; } }
    // dream / imagination: a red-glowing cloud above the dreamer with the place and the people in it
    const DR = S.FX.dream; if (DR && vis.includes(DR.char)) { const want = String(DR.bg || '').toLowerCase(); const bgs = tl.backgrounds || {};
      const bid = bgs[DR.bg] ? DR.bg : Object.keys(bgs).find((k) => want && (k.toLowerCase().includes(want) || String(bgs[k].name || '').toLowerCase().includes(want) || String(bgs[k].place || '').toLowerCase().includes(want))) || BGI(sc);
      const nf = Math.min(4, (DR.with || []).length); const m = keep(DD.dream, bid + ':' + nf, () => makeDreamCloud(bgTex[bid]?.image, nf), 6); const tp = topOf(DR.char);
      const grow = sm(DR.t0 + 0.5, DR.t0 + 1.2, t) * (1 - sm(DR.until, DR.until + 0.6, t)); const vw = cam.right - cam.left; const side = tp.x < (cam.left + cam.right) / 2 ? 1 : -1; const H_ = vh * 0.52;
      const cx_ = Math.min(cam.right - H_ * 0.8, Math.max(cam.left + H_ * 0.8, tp.x + side * vw * 0.2)); const cy_ = Math.min(cam.top - H_ / 2 - vh * 0.03, tp.y + vh * 0.2 + H_ * 0.3) + Math.sin(t * 1.2) * 3 * px;
      if (grow > 0.01) put(m, cx_, cy_, H_, grow);
      for (let i = 0; i < 3; i++) { const d = DD.dots[i] || (DD.dots[i] = (() => { const x = makeDot(); scene.add(x); return x; })()); const k = sm(DR.t0 + i * 0.18, DR.t0 + 0.2 + i * 0.18, t) * (1 - sm(DR.until, DR.until + 0.5, t)); if (k < 0.01) continue;
        const f = (i + 1) / 4; put(d, lerp(tp.x, cx_ - side * H_ * 0.45, f), lerp(tp.y + 6 * px, cy_ - H_ * 0.4, f), (14 + i * 9) * px, k); } }
  }
  // ---- v1.54.17 comic effects: hit bursts with a word, steam from angry heads, speed streaks behind runners, dizzy stars (Life & motion → Comic effects, 0 = off) ----
  const CX = { imp: new Map(), puffs: [], streaks: [], stars: [], dust: [], hits: new Map() };
  function hitsOf(sc) { const ev = evOf(sc); let hm = CX.hits.get(sc.index); if (!hm || hm.ev !== ev) { hm = { ev, list: hitMoments(ev) }; CX.hits.set(sc.index, hm); } return hm; }
  function jellyOf(sc, id, t) { if ((tl.edits?.life?.squash ?? 1) <= 0) return null; let d = null; for (const h of hitsOf(sc).list) if (h.who === id && t >= h.t && t < h.t + 0.9) d = t - h.t; return d; } /* v1.54.53 a person who gets hit wobbles like jelly */
  const cpool = (arr, i, make) => arr[i] || (arr[i] = (() => { const m = make(); scene.add(m); return m; })());
  function comicFx(t, sc, vis, st, ppOf, S) {
    for (const m of [...CX.imp.values(), ...CX.puffs, ...CX.streaks, ...CX.stars, ...CX.dust]) m.visible = false;
    const K = Math.max(0, Number(tl.edits?.life?.comic ?? 1)); if (K <= 0) return; const vh = cam.top - cam.bottom, px = vh / 720;
    const hm = hitsOf(sc);
    let n = 0; for (const h of hm.list) { const dt = t - h.t; if (dt < -0.02 || dt > 0.6) continue;
      const words = HIT_WORDS[h.kind] || HIT_WORDS.fight; const word = words[Math.floor(hs01(sc.index + '|' + h.t.toFixed(2)) * words.length) % words.length]; const key = word + '|' + (n % 3); n++;
      let m = CX.imp.get(key); if (!m) { m = makeImpact(word, n * 0.7); scene.add(m); CX.imp.set(key, m); }
      let x, y; if (h.who && vis.includes(h.who)) { const hp = headPos(actors[h.who]); x = hp.x; y = hp.y + 0.02; } else if (h.by && vis.includes(h.by)) { const hp = handPos(actors[h.by]); x = hp.x + (st[h.by].face || 1) * 0.05; y = hp.y + 0.04; } else continue;
      const q = Math.min(1, Math.max(0, dt) / 0.1); const s = (q < 1 ? 0.45 + 0.8 * q : 1.25 - 0.25 * Math.min(1, (dt - 0.1) / 0.2)) * (1 - sm(0.45, 0.6, dt));
      put(m, x + (hs01(word + n) - 0.5) * 30 * px, y + 40 * px, 150 * px * Math.min(1.3, K), s, OVZ + 1); m.rotation.z = (hs01(key + h.t) - 0.5) * 0.4; }
    let np = 0, ns = 0, nz = 0, nd = 0;
    for (const id of vis) { const a = actors[id], c = st[id], pp = ppOf[id]; const hs = holders[id].h.scale.y; const H = (a.height || 1.7) * hs; const r = (a.parts?.headR || 0.15) * holders[id].h.scale.x;
      // steam: puffs rise from both sides of an angry head
      if (pp && /^(angry|furious)$/.test(pp.emotion || '') && !c.lie) { const tp = topOf(id); for (let i = 0; i < 4; i++) { const life = (t * 1.25 + i * 0.25 + hs01(id) ) % 1; const side = i % 2 ? 1 : -1; const m = cpool(CX.puffs, np++, makePuff);
        put(m, tp.x + side * r * (0.55 + life * 0.9), tp.y - r * 0.5 + life * r * 1.6, r * (0.55 + life * 0.6) * Math.min(1.3, K) * 1.4, 1, OVZ - 2); m.material.opacity = (1 - life) * 0.9; } }
      // v1.54.53 dust puffs at the feet: skid stop, run start
      if (pp && (pp.skid > 0 || pp.runIn) && !c.lie && !c.inV) { const hx = holders[id].h.position.x, y0 = holders[id].h.position.y, f = c.face || 1; const q0 = pp.skid > 0 ? 1 - pp.skid : (t * 2.2) % 1;
        for (let i = 0; i < 3; i++) { const q = Math.min(1, q0 + i * 0.12); const m = cpool(CX.dust, nd++, makeDust); put(m, hx + (pp.skid > 0 ? f * 0.12 * H : -f * 0.1 * H) - f * (i * 0.06 + q * 0.12) * H, y0 + 0.03 * H + q * 0.06 * H, H * (0.09 + 0.1 * q) * Math.min(1.3, K), 1, OVZ - 3); m.material.opacity = (1 - q) * 0.95; } }
      // speed streaks behind someone running (not in chases: those have their own lines)
      if ((c.run || (c.walk && (pp?.walkStyle || a.ch?.walk_style) === 'cartoon_run')) && !S.chasing && !c.inV && !c.lie) { const hx = holders[id].h.position.x, y0 = holders[id].h.position.y, f = c.face || 1; for (let i = 0; i < 5; i++) { const ph = (t * 3.2 + i * 0.37) % 1; const m = cpool(CX.streaks, ns++, makeStreak);
        put(m, hx - f * (0.1 * H + ph * 0.3 * H), y0 + H * (0.2 + 0.15 * i), 0.022 * H, 1, OVZ - 3); m.scale.x *= f; m.material.opacity = (1 - ph) * 0.8 * Math.min(1, K); } }
      // dizzy stars for 2.5 s after someone falls / faints
      const fall = hm.list.find((h) => h.fall && h.who === id && t >= h.t && t < h.t + 2.6); if (fall) { const hp = headPos(a); const k = 1 - sm(fall.t + 2.1, fall.t + 2.6, t); for (let i = 0; i < 3; i++) { const an = t * 5 + i * 2.094; const m = cpool(CX.stars, nz++, makeStar);
        put(m, hp.x + Math.cos(an) * r * 1.4, hp.y + r * 1.1 + Math.sin(an) * r * 0.35, r * 0.55 * k, 1, OVZ - 1); m.rotation.z = t * 4 + i; } } } }
  function doorWorld(m, seat) { if (m.doors) { const sx = m.seats[Math.min(seat, m.seats.length - 1)][0]; return m.doors.reduce((b_, d) => (Math.abs(d - sx) < Math.abs(b_ - sx) ? d : b_), m.doors[0]); } return seat > 0 && m.seats[1] ? m.seats[1][0] : m.doorX; }
  // timeline editor helpers: forget cached plans after an edit, find the person under the mouse, mouse → stage position
  let lastVis = []; const _render = renderAt;
  function editorInfo(t) { const sc = sceneAt(t); const b = B(sc); const TQ = tallOn(sc); return { scene: sc.index, b, tallK: TQ ? KT : 0, marks: marks(b).map((m) => ({ type: m.type, x: TQ ? sqx(m.x) : m.x, y: m.y })), cam: { l: cam.left, r: cam.right, t: cam.top, b: cam.bottom }, AR }; }
  function pick(nx, ny) { const wx = cam.left + nx * (cam.right - cam.left), wy = cam.top - ny * (cam.top - cam.bottom); let best = null, bd = 1e9;
    for (const [id, H] of Object.entries(holders)) { if (!H.h.visible) continue; const s = H.h.scale.y; const ht = (actors[id].height || 1.7) * s; const cx = H.h.position.x, y0 = H.h.position.y; if (wy < y0 - 0.02 || wy > y0 + ht + 0.02) continue; const d = Math.abs(wx - cx); if (d < 0.35 * ht && d < bd) { bd = d; best = id; } }
    return best; }
  function toStage(nx, ny, t) { const sc = sceneAt(t); const b = B(sc); const wx = cam.left + nx * (cam.right - cam.left), wy = cam.top - ny * (cam.top - cam.bottom); const fy = 1 - wy;
    const xf = tallOn(sc) ? 0.5 + (wx / AR - 0.5) / KT : wx / AR; /* v1.56.10 */ return { x: Math.min(1.05, Math.max(-0.05, xf)), row: Math.min(1, Math.max(0, (fy - b.groundNear) / Math.min(-0.001, b.groundFar - b.groundNear))), feetY: fy }; }
  function invalidate() { plan.clear(); bCache.clear(); for (const k of Object.keys(odo)) delete odo[k]; }
  // Video Doctor: who is where at time t, which shot, who speaks
  function inspect(t) { const sc = sceneAt(t); const S = stateAt(sc, t); const b = B(sc); let shot = { type: 'wide' }; for (const x of autoShots(tl)) if (t >= x.t0 && t < x.t1) shot = x; for (const x of tl.edits?.cams || []) if (t >= x.t0 && t < x.t1) shot = x;
    const line = lineAt(t); return { scene: sc.index, t, shot: { type: shot.type, char: shot.char, t0: shot.t0, t1: shot.t1 }, speaker: line?.char || null, gapNear: (0.42 * b.heightNear) / AR,
      chars: Object.entries(S.C).filter(([, c]) => c.visible && !c.inV).map(([id, c]) => ({ id, x: c.x, row: c.row, feetY: c.feetY ?? rowY(b, c.row), sit: c.sit > 0.5, lie: c.lie > 0.5, getUp: c.getUp || 0, face: c.face, back: !!c.back, leaving: !!c.leaving, touch: !!(c.link || c.linkLead || c._touch || c.grab) })) }; }
  // editor: where shoulders, hands and the head are on screen (0–1), so they can be grabbed and dragged
  function poseHandles(id) { const a = actors[id]; if (!a || !holders[id]?.h.visible) return null; const wp = (o) => { if (!o) return null; o.updateWorldMatrix(true, false); return V3().setFromMatrixPosition(o.matrixWorld); };
    const toN = (v) => v && { x: (v.x - cam.left) / (cam.right - cam.left), y: (cam.top - v.y) / (cam.top - cam.bottom) }; const bone = (n, vrmName) => (a.vrm ? a.vrm.humanoid.getRawBoneNode(vrmName) : a.bones[n]);
    let shF, elF, hF, shB, elB, hB; if (a.flat) { const P = a.parts; shF = wp(P.armF.top); elF = wp(P.armF.knee); hF = wp(a.bones.RightHand); shB = wp(P.armB.top); elB = wp(P.armB.knee); hB = wp(a.bones.LeftHand); }
    else { shF = wp(bone('RightArm', 'rightUpperArm')); elF = wp(bone('RightForeArm', 'rightLowerArm')); hF = wp(bone('RightHand', 'rightHand')); shB = wp(bone('LeftArm', 'leftUpperArm')); elB = wp(bone('LeftForeArm', 'leftLowerArm')); hB = wp(bone('LeftHand', 'leftHand')); }
    const len = (s, e, h) => (s && e && h ? (s.distanceTo(e) + e.distanceTo(h)) / (cam.right - cam.left) : 0.05);
    return { flat: !!a.flat, fwd: a.flat ? Math.sign(a.o.scale.x) || 1 : 1, shF: toN(shF), hF: toN(hF), shB: toN(shB), hB: toN(hB), head: toN(headPos(a)), armLen: len(shF, elF, hF), aspect: AR }; }
  return { setScale: (k) => { const r = (perf.scale || 1) * Math.max(0.25, Math.min(1, k)); if (Math.abs(renderer.getPixelRatio() - r) > 0.01) renderer.setPixelRatio(r); }, vcamAt: (t) => { const sc = sceneAt(t); const S_ = stateAt(sc, t); if (S_.inside) return 0.5; /* v1.62 inside-car shot: the 9:16 window stays in the middle, not on the speaker */ if (!tallOn(sc) && !['center', 'both'].includes(vcamMode(sc))) return null; return vcamX(sc, S_, t); }, tallAt: (t) => tallOn(sceneAt(t)), setVert: (on) => { if (VIEW || !!on === vMode) return false; vMode = !!on; invalidate(); return true; }, setView: (x) => { if (VIEW) VIEW.x = Math.max(0, Math.min(1, x)); }, ambientAuto: (i) => (tl.scenes[i] ? ambAuto(tl.scenes[i]) : []), loadProp: (f) => loadProp(f).then(() => true).catch(() => false), poseHandles, renderAt: _render, pick, toStage, invalidate: () => { invalidate(); evCache.clear(); return MV.refresh(); }, editorInfo, inspect, characters: () => Object.keys(actors) };
}
