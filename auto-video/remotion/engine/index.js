// The 3D engine used inside Remotion: builds sets + actors from the timeline, then renderAt(t) poses everything
// deterministically for time t (seconds) and renders. No state between frames → safe for parallel rendering.
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import { darkAt } from '../../app/render/compose.js';
import { makeKit, buildSet, buildPiece, PIECE_SEATS, PIECE_SEAT_H } from './sets.js';
import { loadActorKit, createActor, poseActor, headPos, handPos, palmAt, sipUp, dirs } from './actors.js';
import { setupMoves, isMove } from './moves.js';
export { loadActorKit, createActor, poseActor, headPos } from './actors.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const sm = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
const SEATED_DEFAULT = new Set(['cafe', 'home', 'office', 'police', 'classroom', 'park']);
const LOC_BOUNDS = { cafe: [5.6, 4.6], home: [5.1, 4.1], haveli: [5.6, 4.6], kitchen: [4.3, 4.1], office: [5.6, 4.6], police: [5.6, 4.6], classroom: [5.6, 4.6] };

import { storyEvents } from './storyev.js';
import { fitMarks } from './marks.js';
import { createStageEngine } from './stage.js';
import { shotAt as sharedShot, warpTime } from './camfx.js';
import { bigReact, bigFace } from './drama.js';
import { emphAt, talkKind, startle } from './acting.js';
import { wordTalkOld } from './words.js';
import { spanOf, poseAt, poseTurn } from './pose.js';
// every engine: the picture's clock bends for slow motion / speed ramp / freeze frame
export async function createEngine(o) { const e = await createEngineRaw(o); const r = e.renderAt; e.renderAt = (t) => r(warpTime(o.tl, t)); return e; }
/* v1.56.13 three.js works out a moving (skinned) body's size by moving every point of it on the CPU, once per body: with 7 people that is ~900k points and froze the first frame of a scene for seconds. The size is only used to sort what is drawn first (these bodies are never culled), and three never updates it later anyway, so the body's resting size is used instead: same order, no freeze */
{ const P_ = THREE.SkinnedMesh.prototype; if (!P_.__vmFastBS) { P_.__vmFastBS = true; P_.computeBoundingSphere = function () { const g = this.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); this.boundingSphere = (this.boundingSphere || new THREE.Sphere()).copy(g.boundingSphere); this.boundingSphere.radius *= 1.5; }; } }
async function createEngineRaw({ canvas, width, height, tl, url, view = null, live = false }) {
  /* v1.54.66 a real 9:16 render: the picture is the same 16:9 world, but only a 9:16 window of it is drawn, at full 1080×1920 sharpness, and the window slides to whoever talks */ const VIEW = view ? { w: view.w, h: view.h, fw: Math.round(view.h * width / height), x: 0.5 } : null; const toView = (c) => { if (VIEW) c.setViewOffset(VIEW.fw, VIEW.h, Math.round(VIEW.x * (VIEW.fw - VIEW.w)), 0, VIEW.w, VIEW.h); };
  if (tl.mode === 'stage') return createStageEngine({ canvas, width, height, tl, url, view, live });
  const style = tl.style; const realistic = style === 'realistic';
  const perf = tl.perf || {};
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: perf.aa !== false, preserveDrawingBuffer: !live }); /* v1.56.13 the editor copies the picture straight after drawing it: no need to keep the buffer */
  renderer.setPixelRatio(perf.scale || 1); renderer.setSize(VIEW ? VIEW.w : width, VIEW ? VIEW.h : height, false);
  renderer.shadowMap.enabled = perf.shadows !== false; renderer.shadowMap.type = realistic ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  renderer.toneMapping = realistic ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const outline = style === 'anime' ? new OutlineEffect(renderer, { defaultThickness: 0.0035, defaultColor: [0.08, 0.06, 0.06] }) : null;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, width / height, 0.05, 300);
  if (realistic) { const hdr = await new RGBELoader().loadAsync(url('assets/venice_sunset_1k.hdr')); hdr.mapping = THREE.EquirectangularReflectionMapping; scene.environment = hdr; scene.environmentIntensity = 0.35; }

  // lights
  const sun = new THREE.DirectionalLight(0xffffff, 2); sun.castShadow = true; sun.shadow.mapSize.set(realistic ? 2048 : 1024, realistic ? 2048 : 1024); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 60 }); scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x6b5440, 1); scene.add(hemi);
  const amb = new THREE.AmbientLight(0xffffff, 0.25); scene.add(amb);

  // sets (only the locations that the story uses)
  const kit = makeKit(style); kit.noLamps = !!perf.noLamps; const sets = {};
  for (const sc of tl.scenes) if (!sets[sc.location]) { sets[sc.location] = buildSet(sc.location, kit); scene.add(sets[sc.location].group); }
  // v1.54.46 a picture behind the people instead of the 3D room (editor → Background): the room hides, a see-through floor keeps the shadows
  const PIC = {}; const picTex = {};
  // v1.54.52 how bright the picture is, which side the light comes from, its main colour → the people are lit to match
  function picInfo(im) { try { const c = document.createElement('canvas'); c.width = 48; c.height = 27; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 48, 27); const d = x.getImageData(0, 0, 48, 27).data; let r = 0, g = 0, b = 0, L = 0, sx = 0, sw = 0; const n = d.length / 4;
      for (let i = 0; i < n; i++) { const R = d[i * 4] / 255, G = d[i * 4 + 1] / 255, B = d[i * 4 + 2] / 255; const l = 0.2126 * R + 0.7152 * G + 0.0722 * B; r += R; g += G; b += B; L += l; const w = Math.pow(l, 4); sx += (i % 48) / 47 * w; sw += w; }
      return { lum: L / n, cx: sw > 0 ? sx / sw : 0.5, avg: [r / n, g / n, b / n] }; } catch { return null; } }
  for (const sc of tl.scenes) { const id = sc.picBg; const b = id && tl.backgrounds?.[id]; if (!b?.file) continue;
    try { if (!picTex[id]) picTex[id] = await new Promise((ok, fail) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => { const t = new THREE.Texture(i); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.userData.info = picInfo(i); ok(t); }; i.onerror = () => fail(new Error('background not found')); i.src = url(b.file); }); PIC[sc.index] = picTex[id]; } catch (e) { console.warn(e.message); } }
  // v1.54.50 things in a hand (your PNG, editor "In the hand") in 3D rooms too — before only the 2D stage drew them
  const holdTex = {}; const holdMesh = new WeakMap(); const holdAll = new Set();
  const loadHold = (file) => holdTex[file] || (holdTex[file] = new Promise((ok, fail) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => { const t = new THREE.Texture(i); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; holdTex[file] = t; ok(t); }; i.onerror = () => { delete holdTex[file]; fail(new Error('picture not found')); }; i.src = url(file); }));
  for (const h of tl.edits?.holds || []) { try { await loadHold(h.file); } catch (e) { console.warn('hold', e.message); } }
  for (const sc of tl.scenes) for (const f of sc.picFurn || []) if (f.type === 'png' && f.file) { try { await loadHold(f.file); } catch (e) { console.warn('piece', e.message); } }
  function holdsNow(sc, t) { const out = []; for (const h of tl.edits?.holds || []) { if (h.scene !== sc.index || !h.file) continue; const [t0, t1] = spanOf(tl, sc, h); const GIVE = 0.6;
      if (t >= t0 && t < t1) out.push({ h, who: h.char, hand: h.hand || 'F', reach: h.to && t > t1 - GIVE ? 2 : 1 });
      else if (h.to && t >= t1 && t < t1 + GIVE) out.push({ h, who: h.char, hand: h.hand || 'F', reach: 2, pass: (t - t1) / GIVE }, { h, who: h.to, hand: 'F', reach: 2, recv: true });
      else if (h.to && t >= t1 + GIVE && t < t1 + GIVE + Math.max(0.5, Number(h.toDur) || 3)) out.push({ h, who: h.to, hand: 'F', reach: 1 }); }
    return out; }
  const handBone = (a, hand) => a.vrm ? a.vrm.humanoid.getRawBoneNode(hand === 'B' ? 'leftHand' : 'rightHand') : a.bones?.[hand === 'B' ? 'LeftHand' : 'RightHand'];
  function drawHolds(sc, t, st) { for (const m of holdAll) m.visible = false;
    for (const x of holdsNow(sc, t)) { if (x.recv) continue; const h = x.h; const a = actors[x.who]; if (!a || !st[x.who]?.visible) continue; const tex = holdTex[h.file]; if (!tex || tex instanceof Promise) { loadHold(h.file).catch(() => {}); continue; } const n = handBone(a, x.hand); if (!n) continue;
      let m = holdMesh.get(h); if (!m || m.material.map !== tex) { const mt = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.04, toneMapped: false, side: THREE.DoubleSide }); mt.userData.outlineParameters = { visible: false }; m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mt); scene.add(m); holdMesh.set(h, m); holdAll.add(m); }
      a.o.updateMatrixWorld(true); const p = new THREE.Vector3(); n.getWorldPosition(p); const fs = n.children.filter((c) => /index|middle|ring|little|pinky/i.test(c.name || '')); if (fs.length) { const m_ = new THREE.Vector3(); for (const c of fs) m_.add(c.getWorldPosition(new THREE.Vector3())); m_.divideScalar(fs.length); p.lerp(m_, 0.7); }
      if (x.pass != null && h.to && actors[h.to] && st[h.to]?.visible) { const q = new THREE.Vector3(); handBone(actors[h.to], 'F')?.getWorldPosition(q); const k = x.pass * x.pass * (3 - 2 * x.pass); p.lerp(q, k); }
      const sz = (Number(h.scale) || 0.3) * 1.7 * 0.6; const asp = tex.image.width / tex.image.height; m.scale.set(sz * asp * (h.flip ? -1 : 1), sz, 1);
      m.position.set(p.x, p.y + sz * (h.dy != null && h.dy !== '' ? Number(h.dy) || 0 : 0.08), p.z); m.quaternion.copy(camera.quaternion); /* the picture always faces the camera */ m.visible = true; } }
  const shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.32 })); shadowFloor.rotation.x = -Math.PI / 2; shadowFloor.position.y = 0.001; shadowFloor.receiveShadow = true; shadowFloor.visible = false; scene.add(shadowFloor);
  // big pieces (walls, floor, ceiling, sky) and wall things hide behind a picture; chairs, tables and other furniture on the floor stay so people still sit on something
  const _bb = new THREE.Box3(), _sz = new THREE.Vector3();
  for (const S_ of Object.values(sets)) { S_.group.updateMatrixWorld(true); for (const ch of S_.group.children) { if (ch.isLight) continue; _bb.setFromObject(ch); if (_bb.isEmpty()) continue; _bb.getSize(_sz); const arch = Math.max(_sz.x, _sz.z) > 3.2 || _sz.y > 2.6 || _bb.min.y > 0.9 || (_sz.y < 0.06 && _bb.min.y < 0.12) || _sz.y > 1.35; /* v1.54.50 also flat floor marks (road lines, rugs) and tall panels (partitions, doors, shelves) */ if (!arch) { const c_ = new THREE.Vector3(); _bb.getCenter(c_); ch.userData.picC = S_.group.worldToLocal(c_); } /* big pieces + things hanging high on walls; a table or chair (one object) standing on the floor stays */ ch.traverse((o) => { if (o.isMesh) o.userData.arch = arch; }); } }
  const archVis = (S_, on) => S_.group.traverse((o) => { if (o.isMesh && o.userData.arch) o.visible = on; });
  const coverFit = (t) => { const im = t.image; if (!im) return; const ia = im.width / im.height, va = width / height; if (ia > va) { t.repeat.set(va / ia, 1); t.offset.set((1 - va / ia) / 2, 0); } else { t.repeat.set(1, ia / va); t.offset.set(0, (1 - ia / va) / 2); } };

  if (perf.actorShadowsOnly !== false) for (const S of Object.values(sets)) S.group.traverse((m) => { if (m.isMesh) m.castShadow = false; });
  // actors
  const akit = await loadActorKit(url); const actors = {};
  for (const ch of tl.story.characters) {
    if (ch.hidden || ch.id === 'narrator') continue;
    const cast = (tl.cast && tl.cast[ch.id]) || { file: 'assets/AvatarSample_C.vrm', type: 'vrm' };
    try { actors[ch.id] = await createActor(akit, scene, ch, cast, { old: tl.edits?.finish?.old3 !== false, simpleMat: perf.simpleMat ? kit.grad : null, toon: kit.toon ? kit.grad : null }); }
    catch (e) { console.warn('Actor failed, using fallback:', e.message); actors[ch.id] = await createActor(akit, scene, ch, ch.gender === 'female' ? { file: 'assets/AvatarSample_A.vrm', type: 'vrm' } : { file: 'assets/AvatarSample_C.vrm', type: 'vrm' }, { old: tl.edits?.finish?.old3 !== false, simpleMat: perf.simpleMat ? kit.grad : null }); }
  }
  const MV = await setupMoves({ tl, actors, url, scene, castOf: (id) => tl.cast?.[id] }); /* v1.47 moves library */
  // props
  const cupMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.09, 16), cupMat); cup.castShadow = true; scene.add(cup);
  const phone = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.15, 0.012), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3 })); scene.add(phone);

  // ---------- director ----------
  const lineAt = (t) => tl.lines.find((l) => t >= l.start && t < l.end) || null;
  const sceneAt = (t) => { let s = tl.scenes[0]; for (const sc of tl.scenes) if (t >= sc.start - 0.001) s = sc; return s; };
  const MOVE = new Set(['sit', 'stand', 'exit', 'enter', 'run_exit']); const evCache = new Map();
  function evOf(sc) { const acts = (tl.edits?.acts || []).filter((a) => a.scene === sc.index && sc.cast.includes(a.char)); const hid = (tl.edits?.hideEvents || []).filter((k) => k.startsWith(sc.index + '|')); const base = storyEvents(tl, sc); /* v1.54.44 hidden / moved story actions, together-entries */ if (!acts.length) return MV.expand(sc, base, sc.end); const key = JSON.stringify(hid) + JSON.stringify(tl.edits?.evMoves || {}) + JSON.stringify(tl.edits?.soloEnter || {}) + (tl.edits?.groupWalk === false) + JSON.stringify(acts); const c = evCache.get(sc.index); if (c?.key === key) return c.ev;
    const ev = [...base, ...acts.map((a) => ({ kind: MOVE.has(a.name) ? a.name : 'gesture', name: a.name, char: a.char, t0: spanOf(tl, sc, a)[0], t1: Math.max(spanOf(tl, sc, a)[0] + 0.4, spanOf(tl, sc, a)[1]), target: a.target || null, speed: a.speed, react: a.react }))].sort((x, y) => x.t0 - y.t0); const ev2 = MV.expand(sc, ev, sc.end); evCache.set(sc.index, { key, ev: ev2 }); return ev2; }
  const faceAt = (sc, id, t) => { let f = null; for (const x of tl.edits?.faces || []) if (x.scene === sc.index && x.char === id && t >= spanOf(tl, sc, x)[0] && t < spanOf(tl, sc, x)[1]) f = x; return f; };
  function slotOf0(sc, id) { const S = sets[sc.location]; const i0 = sc.cast.indexOf(id); const i = i0 < 0 ? 0 : i0; const n = sc.cast.length;
    if (n <= S.slots.length) return S.slots[i % S.slots.length];
    /* v1.56.6 more people than the place has spots: everybody stands in one loose line across the place (a small zig-zag), nobody on top of anybody */
    const L = S.slots.map((q) => q.stand); const cx = L.reduce((a_, q) => a_ + q.pos.x, 0) / L.length, cz = L.reduce((a_, q) => a_ + q.pos.z, 0) / L.length; const yw = Math.atan2(L.reduce((a_, q) => a_ + Math.sin(q.yaw), 0), L.reduce((a_, q) => a_ + Math.cos(q.yaw), 0));
    const sp = Math.min(0.85, 5.6 / Math.max(1, n - 1)); const base = S.slots[i % S.slots.length];
    return { stand: { pos: V3(cx + (i - (n - 1) / 2) * sp, 0, cz + (i % 2 ? -0.35 : 0.1)), yaw: yw * 0.5 }, seat: base.seat }; }
  // v1.54.51 your own furniture in front of a picture (editor → Background → Your furniture): sc.picFurn = [{ type, x, z, rot, scale, color, who, who2 }]
  // a person given a seat (or, with no names set, the cast in order) sits there; with the 3D furniture off, the others stand
  const furnG = new THREE.Group(); scene.add(furnG); let furnKey = null; const seatCache = new Map();
  const userFurn = (sc) => (PIC[sc.index] && Array.isArray(sc.picFurn) ? sc.picFurn : []);
  function syncFurn(sc) { const L = userFurn(sc); const key = sc.index + '|' + JSON.stringify(L); if (key === furnKey) return; furnKey = key;
    for (const c of [...furnG.children]) { furnG.remove(c); c.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } }); }
    for (const [fi, f] of L.entries()) { try { let p; if (f.type === 'png') { const tex = holdTex[f.file]; if (!tex || tex instanceof Promise) { if (f.file) loadHold(f.file).then(() => { furnKey = null; }).catch(() => {}); continue; }
        const mt = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05, toneMapped: false, side: THREE.DoubleSide }); mt.userData.outlineParameters = { visible: false }; const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mt); const asp = tex.image.width / tex.image.height; m.scale.set(1.2 * asp * (f.flip ? -1 : 1), 1.2, 1); m.position.y = 0.6; m.castShadow = true; const g = new THREE.Group(); g.add(m); p = { group: g }; }
      else p = buildPiece(f.type, kit, f.color); p.group.userData.fi = fi; p.group.position.set(Number(f.x) || 0, 0, Number(f.z) || 0); p.group.rotation.y = ((Number(f.rot) || 0) * Math.PI) / 180; p.group.scale.setScalar(Math.max(0.4, Math.min(2.5, Number(f.scale) || 1))); furnG.add(p.group); } catch (e) { console.warn('piece', e.message); } } }
  function userSeats(sc) { const L = userFurn(sc); if (!L.length) return null; const key = JSON.stringify(L) + sc.cast.join(','); const c = seatCache.get(sc.index); if (c?.key === key) return c.map;
    const seats = []; for (const f of L) { const loc = f.type === 'png' ? (f.sit ? [[0, 0.15]] : null) : PIECE_SEATS[f.type]; if (!loc) continue; const s = Math.max(0.4, Math.min(2.5, Number(f.scale) || 1)), r = ((Number(f.rot) || 0) * Math.PI) / 180, cs = Math.cos(r), sn = Math.sin(r);
      loc.forEach(([lx, lz, ly, mode], k) => { const x = (Number(f.x) || 0) + (lx * cs + lz * sn) * s, z = (Number(f.z) || 0) + (-lx * sn + lz * cs) * s; const side = mode === 'side' ? V3(cs, 0, -sn).multiplyScalar((lx < 0 ? -1 : 1) * 0.6) : null; seats.push({ who: k === 0 ? f.who : f['who' + (k + 1)], pos: V3(x, 0, z), yaw: r + (ly || 0), side, h: PIECE_SEAT_H * s }); }); }
    const map = {}; for (const st of seats) if (st.who && st.who !== '-' && sc.cast.includes(st.who) && !map[st.who]) { map[st.who] = st; st.used = true; }
    const free = seats.filter((st) => !st.used && st.who !== '-' && !(st.who && sc.cast.includes(st.who))); for (const id of sc.cast) { if (map[id] || !free.length) continue; if (seats.some((st) => st.who === id)) continue; map[id] = free.shift(); }
    for (const id in map) { const st = map[id]; map[id] = { stand: { pos: st.pos.clone().add(st.side || V3(Math.sin(st.yaw) * 0.55, 0, Math.cos(st.yaw) * 0.55)), yaw: st.yaw }, seat: { pos: st.pos.clone(), yaw: st.yaw }, seatH: st.h, user: true }; }
    seatCache.set(sc.index, { key, map }); return map; }
  function slotOf(sc, id) { const m = userSeats(sc); if (m?.[id]) return m[id]; const s0 = slotOf0(sc, id); if (PIC[sc.index] && sc.picKeep === false) return { stand: s0.stand, seat: null }; return s0; }
  // v1.58.1 the editor's walks (Walk to, Run, path, group, walk patterns) in 3D rooms: x 0..1 = left..right of the floor, row 0..1 = front..back
  const FLOOR = {};
  function floorBox(sc) { const k = sc.location; if (FLOOR[k]) return FLOOR[k]; let x0 = -4.2, x1 = 4.2, zf = 2.4, zb = -3.6; const S = sets[k];
    try { const b = new THREE.Box3().setFromObject(S.group); if (Number.isFinite(b.min.x) && b.max.x - b.min.x > 3) { x0 = Math.max(x0, b.min.x + 0.7); x1 = Math.min(x1, b.max.x - 0.7); zf = Math.min(zf, b.max.z - 0.7); zb = Math.max(zb, b.min.z + 0.7); } } catch {}
    if (x1 - x0 < 2) { x0 = -2; x1 = 2; } if (zf - zb < 1.5) { zf = 1.5; zb = -1.5; } return (FLOOR[k] = { x0, x1, zf, zb }); }
  const toWorld = (sc, x, row) => { const f = floorBox(sc); return V3(f.x0 + (f.x1 - f.x0) * x, 0, f.zf + (f.zb - f.zf) * row); };
  const fromWorld = (sc, p) => { const f = floorBox(sc); return { x: (p.x - f.x0) / (f.x1 - f.x0), row: (p.z - f.zf) / (f.zb - f.zf) }; };
    const A_ = 0.22, natS = (k) => { const v = 1 / (1 - A_ / 2); return k < A_ ? (v * k * k) / (2 * A_) : v * (k - A_ / 2); }, natB = (k) => { const v = 1 / (1 - A_); return k < A_ ? (v * k * k) / (2 * A_) : k > 1 - A_ ? 1 - (v * (1 - k) * (1 - k)) / (2 * A_) : v * (k - A_ / 2); }; /* v1.59.1 natural start / stop: speed grows (or fades) over the first (last) 22%, then stays even */
  const EASE = { smooth: (k) => k * k * (3 - 2 * k), in: (k) => k * k, out: (k) => 1 - (1 - k) * (1 - k), start: natS, stop: (k) => 1 - natS(1 - k), both: natB };
  function editWalks(sc, id, t, st) { const W = (tl.edits?.walks || []).filter((w) => w.scene === sc.index && w.char === id && w.toX != null).sort((a, b) => a.at - b.at); if (!W.length || !st.visible) return;
    const tF = sc.start + (Number(W[0].at) || 0); let p = st.pos.clone(); if (t > tF && !editWalks._in) { editWalks._in = true; try { const s0 = bodyState(sc, id, tF - 1e-3); if (s0.visible) p = s0.pos.clone(); } finally { editWalks._in = false; } } /* v1.59.1 start from where they were when the first part began (not from where the story would move them later) */
    let dist = 0, yaw = null, row0 = fromWorld(sc, p).row, pEnd = -9;
    for (const w of W) { const t0 = sc.start + (Number(w.at) || 0), d = Math.max(0.2, Number(w.dur) || 1);
      if (t < t0) { if (yaw != null && t0 - pEnd < 0.15) { const to = toWorld(sc, Math.max(-0.08, Math.min(1.08, Number(w.toX))), w.toRow != null ? Math.max(0, Math.min(1, Number(w.toRow))) : row0); if (Math.hypot(to.x - p.x, to.z - p.z) > 0.02) { const y1 = Math.atan2(to.x - p.x, to.z - p.z); yaw += Math.atan2(Math.sin(y1 - yaw), Math.cos(y1 - yaw)) * 0.5; } } break; } /* v1.58.1 a tiny gap between two parts keeps the half turn */
      const to = toWorld(sc, Math.max(-0.08, Math.min(1.08, Number(w.toX))), w.toRow != null ? Math.max(0, Math.min(1, Number(w.toRow))) : row0); const L = Math.hypot(to.x - p.x, to.z - p.z); const k = Math.min(1, (t - t0) / d);
      if (k < 1) { const i_ = W.indexOf(w), pv_ = W[i_ - 1], nx_ = W[i_ + 1], jb_ = !!pv_ && Math.abs(t0 - (sc.start + (Number(pv_.at) || 0) + Math.max(0.2, Number(pv_.dur) || 1))) < 0.15, ja_ = !!nx_ && Math.abs(sc.start + (Number(nx_.at) || 0) - (t0 + d)) < 0.15; const ek_ = w.ease || (w.line || (jb_ && ja_) ? 'steady' : jb_ ? 'stop' : ja_ ? 'start' : 'both'); /* v1.69.4 3D walks start and stop gently by default too (Auto) */ const e = (EASE[ek_] || ((v) => v))(k); st.pos = p.clone().lerp(to, e); st.sit = 0; if (L > 0.02) { const y1 = Math.atan2(to.x - p.x, to.z - p.z); const wrap = (v) => Math.atan2(Math.sin(v), Math.cos(v)); let yy = y1;
          if (yaw != null && k < 0.3 && Math.abs(t0 - pEnd) < 0.15) yy = yaw + wrap(y1 - yaw) * (0.5 + 0.5 * (k / 0.3)); /* v1.58.1 smooth corner: half of the turn before the corner, half after */
          const nx = W[W.indexOf(w) + 1]; if (nx && k > 0.7 && Math.abs(sc.start + (Number(nx.at) || 0) - (t0 + d)) < 0.15) { const to2 = toWorld(sc, Math.max(-0.08, Math.min(1.08, Number(nx.toX))), nx.toRow != null ? Math.max(0, Math.min(1, Number(nx.toRow))) : (w.toRow ?? row0)); if (Math.hypot(to2.x - to.x, to2.z - to.z) > 0.02) { const y2 = Math.atan2(to2.x - to.x, to2.z - to.z); yy = y1 + wrap(y2 - y1) * 0.5 * ((k - 0.7) / 0.3); } }
          st.yaw = yy; st[w.run ? 'run' : 'walk'] = 1; st.walkDist = dist + L * e; } return; }
      if (L > 0.02) yaw = Math.atan2(to.x - p.x, to.z - p.z); p = to; dist += L; pEnd = t0 + d; row0 = w.toRow ?? row0; }
    st.pos = p; st.sit = 0; if (yaw != null) st.yaw = yaw; }
  function bodyState(sc, id, t) {
    const S = sets[sc.location], slot = slotOf(sc, id); const ev = evOf(sc).filter((e) => e.char === id && e.kind !== 'gesture').sort((a, b) => a.t0 - b.t0);
    const firstPosture = ev.find((e) => e.kind === 'sit' || e.kind === 'stand');
    const startsIn = sc.initial.includes(id);
    let st = { visible: startsIn, pos: slot.stand.pos.clone(), yaw: slot.stand.yaw, sit: 0, walk: 0, run: 0 };
    const seated = startsIn && slot.seat && (firstPosture ? firstPosture.kind === 'stand' : slot.user || SEATED_DEFAULT.has(sc.location));
    if (seated) { st.pos = slot.seat.pos.clone(); st.yaw = slot.seat.yaw; st.sit = 1; }
    for (const e of ev) {
      if (t < e.t0) break;
      const k = Math.min(1, (t - e.t0) / (e.t1 - e.t0)), done = t >= e.t1;
      /* v1.79 a walk of the story starts and stops softly, turns into its way, and the steps follow the distance */
      const wrapA = (v) => Math.atan2(Math.sin(v), Math.cos(v)); const walkTo = (from, to, run) => { const D_ = e.t1 - e.t0, d = to.clone().sub(from), L = d.length(), leave = /exit/.test(e.kind), come = e.kind === 'enter'; const A = Math.min(0.24, 0.32 / D_); /* who comes in is already walking, who leaves does not slow down */
        const E_ = (q) => { const a0 = come ? 0 : A, a1 = leave ? 0 : A, v = 1 / (1 - a0 / 2 - a1 / 2); return q < a0 ? (v * q * q) / (2 * a0) : q > 1 - a1 ? 1 - (v * (1 - q) * (1 - q)) / (2 * a1) : v * (q - a0 / 2); };
        const q = done ? 1 : E_(k); st.pos = from.clone().lerp(to, q); const y0 = st.yaw, y1 = Math.atan2(d.x, d.z); st.walk = st.run = 0; if (L < 0.01) return;
        if (!done) { const u = t - e.t0, r = e.t1 - t; st.yaw = come ? y1 : y0 + wrapA(y1 - y0) * sm(0, 0.35, u); st[run ? 'run' : 'walk'] = (come ? 1 : sm(0, 0.22, u)) * (leave ? 1 : sm(0, 0.26, r)); st.walkDist = L * q; } else st.yaw = y1; };
      const turnIn = (y) => { st.yaw += wrapA(y - st.yaw) * sm(0, 0.45, t - e.t1); }; /* then they turn to their place */
      /* v1.56.6 people who come in / leave together: side by side across the way, a little zig-zag, not all out of one spot */
      /* v1.79 outside nobody rushes: they come from (and go to) a point just outside the picture, not 9 m away; who leaves goes to the side where they stand */
      const inPt = (to) => { if (S.indoor || sc.location === 'alley') return S.entrance.pos; const far = 1.65 * (e.t1 - e.t0), g = S.entrance.pos; if (e.kind === 'enter') { const d = to.clone().sub(g).setY(0), L = d.length(); return L > far ? to.clone().addScaledVector(d, -far / L).setY(0) : g; } const s = to.x < S.wide.look.x ? -1 : 1; return V3(to.x + s * Math.max(4.4 - Math.abs(to.x) * 0.5, far * (e.kind === 'run_exit' ? 1.9 : 1)), 0, to.z + 0.4); };
      const gOff = (to) => { const G = e._grp, P0 = inPt(to); if (!G || G.n < 2) return P0; const d = to.clone().sub(P0).setY(0); if (d.lengthSq() < 1e-4) return P0; d.normalize(); const pr = new THREE.Vector3(-d.z, 0, d.x); return P0.clone().addScaledVector(pr, ((G.n - 1) / 2 - G.i) * 0.62).addScaledVector(d, -(G.i % 2) * 0.35); };
      if (e.kind === 'enter') { st.visible = true; st.sit = 0; walkTo(gOff(slot.stand.pos), slot.stand.pos); if (done) turnIn(slot.stand.yaw); }
      else if (e.kind === 'exit' || e.kind === 'run_exit') { const from = st.pos.clone(); st.sit = 0; walkTo(from, gOff(from), e.kind === 'run_exit'); if (done) st.visible = false; }
      else if (e.kind === 'walk_to') { const tgt = e.target && actors[e.target] ? bodyState(sc, e.target, e.t0).pos : slot.stand.pos; const from = st.pos.clone(); const to = tgt.clone().add(from.clone().sub(tgt).setY(0).normalize().multiplyScalar(0.85)); st.sit = 0; walkTo(from, to); if (done) { const d = tgt.clone().sub(to); turnIn(Math.atan2(d.x, d.z)); } }
      else if (e.kind === 'sit' && slot.seat) { const from = st.pos.clone(); const app = slot.stand.pos; const dW = Math.hypot(from.x - app.x, from.z - app.z);
        if (dW > 0.35 && st.sit < 0.05) { /* v1.54.52 far from the seat: walk to it first, turn, then sit (before: slid to the seat) */ const wt = dW / 1.25, u = t - e.t0;
          if (u < wt) { st.pos = from.clone().lerp(app, u / wt); st.yaw += wrapA(Math.atan2(app.x - from.x, app.z - from.z) - st.yaw) * sm(0, 0.35, u); st.walk = sm(0, 0.22, u) * sm(0, 0.2, wt - u); st.walkDist = u * 1.25; continue; }
          const k2 = Math.min(1, (u - wt) / 1.1); const y0 = Math.atan2(app.x - from.x, app.z - from.z); const dy_ = Math.atan2(Math.sin(slot.seat.yaw - y0), Math.cos(slot.seat.yaw - y0)); st.walk = 0; st.yaw = y0 + dy_ * sm(0, 0.45, k2); st.pos = app.clone().lerp(slot.seat.pos, sm(0.25, 0.9, k2)); st.sit = sm(0.3, 1, k2); }
        else { st.pos = from.lerp(slot.seat.pos, sm(0, 1, k)); st.yaw = slot.seat.yaw; st.sit = sm(0.2, 1, k); st.walk = 0; } }
      else if (e.kind === 'slip' || e.kind === 'knockback') { /* v1.76 a fall in the 3D sets: flies back (away from the one who hit), lies, gets up, dusts off */ st.sit = 0; st.walk = st.run = 0; const kb = e.kind === 'knockback', hp = kb && e.target && actors[e.target] ? bodyState(sc, e.target, e.t0).pos : null; if (hp) { const d = hp.clone().sub(st.pos); if (d.lengthSq() > 1e-4) st.yaw = Math.atan2(d.x, d.z); }
        { /* room for the body: when a wall or a drum is behind them, they fall slanting to the back (or front) of the set instead of into it */ const LB = LOC_BOUNDS[sc.location]; const lx = sc.location === 'alley' ? 1.85 : LB ? LB[0] - 0.3 : 9, lz = LB ? LB[1] - 0.3 : 9; const L_ = (kb ? 0.7 : 0.15) + 1.75; const ux = -Math.sin(st.yaw), uz = -Math.cos(st.yaw); const ex = st.pos.x + ux * L_;
          if (Math.abs(ex) > lx && Math.abs(ux) > 0.3) { const room = Math.max(0, lx - Math.sign(ux) * st.pos.x); const cs = Math.min(1, room / L_); const zs = uz !== 0 && Math.abs(uz) > 0.2 ? Math.sign(uz) : st.pos.z + lz > 1.6 - st.pos.z ? -1 : 1; const vx = Math.sign(ux) * cs, vz = zs * Math.sqrt(1 - cs * cs); const y1 = Math.atan2(-vx, -vz); let dy = y1 - st.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); st.yaw += dy * sm(0, 0.08, k) * (1 - sm(0.7, 0.9, k)); st._fv = [vx, vz]; } }
        const fv = st._fv || [-Math.sin(st.yaw), -Math.cos(st.yaw)]; const fl = 1 - Math.pow(1 - sm(0, 0.22, k), 2); st.pos = st.pos.clone().add(new THREE.Vector3(fv[0], 0, fv[1]).multiplyScalar((kb ? 0.7 : 0.15) * fl)); if (!done) { st.fall = sm(0.05, 0.2, k) * (1 - sm(0.5, 0.74, k)); st.fallAir = Math.sin(Math.PI * sm(0, 0.2, k)) * (kb ? 0.35 : 0.18); st.fallG = k < 0.2 ? { name: 'knockback', k: sm(0, 0.05, k), ph: k / 0.4 } : k > 0.76 ? { name: 'dust_off', k: sm(0.76, 0.82, k) * (1 - sm(0.94, 1, k)) } : null; } }
      else if (e.kind === 'stand' && st.sit > 0) { st.pos = (slot.seat ? slot.seat.pos : st.pos).clone().lerp(slot.stand.pos, sm(0.3, 1, k)); st.sit = 1 - sm(0, 0.7, k); }
    }
    { const o3 = tl.edits?.pos3d?.[sc.index]?.[id]; if (o3 && !st.sit) { st.pos.x += Number(o3.dx) || 0; st.pos.z += Number(o3.dz) || 0; } if (o3?.rot != null && o3.rot !== '' && !st.walk && !st.run) st.yaw += (Number(o3.rot) * Math.PI) / 180; }
    editWalks(sc, id, t, st);
    st.drop = Math.max(0.2, actors[id].hipY - ((slot.seatH || S.seatH) + 0.12));
    return st;
  }

  // ---------- lighting per place / time ----------
  const TOD = {
    morning: { sun: 0xffe2b8, si: 2.2, dir: V3(-6, 6, 4), sky: 0xbcd6ee, hemi: 0.9, lamps: 0 },
    day: { sun: 0xffffff, si: 2.8, dir: V3(-4, 10, 5), sky: 0x8fbfe6, hemi: 1.0, lamps: 0 },
    evening: { sun: 0xffb070, si: 1.8, dir: V3(-8, 4, 3), sky: 0xe9a27a, hemi: 0.7, lamps: 2.5 },
    night: { sun: 0xa9bcff, si: 2.1, dir: V3(-4, 8, 6), sky: 0x18233f, hemi: 1.35, hemiC: 0x7f93c8, amb: 0.5, lamps: 5 }, /* v1.76 moonlight: before, the dark sky colour was the only soft light and people were nearly black */
  };
  /* v1.79 at night the faces stay readable: skin and eyes (a little also hair and clothes) get a soft light of their own, the room stays dark. ✨ Finishing → "Faces at night" */
  function nightFaces(sc, L, t) { const K = Math.max(0, Math.min(2, Number(tl.edits?.finish?.face3 ?? 1))); const inn = sets[sc.location]?.indoor, hor = tl.look === 'horror' || tl.look === 'noir', nt = L === TOD.night || sc.location === 'alley'; const dk = darkAt(tl, sc, t); /* the lamp is on: only a touch; no light: clearly more */ const dark = nt ? (inn ? (sc.location === 'haveli' ? 0.4 : hor ? 0.8 : 0.25) + 0.9 * dk : hor ? 1.1 : 0.35 + 0.6 * dk) : (L === TOD.evening ? 0.2 : 0) + 0.8 * dk; const k = Math.round(K * Math.min(1.3, dark) * (realistic ? 0.5 : 1) * 50) / 50;
    for (const a of Object.values(actors)) { if (!a._nf) { a._nf = []; const seen = new Set(); a.o.traverse((m) => { if (!m.isMesh) return; for (const mt of Array.isArray(m.material) ? m.material : [m.material]) { if (!mt || seen.has(mt) || !mt.emissive || (mt.emissiveMap && mt.emissive.getHex())) continue; seen.add(mt); a._nf.push({ m: mt, e: mt.emissive.clone(), i: mt.emissiveIntensity ?? 1, s: /skin|face|head|eye|mouth|body/i.test(mt.name || '') ? 1 : /hair|beard/i.test(mt.name || '') ? 0.35 : 0.5 }); } }); }
      if (a._nfK === k) continue; a._nfK = k; for (const q of a._nf) { if (k > 0 && q.m.map && !q.m.emissiveMap) { q.m.emissiveMap = q.m.map; q.m.needsUpdate = true; } q.m.emissive.copy(q.e); if (k > 0) q.m.emissive.add(_nfC.copy(q.m.color || _nfW).multiplyScalar(0.3 * k * q.s)); q.m.emissiveIntensity = q.i || 1; } } }
  const _nfC = new THREE.Color(), _nfW = new THREE.Color(1, 1, 1);
  function light(sc, t = sc.start) {
    const S = sets[sc.location]; const L = TOD[sc.time_of_day] || TOD.day; nightFaces(sc, L, t);
    if (!S._win) { S._win = []; S.group.traverse((o) => { const m = o.material; if (o.isMesh && m && m.emissive && m.emissive.getHex() === 0x99bbcc && !S._win.some((w) => w.m === m)) S._win.push({ m, c: m.color.clone(), e: m.emissiveIntensity }); }); } for (const w of S._win) { const nt = L === TOD.night; w.m.color.copy(w.c); if (nt) w.m.color.multiply(new THREE.Color(0x26315e)); w.m.emissiveIntensity = nt ? 0.02 : w.e; } /* v1.77 at night it is dark outside the window */
    for (const k in sets) sets[k].group.visible = k === sc.location;
    if (S.indoor) { sun.color.set(L === TOD.night ? 0x8899cc : 0xfff1dc); sun.intensity = L === TOD.night ? 0.8 : 1.4; sun.position.set(-3, 6, 3); sun.target.position.set(0, 0, -1);
      hemi.color.set(0xfff2e0); hemi.groundColor.set(0x6b5440); hemi.intensity = L === TOD.night ? 0.62 : 0.85; amb.intensity = L === TOD.night ? 0.32 : 0.25; if (sc.location === 'haveli') { hemi.color.set(L === TOD.night ? 0x9db0dc : 0xe8dcc4); hemi.intensity *= 0.85; sun.intensity *= L === TOD.night ? 0.9 : 0.75; }
      for (const l of S.lamps) l.intensity = L === TOD.night ? 5 : L === TOD.evening ? 3.5 : 1.5; scene.background = new THREE.Color(0x222222); scene.fog = null; }
    else { sun.color.set(L.sun); sun.intensity = L.si; sun.position.copy(L.dir); sun.target.position.set(0, 0, 0);
      hemi.color.set(L.hemiC || L.sky); hemi.groundColor.set(0x4f4636); hemi.intensity = L.hemi; amb.intensity = L.amb || (sc.location === 'alley' ? 0.15 : 0.2);
      for (const l of S.lamps) l.intensity = L.lamps * (sc.location === 'alley' ? 2.5 : 1);
      const sky = sc.location === 'alley' && sc.time_of_day !== 'day' ? 0x0b0f18 : L.sky; scene.background = new THREE.Color(sky); scene.fog = new THREE.Fog(sky, 18, 70); }
    renderer.toneMappingExposure = realistic ? (S.indoor ? 1.0 : 0.95) : 1;
    const pic = PIC[sc.index]; shadowFloor.visible = !!pic; syncFurn(sc); furnG.visible = !!pic;
    for (const k in sets) archVis(sets[k], !pic); for (const k in sets) for (const ch of sets[k].group.children) if (ch.userData.picC) ch.visible = true;
    if (pic && sets[sc.location] && sc.picKeep !== 'all') { /* v1.54.48 keep only the furniture near the people; far tables would float on top of the picture */ const S_ = sets[sc.location]; const P_ = []; for (const id of sc.cast) { try { const sl = slotOf(sc, id); if (sl?.stand) P_.push(sl.stand.pos); if (sl?.seat) P_.push(sl.seat.pos); } catch {} }
      for (const ch of S_.group.children) { const c_ = ch.userData.picC; if (!c_ || !P_.length) continue; ch.visible = P_.some((q) => Math.hypot(q.x - c_.x, q.z - c_.z) < 1.7); } }
    if (pic) { if (sc.picKeep === false) for (const k in sets) sets[k].group.visible = false; coverFit(pic); scene.background = pic; scene.fog = null; sun.color.set(0xfff4e6); sun.intensity = L === TOD.night ? 0.6 : 1.6; sun.position.set(-4, 8, 5); sun.target.position.set(0, 0, 0); hemi.color.set(0xffffff); hemi.groundColor.set(0x6b5a48); hemi.intensity = L === TOD.night ? 0.5 : 0.95; amb.intensity = 0.3; renderer.toneMappingExposure = 1; picLight(sc, pic, L); }
  }

  // v1.54.52 light the people like the picture: light side (auto from the bright side of the picture, or your angle), brightness, colour tint, shadow strength
  function picLight(sc, pic, L) { const li = sc.picLight || {}; const inf = pic.userData?.info; const night = L === TOD.night;
    const ang = li.dir != null && li.dir !== '' ? Number(li.dir) : inf ? (inf.cx < 0.42 ? -55 : inf.cx > 0.58 ? 55 : -25) : -40; const a = (ang * Math.PI) / 180;
    sun.position.set(Math.sin(a) * 7, 8, Math.cos(a) * 5); const auto = inf ? Math.max(0.55, Math.min(1.25, 0.7 + inf.lum * 0.8)) : 1; const pw = (li.power != null && li.power !== '' ? Number(li.power) : 1) * auto;
    sun.intensity = (night ? 0.6 : 1.6) * pw; hemi.intensity = (night ? 0.5 : 0.95) * pw; amb.intensity = 0.3 * pw;
    if (inf && li.tint !== false) { const [r, g, b] = inf.avg; const m = Math.max(r, g, b, 0.001); const k = 0.3; hemi.color.setRGB(1 - k + (k * r) / m, 1 - k + (k * g) / m, 1 - k + (k * b) / m); sun.color.set(0xfff4e6).lerp(new THREE.Color(r / m, g / m, b / m), 0.18); }
    shadowFloor.material.opacity = li.shadow != null && li.shadow !== '' ? Number(li.shadow) : 0.32; }

  // ---------- camera ----------
  function shotAt(t) { return sharedShot(tl, t); }
  const SINGLE = { silhouette: [2.2, 40, -0.2], mirror: [1.8, 40, -0.12], window: [2.6, 42, -0.2], ecu: [0.7, 30, 0.02], cu: [1.1, 34, -0.04], react: [1.1, 34, -0.04], speaker: [1.7, 38, -0.12], medium: [1.9, 40, -0.2], follow: [2.0, 42, -0.2], dutch: [1.8, 40, -0.15], handheld: [1.9, 42, -0.15], full: [3.4, 44, -0.6] };
  function camera_(sc, t, st) {
    const c = camFor(sc, shotAt(t), t, st); let { pos, look, fov } = c; const shot = shotAt(t);
    if (shot.t0 != null && shot.move !== 'cut' && t - shot.t0 < 0.9) { const tp = shot.t0 - 0.02; const prev = shotAt(tp); if (prev !== shot && sceneAt(tp) === sc && (shot.move === 'smooth' || ['push', 'pull', 'pan', 'low', 'high', 'top', 'crane_up', 'crane_down', 'orbit', 'arc', 'aerial_orbit', 'spiral', 'truck', 'tilt_up', 'tilt_down', 'dolly_in', 'dolly_out'].includes(shot.type))) {
      const p = camFor(sc, prev, t, st); const k = sm(shot.t0, shot.t0 + 0.9, t); pos = p.pos.clone().lerp(pos, k); look = p.look.clone().lerp(look, k); fov = p.fov + (fov - p.fov) * k; } }
    camera.position.copy(pos); camera.lookAt(look); camera.fov = fov; camera.updateProjectionMatrix(); picView(sc);
    /* v1.54.52 match the 3D floor to the picture (editor → Background → Match the picture): people size, floor up/down, left/right, floor angle. The picture itself stays put. */
    const pc = PIC[sc.index] && sc.picCam; if (pc) { const n_ = (v, d) => (v == null || v === '' ? d : Number(v) || 0); const s = Math.max(0.4, Math.min(2.5, n_(pc.size, 1))); const p2 = look.clone().add(pos.clone().sub(look).divideScalar(s)); const l2 = look.clone(); const dy = n_(pc.floor, 0), dx = n_(pc.shift, 0);
      p2.y -= dy; l2.y -= dy; p2.x -= dx; l2.x -= dx; const ta = (n_(pc.tilt, 0) * Math.PI) / 180; l2.y -= Math.tan(ta) * Math.hypot(l2.x - p2.x, l2.z - p2.z); p2.y = Math.max(0.15, p2.y); camera.position.copy(p2); camera.lookAt(l2); } }
  const _dir = new THREE.Vector3();
  function picView(sc) { /* v1.54.48 the picture background moves a little with the camera (pan, tilt, zoom), so camera moves don't look flat */ const pic = PIC[sc.index]; if (!pic || !pic.image) return; const im = pic.image; const ia = im.width / im.height, va = width / height; let rx = 1, ry = 1; if (ia > va) rx = va / ia; else ry = ia / va;
    const z = 1.14 * Math.pow(Math.min(1.8, Math.max(0.7, 45 / camera.fov)), 0.45); rx /= z; ry /= z; camera.getWorldDirection(_dir); let yaw = Math.atan2(_dir.x, -_dir.z); const pitch = Math.asin(Math.max(-1, Math.min(1, _dir.y)));
    const mx = (1 - rx) / 2, my = (1 - ry) / 2; const cl = (v, m) => Math.max(-m, Math.min(m, v)); pic.repeat.set(rx, ry); pic.offset.set(mx + cl(yaw * 0.45 * rx + camera.position.x * 0.012, mx), my + cl(pitch * 0.45 * ry + (camera.position.y - 1.5) * 0.01, my)); }
  const lerp3 = (a, b, k) => a + (b - a) * k;
  const ALIAS3 = { dolly_in: 'push', dolly_out: 'pull', tracking: 'follow', top_down: 'top', tilt: 'tilt_up' };
  function camFor(sc, shot0, t, st) { const shot = ALIAS3[shot0.type] ? { ...shot0, type: ALIAS3[shot0.type] } : shot0;
    const S = sets[sc.location]; const vis = Object.keys(st).filter((id) => st[id].visible); const K = shot.t1 > shot.t0 ? sm(shot.t0, shot.t1, t) : 0;
    const B0 = LOC_BOUNDS[sc.location]; const clampP = (p) => { if (B0) { p.x = Math.max(-B0[0], Math.min(B0[0], p.x)); p.z = Math.max(-B0[1], Math.min(B0[1], p.z)); } p.y = Math.max(0.3, p.y); return p; };
    const who = shot.char && vis.includes(shot.char) ? shot.char : vis[0];
    if (who && (SINGLE[shot.type] || ['low', 'high', 'push', 'pull'].includes(shot.type))) { const hs = headPos(actors[who]); const { F } = dirs(st[who].yaw);
      if (SINGLE[shot.type]) { const [d, f, dy] = SINGLE[shot.type]; return { pos: clampP(hs.clone().addScaledVector(F, d).add(V3(0.25 * (d / 1.7), 0.02, 0))), look: hs.clone().add(V3(0, dy, 0)), fov: f }; }
      if (shot.type === 'low') return { pos: clampP(hs.clone().addScaledVector(F, 2.0).add(V3(0.3, -1.15, 0))), look: hs.clone().add(V3(0, 0.05, 0)), fov: 46 };
      if (shot.type === 'high') return { pos: clampP(hs.clone().addScaledVector(F, 2.1).add(V3(0.3, 1.5, 0))), look: hs.clone().add(V3(0, -0.5, 0)), fov: 46 };
      const near = { pos: clampP(hs.clone().addScaledVector(F, 1.2).add(V3(0.2, 0.02, 0))), look: hs.clone().add(V3(0, -0.05, 0)), fov: 34 }; const far = { pos: S.wide.pos.clone(), look: S.wide.look.clone(), fov: 50 }; const k = shot.type === 'push' ? K : 1 - K;
      return { pos: far.pos.lerp(near.pos, k), look: far.look.lerp(near.look, k), fov: far.fov + (near.fov - far.fov) * k }; }
    if (shot.type === 'pan') { const dir = shot.dir === 'left' ? -1 : 1; const off = (K - 0.5) * 2 * dir * 2.2; return { pos: S.wide.pos.clone().add(V3(off, -0.2, -1.2)), look: S.wide.look.clone().add(V3(off, 0, 0)), fov: 42 }; }
    if (shot.type === 'top') return { pos: S.wide.look.clone().add(V3(0, 7.5, 0.6)), look: S.wide.look.clone(), fov: 50 };
    if (shot.type === 'static') return { pos: S.wide.pos.clone(), look: S.wide.look.clone(), fov: 50 };
    if (shot.type === 'aerial_orbit') { const c = who ? st[who].pos.clone() : S.wide.look.clone(); const a = K * Math.PI * 2; return { pos: c.clone().add(V3(Math.sin(a) * 5.5, 4.2, Math.cos(a) * 5.5)), look: c.clone().add(V3(0, 0.8, 0)), fov: 48 }; }
    if (who) { const hs = headPos(actors[who]); const { F } = dirs(st[who].yaw); const R_ = V3(F.z, 0, -F.x); const feet = st[who].pos.clone(); const dir = shot.dir === 'left' ? -1 : 1; const dt = t - (shot.t0 ?? t);
      const around = (ang, dist, h) => clampP(hs.clone().addScaledVector(F, Math.cos(ang) * dist).addScaledVector(R_, Math.sin(ang) * dist).add(V3(0, h, 0)));
      if (shot.type === 'tilt_up' || shot.type === 'tilt_down') { const kk = shot.type === 'tilt_up' ? K : 1 - K; return { pos: clampP(hs.clone().addScaledVector(F, 2.2).add(V3(0, -0.3, 0))), look: feet.clone().add(V3(0, 0.15, 0)).lerp(hs, kk), fov: 40 }; }
      if (shot.type === 'truck') { const off = (K - 0.5) * 2.4 * dir; const p = hs.clone().addScaledVector(F, 2.4).addScaledVector(R_, off); return { pos: clampP(p.add(V3(0, -0.1, 0))), look: hs.clone().addScaledVector(R_, off).add(V3(0, -0.15, 0)), fov: 40 }; }
      if (shot.type === 'orbit' || shot.type === 'arc') { const span = shot.type === 'arc' ? Math.PI * 0.6 : Math.PI * 2; return { pos: around(-span / 2 + span * K * dir, 2.1, 0.05), look: hs.clone().add(V3(0, -0.1, 0)), fov: 40 }; }
      if (shot.type === 'bullet_time') { return { pos: around(-Math.PI / 2 + Math.PI * K * dir, 1.8, 0.0), look: hs.clone().add(V3(0, -0.15, 0)), fov: 42 }; }
      if (shot.type === 'crane_up' || shot.type === 'crane_down') { const kk = shot.type === 'crane_up' ? K : 1 - K; return { pos: clampP(hs.clone().addScaledVector(F, lerp3(1.8, 3.8, kk)).add(V3(0.2, lerp3(-0.9, 2.6, kk), 0))), look: hs.clone().add(V3(0, lerp3(0.05, -0.6, kk), 0)), fov: 44 }; }
      if (shot.type === 'crash_zoom') { const kk = sm(shot.t0, shot.t0 + 0.3, t); return { pos: clampP(hs.clone().addScaledVector(F, 3.2).add(V3(0.2, 0, 0))), look: hs.clone(), fov: lerp3(50, 12, kk) }; }
      if (shot.type === 'dolly_zoom') { const d = lerp3(1.4, 4.2, K); const fov = 2 * Math.atan(0.55 / d) * 180 / Math.PI; return { pos: clampP(hs.clone().addScaledVector(F, d)), look: hs.clone().add(V3(0, -0.08, 0)), fov }; }
      if (shot.type === 'whip_pan') { const kk = sm(shot.t0, shot.t0 + 0.35, t); const p = clampP(hs.clone().addScaledVector(F, 2.0).add(V3(0.2, 0, 0))); return { pos: p, look: hs.clone().addScaledVector(R_, (1 - kk) * 4 * dir), fov: 40 }; }
      if (shot.type === 'fpv') { const p = feet.clone().addScaledVector(F, lerp3(9, 1.2, K * K)).add(V3(Math.sin(t * 1.7) * 0.4, lerp3(2.4, 1.2, K), 0)); return { pos: clampP(p), look: hs.clone(), fov: 62 }; }
      if (shot.type === 'rack_focus') { return { pos: clampP(hs.clone().addScaledVector(F, 1.9).addScaledVector(R_, 0.35)), look: hs.clone().add(V3(0, -0.12, 0)), fov: 38 }; }
      if (shot.type === 'pov') { const other = (shot.listener && vis.includes(shot.listener) ? shot.listener : vis.find((x) => x !== who)); const tgt = other ? headPos(actors[other]) : hs.clone().addScaledVector(F, 3); return { pos: hs.clone().addScaledVector(F, 0.12).add(V3(Math.sin(t * 1.4) * 0.01, Math.sin(t * 2.1) * 0.008, 0)), look: tgt, fov: 55 }; }
      if (shot.type === 'selfie') { return { pos: clampP(hs.clone().addScaledVector(F, 0.62).addScaledVector(R_, 0.18).add(V3(Math.sin(t * 1.6) * 0.01, 0.16, 0))), look: hs.clone().add(V3(0, -0.04, 0)), fov: 62 }; }
      if (shot.type === 'spiral') { return { pos: around(Math.PI * 2 * K * dir, lerp3(4.0, 1.2, K), lerp3(1.8, 0.05, K)), look: hs.clone(), fov: 42 }; }
      if (shot.type === 'side_tracking') { return { pos: clampP(hs.clone().addScaledVector(R_, 2.3 * dir).addScaledVector(F, 0.4).add(V3(0, -0.2, 0))), look: hs.clone().add(V3(0, -0.2, 0)), fov: 42 }; }
      if (shot.type === 's_curve') { return { pos: around(Math.sin(K * Math.PI * 2) * 0.9, 2.4, 0.0), look: hs.clone().add(V3(0, -0.15, 0)), fov: 42 }; }
      if (shot.type === 'free') { const az = ((Number(shot.az) || 0) * Math.PI) / 180, el = ((Number(shot.el ?? 10)) * Math.PI) / 180, dist = Math.max(0.6, Number(shot.dist) || 3); const ctr = hs.clone().add(V3(0, -0.25, 0)); const cp = V3(Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
        const front = Math.atan2(F.x, F.z); const rot = V3(cp.x * Math.cos(front) + cp.z * Math.sin(front), cp.y, -cp.x * Math.sin(front) + cp.z * Math.cos(front)); return { pos: clampP(ctr.clone().add(rot)), look: ctr, fov: Number(shot.fov) || 40 }; }
      if (shot.type === 'snap_zoom_out') { const kk = sm(shot.t0, shot.t0 + 0.3, t); return { pos: clampP(hs.clone().addScaledVector(F, 3.2).add(V3(0.2, 0, 0))), look: hs.clone().lerp(st[who].pos.clone().add(V3(0, 0.8, 0)), kk), fov: lerp3(12, 55, kk) }; }
      if (shot.type === 'yoyo') { const z = Math.sin(K * Math.PI); return { pos: clampP(hs.clone().addScaledVector(F, 3.0).add(V3(0.2, 0, 0))), look: hs.clone(), fov: lerp3(50, 16, z) }; }
      if (shot.type === 'focus_pull' || shot.type === 'split_diopter') { const other = (shot.listener && vis.includes(shot.listener) ? shot.listener : vis.find((x) => x !== who)); const ho = other ? headPos(actors[other]) : hs.clone().addScaledVector(F, 2);
        if (shot.type === 'split_diopter') return { pos: clampP(hs.clone().addScaledVector(R_, 0.55).addScaledVector(F, -0.25).add(V3(0, 0.02, 0))), look: hs.clone().lerp(ho, 0.65), fov: 58 };
        const kk = sm(0.42, 0.58, K); return { pos: clampP(hs.clone().lerp(ho, 0.5).addScaledVector(R_, 2.0).add(V3(0, 0.05, 0))), look: hs.clone().lerp(ho, kk), fov: 34 }; }
      if (shot.type === 'insert') { const hp_ = handPos(actors[who]); return { pos: clampP(hp_.clone().addScaledVector(F, 0.5).add(V3(0.08, 0.14, 0))), look: hp_.clone(), fov: 34 }; }
      if (shot.type === 'reverse_tracking') { return { pos: clampP(hs.clone().addScaledVector(F, lerp3(1.6, 2.4, K)).add(V3(0, -0.05, 0))), look: hs.clone().add(V3(0, -0.12, 0)), fov: 40 }; }
      void dt; }
    return camOld(sc, shot, t, st); }
  /* v1.77 wide shots in 3D: as near as the people allow (whole bodies, everybody who is in the shot from its start to its end), not one fixed far place */
  const wfC = new Map();
  function wideFrame(sc, shot, t) { const a = Math.max(sc.start, shot.t0 ?? sc.start), b = Math.min(sc.end, shot.t1 ?? sc.end) - 0.05; let t0 = a, t1 = b; if (shot.t0 == null) { const N = tl.shots || []; for (const s of N) { if (s.t1 <= t + 1e-6 && s.t1 > t0) t0 = s.t1; if (s.t0 > t && s.t0 < t1) t1 = s.t0; } }
    const key = sc.index + '|' + t0.toFixed(2) + '|' + t1.toFixed(2) + '|' + (live ? JSON.stringify([tl.edits?.walks, tl.edits?.acts, tl.edits?.evMoves]) : ''); let r = wfC.get(key); if (r !== undefined) return r; const S = sets[sc.location]; const V = S.wide.look.clone().sub(S.wide.pos); V.y = 0; V.normalize(); const X = V3(-V.z, 0, V.x); let x0 = 1e9, x1 = -1e9, zn = 1e9, n = 0;
    const O = S.wide.pos; for (const pass of [0, 1]) { if (n) break; for (let i = 0; i <= 6; i++) { const q = t0 + ((t1 - t0) * i) / 6; for (const id of sc.cast) { if (!actors[id]) continue; const s = bodyState(sc, id, q); if (!s.visible || (!pass && (s.walk || s.run))) continue; /* the place where they stop counts, not the way there */ const dx = s.pos.clone().sub(O), px = dx.dot(X), pz = dx.dot(V); if (S.entrance.pos.distanceTo(s.pos) < 1.1 && !(s.sit > 0)) continue; /* still in the doorway */ x0 = Math.min(x0, px); x1 = Math.max(x1, px); zn = Math.min(zn, pz); n++; } } }
    if (!n) r = null; else { const f = 42, tv = Math.tan((f * Math.PI) / 360), th = tv * (width / height); const dist = Math.max((x1 - x0) / 2 / th + 0.55 / th, 1.12 / tv); const cx = (x0 + x1) / 2; const zc = zn - dist; if (zc < -0.4) { r = null; } else { const at = O.clone().addScaledVector(X, cx).addScaledVector(V, zc); r = { pos: V3(at.x, Math.min(O.y, 1.5), at.z), look: V3(at.x + V.x * dist, 0.98, at.z + V.z * dist), fov: f }; } }
    if (wfC.size > 400) wfC.clear(); wfC.set(key, r); return r; }
  function camOld(sc, shot, t, st) {
    const S = sets[sc.location]; const vis = Object.keys(st).filter((id) => st[id].visible);
    let pos, look, fov = 50;
    const wide = () => { const d = Math.sin(t * 0.15) * 0.25; pos = S.wide.pos.clone().add(V3(d, 0, 0)); look = S.wide.look.clone(); fov = 50; const K = Math.max(0, Math.min(1.3, Number(tl.edits?.finish?.near3 ?? 1))); const fr = K > 0 && !tl._forceWide && wideFrame(sc, shot, t); if (fr) { const k = Math.min(1, K); const p2 = fr.pos.clone().add(V3(d * 0.4, 0, 0)); if (K > 1) p2.lerp(fr.look, (K - 1) * 0.6); pos.lerp(p2, k); look.lerp(fr.look, k); fov += (fr.fov - fov) * k; } };
    const H = (id) => headPos(actors[id]);
    if (shot.type === 'wide' || !shot.char || !vis.includes(shot.char) || vis.length === 0) wide();
    else {
      const sp = shot.char; const others = vis.filter((x) => x !== sp).sort((a, b) => st[a].pos.distanceTo(st[sp].pos) - st[b].pos.distanceTo(st[sp].pos));
      const hs = H(sp);
      if (others.length === 0) { const { F } = dirs(st[sp].yaw); pos = hs.clone().addScaledVector(F, 1.7).add(V3(0.3, 0.02, 0)); look = hs.clone().add(V3(0, -0.12, 0)); fov = 36; }
      else {
        const ho = H(others[0]); const ab = hs.clone().sub(ho); ab.y = 0; const dist = ab.length(); ab.normalize();
        let side = V3(-ab.z, 0, ab.x); if (side.dot(S.wide.pos.clone().sub(ho)) < 0) side.negate();
        if (shot.type === 'two') { const mid = hs.clone().add(ho).multiplyScalar(0.5); pos = mid.clone().addScaledVector(side, Math.max(1.8, dist * 1.25 + 1.0)).add(V3(0, 0.15, 0)); look = mid.add(V3(0, -0.15, 0)); fov = 44; }
        else { pos = ho.clone().addScaledVector(ab, -0.75).addScaledVector(side, 0.38).add(V3(0, 0.06, 0)); look = hs.clone().add(V3(0, -0.08, 0)); fov = 34; }
      }
      const B = LOC_BOUNDS[sc.location]; if (B) { pos.x = Math.max(-B[0], Math.min(B[0], pos.x)); pos.z = Math.max(-B[1], Math.min(B[1], pos.z)); }
      pos.y = Math.max(0.6, pos.y);
    }
    return { pos, look, fov };
  }

  /* v1.70 stairs and slopes (3D): a block on the floor; people whose walk crosses it go up / down and lean into the climb */
  const st3Pool = new Map(); const st3Of = (sc) => (tl.edits?.stairs?.[sc.index] || []).filter((o) => o && o.kind && o.d3);
  const st3Up = (o) => (o.rot ? new THREE.Vector2(0, o.dir < 0 ? 1 : -1) : new THREE.Vector2(o.dir < 0 ? -1 : 1, 0));
  function st3Build(o) { const g = new THREE.Group(); const len = Number(o.len) || 3, h = Number(o.h) || 1, w = Number(o.w) || 1.4, run = len * 0.8, n = o.kind === 'slope' ? 1 : Math.max(2, Math.min(20, Math.round(Number(o.steps) || 6)));
    const sh = new THREE.Shape(); sh.moveTo(-len / 2, 0); if (o.kind === 'slope') sh.lineTo(-len / 2 + run, h); else for (let i = 0; i < n; i++) { sh.lineTo(-len / 2 + (i * run) / n, ((i + 1) * h) / n); sh.lineTo(-len / 2 + ((i + 1) * run) / n, ((i + 1) * h) / n); } sh.lineTo(len / 2, h); sh.lineTo(len / 2, 0); sh.lineTo(-len / 2, 0);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false }); geo.translate(0, 0, -w / 2); const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: o.color || (o.kind === 'slope' ? 0xb39a78 : 0xc2b296), roughness: 0.9 })); m.castShadow = m.receiveShadow = true; g.add(m);
    if (o.rail) { const rm = new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 0.6 }); const z = w / 2 - 0.05; const L = Math.hypot(run, h); const bar = new THREE.Mesh(new THREE.BoxGeometry(L, 0.05, 0.05), rm); bar.position.set(-len / 2 + run / 2, h / 2 + 0.9, z); bar.rotation.z = Math.atan2(h, run); g.add(bar); for (const u of [0.04, 0.5, 0.96]) { const p_ = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.05), rm); p_.position.set(-len / 2 + run * u, h * u + 0.45, z); g.add(p_); } }
    const up = st3Up(o); g.rotation.y = Math.atan2(-up.y, up.x); return g; }
  function st3Show(sc) { for (const g of st3Pool.values()) g.visible = false; st3Of(sc).forEach((o, i) => { const key = `${sc.index}:${i}`, sig = [o.kind, o.len, o.h, o.w, o.steps, o.dir, o.rot, o.rail, o.color].join('|'); let g = st3Pool.get(key);
      if (!g || g.userData.sig !== sig) { if (g) { scene.remove(g); g.traverse((x) => { x.geometry?.dispose(); x.material?.dispose(); }); } g = st3Build(o); g.userData.sig = sig; scene.add(g); st3Pool.set(key, g); } g.visible = true; g.position.set(Number(o.x) || 0, 0, Number(o.z) || 0); }); }
  function st3Lift(sc, pos) { let best = null; for (const o of st3Of(sc)) { const r_ = st3Lift1(o, pos); if (r_ && (!best || r_.y > best.y)) best = r_; } return best; } /* overlapping pieces: the highest one wins */
  function st3Lift1(o, pos) { { const len = Number(o.len) || 3, h = Number(o.h) || 1, w = Number(o.w) || 1.4, up = st3Up(o); const rx = pos.x - (Number(o.x) || 0), rz = pos.z - (Number(o.z) || 0); const u = rx * up.x + rz * up.y, v = -rx * up.y + rz * up.x; if (Math.abs(v) > w / 2 + 0.05) return null; const q0 = (u + len / 2) / len; if (q0 < -0.01 || q0 > 1.02) return null;
      const q = Math.min(1, Math.max(0, q0) / 0.8); let k; if (o.kind === 'slope') k = q; else { const n = Math.max(2, Math.min(20, Math.round(Number(o.steps) || 6))); const f = Math.min(n - 1e-6, q * n), i = Math.floor(f); k = q >= 1 ? 1 : (i + sm(0, 0.45, f - i)) / n; }
      return { y: k * h * (1 - sm(0.97, 1.02, q0)), up, on: q0 > 0.01 && q0 < 0.8 }; } }
  /* v1.80.5 moves for two people in the 3D sets (before, only the camera went there and nobody did anything): they walk up to each other, do it, and go back to their place. Two people on one sofa shake hands sitting */
  const PAIR3 = { handshake: 0.8, hug: 0.4, high_five: 0.78, shoulder_hand: 0.6, pranam_feet: 0.86, give: 0.8, slap: 0.62, push: 0.62 }; const pairOf = (e) => { const n = e.kind === 'gesture' ? e.name : e.kind; return PAIR3[n] && e.target && e.target !== e.char ? n : null; };
  const shY = (id, s, sit) => (s.pos.y || 0) + 0.8 * (actors[id].height || 1.7) - sit * (s.drop || 0); const wrapY = (v) => Math.atan2(Math.sin(v), Math.cos(v));
  function pairStep(sc, e, st, t) { const n = pairOf(e), A = st[e.char], B = st[e.target]; if (!A?.visible || !B?.visible || A.walk || B.walk || A.run || B.run || A._pair || B._pair) return; const k = (t - e.t0) / Math.max(0.1, e.t1 - e.t0); A._pair = B._pair = true;
    const dS = Math.hypot(A.pos.x - B.pos.x, A.pos.z - B.pos.z); const sitBoth = n === 'handshake' && A.sit > 0.5 && B.sit > 0.5 && dS < 1.5 && Math.cos(A.yaw - B.yaw) > -0.2;
    if (sitBoth) { const u = sm(0, 0.25, k) * (1 - sm(0.82, 1, k)), g = sm(0.12, 0.34, k) * (1 - sm(0.78, 0.96, k)); const C = A.pos.clone().add(B.pos).multiplyScalar(0.5), front = V3(Math.sin(A.yaw) + Math.sin(B.yaw), 0, Math.cos(A.yaw) + Math.cos(B.yaw)); if (front.lengthSq() > 1e-6) front.normalize();
      const y = Math.min(shY(e.char, A, 1), shY(e.target, B, 1)) - 0.17; const meet = C.clone().addScaledVector(front, 0.24); meet.y = y + Math.sin(t * 11) * 0.02 * g;
      for (const [s, o] of [[A, B], [B, A]]) { const to = wrapY(Math.atan2(o.pos.x - s.pos.x, o.pos.z - s.pos.z) - s.yaw); const y1 = Math.max(-0.45, Math.min(0.45, to)); s._pairTo = Math.max(-0.75, Math.min(0.75, to - y1)) * u; s._in = { d: o.pos.clone().sub(s.pos).setY(0).normalize(), m: Math.max(0, dS - 0.84) / 2 * u }; s._yaw = y1 * u; s._pg = { name: 'handshake', k: g, meet }; }
      for (const s of [A, B]) { s.pos = s.pos.clone().addScaledVector(s._in.d, s._in.m); s.yaw += s._yaw; s.twist = s._pairTo; } return; }
    const base = (id, s) => (s.sit > 0.5 && slotOf(sc, id).stand ? slotOf(sc, id).stand.pos.clone() : s.pos.clone()); const a0 = base(e.char, A), b0 = base(e.target, B); a0.y = A.pos.y; b0.y = B.pos.y; const d = b0.clone().sub(a0).setY(0); if (d.lengthSq() < 1e-4) d.set(1, 0, 0); const L = d.length(); d.normalize();
    const sat = A.sit > 0.5 || B.sit > 0.5, kIn = sat ? 0.4 : 0.32, gap = PAIR3[n] * ((actors[e.char].height + actors[e.target].height) / 3.4 || 1); const mid = a0.clone().add(b0).multiplyScalar(0.5); const far = L > 2.4 || (B.sit > 0.5 && n !== 'give'); /* far apart: both come */ const pa = far ? mid.clone().addScaledVector(d, -gap / 2) : b0.clone().addScaledVector(d, -gap), pb = far ? mid.clone().addScaledVector(d, gap / 2) : b0.clone();
    /* a table where they would stand: they meet beside it */ let faceA = d, faceB = d.clone().negate(); if (!(PIC[sc.index] && sc.picKeep === false)) for (const [bx, bz, hw, hd] of sets[sc.location]?.blocks || []) { const M_ = 0.36, inB = (p) => Math.abs(p.x - bx) < hw + M_ && Math.abs(p.z - bz) < hd + M_; if (!(inB(pa) || inB(pb) && far || inB(pa.clone().lerp(pb, 0.5)))) continue; const nx = -d.z, nz = d.x, sup = Math.abs(nx) * hw + Math.abs(nz) * hd + M_ + 0.04, off = (pa.x + pb.x) / 2 * nx + (pa.z + pb.z) / 2 * nz - bx * nx - bz * nz; let m1 = sup - off, m2 = -sup - off; const pick = Math.abs(Math.abs(m1) - Math.abs(m2)) < 0.2 ? (nz > 0 ? m1 : m2) : Math.abs(m1) < Math.abs(m2) ? m1 : m2; const v = V3(nx * pick, 0, nz * pick); if (n === 'give' && B.sit > 0.5) { pa.copy(B.pos).add(V3(nx, 0, nz).multiplyScalar((Math.abs(nz) > 0.5 ? -Math.sign(nz) : Math.sign(pick)) * gap)); pa.y = A.pos.y; faceA = B.pos.clone().sub(pa).setY(0).normalize(); B._tw = true; continue; } pa.add(v); if (far) pb.add(v); else { faceA = b0.clone().sub(pa).setY(0).normalize(); if (B.sit < 0.5) faceB = faceA.clone().negate(); } }
    if (n === 'hug') { const sd = V3(-d.z, 0, d.x).multiplyScalar(0.085); pa.add(sd); pb.sub(sd); } /* the heads go beside each other */ const act = sm(kIn - 0.04, kIn + 0.1, k) * (1 - sm(0.74, 0.84, k));
    for (const [id, s, from, to, fd] of [[e.char, A, a0, pa, faceA], [e.target, B, b0, pb, faceB]]) { const sit0 = s.sit > 0.5; if (sit0 && id === e.target && n === 'give') { if (s._tw) s.twist = Math.max(-0.7, Math.min(0.7, wrapY(Math.atan2(-faceA.x, -faceA.z) - s.yaw))) * act; continue; }
      const up = sit0 ? sm(0, 0.16, k) * (1 - sm(0.92, 1, k)) : 1, w0 = sit0 ? 0.14 : 0, w1 = kIn, r0 = 0.8, r1 = sit0 ? 0.93 : 1; const go = sm(w0, w1, k), back = sm(r0, r1, k), W = from.distanceTo(to); const seatP = s.pos.clone(), p = from.clone().lerp(to, go * (1 - back)); s.pos = sit0 ? seatP.lerp(p, up) : p; if (sit0) s.sit = 1 - up;
      const faceY = Math.atan2(fd.x, fd.z), dir = to.clone().sub(from); const mv = W > 0.12 ? Math.max(k > w0 && k < w1 ? Math.min(1, 4 * go * (1 - go) * 1.6) : 0, k > r0 && k < r1 ? Math.min(1, 4 * back * (1 - back) * 1.6) : 0) : 0; s.walk = mv; if (mv > 0) s.walkDist = W * (go + back);
      const y0 = s.yaw; let y1 = faceY; if (W > 0.12 && k > r0 && k < r1) { const bY = Math.atan2(-dir.x, -dir.z); y1 = faceY + wrapY(bY - faceY) * sm(r0, r0 + 0.05, k) * (1 - sm(r1 - 0.04, r1, k)); } else if (W > 0.12 && k < w1) { const gY = Math.atan2(dir.x, dir.z); y1 = gY + wrapY(faceY - gY) * sm(w1 - 0.06, w1, k); }
      s.yaw = y0 + wrapY(y1 - y0) * sm(w0, w0 + 0.08, k) * (1 - sm(0.94, 1, k)); }
    const set = (s, name, q, o = {}) => { if (q > 0.001) s._pg = { name, k: q, ph: k, ...o }; };
    if (n === 'handshake') { const c = A.pos.clone().add(B.pos).multiplyScalar(0.5); c.y = Math.max(Math.min(shY(e.char, A, 0), shY(e.target, B, 0)) - 0.24, Math.max(shY(e.char, A, 0), shY(e.target, B, 0)) - 0.46) + Math.sin(t * 11) * 0.02; set(A, 'handshake', act, { meet: c }); set(B, 'handshake', act, { meet: c }); }
    else if (n === 'hug' || n === 'high_five') { set(A, n, act); set(B, n, act); }
    else if (n === 'give') { const sB = shY(e.target, B, B.sit > 0.5 ? 1 : 0), sA = shY(e.char, A, 0), m = A.pos.clone().add(B.pos).multiplyScalar(0.5); m.y = Math.max(Math.min(sA, sB) - 0.22, Math.max(sA, sB) - 0.5); set(A, 'give', act, { meet: m }); set(B, 'receive', sm(0.45, 0.56, k) * (1 - sm(0.76, 0.86, k)), { meet: m }); }
    else if (n === 'slap') { set(A, 'slap', act); set(B, 'hold_cheek', sm(0.55, 0.62, k) * (1 - sm(0.9, 1, k))); }
    else if (n === 'pranam_feet') { set(A, n, act, { at: B.pos.clone().add(V3(-d.x * 0.08, 0.1, -d.z * 0.08)) }); set(B, 'bless', sm(0.52, 0.62, k) * (1 - sm(0.76, 0.86, k)), { at: A.pos.clone().add(V3(0, 0.62 * (actors[e.char].height || 1.7), 0)).addScaledVector(d, 0.18) }); }
    else set(A, n, act); }
  function renderAt(t) {
    const sc = sceneAt(t); light(sc, t); st3Show(sc); { const S_ = sets[sc.location]; for (const f of S_.tick || []) f(t); for (const l of S_.lamps) if (l.userData.flick) l.intensity *= 0.55 + 0.09 * Math.sin(t * 9 + l.userData.flick) + 0.06 * Math.sin(t * 21.3 + l.userData.flick * 2); } /* v1.79 the fan turns, candles flicker */
    const line = lineAt(t); const st = {};
    for (const id of Object.keys(actors)) {
      if (!sc.cast.includes(id)) { actors[id].o.visible = false; continue; }
      st[id] = bodyState(sc, id, t);
      if (PIC[sc.index] && sc.picKeep === false && st[id].sit > 0 && !slotOf(sc, id).user) st[id].sit = 0; /* v1.54.50 no 3D furniture in front of the picture: people stand instead of sitting on air */
    }
    const lastLine = (() => { let l = null; for (const x of tl.lines) if (x.scene === sc.index && x.start <= t) l = x; return l; })();
    // v1.47 pair moves: handshake partners meet, the attacker steps in, the one who is hit faces the attacker
    const mvNow = evOf(sc).filter((e) => e.kind === 'gesture' && isMove(e.name) && t >= e.t0 && t < e.t1);
    for (const e of mvNow) { if (!e.target || !st[e.char]?.visible || !st[e.target]?.visible) continue; const f = Math.min(0.35, (e.t1 - e.t0) / 4); const k = sm(e.t0, e.t0 + f, t) * (1 - sm(e.t1 - f, e.t1, t));
      if (!e._x) MV.placePair(e, st[e.char], st[e.target], actors[e.char], actors[e.target], k);
      else if (e._x === 'react') { const A = st[e.char], B = st[e.target]; const y = Math.atan2(B.pos.x - A.pos.x, B.pos.z - A.pos.z); A.yaw += Math.atan2(Math.sin(y - A.yaw), Math.cos(y - A.yaw)) * k; } }
    for (const e of evOf(sc)) if (pairOf(e) && t >= e.t0 && t < e.t1) pairStep(sc, e, st, t);
    for (const id of Object.keys(actors)) if (!st[id]) MV.placeProps(id, actors[id], null);
    for (const [id, s] of Object.entries(st)) {
      const a = actors[id]; const speaking = line && line.char === id;
      const others = Object.keys(st).filter((x) => x !== id && st[x].visible);
      const lookId = line && line.char !== id && st[line.char]?.visible ? line.char : lastLine && lastLine.char !== id && st[lastLine.char]?.visible ? lastLine.char : others[0];
      s.look = lookId ? headPos(actors[lookId]).clone() : null;
      if (speaking) { const f = Math.floor((t - line.start) * 30) + 1; /* v1.77 the lips lead the sound by one frame (measured: the picture was 0–1 frame late) */ s.mouth = line.mouth[f] || 0; s.vw = line.vw?.[f] || 0; s.vr = line.vr?.[f] || 0; s.emph = emphAt(line, t); s.tk = (tl.edits?.life?.wordHands ?? 1) > 0 ? wordTalkOld(line, t) : talkKind(line, t); if (/surprised|scared|shocked/.test(line.emotion || '')) s.startle = startle(t - line.start); s.talk = s.walk ? 0 : 0.5 * sm(line.start, line.start + 0.3, t) * (1 - sm(line.end - 0.3, line.end, t)); s.emotion = line.emotion; }
      else if (lastLine && lastLine.char === id && t - lastLine.end < 2) s.emotion = lastLine.emotion;
      const g = evOf(sc).filter((e) => e.kind === 'gesture' && e.char === id && t >= e.t0 && t < e.t1 && !isMove(e.name)).pop();
      { const ml = MV.movesFor(a, mvNow.filter((e) => e.char === id), t); if (ml) s.moves = ml; }
      { const fe = faceAt(sc, id, t); if (fe?.emotion) s.emotion = fe.emotion; if (fe?.lookDir) { s.lookDir = fe.lookDir; s.look = fe.lookDir === 'camera' ? camera.position.clone() : null; } if (fe?.lookAt && st[fe.lookAt]?.visible) s.look = headPos(actors[fe.lookAt]).clone(); }
      { const bf = bigFace(tl, sc, id, t); if (bf) s.emotion = bf; } { const pz = poseAt(tl, sc, id, t) || (!speaking && !s.walk && !s.run && !(s.fall > 0) && !g ? bigReact(tl, sc, id, t) : null); if (pz) { s.pose = pz; if (pz.sit && !((s.sit || 0) > 0.05) && !s.walk && !s.run && !(s.fall > 0)) { s.sit = Math.min(1, pz.w ?? 1); if (pz.sit === 'floor') { s.floorSit = true; s.drop = Math.max(0.2, (a.hipY || 0.9) - 0.09); } else { s.chair = true; s.drop = Math.max(0.2, (a.hipY || 0.9) - 0.5); } } /* v1.76 sitting poses (floor / chair) in the 3D sets too: before, the person stayed standing */ if (pz.emotion && pz.w > 0.5) s.emotion = pz.emotion; if (pz.mouth && !speaking) s.mouth = Math.max(s.mouth || 0, pz.mouth * pz.w);
        { const deg = poseTurn(pz, sc, t); if (deg != null) { const cp = camera.position.clone().sub(s.pos); const toCam = Math.atan2(cp.x, cp.z); s.yaw = toCam + ((deg * Math.PI) / 180) * Math.min(1, pz.w * 1.5) + (1 - Math.min(1, pz.w * 1.5)) * 0; } }
        if (pz.facing && pz.w > 0.5 && poseTurn(pz, sc, t) == null) { const turn = { back: Math.PI, left: Math.PI / 2, right: -Math.PI / 2, front: 0 }[pz.facing] || 0; if (pz.facing === 'front') { const cp = camera.position.clone().sub(s.pos); s.yaw = Math.atan2(cp.x, cp.z); } else s.yaw = (s.yaw || 0) + turn * pz.w; } } }
      /* v1.80.5 on a real seat (sofa, armchair, chair of the set) nobody can turn round completely: the legs would go into the seat. The hips turn a little, the upper body and the head do the rest */
      if (s.sit > 0.05 && !s.chair && !s.floorSit && !s._pair) { const seat = slotOf(sc, id).seat; if (seat) { const dy = wrapY(s.yaw - seat.yaw), lim = 0.38, y1 = Math.max(-lim, Math.min(lim, dy)), rest = Math.max(-0.75, Math.min(0.75, dy - y1)); const q_ = Math.min(1, s.sit); if (Math.abs(dy) > lim) { s.yaw = seat.yaw + y1 * q_ + dy * (1 - q_); s.twist = rest * q_ * (Math.abs(dy) > 2.6 ? 0 : 1); } } }
      for (const h_ of holdsNow(sc, t)) if (h_.who === id) { if (h_.hand === 'B') s.carryB = h_.reach || 1; else s.carryF = h_.reach || 1; } /* v1.54.50 the arm comes up to hold it */
      if (g) s.gesture = { name: g.name, k: sm(g.t0, g.t0 + 0.3, t) * (1 - sm(g.t1 - 0.3, g.t1, t)), ph: (t - g.t0) / Math.max(0.1, g.t1 - g.t0) }; { const GL = evOf(sc).filter((e) => e.kind === 'gesture' && e.char === id && !isMove(e.name) && !e.speed).sort((p_, q_) => p_.t0 - q_.t0); for (let i = 0; i + 1 < GL.length; i++) { const A = GL[i], B = GL[i + 1], gap = B.t0 - A.t1; if (gap < -0.05 || gap > 0.4 || A.name === B.name) continue; const tA = A.t1 - Math.min(0.3 * (A.t1 - A.t0), 0.45), tB = B.t0 + Math.min(0.3 * (B.t1 - B.t0), 0.45); if (t < tA || t > tB) continue; const u = sm(tA, tB, t); s.gesture = { name: A.name, k: 1 - u, ph: Math.min(1, (t - A.t0) / Math.max(0.1, A.t1 - A.t0)) }; s.gesture2 = { name: B.name, k: u, ph: Math.max(0, (t - B.t0) / Math.max(0.1, B.t1 - B.t0)) }; break; } } /* v1.69.4 3D: a move flows into the next one (no drop to the rest pose in between) */
      if (s._pg) { s.gesture = s._pg; delete s.gesture2; if (s.walk) s.talk = 0; } else if (s._pair && s.gesture) delete s.gesture;
      { s.slopeLean = 0; if (!(s.sit > 0.05) && !s.lie) { const L3 = st3Lift(sc, s.pos); if (L3) { s.pos = s.pos.clone(); s.pos.y += L3.y; const mv_ = Math.min(1, (s.walk || 0) + (s.run || 0)); if (L3.on && mv_ > 0.05) { const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw); s.slopeLean = (fx * L3.up.x + fz * L3.up.y > 0 ? 0.2 : -0.08) * mv_; } } } } /* v1.70 on stairs / a slope */
      if (s.fall != null) { if (s.fallG) s.gesture = s.fallG; else delete s.gesture; delete s.gesture2; if (s.fall > 0.5) { s.lie = 1; s.emotion = 'shocked'; } }
      poseActor(a, t, s); if (s.fall > 0 || s.fallAir > 0) { const R_ = V3(Math.sin(s.yaw), 0, Math.cos(s.yaw)).cross(V3(0, 1, 0)).normalize(); a.o.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(R_, (Math.PI / 2) * s.fall)); a.o.position.y += (s.fallAir || 0) + 0.11 * s.fall; a.o.updateMatrixWorld(true); } MV.placeProps(id, a, s.visible === false ? null : s.moves, s.pos, s.yaw);
    }
    // props in hand
    cup.visible = phone.visible = false;
    for (const [id, s] of Object.entries(st)) { if (!s.gesture || !s.visible) continue; const G_ = [s.gesture, s.gesture2].find((g) => g && ['drink', 'sip', 'phone'].includes(g.name) && g.k > 0.35); if (!G_) continue; const hp = handPos(actors[id]); const pm = palmAt(actors[id]);
      if (G_.name !== 'phone') { cup.visible = true; if (pm) { const yaw_ = s.yaw, up = sipUp(G_.ph ?? 0.5); cup.position.copy(pm.pos).addScaledVector(pm.n, 0.042); cup.rotation.set(0, 0, 0); cup.quaternion.setFromAxisAngle(V3(Math.sin(yaw_), 0, Math.cos(yaw_)).cross(V3(0, 1, 0)).normalize(), 0.5 * up * up); } else cup.position.copy(hp).add(V3(0, 0.03, 0)); }
      else { phone.visible = true; if (pm) { phone.position.copy(pm.pos).addScaledVector(pm.n, 0.022); const x_ = pm.f.clone().cross(pm.n).normalize(); phone.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x_, pm.f, x_.clone().cross(pm.f).normalize())); } else { phone.position.copy(hp); phone.rotation.set(0, s.yaw, 0.3); } } }
    camera_(sc, t, st);
    /* v1.54.51 a person standing right where a close-up camera is would show as a big blurry arm or hair strand at the edge: hide them for that shot */
    for (const id of Object.keys(st)) { const a = actors[id]; if (!a?.o.visible || !st[id].visible) continue; const p = st[id].pos; const dx = camera.position.x - p.x, dz = camera.position.z - p.z; if (Math.hypot(dx, dz) < 0.5 && camera.position.y < 2.2) a.o.visible = false; }
    drawHolds(sc, t, st);
    if (LITE && ++liteN % 4 === 0) renderer.shadowMap.needsUpdate = true;
    toView(camera); if (tl.edits?.finish?.marksIn !== false) fitMarks(Object.values(actors), camera); if (outline) outline.render(scene, camera); else renderer.render(scene, camera);
  }
  let LITE = false, liteN = 0;
  function poseHandles(id) { const a = actors[id]; if (!a || !a.o.visible) return null; const bone = (n, v) => (a.vrm ? a.vrm.humanoid.getRawBoneNode(v) : a.bones[n]); const wp = (o) => { if (!o) return null; o.updateWorldMatrix(true, false); return V3().setFromMatrixPosition(o.matrixWorld); };
    const toN = (v) => { if (!v) return null; const p = v.clone().project(camera); return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 }; };
    const shF = wp(bone('RightArm', 'rightUpperArm')), elF = wp(bone('RightForeArm', 'rightLowerArm')), hF = wp(bone('RightHand', 'rightHand')), shB = wp(bone('LeftArm', 'leftUpperArm')), hB = wp(bone('LeftHand', 'leftHand'));
    const a2 = toN(shF), b2 = toN(elF), c2 = toN(hF); const armLen = a2 && b2 && c2 ? Math.hypot(a2.x - b2.x, (a2.y - b2.y) * 9 / 16) + Math.hypot(b2.x - c2.x, (b2.y - c2.y) * 9 / 16) : 0.05;
    return { flat: false, fwd: 1, shF: a2, hF: c2, shB: toN(shB), hB: toN(hB), head: toN(headPos(a)), hipF: toN(wp(bone('RightUpLeg', 'rightUpperLeg'))), knF: toN(wp(bone('RightLeg', 'rightLowerLeg'))), hipB: toN(wp(bone('LeftUpLeg', 'leftUpperLeg'))), knB: toN(wp(bone('LeftLeg', 'leftLowerLeg'))), armLen, aspect: 16 / 9 }; }
  function inspect(t) { const sc = sceneAt(t); const line = lineAt(t); return { scene: sc.index, t, shot: shotAt(t), speaker: line?.char || null, gapNear: 0.12, threeD: true, chars: [] }; }
  // v1.54.52 the editor drags your furniture on the floor with the mouse
  const _ray = new THREE.Raycaster(), _nv = new THREE.Vector2(), _fl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function pickFurn(nx, ny) { if (!furnG.visible) return -1; _nv.set(nx * 2 - 1, 1 - ny * 2); _ray.setFromCamera(_nv, camera); const h = _ray.intersectObjects(furnG.children, true)[0]; if (!h) return -1; _hitY = h.point.y; _grabCam = camera.clone(); let o = h.object; while (o && o.parent !== furnG) o = o.parent; return o?.userData.fi ?? -1; }
  let _hitY = 0; /* the height where the mouse grabbed the piece: dragging moves on that level, so the piece follows the mouse */
  function floorScreen(x, z) { const v = new THREE.Vector3(x, 0, z).project(_grabCam || camera); return { nx: (v.x + 1) / 2, ny: (1 - v.y) / 2 }; }
  let _grabCam = null; /* the camera when the piece was grabbed: the auto camera follows the people (and so the chair) while dragging, so the mouse maths uses the camera from the start */
  function floorAt(nx, ny, h, grab) { _nv.set(nx * 2 - 1, 1 - ny * 2); _ray.setFromCamera(_nv, grab && _grabCam ? _grabCam : camera); const p = new THREE.Vector3(); _fl.constant = -(h == null ? 0 : h); const ok = _ray.ray.intersectPlane(_fl, p); _fl.constant = 0; return ok && p.distanceTo((grab && _grabCam ? _grabCam : camera).position) < 40 ? { x: p.x, z: p.z } : null; }
  function walkPoint(nx, ny, t) { const f = floorAt(nx, ny, 0); if (!f) return null; const q = fromWorld(sceneAt(t), V3(f.x, 0, f.z)); return { x: Math.max(-0.05, Math.min(1.05, q.x)), row: Math.max(0, Math.min(1, q.row)) }; }
  function charsXY(t) { const sc = sceneAt(t); const out = []; for (const id of sc.cast) { if (!actors[id]) continue; const s = bodyState(sc, id, t); if (!s.visible) continue; const q = fromWorld(sc, s.pos); out.push({ id, x: q.x, row: q.row, sit: s.sit > 0.5, yaw: s.yaw }); } return out; }
  return { walkPoint, charsXY, setScale: (k) => { const r = (perf.scale || 1) * Math.max(0.25, Math.min(1, k)); if (Math.abs(renderer.getPixelRatio() - r) > 0.01) renderer.setPixelRatio(r); LITE = k < 1; renderer.shadowMap.autoUpdate = !LITE; renderer.shadowMap.needsUpdate = true; }, /* v1.57 while playing / dragging in the editor shadows are worked out every 4th frame */ /* v1.56.13 the editor draws smaller while playing / dragging */ setView: (x) => { if (VIEW) VIEW.x = Math.max(0, Math.min(1, x)); }, pickFurn, floorAt, floorScreen, furnY: () => _hitY, poseHandles, renderAt, inspect, invalidate: () => { evCache.clear(); return MV.refresh(); }, editorInfo: (t) => ({ scene: sceneAt(t).index, threeD: true, marks: [] }) };
}
