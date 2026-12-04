// v1.47 Moves library: body animations imported from a character zip (Ara 3D / Mixamo-style, 200+ clips) are stored once in
// data/moves/<pack>/ and can be played by ANY humanoid 3D character (retargeted). Pair moves (handshake, punch → hit,
// shoot → fall) place both people, vehicle clips bring their own car / bike / horse.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mapRig, tPose, restFacing, retargetGeneric, retargetVRM, dirs } from './actors.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);
const sm = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / Math.max(1e-6, b - a))); return x * x * (3 - 2 * x); };
export const isMove = (name) => typeof name === 'string' && name.startsWith('mv:') && name.indexOf('/') > 3;
export function parseRef(name) { if (!isMove(name)) return null; const s = name.slice(3); const i = s.indexOf('/'); return { pack: s.slice(0, i), id: s.slice(i + 1), ref: s }; }

// ---------- pair moves ----------
export function pairKind(name) { const n = String(name || '').toLowerCase();
  if (/hand ?shake|high ?five|fist ?bump|\bhug\b/.test(n)) return 'meet';
  if (/football|ball|goalkeeper/.test(n)) return null;
  if (/(pistol|rifle|gun|tank machine gun|cover) fire|\bshoot(ing)?\b|fire \(/.test(n)) return 'shoot';
  if (/punch|kick|slap|\bjab\b|uppercut|sword (slash|thrust|combo)|tackle|headbutt/.test(n)) return 'strike';
  return null; }
const HEAVY = /combo|roundhouse|uppercut|tackle|three cuts/i;
function reactionFor(kind, meta, idx) { const has = (id) => idx.clips.some((c) => c.id === id); const pick = (...ids) => ids.find(has) || null;
  if (kind === 'shoot') return pick('shot-in-the-chest', 'death-fall-backward', 'knockdown', 'hit-from-front');
  if (kind === 'strike') return HEAVY.test(meta.name) ? pick('knockdown', 'death-fall-backward', 'hit-from-front') : pick('hit-from-front', 'hit-reaction', 'rifle-hit-from-front');
  return null; }
const HOLD = /knockdown|death|shot in the (head|chest|back|stomach)|lie down|sleep/i; // these stay down for a while

// ---------- loading ----------
const J = new Map();
const getJ = (url, rel) => { if (!J.has(rel)) J.set(rel, fetch(url(rel)).then((r) => { if (!r.ok) throw new Error(rel + ' ' + r.status); return r.json(); }).catch((e) => { J.delete(rel); throw e; })); return J.get(rel); };
export const indexOf = (url, pack) => getJ(url, `moves/${pack}/index.json`);
const SRC = new Map();
function srcOf(url, pack) { if (!SRC.has(pack)) SRC.set(pack, getJ(url, `moves/${pack}/rig.json`).then((rig) => {
  const root = new THREE.Group(); const bones = rig.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; o.position.fromArray(b.p); o.quaternion.fromArray(b.q); if (b.s) o.scale.fromArray(b.s); return o; });
  rig.bones.forEach((b, i) => (b.parent >= 0 ? bones[b.parent] : root).add(bones[i])); root.updateMatrixWorld(true);
  const srcMap = mapRig(root); tPose(root, srcMap); const srcFacing = restFacing(root, srcMap);
  return { srcRest: root, srcMap, srcFacing, hipH: rig.hipH, height: rig.height, names: new Set(rig.bones.map((b) => b.name)) }; }).catch((e) => { SRC.delete(pack); throw e; })); return SRC.get(pack); }
const CL = new Map();
function clipOf(url, pack, id) { const k = pack + '/' + id; if (!CL.has(k)) CL.set(k, getJ(url, `moves/${pack}/clips/${encodeURIComponent(id)}.json`).then((c) => {
  const T = Float32Array.from(c.t); const tracks = [];
  for (const [bone, v] of Object.entries(c.q)) tracks.push(v.length === 4 ? new THREE.QuaternionKeyframeTrack(bone + '.quaternion', [0], v) : new THREE.QuaternionKeyframeTrack(bone + '.quaternion', T, v));
  return { clip: new THREE.AnimationClip(id, c.d, tracks), dur: c.d, hp: c.hp ? { t: c.t, v: c.hp } : null }; }).catch((e) => { CL.delete(k); throw e; })); return CL.get(k); }

