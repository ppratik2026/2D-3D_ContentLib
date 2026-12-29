// Pose keyframes from the timeline editor (v1.21): hold a body pose for a while, blended in and out.
// tl.edits.poses = [{ scene, char, at, dur, armF: {ang (deg, 0 = down … 180 = up), ext 0–1} | null, armB, turn, tilt, nod (−1…1), lean (−1…1), jump, crouch (0–1),
//                     facing: ''|'left'|'right'|'front'|'back', emotion, mouth (0–1), eyes: ''|'closed'|'wide'|'wink' }]
// v1.26: when is an editor item active? linked to a dialogue line (o.line) → while that line is spoken; else scene start + at … + dur
export function spanOf(tl, sc, o) { if (o && o.line) { const l = (tl.lines || []).find((x) => x.key === o.line); if (l) return [l.start + (Number(o.lead) || 0), Math.max(l.start + 0.4, l.end + (Number(o.tail) || 0))]; }
  const t0 = sc.start + (Number(o?.at) || 0); return [t0, t0 + Math.max(0.3, Number(o?.dur) || 2)]; }
export function poseAt(tl, sc, id, t) { let best = null;
  for (const p of [...(tl.edits?.posesTaken ? [] : tl.poses || []), ...(tl.edits?.poses || [])]) { if (p.scene !== sc.index || p.char !== id) continue; const [t0, t1] = spanOf(tl, sc, p); if (t < t0 || t >= t1) continue;
    const e = p.blend === 'snap' ? Math.min(0.06, (t1 - t0) / 3) : p.blend === 'slow' ? (t1 - t0) / 2.2 : p.sit === 'floor' ? Math.min(0.85, (t1 - t0) / 3) : p.anim && /^(bhangra|thumka|garba|disco)$/.test(p.anim) ? Math.min(0.6, (t1 - t0) / 3) : Math.min(0.35, (t1 - t0) / 3); /* v1.74 sitting down on the floor / starting a dance takes longer */ const k = Math.min(1, (t - t0) / e, (t1 - t) / e); const w = k * k * (3 - 2 * k); let wa = w; if (t - t0 < e * 1.6) { const q = Math.min(1, (t - t0) / (e * 1.6)); wa = q < 0.25 ? -0.12 * Math.sin((Math.PI * q) / 0.25) : (() => { const x = (q - 0.25) / 0.75 - 1; return 1 + 2.70158 * x * x * x + 1.70158 * x * x; })(); } /* v1.31 anticipation (small move back) + overshoot (a bit past, then settle) */
    best = { ...p, w, wa, _t0: t0, _d: t1 - t0 }; }
  return best && best.anim ? gagPose(best, t) : best; }
// v1.56.4 auto acting: a strong line picks a comic pose by itself (laugh → laugh and point, fear → shiver, anger with "!" → angry point …).
// Only when the scene has no pose of that person at that moment; the line's own feeling stays on the face. Off with life.stAuto = 0.
export function autoPoseOf(line) { if (!line || !line.char || line.char === 'narrator') return null; const tx = `${line.hinglish || ''} ${line.english || ''} ${line.hindi || ''}`.toLowerCase(); const em = String(line.emotion || '').toLowerCase(); const bang = /!/.test(tx); const h = ((Number(line.id) || 0) * 7919) % 10;
  if (/\b(ha ?ha|haha+|hehe+|lol)\b|😂|🤣|हाहा/.test(tx) || em === 'laugh') return h % 2 ? 'laugh_bend' : 'laugh_point';
  if (/sharma|blush|शरमा/.test(tx) || em === 'shy') return 'shy_head';
  if (em === 'scared') return bang || h < 6 ? 'shiver' : 'scared';
  if (em === 'surprised' && bang) return h < 5 ? 'head_hold_shock' : 'shocked';
  if (em === 'angry' && bang) return h < 6 ? 'angry_stomp_point' : 'angry_fist';
  return null; }
