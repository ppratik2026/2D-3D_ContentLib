// "My story" WITHOUT any AI: reads a script written like a play / film and turns it into scenes on this PC.
//   Scene 1: Cafe, evening            (or  # Cafe   /  INT. CAFE - NIGHT   /  दृश्य 1: ...)
//   Ravi: Arre Meera, tum aa gayi!    (Name: dialogue)
//   Meera (angry): Late kyun ho?      (emotion in brackets)
//   (Ravi sits)   [Meera enters]      (actions in brackets)
//   Narrator: Agle din...             (a narrator line)
//   Any other sentence                → spoken by the narrator
import { LOCATIONS } from './config.mjs';
import { storyFromObject } from './story.mjs';

const SCENE_RE = /^\s*(?:#{1,3}\s*|(?:scene|sc\.?|दृश्य|drishya|seen)\s*[-#:.]?\s*\d*\s*[:.\-–]?\s*|(?:int|ext|int\/ext)\.\s*)(.*)$/i;
const ACT_RE = /^\s*[([*](.+?)[)\]*]?\s*$/;
const LINE_RE = /^\s*([^\s:：()\[\]][^:：()\[\]]{0,28}?)\s*(?:[([]\s*([^)\]]{1,20})\s*[)\]])?\s*[:：]\s*(.+)$/;
const NARR = /^(narrator|sutradhar|सूत्रधार|voice ?over|vo|कथावाचक)$/i;
const EMO = { angry: /angry|gussa|gusse|naraz|krodh|गुस्स|नाराज/i, sad: /sad|udaas|dukhi|ro\s?te|crying|उदास|दुखी/i, happy: /happy|khush|smil|hass|muskur|खुश|मुस्कु/i, surprised: /surpris|shock|hairan|chauk|हैरान|चौंक/i, scared: /scared|dar|afraid|darr|डर/i, worried: /worr|pareshan|tension|चिंता|परेशान/i, tired: /tired|thak|थक/i };
const ACTS = [['enter', /enter|aat[ai]|aaye|andar aa|आता|आती|अंदर/i], ['run_exit', /run(s)? (out|away)|bhaag|भाग/i], ['exit', /exit|leave|chala ja|chali ja|bahar ja|jaat[ai] hai|जाता|जाती|चला|चली/i], ['sit', /\bsit|baith|बैठ/i], ['stand', /stand|khad[aei]|uth|खड़|उठ/i],
  ['wave', /wave|haath hila|हाथ हिला/i], ['laugh', /laugh|hans|हँस|हंस/i], ['cry', /cry|cries|ro (raha|rahi|padt)|रो/i], ['phone', /phone|call|फ़ोन|फोन/i], ['drink', /drink|sip|chai pi|coffee pi|पीत/i], ['point', /point|ishara|इशारा/i], ['clap', /clap|taali|ताली/i], ['namaste', /namaste|namaskar|नमस्/i], ['think', /think|soch|सोच/i], ['shock', /shock|chauk|चौंक/i], ['angry', /angry|gussa|गुस्स/i], ['nod', /nod|sir hila/i], ['hug', /hug|gale lag/i], ['slap', /slap|thappad|थप्पड़/i], ['push', /push|dhakka|धक्का/i], ['give', /\bgive|deta|deti|देता|देती/i], ['read', /\bread|padh|पढ़/i], ['write', /write|likh|लिख/i], ['sleep', /sleep|so (ja|gay)|सो/i], ['faint', /faint|behosh|बेहोश/i], ['pray', /pray|prarthana|प्रार्थना/i], ['dance', /danc|naach|नाच/i]];
const PLACE = { cafe: /cafe|café|coffee|chai|dhaba|restaurant|hotel|कैफ़े|ढाबा/i, home: /home|house|ghar|room|kamra|living|kitchen|bedroom|घर|कमरा/i, office: /office|daftar|company|desk|ऑफिस|दफ्तर/i, police: /police|thana|station|chowki|jail|lockup|थाना|पुलिस/i, classroom: /class|school|college|vidyalaya|स्कूल|कक्षा/i, park: /park|garden|bagich|बगीचा|पार्क/i, alley: /alley|gali|गली/i, forest: /forest|jungle|jangal|जंगल/i, street: /street|road|sadak|bazaar|market|chowk|सड़क|बाज़ार/i };
const TIME = { night: /night|raat|रात/i, evening: /evening|shaam|शाम/i, morning: /morning|subah|सुबह/i, day: /\bday\b|din|dopahar|दिन|दोपहर/i };
const FEMALE = /^(meera|priya|anita|sunita|pooja|puja|neha|riya|kavya|anjali|sita|gita|geeta|radha|lakshmi|maya|asha|nisha|kiran|sneha|simran|ananya|aisha|fatima|zara|sara|sarah|maa|mummy|mom|amma|dadi|nani|didi|bhabhi|chachi|mausi|aunty|madam|teacher ji|rani|rekha|seema|shalini|tanya|tara|uma|usha|veena|divya|isha|jaya|kajal|komal|mona|nandini|payal|rashmi|ritu|shreya|swati|vidya|kamla|savitri|parvati|durga|gauri)\b/i;
const MALE_A = /^(krishna|shiva|raja|rama|surya|arjuna|bhima|aditya|chanakya|vishnu|brahma|kanha|dada|nana|papa|chacha|mama|kaka|bhaiya|baba)\b/i;
const OLD = /dada|dadi|nana|nani|baba|grandpa|grandma|buzurg|बाबा|दादा|दादी/i, CHILD = /beta|bachcha|chhotu|munna|munni|pappu|kid|child|बच्चा/i;

