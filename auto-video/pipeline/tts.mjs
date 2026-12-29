// Step 2: speak every line. Voice library = Piper Hindi (3) + Kokoro Hindi (4) + pitch/speed variants (~20 voices).
// Every story character gets a different voice that fits gender/age; a character from the library can have a fixed voice.
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { FPS } from './config.mjs';
import { readWav, writeWav, envelope, visemes } from './wav.mjs';
import { BIN, VOICES_DIR } from './paths.mjs';
import { kokoroReady, loadKokoro, phonemesViaPiper, synthKokoro } from './kokoro.mjs';

export function piperBin() {
  if (process.env.PIPER_BIN && fs.existsSync(process.env.PIPER_BIN)) return process.env.PIPER_BIN;
  const p = path.join(BIN, 'piper', process.platform === 'win32' ? 'piper.exe' : 'piper');
  return fs.existsSync(p) ? p : null;
}
export const voicePath = (v) => path.join(VOICES_DIR, v + '.onnx');
export const KOKORO_DIR = path.join(VOICES_DIR, 'kokoro');
const hasPiper = (v) => fs.existsSync(voicePath(v));
const hasKokoro = () => fs.existsSync(path.join(KOKORO_DIR, 'model_quantized.onnx'));

// engine, base voice, pitch factor (1 = natural), speed (1 = natural; >1 faster)
export const VOICE_LIB = [
  { id: 'm_pratham', label: 'Pratham — man (clear)', gender: 'male', age: 'adult', engine: 'piper', base: 'hi_IN-pratham-medium', pitch: 1, speed: 1 },
  { id: 'm_rohan', label: 'Rohan — young man', gender: 'male', age: 'young', engine: 'piper', base: 'hi_IN-rohan-medium', pitch: 1, speed: 1 },
  { id: 'm_omega', label: 'Omega — man (warm)', gender: 'male', age: 'adult', engine: 'kokoro', base: 'hm_omega', pitch: 1, speed: 1 },
  { id: 'm_psi', label: 'Psi — man (calm)', gender: 'male', age: 'adult', engine: 'kokoro', base: 'hm_psi', pitch: 1, speed: 1 },
  { id: 'm_deep', label: 'Deep voice — inspector / boss', gender: 'male', age: 'adult', engine: 'piper', base: 'hi_IN-pratham-medium', pitch: 0.86, speed: 0.95 },
  { id: 'm_deep2', label: 'Heavy voice — villain', gender: 'male', age: 'adult', engine: 'kokoro', base: 'hm_omega', pitch: 0.82, speed: 0.92 },
  { id: 'm_old', label: 'Old man — dada / baba', gender: 'male', age: 'old', engine: 'kokoro', base: 'hm_psi', pitch: 0.9, speed: 0.86 },
  { id: 'm_old2', label: 'Old man 2', gender: 'male', age: 'old', engine: 'piper', base: 'hi_IN-rohan-medium', pitch: 0.88, speed: 0.88 },
  { id: 'm_young', label: 'Young boy / college', gender: 'male', age: 'young', engine: 'kokoro', base: 'hm_psi', pitch: 1.1, speed: 1.05 },
  { id: 'm_kid', label: 'Little boy', gender: 'male', age: 'child', engine: 'piper', base: 'hi_IN-rohan-medium', pitch: 1.38, speed: 1.02 },
  { id: 'm_kid2', label: 'Little boy 2', gender: 'male', age: 'child', engine: 'kokoro', base: 'hm_omega', pitch: 1.42, speed: 1.0 },
  { id: 'f_priya', label: 'Priyamvada — woman (clear)', gender: 'female', age: 'adult', engine: 'piper', base: 'hi_IN-priyamvada-medium', pitch: 1, speed: 1 },
  { id: 'f_alpha', label: 'Alpha — woman (soft)', gender: 'female', age: 'adult', engine: 'kokoro', base: 'hf_alpha', pitch: 1, speed: 1 },
  { id: 'f_beta', label: 'Beta — young woman', gender: 'female', age: 'young', engine: 'kokoro', base: 'hf_beta', pitch: 1, speed: 1 },
  { id: 'f_young', label: 'Young girl / college', gender: 'female', age: 'young', engine: 'piper', base: 'hi_IN-priyamvada-medium', pitch: 1.08, speed: 1.04 },
  { id: 'f_strong', label: 'Strong woman — officer / mother', gender: 'female', age: 'adult', engine: 'kokoro', base: 'hf_alpha', pitch: 0.92, speed: 0.97 },
  { id: 'f_old', label: 'Old woman — dadi / nani', gender: 'female', age: 'old', engine: 'kokoro', base: 'hf_beta', pitch: 0.88, speed: 0.86 },
  { id: 'f_old2', label: 'Old woman 2', gender: 'female', age: 'old', engine: 'piper', base: 'hi_IN-priyamvada-medium', pitch: 0.9, speed: 0.88 },
  { id: 'f_kid', label: 'Little girl', gender: 'female', age: 'child', engine: 'kokoro', base: 'hf_beta', pitch: 1.3, speed: 1.0 },
  { id: 'f_kid2', label: 'Little girl 2', gender: 'female', age: 'child', engine: 'piper', base: 'hi_IN-priyamvada-medium', pitch: 1.28, speed: 1.02 },
];
// English voices (downloaded the first time an English video is made: Settings or the first English job)
export const VOICE_LIB_EN = [
  { id: 'en_m_ryan', label: 'Ryan — man (English)', gender: 'male', age: 'adult', engine: 'piper', base: 'en_US-ryan-medium', pitch: 1, speed: 1 },
  { id: 'en_m_michael', label: 'Michael — man, warm (English)', gender: 'male', age: 'adult', engine: 'kokoro', base: 'am_michael', pitch: 1, speed: 1 },
  { id: 'en_m_fenrir', label: 'Fenrir — young man (English)', gender: 'male', age: 'young', engine: 'kokoro', base: 'am_fenrir', pitch: 1.04, speed: 1.03 },
  { id: 'en_m_deep', label: 'Deep voice — boss / villain (English)', gender: 'male', age: 'adult', engine: 'piper', base: 'en_US-ryan-medium', pitch: 0.86, speed: 0.95 },
  { id: 'en_m_old', label: 'George — old man (English)', gender: 'male', age: 'old', engine: 'kokoro', base: 'bm_george', pitch: 0.92, speed: 0.9 },
  { id: 'en_m_kid', label: 'Little boy (English)', gender: 'male', age: 'child', engine: 'kokoro', base: 'am_fenrir', pitch: 1.38, speed: 1.0 },
  { id: 'en_f_amy', label: 'Amy — woman (English)', gender: 'female', age: 'adult', engine: 'piper', base: 'en_US-amy-medium', pitch: 1, speed: 1 },
  { id: 'en_f_heart', label: 'Heart — young woman (English)', gender: 'female', age: 'young', engine: 'kokoro', base: 'af_heart', pitch: 1, speed: 1 },
  { id: 'en_f_bella', label: 'Bella — woman, bright (English)', gender: 'female', age: 'adult', engine: 'kokoro', base: 'af_bella', pitch: 1, speed: 1 },
  { id: 'en_f_emma', label: 'Emma — woman, calm (English)', gender: 'female', age: 'adult', engine: 'kokoro', base: 'bf_emma', pitch: 1, speed: 0.98 },
  { id: 'en_f_old', label: 'Old woman (English)', gender: 'female', age: 'old', engine: 'kokoro', base: 'bf_emma', pitch: 0.88, speed: 0.87 },
  { id: 'en_f_kid', label: 'Little girl (English)', gender: 'female', age: 'child', engine: 'kokoro', base: 'af_heart', pitch: 1.3, speed: 1.0 },
].map((v) => ({ ...v, lang: 'en' }));
const hasKv = (v) => fs.existsSync(path.join(KOKORO_DIR, v + '.bin'));
export const EN_PHON = 'en_US-ryan-medium'; // eSpeak English phonemes for Kokoro come from this Piper voice
export const availableVoices = (lang = 'hi') => (lang === 'en' ? VOICE_LIB_EN.filter((v) => (v.engine === 'piper' ? hasPiper(v.base) : hasKokoro() && hasKv(v.base) && hasPiper(EN_PHON)))
  : VOICE_LIB.filter((v) => (v.engine === 'piper' ? hasPiper(v.base) : hasKokoro() && hasPiper('hi_IN-pratham-medium'))));
