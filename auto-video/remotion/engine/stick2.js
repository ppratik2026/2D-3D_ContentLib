// v1.56 "Stickman 2": a slim stickman — big plain round head on a thin neck, small dark oval eyes, a plain T-shirt,
// black hips, long thin legs, big black shoes, black hands with fingers (point, open palm, V, thumbs up …),
// and a big open laughing mouth. Same parts as the other flat actors, so poseFlat animates it (walk, talk, faces, poses).
import * as THREE from 'three';
import { mat, INK, shade, circle, pill, bar, addPattern, patOpt } from './flat.js';
import { lookOf } from './stick.js';

export function createStick2Actor(scene, ch) {
  const L = { ...lookOf(ch) }; const saree = ch.stick_clothes === 'saree' || (L.clothes === 'dress' && L.fem && !(ch.age === 'child' || ch.age === 'baby') && /saree|sari\b/.test(`${ch.look || ''} ${ch.role || ''} ${ch.outfit || ''}`.toLowerCase())); if (saree) L.clothes = 'dress'; /* v1.56.5 saree = dress + pallu */ const kid = ch.age === 'child' || ch.age === 'baby', baby = ch.age === 'baby';
  const H = (baby ? 0.92 : kid ? 1.25 : L.old ? 1.68 : L.fem ? 1.72 : 1.78) * Math.max(0.6, Math.min(1.4, Number(ch.size) || 1));
  // the drawing is made in units of a ~1000 px tall figure and scaled: u = one unit
  const headR = kid ? 150 : 140, neck = kid ? 30 : 42, shirtH = baby ? 170 : kid ? 220 : 290, hipH = 46, legPx = baby ? 170 : kid ? 270 : 380;
  const tot = legPx + 18 + hipH + shirtH + neck + headR * 2; const u = H / tot;
  const thigh = legPx * 0.5 * u, shin = legPx * 0.5 * u, legLen = thigh + shin, lw = 17 * u, ow = 6 * u;
  const hipY = legLen + 14 * u, shTop = hipY + (hipH + shirtH) * u, headY = shTop + (neck + headR - 6) * u, R = headR * u;
  const armU = (baby ? 100 : kid ? 135 : 175) * u, armL = (baby ? 95 : kid ? 125 : 165) * u;
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  const a = { flat: true, stickman: true, stickV: 2, o: root, height: H, hipY, bones: {}, face: [], hasLipSync: true, ch, id: ch.id, H, legLen };
  const seg = (len, z, w = lw) => { const g = new THREE.Group(); g.position.z = z; const m = pill(w, len + w, INK, 0, 0, w / 2); m.position.y = -len / 2; g.add(m); return g; };
  // legs: long thin lines, big shoes with a flat sole
  const mkLeg = (z, x) => { const top = new THREE.Group(); top.position.set(x, hipY, z); top.add(seg(thigh, 0)); const knee = new THREE.Group(); knee.position.y = -thigh; top.add(knee); knee.add(seg(shin, 0.001));
    const end = new THREE.Group(); end.position.y = -shin; knee.add(end); const foot = new THREE.Group(); const sh_ = new THREE.Shape(); sh_.moveTo(-30 * u, 0); sh_.lineTo(62 * u, 0); sh_.quadraticCurveTo(76 * u, 0, 74 * u, 16 * u); sh_.quadraticCurveTo(66 * u, 46 * u, 16 * u, 46 * u); sh_.quadraticCurveTo(-32 * u, 46 * u, -36 * u, 18 * u); sh_.quadraticCurveTo(-37 * u, 0, -30 * u, 0);
      const fm = new THREE.Mesh(new THREE.ShapeGeometry(sh_, 12), mat(INK)); fm.position.y = -18 * u; foot.add(fm); foot.position.set(8 * u, -6 * u, 0.002); end.add(foot); return { top, knee, end }; };
  const legB = mkLeg(-0.04, -26 * u), legF = mkLeg(0.04, 26 * u); body.add(legB.top, legF.top);
  if (L.pants) for (const Lg of [legB, legF]) { const pc = Lg === legB ? shade(L.pants, 0.8) : L.pants; const p_ = pill(lw * 2.6, thigh + lw * 2.4, pc, ow * 0.8, 0.0015, lw * 1.3); p_.position.y = -thigh / 2 + lw * 0.3; Lg.top.add(p_); const q_ = pill(lw * 2.4, shin * 0.88 + lw * 1.4, pc, ow * 0.8, 0.0025, lw * 1.2); q_.position.y = -shin * 0.44 + lw * 0.5; Lg.knee.add(q_); }
  // torso: black hips, then a plain T-shirt / kurta / dress (or nothing: a stick)
  const torso = new THREE.Group(); torso.position.set(0, hipY, 0); body.add(torso);
  { const hp = pill(92 * u, (hipH + 30) * u, L.pants || INK, L.pants ? ow : 0, -0.002, 26 * u); hp.position.y = (hipH / 2 + 4) * u; torso.add(hp); }
  const tee = (col, w0, w1, h_, y0, z) => { const r_ = 34 * u; const S = (o) => { const s = new THREE.Shape(); const a_ = w1 / 2 + o, b_ = w0 / 2 + o, y = y0 - o, Y = y0 + h_ + o; s.moveTo(-a_ + r_ * 0.5, y); s.lineTo(a_ - r_ * 0.5, y); s.quadraticCurveTo(a_, y, a_, y + r_ * 0.5); s.lineTo(b_, Y - r_); s.quadraticCurveTo(b_, Y, b_ - r_, Y); s.lineTo(-b_ + r_, Y); s.quadraticCurveTo(-b_, Y, -b_, Y - r_); s.lineTo(-a_, y + r_ * 0.5); s.quadraticCurveTo(-a_, y, -a_ + r_ * 0.5, y); return s; };
    const g = new THREE.Group(); const ol = new THREE.Mesh(new THREE.ShapeGeometry(S(ow), 10), mat(INK)); ol.position.z = z; const fl = new THREE.Mesh(new THREE.ShapeGeometry(S(0), 10), mat(col)); fl.position.z = z + 0.001; g.add(ol, fl); return g; };
  const sw = kid ? 150 : 178;
  if (L.clothes === 'none') { const st = bar(lw, (hipH + shirtH + 10) * u, INK, -0.001); st.position.y = (hipH + shirtH) * u / 2; torso.add(st); }
  else { const long = L.clothes === 'kurta' ? 70 : 0; { const tg = tee(L.shirt, sw * u, (sw + 10 + long * 0.25) * u, (shirtH + long) * u, (hipH - long) * u, 0.008); torso.add(tg); if (ch.top_pattern && ch.top_pattern !== 'none') { const ink = new THREE.Color(INK); addPattern(tg, ch.top_pattern, sw * u * 0.33, (m) => m.material.color.equals(ink), patOpt(ch, 'top')); } } /* v1.58 shirt pattern on the stickman too */
    if (L.clothes === 'kurta') { const pk = bar(5 * u, 80 * u, shade(L.shirt, 0.7), 0.011); pk.position.set(0, (hipH + shirtH - 50) * u, 0); torso.add(pk); }
    if (L.clothes === 'dress') { const t0 = (sw + 10) / 2, t1 = t0 + (saree ? 46 : 70), hh = saree ? legPx * 0.78 : 150; const S = (o) => new THREE.Shape([new THREE.Vector2((-t0 - o) * u, (6 + o) * u), new THREE.Vector2((t0 + o) * u, (6 + o) * u), new THREE.Vector2((t1 + o) * u, (-hh - o) * u), new THREE.Vector2((-t1 - o) * u, (-hh - o) * u)]);
      const sk = new THREE.Group(); const ln = new THREE.Mesh(new THREE.ShapeGeometry(S(6)), mat(INK)); ln.position.z = -0.002; const fl = new THREE.Mesh(new THREE.ShapeGeometry(S(0)), mat(L.shirt)); sk.add(ln, fl); if (ch.top_pattern && ch.top_pattern !== 'none') addPattern(fl, ch.top_pattern, sw * u * 0.33, null, patOpt(ch, 'top')); sk.position.set(0, hipY + (hipH + 6) * u, 0.045); body.add(sk); a._skirt = sk; a._step = 0.85; } }
  // v1.56.5 saree pallu across the chest, school bag / sling bag
  if (saree) { const pc = shade(L.shirt, 0.6); const pl = pill(64 * u, shirtH * 1.08 * u, pc, ow, 0.013, 12 * u); pl.rotation.z = -0.55; pl.position.set(-sw * 0.06 * u, (hipH + shirtH * 0.52) * u, 0); torso.add(pl); const bd = bar(9 * u, shirtH * 1.02 * u, '#f2c230', 0.0135); bd.rotation.z = -0.55; bd.position.set(-sw * 0.06 * u + 20 * u, (hipH + shirtH * 0.52) * u + 12 * u, 0); torso.add(bd); }
  { const bagT = ch.bag || 'none', bagC = /^#[0-9a-f]{6}$/i.test(ch.bag_color || '') ? ch.bag_color : '#6b3e22';
    if (bagT === 'backpack') { const bp = pill(118 * u, shirtH * 0.72 * u, bagC, ow, -0.012, 30 * u); bp.position.set(-(sw / 2 + 34) * u, (hipH + shirtH * 0.5) * u, 0); torso.add(bp); const sp = bar(14 * u, shirtH * 0.62 * u, shade(bagC, 0.72), 0.0125); sp.position.set(-sw * 0.16 * u, (hipH + shirtH * 0.62) * u, 0); torso.add(sp); }
    if (bagT === 'sling' || bagT === 'purse') { const st = bar(12 * u, shirtH * 1.1 * u, shade(bagC, 0.72), 0.0125); st.rotation.z = 0.6; st.position.set(0, (hipH + shirtH * 0.5) * u, 0); torso.add(st); const bg = pill(96 * u, 74 * u, bagC, ow, 0.0128, 14 * u); bg.position.set(-(sw / 2 - 6) * u, (hipH + 30) * u, 0); torso.add(bg); } }
  // arms: thin lines with black hands; finger shapes for gestures
  const mkArm = (z) => { const top = new THREE.Group(); top.position.z = z; top.add(seg(armU, 0)); const knee = new THREE.Group(); knee.position.y = -armU; top.add(knee); knee.add(seg(armL, 0.001));
    const end = new THREE.Group(); end.position.y = -armL; knee.add(end); const hand = new THREE.Mesh(new THREE.CircleGeometry(30 * u, 20), mat(INK)); hand.position.set(0, -14 * u, 0.002); end.add(hand);
    const fing = (len, ang, x = 0, wd = 19) => { len *= 1.45; const g = new THREE.Group(); g.rotation.z = ang; g.position.set(x * 1.4 * u, -22 * u, 0.003); const f = pill(wd * u, len * u, INK, 0, 0, wd * u / 2); f.position.y = -len * u / 2; g.add(f); return g; };
    const palm = new THREE.Group(); [-0.5, -0.17, 0.17, 0.5].forEach((an, i) => palm.add(fing(i === 0 || i === 3 ? 34 : 42, an, (i - 1.5) * 7))); palm.add(fing(28, 1.3, 10));
    const point = new THREE.Group(); point.add(fing(60, -0.12, 14, 19), fing(26, 1.25, 12)); { const kn = new THREE.Mesh(new THREE.CircleGeometry(40 * u, 18), mat(INK)); kn.scale.set(1, 1.12, 1); kn.position.set(-10 * u, -26 * u, 0.0025); point.add(kn); for (let i = 0; i < 3; i++) { const l_ = bar(22 * u, 4 * u, '#6a6a70', 0.004); l_.position.set(-22 * u, (-10 - i * 13) * u, 0); point.add(l_); } }
    const thumb = new THREE.Group(); thumb.add(fing(34, 0, 0, 20));
    const two = new THREE.Group(); two.add(fing(46, -0.22), fing(46, 0.22), fing(26, 1.2)); const three = new THREE.Group(); three.add(fing(42, -0.32), fing(46, 0), fing(42, 0.32), fing(26, 1.2));
    const ok = new THREE.Group(); { const ring = new THREE.Mesh(new THREE.TorusGeometry(18 * u, 7 * u, 6, 16), mat(INK)); ring.position.set(-20 * u, -40 * u, 0.003); ok.add(ring, fing(36, 0.1), fing(38, 0.4), fing(34, 0.7)); }
    const stop = new THREE.Group(); [-0.38, -0.13, 0.13, 0.38].forEach((an, i) => stop.add(fing(i === 0 || i === 3 ? 38 : 46, an, (i - 1.5) * 7))); stop.add(fing(30, 1.3, 10));
    const relax = new THREE.Group(); [-0.42, -0.14, 0.14, 0.42].forEach((an, i) => relax.add(fing(i === 0 || i === 3 ? 30 : 36, an, (i - 1.5) * 6.5))); relax.add(fing(26, -1.05, -10)); /* v1.56.2 resting hand: all five fingers shown, spread a little */
    const arm = { top, knee, end, hand, hands: {} }; for (const [n, g] of Object.entries({ palm, point, thumb, two, three, ok, stop, relax })) { g.visible = false; end.add(g); arm.hands[n] = g; } return arm; };
  const armB = mkArm(-0.05), armF = mkArm(0.06); const shY = shTop - 26 * u; const shX = (sw / 2 - 13) * u; armB.top.position.set(-shX, shY, -0.05); armF.top.position.set(shX, shY, 0.06); body.add(armB.top, armF.top);
  { const nk = bar(lw, (neck + 30) * u, INK, -0.003); nk.position.set(0, shTop + neck * u / 2, 0.07); body.add(nk); }
  // head and face
  const head = new THREE.Group(); head.position.set(0, headY, 0.08); body.add(head); const back = new THREE.Group(); head.add(back); const face = new THREE.Group(); face.position.z = 0.03; head.add(face);
  head.add(circle(R, L.skin, 7 * u, 0));
  const ex = 38 * u, eyeY = 18 * u; const eyes = [], lids = [];
  for (const dx of [-ex, ex]) { const e = new THREE.Mesh(new THREE.CircleGeometry(1, 20), mat(INK)); e.scale.set(13 * u, 21 * u, 1); e.position.set(dx, eyeY, 0.004); face.add(e); eyes.push(e);
    const hl = new THREE.Mesh(new THREE.CircleGeometry(0.28, 10), mat('#ffffff')); hl.position.set(0.25, 0.35, 0.001); e.add(hl); /* a small shine in the eye */
    const ls_ = new THREE.Shape(); ls_.absellipse(0, 0, 16 * u, 24 * u, 0, Math.PI * 2, false); const lid = new THREE.Mesh(new THREE.ShapeGeometry(ls_, 20), mat(L.skin)); lid.position.set(dx, 0, 0.006); lid.scale.y = 0.01; face.add(lid); lids.push(lid);
    const shut = new THREE.Group(); const arc = new THREE.Mesh(new THREE.TorusGeometry(17 * u, 6 * u, 6, 18, Math.PI * 0.9), mat(INK)); arc.rotation.z = Math.PI * 0.05; shut.add(arc); for (const [ax, an] of [[-18, 2.6], [-13, 2.2]]) { const l_ = bar(14 * u, 5 * u, INK, 0); l_.position.set((dx > 0 ? -ax : ax) * 1.15 * u, 8 * u, 0); l_.rotation.z = dx > 0 ? Math.PI - an : an; shut.add(l_); } shut.visible = false; face.add(shut); lid.userData.shut = shut; } /* closed eyes: ^ ^ with lashes */
  const brows = [-ex, ex].map((dx) => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.TorusGeometry(20 * u, 5.5 * u, 5, 14, Math.PI * 0.5), mat(INK)); b.rotation.z = Math.PI * 0.25; b.position.y = -16 * u; g.add(b); g.position.set(dx, 50 * u, 0.007); face.add(g); return g; });
  const cheeks = [-ex * 1.7, ex * 1.7].map((dx) => { const c = new THREE.Mesh(new THREE.CircleGeometry(14 * u, 16), new THREE.MeshBasicMaterial({ color: 0xff8a9a, transparent: true, opacity: 0, depthWrite: false })); c.material.userData.outlineParameters = { visible: false }; c.scale.y = 0.6; c.position.set(dx, -12 * u, 0.004); c.visible = false; face.add(c); return c; });
  const bags = new THREE.Group(); bags.visible = false; face.add(bags); for (const dx of [-ex, ex]) { const b = new THREE.Mesh(new THREE.TorusGeometry(14 * u, 2.5 * u, 4, 12, Math.PI * 0.7), mat('#8a8a8a')); b.rotation.z = Math.PI * 1.15; b.position.set(dx, -10 * u, 0.005); bags.add(b); }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(30 * u, 6.5 * u, 5, 20, Math.PI * 0.75), mat(INK)); smile.position.set(0, -24 * u, 0.006); face.add(smile);
  const smileNeutral = bar(34 * u, 7 * u, INK, 0.006); smileNeutral.position.set(0, -40 * u, 0); face.add(smileNeutral);
  { const m_ = new THREE.Mesh(new THREE.BufferGeometry(), mat(INK)); m_.position.set(0, -40 * u, 0.0065); face.add(m_); a._mouthC = { m: m_, w: 30 * u, h: 16 * u, th: 7 * u, built: null, u }; } /* one mouth line that bends from a frown to a smile */
  // open mouth: a "D" (flat top, round bottom) with teeth and a tongue
  const mouthO = new THREE.Group(); mouthO.position.set(0, -34 * u, 0.006); face.add(mouthO); { const mR = 50 * u; const D = (r) => { const s = new THREE.Shape(); s.moveTo(-r, 0); s.lineTo(r, 0); s.absarc(0, 0, r, 0, -Math.PI, true); return s; };
    const ol = new THREE.Mesh(new THREE.ShapeGeometry(D(mR + 5 * u), 20), mat(INK)); const in_ = new THREE.Mesh(new THREE.ShapeGeometry(D(mR), 20), mat('#7a1b1b')); in_.position.z = 0.001; const te = bar(mR * 1.7, 9 * u, '#ffffff', 0.002); te.position.y = -5 * u; const tg = new THREE.Mesh(new THREE.CircleGeometry(mR * 0.55, 18), mat('#e8667a')); tg.scale.y = 0.55; tg.position.set(4 * u, -mR * 0.68, 0.0015); mouthO.add(ol, in_, te, tg); mouthO.position.y += mR * 0.35; }
  const fxMat = (c) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c), transparent: true, opacity: 0.92 }); m.userData.outlineParameters = { visible: false }; return m; };
  const drop = (r, c) => { const s = new THREE.Shape(); s.moveTo(0, r * 1.9); s.quadraticCurveTo(r * 1.05, r * 0.2, r * 0.9, -r * 0.3); s.absarc(0, -r * 0.3, r * 0.9, 0, Math.PI, true); s.quadraticCurveTo(-r * 1.05, r * 0.2, 0, r * 1.9); return new THREE.Mesh(new THREE.ShapeGeometry(s, 12), fxMat(c)); };
  const tears = [-ex, ex].map((dx) => { const d = drop(9 * u, '#6fc3ff'); d.position.set(dx, -10 * u, 0.009); d.visible = false; face.add(d); return d; });
  const sweat = drop(14 * u, '#8fd3ff'); sweat.position.set(R * 0.8, R * 0.55, 0.03); sweat.visible = false; head.add(sweat);
  const anger = new THREE.Group(); for (let i = 0; i < 4; i++) { const v = bar(28 * u, 7 * u, '#e0242c', 0); v.rotation.z = (i * Math.PI) / 2 + Math.PI / 4; v.position.set(Math.cos((i * Math.PI) / 2) * 10 * u, Math.sin((i * Math.PI) / 2) * 10 * u, 0); anger.add(v); } anger.position.set(R * 0.7, R * 0.85, 0.035); anger.visible = false; head.add(anger);
  // hair / hats
  const hairTop = new THREE.Group(), hairLine = new THREE.Group(); hairTop.position.z = 0.02; head.add(hairTop, hairLine);
  const cap = (c, sy, y0) => { const g = new THREE.Group(); const o_ = new THREE.Mesh(new THREE.CircleGeometry(R + 6 * u, 32, 0, Math.PI), mat(INK)); o_.position.z = -0.001; const f_ = new THREE.Mesh(new THREE.CircleGeometry(R + 1 * u, 32, 0, Math.PI), mat(c)); g.add(o_, f_); g.scale.y = sy; g.position.y = y0; return g; };
  if (L.hair !== 'bald' && L.hat === 'none') { hairTop.add(cap(L.hairC, 0.45, R * 0.56));
    if (L.hair === 'bun') { const b_ = circle(40 * u, L.hairC, ow, -0.03); b_.position.set(-R * 0.62, R * 0.82, 0); head.add(b_); }
    if (L.hair === 'long' || L.hair === 'ponytail') { const lb = pill(R * 2.05, R * 2.2, L.hairC, ow, -0.06, R * 0.7); lb.position.set(-8 * u, headY - R * 0.35, 0); body.add(lb); a._longHair = lb; }
    if (L.hair === 'spiky') for (let i = -2; i <= 2; i++) { const sp = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-20 * u, 0), new THREE.Vector2(20 * u, 0), new THREE.Vector2(0, 44 * u)])), mat(L.hairC)); sp.position.set(i * 40 * u, R * 0.9 - Math.abs(i) * 16 * u, 0.001); sp.rotation.z = -i * 0.3; hairTop.add(sp); } }
  if (L.hat === 'cap') { hairTop.add(cap(L.hatC, 0.78, R * 0.42)); const br = pill(150 * u, 30 * u, L.hatC, ow, 0.004, 15 * u); br.position.set(100 * u, R * 0.42, 0); hairTop.add(br); a._brim = { m: br, x: 100 * u, y: R * 0.42, fy: R * 0.48 }; }
  if (L.hat === 'helmet') { hairTop.add(cap(L.hatC, 0.86, R * 0.3)); const br = pill(R * 2.2, 22 * u, L.hatC, ow, 0.004, 10 * u); br.position.set(0, R * 0.3, 0); hairTop.add(br); }
  if (L.hat === 'beanie') { hairTop.add(cap(L.hatC, 0.8, R * 0.34)); const band = pill(R * 2.1, 40 * u, shade(L.hatC, 0.85), ow, 0.004, 16 * u); band.position.set(0, R * 0.38, 0); hairTop.add(band); const pom = circle(24 * u, shade(L.hatC, 1.05), ow, -0.002); pom.position.set(0, R * 1.08, 0); hairTop.add(pom); }
  if (L.hat === 'turban') { for (const [y, w_, sc_] of [[0.42, 2.1, 0.95], [0.66, 1.95, 1.08], [0.88, 1.6, 0.94]]) { const f_ = pill(R * w_, R * 0.36, shade(L.hatC, sc_), ow, 0.001 + y * 0.001, R * 0.18); f_.position.set(0, R * y, 0); f_.rotation.z = (y - 0.66) * 0.25; hairTop.add(f_); } }
  if (L.hat === 'topi') { const tp = pill(R * 1.6, R * 0.5, L.hatC, ow, 0.002, R * 0.08); tp.position.set(0, R * 0.82, 0); hairTop.add(tp); }
  { const gl = ch.glasses && ch.glasses !== 'none' ? ch.glasses : null; if (gl) { const G_ = new THREE.Group(); G_.position.z = 0.009; for (const dx of [-ex, ex]) { if (gl === 'sunglasses') { const s_ = pill(62 * u, 44 * u, '#111118', 0, 0.003, 18 * u); s_.position.set(dx, eyeY, 0); G_.add(s_); } else { const r_ = new THREE.Mesh(new THREE.TorusGeometry(27 * u, 3.6 * u, 6, 24), mat(INK)); if (gl === 'square') r_.scale.y = 0.85; r_.position.set(dx, eyeY, 0.003); G_.add(r_); } }
      const br = bar(ex * 2 - 52 * u, 4 * u, INK, 0.003); br.position.set(0, eyeY + 4 * u, 0); G_.add(br); face.add(G_); a._glasses = G_; } }
  { const bk = ch.beard || 'auto'; if (bk === 'mustache' || bk === 'beard' || (bk === 'auto' && L.old && !L.fem)) { const mc = L.old ? '#9a9aa0' : L.hairC; if (bk === 'beard') { const R_ = R + 1 * u, y0 = -R * 0.6, a0 = Math.asin(y0 / R_); const sh_ = new THREE.Shape(); sh_.moveTo(R_ * Math.cos(a0), y0); sh_.absarc(0, 0, R_, a0, Math.PI - a0, true); sh_.lineTo(R_ * Math.cos(a0), y0); const bd = new THREE.Mesh(new THREE.ShapeGeometry(sh_, 24), mat(mc)); bd.position.set(0, 0, 0.025); back.add(bd); a._beard = bd; }
      const M_ = new THREE.Group(); for (const sx of [-1, 1]) { const m_ = new THREE.Mesh(new THREE.CircleGeometry(24 * u, 18, 0, Math.PI), mat(mc)); m_.scale.set(1.1, 0.5, 1); m_.rotation.z = sx * 0.25; m_.position.set(sx * 20 * u, 0, 0); M_.add(m_); } M_.position.set(0, -18 * u, 0.008); face.add(M_); a._must = M_; } }
  if (ch.bindi === 'yes' || (ch.bindi !== 'no' && saree) || (ch.bindi !== 'no' && L.fem && !kid && L.clothes === 'dress' && /saree|sari\b/.test(`${ch.look || ''} ${ch.role || ''}`.toLowerCase()))) { const bi = new THREE.Mesh(new THREE.CircleGeometry(7 * u, 12), mat('#d61f26')); bi.position.set(0, 50 * u, 0.008); face.add(bi); a._bindi = bi; }
  const backHair = new THREE.Group(); backHair.visible = false; head.add(backHair); if (L.hat !== 'none' || L.hair !== 'bald') { const bh = cap(L.hat !== 'none' ? L.hatC : L.hairC, 0.6, R * 0.4 + 1 * u); bh.position.z = 0.04; backHair.add(bh); }
  const deco = new THREE.Group(); torso.add(deco);
  a._stick = !kid && ((L.old && ch.stick !== 'none') || ch.stick === 'yes'); a._keepTop = true;
  const mk = (parent, x, y) => { const g = new THREE.Group(); g.position.set(x, y, 0); parent.add(g); return g; };
  a.bones.Head = mk(head, 0, 0); a.bones.RightHand = armF.end; a.bones.LeftHand = armB.end; a.bones.RightFoot = legF.end; a.bones.LeftFoot = legB.end; a.bones.Hips = mk(body, 0, hipY);
  a._torsoBox = { x: (sw / 2 + 10) * u, y0: hipY - 10 * u, y1: shTop + 10 * u }; /* v1.56.3 a resting hand over the shirt hides its fingers (no tangle) */
  const mouthOv = new THREE.Group(); mouthOv.position.set(0, -40 * u, 0.006); mouthOv.visible = false; face.add(mouthOv); { const o_ = new THREE.Mesh(new THREE.CircleGeometry(30 * u, 24), mat(INK)); o_.scale.set(1, 1.15, 1); const i_ = new THREE.Mesh(new THREE.CircleGeometry(24 * u, 24), mat('#7a1b1b')); i_.scale.set(1, 1.15, 1); i_.position.z = 0.001; const tg = new THREE.Mesh(new THREE.CircleGeometry(14 * u, 16), mat('#e8667a')); tg.scale.y = 0.55; tg.position.set(0, -16 * u, 0.002); mouthOv.add(o_, i_, tg); } /* v1.56.3 O mouth (fear / shock / anger) */
  a.parts = { cheeks, tears, sweat, anger, deco, root, body, head, face, back, backHair, hairTop, hairLine, eyes, lids, brows, smile, smileNeutral, mouthO, mouthOv, bags, armF, armB, legF, legB, torso, shoulderF: armF.top.position.clone(), shoulderB: armB.top.position.clone(), armU, armL, chestY: shY, headY, headR: R, thigh, shin, k: H / 1.72,
    humanG: true, fx: { eyeX: ex, eyeY, lidY: eyeY + 24 * u, lidDrop: 24 * u, browY: 50 * u, browUp: 9 * u, browBase: 0, smileY: -24 * u, frownY: -52 * u, look: 7 * u, shift: 40 * u, mouthShift: 18 * u },
    smileUp: Math.PI * 1.125, smileDown: Math.PI * 0.125, bodyColors: [L.skin, L.shirt, shade(L.shirt, 0.8)] };
  a.materials = []; root.traverse((o) => { if (o.isMesh) a.materials.push({ m: o.material, base: o.material.color.clone() }); });
  scene.add(root); return a;
}
