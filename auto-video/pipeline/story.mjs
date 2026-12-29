// Step 1: Gemini writes the story (outline first, then every scene's beats) as strict JSON.
// Uses Gemini's OpenAI-compatible endpoint with the key as a Bearer token.
import { CATEGORIES, LOCATIONS, ACTIONS, TIMES_OF_DAY, VEHICLES, MARKS } from './config.mjs';
import { movesHelp } from './moves.mjs';

import { askJSON, parseJSON } from './ai.mjs';

const SYSTEM = `You are a screenwriter for short animated 3D videos for an Indian audience.
Dialogue is spoken by Hindi text-to-speech, so every line has three versions:
- "hindi": natural spoken Hindi in Devanagari script (English words written in Devanagari, e.g. "कॉफ़ी", "प्लीज़").
- "hinglish": the same line in Roman Hinglish (e.g. "Do cappuccino, please.").
- "english": an English translation.
Keep each line short (max ~14 words). Characters are Indian unless the user says otherwise.
WRITE IT LIKE A REAL FILM / WEB SERIES SCREENPLAY, not a summary:
- Every scene has a goal, a conflict and a turn (something changes by its end). Enter late, leave early.
- Conversations are real back-and-forth: 6–14 short lines per talk, people interrupt, dodge, joke, get angry, go quiet, ask follow-up questions, react ("Kya?!", "Matlab?", a laugh, a sigh). Never one long speech that explains everything.
- Subtext: people do not say their feelings directly; show them with reactions, pauses and actions between the lines (sip, look_around, think, shock, angry, walk_to, sit/stand, cry, laugh…).
- Each character has an own voice (a boss talks short, a kid asks questions, a dadi uses proverbs, a friend teases) and a clear want.
- Build the story in beats: hook in the first 10 seconds, rising stakes, a midpoint surprise, the low point, a twist, an emotional or funny payoff; plant small details early and pay them off later.
- Use narration only to jump time or show a thought; act out everything else.
Return ONLY valid JSON, no markdown.`;
const LANG_RULE = {
  english: 'LANGUAGE: this is an ENGLISH video. Write every spoken line in natural, simple English in "english" and put the SAME English text in "hinglish" and "hindi" too (they are spoken by an English voice). Title (also "title_hindi"), narration, cards, big_text and thoughts items: English only. Characters can still be Indian.',
  hindi: 'LANGUAGE: Hindi video (Hindi voices). On-screen words (cards, big_text, thoughts items, title) in Devanagari Hindi.',
  hinglish: 'LANGUAGE: Hindi voices, Roman Hinglish on screen: cards, big_text and thoughts items in Roman Hinglish.',
};
export const sys = (language = 'hinglish') => `${SYSTEM}\n${LANG_RULE[language] || LANG_RULE.hinglish}`;
// characters that must be used as they are (picked from the library, or the series cast)
/* v1.56.11 a 9:16-only video: few people per scene, so all fit in the tall frame */
const vertRule = (plan = {}) => (plan.vertical ? '\nThis is a VERTICAL 9:16 video (YouTube Shorts / Reels): keep at most 3 characters in each scene (2 is best), keep them close together, and keep scenes short and punchy with a hook in the first seconds.' : '');
function castRule(fixed = [], plan = {}) { return castRule0(fixed, plan) + vertRule(plan); }
function castRule0(fixed = [], plan = {}) { const lead = plan.lead && fixed.find((c) => c.id === plan.lead || c.castId === plan.lead);
  const roles = `${lead ? `\nThe MAIN character (the hero the story follows from start to end) is ${lead.name} (id "${lead.id}").` : plan.mains ? '\nCreate the main character (the hero) yourself so that it fits the genre.' : ''}${plan.mains ? `\nThe story has exactly ${plan.mains} main character${plan.mains > 1 ? 's' : ''} with big roles (the hero included); every other character is a small side role that the genre needs (e.g. crime: inspector, constable, witness; family drama: parents, relatives).` : ''}`;
  if (!fixed.length) return roles;
  if (plan.only) return roles + `\nUse EXACTLY these characters (no other named characters; unnamed crowd is fine). Keep their ids, names, gender, age and role:\n${fixed.map((c) => `- ${JSON.stringify(Object.fromEntries(Object.entries(c).filter(([k]) => !['castId', 'voice'].includes(k))))}`).join('\n')}`;
  return roles + `\nUse these EXISTING characters with exactly these ids, names, gender, age and role (their look is fixed, copy their colours):\n${fixed.map((c) => `- ${JSON.stringify(Object.fromEntries(Object.entries(c).filter(([k]) => !['castId', 'voice'].includes(k))))}`).join('\n')}\nAdd new characters only when the story needs them (with new ids).`; }
