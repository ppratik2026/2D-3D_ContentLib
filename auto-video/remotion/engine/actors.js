// Characters: any humanoid .vrm / .glb / .gltf / .fbx. Mixamo animations (walk/idle/run) are retargeted onto it,
// procedural poses add sitting, gestures and head-look; face = VRM expressions, blendshapes or a jaw bone.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { faceFx } from './pose.js';
import { setMarks } from './marks.js';
import { actingOf } from './acting.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);
const sm = (a, b, x) => { const q = Math.max(0, Math.min(1, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
const CANON = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'];
const VRM_MAP = { Hips: 'hips', Spine: 'spine', Spine1: 'chest', Spine2: 'upperChest', Neck: 'neck', Head: 'head', LeftShoulder: 'leftShoulder', LeftArm: 'leftUpperArm', LeftForeArm: 'leftLowerArm', LeftHand: 'leftHand', RightShoulder: 'rightShoulder', RightArm: 'rightUpperArm', RightForeArm: 'rightLowerArm', RightHand: 'rightHand', LeftUpLeg: 'leftUpperLeg', LeftLeg: 'leftLowerLeg', LeftFoot: 'leftFoot', LeftToeBase: 'leftToes', RightUpLeg: 'rightUpperLeg', RightLeg: 'rightLowerLeg', RightFoot: 'rightFoot', RightToeBase: 'rightToes' };
const MOUTH_KEYS = ['mouthOpen', 'jawOpen', 'viseme_aa', 'viseme_AA', 'Fcl_MTH_A', 'MTH_A', 'vrc.v_aa', 'v_aa', 'aa', 'A', 'MouthOpen', 'Mouth_Open', 'mouth_open', 'JawOpen'];
const SMILE_KEYS = ['mouthSmile', 'mouthSmile_L', 'Fcl_MTH_Joy', 'Fcl_ALL_Joy', 'happy', 'Joy', 'smile', 'Smile'];
const BLINK_KEYS = ['eyesClosed', 'eyeBlinkLeft', 'Fcl_EYE_Close', 'blink', 'Blink', 'eyeBlink_L', 'EyeBlink'];

export async function loadActorKit(url) {
  const loader = new GLTFLoader(); loader.register((p) => new VRMLoaderPlugin(p)); const fbx = new FBXLoader();
  const soldier = await loader.loadAsync(url('assets/Soldier.glb'));
  const clip = (n) => soldier.animations.find((c) => c.name === n);
  const srcRest = SkeletonUtils.clone(soldier.scene); { const m = new THREE.AnimationMixer(srcRest); m.clipAction(clip('TPose')).play(); m.update(0); } srcRest.updateMatrixWorld(true);
  const srcMap = mapRig(srcRest); const srcFacing = restFacing(srcRest, srcMap);
  const cache = {};
  const loadModel = (file, type) => (cache[file] ||= type === 'fbx' ? fbx.loadAsync(url(file)).then((o) => ({ scene: o, animations: o.animations || [] })) : loader.loadAsync(url(file)));
  return { loader, soldier, clip, srcRest, srcMap, srcFacing, loadModel, url };
}

// ---------- rig detection: map any bone naming (Mixamo, VRM, Unreal/MakeHuman, Blender, CC) to canonical names ----------
function tokens(name) { return name.replace(/^mixamorig\d*[:_]?/i, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[:._\-|]+/g, ' ').toLowerCase().split(/\s+/).filter(Boolean); }
export function mapRig(root) {
  const bones = []; root.traverse((b) => { if (b.isBone) bones.push(b); });
  const depth = (b) => { let d = 0; while (b.parent) { d++; b = b.parent; } return d; };
  const cand = {};
  const put = (k, b) => { if (!cand[k] || depth(b) < depth(cand[k])) cand[k] = b; };
  for (const b of bones) {
    const t = tokens(b.name); const has = (...w) => w.some((x) => t.some((y) => y === x || y.startsWith(x)));
    if (has('twist', 'roll', 'ik', 'pole', 'target', 'nub', 'end', 'helper', 'corrective')) continue;
    const side = t.includes('left') || t.includes('l') ? 'Left' : t.includes('right') || t.includes('r') ? 'Right' : null;
    if (!side) {
      if (has('hips', 'pelvis', 'hip')) put('Hips', b);
      else if (has('neck')) put('Neck', b);
      else if (has('head') && !has('top')) put('Head', b);
      else if (has('spine', 'chest', 'abdomen', 'torso', 'upperchest')) (cand._spine ||= []).push(b);
      continue;
    }
    if (has('thumb', 'index', 'middle', 'ring', 'pinky', 'little', 'finger')) continue;
    if (has('shoulder', 'clavicle', 'collar')) put(side + 'Shoulder', b);
    else if (has('forearm', 'lowerarm', 'elbow') || (has('arm') && has('fore', 'lower'))) put(side + 'ForeArm', b);
    else if (has('upperarm') || has('arm')) put(side + 'Arm', b);
    else if (has('hand', 'wrist')) put(side + 'Hand', b);
    else if (has('upleg', 'thigh', 'upperleg') || (has('leg') && has('up', 'upper'))) put(side + 'UpLeg', b);
    else if (has('toe', 'ball')) put(side + 'ToeBase', b);
    else if (has('foot', 'ankle')) put(side + 'Foot', b);
    else if (has('leg', 'calf', 'shin', 'knee', 'lowerleg')) put(side + 'Leg', b);
  }
  const spine = (cand._spine || []).sort((a, b) => depth(a) - depth(b)); delete cand._spine;
  ['Spine', 'Spine1', 'Spine2'].forEach((k, i) => { if (spine[i]) cand[k] = spine[i]; });
  return cand;
}
export function rigProblems(map) {
  const miss = ['Hips', 'Head', 'LeftArm', 'RightArm', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg'].filter((k) => !map[k]); if (miss.length) return miss.map((k) => k + ' missing');
  const under = (c, p) => { for (let x = c && c.parent; x; x = x.parent) if (x === p) return true; return false; };
  const bad = [];
  for (const s of ['Left', 'Right']) { if (!under(map[s + 'Leg'], map[s + 'UpLeg'])) bad.push(s + ' leg chain'); if (map[s + 'Foot'] && !under(map[s + 'Foot'], map[s + 'Leg'])) bad.push(s + ' foot not attached to leg (IK rig)'); if (!under(map[s + 'UpLeg'], map.Hips)) bad.push(s + ' leg not under hips'); }
  if (!under(map.Head, map.Hips)) bad.push('head not under hips');
  return bad;
}

export function restFacing(root, map) { // direction the character faces at rest (from heel → toe, else eyes)
  root.updateMatrixWorld(true);
  const f = map.LeftFoot, t = map.LeftToeBase;
  if (f && t) { const d = V3().setFromMatrixPosition(t.matrixWorld).sub(V3().setFromMatrixPosition(f.matrixWorld)); d.y = 0; if (d.lengthSq() > 1e-8) return d.normalize(); }
  const l = map.LeftArm, r = map.RightArm; if (l && r) { const s = V3().setFromMatrixPosition(r.matrixWorld).sub(V3().setFromMatrixPosition(l.matrixWorld)); return V3(-s.z, 0, s.x).normalize().negate(); }
  return V3(0, 0, 1);
}
export function tPose(root, map) { // A-pose → T-pose (arms horizontal, legs straight), measured in world space
  const align = (b, want) => { if (!b) return; const c = b.children.find((x) => x.isBone); if (!c) return; root.updateMatrixWorld(true);
    const d = V3().setFromMatrixPosition(c.matrixWorld).sub(V3().setFromMatrixPosition(b.matrixWorld)).normalize(); const rq = new THREE.Quaternion().setFromUnitVectors(d, want);
    const pq = b.parent.getWorldQuaternion(new THREE.Quaternion()); b.quaternion.premultiply(pq.clone().invert().multiply(rq).multiply(pq)); };
  const fwd = restFacing(root, map); const side = V3().crossVectors(UP, fwd).normalize(); // character's left
  for (const [s, dir] of [['Left', side], ['Right', side.clone().negate()]]) { align(map[s + 'Arm'], dir); align(map[s + 'ForeArm'], dir); align(map[s + 'Hand'], dir); }
  for (const s of ['Left', 'Right']) { align(map[s + 'UpLeg'], V3(0, -1, 0)); align(map[s + 'Leg'], V3(0, -1, 0)); }
  root.updateMatrixWorld(true);
}
export function retargetGeneric(kit, clip, tRest, tMap, nameOf, snap) { // snap: rest world rotations of the target (VRM normalized bones), instead of a rest copy
  const tFacing = snap ? snap.facing : restFacing(tRest, tMap);
  const turn = new THREE.Quaternion().setFromUnitVectors(kit.srcFacing, tFacing);
  const tracks = [], q = new THREE.Quaternion(), A1 = new THREE.Quaternion(), B1 = new THREE.Quaternion();
  const srcByName = {}; for (const [k, b] of Object.entries(kit.srcMap)) srcByName[b.name] = k;
  for (const tr of clip.tracks) { const [node, prop] = tr.name.split('.'); if (prop !== 'quaternion') continue;
    const key = srcByName[node]; const sb = kit.srcMap[key], tb = snap ? snap.S[key] && key : tMap[key]; if (!sb || !tb) continue;
    const PsW = sb.parent.getWorldQuaternion(new THREE.Quaternion()), SsW = sb.getWorldQuaternion(new THREE.Quaternion()), PtW = snap ? snap.P[key].clone() : tb.parent.getWorldQuaternion(new THREE.Quaternion()), StW = snap ? snap.S[key].clone() : tb.getWorldQuaternion(new THREE.Quaternion());
    A1.copy(PtW).invert().multiply(turn).multiply(PsW); B1.copy(SsW).invert().multiply(turn.clone().invert()).multiply(StW);
    const vals = tr.values.slice(); for (let k = 0; k < vals.length; k += 4) { q.fromArray(vals, k); q.premultiply(A1).multiply(B1); q.toArray(vals, k); }
    tracks.push(new THREE.QuaternionKeyframeTrack(nameOf(key) + '.quaternion', tr.times, vals)); }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}
export function retargetVRM(kit, clip, vrm) {
  const tracks = [], q = new THREE.Quaternion(), restInv = new THREE.Quaternion(), parentRest = new THREE.Quaternion(); const v0 = vrm.meta && vrm.meta.metaVersion === '0';
  const srcByName = {}; for (const [k, b] of Object.entries(kit.srcMap || {})) srcByName[b.name] = k;
  for (const tr of clip.tracks) { const [node, prop] = tr.name.split('.'); if (prop !== 'quaternion') continue; const key = srcByName[node] || node.replace('mixamorig', ''); const vb = VRM_MAP[key]; if (!vb) continue;
    const vn = vrm.humanoid.getNormalizedBoneNode(vb), mn = kit.srcMap?.[key] || kit.srcRest.getObjectByName(node); if (!vn || !mn) continue;
    mn.getWorldQuaternion(restInv).invert(); mn.parent.getWorldQuaternion(parentRest); const vals = tr.values.slice();
    for (let k = 0; k < vals.length; k += 4) { q.fromArray(vals, k).premultiply(parentRest).multiply(restInv); q.toArray(vals, k); }
    if (!v0) for (let k = 0; k < vals.length; k++) if (k % 2 === 0) vals[k] *= -1;
    tracks.push(new THREE.QuaternionKeyframeTrack(vn.name + '.quaternion', tr.times, vals)); }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

// ---------- actor creation ----------
// cast: { file, type: 'vrm'|'glb'|'fbx' }   ch: story character (colours, age, gender)
export async function createActor(kit, scene, ch, cast, opts = {}) {
  const child = ch.age === 'child';
  const height = (child ? 1.25 : ch.gender === 'female' ? 1.62 : 1.76) * Math.max(0.6, Math.min(1.4, (Number(cast.size) || 1) * (Number(ch.size) || 1))); /* height adjust (Characters tab / Plan board) */
  const a = { id: ch.id, name: ch.name, ch, bones: {}, face: [], problems: [] };
  if (cast.type === 'vrm') {
    const g = await kit.loader.loadAsync(kit.url(cast.file)); const vrm = g.userData.vrm; if (!vrm) throw new Error('Not a valid VRM: ' + cast.file);
    VRMUtils.rotateVRM0(vrm); a.vrm = vrm; a.o = vrm.scene; scene.add(a.o);
    a.o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; tintVRM(m, ch, opts.old !== false); if (opts.simpleMat) simplify(m, opts.simpleMat); } });
    for (const [k, v] of Object.entries(VRM_MAP)) { const n = vrm.humanoid.getNormalizedBoneNode(v); if (n) a.bones[k] = n; }
    a.hipRest = a.bones.Hips.position.clone(); vrm.update(0); a.o.updateMatrixWorld(true);
    { const S = {}, P = {}; for (const [k, n] of Object.entries(a.bones)) { S[k] = n.getWorldQuaternion(new THREE.Quaternion()); P[k] = n.parent.getWorldQuaternion(new THREE.Quaternion()); } a._vsnap = { S, P, facing: restFacing(a.o, a.bones) }; } /* v1.47 library moves: rest of the normalized bones */
    const hy = vrm.humanoid.getRawBoneNode('head').getWorldPosition(V3()).y; a.o.scale.setScalar(height / (hy + 0.11)); a._oq0 = a.o.getWorldQuaternion(new THREE.Quaternion()); if (ch.age === 'old' && ch.gender !== 'female' && opts.old !== false) { try { oldFace(a, ch, opts.simpleMat); } catch (e) { console.warn('old face', e.message); } } a.oldBody = ch.age === 'old' && opts.old !== false;
    a.mix = new THREE.AnimationMixer(a.o);
    a.actions = Object.fromEntries(['Walk', 'Run', 'Idle'].map((n) => [n.toLowerCase(), a.mix.clipAction(retargetVRM(kit, kit.clip(n), vrm))]));
  } else {
    const g = await kit.loadModel(cast.file, cast.type);
    a.o = SkeletonUtils.clone(g.scene);
    const map = mapRig(a.o); a.problems = rigProblems(map); if (!a.problems.length) scene.add(a.o); if (a.problems.length) throw new Error(`Not a standard humanoid rig: ${a.problems.join(', ')}. Use a Mixamo / VRoid / MakeHuman style rig.`);
    a.bones = map;
    a.o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      m.material = Array.isArray(m.material) ? m.material.map((x) => cutAlpha(x.clone())) : cutAlpha(m.material.clone()); tintGLB(m, ch); if (opts.toon) toonify(m, opts.toon);
      const d = m.morphTargetDictionary; if (d) { const mk = MOUTH_KEYS.find((k) => k in d), sk = SMILE_KEYS.find((k) => k in d), bk = BLINK_KEYS.find((k) => k in d); if (mk || sk || bk) a.face.push({ m, mouth: d[mk], smile: d[sk], blink: d[bk], blink2: d.eyeBlinkRight ?? d.eyeBlink_R, smile2: d.mouthSmile_R ?? d.mouthSmileRight, vis: visemeKeys(d) }); } } });
    a.o.traverse((b) => { if (b.isBone && !a.jaw && /jaw/i.test(b.name)) a.jaw = b; }); if (a.jaw) a.jawRest = a.jaw.quaternion.clone();
    const rest = SkeletonUtils.clone(g.scene); const rmap = mapRig(rest); tPose(rest, rmap); a._rest = rest; a._rmap = rmap; /* kept: moves from the library are retargeted later */
    a.hipRest = map.Hips.position.clone(); a.mix = new THREE.AnimationMixer(a.o);
    a.actions = Object.fromEntries(['Walk', 'Run', 'Idle'].map((n) => [n.toLowerCase(), a.mix.clipAction(retargetGeneric(kit, kit.clip(n), rest, rmap, (k) => map[k].name))]));
    a.o.updateMatrixWorld(true);
    // size from bones only (meshes can have their own scale): head height above the lowest foot/toe bone
    const yOf = (b) => (b ? b.getWorldPosition(V3()).y : Infinity); const toe = Math.min(yOf(map.LeftToeBase), yOf(map.RightToeBase)), foot = Math.min(yOf(map.LeftFoot), yOf(map.RightFoot));
    const low = isFinite(toe) ? toe - 0.02 * (map.Head.getWorldPosition(V3()).y - toe) : foot - 0.05 * (map.Head.getWorldPosition(V3()).y - foot);
    const sc = height / Math.max(1e-4, (map.Head.getWorldPosition(V3()).y - low) * 1.07); a.o.scale.multiplyScalar(sc); a.o.updateMatrixWorld(true);
    a.yLift = -(low * sc);
  }
  /* v1.78 the straight head of the resting model: how far the head is turned is measured from here */ if (a.bones.Head) { a.o.updateMatrixWorld(true); a._headRel = a.o.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(a.bones.Head.getWorldQuaternion(new THREE.Quaternion())); } 
  a._legRest = {}; for (const b of ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot', 'Spine', 'Spine1', 'Hips']) if (a.bones[b]) a._legRest[b] = a.bones[b].quaternion.clone(); // rest pose (legs straight)
  for (const act of Object.values(a.actions)) { act.play(); act.weight = 0; }
  a.yawOffset = 0; a.actions.idle.weight = 1; a.actions.idle.time = 0; a.mix.update(0); if (a.vrm) a.vrm.update(0); a.o.rotation.set(0, 0, 0); a.o.position.set(0, a.yLift || 0, 0); a.o.updateMatrixWorld(true);
  const f = faceDir(a); a.yawOffset = -Math.atan2(f.x, f.z); a.actions.idle.weight = 0;
  a.o.updateMatrixWorld(true); a.hipY = a.bones.Hips.getWorldPosition(V3()).y; a.height = height;
  a.hasLipSync = !!(a.vrm?.expressionManager || a.face.some((x) => x.mouth !== undefined) || a.jaw);
  a.mv = {}; a.mvOn = []; a.stride = {}; a.file = cast.file;
  return a;
}
// ARKit / Oculus visemes (Ready Player Me, Ara, CC…): mouth shapes per sound instead of one "open" shape
function visemeKeys(d) { const f = (...n) => n.map((k) => d[k]).find((x) => x !== undefined);
  const v = { aa: f('viseme_aa', 'viseme_AA', 'v_aa'), E: f('viseme_E', 'viseme_e', 'v_e'), I: f('viseme_I', 'viseme_ih', 'v_ih'), O: f('viseme_O', 'viseme_oh', 'v_oh'), U: f('viseme_U', 'viseme_ou', 'v_ou'), PP: f('viseme_PP', 'v_pp'), SS: f('viseme_SS', 'v_ss'), jaw: f('jawOpen', 'JawOpen'), fun: f('mouthFunnel'), pk: f('mouthPucker') };
  return v.aa !== undefined || v.O !== undefined ? v : null; }