export function autoPoseAt(line, t) { const k_ = autoPoseOf(line); if (!k_ || line.start == null || line.end == null) return null; if (t < line.start - 0.1 || t > line.end + 0.25) return null; const q = Math.min(1, (t - line.start + 0.1) / 0.4, (line.end + 0.25 - t) / 0.45); if (q <= 0) return null; const w = q * q * (3 - 2 * q); const { label, emotion, ...v } = POSE_PRESETS[k_]; return { ...v, ...(/laugh/.test(k_) ? { emotion } : {}), w, wa: w, _t0: line.start - 0.1, _d: line.end - line.start + 0.35, _auto: k_ }; }
// v1.54.54 comedy timing poses: the body changes in steps while the pose lasts
export const DT_SNAP = 0.85; /* double take: the snap back comes this long after the start */
function gagPose(p, t) { const d = t - p._t0, sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  if (p.anim === 'doubletake') { if (d < 0.45) return { ...p, turn: 0, emotion: 'neutral' }; /* 1. sees it, nothing registers */
    if (d < DT_SNAP - 0.05) { const q = sm((d - 0.45) / 0.18); return { ...p, turn: -0.9 * q, nod: 0.1 * q, emotion: 'neutral', eyes: '' }; } /* 2. looks away, calm */
    const q = sm((d - DT_SNAP + 0.05) / 0.08), s_ = Math.exp(-(d - DT_SNAP) * 6); /* 3. SNAP back: eyes wide, jolt, hands up */
    return { ...p, turn: -0.9 + 1.25 * q, lean: -0.45 * q, jump: 0.35 * s_, browUp: 1, mouth: 0.85, eyes: 'wide', emotion: 'shocked', tilt: Math.sin(d * 40) * 0.15 * s_, armF: { ang: 100, ext: 0.6 }, armB: { ang: 100, ext: 0.6 }, hands: 'cheeks', handF: 'palm', handB: 'palm' }; }
  if (p.anim === 'idea') { const up = sm(d / 0.25); return { ...p, jump: (p.jump || 0) * Math.exp(-d * 4) * up, armF: { ang: 30 + 105 * up, ext: 0.85 } }; }
  if (p.anim === 'awkward') { const c = Math.floor(d / 1.1) % 3; return { ...p, turn: c === 0 ? -0.6 : c === 1 ? 0.6 : 0, eyes: (d % 1.1) > 0.95 ? 'closed' : 'half', tilt: Math.sin(d * 1.4) * 0.08 }; }
  if (p.anim === 'facepalm') { const q = sm((d - 0.3) / 0.35); return { ...p, armF: { ang: 20 + 140 * q, ext: 0.35 + 0.5 * (1 - q) }, nod: 0.35 * q, w: p.w }; }
  return p; }
