import { POSE_PRESETS } from '../remotion/engine/pose.js';
// Step 3: turn the story + voice durations into an exact timeline (seconds):
// scenes, who enters/sits/gestures when, every spoken line, camera shots and sound cues.
import { FPS } from './config.mjs';
import { movesCatalog, resolveMove } from './moves.mjs';

const DUR = { enter: 3.0, exit: 2.6, run_exit: 1.6, walk_to: 2.2, sit: 1.1, stand: 1.0,
  go_to: 2.4, faint: 1.2, lie: 1.4, drive_in: 3.4, drive_away: 3.0, get_in: 2.6, get_out: 2.0, car_chase: 8, foot_chase: 6, catch: 2.4, handcuff: 2.8, baraat: 12, explosion: 2.4, game: 10, swim: 6, birthday: 10, garba: 12, rakhi: 9, climb: 3.4, climb_down: 2.6, hug: 2.8, fight: 4.0, hold_hands: 0, let_go: 0, thoughts: 5, dream: 6, escort: 0.8, pickpocket: 3.8, beat: 6, push: 1.9, slap: 1.7, give: 2.6, sleep: 1.4, handshake: 2.6, shoulder_hand: 3.2, pranam_feet: 3.2, high_five: 2.2, slip: 3.6, knockback: 3.8 }; /* v1.56.5 two-person moves + slip and get up in stories */
const GESTURE = ['wave', 'nod', 'laugh', 'point', 'think', 'shock', 'drink', 'phone', 'look_around',
  'hands_up', 'salute', 'dupatta_adjust', 'pallu_head', 'pallu_down', 'pallu_tuck', 'lungi_fold', 'lungi_down', 'hat_off', 'hat_on', 'namaste', 'cry', 'examine', 'test_tube', 'torch', 'read', 'file', 'write', 'gavel', 'clap', 'angry',
  'cook', 'chop', 'eat', 'serve', 'sweep', 'aarti', 'pray', 'dance', 'knock', 'shiver', 'type', 'umbrella', 'pichkari', 'sparkler', 'diya', 'gulal', 'salaam', 'hold_cup', 'cower', 'sip', 'put_down', 'scroll_phone', 'tv_on', 'tv_off', 'lights_off', 'lights_on', 'fan_on', 'fan_off', 'fridge_open', 'fridge_close', 'doorbell', 'write_board', 'pick_up', 'throw', 'punch', 'kick'];
// v1.75 whole-body moves a story can ask for by name; they play as poses and the next action of that person waits for them
const POSE_ACT = { bhangra: ['dance_bhangra', 5], thumka: ['dance_thumka', 4], disco: ['dance_disco', 5], sit_floor: ['sit_knees_up', 5], sit_floor_sad: ['sit_sad_floor', 5] };
// v1.54.61 actions done AT a thing in the room: the person first walks there (dropped in finalize if the room has no such thing)
const PROP_PLACE = { knock: 'doorside', fridge_open: 'fridge', fridge_close: 'fridge', cook: 'stove', chop: 'stove', doorbell: 'door', write_board: 'board' };
const LONG = { punch: 0.9, kick: 0.9, pick_up: 1.8, throw: 1.4, fridge_open: 2.2, fridge_close: 1.4, doorbell: 2.2, write_board: 4, tv_on: 1.4, tv_off: 1.4, lights_off: 1.4, lights_on: 1.4, fan_on: 1.4, fan_off: 1.4, scroll_phone: 4, sip: 3.4, drink: 3.4, hold_cup: 3, cower: 3, put_down: 1.2, cook: 5, chop: 4, eat: 4, sweep: 4, aarti: 4, dance: 5, type: 4, pray: 3, umbrella: 8, pichkari: 5, sparkler: 6, diya: 5, gulal: 4 };
const VEH = ['car', 'taxi', 'police_jeep', 'ambulance', 'auto', 'van', 'suv', 'sports', 'ev', 'bus', 'truck', 'erickshaw', 'bike', 'scooter', 'cycle', 'horse', 'boat', 'train', 'helicopter', 'plane'];
const ANIMALS = ['dog', 'cow', 'horse', 'goat', 'cat', 'elephant', 'birds', 'monkey', 'tiger'];
const ANIM_DUR = { leash: 0.4, enter: 3.2, exit: 3.0, run: 2.2, bark: 1.6, moo: 2.0, neigh: 1.8, graze: 4, sit: 1.2, follow: 3.0, fly: 6, bleat: 1.6, meow: 1.2, trumpet: 2.2, jump: 2.4, chatter: 1.6, roar: 2.2 };
// the 3D sets have no vehicles / markers: map the new actions to the nearest simple one
const SIMPLE = { go_to: 'walk_to', faint: 'sit', lie: 'sit', drive_in: 'enter', drive_away: null, get_in: 'exit', get_out: 'enter', car_chase: 'run_exit', foot_chase: 'run_exit', catch: 'walk_to', handcuff: null, baraat: null, explosion: null, game: null, swim: null, birthday: null, garba: null, rakhi: 'walk_to', climb: null, climb_down: null, hug: 'walk_to', fight: 'walk_to', push: 'walk_to', slap: 'walk_to', give: 'walk_to', sleep: 'sit', hold_hands: null, let_go: null, escort: null, pickpocket: 'walk_to', beat: 'walk_to' };
const TITLE = 3.2, END = 3.0;
// v1.54.7 start / end screen length from the editor (buildOpts.titleSec / endSec, 0 = removed)
const secOf = (v, def, off) => (v == null || v === '' || !isFinite(+v) ? def : +v <= 0 ? off : Math.max(1, Math.min(30, +v)));
export const titleSecOf = (o) => secOf(o?.titleSec, TITLE, 0.2); export const endSecOf = (o) => secOf(o?.endSec, END, 0.4);