function seriesRule(se) { if (!se) return '';
  return `\nThis is EPISODE ${se.episode} of the series "${se.title}"${se.logline ? ` (${se.logline})` : ''}.${se.previous.length ? `\nStory so far:\n${se.previous.join('\n')}${se.lastEnding ? `\nThe last episode ended with: ${se.lastEnding}` : ''}\nContinue from there with NEW events (do not repeat old episodes); keep every character's name, personality and relationships.` : '\nStart the series: introduce the main characters and the big question of the series.'}${se.homes?.length ? `\nTheir home in every episode: ${[...new Set(se.homes.map((h) => h.home))].join(', ')} — scenes at home use these rooms (ids: ${se.homes.map((h) => h.id).join(', ')}).` : ''}\nEnd with a hook for the next episode. Also add to the JSON: "episode_summary":"3 sentences of what happened in this episode","next_hook":"one line: the open question for the next episode".`; }

export async function writeStory({ category, minutes, idea = '', chain = [], actors = [], backgrounds = [], chars = 'auto', language = 'hinglish', fixed = [], series = null, bgMode = 'existing', plan = {}, onLog = () => {}, onProgress = () => {} }) {
  if (minutes > 12) return writeLongStory({ category, minutes, idea, chain, actors, backgrounds, chars, language, fixed, series, bgMode, plan, onLog, onProgress }); /* feature-length: acts → scenes → dialogue */
  // 1) whole story in ONE request (saves free quota: 1 request per video)
  onProgress(0, 1, 'Writing the whole story (1 request)');
  try {
    const { value, used } = await askJSON(chain, { user: buildPastePrompt({ category, minutes, idea, actors, backgrounds, chars, language, fixed, series, bgMode, plan }), onLog, validate: (j) => keepCast(storyFromObject(j, minutes), fixed) });
    onLog(`Story written by ${used.provider} · ${used.model}`); onProgress(1, 1, 'Story ready');
    return { ...value, category, minutes };
  } catch (e) { if (!e.cut) throw e; onLog('Story too long for one reply — writing it scene by scene…'); }
  // 2) fallback for very long videos: outline, then each scene
  const gemini = async (messages, o) => (await askJSON(chain, { system: messages.find((m) => m.role === 'system')?.content, user: messages.filter((m) => m.role !== 'system').map((m) => m.content).join('\n\n'), onLog: o.onLog })).value;
  const key = null, models = null;
  const cat = CATEGORIES[category] || CATEGORIES.drama;
  const totalSec = Math.round(minutes * 60);
  const nScenes = Math.max(2, Math.min(18, Math.round(minutes * 1.6)));
  const locs = Object.entries(LOCATIONS).map(([k, v]) => `"${k}": ${v}`).join('\n');
  const actorList = actors.map((a) => `"${a.id}": ${a.gender}, ${a.age}${a.tags?.length ? ', ' + a.tags.join('/') : ''}`).join('\n');
  onLog(`Gemini: outline (${nScenes} scenes, ~${totalSec}s)`); onProgress(0, nScenes + 1, 'Writing outline');
  const outline = await gemini([
    { role: 'system', content: sys(language) },
    { role: 'user', content: `Write the outline of ${cat.hint}. Category: ${cat.label}. Total length about ${totalSec} seconds.
${idea ? `User idea / title: ${idea}` : 'Invent an original title and idea.'}
Use 2 to 5 characters. Use about ${nScenes} scenes.${castRule(fixed, plan)}${seriesRule(series)}
${actorList ? `Each character is played by one of these 3D actors (pick the best match by gender/age/role, use different actors where possible, write its id in "model"):\n${actorList}\n` : ''} Each scene happens in ONE of these locations (use the key):
${locs}
JSON shape:
{"title":"Hinglish title","title_hindi":"हिंदी शीर्षक","logline":"one line","moral":"optional last line message or empty",
 "characters":[{"id":"short_lowercase_id","name":"Indian name","gender":"male|female","age":"child|young|adult|old","role":"e.g. detective","top_color":"#hex","bottom_color":"#hex","hair_color":"#hex","personality":"few words","model":"actor id"}],
 "scenes":[{"location":"one key from the list","time_of_day":"${TIMES_OF_DAY.join('|')}","present":["character ids"],"summary":"what happens","seconds":number}]}
The scene seconds must add up to about ${totalSec}.` }], { key, models, onLog });
  normalizeOutline(outline, totalSec); let doneScenes = 0; onProgress(1, outline.scenes.length + 1, 'Outline ready');
  // Step 2: beats for each scene
  const out = { ...outline, category, minutes, scenes: [] };
  const charList = outline.characters.map((c) => `${c.id} (${c.name}, ${c.gender}, ${c.age}, ${c.role})`).join('; ');
  const jobs = outline.scenes.map((sc, i) => async () => {
    onLog(`Gemini: scene ${i + 1}/${outline.scenes.length} dialogue`);
    const lines = Math.max(4, Math.round(sc.seconds / 3.4));
    const prev = outline.scenes.slice(0, i).map((s, k) => `${k + 1}. ${s.summary}`).join('\n');
    const res = await gemini([
        { role: 'system', content: sys(language) },
      { role: 'user', content: `Story "${outline.title}" (${cat.label}). ${outline.logline}
Characters: ${charList}
Previous scenes:\n${prev || '(this is the first scene)'}
Now write scene ${i + 1}: location "${sc.location}" at ${sc.time_of_day}. Present: ${sc.present.join(', ')}. Summary: ${sc.summary}
Write about ${lines} dialogue lines (scene length about ${sc.seconds} seconds) as a real back-and-forth conversation with reactions, with actions between the lines.
Allowed actions (use exactly these words): ${ACTIONS.join(', ')}.
- "enter"/"exit"/"run_exit": a character comes into / leaves the place. Characters already present at the start do not need "enter".
- "sit"/"stand": sit down on a chair/sofa/bench or stand up. "walk_to" needs "target": another character id.
JSON shape: {"beats":[{"type":"action","char":"id","action":"one allowed action","target":"optional id"},
 {"type":"line","char":"id","emotion":"neutral|happy|sad|angry|surprised|scared","hindi":"देवनागरी","hinglish":"Roman Hinglish","english":"English"}]}` }], { key, models, onLog });
    const scene = { ...sc, beats: normalizeBeats(res.beats || [], outline.characters, sc) };
    out.scenes[i] = scene; doneScenes++; onProgress(1 + doneScenes, outline.scenes.length + 1, `Scene ${doneScenes}/${outline.scenes.length} dialogue`);
  });
  await runPool(jobs, 1); // one at a time: free keys allow only a few requests per minute
  return keepCast(out, fixed);
}

async function runPool(jobs, n) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < jobs.length) { const j = i++; await jobs[j](); } })); }