export const POSE_PRESETS = {
  hands_up: { label: '🙌 Both hands up', armF: { ang: 142, ext: 1 }, armB: { ang: 142, ext: 1, back: true } },
  wave_high: { label: '👋 One hand up', armF: { ang: 145, ext: 1 } },
  point: { label: '👉 Point forward', armF: { ang: 90, ext: 1 } },
  victory: { label: '🏆 Victory', armF: { ang: 140, ext: 0.95 }, armB: { ang: 140, ext: 0.95, back: true }, emotion: 'happy', mouth: 0.4, jump: 0.5 },
  shrug: { label: '🤷 Shrug', open: true, armF: { ang: 60, ext: 0.55 }, armB: { ang: 60, ext: 0.55, back: true }, tilt: 0.4, emotion: 'neutral' },
  head_hand: { spotF: 'head', label: '🤦 Hand on head', armF: { ang: 165, ext: 0.45 }, tilt: 0.3, emotion: 'worried' },
  chin: { spotF: 'chin', label: '🤔 Hand on chin', armF: { ang: 130, ext: 0.4 }, tilt: -0.25, emotion: 'neutral' },
  arms_open: { label: '🤗 Arms open', armF: { ang: 75, ext: 1 }, armB: { ang: 75, ext: 1, back: true }, emotion: 'happy' },
  smile: { label: '😊 Big smile', emotion: 'happy' },
  shout: { label: '😱 Shout / scream', emotion: 'scared', mouth: 1, lean: -0.3 },
  eyes_closed: { label: '😌 Eyes closed', eyes: 'closed' },
  wink: { label: '😉 Wink', eyes: 'wink', emotion: 'happy' },
  look_left: { label: '👈 Look left', turn: -1 },
  look_right: { label: '👉 Look right', turn: 1 },
  turn_back: { label: '🔙 Turn back', facing: 'back' },
  face_front: { label: '🧍 Face the camera', facing: 'front' },
  jump: { label: '⤴ Jump', jump: 1, armF: { ang: 145, ext: 1 }, armB: { ang: 145, ext: 1, back: true } },
  crouch: { label: '⤵ Crouch / duck', crouch: 1 },
  lean_back: { label: '↩ Lean back (shock)', lean: -0.8, emotion: 'surprised', mouth: 0.6 },
  bow: { label: '🙇 Bow', nod: 1, lean: 0.6 },
  spin: { label: '🔄 Spin around (360°)', spin: true },
  turn_right: { label: '↪ Turn right (90°)', rot: 90 },
  turn_left: { label: '↩ Turn left (270°)', rot: 270 },
  cry: { label: '😢 Cry (tears)', emotion: 'sad', tears: 1, browTilt: -0.8 },
  nervous: { label: '😰 Nervous (sweat)', emotion: 'worried', sweat: 1, browTilt: -0.5 },
  shy: { label: '☺️ Shy (blush)', emotion: 'happy', blush: 1, nod: 0.25, turn: -0.4 },
  furious: { label: '😡 Furious (anger mark)', emotion: 'angry', anger: 1, browTilt: 1, mouth: 0.5 },
  doubt: { label: '🤨 Doubt (one brow up)', browOne: 1, tilt: 0.2 },
  think_up: { spotF: 'chin', label: '💭 Thinking (look up)', armF: { ang: 130, ext: 0.4 }, browUp: 0.6, turn: 0.3 },
  // v1.54.14 more body poses
  surrender: { label: '🙌 Surrender (hands up high)', armF: { ang: 148, ext: 0.8 }, armB: { ang: 148, ext: 0.8, back: true }, emotion: 'scared', browTilt: -0.4 },
  hands_hips: { label: '🦸 Hands on hips', open: true, armF: { ang: 28, ext: 0.42 }, armB: { ang: 28, ext: 0.42 }, lean: -0.1 },
  arms_crossed: { hands: 'cross', label: '🙅 Arms crossed', armF: { ang: 88, ext: 0.3 }, armB: { ang: 88, ext: 0.3 }, tilt: -0.1 },
  namaste: { hands: 'namaste', label: '🙏 Namaste / folded hands', armF: { ang: 100, ext: 0.32 }, armB: { ang: 100, ext: 0.32 }, nod: 0.25, emotion: 'happy' },
  stop_hand: { label: '✋ Stop! (palm out)', armF: { ang: 105, ext: 0.78 }, browTilt: 0.5 },
  salute: { spotF: 'brow', label: '🫡 Salute', armF: { ang: 158, ext: 0.42 }, facing: 'front' },
  cover_face: { hands: 'cover_face', label: '🙈 Cover the face', armF: { ang: 150, ext: 0.33 }, armB: { ang: 150, ext: 0.33 }, nod: 0.35, emotion: 'sad' },
  call_out: { spotF: 'mouth', label: '📣 Call out (hand at mouth)', armF: { ang: 128, ext: 0.42 }, mouth: 0.8, lean: -0.1 },
  dance: { label: '💃 Dance pose', armF: { ang: 155, ext: 0.9 }, armB: { ang: 55, ext: 0.8, back: true }, tilt: 0.25, emotion: 'happy', mouth: 0.3 },
  stretch: { label: '🙆 Stretch / yawn', armF: { ang: 158, ext: 1 }, armB: { ang: 158, ext: 1, back: true }, eyes: 'closed', mouth: 0.7, lean: -0.15 },
  kneel: { label: '🧎 Kneel', kneel: 1, crouch: 1, nod: 0.2, facing: 'right' },
  hold_belly: { hands: 'belly', label: '🤰 Hold the belly (hungry / pain)', armF: { ang: 60, ext: 0.3 }, armB: { ang: 60, ext: 0.3 }, lean: 0.3, emotion: 'worried', browTilt: -0.5 },
  // v1.54.14 emotion poses (face + body together)
  angry_fist: { label: '👊 Angry (fist up)', armF: { ang: 125, ext: 0.75 }, armB: { ang: 25, ext: 0.5 }, emotion: 'angry', anger: 1, browTilt: 1, mouth: 0.5, lean: 0.15 },
  scared: { hands: 'palms_out', label: '😨 Scared (step back)', armF: { ang: 118, ext: 0.45 }, armB: { ang: 118, ext: 0.45 }, lean: -0.5, crouch: 0.3, emotion: 'scared', sweat: 1, mouth: 0.6 },
  shocked: { hands: 'cheeks', label: '😲 Shocked', armF: { ang: 108, ext: 0.6 }, armB: { ang: 108, ext: 0.6 }, lean: -0.45, emotion: 'surprised', mouth: 0.85, browUp: 1 },
  sad_down: { label: '😞 Sad (head down)', armF: { ang: 8, ext: 1 }, armB: { ang: 8, ext: 1 }, nod: 0.6, lean: 0.25, emotion: 'sad', browTilt: -0.7 },
  laugh_big: { hands: 'belly', label: '😂 Laughing hard', armF: { ang: 55, ext: 0.35 }, armB: { ang: 55, ext: 0.35 }, lean: -0.25, emotion: 'laugh', mouth: 0.8, eyes: 'closed' },
  proud: { label: '😎 Proud', open: true, armF: { ang: 28, ext: 0.42 }, armB: { ang: 28, ext: 0.42 }, lean: -0.2, tilt: -0.2, emotion: 'happy' },
  confused: { spotF: 'head', label: '😕 Confused (scratch head)', armF: { ang: 165, ext: 0.42 }, tilt: 0.45, browOne: 1, emotion: 'worried' },
  in_love: { hands: 'heart', label: '🥰 In love', armF: { ang: 95, ext: 0.33 }, armB: { ang: 95, ext: 0.33 }, blush: 1, tilt: 0.3, emotion: 'happy' },
  bored: { spotF: 'chin', label: '🥱 Bored', armF: { ang: 130, ext: 0.4 }, tilt: 0.35, emotion: 'bored', browUp: -0.3 },
  excited: { label: '🤩 Excited', armF: { ang: 150, ext: 0.9 }, armB: { ang: 150, ext: 0.9, back: true }, jump: 0.6, emotion: 'happy', mouth: 0.6 },
  begging: { hands: 'beg', label: '🥺 Begging / sorry', armF: { ang: 95, ext: 0.7 }, armB: { ang: 95, ext: 0.7 }, crouch: 0.5, emotion: 'sad', browTilt: -0.8 },
  disgust: { label: '🤢 Disgust', armF: { ang: 100, ext: 0.7 }, turn: -0.5, lean: -0.2, emotion: 'disgust', browOne: 1 },
  embarrassed: { spotF: 'head', label: '😅 Embarrassed', armF: { ang: 165, ext: 0.42 }, blush: 1, sweat: 1, emotion: 'happy', nod: 0.2 },
  determined: { label: '💪 Determined', armF: { ang: 95, ext: 0.45 }, emotion: 'determined', browTilt: 0.6, facing: 'front' },
  sleepy: { label: '😴 Sleepy', eyes: 'closed', nod: 0.5, lean: 0.15, emotion: 'sleepy' },
  worried: { hands: 'clasp', label: '😟 Worried', armF: { ang: 100, ext: 0.32 }, armB: { ang: 100, ext: 0.32 }, emotion: 'worried', browTilt: -0.6, sweat: 0.6 },
  // v1.54.15 Indian everyday poses
  pranam: { label: '🙇 Pranam (touch feet)', armF: { ang: 15, ext: 1 }, lean: 1.4, nod: 0.6, crouch: 0.35, emotion: 'happy' },
  blessing: { label: '🤚 Blessing (aashirwad)', armF: { ang: 118, ext: 0.85 }, emotion: 'happy', eyes: 'half', tilt: 0.1 },
  ear_hold: { hands: 'ears', label: '👂 Hold the ears (sorry)', armF: { ang: 150, ext: 0.36 }, armB: { ang: 150, ext: 0.36 }, emotion: 'sad', browTilt: -0.8, nod: 0.2, crouch: 0.2 },
  head_wobble: { label: '🙂 Head wobble (haan ji)', wobble: 1, emotion: 'happy' },
  scold: { label: '☝ Scold (finger up)', armF: { ang: 135, ext: 0.9 }, emotion: 'angry', browTilt: 0.8, lean: 0.15, mouth: 0.4, wobble: 0.6 },
  shh: { spotF: 'mouth', label: '🤫 Shh (finger on lips)', armF: { ang: 122, ext: 0.36 }, eyes: 'half', browOne: 0.6 },
  thumbs_up: { label: '👍 Thumbs up / all good', armF: { ang: 92, ext: 0.55 }, emotion: 'happy', mouth: 0.2 },
  // v1.54.20 fingers
  ok_sign: { label: '👌 OK sign', armF: { ang: 110, ext: 0.55 }, emotion: 'happy', handF: 'ok' },
  v_sign: { label: '✌ V sign (victory / peace)', armF: { ang: 140, ext: 0.75 }, emotion: 'happy', handF: 'two' },
  count_one: { label: '☝ Count: one', armF: { ang: 125, ext: 0.6 }, handF: 'point', emotion: 'neutral' },
  count_two: { label: '✌ Count: two', armF: { ang: 125, ext: 0.6 }, handF: 'two', emotion: 'neutral' },
  count_three: { label: '🤟 Count: three', armF: { ang: 125, ext: 0.6 }, handF: 'three', emotion: 'neutral' },
  // v1.54.20 sitting (a stool comes with the chair ones in 2D)
  sit_think: { label: '🪑 Sit and think', sit: 'chair', spotF: 'chin', emotion: 'neutral', tilt: -0.15 },
  sit_cross_legs: { label: '🪑 Sit, one leg over the other', sit: 'chair', legs: 'cross', open: true, armF: { ang: 28, ext: 0.42 }, lean: -0.1, emotion: 'proud' },
  sit_cry: { label: '🪑 Sit and cry (head down)', sit: 'chair', hands: 'cover_face', armF: { ang: 150, ext: 0.33 }, armB: { ang: 150, ext: 0.33 }, nod: 0.4, emotion: 'cry' },
  sit_floor: { label: '🧘 Sit on the floor (cross-legged)', sit: 'floor', armF: { ang: 20, ext: 0.7 }, armB: { ang: 20, ext: 0.7 }, emotion: 'happy' },
  // v1.54.20 moving poses (they repeat while the pose lasts)
  clap_loop: { label: '👏 Clapping', anim: 'clap', hands: 'clasp', armF: { ang: 95, ext: 0.4 }, armB: { ang: 95, ext: 0.4 }, emotion: 'happy', mouth: 0.3 },
  wave_bye: { label: '👋 Wave bye-bye', anim: 'bye', armF: { ang: 150, ext: 0.85 }, handF: 'stop', emotion: 'happy' },
  jump_joy: { label: '🥳 Jump for joy', anim: 'jump', armF: { ang: 150, ext: 0.95 }, armB: { ang: 150, ext: 0.95, back: true }, handF: 'fist', handB: 'fist', emotion: 'excited' },
  stomp: { label: '😤 Stamp the feet (tantrum)', anim: 'stomp', armF: { ang: 20, ext: 0.6 }, armB: { ang: 20, ext: 0.6 }, handF: 'fist', handB: 'fist', emotion: 'furious' },
  head_shake_dizzy: { label: '😵 Hold the head, swaying (dizzy)', anim: 'sway', hands: 'ears', armF: { ang: 150, ext: 0.36 }, armB: { ang: 150, ext: 0.36 }, emotion: 'confused', eyes: 'half' },
  // v1.73 dances (they repeat while the pose lasts)
  dance_bhangra: { label: '🕺 Dance: Bhangra (arms up, bounce)', anim: 'bhangra', armF: { ang: 160, ext: 0.95 }, armB: { ang: 160, ext: 0.95, back: true }, handF: 'point', handB: 'point', emotion: 'excited', mouth: 0.4 },
  dance_thumka: { label: '💃 Dance: Thumka (hip jerk)', anim: 'thumka', armF: { ang: 150, ext: 0.8 }, armB: { ang: 40, ext: 0.4 }, emotion: 'happy', tilt: 0.12 },
  dance_garba: { label: '🪔 Dance: Garba (clap and step)', anim: 'garba', hands: 'clasp', armF: { ang: 120, ext: 0.45 }, armB: { ang: 120, ext: 0.45 }, emotion: 'happy', mouth: 0.3 },
  dance_disco: { label: '🕺 Dance: Disco point (up, down)', anim: 'disco', armF: { ang: 150, ext: 1 }, handF: 'point', emotion: 'proud' },
  // v1.73 more sitting
  sit_knees_up: { label: '🧎 Sit on the floor, knees up (back to the wall)', sit: 'floor', legs: 'knees', armF: { ang: 45, ext: 0.75 }, armB: { ang: 45, ext: 0.75 }, lean: -0.12, emotion: 'neutral' },
  sit_sad_floor: { label: '😞 Sit on the floor, head on the knees (sad)', sit: 'floor', legs: 'knees', armF: { ang: 70, ext: 0.55 }, armB: { ang: 70, ext: 0.55 }, lean: 0.35, nod: 0.5, emotion: 'sad' },
  // v1.54.20 face details
  tongue_out: { label: '😛 Tongue out (tease)', emotion: 'tongue_out', tilt: 0.2 },
  puff_cheeks: { label: '😤 Puffed cheeks (sulking)', emotion: 'puff_cheeks', armF: { ang: 88, ext: 0.3 }, armB: { ang: 88, ext: 0.3 }, hands: 'cross' },
  // v1.54.31 detailed scripts: bend and point, lean in, shake the head, serious, look down, watch (face only)
  bend_point: { label: '🔍 Bend down and point', lean: 0.9, crouch: 0.55, nod: 0.35, armF: { ang: 45, ext: 1 }, handF: 'point', emotion: 'serious' },
  lean_in: { label: '🧐 Lean in, look closely', lean: 0.45, nod: 0.25, browTilt: 0.4, emotion: 'serious' },
  head_shake: { label: '🙅 Shake the head (no)', wobble: 1, emotion: 'worried', browTilt: -0.3 },
  serious: { label: '😐 Serious, standing tall', lean: -0.08, browTilt: 0.5, emotion: 'serious' },
  look_down: { label: '👇 Look down', nod: 0.45, emotion: 'neutral' },
  watch: { label: '👀 Watch / react (face only)' },
  // v1.54.54 comedy timing: these change over time (see gagPose)
  double_take: { label: '🔁 Double take (look, look away, snap back!)', anim: 'doubletake', emotion: 'neutral' },
  idea: { label: '💡 Got an idea! (bulb)', anim: 'idea', armF: { ang: 135, ext: 0.85 }, handF: 'point', emotion: 'idea', jump: 0.25 },
  awkward: { label: '🦗 Awkward silence (blink, look around)', anim: 'awkward', hands: 'clasp', armF: { ang: 70, ext: 0.4 }, armB: { ang: 70, ext: 0.4 }, emotion: 'awkward' },
  facepalm: { label: '🤦 Facepalm (slow)', anim: 'facepalm', spotF: 'brow', armF: { ang: 160, ext: 0.35 }, handF: 'palm', nod: 0.35, emotion: 'gloomy' },
  // v1.78 reactions to an important line
  hand_mouth: { label: '🫢 Hand on the mouth (bad news)', hands: 'mouth', armF: { ang: 122, ext: 0.38 }, armB: { ang: 122, ext: 0.38 }, handF: 'palm', handB: 'palm', lean: -0.12, browUp: 0.6, browTilt: -0.7, eyes: 'wide', emotion: 'worried' },
  scared_face: { label: '😱 Scared (hands on the cheeks)', hands: 'cheeks', armF: { ang: 118, ext: 0.5 }, armB: { ang: 118, ext: 0.5 }, lean: -0.4, crouch: 0.2, browUp: 0.8, eyes: 'wide', emotion: 'scared', sweat: 1, mouth: 0.6 },
  step_back: { label: '😧 Shrinks back', hands: 'clasp', armF: { ang: 100, ext: 0.5 }, armB: { ang: 100, ext: 0.5 }, handF: 'palm', handB: 'palm', lean: -0.35, browTilt: -0.5, emotion: 'worried' },
  // v1.56.3 comic poses (made for the Stickman, work for every 2D style)
  laugh_point: { label: '🤣 Laugh and point at someone', anim: 'laugh', armF: { ang: 92, ext: 1 }, handF: 'point', armB: { ang: 40, ext: 0.36 }, lean: -0.22, tilt: -0.12, emotion: 'laugh', mouth: 0.85, eyes: 'closed' },
  laugh_bend: { label: '😂 Laughing, bent over (hands on the belly)', anim: 'laugh', hands: 'belly', armF: { ang: 55, ext: 0.35 }, armB: { ang: 55, ext: 0.35 }, lean: 0.55, nod: 0.2, emotion: 'laugh', mouth: 0.85, eyes: 'closed' },
  shy_head: { label: '😊 Shy (hand behind the head)', armF: { ang: 168, ext: 0.42 }, handF: 'palm', nod: 0.2, tilt: 0.25, emotion: 'shy', blush: 1 },
  shiver: { label: '🥶 Shivering with fear', anim: 'shiver', hands: 'cross', armF: { ang: 88, ext: 0.3 }, armB: { ang: 88, ext: 0.3 }, crouch: 0.2, emotion: 'scared', sweat: 1, mouth: 0.3 },
  head_hold_shock: { label: '😱 Both hands on the head (shock)', hands: 'ears', armF: { ang: 155, ext: 0.42 }, armB: { ang: 155, ext: 0.42 }, handF: 'palm', handB: 'palm', jump: 0.15, emotion: 'shocked', mouth: 0.9 },
  angry_stomp_point: { label: '😠 Angry, pointing (scolding hard)', anim: 'stomp', armF: { ang: 100, ext: 1 }, handF: 'point', armB: { ang: 20, ext: 0.6 }, handB: 'fist', lean: 0.2, emotion: 'furious', anger: 1, mouth: 0.7 },
  lip_bite: { label: '😬 Biting the lip (nervous)', emotion: 'lip_bite', sweat: 1, hands: 'clasp', armF: { ang: 100, ext: 0.32 }, armB: { ang: 100, ext: 0.32 } } };
