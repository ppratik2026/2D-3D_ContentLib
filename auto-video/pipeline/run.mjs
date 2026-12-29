// The whole pipeline: category → Gemini story → Piper voices → timeline → music/sfx mix → render → MP4.
// Renderers: "chrome" (desktop app: WebGL + WebCodecs + ffmpeg, passed in as opts.renderFn) or "remotion".
// CLI:  node pipeline/run.mjs --category crime --minutes 2 --style toon [--look auto] [--subs auto] [--idea "..."] [--demo]
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { CATEGORIES, STYLES, LOOKS, SUBTITLE_STYLES } from './config.mjs';
import { ROOT, JOBS, OUTPUT, STATE } from './paths.mjs';
import { writeStory, normalizeBeats } from './story.mjs';
import { castVoices, speakAll, voiceKinds, fitVoice } from './tts.mjs';
import { senseScenes, pauseBig, feelLines } from './scenesense.mjs';
import { writeWav } from './wav.mjs';
import { buildTimeline, finalize } from './timeline.mjs';
import { adaptStory, keepCast } from './story.mjs';
import { applySubs, linesFromTimeline, styleFrom } from './subs.mjs';
import { WIDTH, HEIGHT } from './config.mjs';
import { mixAll, mixAuto } from './audio.mjs';
import { estimate, fmt } from './estimate.mjs';
import { actorsFor, assignActors, listCharacters } from './library.mjs';
import { listBackgrounds, pickBackground, seedProps, roomFromStory } from './backgrounds.mjs';
import { weatherWords } from '../remotion/engine/chalkroom.js';
import { getCast, toStoryChar, saveFromStory, beanLooks } from './cast.mjs';
import { seriesContext, addEpisode } from './series.mjs';
import { makeStoryBackground } from './bgmake.mjs';
import { buildPlan } from './review.mjs';
import { applyBrand } from './brand.mjs';
import { musicFor } from './sounds.mjs';
import { parseScript, looksLikeScript } from './scriptparse.mjs';
import { englishReady, ensureEnglish } from './setup.mjs';

export function loadEnv() {
  const f = path.join(ROOT, '.env'); if (!fs.existsSync(f)) return;
  for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) { const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, ''); }
}
const slug = (s) => String(s || '').normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'video';
export const newJobId = (category) => new Date().toISOString().replace(/[:T]/g, '-').replace(/\..*/, '') + '_' + (category || 'video');