const HEX = /^#?[0-9a-f]{6}$/i;
function normalizeOutline(o, totalSec) {
  if (!Array.isArray(o.characters) || !o.characters.length) throw new Error('Gemini returned no characters');
  o.title = String(o.title || 'Untitled');
  const ids = new Set();
  o.characters = o.characters.slice(0, 12).map((c, i) => {
    let id = String(c.id || c.name || 'c' + i).toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 16) || 'c' + i; while (ids.has(id)) id += i; ids.add(id);
    const col = (v, d) => (HEX.test(String(v || '')) ? '#' + String(v).replace('#', '') : d);
    return { id, name: String(c.name || id), gender: c.gender === 'female' ? 'female' : 'male', age: ['child', 'young', 'adult', 'old'].includes(c.age) ? c.age : 'adult',
      role: String(c.role || ''), model: String(c.model || ''), ...Object.fromEntries(['look', 'skin_color', 'hat', 'hat_color', 'castId', 'voice', 'size'].filter((k) => c[k]).map((k) => [k, String(c[k])])), top_color: col(c.top_color, ['#2f5d8a', '#b23a48', '#3f7d4e', '#7a4fa0', '#c98a2b'][i % 5]), bottom_color: col(c.bottom_color, '#2b2b30'), hair_color: col(c.hair_color, c.age === 'old' ? '#d9d9de' : '#1c1612'), personality: String(c.personality || '') };
  });
  const idList = o.characters.map((c) => c.id);
  o.scenes = (o.scenes || []).filter(Boolean).map((s) => ({
    location: LOCATIONS[s.location] ? s.location : 'street', time_of_day: TIMES_OF_DAY.includes(s.time_of_day) ? s.time_of_day : 'day',
    background: s.background ? String(s.background) : '', weather: ['rain', 'storm', 'fog', 'wind', 'snow', 'underwater'].includes(s.weather) ? s.weather : 'none',
    present: (Array.isArray(s.present) ? s.present : []).map((x) => matchId(x, o.characters)).filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).slice(0, 8),
    ...(s.decor && /^(diwali|holi|birthday|wedding|navratri|ganesh|eid|christmas|rakhi)$/i.test(String(s.decor)) ? { decor: String(s.decor).toLowerCase() } : {}), /* v1.54.60 the decor reaches the video */
    summary: String(s.summary || ''), seconds: Math.max(12, Number(s.seconds) || 30) }));
  if (!o.scenes.length) throw new Error('Gemini returned no scenes');
  for (const s of o.scenes) if (!s.present.length) s.present = idList.slice(0, 2);
  const sum = o.scenes.reduce((a, s) => a + s.seconds, 0); for (const s of o.scenes) s.seconds = Math.round(s.seconds * totalSec / sum);
}
function matchId(x, chars) { const v = String(x || '').toLowerCase(); const c = chars.find((c) => c.id === v || c.name.toLowerCase() === v || v.includes(c.id)); return c && c.id; }
export function normalizeBeats(beats, chars, sc) {
  const out = []; const unsupported = [];
  for (const b of beats) {
    if (!b || typeof b !== 'object') continue;
    if (b.type === 'shot' || b.type === 'sfx' || b.type === 'black' || b.type === 'text' || b.type === 'pose') { out.push({ ...b, char: b.char ? matchId(b.char, chars) || null : null }); continue; }
    if (b.type === 'card') { const text = String(b.text || b.hinglish || b.english || '').trim(); if (text) out.push({ type: 'card', text: text.slice(0, 80) }); continue; }
    if (b.type === 'narration' || /^narrat|^sutradhar|^सूत्रधार/i.test(String(b.char || ''))) {
      const hindi = String(b.hindi || b.hinglish || '').trim(), hinglish = String(b.hinglish || b.hindi || '').trim(); if (hindi) out.push({ type: 'line', char: 'narrator', emotion: 'neutral', hindi, hinglish, english: String(b.english || hinglish) });
      continue; }
    if (['fire', 'fire_out', 'explosion', 'holi', 'diwali', 'cracker', 'fly_by', 'eid', 'christmas', 'moving_view'].includes(b.action) && !matchId(b.char, chars)) { out.push({ type: 'action', char: null, action: b.action, target: matchId(b.target, chars) || null, where: b.where, size: b.size, small: b.small, vehicle: b.vehicle, cracker: b.cracker || b.kind, lights: b.lights, fireworks: b.fireworks, diyas: b.diyas }); continue; }
    if (b.action === 'battery' || b.action === 'big_text') { out.push({ type: 'action', char: matchId(b.char, chars) || null, action: b.action, value: Number(b.value ?? b.percent ?? 50), color: HEX.test(String(b.color || '')) ? '#' + String(b.color).replace('#', '') : undefined, text: String(b.text || '').slice(0, 40), seconds: Number(b.seconds) || undefined }); continue; }
    if (b.action === 'animal' || b.action === 'crowd') { // no character needed
      out.push({ type: 'action', char: null, action: b.action, animal: ['dog', 'cow', 'horse', 'goat', 'cat', 'elephant', 'birds', 'monkey', 'tiger'].includes(b.animal) ? b.animal : 'dog', act: String(b.act || 'enter'), target: matchId(b.target, chars) || null, mood: ['dance', 'cheer', 'clap', 'watch', 'walk', 'queue', 'none'].includes(b.mood) ? b.mood : 'watch', count: Number(b.count) || 8 }); continue; }
    const char = matchId(b.char, chars);
    if (b.type !== 'line' && !b.hindi && !b.hinglish && b.action && !ACTIONS.includes(b.action)) { unsupported.push(String(b.action).toLowerCase().slice(0, 30)); continue; }
    if (!char) continue;
    if (b.type === 'line' || b.hindi || b.hinglish) {
      const hindi = String(b.hindi || b.hinglish || '').trim(), hinglish = String(b.hinglish || b.hindi || '').trim();
      if (!hindi) continue;
      out.push({ type: 'line', char, ...(b.via === 'phone' ? { via: 'phone' } : {}), emotion: String(b.emotion || 'neutral'), hindi, hinglish, english: String(b.english || hinglish), ...(b.camera ? { camera: String(b.camera), camLabel: String(b.camLabel || '') } : {}), ...(b.camChar && matchId(b.camChar, chars) ? { camChar: matchId(b.camChar, chars) } : {}), ...(b.how ? { how: String(b.how).slice(0, 80) } : {}), ...(b.look ? { look: String(b.look).slice(0, 60) } : {}), ...(b.camera2 ? { camera2: String(b.camera2), at: Math.min(0.85, Math.max(0.2, Number(b.at) || 0.55)) } : {}), ...(b.camChar2 && matchId(b.camChar2, chars) ? { camChar2: matchId(b.camChar2, chars) } : {}) });
    } else if (ACTIONS.includes(b.action)) {
      const a = { type: 'action', char, action: b.action, target: matchId(b.target, chars) || null };
      if (b.vehicle) a.vehicle = VEHICLES.includes(b.vehicle) ? b.vehicle : 'car';
      if (b.chaser_vehicle) a.chaser_vehicle = VEHICLES.includes(b.chaser_vehicle) ? b.chaser_vehicle : 'police_jeep';
      if (HEX.test(String(b.color || ''))) a.color = '#' + String(b.color).replace('#', '');
      if (b.place && MARKS[b.place]) a.place = b.place;
      if (b.item) { const it = String(b.item).toLowerCase(); a.item = it === 'money' ? 'money' : it === 'ear' ? 'ear' : /coffee|cup|tea|chai|glass|juice/.test(it) ? 'coffee' : it === 'laddu' ? 'laddu' : 'give'; }
      if (Array.isArray(b.items)) a.items = b.items.map((x) => String(x).slice(0, 40)).filter(Boolean).slice(0, 24); if (b.background) a.background = String(b.background); if (b.text) a.text = String(b.text).slice(0, 60);
      if (b.game) a.game = String(b.game); if (b.where) a.where = String(b.where); if (b.size) a.size = Number(b.size); if (b.small) a.small = true;
      if (Number(b.seconds)) a.seconds = Math.max(4, Math.min(20, Number(b.seconds)));
      for (const f of ['with', 'chasers']) if (Array.isArray(b[f])) a[f] = b[f].map((x) => matchId(x, chars)).filter((x) => x && x !== char);
      if (['get_in', 'get_out', 'drive_in', 'drive_away', 'car_chase'].includes(a.action) && !a.vehicle) a.vehicle = a.action === 'car_chase' ? 'car' : 'police_jeep';
      if (a.action === 'car_chase' && !a.chasers?.length && a.target) a.chasers = [a.target];
      if (a.action === 'foot_chase' && !a.chasers?.length && a.target) a.chasers = [a.target];
      out.push(a);
    }
  }
  if (!sc.present.length) sc.present = [...new Set(out.map((b) => b.char).filter((c) => c && c !== 'narrator'))].slice(0, 8);
  // anyone who speaks must be in the scene
  sc.unsupported = [...new Set(unsupported)];
  const arrives = (id) => out.some((x) => x.type === 'action' && ((x.action === 'enter' && x.char === id) || (['drive_in', 'car_chase'].includes(x.action) && (x.char === id || x.with?.includes(id) || x.chasers?.includes(id))) || (x.action === 'foot_chase' && (x.char === id || x.chasers?.includes(id)))));
  for (const b of out) if (b.char && b.char !== 'narrator' && !sc.present.includes(b.char) && sc.present.length < 6 && !arrives(b.char)) sc.present.push(b.char);
  return out;
}

// ---------- "Paste from Gemini app" mode: one prompt → whole story JSON (works with the Gemini app subscription, no API) ----------