// v1.54.16 hand shapes of the presets ('' = round hand): palm, point, fist, thumb
{ const HS = { hands_up: ['palm', 'palm'], wave_high: ['palm'], point: ['point'], victory: ['fist', 'fist'], shrug: ['palm', 'palm'], arms_open: ['palm', 'palm'], jump: ['palm', 'palm'], surrender: ['palm', 'palm'], namaste: ['palm', 'palm'], stop_hand: ['stop'], salute: ['palm'],
    call_out: ['palm'], dance: ['palm', 'palm'], stretch: ['fist', 'fist'], angry_fist: ['fist', 'fist'], scared: ['palm', 'palm'], shocked: ['palm', 'palm'], excited: ['fist', 'fist'], begging: ['palm', 'palm'], disgust: ['palm'], determined: ['fist'],
    blessing: ['palm'], scold: ['point'], shh: ['point'], thumbs_up: ['thumb'], ear_hold: ['fist', 'fist'], cover_face: ['palm', 'palm'], worried: ['fist', 'fist'] };
  for (const [k, [f, b]] of Object.entries(HS)) if (POSE_PRESETS[k]) { POSE_PRESETS[k].handF = f; if (b) POSE_PRESETS[k].handB = b; } }
// v1.54.15 faces for every kind of character: an emotion name → the base face + extras (eyes, brows, blush, tears, sweat, marks above the head)
// eyes: ''|'closed'|'wide'|'wink'|'half' · marks: hearts, question, exclaim, zzz, sparkle, anger, sweat, tears (drawn as stickers, so 3D / picture characters show them too)
export const FACE_FX = {
  serious: { base: 'neutral', browTilt: 0.5 }, suspicious: { base: 'neutral', browOne: 1, eyes: 'half', browTilt: 0.3 },
  happy: { base: 'happy' }, sad: { base: 'sad' }, angry: { base: 'angry' }, surprised: { base: 'surprised', eyes: 'wide' }, /* the 8 old faces look as before (no stickers): story lines use them all the time */
  scared: { base: 'scared', eyes: 'wide' }, worried: { base: 'worried' }, tired: { base: 'tired', eyes: 'half' }, neutral: { base: 'neutral' },
  laugh: { base: 'laugh', mouth: 0.75, eyes: 'closed', blush: 0.3 }, cry: { base: 'sad', tears: 1, browTilt: -0.9, mouth: 0.3, marks: ['tears'] },
  shy: { base: 'happy', blush: 1, eyes: 'half', tilt: 0.2 }, love: { base: 'happy', blush: 0.8, marks: ['hearts'] },
  proud: { base: 'happy', eyes: 'half', browTilt: 0.25, tilt: -0.15 }, smirk: { base: 'neutral', smirk: 1, eyes: 'half', browOne: 1 },
  confused: { base: 'worried', browOne: 1, tilt: 0.25, marks: ['question'] }, disgust: { base: 'angry', browOne: 1, eyes: 'half', mouth: 0.15, browTilt: 0.4 },
  shocked: { base: 'surprised', eyes: 'wide', mouth: 0.9, browUp: 1, marks: ['exclaim'] }, nervous: { base: 'worried', sweat: 1, browTilt: -0.5, marks: ['sweat'] },
  embarrassed: { base: 'happy', blush: 1, sweat: 1, marks: ['sweat'] }, sleepy: { base: 'sleepy', eyes: 'half', marks: ['zzz'] }, bored: { base: 'bored', eyes: 'half', browUp: -0.3 },
  excited: { base: 'happy', eyes: 'wide', mouth: 0.6, marks: ['sparkle'] }, tongue_out: { base: 'happy', tongue: 1, eyes: 'wink' }, puff_cheeks: { base: 'angry', puff: 1, browTilt: 0.5 }, lip_bite: { base: 'worried', bite: 1, browTilt: -0.4, eyes: 'half' }, determined: { base: 'angry', browTilt: 0.6 }, furious: { base: 'angry', anger: 1, browTilt: 1, mouth: 0.5, marks: ['anger'] },
  /* v1.54.53 doodle faces */ heart_eyes: { base: 'happy', eyeFx: 'heart', blush: 0.7, mouth: 0.3, marks: ['hearts'] }, star_eyes: { base: 'happy', eyeFx: 'star', mouth: 0.55, browUp: 0.6, marks: ['sparkle'] }, dizzy: { base: 'worried', eyeFx: 'spiral', tilt: 0.2, mouth: 0.2, marks: ['orbit'] },
  sobbing: { base: 'sad', streams: 1, mouth: 0.65, browTilt: -1 }, gloomy: { base: 'sad', browTilt: -0.7, eyes: 'half', marks: ['gloom'] }, panic: { base: 'scared', eyes: 'wide', mouth: 0.8, browUp: 1, sweat: 1, marks: ['shock', 'sweat'] }, blushing: { base: 'happy', blush: 1, blines: 1, eyes: 'closed', tilt: 0.2 },
  /* v1.54.54 comedy */ idea: { base: 'happy', eyes: 'wide', browUp: 1, mouth: 0.35, marks: ['bulb'] }, awkward: { base: 'neutral', eyes: 'half', browTilt: -0.3, marks: ['dots', 'sweat'] } };
