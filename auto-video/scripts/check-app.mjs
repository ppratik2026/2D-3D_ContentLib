// v1.76 Self-check of the real app before a release: node scripts/check-app.mjs [windows|editor|moves|3d|all]
//   windows — opens the app with an empty data folder, opens every page and every window at the normal and the smallest size,
//             and clicks (hit test) that Close / Back / Save / Export … can really be reached
//   editor  — makes a tiny video, opens the studio and uses every option of the ✨ Finishing panel
//   moves   — plays every move of the check card in Stickman, Bean and Flat 2D: no error, no broken number, the head stays in the picture
//   3d      — five 3D rooms (home, kitchen, front door, street, office) with an old man and a child: whoever talks is in the picture
//             editor uses a test tone as the voice; for real voices / 3D people: CHECK_DATA=<the data folder of an app that has them>
// Needs playwright or playwright-core (npm i --no-save playwright-core) and "npm run build" first.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..'); process.chdir(ROOT);
const what = process.argv[2] || 'all'; const req = createRequire(import.meta.url);
let pw; for (const n of ['playwright-core', 'playwright']) { try { pw = req(n); break; } catch {} } if (!pw) { console.error('playwright-core is missing: npm i --no-save playwright-core'); process.exit(2); }
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'vm-selfcheck-')); process.env.AUTOVIDEO_DATA = data;
if (process.env.CHECK_DATA) for (const d of ['voices', 'bin', 'assets', 'characters']) { const from = path.join(process.env.CHECK_DATA, d); if (fs.existsSync(from)) { fs.mkdirSync(path.join(data, 'data'), { recursive: true }); fs.symlinkSync(from, path.join(data, 'data', d)); } } /* the editor part needs voices: CHECK_DATA = the data folder of an app that has them */
let bad = 0, good = 0; const ok = (c, m) => { if (c) good++; else { bad++; console.log('  ✘ ' + m); } return c; };