// root motion of a library move: hips offset (normalised by hip height, facing frame) at time t
function hpAt(hp, time) { const T = hp.t, V = hp.v; if (!T || !V || !T.length) return null; let i = 0; if (time <= T[0]) i = 0; else if (time >= T[T.length - 1]) i = T.length - 1; else { let lo = 0, hi = T.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= time) lo = m; else hi = m; } const u = (time - T[lo]) / Math.max(1e-6, T[hi] - T[lo]); return [0, 1, 2].map((k) => V[lo * 3 + k] + (V[hi * 3 + k] - V[lo * 3 + k]) * u); }
  return [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]]; }
function faceDir(a) {
  const up = (n) => n && n.updateWorldMatrix(true, false);
  if (a.vrm) { const h = a.vrm.humanoid, le = h.getRawBoneNode('leftEye'), re = h.getRawBoneNode('rightEye'), hd = h.getRawBoneNode('head'); up(le); up(re); up(hd); const hp = V3().setFromMatrixPosition(hd.matrixWorld);
    if (le && re) { const m = V3().setFromMatrixPosition(le.matrixWorld).add(V3().setFromMatrixPosition(re.matrixWorld)).multiplyScalar(0.5).sub(hp); m.y = 0; if (m.lengthSq() > 1e-8) return m.normalize(); } }
  if (!a.eyes) { a.eyes = []; a.o.traverse((b) => { if (b.isBone && /eye/i.test(b.name) && !/brow|lid|lash/i.test(b.name) && a.eyes.length < 2) a.eyes.push(b); }); }
  const hd = a.bones.Head; up(hd); const hp = V3().setFromMatrixPosition(hd.matrixWorld);
  if (a.eyes.length === 2) { a.eyes.forEach(up); const m = V3().setFromMatrixPosition(a.eyes[0].matrixWorld).add(V3().setFromMatrixPosition(a.eyes[1].matrixWorld)).multiplyScalar(0.5).sub(hp); m.y = 0; if (m.lengthSq() > 1e-8) return m.normalize(); }
  const lf = a.bones.LeftFoot, lt = a.bones.LeftToeBase; if (lf && lt) { up(lt); const m = V3().setFromMatrixPosition(lt.matrixWorld).sub(V3().setFromMatrixPosition(lf.matrixWorld)); m.y = 0; if (m.lengthSq() > 1e-8) return m.normalize(); }
  return V3(0, 0, 1);
}

// ---------- colours / materials ----------
const col = (h) => new THREE.Color(h);
function simplify(m, grad) { // MToon → MeshToonMaterial (much cheaper on software WebGL)
  const conv = (mat) => { if (!mat || !mat.isShaderMaterial) return mat; const map = mat.map || mat.uniforms?.map?.value || null; const c = (mat.color || mat.uniforms?.litFactor?.value || new THREE.Color(1, 1, 1)).clone();
    const n = new THREE.MeshToonMaterial({ map, color: c, gradientMap: grad, alphaTest: Math.max(0.5, mat.alphaTest || mat.uniforms?.alphaTest?.value || 0), transparent: false, side: mat.side }); n.name = mat.name;
    // the outline pass ignores cut-out alpha (it would paint hidden cloth parts), so only outline fully opaque parts
    n.userData.outlineParameters = { visible: !(mat.transparent || (mat.alphaTest || 0) > 0 || /CLOTH|HAIR|Tops|Bottoms|Shoes/i.test(mat.name || '')) }; return n; };
  m.material = Array.isArray(m.material) ? m.material.map(conv) : conv(m.material); }
// hair / eyebrows / eyelashes whose see-through part is the colour texture's own alpha: FBX files often link that same picture as the
// "alpha map", which three.js reads from the GREEN channel (so dark hair vanishes) — use the picture's alpha as a cut-out instead
function cutAlpha(mat) { const a = mat?.alphaMap, c = mat?.map; if (!a || !c) return mat;
  if (a === c || a.image === c.image || (a.name && a.name === c.name) || (a.source && a.source === c.source)) { mat.alphaMap = null; mat.alphaTest = Math.max(0.4, mat.alphaTest || 0); mat.transparent = false; mat.depthWrite = true; mat.side = THREE.DoubleSide; mat.needsUpdate = true; }
  return mat; }
function toonify(m, grad) {
  const conv = (mat) => { if (!mat || mat.isMeshToonMaterial || mat.isShaderMaterial) return mat; const n = new THREE.MeshToonMaterial({ map: mat.map || null, color: mat.color ? mat.color.clone() : new THREE.Color(1, 1, 1), gradientMap: grad, transparent: mat.transparent, opacity: mat.opacity, alphaTest: mat.alphaTest, side: mat.side }); n.name = mat.name; return n; };
  m.material = Array.isArray(m.material) ? m.material.map(conv) : conv(m.material); }
function recolorTex(map) { // grey + lift the cloth texture so the story colour can show on dark clothes
  const img = map && map.image; if (!img || !img.width) return map;
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data; let mx = 1;
  for (let i = 0; i < p.length; i += 4) { const l = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]; if (p[i + 3] > 10 && l > mx) mx = l; }
  for (let i = 0; i < p.length; i += 4) { const l = (0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]) / mx; const v = 255 * (0.45 + 0.55 * l); p[i] = p[i + 1] = p[i + 2] = v; }
  x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.flipY = map.flipY; t.colorSpace = map.colorSpace; t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.channel = map.channel; return t;
}
function tintVRM(m, ch, oldOn) {
  const ms = Array.isArray(m.material) ? m.material : [m.material];
  for (const mat of ms) { const n = mat.name || '';
    const isTop = /Tops|huku/i.test(n), isBottom = /Bottoms/i.test(n), isHair = /HAIR|brow/i.test(n), old = oldOn && ch.age === 'old';
    const c = isTop ? ch.top_color : isBottom ? ch.bottom_color : isHair ? (old ? '#eeece6' : ch.age === 'old' ? '#c8c8c8' : /brow/i.test(n) ? null : ch.hair_color) : null;
    if (!c || !mat.color) continue;
    if (isTop || isBottom || (isHair && old)) { const map = mat.map || mat.uniforms?.map?.value; const nt = recolorTex(map); if (nt !== map) { mat.map = nt; if (mat.uniforms?.map) mat.uniforms.map.value = nt; if (mat.shadeMultiplyTexture !== undefined) mat.shadeMultiplyTexture = nt; } }
    const k = col(c); if (isHair) k.lerp(col('#ffffff'), 0.25);
    mat.color.copy(k); if (mat.shadeColorFactor) mat.shadeColorFactor.copy(k).multiplyScalar(0.55); mat.needsUpdate = true; }
}
// v1.77 an old man looks old: white beard, moustache and eyebrows on the VRM face (built from the size of that face)
function oldFace(a, ch, simpleMat) {
  const head = a.vrm.humanoid.getRawBoneNode('head'); if (!head) return; a.o.updateMatrixWorld(true); const B = new THREE.Box3(); const v = V3(), pts = []; let any = false;
  a.o.traverse((m) => { if (!m.isMesh || !m.geometry?.attributes?.position) return; const ms = Array.isArray(m.material) ? m.material : [m.material]; if (!ms.some((x) => /Face.*SKIN|Face_00|FaceMouth|_Face/i.test(x.name || ''))) return; const p = m.geometry.attributes.position, ix = m.geometry.index; const n = ix ? ix.count : p.count; for (let i = 0; i < n; i++) { m.getVertexPosition(ix ? ix.getX(i) : i, v); m.localToWorld(v); B.expandByPoint(v); any = true; if (i % 3 === 0) pts.push(v.clone()); } });
  if (!any || B.isEmpty()) return; const s = B.getSize(V3()), c = B.getCenter(V3()); const f = a._vsnap.facing.clone().applyQuaternion(a.o.getWorldQuaternion(new THREE.Quaternion()).multiply(a._oq0.clone().invert())); const turned = Math.abs(f.x) > Math.abs(f.z); const w = turned ? s.z : s.x, dep = turned ? s.x : s.z; const h = Math.min(s.y, w * 1.25); const chin = B.min.y;
  const white = new THREE.Color('#ece9e2'); const mat = simpleMat ? new THREE.MeshToonMaterial({ color: white, gradientMap: simpleMat }) : new THREE.MeshStandardMaterial({ color: white, roughness: 0.9 }); mat.name = 'beard'; const g = new THREE.Group(); a.o.parent.add(g); g.position.set(c.x, chin, c.z); g.rotation.y = Math.atan2(f.x, f.z); g.updateMatrixWorld(true);
  const add = (geo, x, y, z, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.z = rz; m.castShadow = true; m.frustumCulled = false; g.add(m); return m; };
  { const nu = 20, nv = 10, P = [], I = []; const Zf = dep / 2; /* beard: a shell under the mouth from ear to ear, down to a soft point */
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = (i / nu) * 2 - 1, q = j / nv; const side = Math.abs(u); const topY = h * (0.17 + 0.12 * Math.pow(side, 2.2)); const botY = -h * 0.42 * (1 - Math.pow(side, 1.7)) + h * 0.12 * side; const y = topY + (botY - topY) * q; const bulge = Math.sin(Math.PI * Math.min(1, q * 1.15 + 0.1)); const ang = u * 1.36; const rx = w * (0.385 + 0.05 * Math.sin(Math.PI * q) - 0.075 * q * q) , rz = Zf * (1.0 - 0.1 * q) + h * 0.075 * bulge * (1 - side * 0.6); const wav = (1 + 0.03 * Math.sin(i * 2.1 + j * 0.6)) * (1 - 0.3 * Math.max(0, 1 - q / 0.4) * side); /* v1.79 the edge on the cheeks goes into the skin (its dark inside was visible) */
      P.push(Math.sin(ang) * rx * wav, y, Math.cos(ang) * rz * wav); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = j * (nu + 1) + i; I.push(p, p + nu + 1, p + 1, p + 1, p + nu + 1, p + nu + 2); } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I); geo.computeVertexNormals(); mat.side = THREE.DoubleSide; add(geo, 0, 0, 0); }
  { /* v1.79 moustache: it follows the real skin above the lips, so from the side it lies on the cheek and does not stick out */
    const im = g.matrixWorld.clone().invert(); for (const p of pts) p.applyMatrix4(im); const N = 8, half = w * 0.2, yAt = (k) => h * (0.275 - 0.05 * Math.pow(k, 1.6)); const Z = [];
    for (let i = 0; i <= N; i++) { const k = i / N; let best = -1e9; for (const p of pts) if (Math.abs(Math.abs(p.x) - k * half) < w * 0.045 && Math.abs(p.y - yAt(k)) < h * 0.05) best = Math.max(best, p.z); Z.push(best > -1e8 ? best : null); }
    for (let i = 0; i <= N; i++) { if (Z[i] == null) Z[i] = i ? Z[i - 1] - dep * 0.02 : dep * 0.45; if (i) Z[i] = Math.min(Z[i], Z[i - 1]); } const Zs = Z.map((z, i) => ((Z[i - 1] ?? z) + z * 2 + (Z[i + 1] ?? z)) / 4);
    for (const sd of [-1, 1]) { const P = [], I = [], R = 10; for (let i = 0; i <= N; i++) { const k = i / N, th = Math.sin(Math.PI * (0.16 + 0.84 * k)) ** 0.7, x = sd * k * half; const dz = (Zs[Math.min(N, i + 1)] - Zs[Math.max(0, i - 1)]) / ((Math.min(N, i + 1) - Math.max(0, i - 1)) * half / N); const L = Math.hypot(1, dz), nx = -dz * sd / L, nz = 1 / L; for (let j = 0; j < R; j++) { const q = (j / R) * Math.PI * 2, up = Math.sin(q) * h * 0.036 * th, out = (Math.cos(q) * 0.5 + 0.35) * dep * 0.04 * th; P.push(x + nx * out, yAt(k) + up, Zs[i] + nz * out); } }
      for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const p = i * R + j, r = i * R + (j + 1) % R; I.push(p, r, p + R, r, r + R, p + R); } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I); geo.computeVertexNormals(); add(geo, 0, 0, 0); } }
  g.updateMatrixWorld(true); head.attach(g); a.oldFace = g;
}
function tintGLB(m, ch) { // only for models with clearly named outfit meshes (e.g. Ready Player Me); custom models keep their look
  const mats = Array.isArray(m.material) ? m.material : [m.material]; const n = m.name;
  for (const mat of mats) { if (!mat.color) continue;
    if (/Outfit_Top/.test(n)) { mat.color.set(ch.top_color); mat.map = null; }
    if (/Outfit_Bottom/.test(n)) { mat.color.set(ch.bottom_color); mat.map = null; }
    if (/Wolf3D_(Headwear|Hair)/.test(n)) mat.color.set(ch.age === 'old' ? '#9a9a9a' : ch.hair_color).lerp(new THREE.Color('#ffffff'), 0.25); }
  if (/Wolf3D_Beard/.test(n) && ch.age === 'young') m.visible = false;
}