const chainKey = (opts) => opts.key || process.env.GEMINI_API_KEY || '';
export async function makeVideo(opts, report = () => {}, { signal } = {}) {
  loadEnv();
  const category = CATEGORIES[opts.category] ? opts.category : 'drama';
  const style = STYLES[opts.style] ? opts.style : 'toon'; const isStage = style === 'cartoon2d' || style === 'flat2d' || style === 'bean2d' || style === 'stick2d' || style === 'stick2d2'; const bgTag = style === 'bean2d' ? 'bean' : (style === 'flat2d' || style === 'stick2d' || style === 'stick2d2') ? 'flat' : null;
  const tagOf = (x) => ((x.tags || []).includes('bean') ? 'bean' : (x.tags || []).includes('flat') ? 'flat' : null); const styleBgs = () => { const all = listBackgrounds().filter((x) => !x.tall); /* v1.56.10 tall 9:16 pictures are only picked by hand */ const mine = all.filter((x) => tagOf(x) === bgTag); return mine.length ? mine : all; };
  const look = opts.look && opts.look !== 'auto' && LOOKS[opts.look] ? opts.look : isStage ? (category === 'horror' ? 'horror' : 'vivid') : CATEGORIES[category].look; // cartoon channels are colourful
  const subs = opts.subs && opts.subs !== 'auto' && SUBTITLE_STYLES[opts.subs] ? opts.subs : CATEGORIES[category].subs;
  const renderer = opts.renderer === 'remotion' || !opts.renderFn ? 'remotion' : 'chrome';
  const minutes = Math.max(0.5, Math.min(120, Number(opts.minutes) || 1)); /* up to a 2-hour movie */
  const id = opts.id || newJobId(category);
  const work = path.join(OUTPUT, '.work', id); const pubDir = path.join(JOBS, id); fs.mkdirSync(work, { recursive: true }); fs.mkdirSync(pubDir, { recursive: true });
  const T = { start: Date.now() }; const step = (name, msg, extra = {}) => report({ id, step: name, msg, elapsed: (Date.now() - T.start) / 1000, ...extra });
  const stage = (name, done, total, label) => report({ id, step: name, stage: { name, done, total, label }, msg: label, elapsed: (Date.now() - T.start) / 1000 });
  const check = () => { if (signal?.aborted) throw new Error('Cancelled'); };
  const est = estimate({ style, minutes, renderer }); step('plan', `Estimated total ${fmt(est.total)}`, { estimate: est });
  const language = ['hindi', 'hinglish', 'english'].includes(opts.language) ? opts.language : 'hinglish'; const vlang = language === 'english' ? 'en' : 'hi';
  const series = opts.seriesId ? seriesContext(opts.seriesId) : null; const bgMode = opts.bgMode === 'new' && isStage ? 'new' : 'existing';
  const plan = { lead: opts.leadId || null, mains: Math.max(0, Math.min(6, Number(opts.mains) || 0)), vertical: opts.shape === '9:16' || undefined };
  const castPlan = Array.isArray(opts.castPlan) && opts.castPlan.length ? opts.castPlan : null; /* characters the user checked after the AI planned them */
  const fixed = castPlan ? castPlan.map((c) => { const saved = c.castId && getCast([c.castId])[0]; const base = saved ? { ...toStoryChar(saved), role: c.role || saved.role } : { id: c.id, name: c.name, gender: c.gender, age: c.age, role: c.role, personality: c.personality, look: c.look, hat: c.hat, top_color: c.top_color, bottom_color: c.bottom_color, hair_color: c.hair_color };
      if (!saved && c.name) base.name = c.name; return Object.fromEntries(Object.entries(base).filter(([, v]) => v != null && v !== '')); }) : [...(series?.characters || []), ...getCast([...(opts.leadId ? [opts.leadId] : []), ...(opts.castIds || [])]).map(toStoryChar)].filter((c, i, a) => a.findIndex((x) => x.id === c.id) === i);
  if (castPlan) { const mains = castPlan.filter((c) => c.main); plan.only = true; plan.mains = mains.length || plan.mains; const lead = mains[0] || castPlan[0]; plan.lead = fixed[castPlan.indexOf(lead)]?.id || null; if (opts.planTitle && !opts.idea) opts.idea = `${opts.planTitle}. ${opts.planLogline || ''}`; }
  if (series) step('plan', `Series "${series.title}" · episode ${series.episode} · ${series.characters.length} saved characters`);
  if (vlang === 'en' && !englishReady()) { stage('story', 0, 1, 'Downloading English voices (one time, ~130 MB)'); await ensureEnglish((p) => stage('story', p.index, p.count, `English voices: ${p.label}${p.total > 1 ? ' ' + Math.round((p.got / p.total) * 100) + '%' : ''}`)); }

  let story, tl, voices;
  const rr = path.join(work, 'render_ready.json');
  if (!opts.resumeEdit && !opts.fresh && fs.existsSync(rr) && fs.existsSync(path.join(work, 'timeline.json')) && fs.existsSync(path.join(pubDir, 'mix.wav')) && fs.existsSync(path.join(work, 'story.json'))) { // restart after a crash / shutdown: continue the render
    story = JSON.parse(fs.readFileSync(path.join(work, 'story.json'), 'utf8')); const clean = JSON.parse(fs.readFileSync(path.join(work, 'timeline.json'), 'utf8')); voices = clean.voicesMap || {};
    stage('story', 1, 1, 'Story'); stage('voice', 1, 1, 'Voices'); stage('sound', 1, 1, 'Sound'); step('render', 'Continuing the render from where it stopped'); return finish(clean, JSON.parse(fs.readFileSync(rr, 'utf8')).subStyle); }
  if (opts.resumeEdit) { // back from the timeline editor: everything up to the voices is done
    story = JSON.parse(fs.readFileSync(path.join(work, 'story.json'), 'utf8')); tl = JSON.parse(fs.readFileSync(path.join(work, 'edit_timeline.json'), 'utf8')); voices = tl.voicesMap || {};
    stage('story', 1, 1, 'Story'); stage('voice', 1, 1, 'Voices ready');
    if (opts.reopenEdit) { await ensureVoices(tl, work, voices, (m) => step('voice', m)); fs.writeFileSync(path.join(work, 'edit_timeline.json'), JSON.stringify(tl)); mixAuto(tl, CATEGORIES[category]?.mood || 'drama', path.join(pubDir, 'mix.wav'));
      step('voice', 'Ready to edit — open the editor', { title: story.title }); return { edit: true, id, story, duration: tl.duration }; } /* v1.54.12 a failed video back in the editor */
  } else {
  // 1. story
  if (opts.storyJson) { story = JSON.parse(JSON.stringify(opts.storyJson)); stage('story', 1, 1, 'Pasted story'); }
  else if (opts.demo) { story = JSON.parse(fs.readFileSync(path.join(ROOT, 'pipeline', opts.demoFile || 'demo-story.json'), 'utf8')); for (const sc of story.scenes) sc.beats = normalizeBeats(sc.beats, story.characters, sc); }
  else {
    let chain = opts.chain;
    if (!chain) { const key = opts.key || process.env.GEMINI_API_KEY; chain = key ? [{ provider: 'gemini', key, model: opts.model || process.env.GEMINI_MODEL || 'gemini-2.5-flash-lite' }] : []; }
    const bgList = isStage ? [...styleBgs(), ...(bgTag === 'bean' ? listBackgrounds().filter((b) => tagOf(b) === 'flat').map((b) => ({ ...b, alt: true })) : [])].map((b) => ({ id: b.id, name: b.name, place: b.place, time: b.time, tags: b.tags, marks: [...new Set((b.seats || []).map((m) => m.type || 'seat'))], ...(b.alt ? { alt: true } : {}), ...(b.home && (!b.series || b.series === opts.seriesId) ? { home: b.home } : {}) })).sort((a, b) => !!b.home - !!a.home) : []; /* v1.54.37 Bean has 7 sets: when none of them fits (an office, a police room) the flat set for that place is used */
    const noAI = opts.myStory && (opts.myStoryMode === 'script' || (opts.myStoryMode !== 'ai' && (!chain.length || looksLikeScript(opts.myStory))));
    if (noAI) { stage('story', 0, 1, 'Reading your script (no AI needed)'); story = keepCast({ ...parseScript(opts.myStory, { minutes, backgrounds: bgList, language, bgMode }), category, minutes }, fixed); step('story', `Your script: ${story.scenes.length} scenes, ${story.characters.filter((c) => c.id !== 'narrator').map((c) => c.name).join(', ')} — read on this PC, no AI used`); stage('story', 1, 1, 'Script read'); }
    else if (opts.myStory) story = await adaptStory({ text: opts.myStory, category, minutes, chain, backgrounds: bgList, language, fixed, plan, actors: actorsFor(isStage ? 'toon' : style).map((a) => ({ id: a.id, gender: a.gender, age: a.age, tags: a.tags })), bgMode, onLog: (m) => step('story', m), onProgress: (d, n, label) => stage('story', d, n, label) });
    const seriesBgs = series ? series.backgrounds.map((id) => listBackgrounds().find((b) => b.id === id)).filter(Boolean) : [];
    if (!opts.myStory) story = await writeStory({ category, minutes, idea: opts.idea || '', chain, chars: opts.chars || 'auto', language, fixed, series, bgMode, plan, backgrounds: bgMode === 'new' ? seriesBgs.map((b) => ({ id: b.id, name: b.name, place: b.place, time: b.time, tags: b.tags })) : isStage ? [...seriesBgs, ...styleBgs().filter((b) => !seriesBgs.includes(b))].map((b) => ({ id: b.id, name: b.name, place: b.place, time: b.time, tags: b.tags, marks: [...new Set((b.seats || []).map((m) => m.type || 'seat'))] })) : [],
      actors: actorsFor(style).map((a) => ({ id: a.id, gender: a.gender, age: a.age, tags: a.tags })), onLog: (m) => step('story', m), onProgress: (d, n, label) => stage('story', d, n, label) });
  }
  check();
  if (!opts.approved && !opts.demo && !opts.manualStory && opts.sense !== false) { try { senseScenes(story, { stage: isStage, bean: style === 'bean2d', backgrounds: isStage ? listBackgrounds().filter((b) => !b.tall) : [], log: (m) => step('story', m) }); } catch (e) { step('story', '⚠ ' + e.message); } try { const f_ = feelLines(story); if (f_) step('story', `Feelings from the words: ${f_} lines`); } catch (e) { step('story', '⚠ ' + e.message); } try { if (opts.finish?.drama !== 0) pauseBig(story, { log: (m) => step('story', m) }); } catch (e) { step('story', '⚠ ' + e.message); } } /* v1.77 dark / outside the door / kitchen; v1.78 big moments */
  story.category = category;
  const actorStyle = isStage ? 'toon' : style;
  const cast = assignActors(story.characters, actorStyle);
  let stageBgs = null;
  if (isStage && bgMode === 'new') { // new backgrounds painted by Gemini for this story (saved in the library, reused next time)
    const gk = (opts.chain || []).find((p) => p.provider === 'gemini')?.key || chainKey(opts); const painters = (opts.chain || [])[0]?.provider === 'gemini' || (!opts.chain?.length && gk) ? ['gemini', 'free'] : ['free']; /* the chosen story AI decides: Gemini paints only when Gemini is chosen */
    step('story', painters[0] === 'gemini' ? 'Backgrounds: Gemini paints them (free painter if Gemini cannot)' : 'Backgrounds: free painter (Pollinations FLUX, no key)');
    const tallOnly = opts.shape === '9:16'; /* v1.56.11 a 9:16-only video: the new pictures are painted tall; the 16:9 copy uses the closest existing one */ const tallBy = {};
    const descs = [...new Set(story.scenes.map((sc) => (/^new\s*:/i.test(sc.background || '') ? sc.background.replace(/^new\s*:\s*/i, '').trim() : '')).filter(Boolean))].slice(0, 60); const made = {};
    for (const [i, d] of descs.entries()) { check(); const sc0 = story.scenes.find((sc) => sc.background.replace(/^new\s*:\s*/i, '').trim() === d); stage('story', i, descs.length, `Painting background ${i + 1}/${descs.length}: ${d.slice(0, 50)}`);
      try { const r = await makeStoryBackground({ painters, tall: tallOnly, desc: d, style, time: sc0?.time_of_day === 'night' ? 'night' : sc0?.time_of_day || 'day', key: gk, chain: opts.chain || [], onLog: (m) => step('story', m) }); made[d] = r.bg.id; step('story', `${r.reused ? 'Reused' : 'New'} background: ${r.bg.name}`); }
      catch (e) { step('story', `⚠ Could not paint "${d.slice(0, 50)}": ${e.message} — using the closest existing background`); if (/not reachable|no painter/.test(e.message)) break; } }
    story.scenes.forEach((sc, i) => { const d = (sc.background || '').replace(/^new\s*:\s*/i, '').trim(); if (made[d] && tallOnly) tallBy[i] = made[d]; else if (made[d]) sc.background = made[d]; }); if (Object.keys(tallBy).length) story.tallBy = tallBy; story.newBackgrounds = (story.newBackgrounds || []).filter((d) => !made[d.trim()]); }
  if (isStage) { const rooms = {}; /* v1.54.58 "room: chhota ghar, sofa, TV, mandir" → a chalk room built from the words (same words → same room, kept for the next episodes) */
    for (const sc of story.scenes) { const m = /^room\s*:\s*(.+)/i.exec(sc.background || ''); if (!m) continue; { const ww = weatherWords(m[1]); if (ww.weather && (!sc.weather || sc.weather === 'none')) sc.weather = ww.weather; if (ww.evening && !/night/.test(sc.time_of_day || '')) sc.time_of_day = 'evening'; if (ww.rest) m[1] = ww.rest; } /* v1.54.60 "room: ghar, baarish, shaam" */ const nt = /night|raat/i.test(sc.time_of_day || '') ? true : null; const k = m[1].trim().toLowerCase() + (nt ? '#n' : '');
      if (!rooms[k]) { try { const r = roomFromStory(m[1], { night: nt, series: opts.seriesId || null }); rooms[k] = r.bg.id; step('story', `${r.reused ? 'Reused' : 'Built'} chalk room: ${r.bg.name}`); } catch (e) { step('story', `⚠ Could not build the room "${m[1].slice(0, 40)}": ${e.message}`); continue; } }
      sc.background = rooms[k]; } }
  if (isStage) { const all = [...new Map([...styleBgs(), ...listBackgrounds().filter((b) => story.scenes.some((sc) => sc.background === b.id))].map((b) => [b.id, b])).values()]; if (!all.length) throw new Error('2D Cartoon Stage needs backgrounds. Add some in the Backgrounds tab.');
    const used = new Map(); stageBgs = {};
    for (const sc of story.scenes) { const want = /^new\s*:/i.test(sc.background || '') ? sc.background.replace(/^new\s*:\s*/i, '') : ''; let b = all.find((x) => x.id === sc.background); if (!b) { b = pickBackground(all, { place: sc.location, time: sc.time_of_day, weather: sc.weather, text: `${want} ${sc.summary}`, used }); const nt = /night|raat/i.test(sc.time_of_day || ''); const tw = b && (nt && !/_night$/.test(b.id) ? b.id + '_night' : !nt && /_night$/.test(b.id) ? b.id.replace(/_night$/, '') : null); const b2 = tw && all.find((x) => x.id === tw); if (b2) b = b2; } /* v1.54.55 a chalk place picked for a night scene: its night picture */
      if (b?.twin) { const nt = /night|raat/i.test(sc.time_of_day || ''), dy = /morning|day|noon|subah|din/i.test(sc.time_of_day || ''); if ((nt && b.time !== 'night') || (dy && b.time === 'night')) { const b2 = all.find((x) => x.id === b.twin) || listBackgrounds().find((x) => x.id === b.twin); if (b2) b = b2; } } /* v1.54.58 a series home room: its day / night copy */
      if (sc.weather === 'snow' && !/snow|hill|mountain|pahad|barf|himal/i.test([b.name, ...(b.tags || [])].join(' '))) (story.newBackgrounds ||= []).push('snowy mountain / hill scene with snow on the ground and roofs (for the snow scenes)');
      sc.background = b.id; used.set(b.id, (used.get(b.id) || 0) + 1); stageBgs[b.id] = b; if (!sc.time_of_day || sc.time_of_day === 'day') sc.time_of_day = b.time || sc.time_of_day; } }
  if (stageBgs) { const all = styleBgs(); for (const sc of story.scenes) for (const bt of sc.beats || []) if (bt.action === 'dream') { const b = all.find((x) => x.id === bt.background) || pickBackground(all, { place: bt.background || sc.location, text: String(bt.background || ''), used: new Map() }); if (b) { bt.background = b.id; stageBgs[b.id] = b; } } } /* the place seen inside a dream cloud */
  if (style === 'bean2d' && !opts.restore) beanLooks(story.characters); /* v1.76 */
  fs.writeFileSync(path.join(work, 'story.json'), JSON.stringify(story, null, 2));
  if (opts.review && !opts.approved) { // Plan board: stop here so the user can check characters, backgrounds and props
    const plan = buildPlan(story, { backgrounds: stageBgs || {}, style }); fs.writeFileSync(path.join(work, 'plan.json'), JSON.stringify(plan, null, 2));
    stage('story', 1, 1, 'Plan ready — waiting for you'); step('story', `Plan ready: "${story.title}" — check the characters, backgrounds and props`, { title: story.title });
    return { review: true, id, story, plan }; }
  // what the app could not show yet → a to-do list next to the video
  const notes = [];
  if (story.unsupported?.length) { notes.push('Actions the story needs that the app cannot animate yet (the narrator tells them instead):', ...story.unsupported.map((a) => '  - ' + a), ''); step('story', `⚠ Not animated yet (narrator tells them): ${story.unsupported.join(', ')}`); }
  if (story.newBackgrounds?.length) { notes.push('Backgrounds to make (a similar one was used this time). Prompts:', ...[...new Set(story.newBackgrounds)].map((d) => `  - ${d}. ${style === 'bean2d' ? 'dark night 2D doodle cartoon background, very dark grey-blue walls, flat simple shapes with thin light grey outlines, warm glowing lamps, side view, empty floor line in the lower part, no people,' : style === 'flat2d' ? 'flat 2D vector explainer-video background, simple flat shapes, pastel colours, thin dark outlines, no gradients,' : 'Indian 2D cartoon animation background, hand-painted digital art, soft cel shading, clean outlines, warm vivid colours,'} wide shot at eye level, flat open ground in the lower third, completely empty scene, no people, no animals, no text, 16:9`), ''); step('story', `⚠ Missing backgrounds (used the closest): ${story.newBackgrounds.join('; ')}`); }
  if (notes.length) fs.writeFileSync(path.join(work, 'TO-DO.txt'), notes.join('\r\n'));
  step('story', `Story ready: "${story.title}" (${story.scenes.length} scenes, ${story.characters.length} characters)`, { title: story.title });

  // 2. voices
  tl = buildTimeline(story, { style, look, subs, stage: !!stageBgs }); tl.buildOpts = { style, look, subs, category, language }; if (story.musicMood && !opts.musicLib) tl.mix = { ...(tl.mix || {}), mood: story.musicMood };
  tl.categoryLabel = CATEGORIES[category].label; if (series) tl.episodeLabel = (language === 'hindi' ? 'एपिसोड ' : 'Episode ') + series.episode; tl.cast = cast; if (stageBgs) { tl.mode = 'stage'; tl.backgrounds = stageBgs; tl.flat = style === 'flat2d' || style === 'bean2d' || style === 'stick2d' || style === 'stick2d2'; tl.bean = style === 'bean2d'; tl.stick = style === 'stick2d' || style === 'stick2d2'; tl.stickV = style === 'stick2d2' ? 2 : 1; }
  const soft = opts.gl === 'swiftshader' || (renderer === 'remotion' && (process.env.REMOTION_GL || (process.platform === 'linux' && !process.env.DISPLAY ? 'swiftshader' : 'angle')) === 'swiftshader');
  tl.perf = { aa: !soft, simpleMat: style === 'toon', noLamps: style !== 'realistic' };
  // fixed voices: a library character can have its own voice (first story character played by it gets it)
  const libById = Object.fromEntries(listCharacters().map((c) => [c.id, c])); const pinned = {}; const pinUsed = new Set();
  for (const ch of story.characters) { const v = libById[cast[ch.id]?.actor]?.voice; if (v && !pinUsed.has(v)) { pinned[ch.id] = v; pinUsed.add(v); } }
  if (story.characters.some((c) => c.id === 'narrator') && !pinned.narrator) pinned.narrator = 'm_psi'; // calm storyteller voice
  for (const ch of story.characters) if (ch.voice && !pinned[ch.id] && !pinUsed.has(ch.voice) && /^en_/.test(ch.voice) === (vlang === 'en')) { pinned[ch.id] = ch.voice; pinUsed.add(ch.voice); } /* saved characters keep their voice */
  if (vlang === 'en' && pinned.narrator === 'm_psi') pinned.narrator = 'en_m_michael';
  voices = castVoices(story.characters, pinned, vlang);
  if (opts.restore?.voicesMap) voices = { ...voices, ...opts.restore.voicesMap }; // editing a finished video again: the same voices
  stage('voice', 0, tl.lines.length, `Voices 0/${tl.lines.length} lines`);
  await speakAll(tl.lines, voices, path.join(work, 'voice'), (m) => step('voice', m), (d, n) => stage('voice', d, n, `Voices ${d}/${n} lines`), voiceKinds(tl));
  finalize(tl); check();
  step('voice', `Voices ready (${tl.lines.length} lines). Video length ${fmt(tl.duration)}`, { duration: tl.duration });
  tl.voicesMap = voices; tl.voiceDir = path.join(work, 'voice');
  if (tl.story?.sceneProps?.length && !opts.restore) { seedProps(); tl.edits = { ...(tl.edits || {}), props: [...(tl.edits?.props || []), ...tl.story.sceneProps.map(({ auto, ...p }) => p)] }; step('voice', `Scene objects from the script: ${[...new Set(tl.story.sceneProps.map((p) => p.name))].join(', ')}`); } /* v1.54.32 */
  if (story?.tallBy && opts.shape === '9:16') { const T = {}; for (const [i, id] of Object.entries(story.tallBy)) { const sc = tl.scenes[+i]; if (sc) T[sc.index ?? +i] = id; } tl.edits = { ...(tl.edits || {}), bgTall: { ...(tl.edits?.bgTall || {}), ...T } }; step('voice', `Tall 9:16 pictures in ${Object.keys(T).length} scene(s)`); }
  if (opts.shape === 'both' || opts.shape === '9:16') tl.edits = { ...(tl.edits || {}), render: { ...(tl.edits?.render || {}), vertical: true, shape: opts.shape } }; /* v1.54.65 the video shape chosen when the story was made: 16:9, 9:16 or both */
  if (!opts.restore) tl.edits = { ...(tl.edits || {}), finish: { room: 1, steps: 1, drama: 1, space: 1, flow: 1, ...(tl.edits?.finish || {}) } }; /* v1.77 new videos: soft room sound + footsteps; v1.78 big moments, the sound of the place, music that follows the story (✨ Finishing in the editor changes it) */
  if (opts.autoCamOff) tl.edits = { ...(tl.edits || {}), autoCam: false }; /* v1.53 Make it yourself: no automatic zooms — only the camera you add */
  tl.mix = { ...(tl.mix || {}), bgOn: opts.bgMusic === 'auto' || opts.bgMusic === 'lib' || !!opts.musicLib }; /* v1.50 no background music unless you chose it */
  if (opts.musicLib) { const m = musicFor(CATEGORIES[category]?.mood); if (m) { tl.mix = { ...(tl.mix || {}), musicWav: m.file, musicName: m.name }; step('voice', `Music from your library: ${m.name}`); } else step('voice', '⚠ No library music for this mood — using generated music'); }
  if (opts.edit) { // timeline editor before the render (every style: 2D and 3D)
    if (opts.restore) { const R = opts.restore; if (R.edits) tl.edits = R.edits; if (R.mix) tl.mix = { ...(tl.mix || {}), ...R.mix }; if (R.cast) tl.cast = { ...(tl.cast || {}), ...R.cast }; step('voice', `Your editor changes from "${R.from || 'the old video'}" are back`); }
    fs.writeFileSync(path.join(work, 'edit_timeline.json'), JSON.stringify(tl)); mixAuto(tl, CATEGORIES[category].mood, path.join(pubDir, 'mix.wav'));
    step('voice', 'Ready to edit — open the editor', { title: story.title }); return { edit: true, id, story, duration: tl.duration }; }
  }

  await ensureVoices(tl, work, voices, (m) => step('voice', m)); /* v1.54.12 */
  // 3. sound
  const mixFile = path.join(pubDir, 'mix.wav');
  stage('sound', 0, 1, 'Music, ambience and effects');
  mixAuto(tl, CATEGORIES[category]?.mood || 'drama', mixFile);
  stage('sound', 1, 1, 'Music, ambience, effects and dialogue mixed');

  // 4. render
  const clean = JSON.parse(JSON.stringify(tl)); for (const l of clean.lines) delete l.file;
  let subStyle = styleFrom(subs, opts.subStyle); subStyle = { ...subStyle, lang: subStyle.lang === 'dual' && language !== 'english' ? 'dual' : language, ...(language === 'hindi' && !/Mukta|Hind/.test(subStyle.font || '') ? { font: 'Mukta' } : {}) }; clean.bubbleLang = language; /* bubbles, subtitles and the voice use the chosen language */
  const subsOn = opts.subsOn === true || opts.subsOn === false ? opts.subsOn : style !== 'bean2d' && subs !== 'none'; if (!subsOn) subStyle = { ...subStyle, off: true }; /* Bean Night: the words are in speech bubbles (subtitles only if turned on) */ clean.subsPreset = subs; clean.subs = 'none'; // subtitles are burned afterwards (editable)
  fs.writeFileSync(path.join(work, 'timeline.json'), JSON.stringify(clean)); fs.writeFileSync(path.join(work, 'render_ready.json'), JSON.stringify({ subStyle })); /* checkpoint: a restart continues with the render */
  return finish(clean, subStyle);
  async function finish(clean, subStyle) {
  if (clean.edits?.subsOn === false) subStyle = { ...subStyle, off: true }; else if (clean.edits?.subsOn === true && subStyle.off) subStyle = { ...subStyle, off: false }; // editor: subtitles on / off
  const mixFile = path.join(pubDir, 'mix.wav');
  const out = path.join(work, 'video_clean.mp4');
  const onProgress = (p, frames, secs) => { step('render', `Rendering ${(p * 100).toFixed(0)}% (${frames}/${clean.durationInFrames} frames)`, { progress: p, eta: p > 0.02 ? secs / p - secs : null, stage: { name: 'render', done: frames, total: clean.durationInFrames, label: `Frames ${frames}/${clean.durationInFrames}` } }); };
  const onSave = () => stage('save', 0, 1, 'Adding audio and saving MP4');
  let r;
  if (renderer === 'remotion') { const { renderVideo } = await import('./render.mjs'); r = await renderVideo({ tl: clean, mix: `jobs/${id}/mix.wav`, out, concurrency: opts.concurrency, onProgress }); }
  else r = await opts.renderFn({ tl: clean, mixFile, out, onProgress, onSave, signal });
  check();
  stage('save', 0, 1, 'Adding subtitles');
  await applySubs({ ffmpegPath: opts.ffmpegPath || (await import('ffmpeg-static')).default, folder: work, lines: linesFromTimeline(clean), style: subStyle, W: WIDTH, H: HEIGHT, duration: clean.duration,
    onProgress: (p) => stage('save', Math.round(p * 100), 100, `Adding subtitles ${Math.round(p * 100)}%`) });
  if (opts.brand) { stage('save', 0, 100, 'Adding your logo / intro / outro'); try { await applyBrand({ ffmpegPath: opts.ffmpegPath || (await import('ffmpeg-static')).default, file: path.join(work, 'final.mp4'), brand: opts.brand, duration: clean.duration, onProgress: (p) => stage('save', Math.round(p * 100), 100, `Branding ${Math.round(p * 100)}%`) }); fs.writeFileSync(path.join(work, 'brand.json'), JSON.stringify(opts.brand)); } catch (e) { step('save', '⚠ Branding skipped: ' + e.message.slice(0, 200)); } }
  let qc = null; if (clean.edits?.finish?.qc !== false) { try { stage('save', 99, 100, 'Checking the finished video'); const { checkMp4, headTimes, qcLine } = await import('./qc.mjs'); let heads = []; const times = headTimes(clean);
    if (opts.headsFn && times.length) { try { heads = await opts.headsFn({ tl: clean, times, out: path.join(work, 'heads.mp4'), signal }); } catch (e) { console.warn('head check:', e.message); } }
    qc = await checkMp4({ ffmpegPath: opts.ffmpegPath || (await import('ffmpeg-static')).default, file: path.join(work, 'final.mp4'), tl: clean, heads, names: Object.fromEntries((story.characters || []).map((c) => [c.id, c.name])) }); fs.writeFileSync(path.join(work, 'check.json'), JSON.stringify(qc, null, 2)); step('save', qcLine(qc)); } catch (e) { step('save', '⚠ The finished video could not be checked: ' + String(e.message || e).slice(0, 160)); } check(); } /* v1.77 */
  stage('save', 1, 1, 'Saved');
  fs.rmSync(pubDir, { recursive: true, force: true }); { /* v1.80.2 the voices stay with the video: Edit again uses the very same ones (very long films: they are made again) */ const vd = path.join(work, 'voice'); let sz = 0; try { for (const f of fs.readdirSync(vd)) sz += fs.statSync(path.join(vd, f)).size; } catch {} if (sz > 60e6) fs.rmSync(vd, { recursive: true, force: true }); } fs.rmSync(path.join(work, 'render_ready.json'), { force: true }); fs.rmSync(path.join(work, 'edit_timeline.json'), { force: true });
  // final folder: Videos/<date>_<category>_<title>/
  const final = path.join(OUTPUT, `${id}_${slug(story.title)}`); fs.renameSync(work, final);
  // v1.54.9 one project file next to the video: My videos → 📂 Open project file (.json) opens it in the editor again (also on another PC with the same folder)
  try { let subtitles = null; try { subtitles = JSON.parse(fs.readFileSync(path.join(final, 'subtitles.json'), 'utf8')); } catch {}
    fs.writeFileSync(path.join(final, 'project.vmedit.json'), JSON.stringify({ app: 'VM Cartoon Studio', kind: 'edit-project', saved: new Date().toISOString(), story, timeline: clean, subtitles })); } catch (e) { console.warn('project file', e.message); }
  try { const bf = path.join(STATE, 'bench.json'); const b = fs.existsSync(bf) ? JSON.parse(fs.readFileSync(bf, 'utf8')) : {}; b[`${style}_${renderer}`] = +(r.seconds / r.frames).toFixed(3); fs.writeFileSync(bf, JSON.stringify(b, null, 2)); } catch {}
  const file = path.join(final, 'final.mp4');
  try { const castMap = saveFromStory(story, { style, voices, seriesId: opts.seriesId || null }); if (opts.seriesId) { addEpisode(opts.seriesId, { story, castMap, folder: final }); step('done', `Saved as episode ${series.episode} of "${series.title}"`); } } catch (e) { step('done', '⚠ Could not save the characters / series: ' + e.message); }
  step('done', `Done in ${fmt((Date.now() - T.start) / 1000)}`, { file, folder: final, duration: clean.duration, title: story.title });
  return { id, file, folder: final, story, duration: clean.duration, qc };
  }
}