// v1.54.53 doodle extras that bean characters add on their own to the usual feelings (Life & motion → Doodle faces)
export const DOODLE_ADD = { love: { eyeFx: 'heart' }, excited: { eyeFx: 'star' }, cry: { streams: 1 }, shocked: { marks: ['shock'] }, surprised: { marks: ['shock'] }, shy: { blines: 1 }, embarrassed: { blines: 1 }, scared: { marks: ['sweat'] }, sad: { marks: ['gloom'] } };
export const FACE_LIST = ['happy', 'serious', 'suspicious', 'sad', 'angry', 'surprised', 'scared', 'worried', 'tired', 'neutral', 'laugh', 'cry', 'shy', 'love', 'proud', 'smirk', 'confused', 'disgust', 'shocked', 'nervous', 'embarrassed', 'sleepy', 'bored', 'excited', 'determined', 'furious', 'tongue_out', 'puff_cheeks', 'lip_bite', 'heart_eyes', 'star_eyes', 'dizzy', 'sobbing', 'gloomy', 'panic', 'blushing', 'idea', 'awkward'];
// look directions for the Faces / looks track (besides looking at a person)
export const LOOK_DIRS = { camera: '📷 At the camera', up: '⬆ Up (sky / thinking)', down: '⬇ Down (sad / shy)', left: '⬅ Left', right: '➡ Right', around: '🔄 Look around', side_eye: '😒 Side-eye', roll_eyes: '🙄 Roll the eyes' };
// the face extras of an emotion at weight w, with a pose's own face settings on top
export function faceFx(emotion, pz) { const f = FACE_FX[emotion] || null; const w = pz && pz.w > 0.4 ? pz.w : 0; const out = { base: f?.base || emotion || 'neutral', marks: [...(f?.marks || [])] };
  for (const k of ['eyes', 'browTilt', 'browUp', 'browOne', 'blush', 'tears', 'sweat', 'anger', 'mouth', 'smirk', 'tilt', 'tongue', 'puff', 'bite', 'eyeFx', 'streams', 'blines']) { const pv = w && k !== 'mouth' && k !== 'tilt' && pz[k] != null && pz[k] !== '' ? pz[k] : null; out[k] = pv != null ? (typeof pv === 'number' ? pv * w : pv) : f?.[k] ?? null; } /* a pose's own mouth / head tilt are used by the body code */
  if (w) { if (pz.tears) out.marks.push('tears'); if (pz.sweat) out.marks.push('sweat'); if (pz.anger) out.marks.push('anger'); }
  out.marks = [...new Set(out.marks)]; return out; }