let MVC = null;
export function buildTimeline(story, opts) { MVC = null;
  const { style, look, subs } = opts; const stage = !!opts.stage;
  const animals = []; let crowdMax = 0;
  const vehicles = []; const vkey = (type, color) => { type = VEH.includes(type) ? type : 'car'; const c = /^#[0-9a-f]{6}$/i.test(color || '') ? color : type === 'horse' ? '#f3f1ec' : ''; let v = vehicles.find((x) => x.type === type && (!c || x.color === c)); if (!v) { v = { key: type + (vehicles.filter((x) => x.type === type).length || ''), type, color: c || ({ car: '#c0392b', van: '#4a6fa5' })[type] || '' }; vehicles.push(v); } return v.key; };
  let t = titleSecOf(opts); // title card first
  const scenes = [], lines = [], shots = [], cues = [];
  let lineId = 0;
  story.scenes.forEach((sc, si) => {
    const start = t; const events = []; const present = [...sc.present];
    const enterers = new Set(); { const seen = new Set(); for (const b of sc.beats) { if (b.type === 'action' && ['hold_hands', 'escort', 'let_go', 'moving_view'].includes(b.action)) continue; const ids = [b.char, ...(Array.isArray(b.with) ? b.with : []), ...(Array.isArray(b.chasers) ? b.chasers : [])].filter(Boolean); for (const id of ids) { if (seen.has(id)) continue; seen.add(id); if (b.type === 'action' && b.action === 'enter' && b.char === id) enterers.add(id); } } } // only people whose FIRST beat is enter come in later
    // people led by the hand (or by the arm) come in with the one who enters
    for (const b of sc.beats) if (b.type === 'action' && (b.action === 'hold_hands' || b.action === 'escort') && enterers.has(b.char) && b.target) enterers.add(b.target);
    const present0 = present.filter((c) => c !== 'narrator'); present.length = 0; present.push(...present0);
    /* v1.78 somebody who is only heard through the phone in this scene is not in the picture */ const onlyPhone = new Set(present.filter((c) => { const mine = sc.beats.filter((b) => b.char === c || b.target === c || (Array.isArray(b.with) && b.with.includes(c))); return mine.length && mine.every((b) => b.type === 'line' && b.via === 'phone'); })); if (onlyPhone.size >= present.length) onlyPhone.clear();
    const initial = present.filter((c) => !enterers.has(c) && !onlyPhone.has(c));
    const all = [...new Set([...present, ...enterers, ...sc.beats.flatMap((b) => [b.char === 'narrator' ? null : b.char, ...(Array.isArray(b.with) ? b.with : []), ...(Array.isArray(b.chasers) ? b.chasers : [])])])].filter(Boolean).slice(0, 8);
    cues.push({ t: start, kind: 'scene', location: sc.location });
    t += si === 0 ? 1.8 : 1.4; // establishing shot
    shots.push({ t0: start, t1: t, type: 'wide' });
    let lineInScene = 0; let bi_ = -1, mark_ = 0; const tag_ = () => { for (; mark_ < events.length; mark_++) if (events[mark_].bi == null) events[mark_].bi = bi_; }; // editor: which story beat each event comes from (to place new lines at the playhead)
    for (const b of sc.beats) { tag_(); bi_++;
      if (b.type === 'line') {
        const l = { id: lineId++, scene: si, char: b.char, emotion: b.emotion, hindi: b.hindi, hinglish: b.hinglish, english: b.english, start: t, ...(b.look ? { look: String(b.look).slice(0, 60) } : {}), ...(b.tune ? { tune: b.tune } : {}), ...(b.pause ? { pause: b.pause } : {}), ...(b.via ? { via: b.via } : {}), ...(b.after ? { after: b.after } : {}), ...(b.key ? { key: b.key } : {}), ...(b.rec ? { rec: b.rec } : {}), ...(b.sub != null ? { sub: b.sub } : {}), ...(b.subHide ? { subHide: true } : {}) };
        lines.push(l); l._beat = b;
        // camera: first line of a scene = two-shot, then mostly the speaker, a wide every 5th line
        const type = b.char === 'narrator' ? 'wide' : lineInScene === 0 ? 'two' : lineInScene % 5 === 4 ? 'wide' : 'speaker';
        l._shot = { type, char: b.char }; lineInScene++;
        t += 0.0; l._pending = true; // duration filled after TTS (see finalize)
        events.push({ kind: 'line', ref: l });
      } else if (b.type === 'action' && b.action === 'animal') {
        if (!stage) continue; const type = ANIMALS.includes(b.animal) ? b.animal : 'dog'; if (!animals.some((a) => a.key === type)) animals.push({ key: type, type, seed: animals.length + 3 });
        const act = ANIM_DUR[b.act] ? b.act : 'enter'; events.push({ kind: 'animal', animal: type, act, target: b.target || null, d: ANIM_DUR[act] });
      } else if (b.type === 'action' && (b.action === 'fire' || b.action === 'fire_out')) {
        if (!stage) continue; events.push({ kind: b.action, target: b.target || null, x: { left: 0.25, center: 0.5, right: 0.75 }[b.where] ?? (b.target ? undefined : 0.72), size: Math.max(0.5, Math.min(2.5, Number(b.size) || 1)), d: b.action === 'fire_out' ? 2 : 0 });
      } else if (b.type === 'action' && ['eid', 'christmas', 'moving_view'].includes(b.action)) {
        if (!stage) continue; events.push({ kind: b.action, vkind: ['train', 'plane', 'bus', 'car'].includes(b.vehicle) ? b.vehicle : 'train', caps: b.caps !== false, d: 0 });
      } else if (b.type === 'action' && (b.action === 'battery' || b.action === 'big_text')) {
        if (!stage) continue; events.push({ kind: b.action, char: b.char || null, value: Number(b.value ?? 50), color: b.color, text: b.text || 'GO!', d: b.action === 'big_text' ? Math.max(1, Math.min(6, Number(b.seconds) || 1.8)) : 0 });
      } else if (b.type === 'action' && ['holi', 'diwali', 'cracker', 'fly_by'].includes(b.action)) {
        if (!stage) continue; const e = { kind: b.action, d: b.action === 'cracker' ? (b.kind === 'bomb' || b.type2 === 'bomb' ? 2.6 : 5) : b.action === 'fly_by' ? 7 : 0 };
        if (b.action === 'cracker') { e.type = (b.cracker || b.kind || 'anaar') === 'bomb' ? 'bomb' : 'anaar'; e.where = b.where; }
        if (b.action === 'diwali') { e.lights = b.lights !== false; e.fireworks = b.fireworks !== false; e.diyas = b.diyas !== false; }
        if (b.action === 'fly_by') e.vehicle = vkey(['plane', 'helicopter'].includes(b.vehicle) ? b.vehicle : 'plane', b.color);
        events.push(e);
      } else if (b.type === 'action' && b.action === 'crowd') {
        if (!stage) continue; const count = Math.max(3, Math.min(b.mood === 'traffic' ? 8 : ['class', 'bazaar', 'guests', 'garba'].includes(b.mood) ? 24 : 14, Number(b.count) || 8)); crowdMax = Math.max(crowdMax, count); events.push({ kind: 'crowd', mood: b.mood || 'watch', count, d: 0 });
      } else if (b.type === 'card') {
        events.push({ kind: 'card', text: b.text, d: 2.6 });
      } else if (b.type === 'shot') { // screenplay: what we see, held on the camera the script asks for
        events.push({ kind: 'hold', d: b.eat || b.raw ? Math.max(0, Math.min(600, Number(b.seconds) || 0)) : Math.max(1.5, Math.min(b.manual ? 600 : 8, Number(b.seconds) || 3)), ...(b.eat ? { eat: true } : {}), camera: String(b.camera || 'wide'), char: b.char || present[0] || null, ...(b.speed ? { speed: String(b.speed) } : {}) });
      } else if (b.type === 'pose') { if (b.char && POSE_PRESETS[b.preset]) events.push({ kind: 'pose', char: b.char, preset: b.preset, dur: Math.max(0.8, Math.min(10, Number(b.seconds) || 2.5)), ...(b.act ? { act: true } : {}), ...(b.emotion ? { emotion: String(b.emotion) } : {}) });
      } else if (b.type === 'action' && POSE_ACT[b.action]) { const [ps, d0] = POSE_ACT[b.action]; const d = Math.max(2, Math.min(12, Number(b.seconds) || d0)); if (!b.char || !POSE_PRESETS[ps]) continue;
        events.push({ kind: 'pose', char: b.char, preset: ps, dur: d, act: true }); /* v1.76 in the 3D sets too */
      } else if (b.type === 'text') { events.push({ kind: 'text', text: String(b.text || ''), sub: b.sub ? String(b.sub) : '', style: String(b.style || 'caption'), dur: Math.max(1, Math.min(15, Number(b.seconds) || 3)) });
      } else if (b.type === 'sfx') { events.push({ kind: 'sfx', gen: String(b.sound || ''), ...(b.dur ? { dur: Number(b.dur) } : {}), ...(b.gain ? { gain: Number(b.gain) } : {}) });
      } else if (b.type === 'action' && b.action === 'light_state') { events.push({ kind: 'light', on: !!b.on, d: 0 }); /* v1.77 */
      } else if (b.type === 'black') { events.push({ kind: 'black', d: Math.max(1, Math.min(6, Number(b.seconds) || 2.5)) });
      } else if (b.action in DUR) {
        let act = b.action;
        if (!stage && act in SIMPLE) { act = SIMPLE[act]; if (!act) continue; }
        const trainV = /^train/.test(b.vehicle || '') && (act === 'drive_in' || act === 'drive_away');
        const d = ['car_chase', 'foot_chase', 'game', 'swim', 'beat', 'thoughts', 'dream'].includes(act) ? Math.max(4, Math.min(30, Number(b.seconds) || DUR[act])) : trainV ? (act === 'drive_in' ? 6.5 : 7) : DUR[act];
        const e = { kind: act, char: b.char, target: act === 'walk_to' && !b.target ? null : b.target, rel: true, d };
        if (stage) {
          if (b.place) e.place = b.place; if (b.item) e.item = b.item;
          if (['drive_in', 'drive_away', 'get_in', 'get_out', 'car_chase'].includes(act)) e.vehicle = vkey(b.vehicle, b.color);
          if (act === 'car_chase') e.chaser = vkey(b.chaser_vehicle || 'police_jeep');
          if (act === 'drive_in' && Array.isArray(b.with)) e.with = b.with;
          if (act === 'garba' || act === 'beat' || act === 'dream') e.with = Array.isArray(b.with) ? b.with : []; if (act === 'thoughts') e.items = b.items || []; if (act === 'dream') e.dreamBg = b.background || '';
          if (act === 'game') { e.game = ['cricket', 'ball', 'skip', 'kite', 'tag', 'football', 'kabaddi'].includes(b.game) ? b.game : 'ball'; e.with = Array.isArray(b.with) ? b.with : []; }
          if (act === 'explosion') { e.x = { left: 0.25, center: 0.5, right: 0.75 }[b.where]; e.small = !!b.small; }
          if (act === 'baraat') { e.vehicle = vkey('horse', b.color); e.with = Array.isArray(b.with) ? b.with : []; crowdMax = Math.max(crowdMax, 10); }
          if (act === 'car_chase' || act === 'foot_chase') e.chasers = Array.isArray(b.chasers) ? b.chasers : b.target ? [b.target] : [];
        }
        events.push(e);
      } else if (b.type === 'action' && (b.action === 'move' || (b.move && !GESTURE.includes(b.action)))) { // v1.47 library move (3D bodies)
        const m = resolveMove(b.move || b.name, MVC ||= movesCatalog()); if (m && b.char) events.push({ kind: 'gesture', name: `mv:${m.pack}/${m.id}`, char: b.char, target: b.target || null, d: Math.max(0.8, Math.min(20, Number(b.seconds) || (m.loop ? 3 : m.dur + 0.3))), overlap: true });
      } else if (GESTURE.includes(b.action)) {
        if (stage && b.char && PROP_PLACE[b.action] && b.walk !== false) events.push({ kind: 'go_to', char: b.char, place: PROP_PLACE[b.action], soft: true, rel: true, d: 2.0 });
        const hit = (b.action === 'punch' || b.action === 'kick') && b.target && b.target !== b.char; if (hit) { const last = [...events].reverse().find((x) => x.char === b.char && x.kind !== 'gesture' && x.kind !== 'line'); if (!(last && last.kind === 'walk_to' && last.target === b.target)) events.push({ kind: 'walk_to', char: b.char, target: b.target, rel: true, d: 1.5, meet: true }); } /* v1.75 walks up to the other one first */
        events.push({ kind: 'gesture', name: b.action, char: b.char, ...(hit ? { target: b.target } : {}), d: Math.max(hit ? 0.9 : 1.2, Math.min(12, Number(b.seconds) || LONG[b.action] || 1.6)), overlap: true });
      }
    }
    tag_();
    scenes.push({ ...(sc.light ? { light: sc.light } : {}), ...(sc.transition ? { trans: String(sc.transition) } : {}), ...(sc.standing?.length ? { standing: sc.standing } : {}), index: si, location: sc.location, background: sc.background || '', weather: sc.weather || 'none', time_of_day: sc.time_of_day, ...(sc.decor && /^(diwali|holi|birthday|wedding|navratri|ganesh|eid|christmas|rakhi)$/i.test(sc.decor) ? { decor: String(sc.decor).toLowerCase() } : {}), summary: sc.summary, initial, cast: all, start, _events: events });
  });
  return { story, style, look, subs, scenes, lines, shots, cues, vehicles, animals, crowdMax, _tStart: t };
}

// sound cues + camera for the new actions
function actionCues(e, t, sc, cues, shots) {
  const T = t + e.d;
  const two = /^(bike|scooter)/.test(e.vehicle || ''), cyc = /^cycle/.test(e.vehicle || ''), hor = /^horse/.test(e.vehicle || '');
  if (e.kind === 'rakhi') { shots.push({ t0: t, t1: t + e.d * 0.38, type: 'wide' }, { t0: t + e.d * 0.38, t1: t + e.d * 0.42, type: 'two', char: e.char }, { t0: t + e.d * 0.42, t1: t + e.d * 0.64, type: 'hands', char: e.target }, { t0: t + e.d * 0.64, t1: T, type: 'two', char: e.char }); cues.push({ t: t + e.d * 0.25, t1: t + e.d * 0.4, kind: 'bell' }); }
  if (e.kind === 'birthday') shots.push({ t0: t, t1: T, type: 'wide' }); // detailed plan once the end is known (see finalize)
  if ((e.kind === 'drive_in' || e.kind === 'drive_away') && /^heli/.test(e.vehicle || '')) { cues.push({ t, t1: T + 1, kind: 'heli' }); return; }
  if (e.kind === 'explosion') { cues.push({ t, kind: 'boom' }); shots.push({ t0: t, t1: T, type: 'wide' }); }
  if (e.kind === 'game') { const kids = [e.char, ...(e.with || [])]; const wideOnly = ['kite', 'football', 'kabaddi', 'tag', 'cricket'].includes(e.game); let i = 0; for (let x = t; x < T - 0.3; x += 2.4, i++) shots.push({ t0: x, t1: Math.min(T, x + 2.4), ...(wideOnly || i % 2 === 0 ? { type: 'wide' } : { type: 'speaker', char: kids[(i >> 1) % kids.length] }) }); }
  if ((e.kind === 'drive_in' || e.kind === 'drive_away') && /^train/.test(e.vehicle || '')) { cues.push({ t, t1: T + 1, kind: 'train', horn: true }); return; }
  if ((e.kind === 'drive_in' || e.kind === 'drive_away') && /^boat/.test(e.vehicle || '')) { cues.push({ t, t1: T, kind: 'paddle' }); return; }
  if (e.kind === 'baraat') { let i = 0; for (let x = t; x < T - 0.3; x += 2.2, i++) shots.push({ t0: x, t1: Math.min(T, x + 2.2), ...[{ type: 'wide' }, { type: 'speaker', char: e.char }, { type: 'wide' }, ...(e.with || []).slice(0, 2).map((c) => ({ type: 'speaker', char: c }))][i % (3 + Math.min(2, (e.with || []).length))] }); }
  if ((e.kind === 'drive_in' || e.kind === 'drive_away') && (cyc || hor)) { cues.push({ t, t1: T, kind: hor ? 'hooves' : 'bell' }); return; }
  if ((e.kind === 'drive_in' || e.kind === 'drive_away') && two) { cues.push({ t, t1: T + (e.kind === 'drive_away' ? 1 : 0), kind: 'engine_small' }); return; }
  if (e.kind === 'drive_in') { cues.push({ t, t1: T, kind: 'engine' }); cues.push({ t: T - 0.5, kind: 'brake' }); if (/police|ambulance/.test(e.vehicle)) cues.push({ t, t1: T, kind: 'siren', amb: /ambulance/.test(e.vehicle) }); }
  if (e.kind === 'drive_away') { cues.push({ t, t1: T + 1, kind: 'engine' }); if (/police|ambulance/.test(e.vehicle)) cues.push({ t, t1: T + 1, kind: 'siren', amb: /ambulance/.test(e.vehicle) }); }
  if (e.kind === 'get_in' || e.kind === 'get_out') { cues.push({ t: t + e.d * (e.kind === 'get_in' ? 0.5 : 0.02), kind: 'car_door' }); cues.push({ t: t + e.d * (e.kind === 'get_in' ? 0.9 : 0.65), kind: 'car_door_close' }); }
  if (e.kind === 'car_chase' || e.kind === 'foot_chase') chaseShots(e, t, T, shots, false);
  if (e.kind === 'catch') { cues.push({ t, t1: t + e.d * 0.55, kind: 'run' }); cues.push({ t: t + e.d * 0.5, kind: 'grab' }); shots.push({ t0: t, t1: t + e.d * 0.5, type: 'wide' }); shots.push({ t0: t + e.d * 0.5, t1: T, type: 'two', char: e.char }); }
  if (e.kind === 'handcuff') { cues.push({ t: t + e.d * 0.5, kind: 'cuff' }); shots.push({ t0: t, t1: t + e.d * 0.3, type: 'two', char: e.char }); shots.push({ t0: t + e.d * 0.3, t1: t + e.d * 0.85, type: 'hands', char: e.target }); shots.push({ t0: t + e.d * 0.85, t1: T, type: 'two', char: e.char }); }
  if (e.kind === 'faint') cues.push({ t: t + 0.6, kind: 'fall' });
  if (e.kind === 'knockback') { cues.push({ t: t + 0.05, kind: 'hit' }); cues.push({ t: t + e.d * 0.22, kind: 'fall' }); }
  if (e.kind === 'pickpocket') { shots.push({ t0: t, t1: t + e.d * 0.4, type: 'wide' }, { t0: t + e.d * 0.4, t1: t + e.d * 0.78, type: 'hands', char: e.char }, { t0: t + e.d * 0.78, t1: T, type: 'cu', char: e.char }); cues.push({ t: t + e.d * 0.6, kind: 'swish' }); }
  if (e.kind === 'escort') shots.push({ t0: t, t1: T, type: 'two', char: e.char });
  if (e.kind === 'thoughts') { shots.push({ t0: t, t1: T, type: 'wide' }); cues.push({ t, t1: T, kind: 'heartbeat' }); }
  if (e.kind === 'dream') { shots.push({ t0: t, t1: T, type: 'wide' }); cues.push({ t, t1: T, kind: 'dreamhum' }); }
  if (e.kind === 'fight') { for (let x = t + e.d * 0.4; x < T - 0.3; x += 0.34) cues.push({ t: x, kind: 'hit' }); shots.push({ t0: t, t1: T, type: 'two', char: e.char }); }
  if (e.kind === 'slap') cues.push({ t: t + e.d * 0.62, kind: 'slap' });
  if (e.kind === 'high_five') cues.push({ t: t + e.d * 0.55, kind: 'slap' });
  if (e.kind === 'slip') cues.push({ t: t + 0.25, kind: 'whoosh' }, { t: t + 0.6, kind: 'fall' });
  if (e.kind === 'handshake' || e.kind === 'high_five' || e.kind === 'shoulder_hand') shots.push({ t0: t + e.d * 0.3, t1: T, type: 'two', char: e.char });
  if (e.kind === 'push') cues.push({ t: t + e.d * 0.55, kind: 'grab' });
  if (e.kind === 'hug' || e.kind === 'give') shots.push({ t0: t + e.d * 0.35, t1: T, type: 'two', char: e.char });
  if (e.kind === 'sleep') cues.push({ t: T, t1: T + 6, kind: 'snore' });
  if (e.kind === 'go_to' && e.place === 'cell') cues.push({ t: T - 0.2, kind: 'clank' });
}
function chaseShots(e, t0, t1, shots, cont) {
  const seq = e.kind === 'car_chase' ? [{ type: 'wide' }, { type: 'drone' }, { type: 'front', vehicle: e.vehicle }, { type: 'wheels', vehicle: e.vehicle }, { type: 'vehicle', vehicle: e.chaser }, { type: 'front', vehicle: e.chaser }, { type: 'drone' }, { type: 'speaker', char: e.char }]
    : [{ type: 'wide' }, { type: 'speaker', char: e.char }, { type: 'wide' }, ...(e.chasers || []).slice(0, 2).map((c) => ({ type: 'speaker', char: c }))];
  if (cont) return; // lines during the chase use their own speaker shots
  let i = 0; for (let x = t0; x < t1 - 0.3; x += 1.8, i++) shots.push({ t0: x, t1: Math.min(t1, x + 1.8), ...seq[i % seq.length] });
}

// who is listening and which shot to use for a line (court: shoot over the judge's shoulder, the judge over the others')
function director(sc, l, n, prev, story) {
  if (l.char === 'narrator') return { type: 'wide' };
  const role = (id) => (story.characters.find((c) => c.id === id)?.role || '').toLowerCase();
  const judge = sc.cast.find((id) => /judge|magistrate|jaj/.test(role(id)));
  let listener = prev && prev !== l.char && sc.cast.includes(prev) ? prev : sc.cast.find((id) => id !== l.char) || null;
  if (judge && l.char !== judge) listener = judge;
  if (n === 0) return { type: 'two', listener };
  const pat = ['ots', 'cu', 'ots', 'two', 'cu', 'ots'][n % 6];
  return { type: listener || pat === 'cu' ? pat : 'speaker', listener, react: pat === 'cu' && !!listener && n % 4 === 1 };
}

// Second pass once every line has a duration: lay out the real times.
export function finalize(tl) {
  { const has = (sc, pl) => { const b = tl.backgrounds?.[sc.background]; if (!b) return false; if ((b.seats || []).some((m) => m.type === pl)) return true; const k = { fridge: 'fridge', stove: 'kitchen', tv: 'tv', door: 'door' }[pl]; return !!k && (b.builder?.items || []).some((it) => it.k === k); };
    for (const sc of tl.scenes) if (sc._events) sc._events = sc._events.filter((e) => !(e.kind === 'go_to' && e.soft && !has(sc, e.place))); } /* v1.54.61 no fridge in this room: no walk to it */
  /* v1.54.61 rooms of one home, one after the other: whoever is in both scenes leaves the first room through its door and comes into the next through that room's door (Life & motion → off) */
  if (tl.mode === 'stage' && tl.edits?.linkRooms !== false) for (let i = 1; i < tl.scenes.length; i++) { const A = tl.scenes[i - 1], B = tl.scenes[i]; if (!A._events || !B._events || B._linked) continue;
    const door = (b) => !!(b?.builder && !b.builder.out && (b.builder.items || []).some((it) => it.k === 'door')); if (A.background === B.background || !door(tl.backgrounds?.[A.background]) || !door(tl.backgrounds?.[B.background])) continue;
    const firstLine = (c) => { const k = B._events.findIndex((e) => e.kind === 'line' && e.ref?.char === c); return k < 0 ? 1e9 : k; };
    const who = (B.initial || []).filter((c) => (A.cast || []).includes(c) && !(A.standing || []).includes(c)).sort((x, y) => firstLine(x) - firstLine(y)).slice(0, 2); if (!who.length) continue; B._linked = true;
    for (const c of who) { if (!A._events.some((e) => e.char === c && (e.kind === 'exit' || e.kind === 'run_exit'))) A._events.push({ kind: 'exit', char: c, rel: true, d: DUR.exit, link: true });
      B.initial = B.initial.filter((x) => x !== c); } B._events.unshift(...who.map((c) => ({ kind: 'enter', char: c, rel: true, d: DUR.enter, link: true }))); }
  tl.cards = []; tl.blacks = []; tl.texts = []; tl.poses = [];
  let t = titleSecOf(tl.buildOpts); const shots = []; const cues = [];
  for (const sc of tl.scenes) {
    sc.start = t; const cue0 = cues.length; cues.push({ t, kind: 'scene', location: sc.location });
    const est = sc.index === 0 ? 1.8 : 1.4; shots.push({ t0: t, t1: t + est, type: 'wide' }); t += est;
    sc.events = []; const busy = {}; let lineN = 0, prevSpeaker = null; // a character finishes one gesture before the next action / gesture
    sc.bt = []; let chase_ = null; /* v1.76 a running chase ends when somebody who is not in it speaks ("Ruko!") or when one of the runners does something else */ let span_ = 0, owe_ = 0; for (const e of sc._events) { const lastSpan = span_; span_ = 0; const t_in = t; if (e.bi != null && sc.bt[sc.bt.length - 1]?.[0] !== e.bi) sc.bt.push([e.bi, +t.toFixed(3)]); /* editor: when each story beat starts */
      if (chase_) { const inv = [chase_.char, ...(chase_.chasers || [])]; const stops = e.kind === 'line' ? e.ref.char !== 'narrator' && !inv.includes(e.ref.char) : (e.kind === 'gesture' || e.kind === 'pose') && !/^(point|shout|look_around|angry|shock)$/.test(e.name || ''); if (stops) { t = Math.max(t, chase_.t1); chase_.stop = +t.toFixed(3); shots.push({ t0: t, t1: t + 1.1, type: 'wide' }); t += 1.1; chase_ = null; } else if (!['line', 'gesture', 'pose', 'text', 'sfx', 'hold', 'card'].includes(e.kind)) chase_ = null; }
      if (e.kind === 'line') {
        const l = e.ref; t += Math.max(0, Math.min(5, Number(l.pause) || 0)); /* editor: a pause before the line */ l.start = t; l.end = t + l.duration; t = l.end + 0.32 + Math.max(0, Math.min(3, Number(l.after) || 0)); /* v1.78 room for the reaction */ span_ = t - t_in;
        // director: establishing two-shot, then over-the-shoulder / close-up / stage two-shot; reaction shots on long lines
        const dir = director(sc, l, lineN++, prevSpeaker, tl.story); if (l.via === 'phone' && !(sc.initial || []).includes(l.char) && !sc.events.some((x) => x.kind === 'enter' && x.char === l.char)) { const here = (c_) => c_ && c_ !== 'narrator' && c_ !== l.char && (sc.initial || []).includes(c_); const SL = tl.lines.filter((x) => x.scene === l.scene), li = SL.indexOf(l); const who = [SL.slice(li + 1).find((x) => x.via !== 'phone')?.char, prevSpeaker, ...(sc.initial || [])].find(here); if (who) { l.to = who; const ph = sc.events.findLast?.((x) => x.kind === 'gesture' && x.name === 'phone' && x.char === who); if (ph && l.start - ph.t1 < 2.5) { ph.t1 = l.end + 0.2; busy[who] = l.end + 0.2; } else if (!busy[who] || busy[who] <= l.start) { sc.events.push({ kind: 'gesture', name: 'phone', char: who, t0: l.start - 0.3, t1: l.end + 0.2 }); busy[who] = l.end + 0.2; } shots.push({ t0: l.start - 0.15, t1: t, type: 'react', char: who }); continue; } } /* v1.78 heard through the phone: we see the one who listens */
        if (dir.react && l.duration > 3.6 && !(l._beat?.camera && l.char !== 'narrator')) { const cut = l.start + l.duration * 0.62; shots.push({ t0: l.start - 0.15, t1: cut, type: dir.type, char: l.char, listener: dir.listener }); shots.push({ t0: cut, t1: t, type: 'react', char: dir.listener, listener: l.char }); }
        else if (l._beat?.camera && l.char !== 'narrator') { const B = l._beat; const c1 = B.camChar && sc.cast.includes(B.camChar) ? B.camChar : l.char; const mid = B.camera2 ? l.start + l.duration * (B.at || 0.55) : t; shots.push({ t0: l.start - 0.15, t1: mid, type: B.camera, char: c1, listener: B.camChar && B.camChar !== l.char ? l.char : dir.listener, script: 1 }); if (B.camera2) { const c2 = B.camChar2 && sc.cast.includes(B.camChar2) ? B.camChar2 : c1; shots.push({ t0: mid, t1: t, type: B.camera2, char: c2, listener: c2 !== l.char ? l.char : dir.listener, script: 1 }); } } // the script's own camera for this line
        else shots.push({ t0: l.start - 0.15, t1: t, type: dir.type, char: l.char, listener: dir.listener });
        if (l.char !== 'narrator') prevSpeaker = l.char;
      } else if (['eid', 'christmas', 'moving_view'].includes(e.kind)) {
        const { d, ...rest } = e; sc.events.push({ ...rest, t0: t, t1: t + 0.1 }); cues.push({ t, t1: null, kind: e.kind === 'christmas' ? 'jingle' : e.kind === 'eid' ? 'eidcheer' : 'ride', vkind: e.vkind, scene: sc.index });
      } else if (e.kind === 'battery' || e.kind === 'big_text') {
        const { d, ...rest } = e; sc.events.push({ ...rest, t0: t, t1: t + (d || 0.1) }); if (e.kind === 'big_text') { cues.push({ t, kind: 'whoosh2' }); t += Math.min(d, 1.2); }
      } else if (['holi', 'diwali', 'cracker', 'fly_by'].includes(e.kind)) {
        const { d, ...rest } = e; sc.events.push({ ...rest, t0: t, t1: t + (e.d || 0.1) });
        if (e.kind === 'holi' || e.kind === 'diwali') cues.push({ t, t1: null, kind: e.kind, scene: sc.index });
        if (e.kind === 'cracker') cues.push(e.type === 'bomb' ? { t: t + 1, kind: 'bang' } : { t, t1: t + e.d, kind: 'anaar' });
        if (e.kind === 'fly_by') cues.push({ t, t1: t + e.d, kind: /^heli/.test(e.vehicle) ? 'heli' : 'jet' });
      } else if (e.kind === 'fire' || e.kind === 'fire_out') {
        const { d, ...rest } = e; sc.events.push({ ...rest, t0: t, t1: t + (e.d || 0.1) }); if (e.kind === 'fire') cues.push({ t, t1: null, kind: 'fire', scene: sc.index }); else cues.push({ t, kind: 'fire_out', scene: sc.index });
      } else if (e.kind === 'animal' || e.kind === 'crowd') {
        const bk = 'animal:' + (e.animal || 'crowd'); const g0 = Math.max(t, busy[bk] || 0); const { d, ...rest } = e; sc.events.push({ ...rest, t0: g0, t1: g0 + e.d }); busy[bk] = g0 + e.d;
        if (e.kind === 'animal') { if (e.act === 'bark') { cues.push({ t: g0 + 0.15, kind: 'bark' }); cues.push({ t: g0 + 0.85, kind: 'bark' }); } if (e.act === 'moo') cues.push({ t: g0 + 0.2, kind: 'moo' }); if (e.act === 'neigh') cues.push({ t: g0 + 0.2, kind: 'neigh' });
          if (e.animal === 'horse' && ['enter', 'exit', 'run', 'follow'].includes(e.act)) cues.push({ t: g0, t1: g0 + e.d, kind: 'hooves', run: e.act === 'run' }); if (e.animal === 'dog' && e.act === 'run') cues.push({ t: g0 + 0.3, kind: 'bark' }); if (['bleat', 'meow', 'trumpet', 'roar', 'chatter'].includes(e.act)) cues.push({ t: g0 + 0.2, kind: e.act }); if (e.animal === 'monkey' && e.act === 'jump') cues.push({ t: g0 + 0.2, kind: 'chatter' }); if (e.act === 'fly') cues.push({ t: g0, t1: g0 + e.d, kind: 'chirps' }); }
        t = Math.max(t, g0) + (e.kind === 'crowd' ? 0 : 0.25);
      } else if (e.kind === 'card') {
        (tl.cards ||= []).push({ text: e.text, t0: t, t1: t + e.d }); shots.push({ t0: t, t1: t + e.d, type: 'wide' }); t += e.d;
      } else if (e.kind === 'hold') { if (e.eat) { const left = e.d - lastSpan - owe_; owe_ = Math.max(0, -left); e.d = Math.max(0, left); } /* a long line that runs over: the next empty time gives the rest back */ /* editor: a line dropped into empty time uses that time (what comes after keeps its time) */ if (e.d < 0.05) continue;
        shots.push({ t0: t, t1: t + e.d, type: e.camera, char: e.char || undefined, ...(e.speed ? { speed: e.speed } : {}) }); t += e.d;
      } else if (e.kind === 'pose') { const { label, ...vals } = POSE_PRESETS[e.preset]; const p0 = e.act ? Math.max(t, busy[e.char] || 0) : t; if (e.act) busy[e.char] = p0 + e.dur; tl.poses.push({ scene: sc.index, char: e.char, at: +(p0 - sc.start).toFixed(2), dur: e.dur, label: label.replace(/^\S+\s/, ''), ...JSON.parse(JSON.stringify(vals)), ...(e.emotion ? { emotion: e.emotion } : {}) });
      } else if (e.kind === 'text') { tl.texts.push({ scene: sc.index, at: +(t - sc.start).toFixed(2), dur: e.dur, text: e.text, sub: e.sub, style: e.style, anim: 'auto' });
      } else if (e.kind === 'sfx') { if (e.gen) cues.push({ t, kind: 'gen', name: e.gen, ...(e.dur ? { dur: e.dur } : {}), ...(e.gain ? { gain: e.gain } : {}) });
      } else if (e.kind === 'black') { tl.blacks.push({ t0: t, t1: t + e.d }); shots.push({ t0: t, t1: t + e.d, type: 'wide' }); t += e.d;
      } else if (e.kind === 'gesture') {
        const g0 = Math.max(t, busy[e.char] || 0); sc.events.push({ kind: 'gesture', name: e.name, char: e.char, t0: g0, t1: g0 + e.d, ...(e.target ? { target: e.target } : {}) }); busy[e.char] = g0 + e.d; t = Math.max(t + 0.25, g0 + 0.25);
      } else {
        { const pv = sc.events[sc.events.length - 1]; if (pv && /^(exit|run_exit|enter)$/.test(e.kind) && pv.kind === e.kind && pv.char !== e.char && !e.link && !pv.link && Math.abs(pv.t1 - t) < 0.02) t = pv.t0; } /* v1.76 people who leave (or come) together do it at the same time: no empty picture afterwards */
        if (/^(exit|run_exit)$/.test(e.kind) && !e.link) { const L_ = sc._events; for (let j = L_.indexOf(e) + 1; j < L_.length && L_[j].kind === e.kind && !L_[j].link; j++) t = Math.max(t, busy[L_[j].char] || 0); } /* v1.76 the first one waits until everybody who leaves with them has finished their move */
        t = Math.max(t, busy[e.char] || 0, e.target ? busy[e.target] || 0 : 0);
        const { rel, d, ...rest } = e; sc.events.push({ ...rest, target: e.target || null, t0: t, t1: t + e.d }); if (e.kind === 'foot_chase') chase_ = sc.events[sc.events.length - 1];
        actionCues(e, t, sc, cues, shots);
        if (e.kind === 'enter' || e.kind === 'exit' || e.kind === 'run_exit') cues.push({ t: e.kind === 'enter' ? t : t + e.d - 0.4, kind: 'door', location: sc.location });
        if (['enter', 'exit', 'run_exit', 'walk_to', 'sit', 'stand', 'go_to'].includes(e.kind)) cues.push({ t, t1: t + e.d, kind: e.kind === 'run_exit' ? 'run' : e.kind === 'sit' ? 'sit' : e.kind === 'stand' ? 'stand' : 'walk' });
        if (!['car_chase', 'foot_chase', 'handcuff', 'catch', 'baraat', 'explosion', 'game', 'birthday', 'rakhi', 'garba', 'pickpocket', 'beat', 'escort', 'hold_hands', 'let_go', 'thoughts', 'dream'].includes(e.kind)) shots.push({ t0: t, t1: t + e.d, type: 'wide' }); t += e.d;
      }
    }
    sc.btEnd = +t.toFixed(3); t = Math.max(t, ...Object.values(busy)); t += 0.9; sc.end = t; { const bl = tl.blacks[tl.blacks.length - 1]; if (bl && Math.abs(bl.t1 - sc.btEnd) < 0.01 && bl.t0 >= sc.start) { bl.t1 = sc.end; bl.toEnd = true; const sh = shots.find((x) => x.type === 'wide' && Math.abs(x.t0 - bl.t0) < 0.001); if (sh) sh.t1 = sc.end; } } /* v1.54.37 a fade-out at the end of a scene stays black to the scene's end (the scene did not come back for a moment) */ for (let ci = cue0; ci < cues.length; ci++) { const c = cues[ci]; if (c.kind === 'gen' && c.dur && c.t + c.dur > sc.end) c.dur = Math.max(0.5, sc.end - c.t); } /* a long sound (machine hum) ends with its scene */ shots.push({ t0: t - 0.9, t1: t, type: 'wide' });
    for (const c of cues) if (['holi', 'diwali', 'jingle', 'eidcheer', 'ride'].includes(c.kind) && c.scene === sc.index && c.t1 == null) c.t1 = sc.end;
    for (const c of cues) if (c.kind === 'fire' && c.scene === sc.index && c.t1 == null) { const out = cues.find((x) => x.kind === 'fire_out' && x.scene === sc.index && x.t > c.t); c.t1 = out ? out.t + 2 : sc.end; }
    for (const e of sc.events) if (e.kind === 'garba') { const nx = sc.events.find((x) => x.t0 >= e.t1 - 0.01 && x !== e && !['gesture', 'animal', 'crowd', 'fire', 'fire_out', 'holi', 'diwali', 'cracker', 'fly_by', 'eid', 'christmas', 'moving_view'].includes(x.kind)); const until = Math.max(e.t1, nx ? nx.t0 : sc.end - 0.4); cues.push({ t: e.t0, t1: until, kind: 'garba' }); shots.push({ t0: e.t0, t1: until, type: 'wide' }); }
    for (const e of sc.events) if (e.kind === 'birthday') { const nx = sc.events.find((x) => x.t0 >= e.t1 - 0.01 && x !== e && !['gesture', 'animal', 'crowd', 'fire', 'fire_out', 'holi', 'diwali', 'cracker', 'fly_by'].includes(x.kind)); const until = Math.max(e.t1, nx ? nx.t0 : sc.end - 0.4); cues.push({ t: e.t0, t1: until, kind: 'bday' }); const D = until - e.t0; const at = (q) => e.t0 + D * q;
      shots.push({ t0: at(0), t1: at(0.2), type: 'wide' }, { t0: at(0.2), t1: at(0.32), type: 'cu', char: e.char }, { t0: at(0.32), t1: at(0.42), type: 'wide' }, { t0: at(0.42), t1: at(0.55), type: 'cu', char: e.char }, { t0: at(0.55), t1: at(0.76), type: 'cake' }, { t0: at(0.76), t1: at(0.92), type: 'two', char: e.char }, { t0: at(0.92), t1: until, type: 'wide' }); }
    for (const e of sc.events) if (e.kind === 'game' || e.kind === 'swim') { const nx = sc.events.find((x) => x.t0 >= e.t1 - 0.01 && x !== e && !['gesture', 'animal', 'crowd', 'fire', 'fire_out'].includes(x.kind)); const until = Math.max(e.t1, nx ? nx.t0 : sc.end - 0.4);
      if (e.kind === 'swim') cues.push({ t: e.t0, t1: until, kind: 'swim' });
      else { if (e.game === 'cricket') for (let x = e.t0 + 3.2 * 0.6; x < until; x += 3.2) cues.push({ t: x, kind: 'bat' }); if (e.game === 'football') for (let x = e.t0 + 0.3; x < until; x += 2.4) cues.push({ t: x, kind: 'kick' }); cues.push({ t: e.t0, t1: until, kind: 'kids', game: e.game });
      } }
    for (const e of sc.events) if (e.kind === 'beat') { const nx = sc.events.find((x) => x.t0 >= e.t1 - 0.01 && x !== e && !['gesture', 'animal', 'crowd', 'fire', 'fire_out', 'moving_view'].includes(x.kind)); const until = Math.max(e.t1, nx ? nx.t0 : sc.end - 0.4);
      let k = 0; for (let x = e.t0 + 1.0; x < until - 0.2; x += 0.27 + ((k = (k * 7 + 3) % 11) % 4) * 0.06) cues.push({ t: x, kind: k % 3 ? 'hit' : 'slap' }); cues.push({ t: e.t0 + 0.8, t1: until, kind: 'cheer', angry: true });
      for (let j = shots.length - 1; j >= 0; j--) if (shots[j].t0 >= e.t0 - 0.2 && shots[j].t0 < until) shots.splice(j, 1); // the beating owns the camera (lines spoken during it too)
      const ws = [e.char, ...(e.with || [])]; let i = 0; for (let x = e.t0; x < until - 0.3; x += 1.6, i++) shots.push({ t0: x, t1: Math.min(until, x + 1.6), ...[{ type: 'wide' }, { type: 'two', char: ws[1] || e.char }, { type: 'cu', char: e.char }, { type: 'wide' }, { type: 'two', char: ws[2] || ws[1] || e.char }, { type: 'speaker', char: e.char }][i % 6] }); }
    for (const e of sc.events) if (e.kind === 'baraat') { const nx = sc.events.find((x) => x.t0 >= e.t1 - 0.01 && x !== e && !['gesture', 'animal', 'crowd'].includes(x.kind)); const until = Math.max(e.t1, nx ? nx.t0 : sc.end - 0.4); cues.push({ t: e.t0, t1: until + 0.5, kind: 'baraat' }); cues.push({ t: e.t0, t1: until, kind: 'hooves' }); }
    for (const e of sc.events) if (e.kind === 'car_chase' || e.kind === 'foot_chase') { const nx = sc.events.find((x) => x.t0 >= e.t1 - 0.01 && x !== e && x.kind !== 'gesture'); const until = Math.max(e.t1, Math.min(e.stop || 1e9, nx ? nx.t0 : sc.end - 0.4));
      cues.push({ t: e.t0, t1: until, kind: e.kind === 'car_chase' ? 'chase_car' : 'chase_foot', police: e.kind === 'car_chase' && /police/.test(e.chaser || '') });
      if (e.kind === 'car_chase') { cues.push({ t: until - 0.3, kind: 'screech' }); }
      // keep the chase camera going through the lines spoken during the chase
      if (until > e.t1) chaseShots(e, e.t1, until, shots, true); }
    delete sc._events;
  }
  tl.end = t + endSecOf(tl.buildOpts); tl.duration = tl.end; { const ls = tl.scenes[tl.scenes.length - 1], bl = tl.blacks[tl.blacks.length - 1]; if (ls && bl && Math.abs(bl.t1 - ls.end) < 0.01) { bl.t1 = tl.end; bl.toEnd = true; } } /* v1.54.37 a fade-out that ends the story stays black under the end card */
  tl.durationInFrames = Math.ceil(tl.duration * FPS);
  // weather cues: thunder every 7–14 s in storm scenes (deterministic)
  for (const sc of tl.scenes) if (sc.weather === 'storm') { let k = sc.index * 7 + 3; for (let x = sc.start + 2.5; x < sc.end - 1; x += 7 + ((k = (k * 13 + 5) % 17) % 8)) cues.push({ t: x, kind: 'thunder' }); }
  tl.cues = cues;
  // merge / clean shots: later shot wins; drop very short speaker shots
  shots.sort((a, b) => a.t0 - b.t0);
  const clean = [];
  for (const s of shots) {
    if (['vehicle', 'hands', 'drone', 'front', 'wheels', 'cake', 'react'].includes(s.type)) { const prev = clean[clean.length - 1]; if (prev && s.t0 < prev.t1) prev.t1 = Math.max(prev.t0 + 0.01, s.t0); clean.push({ ...s }); continue; }
    const prev = clean[clean.length - 1];
    if (prev && s.t0 < prev.t1) prev.t1 = Math.max(prev.t0 + 0.01, s.t0);
    if (prev && prev.type === s.type && prev.char === s.char && (prev.speed || '') === (s.speed || '') && (prev.dir || '') === (s.dir || '') && !['push', 'pull', 'pan', 'yoyo', 'tilt_up', 'tilt_down', 'crane_up', 'crane_down', 'orbit', 'arc', 'spiral', 'truck', 'crash_zoom', 'snap_zoom_out', 'whip_pan', 'focus_pull', 'dolly_zoom', 'fpv', 'bullet_time', 'aerial_orbit'].includes(s.type) && s.t0 - prev.t1 < 0.05) { prev.t1 = s.t1; continue; }
    clean.push({ ...s });
  }
  for (let i = 1; i < clean.length; i++) if (clean[i].t1 - clean[i].t0 < 1.0 && !clean[i].script && !['wide', 'vehicle', 'hands', 'drone', 'front', 'wheels', 'react', 'cake'].includes(clean[i].type)) clean[i].type = clean[i - 1].type, clean[i].char = clean[i - 1].char;
  tl.shots = clean.filter((s) => s.t1 > s.t0); for (const s of tl.shots) delete s.script;
  for (const l of tl.lines) { delete l._beat; delete l._pending; delete l._shot; }
  return tl;
}
