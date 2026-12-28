// "My story" WITHOUT any AI: reads a script written like a play / film and turns it into scenes on this PC.
//   Scene 1: Cafe, evening            (or  # Cafe   /  INT. CAFE - NIGHT   /  दृश्य 1: ...)
//   Ravi: Arre Meera, tum aa gayi!    (Name: dialogue)
//   Meera (angry): Late kyun ho?      (emotion in brackets)
//   (Ravi sits)   [Meera enters]      (actions in brackets)
//   Narrator: Agle din...             (a narrator line)
//   Any other sentence                → spoken by the narrator
import { LOCATIONS } from './config.mjs';
import { storyFromObject } from './story.mjs';
import { presetOf } from '../remotion/engine/pose.js';

const SCENE_RE = /^\s*(?:#{1,3}\s*|(?:scene|sc\.?|दृश्य|drishya|seen)\s*[-#:.]?\s*\d*\s*[:.\-–]?\s*|(?:int|ext|int\/ext)\.\s*)(.*)$/i;
const ACT_RE = /^\s*[([*](.+?)[)\]*]?\s*$/;
const LINE_RE = /^\s*([^\s:：()\[\]][^:：()\[\]]{0,28}?)\s*(?:[([]\s*([^)\]]{1,20})\s*[)\]])?\s*[:：]\s*(.+)$/;
const NARR = /^(narrator|sutradhar|सूत्रधार|voice ?over|vo|कथावाचक)$/i;
const EMO = { angry: /angry|gussa|gusse|naraz|krodh|गुस्स|नाराज/i, sad: /sad|udaas|dukhi|ro\s?te|crying|उदास|दुखी/i, happy: /happy|khush|smil|hass|muskur|खुश|मुस्कु/i, surprised: /surpris|shock|hairan|chauk|हैरान|चौंक/i, scared: /scared|\bdar\b|\bdarr|\bdara\b|\bdari\b|afraid|डर/i, worried: /worr|pareshan|tension|चिंता|परेशान/i, tired: /tired|thak|थक/i };
// v1.75 the newest moves, looked for first ("patthar uthata hai" used to be read as "stands up")
const NEW_ACTS = [['knockback', /knock(s|ed)? (him |her |them )?(back|down|away|over)|sent flying|flies back|(ud|uchhal|jhatke) ?(kar|ke|se)? (peeche |door |zameen par )?gir|door ja ?kar gir|उड़ ?कर.{0,12}गिर|दूर जा ?कर गिर/i], ['punch', /mukka|\bpunch(es)?\b|ghoonsa|मुक्का|घूंसा/i], ['kick', /\bkicks?\b|\blaat (maar|jad)|लात मार/i], ['slip', /\bslips?\b|phisal|fisal|फिसल/i],
  ['pick_up', /picks? up (a |the )?(stone|rock|ball|brick|stick|coin)|(patthar|pathar|pattar|gend|eent|sikka|lakdi|danda) (ko )?utha|zameen se .{0,20}utha|(पत्थर|गेंद|ईंट|सिक्का|लकड़ी) (को )?उठा/i], ['throw', /\bthrow(s|ing)?\b|\bhurls?\b|phenk|phek(t|a|e|i)|\bfenk|फेंक|फेँक/i],
  ['bhangra', /bhangra|भांगड़ा|भाँगड़ा/i], ['thumka', /thumk|ठुमक/i], ['disco', /disco|डिस्को/i], ['sit_floor_sad', /(zameen|farsh|floor|ground).{0,24}(udaas|sad|dukhi).{0,14}(baith|sit)|(udaas|sad|dukhi).{0,24}(zameen|farsh) par baith|sits? sadly on the (floor|ground)/i], ['sit_floor', /(zameen|farsh) par baith|sits? (down )?on the (floor|ground)|(ज़मीन|जमीन|फर्श) पर बैठ/i]];
const NEWK = new Set(NEW_ACTS.map(([k]) => k));
// who does it when several people are named: the last name before the word ("Golu ne mukka mara, Chintu udkar gira" → Chintu)
const doerOf = (s, who, re) => { const at = s.search(re); const pos = (c) => s.toLowerCase().lastIndexOf(c.name.split(/\s+/)[0].toLowerCase(), at); return [...who].sort((a, b) => pos(b) - pos(a))[0]; };
// "Golu ne mukka mara, Chintu udkar gira" → Golu walks up and punches, then Chintu flies back
const flyBeats = (s, who, re) => { const v = doerOf(s, who, re), h = who.find((c) => c.id !== v.id); return [...(h ? [{ type: 'action', char: h.id, action: /\bkick|\blaat|लात/i.test(s) ? 'kick' : 'punch', target: v.id }] : []), { type: 'action', char: v.id, action: 'knockback', ...(h ? { target: h.id } : {}) }]; };
const ACTS = [...NEW_ACTS, ['enter', /\benter|\baat[ai]\b|\baaye|andar aa|आता|आती|अंदर/i], ['run_exit', /run(s)? (out|away)|bhaag|भाग/i], ['exit', /exit|leave|chala ja|chali ja|bahar ja|(?<!(baith|ho|so|gir|gira|phisal|fisal|uth|ruk|dar|mar|chup|let|thak|reh|kha|pi) )\bjaat[ai] hai|(?<!(बैठ|हो|सो|गिर|फिसल|उठ|रुक|डर|मर|लेट|थक|रह) )जाता|(?<!(बैठ|हो|सो|गिर|फिसल|उठ|रुक|डर|मर|लेट|थक|रह) )जाती|चला|चली/i], ['sit', /\bsit|baith|बैठ/i], ['stand', /\bstand|khad[aei]|\buth(t[aie]|kar|ke| ja| khad|\b)|खड़|उठ(?!ा)/i],
  ['wave', /wave|haath hila|हाथ हिला/i], ['laugh', /laugh|hans|हँस|हंस/i], ['cry', /cry|cries|ro (raha|rahi|padt)|रो/i], ['phone', /phone|call|फ़ोन|फोन/i], ['drink', /drink|sip|chai pi|coffee pi|पीत/i], ['point', /point|ishara|इशारा/i], ['clap', /clap|taali|ताली/i], ['namaste', /namaste|namaskar|नमस्/i], ['think', /think|soch|सोच/i], ['shock', /shock|chauk|चौंक/i], ['angry', /angry|gussa|गुस्स/i], ['nod', /nod|sir hila/i], ['hug', /hug|gale lag/i], ['slap', /slap|thappad|थप्पड़/i], ['push', /push|dhakka|धक्का/i], ['give', /\bgive|deta|deti|देता|देती/i], ['read', /\bread|padh|पढ़/i], ['write', /write|likh|लिख/i], ['sleep', /sleep|so (ja|gay)|सो/i], ['faint', /faint|behosh|बेहोश/i], ['pray', /pray|prarthana|प्रार्थना/i], ['dance', /danc|naach|नाच/i]];
const PLACE = { cafe: /cafe|café|coffee|chai|dhaba|restaurant|hotel|कैफ़े|ढाबा/i, home: /home|house|ghar|room|kamra|living|kitchen|bedroom|घर|कमरा/i, office: /office|daftar|company|desk|ऑफिस|दफ्तर/i, police: /police|thana|station|chowki|jail|lockup|थाना|पुलिस/i, classroom: /class|school|college|vidyalaya|स्कूल|कक्षा/i, park: /park|garden|bagich|बगीचा|पार्क/i, alley: /alley|gali|गली/i, forest: /forest|jungle|jangal|जंगल/i, street: /street|road|sadak|bazaar|market|chowk|सड़क|बाज़ार/i, /* v1.54.37 the detailed reader's places: the closest picture when there is no exact one */ interrogation: /interrogation|police|thana|पूछताछ/i, control_room: /control|cctv|security|monitor|police|office/i, corridor: /corridor|hallway|passage|lobby/i, warehouse: /warehouse|godown|storage|factory/i, lab: /\blab\b|forensic|laborator|testing chamber|research|experiment|chemical/i, parking: /parking|garage|road|street/i, factory: /factory|mill|warehouse|workshop|industrial/i };
const TIME = { night: /night|raat|रात/i, evening: /evening|shaam|शाम/i, morning: /morning|subah|सुबह/i, day: /\bday\b|din|dopahar|दिन|दोपहर/i };
const FEMALE = /^(meera|priya|anita|sunita|pooja|puja|neha|riya|kavya|anjali|sita|gita|geeta|radha|lakshmi|maya|asha|nisha|kiran|sneha|simran|ananya|aisha|fatima|zara|sara|sarah|emily|emma|olivia|sophia|sophie|mia|isabella|ava|grace|chloe|lily|hannah|jessica|jennifer|linda|mary|elizabeth|anna|julia|laura|rachel|rebecca|kate|katie|lucy|alice|clara|nora|ella|amelia|charlotte|victoria|natalie|monica|nancy|helen|susan|karen|lisa|diana|eva|maria|rose|ruby|zoe|maa|mummy|mom|amma|dadi|nani|didi|bhabhi|chachi|mausi|aunty|madam|teacher ji|rani|rekha|seema|shalini|tanya|tara|uma|usha|veena|divya|isha|jaya|kajal|komal|mona|nandini|payal|rashmi|ritu|shreya|swati|vidya|kamla|savitri|parvati|durga|gauri)\b/i;
const MALE_A = /^(krishna|shiva|raja|rama|surya|arjuna|bhima|aditya|chanakya|vishnu|brahma|kanha|dada|nana|papa|chacha|mama|kaka|bhaiya|baba)\b/i;
const OLD = /dada|dadi|nana|nani|baba|grandpa|grandma|buzurg|बाबा|दादा|दादी/i, CHILD = /beta|bachcha|chhotu|munna|munni|pappu|kid|child|बच्चा/i;

const idOf = (name) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 16) || 'c' + Math.abs([...name].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 9999);
const isDeva = (s) => /[ऀ-ॿ]/.test(s);
const STOPW = new Set(['the', 'and', 'for', 'with', 'from', 'into', 'scene', 'his', 'her', 'their', 'our', 'your', 'one', 'two', 'part', 'aur', 'mein', 'wala', 'wali', 'hai']); /* v1.54.65 small words do not pick a background ('the' matched a park) */
const genderOf = (n) => { const w = n.trim().split(/\s+/); if (FEMALE.test(n) || /^(mrs|miss|ms|smt)\b/i.test(n) || /(ben|devi|bai|kumari|बेन|देवी)$/i.test(w[w.length - 1])) return 'female'; if (MALE_A.test(n) || /^(mr|shri|sri|inspector|constable|havaldar)\b/i.test(n)) return 'male'; return /[aā]$/i.test(w[0]) && !/(ra|ja|na|ha|ma)$/i.test(w[0]) ? 'female' : 'male'; };
const emoOf = (s) => { for (const [k, re] of Object.entries(EMO)) if (re.test(s || '')) return k; return null; };