function writeSubtitles(tl, file) {
  const ts = (s) => { const ms = Math.round(s * 1000); const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, x = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
  const name = (id) => tl.story.characters.find((c) => c.id === id)?.name || id;
  fs.writeFileSync(file, tl.lines.map((l, i) => `${i + 1}\n${ts(l.start)} --> ${ts(l.end)}\n${name(l.char)}: ${l.hinglish}\n`).join('\n'));
}

// ---------- CLI (uses Remotion) ----------
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = {}; for (let i = 2; i < process.argv.length; i++) { const k = process.argv[i]; if (k.startsWith('--')) { const v = process.argv[i + 1]; if (!v || v.startsWith('--')) a[k.slice(2)] = true; else { a[k.slice(2)] = v; i++; } } }
  a.renderer = 'remotion';
  makeVideo(a, (e) => console.log(`[${fmt(e.elapsed)}] ${e.step}: ${e.msg}`)).catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
}

// editor: put a new dialogue line exactly at the playhead — after whatever starts before it; if the playhead is inside an empty-time hold, the hold is split around the line
function placeAtTime(sc, nl, at, S) {
  const bt = S?.bt; if (at == null || !Array.isArray(bt) || !Number.isFinite(+at)) return false; at = +at; const B = sc.beats;
  if (bt.some(([bi]) => !B[bi])) return false; // the story changed since this timeline was made
  let k = -1; for (let i = 0; i < bt.length; i++) if (bt[i][1] < at - 0.05) k = i;
  const first = bt[0]?.[1] ?? S.btEnd;
  if (k < 0) { nl.pause = +Math.max(0, Math.min(5, at - (first ?? at))).toFixed(2) || undefined; B.splice(bt[0]?.[0] ?? B.length, 0, nl); return true; }
  const [j, tj] = bt[k]; const tNext = bt[k + 1]?.[1] ?? S.btEnd ?? at; const b = B[j];
  if (b.type === 'shot') { const d = b._cut ? Number(b.seconds) || 0 : tNext - tj; /* cut already by a later line of this same batch: only its first part is left here */ const head = at - tj, rest = d - head; // d = how long this empty time really lasts now
    if (rest > 0.05 && head < 1.5) { nl.pause = +Math.min(5, head).toFixed(2) || undefined; b.seconds = +d.toFixed(2); b.manual = true; b.eat = true; B.splice(j, 0, nl); return true; } // the line goes first; the empty time after it shrinks by the line
    if (rest > 0.05) { b.seconds = +head.toFixed(2); b.manual = true; b._cut = true; delete b.eat; B.splice(j + 1, 0, nl, { ...b, seconds: +rest.toFixed(2), manual: true, eat: true }); return true; } }
  nl.pause = +Math.max(0, Math.min(5, at - tNext)).toFixed(2) || undefined; // after the line / action that is playing at the playhead
  B.splice(j + 1, 0, nl); return true;
}
// older projects have no beat times saved: lay the story out once with the line lengths we already know (no new voices)
function beatTimesFor(story, prev, si) { const S = prev.scenes?.[si]; if (S?.bt) return S;
  try { const o = prev.buildOpts || {}; const tl = buildTimeline(JSON.parse(JSON.stringify(story)), { style: o.style, look: o.look, subs: o.subs, stage: prev.mode === 'stage', titleSec: o.titleSec, endSec: o.endSec });
    tl.lines.forEach((l, i) => { const p = prev.lines?.[i]; l.duration = p?.duration ?? (p ? Math.max(0.3, p.end - p.start) : 2); delete l._pending; }); finalize(tl); return tl.scenes[si]; } catch { return null; } }