function actionHelp(stage) { let mv = ''; try { mv = movesHelp(); } catch {} return `Between dialogue lines add actions (only these words): ${ACTIONS.join(', ')}${mv ? ', move' : ''}.
${mv}
- "enter"/"exit"/"run_exit" = comes in / leaves; "sit"/"stand"; "walk_to" needs "target" = another character id.
- Gestures: wave, nod, laugh, point, think, shock, drink, phone, look_around, hands_up, salute, namaste, cry, angry, clap, examine (magnifying glass), test_tube (lab), torch (flashlight at night), read/file (reads a file), write (notes), gavel (judge).
- Room (in a room made with the chalk room builder: TV, lamp, fan): tv_on / tv_off (remote), lights_off / lights_on (switch — the room goes dark at night), fan_on / fan_off. Using things in a room (the person walks there first if the room has it): fridge_open / fridge_close (kitchen fridge), cook / chop (at the stove), doorbell (rings the bell at the door), write_board (writes on the classroom board).
- Daily life (optional "seconds"): cook (pan at the stove), chop (vegetables), eat, serve (tray with tea), sweep (broom), aarti (temple thali), pray, dance, knock (door), shiver (cold / fear), type (laptop), sleep (lies down asleep; "stand" wakes up). Kitchen/shop/lab: use {"action":"go_to","place":"counter"} first.
- With another person ("target" = their id): hug, fight, push, slap, give (optional "item":"gift|money"), handshake, high_five (friends / a win), shoulder_hand (a friendly hand on the shoulder), pranam_feet (touches an elder's feet).
- Hits ("target" = the other person): punch, kick — the person walks up by themselves.
- Comedy: slip = slips, falls flat (stars spin) and gets up again, dusting off. knockback = a hit throws the person back through the air, they land and get up (put it right after the punch / push of the other person; "char" = the one who flies).
- Things: pick_up = bends down and takes a stone from the ground, throw = throws it (always pick_up first).
- Dances: bhangra, thumka, disco (optional "seconds"). On the floor: sit_floor (knees up), sit_floor_sad (head on the knees).
- Two-wheelers and horse riding use the vehicle actions with "vehicle":"bike|scooter|cycle|horse" (drive_in / get_in / get_out / drive_away; a thief can run away on a bike in a car_chase).
- Animals: {"type":"action","action":"animal","animal":"dog|cow|horse","act":"enter|exit|run|bark|moo|neigh|graze|sit|follow","target":"char id for follow"}.
- Crowd in the background: {"type":"action","action":"crowd","mood":"dance|cheer|clap|watch|walk|queue|none","count":8} (walk = people passing behind, both ways; queue = a line of people waiting at the counter).
- Chalk crowd (chalk / Bean style): mood "class" = school kids at desks (they raise hands), "bazaar" = people walking with bags, "guests" = wedding / party guests clapping and dancing, "garba" = dancers going round in a circle with dandiya sticks, "traffic" = cars, autos, bikes, cycles and a bus driving past on the road (count up to 8); count up to 20. Each crowd brings its own sound (claps, kids' chatter, bazaar noise, garba music, horns).
- Festival decoration of a scene: add "decor":"diwali|holi|birthday|wedding|navratri|ganesh|eid|christmas|rakhi" to the scene (toran, diyas and blinking lights / colour splashes / balloons and a HAPPY BIRTHDAY banner / marigold garlands and lights / Navratri lanterns / a flower mandap with modaks / Eid moon and lanterns / a Christmas tree with gifts / a rakhi thali).
- Weather and evening in chalk places: "weather":"rain|storm|snow|fog" shows in the windows of a built room (and over the whole sky outside, lightning in a storm); "time_of_day":"evening" gives an orange evening sky.
- Fire and blasts: {"type":"action","action":"fire","where":"left|center|right","size":1} (keeps burning, crackling) / {"type":"action","action":"fire_out"} / {"type":"action","char":"id","action":"explosion","where":"right"} (flash, fireball, smoke, debris, everybody near is shocked).
- Rain: use "weather":"rain" or "storm" for the scene and the gesture {"action":"umbrella","seconds":8} for people holding umbrellas.
- Games: {"type":"action","char":"batsman / kid id","action":"game","game":"cricket|ball|skip|kite|tag","with":["bowler / other kids"],"seconds":10} (cricket = bowling, shot, ball flying, fielders clap; ball = throw and catch; skip = skipping rope; kite = kite flying; tag = pakdam-pakdai, running around). Lines can be spoken during the game.
- Water: vehicle "boat" (rowing, on a river / lake background), {"action":"swim","char":"id","seconds":6} (needs water in the background).
- Train: vehicle "train" with drive_in (arrives at the platform and stops), get_in / get_out, drive_away.
- Climb: {"action":"climb","char":"id"} goes up a ladder, or to the "climb" place (tree / wall top) marked in the background; {"action":"climb_down"}.
- More animals: goat (bleat), cat (meow), elephant (trumpet), birds ({"action":"animal","animal":"birds","act":"fly"} — a flock crosses the sky).
- Festivals: {"type":"action","action":"holi"} (colour clouds, everybody gets coloured, dhol) with gestures gulal (throws colour) and pichkari (water gun); {"type":"action","action":"diwali"} (diyas in front, string lights, fireworks in the sky; use time_of_day "night") with gestures diya (holds a lamp) and sparkler (phuljhadi), and {"type":"action","action":"cracker","cracker":"anaar|bomb","where":"right"}.
- Birthday: {"type":"action","char":"birthday person id","action":"birthday","seconds":10} — cake with candles in front, balloons, confetti, the birthday song, everyone claps, candles are blown out at the end.
- Sky: {"type":"action","action":"fly_by","vehicle":"plane|helicopter"} flies across the sky; a helicopter can also land and take off with drive_in / get_in / get_out / drive_away.
- More games: "game":"football" (passing, goal post) and "game":"kabaddi" (raider crosses the line, defenders try to catch).
- Animals: monkey (jump, chatter), tiger (roar, run).
- Weather "snow" for snowfall (hill stories).
- Navratri: {"type":"action","char":"id","action":"garba","with":["dancer ids"],"seconds":12} (circle dance with dandiya sticks, garba beat, lights, crowd dances).
- Raksha Bandhan: {"type":"action","char":"sister id","action":"rakhi","target":"brother id"} (aarti, ties the rakhi — it stays on his wrist — feeds a laddu, he gives a gift).
- Eid: {"type":"action","action":"eid"} (crescent moon, lanterns), gesture salaam, then hugs.
- Christmas: {"type":"action","action":"christmas"} (decorated tree with lights and gifts, Santa caps, jingle bells).
- Travelling inside a train / plane / bus: background of the inside with a "window" place, then {"type":"action","action":"moving_view","vehicle":"train|plane|bus|car"} (the view outside moves, people rock gently, train / plane sound).
- Under water: scene "weather":"underwater" (blue light, bubbles, fish, sea grass); use swim for people.
- Energy meter on screen: {"type":"action","action":"battery","char":"id","value":12} (shows a battery with % above that person; 0–15 red, 100 yellow; change it again later in the story). Big words on screen: {"type":"action","action":"big_text","text":"GO!"}.
- Worry attack: {"action":"thoughts","char":"id","items":["they will laugh","too late now", …],"seconds":5} (red sticky notes swarm around the person). Dream / memory / imagination: {"action":"dream","char":"id","background":"bg id or place","with":["ids in the dream"],"seconds":6} (a red-glowing thought cloud with that place and those people as silhouettes).
- A character whose role is "inner voice" (or "shadow", "anxiety") is drawn as a black figure with a red glow; its lines appear as red text. Gesture scroll_phone = looks at a phone in both hands. Dog on a leash: {"type":"action","action":"animal","animal":"dog","act":"leash","target":"owner id"} (the dog walks with that person).
- Two people walking hand in hand: {"type":"action","char":"leader id","action":"hold_hands","target":"partner id"} BEFORE the leader's enter / walk_to / go_to / exit (the partner walks along holding the hand); {"action":"let_go","char":"id"} ends it.
- Police (or anybody) taking a person by the arm: {"action":"escort","char":"police id","target":"thief id"} then the police's walk_to / go_to / exit takes both.
- Pickpocket / chori: {"action":"pickpocket","char":"thief id","target":"victim id"} (sneaks behind, close-up of the hand taking the wallet). A mob beating someone: {"action":"beat","char":"victim id","with":["attacker ids"],"seconds":5} (punches, kicks, slaps; the victim cowers). Gesture cower = protects the head.
- Coffee / tea: {"action":"give","char":"waiter id","target":"id","item":"coffee"} (the cup stays in the hand, with steam), then {"action":"sip","char":"id"} = lifts the cup to the mouth, sips, lowers it; put_down = puts it away.
- Wedding procession: {"type":"action","action":"baraat","char":"groom id","with":["dancing relatives"],"seconds":12} — the groom rides a decorated horse with a safa, dhol and shehnai play, the crowd dances.
${stage ? `- Places in the background (if the background has them): {"action":"go_to","char":"id","place":"${Object.keys(MARKS).join('|')}"}. People whose role fits (judge, inspector at desk, patient in bed, prisoner in cell, accused in witness box, teacher at board, scientist at lab counter) start there automatically.
- "faint" = falls down (or a dead body lying), "lie" = lies down; "stand" gets up again.
- Vehicles (${VEHICLES.join(', ')}): {"action":"drive_in","char":"driver id","vehicle":"police_jeep","with":["passenger ids"]} (arrives and stops), {"action":"get_out","char":"id","vehicle":"police_jeep"}, {"action":"get_in","char":"id","vehicle":"police_jeep"}, {"action":"drive_away","char":"driver id","vehicle":"police_jeep"}.
- Chases: {"action":"car_chase","char":"thief id","vehicle":"car","color":"#hex","chaser_vehicle":"police_jeep","chasers":["inspector id"],"seconds":8} — the next lines are shouted during the chase; then {"action":"get_out"} + {"action":"foot_chase","char":"thief id","chasers":["ids"],"seconds":6}, then {"action":"catch","char":"police id","target":"thief id"} and {"action":"handcuff","char":"police id","target":"thief id"}. Put a chase in its own scene on a road / lane background.` : ''}
- Narrator: {"type":"narration","hindi":"…","hinglish":"…","english":"…"} for time jumps, feelings, and anything that cannot be acted (no character on screen speaks it). Use it sparingly.
- Title card for a jump in time or place: {"type":"card","text":"Agle din — Court"}.
- If something happens that is not in the action list (fight, climb, swim, dance, fire, explosion…), still write it as an action with your own short English word (e.g. {"type":"action","char":"id","action":"fight"}) AND add a narration line that tells it. The app lists these so they can be added later.${stage ? `
- If no background fits a scene, write "background":"new: short English description of the place" (the app uses the closest one and tells the user which image to make).` : ''}`; }
export function buildPastePrompt({ category, minutes, idea = '', actors = [], backgrounds = [], chars = 'auto', language = 'hinglish', fixed = [], series = null, bgMode = 'existing', plan = {} }) {
  const cat = CATEGORIES[category] || CATEGORIES.drama; const totalSec = Math.round(minutes * 60);
  const nScenes = Math.max(2, Math.min(30, Math.round(minutes * 1.6))); const lines = Math.max(8, Math.round(totalSec / 3.4)); /* denser, real conversations */
  const stage = backgrounds.length > 0 || bgMode === 'new';
  const places = bgMode === 'new' ? (backgrounds.length ? `(earlier episodes used these — reuse one for the same place)\n` + backgrounds.map((b) => `- ${b.id}: ${b.name}`).join('\n') : '(none yet)') : stage ? backgrounds.map((b) => `- ${b.id}: ${b.name}${b.place ? ' (' + b.place.replace(/_/g, ' ') + ')' : ''}, ${b.time}${b.tags?.length ? ', ' + b.tags.join('/') : ''}${b.marks?.length ? ' [has: ' + b.marks.join(', ') + ']' : ''}${b.home ? ` [HOME: ${b.home}]` : ''}`).join('\n') + roomRule(backgrounds)
    : Object.entries(LOCATIONS).map(([k, v]) => `- ${k}: ${v}`).join('\n');
  const actorList = actors.map((a) => `- ${a.id}: ${a.gender}, ${a.age}${a.tags?.length ? ', ' + a.tags.join('/') : ''}`).join('\n');
  const nChars = chars === 'auto' ? (minutes >= 10 ? '6 to 12' : minutes >= 4 ? '4 to 8' : '2 to 5') : chars;
  const crimePlan = stage && /crime|thriller|mystery/.test(category) ? '\nCID / police episode structure: crime is found (faint/lie for a body, shock) → police arrive (drive_in) → investigation (examine, lab with test_tube, witnesses, read file) → suspect runs (car_chase and/or foot_chase) → catch + handcuff → get_in police_jeep, drive_away → jail scene (prisoner in cell) → next day court (judge, lawyers, accused in witness box, gavel) → verdict and moral.' : '';
  const genreFx = /horror|thriller|crime|mystery/.test(category) ? 'Use "weather" for mood: rain, storm (thunder and lightning), fog or wind where it fits; most scenes at night.' : 'Use "weather" only when the story needs it (rain, storm, fog, wind), otherwise "none".';
  return `${sys(language)}

Write ${cat.hint}. Category: ${cat.label}. Total length about ${totalSec} seconds (${minutes} min): about ${nScenes} scenes and about ${lines} dialogue lines in total. Keep a strong story: hook in the first scene, rising conflict, twist, clear ending.
${idea ? `Idea / title: ${idea}` : 'Invent an original title and idea.'}
Use ${nChars} characters with clearly different ages and roles (for example dada, dadi, father, mother, son, daughter, child, villager, inspector, constable, doctor, villain).${castRule(fixed, plan)}${seriesRule(series)}${actorList ? ` Each character is played by one of these actors (write its id in "model"; different characters may share an actor):\n${actorList}` : ''}
${bgMode === 'new' ? 'NEW BACKGROUNDS: the app paints a new background for every place. For each scene write "background":"new: short English description of the empty place (what is in it, style details), e.g. new: small night cafe with a counter on the right and one table with two stools". Use exactly the same description for scenes in the same place. Backgrounds already made:' : stage ? 'Every scene happens in front of one of these painted backgrounds (write its id in "background"):' : 'Every scene uses one of these locations (write the key in "location"):'}
${places}
At most 6 characters in one scene. ${genreFx}${crimePlan}
${actionHelp(stage)}

Reply with ONLY this JSON (no other text):
{"title":"Hinglish title","title_hindi":"हिंदी शीर्षक","logline":"one line","moral":"last message or empty",
 "characters":[{"id":"short_id","name":"Indian name","gender":"male|female","age":"child|young|adult|old","role":"role","top_color":"#hex","bottom_color":"#hex","hair_color":"#hex","look":"skin tone and hair in a few words","hat":"none|beanie|cap","personality":"few words","model":"actor id"}],${series ? '\n "episode_summary":"…","next_hook":"…",' : ''}
 "scenes":[{${stage ? `"background":"${bgMode === 'new' ? 'new: description' : 'background id'}"` : '"location":"key"'},"time_of_day":"${TIMES_OF_DAY.join('|')}","weather":"none|rain|storm|fog|wind|snow","present":["character ids at the start"],"summary":"what happens","seconds":30,
   "beats":[{"type":"action","char":"id","action":"enter"},
            {"type":"line","char":"id","emotion":"neutral|happy|sad|angry|surprised|scared","hindi":"देवनागरी","hinglish":"Roman Hinglish","english":"English"}]}]}
If somebody is only heard on the phone in a scene (not seen there), add "via":"phone" to that person's lines and leave them out of "present".`;
}
// characters picked from the library keep their saved look / voice even if the AI changed a colour
export function keepCast(st, fixed = []) { keepPicked(st, fixed); return keepCast0(st, fixed); }
// the AI sometimes leaves out a character the user picked: give that role to the AI character that fits best (same gender, most lines) and rename it everywhere
function keepPicked(st, fixed) { if (!st?.characters || !fixed?.length) return; const used = new Set();
  const lines = (id) => (st.scenes || []).reduce((a, sc) => a + (sc.beats || []).filter((b) => b.char === id).length, 0);
  for (const f of fixed) { const hit = st.characters.find((x) => x.id === f.id || (x.castId && x.castId === f.castId) || (x.name || '').toLowerCase() === (f.name || '').toLowerCase()); if (hit) used.add(hit.id); }
  for (const f of fixed) { if (st.characters.some((x) => x.id === f.id || (x.castId && x.castId === f.castId) || (x.name || '').toLowerCase() === (f.name || '').toLowerCase())) continue;
    const pool = st.characters.filter((x) => x.id !== 'narrator' && !x.hidden && !used.has(x.id) && !fixed.some((g) => g.id === x.id)); if (!pool.length) continue;
    const c = pool.sort((a, b) => (b.gender === f.gender) - (a.gender === f.gender) || lines(b.id) - lines(a.id))[0]; const oldName = c.name; used.add(c.id);
    for (const [k, v] of Object.entries(f)) if (k !== 'id' && v != null && v !== '') c[k] = v; c.castId = f.castId || c.castId;
    if (oldName && f.name && oldName !== f.name) { const re = new RegExp(oldName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'); for (const sc of st.scenes || []) { if (sc.summary) sc.summary = sc.summary.replace(re, f.name); for (const b of sc.beats || []) for (const k of ['hinglish', 'hindi', 'english', 'text']) if (typeof b[k] === 'string') b[k] = b[k].replace(re, f.name); } } } }
function keepCast0(st, fixed = []) { for (const f of fixed) { const c = st.characters.find((x) => x.id === f.id || (x.name || '').toLowerCase() === (f.name || '').toLowerCase()); if (!c) continue; for (const [k, v] of Object.entries(f)) if (k !== 'id' && v != null && v !== '') c[k] = v; } return st; }
export function storyFromObject(j, minutes = 1) {
  const src = JSON.parse(JSON.stringify(j)); normalizeOutline(j, Math.round(minutes * 60));
  j.scenes = j.scenes.map((sc, i) => { const beats = normalizeBeats(src.scenes?.[i]?.beats || [], j.characters, sc); const st = (src.scenes?.[i]?.standing || []).map((x) => matchId(x, j.characters)).filter(Boolean); return { ...sc, ...(st.length ? { standing: st } : {}), beats }; });
  if (!j.scenes.some((sc) => sc.beats.some((b) => b.type === 'line'))) throw new Error('The story has no dialogue lines.');
  finishStory(j); return j;
}
export const NARRATOR = { id: 'narrator', name: 'Narrator', gender: 'male', age: 'adult', role: 'narrator', hidden: true, top_color: '#333333', bottom_color: '#333333', hair_color: '#111111', personality: 'calm storyteller' };
function finishStory(j) { // narrator voice if needed + what the app could not show yet
  if (j.scenes.some((sc) => sc.beats.some((b) => b.char === 'narrator')) && !j.characters.some((c) => c.id === 'narrator')) j.characters.push({ ...NARRATOR });
  j.unsupported = [...new Set(j.scenes.flatMap((sc) => sc.unsupported || []))];
  j.newBackgrounds = j.scenes.filter((sc) => /^new\s*:/i.test(sc.background || '')).map((sc) => sc.background.replace(/^new\s*:\s*/i, '').trim()).filter((v, i, a) => v && a.indexOf(v) === i);
  return j;
}
export function parsePastedStory(text, minutes = 1) {
  let j; try { j = parseJSON(String(text || '')); } catch { throw new Error('Could not read the pasted text as JSON. Copy the AI\'s whole answer (the part between { and }).'); }
  return storyFromObject(j, minutes);
}

// ---------- "My full story": the user's own story → scenes (faithful, part by part) ----------
const SCENE_SHAPE = (stage) => `{${stage ? '"background":"background id or new: description"' : '"location":"key"'},"time_of_day":"${TIMES_OF_DAY.join('|')}","weather":"none|rain|storm|fog|wind|snow","present":["character ids at the start"],"summary":"what happens","seconds":30,
   "beats":[{"type":"action","char":"id","action":"enter"},
            {"type":"line","char":"id","emotion":"neutral|happy|sad|angry|surprised|scared","hindi":"देवनागरी","hinglish":"Roman Hinglish","english":"English"},
            {"type":"narration","hindi":"…","hinglish":"…","english":"…"}, {"type":"card","text":"…"}]}`;
const FAITHFUL = `Follow the user's story faithfully: keep every event and every piece of dialogue, in the same order. Do not add new events, characters or a different ending, and do not skip parts.
If the story already has dialogue, use it (only make it short and natural; split long speeches into several lines). If a part is told only as narration, act it out with short dialogue and actions where natural; otherwise use narrator lines.
STRICT: do NOT invent anything the story does not say. No weather (rain, storm, fog, wind, snow) unless the story mentions it ("weather":"none"). No chases, running away, fights, slaps, explosions, fire, vehicles, animals, crowds, festivals or arrests unless the story describes them. People only do what the story says; otherwise they stand, sit, look and talk.`;
// remove what the AI added on its own (rain, chases, fights…) from a story the user wrote
const NEED = [[['foot_chase', 'car_chase', 'run_exit', 'catch'], /chase|bhaag|bhag|daud|dau?d|run|ran |pakad|catch|पीछा|भाग|दौड़|पकड़/i], [['fight', 'beat', 'slap', 'push', 'hit', 'punch', 'kick', 'knockback'], /fight|ladai|ladaai|maar|beat|slap|thappad|push|dhakka|punch|hit|लड़|मार|थप्पड़|धक्का/i],
  [['explosion', 'fire', 'fire_out', 'cracker'], /blast|explo|dhamaka|bomb|fire|aag|jal|patakh|cracker|आग|धमाका|पटाख/i], [['animal'], /dog|kutt|cat|billi|cow|gaay|gai|horse|ghod|goat|bakri|elephant|haath[iy]|monkey|bandar|tiger|sher|bird|chidiy|parinda|कुत्त|बिल्ली|गाय|घोड़|बंदर|शेर|चिड़िय/i],
  [['crowd', 'baraat'], /crowd|bheed|bhid|audience|public|log jama|bara?at|भीड़|बारात/i], [['drive_in', 'drive_away', 'get_in', 'get_out', 'fly_by'], /car|gaadi|gadi|gaddi|bike|scooter|auto|rickshaw|taxi|bus|truck|jeep|ambulance|train|cycle|plane|jahaz|helicopter|boat|naav|गाड़ी|कार|बाइक|ट्रेन/i],
  [['handcuff', 'escort'], /handcuff|hathkadi|arrest|giraftar|police|jail|हथकड़|गिरफ्त|पुलिस/i], [['holi'], /holi|होली/i], [['diwali'], /diwali|deepawali|दिवाली/i], [['eid'], /eid|ईद/i], [['christmas'], /christmas|क्रिसमस/i], [['birthday'], /birthday|janamdin|janmdin|cake|जन्मदिन/i], [['garba'], /garba|dandiya|navratri|गरबा/i], [['game'], /cricket|football|kabaddi|khel|game|kite|patang|खेल/i], [['swim'], /swim|tair|तैर/i]];
const WX = { rain: /rain|baarish|barish|baris|बारिश|बरसात/i, storm: /storm|toofan|tufan|thunder|bijli|तूफ़ान|तूफान|बिजली/i, fog: /fog|kohra|dhund|कोहरा|धुंध/i, wind: /wind|hawa|aandhi|आंधी|हवा/i, snow: /snow|barf|बर्फ/i, underwater: /underwater|pani ke neeche|samundar ke andar/i };
export function keepToStory(story, text) { let removed = 0; const has = (re) => re.test(text);
  for (const sc of story.scenes || []) { if (sc.weather && sc.weather !== 'none' && WX[sc.weather] && !has(WX[sc.weather])) { sc.weather = sc.weather === 'storm' && has(WX.rain) ? 'rain' : 'none'; removed++; }
    sc.beats = (sc.beats || []).flatMap((b) => { if (b.type !== 'action') return [b]; const rule = NEED.find(([acts]) => acts.includes(b.action)); if (!rule || has(rule[1])) return [b]; removed++; return b.action === 'run_exit' ? [{ ...b, action: 'exit' }] : []; }); }
  return removed; }
// v1.54.58 chalk (Bean) stories: a room that is not in the list is built from words; series homes are used for scenes at home
export function roomRule(backgrounds = []) { if (!backgrounds.some((b) => (b.tags || []).includes('chalk'))) return '';
  const homes = backgrounds.filter((b) => b.home); return `${homes.length ? `\nThe rooms marked HOME are this family's own home: every scene at their home uses one of them (the app shows the night copy at night).` : ''}
For a scene inside a room that none of these fits (a home, an office, a shop inside…), you may write "background":"room: what is in it" in plain words (outside works too: "room: gali, dukaan, ped, raat", "room: park, bench", "room: school ground", "room: bazaar"), e.g. "room: chhota ghar, sofa, TV, mandir" or "room: bedroom, palang, almari, pankha, night" or "room: bada ghar, red sofa, tv, kursi, plant". The app draws that chalk room with a door, a window and seats. Use exactly the same words for the same room.`; }
function listPlaces(backgrounds) { return backgrounds.map((b) => `- ${b.id}: ${b.name}${b.home ? ` [HOME: ${b.home}]` : ''}${b.place ? ' (' + b.place.replace(/_/g, ' ') + ')' : ''}, ${b.time}${b.tags?.length ? ', ' + b.tags.join('/') : ''}${b.marks?.length ? ' [has: ' + b.marks.join(', ') + ']' : ''}`).join('\n'); }
function castFields() { return '{"id":"short_id","name":"name from the story","gender":"male|female","age":"child|young|adult|old","role":"role in the story (e.g. inspector, thief, judge, mother, patient)","top_color":"#hex","bottom_color":"#hex","hair_color":"#hex","personality":"few words","model":"actor id"}'; }
export function splitStory(text, max = 2400) {
  const paras = String(text || '').replace(/\r/g, '').split(/\n\s*\n|\n(?=\S)/).map((x) => x.trim()).filter(Boolean); const out = []; let cur = '';
  const push = () => { if (cur.trim()) out.push(cur.trim()); cur = ''; };
  for (const p of paras) {
    if (p.length > max) { push(); let part = ''; for (const s of p.split(/(?<=[।.!?])\s+/)) { if ((part + ' ' + s).length > max && part) { out.push(part.trim()); part = ''; } part += ' ' + s; } if (part.trim()) out.push(part.trim()); continue; }
    if ((cur + '\n\n' + p).length > max) push(); cur += (cur ? '\n\n' : '') + p;
  }
  push(); return out;
}
function castPrompt({ text, category, actors, language }) {
  const actorList = actors.map((a) => `- ${a.id}: ${a.gender}, ${a.age}${a.tags?.length ? ', ' + a.tags.join('/') : ''}`).join('\n');
  return `${sys(language)}

Below is a story written by the user (it may be in Hindi, Hinglish or English). Read all of it and list EVERY character who appears or speaks (not the narrator).
${actorList ? `Each character is played by one of these actors (write its id in "model"; different characters may share one):\n${actorList}\n` : ''}Category: ${(CATEGORIES[category] || CATEGORIES.drama).label}.
Reply with ONLY this JSON:
{"title":"Hinglish title (from the story)","title_hindi":"हिंदी शीर्षक","logline":"one line","moral":"the story's message or empty","characters":[${castFields()}]}

STORY:
${text}`;
}
function partPrompt({ part, index, total, cast, prev, backgrounds, stage, language, bgMode = 'existing' }) {
  const chars = cast.characters.map((c) => `- ${c.id}: ${c.name}, ${c.gender}, ${c.age}, ${c.role}`).join('\n');
  return `${sys(language)}

The user's story "${cast.title}" is being turned into an animated video, part by part. This is part ${index + 1} of ${total}.
${FAITHFUL}
Characters (use these ids only):
${chars}
${prev ? `What happened before this part: ${prev}\n` : ''}${stage && bgMode === 'new' ? 'NEW BACKGROUNDS: every scene gets its own painted background — write "background":"new: short English description of the empty place where the scene happens (no people), with the time of day". Use exactly the same description again only when it is the same place.' + (backgrounds.length ? `\nAlready made (reuse the id when it is the same place): ${backgrounds.map((b) => `${b.id} (${b.name})`).join(', ')}` : '') : stage ? 'Every scene happens in front of one of these painted backgrounds (write its id in "background"):\n' + listPlaces(backgrounds) : 'Every scene uses one of these locations (write the key in "location"):\n' + Object.entries(LOCATIONS).map(([k, v]) => `- ${k}: ${v}`).join('\n')}
At most 6 characters in one scene. A new place or a jump in time = a new scene.
${actionHelp(stage)}

Reply with ONLY this JSON (no other text):
{"scenes":[${SCENE_SHAPE(stage)}]}

PART ${index + 1} OF THE STORY:
${part}`;
}
// one prompt for the Gemini app (paste mode)
export function buildAdaptPrompt({ text, category, actors = [], backgrounds = [], language = 'hinglish' }) {
  const stage = backgrounds.length > 0; const actorList = actors.map((a) => `- ${a.id}: ${a.gender}, ${a.age}${a.tags?.length ? ', ' + a.tags.join('/') : ''}`).join('\n');
  return `${sys(language)}

Turn the user's story below into an animated video script. ${FAITHFUL}
Category: ${(CATEGORIES[category] || CATEGORIES.drama).label}. List every character.${actorList ? ` Each character is played by one of these actors (write its id in "model"):\n${actorList}` : ''}
${stage ? 'Every scene happens in front of one of these painted backgrounds (write its id in "background"):' : 'Every scene uses one of these locations (write the key in "location"):'}
${stage ? listPlaces(backgrounds) : Object.entries(LOCATIONS).map(([k, v]) => `- ${k}: ${v}`).join('\n')}
At most 6 characters in one scene. A new place or a jump in time = a new scene.
${actionHelp(stage)}

Reply with ONLY this JSON (no other text):
{"title":"Hinglish title","title_hindi":"हिंदी शीर्षक","logline":"one line","moral":"message or empty","characters":[${castFields()}],
 "scenes":[${SCENE_SHAPE(stage)}]}

STORY:
${text}`;
}
export async function adaptStory({ text, category, minutes = 10, chain = [], actors = [], backgrounds = [], language = 'hinglish', fixed = [], plan = {}, bgMode = 'existing', onLog = () => {}, onProgress = () => {} }) {
  const stage = backgrounds.length > 0; const parts = splitStory(text); if (!parts.length) throw new Error('Your story is empty.');
  const total = parts.length + 1; onProgress(0, total, 'Reading your story: characters');
  const { value: cast, used } = await askJSON(chain, { user: castPrompt({ text, category, actors, language }) + castRule(fixed, plan), onLog, validate: (j) => { if (!Array.isArray(j.characters) || !j.characters.length) throw new Error('No characters found'); return j; } });
  onLog(`Characters: ${cast.characters.map((c) => c.name).join(', ')} (${used.provider} · ${used.model})`);
  const ids = new Set(cast.characters.map((c) => String(c.id))); const scenes = []; let prev = '';
  const convert = async (part, i, depth = 0) => {
    try { const { value } = await askJSON(chain, { user: partPrompt({ part, index: i, total: parts.length, cast, prev, backgrounds, stage, language, bgMode }), onLog, validate: (j) => { if (!Array.isArray(j.scenes) || !j.scenes.length) throw new Error('No scenes in the reply'); return j; } }); return value.scenes; }
    catch (e) { if (!e.cut || depth > 1) throw e; const half = splitStory(part, Math.ceil(part.length / 2) + 20); onLog(`Part ${i + 1} too long for one reply — splitting it`); const out = []; for (const h of half) out.push(...(await convert(h, i, depth + 1))); return out; }
  };
  for (let i = 0; i < parts.length; i++) {
    onProgress(i + 1, total, `Turning part ${i + 1}/${parts.length} of your story into scenes`);
    const sc = await convert(parts[i], i); scenes.push(...sc);
    prev = (prev + ' ' + sc.map((x) => x.summary).filter(Boolean).join(' ')).slice(-700);
  }
  void ids;
  const j = keepCast(storyFromObject({ ...cast, scenes }, minutes), fixed); const cut = keepToStory(j, text); if (cut) onLog(`Kept to your story: removed ${cut} thing(s) the AI added on its own (weather / chase / fight / vehicles…)`); onProgress(total, total, 'Story ready');
  return { ...j, category, minutes, fromUser: true };
}

// Step 0 (optional): only the story idea and its characters, so the user can check / swap them before the script is written
export async function planCast({ category, minutes = 2, idea = '', chain = [], language = 'hinglish', fixed = [], plan = {}, series = null, chars = 'auto', onLog = () => {} }) {
  const cat = CATEGORIES[category] || CATEGORIES.drama; const nChars = chars === 'auto' ? (minutes >= 10 ? '6 to 10' : minutes >= 4 ? '4 to 7' : '2 to 5') : chars;
  const user = `${sys(language)}

Plan ${cat.hint} (about ${Math.round(minutes * 60)} seconds). Category: ${cat.label}.
${idea ? `Idea / title: ${idea}` : 'Invent an original title and idea.'}
Use ${nChars} characters with clearly different ages and roles.${castRule(fixed, plan)}${seriesRule(series)}
Do NOT write the scenes yet. Reply with ONLY this JSON:
{"title":"title","logline":"2 sentences: the story","characters":[{"id":"short_id","name":"name","gender":"male|female","age":"child|young|adult|old","role":"role in this story","main":true,"personality":"few words","look":"skin tone and hair","hat":"none|beanie|cap","top_color":"#hex","bottom_color":"#hex","hair_color":"#hex"}]}
"main": true only for the hero and the other big roles.`;
  const { value } = await askJSON(chain, { user, temperature: 0.9, onLog, validate: (j) => { if (!Array.isArray(j.characters) || !j.characters.length) throw new Error('no characters'); return j; } });
  const ids = new Set();
  value.characters = value.characters.slice(0, 12).map((c, i) => { let id = String(c.id || c.name || 'c' + i).toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 16) || 'c' + i; while (ids.has(id)) id += i; ids.add(id);
    return { ...c, id, name: String(c.name || id), gender: c.gender === 'female' ? 'female' : 'male', age: ['child', 'young', 'adult', 'old'].includes(c.age) ? c.age : 'adult', role: String(c.role || ''), main: !!c.main }; });
  return { title: String(value.title || ''), logline: String(value.logline || ''), characters: value.characters };
}

// ---------- feature-length movies (up to 2 hours): bible + acts → scenes of each act → dialogue for 3 scenes at a time ----------
export async function writeLongStory({ category, minutes, idea = '', chain = [], actors = [], backgrounds = [], chars = 'auto', language = 'hinglish', fixed = [], series = null, bgMode = 'existing', plan = {}, onLog = () => {}, onProgress = () => {} }) {
  const cat = CATEGORIES[category] || CATEGORIES.drama; const totalSec = Math.round(minutes * 60); const stage = backgrounds.length > 0 || bgMode === 'new';
  const nActs = Math.max(3, Math.min(14, Math.round(minutes / 9))); const scenesTotal = Math.max(nActs * 2, Math.round(minutes * 1.25));
  const nChars = chars === 'auto' ? (minutes >= 60 ? '8 to 14' : '6 to 10') : chars;
  const places = bgMode === 'new' ? 'NEW BACKGROUNDS: for each scene write "background":"new: short English description of the empty place"; use exactly the same description for the same place.' + (backgrounds.length ? `\nAlready made (reuse for the same place): ${backgrounds.map((b) => `${b.id} (${b.name})`).join(', ')}` : '')
    : stage ? `Every scene happens in front of one of these painted backgrounds (write its id in "background"):\n${listPlaces(backgrounds)}${roomRule(backgrounds)}` : `Every scene uses one of these locations (write the key in "location"):\n${Object.entries(LOCATIONS).map(([k, v]) => `- ${k}: ${v}`).join('\n')}`;
  const steps = 1 + nActs + Math.ceil(scenesTotal / 3); let done = 0; const tick = (label) => onProgress(++done, steps, label);
  onProgress(0, steps, 'Writing the film plan (characters and acts)');
  const { value: bible } = await askJSON(chain, { onLog, temperature: 0.95, validate: (j) => { if (!Array.isArray(j.characters) || !j.characters.length || !Array.isArray(j.acts) || j.acts.length < 2) throw new Error('plan incomplete'); return j; },
    user: `${sys(language)}

Plan a FEATURE-LENGTH animated film of about ${minutes} minutes: ${cat.hint}. Category: ${cat.label}.
${idea ? `Idea / title: ${idea}` : 'Invent an original title and idea.'}
Use ${nChars} characters with clear roles, wants and arcs (a hero, people close to the hero, an antagonist / obstacle, side characters).${castRule(fixed, plan)}${seriesRule(series)}
Structure it like a real film in ${nActs} acts: setup and hook, inciting incident, rising stakes with subplots, midpoint twist, the low point, the climax, the resolution. Every act moves the story forward and ends with a change or a hook.
Reply with ONLY this JSON:
{"title":"title","title_hindi":"title in Hindi","logline":"one line","moral":"last message or empty","characters":[{"id":"short_id","name":"name","gender":"male|female","age":"child|young|adult|old","role":"role","top_color":"#hex","bottom_color":"#hex","hair_color":"#hex","look":"skin tone and hair","hat":"none|beanie|cap","personality":"few words","model":"actor id"}],
 "acts":[{"title":"act title","summary":"5–8 sentences: exactly what happens","minutes":number}]}
The act minutes add up to ${minutes}.` });
  const tmp = { ...bible, scenes: [{ present: [] }] }; normalizeOutline(tmp, 60); // checks / fixes the characters
  const chars0 = tmp.characters; const sumMin = bible.acts.reduce((a, x) => a + (Number(x.minutes) || 0), 0) || minutes;
  for (const a of bible.acts) a.minutes = ((Number(a.minutes) || minutes / bible.acts.length) * minutes) / sumMin;
  tick('Film plan ready');
  const charList = (cs) => cs.map((c) => `${c.id} (${c.name}, ${c.gender}, ${c.age}, ${c.role})`).join('; ');
  const scenes = [];
  for (const [ai, act] of bible.acts.entries()) {
    const n = Math.max(2, Math.round(act.minutes * 1.25));
    const { value } = await askJSON(chain, { onLog, temperature: 0.9, validate: (j) => { if (!Array.isArray(j.scenes) || !j.scenes.length) throw new Error('no scenes'); return j; },
      user: `${sys(language)}

Film "${bible.title}" (${cat.label}, ${minutes} min). ${bible.logline}
Characters: ${charList(chars0)}
Acts: ${bible.acts.map((a, i) => `${i + 1}. ${a.title}: ${a.summary}`).join('\n')}
${scenes.length ? `Scenes so far (last ones): ${scenes.slice(-6).map((s) => s.summary).join(' | ')}` : ''}
Now break ACT ${ai + 1} ("${act.title}", about ${Math.round(act.minutes * 60)} seconds) into about ${n} scenes. A new place or a jump in time = a new scene; every scene has a goal, a conflict and a turn.
${places}
At most 6 characters in one scene.
Reply with ONLY this JSON: {"scenes":[{${stage ? '"background":"…"' : '"location":"key"'},"time_of_day":"${TIMES_OF_DAY.join('|')}","weather":"none|rain|storm|fog|wind|snow","present":["character ids at the start"],"summary":"2–3 sentences","seconds":number}]}
The seconds add up to about ${Math.round(act.minutes * 60)}.` });
    scenes.push(...value.scenes.map((x) => ({ ...x, act: ai + 1 }))); tick(`Act ${ai + 1}/${bible.acts.length}: ${value.scenes.length} scenes`);
  }
  // dialogue and actions, 3 scenes per request
  const sumSec = scenes.reduce((a, x) => a + (Number(x.seconds) || 30), 0) || totalSec; for (const x of scenes) x.seconds = Math.max(12, Math.round(((Number(x.seconds) || 30) * totalSec) / sumSec));
  for (let i = 0; i < scenes.length; i += 3) {
    const group = scenes.slice(i, i + 3);
    const { value } = await askJSON(chain, { onLog, temperature: 0.95, validate: (j) => { if (!Array.isArray(j.scenes) || j.scenes.length < group.length || !j.scenes.some((s) => Array.isArray(s.beats) && s.beats.length)) throw new Error('beats missing'); return j; },
      user: `${sys(language)}

Film "${bible.title}" (${cat.label}). ${bible.logline}
Characters (use these ids only): ${charList(chars0)}
Story so far: ${scenes.slice(Math.max(0, i - 8), i).map((s, k) => `${i - Math.min(8, i) + k + 1}. ${s.summary}`).join(' ') || '(the film starts here)'}
Write the full screenplay for these ${group.length} scenes (in this order):
${group.map((s, k) => `Scene ${i + k + 1}: present ${JSON.stringify(s.present || [])}, about ${s.seconds} seconds (about ${Math.max(4, Math.round(s.seconds / 3.4))} dialogue lines). ${s.summary}`).join('\n')}
${actionHelp(stage)}
Reply with ONLY this JSON: {"scenes":[{"beats":[{"type":"action","char":"id","action":"enter"},{"type":"line","char":"id","emotion":"neutral|happy|sad|angry|surprised|scared","hindi":"देवनागरी","hinglish":"Roman Hinglish","english":"English"}]}]} — one entry per scene above, in order.` });
    group.forEach((s, k) => { s.beats = value.scenes[k]?.beats || []; }); tick(`Dialogue: scenes ${i + 1}–${Math.min(scenes.length, i + 3)} of ${scenes.length}`);
  }
  const j = storyFromObject({ title: bible.title, title_hindi: bible.title_hindi, logline: bible.logline, moral: bible.moral, characters: chars0, scenes }, minutes);
  return { ...keepCast(j, fixed), category, minutes, acts: bible.acts };
}
