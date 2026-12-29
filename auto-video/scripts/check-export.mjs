// v1.57 Editor-vs-export check: the settings you pick in the studio must be the ones the export uses.
// Run: node scripts/check-export.mjs   (no app, no internet; makes a few tiny test files in a temp folder)
import fs from 'fs';
import os from 'os';
import path from 'path';
import { autoShots, shotAt, styleShot } from '../remotion/engine/camfx.js';
import { partRanges, partKey } from '../pipeline/partkey.mjs';
import { verticalFromRaw, makeShort } from '../pipeline/shorts.mjs';
import { spawnSync } from 'child_process';

let bad = 0; const ok = (cond, what) => { console.log((cond ? '  ✔ ' : '  ✘ ') + what); if (!cond) bad++; };
const clone = (x) => JSON.parse(JSON.stringify(x));

// a small 2-scene timeline with every kind of automatic shot
const fps = 30; const tl = { duration: 50, durationInFrames: 1500, style: 'flat2d',
  scenes: [{ index: 0, start: 0, end: 26, cast: ['a', 'b'] }, { index: 1, start: 26, end: 50, cast: ['a', 'b'] }],
  lines: [{ char: 'a', start: 2, end: 5, text: 'Hello' }, { char: 'b', start: 30, end: 33, text: 'Hi' }],
  shots: [{ t0: 0, t1: 4, type: 'wide' }, { t0: 4, t1: 8, type: 'two', char: 'a', listener: 'b' }, { t0: 8, t1: 12, type: 'cu', char: 'a', listener: 'b' },
    { t0: 28, t1: 32, type: 'ots', char: 'b', listener: 'a' }, { t0: 32, t1: 36, type: 'react', char: 'a', listener: 'b' }], edits: {} };

console.log('Camera');
{ const t = clone(tl); t.edits.autoCam = false; ok(autoShots(t).length === 0, 'Auto camera off → no automatic shots'); ok(shotAt(t, 10).type === 'wide', 'Auto camera off → wide view'); }
{ const t = clone(tl); t.edits.autoCam = false; t.edits.cams = [{ t0: 9, t1: 11, type: 'cu', char: 'a' }]; ok(shotAt(t, 10).type === 'cu', 'Auto camera off still keeps your own camera blocks'); }
{ const t = clone(tl); t.edits.hideShots = ['8.00']; ok(!autoShots(t).some((s) => s.t0 === 8), 'A removed shot stays removed'); }
{ const t = clone(tl); t.edits.camStyle = 'calm'; ok(!autoShots(t).some((s) => ['cu', 'ots', 'react'].includes(s.type)), 'Calm style → no close-ups'); }
{ const t = clone(tl); t.edits.camStyle = 'talk'; ok(autoShots(t).filter((s) => s.type !== 'wide').every((s) => s.type === 'cu'), 'Talk style → close-up on who talks'); }
{ const t = clone(tl); t.edits.camStyle = 'drama'; ok(styleShot(t, tl.shots[1]).type === 'ots', 'Drama style → two-person becomes over-the-shoulder'); }

console.log('Re-render only changed parts');
{ const N = tl.durationInFrames; const R = partRanges(tl, N, fps); ok(R.length === 2, `parts follow the scenes (${R.length} parts)`);
  const keys = (t) => R.map(([a, b]) => partKey(t, a, b, fps, { dataDir: os.tmpdir() })); const k0 = keys(tl);
  const diff = (t) => keys(t).map((k, i) => (k === k0[i] ? '.' : 'X')).join('');
  { const t = clone(tl); t.edits.grade = { 1: { preset: 'warm' } }; ok(diff(t) === '.X', 'colour of the last scene changed → only the last part is drawn again'); }
  { const t = clone(tl); t.edits.subsOn = false; t.edits.music = { vol: 0.2 }; ok(diff(t) === '..', 'subtitles / music changed → no part is drawn again (they are added after)'); }
  { const t = clone(tl); t.edits.finish = { room: 1, steps: 1 }; const k1 = keys(t); const u = clone(t); Object.assign(u.edits.finish, { loud: -18, room: 0, lip: 60, level: false, qc: false }); ok(keys(u).join() === k1.join(), 'Finishing: sound settings changed → no part is drawn again'); u.edits.finish.dark = 0.5; ok(keys(u).every((k, i) => k !== k1[i]), 'Finishing: how dark / faces / near changed → drawn again'); }
  { const t = clone(tl); t.edits.light = { 1: 'dark' }; ok(diff(t) === '.X', 'Lights off in the last scene → only that part is drawn again'); }
  { const t = clone(tl); t.edits.camStyle = 'calm'; ok(diff(t) === 'XX', 'camera style changed → every part is drawn again'); }
  { const t = clone(tl); t.lines[1].text = 'Hi there'; ok(diff(t)[0] === '.', 'a line in the last scene changed → the first part is kept'); } }