// a retargeted, playing action of one library clip on one actor (weight 0 until used)
export function prepMove(a, url, ref, fresh = false) {
  a.mvP ||= {}; const key = fresh ? '#' + ref : ref; if (a.mvP[key]) return a.mvP[key];
  return (a.mvP[key] = (async () => { const P = parseRef('mv:' + ref); if (!P || a.flat) return null;
    try { const [src, c, idx] = await Promise.all([srcOf(url, P.pack), clipOf(url, P.pack, P.id), indexOf(url, P.pack)]); const meta = idx.clips.find((x) => x.id === P.id) || { id: P.id, name: P.id, loop: false };
      let rc;
      if (a.ownPack === P.pack && !a.vrm) { // the character the moves came with: every bone (fingers too) copies straight over
        rc = new THREE.AnimationClip(ref, c.dur, c.clip.tracks.filter((tr) => a.o.getObjectByName(tr.name.split('.')[0])).map((tr) => tr.clone())); }
      else rc = a.vrm ? (a._vsnap ? retargetGeneric(src, c.clip, null, null, (k) => a.bones[k].name, a._vsnap) : retargetVRM(src, c.clip, a.vrm)) : retargetGeneric(src, c.clip, a._rest, a._rmap, (k) => a.bones[k].name);
      rc.name = (fresh ? '#' : '') + ref; const act = a.mix.clipAction(rc); act.play(); act.weight = 0;
      const m = { act, meta, dur: c.dur, hp: c.hp, src, pack: P.pack }; if (!fresh) a.mv[ref] = m; return m; }
    catch (e) { console.warn('move', ref, e.message); if (!fresh) a.mv[ref] = null; return null; } })()); }

// own idle / walk / run / talk from the library (character setting)
export async function setupBase(a, url, cfg) {
  if (a.flat || cfg?.off) return; const lib = !a.vrm; /* v1.51 imported GLB / FBX people stand, walk and run with the built-in motion-capture moves (straight, natural) */
  if (!cfg?.pack) { if (!lib) return; cfg = { ...(cfg || {}), pack: 'basic' }; } if (cfg.own) a.ownPack = cfg.pack;
  const idx = await indexOf(url, cfg.pack).catch(() => null); if (!idx) return; const has = (id) => id && idx.clips.some((c) => c.id === id);
  const want = { idle: cfg.idle || 'idle', walk: cfg.walk || 'walk', run: cfg.run || 'run' };
  for (const [k, id] of Object.entries(want)) { if (!has(id) || (k !== 'walk' && !cfg.own && !cfg[k] && !lib)) continue; const m = await prepMove(a, url, cfg.pack + '/' + id, true); if (!m) continue;
    const old = a.actions[k]; old.weight = 0; old.stop(); a.actions[k] = m.act; if (m.meta.stride) a.stride[k] = m.meta.stride * a.hipY; }
  const tid = cfg.talk === false || (cfg.talk == null && !cfg.own) ? null : has(cfg.talk) ? cfg.talk : has('talk-with-gestures') ? 'talk-with-gestures' : null;
  if (tid) { const m = await prepMove(a, url, cfg.pack + '/' + tid, true); if (m) a.talkAct = m.act; }
}