// ---------- posing ----------
const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _m4 = new THREE.Matrix4();
/* v1.54.24 3D hands to the face: two-bone IK to the same face spots the flat characters use. Offsets are [out to the hand's side, up, forward] in upper-arm lengths from the head bone, for the wrist. */
const FACE3 = { chin: [0.05, -0.5, 0.55], mouth: [0.08, -0.35, 0.62], over_mouth: [0.4, -0.2, 0.46], brow: [0.45, 0.2, 0.45], head: [0.45, 0.5, 0.0], ears: [0.6, -0.1, -0.02], cheeks: [0.32, -0.35, 0.45], cover_face: [0.15, -0.3, 0.62],
  namaste: [0.03, -1.3, 0.75], heart: [0.08, -1.05, 0.8], clasp: [0.05, -1.6, 0.7], cross: [-0.4, -1.55, 0.45], belly: [0.25, -2.3, 0.55], beg: [0.25, -1.7, 1.1], palms_out: [0.45, -0.8, 0.9] }; /* chest and belly spots, same idea */
const swingW = (b, from, to, w) => { if (from.lengthSq() < 1e-9 || to.lengthSq() < 1e-9) return; const rq = new THREE.Quaternion().setFromUnitVectors(from.clone().normalize(), to.clone().normalize()); const bw = b.getWorldQuaternion(new THREE.Quaternion()), pw = b.parent.getWorldQuaternion(new THREE.Quaternion());
  const tq = new THREE.Quaternion().slerpQuaternions(bw, rq.multiply(bw.clone()), w); b.quaternion.copy(pw.invert().multiply(tq)); b.updateWorldMatrix(false, true); };
/* v1.54.25 palm direction: [fingers, palm] as [out, up, forward]; fingers null = keep the wrist straight, only turn the palm */
export const sipUp = (ph) => sm(0.15, 0.4, ph) * (1 - sm(0.72, 0.95, ph)); /* the cup rises, a sip, down again */
const AT_FACE = new Set(['cheeks', 'cover_face', 'mouth', 'over_mouth', 'chin', 'brow', 'head', 'ears', 'cup']);
const HOLDS3 = { phone: [[0.58, -0.34, 0.3], [0.58, -0.34, 0.3]], drink: [[0.2, -0.36, 0.66], [0.35, -1.7, 0.95]], sip: [[0.2, -0.36, 0.66], [0.35, -1.7, 0.95]] }; /* [at the face, lowered] */
const HANDDIR = { cup: [[-0.75, 0.1, 0.55], [-0.55, 0, -0.75]], cover_face: [[0, 1, 0.1], [0, 0, -1]], ears: [[0, 1, 0], [-1, 0, 0]], cheeks: [[0, 1, 0], [-0.6, 0, -0.8]], chin: [[0, 1, 0], [0, 0, -1]], mouth: [[0, 1, 0], [-1, 0, 0]], over_mouth: [[-0.92, 0.38, 0.1], [0, 0, -1]], brow: [[-0.7, 0, 0.3], [0, -1, 0]], head: [[-1, 0, 0], [0, -1, 0]],
  namaste: [[0, 1, 0.15], [-1, 0, 0]], heart: [[-0.5, 0.5, 0], [0, 0, -1]], clasp: [[0, 0.5, 0.8], [-1, 0, 0]], cross: [[-1, 0, 0], [0, 0, -1]], belly: [[-1, 0, 0], [0, 0, -1]], beg: [[0, 0, 1], [0, 1, 0]], palms_out: [[0, 1, 0], [0, 0, 1]],
  raise: [null, [0, 0, 1]], hips: [[-0.7, -0.3, 0.6], [-1, 0, 0]], shrug: [null, [0, 1, 0]], knee: [[0.25, -0.35, 1], [0, -1, 0]], lap: [[-0.18, -0.12, 1], [0, -1, 0]], grip: [[-0.2, 0, 1], [-1, 0, 0]], feet: [[0, -0.4, 1], [0, -1, 0]], bless: [[0, -0.2, 1], [0, -1, 0]] };
function handKids(a, side) { a._hk ??= {}; if (a._hk[side] !== undefined) return a._hk[side]; const h = a.bones[side + 'Hand']; let r = null;
  if (h) { const th = [], fi = []; for (const c of h.children) { const n = (c.name || '').toLowerCase(); if (/thumb/.test(n)) th.push(c); else if (/index|middle|ring|pinky|little|finger/.test(n)) fi.push(c); } if (th.length && fi.length) r = { th: th[0], fi }; }
  return (a._hk[side] = r); }
function orientHand(a, side, spec, out, F, dq, w) { const k = handKids(a, side), h = a.bones[side + 'Hand']; if (!k || !h || !spec || !(w > 0)) return;
  const vec = (c) => out.clone().multiplyScalar(c[0]).add(V3(0, c[1], 0)).addScaledVector(F, c[2]).applyQuaternion(dq).normalize();
  const hp = () => h.getWorldPosition(V3()); const fd = () => { const s = V3(); for (const b of k.fi) s.add(b.getWorldPosition(V3())); return s.divideScalar(k.fi.length).sub(hp()).normalize(); };
  h.updateWorldMatrix(true, true); if (spec[0]) swingW(h, fd(), vec(spec[0]), w);
  const f = fd(), t = k.th.getWorldPosition(V3()).sub(hp()), n = side === 'Right' ? t.clone().cross(f) : f.clone().cross(t), pw = vec(spec[1]);
  n.addScaledVector(f, -n.dot(f)); pw.addScaledVector(f, -pw.dot(f)); if (n.lengthSq() < 1e-9 || pw.lengthSq() < 1e-9) return; swingW(h, n, pw, w); }
/* v1.54.26 finger shapes in 3D, the same names as the flat hands: how far each finger curls [thumb, index, middle, ring, little] */
const CURL = { fist: [0.9, 1.3, 1.3, 1.3, 1.3], point: [0.75, 0, 1.1, 1.1, 1.1], thumb: [0, 1.15, 1.15, 1.15, 1.15], two: [0.85, 0, 0, 1, 1], three: [0.85, 0, 0, 0, 1], ok: [1.0, 0.78, 0.05, 0.1, 0.15], grip: [0.45, 0.95, 1.0, 1.0, 1.0], palm: [0, 0, 0, 0, 0], stop: [0, 0, 0, 0, 0] };
const SHAPE_DIR = { thumb: [[-0.3, 0, 1], [-1, 0, 0]], two: [[0, 1, 0.1], [0, 0, 1]], three: [[0, 1, 0.1], [0, 0, 1]], ok: [[0, 1, 0.1], [0, 0, 1]], stop: [[0, 1, 0.1], [0, 0, 1]] }; /* these always point up, as in 2D */
const FINGERS = ['thumb', 'index', 'middle', 'ring', 'little'];
function fingerChains(a, side) { a._fc ??= {}; if (a._fc[side] !== undefined) return a._fc[side]; const h = a.bones[side + 'Hand']; let r = null;
  if (h) { r = {}; for (const c of h.children) { const n = (c.name || '').toLowerCase(); const f = /thumb/.test(n) ? 'thumb' : /index/.test(n) ? 'index' : /middle/.test(n) ? 'middle' : /ring/.test(n) ? 'ring' : /little|pinky/.test(n) ? 'little' : null; if (!f || r[f]) continue;
      const ch = [c]; let b = c; while (ch.length < 3) { const nx = b.children.find((x) => x.isBone || /thumb|index|middle|ring|little|pinky/i.test(x.name || '')); if (!nx) break; ch.push(nx); b = nx; } r[f] = ch; }
    if (!r.index || !r.thumb) r = null; }
  if (r) for (const ch of Object.values(r)) for (const b of ch) { b._baseQ = b.quaternion.clone(); (a._fcAll ??= []).push(b); } /* finger rest, for the per-frame reset */
  return (a._fc[side] = r); }
const rotWB = (b, axis, ang) => { if (!ang) return; b.parent.updateWorldMatrix(true, false); _pq.setFromRotationMatrix(_m4.extractRotation(b.parent.matrixWorld)); _q.setFromAxisAngle(axis, ang); const inv = _pq.clone().invert(); b.quaternion.premultiply(inv.multiply(_q).multiply(_pq)); b.updateWorldMatrix(false, true); };
function handShape3(a, side, shape, F, w) { const cu = CURL[shape]; const fc = fingerChains(a, side), k = handKids(a, side); if (!cu || !fc || !k || !(w > 0)) return;
  if (SHAPE_DIR[shape]) { const sb = a.bones[side + 'Arm'], nk = a.bones.Neck || a.bones.Spine2; if (sb && nk) { const out = sb.getWorldPosition(V3()).sub(nk.getWorldPosition(V3())); out.y = 0; if (out.lengthSq() > 1e-9) orientHand(a, side, SHAPE_DIR[shape], out.normalize(), F, new THREE.Quaternion(), w); } }
  const h = a.bones[side + 'Hand']; h.updateWorldMatrix(true, true); const hp = h.getWorldPosition(V3()); const fdir = V3(); for (const b of k.fi) fdir.add(b.getWorldPosition(V3())); fdir.divideScalar(k.fi.length).sub(hp).normalize();
  const t = k.th.getWorldPosition(V3()).sub(hp), n = (side === 'Right' ? t.clone().cross(fdir) : fdir.clone().cross(t)).normalize(); /* palm normal */
  FINGERS.forEach((f, i) => { const ch = fc[f]; if (!ch || !cu[i]) return; const amt = cu[i] * w, J = f === 'thumb' ? [0.5, 0.7, 0.6] : [1.45, 1.6, 1.0];
    ch.forEach((b, j) => { const nx = ch[j + 1] || b.children[0]; const bp = b.getWorldPosition(V3()); const d = nx ? nx.getWorldPosition(V3()).sub(bp) : bp.clone().sub(ch[j - 1]?.getWorldPosition(V3()) || hp);
      const tgt = f === 'thumb' ? n.clone().add(fdir.clone().multiplyScalar(0.6)).normalize() : n; const ax = d.clone().cross(tgt); if (ax.lengthSq() < 1e-9) return; rotWB(b, ax.normalize(), J[j] * amt); }); }); }
function reachFace(a, side, o, w, hq0, F) { const sb = a.bones[side + 'Arm'], eb = a.bones[side + 'ForeArm'], hb = a.bones[side + 'Hand'], hd = a.bones.Head, nk = a.bones.Neck || a.bones.Spine2; if (!sb || !eb || !hb || !hd || !nk || !(w > 0)) return;
  a.o.updateMatrixWorld(true); const S = sb.getWorldPosition(V3()), E = eb.getWorldPosition(V3()), H = hb.getWorldPosition(V3()), L1 = E.distanceTo(S), L2 = H.distanceTo(E);
  const out = S.clone().sub(nk.getWorldPosition(V3())); out.y = 0; if (out.lengthSq() < 1e-9) return; out.normalize();
  /* v1.78 hands on the face follow a turned head (they stayed in front of the body before) */ if (a._headRel && AT_FACE.has(o.hand)) hq0 = a.o.getWorldQuaternion(new THREE.Quaternion()).multiply(a._headRel);
  const dq = hd.getWorldQuaternion(new THREE.Quaternion()).multiply(hq0.clone().invert());
  const rz = o.raise; /* raised arm: aim along the same angle as the flat arm, from the shoulder */
  const kb = o.knee && a.bones[side + 'Leg']; /* v1.54.26 floor sit: the hand rests on the same-side knee */
  const T = o.at?.isVector3 ? o.at.clone() : /* v1.54.36 arrays have a built-in .at() — only a real point counts */ kb ? kb.getWorldPosition(V3()).addScaledVector(F, -0.18 * L1).add(V3(0, 0.14 * L1, 0)) : rz ? S.clone().addScaledVector(rz.front ? F : out, Math.sin(rz.th) * (L1 + L2) * rz.e).addScaledVector(rz.front ? out : F, (rz.front ? 0.25 : 0.12) * L1).add(V3(0, -Math.cos(rz.th) * (L1 + L2) * rz.e, 0))
    : hd.getWorldPosition(V3()).add(out.clone().multiplyScalar(o[0] * L1).add(V3(0, o[1] * L1, 0)).addScaledVector(F, o[2] * L1).applyQuaternion(dq));
  const st_ = T.clone().sub(S), d0 = st_.length(); if (d0 < 1e-6) return; const dir = st_.divideScalar(d0), d = Math.min((L1 + L2) * 0.995, Math.max(Math.abs(L1 - L2) + 1e-3, d0));
  const ax = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - ax * ax));
  const pole = o.at?.isVector3 && o.hand === 'lap' ? out.clone().multiplyScalar(0.38).add(V3(0, -0.4, 0)).addScaledVector(F, -1) : o.at?.isVector3 ? out.clone().multiplyScalar(o.hand === 'shake' ? 0.35 : 1).add(V3(0, o.hand === 'bless' ? -0.6 : o.hand === 'shake' ? -1.4 : 0.2, 0)) : kb ? out.clone().addScaledVector(F, -0.35) : rz ? (rz.front ? out.clone().multiplyScalar(0.6).add(V3(0, -1, 0)) : out.clone().addScaledVector(F, -0.4)) : out.clone().multiplyScalar(0.6 + Math.max(0, o[1])).add(V3(0, -(1 - 0.7 * Math.max(0, o[1])), 0)); pole.addScaledVector(dir, -pole.dot(dir)); if (pole.lengthSq() < 1e-9) return; pole.normalize();
  const E2 = S.clone().addScaledVector(dir, ax).addScaledVector(pole, h); swingW(sb, E.clone().sub(S), E2.clone().sub(S), w);
  const E3 = eb.getWorldPosition(V3()), H3 = hb.getWorldPosition(V3()); swingW(eb, H3.sub(E3), T.clone().sub(E3), w);
  if (o.hand) orientHand(a, side, HANDDIR[o.hand], out, F, rz || kb || o.at?.isVector3 ? new THREE.Quaternion() : dq, w); }
