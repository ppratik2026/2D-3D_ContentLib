// v1.55 "Stickman" characters: a big round white head with a thick outline, big eyes, a shirt (or dress / kurta / none),
// thin black arms and legs, round black hands and shoes, caps / hair / glasses / moustache.
// Same parts as the flat and bean actors, so poseFlat (IK arms, gestures, faces, sitting, turns) animates them;
// poseFlat gives them the human walk (hip / knee curves of a real walk, feet planted on the ground).
import * as THREE from 'three';
import { hash, mat, INK, shade, rrect, circle, pill, bar } from './flat.js';
import { createStick2Actor } from './stick2.js';

const SHIRTS = ['#d9433b', '#3f78c9', '#3f9b5a', '#f39c32', '#7a4fb3', '#2f8f8f', '#e67ab4', '#c0583f', '#f2c230'];
export function lookOf(ch) {
  const r = `${ch.role || ''} ${ch.name || ''} ${ch.look || ''}`.toLowerCase(); const h = hash(ch.id + 'stick'); const fem = ch.gender === 'female';
  const shirt = /^#[0-9a-f]{6}$/i.test(ch.top_color || '') ? ch.top_color : SHIRTS[Math.floor(h * SHIRTS.length)];
  const pants = ch.stick_pants === 'yes' || (ch.stick_pants !== 'no_force' && ch.bottom_pattern && ch.bottom_pattern !== 'none') ? (/^#[0-9a-f]{6}$/i.test(ch.bottom_color || '') ? ch.bottom_color : '#2f3a4f') : null; /* thin stick legs unless trousers are asked for */
  const clothes = ch.stick_clothes && ch.stick_clothes !== 'auto' ? ch.stick_clothes : /kurta|pajama|pyjama/.test(r) || ch.outfit === 'kurta' ? 'kurta' : /saree|sari\b|dress|frock|lehenga/.test(r) || (fem && ch.outfit !== 'plain') ? 'dress' : 'shirt';
  let hat = ch.hat && ch.hat !== 'auto' ? ch.hat : /\bcap\b|sport|player|coach/.test(r) ? 'cap' : /pagdi|pagri|turban|sardar|\bsingh\b/.test(r) ? 'turban' : /\btopi\b|\bneta\b|sarpanch/.test(r) ? 'topi' : /beanie|woollen|winter/.test(r) ? 'beanie' : 'none';
  if (!['cap', 'beanie', 'turban', 'topi', 'helmet', 'safa', 'ribbon'].includes(hat)) hat = 'none'; /* v1.67 safa (wedding turban), hair ribbon */
  const hatC = /^#[0-9a-f]{6}$/i.test(ch.hat_color || '') ? ch.hat_color : { cap: '#222226', beanie: '#e2452f', turban: '#f08c1a', topi: '#f7f5ee', helmet: '#f2c230', safa: '#e8a317', ribbon: '#e53950' }[hat];
  const old = ch.age === 'old'; const hs = ch.hair_style && ch.hair_style !== 'auto' ? ch.hair_style : fem ? (h > 0.5 ? 'long' : 'bun') : /bald|ganja/.test(r) ? 'bald' : h > 0.55 ? 'short' : 'bald';
  const hairC = /^#[0-9a-f]{6}$/i.test(ch.hair_color || '') ? ch.hair_color : old ? '#d9d9de' : '#1c1612';
  const skin = /^#[0-9a-f]{6}$/i.test(ch.stick_skin || '') ? ch.stick_skin : '#ffffff';
  return { shirt, pants, clothes, hat, hatC, hair: hs, hairC, skin, old, fem };
}

export function createStickActor(scene, ch) {
  return createStick2Actor(scene, ch); /* v1.56.2 only one Stickman look now (the slim one); the old look below is no longer used */
  const L = lookOf(ch); const kid = ch.age === 'child' || ch.age === 'baby', baby = ch.age === 'baby';
  const H = (baby ? 0.9 : kid ? 1.22 : L.old ? 1.62 : L.fem ? 1.66 : 1.72) * Math.max(0.6, Math.min(1.4, Number(ch.size) || 1)); const k = H / 1.72;
  // the drawing is made in "sample pixels" (336 tall) and scaled: u = one pixel
  const legPx = kid ? 100 : 126, bodyPx = kid ? 76 : 88, headPx = kid ? 64 : 60; const tot = legPx + bodyPx + 62 + headPx; const u = H / tot;
  const thigh = legPx * 0.508 * u, shin = legPx * 0.492 * u, legLen = thigh + shin, lw = 8 * u, ow = 4 * u;
  const hipY = legLen + 9 * u, shTop = hipY + bodyPx * u, headY = shTop + 62 * u * (kid ? 0.95 : 1), headR = headPx * u; const armU = (kid ? 46 : 58) * u, armL = (kid ? 42 : 54) * u;
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  const a = { flat: true, stickman: true, o: root, height: H, hipY, bones: {}, face: [], hasLipSync: true, ch, id: ch.id, H, legLen }; a._lw = lw; /* v1.71 limb line width (soft limbs) */
  const seg = (len, z) => { const g = new THREE.Group(); g.position.z = z; const m = bar(lw, len + lw, INK, 0); m.position.y = -len / 2; g.add(m); return g; };
  // legs (thin black lines, oval shoes)
  const mkLeg = (z, x) => { const top = new THREE.Group(); top.position.set(x, hipY, z); top.add(seg(thigh, 0)); const knee = new THREE.Group(); knee.position.y = -thigh; top.add(knee); knee.add(seg(shin, 0.001));
    const end = new THREE.Group(); end.position.y = -shin; knee.add(end); const foot = new THREE.Group(); const fm = new THREE.Mesh(new THREE.CircleGeometry(1, 24), mat(INK)); fm.scale.set(15 * u, 8 * u, 1); fm.position.x = 4 * u; foot.add(fm); foot.position.set(5 * u, -2 * u, 0.002); end.add(foot); return { top, knee, end }; };
  const legB = mkLeg(-0.04, -8 * u), legF = mkLeg(0.04, 8 * u); body.add(legB.top, legF.top);
  if (L.pants) for (const Lg of [legB, legF]) { const pc = Lg === legB ? shade(L.pants, 0.8) : L.pants; const p_ = pill(lw * 2.4, thigh + lw * 2.2, pc, ow * 0.8, 0.0015, lw * 1.2); p_.position.y = -thigh / 2 + lw * 0.3; Lg.top.add(p_); const q_ = pill(lw * 2.3, shin * 0.86 + lw * 1.4, pc, ow * 0.8, 0.0025, lw * 1.15); q_.position.y = -shin * 0.43 + lw * 0.5; Lg.knee.add(q_); } /* optional trousers over the stick legs */
  // torso: shirt / kurta / dress, or just a stick
  const torso = new THREE.Group(); torso.position.set(0, hipY, 0); body.add(torso); const bodyH = bodyPx * u;
  { const st = bar(lw, bodyH + lw, INK, -0.001); st.position.y = bodyH / 2; torso.add(st); } /* the body stick (seen when there is no shirt) */
  if (L.clothes !== 'none') { const long = L.clothes === 'kurta' ? 30 * u : 0; const sh = pill(72 * u, bodyH + 10 * u + long, L.shirt, ow, 0.01, 12 * u); sh.position.y = bodyH / 2 - 6 * u - long / 2; torso.add(sh);
    if (L.clothes === 'kurta') { const pk = bar(3 * u, 34 * u, shade(L.shirt, 0.7), 0.012); pk.position.set(8 * u, bodyH - 22 * u, 0); torso.add(pk); }
    if (L.clothes === 'dress') { const s_ = new THREE.Shape([new THREE.Vector2(-34 * u, 0), new THREE.Vector2(34 * u, 0), new THREE.Vector2(52 * u, -58 * u), new THREE.Vector2(-52 * u, -58 * u)]); const o_ = new THREE.Shape([new THREE.Vector2(-36 * u, 2 * u), new THREE.Vector2(36 * u, 2 * u), new THREE.Vector2(56 * u, -61 * u), new THREE.Vector2(-56 * u, -61 * u)]);
      const sk = new THREE.Group(); const ln = new THREE.Mesh(new THREE.ShapeGeometry(o_), mat(INK)); ln.position.z = -0.002; const fl = new THREE.Mesh(new THREE.ShapeGeometry(s_), mat(L.shirt)); sk.add(ln, fl); sk.position.set(0, hipY + 4 * u, 0.045); body.add(sk); a._skirt = sk; a._step = 0.85; } }
  // arms: upper arm with a sleeve, forearm, round hand
  const mkArm = (z, sleeveC) => { const top = new THREE.Group(); top.position.z = z; top.add(seg(armU, 0)); const knee = new THREE.Group(); knee.position.y = -armU; top.add(knee); knee.add(seg(armL, 0.001));
    const end = new THREE.Group(); end.position.y = -armL; knee.add(end); const hand = new THREE.Mesh(new THREE.CircleGeometry(9 * u, 18), mat(INK)); hand.position.z = 0.002; end.add(hand);
    if (sleeveC) { const s_ = pill(26 * u, 30 * u, sleeveC, ow, 0.004, 6 * u); s_.position.y = -11 * u; top.add(s_); } return { top, knee, end }; };
  const slv = L.clothes === 'none' ? null : L.shirt; const armB = mkArm(-0.05, slv && shade(slv, 0.85)), armF = mkArm(0.06, slv); const shY = shTop - 10 * u;
  armB.top.position.set(-26 * u, shY, -0.05); armF.top.position.set(26 * u, shY, 0.06); body.add(armB.top, armF.top);
  // head
  const head = new THREE.Group(); head.position.set(0, headY, 0.08); body.add(head);
  const back = new THREE.Group(); head.add(back); const face = new THREE.Group(); face.position.z = 0.03; head.add(face);
  const skull = circle(headR, L.skin, 5 * u, 0); head.add(skull);
  { const ear = new THREE.Group(); const el_ = new THREE.Mesh(new THREE.CircleGeometry(1, 20), mat(INK)); el_.scale.set(12 * u, 16 * u, 1); const ef = new THREE.Mesh(new THREE.CircleGeometry(1, 20), mat(L.skin)); ef.scale.set(8.5 * u, 12.5 * u, 1); ef.position.z = 0.001; ear.add(el_, ef); ear.position.set(-56 * u, 6 * u, -0.004); back.add(ear); a._ear = ear; } /* ear on the back side (side view only) */
  // eyes: big white ovals with a dark outline; the pupils (P.eyes) move with the look
  const eyes = [], lids = []; const ex = 18 * u, eyeY = -2 * u;
  for (const dx of [-ex, ex]) { const w_ = new THREE.Group(); const ol = new THREE.Mesh(new THREE.CircleGeometry(1, 24), mat(INK)); ol.scale.set(15.5 * u, 18.5 * u, 1); const wf = new THREE.Mesh(new THREE.CircleGeometry(1, 24), mat('#ffffff')); wf.scale.set(12 * u, 15 * u, 1); wf.position.z = 0.001; w_.add(ol, wf); w_.position.set(dx, eyeY, 0.002); face.add(w_);
    const e = new THREE.Mesh(new THREE.CircleGeometry(6.5 * u, 16), mat(INK)); e.position.set(dx, eyeY - 2 * u, 0.004); face.add(e); eyes.push(e);
    const ls_ = new THREE.Shape(); ls_.absellipse(0, 0, 12.4 * u, 15.4 * u, 0, Math.PI * 2, false); const lid = new THREE.Mesh(new THREE.ShapeGeometry(ls_, 24), mat('#ffffff')); lid.position.set(dx, 0, 0.006); lid.scale.y = 0.01; /* poseFlat scales it down from the top (a blink) */ face.add(lid); lids.push(lid);
    const shut = new THREE.Mesh(new THREE.TorusGeometry(10 * u, 1.8 * u, 6, 16, Math.PI * 0.85), mat(INK)); shut.visible = false; face.add(shut); lid.userData.shut = shut; }
  const brows = [-ex, ex].map((dx) => { const b = bar(22 * u, 4.5 * u, INK, 0.007); b.position.set(dx, 26 * u, 0); face.add(b); return b; });
  const cheeks = [-ex * 1.7, ex * 1.7].map((dx) => { const c = new THREE.Mesh(new THREE.CircleGeometry(8 * u, 16), new THREE.MeshBasicMaterial({ color: 0xff7a8a, transparent: true, opacity: 0, depthWrite: false })); c.material.userData.outlineParameters = { visible: false }; c.scale.y = 0.6; c.position.set(dx, -22 * u, 0.004); c.visible = false; face.add(c); return c; });
  const bags = new THREE.Group(); bags.visible = false; face.add(bags); for (const dx of [-ex, ex]) { const b = new THREE.Mesh(new THREE.TorusGeometry(9 * u, 1.4 * u, 4, 12, Math.PI * 0.7), mat('#8a8a8a')); b.rotation.z = Math.PI * 1.15; b.position.set(dx, -20 * u, 0.005); bags.add(b); }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(10 * u, 2.2 * u, 5, 16, Math.PI * 0.7), mat(INK)); smile.position.set(0, -35 * u, 0.006); face.add(smile);
  const smileNeutral = bar(16 * u, 4 * u, INK, 0.006); smileNeutral.position.set(0, -37 * u, 0); face.add(smileNeutral);
  { const m_ = new THREE.Mesh(new THREE.BufferGeometry(), mat(INK)); m_.position.set(0, -36 * u, 0.0065); face.add(m_); a._mouthC = { m: m_, w: 13 * u, h: 9 * u, th: 4.4 * u, built: null, u }; } /* v1.55.1 one mouth line that bends smoothly from a frown to a smile */
  const mouthO = new THREE.Group(); mouthO.position.set(0, -39 * u, 0.006); face.add(mouthO); mouthO.add(new THREE.Mesh(new THREE.CircleGeometry(8 * u, 18), mat('#2b1414'))); { const tg = new THREE.Mesh(new THREE.CircleGeometry(4.5 * u, 12), mat('#e05a6a')); tg.position.set(0, -3 * u, 0.001); mouthO.add(tg); }
  /* no nose: stickmen have none */
  const fxMat = (c) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c), transparent: true, opacity: 0.92 }); m.userData.outlineParameters = { visible: false }; return m; };
  const drop = (r, c) => { const s = new THREE.Shape(); s.moveTo(0, r * 1.9); s.quadraticCurveTo(r * 1.05, r * 0.2, r * 0.9, -r * 0.3); s.absarc(0, -r * 0.3, r * 0.9, 0, Math.PI, true); s.quadraticCurveTo(-r * 1.05, r * 0.2, 0, r * 1.9); return new THREE.Mesh(new THREE.ShapeGeometry(s, 12), fxMat(c)); };
  const tears = [-ex, ex].map((dx) => { const d = drop(5 * u, '#6fc3ff'); d.position.set(dx, -16 * u, 0.009); d.visible = false; face.add(d); return d; });
  const sweat = drop(8 * u, '#8fd3ff'); sweat.position.set(headR * 0.8, headR * 0.55, 0.03); sweat.visible = false; head.add(sweat);
  const anger = new THREE.Group(); for (let i = 0; i < 4; i++) { const v = bar(16 * u, 4 * u, '#e0242c', 0); v.rotation.z = (i * Math.PI) / 2 + Math.PI / 4; v.position.set(Math.cos((i * Math.PI) / 2) * 6 * u, Math.sin((i * Math.PI) / 2) * 6 * u, 0); anger.add(v); } anger.position.set(headR * 0.7, headR * 0.85, 0.035); anger.visible = false; head.add(anger);
  // hair / hats (front parts in hairTop; the back view shows backHair)
  const hairTop = new THREE.Group(), hairLine = new THREE.Group(); hairTop.position.z = 0.02; head.add(hairTop, hairLine);
  const cap = (c, sy, y0) => { const g = new THREE.Group(); const o_ = new THREE.Mesh(new THREE.CircleGeometry(headR + 5 * u, 32, 0, Math.PI), mat(INK)); o_.position.z = -0.001; const f_ = new THREE.Mesh(new THREE.CircleGeometry(headR + 1 * u, 32, 0, Math.PI), mat(c)); g.add(o_, f_); g.scale.y = sy; g.position.y = y0; return g; };
  if (L.hair !== 'bald' && L.hat === 'none') { hairTop.add(cap(L.hairC, 0.5, headR * 0.5 + 2 * u));
    if (L.hair === 'bun') { const b_ = circle(18 * u, L.hairC, ow, -0.03); b_.position.set(-40 * u, 50 * u, 0); head.add(b_); }
    if (L.hair === 'long' || L.hair === 'ponytail') { const lb = pill(headR * 2.05, headR * 2.3, L.hairC, ow, -0.06, headR * 0.7); lb.position.set(-6 * u, headY - headR * 0.35, 0); body.add(lb); a._longHair = lb; }
    if (L.hair === 'spiky') for (let i = -2; i <= 2; i++) { const sp = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-9 * u, 0), new THREE.Vector2(9 * u, 0), new THREE.Vector2(0, 20 * u)])), mat(L.hairC)); sp.position.set(i * 18 * u, headR * 0.86 - Math.abs(i) * 7 * u, 0.001); sp.rotation.z = -i * 0.3; hairTop.add(sp); } }
  if (L.hat === 'cap') { hairTop.add(cap(L.hatC, 0.92, headR * 0.08 + 1 * u)); const br = pill(76 * u, 18 * u, L.hatC, ow, 0.004, 9 * u); br.position.set(52 * u, -8 * u, 0); hairTop.add(br); a._brim = { m: br, x: 52 * u, y: -8 * u, fy: 22 * u }; const bt = new THREE.Mesh(new THREE.CircleGeometry(6 * u, 12), mat(L.hatC)); bt.position.set(0, headR + 2 * u, 0.003); hairTop.add(bt); }
  if (L.hat === 'helmet') { hairTop.add(cap(L.hatC, 0.9, headR * 0.1 + 1 * u)); const br = pill(headR * 2.2, 10 * u, L.hatC, ow, 0.004, 5 * u); br.position.set(0, 4 * u, 0); hairTop.add(br); }
  if (L.hat === 'beanie') { hairTop.add(cap(L.hatC, 0.85, headR * 0.15 + 1 * u)); const band = pill(headR * 2.12, 20 * u, shade(L.hatC, 0.85), ow, 0.004, 8 * u); band.position.set(0, 12 * u, 0); hairTop.add(band); const pom = circle(11 * u, shade(L.hatC, 1.05), ow, -0.002); pom.position.set(0, headR * 0.98, 0); hairTop.add(pom); }
  if (L.hat === 'turban') { for (const [y, w_, sc_] of [[0.3, 2.1, 0.95], [0.58, 1.95, 1.08], [0.84, 1.6, 0.94]]) { const f_ = pill(headR * w_, headR * 0.42, shade(L.hatC, sc_), ow, 0.001 + y * 0.001, headR * 0.2); f_.position.set(0, headR * y, 0); f_.rotation.z = (y - 0.58) * 0.25; hairTop.add(f_); } }
  if (L.hat === 'topi') { const tp = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-headR * 0.85, 0), new THREE.Vector2(headR * 0.85, 0), new THREE.Vector2(headR * 0.6, headR * 0.42), new THREE.Vector2(-headR * 0.75, headR * 0.36)])), mat(L.hatC)); tp.position.set(0, headR * 0.6, 0.002); hairTop.add(tp); const tl = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-headR * 0.9, -ow), new THREE.Vector2(headR * 0.9, -ow), new THREE.Vector2(headR * 0.64, headR * 0.45), new THREE.Vector2(-headR * 0.79, headR * 0.39)])), mat(INK)); tl.position.set(0, headR * 0.6, 0.001); hairTop.add(tl); }
  { const gl = ch.glasses && ch.glasses !== 'none' ? ch.glasses : null; if (gl) { const G_ = new THREE.Group(); G_.position.z = 0.009; for (const dx of [-ex, ex]) { if (gl === 'sunglasses') { const s_ = pill(30 * u, 22 * u, '#111118', 0, 0.003, 8 * u); s_.position.set(dx, eyeY, 0); G_.add(s_); } else { const r_ = new THREE.Mesh(new THREE.TorusGeometry(15 * u, 2.2 * u, 6, 24), mat(INK)); if (gl === 'square') r_.scale.y = 0.85; r_.position.set(dx, eyeY, 0.003); G_.add(r_); } }
      const br = bar(ex * 2 - 28 * u, 3 * u, INK, 0.003); br.position.set(0, eyeY + 2 * u, 0); G_.add(br); face.add(G_); a._glasses = G_; } }
  { const bk = ch.beard || 'auto'; if (bk === 'mustache' || bk === 'beard' || (bk === 'auto' && L.old && !L.fem)) { const mc = L.old ? '#9a9aa0' : L.hairC; if (bk === 'beard') { const R_ = headR + 1 * u, y0 = -46 * u, a0 = Math.asin(y0 / R_); const sh_ = new THREE.Shape(); sh_.moveTo(R_ * Math.cos(a0), y0); sh_.absarc(0, 0, R_, a0, Math.PI - a0, true); sh_.lineTo(R_ * Math.cos(a0), y0); const bd = new THREE.Mesh(new THREE.ShapeGeometry(sh_, 24), mat(mc)); bd.position.set(0, 0, 0.025); back.add(bd); a._beard = bd; } /* a chin beard below the mouth */
      const M_ = new THREE.Group(); for (const sx of [-1, 1]) { const m_ = new THREE.Mesh(new THREE.CircleGeometry(12 * u, 18, 0, Math.PI), mat(mc)); m_.scale.set(1.1, 0.55, 1); m_.rotation.z = sx * 0.25; m_.position.set(sx * 10 * u, 0, 0); M_.add(m_); } M_.position.set(0, -28 * u, 0.008); face.add(M_); a._must = M_; } }
  if (ch.bindi === 'yes' || (ch.bindi !== 'no' && L.fem && !kid && L.clothes === 'dress' && /saree|sari\b/.test(`${ch.look || ''} ${ch.role || ''}`.toLowerCase()))) { const bi = new THREE.Mesh(new THREE.CircleGeometry(3.5 * u, 12), mat('#d61f26')); bi.position.set(0, 18 * u, 0.008); face.add(bi); a._bindi = bi; }
  const backHair = new THREE.Group(); backHair.visible = false; head.add(backHair); if (L.hat !== 'none' || L.hair !== 'bald') { const bh = cap(L.hat !== 'none' ? L.hatC : L.hairC, 0.6, headR * 0.4 + 1 * u); bh.position.z = 0.04; backHair.add(bh); }
  const deco = new THREE.Group(); torso.add(deco);
  a._stick = !kid && ((L.old && ch.stick !== 'none') || ch.stick === 'yes'); /* walking stick for dadi / dada */
  a._keepTop = true; /* old men keep their caps and hair */
  const mk = (parent, x, y) => { const g = new THREE.Group(); g.position.set(x, y, 0); parent.add(g); return g; };
  a.bones.Head = mk(head, 0, 0); a.bones.RightHand = armF.end; a.bones.LeftHand = armB.end; a.bones.RightFoot = legF.end; a.bones.LeftFoot = legB.end; a.bones.Hips = mk(body, 0, hipY);
  a.parts = { cheeks, tears, sweat, anger, deco, root, body, head, face, back, backHair, hairTop, hairLine, eyes, lids, brows, smile, smileNeutral, mouthO, bags, armF, armB, legF, legB, torso, shoulderF: armF.top.position.clone(), shoulderB: armB.top.position.clone(), armU, armL, chestY: shY, headY, headR, thigh, shin, k,
    humanG: true, fx: { eyeX: ex, eyeY, lidY: eyeY + 15.2 * u, lidDrop: 15.2 * u, browY: 26 * u, browUp: 6 * u, browBase: 0, smileY: -33 * u, frownY: -41 * u, look: 3.5 * u, shift: 9 * u, mouthShift: 4 * u },
    smileUp: Math.PI * 1.15, smileDown: Math.PI * 0.15, bodyColors: [L.skin, L.shirt, shade(L.shirt, 0.8)] };
  a.materials = []; root.traverse((o) => { if (o.isMesh) a.materials.push({ m: o.material, base: o.material.color.clone() }); });
  scene.add(root); return a;
}
