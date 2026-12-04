// v1.47 character zip → app: the big animated FBX becomes a light GLB (no animations), every animation becomes a small
// clip file in the Moves library (rig + clips + measurements for pair moves), vehicle / stage props become GLBs.
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mapRig, restFacing } from '../../remotion/engine/actors.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);
const r4 = (v) => Math.round(v * 1e4) / 1e4;
export const slug = (s) => String(s).toLowerCase().replace(/°/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'move';
const GROUPS = [
  ['Vehicles', /drive|board|alight|ride |ride$|pilot|taxi|take off|land jet|bail|tumble|crash|tank|paddle|row boat|helm|passenger|bicycle|motorcycle|horse|canoe|kayak|motorboat|helicopter|jet/i],
  ['Fight', /punch|kick|hit |hit$|block|knockdown|fighting|dodge|stumble|death|get up|fall$|^fall|roll$|forward roll/i],
  ['Weapons', /pistol|rifle|sword|grenade|cover|shot in|crouch aim|crouch walk/i],
  ['Sports', /football|pass|goalkeeper|header|tackle|ball|throw|siu|defensive|chest control|shoot/i],
  ['Fitness', /squat|lunge|high knees|push-ups|plank|sit-ups|curls|kettlebell|barbell|deadlift|coach/i],
  ['Swim & climb', /swim|tread water|dive|climb|ladder|vault|ledge|parachute|skydive/i],
  ['Talk & feelings', /talk|laugh|cry|wave|cheer|clap|point|thumbs|bow|dance|handshake|hug/i],
  ['Daily life', /phone|texting|picture|lean|sweep|write|pick up|put down|use|open door|push|carry|head-load|sit|lie down|sleep|look around/i],
  ['Basics', /idle|walk|run|sprint|strafe|jump|turn|crouch/i]];
const groupOf = (n) => (GROUPS.find(([, re]) => re.test(n)) || ['Other'])[0];
const STATIC_PROP = { ladder: /ladder/i, obstacle: /vault/i, ledge: /ledge/i, cover: /take cover|cover idle|cover fire/i };

async function texturesReady(o) { // FBX pictures arrive a bit after the model: texture.image is set only once each picture has loaded
  const texs = new Set(); o.traverse((m) => { if (!m.isMesh) return; for (const mat of [].concat(m.material)) for (const k of ['map', 'normalMap', 'alphaMap', 'emissiveMap', 'specularMap', 'bumpMap']) if (mat?.[k]?.isTexture) texs.add(mat[k]); });
  const ready = (t) => { const im = t.image; return !!im && (im.data || (im.complete !== false && (im.naturalWidth || im.width) > 0)); };
  for (let i = 0; i < 150 && [...texs].some((t) => !ready(t)); i++) await new Promise((r) => setTimeout(r, 200)); }
function standardize(o) { // Phong / Lambert from FBX → standard PBR (what glTF stores); hair alpha = the colour picture's own alpha
  const cache = new Map();
  o.traverse((m) => { if (!m.isMesh) return; const conv = (x) => { if (!x || x.isMeshStandardMaterial) return x; if (cache.has(x)) return cache.get(x);
    const cut = x.alphaMap && x.map && (x.alphaMap === x.map || x.alphaMap.image === x.map.image || (x.alphaMap.name && x.alphaMap.name === x.map.name));
    const see = !!(cut || x.transparent || x.alphaTest > 0 || x.alphaMap);
    const n = new THREE.MeshStandardMaterial({ name: x.name, color: x.color ? x.color.clone() : new THREE.Color(1, 1, 1), map: x.map || null, normalMap: x.normalMap || null, emissive: x.emissive ? x.emissive.clone() : new THREE.Color(0, 0, 0), emissiveMap: x.emissiveMap || null, roughness: 0.78, metalness: 0,
      transparent: see && !cut ? !!x.transparent : false, opacity: x.opacity ?? 1, alphaTest: cut ? 0.4 : x.alphaTest || 0, side: cut ? THREE.DoubleSide : x.side });
    for (const t of [n.map, n.normalMap, n.emissiveMap]) if (t) { if (t === n.map && see) t.userData.mimeType = 'image/png'; else t.userData.mimeType ||= 'image/jpeg'; }
    cache.set(x, n); return n; };
    m.material = Array.isArray(m.material) ? m.material.map(conv) : conv(m.material); }); }
const okImg = (im) => !!im && (((im.naturalWidth || im.width || 0) > 0 && (im.complete !== false)) || (im.data && im.width > 0));
function dropBadTextures(o) { let n = 0; o.traverse((m) => { if (!m.isMesh) return; for (const mat of [].concat(m.material)) for (const k of ['map', 'normalMap', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'bumpMap']) if (mat?.[k] && !okImg(mat[k].image)) { mat[k] = null; mat.needsUpdate = true; n++; } }); if (n) console.warn('textures without a picture removed:', n); return n; }
// FBX meshes come as separate triangles (every corner its own vertex) and the face shapes as full copies: share the corners and drop
// the shapes' normals → the file gets several times smaller and loads faster
function slim(o) { o.traverse((m) => { if (!m.isMesh || !m.geometry) return; const g = m.geometry; if (g.morphAttributes?.normal) delete g.morphAttributes.normal; if (!g.index) { try { const n = mergeVertices(g, 1e-4); if (n && n !== g) { m.geometry = n; g.dispose(); } } catch (e) { console.warn('merge', e.message); } } }); }
const exportGLB = (o, animations) => (dropBadTextures(o), slim(o), 0) || new GLTFExporter().parseAsync(o, { binary: true, animations: animations || [], onlyVisible: false, maxTextureSize: 2048 });

export async function convertPack(job, url, step = () => {}) {
  step('Reading the character (big file — about 20 seconds)…');
  const o = await new FBXLoader().loadAsync(url(job.fbx)); await texturesReady(o); o.updateMatrixWorld(true);
  const map = mapRig(o); if (!map.Hips || !map.Head || !map.LeftUpLeg || !map.RightUpLeg) throw new Error('This file has no humanoid skeleton (hips, head, legs).');
  const bones = []; o.traverse((b) => { if (b.isBone) bones.push(b); });
  const rest = bones.map((b) => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
  const restore = () => { bones.forEach((b, i) => { b.position.copy(rest[i][0]); b.quaternion.copy(rest[i][1]); b.scale.copy(rest[i][2]); }); o.updateMatrixWorld(true); };
  // measurements in the file's own units (cm for FBX)
  const wp = (b) => b.getWorldPosition(V3()); const yOf = (b) => (b ? wp(b).y : Infinity);
  const headY = yOf(map.Head), toe = Math.min(yOf(map.LeftToeBase), yOf(map.RightToeBase)), foot = Math.min(yOf(map.LeftFoot), yOf(map.RightFoot));
  const low = isFinite(toe) ? toe - 0.02 * (headY - toe) : foot - 0.05 * (headY - foot);
  const height = (headY - low) * 1.07, hipRest = wp(map.Hips), hipH = hipRest.y - low;
  const F = restFacing(o, map), R = V3().crossVectors(F, UP).normalize(), L = R.clone().negate();
  const idx = new Map(bones.map((b, i) => [b, i]));
  const rig = { hipH: r4(hipH), height: r4(height), unit: 'cm', bones: bones.map((b) => { const top = !(b.parent && b.parent.isBone && idx.has(b.parent));
    if (top) { const P = V3(), Q = new THREE.Quaternion(), S = V3(); b.matrixWorld.decompose(P, Q, S); return { name: b.name, parent: -1, p: P.toArray().map(r4), q: Q.toArray().map((x) => Math.round(x * 1e6) / 1e6), s: S.toArray().map(r4) }; }
    return { name: b.name, parent: idx.get(b.parent), p: b.position.toArray().map(r4), q: b.quaternion.toArray().map((x) => Math.round(x * 1e6) / 1e6), s: b.scale.toArray().map(r4) }; }) };
  // 1) the character itself, without its 261 animations
  step('Making a light 3D file of the character…');
  const anims = o.animations || []; standardize(o); restore();
  const glb = await exportGLB(o, []);
  // 2) every animation → a clip file + measurements
  const mx = new THREE.AnimationMixer(o); const hipPar = map.Hips.parent; hipPar.updateMatrixWorld(true); const parW = hipPar.matrixWorld.clone();
  const canon = new Set(Object.values(map).map((b) => b.name)); const clips = {}, list = []; const used = new Set();
  const facing = (p) => [r4(p.dot(L) / hipH), r4((p.y - low) / hipH), r4(p.dot(F) / hipH)];
  for (let ci = 0; ci < anims.length; ci++) { const c = anims[ci]; if (ci % 10 === 0) step(`Moves ${ci + 1} / ${anims.length}: ${c.name}`); if (ci % 10 === 0) await new Promise((r) => setTimeout(r, 0));
    let id = slug(c.name); if (used.has(id)) { let k = 2; while (used.has(id + '-' + k)) k++; id += '-' + k; } used.add(id);
    const dur = Math.max(1 / 30, c.duration); const n = Math.max(2, Math.round(dur * 30) + 1); const T = Array.from({ length: n }, (_, i) => r4(Math.min(dur, i / 30)));
    const q = {}; let hp = null; let maxEnd = 0;
    for (const tr of c.tracks) { const dot = tr.name.lastIndexOf('.'); const bone = tr.name.slice(0, dot), prop = tr.name.slice(dot + 1);
      if (prop === 'quaternion') { const it = tr.createInterpolant(); const out = new Array(n * 4); for (let i = 0; i < n; i++) { const v = it.evaluate(T[i]); for (let k = 0; k < 4; k++) out[i * 4 + k] = Math.round(v[k] * 1e4) / 1e4; }
        let same = true; for (let i = 4; i < out.length && same; i++) if (Math.abs(out[i] - out[i % 4]) > 2e-4) same = false; q[bone] = same ? out.slice(0, 4) : out;
        if (canon.has(bone)) { const a = new THREE.Quaternion().fromArray(out, 0), b = new THREE.Quaternion().fromArray(out, (n - 1) * 4); maxEnd = Math.max(maxEnd, a.angleTo(b)); } }
      else if (prop === 'position' && bone === map.Hips.name) { const it = tr.createInterpolant(); hp = []; const base = V3().copy(hipRest);
        for (let i = 0; i < n; i++) { const v = it.evaluate(T[i]); const w = V3(v[0], v[1], v[2]).applyMatrix4(parW).sub(base); hp.push(r4(w.dot(L) / hipH), r4(w.y / hipH), r4(w.dot(F) / hipH)); }
        if (hp.every((x) => Math.abs(x) < 2e-3)) hp = null; } }
    // pose samples: hands / feet for pair moves, foot travel for walk speed
    const act = mx.clipAction(c); act.play(); const N = Math.min(40, Math.max(8, Math.round(dur * 12))); let rh = null, hit = null; let fMin = Infinity, fMax = -Infinity;
    for (let s = 0; s <= N; s++) { const tt = (s / N) * dur * 0.999; act.time = tt; mx.update(0); o.updateMatrixWorld(true);
      const P = (b) => (b ? facing(wp(b)) : null); const r = P(map.RightHand); if (r && (!rh || r[2] > rh.f)) rh = { t: r4(tt), f: r[2], l: r4(-r[0]), y: r[1] };
      for (const [k, b] of [['rh', map.RightHand], ['lh', map.LeftHand], ['rf', map.RightFoot], ['lf', map.LeftFoot]]) { const p = P(b); if (p && (!hit || p[2] > hit.f)) hit = { t: r4(tt), f: p[2], l: r4(-p[0]), y: p[1], limb: k }; }
      const lf = P(map.LeftFoot), hpz = P(map.Hips); if (lf && hpz) { fMin = Math.min(fMin, lf[2] - hpz[2]); fMax = Math.max(fMax, lf[2] - hpz[2]); } }
    act.stop(); mx.uncacheAction(c);
    const moved = hp ? Math.hypot(hp[hp.length - 3] - hp[0], hp[hp.length - 1] - hp[2]) : 0;
    const loop = maxEnd < 0.2 && moved < 0.05 && dur > 0.3;
    const meta = { id, name: c.name, g: groupOf(c.name), dur: r4(dur), loop, rh, hit };
    if (loop && /walk|run|sprint|jog/i.test(c.name) && !/backward|strafe|board|alight/i.test(c.name) && isFinite(fMax)) meta.stride = r4((fMax - fMin) * 1.65);
    if (moved > 0.05) meta.move = r4(moved);
    clips[id] = JSON.stringify({ d: r4(dur), t: T, q, hp }); list.push(meta); }
  restore();
  // 3) props: vehicles bring their own animation (same names as the rider's clips)
  const props = [];
  for (const [i, pf] of (job.props || []).entries()) { step(`Vehicles / props ${i + 1} / ${job.props.length}…`);
    try { const p = await new FBXLoader().loadAsync(url(pf)); await texturesReady(p); standardize(p);
      const base = pf.split('/').pop().replace(/\.fbx$/i, ''); const pid = slug(base.replace(job.stem + '_', '')).replace(/-/g, '_'); const names = (p.animations || []).map((a) => a.name);
      const buf = await exportGLB(p, p.animations || []); props.push({ id: pid, name: pid.replace(/_/g, ' '), file: pid + '.glb', clips: names, glb: buf }); }
    catch (e) { console.warn('prop', pf, e.message); } }
  for (const m of list) { const p = props.find((x) => x.clips.includes(m.name)) || props.find((x) => STATIC_PROP[x.id] && STATIC_PROP[x.id].test(m.name)); if (p) m.prop = p.id; }
  const index = { pack: job.pack, name: job.name, made: new Date().toISOString(), clips: list, props: props.map(({ glb: _g, ...x }) => x) };
  return { glb, rig, index, clips, props: props.map((p) => ({ file: p.file, glb: p.glb })) };
}