function rotW(a, bone, axis, ang) { const b = a.bones[bone]; if (!b || !ang) return; b.parent.updateWorldMatrix(true, false); _pq.setFromRotationMatrix(_m4.extractRotation(b.parent.matrixWorld)); _q.setFromAxisAngle(axis, ang); const inv = _pq.clone().invert(); b.quaternion.premultiply(inv.multiply(_q).multiply(_pq)); }
export const dirs = (yaw) => ({ F: V3(Math.sin(yaw), 0, Math.cos(yaw)), R: V3(Math.sin(yaw), 0, Math.cos(yaw)).cross(UP).normalize() });
const VOW = ['aa', 'ih', 'ou', 'ee', 'oh'];
// the eyes and brows of each mood on their own (VRoid people have them), so a mood never moves the lips
function moodMorphs(a) { const N = { happy: 'Joy', sad: 'Sorrow', angry: 'Angry', surprised: 'Surprised', relaxed: 'Fun' }, out = []; a.vrm.scene.traverse((m) => { const d = m.morphTargetDictionary; if (!d) return; for (const k in d) for (const [e, n] of Object.entries(N)) if (k.endsWith('Fcl_BRW_' + n) || k.endsWith('Fcl_EYE_' + n)) out.push({ inf: m.morphTargetInfluences, i: d[k], e }); }); return out; }
const VRM_FACE = { happy: { happy: 0.8 }, laugh: { happy: 1 }, shy: { happy: 0.55 }, love: { happy: 0.7 }, embarrassed: { happy: 0.5, sad: 0.15 }, proud: { happy: 0.3, relaxed: 0.5 }, smirk: { happy: 0.25, relaxed: 0.45 }, excited: { happy: 0.7, surprised: 0.35 },
  sad: { sad: 0.8 }, cry: { sad: 1 }, worried: { sad: 0.45 }, nervous: { sad: 0.4, surprised: 0.15 }, scared: { surprised: 0.6, sad: 0.3 }, angry: { angry: 0.8 }, furious: { angry: 1 }, determined: { angry: 0.45 }, disgust: { angry: 0.4, sad: 0.25 },
  surprised: { surprised: 0.8 }, shocked: { surprised: 1 }, confused: { sad: 0.25, surprised: 0.25 }, tired: { relaxed: 0.6 }, sleepy: { relaxed: 0.8 }, bored: { relaxed: 0.6, sad: 0.15 } };

const side0 = (st) => (st.rideType === 'cycle' && !st.pillion && st.moving ? 'pedal' : '');
/* v1.76 moving poses in 3D (bhangra, thumka, disco, garba, clap, laugh ...): the arms are moved here, the body in anim3Body */
function anim3Pose(p, t) { if (!p.anim) return p; const n = p.anim, F = p.armF, B = p.armB; const ar = (x, dA, e) => (x ? { ...x, ang: (x.ang ?? 0) + dA, ext: e ?? x.ext } : x);
  if (n === 'bhangra') { const b = Math.sin(t * 7.5); return { ...p, armF: ar(F, 14 * b), armB: ar(B, 14 * b) }; }
  if (n === 'thumka') { const b = Math.sin(t * 4.2); return { ...p, armF: ar(F, 8 * b), armB: ar(B, 6 * b) }; }
  if (n === 'disco') { const on = sm(-0.25, 0.25, Math.sin(t * 4)); return { ...p, armF: { ang: 45 + 100 * on, ext: 0.95 } }; }
  if (n === 'garba') { const c = Math.abs(Math.sin(t * 6)), q = Math.sin(t * 3) * 18; return { ...p, armF: ar(F, q - 12 * c), armB: ar(B, q - 12 * c) }; }
  if (n === 'bye') return { ...p, armF: ar(F, Math.sin(t * 9) * 12) };
  return p; }
function anim3Body(a, n, t, w, F, R, UP) { const H = a.hipY || 0.9; const knee = (sd, q) => { if (q <= 0) return; rotW(a, sd + 'UpLeg', R, 0.95 * q); rotW(a, sd + 'Leg', R, -1.35 * q); }; const hip = (q) => { rotW(a, 'Hips', F, q); rotW(a, 'Spine', F, -1.5 * q); for (const sd of ['Left', 'Right']) rotW(a, sd + 'UpLeg', F, -q); };
  const dip = (q) => { a.o.position.y -= q * H * 0.12; for (const sd of ['Left', 'Right']) { rotW(a, sd + 'UpLeg', R, 0.7 * q); rotW(a, sd + 'Leg', R, -1.25 * q); rotW(a, sd + 'Foot', R, 0.55 * q); } };
  if (n === 'bhangra') { const b = Math.sin(t * 7.5) * w, alt = Math.floor((t * 7.5) / (2 * Math.PI)) % 2 ? 'Left' : 'Right'; a.o.position.y += Math.max(0, b) * 0.05 * H; dip(0.35 * Math.max(0, -b)); knee(alt, Math.max(0, b)); rotW(a, 'Spine', F, Math.sin(t * 3.75) * 0.12 * w); rotW(a, 'RightShoulder', F, -0.18 * Math.max(0, b)); rotW(a, 'LeftShoulder', F, 0.18 * Math.max(0, b)); }
  else if (n === 'thumka') { const s_ = Math.sin(t * 4.2), q = Math.sign(s_) * Math.pow(Math.abs(s_), 4) * w; dip(0.3 * w); hip(0.3 * q); rotW(a, 'Hips', UP, 0.12 * q); rotW(a, 'Head', F, 0.12 * q); }
  else if (n === 'disco') { const on = sm(-0.25, 0.25, Math.sin(t * 4)) * 2 - 1; dip(0.25 * Math.abs(Math.sin(t * 8)) * w); hip(-0.16 * on * w); rotW(a, 'Spine1', UP, 0.2 * on * w); rotW(a, 'Head', UP, -0.25 * on * w); }
  else if (n === 'garba') { const q = Math.sin(t * 3) * w; knee('Right', 0.55 * Math.max(0, q)); knee('Left', 0.55 * Math.max(0, -q)); hip(0.1 * q); rotW(a, 'Spine1', UP, 0.25 * q); }
  else if (n === 'jump') { const q = Math.abs(Math.sin(t * 5.5)); a.o.position.y += q * 0.22 * H * w; dip(Math.max(0, 1 - q / 0.3) * 0.7 * w); }
  else if (n === 'stomp') { knee('Right', Math.max(0, Math.sin(t * 7)) * 0.6 * w); knee('Left', Math.max(0, -Math.sin(t * 7)) * 0.6 * w); }
  else if (n === 'laugh') { const b = Math.abs(Math.sin(t * 11)) * w; rotW(a, 'Spine1', R, -0.07 * b); rotW(a, 'Head', R, 0.1 * b); rotW(a, 'Spine', F, Math.sin(t * 5.5) * 0.04 * w); }
  else if (n === 'shiver') { rotW(a, 'Spine1', UP, Math.sin(t * 47) * 0.035 * w); rotW(a, 'Head', UP, Math.sin(t * 39) * 0.03 * w); }
  else if (n === 'clap') { const c = Math.sin(t * 16) * 0.12 * w; rotW(a, 'RightForeArm', UP, c); rotW(a, 'LeftForeArm', UP, -c); }
  else if (n === 'sway') { hip(Math.sin(t * 3) * 0.1 * w); } }
/* v1.79 the real step of every model: the walk (run) clip is played once and the foot that stands on the ground is followed. From that comes the distance of one full step
   and, for every distance, the moment of the clip — so the standing foot stays where it is (before: one fixed step length for everybody, and the feet slid). */