export const allVoices = () => [...availableVoices('hi'), ...availableVoices('en')];

// self-check only (scripts/check-app.mjs, never in the installed app): a speech-like tone, for a PC with no voices, e.g. the release build
const testVoice = () => process.env.AVS_TEST_VOICE === '1';
const toneLine = (text) => { const R = 24000, n = Math.round(R * Math.max(0.8, String(text || '').length * 0.065)); const f = new Float32Array(n + 3600); for (let i = 0; i < n; i++) { const t = i / R; let v = 0; for (let k = 1; k < 8; k++) v += Math.sin(2 * Math.PI * 150 * k * t) / k; f[i] = v * 0.12 * Math.abs(Math.sin(Math.PI * 4 * t)); } return f; };

// characters → voice preset ids (pinned voice wins; otherwise best gender/age match not used yet)
export function castVoices(characters, pinned = {}, lang = 'hi') {
  const pool = testVoice() ? (lang === 'en' ? VOICE_LIB_EN : VOICE_LIB) : availableVoices(lang); if (!pool.length) throw new Error(lang === 'en' ? 'No English voice found. Settings → Download English voices.' : 'No voice found. Open Settings → Re-check models / voices.');
  const used = new Map(); const out = {};
  for (const c of characters) { const v = pool.find((x) => x.id === pinned[c.id]); if (v) { out[c.id] = v.id; used.set(v.id, (used.get(v.id) || 0) + 1); } }
  for (const c of characters) {
    if (out[c.id]) continue;
    const age = c.age === 'young' ? 'young' : c.age === 'baby' || (c.pet && c.pet !== 'none') ? 'child' : c.age; /* v1.54.53 baby and pet beans get a small voice */ let best = null, bs = -1e9;
    for (const v of pool) { let s = (v.gender === c.gender ? 50 : -50) + (v.age === age ? 20 : (v.age === 'child') !== (age === 'child') ? -30 : (v.age === 'old') !== (age === 'old') ? -12 : 0) - (used.get(v.id) || 0) * 25 + (v.pitch === 1 ? 2 : 0); if (s > bs) { bs = s; best = v; } }
    out[c.id] = best.id; used.set(best.id, (used.get(best.id) || 0) + 1);
  }
  return out;
}