// the turn of a pose at time t (degrees, 0 = towards the camera) or null
export function poseTurn(pz, sc, t) { if (!pz) return null; if (pz.spin) { const t0 = pz._t0 ?? sc.start + (pz.at || 0), d = Math.max(0.5, pz._d ?? pz.dur ?? 2); return (((t - t0) / d) * 360) % 360; } return pz.rot != null && pz.rot !== '' ? ((Number(pz.rot) % 360) + 360) % 360 : null; }
const lerp = (a, b, k) => a + (b - a) * k;
// words in a script → a pose preset ("Kabir haath upar karta hai", "[POSE: Meera | wink]")
export const POSE_WORDS = [[/both hands up|dono haath upar|hands up|haath khade/i, 'hands_up'], [/victory|jeet ka jashn|jashn manata|celebrat/i, 'victory'], [/haath upar|hand up|raises (his|her) hand/i, 'wave_high'], [/point|ishara/i, 'point'], [/shrug|kandhe uchka/i, 'shrug'],
  [/sir pakad|head in hand|facepalm|hand on head/i, 'head_hand'], [/\bchin\b|thodi (par|pe) haath/i, 'chin'], [/arms open|baahein phaila|bahen khol/i, 'arms_open'], [/muskura|smile|khush ho/i, 'smile'], [/chilla|scream|shout|cheekh/i, 'shout'], [/aankh(ein)? band|eyes closed|close(s)? (his|her) eyes/i, 'eyes_closed'],
  [/aankh maar|wink/i, 'wink'], [/look(s)? left|baayein dekh|left dekh/i, 'look_left'], [/look(s)? right|daayein dekh|right dekh/i, 'look_right'], [/turn(s)? back|peeche mud|peeth ghuma|ulta ghoom/i, 'turn_back'], [/camera ki taraf|faces the camera|look(s)? at camera/i, 'face_front'],
  [/kood|uchhal|jump/i, 'jump'], [/jhuk kar baith|crouch|duck|chhup/i, 'crouch'], [/chaunk kar peeche|lean(s)? back|peeche hat/i, 'lean_back'], [/bow|sir jhuka|jhuk kar pranam/i, 'bow'], [/ro (raha|rahi|pada|padi)|rone lag|aansu|cries|crying|tears/i, 'cry'], [/pasina|sweat|nervous|ghabra/i, 'nervous'], [/sir ke peeche haath|hand behind (his|her) head|scratches (his|her) head shyly/i, 'shy_head'], [/sharma|blush|shy/i, 'shy'], [/gusse se laal|furious|aag babula/i, 'furious']];