function gaitOf(a, k) {
  const act = a.actions[k], C = (a._gait ||= new Map()); if (C.has(act)) return C.get(act);
  const dur = act.getClip().duration, N = 60, all = [...Object.values(a.actions), ...a.mvOn, ...(a.talkAct ? [a.talkAct] : [])]; for (const x of all) x.weight = 0; act.weight = 1;
  const B = ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'].map((n) => a.bones[n]).filter(Boolean); a.o.position.set(0, 0, 0); a.o.rotation.set(0, a.yawOffset, 0); const P = [];
  for (let i = 0; i <= N; i++) { act.time = Math.min(dur - 1e-4, (dur * i) / N); a.mix.update(0); a.bones.Hips.position.copy(a.hipRest); P.push(B.map((b) => { b.updateWorldMatrix(true, false); const e = b.matrixWorld.elements; return [e[13], e[14], e[12]]; })); }
  const lo = B.map((_, j) => Math.min(...P.map((p) => p[j][0]))), size = (a.height || 1.7) / 1.7, v = [], sx = [0];
  for (let i = 0; i < N; i++) { let j = 0, h = 9; for (let q = 0; q < B.length; q++) { const y = (P[i][q][0] + P[i + 1][q][0]) / 2 - lo[q]; if (y < h) { h = y; j = q; } } v.push(h < 0.05 * size ? P[i][j][1] - P[i + 1][j][1] : null); sx.push(sx[i] + (h < 0.05 * size ? P[i][j][2] - P[i + 1][j][2] : 0)); }
  { const dr = sx[N], m = sx.reduce((s, x, i) => s + x - (dr * i) / N, 0) / (N + 1); for (let i = 0; i <= N; i++) sx[i] = Math.max(-0.07, Math.min(0.07, sx[i] - (dr * i) / N - m)); } /* the hips sway over the standing foot (the clip had them on a straight line, so the foot moved sideways) */
  const ok = v.filter((x) => x > 0), mean = ok.reduce((s, x) => s + x, 0) / Math.max(1, ok.length); const w = v.map((x) => (x == null ? mean : Math.max(mean * 0.3, x)));
  for (let q = 0; q < 5; q++) { const y = sx.map((_, i) => (sx[(i + N - 1) % N] + 2 * sx[i % N] + sx[(i + 1) % N]) / 4); for (let i = 0; i <= N; i++) sx[i] = y[i]; }
  const cum = [0]; for (let i = 0; i < N; i++) cum.push(cum[i] + (w[(i + N - 1) % N] + 2 * w[i] + w[(i + 1) % N]) / 4);
  let L = cum[N]; const def = (a.stride[k] || (k === 'run' ? 2.6 : 1.45)); const good = B.length >= 2 && ok.length > N * 0.3 && L > 0.4 * size && L < 4.5 * size; if (!good) { for (let i = 0; i <= N; i++) cum[i] = (def * i) / N; L = def; }
  const g = { L, good, sway: (tm) => { if (!good) return 0; const x = Math.max(0, Math.min(N - 1e-6, (tm / dur) * N)), i = Math.floor(x); return sx[i] + (sx[i + 1] - sx[i]) * (x - i); }, time: (d) => { let x = d % L; if (x < 0) x += L; let i = 0; while (i < N - 1 && cum[i + 1] <= x) i++; return Math.min(dur - 1e-4, (dur * (i + (x - cum[i]) / Math.max(1e-6, cum[i + 1] - cum[i]))) / N); } }; C.set(act, g); return g;
}
export function poseActor(a, t, st) {
  // st: {visible,pos,yaw,walk,run,sit,drop,look,gesture:{name,k},mouth,emotion,talk,cuffed,struggle}
  a.o.visible = st.visible !== false; if (!a.o.visible) return;
  // library moves (v1.47): st.moves = [{ act, time, k, hp }] — they take over the body by their weight k
  const MV = (st.moves || []).filter((m) => m && m.act && m.k > 0.001); let mk = 0; for (const m of MV) mk += m.k; const norm = mk > 1 ? 1 / mk : 1; mk = Math.min(1, mk);
  const w = { walk: st.walk || 0, run: st.run || 0 }; w.idle = Math.max(0, 1 - w.walk - w.run);
  const tk = a.talkAct && st.talk ? Math.min(1, st.talk * 2) * w.idle : 0; w.idle -= tk; // own "talk with gestures" clip while speaking
  const GT = {}; if (st.walkDist != null) for (const k of ['walk', 'run']) if (w[k] > 0 && a.actions[k]) GT[k] = gaitOf(a, k); /* before the weights are set: measuring plays the clip once */
  for (const [k, act] of Object.entries(a.actions)) { act.weight = (w[k] || 0) * (1 - mk); const dur = act.getClip().duration; const G_ = st.walkDist != null && w[k] > 0 && (k === 'walk' || k === 'run') ? GT[k] : null; act.time = G_ ? G_.time(st.walkDist + a.id.length * 0.37) : (t * (k === 'idle' ? 1 : 1.05) + a.id.length * 0.37) % dur; }
  if (a.talkAct) { a.talkAct.weight = tk * (1 - mk); const d = a.talkAct.getClip().duration; a.talkAct.time = (t + a.id.length * 0.9) % d; }
  for (const x of a.mvOn) x.weight = 0; a.mvOn = [];
  for (const m of MV) { m.act.weight = m.k * norm; m.act.time = m.time; a.mvOn.push(m.act); }
  if (!a._legRest) { a._legRest = {}; for (const b of ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot', 'Spine', 'Spine1', 'Hips']) if (a.bones[b]) a._legRest[b] = a.bones[b].quaternion.clone(); }
  a.mix.update(0); a.bones.Hips.position.copy(a.hipRest); if (a.jaw) a.jaw.quaternion.copy(a.jawRest);
  if (!a._base) { a._base = {}; a._last = {}; for (const [k, b] of Object.entries(a.bones)) if (b?.quaternion) a._base[k] = b.quaternion.clone(); } /* v1.54.22 a bone the clip doesn't move is put back each frame, so poses never pile up */
  else for (const [k, b] of Object.entries(a.bones)) { const l = a._last[k]; if (b?.quaternion && l && a._base[k] && b.quaternion.equals(l)) b.quaternion.copy(a._base[k]); }
  if (st.lie && mk < 0.5) { for (const [b, q] of Object.entries(a._legRest)) a.bones[b].quaternion.copy(q); } // lying: straight legs and back
  { const P_ = st.pose && st.pose.w > 0.05 ? st.pose : null; const fy = Math.max(0, Math.min(1, (0.75 - Math.abs(st.yaw || 0)) / 0.4)); /* v1.54.39 standing seen from the front: the idle clip's weight shift (one knee in, feet crossing) is taken out, legs straight under the hips */
    if (fy > 0 && (st.walk || 0) + (st.run || 0) < 0.95 && !st.lie && !st.ride && !st.swim && !((st.sit || 0) > 0.05) && mk < 0.5 && !(P_ && (P_.crouch || P_.kneel || P_.sit || P_.legs || P_.jump || P_.anim || P_.kick))) { const kq = 0.9 * fy * (1 - mk) * (1 - Math.min(1, (st.walk || 0) + (st.run || 0))); for (const b of ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot']) if (a._legRest[b] && a.bones[b]) a.bones[b].quaternion.slerp(a._legRest[b], kq); if (a._legRest.Hips) a.bones.Hips.quaternion.slerp(a._legRest.Hips, 0.6 * kq); } }
  a.o.position.copy(st.pos); a.o.position.y += a.yLift || 0; a.o.rotation.set(0, st.yaw + a.yawOffset, 0);
  for (const k in GT) { const s_ = GT[k].sway(a.actions[k].time) * (w[k] || 0) * (1 - mk); a.o.position.x += Math.cos(st.yaw) * s_; a.o.position.z -= Math.sin(st.yaw) * s_; }
  /* v1.78 the feet stay on the ground: the clips keep the hips at one height, so the whole person floated 4–9 cm while walking (measured) */
  { const FT = (a._feet ||= ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'].map((n) => a.bones[n]).filter(Boolean)); const fk = (1 - Math.min(1, st.sit || 0)) * (1 - mk) * (st.lie || st.ride || st.swim || st.climb ? 0 : 1 - 0.4 * (st.run || 0));
    if (FT.length && (fk > 0 || !a._footRest)) { const h_ = () => FT.map((b) => { b.updateWorldMatrix(true, false); return b.matrixWorld.elements[13] - a.o.position.y; });
      if (!a._footRest) { const kq = {}; for (const [b, q] of Object.entries(a._legRest)) { kq[b] = a.bones[b].quaternion.clone(); a.bones[b].quaternion.copy(q); } a._footRest = h_(); for (const b in kq) a.bones[b].quaternion.copy(kq[b]); }
      const now = h_(); let gap = 9; now.forEach((y, i) => { gap = Math.min(gap, y - a._footRest[i]); }); if (gap > 0 && gap < 0.3) a.o.position.y -= gap * fk; } }
  const { F, R } = dirs(st.yaw);
  for (const m of MV) { const v = m.hp && hpAt(m.hp, m.time); if (!v) continue; const s_ = m.k * norm * a.hipY; a.o.position.addScaledVector(R, -v[0] * s_).addScaledVector(F, v[2] * s_); a.o.position.y += v[1] * s_; } // root motion (x = character's left)
  if (a._chair) a._chair.visible = false;
  const s = (st.sit || 0) * (1 - mk); // a library move takes over the whole body (sitting / riding fade out)
  if (s > 0) { a.o.position.y -= s * st.drop; a.o.position.addScaledVector(F, -0.1 * s);
    if (st.chair && s > 0.5 && a.o.parent) { if (!a._chair) { const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0xa8683c, roughness: 0.8 }), dark = new THREE.MeshStandardMaterial({ color: 0x7a4826, roughness: 0.8 }); /* v1.54.21 a chair under a 3D person who sits in a pose */
        const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
        box(0.48, 0.05, 0.46, wood, 0, -0.025, 0); box(0.48, 0.5, 0.05, wood, 0, 0.25, -0.215); a._chairLegs = [[-0.21, -0.2], [0.21, -0.2], [-0.21, 0.2], [0.21, 0.2]].map(([x, z]) => box(0.05, 1, 0.05, dark, x, -0.5, z)); a._chair = g; a.o.parent.add(g); }
      const seatY = Math.max(0.25, (a.hipY - st.drop) - 0.06 * (a.height || 1.7)), g = a._chair; g.visible = true; g.position.set(a.o.position.x, a.o.position.y + st.drop * s - (a.yLift || 0) + seatY, a.o.position.z); g.rotation.set(0, Math.atan2(F.x, F.z), 0);
      for (const l of a._chairLegs) { l.scale.y = seatY; l.position.y = -seatY / 2 - 0.05; } a._chairOn = true; }

    if (st.floorSit) { for (const side of ['Left', 'Right']) { const o_ = side === 'Left' ? -1 : 1; /* v1.54.22 cross-legged: thighs forward and out, shins folded across in front */
        rotW(a, side + 'UpLeg', R, 1.45 * s); rotW(a, side + 'UpLeg', UP, -o_ * 1.3 * s); /* v1.54.23 knees wide and low (palthi) */
        const ub = a.bones[side + 'UpLeg'], lb = a.bones[side + 'Leg'], fb = a.bones[side + 'Foot'], ob = a.bones[(side === 'Left' ? 'Right' : 'Left') + 'UpLeg']; if (ub && lb && fb && ob) { ub.updateWorldMatrix(true, true); /* point the shin back across, in front of the other hip */
          const hp = ub.getWorldPosition(V3()), kp = lb.getWorldPosition(V3()), fp = fb.getWorldPosition(V3()), op = ob.getWorldPosition(V3()); const th = kp.clone().sub(hp); th.y = 0; th.normalize(); const toO = op.clone().sub(hp); toO.y = 0; toO.normalize();
          const want = th.clone().multiplyScalar(-0.75).addScaledVector(toO, 0.65).add(V3(0, -0.4, 0)).normalize(); const cur = fp.clone().sub(kp).normalize(); const rq = new THREE.Quaternion().setFromUnitVectors(cur, want); const pw = lb.parent.getWorldQuaternion(new THREE.Quaternion()), bw = lb.getWorldQuaternion(new THREE.Quaternion());
          const tgt = new THREE.Quaternion().slerpQuaternions(bw, rq.clone().multiply(bw), Math.min(1, s)); lb.quaternion.copy(pw.invert().multiply(tgt)); } } }
    else for (const side of ['Left', 'Right']) { rotW(a, side + 'UpLeg', R, 1.5 * s); rotW(a, side + 'Leg', R, -1.45 * s);
      /* v1.78 long legs on a low seat: the feet went up to 10 cm into the floor (measured) → the shins reach forward until the soles stand on it */
      const kn = a.bones[side + 'Leg'], an = a.bones[side + 'Foot'], ri = (a._feet || []).indexOf(an); if (kn && an && ri >= 0 && a._footRest && !st.ride && s > 0.05) { an.updateWorldMatrix(true, false); const kp = kn.getWorldPosition(V3()), ap = an.getWorldPosition(V3()); const fl = st.pos.y + (a.yLift || 0) + a._footRest[ri]; const L = kp.distanceTo(ap); if (ap.y < fl - 0.005 && kp.y > fl) { const now = Math.acos(Math.min(1, (kp.y - ap.y) / L)), want = Math.acos(Math.min(1, (kp.y - fl) / L)); const fwd = ap.clone().sub(kp).dot(F) >= 0 ? 1 : -1; const th = Math.min(1.6, want - fwd * now) * s; rotW(a, side + 'Leg', R, th); rotW(a, side + 'Foot', R, -want * s); } } }
    if (!st.floorSit && st.pose?.legs === 'cross' && s > 0.5) { rotW(a, 'RightUpLeg', R, 0.32 * s); rotW(a, 'RightUpLeg', UP, 0.5 * s); rotW(a, 'RightLeg', R, 0.35 * s); } /* v1.54.22 one leg over the other (3D) */
    rotW(a, 'Spine', R, -0.04 * s); }
  if (st.twist) { rotW(a, 'Spine', UP, st.twist * 0.45); rotW(a, 'Spine1', UP, st.twist * 0.55); } /* v1.80.5 the upper body turns to somebody beside them, the legs stay in front of the seat */
  const arm = (side, up, fore, inward = 0) => { rotW(a, side + 'Arm', R, up); if (inward) rotW(a, side + 'Arm', UP, (side === 'Right' ? 1 : -1) * inward); rotW(a, side + 'ForeArm', R, fore); };
  if (st.ride && mk < 0.99) { const r = st.ride * (1 - mk); for (const side of ['Left', 'Right']) { rotW(a, side + 'UpLeg', R, 1.0 * r); rotW(a, side + 'Leg', R, -1.05 * r); }
    if (side0(st) === 'pedal') { rotW(a, 'LeftUpLeg', R, Math.sin(t * 7) * 0.35 * r); rotW(a, 'RightUpLeg', R, -Math.sin(t * 7) * 0.35 * r); }
    if (!st.gesture) { if (st.pillion) { arm('Right', 0.35 * r, 0.7 * r, 0.3 * r); arm('Left', 0.35 * r, 0.7 * r, 0.3 * r); } else if (st.rideType === 'horse') { arm('Right', 0.75 * r, 0.9 * r, 0.35 * r); arm('Left', 0.75 * r, 0.9 * r, 0.35 * r); } else { arm('Right', 1.15 * r, 0.35 * r, 0.25 * r); arm('Left', 1.15 * r, 0.35 * r, 0.25 * r); } } }
  if (st.lie && !st.gesture && mk < 0.5) { arm('Right', 0.05, 0.25, -0.15); arm('Left', 0.05, 0.25, -0.15); }
  if (s > 0.5) { const s_ = s, sg = st.gesture ? 1 - Math.min(1, st.gesture.k || 0) : 1; const q = s_ * sg; if (q > 0.01) { arm('Right', 0.35 * q, 0.6 * q, 0.25 * q); arm('Left', 0.35 * q, 0.6 * q, 0.25 * q); } } /* v1.78 the resting arms go over into the move, they do not drop first */
  const AC = (a._act ||= actingOf(a.ch)); const em = st.talk ? st.emph || 0 : 0; /* v1.54.16 personality + acting while speaking */
  if (st.talk && !a.talkAct && mk < 0.99) { const k = st.talk * (1 - mk), gm = AC.gest, sp = AC.speed; arm('Right', (0.3 + 0.12 * Math.sin(t * 3.1 * sp) * gm + 0.25 * em * gm) * k, (0.8 + 0.3 * Math.sin(t * 5.3 * sp) * gm) * k, 0.15 * k);
    const tk = st.tk; if (tk && tk.k > 0 && !st.gesture) { const q = tk.k * k; if (tk.kind === 'point') arm('Right', 0.9 * q, -0.6 * q, 0); else if (tk.kind === 'chest') arm('Right', 0.1 * q, 1.0 * q, 0.55 * q); else { arm('Right', 0.35 * q, 0.2 * q, -0.2 * q); arm('Left', 0.6 * q, 0.9 * q, -0.2 * q); } } }
  if (mk < 0.5) { if (a.oldBody && !st.lie) { rotW(a, 'Spine1', R, -0.16); rotW(a, 'Head', R, 0.13); } /* v1.77 old people stoop a little */ if (st.slopeLean) rotW(a, 'Spine1', R, st.slopeLean); /* v1.70 leaning into stairs / a slope */ if (AC.hunch && !(st.sit > 0.5)) rotW(a, 'Spine1', R, AC.hunch * 1.1); if (AC.lean) rotW(a, 'Spine1', R, AC.lean * 1.2); if (st.startle) { rotW(a, 'Spine1', R, -0.22 * st.startle); arm('Right', 0.5 * st.startle, 1.2 * st.startle, -0.2 * st.startle); arm('Left', 0.5 * st.startle, 1.2 * st.startle, -0.2 * st.startle); } }
  const g = st.gesture; let face = st.emotion || 'neutral';
  for (const g of [st.gesture, st.gesture2]) { if (!g || !(g.k > 0.001)) continue; const k = g.k, n = g.name; /* v1.69.4 two back-to-back moves blend: each one by its own weight */
    if (n === 'wave') { rotW(a, 'RightArm', F, -2.2 * k); rotW(a, 'RightForeArm', F, (-0.3 + 0.4 * Math.sin(t * 12)) * k); face = 'happy'; }
    if (n === 'point') arm('Right', 1.35 * k, 0.05 * k, 0.15 * k);
    if (n === 'think') { arm('Right', 0.9 * k, 2.0 * k, 0.5 * k); rotW(a, 'Head', R, 0.08 * k); }
    if (n === 'scratch_head') { arm('Right', 1.25 * k, 2.4 * k, 0.35 * k); rotW(a, 'RightHand', F, Math.sin(t * 16) * 0.3 * k); rotW(a, 'Head', R, 0.1 * k); }
    if (n === 'adjust_glasses') arm('Right', 0.95 * k, 2.3 * k, 0.75 * k);
    if (n === 'check_watch') { arm('Left', 0.7 * k, 1.6 * k, 0.85 * k); rotW(a, 'Head', R, -0.22 * k); }
    if (n === 'twirl_mustache') { arm('Right', 0.85 * k, 2.2 * k, 0.65 * k); rotW(a, 'RightHand', F, Math.sin(t * 9) * 0.3 * k); }
    if (n === 'phone') { arm('Right', 0.5 * k, 2.3 * k, -0.2 * k); rotW(a, 'RightArm', F, -0.6 * k); }
    if (n === 'drink') arm('Right', 0.4 * k, 1.6 * k, 0.4 * k);
    if (n === 'shock') { arm('Right', 0.8 * k, 1.2 * k, -0.3 * k); arm('Left', 0.8 * k, 1.2 * k, -0.3 * k); rotW(a, 'Spine1', R, -0.12 * k); face = 'surprised'; }
    if (n === 'laugh') { rotW(a, 'Head', R, (-0.12 + Math.sin(t * 14) * 0.04) * k); face = 'happy'; }
    if (n === 'nod') rotW(a, 'Head', R, Math.sin(t * 7) * 0.1 * k);
    if (n === 'hands_up') { rotW(a, 'RightArm', F, -2.5 * k); rotW(a, 'LeftArm', F, 2.5 * k); rotW(a, 'RightForeArm', F, -0.25 * k); rotW(a, 'LeftForeArm', F, 0.25 * k); face = 'scared'; }
    if (n === 'salute') { arm('Right', 1.3 * k, 2.2 * k, 0.9 * k); rotW(a, 'RightArm', F, -0.5 * k); }
    if (n === 'namaste') { arm('Right', 0.6 * k, 1.9 * k, 0.75 * k); arm('Left', 0.6 * k, 1.9 * k, 0.75 * k); rotW(a, 'Head', R, -0.12 * k); face = 'happy'; }
    if (n === 'cry') { arm('Right', 0.9 * k, 2.2 * k, 0.6 * k); arm('Left', 0.9 * k, 2.2 * k, 0.6 * k); rotW(a, 'Head', R, -(0.25 + Math.sin(t * 9) * 0.03) * k); rotW(a, 'Spine1', R, -0.12 * k); face = 'sad'; }
    if (n === 'examine') { arm('Right', 1.0 * k, 1.5 * k, 0.35 * k); rotW(a, 'Spine1', R, -0.18 * k); rotW(a, 'Head', R, -0.15 * k); }
    if (n === 'test_tube') { arm('Right', 1.05 * k, 1.75 * k, 0.3 * k); rotW(a, 'Head', R, -0.06 * k); }
    if (n === 'torch') arm('Right', 1.25 * k, 0.15 * k, 0.1 * k);
    if (n === 'read' || n === 'file') { arm('Right', 0.75 * k, 1.25 * k, 0.55 * k); arm('Left', 0.75 * k, 1.25 * k, 0.55 * k); rotW(a, 'Head', R, -0.2 * k); }
    if (n === 'write') { arm('Left', 0.7 * k, 1.3 * k, 0.6 * k); arm('Right', (0.75 + 0.06 * Math.sin(t * 11)) * k, 1.35 * k, (0.45 + 0.08 * Math.sin(t * 7)) * k); rotW(a, 'Head', R, -0.22 * k); }
    if (n === 'gavel') { const h = Math.max(0, Math.sin(t * 9)); arm('Right', (0.9 + 0.5 * h) * k, (0.9 - 0.4 * h) * k, 0.3 * k); }
    if (n === 'grab') arm('Right', 1.35 * k, 0.1 * k, 0.35 * k);
    if (n === 'cuff') { arm('Right', 0.95 * k, 0.9 * k, 0.55 * k); arm('Left', 0.95 * k, 0.9 * k, 0.55 * k); rotW(a, 'Spine1', R, -0.12 * k); }
    if (n === 'clap') { const c = Math.abs(Math.sin(t * 10)); arm('Right', 0.9 * k, 1.5 * k, (0.5 + 0.25 * c) * k); arm('Left', 0.9 * k, 1.5 * k, (0.5 + 0.25 * c) * k); face = 'happy'; }
    if (n === 'cook') { arm('Right', 0.85 * k, 0.75 * k, 0.25 * k); arm('Left', (0.8 + 0.12 * Math.sin(t * 7)) * k, (1.2 + 0.15 * Math.cos(t * 7)) * k, (0.65 + 0.1 * Math.sin(t * 7)) * k); rotW(a, 'Head', R, -0.25 * k); }
    if (n === 'chop') { arm('Left', 0.7 * k, 0.9 * k, 0.45 * k); const c = Math.abs(Math.sin(t * 8)); arm('Right', (0.8 + 0.35 * c) * k, (0.7 + 0.5 * c) * k, 0.3 * k); rotW(a, 'Head', R, -0.3 * k); rotW(a, 'Spine1', R, -0.1 * k); }
    if (n === 'eat') { arm('Left', 0.75 * k, 1.1 * k, 0.5 * k); const c = (Math.sin(t * 3.2) + 1) / 2; arm('Right', (0.55 + 0.45 * c) * k, (1.0 + 1.1 * c) * k, (0.35 + 0.15 * c) * k); }
    if (n === 'serve') { arm('Right', 0.95 * k, 0.6 * k, 0.45 * k); arm('Left', 0.95 * k, 0.6 * k, 0.45 * k); }
    if (n === 'sweep') { const c = Math.sin(t * 3.5); arm('Right', 0.55 * k, 0.4 * k, (0.35 + 0.35 * c) * k); arm('Left', 0.75 * k, 0.6 * k, (0.5 + 0.35 * c) * k); rotW(a, 'Spine1', R, -0.35 * k); rotW(a, 'Spine', R, -0.12 * k); rotW(a, 'Head', R, -0.2 * k); }
    if (n === 'aarti') { const c = t * 2.4; arm('Right', (1.0 + 0.18 * Math.sin(c)) * k, (1.05 + 0.18 * Math.cos(c)) * k, (0.45 + 0.15 * Math.cos(c)) * k); arm('Left', 0.25 * k, 0.5 * k, 0); face = 'happy'; }
    if (n === 'pray') { arm('Right', 0.6 * k, 1.95 * k, 0.78 * k); arm('Left', 0.6 * k, 1.95 * k, 0.78 * k); rotW(a, 'Head', R, -0.28 * k); rotW(a, 'Spine1', R, -0.12 * k); }
    if (n === 'dance') { const c = Math.sin(t * 6), d = Math.sin(t * 6 + Math.PI); rotW(a, 'RightArm', F, (-1.9 - 0.4 * c) * k); rotW(a, 'LeftArm', F, (1.9 + 0.4 * d) * k); rotW(a, 'RightForeArm', F, (-0.6 * c) * k); rotW(a, 'LeftForeArm', F, (0.6 * d) * k); rotW(a, 'Spine', UP, 0.25 * c * k); rotW(a, 'Hips', F, 0.08 * c * k); face = 'happy'; }
    if (n === 'knock') { const c = Math.max(0, Math.sin(t * 14)); arm('Right', (1.1 + 0.25 * c) * k, (1.6 - 0.5 * c) * k, 0.1 * k); }
    if (n === 'shiver') { rotW(a, 'Spine1', UP, Math.sin(t * 31) * 0.06 * k); arm('Right', 0.5 * k, 1.9 * k, 0.9 * k); arm('Left', 0.5 * k, 1.9 * k, 0.9 * k); rotW(a, 'Head', R, -0.15 * k); face = 'scared'; }
    if (n === 'type') { const c = Math.sin(t * 13); arm('Right', 0.7 * k, (0.75 + 0.06 * c) * k, 0.45 * k); arm('Left', 0.7 * k, (0.75 - 0.06 * c) * k, 0.45 * k); rotW(a, 'Head', R, -0.22 * k); }
    if (n === 'hug') { arm('Right', 1.25 * k, 0.95 * k, 1.05 * k); arm('Left', 1.25 * k, 0.95 * k, 1.05 * k); rotW(a, 'Spine1', R, -0.1 * k); face = 'happy'; }
    if (n === 'punch') { const c = Math.max(0, Math.sin(t * 9)), d = Math.max(0, Math.sin(t * 9 + Math.PI)); arm('Right', (0.9 + 0.55 * c) * k, (1.9 - 1.7 * c) * k, 0.25 * k); arm('Left', (0.9 + 0.55 * d) * k, (1.9 - 1.7 * d) * k, 0.25 * k); rotW(a, 'Spine', UP, 0.2 * (c - d) * k); face = 'angry'; }
    if (n === 'push') { arm('Right', 1.35 * k, 0.15 * k, 0.15 * k); arm('Left', 1.35 * k, 0.15 * k, 0.15 * k); rotW(a, 'Spine1', R, -0.15 * k); face = 'angry'; }
    if (n === 'slap') { const c = Math.min(1, Math.max(0, (Math.sin(t * 5) + 0.2))); arm('Right', 1.3 * k, 0.3 * k, (-0.6 + 1.6 * c) * k); face = 'angry'; }
    if (n === 'give' || n === 'receive') arm('Right', 1.1 * k, 0.35 * k, 0.3 * k);
    if (n === 'handshake') { arm('Right', 1.0 * k, (0.4 + (g.meet ? 0 : Math.sin(t * 12) * 0.08)) * k, 0.3 * k); face = 'happy'; } /* v1.54.20 two-person moves */
    if (n === 'ear_pull') { arm('Right', 1.85 * k, 0.25 * k, 0.5 * k); face = 'angry'; } if (n === 'ear_ouch') face = 'sad';
    if (n === 'shoulder_hand') { arm('Right', 1.45 * k, 0.25 * k, 0.25 * k); face = 'happy'; }
    if (n === 'pranam_feet') { arm('Right', 0.7 * k, 0.1 * k, 0.2 * k); rotW(a, 'Spine', R, -0.75 * k); rotW(a, 'Spine1', R, -0.5 * k); rotW(a, 'Spine2', R, -0.2 * k); a.o.position.y -= (a.hipY || 0.9) * 0.5 * k; for (const sd of ['Left', 'Right']) { rotW(a, sd + 'UpLeg', R, 1.55 * k); rotW(a, sd + 'Leg', R, -2.3 * k); rotW(a, sd + 'Foot', R, 0.6 * k); } /* v1.54.27 a deep squat, so the hand reaches the feet */ if (g.at) reachFace(a, 'Right', { at: g.at, hand: 'feet' }, k, new THREE.Quaternion(), F); face = 'happy'; } /* v1.54.26 bends forward, not back */
    if (n === 'bless') { if (g.at) { rotW(a, 'Spine', R, -0.2 * k); rotW(a, 'Spine1', R, -0.25 * k); } if (g.at) reachFace(a, 'Right', { at: g.at, hand: 'bless' }, k, new THREE.Quaternion(), F); else arm('Right', 1.6 * k, 0.6 * k, 0.2 * k); face = 'happy'; }
    if (n === 'hold_cheek') { arm('Right', 0.9 * k, 2.3 * k, 0.55 * k); rotW(a, 'Head', F, 0.18 * k); face = 'sad'; }
    const ph = g.ph ?? ((t * 0.7) % 1);
    /* v1.76 the moves that only the flat characters had */
    const squat = (d) => { const H = a.hipY || 0.9; a.o.position.y -= d * H * 0.36; for (const sd of ['Left', 'Right']) { rotW(a, sd + 'UpLeg', R, 1.35 * d); rotW(a, sd + 'Leg', R, -2.05 * d); rotW(a, sd + 'Foot', R, 0.7 * d); } };
    if (n === 'pick_up' || n === 'put_down') { const d = sm(0, 0.38, ph) * (1 - sm(0.62, 0.95, ph)) * k; squat(d); rotW(a, 'Spine', R, -0.55 * d); rotW(a, 'Spine1', R, -0.35 * d); arm('Right', (0.35 + 0.75 * d) * k, (0.5 - 0.35 * d) * k, 0.1 * k); arm('Left', 0.45 * d, 0.6 * d, 0); }
    if (n === 'knockback' || n === 'slip') { const fl = sm(0, 0.5, ph) * k; a.o.position.y += Math.sin(Math.PI * Math.min(1, ph)) * (n === 'slip' ? 0.16 : 0.3) * k; rotW(a, 'Hips', R, 0.75 * fl); rotW(a, 'RightArm', R, 1.5 * k); rotW(a, 'LeftArm', R, 1.7 * k); rotW(a, 'RightArm', F, -0.5 * k); rotW(a, 'LeftArm', F, 0.5 * k); rotW(a, 'RightUpLeg', R, 0.7 * fl); rotW(a, 'LeftUpLeg', R, 0.35 * fl); rotW(a, 'RightLeg', R, -0.4 * fl); rotW(a, 'LeftLeg', R, -0.7 * fl); face = 'shocked'; }
    if (n === 'dust_off') { const b = Math.sin(t * 14) * 0.12; arm('Right', (0.5 + b) * k, 0.5 * k, 0.25 * k); arm('Left', (0.5 - b) * k, 0.5 * k, 0.25 * k); rotW(a, 'Spine1', R, -0.3 * k); rotW(a, 'Head', R, -0.15 * k); face = 'sad'; }
    if (n === 'high_five') { arm('Right', 2.2 * k, 0.35 * k, 0.05 * k); face = 'happy'; }
    if (n === 'look_around') { const q = Math.sin(t * 2.2); rotW(a, 'Neck', UP, 0.4 * q * k); rotW(a, 'Head', UP, 0.45 * q * k); rotW(a, 'Spine1', UP, 0.15 * q * k); }
    if (n === 'cower') { squat(0.5 * k); arm('Right', 1.5 * k, 2.3 * k, 0.5 * k); arm('Left', 1.5 * k, 2.3 * k, 0.5 * k); rotW(a, 'Spine1', R, -0.35 * k); face = 'scared'; }
    if (n === 'duck_in') { squat(0.4 * k); rotW(a, 'Spine1', R, -0.35 * k); }
    if (n === 'hold_cup') arm('Right', 0.55 * k, 1.5 * k, 0.3 * k);
    if (n === 'sip') { const q = sm(0.1, 0.35, ph) * (1 - sm(0.7, 0.95, ph)); arm('Right', (0.55 + 0.4 * q) * k, (1.5 + 0.75 * q) * k, (0.3 + 0.3 * q) * k); rotW(a, 'Head', R, 0.12 * q * k); }
    if (n === 'scroll_phone') { arm('Right', 0.65 * k, 1.5 * k, 0.4 * k); rotW(a, 'Head', R, -0.25 * k); }
    if (n === 'write_board') arm('Right', (1.55 + 0.12 * Math.sin(t * 5)) * k, (0.5 + 0.12 * Math.cos(t * 7)) * k, (0.1 + 0.15 * Math.sin(t * 3)) * k);
    if (n === 'hold_hand') arm('Right', 0.35 * k, 0.25 * k, -0.1 * k);
    if (n === 'hold_hand_b') arm('Left', 0.35 * k, 0.25 * k, -0.1 * k);
    if (n === 'pickpocket') { arm('Right', 0.75 * k, 0.35 * k, 0.2 * k); rotW(a, 'Spine1', R, -0.15 * k); }
    if (/^(door_open|doorbell|fan_on|fan_off|lights_on|lights_off|fridge_open|fridge_close)$/.test(n)) arm('Right', (1.35 + 0.1 * Math.sin(Math.PI * Math.min(1, ph))) * k, 0.3 * k, 0.05 * k);
    if (n === 'tv_on' || n === 'tv_off') arm('Right', 0.95 * k, 0.75 * k, 0.2 * k);
    if (/^(hat_on|hat_off|pallu_head|pallu_down)$/.test(n)) arm('Right', 1.35 * k, 2.2 * k, 0.45 * k);
    if (n === 'dupatta_adjust') { arm('Right', 0.95 * k, 2.2 * k, 0.65 * k); rotW(a, 'Head', F, 0.08 * k); }
    if (/^(lungi_fold|lungi_down|pallu_tuck)$/.test(n)) { arm('Right', 0.45 * k, 1.2 * k, 0.5 * k); arm('Left', 0.45 * k, 1.2 * k, 0.5 * k); rotW(a, 'Head', R, -0.2 * k); }
    if (n === 'kick') { // back-swing → strike at ph 0.3 → follow-through
      const back = ph < 0.2 ? Math.sin((ph / 0.2) * Math.PI / 2) : ph < 0.3 ? 1 - (ph - 0.2) / 0.1 : 0; const fwd = ph < 0.2 ? 0 : ph < 0.32 ? (ph - 0.2) / 0.12 : ph < 0.5 ? 1 - (ph - 0.32) / 0.18 : 0;
      rotW(a, 'RightUpLeg', R, (-0.75 * back + 1.45 * fwd) * k); rotW(a, 'RightLeg', R, (-1.2 * back - 0.15 * fwd) * k); rotW(a, 'Spine1', R, (0.08 * back - 0.18 * fwd) * k);
      arm('Left', 0.9 * k, 0.2 * k, -0.6 * k); arm('Right', (0.2 + 0.5 * back) * k, 0.3 * k, -0.3 * k); }
    if (n === 'raid') { arm('Right', 1.2 * k, 0.2 * k, -0.2 * k); arm('Left', 1.2 * k, 0.2 * k, -0.2 * k); rotW(a, 'Spine1', R, 0.25 * k); face = 'angry'; }
    if (n === 'pichkari') { arm('Right', 1.2 * k, 0.4 * k, 0.4 * k); arm('Left', 1.2 * k, 0.5 * k, 0.6 * k); face = 'happy'; }
    if (n === 'sparkler') { const c = t * 5; arm('Right', (1.1 + 0.3 * Math.sin(c)) * k, (0.5 + 0.3 * Math.cos(c)) * k, 0.2 * k); face = 'happy'; }
    if (n === 'blow') { rotW(a, 'Spine1', R, 0.3 * k); rotW(a, 'Head', R, 0.2 * k); arm('Right', 0.3 * k, 0.4 * k, 0.2 * k); arm('Left', 0.3 * k, 0.4 * k, 0.2 * k); }
    if (n === 'gulal') { const w = Math.sin(Math.min(1, ((t * 0.8) % 1) / 0.3) * Math.PI); arm('Right', (0.6 + 1.0 * w) * k, (1.2 - 0.9 * w) * k, 0.3 * k); face = 'happy'; }
    if (n === 'dandiya') { const c = Math.sin(t * 6); arm('Right', (1.0 + 0.35 * c) * k, (1.1 - 0.4 * c) * k, (0.5 + 0.25 * c) * k); arm('Left', (1.0 - 0.35 * c) * k, (1.1 + 0.4 * c) * k, (0.5 - 0.25 * c) * k); rotW(a, 'Spine', UP, 0.25 * c * k); face = 'happy'; }
    if (n === 'salaam') { arm('Right', 1.1 * k, 2.3 * k, 0.75 * k); rotW(a, 'Spine1', R, 0.18 * k); rotW(a, 'Head', R, 0.15 * k); face = 'happy'; }
    if (n === 'umbrella') { arm('Right', 0.85 * k, 1.75 * k, 0.55 * k); rotW(a, 'RightArm', F, -0.35 * k); }
    if (n === 'bat') { const sw = Math.sin(Math.min(1, Math.max(0, (ph - 0.55) / 0.25)) * Math.PI); arm('Right', (0.6 + 0.9 * sw) * k, (0.5 - 0.3 * sw) * k, (0.7 - 1.2 * sw) * k); arm('Left', (0.6 + 0.9 * sw) * k, (0.5 - 0.3 * sw) * k, (0.7 - 1.2 * sw) * k); rotW(a, 'Spine', UP, (0.5 - 1.0 * sw) * k); rotW(a, 'Spine1', R, 0.2 * k); }
    if (n === 'bowl') { const w = Math.min(1, Math.max(0, (ph - 0.3) / 0.25)); rotW(a, 'RightArm', R, (-0.4 - 3.4 * w) * k); arm('Left', 0.9 * k, 0.3 * k, 0); rotW(a, 'Spine1', R, 0.25 * w * k); }
    if (n === 'throw') { const w = Math.sin(Math.min(1, ph / 0.35) * Math.PI); rotW(a, 'RightArm', R, (-0.6 - 1.6 * w) * k); rotW(a, 'RightForeArm', R, 0.6 * k); }
    if (n === 'catch') { arm('Right', 1.35 * k, 0.5 * k, 0.45 * k); arm('Left', 1.35 * k, 0.5 * k, 0.45 * k); face = 'happy'; }
    if (n === 'swim') { const c = t * 4; rotW(a, 'RightArm', R, (Math.sin(c) * 1.6 + 1.2) * k); rotW(a, 'LeftArm', R, (Math.sin(c + Math.PI) * 1.6 + 1.2) * k); rotW(a, 'RightUpLeg', R, Math.sin(t * 9) * 0.25 * k); rotW(a, 'LeftUpLeg', R, -Math.sin(t * 9) * 0.25 * k); rotW(a, 'Head', R, -0.6 * k); }
    if (n === 'climb') { const c = Math.sin(t * 5); rotW(a, 'RightArm', F, (-2.4 - 0.4 * c) * k); rotW(a, 'LeftArm', F, (2.4 - 0.4 * c) * k); rotW(a, 'RightUpLeg', R, (0.5 + 0.4 * c) * k); rotW(a, 'LeftUpLeg', R, (0.5 - 0.4 * c) * k); rotW(a, 'RightLeg', R, -0.8 * k); rotW(a, 'LeftLeg', R, -0.8 * k); }
    if (n === 'row') { const c = Math.sin(t * 3); arm('Right', (0.9 + 0.35 * c) * k, (0.6 - 0.4 * c) * k, 0.3 * k); arm('Left', (0.9 + 0.35 * c) * k, (0.6 - 0.4 * c) * k, 0.3 * k); rotW(a, 'Spine1', R, 0.15 * c * k); }
    if (n === 'cut') { const w = Math.max(0, Math.sin(t * 4)); arm('Right', (0.9 - 0.35 * w) * k, (0.7 + 0.2 * w) * k, 0.45 * k); arm('Left', 0.7 * k, 0.9 * k, 0.5 * k); rotW(a, 'Spine1', R, 0.2 * k); rotW(a, 'Head', R, 0.3 * k); face = 'happy'; }
    if (n === 'kite') { const tug = Math.max(0, Math.sin(t * 2.2)) * 0.25; rotW(a, 'RightArm', R, -tug * k); arm('Right', 1.6 * k, 0.4 * k, 0.1 * k); rotW(a, 'RightArm', F, -0.6 * k); arm('Left', 1.0 * k, 0.8 * k, 0.4 * k); rotW(a, 'Head', R, -0.35 * k); face = 'happy'; }
    if (n === 'skip') { const c = Math.sin(t * 9); rotW(a, 'RightArm', F, (-0.45 + 0.15 * c) * k); rotW(a, 'LeftArm', F, (0.45 - 0.15 * c) * k); face = 'happy'; }
    if (n === 'hit_back') { rotW(a, 'Spine1', R, -0.22 * k); rotW(a, 'Head', UP, 0.35 * k); face = 'surprised'; }
    if (n === 'angry') { arm('Right', 0.5 * k, 1.7 * k, -0.1 * k); arm('Left', 0.5 * k, 1.7 * k, -0.1 * k); face = 'angry'; }
  }
  if (st.cuffed) { arm('Right', 0.5, 0.75, 0.62); arm('Left', 0.5, 0.75, 0.62); }
  if (st.struggle) { rotW(a, 'Spine1', UP, Math.sin(t * 13) * 0.18 * st.struggle); rotW(a, 'Head', R, -0.08 * st.struggle); face = 'scared'; }
  // head: look at target (measured, so it also corrects for the clip's own twist)
  if (a.vrm) a.vrm.update(0);
  { a.bones.Head.updateWorldMatrix(true, false); const hp = V3().setFromMatrixPosition(a.bones.Head.matrixWorld); let tgt = st.look ? st.look.clone() : hp.clone().addScaledVector(F, 3); const LD = st.lookDir || ''; /* v1.54.15 look up / down / left / right / around / side-eye */
    if (!st.look && LD) { if (LD === 'left' || LD === 'right') tgt = hp.clone().addScaledVector(F, 1.2).addScaledVector(R, LD === 'right' ? 3 : -3); else if (LD === 'around') { const q = Math.sin(t * 1.6) * 1.1; tgt = hp.clone().addScaledVector(F, 3 * Math.cos(q)).addScaledVector(R, 3 * Math.sin(q)); } else if (LD === 'side_eye') tgt = hp.clone().addScaledVector(F, 3).addScaledVector(R, 1.4); }
    if (g && g.name === 'look_around') tgt = hp.clone().add(V3(Math.sin(t * 2.2) * 3 * F.z + F.x * 2, 0, -Math.sin(t * 2.2) * 3 * F.x + F.z * 2));
    const hf = faceDir(a); const d = tgt.sub(hp); d.y = 0; d.normalize();
    let ang = Math.atan2(hf.x * d.z - hf.z * d.x, hf.x * d.x + hf.z * d.z); ang = -Math.max(-1.2, Math.min(1.2, ang));
    ang *= 1 - 0.75 * mk; rotW(a, 'Neck', UP, ang * 0.45); rotW(a, 'Head', UP, ang * 0.55);
    if (LD === 'up' || LD === 'roll_eyes') rotW(a, 'Head', R, -0.32 * (1 - mk)); else if (LD === 'down') rotW(a, 'Head', R, 0.42 * (1 - mk)); }
  if (st.talk) rotW(a, 'Head', R, Math.sin(t * 4.1 * AC.speed) * 0.04 * st.talk + em * 0.09 * AC.gest); if (AC.chin) rotW(a, 'Head', R, -AC.chin * 0.9);
  if (st.seatLean && (st.sit || 0) > 0.5) { rotW(a, 'Spine', R, st.seatLean * 0.3); rotW(a, 'Head', R, -st.seatLean * 0.15); } /* v1.54.29 leaning back on the seat */ { const sq = st.sit || 0; if (sq > 0.03 && sq < 0.97 && !st.walk && !st.run && !st.lie && mk < 0.5 && !st.pose) { const L_ = Math.sin(Math.PI * sq); rotW(a, 'Spine1', R, 0.38 * L_); rotW(a, 'Head', R, -0.18 * L_); if (!st.gesture) { arm('Right', 0.25 * L_, 0.35 * L_, 0.2 * L_); arm('Left', 0.25 * L_, 0.35 * L_, 0.2 * L_); } } } /* v1.69.4 3D sitting down / getting up: lean forward over the knees, then straighten */
  { const fg = Math.max(-1, Math.min(1, Number(st.feetGap) || 0)), hg = Math.max(-1, Math.min(1, Number(st.handGap) || 0)), P_ = st.pose && st.pose.w > 0.3 ? st.pose : null; /* v1.54.41 gap between the feet and between the hands (editor sliders) */
    if (fg && (st.walk || 0) + (st.run || 0) < 0.95 && !st.lie && !st.ride && !st.swim && !((st.sit || 0) > 0.05) && mk < 0.5 && !(P_ && (P_.crouch || P_.kneel || P_.sit || P_.legs || P_.jump || P_.anim || P_.kick))) { const th = (fg > 0 ? fg * 0.16 : fg * 0.07) * (1 - mk) * (1 - Math.min(1, (st.walk || 0) + (st.run || 0)));
      rotW(a, 'LeftUpLeg', F, th); rotW(a, 'RightUpLeg', F, -th); rotW(a, 'LeftFoot', F, -th); rotW(a, 'RightFoot', F, th); a.o.position.y -= (a.hipY || 0.9) * (1 - Math.cos(th)); }
    if (hg && !st.lie && !st.cuffed && mk < 0.5) { const th = hg * (hg > 0 ? 0.3 : 0.12) * (1 - mk), busy = g && g.k > 0.3; if (!busy && !(P_ && P_.armB) && !st.carryB) rotW(a, 'LeftArm', F, th); if (!busy && !(P_ && P_.armF) && !st.carryF) rotW(a, 'RightArm', F, -th); } }
  /* v1.80.5 sitting on a seat: the palms lie on the thighs (they hung in the air in front of the body); a move or talking lifts them from there and they come back */
  if (s > 0.02 && !st.floorSit && !st.ride && !st.lie && !st.cuffed && !st.struggle) { const gB = Math.min(1, (st.gesture?.k || 0) * (st.gesture?.name ? 1 : 0) + (st.gesture2?.k || 0)), tl_ = Math.min(1, (st.talk || 0) * 2), pw = st.pose ? Math.min(1, st.pose.w || 0) : 0, fc = st.pose && (st.pose.hands || st.pose.spotF); const sq = s * s * (3 - 2 * s);
    for (const side of ['Right', 'Left']) { const own = st.pose && ((side === 'Right' ? st.pose.armF : st.pose.armB) || fc) ? pw : 0; const wL = sq * (1 - gB) * (1 - tl_ * (side === 'Right' ? 0.9 : a.talkAct ? 0.6 : 0.15)) * (1 - own); if (wL < 0.01) continue; const ub = a.bones[side + 'UpLeg'], lb = a.bones[side + 'Leg'], sb = a.bones[side + 'Arm'], eb = a.bones[side + 'ForeArm'], hb = a.bones[side + 'Hand']; if (!ub || !lb || !sb || !eb || !hb) continue;
      const hp = ub.getWorldPosition(V3()), kp = lb.getWorldPosition(V3()), sp = sb.getWorldPosition(V3()), Lr = sp.distanceTo(eb.getWorldPosition(V3())) + eb.getWorldPosition(V3()).distanceTo(hb.getWorldPosition(V3())); const at = hp.clone().lerp(kp, 0.6).add(V3(0, 0.27 * Lr / 2 + 0.02 * Lr, 0)); const d = at.clone().sub(sp), L = d.length(); if (L > Lr * 0.97) at.copy(sp).addScaledVector(d, (Lr * 0.97) / L);
      reachFace(a, side, { at, hand: 'lap' }, wL, new THREE.Quaternion(), F); } }
  /* v1.80.5 shaking hands: the two right hands meet at one spot between the people */
  for (const g of [st.gesture, st.gesture2]) { if (!g || !/^(handshake|give|receive)$/.test(g.name) || !g.meet || !(g.k > 0.001) || !a.bones.RightArm || !a.bones.RightHand) continue; const sp = a.bones.RightArm.getWorldPosition(V3()), d = g.meet.clone().sub(sp).setY(0).normalize(), Lh = a.bones.RightArm.getWorldPosition(V3()).distanceTo(a.bones.RightForeArm.getWorldPosition(V3())); reachFace(a, 'Right', { at: g.meet.clone().addScaledVector(d, -0.24 * Lh), hand: 'shake' }, g.k, new THREE.Quaternion(), F); orientHand(a, 'Right', [[0, 0.05, 1], g.name === 'handshake' ? [-1, 0, 0] : [-0.3, 1, 0]], d.clone().cross(UP).normalize(), d, new THREE.Quaternion(), g.k); }
  const PZ = st.pose && st.pose.w > 0 ? anim3Pose(st.pose, t) : null; // editor pose
  /* v1.78 a phone at the ear, a cup at the mouth: the hand goes to the right spot of the face and closes round the thing (it used to hang open with the thing stuck to the wrist) */
  let gripG = 0; if (!st.lie && a.bones.Head) for (const g of [st.gesture, st.gesture2]) { if (!g || !(g.k > 0.001) || !HOLDS3[g.name]) continue; const up = g.name === 'phone' ? 1 : sipUp(g.ph ?? 0.5); const q = a.bones.Head.getWorldQuaternion(new THREE.Quaternion()); const [A_, B_] = HOLDS3[g.name]; reachFace(a, 'Right', Object.assign(A_.map((v, i) => B_[i] + (v - B_[i]) * up), { hand: g.name === 'phone' ? 'ears' : 'cup' }), g.k, q, F); if (g.name !== 'phone') rotW(a, 'Head', R, 0.14 * up * g.k); gripG = Math.max(gripG, g.k); }
  const RAISE = []; const HS_ = PZ?.hands === 'mouth' ? 'over_mouth' : PZ?.hands; /* palms over the mouth from the sides */ const FS = PZ ? { Right: FACE3[PZ.spotF] ? PZ.spotF : FACE3[HS_] ? HS_ : null, Left: FACE3[HS_] ? HS_ : null } : null; const hq0 = FS && (FS.Right || FS.Left) && a.bones.Head ? a.bones.Head.getWorldQuaternion(new THREE.Quaternion()) : null;
  if (PZ) { const w_ = PZ.w; const up = (arm) => ((arm.ang ?? 0) * Math.PI / 180) * w_; const bend = (arm) => (1 - Math.max(0.25, Math.min(1, arm.ext ?? 1))) * 1.9 * w_;
    const out = (arm) => arm.back || PZ.open || (arm.ext ?? 1) >= 0.75 || (st.floorSit && (arm.ang ?? 0) < 45); /* v1.54.23 floor sit: low arms rest by the knees, not at the chin */ /* v1.54.15 hands in front of the body (namaste, arms crossed, hands to the face) raise forwards and come in */
    for (const [arm, side, sg] of [[PZ.armF, 'Right', -1], [PZ.armB, 'Left', 1]]) { if (!arm || (hq0 && FS[side])) continue; if ((st.floorSit || (s > 0.5 && !st.ride)) && (arm.ang ?? 0) < 45 && !arm.back && !PZ.hands && !st.gesture) { RAISE.push([side, { knee: true, hand: 'knee' }]); continue; } if (out(arm) && ((arm.ang ?? 0) >= 110 || ((arm.ext ?? 1) < 0.75 && ((arm.ang ?? 0) >= 45 || (arm.ext ?? 1) < 0.5))) && !st.gesture) { RAISE.push([side, { raise: { th: ((arm.ang ?? 0) * Math.PI) / 180, e: Math.max(0.6, Math.min(1, arm.ext ?? 1)) }, hand: (arm.ang ?? 0) >= 110 ? 'raise' : (arm.ang ?? 0) < 45 ? 'hips' : 'shrug' }]); continue; } if (!out(arm) && !PZ.hands && !st.gesture && !st.floorSit && (arm.ang ?? 0) >= 45) { RAISE.push([side, { raise: { th: ((arm.ang ?? 0) * Math.PI) / 180, e: Math.max(0.45, Math.min(1, arm.ext ?? 1)), front: true } }]); continue; } /* v1.54.26 arms in front (thumbs up, OK, count, fist forward): IK forwards along the flat arm's angle */ /* v1.54.24 arms raised high or bent out to the side (hands on hips, shrug): IK along the flat arm's angle, both sides alike */
      if (out(arm)) { rotW(a, side + 'Arm', F, sg * up(arm) * 0.92); rotW(a, side + 'Arm', R, -up(arm) * 0.25); rotW(a, side + 'ForeArm', F, sg * bend(arm)); }
      else { rotW(a, side + 'Arm', R, up(arm) * 0.95); rotW(a, side + 'Arm', UP, -sg * 0.35 * w_); rotW(a, side + 'ForeArm', R, bend(arm) * 0.9); rotW(a, side + 'ForeArm', UP, -sg * 0.5 * bend(arm)); } }
    if (PZ.turn) { rotW(a, 'Neck', UP, -PZ.turn * 0.4 * w_); rotW(a, 'Head', UP, -PZ.turn * 0.55 * w_); } if (PZ.tilt) rotW(a, 'Head', F, PZ.tilt * 0.35 * w_); if (PZ.nod) rotW(a, 'Head', R, PZ.nod * 0.35 * w_); if (PZ.wobble) rotW(a, 'Head', F, Math.sin(t * 9) * 0.16 * PZ.wobble * w_); /* v1.54.15 Indian head wobble */
    if (PZ.lean) rotW(a, 'Spine1', R, -PZ.lean * 0.4 * w_); if (PZ.nod && PZ.lean) rotW(a, 'Spine', R, -PZ.lean * 0.3 * w_); /* v1.54.26 lean forward = negative about R */
    if (PZ.crouch && !PZ.kneel) { const c_ = PZ.crouch * w_, H = a.hipY || 0.9; a.o.position.y -= c_ * H * 0.3; for (const side of ['Left', 'Right']) { rotW(a, side + 'UpLeg', R, 1.15 * c_); rotW(a, side + 'UpLeg', F, (side === 'Left' ? 1 : -1) * 0.18 * c_); rotW(a, side + 'Leg', R, -1.75 * c_); rotW(a, side + 'Foot', R, 0.6 * c_); } rotW(a, 'Spine', R, -0.35 * c_); } /* v1.54.36 crouch: knees forward and a little apart, back leans over them, feet flat */
    if (PZ.kneel) { const c_ = PZ.kneel * w_, H = a.hipY || 0.9; a.o.position.y -= c_ * H * 0.47; rotW(a, 'RightUpLeg', R, 1.45 * c_); rotW(a, 'RightLeg', R, -1.45 * c_); rotW(a, 'LeftUpLeg', R, -0.05 * c_); rotW(a, 'LeftLeg', R, -1.5 * c_); rotW(a, 'LeftFoot', R, -0.6 * c_); } /* v1.54.36 kneel in 3D: one foot planted in front, the other knee on the floor */
    for (const [side, o_] of RAISE) reachFace(a, side, o_, Math.min(1, w_), new THREE.Quaternion(), F);
    if (hq0) for (const side of ['Right', 'Left']) if (FS[side]) { const f3 = FACE3[FS[side]]; reachFace(a, side, Object.assign(FS[side] === 'over_mouth' && side === 'Left' ? [f3[0], f3[1], f3[2] + 0.14] : [...f3], { hand: FS[side] }), Math.min(1, w_), hq0, F); }
    if (PZ.jump) a.o.position.y += PZ.jump * 0.45 * w_; if (PZ.anim && !st.lie && !((st.sit || 0) > 0.3) && !st.floorSit) anim3Body(a, PZ.anim, t, w_, F, R, UP); else if (PZ.anim === 'laugh' || PZ.anim === 'shiver') anim3Body(a, PZ.anim, t, w_, F, R, UP); }
  const CARRY = { Right: st.carryF && !(PZ && PZ.w > 0.5 && PZ.armF) && !(g && g.k > 0.3) && !st.lie ? st.carryF : 0, Left: st.carryB && !(PZ && PZ.w > 0.5 && PZ.armB) && !st.lie ? st.carryB : 0 }; /* v1.54.26 a prop in the hand (3D): forearm up in front, fingers round it */
  for (const side of ['Right', 'Left']) if (CARRY[side]) reachFace(a, side, { raise: { th: ((CARRY[side] > 1 ? 80 : 45) * Math.PI) / 180, e: CARRY[side] > 1 ? 0.92 : 0.5, front: true }, hand: 'grip' }, 1, new THREE.Quaternion(), F);
  for (const b of a._fcAll || []) if (!b._lastQ || b.quaternion.equals(b._lastQ)) b.quaternion.copy(b._baseQ); /* fingers the clip does not move start from rest every frame (no pile-up) */
  { const on = PZ && PZ.w > 0.5, shp = { Right: (on && PZ.handF) || (CARRY.Right || gripG > 0.01 ? 'grip' : null) || (g && g.name === 'point' ? 'point' : null), Left: (on && PZ.handB) || (CARRY.Left ? 'grip' : null) }; /* v1.54.26 finger shapes */
    for (const side of ['Right', 'Left']) if (shp[side]) handShape3(a, side, shp[side], F, on ? Math.min(1, PZ.w) : CARRY[side] ? 1 : gripG > 0.01 && side === 'Right' ? gripG * 0.8 : g.k); }
  for (const b of a._fcAll || []) (b._lastQ ??= new THREE.Quaternion()).copy(b.quaternion);
  // face
  const fe = faceFx(face, PZ); const FB = fe.base; /* v1.54.15 the same face table as the flat characters */ if (fe.tilt) rotW(a, 'Head', F, fe.tilt * 0.3);
  const mouth = Math.max(st.mouth || 0, fe.mouth && !(st.mouth > 0.02) ? fe.mouth * 0.6 : 0); const per = 3.1 + a.id.length * 0.29, q = (t + a.id.length * 1.7) % per; let blink = face === 'sleep' ? 1 : FB === 'happy' ? 0 : q < 0.16 ? 1 - Math.abs(q - 0.08) / 0.08 : 0;
  if (fe.eyes === 'closed') blink = 1; else if (fe.eyes === 'wink') blink = 0.6; else if (fe.eyes === 'wide' || (st.startle || 0) > 0.25) blink = 0; else if (fe.eyes === 'half' || st.lookDir === 'side_eye') blink = Math.max(0.45, blink);
  const said = st.vw != null; /* v1.78 while somebody speaks the lips belong to the words: the mood shows in the eyes and brows only (a scared or happy face held the mouth open and hid the lip sync) */
  if (a.vrm) { const em = a.vrm.expressionManager; const MD = (a._mood ||= moodMorphs(a));
    if (em) { for (const v of VOW) em.setValue(v, 0);
      if (mouth > 0.02 && st.vw != null) { const wd = st.vw || 0, rd = st.vr || 0, o = Math.min(1, mouth * 1.1); em.setValue('aa', o * (1 - 0.6 * Math.max(wd, rd))); em.setValue('ee', o * wd * 0.8); em.setValue('ih', o * wd * 0.4); em.setValue('ou', o * rd * 0.8); em.setValue('oh', o * rd * 0.5); }
      else if (mouth > 0.02) em.setValue(VOW[Math.floor(t * 7.3 + a.id.length) % 5], Math.min(1, mouth * 1.1));
      em.setValue('blink', blink);
      for (const e of ['happy', 'sad', 'angry', 'surprised', 'relaxed']) em.setValue(e, 0);
      const mix = VRM_FACE[face] || VRM_FACE[FB] || {}; const sp_ = said && MD.length > 0; const sc_ = said ? 0.35 : mouth > 0.05 ? 0.55 : 1; for (const [e, v] of Object.entries(mix)) { if (VOW.includes(e)) { if (!said) em.setValue(e, v * sc_); } else em.setValue(e, sp_ ? 0 : v * sc_); } for (const q of MD) q.inf[q.i] = sp_ ? (mix[q.e] || 0) : 0; }
    a.vrm.update(0); }
  for (const f of a.face) { const inf = f.m.morphTargetInfluences; const V = f.vis;
    if (V) { const o = Math.min(1, mouth), wd = st.vw || 0, rd = st.vr || 0; const set = (i, x) => { if (i !== undefined) inf[i] = Math.max(0, Math.min(1, x)); };
      for (const k of ['aa', 'E', 'I', 'O', 'U', 'PP', 'SS', 'fun', 'pk']) set(V[k], 0);
      if (o > 0.02) { set(V.aa, o * (1 - 0.55 * Math.max(wd, rd))); set(V.E, o * wd * 0.75); set(V.I, o * wd * 0.45); set(V.SS, o * wd * wd * 0.4); set(V.O, o * rd * 0.8); set(V.U, o * rd * 0.5); set(V.fun, o * rd * 0.35); }
      else if (st.mouth != null && st.vw != null) set(V.PP, 0.25); // lips together between words
      set(V.jaw, o * 0.45); }
    else if (f.mouth !== undefined) inf[f.mouth] = Math.min(1, mouth * 0.9);
    if (f.smile !== undefined) inf[f.smile] = FB === 'happy' || FB === 'laugh' ? 0.7 : 0.15; if (f.smile2 !== undefined) inf[f.smile2] = FB === 'happy' || FB === 'laugh' ? 0.7 : 0.15; if (f.blink !== undefined) inf[f.blink] = blink; if (f.blink2 !== undefined) inf[f.blink2] = blink; }
  if (a.jaw && !a.face.some((f) => f.mouth !== undefined) && mouth > 0.02) { a.jaw.updateWorldMatrix(true, false); rotW({ bones: { J: a.jaw } }, 'J', R, 0.22 * mouth); }
  a.o.updateMatrixWorld(true);
  { const mk_ = fe.marks; if (mk_.length || a._marks) { const hp = headPos(a); setMarks(a, a.o, mk_, a.o.worldToLocal(hp.clone()), (a.hipY || 0.9) * 0.16, t, 0); } } /* stickers: hearts, ?, !, zzz, tears, sweat, anger */
  if (a._chair?.visible && a.bones.LeftUpLeg && a.bones.LeftLeg && a.bones.RightUpLeg && a.bones.RightLeg) { const kn = (sd) => a.bones[sd + 'Leg'].getWorldPosition(V3()), sd = kn('Left').y <= kn('Right').y ? 'Left' : 'Right', d = kn(sd).sub(a.bones[sd + 'UpLeg'].getWorldPosition(V3())); /* the lower (resting) thigh */ const pq = a._chair.parent.getWorldQuaternion(new THREE.Quaternion()).invert(); d.applyQuaternion(pq); d.y = 0; if (d.lengthSq() > 1e-6) a._chair.rotation.set(0, Math.atan2(d.x, d.z), 0); } /* v1.54.21 the chair faces where the knees point */
  for (const [k, b] of Object.entries(a.bones)) if (b?.quaternion) (a._last[k] ||= new THREE.Quaternion()).copy(b.quaternion);
}
export const headPos = (a) => { const n = a.vrm ? a.vrm.humanoid.getRawBoneNode('head') : a.bones.Head; n.updateWorldMatrix(true, false); return V3().setFromMatrixPosition(n.matrixWorld); };
export const footPos = (a, side = 'Right') => { const n = a.vrm ? a.vrm.humanoid.getRawBoneNode(side.toLowerCase() + 'Foot') : a.bones[side + 'Foot']; n.updateWorldMatrix(true, false); return V3().setFromMatrixPosition(n.matrixWorld); };
// where a thing in the closed hand sits: the middle of the palm, with the direction of the fingers and of the palm
export function palmAt(a, side = 'Right') { const h = a.bones[side + 'Hand'], k = handKids(a, side); if (!h || !k) return null; h.updateWorldMatrix(true, true); const hp = h.getWorldPosition(V3()), m = V3(); for (const b of k.fi) m.add(b.getWorldPosition(V3())); m.divideScalar(k.fi.length); const f = m.clone().sub(hp), len = f.length(); f.normalize(); const t = k.th.getWorldPosition(V3()).sub(hp); const n = (side === 'Right' ? t.clone().cross(f) : f.clone().cross(t)).normalize(); return { pos: hp.addScaledVector(f, len * 0.95), f, n, len }; }
export const handPos = (a, side = 'Right') => { const n = a.vrm ? a.vrm.humanoid.getRawBoneNode(side.toLowerCase() + 'Hand') : a.bones[side + 'Hand']; n.updateWorldMatrix(true, false); return V3().setFromMatrixPosition(n.matrixWorld); };