// what a Piper exit code means on Windows (the message is empty when Piper crashes before it can write anything)
const PIPER_CODE = { 3221225781: 'a file Piper needs (DLL) is missing — install "Microsoft Visual C++ Redistributable (x64)" from microsoft.com, or Settings → Re-check models / voices', 3221225477: 'Piper crashed (memory access) — Settings → Re-check models / voices; an antivirus may have damaged piper.exe', 3221226505: 'Piper crashed on some text', 3221225785: 'a Piper file (DLL) is the wrong version — Settings → Re-check models / voices', 1: 'Piper could not read the voice model — Settings → Re-check models / voices' };
function runPiper(voice, items, quiet = true) {
  return new Promise((ok, fail) => {
    const bin = piperBin(); if (!bin) return fail(new Error('Piper not installed. Settings → Re-check models / voices.'));
    if (!fs.existsSync(voicePath(voice))) return fail(new Error(`Voice "${voice}" is missing. Settings → Re-check models / voices.`));
    const p = spawn(bin, ['-m', voicePath(voice), '--json-input', '--sentence_silence', '0.15', ...(quiet ? ['-q'] : [])], { cwd: path.dirname(bin) });
    let err = ''; p.stderr.on('data', (d) => (err = (err + d).slice(-2000))); p.on('error', (e) => fail(new Error('Piper could not start: ' + e.message + ' (an antivirus may be blocking piper.exe)')));
    p.on('close', (code) => { if (code === 0) return ok(); const why = PIPER_CODE[code >>> 0] || PIPER_CODE[code]; const e = new Error(`Piper failed (code ${code})${why ? ': ' + why : ''}${err.trim() ? ' — ' + err.trim().split('\n').slice(-3).join(' ').slice(-300) : ''}`); e.code_ = code; fail(e); });
    p.stdin.on('error', () => {}); /* v1.54.12 Piper stopped early: the exit code tells why; a write to its closed input must not crash the app */
    for (const it of items) p.stdin.write(JSON.stringify({ text: it.text, output_file: it.file }) + '\n');
    p.stdin.end();
  });
}
// pitch / speed with ffmpeg (keeps it natural: asetrate+atempo), output 24 kHz mono
let ffmpegPath = null;
async function ff(args) { ffmpegPath ||= (await import('ffmpeg-static')).default; return new Promise((ok, fail) => { const p = spawn(ffmpegPath, ['-v', 'error', '-y', ...args]); let e = ''; p.stderr.on('data', (d) => (e += d)); p.on('error', fail); p.on('close', (c) => (c === 0 ? ok() : fail(new Error('ffmpeg: ' + e)))); }); }
function tempoChain(t) { const out = []; while (t > 2) { out.push('atempo=2'); t /= 2; } while (t < 0.5) { out.push('atempo=0.5'); t /= 0.5; } out.push(`atempo=${t.toFixed(4)}`); return out; }
/* v1.80.2 a voice that had to be made again is fitted to the length its line already has, so the timing of a finished video never moves */
export async function fitVoice(l, want, fps = FPS) { const k = l.duration / want; if (!(want > 0.2) || k < 0.75 || k > 1.35) return false; if (Math.abs(k - 1) > 0.01) await shape(l.file, 1, k); const w = readWav(l.file); const n = Math.round(want * w.rate); const s = new Float32Array(n); s.set(w.samples.subarray(0, Math.min(n, w.samples.length))); writeWav(l.file, [s], w.rate);
  l.duration = want; l.mouth = envelope(s, w.rate, fps); const vs = visemes(s, w.rate, fps); l.vw = vs.vw; l.vr = vs.vr; return true; }