// does this text look like a script (so it can be read without AI)?
export function looksLikeScript(text) { if (isDetailed(text) || isScreenplay(text)) return true; const L = String(text || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean); if (L.length < 2) return false; const n = L.filter((l) => LINE_RE.test(l) || SCENE_RE.test(l) && /^\s*(#|scene|sc\.|दृश्य|int\.|ext\.)/i.test(l)).length; return n / L.length >= 0.4; }

export function parseScript(text, { minutes = 0, backgrounds = [], language = 'hinglish', bgMode = 'existing' } = {}) { if (isDetailed(text)) return parseDetailed(text, { minutes, backgrounds, language, bgMode }); if (isScreenplay(text)) return parseScreenplay(text, { minutes, backgrounds, language, bgMode });
  const lines = String(text || '').replace(/\r/g, '').split('\n'); const stage = backgrounds.length > 0;
  const chars = new Map(); const scenes = []; let cur = null; let title = '';
  const ch = (name) => { name = name.replace(/^[*_"'“]+|[*_"'”]+$/g, '').trim(); if (NARR.test(name)) return 'narrator'; const id = idOf(name); if (!chars.has(id)) chars.set(id, { id, name, gender: genderOf(name), age: OLD.test(name) ? 'old' : CHILD.test(name) ? 'child' : 'adult', role: '' }); return id; };
  const newScene = (head = '') => { cur = { head, beats: [], present: [] }; scenes.push(cur); };
  const said = (id, text, emotion) => { if (!cur) newScene(''); const t = text.replace(/^["“'‘]+|["”'’]+$/g, '').trim(); if (!t) return; const f = isDeva(t) ? { hindi: t, hinglish: t } : language === 'english' ? { english: t, hinglish: t, hindi: t } : { hinglish: t, hindi: t };
    if (id === 'narrator') cur.beats.push({ type: 'narration', ...f }); else { if (!cur.present.includes(id) && !cur.beats.some((b) => b.char === id && b.action === 'enter')) cur.present.push(id); cur.beats.push({ type: 'line', char: id, emotion: emotion || emoOf(t.match(/!{2,}/) ? 'surprised' : '') || 'neutral', ...f }); } };
  for (const raw of lines) { const m = LINE_RE.exec(raw.trim()); if (m && m[1].split(/\s+/).length <= 4 && !SCENE_RE.test(raw) && !/^(title|शीर्षक|naam|https?|note|nb)$/i.test(m[1])) ch(m[1]); } // everyone who speaks, first
  const PAIR = new Set(['punch', 'kick', 'hug', 'point', 'slap', 'push', 'give', 'catch', 'handcuff', 'hold_hands', 'escort', 'beat', 'fight']);
  for (const raw of lines) { const l = raw.trim(); if (!l) continue;
    if (!title && /^(title|शीर्षक|naam)\s*[:：]/i.test(l)) { title = l.replace(/^[^:：]+[:：]\s*/, ''); continue; }
    const sm = SCENE_RE.exec(l); if (sm && /^\s*(#|scene|sc\.|दृश्य|drishya|int\.|ext\.|int\/ext\.)/i.test(l)) { newScene(sm[1] || l); continue; }
    { const tg = SP_TAG.exec(l); if (tg && (TAG_STYLE[tg[1].toLowerCase()] || tg[1].toLowerCase() === 'text')) { if (!cur) newScene(''); const tb = textBeat(tg[1].toLowerCase(), tg[2].trim()); if (tb.text) cur.beats.push(tb); continue; } }
    const am = ACT_RE.exec(l); if (am && /^[([*]/.test(l)) { if (!cur) newScene(''); const s = am[1]; const who = [...chars.values()].filter((c) => new RegExp('(?<![\\p{L}\\p{M}])' + c.name.split(/\s+/)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{M}])', 'iu').test(s));
      const act = ACTS.find(([, re]) => re.test(s)); if (who.length > 1 && act && PAIR.has(act[0])) { const [x, y] = who.sort((a, b) => s.toLowerCase().indexOf(a.name.split(/\s+/)[0].toLowerCase()) - s.toLowerCase().indexOf(b.name.split(/\s+/)[0].toLowerCase())); cur.beats.push({ type: 'action', char: x.id, action: act[0], target: y.id }); for (const c of [x, y]) if (!cur.present.includes(c.id)) cur.present.push(c.id); }
      else if (who.length > 1 && act?.[0] === 'knockback') { cur.beats.push(...flyBeats(s, who, act[1])); for (const c of who) if (!cur.present.includes(c.id)) cur.present.push(c.id); }
      else if (who.length && act) for (const c of who.length > 1 && ['knockback', 'slip', 'pick_up', 'throw'].includes(act[0]) ? [doerOf(s, who, act[1])] : who) { cur.beats.push({ type: 'action', char: c.id, action: act[0] }); if (act[0] === 'enter') cur.present = cur.present.filter((x) => x !== c.id); else if (!cur.present.includes(c.id) && !cur.beats.some((b) => b.char === c.id && b.action === 'enter')) cur.present.push(c.id); }
      else if (s.split(/\s+/).length > 3) said('narrator', s); continue; }
    const m = LINE_RE.exec(l); if (m && m[1].split(/\s+/).length <= 4 && !/^(https?|note|nb)$/i.test(m[1])) { const id = ch(m[1]); said(id, m[3], m[2] ? emoOf(m[2]) || (/whisper|dheere/i.test(m[2]) ? 'neutral' : null) : null); continue; }
    said('narrator', l); }
  if (!scenes.length || !scenes.some((s) => s.beats.some((b) => b.type === 'line' || b.type === 'narration'))) throw new Error('No dialogue found. Write lines like  Ravi: Hello!  (Name, colon, what they say).');
  const cl = [...chars.values()]; if (!cl.length) cl.push({ id: 'narrator', name: 'Narrator', gender: 'male', age: 'adult', role: 'narrator' });
  // places + time of day from the scene heading (and the first lines)
  let bi = 0; const used = {}; let lastPlace = 'street';
  const out = scenes.filter((s) => s.beats.length).map((s, i) => { const txt = s.head + ' ' + s.beats.slice(0, 3).map((b) => b.hinglish || b.english || '').join(' ');
    const time = Object.keys(TIME).find((k) => TIME[k].test(s.head)) || 'day'; let place = Object.keys(PLACE).find((k) => PLACE[k].test(txt)) || lastPlace; lastPlace = place; /* v1.54.65 a check copied here from the detailed reader used names this reader does not have — a 2nd scene with an unknown place stopped the whole story with 'si is not defined' */
    let background; if (stage) { const words = (s.head || txt).toLowerCase().split(/[^a-zऀ-ॿ]+/).filter((w) => w.length > 2);
      const score = (b) => { const hay = `${b.name} ${b.place || ''} ${(b.tags || []).join(' ')} ${b.time || ''}`.toLowerCase(); const hw = hay.split(/[^a-zऀ-ॿ]+/).filter((x) => x.length > 2); return words.reduce((a, w) => a + (!STOPW.has(w) && hw.some((h) => h === w || (h.length > 3 && w.length > 3 && (h.startsWith(w) || w.startsWith(h)))) ? 2 : 0), 0) + (PLACE[place] && PLACE[place].test(hay) ? 3 : 0) + (b.time === time ? 1 : 0) - (b.alt ? 3 : 0); };
      const best = [...backgrounds].sort((a, b) => score(b) - score(a))[0]; background = best && score(best) > 0 ? best.id : (used[place] ||= ((l) => l[bi++ % l.length].id)(backgrounds.filter((x) => !x.alt).length ? backgrounds.filter((x) => !x.alt) : backgrounds)); if (bgMode === 'new' && s.head) background = 'new: ' + s.head.replace(/\b(scene|सीन)\b\s*\d*[:.-]?/i, '').trim().slice(0, 140) + ', ' + { morning: 'early morning', day: 'daytime', evening: 'evening', night: 'night' }[time]; }
    { const rm = stage && /\broom\s*:\s*([^\n.]+)/i.exec(`${s.head} ${(s.beats[0] && (s.beats[0].text || '')) || ''}` || ''); if (rm) background = 'room: ' + rm[1].trim().slice(0, 120); } /* v1.54.58 "room: sofa, TV, mandir" → the app builds that chalk room */
    const words = s.beats.reduce((a, b) => a + String(b.hinglish || b.english || '').split(/\s+/).length, 0);
    return { ...(stage ? { background } : { location: place }), time_of_day: time, weather: /rain|baarish|बारिश/i.test(txt) ? 'rain' : 'none', present: s.present.slice(0, 8), summary: s.head || `Scene ${i + 1}`, seconds: Math.max(12, Math.round(words / 2.3 + s.beats.filter((b) => b.type === 'action').length * 2)), beats: s.beats }; });
  const total = out.reduce((a, s) => a + s.seconds, 0); const mins = minutes > 0 ? Math.max(Number(minutes), total / 60) : total / 60;
  const j = storyFromObject({ title: title || (out[0]?.summary && out.length === 1 ? out[0].summary : (cl.filter((c) => c.id !== 'narrator').slice(0, 2).map((c) => c.name).join(language === 'english' ? ' and ' : ' aur ') || (language === 'english' ? 'My Story' : 'Meri Kahani'))), logline: '', moral: '', characters: cl.filter((c) => c.id !== 'narrator'), scenes: out }, Math.round(mins * 2) / 2 || 1);
  return { ...j, fromUser: true, fromScript: true };
}
// quick summary for the UI ("12 scenes · 5 characters · 80 lines")
export function scriptSummary(text) { try { const j = parseScript(text); return { ok: true, screenplay: !!j.screenplay, title: j.title, breakdown: breakdownOf(j), scenes: j.scenes.length, characters: j.characters.filter((c) => c.id !== 'narrator').map((c) => ({ name: c.name, gender: c.gender })), lines: j.scenes.reduce((a, s) => a + s.beats.filter((b) => b.type === 'line').length, 0), seconds: Math.round(j.scenes.reduce((a, s) => a + s.seconds, 0)) }; } catch (e) { return { ok: false, error: e.message }; } }

// ---------------- film screenplay format (v1.17) ----------------
//   SCENE 1
//   Scene Number & Time: Scene 1 – Subah (EXT)
//   Location: City Stadium – Running Track
//   Visual Background & Lighting: golden morning sunlight…
//   Property: Stopwatch, running shoes…
//   Artist: Kabir, Coach Rathore.
//   [BGM: energetic guitar and tabla]   [SFX: birds chirping, shoes on the track]
//   [CAMERA: Low Angle]
//   (action / what we see)
//   COACH RATHORE            ← speaker on its own line (capitals)
//   (khushi se)              ← how it is said
//   10.8 seconds, Kabir!     ← the dialogue
//   (DIRECTOR NOTE: …)
const SP_SCENE = /^\s*(?:scene|sc\.?|दृश्य|drishya)\s*[-#:.]?\s*(\d+)\b/i;
const SP_FIELD = /^\s*(scene number(?:\s*&\s*time)?|time|location|place|jagah|visual background(?:\s*&\s*lighting)?|visual|lighting|background|property|properties|props?|artists?|cast|characters?|kirdaar)\s*[:：]\s*(.*)$/i;
const SP_TAG = /^\s*\[\s*(bgm|music|sfx|sound|camera|cam|shot|transition|cut|speed|pose|text|title|super|caption|name|news|chapter|timer|score|quote|note|thought|sticker|pop|neon|glitch)\s*[:：]?\s*([^\]]*)\]\s*$/i;
const CAM = [[/snap.?zoom.?out|zoom.?out.?fast/i, 'snap_zoom_out'], [/yo.?yo|zoom in.{0,6}out|in.?and.?out/i, 'yoyo'], [/focus.?pull|pull.?focus|focus shift/i, 'focus_pull'], [/split.?diopter|diopter/i, 'split_diopter'], [/insert|detail shot|object close/i, 'insert'], [/silhouette|parchha/i, 'silhouette'], [/mirror|reflection|aaine|aina/i, 'mirror'], [/through.?the.?window|frame.?in.?frame|window shot|khidki/i, 'window'], [/crash.?zoom|snap.?zoom/i, 'crash_zoom'], [/dolly.?zoom|vertigo|zolly/i, 'dolly_zoom'], [/whip|swish.?pan/i, 'whip_pan'], [/fpv/i, 'fpv'], [/aerial.?orbit|drone.?orbit/i, 'aerial_orbit'], [/rack.?focus|focus.?pull/i, 'rack_focus'], [/bullet.?time|matrix/i, 'bullet_time'],
  [/top.?down|overhead|bird.?s?.?eye|top.?shot/i, 'top_down'], [/spiral/i, 'spiral'], [/side.?track|lateral.?track/i, 'side_tracking'], [/s.?curve/i, 's_curve'], [/reverse.?track|leading.?shot/i, 'reverse_tracking'], [/selfie|vlog/i, 'selfie'], [/\bpov\b|point.?of.?view/i, 'pov'],
  [/extreme.?close|\becu\b|big.?close/i, 'ecu'], [/over.?the.?shoulder|\bots\b/i, 'ots'], [/close.?up|\bcu\b|closeup/i, 'cu'], [/reaction/i, 'react'], [/low.?angle|footsteps|worm/i, 'low'], [/high.?angle/i, 'high'], [/aerial|drone/i, 'aerial_orbit'],
  [/orbit|360|circl/i, 'orbit'], [/\barc\b/i, 'arc'], [/crane.?down|jib.?down|boom.?down/i, 'crane_down'], [/crane|jib|boom.?up|rise/i, 'crane_up'], [/dutch|canted/i, 'dutch'], [/tilt.?down/i, 'tilt_down'], [/tilt/i, 'tilt_up'], [/\btruck/i, 'truck'],
  [/dolly.?in|push.?in|zoom.?in|slow.?zoom/i, 'push'], [/dolly.?out|pull.?out|zoom.?out|pull.?back/i, 'pull'], [/tracking|follow|dolly|steadicam/i, 'follow'], [/whip/i, 'whip_pan'], [/pan/i, 'pan'], [/hand.?held|shaky/i, 'handheld'], [/static|locked|still/i, 'static'],
  [/two.?shot/i, 'two'], [/medium|mid/i, 'medium'], [/full.?shot|full.?body/i, 'full'], [/wide|establishing|long.?shot|master/i, 'wide']];
const SFX_GEN = [[/alarm|siren|beep|warning (light|bell)/i, 'alarm'], [/machine|\bhum\b|factory (noise|sound)|engine room/i, 'hum'], [/paper|rustle|page/i, 'paper'], [/footstep|steps\b|kadam/i, 'step'], [/heart.?beat|dhadkan/i, 'heartbeat'], [/tension hit|dramatic hit|reveal hit|\bhit\b/i, 'hit'], [/handcuff|hathkadi|हथकड़ी/i, 'click'], [/boing|spring/i, 'boing'], [/dhan.?dhan|dramatic hit|drama drum/i, 'dhandhan'], [/laugh|hasi|hansi|sitcom/i, 'laugh'], [/\bding\b|idea/i, 'ding'], [/cricket|awkward|jhingur/i, 'crickets'], [/wah.?wah|fail|trombone/i, 'wahwah'], [/ta.?daa?|tada/i, 'tadaa'], [/\bpop\b/i, 'pop'], [/crash|collision|takkar|impact|explosion|blast/i, 'boom'], [/glass|shatter/i, 'clank'], [/screech|tyre|tire/i, 'screech'], [/brake/i, 'brake'], [/horn/i, 'screech'], [/thunder|bijli/i, 'thunder'], [/door|darwaza/i, 'door'], [/knock|khat/i, 'knock'],
  [/heart.?beat|dhadkan/i, 'heartbeat'], [/whoosh|swish/i, 'whoosh'], [/slap|thappad/i, 'slap'], [/footstep|kadam|shoes hitting|running steps/i, 'step'], [/bark|kutta/i, 'bark'], [/meow|billi/i, 'meow'], [/cheer|claps?|taali|crowd roar/i, 'cheer'], [/bell|ghanti/i, 'bell'], [/gavel/i, 'gavel'], [/click|camera shutter/i, 'click'], [/thud|fall|gir/i, 'thud'], [/sting|shock note|dhamaka/i, 'sting'], [/car door/i, 'cardoor']];
const MOOD = [[/romantic|love|pyaar/i, 'romance'], [/horror|creepy|darr|scary/i, 'horror'], [/suspense|tense|thrill|drone|dark/i, 'thriller'], [/comic|funny|comedy|playful/i, 'comedy'], [/sad|emotional|melanchol|piano|dukh|violin/i, 'drama'], [/energetic|upbeat|motivat|inspir|victory|fast/i, 'motivational'], [/kids|cartoon/i, 'kids'], [/crime|investigat/i, 'crime']];
const SPEED = [[/super.?slow|very slow|bahut slow/i, 'superslow'], [/slow.?mo|slow motion|high.?frame|slow-motion|dheere/i, 'slow'], [/speed.?ramp|ramp/i, 'ramp'], [/freeze/i, 'freeze']];
const speedOf = (s) => (SPEED.find(([re]) => re.test(s || '')) || [])[1];
const TRANS = [[/duster|chalk/i, 'chalk'], [/paper tear|tear|phat/i, 'tear'], [/iris|circle/i, 'iris'], [/page (turn|flip)|panna/i, 'page'], [/whip/i, 'whip'], [/zoom/i, 'zoom'], [/glitch/i, 'glitch'], [/match/i, 'match'], [/white|flash/i, 'white'], [/wipe/i, 'wipe'], [/fade|dissolve/i, 'fade'], [/smash|hard cut|\bcut\b/i, 'cut']];
const transOf = (s) => (TRANS.find(([re]) => re.test(s || '')) || [])[1];
const TXS = [[/lower.?third|name.?strip|\bname\b/i, 'lower_third'], [/chapter/i, 'chapter'], [/location|super|place|time.?stamp/i, 'location'], [/news|breaking/i, 'news'], [/comic|boom|\bpop\b/i, 'comic'], [/neon/i, 'neon'], [/note|handwrit/i, 'note'], [/quote/i, 'quote'], [/digital|timer|score|clock/i, 'digital'],
  [/kinetic|word/i, 'kinetic'], [/glitch/i, 'glitch'], [/sticker|emoji/i, 'sticker'], [/caption/i, 'caption'], [/hindi|gold/i, 'hindi'], [/sport/i, 'sports'], [/outline|youtube|bold/i, 'outline'], [/thought|soch/i, 'thought'], [/title|heading/i, 'title']];
const TAG_STYLE = { title: 'title', super: 'location', caption: 'caption', name: 'lower_third', news: 'news', chapter: 'chapter', timer: 'digital', score: 'sports', quote: 'quote', note: 'note', thought: 'thought', sticker: 'sticker', pop: 'comic', neon: 'neon', glitch: 'glitch' };
function textBeat(tag, v) { const parts = v.split('|').map((x) => x.trim()); let style = TAG_STYLE[tag]; let secs = 0;
  if (parts.length > 1 && /^(\d+s|\d+(\.\d+)?\s*(sec|secs|second|seconds))$/i.test(parts[parts.length - 1])) secs = parseFloat(parts.pop());
  if (!style) { const st = parts.length > 1 ? (TXS.find(([re]) => re.test(parts[0])) || [])[1] : null; if (st) { style = st; parts.shift(); } else style = 'caption'; }
  return { type: 'text', style, text: parts[0] || '', sub: parts[1] || '', ...(secs ? { seconds: secs } : {}) }; }
const isCaps = (l) => { if (/^\s*[\[(*#]/.test(l) || /[\]:：]/.test(l)) return false; const t = l.replace(/\(.*?\)/g, '').trim(); return t.length >= 2 && t.length <= 32 && /[A-Z]/.test(t) && t === t.toUpperCase() && !/[.!?,:;]$/.test(t) && t.split(/\s+/).length <= 4 && !/^(SCENE|INT|EXT|CUT|FADE|THE END|END)\b/.test(t); };
const ACTS_B = ACTS.map(([k, re]) => [k, k === 'exit' ? /exits|leaves|chala jaata|chali jaati|bahar (chala|chali|nikal)/i : k === 'enter' ? /enters|andar aat|aa jaat|pahunch|aata hai|aati hai/i : re]).map(([k, re]) => [k, new RegExp('(?:^|[^a-z\u0900-\u097F])(?:' + re.source + ')', 'i')]);
const camOf = (s) => (CAM.find(([re]) => re.test(s)) || [0, 'wide'])[1];
export function isScreenplay(text) { const t = String(text || ''); return /^\s*(?:scene|दृश्य)\s*\d+/im.test(t) && (/^\s*\[\s*(camera|bgm|sfx)/im.test(t) || /^\s*(location|artist|property)\s*:/im.test(t) || /^\s*[A-Z][A-Z .']{1,30}\s*$/m.test(t)); }

export function parseScreenplay(text, { minutes = 0, backgrounds = [], language = 'hinglish', bgMode = 'existing' } = {}) {
  const stage = backgrounds.length > 0; const L = String(text || '').replace(/\r/g, '').split('\n'); const chars = new Map(); const scenes = []; let cur = null; let title = ''; let cam = null;
  const ch = (name) => { name = name.replace(/\(.*?\)/g, '').replace(/[.:]+$/, '').trim(); if (!name) return null; if (NARR.test(name)) return 'narrator'; const nice = name === name.toUpperCase() ? name.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : name; const id = idOf(nice); if (!chars.has(id)) chars.set(id, { id, name: nice, gender: genderOf(nice), age: OLD.test(nice) ? 'old' : CHILD.test(nice) ? 'child' : 'adult', role: /coach|sir|inspector|doctor|teacher|maa|papa/i.test(nice) ? nice.split(/\s+/)[0].toLowerCase() : '' }); return id; };
  let speed = null; const scene = (n) => { const into = pendingTrans; pendingTrans = null; cur = { n, head: '', time: '', io: '', location: '', visual: '', property: '', artists: [], bgm: [], sfx: [], notes: [], beats: [], present: [], shots: [], trans: into, slowNote: false }; scenes.push(cur); cam = null; speed = null; }; let pendingTrans = null;
  const findChars = (s) => [...chars.values()].filter((c) => new RegExp('(?<![\\p{L}\\p{M}])' + c.name.split(/\s+/).pop().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{M}])', 'iu').test(s));
  const textF = (t) => (isDeva(t) ? { hindi: t, hinglish: t } : language === 'english' ? { english: t, hinglish: t, hindi: t } : { hinglish: t, hindi: t });
  const takeCam = () => { const c = cam; cam = null; return c; };
  // speakers first (CAPITAL lines followed by text), so actions can find them
  for (let i = 0; i < L.length; i++) if (isCaps(L[i].trim()) && L.slice(i + 1, i + 4).some((x) => x.trim() && !SP_TAG.test(x))) { const nx = L.slice(i + 1).find((x) => x.trim()); if (nx && !SP_FIELD.test(nx) && !SP_SCENE.test(nx)) ch(L[i].trim()); }
  for (let i = 0; i < L.length; i++) { const l = L[i].trim(); if (!l) continue;
    if (!title && /^(title|शीर्षक|naam)\s*[:：]/i.test(l)) { title = l.replace(/^[^:：]+[:：]\s*/, ''); continue; }
    const sm = SP_SCENE.exec(l); if (sm && !SP_FIELD.test(l)) { if (!(cur && cur.n === +sm[1] && !cur.beats.length)) scene(+sm[1]); const hv = l.replace(SP_SCENE, '').replace(/^[\s:–—-]+/, ''); if (hv) { const m = /\((int\.?\/ext\.?|int|ext)\.?\)/i.exec(hv) || /\b(INT|EXT)\b/.exec(hv); if (m) cur.io = m[1].toUpperCase(); cur.time = Object.keys(TIME).find((t) => TIME[t].test(hv)) || cur.time; } const rest = l.replace(SP_SCENE, '').replace(/^[\s:–—-]+/, ''); if (rest) cur.head = rest; continue; }
    if (!cur) scene(scenes.length + 1);
    const f = SP_FIELD.exec(l); if (f) { const k = f[1].toLowerCase(), v = f[2].trim().replace(/\.$/, '');
      if (/scene|time/.test(k)) { cur.head = v; const m = /\((int\.?\/ext\.?|int|ext)\.?\)/i.exec(v) || /\b(INT|EXT)\b/.exec(v); if (m) cur.io = m[1].toUpperCase(); cur.time = (Object.keys(TIME).find((t) => TIME[t].test(v)) || ''); }
      else if (/location|place|jagah/.test(k)) cur.location = v; else if (/visual|lighting|background/.test(k)) cur.visual = v; else if (/prop/.test(k)) cur.property = v;
      else if (/artist|cast|charact|kirdaar/.test(k)) for (const a of v.split(/[,&]|\band\b|\baur\b/i).map((x) => x.trim()).filter(Boolean)) { const id = ch(a); if (id && id !== 'narrator' && !cur.artists.includes(id)) cur.artists.push(id); }
      continue; }
    const tg = SP_TAG.exec(l); if (tg) { const k = tg[1].toLowerCase(), v = tg[2].trim();
      if (k === 'pose') { const ps = v.split('|').map((x) => x.trim()); const secs = ps.length > 2 ? parseFloat(ps[2]) : 0; const who = [...chars.values()].find((c) => c.name.toLowerCase() === (ps[0] || '').toLowerCase() || c.id === idOf(ps[0] || '')); const pr = presetOf(ps[1] || ps[0]); if (who && pr) cur.beats.push({ type: 'pose', char: who.id, preset: pr, ...(secs ? { seconds: secs } : {}) }); continue; }
      if (TAG_STYLE[k] || k === 'text') { const tb = textBeat(k, v); if (tb.text) { cur.beats.push(tb); (cur.texts ||= []).push(tb); } continue; }
      if (/bgm|music/.test(k)) cur.bgm.push(v);
      else if (/sfx|sound/.test(k)) { cur.sfx.push(v); const gens = [...new Set(v.split(/,|\baur\b|\band\b/i).map((p) => (SFX_GEN.find(([re]) => re.test(p)) || [])[1]).filter(Boolean))]; for (const g of gens) cur.beats.push({ type: 'sfx', sound: g, text: v }); }
      else if (/speed/.test(k)) speed = speedOf(v) || null;
      else if (/camera|cam|shot/.test(k)) { const sp = speedOf(v); cam = { type: camOf(v.replace(/,?\s*(super.?slow|slow.?mo\w*|slow motion|speed.?ramp|ramp|freeze( frame)?)\b/ig, '')), label: v, speed: sp }; cur.shots.push(v); }
      else if (/transition|cut/.test(k)) { const tr = transOf(v + ' ' + k) || 'cut'; if (!cur.beats.length) cur.trans = tr; else pendingTrans = tr; cur.notes.push('Transition: ' + v); }
      continue; }
    if (/^(cut to|smash cut|match cut|whip pan to|fade (out|in|to)|dissolve to|glitch to|zoom to)\b.*:?\s*$/i.test(l) && l.length < 40) { const tr = transOf(l) || 'cut'; if (!cur.beats.length) cur.trans = tr; else pendingTrans = tr; cur.notes.push('Transition: ' + l); continue; }
    if (/^\(?\s*director'?s?\s*note/i.test(l) && /slow.?mo|slow motion|high.?frame/i.test(l)) cur.slowNote = true;
    if (/^\(?\s*director'?s?\s*note/i.test(l)) { cur.notes.push(l.replace(/^\(\s*/, '').replace(/\)\s*$/, '').replace(/^director'?s?\s*note\s*[:：]?\s*/i, '')); continue; }
    if (isCaps(l)) { const who = ch(l); let j = i + 1, how = ''; const said = [];
      while (j < L.length && !L[j].trim()) j++;
      if (j < L.length && /^\s*\(.*\)\s*$/.test(L[j])) { how = L[j].trim().slice(1, -1); j++; }
      while (j < L.length && L[j].trim() && !SP_TAG.test(L[j]) && !isCaps(L[j].trim()) && !SP_SCENE.test(L[j]) && !/^\s*\(/.test(L[j])) { said.push(L[j].trim()); j++; }
      if (said.length) { const t = said.join(' ').replace(/^["“]|["”]$/g, ''); const c = takeCam(); const emo = emoOf(how) || (/chilla|scream|cheekh/i.test(how) ? 'scared' : /confiden|josh|garv/i.test(how) ? 'happy' : null) || (/!{2,}/.test(t) ? 'surprised' : 'neutral');
        if (who === 'narrator') cur.beats.push({ type: 'narration', ...textF(t) }); else { if (!cur.present.includes(who)) cur.present.push(who); cur.beats.push({ type: 'line', char: who, emotion: emo, how, ...textF(t), ...(c ? { camera: c.type, camLabel: c.label } : {}) }); }
        i = j - 1; continue; } }
    // anything else = what we SEE (action / description): a held shot, not spoken
    const s = l.replace(/^\(\s*/, '').replace(/\s*\)$/, '').replace(/^\[\s*|\s*\]$/g, '');
    if (/screen.*(kaal|black|andher)|black screen|fade to black|blackout/i.test(s)) { cur.beats.push({ type: 'black', seconds: 2.5, text: s }); takeCam(); continue; }
    const who = findChars(s); const c = takeCam(); const act = ACTS_B.find(([, re]) => re.test(s.replace(/["“][^"”]*["”]/g, '')));
    const ok = act && who.length && !(act[0] === 'enter' && cur.present.includes(who[0].id)) && !(['exit', 'run_exit'].includes(act[0]) && !cur.present.includes(who[0].id) && !cur.artists.includes(who[0].id)) && !(act[0] === 'stand');
    if (ok) { if (who.length > 1 && act[0] === 'knockback') cur.beats.push(...flyBeats(s, who, act[1])); else if (who.length > 1 && ['punch', 'kick', 'hug', 'slap', 'push', 'give', 'point'].includes(act[0])) cur.beats.push({ type: 'action', char: who[0].id, action: act[0], target: who[1].id }); else cur.beats.push({ type: 'action', char: (who.length > 1 && ['knockback', 'slip', 'pick_up', 'throw'].includes(act[0]) ? doerOf(s, who, act[1]) : who[0]).id, action: act[0] }); }
    else if (/phone|message|type/i.test(s) && who.length) cur.beats.push({ type: 'action', char: who[0].id, action: 'phone' });
    { const pr = presetOf(s); const lastP = [...cur.beats].reverse().find((b) => b.type !== 'sfx'); if (pr && who.length && !(ok && NEWK.has(act[0])) && !(lastP?.type === 'pose' && lastP.char === who[0].id)) cur.beats.push({ type: 'pose', char: who[0].id, preset: pr, seconds: Math.max(2, Math.min(5, s.split(/\s+/).length / 3)) }); }
    const words = s.split(/\s+/).length; const sp_ = c?.speed || speed || null; speed = null; cur.beats.push({ type: 'shot', camera: c?.type || 'wide', camLabel: c?.label || '', char: who[0]?.id || cur.artists[0] || null, seconds: Math.max(2, Math.min(6, words / 3.2)) * (sp_ === 'slow' || sp_ === 'superslow' ? 1.4 : 1), text: s, ...(sp_ ? { speed: sp_ } : {}) });
    for (const w of who) if (!cur.present.includes(w.id)) cur.present.push(w.id); }
  if (!scenes.length) throw new Error('No scenes found. Start each scene with "SCENE 1", "SCENE 2"…');
  const out = scenes.map((s, i) => { for (const a of s.artists) if (!s.present.includes(a)) s.present.push(a); if (s.slowNote) { const sh = s.beats.filter((b) => b.type === 'shot' && !b.speed); for (const b of sh.slice(0, 2)) b.speed = 'slow'; }
    const all = `${s.head} ${s.location} ${s.visual}`; const time = s.time || Object.keys(TIME).find((k) => TIME[k].test(all)) || 'day'; const place = Object.keys(PLACE).find((k) => PLACE[k].test(`${s.location} ${s.head}`)) || (/stadium|ground|track|field|maidan/i.test(s.location) ? 'park' : /highway|road|sadak|street/i.test(s.location) ? 'street' : s.io === 'INT' ? 'home' : 'street');
    const weather = /storm|toofan|thunder/i.test(all + s.sfx.join(' ')) ? 'storm' : /rain|baarish|barish/i.test(all + s.sfx.join(' ')) ? 'rain' : /fog|kohra|dhund/i.test(all) ? 'fog' : /snow|barf/i.test(all) ? 'snow' : 'none';
    let background; if (stage) { const words = `${s.location} ${s.visual}`.toLowerCase().split(/[^a-zऀ-ॿ]+/).filter((w) => w.length > 2); const score = (b) => { const hay = `${b.name} ${b.place || ''} ${(b.tags || []).join(' ')} ${b.time || ''}`.toLowerCase(); const hw = hay.split(/[^a-zऀ-ॿ]+/).filter((x) => x.length > 2); return words.reduce((a, w) => a + (!STOPW.has(w) && hw.some((h) => h === w || (h.length > 3 && w.length > 3 && (h.startsWith(w) || w.startsWith(h)))) ? 2 : 0), 0) + (PLACE[place] && PLACE[place].test(hay) ? 3 : 0) + (b.time === time ? 1 : 0) - (b.alt ? 3 : 0); };
      const best = [...backgrounds].sort((a, b) => score(b) - score(a))[0]; background = best ? best.id : ''; if (bgMode === 'new' && (s.location || s.head)) background = 'new: ' + [s.location || s.head, s.visual ? s.visual.split(/[.,]/)[0] : '', { morning: 'early morning', day: 'daytime', evening: 'evening', night: 'night' }[time]].filter(Boolean).join(', ').slice(0, 160); }
    { const rm = stage && /\broom\s*:\s*([^\n.]+)/i.exec(`${s.location} ${s.head}` || ''); if (rm) background = 'room: ' + rm[1].trim().slice(0, 120); } /* v1.54.58 "room: sofa, TV, mandir" → the app builds that chalk room */
    const sec = s.beats.reduce((a, b) => a + (b.type === 'shot' ? b.seconds : b.type === 'black' ? b.seconds : b.type === 'line' || b.type === 'narration' ? String(b.hinglish || b.english || '').split(/\s+/).length / 2.3 + 0.4 : b.type === 'action' ? 2 : 0), 1.5);
    return { ...(stage ? { background } : { location: place }), time_of_day: time, weather, present: s.present.slice(0, 8), summary: [s.location, s.beats.find((b) => b.type === 'shot')?.text].filter(Boolean).join(' — ').slice(0, 160) || `Scene ${s.n}`, seconds: Math.round(sec), beats: s.beats,
      ...(s.trans ? { transition: s.trans } : {}), details: { trans: s.trans || '', n: s.n, head: s.head, io: s.io, time, location: s.location, visual: s.visual, property: s.property, artists: s.artists, bgm: s.bgm, sfx: s.sfx, shots: s.shots, notes: s.notes, place, weather } }; });
  const cl = [...chars.values()]; const total = out.reduce((a, s) => a + s.seconds, 0); const mins = minutes > 0 ? Math.max(Number(minutes), total / 60) : total / 60;
  const bgm = scenes.flatMap((s) => s.bgm).join(' '); const mood = (MOOD.find(([re]) => re.test(bgm)) || [])[1];
  const details = out.map((s) => s.details); const j = storyFromObject({ title: title || cl.slice(0, 2).map((c) => c.name).join(language === 'english' ? ' and ' : ' aur ') || (language === 'english' ? 'My Story' : 'Meri Kahani'), logline: '', moral: '', characters: cl.filter((c) => c.id !== 'narrator'), scenes: out }, Math.round(mins * 2) / 2 || 1);
  j.scenes.forEach((s, i) => { s.details = details[i]; if (details[i]?.trans) s.transition = details[i].trans; }); if (mood) j.musicMood = mood;
  return { ...j, fromUser: true, fromScript: true, screenplay: true };
}
// what the scene-by-scene breakdown shows (New Video and the Plan board)
export function breakdownOf(story) { const name = (id) => story.characters.find((c) => c.id === id)?.name || (id === 'narrator' ? 'Narrator' : id);
  return story.scenes.map((s, i) => ({ trans: s.transition || s.details?.trans || '', n: s.details?.n || i + 1, head: s.details?.head || '', io: s.details?.io || '', time: s.time_of_day, weather: s.weather, location: s.details?.location || s.location || '', background: s.background || '', visual: s.details?.visual || '', property: s.details?.property || '', bgm: s.details?.bgm || [], sfx: s.details?.sfx || [], notes: s.details?.notes || [], unread: s.details?.unread || [], objects: s.details?.objects || [],
    artists: [...new Set([...(s.details?.artists || []), ...s.present, ...s.beats.map((b) => b.char).filter((c) => c && c !== 'narrator')])].map(name), seconds: s.seconds,
    beats: s.beats.map((b) => b.type === 'line' ? { k: 'line', who: name(b.char), emotion: b.emotion, how: b.how || '', text: b.hinglish || b.english || b.hindi, camera: b.camera || '', ...(b.camera2 ? { camera2: b.camera2 } : {}), ...(b.look ? { look: b.look } : {}), ...(b.camLabel ? { camLabel: b.camLabel } : {}) } : b.type === 'shot' ? { k: 'shot', camera: b.camera, label: b.camLabel || '', text: b.text, speed: b.speed || '' } : b.type === 'action' ? { k: 'action', who: name(b.char), action: b.action, target: b.target ? name(b.target) : '' } : b.type === 'sfx' ? { k: 'sfx', sound: b.sound, text: b.text } : b.type === 'pose' ? { k: 'pose', who: name(b.char), preset: b.preset } : b.type === 'text' ? { k: 'text', style: b.style, text: b.text, sub: b.sub || '' } : b.type === 'black' ? { k: 'black', text: b.text } : b.type === 'card' ? { k: 'card', text: b.text } : null).filter(Boolean) })); }

// ---------------- detailed film script (v1.54.31) ----------------
//   Main Detective: Detective Noah Grant · Victim: … · Criminal: … · Location: …   (optional header)
//   SCENE 1 — THE BODY IN THE FACTORY
//   Background: …                    Character Movement: Noah enters … Clara follows him.
//   Dialogue 1 — Officer Clara Hayes:
//   "Detective, we found …"
//   Character Reaction:   • Clara: points toward …, looks concerned.   • Noah: narrows his eyes.
//   Camera:   • Size: Medium Shot  • Angle: Eye Level  • Movement: Slow Push-In  • Special: Fade Out  • For: Noah …
const DT_SCENE = /^\s*(?:scene|seen|दृश्य|सीन)\s*(\d+)\s*[—–\-:.|]*\s*(.*)$/i;
const DT_DLG = /^\s*(?:dialogue|dialog|line|sanvad|samvad|संवाद|डायलॉग)\s*(\d+)?\s*[—–\-:.]+\s*([^:"“]+?)\s*[:：]?\s*(?:["“](.*?)["”]?)?\s*$/i;
const DT_META = /^\s*(total scenes|kul (?:scenes|seen|drishya)|कुल दृश्य|title|sheershak|शीर्षक|main [a-z ]+|mukhya jasoos|मुख्य जासूस|jasoos|जासूस|detective|hero|victim|peedit|पीड़ित|maqtool|criminal|culprit|suspect|apradhi|aparadhi|mujrim|qatil|katil|अपराधी|मुजरिम|कातिल|location|jagah|sthan|स्थान|जगह|genre|story)\s*[:：]\s*(.+)$/i;
const META_KEY = (k) => /kul|कुल|total/.test(k) ? 'total scenes' : /sheershak|शीर्षक/.test(k) ? 'title' : /jasoos|जासूस/.test(k) ? 'main detective' : /peedit|पीड़ित|maqtool/.test(k) ? 'victim' : /apra|apara|mujrim|qatil|katil|अपराधी|मुजरिम|कातिल/.test(k) ? 'criminal' : /jagah|sthan|स्थान|जगह/.test(k) ? 'location' : k;
const DT_FIELD = /^\s*(background|setting|set|पृष्ठभूमि|prishthbhoomi|jagah ka drishya|sounds?|sfx|awaaz|आवाज़|character movements?|movements?|blocking|halchal|हलचल|किरदार की हलचल|kirdar ki halchal)\s*[:：]\s*(.*)$/i;
const DT_REACT = /^\s*(?:(?:character )?reactions?|(?:kirdar ki )?pratikriya|प्रतिक्रिया|किरदार की प्रतिक्रिया|haav.?bhaav|हाव-भाव)\s*[:：]?\s*$/i;
const DT_CAMH = /^\s*(?:camera|कैमरा)\s*[:：]?\s*$/i;
const CAM_KEY = (k) => /size|saiz|साइज़|साइज|aakaar|आकार/.test(k) ? 'size' : /look|लुक|mood|rang/.test(k) ? 'look' : /angle|एंगल|kon|कोण/.test(k) ? 'angle' : /move|मूवमेंट|chaal|चाल|halchal/.test(k) ? 'movement' : /special|khaas|khas|vishesh|विशेष|ख़ास|खास/.test(k) ? 'special' : /^for$|kiske liye|किसके लिए|focus/.test(k) ? 'for' : /sound|sfx|awaaz|आवाज़/.test(k) ? 'sound' : k;
// v1.54.32 Hinglish / Hindi words in reactions, movement and background → the English words the reader knows
const HI = [[/(dono|दोनों) (haath|हाथ) (upar|ऊपर)\S*/gi, 'raises both hands'], [/(haath|हाथ) (utha\S*|उठा\S*) ?(kar|कर)? ?(rok|रोक)\S*/gi, 'raises his hand to stop'], [/(ungli|उंगली) se |(ki|की|ke|के) (taraf|or|ओर|तरफ़|तरफ) (ishara|इशारा)|ishara (karta|karti|karte)\S*|इशारा (करता|करती)\S*/gi, ' points '],
  [/(naa|na|ना) (me|mein|में) (sir|सिर)\S*( hila\S*| हिला\S*)?|sir hila(kar|ke) (mana|manaa)\S*/gi, 'shakes his head'], [/(sir|सिर) (hila|हिला)\S*/gi, 'nods'], [/(sir|सिर) (jhuka|झुका)\S*/gi, 'lowers his head'], [/(neeche|niche|नीचे) (dekh|देख)\S*/gi, 'lowers his eyes'], [/(peeche|piche|पीछे) (hat|हट)\S*/gi, 'steps back'],
  [/(aage|आगे) (jhuk|झुक)\S*/gi, 'leans closer'], [/(jhuk|झुक)\S*/gi, 'bends down'], [/(haath|हाथ) (baandh|bandh|बांध|बाँध)\S*/gi, 'crosses his arms'], [/kamar (par|pe) haath/gi, 'hands on his hips'], [/dar (gaya|gayi|jata|jati|raha|rahi)|\bdara\b|darr?a? hua|डर (गया|गई|जाता|जाती)|डरा/gi, 'scared'],
  [/ghabra\S*|घबरा\S*|bechain|बेचैन/gi, 'nervous'], [/chaunk\S*|चौंक\S*|hairaan|हैरान|sann (reh|rah)\S*/gi, 'shocked'], [/gussa|gusse|गुस्स\S*|naraz|नाराज़/gi, 'angry'], [/udaas|उदास|aansu|आँसू|ro (raha|rahi|padta|padti)|रो (रहा|रही|पड़ता|पड़ती)/gi, 'sad tears'],
  [/muskura\S*|मुस्कुरा\S*|aatmavishwas|आत्मविश्वास/gi, 'smiles confidently'], [/shak (se|ki)|शक (से|की)|ghoor\S*|घूर\S*/gi, 'suspicious narrows eyes'], [/gambhir|gambheer|गंभीर/gi, 'serious'], [/dhyan se (dekh|sun)\S*|ध्यान से (देख|सुन)\S*/gi, 'watches carefully'],
  [/kaa?ga[jz]\S*|कागज़?\S*|फ़ाइल|फाइल|dastavez|दस्तावेज़?/gi, 'papers'], [/utha(ta|ti|te|kar)\b|उठा(ता|ती|ते|कर)/gi, 'picks up'], [/padh(ta|ti|te)\b|पढ़(ता|ती|ते)/gi, 'reads'], [/(mez|table|मेज़) (par|pe|पर) (rakh|रख)\S*/gi, 'puts it down on the desk'],
  [/(andar|अंदर) (aa|आ)\S*|pravesh|प्रवेश/gi, 'enters'], [/(peeche|piche|पीछे)[- ](peeche|piche|पीछे) (aa|आ|chal|चल)\S*|(saath|साथ) (aa|आ|chal|चल)\S*/gi, 'follows'], [/(\S+(?: \S+)?) (ke|ki|के|की) (paas|taraf|or|पास|तरफ़|तरफ|ओर) (jaa|ja|chal|badh|जा|चल|बढ़)\S*/gi, 'walks toward $1'],
  [/(bahar|बाहर) (jaa|ja|chal|nikal|जा|चल|निकल)\S*|chala (jaata|jata|gaya)|chali (jaati|jati|gayi)/gi, 'walks toward the exit'], [/le (jao|jaao|jaate|jate|jaata|jata|jaati)\S*|ले (जाओ|जाते|जाता|जाती)/gi, 'take him away'], [/(laaya|laya|लाया) (jaata|jata|gaya|जाता|गया)\S*/gi, 'is brought into the room'],
  [/(khada|khadi|khade|खड़ा|खड़ी|खड़े) (hai|hain|rehta|rehti|रहता|रहती|है|हैं)?/gi, 'stands'], [/(baitha|baithi|बैठा|बैठी) (hai|hua|hui|है)?/gi, 'sits'], [/intez?aar|इंतज़ार/gi, 'waits']];
const hi = (x) => { let t = String(x || ''); if (!/[ऀ-ॿ]|\b(hai|hain|karta|karti|aata|aati|jaata|jaati|ki|ke|ko|se|par)\b/i.test(t)) return t; for (const [re, en] of HI) t = t.replace(re, en); return t; };
const fem = (x) => (String(x).match(/\b\w+(ti|ti hai|i hai)\b|ती है|ती$/gi) || []).length, masc = (x) => (String(x).match(/\b\w+ta( hai)?\b|ता है/gi) || []).length;
const DT_BUL = /^\s*(?:[•\-*·●▪◦‣]|\d+[.)])\s*/;
const TITLES = /^(detective|det\.?|officer|inspector|insp\.?|constable|sergeant|sgt\.?|dr\.?|doctor|mr\.?|mrs\.?|ms\.?|miss|sir|madam|captain|chief|agent|professor|prof\.?|judge|lawyer)$/i;
const DT_STOP = new Set(['room', 'large', 'small', 'with', 'near', 'beside', 'there', 'their', 'scene', 'inside', 'outside', 'area', 'the']);
export function isDetailed(text) { const t = String(text || ''); return /^\s*(?:dialogue|dialog|samvad|sanvad|संवाद|डायलॉग)\s*\d*\s*[—–\-:.]/im.test(t) && /^\s*(?:(?:character )?reactions?|(?:kirdar ki )?pratikriya|प्रतिक्रिया|किरदार की प्रतिक्रिया|haav.?bhaav|हाव-भाव|camera|कैमरा)\s*[:：]?\s*$/im.test(t); }
// camera of one dialogue: Size / Angle / Movement / Special → the app's shot (one type) + who it is on
function camOfDetailed(c) { const m = `${c.movement || ''}`, a = `${c.angle || ''}`, s = `${c.size || ''}`, sp = `${c.special || ''}`;
  if (/pull.?back|pull.?out|dolly.?out|zoom.?out/i.test(m)) return 'pull'; if (/hand.?held|shaky/i.test(m)) return 'handheld'; if (/over.?the.?shoulder|\bots\b/i.test(a + ' ' + s)) return 'ots';
  if (/crash.?zoom|snap.?zoom/i.test(m)) return 'crash_zoom'; if (/push.?in|dolly.?in|zoom.?in|creep/i.test(m)) return /extreme/i.test(s) ? 'ecu' : 'push'; if (/two.?shot/i.test(s)) return 'two';
  if (/tilt.?down/i.test(m)) return 'tilt_down'; if (/tilt.?up/i.test(m)) return 'tilt_up'; if (/orbit|360|circl|arc/i.test(m)) return 'orbit'; if (/crane|jib/i.test(m)) return /down/i.test(m) ? 'crane_down' : 'crane_up'; if (/\bpan\b/i.test(m)) return 'pan';
  if (/rack.?focus|focus (shift|pull)/i.test(sp) && /static|still|locked|^$/i.test(m)) return 'focus_pull'; if (/track|follow|dolly|steadicam/i.test(m)) return /wide/i.test(s) ? 'full' : 'follow';
  if (/dutch|canted/i.test(a)) return 'dutch'; if (/extreme.?close/i.test(s)) return 'ecu'; if (/close/i.test(s) && !/medium/i.test(s)) return 'cu'; if (/high/i.test(a) && !/slight/i.test(a)) return 'high'; if (/low/i.test(a) && !/slight/i.test(a)) return 'low';
  if (/medium.?close/i.test(s)) return 'cu'; if (/medium.?wide|full/i.test(s)) return 'full'; if (/wide|long|establish/i.test(s)) return 'wide'; if (/medium|mid/i.test(s)) return 'medium'; if (/slight.?low|low/i.test(a)) return 'low'; if (/high/i.test(a)) return 'high'; return 'medium'; }
// v1.54.32 a camera that does two things in one line: "Tracking Shot ending in a static frame", "Slow Pan from evidence to Clara", "Push-In, then hold"
function camSteps(c, find, present, who) { const m = String(c.movement || ''); let a = m, b = '';
  const sp = /\b(then|ending (?:in|on|with)|ends? (?:in|on|with)|followed by|settling (?:in|on)|and settles? (?:in|on)|into a)\b/i.exec(m); if (sp) { a = m.slice(0, sp.index); b = m.slice(sp.index + sp[0].length); }
  const fr = /\bfrom\s+(.+?)\s+to(?:ward)?s?\s+(.+)$/i.exec(m); let to = null; if (fr) { const ids = find(fr[2]).filter((id) => present.includes(id)); if (ids.length) to = ids[0]; }
  if (!b && !to) return null; const first = camOfDetailed({ ...c, movement: a });
  const second = b ? (/static|still|hold|lock|frame/i.test(b) && !/push|pull|pan|tilt|zoom/i.test(b) ? (['two', 'ots', 'full', 'wide'].includes(first) ? first : /close/i.test(c.size || '') ? 'cu' : 'medium') : camOfDetailed({ ...c, movement: b, special: '' })) : 'cu';
  const tgt = to || find(b).find((id) => present.includes(id)) || null; if (second === first && !tgt) return null;
  return { camera2: second, ...(tgt && tgt !== who ? { camChar2: tgt } : {}), at: 0.55 }; }
// v1.54.32 things the Background describes → ready-made scene objects (Props): [regex, file, x, row, scale]
const SC_PROPS = [[/\bbody\b|dead body|\blash\b|लाश|corpse/i, 'sc_body_covered.png', 0.3, 0.5, 0.4], [/paper roll|roll of paper|paper reel|damaged roll/i, 'sc_paper_roll_damaged.png', 0.64, 0.62, 0.36], [/evidence bag/i, 'sc_evidence_bag.png', 0.3, 0.55, 0.22],
  [/monitor|screens?\b|cctv|camera feed/i, 'sc_monitors.png', 0.86, 0.12, 0.62], [/\btools?\b|wrench|spanner|adjustment tool/i, 'sc_tools.png', 0.32, 0.5, 0.16], [/glove/i, 'sc_glove_pieces.png', 0.55, 0.58, 0.08],
  [/crime.?scene tape|police tape|barricade|cordon/i, 'sc_police_tape.png', 0.5, 0.05, 0.34], [/evidence markers?|numbered markers?/i, 'sc_evidence_markers.png', 0.42, 0.6, 0.14]];
function propsOf(bg, si) { const out = []; for (const sen of String(bg || '').split(/(?<=[.!?])\s+/)) { if (/\b(board|wall|poster|screen shows|displayed|photograph)/i.test(sen) && !/monitor|screens?\b/i.test(sen)) continue;
    for (const [re, file, x, row, scale] of SC_PROPS) if (re.test(sen) && !out.some((p) => p.file.endsWith(file)) && !(file === 'sc_monitors.png' && /control room|cctv|monitoring room|security room/i.test(String(bg).split(/[.]/)[0]))) out.push({ scene: si, file: 'props/' + file, name: file.replace(/^sc_|\.png$/g, '').replace(/_/g, ' '), x, row, scale, auto: 1 }); } return out; }
// what a person does while a line is said → a pose (body) + a face, or a small move
function reactOf(x) { const r = { preset: null, emotion: null, gesture: null };
  r.emotion = /frighten|scared|afraid|panic|terrif/i.test(x) ? 'scared' : /shock|widens? (his|her|their) eyes|stunned|stops moving/i.test(x) ? 'shocked' : /nervous|swallow|forced smile|avoids? (eye contact|.{0,12}eyes)/i.test(x) ? 'nervous' : /concern|worr/i.test(x) ? 'worried'
    : /emotional|defeated|tears?|\bsad|respectful|grief|lowers (his|her) head/i.test(x) ? 'sad' : /angry|furious|tightens (his|her) jaw|clench/i.test(x) ? 'angry' : /confident|proud|smil/i.test(x) ? 'proud'
    : /suspicious|narrows?/i.test(x) ? 'suspicious' : /tightens (his|her) eyebrows|firm|serious|stern|fixed on/i.test(x) ? 'serious' : /surpris|raises (his|her) eyebrows/i.test(x) ? 'surprised' : /attentive|focus|observ|studies|carefully|examin|consider|silently|watch/i.test(x) ? 'neutral' : null;
  r.preset = /raises? both hands|hands defensively|hands up/i.test(x) ? (r.emotion === 'scared' ? 'scared' : 'surrender') : /raises? (his|her|their) (right |left )?hand to stop|stop(s)? (him|her|them)\b/i.test(x) ? 'stop_hand'
    : /(bends?|leans?|crouch)[^.,]{0,20}(down|closer|forward|over)/i.test(x) ? (/point/i.test(x) ? 'bend_point' : 'lean_in') : /points?|gestures? (toward|at)/i.test(x) ? 'point' : /raises? (his|her|their) (right |left |other )?hand|signal/i.test(x) ? 'stop_hand'
    : /steps? backward|step back|shifts? (his|her) weight backward|stiffens|recoil/i.test(x) ? (r.emotion === 'proud' ? 'proud' : 'lean_back') : /shakes? (his|her|their) head/i.test(x) ? 'head_shake' : /lowers? (his|her) head|head down|shoulders drop|hangs? (his|her) head/i.test(x) ? 'sad_down' : /lowers? (his|her) eyes|looks? down (at|toward)|glances? down/i.test(x) ? 'look_down' : /steps? forward|moves? (closer|forward)|small step (forward|toward)/i.test(x) ? 'lean_in' : /moves? (slightly )?(to the side|aside)|side ?step/i.test(x) ? 'watch_side'
    : /tilts? (his|her) head/i.test(x) ? 'doubt' : /adjusts? (his|her) (shirt|sleeve|collar|tie)|fidget/i.test(x) ? 'nervous' : /straightens?|squares? (his|her) shoulders|stands? (firm|tall|directly)/i.test(x) ? 'serious'
    : /arms? (crossed|folded)|crosses (his|her) arms/i.test(x) ? 'arms_crossed' : /hands? on (his|her) hips/i.test(x) ? 'hands_hips' : null;
  if (/picks? up|takes? out|holds?|scans?|inspects?|rotates?|raises them|reads?/i.test(x) && /paper|record|document|report|file|bag|photo|evidence|note|letter/i.test(x)) r.gesture = 'file';
  else if (/places?[^.]{0,40}(on|onto) the (desk|board|table)|puts? (\w+ ){0,3}down|sets? (\w+ ){0,3}down/i.test(x) && !r.preset) r.gesture = 'put_down';
  else if (/\bnods?\b/i.test(x)) r.gesture = 'nod';
  { const gp = presetOf(x); if (['double_take', 'idea', 'awkward', 'facepalm'].includes(gp)) r.preset = gp; } /* v1.54.54 comedy timing poses */
  if (r.emotion === 'nervous' && !r.preset) r.preset = 'nervous'; if (r.emotion === 'shocked' && !r.preset) r.preset = 'shocked';
  if (r.preset === 'watch_side') { r.preset = 'watch'; r.known = true; } if (!r.preset && (!r.gesture || r.emotion)) r.preset = 'watch'; return r; }

export function parseDetailed(text, { minutes = 0, backgrounds = [], language = 'hinglish', bgMode = 'existing' } = {}) {
  const stage = backgrounds.length > 0; const L = String(text || '').replace(/\r/g, '').split('\n'); const meta = {}; const scenes = []; const chars = new Map(); let cur = null, dlg = null, mode = null, field = null;
  const textF = (t) => (isDeva(t) ? { hindi: t, hinglish: t } : language === 'english' ? { english: t, hinglish: t, hindi: t } : { hinglish: t, hindi: t });
  const plain = (n) => n.replace(/\(.*?\)/g, '').replace(/[.:]+$/, '').trim(); const core = (n) => plain(n).split(/\s+/).filter((w) => !TITLES.test(w));
  const addChar = (full) => { full = plain(full); if (!full || NARR.test(full)) return full && NARR.test(full) ? 'narrator' : null; const cw = core(full); const id = idOf(cw.join(' ') || full); if (!chars.has(id)) { const t0 = (full.split(/\s+/)[0] || '').toLowerCase(); chars.set(id, { id, name: cw.join(' ') || full, full, title: TITLES.test(t0) ? t0.replace('.', '') : '', he: 0, she: 0, role: '' }); } return id; };
  const find = (s) => { const out = []; const low = ' ' + String(s || '').toLowerCase() + ' '; for (const c of chars.values()) { const ws = [c.full, c.name, ...c.name.split(/\s+/)].map((w) => w.toLowerCase()).filter((w) => w.length > 1); const pos = Math.min(...ws.map((w) => { const m = new RegExp('[^a-z]' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "(?:'s)?[^a-z]").exec(low); return m ? m.index : 1e9; })); if (pos < 1e9) out.push([pos, c.id]); } return out.sort((a, b) => a[0] - b[0]).map((x) => x[1]); };
  // 1st pass: who speaks + the header
  for (const raw of L) { const l = raw.trim(); const mm = DT_META.exec(l); if (mm && !scenes.length && !DT_DLG.test(l)) { meta[META_KEY(mm[1].toLowerCase())] = mm[2].trim(); continue; } const d = DT_DLG.exec(l); if (d) addChar(d[2]); }
  for (const [k, v] of Object.entries(meta)) { if (/^(total|title|location|genre|story)/.test(k)) continue; const id = addChar(v); const c = chars.get(id); if (c) c.role = /detective|hero/.test(k) ? 'detective' : /victim/.test(k) ? 'victim' : /criminal|culprit/.test(k) ? 'suspect' : /suspect/.test(k) ? 'suspect' : c.role; }
  const scene = (n, title) => { cur = { n, title, background: '', movement: '', sound: '', dlgs: [] }; scenes.push(cur); dlg = null; mode = null; field = null; };
  for (let i = 0; i < L.length; i++) { const l = L[i].trim(); if (!l) { if (mode === 'line') mode = null; field = null; continue; }
    const sm = DT_SCENE.exec(l); if (sm && !DT_DLG.test(l)) { scene(+sm[1], sm[2].replace(/^[—–\-:.\s]+/, '').trim()); continue; }
    if (!cur) continue;
    const f = DT_FIELD.exec(l); if (f) { field = /back|set|पृष्ठ|prishth|jagah/i.test(f[1]) ? 'background' : /sound|sfx|awaaz|आवाज़/i.test(f[1]) ? 'sound' : 'movement'; cur[field] = (cur[field] ? cur[field] + ' ' : '') + hi(f[2].trim()); cur['raw_' + field] = (cur['raw_' + field] ? cur['raw_' + field] + ' ' : '') + f[2].trim(); mode = null; continue; }
    const d = DT_DLG.exec(l); if (d) { dlg = { who: addChar(d[2]), text: d[3] ? d[3].trim() : '', react: [], cam: {} }; cur.dlgs.push(dlg); mode = d[3] ? null : 'line'; field = null; continue; }
    if (DT_REACT.test(l)) { mode = 'react'; field = null; continue; } if (DT_CAMH.test(l)) { mode = 'cam'; field = null; continue; }
    if (field && !dlg) { cur[field] += ' ' + hi(l); cur['raw_' + field] += ' ' + l; continue; }
    if (!dlg) continue;
    if (mode === 'line') { dlg.text = (dlg.text ? dlg.text + ' ' : '') + l.replace(/^["“]+|["”]+$/g, '').trim(); continue; }
    const b = l.replace(DT_BUL, ''); const kv = /^([^:：]{1,40})[:：]\s*(.+)$/.exec(b);
    if (mode === 'react' && kv) { const ids = find(kv[1]); const id = ids[0] || addChar(kv[1]); dlg.react.push({ who: id, text: hi(kv[2].trim()) }); const c = chars.get(id); if (c) { c.he += (kv[2].match(/\b(his|him|he|himself)\b/gi) || []).length + masc(kv[2]); c.she += (kv[2].match(/\b(her|she|herself)\b/gi) || []).length + fem(kv[2]); } continue; }
    if (mode === 'cam' && kv) { dlg.cam[CAM_KEY(kv[1].trim().toLowerCase())] = kv[2].trim(); continue; }
    if (mode === 'react' && dlg.react.length) dlg.react[dlg.react.length - 1].text += ' ' + hi(b); }
  if (!scenes.length || !scenes.some((s) => s.dlgs.length)) throw new Error('No dialogue found. Write  SCENE 1 — Title, then  Dialogue 1 — Name:  and the words on the next line.');
  for (const c of chars.values()) c.gender = c.she > c.he ? 'female' : c.he > c.she ? 'male' : genderOf(c.name);
  for (const c of chars.values()) if (!c.role) c.role = /detective|inspector/.test(c.title) ? 'detective' : /officer|constable|sergeant|sgt/.test(c.title) ? 'police officer' : /dr|doctor/.test(c.title) ? 'doctor' : /judge/.test(c.title) ? 'judge' : /lawyer/.test(c.title) ? 'lawyer' : '';
  const victimId = [...chars.values()].find((c) => c.role === 'victim')?.id;
  const speaks = new Set(scenes.flatMap((s) => s.dlgs.map((d) => d.who)));
  let lastPlace = 'office';
  const out = scenes.map((s, si) => { const beats = []; const present = []; const gone = new Set(); const est = (t) => Math.max(1.6, String(t || '').split(/\s+/).length / 2.3 + 0.6);
    const bgSents = s.background.split(/(?<=[.!?])\s+/); const mv = s.movement.split(/(?<=[.!?])\s+/).filter(Boolean);
    // who is there at the start: named in the background (and not the victim), or standing / waiting in the movement
    const posOf = (sen, id) => { const c = chars.get(id); const ps = [c.full, c.name, ...c.name.split(/\s+/)].filter((w) => w.length > 1).map((w) => sen.toLowerCase().indexOf(w.toLowerCase())).filter((i) => i >= 0); return ps.length ? Math.min(...ps) : -1; };
    const after = (sen, id) => { const c = chars.get(id); const ws = [c.full, c.name, ...c.name.split(/\s+/)].filter((w) => w.length > 1); for (const w of ws) { const m = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "(?:'s)?\\s+([^,.;]{0,40})", 'i').exec(sen); if (m) return m[1]; } return ''; };
    for (const sen of bgSents) for (const id of find(sen)) if (id !== victimId && speaks.has(id) && !/\bbody\b/i.test(sen) && /^(stands?|sits?|waits?|is (at|near|in|by|behind|beside|standing|sitting|waiting)|remains?|leans?)/i.test(after(sen, id)) && !present.includes(id)) present.push(id);
    const standing = [...new Set([...bgSents, ...mv].flatMap((sen) => find(sen).filter((id) => /^(?:[^\s]+\s+){0,3}?(stands?|remains?|waits?|stays?|is standing|is waiting|keeps? standing)\b/i.test(after(sen, id)))))]; /* written as standing: no sitting at a desk; v1.54.37 also with a place before the verb ('Pooja darwaze ke paas khadi hai') */
    const gensOf = (v) => [...new Set(String(v || '').split(/,|\baur\b|\band\b|;/i).map((p) => (SFX_GEN.find(([re]) => re.test(p)) || [])[1]).filter(Boolean))];
    const ambBeat = /factory|\bmill\b|machine|production|industrial|workshop|plant\b/i.test(s.background.split(/[.]/)[0]) && !/control room|office|investigation room/i.test(s.background.split(/[.]/)[0]) ? { type: 'sfx', sound: 'hum', gain: 0.22, auto: 'amb' } : null; if (ambBeat) beats.push(ambBeat); /* machine hum under the scene (length set below) */
    if (/alarm|siren|warning lights?|flashing (red|light)|beep/i.test(s.background)) beats.push({ type: 'sfx', sound: 'alarm', dur: 4, gain: 0.3 });
    for (const g of gensOf(s.sound)) beats.push({ type: 'sfx', sound: g, ...(g === 'hum' ? { gain: 0.25, dur: 8 } : g === 'alarm' ? { dur: 4, gain: 0.35 } : {}) });
    if (si === 0 && meta.location) beats.push({ type: 'text', style: 'location', text: meta.location, seconds: 3 });
    if (s.title) beats.push({ type: 'text', style: 'chapter', text: s.title.replace(/\b([A-Z])([A-Z']+)\b/g, (m, a, b) => a + b.toLowerCase()), sub: `Scene ${s.n}`, seconds: 2.6 });
    for (const sen of mv) { const ids = find(sen).filter((id) => id !== victimId && speaks.has(id)); if (!ids.length) continue; const who = ids[0];
      if (present.includes(who)) { const r = reactOf(sen); if (r.preset && r.preset !== 'watch') beats.push({ type: 'pose', char: who, preset: r.preset, ...(r.emotion ? { emotion: r.emotion } : {}), seconds: 2.5 }); continue; }
      if (/enters?|walks?|follows?|approach|comes?|arrives?|is brought|runs?|steps? (in|into)|rush/i.test(sen) && !/stands?\b/i.test(sen.split(/\bwalks?|enters?|follows?/i)[0] || '')) { beats.push({ type: 'action', char: who, action: 'enter' }); present.push(who); const to = /\b(toward|towards|approach\w*|up to|over to)\b/i.exec(sen); const tgt = to && ids.slice(1).find((id) => present.includes(id) && posOf(sen, id) > to.index); const lead = /\b(is|was|gets?) (brought|escorted|dragged|led|taken)\b/i.test(sen) && [...chars.values()].find((c) => c.role === 'detective' && c.id !== who && present.includes(c.id)); const go = tgt || (lead && lead.id); if (go) beats.push({ type: 'action', char: who, action: 'walk_to', target: go }); }
      else if (!present.includes(who)) present.push(who);
      for (const other of ids.slice(1)) if (/follows?|with|brought/i.test(sen) && !present.includes(other) && !/\b(him|her)\b/i.test(sen)) { beats.push({ type: 'action', char: other, action: 'enter' }); present.push(other); } }
    let lastFade = false; const unread = []; const nm = (id) => chars.get(id)?.name || id;
    for (const d of s.dlgs) { if (!d.text) continue; const dur = est(d.text); if (d.who !== 'narrator' && !present.includes(d.who) && !gone.has(d.who)) present.push(d.who);
      let lineEmo = null; const exits = [];
      for (const r of d.react) { if (!r.who || r.who === 'narrator' || r.who === victimId) continue; if (/no longer (visible|in)|has left|is gone/i.test(r.text)) { if (!gone.has(r.who)) { exits.push(r.who); } continue; }
        if (gone.has(r.who)) continue; if (!present.includes(r.who)) present.push(r.who);
        const x = reactOf(r.text); if (r.who === d.who) lineEmo = x.emotion; if (x.preset === 'watch' && !x.known && !x.gesture && !x.emotion && !/exit|leaves|walks? out|away|no longer|escort|\bout\b|brings?|leads?/i.test(r.text)) unread.push(`Reaction · ${nm(r.who)}: ${r.text}`.slice(0, 140));
        if (x.gesture) beats.push({ type: 'action', char: r.who, action: x.gesture, seconds: Math.min(10, dur) });
        if (x.preset) beats.push({ type: 'pose', char: r.who, preset: x.preset, ...(x.emotion ? { emotion: x.emotion } : {}), seconds: Math.min(10, dur + 0.3) });
        if (/walks? (toward|to) the (exit|door)|leaves|exits?|walks? out/i.test(r.text)) exits.push(r.who);
        for (const id of find(r.text)) if (id !== r.who && /take (him|her) away|escort[^.]{0,30}\bout\b|taken away|led away|dragged out/i.test(r.text)) exits.push(id);
        if (/take (him|her) away|taken away|led away/i.test(r.text)) exits.push(r.who === d.who ? d.who : r.who); }
      const ct = camOfDetailed(d.cam); if (d.cam.movement && !/pull|push|dolly|zoom|hand.?held|shaky|pan|tilt|orbit|360|circl|arc|crane|jib|track|follow|steadicam|static|still|locked|hold|creep|whip|rack|focus|shoulder/i.test(d.cam.movement)) unread.push(`Camera movement: ${d.cam.movement}`.slice(0, 140)); const forIds = find(`${d.cam.for || ''} ${d.cam.movement || ''}`); const camChar = (ct === 'two' ? forIds.find((id) => present.includes(id) && id !== d.who) : null) || forIds.find((id) => present.includes(id)) || null;
      const emo = lineEmo || emoOf(d.text) || 'neutral'; /* v1.54.64 no feeling the script did not write (it used to guess 'scared' from "!" + didn't/never) */
      const sfxNow = [...gensOf(d.cam.sound)]; if (d.react.some((r) => /paper|record|document|report|file|photo|note|letter/i.test(r.text) && /picks? up|takes? out|holds?|reads?|flips?|opens?|scans?|hands?/i.test(r.text))) sfxNow.push('paper');
      if (ct === 'crash_zoom' || /dramatic|reveal|sting|shock|impact/i.test(d.cam.special || '')) sfxNow.push('hit'); for (const g of [...new Set(sfxNow)]) beats.push({ type: 'sfx', sound: g, ...(g === 'paper' ? { gain: 0.5 } : g === 'hit' ? { gain: 0.6 } : {}) });
      if (d.who === 'narrator') beats.push({ type: 'narration', ...textF(d.text) }); else beats.push({ type: 'line', char: d.who, emotion: emo, ...textF(d.text), camera: ct, camLabel: [d.cam.size, d.cam.angle, d.cam.movement].filter(Boolean).join(' · ').slice(0, 120), ...(camChar && camChar !== d.who ? { camChar } : {}), ...(d.cam.look ? { look: d.cam.look } : {}), ...(camSteps(d.cam, find, present, d.who) || {}) });
      if (/under arrest|you'?re arrested|handcuff|giraftar|गिरफ्तार|हथकड़ी/i.test(d.text + ' ' + d.react.map((r) => r.text).join(' '))) beats.push({ type: 'sfx', sound: 'click', gain: 0.8 }, { type: 'sfx', sound: 'hit', gain: 0.55 });
      for (const id of [...new Set(exits)]) if (!gone.has(id) && present.includes(id)) { beats.push({ type: 'action', char: id, action: 'exit' }); gone.add(id); }
      lastFade = /fade.?out|fade to black/i.test(d.cam.special || '') || lastFade; }
    if (lastFade) beats.push({ type: 'black', seconds: 2, text: 'Fade out' });
    const all = `${s.title} ${s.background}`; const time = Object.keys(TIME).find((k) => TIME[k].test(all)) || (/night shift|night/i.test(s.background) ? 'night' : 'day');
    const first = s.background.split(/[.]/)[0]; const place = /interrogation|questioning room|पूछताछ/i.test(first) ? 'interrogation' : /investigation room|evidence (board|room)|crime board|police station|thana/i.test(s.background) ? 'police' : /control room|monitoring room|cctv|security room/i.test(first) ? 'control_room' : /corridor|hallway|passage|gallery/i.test(first) ? 'corridor' : /warehouse|godown|storage room|store room/i.test(first) ? 'warehouse' : /\blab\b|laborator|forensic/i.test(first) ? 'lab' : /parking|car park/i.test(first) ? 'parking' : /records room|\boffice\b/i.test(first) ? 'office' : /factory|\bmill\b|warehouse|industrial|workshop|plant\b|maintenance|production|godown/i.test(first) ? 'factory' : Object.keys(PLACE).find((k) => PLACE[k].test(first)) || (/factory|mill|warehouse|industrial|corridor/i.test(s.background) ? 'factory' : /room|desk|lab/i.test(s.background) ? 'office' : /street|road|market|outside/i.test(s.background) ? 'street' : lastPlace); lastPlace = place;
    const loc = s.background.split(/[.]/)[0].trim();
    let background; if (stage) { const words = `${s.title} ${first}`.toLowerCase().split(/[^a-zऀ-ॿ]+/).filter((w) => w.length > 3 && !DT_STOP.has(w)); const score = (b) => { const hay = `${b.name} ${b.place || ''} ${(b.tags || []).join(' ')} ${b.time || ''}`.toLowerCase(); const hw = hay.split(/[^a-zऀ-ॿ]+/).filter((x) => x.length > 2); return words.reduce((a, w) => a + (!STOPW.has(w) && hw.some((h) => h === w || (h.length > 3 && w.length > 3 && (h.startsWith(w) || w.startsWith(h)))) ? 2 : 0), 0) + (b.place === place ? 8 : PLACE[place] && PLACE[place].test(hay) ? 4 : 0) + (b.time === time ? 1 : 0) - (b.alt ? 3 : 0); };
      const best = [...backgrounds].sort((a, b) => score(b) - score(a))[0]; background = best ? best.id : ''; if (bgMode === 'new' && loc) background = 'new: ' + [loc, s.background.split(/[.]/).slice(1, 3).join(',').trim(), { morning: 'early morning', day: 'daytime', evening: 'evening', night: 'night' }[time]].filter(Boolean).join(', ').slice(0, 200); }
    { const rm = stage && /\broom\s*:\s*([^\n.]+)/i.exec(s.background || ''); if (rm) background = 'room: ' + rm[1].trim().slice(0, 120); } /* v1.54.58 "room: sofa, TV, mandir" → the app builds that chalk room */
    const sec0 = beats.reduce((a, b) => a + (b.type === 'line' || b.type === 'narration' ? est(b.hinglish) + 0.4 : b.type === 'action' && ['enter', 'exit', 'walk_to'].includes(b.action) ? 3 : b.type === 'text' ? 0 : 0), 4); if (ambBeat) { ambBeat.dur = Math.min(240, Math.round(sec0 * 1.6)); delete ambBeat.auto; }
    const sec = beats.reduce((a, b) => a + (b.type === 'line' || b.type === 'narration' ? est(b.hinglish) : b.type === 'action' && ['enter', 'exit'].includes(b.action) ? 3 : b.type === 'black' ? 2 : 0), 2);
    return { ...(stage ? { background } : { location: place }), time_of_day: time, weather: /rain|storm/i.test(s.background) ? 'rain' : 'none', present: present.filter((id) => !beats.some((b) => b.type === 'action' && b.action === 'enter' && b.char === id)).slice(0, 8), ...(standing.length ? { standing } : {}), summary: [s.title, loc].filter(Boolean).join(' — ').slice(0, 160) || `Scene ${s.n}`, seconds: Math.round(sec), beats,
      details: { n: s.n, head: s.title, io: '', time, location: loc, visual: s.raw_background || s.background, property: '', artists: [...new Set([...present])], bgm: [], sfx: [], shots: s.dlgs.map((d) => [d.cam.size, d.cam.angle, d.cam.movement].filter(Boolean).join(' · ')).filter(Boolean), notes: [s.raw_movement || s.movement].filter(Boolean), unread, objects: propsOf(s.background, si).map((p) => p.name), place, weather: 'none' } }; });
  const cl = [...chars.values()].filter((c) => c.id !== 'narrator' && speaks.has(c.id)).map(({ id, name, gender, role }) => ({ id, name, gender, age: 'adult', role })); const total = out.reduce((a, s) => a + s.seconds, 0); const mins = minutes > 0 ? Math.max(Number(minutes), total / 60) : total / 60;
  const title = meta.title || (meta.victim ? `The ${plain(meta.victim)} Case` : scenes[0]?.title) || 'My film';
  const details = out.map((s) => s.details); const j = storyFromObject({ title, logline: [meta.location, meta.victim ? 'Victim: ' + meta.victim : ''].filter(Boolean).join(' · '), moral: '', characters: cl, scenes: out }, Math.round(mins * 2) / 2 || 1);
  j.scenes.forEach((s, i) => { s.details = details[i]; }); j.sceneProps = scenes.flatMap((s, i) => propsOf(s.background, i)); j.musicMood = /murder|crime|detective|victim|police|investigat/i.test(text) ? 'crime' : undefined; if (!j.musicMood) delete j.musicMood;
  return { ...j, fromUser: true, fromScript: true, screenplay: true, detailed: true };
}
