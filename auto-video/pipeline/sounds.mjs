// Your music and sound-effects library (Documents\AutoVideo\sounds\): import MP3 / WAV / M4A once (converted to WAV),
// tag them (music: mood; effect: name), then use them in any video — as the whole music, per scene, or dropped on the timeline.
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { STATE } from './paths.mjs';

export const SOUNDS = path.join(STATE, 'sounds'); fs.mkdirSync(SOUNDS, { recursive: true });
const IDX = path.join(SOUNDS, 'index.json');
const read = () => { try { return JSON.parse(fs.readFileSync(IDX, 'utf8')); } catch { return []; } };
const write = (l) => fs.writeFileSync(IDX, JSON.stringify(l, null, 2));
export const listSounds = () => read().filter((s) => fs.existsSync(s.file));
export function updateSound(id, patch) { const l = read(); const s = l.find((x) => x.id === id); if (s) for (const k of ['name', 'kind', 'mood', 'tags']) if (k in patch) s[k] = patch[k]; write(l); return listSounds(); }
export function deleteSound(id) { const l = read(); const s = l.find((x) => x.id === id); if (s) fs.rmSync(s.file, { force: true }); write(l.filter((x) => x.id !== id)); return listSounds(); }

export function importSound(ffmpegPath, src, meta = {}) {
  const base = path.basename(src, path.extname(src)); let id = base.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'sound'; const l = read(); let k = 1; while (l.some((x) => x.id === id)) id = `${id.replace(/_\d+$/, '')}_${++k}`;
  const file = path.join(SOUNDS, id + '.wav');
  return new Promise((ok, fail) => { const p = spawn(ffmpegPath, ['-v', 'error', '-y', '-i', src, '-ac', '1', '-ar', '32000', '-c:a', 'pcm_s16le', file]); let e = ''; p.stderr.on('data', (d) => (e += d)); p.on('error', fail);
    p.on('close', (c) => { if (c !== 0) return fail(new Error('Could not read ' + path.basename(src) + ': ' + e.slice(-200)));
      const dur = (fs.statSync(file).size - 44) / 64000; const kind = meta.kind || (dur > 25 ? 'music' : 'sfx');
      const s = { id, name: meta.name || base, kind, mood: meta.mood || '', tags: meta.tags || '', file, dur: +dur.toFixed(1), added: new Date().toISOString() }; l.push(s); write(l); ok(s); }); });
}
// a library music track for a mood (random among matches)
export function musicFor(mood) { const m = listSounds().filter((s) => s.kind === 'music'); const hit = m.filter((s) => (s.mood || '').toLowerCase() === String(mood || '').toLowerCase()); const pool = hit.length ? hit : []; return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null; }