// timeline editor: changed dialogue → new voices for the changed lines and new timing (positions, background and audio edits stay)
export async function rebuildTimeline(work, prev, onLog = () => {}) {
  const story = JSON.parse(fs.readFileSync(path.join(work, 'story.json'), 'utf8'));
  let k = 0; const ref = []; for (const sc of story.scenes) for (const b of sc.beats || []) if (b.type === 'line') { ref[k] = { sc, b }; const l = prev.lines[k++]; if (l) { for (const f of ['hindi', 'hinglish', 'english', 'emotion', 'tune', 'pause', 'char', 'key']) if (l[f] != null) b[f] = l[f]; if (l.rec) b.rec = l.rec; else delete b.rec; if (l.sub != null) b.sub = l.sub; else delete b.sub; if (l.subHide) b.subHide = true; else delete b.subHide; if (l._del) b._del = true; } }
  const BT = {}; const adds = [...(prev._addLines || [])].sort((a, b) => (b.at ?? -1) - (a.at ?? -1)); // latest first, so beat numbers of earlier ones stay right
  for (const add of adds) if (add.at != null && !(add.scene in BT)) BT[add.scene] = beatTimesFor(story, prev, add.scene);
  for (const add of adds) { const sc = story.scenes[add.scene]; if (!sc || !add.text) continue; const nl = { ...(add.camera ? { camera: String(add.camera) } : {}), type: 'line', char: add.char || 'narrator', emotion: add.emotion || 'neutral', hinglish: add.hinglish || add.text, hindi: add.hindi || add.text, english: add.english || add.text, ...(add.key ? { key: add.key } : {}), ...(add.rec ? { rec: add.rec } : {}), ...(add.tune ? { tune: add.tune } : {}) };
    if (add.at == null || !placeAtTime(sc, nl, add.at, BT[add.scene])) { const r = add.beforeLine != null ? ref[add.beforeLine] : null; const pos = r && r.sc === sc ? sc.beats.indexOf(r.b) : -1; if (pos >= 0) sc.beats.splice(pos, 0, nl); else sc.beats.push(nl); }
    if (nl.char !== 'narrator' && !(sc.present || []).includes(nl.char)) (sc.present ||= []).push(nl.char); if (nl.char === 'narrator' && !story.characters.some((c) => c.id === 'narrator')) story.characters.push({ id: 'narrator', name: 'Narrator', gender: 'male', age: 'adult', role: 'narrator', hidden: true }); }
  const OWN = ['picBg', 'picFurn', 'picKeep', 'picCam', 'picLight', 'weather']; (prev.scenes || []).forEach((s, i) => { if (story.scenes[i]) story.scenes[i]._own = Object.fromEntries(OWN.filter((k) => s[k] !== undefined).map((k) => [k, s[k]])); }); /* v1.80.2 what the editor put on a scene itself (3D: picture, furniture, light; weather) stays with it, also when scenes are moved or copied */
  (prev.scenes || []).forEach((s, i) => { if (story.scenes[i] && s.background && story.scenes[i].background !== undefined) story.scenes[i].background = s.background; }); // keep backgrounds changed in the editor
  for (const sc of story.scenes) for (const b of sc.beats || []) delete b._cut;
  // v1.45 ✂ cut a part out of the film: empty time shrinks, lines / actions fully (or mostly) inside go, whole scenes inside go; what is only partly inside stays
  const cutDel = []; let cutKept = 0;
  for (const op of prev._cutOps || []) { const a = +op.t0, b = +op.t1; if (!(b > a)) continue; const keepAct = new Set(['enter', 'exit', 'run_exit', 'drive_in', 'drive_away']);
    const TT = (prev.scenes || []).map((S, si) => (S.end <= a || S.start >= b ? null : beatTimesFor(story, prev, si))); // beat times before anything changes
    (prev.scenes || []).forEach((S, si) => { const sc = story.scenes[si]; if (!sc || S.end <= a || S.start >= b) return;
      if (a <= S.start + 0.05 && b >= S.end - 0.05) { cutDel.push(si); return; }
      const T = TT[si]; if (!T?.bt) return; const bt = T.bt, B = sc.beats; const rm = new Set();
      bt.forEach(([bi, ts], k) => { const te = bt[k + 1]?.[1] ?? T.btEnd ?? ts; const ov = Math.min(te, b) - Math.max(ts, a); if (ov <= 0.01) return; const x = B[bi]; if (!x) return;
        if (x.type === 'shot') { const left = te - ts - ov; if (left < 0.05) rm.add(bi); else { x.seconds = +left.toFixed(2); x.manual = true; x.raw = true; delete x.eat; } return; }
        if (((ts >= a - 0.05 && te <= b + 0.05) || ov >= 0.6 * (te - ts)) && !(x.type === 'action' && keepAct.has(x.action))) { rm.add(bi); return; }
        if (x.type === 'line' && x.pause) { const po = Math.min(ts + Number(x.pause), b) - Math.max(ts, a); if (po > 0) x.pause = +(Number(x.pause) - po).toFixed(2) || undefined; }
        cutKept++; });
      sc.beats = B.filter((_, i) => !rm.has(i)); }); }
  if (cutDel.length >= story.scenes.length) cutDel.length = 0; for (const si of [...cutDel].sort((x, y) => y - x)) story.scenes.splice(si, 1);
  for (const op of prev._sceneOps || []) { const S = story.scenes; const i = Number(op.scene); if (!S[i]) continue; // editor: scenes on the timeline
    if (op.op === 'delete' && S.length > 1) S.splice(i, 1);
    else if (op.op === 'dup') { const c = JSON.parse(JSON.stringify(S[i])); for (const b of c.beats || []) { delete b.key; delete b._del; } S.splice(i + 1, 0, c); }
    else if (op.op === 'add' || op.op === 'addBefore') { const b0 = S[i]; const n = { ...(b0.background !== undefined ? { background: op.background || b0.background } : { location: op.location || b0.location || 'street' }), time_of_day: b0.time_of_day || 'day', weather: 'none', present: [...(op.people || b0.present || [])], summary: op.title || 'New scene', beats: [{ type: 'shot', camera: 'wide', seconds: Math.max(2, Math.min(600, Number(op.seconds) || 6)), manual: true }] }; S.splice(op.op === 'addBefore' ? i : i + 1, 0, n); }
    else if (op.op === 'move') { const j = i + (op.dir < 0 ? -1 : 1); if (S[j]) [S[i], S[j]] = [S[j], S[i]]; } }
  for (const op of prev._timeOps || []) { const sc = story.scenes[op.scene]; if (!sc) continue; const r = op.beforeLine != null ? ref[op.beforeLine] : null; const pos = r && r.sc === sc ? sc.beats.indexOf(r.b) : sc.beats.length; // editor: add / remove empty time
    if (op.seconds > 0) sc.beats.splice(Math.max(0, pos), 0, { type: 'shot', camera: 'wide', seconds: Math.max(1.5, Number(op.seconds)), manual: true });
    else { let left = -op.seconds; if (r && r.sc === sc && r.b.pause) { const d = Math.min(Number(r.b.pause) || 0, left); r.b.pause = +((Number(r.b.pause) || 0) - d).toFixed(2) || undefined; left -= d; }
      for (let i = (pos < 0 ? sc.beats.length : pos) - 1; i >= 0 && left > 0.05; i--) { const b = sc.beats[i]; if (b.type === 'line' || b._del) break; if (b.type !== 'shot') continue; const s_ = Number(b.seconds) || 3; if (s_ - left < 1.5) { left -= s_; sc.beats.splice(i, 1); } else { b.seconds = +(s_ - left).toFixed(2); b.manual = true; left = 0; } } } }
  for (const sc of story.scenes) sc.beats = (sc.beats || []).filter((b) => !b._del); // editor: lines the user removed
  const newCast = []; for (const ad of prev._addChars || []) { const sc = story.scenes[ad.scene]; const c0 = getCast([ad.castId])[0]; if (!sc || !c0) continue; const sc_ = toStoryChar(c0); let ch = story.characters.find((c) => c.castId && c.castId === sc_.castId); /* the same saved character (not just the same name) */
    if (!ch) { let id = sc_.id, k = 1; while (story.characters.some((c) => c.id === id)) id = `${sc_.id}${++k}`; ch = { ...sc_, id }; story.characters.push(ch); newCast.push(ch); } (sc.present ||= []).includes(ch.id) || sc.present.push(ch.id); }
  const own = story.scenes.map((sc) => { const o = sc._own || {}; delete sc._own; if (o.weather !== undefined) sc.weather = o.weather; return o; });
  fs.writeFileSync(path.join(work, 'story.json'), JSON.stringify(story, null, 2));
  const o = prev.buildOpts || {}; const tl = buildTimeline(story, { style: o.style, look: o.look, subs: o.subs, stage: prev.mode === 'stage', titleSec: o.titleSec, endSec: o.endSec });
  tl.scenes.forEach((s, i) => { for (const [k, v] of Object.entries(own[i] || {})) s[k] = v; });
  for (const f of ['buildOpts', 'categoryLabel', 'episodeLabel', 'cast', 'mode', 'backgrounds', 'flat', 'bean', 'stick', 'stickV', 'perf', 'edits', 'mix', 'voicesMap', 'voiceDir']) if (prev[f] !== undefined) tl[f] = prev[f];
  if (newCast.length) { try { const st_ = prev.mode === 'stage' ? 'toon' : o.style; const add = assignActors(newCast, st_); tl.cast = { ...(tl.cast || {}), ...add }; } catch (e) { onLog('⚠ ' + e.message); } }
  await speakAll(tl.lines, tl.voicesMap || {}, tl.voiceDir || path.join(work, 'voice'), onLog, undefined, voiceKinds(tl)); finalize(tl);
  if (prev._cutOps) { tl._cutDeleted = cutDel; tl._cutKept = cutKept; }
  return tl;
}