console.log('Sound level and the check of the finished MP4');
{ const { checkMp4 } = await import('../pipeline/qc.mjs'); const { toLoudness, lufs } = await import('../pipeline/loudness.mjs'); const ff0 = (await import('ffmpeg-static')).default; const d0 = fs.mkdtempSync(path.join(os.tmpdir(), 'vm-qc-'));
  { const SR = 24000, x = new Float32Array(SR * 6); for (let i = 0; i < x.length; i++) x[i] = 0.03 * Math.sin(i / 12) * (Math.sin(i / 9000) > 0 ? 1 : 0.4); const a = lufs(x, SR); toLoudness(x, SR, -14); const b = lufs(x, SR); ok(a < -25 && Math.abs(b + 14) < 0.6 && x.every((v) => Math.abs(v) <= 0.95), `quiet sound ${a.toFixed(1)} → ${b.toFixed(1)} LUFS, nothing clips`); }
  try { const mk = (name, v, a) => spawnSync(ff0, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', v, '-f', 'lavfi', '-i', a, '-t', '12', '-c:v', 'libx264', '-c:a', 'aac', name], { cwd: d0 }); const T = { duration: 12, scenes: [{ index: 0, start: 0, end: 12 }], edits: {} };
    mk('good.mp4', 'testsrc2=s=320x180:d=12', 'sine=f=440:d=12,volume=2.4'); mk('bad.mp4', "color=c=0x909090:s=320x180:d=12,drawbox=c=black:t=fill:enable='between(t,4,8)'", "sine=f=440:d=12,volume=enable='between(t,2,6)':volume=0,volume=0.1");
    const g = await checkMp4({ ffmpegPath: ff0, file: path.join(d0, 'good.mp4'), tl: T, heads: [{ t: 2, char: 'a', x: 0.5, y: 0.4 }] }); ok(g.issues.length === 0, `a good video has no findings (${g.lufs} LUFS${g.issues.length ? ': ' + g.issues.map((i) => i.kind) : ''})`);
    const b = await checkMp4({ ffmpegPath: ff0, file: path.join(d0, 'bad.mp4'), tl: T, heads: [{ t: 2, char: 'a', x: 0.5, y: -0.1 }] }); const k = new Set(b.issues.map((i) => i.kind)); ok(['quiet', 'silence', 'black', 'head'].every((q) => k.has(q)), `a bad video: low sound, silence, black picture and a cut head are found (${[...k].join(', ')})`);
  } finally { fs.rmSync(d0, { recursive: true, force: true }); } }

console.log('Subtitles off stays off in 9:16 and Shorts');
const ff = (await import('ffmpeg-static')).default; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vm-check-'));
try {
  const run = (args) => spawnSync(ff, ['-y', '-loglevel', 'error', ...args], { cwd: dir });
  run(['-f', 'lavfi', '-i', 'color=c=gray:s=320x180:d=2', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '2', '-c:v', 'libx264', '-c:a', 'aac', '-shortest', 'final.mp4']);
  run(['-f', 'lavfi', '-i', 'color=c=gray:s=180x320:d=2', '-c:v', 'libx264', 'raw.mp4']);
  fs.writeFileSync(path.join(dir, 'timeline.json'), JSON.stringify(tl));
  const dlg = () => fs.readFileSync(path.join(dir, 'shorts', 'short.ass'), 'utf8').split('\n').filter((l) => l.startsWith('Dialogue:') && !/title/i.test(l)).length;
  for (const off of [true, false]) {
    fs.writeFileSync(path.join(dir, 'subtitles.json'), JSON.stringify({ duration: 2, style: off ? { off: true } : {}, lines: [{ start: 0.2, end: 1.5, text: 'Hello', char: 'a' }] }));
    await verticalFromRaw({ ffmpegPath: ff, folder: dir, raw: path.join(dir, 'raw.mp4') }); const v = dlg();
    await makeShort({ ffmpegPath: ff, folder: dir, start: 0, dur: 2 }); const s = dlg();
    ok(off ? v === 0 && s === 0 : v > 0 && s > 0, `subtitles ${off ? 'off' : 'on'} → 9:16 has ${v} line(s), Short has ${s} line(s)`);
  }
} finally { fs.rmSync(dir, { recursive: true, force: true }); }

console.log(bad ? `\n${bad} check(s) failed` : '\nAll checks passed — the export follows the studio settings');
process.exit(bad ? 1 : 0);