const idOf = (name) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 16) || 'c' + Math.abs([...name].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 9999);
const isDeva = (s) => /[ऀ-ॿ]/.test(s);
const genderOf = (n) => { const w = n.trim().split(/\s+/); if (FEMALE.test(n) || /^(mrs|miss|ms|smt)\b/i.test(n) || /(ben|devi|bai|kumari|बेन|देवी)$/i.test(w[w.length - 1])) return 'female'; if (MALE_A.test(n) || /^(mr|shri|sri|inspector|constable|havaldar)\b/i.test(n)) return 'male'; return /[aā]$/i.test(w[0]) && !/(ra|ja|na|ha|ma)$/i.test(w[0]) ? 'female' : 'male'; };
const emoOf = (s) => { for (const [k, re] of Object.entries(EMO)) if (re.test(s || '')) return k; return null; };

// does this text look like a script (so it can be read without AI)?
export function looksLikeScript(text) { const L = String(text || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean); if (L.length < 2) return false; const n = L.filter((l) => LINE_RE.test(l) || SCENE_RE.test(l) && /^\s*(#|scene|sc\.|दृश्य|int\.|ext\.)/i.test(l)).length; return n / L.length >= 0.4; }

export function parseScript(text, { minutes = 0, backgrounds = [], language = 'hinglish' } = {}) {
  const lines = String(text || '').replace(/\r/g, '').split('\n'); const stage = backgrounds.length > 0;
  const chars = new Map(); const scenes = []; let cur = null; let title = '';
  const ch = (name) => { name = name.replace(/^[*_"'“]+|[*_"'”]+$/g, '').trim(); if (NARR.test(name)) return 'narrator'; const id = idOf(name); if (!chars.has(id)) chars.set(id, { id, name, gender: genderOf(name), age: OLD.test(name) ? 'old' : CHILD.test(name) ? 'child' : 'adult', role: '' }); return id; };
  const newScene = (head = '') => { cur = { head, beats: [], present: [] }; scenes.push(cur); };
  const said = (id, text, emotion) => { if (!cur) newScene(''); const t = text.replace(/^["“'‘]+|["”'’]+$/g, '').trim(); if (!t) return; const f = isDeva(t) ? { hindi: t, hinglish: t } : language === 'english' ? { english: t, hinglish: t, hindi: t } : { hinglish: t, hindi: t };
    if (id === 'narrator') cur.beats.push({ type: 'narration', ...f }); else { if (!cur.present.includes(id) && !cur.beats.some((b) => b.char === id && b.action === 'enter')) cur.present.push(id); cur.beats.push({ type: 'line', char: id, emotion: emotion || emoOf(t.match(/!{2,}/) ? 'surprised' : '') || 'neutral', ...f }); } };
  for (const raw of lines) { const m = LINE_RE.exec(raw.trim()); if (m && m[1].split(/\s+/).length <= 4 && !SCENE_RE.test(raw) && !/^(title|शीर्षक|naam|https?|note|nb)$/i.test(m[1])) ch(m[1]); } // everyone who speaks, first
  const PAIR = new Set(['hug', 'point', 'slap', 'push', 'give', 'catch', 'handcuff', 'hold_hands', 'escort', 'beat', 'fight']);
  for (const raw of lines) { const l = raw.trim(); if (!l) continue;
    if (!title && /^(title|शीर्षक|naam)\s*[:：]/i.test(l)) { title = l.replace(/^[^:：]+[:：]\s*/, ''); continue; }
    const sm = SCENE_RE.exec(l); if (sm && /^\s*(#|scene|sc\.|दृश्य|drishya|int\.|ext\.|int\/ext\.)/i.test(l)) { newScene(sm[1] || l); continue; }
    const am = ACT_RE.exec(l); if (am && /^[([*]/.test(l)) { if (!cur) newScene(''); const s = am[1]; const who = [...chars.values()].filter((c) => new RegExp('\\b' + c.name.split(/\s+/)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(s));
      const act = ACTS.find(([, re]) => re.test(s)); if (who.length > 1 && act && PAIR.has(act[0])) { const [x, y] = who.sort((a, b) => s.toLowerCase().indexOf(a.name.split(/\s+/)[0].toLowerCase()) - s.toLowerCase().indexOf(b.name.split(/\s+/)[0].toLowerCase())); cur.beats.push({ type: 'action', char: x.id, action: act[0], target: y.id }); for (const c of [x, y]) if (!cur.present.includes(c.id)) cur.present.push(c.id); }
      else if (who.length && act) for (const c of who) { cur.beats.push({ type: 'action', char: c.id, action: act[0] }); if (act[0] === 'enter') cur.present = cur.present.filter((x) => x !== c.id); else if (!cur.present.includes(c.id) && !cur.beats.some((b) => b.char === c.id && b.action === 'enter')) cur.present.push(c.id); }
      else if (s.split(/\s+/).length > 3) said('narrator', s); continue; }
    const m = LINE_RE.exec(l); if (m && m[1].split(/\s+/).length <= 4 && !/^(https?|note|nb)$/i.test(m[1])) { const id = ch(m[1]); said(id, m[3], m[2] ? emoOf(m[2]) || (/whisper|dheere/i.test(m[2]) ? 'neutral' : null) : null); continue; }
    said('narrator', l); }
  if (!scenes.length || !scenes.some((s) => s.beats.some((b) => b.type === 'line' || b.type === 'narration'))) throw new Error('No dialogue found. Write lines like  Ravi: Hello!  (Name, colon, what they say).');
  const cl = [...chars.values()]; if (!cl.length) cl.push({ id: 'narrator', name: 'Narrator', gender: 'male', age: 'adult', role: 'narrator' });
  // places + time of day from the scene heading (and the first lines)
  let bi = 0; const used = {}; let lastPlace = 'street';
  const out = scenes.filter((s) => s.beats.length).map((s, i) => { const txt = s.head + ' ' + s.beats.slice(0, 3).map((b) => b.hinglish || b.english || '').join(' ');
    const time = Object.keys(TIME).find((k) => TIME[k].test(s.head)) || 'day'; let place = Object.keys(PLACE).find((k) => PLACE[k].test(txt)) || lastPlace; lastPlace = place;
    let background; if (stage) { const words = (s.head || txt).toLowerCase().split(/[^a-zऀ-ॿ]+/).filter((w) => w.length > 2);
      const score = (b) => { const hay = `${b.name} ${b.place || ''} ${(b.tags || []).join(' ')} ${b.time || ''}`.toLowerCase(); return words.reduce((a, w) => a + (hay.includes(w) ? 2 : 0), 0) + (PLACE[place] && PLACE[place].test(hay) ? 3 : 0) + (b.time === time ? 1 : 0); };
      const best = [...backgrounds].sort((a, b) => score(b) - score(a))[0]; background = best && score(best) > 0 ? best.id : (used[place] ||= backgrounds[bi++ % backgrounds.length].id); }
    const words = s.beats.reduce((a, b) => a + String(b.hinglish || b.english || '').split(/\s+/).length, 0);
    return { ...(stage ? { background } : { location: place }), time_of_day: time, weather: /rain|baarish|बारिश/i.test(txt) ? 'rain' : 'none', present: s.present.slice(0, 6), summary: s.head || `Scene ${i + 1}`, seconds: Math.max(12, Math.round(words / 2.3 + s.beats.filter((b) => b.type === 'action').length * 2)), beats: s.beats }; });
  const total = out.reduce((a, s) => a + s.seconds, 0); const mins = minutes > 0 ? Math.max(Number(minutes), total / 60) : total / 60;
  const j = storyFromObject({ title: title || (out[0]?.summary && out.length === 1 ? out[0].summary : (cl.filter((c) => c.id !== 'narrator').slice(0, 2).map((c) => c.name).join(' aur ') || 'Meri Kahani')), logline: '', moral: '', characters: cl.filter((c) => c.id !== 'narrator'), scenes: out }, Math.round(mins * 2) / 2 || 1);
  return { ...j, fromUser: true, fromScript: true };
}
// quick summary for the UI ("12 scenes · 5 characters · 80 lines")
export function scriptSummary(text) { try { const j = parseScript(text); return { ok: true, scenes: j.scenes.length, characters: j.characters.filter((c) => c.id !== 'narrator').map((c) => ({ name: c.name, gender: c.gender })), lines: j.scenes.reduce((a, s) => a + s.beats.filter((b) => b.type === 'line').length, 0), seconds: Math.round(j.scenes.reduce((a, s) => a + s.seconds, 0)) }; } catch (e) { return { ok: false, error: e.message }; } }