const app = await pw._electron.launch({ executablePath: req('electron'), args: ['.', '--no-sandbox', '--disable-gpu-sandbox', '--user-data-dir=' + path.join(data, 'profile')], env: { ...process.env, AUTOVIDEO_DATA: data, AVS_NO_LICENSE: '1', ...(process.env.CHECK_DATA ? {} : { AVS_TEST_VOICE: '1' }) }, timeout: 90000 });
const errs = [];
try {
  let page = null; for (let i = 0; i < 90 && !page; i++) { for (const w of app.windows()) if (/ui\/index\.html/.test(w.url())) page = w; if (!page) await new Promise((r) => setTimeout(r, 500)); }
  if (!page) throw new Error('the app window did not open'); page.on('pageerror', (e) => errs.push(String(e.message || e))); await page.waitForLoadState('load'); await page.waitForTimeout(2500);
  await page.evaluate(() => { document.querySelector('#setup').hidden = true; });

  if (what === 'windows' || what === 'all') {
    for (const [w, h] of [[1280, 860], [980, 640]]) {
      await app.evaluate(({ BrowserWindow }, [w, h]) => { for (const b of BrowserWindow.getAllWindows()) if (b.isVisible()) b.setSize(w, h); }, [w, h]); await page.waitForTimeout(500);
      const r = await page.evaluate(async () => { const out = []; const wait = (m) => new Promise((k) => setTimeout(k, m)); const add = (c, m) => out.push([!!c, m]);
        const reach = (b) => { b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const q = b.getBoundingClientRect(); if (q.width < 8 || q.height < 8) return 'no size'; const x = q.left + q.width / 2, y = q.top + q.height / 2; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return `outside the window (${Math.round(x)},${Math.round(y)})`; const e = document.elementFromPoint(x, y); return e && (b.contains(e) || e.contains(b)) ? '' : `covered by ${e?.id || e?.className || e?.tagName}`; };
        const shown = (b) => { const c = getComputedStyle(b); return b.offsetParent !== null && c.visibility !== 'hidden' && !b.closest('[hidden]'); };
        // pages
        const tabs = [...new Set([...document.querySelectorAll('.side [data-tab], nav [data-tab], [data-tab]')].filter((b) => shown(b) && !b.closest('.modal')).map((b) => b.dataset.tab))];
        add(tabs.length >= 8, `pages found: ${tabs.join(', ')}`);
        for (const t of tabs) { const b = [...document.querySelectorAll(`[data-tab="${t}"]`)].find((x) => shown(x) && !x.closest('.modal')); if (!b) continue; const m = reach(b); add(!m, `page button "${t}": ${m}`); b.click(); await wait(250); add(document.body.innerText.length > 60, `page "${t}" is empty`); add(document.documentElement.scrollWidth <= innerWidth + 2, `page "${t}" is wider than the window (${document.documentElement.scrollWidth} > ${innerWidth})`); }
        // windows
        const KEY = /close|cancel|back|save|export|^✕|^×|add & start|done|apply|not now|later/i; const SKIP = new Set(['setup', 'login', 'mvBusy']);
        for (const f of ['AVStickPick', 'AVBeanPick']) if (window[f]) { try { window[f](); } catch (e) { add(false, `${f}: ${e.message}`); } } await wait(200);
        for (const M of document.querySelectorAll('.modal')) if (!SKIP.has(M.id)) M.hidden = true;
        for (const M of [...document.querySelectorAll('.modal')]) { if (SKIP.has(M.id) || !M.innerHTML.trim()) continue; M.hidden = false; await wait(60); const bs = [...M.querySelectorAll('button, .x, [data-close]')].filter((b) => shown(b) && KEY.test((b.textContent + ' ' + (b.title || '') + ' ' + b.id).trim()));
          const outs = bs.filter((b) => /close|cancel|back|✕|×|not now|later/i.test(b.textContent + ' ' + (b.title || '') + ' ' + b.id)); add(outs.length > 0, `window "${M.id}" has no visible Close / Cancel button`);
          for (const b of bs) { const m = reach(b); add(!m, `window "${M.id}", button "${(b.textContent.trim() || b.title || b.id).slice(0, 24)}": ${m}`); } M.hidden = true; }
        const ids = [...document.querySelectorAll('[id]')].map((e) => e.id).filter((x, i, a) => a.indexOf(x) !== i); add(!ids.length, `the same id twice: ${[...new Set(ids)].join(', ')}`);
        return out; });
      console.log(`Windows at ${w}×${h}`); for (const [c, m] of r) ok(c, m); console.log(`  ✔ ${r.filter((x) => x[0]).length} of ${r.length} checks fine`);
    }
  }

  if (what === 'editor' || what === 'all') { /* v1.77 the studio with a real little video: the ✨ Finishing panel — every option can be reached, changes the video and can be taken back */
    const story = { title: 'Self check', characters: [{ id: 'golu', name: 'Golu', gender: 'male', age: 'adult' }, { id: 'meena', name: 'Meena', gender: 'female', age: 'adult' }], scenes: [0, 1].map((i) => ({ background: 'bg_flat_home', time_of_day: 'day', present: ['golu', 'meena'], summary: 'Scene ' + (i + 1), beats: [{ type: 'line', char: 'golu', hinglish: 'Kaise ho?', hindi: 'कैसे हो?', english: 'How are you?', emotion: 'happy' }, { type: 'line', char: 'meena', hinglish: 'Theek hoon.', hindi: 'ठीक हूँ।', english: 'I am fine.', emotion: 'happy' }] })) };
    const r0 = await page.evaluate(async (story) => { const w = (m) => new Promise((k) => setTimeout(k, m)); await api.call('queue:add', { manualStory: story, category: 'drama', minutes: 0.5, count: 1, style: 'flat2d', look: 'none', subs: 'auto', language: 'hinglish', edit: true, review: false, start: true }); for (let i = 0; i < 240; i++) { const j = (await api.call('queue:get')).jobs.at(-1); if (j.status === 'edit') { await window.AVOpenEditor(j.id); await w(800); return ''; } if (j.status === 'error') return 'the editor job failed: ' + j.error; await w(500); } return 'the editor job did not get ready'; }, story);
    if (ok(!r0, r0)) for (const [w, h] of [[1280, 860], [980, 640]]) { await app.evaluate(({ BrowserWindow }, [w, h]) => { for (const b of BrowserWindow.getAllWindows()) if (b.isVisible()) b.setSize(w, h); }, [w, h]); await page.waitForTimeout(500);
      const r = await page.evaluate(async () => { const out = []; const add = (c, m) => out.push([!!c, m]); const w = (m) => new Promise((k) => setTimeout(k, m)); const side = document.querySelector('#edSide'); const q = (s) => side.querySelector(s); const ED = () => window.__EDX.ED;
        const reach = (b) => { if (!b) return 'missing'; b.scrollIntoView({ block: 'center' }); const g = b.getBoundingClientRect(); if (g.width < 8 || g.height < 8) return 'no size'; const x = g.left + g.width / 2, y = g.top + g.height / 2; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return 'outside the window'; const t = document.elementFromPoint(x, y); return t && (t === b || b.contains(t) || t.contains(b)) ? '' : 'covered by ' + (t?.id || t?.className); };
        const tab = q('[data-tab="fin"]'); add(!reach(tab), 'Finishing tab: ' + reach(tab)); tab.click(); await w(200); for (const d of side.querySelectorAll('.fingrp')) d.open = true; await w(200);
        for (const s of ['#fnAuto', '#fnReset', '[data-fnl="-18"]', '[data-fn="room"]', '[data-fn="steps"]', '[data-fnt="bgm"]', '#fnListen', '[data-fli="dark"]', '[data-fn="dark"]', '#fnPlace', '[data-fls="1"]', '[data-fn="faces"]', '[data-fnt="marksIn"]', '[data-fn="lip"]', '#fnLine', '[data-fnt="qc"]', '#fnCheck']) { const m = reach(q(s)); add(!m, `Finishing ${s}: ${m}`); }
        const E = () => ED().tl.edits; const lum = () => { const c = document.querySelector('#edOut'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 400) s += d[i]; return s / (d.length / 400); }; const n0 = JSON.stringify([E().finish, E().light]);
        const l0 = lum(); q('[data-fli="dark"]').click(); await w(300); add(E().light?.[0] === 'dark' && lum() < l0 * 0.6, `Lights off darkens the preview (${l0.toFixed(0)} → ${lum().toFixed(0)})`); document.querySelector('#edUndo')?.click(); await w(300); add(JSON.stringify([E().finish, E().light]) === n0 || !E().light?.[0], 'undo takes the light back'); add(Math.abs(lum() - l0) < 6, `the preview is bright again (${lum().toFixed(0)})`);
        window.__EDX.ED.tab = 'fin'; window.__EDX.drawSide(); q('[data-fnl="-18"]').click(); await w(100); add(E().finish.loud === -18 && ED().audioDirty, 'loudness is kept and the sound is mixed again'); const rr = q('[data-fn="lip"]'); rr.value = 80; rr.oninput(); rr.onchange(); add(E().finish.lip === 80, 'lip timing is kept'); q('#fnReset').click(); await w(100); add(JSON.stringify(E().finish) === '{"room":1,"steps":1}', 'Recommended puts the normal settings back');
        q('#fnAuto').click(); for (let i = 0; i < 60 && !ED().finNote?.startsWith('Done'); i++) await w(300); add(ED().finNote?.startsWith('Done'), 'Do it for me finishes'); add(E().finish.loud === -14 && !ED().audioDirty, 'Do it for me sets the YouTube level and mixes the sound');
        { const D = ED(); const T = D.tl; D.qc = { lufs: -25, issues: [{ kind: 'quiet', t: 0, t1: 0, title: 'Sound is low', text: '' }, { kind: 'silence', t: 5, t1: 7, title: 'Complete silence', text: '' }, { kind: 'dark', t: T.scenes[1].start + 1, t1: T.scenes[1].start + 3, title: 'Too dark', text: '' }, { kind: 'head', t: 5, t1: 6, title: 'Head cut off', text: '' }] }; T.edits.finish = { loud: 0, level: false }; T.edits.light = { 1: 'dark' }; const nc = (T.edits.cams || []).length; window.__EDX.drawSide(); for (const d of side.querySelectorAll('.fingrp')) d.open = true;
          for (let i = 0; i < 4; i++) { const b = q(`[data-fq="${i}"]`); const m = reach(b); add(!m, 'Fix button of the exported-video check: ' + m); b?.click(); await w(60); } const f = T.edits.finish; add(f.loud === -14 && f.room >= 1 && f.dark <= 0.55 && T.edits.light[1] === 'dim' && T.edits.cams.length === nc + 1 && D.qc.issues.every((x) => x.fixed), 'each Fix repairs its problem: ' + JSON.stringify([f, T.edits.light])); D.qc = null; T.edits.cams = (T.edits.cams || []).slice(0, nc); delete T.edits.light; window.__EDX.changed(); }
        return out; });
      console.log(`Finishing panel at ${w}×${h}`); for (const [c, m] of r) ok(c, m); console.log(`  ✔ ${r.filter((x) => x[0]).length} of ${r.length} checks fine`); if (process.env.CHECK_SHOTS) { await page.evaluate(() => { document.querySelector('#edSide').scrollTop = 0; }); await page.screenshot({ path: path.join(process.env.CHECK_SHOTS, `finishing_${w}.png`) }); } }
  }

  if (what === 'moves' || what === 'all') {
    const { MOVE_LIST } = await import('../pipeline/actread.mjs'); const { parseScript } = await import('../pipeline/scriptparse.mjs'); const { buildTimeline, finalize } = await import('../pipeline/timeline.mjs'); const { listBackgrounds } = await import('../pipeline/backgrounds.mjs');
    const all = listBackgrounds();
    for (const [style, tag] of [['stick2d', 'bg_flat_village_lane'], ['bean2d', 'bg_chalk_street'], ['flat2d', 'bg_flat_park']]) {
      const bg = all.find((b) => b.id === tag); if (!ok(bg, `background ${tag} is missing`)) continue; const SKIP = new Set(['drive_in', 'drive_away', 'get_in', 'get_out']); /* vehicles come from a download */
      const L = MOVE_LIST.filter(([k]) => !SKIP.has(k)); const txt = []; L.forEach(([k, , need], i) => { txt.push(`Scene ${i + 1}: gali`, 'Golu: Chintu suno.', 'Chintu: Haan bolo.', ...(k === 'enter' ? ['(Golu → exit)'] : k === 'stand' ? ['(Golu → sit)'] : []), `(Golu → ${k}${need ? ' → Chintu' : ''})`, 'Chintu: Theek hai.'); });
      const story = parseScript(txt.join('\n'), { backgrounds: [bg] }); for (const s of story.scenes) s.background = bg.id;
      const tl = buildTimeline(story, { style, stage: true }); tl.buildOpts = { style, titleSec: 0, endSec: 0 }; for (const l of tl.lines) { l.duration = 0.7; l.mouth = Array(24).fill(0.4); }
      Object.assign(tl, { mode: 'stage', backgrounds: { [bg.id]: bg }, flat: true, bean: style === 'bean2d', stick: style === 'stick2d', stickV: 1, perf: { aa: false }, cast: {} }); finalize(tl); tl.durationInFrames = Math.round(tl.duration * 30); tl.edits = { ...(tl.edits || {}), autoCam: false };
      L.forEach(([k], i) => { const sc = tl.scenes[i]; const has = sc && (sc.events.some((e) => e.char === 'golu' || e.target === 'golu' || (e.with || []).includes('golu') || (e.chasers || []).includes('golu') || !e.char) || (tl.poses || []).some((p) => p.scene === sc.index && p.char === 'golu')); ok(has, `${style}: "${k}" makes nothing happen`); });
      ok(!/null|NaN/.test(JSON.stringify(tl.scenes.flatMap((s) => s.events.map((e) => [e.t0, e.t1])))), `${style}: a move has no time`);
      const res = await page.evaluate(async ({ tl, names }) => { const out = []; const mk = () => Object.assign(document.createElement('canvas'), { width: 640, height: 360 }); try { window.AVEditor.setLow(true); await window.AVEditor.load(mk(), mk(), tl); } catch (e) { return [[-1, 'load: ' + e.message]]; }
        for (const sc of tl.scenes) { const gone = sc.events.filter((e) => /exit|run_exit/.test(e.kind)).map((e) => [e.char, e.t0]); const seen = new Set(); let blank = 0;
          for (let t = sc.start + 0.4; t < sc.end - 0.1; t += 0.3) { try { window.AVEditor.frame(t); const I = window.AVEditor.inspect(t); for (const c of I.chars) { if (![c.x, c.feetY].every(Number.isFinite)) { seen.add(`${c.id} has a broken position`); continue; }
              const h = window.AVEditor.poseHandles(c.id)?.head; const E = sc.events.some((e) => /enter|exit|run_exit|foot_chase|walk_to/.test(e.kind) && e.char === c.id && t > e.t0 - 0.1 && t < e.t1 + 0.1); if (h && !Number.isFinite(h.x + h.y)) seen.add(`${c.id}: broken head`); else if (h && !E && !gone.some(([g, t0]) => g === c.id && t >= t0) && (h.x < 0.02 || h.x > 0.98 || h.y < -0.02 || h.y > 1.0)) seen.add(`${c.id}: the head leaves the picture (x ${h.x.toFixed(2)}, y ${h.y.toFixed(2)})`); } if (!I.chars.length) blank++; } catch (e) { seen.add('error: ' + e.message); break; } }
          for (const m of seen) out.push([sc.index, m]); if (blank * 0.3 > 3.2) out.push([sc.index, `nobody in the picture for ${(blank * 0.3).toFixed(1)} s`]); await new Promise((r) => setTimeout(r, 0)); } return out; }, { tl, names: L.map((x) => x[0]) });
      for (const [i, m] of res) ok(false, `${style} "${L[i]?.[0] || '-'}": ${m}`); good += L.length - new Set(res.map((r) => r[0])).size; console.log(`Moves in ${style}: ${L.length - new Set(res.map((r) => r[0])).size} of ${L.length} fine`);
    }
  }
  if (what === '3d' || what === 'all') { /* v1.77 the same for the 3D rooms: nobody breaks, whoever talks is in the picture, old people get their look, wide views are near enough */
    const { parseScript } = await import('../pipeline/scriptparse.mjs'); const { buildTimeline, finalize } = await import('../pipeline/timeline.mjs'); const { assignActors, listActors } = await import('../pipeline/library.mjs'); const { senseScenes } = await import('../pipeline/scenesense.mjs');
    let cast = null; const MV = ['wave', 'nod', 'laugh', 'point', 'think', 'shock', 'cry', 'angry', 'clap', 'namaste', 'sit', 'stand', 'hug', 'give', 'look_around', 'exit'];
    const txt = [['ghar', 'home'], ['kitchen', 'kitchen'], ['ghar ke bahar', 'doorstep'], ['sadak', 'street'], ['office', 'office']].map(([w], i) => [`Scene ${i + 1}: ${w}`, 'Baba (65, male): Beta idhar aao.', 'Riya (12, female): Haan baba.', ...MV.slice(i * 3, i * 3 + 4).flatMap((m) => [`(Riya → ${m}${/hug|give/.test(m) ? ' → Baba' : ''})`, 'Baba: Bahut achha.'])].join('\n')).join('\n\n');
    const story = parseScript(txt, { backgrounds: [] }); senseScenes(story, {}); const baba = story.characters.find((c) => /baba/i.test(c.name)); if (baba) { baba.age = 'old'; baba.gender = 'male'; }
    const tl = buildTimeline(story, { style: 'toon', look: 'none' }); for (const l of tl.lines) { l.duration = 0.9; l.mouth = Array(30).fill(0.4); } try { cast = assignActors(story.characters, 'toon'); } catch (e) { console.log('3D part skipped (no 3D people here: give CHECK_DATA): ' + e.message); }
    if (cast) { tl.cast = cast; tl.perf = { aa: false, simpleMat: true, noLamps: true }; finalize(tl); tl.edits = { finish: { room: 1, steps: 1 } };
      const res = await page.evaluate(async (tl) => { const out = []; const mk = () => Object.assign(document.createElement('canvas'), { width: 480, height: 270 }); window.AVEditor.setLow(true); await window.AVEditor.load(mk(), mk(), tl); const wide = [];
        for (const sc of tl.scenes) { const seen = new Set(); for (let t = sc.start + 0.6; t < sc.end - 0.2; t += 0.7) { try { window.AVEditor.frame(t); const I = window.AVEditor.inspect(t); const l = tl.lines.find((x) => t > x.start + 0.1 && t < x.end - 0.1 && x.char !== 'narrator'); if (l) { const h = window.AVEditor.poseHandles(l.char)?.head; if (!h) seen.add(`${l.char} talks but is not there`); else if (!Number.isFinite(h.x + h.y)) seen.add(`${l.char} has a broken position`); else if (h.x < 0.02 || h.x > 0.98 || h.y < 0.03 || h.y > 0.97) seen.add(`the head of ${l.char} is outside the picture at ${t.toFixed(1)} s (${I.shot?.type}: ${h.x.toFixed(2)}, ${h.y.toFixed(2)})`); } } catch (e) { seen.add('error: ' + e.message); } }
          for (const m of seen) out.push([sc.location, m]); await new Promise((r) => setTimeout(r, 0)); } return out; }, tl);
      console.log(`3D rooms: ${tl.scenes.map((s) => s.location).join(', ')} — ${Math.round(tl.duration)} s, ${tl.lines.length} lines, cast ${Object.values(cast).join(', ').slice(0, 80)}`); for (const [w, m] of res) ok(false, `3D ${w}: ${m}`); if (!res.length) { good += tl.scenes.length; console.log('  ✔ all rooms fine'); } }
  }
  for (const e of [...new Set(errs)]) ok(false, 'error in the app: ' + e);
} catch (e) { ok(false, 'the check stopped: ' + (e.stack || e)); } finally { const p = app.process(); await Promise.race([app.close().catch(() => {}), new Promise((r) => setTimeout(r, 6000))]); try { p.kill('SIGKILL'); } catch {} try { fs.rmSync(data, { recursive: true, force: true }); } catch {} }
console.log(bad ? `\n${bad} problem(s) found, ${good} checks fine` : `\nAll ${good} checks passed`); process.exit(bad ? 1 : 0);