async function shape(file, pitch, speed) {
  if (Math.abs(pitch - 1) < 0.01 && Math.abs(speed - 1) < 0.01) return;
  const w = readWav(file); const sr = w.rate; const tmp = file.replace(/\.wav$/, '.x.wav');
  const chain = [`asetrate=${Math.round(sr * pitch)}`, `aresample=${sr}`, ...tempoChain(speed / pitch)].join(',');
  await ff(['-i', file, '-af', chain, '-ac', '1', tmp]); fs.renameSync(tmp, file);
}

// lines: [{id, char, hindi}] → adds {file, duration, mouth[]}

// v1.54.55 who speaks how: pets (cat / dog) say "meow" / "bhow" instead of words (the subtitle keeps the words), elders get a shaky voice
const PET_RX = { cat: /\b(cat|billi|billu|kitten|kitty|meow)\b/, dog: /\b(dog|kutta|kutiya|puppy|tommy|moti|sheru|doggy)\b/ };
export function voiceKinds(tl) {
  const out = { pets: {}, elders: {} }; const bean = !!tl?.bean;
  for (const ch of tl?.story?.characters || []) { const r = `${ch.role || ''} ${ch.name || ''} ${ch.look || ''}`.toLowerCase(); const isBean = bean || ch.look_style === 'bean';
    const pet = !isBean || ch.puppet ? null : ch.pet && ch.pet !== 'none' ? ch.pet : PET_RX.cat.test(r) ? 'cat' : PET_RX.dog.test(r) ? 'dog' : null; /* pets are drawn as animals only in the bean style */
    if (pet && ch.pet_voice !== 'speak') out.pets[ch.id] = pet;
    if (ch.age === 'old' && ch.shaky !== 'no') out.elders[ch.id] = true; }
  return out;
}
const PSR = 24000;
function petNoise() { let x = 1234567; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) / 4294967296) * 2 - 1; }; }
function petCall(kind, mood, rnd) { // one meow / bark, Float32 at 24 kHz
  const mk = (d) => new Float32Array(Math.floor(d * PSR)); let o, ph = 0;
  if (kind === 'cat') {
    if (mood === 'angry') { o = mk(0.9); for (let i = 0; i < o.length; i++) { const t = i / PSR, e = Math.min(1, t / 0.05) * Math.min(1, (0.9 - t) / 0.3); o[i] = rnd() * 0.35 * e * (0.6 + 0.4 * Math.sin(t * 60)); } return o; } // hiss
    const d = mood === 'sad' ? 1.05 : mood === 'happy' || mood === 'laugh' ? 0.38 : mood === 'surprised' || mood === 'scared' ? 0.32 : 0.62 + rnd() * 0.1;
    const f0 = mood === 'sad' ? 560 : mood === 'happy' || mood === 'laugh' ? 820 : mood === 'surprised' || mood === 'scared' ? 900 : 700 + rnd() * 60; o = mk(d);
    for (let i = 0; i < o.length; i++) { const t = i / PSR, u = t / d; const f = f0 * (mood === 'sad' ? 1.1 - 0.35 * u : 0.85 + 0.35 * Math.sin(Math.PI * Math.min(1, u * 1.2))); ph += 2 * Math.PI * f / PSR;
      const br = 0.35 + 0.65 * Math.sin(Math.PI * u); /* m → e → ow: brighter in the middle */ const env = Math.min(1, t / 0.04) * Math.min(1, (d - t) / 0.12);
      o[i] = (Math.sin(ph) + br * 0.55 * Math.sin(2 * ph) + br * 0.3 * Math.sin(3 * ph) + br * 0.12 * Math.sin(4 * ph)) * env * 0.32; }
    return o; }
  // dog
  if (mood === 'sad' || mood === 'scared') { const d = 0.55; o = mk(d); for (let i = 0; i < o.length; i++) { const t = i / PSR, u = t / d; ph += 2 * Math.PI * (950 - 380 * u + 25 * Math.sin(t * 40)) / PSR; o[i] = Math.sin(ph) * Math.sin(Math.PI * u) * 0.3; } return o; } // whimper
  const growl = mood === 'angry'; const d = growl ? 0.26 : mood === 'happy' || mood === 'laugh' ? 0.15 : 0.2; const f0 = growl ? 260 : mood === 'happy' || mood === 'laugh' ? 520 : 380 + rnd() * 50; o = mk(d + (growl ? 0.45 : 0));
  if (growl) for (let i = 0; i < Math.floor(0.45 * PSR); i++) { const t = i / PSR; ph += 2 * Math.PI * (95 + 8 * Math.sin(t * 31)) / PSR; o[i] = ((ph / Math.PI) % 2 - 1) * 0.22 * Math.min(1, t / 0.05) * (0.7 + 0.3 * Math.abs(rnd())); }
  const s0 = growl ? Math.floor(0.45 * PSR) : 0; let lp = 0;
  for (let i = 0; i < Math.floor(d * PSR); i++) { const t = i / PSR, u = t / d; ph += 2 * Math.PI * f0 * (1.15 - 0.4 * u) / PSR; const saw = (ph / Math.PI) % 2 - 1; const v = saw * 0.8 + rnd() * 0.25; lp += (v - lp) * 0.32; o[s0 + i] = lp * Math.min(1, t / 0.006) * Math.exp(-u * 2.2) * 0.75; }
  return o;
}
function petLine(l, kind) { // "meow… meow!" sized to the words of the line
  const words = String(l.hinglish || l.english || l.hindi || '').split(/\s+/).filter(Boolean).length; const rnd = petNoise(); for (let i = 0; i < (l.id || 0) % 17; i++) rnd();
  const n = Math.max(1, Math.min(kind === 'cat' ? 3 : 4, Math.round(words / (kind === 'cat' ? 3 : 2)))); const parts = []; let len = 0;
  for (let i = 0; i < n; i++) { const c = petCall(kind, l.emotion, rnd); parts.push([len, c]); len += c.length + Math.floor((kind === 'cat' ? 0.22 : 0.13 + (i % 2) * 0.12) * PSR); }
  const o = new Float32Array(len + 3600); for (const [at, c] of parts) o.set(c, at); return o;
}
export async function speakAll(lines, voices, outDir, onLog = () => {}, onProgress = () => {}, kinds = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  const lib = Object.fromEntries([...VOICE_LIB, ...VOICE_LIB_EN].map((v) => [v.id, v]));
  for (const l of lines) { l.file = path.join(outDir, `line_${String(l.id).padStart(4, '0')}.wav`); fs.rmSync(l.file, { force: true }); const vid = voices[l.char]; l.voice = /^el:/.test(vid || '') ? { id: vid, engine: 'eleven', base: vid.slice(3), pitch: 1, speed: 1, lang: 'en' } : lib[vid] || VOICE_LIB[0]; l.say = l.voice.lang === 'en' ? (l.english || l.hinglish || l.hindi) : l.hindi; if (l.rec && fs.existsSync(l.rec)) { l.voice = { id: 'rec', engine: 'rec', pitch: 1, speed: 1 }; fs.copyFileSync(l.rec, l.file); } } /* v1.27: a line with your own recorded voice uses that file */
  for (const l of lines) { const pk = kinds.pets?.[l.char]; if (pk && l.voice.engine !== 'rec') l.voice = { ...l.voice, engine: 'pet', pet: pk, pitch: 1, speed: 1 }; } /* v1.54.55 */
  if (testVoice()) for (const l of lines) if (l.voice.engine !== 'rec' && l.voice.engine !== 'pet') { l.voice = { ...l.voice, engine: 'test' }; writeWav(l.file, [toneLine(l.say)], 24000); }
  // v1.54.8 Kokoro cannot start on this PC → those lines use a Piper voice instead of failing
  if (lines.some((l) => l.voice.engine === 'kokoro')) { try { await kokoroReady(); } catch (e) { onLog('⚠ ' + e.message + ' Using Piper voices for now.');
    for (const l of lines) if (l.voice.engine === 'kokoro') l.voice = { ...l.voice, engine: 'piper', base: l.voice.lang === 'en' ? EN_PHON : 'hi_IN-pratham-medium' }; } }
  let done = 0; const tick = () => onProgress(done, lines.length);
  // Piper groups
  const piperGroups = {}; for (const l of lines) if (l.voice.engine === 'piper') (piperGroups[l.voice.base] ||= []).push(l);
  for (const [base, items] of Object.entries(piperGroups)) {
    const count = () => items.reduce((n, l) => n + (fs.existsSync(l.file) ? 1 : 0), 0); const d0 = done;
    const timer = setInterval(() => { done = d0 + count(); tick(); }, 500);
    const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f\u200b-\u200f\u2028\u2029\ufeff]/g, ' ').replace(/\s+/g, ' ').trim() || '…';
    try { try { await runPiper(base, items.map((l) => ({ text: clean(l.say), file: path.resolve(l.file) }))); }
      catch (e) { // find the line Piper cannot speak, so the message can name it; other lines are kept
        onLog('⚠ ' + e.message + ' — trying the lines one by one'); let bad = null, firstErr = e;
        for (const l of items) { if (fs.existsSync(l.file)) continue; try { await runPiper(base, [{ text: clean(l.say), file: path.resolve(l.file) }], false); } catch (e2) { firstErr = e2; bad ||= l; } }
        if (bad) throw new Error(`${firstErr.message}${bad ? ` — first line that fails: ${bad.char}: "${String(bad.say).slice(0, 80)}"` : ''}`); } } finally { clearInterval(timer); }
    done = d0 + items.length; tick();
  }
  // ElevenLabs lines (paid, optional: Settings → Premium voices)
  const el = lines.filter((l) => l.voice.engine === 'eleven');
  if (el.length) { const key = process.env.AV_ELEVEN_KEY; if (!key) throw new Error('A character uses an ElevenLabs voice but no ElevenLabs key is saved (Settings → Premium voices).');
    onLog(`ElevenLabs voices: ${el.length} lines`);
    for (const l of el) { const text = l.hindi && /[\u0900-\u097F]/.test(l.hindi) && !(l.voice.lang === 'en' && l.english) ? l.hindi : (l.english || l.hinglish || l.hindi); const style = { angry: 0.6, surprised: 0.5, scared: 0.55, happy: 0.45, sad: 0.5 }[l.emotion] ?? 0.25;
      const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(l.voice.base)}?output_format=pcm_24000`, { method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify({ text: l.say && l.voice.lang === 'en' ? l.say : text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.45, similarity_boost: 0.8, style, use_speaker_boost: true } }) });
      if (!r.ok) throw new Error('ElevenLabs: ' + (await r.text()).slice(0, 200)); const pcm = Buffer.from(await r.arrayBuffer()); const f = new Float32Array(pcm.length / 2 + 3600); for (let i = 0; i < pcm.length / 2; i++) f[i] = pcm.readInt16LE(i * 2) / 32768; writeWav(l.file, [f], 24000); done++; tick(); } }
  // Kokoro lines (phonemes from Piper's eSpeak, then Kokoro)
  const kl = lines.filter((l) => l.voice.engine === 'kokoro');
  if (kl.length) {
    onLog(`Kokoro voices: ${kl.length} lines`);
    const k = await loadKokoro(KOKORO_DIR);
    const ipa = []; for (const en of [false, true]) { const part = kl.map((l, i) => [l, i]).filter(([l]) => (l.voice.lang === 'en') === en); if (!part.length) continue;
      const r = await phonemesViaPiper(piperBin(), voicePath(en ? EN_PHON : 'hi_IN-pratham-medium'), part.map(([l]) => l.say)); part.forEach(([, i], k) => (ipa[i] = r[k])); }
    for (const [i, l] of kl.entries()) { const w = await synthKokoro(k, ipa[i] || '', l.voice.base, 1); const pad = new Float32Array(w.length + 3600); pad.set(w, 0); writeWav(l.file, [pad], 24000); done++; if (i % 3 === 0) tick(); }
  }
  for (const l of lines) if (l.voice.engine === 'pet') { writeWav(l.file, [petLine(l, l.voice.pet)], PSR); done++; tick(); }
  // v1.54.10 a line with no sound file (Piper skips text it cannot read, e.g. only "…" or symbols) → a short silence + a note, never a crash later
  for (const l of lines) { let ok = false; try { ok = fs.statSync(l.file).size > 100; } catch {}
    if (!ok) { writeWav(l.file, [new Float32Array(Math.round(24000 * 0.8))], 24000); onLog(`⚠ No voice came out for line ${l.id + 1} (${l.char}): "${String(l.say || '').slice(0, 60)}" — kept silent; change its words in the editor`); } }
  // pitch / speed shaping per voice
  // emotion → a little faster / slower and higher / lower (like a real actor), plus the editor's own per-line tune
  const EMO = { angry: [1.07, 1.03], surprised: [1.05, 1.06], scared: [1.08, 1.05], happy: [1.04, 1.03], laugh: [1.04, 1.04], sad: [0.9, 0.97], tired: [0.9, 0.96], worried: [0.97, 1.0] };
  for (const l of lines) { if (l.voice.engine === 'rec') continue; const [es, ep] = l.voice.engine === 'eleven' ? [1, 1] : EMO[l.emotion] || [1, 1]; const tn = l.tune || {}; if (l.voice.engine === 'pet') continue; await shape(l.file, l.voice.pitch * ep * (Number(tn.pitch) || 1), l.voice.speed * es * (Number(tn.speed) || 1)); if (kinds.elders?.[l.char]) await ff(['-i', l.file, '-af', 'vibrato=f=5.5:d=0.18,tremolo=f=4.5:d=0.22', '-ac', '1', l.file.replace(/\.wav$/, '.s.wav')]).then(() => fs.renameSync(l.file.replace(/\.wav$/, '.s.wav'), l.file)).catch(() => {}); /* v1.54.55 shaky elder voice */ }
  onProgress(lines.length, lines.length);
  for (const l of lines) { const w = readWav(l.file); l.duration = w.duration; l.mouth = envelope(w.samples, w.rate, FPS); const vs = visemes(w.samples, w.rate, FPS); l.vw = vs.vw; l.vr = vs.vr; l.voiceId = l.voice.id; delete l.voice; delete l.say; }
  return lines;
}

// one short sample for the voice preview button
export async function sampleVoice(id, text, outFile) {
  const en = /^en_/.test(id); const l = { id: 0, char: 'x', hindi: text || 'नमस्ते! मैं इस कहानी में आपका किरदार हूँ। सुनिए मेरी आवाज़।', english: text || 'Hello! I am your character in this story. This is my voice.' }; if (en) l.hindi = l.english;
  await speakAll([l], { x: id }, path.dirname(outFile)); fs.renameSync(l.file, outFile); return outFile;
}