// v1.54.12 a voice file that is not there any more (moved save folder, a file deleted while the app was closed…):
// look in this video's voice folder, else make just those lines again, else keep them silent — the video never stops for it
export async function ensureVoices(tl, work, voices, onLog = () => {}) {
  const vdir = path.join(work, 'voice'); const name = (l) => `line_${String(l.id).padStart(4, '0')}.wav`; const miss = [];
  for (const l of tl.lines || []) { if (l.file && fs.existsSync(l.file)) continue; const alt = path.join(vdir, l.file ? path.basename(String(l.file).replace(/\\/g, '/')) : name(l)); if (fs.existsSync(alt)) { l.file = alt; continue; } miss.push(l); }
  if (!miss.length) return 0;
  onLog(`⚠ ${miss.length} voice file(s) were missing — making them again`);
  const copies = miss.map((l) => ({ ...l, file: undefined }));
  try { await speakAll(copies, voices || tl.voicesMap || {}, vdir, onLog, undefined, voiceKinds(tl)); for (const [i, c] of copies.entries()) { const l = miss[i]; l.file = c.file; try { if (l.duration && await fitVoice(c, l.duration)) Object.assign(l, { mouth: c.mouth, vw: c.vw, vr: c.vr }); } catch (e) { console.warn('voice fit', e.message); } } }
  catch (e) { onLog('⚠ ' + String(e.message || e).slice(0, 200) + ` — ${miss.length} line(s) stay silent (make their voice again in the editor)`); fs.mkdirSync(vdir, { recursive: true });
    for (const l of miss) { l.file = path.join(vdir, name(l)); writeWav(l.file, [new Float32Array(Math.round(24000 * Math.max(0.3, (l.end - l.start) || 1)))], 24000); } }
  return miss.length;
}
