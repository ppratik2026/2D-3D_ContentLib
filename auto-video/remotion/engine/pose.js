// Pose keyframes from the timeline editor (v1.21): hold a body pose for a while, blended in and out.
// tl.edits.poses = [{ scene, char, at, dur, armF: {ang (deg, 0 = down … 180 = up), ext 0–1} | null, armB, turn, tilt, nod (−1…1), lean (−1…1), jump, crouch (0–1),
//                     facing: ''|'left'|'right'|'front'|'back', emotion, mouth (0–1), eyes: ''|'closed'|'wide'|'wink' }]
// v1.26: when is an editor item active? linked to a dialogue line (o.line) → while that line is spoken; else scene start + at … + dur
export function spanOf(tl, sc, o) { if (o && o.line) { const l = (tl.lines || []).find((x) => x.key === o.line); if (l) return [l.start + (Number(o.lead) || 0), Math.max(l.start + 0.4, l.end + (Number(o.tail) || 0))]; }
  const t0 = sc.start + (Number(o?.at) || 0); return [t0, t0 + Math.max(0.3, Number(o?.dur) || 2)]; }
export function poseAt(tl, sc, id, t) { let best = null;
  for (const p of [...(tl.edits?.posesTaken ? [] : tl.poses || []), ...(tl.edits?.poses || [])]) { if (p.scene !== sc.index || p.char !== id) continue; const [t0, t1] = spanOf(tl, sc, p); if (t < t0 || t >= t1) continue;
    const e = p.blend === 'snap' ? Math.min(0.06, (t1 - t0) / 3) : p.blend === 'slow' ? (t1 - t0) / 2.2 : Math.min(0.35, (t1 - t0) / 3); const k = Math.min(1, (t - t0) / e, (t1 - t) / e); const w = k * k * (3 - 2 * k); let wa = w; if (t - t0 < e * 1.6) { const q = Math.min(1, (t - t0) / (e * 1.6)); wa = q < 0.25 ? -0.12 * Math.sin((Math.PI * q) / 0.25) : (() => { const x = (q - 0.25) / 0.75 - 1; return 1 + 2.70158 * x * x * x + 1.70158 * x * x; })(); } /* v1.31 anticipation (small move back) + overshoot (a bit past, then settle) */
    best = { ...p, w, wa, _t0: t0, _d: t1 - t0 }; }
  return best; }
export const POSE_PRESETS = {
  hands_up: { label: '🙌 Both hands up', armF: { ang: 142, ext: 1 }, armB: { ang: 142, ext: 1 } },
  wave_high: { label: '👋 One hand up', armF: { ang: 145, ext: 1 } },
  point: { label: '👉 Point forward', armF: { ang: 90, ext: 1 } },
  victory: { label: '🏆 Victory', armF: { ang: 140, ext: 0.95 }, armB: { ang: 140, ext: 0.95 }, emotion: 'happy', mouth: 0.4, jump: 0.5 },
  shrug: { label: '🤷 Shrug', armF: { ang: 60, ext: 0.55 }, armB: { ang: 60, ext: 0.55 }, tilt: 0.4, emotion: 'neutral' },
  head_hand: { label: '🤦 Hand on head', armF: { ang: 165, ext: 0.45 }, tilt: 0.3, emotion: 'worried' },
  chin: { label: '🤔 Hand on chin', armF: { ang: 130, ext: 0.4 }, tilt: -0.25, emotion: 'neutral' },
  arms_open: { label: '🤗 Arms open', armF: { ang: 75, ext: 1 }, armB: { ang: 75, ext: 1 }, emotion: 'happy' },
  smile: { label: '😊 Big smile', emotion: 'happy', mouth: 0.25 },
  shout: { label: '😱 Shout / scream', emotion: 'scared', mouth: 1, lean: -0.3 },
  eyes_closed: { label: '😌 Eyes closed', eyes: 'closed' },
  wink: { label: '😉 Wink', eyes: 'wink', emotion: 'happy' },
  look_left: { label: '👈 Look left', turn: -1 },
  look_right: { label: '👉 Look right', turn: 1 },
  turn_back: { label: '🔙 Turn back', facing: 'back' },
  face_front: { label: '🧍 Face the camera', facing: 'front' },
  jump: { label: '⤴ Jump', jump: 1, armF: { ang: 145, ext: 1 }, armB: { ang: 145, ext: 1 } },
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
  think_up: { label: '💭 Thinking (look up)', armF: { ang: 130, ext: 0.4 }, browUp: 0.6, turn: 0.3 } };
// the turn of a pose at time t (degrees, 0 = towards the camera) or null
export function poseTurn(pz, sc, t) { if (!pz) return null; if (pz.spin) { const t0 = pz._t0 ?? sc.start + (pz.at || 0), d = Math.max(0.5, pz._d ?? pz.dur ?? 2); return (((t - t0) / d) * 360) % 360; } return pz.rot != null && pz.rot !== '' ? ((Number(pz.rot) % 360) + 360) % 360 : null; }
const lerp = (a, b, k) => a + (b - a) * k;
// words in a script → a pose preset ("Kabir haath upar karta hai", "[POSE: Meera | wink]")
export const POSE_WORDS = [[/both hands up|dono haath upar|hands up|haath khade/i, 'hands_up'], [/victory|jeet ka jashn|jashn manata|celebrat/i, 'victory'], [/haath upar|hand up|raises (his|her) hand/i, 'wave_high'], [/point|ishara/i, 'point'], [/shrug|kandhe uchka/i, 'shrug'],
  [/sir pakad|head in hand|facepalm|hand on head/i, 'head_hand'], [/chin|thodi/i, 'chin'], [/arms open|baahein phaila|bahen khol/i, 'arms_open'], [/muskura|smile|khush ho/i, 'smile'], [/chilla|scream|shout|cheekh/i, 'shout'], [/aankh(ein)? band|eyes closed|close(s)? (his|her) eyes/i, 'eyes_closed'],
  [/aankh maar|wink/i, 'wink'], [/look(s)? left|baayein dekh|left dekh/i, 'look_left'], [/look(s)? right|daayein dekh|right dekh/i, 'look_right'], [/turn(s)? back|peeche mud|peeth ghuma|ulta ghoom/i, 'turn_back'], [/camera ki taraf|faces the camera|look(s)? at camera/i, 'face_front'],
  [/kood|uchhal|jump/i, 'jump'], [/jhuk kar baith|crouch|duck|chhup/i, 'crouch'], [/chaunk kar peeche|lean(s)? back|peeche hat/i, 'lean_back'], [/bow|sir jhuka|jhuk kar pranam/i, 'bow'], [/ro (raha|rahi|pada|padi)|rone lag|aansu|cries|crying|tears/i, 'cry'], [/pasina|sweat|nervous|ghabra/i, 'nervous'], [/sharma|blush|shy/i, 'shy'], [/gusse se laal|furious|aag babula/i, 'furious']];
export function presetOf(text) { const k = String(text || '').toLowerCase().replace(/[^a-z_ ]/g, ' ').trim().replace(/\s+/g, '_'); if (POSE_PRESETS[k]) return k; return (POSE_WORDS.find(([re]) => re.test(text || '')) || [])[1] || null; }
// arm target in shoulder-local units (x forward, y up) for a flat (2D) arm of length L
export function armTarget(arm, L) { const a = ((arm.ang ?? 0) * Math.PI) / 180, r = L * Math.max(0.25, Math.min(1, arm.ext ?? 1)); return { x: Math.sin(a) * r, y: -Math.cos(a) * r }; }
export { lerp as poseLerp };