// v1.54.14 words for the new poses (checked after the older ones)
POSE_WORDS.push([/surrender|haath khade kar|aatmsamarpan/i, 'surrender'], [/kamar par haath|hands on (his|her) hips|hands on hips/i, 'hands_hips'], [/haath baandh|arms crossed|crosses (his|her) arms/i, 'arms_crossed'], [/namaste|haath jod|folds (his|her) hands|folded hands/i, 'namaste'],
  [/salute|salaam thok/i, 'salute'], [/chehra chhupa|covers (his|her) face|muh chhupa/i, 'cover_face'], [/aawaaz lagata|aawaaz lagati|calls out/i, 'call_out'], [/naach|nachta|nachti|dance/i, 'dance'], [/angdaai|stretch|yawn|ubaasi/i, 'stretch'],
  [/ghutno par|kneel/i, 'kneel'], [/pet pakad|holds (his|her) (belly|stomach)/i, 'hold_belly'], [/mutthi|fist|gusse se/i, 'angry_fist'], [/darr? (gaya|gayi)|dar ke|scared|afraid|ghabra/i, 'scared'], [/haira+n|shocked|stunned/i, 'shocked'],
  [/udaas|sad|dukhi/i, 'sad_down'], [/(has|hans)(te|ta|ti) hue (ishara|ungli)|points? and laugh|laughs? and point|laughing at/i, 'laugh_point'], [/lot.?pot|pet pakad|doubled over|bent over laugh/i, 'laugh_bend'], [/kaanp|thar.?thar|shiver|trembl/i, 'shiver'], [/sir pakad|hands on (his|her) head|head in (his|her) hands/i, 'head_hold_shock'], [/zor se has|hans(ta|ti) (raha|rahi)|laughs? (hard|loudly)/i, 'laugh_big'], [/garv|proud|akad/i, 'proud'], [/confus|samajh nahi aa|sir khujla/i, 'confused'], [/pyaar se dekh|in love|sharma/i, 'in_love'],
  [/bore|ub (gaya|gayi)/i, 'bored'], [/excited|josh mein|utsah/i, 'excited'], [/maafi|gidgida|beg|please maaf/i, 'begging'], [/ghin|disgust|chhee/i, 'disgust'], [/sharminda|embarrass/i, 'embarrassed'], [/thaan li|determined|pakka iraada/i, 'determined'],
  [/neend|sleepy|oongh/i, 'sleepy'], [/chinta|worried|pareshan/i, 'worried'],
  [/pair chhu|charan sparsh|pranam|touches? (his|her|the) feet/i, 'pranam'], [/aashirwad|ashirwad|blesses|blessing/i, 'blessing'], [/kaan pakad|holds? (his|her) ears/i, 'ear_hold'],
  [/sir hila|head wobble|haan ji/i, 'head_wobble'], [/daant|ungli dikha|scold/i, 'scold'], [/shh|chup raho|finger on (his|her) lips/i, 'shh']);
POSE_WORDS.unshift([/double.?take|palat ke dekh|dobara dekh/i, 'double_take'], [/idea (aaya|aata|aayi|mila)|got an idea|has an idea|bulb jal|tarkeeb (soojhi|sujhi)|\baha!/i, 'idea'], [/awkward|crickets|sannata|chuppi/i, 'awkward'], [/facepalm|matha pakad|maatha pakad/i, 'facepalm']);
export function presetOf(text) { const k = String(text || '').toLowerCase().replace(/[^a-z_ ]/g, ' ').trim().replace(/\s+/g, '_'); if (POSE_PRESETS[k]) return k; return (POSE_WORDS.find(([re]) => re.test(text || '')) || [])[1] || null; }
// arm target in shoulder-local units (x forward, y up) for a flat (2D) arm of length L
export function armTarget(arm, L) { const a = ((arm.ang ?? 0) * Math.PI) / 180, r = L * Math.max(0.25, Math.min(1, arm.ext ?? 1)); return { x: Math.sin(a) * r, y: -Math.cos(a) * r }; }
export { lerp as poseLerp };