// ---------- per-engine helper ----------
export async function setupMoves({ tl, actors, url, scene, castOf }) {
  let CFG = {}; try { CFG = await fetch(url('moves/chars.json')).then((r) => (r.ok ? r.json() : {})); } catch {}
  const cfgOf = (id) => { const c = castOf(id); return c ? CFG[c.actor] || null : null; };
  for (const [id, a] of Object.entries(actors)) { a.mvCfg = cfgOf(id); try { await setupBase(a, url, a.mvCfg); } catch (e) { console.warn('moves base', e.message); } }
  const IDX = {}; const loadIdx = async (pack) => { if (IDX[pack] !== undefined) return IDX[pack]; try { IDX[pack] = await indexOf(url, pack); } catch { IDX[pack] = null; } return IDX[pack]; };
  const metaOf = (ref) => { const P = parseRef('mv:' + ref); return P && IDX[P.pack] ? IDX[P.pack].clips.find((c) => c.id === P.id) || null : null; };
  // which moves does the video use (timeline acts + story events) — and the reactions they cause
  const refsNow = () => { const out = new Set(); const add = (n, who, target, react) => { const P = parseRef(n); if (!P) return; out.add(who + '|' + P.ref);
      const idx = IDX[P.pack]; const meta = idx && metaOf(P.ref); const kind = meta && pairKind(meta.name); if (!kind || !target) return;
      if (kind === 'meet') out.add(target + '|' + P.ref); else if (react !== 'none') { const r = react && idx.clips.some((c) => c.id === react) ? react : reactionFor(kind, meta, idx); if (r) out.add(target + '|' + P.pack + '/' + r); } };
    for (const x of tl.edits?.acts || []) add(x.name, x.char, x.target, x.react);
    for (const sc of tl.scenes) for (const e of sc.events || []) if (e.kind === 'gesture') add(e.name, e.char, e.target, e.react);
    return out; };
  const packsNow = () => { const s = new Set(); for (const x of tl.edits?.acts || []) { const P = parseRef(x.name); if (P) s.add(P.pack); } for (const sc of tl.scenes) for (const e of sc.events || []) { const P = parseRef(e.name); if (P) s.add(P.pack); } return s; };
  async function refresh() { for (const p of packsNow()) await loadIdx(p); let n = 0;
    for (const k of refsNow()) { const i = k.indexOf('|'); const a = actors[k.slice(0, i)]; const ref = k.slice(i + 1); if (!a || a.flat || a.mvCfg?.off) continue; if (a.mv[ref] === undefined) { await prepMove(a, url, ref); n++; } }
    for (const a of Object.values(actors)) for (const m of Object.values(a.mv || {})) if (m?.meta?.prop) await propOf(m.pack, m.meta.prop);
    return n; }
  // extra events: the partner of a handshake plays it too; a punch / shot makes the other person react at the moment of contact
  function expand(sc, ev, spanEnd) { const out = [];
    for (const e of ev) { if (e.kind !== 'gesture' || !e.target || !isMove(e.name) || e._x) continue; const P = parseRef(e.name); const idx = IDX[P.pack]; const meta = metaOf(P.ref); const kind = meta && pairKind(meta.name); if (!kind || !sc.cast.includes(e.target)) continue;
      const sp = Number(e.speed) || 1;
      if (kind === 'meet') out.push({ ...e, char: e.target, target: e.char, _x: 'mate', _of: e });
      else if (e.react !== 'none') { const r = e.react && idx.clips.some((c) => c.id === e.react) ? e.react : reactionFor(kind, meta, idx); const rm = r && idx.clips.find((c) => c.id === r); if (!rm) continue;
        const hit = kind === 'shoot' ? 0.12 : meta.hit?.t ?? meta.dur * 0.4; const t0 = e.t0 + hit / sp; const t1 = Math.min(spanEnd ?? Infinity, t0 + rm.dur + (HOLD.test(rm.name) ? 2.5 : 0.25));
        out.push({ kind: 'gesture', name: 'mv:' + P.pack + '/' + r, char: e.target, t0, t1, target: e.char, _x: 'react', _of: e }); } }
    return out.length ? [...ev, ...out].sort((x, y) => x.t0 - y.t0) : ev; }
  // body state of one actor at time t from its active move events
  function movesFor(a, evs, t) { if (!a || a.flat || a.mvCfg?.off) return null; const out = [];
    for (const e of evs) { const P = parseRef(e.name); const m = P && a.mv[P.ref]; if (!m) continue; const sp = Number(e.speed) || 1; let time = (t - e.t0) * sp;
      time = m.meta.loop ? ((time % m.dur) + m.dur) % m.dur : Math.max(0, Math.min(time, m.dur - 1e-3));
      const f = Math.min(0.25, (e.t1 - e.t0) / 4); const k = sm(e.t0, e.t0 + f, t) * (1 - sm(e.t1 - f, e.t1, t)); out.push({ act: m.act, time, k, hp: m.hp, m, e }); }
    return out.length ? out : null; }
  // 3D placement of a pair (index.js engine): pos / yaw of both people, blended by the move's weight
  function placePair(e, A, B, a, b, k) { if (!A || !B || !a || !b || k <= 0) return; const meta = metaOf(parseRef(e.name).ref); const kind = meta && pairKind(meta.name); if (!kind) return;
    const d = V3(B.pos.x - A.pos.x, 0, B.pos.z - A.pos.z); const far = d.length() > 3.5; /* too far apart: only turn to each other, nobody slides across the set */ if (d.lengthSq() < 1e-6) d.set(Math.sin(A.yaw), 0, Math.cos(A.yaw)); d.normalize();
    const yA = Math.atan2(d.x, d.z), yB = Math.atan2(-d.x, -d.z); const lerpA = (x, y) => x + Math.atan2(Math.sin(y - x), Math.cos(y - x)) * k;
    A.yaw = lerpA(A.yaw, yA); B.yaw = lerpA(B.yaw, yB); if (far) return; const RA = dirs(yA).R;
    if (kind === 'meet') { const mb = metaOf(parseRef(e.name).ref); const fA = (meta.rh?.f ?? 0.45) * a.hipY, fB = (mb.rh?.f ?? 0.45) * b.hipY, lA = (meta.rh?.l ?? 0.2) * a.hipY, lB = (mb.rh?.l ?? 0.2) * b.hipY;
      const M = A.pos.clone().add(B.pos).multiplyScalar(0.5); const pA = M.clone().addScaledVector(d, -(fA + fB) / 2).addScaledVector(RA, -(lA + lB) / 2), pB = M.clone().addScaledVector(d, (fA + fB) / 2).addScaledVector(RA, (lA + lB) / 2);
      pA.y = A.pos.y; pB.y = B.pos.y; A.pos.lerp(pA, k); B.pos.lerp(pB, k); }
    else if (kind === 'strike') { const f = (meta.hit?.f ?? 0.6) * a.hipY + 0.12 * b.hipY, l = (meta.hit?.l ?? 0.15) * a.hipY; const pA = B.pos.clone().addScaledVector(d, -f).addScaledVector(RA, -l); pA.y = A.pos.y; A.pos.lerp(pA, k); } }
  // vehicle / stage props that come with a move (same origin as the rider)
  const PROPS = {}; const gl = new GLTFLoader();
  function propOf(pack, pid) { const k = pack + '/' + pid; if (!PROPS[k]) PROPS[k] = (async () => { try { const idx = IDX[pack] || (await loadIdx(pack)); const p = idx?.props?.find((x) => x.id === pid); if (!p) return null; const g = await gl.loadAsync(url(`moves/${pack}/props/${p.file}`)); g.scene.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; } }); return { g, p }; } catch (e) { console.warn('prop', e.message); return null; } })(); return PROPS[k]; }
  const LIVE = {}; const ready = {}; // instances per actor+prop
  async function warmProps() { for (const k of Object.keys(PROPS)) ready[k] = await PROPS[k]; }
  function placeProps(id, a, list, pos, yaw, parent) { const used = new Set();
    for (const x of list || []) { const pid = x.m.meta.prop; if (!pid || x.k < 0.02) continue; const k = x.m.pack + '/' + pid; const P = ready[k]; if (!P) { propOf(x.m.pack, pid).then((v) => (ready[k] = v)); continue; }
      const key = id + '|' + k; let L = LIVE[key]; if (!L) { const o = SkeletonUtils.clone(P.g.scene); const mix = new THREE.AnimationMixer(o); L = LIVE[key] = { o, mix, acts: {} }; (parent || scene).add(o); }
      if (L.o.parent !== (parent || scene)) (parent || scene).add(L.o);
      used.add(key); L.o.visible = true; const sc = a.height / Math.max(1e-6, x.m.src.height || 170); L.o.scale.setScalar(sc); L.o.position.copy(pos); const sf = x.m.src.srcFacing; L.o.rotation.set(0, yaw - Math.atan2(sf.x, sf.z), 0);
      const clip = P.g.animations.find((c) => c.name === x.m.meta.name); for (const ac of Object.values(L.acts)) ac.weight = 0;
      if (clip) { const ac = (L.acts[clip.name] ||= (() => { const z = L.mix.clipAction(clip); z.play(); return z; })()); ac.weight = 1; ac.time = Math.min(x.time, clip.duration - 1e-3); L.mix.update(0); } }
    for (const [key, L] of Object.entries(LIVE)) if (key.startsWith(id + '|') && !used.has(key)) L.o.visible = false; }
  await refresh(); await warmProps();
  return { refresh: async () => { const n = await refresh(); await warmProps(); return n; }, expand, movesFor, placePair, placeProps, metaOf, pairKind };
}
