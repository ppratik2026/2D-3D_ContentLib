// Auto Video Studio — Electron main process.
// Data lives in Documents\AutoVideo (Videos\, data\ for models/voices/characters, settings.json, queue.json).
import { qcLine } from '../pipeline/qc.mjs';
import { app, BrowserWindow, ipcMain, protocol, net, dialog, shell, safeStorage, powerSaveBlocker } from 'electron';
import path from 'path';
import fs from 'fs';
import { spawn } from 'child_process';
import { Readable } from 'stream';
import { pathToFileURL, fileURLToPath } from 'url';

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// v1.54.11 the save location (Settings → Save location) is kept outside the data folder, so the app finds it at start
const DEF_DATA = path.join(app.getPath('documents'), 'AutoVideo'); const LOC_FILE = path.join(app.getPath('userData'), 'save-location.json');
if (!process.env.AUTOVIDEO_DATA) { let d = null; try { d = JSON.parse(fs.readFileSync(LOC_FILE, 'utf8')).dataDir; } catch {} process.env.AUTOVIDEO_DATA = d && fs.existsSync(d) ? d : DEF_DATA; }
protocol.registerSchemesAsPrivileged([{ scheme: 'av', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
if (process.argv.includes('--cpu')) app.commandLine.appendSwitch('use-angle', 'swiftshader');

const { PUBLIC, OUTPUT, STATE, CHARS, JOBS } = await import('../pipeline/paths.mjs');
const { CATEGORIES, STYLES, LOOKS, SUBTITLE_STYLES, MUSIC_MOODS, saveCategory, deleteCategory } = await import('../pipeline/config.mjs');
const review = await import('../pipeline/review.mjs');
const { estimate, fmt } = await import('../pipeline/estimate.mjs');
const { makeVideo, newJobId, rebuildTimeline } = await import('../pipeline/run.mjs');
const { mixAuto: mixAll } = await import('../pipeline/audio.mjs');
const { setupStatus, runSetup } = await import('../pipeline/setup.mjs');
const lib = await import('../pipeline/library.mjs');
const bgs = await import('../pipeline/backgrounds.mjs');
const tts = await import('../pipeline/tts.mjs');
const fbx = await import('../pipeline/fbxconvert.mjs');
const castLib = await import('../pipeline/cast.mjs');
const brandLib = await import('../pipeline/brand.mjs');
const shortsLib = await import('../pipeline/shorts.mjs');
const yt = await import('../pipeline/youtube.mjs');
const sounds = await import('../pipeline/sounds.mjs');
const seriesLib = await import('../pipeline/series.mjs');
const { findTopics, topicIdea } = await import('../pipeline/topics.mjs');
const { englishReady, ensureEnglish } = await import('../pipeline/setup.mjs');
const ffmpegPath = (await import('ffmpeg-static')).default;
if (process.argv.includes('--fake-mic')) { app.commandLine.appendSwitch('use-fake-device-for-media-stream'); app.commandLine.appendSwitch('use-fake-ui-for-media-stream'); } // tests only
const { autoUpdater } = (await import('electron-updater')).default;

// ---------- auto update (installed version, from GitHub Releases) ----------
let upd = { state: 'idle', current: app.getVersion() };
const sendUpd = (patch) => { upd = { ...upd, ...patch, current: app.getVersion() }; for (const w of BrowserWindow.getAllWindows()) if (w.__ui) w.webContents.send('update', upd); };
autoUpdater.autoDownload = false; autoUpdater.autoInstallOnAppQuit = true;
autoUpdater.on('checking-for-update', () => sendUpd({ state: 'checking' }));
autoUpdater.on('update-available', (i) => sendUpd({ state: 'available', version: i.version }));
autoUpdater.on('update-not-available', () => sendUpd({ state: 'latest', version: app.getVersion() }));
autoUpdater.on('download-progress', (p) => sendUpd({ state: 'downloading', percent: Math.round(p.percent) }));
autoUpdater.on('update-downloaded', (i) => sendUpd({ state: 'ready', version: i.version }));
autoUpdater.on('error', (e) => sendUpd({ state: 'error', msg: /app-update\.yml|ENOENT/.test(String(e)) ? 'Auto-update works in the installed version (AutoVideoStudio-Setup.exe), not in the ZIP version.' : String(e.message || e).slice(0, 200) }));
const ZIP_MSG = 'This is the ZIP version — auto-update only works in the installed version. Install AutoVideoStudio-Setup.exe once (from GitHub → Releases); after that updates come here.';
const isZip = () => app.isPackaged && !fs.existsSync(path.join(process.resourcesPath, 'app-update.yml'));
async function checkUpdates() { if (!app.isPackaged) { sendUpd({ state: 'dev' }); return upd; } if (isZip()) { sendUpd({ state: 'error', msg: ZIP_MSG }); return upd; }
  try { await autoUpdater.checkForUpdates(); } catch (e) { sendUpd({ state: 'error', msg: /app-update\.yml|ENOENT/.test(String(e)) ? ZIP_MSG : String(e.message || e).slice(0, 200) }); } return upd; }

// ---------- settings (Gemini key encrypted with Windows DPAPI / OS keychain when available) ----------
const SETTINGS = path.join(STATE, 'settings.json');
const DEFAULTS = { model: 'gemini-2.5-flash', renderer: 'chrome', concurrency: 2, keyEnc: '', keyPlain: '' };
function readSettings() { for (const f of [SETTINGS, SETTINGS + '.bak']) { try { return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(f, 'utf8')) }; } catch {} } return { ...DEFAULTS }; }
// v1.54.66 write to a side file and swap it in, keeping the last good copy: a PC switched off mid-save no longer wipes the settings (and the licence key)
function writeSettings(s) { const txt = JSON.stringify(s, null, 2); fs.writeFileSync(SETTINGS + '.tmp', txt); try { if (fs.existsSync(SETTINGS)) fs.copyFileSync(SETTINGS, SETTINGS + '.bak'); } catch {} fs.renameSync(SETTINGS + '.tmp', SETTINGS); }
function getKey() { const s = readSettings(); try { if (s.keyEnc && safeStorage.isEncryptionAvailable()) return safeStorage.decryptString(Buffer.from(s.keyEnc, 'base64')); } catch {} return s.keyPlain || dec(s.ai?.providers?.gemini) || process.env.GEMINI_API_KEY || ''; } /* v1.54.28 also the Gemini key saved in Settings → Story AI */
function setKey(k) { const s = readSettings(); k = String(k || '').trim(); if (safeStorage.isEncryptionAvailable()) { s.keyEnc = k ? safeStorage.encryptString(k).toString('base64') : ''; s.keyPlain = ''; } else { s.keyPlain = k; s.keyEnc = ''; } writeSettings(s); }
const publicSettings = () => { const s = readSettings(); const k = getKey() || ['gemini', 'groq', 'openrouter', 'mistral', 'cerebras', 'custom'].map((n) => dec((s.ai?.providers || {})[n])).find(Boolean) || ''; return { shape: s.shape || '16:9', model: s.model, renderer: s.renderer, concurrency: s.concurrency, hasSubStyle: !!s.subStyle, hasKey: !!k, keyHint: k ? k.slice(0, 4) + '…' + k.slice(-4) : '', dataDir: process.env.AUTOVIDEO_DATA }; };

// ---------- Story AI providers (one key per provider, encrypted) ----------
const ai = await import('../pipeline/ai.mjs');
const ORDER = ['gemini', 'groq', 'openrouter', 'mistral', 'cerebras', 'custom'];
const enc = (k) => (k && safeStorage.isEncryptionAvailable() ? { keyEnc: safeStorage.encryptString(k).toString('base64') } : { keyPlain: k || '' });
const dec = (c) => { try { if (c?.keyEnc && safeStorage.isEncryptionAvailable()) return safeStorage.decryptString(Buffer.from(c.keyEnc, 'base64')); } catch {} return c?.keyPlain || ''; };
function aiConf() { const s = readSettings(); const a = s.ai || { primary: 'gemini', fallback: true, providers: {} };
  if (!a.providers.gemini && (s.keyEnc || s.keyPlain)) a.providers.gemini = { keyEnc: s.keyEnc, keyPlain: s.keyPlain, model: s.model }; // migrate old Gemini key
  return a; }
function saveAi(a) { const s = readSettings(); s.ai = a; writeSettings(s); }

// ---------- team licence (Supabase): 1 key = 1 PC, admin can block / log out; shared data packs ----------
const team = await import('./team.mjs'); team.setIdFile(path.join(STATE, 'device-id.json'));
if (app.isPackaged) delete process.env.AVS_TEST_VOICE; // self-check only
const NO_LICENSE = !app.isPackaged && process.env.AVS_NO_LICENSE === '1'; // developer runs only
let LIC = { ok: NO_LICENSE, name: NO_LICENSE ? 'Developer' : '', msg: '', offline: false, pack: 0 };
const sendAll = (ch, v) => { for (const w of BrowserWindow.getAllWindows()) if (w.__ui) w.webContents.send(ch, v); };
const teamSrv = () => { const s = readSettings(); try { return s.team?.code ? team.decodeServer(s.team.code) : null; } catch { return null; } };
const teamView = () => { const s = readSettings(); return { ok: LIC.ok, name: LIC.name, msg: LIC.msg, offline: LIC.offline, serverPack: LIC.pack, localPack: team.localPackVersion(STATE), hasServer: !!teamSrv(), code: s.team?.code || '', device: team.deviceInfo().name, hasKey: !!dec(s.lic), admin: !!dec(s.team?.adm), adminUrl: s.team?.adminUrl || '', dev: NO_LICENSE }; };
function logout(msg) {
  const s = readSettings(); delete s.lic; writeSettings(s); LIC = { ...LIC, ok: false, name: '', msg: msg || '' };
  autoRun = false; if (running) { abort?.abort(); } broadcast(true); sendAll('team', teamView());
}
async function licCheck() {
  if (NO_LICENSE) return true; const s = readSettings(); const key = dec(s.lic); const srv = teamSrv();
  if (!key || !srv) { LIC = { ...LIC, ok: false }; sendAll('team', teamView()); return false; }
  try { const r = await team.checkLicense(srv, key, app.getVersion());
    if (r.logout_at && s.lic.loginAt && new Date(r.logout_at).getTime() > s.lic.loginAt) { logout('The admin logged this PC out. Sign in again with your key.'); return false; }
    const n = readSettings(); n.lic = { ...n.lic, lastOk: Date.now(), name: r.name }; writeSettings(n);
    LIC = { ok: true, name: r.name, msg: '', offline: false, pack: r.pack }; sendAll('team', teamView()); return true; }
  catch (e) { // v1.54.66 only a key that is wrong or blocked signs you out. No internet, a busy / sleeping server or a PC mix-up keeps your key.
    const hard = e.reason === 'invalid' || e.reason === 'blocked'; const soft = !hard && e.reason !== 'other_device';
    if (soft && s.lic.lastOk && Date.now() - s.lic.lastOk < team.GRACE_H * 3600e3) { LIC = { ...LIC, ok: true, name: s.lic.name || '', offline: true, msg: '' }; sendAll('team', teamView()); return true; }
    if (!hard) { LIC = { ...LIC, ok: false, msg: e.offline ? `No internet for more than ${team.GRACE_H} hours. Connect to the internet to continue.` : e.reason === 'other_device' ? e.message : `The licence server did not answer properly (${String(e.message).slice(0, 120)}). Your key is kept — the app tries again by itself.` };
      autoRun = false; sendAll('team', teamView()); return false; }
    logout(e.message); return false; }
}
setInterval(() => { licCheck().catch(() => {}); }, 10 * 60 * 1000);
async function teamSync(e) {
  const s = readSettings(); const srv = teamSrv(); if (!srv) throw new Error('No team server set.');
  sendAll('busy', { title: 'Updating team data (backgrounds, characters)…', i: 0, n: 0, label: 'Connecting…' });
  try { const r = await team.syncPack({ srv, licenseKey: dec(s.lic), PUBLIC, STATE, onProgress: (i, n, label) => { if (e) e.sender.send('team:progress', { i, n, label }); sendAll('busy', { title: 'Updating team data (backgrounds, characters)…', i, n, label }); } });
  sendAll('team', teamView()); return r; } finally { sendAll('busy', { done: true }); }
}
const admKey = () => { const k = dec(readSettings().team?.adm); if (!k) throw new Error('Admin key not set (Settings → Team → Admin).'); return k; };
const ADM_KEYS = path.join(STATE, 'admin-keys.json'); // full keys the admin created on this PC (encrypted), so they can be copied again
const admKeysRead = () => { try { return JSON.parse(fs.readFileSync(ADM_KEYS, 'utf8')); } catch { return {}; } };
const provKey = (name) => dec(aiConf().providers[name]);
function aiView() { const a = aiConf(); return { primary: a.primary, fallback: a.fallback !== false, providers: Object.fromEntries(ORDER.map((n) => { const c = a.providers[n] || {}; const k = dec(c);
  return [n, { ...ai.PROVIDERS[n], hasKey: !!k, keyHint: k ? k.slice(0, 4) + '…' + k.slice(-4) : '', model: c.model || '', baseUrl: c.baseUrl || '' }]; })) }; }
// story AI chain for a job: chosen provider first, then (if fallback on) every other provider that has a key
async function buildChain(choice) {
  const a = aiConf(); const first = choice && choice !== 'auto' ? choice : a.primary || 'gemini';
  const names = [first, ...(a.fallback !== false ? ORDER.filter((n) => n !== first) : [])].filter((n) => provKey(n));
  const chain = [];
  for (const n of names) { const c = a.providers[n] || {}; const p = { provider: n, key: dec(c), baseUrl: c.baseUrl };
    let ids = []; try { ids = await ai.listModels(p); } catch {}
    const ranked = ai.rankModels(n, ids); const stable = ranked.filter((x) => !/preview|exp|tts|image|live|embed|gemma/i.test(x));
    // every Gemini model has its own free daily quota: when one is used up, the next one is tried
    const models = n === 'gemini' ? [c.model && (ids.includes(c.model) || !ids.length) ? c.model : null, ranked[0], ...stable.filter((x) => /flash/.test(x)), ...['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash', 'gemini-2.0-flash-lite'].filter((x) => !ids.length || ids.includes(x))].filter(Boolean)
      : [c.model && (ids.includes(c.model) || !ids.length) ? c.model : null, ranked[0]].filter(Boolean);
    for (const m of [...new Set(models)].slice(0, n === 'gemini' ? 6 : 2)) chain.push({ ...p, model: m }); }
  return chain;
}

// ---------- queue ----------
const QFILE = path.join(STATE, 'queue.json');
let queue = []; try { queue = JSON.parse(fs.readFileSync(QFILE, 'utf8')); for (const j of queue) if (j.status === 'running') j.status = 'queued'; } catch {}
let running = null, autoRun = false, abort = null, lastSave = 0, awake = null;
const SESSION = Date.now();
for (const j of queue) if (j.status === 'queued') j.session = SESSION;
const saveQueue = () => fs.writeFileSync(QFILE, JSON.stringify(queue, null, 2));
function broadcast(force) { const now = Date.now(); if (!force && now - lastSave < 700) return; lastSave = now; saveQueue(); for (const w of BrowserWindow.getAllWindows()) if (w.__ui) w.webContents.send('queue', queueView()); }
function queueView() {
  let remain = 0; for (const j of queue) { if (j.status === 'queued') remain += j.estimate?.total || 0; if (j.status === 'running') remain += j.eta ?? (j.estimate?.total || 0) * (1 - (j.progress || 0)); }
  const active = queue.filter((j) => ['queued', 'running', 'done', 'error'].includes(j.status) && (j.session === SESSION));
  const counts = { total: active.length, done: active.filter((j) => j.status === 'done').length, failed: active.filter((j) => j.status === 'error').length, waiting: queue.filter((j) => j.status === 'queued').length, current: running ? active.indexOf(running) + 1 : 0 };
  return { jobs: queue, running: !!running, autoRun, counts, remainSec: Math.round(remain), remainText: fmt(remain), finishAt: remain ? new Date(Date.now() + remain * 1000).toISOString() : null };
}
const STAGES = ['story', 'voice', 'sound', 'render', 'save'];
let wakeTimer = null;
const liveJobs = new Set(); const trackLive = (id, p) => { liveJobs.add(id); return p.finally(() => { liveJobs.delete(id); setTimeout(pump, 200); }); };
async function pump() {
  if (running || !autoRun) return; if (!LIC.ok) { autoRun = false; broadcast(true); return; }
  const now = Date.now(); const ready = queue.find((j) => j.status === 'queued' && !(j.retryAt > now) && !liveJobs.has(j.id)); /* v1.54.10 a cancelled run still stopping keeps its folder */
  if (!ready) { if (awake != null) { powerSaveBlocker.stop(awake); awake = null; } const waiting = queue.filter((j) => j.status === 'queued'); if (!waiting.length) { autoRun = false; broadcast(true); return; }
    clearTimeout(wakeTimer); wakeTimer = setTimeout(pump, Math.max(1000, Math.min(...waiting.map((j) => j.retryAt || now)) - now)); broadcast(true); return; }
  if (!NO_LICENSE && !(await licCheck())) return;
  syncEleven(); const job = ready; running = job; job.status = 'running'; job.cancelled = false; const myRun = job.run = (job.run || 0) + 1; if (awake == null) awake = powerSaveBlocker.start('prevent-app-suspension'); /* no sleep while rendering */ job.started = Date.now(); job.error = null; job.retryAt = null; job.progress = 0; job.eta = null;
  job.stages = Object.fromEntries(STAGES.map((k) => [k, { state: 'todo', done: 0, total: 0, label: '' }])); abort = new AbortController(); broadcast(true);
  const s = readSettings();
  try {
    const chain = job.opts.storyJson || job.opts.demo ? [] : job.opts.testChain || await buildChain(job.opts.storyAI); /* testChain: dev tests only */
    const r = await trackLive(job.id, makeVideo({ ...job.opts, id: job.id, chain, ffmpegPath, renderer: s.renderer, concurrency: s.concurrency, renderFn: s.renderer === 'remotion' ? null : segmentedRender, headsFn: s.renderer === 'remotion' ? null : async ({ tl, times, out, signal }) => (await chromeRender({ tl, out, heads: times, signal, onProgress: () => {} }))?.heads || [] },
      (e) => { Object.assign(job, { step: e.step, msg: e.msg, elapsed: e.elapsed }); if (e.progress != null) job.progress = e.progress; if (e.eta != null) job.eta = e.eta; if (e.estimate) job.estimate = e.estimate; if (e.title) job.title = e.title; if (e.duration) job.duration = e.duration;
        if (e.stage && job.stages[e.stage.name]) { const i = STAGES.indexOf(e.stage.name); STAGES.forEach((k, j) => { if (j < i) job.stages[k].state = 'done'; });
          Object.assign(job.stages[e.stage.name], { state: e.stage.total && e.stage.done >= e.stage.total ? 'done' : 'active', done: e.stage.done, total: e.stage.total, label: e.stage.label }); }
        broadcast(); },
      { signal: abort.signal }));
    if (job.run !== myRun) return; /* a cancelled run that finished late (the job may run again already) */
    if (job.cancelled) throw new Error('Cancelled');
    if (r.edit) { Object.assign(job, { status: 'edit', title: r.story.title, msg: 'Ready to edit — open the editor', progress: 0 }); job.stages.story.state = job.stages.voice.state = 'done'; running = null; abort = null; broadcast(true); pump(); return; }
    if (r.review) { Object.assign(job, { status: 'review', plan: r.plan, story: r.story, title: r.story.title, msg: 'Plan ready — check characters, backgrounds and props', progress: 0 }); job.stages.story.state = 'done'; running = null; abort = null; broadcast(true); pump(); return; }
    STAGES.forEach((k) => (job.stages[k].state = 'done'));
    Object.assign(job, { status: 'done', qc: r.qc ? { line: qcLine(r.qc), n: r.qc.issues.length } : null, folder: r.folder, file: r.file, title: r.story.title, progress: 1, finished: Date.now(), elapsed: (Date.now() - job.started) / 1000 });
    try { const T = JSON.parse(fs.readFileSync(path.join(r.folder, 'timeline.json'), 'utf8')); if (T.edits?.render?.vertical) { const only = T.edits.render.shape === '9:16'; job.status = 'running'; job.msg = 'Making the 9:16 video…'; broadcast(true); let lastB = 0; const vr = await verticalOrCopy(r.folder, (p, label) => { job.progress = p; job.msg = `${label || 'Making the 9:16 video'} ${Math.round(p * 100)}%`; if (Date.now() - lastB > 1000) { lastB = Date.now(); broadcast(); } }); job.status = 'done'; job.progress = 1;
      try { fs.writeFileSync(path.join(r.folder, 'shape.json'), JSON.stringify({ shape: only ? '9:16' : 'both' })); } catch {} if (typeof vr === 'string') putVertTop(r.folder, vr); if (only && typeof vr === 'string') { job.file16 = job.file; job.file = path.join(r.folder, 'final_9x16.mp4'); job.msg = 'Done — ▯ 9:16 video'; } else job.msg = 'Done — ▭ 16:9 + ▯ 9:16 videos'; } } catch (e) { job.msg = '⚠ 9:16 copy failed: ' + String(e.message || e).slice(0, 160); } /* v1.54.62 16:9 and 9:16 from one render */
  } catch (e) {
    if (job.run !== myRun) return;
    const msg = String(e.message || e);
    if (job.cancelled || abort?.signal.aborted) Object.assign(job, { status: 'cancelled', error: 'Cancelled' });
    else if (e.retryable && (job.autoRetries || 0) < 3) { job.autoRetries = (job.autoRetries || 0) + 1; const wait = 3 * 60e3 * job.autoRetries;
      Object.assign(job, { status: 'queued', retryAt: Date.now() + wait, error: msg, msg: `Gemini busy — automatic retry ${job.autoRetries}/3 at ${new Date(Date.now() + wait).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` }); }
    else Object.assign(job, { status: 'error', error: msg });
    if (job.stages) for (const k of STAGES) if (job.stages[k].state === 'active') job.stages[k].state = job.status === 'queued' ? 'todo' : 'failed';
    console.error(e);
  }
  if (running === job) { running = null; abort = null; } broadcast(true); pump();
}

// ---------- Chrome renderer: hidden window → WebCodecs chunks → file → ffmpeg adds audio ----------
const sessions = new Map();
ipcMain.on('render:ready', (e) => sessions.get(e.sender.id)?.ready());
ipcMain.handle('render:chunk', (e, pos, data) => sessions.get(e.sender.id)?.chunk(pos, data));
ipcMain.on('render:progress', (e, f, n, secs) => sessions.get(e.sender.id)?.progress(f, n, secs));
ipcMain.on('render:done', (e, info) => sessions.get(e.sender.id)?.done(info));
ipcMain.on('render:note', (e, m) => sessions.get(e.sender.id)?.note(m));
ipcMain.on('render:fail', (e, msg) => sessions.get(e.sender.id)?.fail(msg));
function chromeRender({ tl, mixFile, out, onProgress, onSave = () => {}, signal, only = null, range = null, track = null, heads = null, soft = false, vert = null }) {
  return new Promise((resolve, reject) => {
    /* v1.54.63 watchdog: the hidden page must report something at least every 2 minutes (5 while loading); otherwise it is stopped with a clear reason instead of hanging for ever */
    let doing = 'opening the render page', lastFrame = null, beat = Date.now(), loaded = false; const dog = setInterval(() => { const lim = loaded ? 120e3 : 300e3; if (Date.now() - beat > lim) { const er = new Error(`Render stuck: nothing happened for ${Math.round(lim / 60e3)} min while ${doing}${lastFrame != null ? ' (frame ' + lastFrame + ')' : ''}`); er.stuck = true; end(er); } }, 5000);
    const win = new BrowserWindow({ show: false, width: 1280, height: 720, webPreferences: { preload: path.join(APP_DIR, 'app', 'render', 'preload.cjs'), backgroundThrottling: false } });
    const id = win.webContents.id; const tmp = out + '.video.mp4'; const fd = fs.openSync(tmp, 'w'); let finished = false;
    const end = (err, val) => { if (finished) return; finished = true; clearInterval(dog); sessions.delete(id); try { fs.closeSync(fd); } catch {} if (!win.isDestroyed()) win.destroy(); err ? reject(err) : resolve(val); };
    signal?.addEventListener('abort', () => end(new Error('Cancelled')));
    win.webContents.on('render-process-gone', (_e, d) => end(new Error('Renderer crashed: ' + d.reason)));
    win.webContents.on('console-message', (_e, level, msg) => { if (level >= 2) console.log('[render]', msg); });
    sessions.set(id, {
      ready: () => { beat = Date.now(); doing = 'starting'; win.webContents.send('render:job', { tl, only, range, track, heads, soft, vert }); },
      note: (m) => { beat = Date.now(); doing = String(m).slice(0, 120); },
      chunk: (pos, data) => { const b = Buffer.from(data.buffer || data, data.byteOffset || 0, data.byteLength); fs.writeSync(fd, b, 0, b.length, pos); },
      progress: (f, n, secs) => { beat = Date.now(); loaded = true; doing = 'drawing the frames'; lastFrame = (range ? range[0] : 0) + f; onProgress(f / n, f, secs); },
      fail: (msg) => { const er = new Error(msg); er.stuck = /ENCODER_STUCK/.test(msg); end(er); },
      done: async (info) => { beat = Date.now(); loaded = true; doing = 'saving'; if (only || track || heads) { if (track || heads) fs.rmSync(tmp, { force: true }); return end(null, info); } try { fs.closeSync(fd); } catch {} if (!mixFile) { fs.renameSync(tmp, out); return end(null, info); } /* a part without sound */ onSave();
        try { await ffmpeg(['-y', '-i', tmp, '-i', mixFile, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out]); fs.rmSync(tmp, { force: true }); end(null, info); }
        catch (e) { end(e); } },
    });
    win.loadURL('av://app/app/render/render.html').catch((e) => end(e));
  });
}
// long videos are rendered in 2-minute parts: a finished part is kept, so after a crash / restart the render continues from the last part
const SEG = Number(process.env.AV_SEG) || 3600;
/* v1.57 parts follow the scenes, and a part drawn before with exactly the same pictures is taken from the cache (Videos/.render-cache): change one scene and only that part is drawn again. Used for the 16:9 video and the 9:16 one */
let PK = null, PKcode = null; const RCACHE = path.join(OUTPUT, '.render-cache');
async function cachedParts({ tl, dir, tag = '', extra = () => null, draw, onProgress = () => {} }) {
  PK ||= await import('../pipeline/partkey.mjs'); PKcode ||= PK.codeHashOf([path.join(APP_DIR, 'app', 'build', 'render.js'), path.join(APP_DIR, 'app', 'render', 'render.html')]);
  const N = tl.durationInFrames; const fps = Math.round(N / (tl.duration || N / 30)) || 30; fs.mkdirSync(dir, { recursive: true }); fs.mkdirSync(RCACHE, { recursive: true });
  const R = PK.partRanges(tl, N, fps, { maxF: SEG }); const files = []; let secs = 0, frames = 0, reused = 0, done = 0; const t0 = Date.now();
  for (const [a, b] of R) {
    const key = PK.partKey({ ...tl, __part: { tag, extra: extra(a / fps, b / fps) } }, a, b, fps, { dataDir: PUBLIC, codeHash: PKcode }); const f = path.join(dir, `part_${String(a).padStart(6, '0')}_${b}.mp4`); files.push(f); const c = path.join(RCACHE, key + '.mp4');
    if (fs.existsSync(f + '.ok')) { done += b - a; onProgress(done / N, done, (Date.now() - t0) / 1000); continue; } /* done before the restart */
    if (fs.existsSync(c) && fs.statSync(c).size > 0) { fs.copyFileSync(c, f); try { const now = new Date(); fs.utimesSync(c, now, now); } catch {} fs.writeFileSync(f + '.ok', 'cache'); reused += b - a; done += b - a; onProgress(done / N, done, (Date.now() - t0) / 1000); continue; } /* same pictures as last time */
    const base = done; const go = (soft) => draw(a, b, f, soft, (p, fr) => onProgress((base + fr) / N, base + fr, (Date.now() - t0) / 1000));
    let r; try { r = await go(false); } catch (e) { if (!e.stuck) throw e; console.warn('render part stuck, trying again with the software encoder:', e.message); onProgress(base / N, base, (Date.now() - t0) / 1000); try { r = await go(true); } catch (e2) { throw new Error(e2.stuck ? e2.message + ' — it also got stuck on the second try. Restart the app and press Start: finished parts are kept. If it stops at the same frame again, send this message with a screenshot.' : e2.message); } } /* v1.54.63 a stuck part is tried once more without the graphics card's encoder */
    fs.writeFileSync(f + '.ok', String(r?.frames || b - a)); secs += r?.seconds || 0; frames += r?.frames || 0; done += b - a; try { fs.copyFileSync(f, c + '.tmp'); fs.renameSync(c + '.tmp', c); } catch (e) { console.warn('render cache:', e.message); }
  }
  console.log(`render${tag ? ' ' + tag : ''}: ${R.length} parts, ${Math.round((reused / N) * 100)}% taken from the cache`);
  const list = path.join(dir, 'list.txt'); fs.writeFileSync(list, files.map((f) => `file '${f.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'));
  return { list, frames: frames || N, seconds: secs || 1, reused, total: N };
}
/* v1.57 the export check screen: the editor's parts are remembered at each export, so the next check can say which parts are unchanged (those come from the cache) */
const EDIDX = path.join(RCACHE, 'editor-index.json');
async function edKeys(tl) { PK ||= await import('../pipeline/partkey.mjs'); PKcode ||= PK.codeHashOf([path.join(APP_DIR, 'app', 'build', 'render.js'), path.join(APP_DIR, 'app', 'render', 'render.html')]); const N = tl.durationInFrames; const fps = Math.round(N / (tl.duration || N / 30)) || 30; return PK.partRanges(tl, N, fps, { maxF: SEG }).map(([a, b]) => ({ a, b, sec: (b - a) / fps, key: PK.partKey(tl, a, b, fps, { dataDir: PUBLIC, codeHash: PKcode }) })); }
const edIdx = () => { try { return JSON.parse(fs.readFileSync(EDIDX, 'utf8')); } catch { return {}; } };
async function edRemember(tl) { const I = edIdx(); const now = Date.now(); for (const p of await edKeys(tl)) I[p.key] = now; const L = Object.entries(I).sort((x, y) => y[1] - x[1]).slice(0, 2000); fs.mkdirSync(RCACHE, { recursive: true }); fs.writeFileSync(EDIDX, JSON.stringify(Object.fromEntries(L))); }
async function edCheck(tl) { const I = edIdx(); const P = await edKeys(tl); const has = fs.existsSync(RCACHE) && fs.readdirSync(RCACHE).some((f) => f.endsWith('.mp4')); const parts = P.map((p) => ({ from: p.a, to: p.b, sec: p.sec, same: has && !!I[p.key] })); return { parts, total: parts.reduce((s, p) => s + p.sec, 0), same: parts.filter((p) => p.same).reduce((s, p) => s + p.sec, 0) }; }
const pruneRenderCache = () => { try { PK?.pruneCache(RCACHE, (Number(readSettings().renderCacheGB) || 4) * 1e9); } catch {} };
async function segmentedRender({ tl, mixFile, out, onProgress, onSave = () => {}, signal }) {
  const dir = out + '.parts'; const P = await cachedParts({ tl, dir, onProgress, draw: (a, b, f, soft, onP) => chromeRender({ tl, mixFile: null, out: f, range: [a, b], signal, soft, onProgress: (p, fr) => onP(p, fr) }) });
  onSave(); await ffmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', P.list, '-i', mixFile, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out]);
  fs.rmSync(dir, { recursive: true, force: true }); pruneRenderCache(); return { frames: P.frames, seconds: P.seconds, reused: P.reused };
}
function ffmpeg(args) { return new Promise((ok, fail) => { const p = spawn(ffmpegPath, args); let err = ''; p.stderr.on('data', (d) => (err = (err + d).slice(-2000))); p.on('error', fail); p.on('close', (c) => (c === 0 ? ok() : fail(new Error('ffmpeg failed: ' + err)))); }); }

// ---------- av:// protocol: app files, data (models, characters, jobs) and finished videos (with Range for seeking) ----------
function serve() {
  protocol.handle('av', async (req) => {
    const u = new URL(req.url); const base = { app: APP_DIR, data: PUBLIC, videos: OUTPUT, sounds: sounds.SOUNDS }[u.hostname]; if (!base) return new Response('no', { status: 404 });
    const file = path.resolve(base, decodeURIComponent(u.pathname).replace(/^\/+/, '')); if (!file.startsWith(path.resolve(base)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return new Response('not found', { status: 404 });
    const size = fs.statSync(file).size; const range = req.headers.get('range'); const type = file.endsWith('.mp4') ? 'video/mp4' : undefined;
    if (range) { const m = /bytes=(\d*)-(\d*)/.exec(range); const start = m[1] ? +m[1] : 0, endB = m[2] ? +m[2] : size - 1;
      return new Response(Readable.toWeb(fs.createReadStream(file, { start, end: endB })), { status: 206, headers: { 'Content-Range': `bytes ${start}-${endB}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': String(endB - start + 1), ...(type ? { 'Content-Type': type } : {}) } }); }
    if (type) return new Response(Readable.toWeb(fs.createReadStream(file)), { headers: { 'Content-Type': type, 'Content-Length': String(size), 'Accept-Ranges': 'bytes' } });
    return net.fetch(pathToFileURL(file).toString());
  });
}

// ---------- UI IPC ----------
/* v1.56.9 a 9:16-only video: its tall file is "the video" everywhere (folder, Dashboard, YouTube); a copy sits next to final.mp4 as final_9x16.mp4 */
function vertMain(folder) { try { if (JSON.parse(fs.readFileSync(path.join(folder, 'shape.json'), 'utf8')).shape !== '9:16') return null; const top = path.join(folder, 'final_9x16.mp4'); if (fs.existsSync(top)) return top; const sd = path.join(folder, 'shorts'); const vf = fs.existsSync(sd) ? fs.readdirSync(sd).find((f) => /^vertical_full.*\.mp4$/.test(f)) : null; return vf ? path.join(sd, vf) : null; } catch { return null; } }
function putVertTop(folder, vr) { const top = path.join(folder, 'final_9x16.mp4'); try { fs.rmSync(top, { force: true }); try { fs.linkSync(vr, top); } catch { fs.copyFileSync(vr, top); } return top; } catch { return vr; } }
function libraryList() {
  if (!fs.existsSync(OUTPUT)) return [];
  return fs.readdirSync(OUTPUT).filter((d) => !d.startsWith('.') && fs.existsSync(path.join(OUTPUT, d, 'final.mp4'))).map((d) => {
    let story = {}; try { story = JSON.parse(fs.readFileSync(path.join(OUTPUT, d, 'story.json'), 'utf8')); } catch {}
    const st = fs.statSync(path.join(OUTPUT, d, 'final.mp4'));
    let vert = null, shape = '16:9'; try { const sd = path.join(OUTPUT, d, 'shorts'); const vf = fs.existsSync(sd) ? fs.readdirSync(sd).find((f) => /^vertical_full.*\.mp4$/.test(f)) : null; if (vf) { vert = `av://videos/${encodeURIComponent(d)}/shorts/${encodeURIComponent(vf)}`; shape = 'both'; try { shape = JSON.parse(fs.readFileSync(path.join(OUTPUT, d, 'shape.json'), 'utf8')).shape || shape; } catch {} } } catch {} /* v1.54.65 the 9:16 copy of the whole video */
    let qc = null; try { const q = JSON.parse(fs.readFileSync(path.join(OUTPUT, d, 'check.json'), 'utf8')); qc = { line: qcLine(q), n: q.issues.length }; } catch {} return { qc, vertical: vert, shape, dir: d, title: story.title || d, category: story.category, created: st.mtimeMs, sizeMB: +(st.size / 1e6).toFixed(1), video: `av://videos/${encodeURIComponent(d)}/final.mp4` };
  }).sort((a, b) => b.created - a.created);
}
// "Paste from Gemini app" for Prompt Studio: the prompt goes to the window, the user pastes Gemini's answer back
const pastes = new Map(); let pasteN = 0;
const pasteChain = (e) => ({ paste: (prompt) => new Promise((ok) => { const id = ++pasteN; pastes.set(id, ok); e.sender.send('studio:paste', { id, prompt }); }) });
const sChain = async (o, e) => (o.ai === 'paste' ? pasteChain(e) : buildChain(o.ai));
const studio = () => import('../pipeline/studio.mjs'); const slog = (e) => (m) => { try { e.sender.send('studio:log', m); } catch {} };
// old FBX (6.x) is converted to GLB on import so the 3D loader can read it
async function importChars(paths, meta, e) { const out = [];
  for (const f of paths) { let src = f; if (fbx.needsConvert(f)) { try { src = await fbx.convertFbx(f, (m) => e?.sender.send('busy', { title: 'Importing ' + path.basename(f), label: m })); } finally { e?.sender.send('busy', null); } }
    out.push(lib.importCharacter(src, { ...meta, name: meta.name || path.basename(f, path.extname(f)) })); }
  return out; }
const syncEleven = () => { try { const k = dec(readSettings().eleven?.key || {}); if (k) process.env.AV_ELEVEN_KEY = k; else delete process.env.AV_ELEVEN_KEY; } catch {} }; /* the voice engine reads the ElevenLabs key from here */
const vDir = (dir) => path.join(OUTPUT, path.basename(String(dir || '')));
// v1.54.62 a 9:16 copy: 'follow' first asks the renderer where the person talking is (every half second), then the crop glides after them
async function makeShortFor(folder, o, onP = () => {}) { const track = o.mode === 'follow' ? await trackFor(folder, o, onP) : null; return shortsLib.makeShort({ ffmpegPath, folder, ...o, track, onProgress: (p) => onP(p) }); }
// where the person talking stands, line by line (one quick look per line, no video is made)
async function trackFor(folder, o, onP = () => {}) { let track = null;
  { const T = JSON.parse(fs.readFileSync(path.join(folder, 'timeline.json'), 'utf8')); let br = {}; try { br = JSON.parse(fs.readFileSync(path.join(folder, 'brand.json'), 'utf8')); } catch {} const branded = shortsLib.sourceOf(folder, o.subs !== false).endsWith('final.mp4'); const off = branded && br.intro ? br.introSec || 3 : 0;
    const end = o.dur > 0 ? o.start + o.dur : 1e9; const L = (T.lines || []).filter((l) => l.char && l.char !== 'narrator' && l.end + off > o.start && l.start + off < end);
    const at = []; for (const [k, l] of L.entries()) { const n = Math.max(1, Math.round((l.end - l.start) / 1.5)); for (let m = 0; m < n; m++) at.push({ k, t: l.start + ((m + 0.5) * (l.end - l.start)) / n }); } /* a long line: a few looks, in case they walk while talking */
    onP(0.01, 'Finding who talks…'); fs.mkdirSync(path.join(folder, 'shorts'), { recursive: true });
    const info = at.length ? await chromeRender({ tl: T, out: path.join(folder, 'shorts', '.track.mp4'), track: at.map((a) => a.t), onProgress: () => {} }) : { track: [] };
    track = at.map((a, i) => { const l = L[a.k]; const n = at.filter((b) => b.k === a.k); const j = n.indexOf(a); const t0 = j === 0 ? l.start : a.t - 0.75; return { t0: t0 + off - o.start, t1: (j === n.length - 1 ? l.end : a.t + 0.75) + off - o.start, x: info.track?.[i] ?? null }; }); }
  return track; }
// v1.54.66 a real 9:16 video: drawn again at 1080×1920 (not cut out of the 16:9 one), the picture slides to whoever talks; sound + subtitles added after
async function makeVerticalFor(folder, onP = () => {}, signal) {
  const track = await trackFor(folder, { start: 0, dur: 0, subs: true }, () => {}); const pts = shortsLib.followPts(track);
  const T = JSON.parse(fs.readFileSync(path.join(folder, 'timeline.json'), 'utf8')); T.subs = 'none'; const raw = path.join(folder, 'shorts', '.vertical_raw.mp4');
  /* v1.57 drawn in parts like the 16:9 video; a part keeps its cached copy while the window's path through it (pts) is the same */
  const dir = raw + '.parts'; const near = (A, B) => pts.filter(([t], k) => (t >= A - 2 && t <= B + 2) || (pts[k + 1] && pts[k + 1][0] >= A && t <= B));
  const P = await cachedParts({ tl: T, dir, tag: '9:16', extra: near, onProgress: (p) => onP(p * 0.92, 'Drawing the 9:16 video'), draw: (a, b, f, soft, onPart) => chromeRender({ tl: T, out: f, range: [a, b], vert: { w: 1080, h: 1920, pts }, soft, signal, onProgress: (p, fr) => onPart(p, fr) }) });
  await ffmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', P.list, '-c', 'copy', '-movflags', '+faststart', raw]); fs.rmSync(dir, { recursive: true, force: true });
  const out = await shortsLib.verticalFromRaw({ ffmpegPath, folder, raw, onProgress: (p) => onP(0.92 + p * 0.08, 'Adding sound and subtitles') }); fs.rmSync(raw, { force: true }); return out; }
async function verticalOrCopy(folder, onP) { try { return await makeVerticalFor(folder, onP); } catch (e) { console.warn('9:16 render failed, making a cut-out copy instead:', e.message); onP(0.5, 'Making a cut-out 9:16 copy'); return makeShortFor(folder, { start: 0, dur: 0, mode: 'follow', subs: true }); } }
const edWork = (id) => path.join(OUTPUT, '.work', id);
const edSnap = (id, tl, force) => { const d = path.join(edWork(id), 'history'); fs.mkdirSync(d, { recursive: true }); const E = tl.edits || {}; const body = { edits: E, mix: tl.mix || {}, chars: tl.story?.characters, bgs: (tl.scenes || []).map((s) => s.background) }; const txt = JSON.stringify(body);
  const list = fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort(); if (!force && list.length) { try { const last = JSON.parse(fs.readFileSync(path.join(d, list[list.length - 1]), 'utf8')); delete last.when; delete last.n; if (JSON.stringify(last) === txt) return; } catch {} }
  const n = Object.values(E).reduce((a, v) => a + (Array.isArray(v) ? v.length : 0), 0); fs.writeFileSync(path.join(d, Date.now() + '.json'), JSON.stringify({ ...body, when: new Date().toISOString(), n })); for (const f of list.slice(0, Math.max(0, list.length + 1 - 30))) fs.rmSync(path.join(d, f), { force: true }); };
const edSave = (id, tl) => { const t = { ...tl }; delete t._forceWide; fs.writeFileSync(path.join(edWork(id), 'edit_timeline.json'), JSON.stringify(t)); };
const mvChars = () => { try { return JSON.parse(fs.readFileSync(path.join(PUBLIC, 'moves', 'chars.json'), 'utf8')); } catch { return {}; } }; // per-character moves settings (own walk / talk, opt-out)
// v1.48 built-in moves (261 motion-capture moves + vehicles) ship inside the app: installed once into the data folder, no zip import needed
async function ensureBuiltinMoves() { try { const z = path.join(APP_DIR, 'app', 'builtin', 'moves-basic.zip'); if (!fs.existsSync(z)) return; const root = path.join(PUBLIC, 'moves'), dst = path.join(root, 'basic'), stamp = path.join(dst, '.builtin');
  const sig = String(fs.statSync(z).size); if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === sig) return; const { openZip } = await import('../pipeline/pack.mjs'); const Z = openZip(z);
  try { fs.rmSync(dst, { recursive: true, force: true }); for (const n of Z.names) { if (n.endsWith('/') || !n.startsWith('basic/') || n.split('/').includes('..')) continue; const f = path.join(root, n); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Z.get(n)); } fs.writeFileSync(stamp, sig); } finally { Z.close(); } } catch (e) { console.warn('built-in moves', e.message); } }
const saveMvChars = (m) => { fs.mkdirSync(path.join(PUBLIC, 'moves'), { recursive: true }); fs.writeFileSync(path.join(PUBLIC, 'moves', 'chars.json'), JSON.stringify(m, null, 1)); };
// a finished video (or a project file) → a new editable copy in the editor; the old video stays
async function reeditFrom(src, story, tl, subsJ) { story = JSON.parse(JSON.stringify(story)); tl = tl || { duration: 60 };
    const fix = (f) => (f && !fs.existsSync(f) && fs.existsSync(path.join(src, path.basename(path.dirname(f)), path.basename(f))) ? path.join(src, path.basename(path.dirname(f)), path.basename(f)) : f && !fs.existsSync(f) && fs.existsSync(path.join(src, path.basename(f))) ? path.join(src, path.basename(f)) : f);
    for (const sc of story.scenes || []) for (const b of sc.beats || []) if (b.rec) { b.rec = fix(b.rec); if (!fs.existsSync(b.rec)) delete b.rec; }
    const mix = tl.mix ? JSON.parse(JSON.stringify(tl.mix)) : null; if (mix?.musicWav) { mix.musicWav = fix(mix.musicWav); if (!fs.existsSync(mix.musicWav)) { delete mix.musicWav; delete mix.musicName; } }
    const bo = tl.buildOpts || {}; const category = bo.category || story.category || (path.basename(src).match(/^\d{4}(?:-\d\d){5}_([a-z]+)/) || [])[1] || 'drama';
    story.title = String(story.title || 'My film').replace(/( \(edit \d+\))?$/, (m) => ` (edit ${(+(m.match(/\d+/) || [1])[0]) + 1})`);
    /* v1.80.2 the finished video's own timeline is opened exactly as it was (backgrounds, 9:16 pictures, people, scenes, timing) — before, it was built again from the first story and lost them */
    const exact = !!(tl.lines && tl.scenes?.length && tl.story?.characters?.length && tl.buildOpts && tl.scenes.length === (story.scenes || []).length); const prep = !exact ? null : (job) => { const T = JSON.parse(JSON.stringify(tl)); delete T._forceWide; for (const l of T.lines) { delete l.file; if (l.rec) { l.rec = fix(l.rec); if (!fs.existsSync(l.rec)) delete l.rec; } } if (mix) T.mix = mix;
      const st = JSON.parse(JSON.stringify(story)); const own = T.story.characters; st.characters = [...own, ...(st.characters || []).filter((c) => !own.some((k) => k.id === c.id))]; T.scenes.forEach((s, i) => { if (s.background && st.scenes[i]?.background !== undefined) st.scenes[i].background = s.background; });
      const work = edWork(job.id); fs.mkdirSync(work, { recursive: true }); if (fs.existsSync(path.join(src, 'voice'))) fs.cpSync(path.join(src, 'voice'), path.join(work, 'voice'), { recursive: true }); T.voiceDir = path.join(work, 'voice'); fs.writeFileSync(path.join(work, 'story.json'), JSON.stringify(st, null, 2)); fs.writeFileSync(path.join(work, 'edit_timeline.json'), JSON.stringify(T)); Object.assign(job.opts, { resumeEdit: true, reopenEdit: true, ...(subsJ?.style ? { subStyle: Object.fromEntries(Object.entries(subsJ.style).filter(([k]) => k !== 'off')) } : {}) }); };
    return H['queue:add']({ prep, manualStory: story, category, minutes: Math.max(0.5, Math.round((tl.duration || 60) / 6) / 10), count: 1, style: bo.style || 'flat2d', look: bo.look || 'auto', subs: bo.subs || 'auto', subsOn: subsJ ? !subsJ.style?.off : undefined, language: bo.language || tl.bubbleLang || 'hinglish', edit: true, review: false, start: true,
      restore: { edits: tl.edits || null, mix, cast: tl.cast || null, voicesMap: tl.voicesMap || null, from: path.basename(src), qc: (() => { try { return JSON.parse(fs.readFileSync(path.join(src, 'check.json'), 'utf8')); } catch { return null; } })() } });}
const H = {
  options: () => ({ categories: CATEGORIES, moods: MUSIC_MOODS, styles: Object.fromEntries(Object.entries(STYLES).filter(([k]) => k !== 'stick2d2')) /* v1.56.2 one Stickman style; old stick2d2 projects still render */, looks: LOOKS, subs: SUBTITLE_STYLES, englishReady: englishReady() }),
  'story:cast': async (o, e) => { const chain = await buildChain(o.storyAI); if (!chain.length) return { ok: false, msg: 'Add a story AI key in Settings → Story AI first.' };
    const { planCast } = await import('../pipeline/story.mjs'); const se = o.seriesId ? seriesLib.seriesContext(o.seriesId) : null;
    const fixed = [...(se ? se.characters : []), ...castLib.getCast([...(o.leadId ? [o.leadId] : []), ...(o.castIds || [])]).map(castLib.toStoryChar)];
    try { const idea = o.topics?.length ? topicIdea(o.topics[0]) + (o.idea ? ' ' + o.idea : '') : o.idea || '';
      const r = await planCast({ category: o.category, minutes: Number(o.minutes) || 2, idea, chain, language: o.language, fixed, plan: { lead: o.leadId || null, mains: Number(o.mains) || 0 }, series: se, chars: o.chars || 'auto', onLog: (m) => { try { e.sender.send('topics:log', m); } catch {} } });
      for (const c of r.characters) { const f = fixed.find((x) => x.id === c.id || x.name.toLowerCase() === c.name.toLowerCase()); if (f?.castId) c.castId = f.castId; if (f?.model) c.model = f.model; }
      return { ok: true, ...r, idea }; } catch (err) { return { ok: false, msg: err.message }; } },
  // ---- timeline editor (job paused after the voices) ----
  'editor:get': (id) => { const j = queue.find((x) => x.id === id); if (!j || j.status !== 'edit') throw new Error('This video is not waiting for the editor');
    const work = edWork(id); const tl = JSON.parse(fs.readFileSync(path.join(work, 'edit_timeline.json'), 'utf8')); const style = j.opts.style; const tag = style === 'bean2d' ? 'bean' : (style === 'flat2d' || style === 'stick2d' || style === 'stick2d2') ? 'flat' : null;
    { const lib = new Map(castLib.listCast().map((c) => [c.id, c])); for (const c of tl.story.characters) { const sv = c.castId && lib.get(c.castId); if (!sv) continue; if (sv.look_style) c.look_style = sv.look_style; else delete c.look_style; } } /* v1.54.3 "Always a Bean" set in the library shows in videos made before */
    let healed = []; try { healed = bgs.healBackgrounds(tl); } catch (e) { console.warn('backgrounds', e.message); } /* v1.80.1 */
    const all = bgs.listBackgrounds().map((b) => ({ ...b, url: 'av://data/' + b.file.split('/').map(encodeURIComponent).join('/'), tag: (b.tags || []).includes('bean') ? 'bean' : (b.tags || []).includes('flat') ? 'flat' : null }));
    return { tl, healed, qc: j.opts.restore?.qc || null, audio: `av://data/jobs/${encodeURIComponent(id)}/mix.wav?${Date.now()}`, backgrounds: all.filter((b) => b.tag === tag).concat(all.filter((b) => b.tag !== tag)), moods: MUSIC_MOODS, mood: CATEGORIES[j.opts.category]?.mood || 'drama' }; },
  'editor:save': (o) => { edSave(o.id, o.tl); if (o.snap) edSnap(o.id, o.tl, o.force); return true; },
  'editor:history': (id) => { const d = path.join(edWork(id), 'history'); if (!fs.existsSync(d)) return []; return fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort().reverse().map((f) => { try { const j = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')); return { file: f, when: j.when, n: j.n || 0 }; } catch { return null; } }).filter(Boolean); },
  'editor:snapGet': (o) => { const f = path.join(edWork(o.id), 'history', path.basename(String(o.file))); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; },
  'editor:remix': (o) => { edSave(o.id, o.tl); const j = queue.find((x) => x.id === o.id); mixAll(o.tl, CATEGORIES[j?.opts.category]?.mood || 'drama', path.join(JOBS, o.id, 'mix.wav')); return `av://data/jobs/${encodeURIComponent(o.id)}/mix.wav?${Date.now()}`; },
  'editor:revoice': async (o, e) => { const work = edWork(o.id); let tl; try { tl = await rebuildTimeline(work, o.tl, (m) => e.sender.send('busy', { title: 'New voices', label: m })); } finally { e.sender.send('busy', null); } { const keep = o.tl.story.characters || []; tl.story.characters = [...keep, ...tl.story.characters.filter((c) => !keep.some((k) => k.id === c.id))]; } /* editor changes (size, width, look) + people added in the editor */ edSave(o.id, tl);
    const j = queue.find((x) => x.id === o.id); mixAll(tl, CATEGORIES[j?.opts.category]?.mood || 'drama', path.join(JOBS, o.id, 'mix.wav')); return { tl, audio: `av://data/jobs/${encodeURIComponent(o.id)}/mix.wav?${Date.now()}` }; },
  'editor:music': async (o, e) => { const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: ['openFile'], filters: [{ name: 'Music', extensions: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac'] }] }); if (r.canceled) return null;
    const out = path.join(edWork(o.id), 'music.wav'); await new Promise((ok, fail) => { const p = spawn(ffmpegPath, ['-v', 'error', '-y', '-i', r.filePaths[0], '-ac', '1', '-ar', '24000', '-c:a', 'pcm_s16le', out]); p.on('error', fail); p.on('close', (c) => (c === 0 ? ok() : fail(new Error('Could not read that music file')))); });
    return { file: out, name: path.basename(r.filePaths[0]) }; },
  'editor:preview': async (o, e) => { const { id, from, to } = o; edSave(id, o.tl); const t = JSON.parse(JSON.stringify(o.tl)); delete t._forceWide; t.subs = 'none'; for (const l of t.lines) delete l.file;
    const dir = path.join(JOBS, id); const part = path.join(dir, 'preview_part.mp4'), out = path.join(dir, 'preview.mp4'); const a = Math.max(0, Math.floor(from * 30)), b = Math.min(t.durationInFrames, Math.ceil(to * 30));
    e.sender.send('busy', { title: 'Preview MP4', label: 'Rendering the preview…', i: 0, n: b - a });
    try { await chromeRender({ tl: t, mixFile: null, out: part, range: [a, b], onProgress: (p, f) => e.sender.send('busy', { title: 'Preview MP4', label: 'Rendering the preview…', i: f, n: b - a }) });
      await ffmpeg(['-y', '-i', part, '-ss', String(a / 30), '-t', String((b - a) / 30), '-i', path.join(dir, 'mix.wav'), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-shortest', '-movflags', '+faststart', out]); fs.rmSync(part, { force: true }); }
    finally { e.sender.send('busy', null); }
    return `av://data/jobs/${encodeURIComponent(id)}/preview.mp4?${Date.now()}`; },
  'editor:check': async (o) => edCheck(o.tl), /* v1.57 export check screen: which parts are unchanged since an earlier export */
  'editor:render': async (o) => { edSave(o.id, o.tl); try { await edRemember(o.tl); } catch (e) { console.warn('export check memory:', e.message); } const j = queue.find((x) => x.id === o.id); if (!j) throw new Error('job not found'); j.opts = { ...j.opts, resumeEdit: true, reopenEdit: false }; Object.assign(j, { status: 'queued', msg: 'Edited — rendering', session: SESSION }); autoRun = true; broadcast(true); pump(); return queueView(); },
  // ---- Shorts ----
  'shorts:suggest': (o) => shortsLib.suggest(vDir(o.dir), Number(o.len) || 45),
  'shorts:list': (dir) => shortsLib.listShorts(vDir(dir)).map((f) => ({ name: f, url: `av://videos/${encodeURIComponent(path.basename(dir))}/shorts/${encodeURIComponent(f)}?${Date.now()}` })),
  'shorts:make': async (o, e) => { const busy = (i, label = 'Cutting and framing 9:16…') => e.sender.send('busy', { title: 'Making the Short', label, i, n: 100 }); busy(0);
    try { await makeShortFor(vDir(o.dir), { start: Number(o.start) || 0, dur: o.whole ? 0 : Math.max(5, Number(o.dur) || 45) /* v1.56.12 no 60 s cap: a 9:16 part can be any length */, mode: o.mode, focus: Number(o.focus ?? 0.5), subs: o.subs !== false, title: o.title || '' }, (p, lb) => busy(Math.round(p * 100), lb)); }
    finally { e.sender.send('busy', null); } return H['shorts:list'](o.dir); },
  'shorts:open': (dir) => { const d = path.join(vDir(dir), 'shorts'); fs.mkdirSync(d, { recursive: true }); return shell.openPath(d); },
  // ---- YouTube kit ----
  'yt:texts': (dir) => yt.loadTexts(vDir(dir)),
  'yt:write': async (o, e) => { const chain = await buildChain(o.ai); if (!chain.length) throw new Error('Add a story AI key in Settings first.'); let lang = 'hinglish'; try { lang = JSON.parse(fs.readFileSync(path.join(vDir(o.dir), 'subtitles.json'), 'utf8')).style?.lang || lang; } catch {}
    return yt.writeTexts({ folder: vDir(o.dir), chain, language: lang, onLog: (m) => e.sender.send('busy', { title: 'YouTube texts', label: m }) }); },
  'yt:saveTexts': (o) => yt.saveTexts(vDir(o.dir), o.texts),
  'yt:chapters': (dir) => yt.chapters(vDir(dir)),
  'yt:moments': (dir) => yt.thumbMoments(vDir(dir)),
  'yt:info': (dir) => { try { const T = JSON.parse(fs.readFileSync(path.join(vDir(dir), 'timeline.json'), 'utf8')); return { bean: !!T.bean }; } catch { return { bean: false }; } }, /* v1.54.62 chalk videos get a chalk thumbnail */
  'yt:frame': async (o) => { await yt.grabFrame(ffmpegPath, vDir(o.dir), Number(o.t) || 0); return `av://videos/${encodeURIComponent(path.basename(o.dir))}/thumb_frame.jpg?${Date.now()}`; },
  'yt:saveThumb': (o) => { const f = path.join(vDir(o.dir), 'thumbnail.jpg'); fs.writeFileSync(f, Buffer.from(String(o.dataUrl).split(',')[1], 'base64')); return { ok: true, file: f }; },
  'yt:thumbUrl': (dir) => (fs.existsSync(path.join(vDir(dir), 'thumbnail.jpg')) ? `av://videos/${encodeURIComponent(path.basename(dir))}/thumbnail.jpg?${Date.now()}` : null),
  'yt:status': () => { const y = readSettings().youtube || {}; return { hasClient: !!(y.clientId && dec(y.secret)), clientId: y.clientId || '', connected: !!dec(y.token), channel: y.channel || '' }; },
  'yt:setClient': (o) => { const s = readSettings(); s.youtube = { ...(s.youtube || {}), clientId: String(o.clientId || '').trim(), secret: enc(String(o.clientSecret || '').trim()) }; writeSettings(s); return H['yt:status'](); },
  'yt:connect': async () => { const s = readSettings(); const y = s.youtube || {}; if (!y.clientId || !dec(y.secret)) throw new Error('Save your OAuth Client ID and Client secret first.');
    const r = await yt.connect({ clientId: y.clientId, clientSecret: dec(y.secret), openUrl: (u) => shell.openExternal(u) }); let channel = ''; try { channel = await yt.channelName(r.accessToken); } catch {}
    const s2 = readSettings(); s2.youtube = { ...(s2.youtube || {}), token: enc(r.refreshToken), channel }; writeSettings(s2); return H['yt:status'](); },
  'yt:disconnect': () => { const s = readSettings(); if (s.youtube) { delete s.youtube.token; delete s.youtube.channel; } writeSettings(s); return H['yt:status'](); },
  'yt:upload': async (o, e) => { const y = readSettings().youtube || {}; if (!dec(y.token)) throw new Error('Connect your YouTube channel in Settings → YouTube first.'); const folder = vDir(o.dir);
    const token = await yt.accessToken({ clientId: y.clientId, clientSecret: dec(y.secret), refreshToken: dec(y.token) }); e.sender.send('busy', { title: 'Uploading to YouTube', label: 'Uploading…', i: 0, n: 100 });
    const vm = vertMain(folder); let meta = o.meta || {}; if (vm) { let dur = 0; try { dur = Number(JSON.parse(fs.readFileSync(path.join(folder, 'timeline.json'), 'utf8')).duration) || 0; } catch {} /* v1.56.11 a tall video of 3 min or less is a YouTube Short: say so in the title / description / tags */
      if (dur && dur <= 180) { const t0 = String(meta.title || 'Video'); meta = { ...meta, title: /#shorts/i.test(t0) ? t0 : (t0.slice(0, 91) + ' #shorts'), description: /#shorts/i.test(meta.description || '') ? meta.description : `${meta.description || ''}\n\n#shorts`.trim(), tags: [...new Set([...(meta.tags || []), 'shorts'])] }; } }
    try { const r = await yt.upload({ token, file: vm || path.join(folder, 'final.mp4'), meta, onProgress: (p) => e.sender.send('busy', { title: 'Uploading to YouTube', label: `Uploading ${Math.round(p * 100)}%`, i: Math.round(p * 100), n: 100 }) });
      let thumb = null; const jpg = path.join(folder, 'thumbnail.jpg'); if (o.thumb !== false && fs.existsSync(jpg)) { try { await yt.setThumbnail({ token, videoId: r.id, jpg }); thumb = 'set'; } catch (err) { thumb = err.message; } }
      const info = { id: r.id, url: `https://youtu.be/${r.id}`, at: new Date().toISOString(), publishAt: o.meta.publishAt || null, privacy: o.meta.publishAt ? 'scheduled' : o.meta.privacy, thumb }; fs.writeFileSync(path.join(folder, 'youtube_uploaded.json'), JSON.stringify(info, null, 2)); return info; }
    finally { e.sender.send('busy', null); } },
  'yt:open': (url) => shell.openExternal(String(url).startsWith('https://') ? url : 'https://youtube.com'),
  // ---- music & sound library ----
  'story:checkScript': async (text) => { const m = await import('../pipeline/scriptparse.mjs'); return { looks: m.looksLikeScript(text), ...m.scriptSummary(text) }; },
  // v1.26 props: your PNG pictures (chair, table, bed…) to place in scenes
  'props:list': () => { const d = path.join(PUBLIC, 'props'); fs.mkdirSync(d, { recursive: true }); return fs.readdirSync(d).filter((f) => /\.(png|webp|gif|jpe?g)$/i.test(f)).map((f) => ({ id: f, file: 'props/' + f, name: f.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '), url: 'av://data/props/' + encodeURIComponent(f) })); },
  'props:import': async (o, e) => { const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { title: 'Pictures to place in scenes (PNG with a transparent background looks best)', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Pictures', extensions: ['png', 'webp', 'gif', 'jpg', 'jpeg'] }] }); const d = path.join(PUBLIC, 'props'); fs.mkdirSync(d, { recursive: true });
    if (!r.canceled) for (const f of r.filePaths) { const ext = path.extname(f).toLowerCase(); let base = path.basename(f, ext).replace(/[^\w\-]+/g, '_').slice(0, 40) || 'prop', n = base, k = 1; while (fs.existsSync(path.join(d, n + ext))) n = `${base}_${++k}`; fs.copyFileSync(f, path.join(d, n + ext)); } return H['props:list'](); },
  'props:delete': (id) => { const f = path.join(PUBLIC, 'props', path.basename(String(id))); if (fs.existsSync(f)) fs.rmSync(f); return H['props:list'](); },
  // v1.26 Manual Studio: a story you build yourself — scenes, backgrounds, characters — opened straight in the timeline editor
  'manual:create': async (o) => { const scenes = (o.scenes || []).filter((s) => s.chars?.length || s.background || s.location); if (!scenes.length) throw new Error('Add at least one scene');
    const ids = [...new Set(scenes.flatMap((s) => s.chars || []))]; const cast = castLib.getCast(ids).map(castLib.toStoryChar); const used = new Set(); const idOf = {};
    for (const [i, c] of cast.entries()) { let id = c.id || 'c' + i, k = 1; while (used.has(id)) id = `${c.id}${++k}`; used.add(id); idOf[ids[i]] = id; c.id = id; }
    // v1.49 3D project with your own picture backgrounds: 3D characters act in front of the pictures (the 2D-stage engine with 3D people)
    const pics = !['cartoon2d', 'flat2d', 'bean2d', 'stick2d', 'stick2d2'].includes(o.style) && scenes.some((s) => String(s.location || '').startsWith('bg:'));
    if (pics) { o = { ...o, style: 'cartoon2d' }; for (const s of scenes) if (String(s.location || '').startsWith('bg:')) { s.background = s.location.slice(3); } else s.background = ''; }
    const stage = ['cartoon2d', 'flat2d', 'bean2d', 'stick2d', 'stick2d2'].includes(o.style);
    const story = { title: o.title || 'My film', logline: '', moral: '', characters: cast, manual: true,
      scenes: scenes.map((s, i) => ({ ...(stage ? { background: s.background || '', ...(pics && !s.background ? { location: s.location || 'street' } : {}) } : { location: s.location || 'street' }), time_of_day: s.time || 'day', weather: s.weather || 'none', present: (s.chars || []).map((x) => idOf[x]).filter(Boolean), summary: s.title || `Scene ${i + 1}`, seconds: Number(s.seconds) || 10,
        beats: [{ type: 'shot', camera: 'wide', seconds: Math.max(3, Math.min(600, Number(s.seconds) || 10)), manual: true, text: s.title || '' }] })) };
    return H['queue:add']({ manualStory: story, category: o.category || 'drama', minutes: Math.max(0.5, scenes.reduce((a, s) => a + (Number(s.seconds) || 10), 0) / 60), count: 1, style: o.style, look: o.look || 'auto', subs: 'auto', subsOn: o.subsOn !== false, language: o.language || 'hinglish', edit: true, review: false, start: true, autoCamOff: true, ...(['16:9', '9:16', 'both'].includes(o.shape) ? { shape: o.shape } : {}) }); },
  'sounds:list': () => sounds.listSounds(),
  'sounds:import': async (o, e) => { const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Music / sound', extensions: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac'] }] }); if (r.canceled) return sounds.listSounds();
    for (const f of r.filePaths) await sounds.importSound(ffmpegPath, f, { kind: o?.kind }); return sounds.listSounds(); },
  'sounds:update': (o) => sounds.updateSound(o.id, o.patch),
  'sounds:delete': (id) => sounds.deleteSound(id),
  // ---- scene templates (staging saved from the editor) ----
  // v1.27 your own voice for a line: recorded with the microphone (base64 audio) or an audio file → mono 24 kHz WAV in the job folder
  'voice:record': async (o, e) => { const d = path.join(edWork(o.id), 'recs'); fs.mkdirSync(d, { recursive: true }); const key = String(o.key || 'line').replace(/[^\w-]+/g, '_'); let src = null;
    if (o.data) { src = path.join(d, key + '_' + Date.now() + '.webm'); fs.writeFileSync(src, Buffer.from(String(o.data), 'base64')); }
    else { const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { title: 'Your voice for this line', properties: ['openFile'], filters: [{ name: 'Audio', extensions: ['wav', 'mp3', 'm4a', 'ogg', 'webm', 'aac', 'flac', 'opus'] }] }); if (r.canceled || !r.filePaths[0]) return null; src = r.filePaths[0]; }
    const out = path.join(d, key + '_' + Date.now() + '.wav'); await ffmpeg(['-v', 'error', '-y', '-i', src, '-ac', '1', '-ar', '24000', '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,apad=pad_dur=0.15', '-c:a', 'pcm_s16le', out]);
    if (o.data) fs.rmSync(src, { force: true }); return { file: out, url: 'file://' + out }; },
  // v1.28 PNG character pictures (whole body or parts) → data/puppets/<folder>/
  'puppet:pick': async (o, e) => { let src = o?.src && process.argv.includes('--v128') ? o.src : null; if (!src) { const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { title: 'Picture for: ' + (o?.part || 'part') + ' (PNG with a transparent background looks best)', properties: ['openFile'], filters: [{ name: 'Pictures', extensions: ['png', 'webp', 'gif', 'jpg', 'jpeg'] }] }); if (r.canceled || !r.filePaths[0]) return null; src = r.filePaths[0]; }
    const folder = String(o?.folder || 'x').replace(/[^\w-]+/g, '_'); const dir = path.join(PUBLIC, 'puppets', folder); fs.mkdirSync(dir, { recursive: true }); const name = String(o?.part || 'part').replace(/[^\w-]+/g, '_') + '_' + Date.now() + path.extname(src).toLowerCase(); fs.copyFileSync(src, path.join(dir, name));
    const rel = `puppets/${folder}/${name}`; return { file: rel, url: 'av://data/' + rel }; },
  // 🪄 AI Character Maker: a full-body cartoon on white (free painter without a key, or Gemini with your key); the app cuts the white away and saves a one-picture puppet
  'charai:make': async (o = {}) => { const ST = { desi: 'Indian desi 2D cartoon character in the style of a modern Indian kids TV cartoon, bold clean dark outlines, flat bright colours, soft simple cel shading, big expressive eyes, friendly face', flat: 'flat vector 2D explainer character, minimal clean geometric shapes, flat colours, no outlines', chibi: 'cute chibi 2D cartoon character, big head small body, clean outlines, flat colours', comic: 'comic book 2D cartoon character, bold ink outlines, flat colours, slightly exaggerated proportions', anime: '2D anime style character, clean line art, cel shading', painted: 'semi-realistic 2D animated movie character, painted cel shading, clean outlines' };
    const who = [o.age && o.age !== 'any' ? { child: 'a child', young: 'a young', adult: 'an adult', old: 'an old' }[o.age] : '', o.gender && o.gender !== 'any' ? (o.gender === 'female' ? (o.age === 'child' ? 'girl' : 'woman') : (o.age === 'child' ? 'boy' : 'man')) : ''].filter(Boolean).join(' ');
    const prompt = `${ST[o.style] || ST.desi}. ${who ? who + ', ' : ''}${String(o.prompt || 'a friendly person').slice(0, 600)}. Full body from the top of the head to the shoes, standing straight, facing the viewer, front view, arms relaxed down at the sides, both feet visible, centered, alone, isolated on a plain pure white background, nothing behind the character, no floor, no shadow, no text, no watermark, no frame.`;
    const seed = Number(o.seed) || Math.floor(Math.random() * 1e6); const key = getKey(); let img = null, err = null; const order = o.engine === 'gemini' ? ['gemini', 'free'] : ['free', ...(key ? ['gemini'] : [])];
    for (const pt of order) { try { img = pt === 'gemini' ? (key ? await ai.makeImage(key, prompt, { aspect: '9:16' }) : null) : await ai.makeImageFree(prompt, { seed, width: 768, height: 1344 }); if (img) break; } catch (e) { err = e; } }
    if (!img) throw new Error((order[0] === 'gemini' && !key ? 'No Gemini key saved (Settings) — use the free painter. ' : '') + (err?.message || 'no picture')); return { dataUrl: `data:${img.mime};base64,${img.b64}`, model: img.model, seed, prompt }; },
  'charai:import': async (_o, e) => { const r = process.env.AV_CMK_FILES ? { canceled: false, filePaths: process.env.AV_CMK_FILES.split('|') } : await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { title: 'Character pictures (full body, white or transparent background)', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] }); if (r.canceled) return [];
    return r.filePaths.slice(0, 40).filter((f) => fs.statSync(f).size < 20e6).map((f) => { const ext = path.extname(f).slice(1).toLowerCase(); return { name: path.basename(f, path.extname(f)).replace(/[_-]+/g, ' ').slice(0, 30), dataUrl: `data:image/${ext === 'jpg' ? 'jpeg' : ext};base64,${fs.readFileSync(f).toString('base64')}` }; }); },
  'charai:save': (o = {}) => { const m = /^data:image\/png;base64,(.+)$/.exec(String(o.png || '')); if (!m) throw new Error('no picture'); const folder = 'ai_' + Date.now().toString(36); const dir = path.join(PUBLIC, 'puppets', folder); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'single.png'), Buffer.from(m[1], 'base64'));
    return castLib.createCast({ name: String(o.name || 'New character').slice(0, 40), gender: o.gender === 'female' ? 'female' : 'male', age: ['child', 'young', 'adult', 'old'].includes(o.age) ? o.age : 'adult', role: String(o.role || '').slice(0, 40), ...(o.voice ? { voice: o.voice } : {}), puppet: { mode: 'single', files: { single: `puppets/${folder}/single.png` }, ai: { prompt: String(o.prompt || '').slice(0, 600), style: o.style || 'desi' } } }); },
  'poselib:list': () => { try { return JSON.parse(fs.readFileSync(path.join(STATE, 'my_poses.json'), 'utf8')); } catch { return []; } },
  'poselib:save': (p) => { const l = H['poselib:list']().filter((x) => x.name !== p.name); l.push({ name: String(p.name || 'My pose').slice(0, 60), pose: p.pose || {}, ...(Array.isArray(p.clip) ? { clip: p.clip } : {}), saved: new Date().toISOString() }); fs.writeFileSync(path.join(STATE, 'my_poses.json'), JSON.stringify(l, null, 2)); return l; },
  'poselib:delete': (name) => { const l = H['poselib:list']().filter((x) => x.name !== name); fs.writeFileSync(path.join(STATE, 'my_poses.json'), JSON.stringify(l, null, 2)); return l; },
  'tpl:list': () => { try { return JSON.parse(fs.readFileSync(path.join(STATE, 'scene_templates.json'), 'utf8')); } catch { return []; } },
  'tpl:save': (t) => { const l = H['tpl:list']().filter((x) => x.name !== t.name); l.push({ ...t, saved: new Date().toISOString() }); fs.writeFileSync(path.join(STATE, 'scene_templates.json'), JSON.stringify(l, null, 2)); return l; },
  'look:list': () => { try { return JSON.parse(fs.readFileSync(path.join(STATE, 'look_library.json'), 'utf8')); } catch { return []; } }, /* v1.68.2 saved looks (clothes sets) to use on anyone */
  'look:save': (o) => { const l = H['look:list']().filter((x) => x.name !== o.name); l.unshift({ name: String(o.name || 'Look').slice(0, 60), look: o.look || {}, saved: new Date().toISOString() }); fs.writeFileSync(path.join(STATE, 'look_library.json'), JSON.stringify(l.slice(0, 300), null, 2)); return l.slice(0, 300); },
  'look:delete': (name) => { const l = H['look:list']().filter((x) => x.name !== name); fs.writeFileSync(path.join(STATE, 'look_library.json'), JSON.stringify(l, null, 2)); return l; },
  'tpl:delete': (name) => { const l = H['tpl:list']().filter((x) => x.name !== name); fs.writeFileSync(path.join(STATE, 'scene_templates.json'), JSON.stringify(l, null, 2)); return l; },
  // ---- ElevenLabs (paid voices, optional) ----
  'eleven:get': () => { syncEleven(); const e = readSettings().eleven || {}; return { hasKey: !!dec(e.key || {}), voices: e.voices || [] }; },
  'eleven:set': async (o) => { const s = readSettings(); s.eleven = { ...(s.eleven || {}), ...(o.key !== undefined ? { key: enc(String(o.key).trim()) } : {}) }; writeSettings(s); return H['eleven:get'](); },
  'eleven:voices': async () => { const s = readSettings(); const k = dec(s.eleven?.key || {}); if (!k) throw new Error('Save your ElevenLabs API key first.');
    const r = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': k } }); if (!r.ok) throw new Error('ElevenLabs: ' + (await r.text()).slice(0, 200)); const j = await r.json();
    s.eleven.voices = (j.voices || []).map((v) => ({ id: v.voice_id, name: v.name, gender: v.labels?.gender === 'female' ? 'female' : 'male' })); writeSettings(s); return H['eleven:get'](); },
  'brand:get': () => ({ ...brandLib.getBrand(), active: brandLib.brandActive() }),
  'brand:set': (o) => brandLib.setBrand(o),
  'brand:file': async (kind, e) => { const pic = kind === 'logo'; const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: ['openFile'], filters: [{ name: pic ? 'Logo picture (PNG with transparency is best)' : 'Video or picture', extensions: pic ? ['png', 'jpg', 'jpeg', 'webp'] : ['mp4', 'mov', 'webm', 'mkv', 'png', 'jpg', 'jpeg'] }] }); if (r.canceled) return brandLib.getBrand(); return brandLib.importBrandFile(kind, r.filePaths[0]); },
  'brand:clear': (kind) => brandLib.setBrand({ [kind]: null }),
  'genre:add': (o) => { const key = saveCategory(o); return { key, categories: CATEGORIES }; },
  'genre:delete': (key) => { deleteCategory(key); return CATEGORIES; },
  'review:get': (id) => { const j = queue.find((x) => x.id === id); if (!j?.plan) throw new Error('No plan for this job');
    const style = j.opts.style; const tag = style === 'bean2d' ? 'bean' : (style === 'flat2d' || style === 'stick2d' || style === 'stick2d2') ? 'flat' : null;
    const list = bgs.listBackgrounds().map((b) => ({ id: b.id, name: b.name, tag: (b.tags || []).includes('bean') ? 'bean' : (b.tags || []).includes('flat') ? 'flat' : null, url: 'av://data/' + b.file.split('/').map(encodeURIComponent).join('/') }));
    return { plan: j.plan, backgrounds: list.filter((b) => b.tag === tag).concat(list.filter((b) => b.tag !== tag)), cast: castLib.listCast(), canPaint: ['bean2d', 'flat2d', 'cartoon2d', 'stick2d', 'stick2d2'].includes(style) }; },
  'review:approve': (o) => { const j = queue.find((x) => x.id === o.id); if (!j?.story) throw new Error('No plan for this job');
    const story = review.applyPlan(j.story, o.edits || {}); const paint = story.scenes.some((sc) => /^new\s*:/i.test(sc.background || ''));
    j.opts = { ...j.opts, storyJson: story, approved: true, ...(paint ? { bgMode: 'new' } : {}) }; Object.assign(j, { status: 'queued', msg: 'Plan approved — making the video', plan: null, story: null, session: SESSION });
    if (o.start !== false) autoRun = true; broadcast(true); pump(); return queueView(); },
  'topics:find': async (o, e) => { const chain = await buildChain(o.storyAI); if (!chain.length && o.mode !== 'real') return { ok: false, msg: 'Add a story AI key (Gemini or the free Groq) in Settings → Story AI first.' };
    try { const topics = await findTopics({ category: o.category, mode: o.mode, chain, language: o.language, series: !!o.series, extra: o.extra || '', onLog: (m) => { try { e.sender.send('topics:log', m); } catch {} } }); return { ok: true, topics }; } catch (err) { return { ok: false, msg: err.message }; } },
  'cast:list': () => castLib.listCast(),
  'cast:update': (o) => castLib.updateCast(o.id, o.patch),
  'cast:delete': (id) => { castLib.deleteCast(id); return castLib.listCast(); },
  'cast:create': (o) => castLib.createCast(o || {}), 'cast:duplicate': (id) => castLib.duplicateCast(id), 'cast:generate': (o) => castLib.generateCast(o || {}), 'cast:random': (o) => castLib.randomLook({ ...(o || {}), seed: Date.now() + Math.floor(Math.random() * 1e9) }),
  'series:list': () => seriesLib.listSeries(),
  'series:get': (id) => { const s = seriesLib.getSeries(id); return { ...s, castFull: castLib.getCast(s.cast) }; },
  'series:update': (o) => seriesLib.updateSeries(o.id, o.patch),
  'series:delete': (id) => { seriesLib.deleteSeries(id); return seriesLib.listSeries(); },
  'voices:english': async (_o, e) => { try { await ensureEnglish((p) => e.sender.send('setup:progress', p)); return { ok: englishReady() }; } catch (err) { return { ok: false, msg: err.message }; } },
  estimate: (o) => { const e = estimate({ style: o.style, minutes: Number(o.minutes) || 1, renderer: readSettings().renderer }); return { ...e, totalText: fmt(e.total), partsText: Object.fromEntries(Object.entries(e.parts).map(([k, v]) => [k, fmt(v)])) }; },
  'settings:get': () => publicSettings(),
  'settings:set': (s) => { const cur = readSettings(); if (s.key !== undefined) setKey(s.key); const next = readSettings(); for (const k of ['model', 'renderer', 'concurrency', 'shape']) if (s[k] !== undefined) next[k] = s[k]; writeSettings(next); void cur; return publicSettings(); },
  'ai:get': () => aiView(),
  'ai:set': (o) => { const a = aiConf(); const c = (a.providers[o.provider] ||= {});
    if (o.key !== undefined) { delete c.keyEnc; delete c.keyPlain; Object.assign(c, enc(String(o.key).trim())); }
    if (o.model !== undefined) c.model = o.model; if (o.baseUrl !== undefined) c.baseUrl = o.baseUrl;
    if (o.primary) a.primary = o.provider; if (o.fallback !== undefined) a.fallback = !!o.fallback; saveAi(a); return aiView(); },
  'ai:models': async (name) => { const c = aiConf().providers[name] || {}; const k = dec(c); if (!k) return { ok: false, msg: 'Save a key first', ids: [] };
    try { const ids = ai.rankModels(name, await ai.listModels({ provider: name, key: k, baseUrl: c.baseUrl })); return { ok: true, ids }; } catch (e) { return { ok: false, msg: e.message, ids: [] }; } },
  'ai:test': async (name) => { const c = aiConf().providers[name] || {}; const k = dec(c); if (!k) return { ok: false, msg: 'No key saved' };
    let model = c.model; if (!model) { try { model = ai.defaultModel(name, await ai.listModels({ provider: name, key: k, baseUrl: c.baseUrl })); } catch (e) { return { ok: false, msg: 'Key rejected: ' + e.message }; } }
    try { const t = await ai.chat({ provider: name, key: k, model, baseUrl: c.baseUrl }, { user: 'Reply with this JSON only: {"ok": true}', temperature: 0, maxTokens: 50 }); ai.parseJSON(t); return { ok: true, msg: `✓ ${model} works` }; }
    catch (e) { const q = e.status === 429 && /quota|billing|credit/i.test(e.message); return { ok: false, msg: `✗ ${model}: ${e.message.replace(/For more information.*$/, '').slice(0, 220)}${q ? ' → no quota left on this key today; pick another provider/model or wait for the reset.' : ''}` }; } },
  'story:prompt': async (o) => { const ctx = { language: o.language || 'hinglish', plan: { lead: o.leadId || null, mains: Number(o.mains) || 0 }, fixed: [...(o.seriesId ? seriesLib.seriesContext(o.seriesId).characters : []), ...castLib.getCast([...(o.leadId ? [o.leadId] : []), ...(o.castIds || [])]).map(castLib.toStoryChar)], series: o.seriesId ? seriesLib.seriesContext(o.seriesId) : o.format === 'series' ? { episode: 1, title: o.seriesTitle || o.topics?.[0]?.title || 'New series', logline: '', previous: [], lastEnding: '' } : null, bgMode: o.bgMode === 'new' ? 'new' : 'existing' };
    if (o.topics?.length) o.idea = topicIdea(o.topics[0]) + (o.idea ? ' ' + o.idea : '');
    return H._prompt(o, ctx); },
  _prompt: async (o, ctx) => o.myStory ? (await import('../pipeline/story.mjs')).buildAdaptPrompt({ ...ctx, text: o.myStory, category: o.category, backgrounds: (o.style === 'cartoon2d' || o.style === 'flat2d' || o.style === 'bean2d' || o.style === 'stick2d' || o.style === 'stick2d2') ? ((l) => { const want = o.style === 'bean2d' ? 'bean' : (o.style === 'flat2d' || o.style === 'stick2d' || o.style === 'stick2d2') ? 'flat' : null; const m = l.filter((b) => ((b.tags || []).includes('bean') ? 'bean' : (b.tags || []).includes('flat') ? 'flat' : null) === want); return m.length ? m : l; })(bgs.listBackgrounds()).map((b) => ({ id: b.id, name: b.name, place: b.place, time: b.time, tags: b.tags, marks: [...new Set((b.seats || []).map((m) => m.type || 'seat'))] })) : [], actors: lib.actorsFor((o.style === 'cartoon2d' || o.style === 'flat2d' || o.style === 'bean2d' || o.style === 'stick2d' || o.style === 'stick2d2') ? 'toon' : o.style || 'toon').map((a) => ({ id: a.id, gender: a.gender, age: a.age, tags: a.tags })) }) : (await import('../pipeline/story.mjs')).buildPastePrompt({ ...ctx, category: o.category, minutes: Number(o.minutes) || 1, idea: o.idea || '', chars: o.chars || 'auto', backgrounds: (o.style === 'cartoon2d' || o.style === 'flat2d' || o.style === 'bean2d' || o.style === 'stick2d' || o.style === 'stick2d2') ? ((l) => { const want = o.style === 'bean2d' ? 'bean' : (o.style === 'flat2d' || o.style === 'stick2d' || o.style === 'stick2d2') ? 'flat' : null; const m = l.filter((b) => ((b.tags || []).includes('bean') ? 'bean' : (b.tags || []).includes('flat') ? 'flat' : null) === want); return m.length ? m : l; })(bgs.listBackgrounds()).map((b) => ({ id: b.id, name: b.name, place: b.place, time: b.time, tags: b.tags, marks: [...new Set((b.seats || []).map((m) => m.type || 'seat'))] })) : [], actors: lib.actorsFor((o.style === 'cartoon2d' || o.style === 'flat2d' || o.style === 'bean2d' || o.style === 'stick2d' || o.style === 'stick2d2') ? 'toon' : o.style || 'toon').map((a) => ({ id: a.id, gender: a.gender, age: a.age, tags: a.tags })) }),
  'story:parse': async (o) => { try { const st = (await import('../pipeline/story.mjs')).parsePastedStory(o.text, Number(o.minutes) || 1); return { ok: true, title: st.title, scenes: st.scenes.length, lines: st.scenes.reduce((n, sc) => n + sc.beats.filter((b) => b.type === 'line').length, 0), chars: st.characters.map((c) => c.name).join(', ') }; } catch (e) { return { ok: false, msg: e.message }; } },
  'setup:status': () => setupStatus(),
  // v1.40 dashboard: is everything ready to make videos? (each problem has a fix button)
  'health:check': async () => { const out = []; const st = setupStatus(); out.push({ label: 'Voice models & engine files', ok: st.done, hint: st.done ? '' : 'missing: ' + st.missing.slice(0, 3).join(', '), fix: 'setup', fixLabel: 'Download' });
    let voiceOk = false, vhint = ''; try { const v = tts.allVoices(); if (!v.length) vhint = 'no voice installed'; else { const f = path.join(STATE, 'health_voice.wav'); await tts.sampleVoice(v[0].id, 'namaste', f); voiceOk = fs.existsSync(f) && fs.statSync(f).size > 1000; fs.rmSync(f, { force: true }); } } catch (e) { vhint = String(e.message || e).slice(0, 220); }
    out.push({ label: 'Voice engine speaks (Piper test)', ok: voiceOk, hint: vhint, fix: 'setup', fixLabel: 'Repair' });
    out.push({ label: 'Voices', ok: tts.allVoices().length > 0, hint: 'no voices — download them', fix: 'setup', fixLabel: 'Download' });
    const nCast = castLib.listCast().length, nModels = lib.listCharacters().length; out.push({ label: 'Character library', ok: nCast + nModels > 0, hint: 'no characters yet', fix: 'chars', fixLabel: 'Open' });
    out.push({ label: 'Background library', ok: bgs.listBackgrounds().length > 0, hint: 'no backgrounds yet', fix: 'bgs', fixLabel: 'Open' });
    out.push({ label: 'Video encoder (ffmpeg)', ok: !!ffmpegPath && fs.existsSync(ffmpegPath), hint: 'ffmpeg missing — reinstall the app' });
    const ps = publicSettings(); out.push({ label: 'AI connection (optional)', ok: !!ps.hasKey, warn: true, hint: 'no key — free mode works, AI stories need a key', fix: 'settings', fixLabel: 'Add key' });
    return out; },
  'setup:run': async (_o, e) => runSetup((p) => e.sender.send('setup:progress', p)),
  'queue:get': () => queueView(),
  'queue:add': async (o) => { const n = Math.max(1, Math.min(20, Number(o.count) || 1)); const ideas = String(o.idea || '').split('\n').map((x) => x.trim()).filter(Boolean);
    let storyJson = o.manualStory ? JSON.parse(JSON.stringify(o.manualStory)) : null; if (!storyJson && o.pasted) { storyJson = (await import('../pipeline/story.mjs')).parsePastedStory(o.pasted, Number(o.minutes) || 1); }
    let seriesId = o.seriesId || null; const topics = Array.isArray(o.topics) ? o.topics : [];
    if (o.format === 'series' && !seriesId) seriesId = seriesLib.createSeries({ title: o.seriesTitle || topics[0]?.title || ideas[0] || storyJson?.title || 'My series', category: o.category, style: o.style, language: o.language, bgMode: o.bgMode, subsOn: o.subsOn, topic: topics[0] || null }).id;
    const ideaOf = (i) => (topics.length ? topicIdea(topics[o.format === 'series' ? Math.min(i, topics.length - 1) : i] || topics[0]) + (o.idea && i === 0 ? ' ' + o.idea : '') : null);
    const count = o.format !== 'series' && topics.length ? topics.length : n;
    for (let i = 0; i < (storyJson || o.myStory ? 1 : count); i++) { const opts = { ...(o.autoCamOff ? { autoCamOff: true } : {}), shape: ['16:9', '9:16', 'both'].includes(o.shape) ? o.shape : ['16:9', '9:16', 'both'].includes(readSettings().shape) ? readSettings().shape : '16:9', /* v1.54.65 video shape: the choice on the form, else the last one used */ language: o.language || 'hinglish', subsOn: o.subsOn, bgMode: o.bgMode || 'existing', castIds: Array.isArray(o.castIds) ? o.castIds : [], leadId: o.leadId || null, mains: Number(o.mains) || 0, castPlan: Array.isArray(o.castPlan) ? o.castPlan : null, review: !!o.review, edit: !!o.edit, musicLib: !!o.musicLib || o.bgMusic === 'lib', bgMusic: o.bgMusic || (o.musicLib ? 'lib' : 'none'), brand: o.brand !== false && brandLib.brandActive() ? brandLib.getBrand() : null, planTitle: o.planTitle || '', planLogline: o.planLogline || '', seriesId, format: o.format || 'single', category: o.category, idea: storyJson ? storyJson.title : (o.format === 'series' && topics.length && i > 0 ? (ideas[i] || '') : ideaOf(i) ?? ideas[i] ?? (n > 1 ? '' : o.idea || '')), minutes: Number(o.minutes) || 1, style: o.style, look: o.look, subs: o.subs === 'mine' ? (readSettings().subStyle ? 'classic' : 'auto') : o.subs, subStyle: o.subs === 'mine' ? readSettings().subStyle || null : null, demo: !!o.demo, ...(o.demo && /^demo-[a-z0-9-]+\.json$/.test(o.demoFile || '') ? { demoFile: o.demoFile } : {}), storyJson, storyAI: o.storyAI || 'auto', restore: o.restore || null, chars: o.chars || 'auto', myStory: storyJson ? '' : o.myStory || '', myStoryMode: ['script', 'ai'].includes(o.myStoryMode) ? o.myStoryMode : 'auto' };
      const est = estimate({ style: opts.style, minutes: opts.minutes, renderer: readSettings().renderer });
      queue.push({ id: newJobId(o.category) + (count > 1 ? `_${i + 1}` : ''), title: seriesId ? `${seriesLib.getSeries(seriesId).title} · episode ${seriesLib.getSeries(seriesId).episodes.length + 1 + i}` : undefined, opts, status: 'queued', progress: 0, estimate: est, created: Date.now(), msg: 'Queued', session: SESSION }); }
    if (typeof o.prep === 'function') o.prep(queue[queue.length - 1]);
    if (o.start) autoRun = true; broadcast(true); pump(); return queueView(); },
  'queue:start': () => { autoRun = true; pump(); broadcast(true); return queueView(); },
  'queue:pause': () => { autoRun = false; broadcast(true); return queueView(); },
  'queue:cancel': (id) => { const j = queue.find((x) => x.id === id); if (j && j === running) { abort?.abort(); j.cancelled = true; Object.assign(j, { status: 'cancelled', error: 'Cancelled', msg: 'Cancelled' }); if (j.stages) for (const k of STAGES) if (j.stages[k].state === 'active' || j.stages[k].state === 'todo') j.stages[k].state = j.stages[k].state === 'active' ? 'failed' : 'todo'; const a0 = abort; setTimeout(() => { if (running === j && abort === a0) { running = null; abort = null; broadcast(true); pump(); } }, 5000); /* v1.54.4 a step that cannot stop at once (AI story, voices) is left to finish in the background; its result is thrown away */ } else if (j) j.status = 'cancelled'; broadcast(true); return queueView(); },
  // v1.54.12 ✏️ a video that failed (or was cancelled) → back into the editor: with your editor changes if it had them, else from its story (no new AI story)
  'queue:toEditor': (id) => { const j = queue.find((x) => x.id === id); if (!j || j === running) return queueView(); const work = edWork(id);
    if (fs.existsSync(path.join(work, 'edit_timeline.json')) && fs.existsSync(path.join(work, 'story.json'))) j.opts = { ...j.opts, resumeEdit: true, reopenEdit: true };
    else if (fs.existsSync(path.join(work, 'story.json'))) { const { resumeEdit, reopenEdit, ...rest } = j.opts; j.opts = { ...rest, storyJson: JSON.parse(fs.readFileSync(path.join(work, 'story.json'), 'utf8')), edit: true, review: false, fresh: true }; }
    else throw new Error('This video has no saved story yet — press Retry instead.');
    Object.assign(j, { status: 'queued', progress: 0, error: null, msg: 'Opening in the editor…', retryAt: null, autoRetries: 0, session: SESSION, openWhenReady: true }); autoRun = true; broadcast(true); pump(); return queueView(); },
  'queue:retry': (id) => { const j = queue.find((x) => x.id === id); if (j) Object.assign(j, { status: 'queued', progress: 0, error: null, msg: 'Queued', retryAt: null, autoRetries: 0, session: SESSION }); autoRun = true; broadcast(true); pump(); return queueView(); },
  'queue:remove': (id) => { queue = queue.filter((x) => x.id !== id || x === running); broadcast(true); return queueView(); },
  'queue:move': ({ id, dir }) => { const i = queue.findIndex((x) => x.id === id), k = i + dir; if (i >= 0 && k >= 0 && k < queue.length) [queue[i], queue[k]] = [queue[k], queue[i]]; broadcast(true); return queueView(); },
  'queue:clearDone': () => { queue = queue.filter((x) => !['done', 'cancelled'].includes(x.status)); broadcast(true); return queueView(); },
  'team:status': () => teamView(),
  'team:login': async (o) => { let srv; try { srv = team.decodeServer(o.code || readSettings().team?.code); } catch (e) { return { ok: false, msg: e.message }; }
    const key = String(o.key || '').trim().toUpperCase(); if (!key) return { ok: false, msg: 'Enter your licence key.' };
    try { const r = await team.checkLicense(srv, key, app.getVersion()); const s = readSettings(); s.team = { ...(s.team || {}), code: o.code || s.team?.code };
      s.lic = { ...enc(key), loginAt: new Date(r.now).getTime() + 1000, lastOk: Date.now(), name: r.name }; writeSettings(s); LIC = { ok: true, name: r.name, msg: '', offline: false, pack: r.pack };
      sendAll('team', teamView()); return { ok: true, view: teamView() }; } catch (e) { return { ok: false, msg: e.message }; } },
  'team:logout': () => { logout(''); return teamView(); },
  'team:check': async () => { await licCheck(); return teamView(); },
  'team:sync': async (_o, e) => { if (!LIC.ok) throw new Error('Sign in first.'); return teamSync(e); },
  'team:admin:set': (o) => { const s = readSettings(); const url = String(o.url || '').trim().replace(/\/+$/, ''); const pub = String(o.pub || '').trim();
    if (!(/^https:\/\/.+/.test(url) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) || !pub) throw new Error('Enter the project URL (https://….supabase.co) and the publishable / anon key.');
    s.team = { ...(s.team || {}), code: team.encodeServer(url, pub), adminUrl: url }; if (o.adm) s.team.adm = enc(String(o.adm).trim()); writeSettings(s); return teamView(); },
  'team:admin:clear': () => { const s = readSettings(); if (s.team) { delete s.team.adm; writeSettings(s); } return teamView(); },
  'team:admin:list': async () => { const known = admKeysRead(); return (await team.adminList(teamSrv(), admKey())).map((r) => ({ ...r, key: known[r.key_hash] ? dec(known[r.key_hash]) : null })); },
  'team:admin:create': async (o) => { const k = await team.adminCreate(teamSrv(), admKey(), o.name); const known = admKeysRead(); known[team.hashKey(k)] = enc(k); fs.writeFileSync(ADM_KEYS, JSON.stringify(known)); return k; },
  'team:admin:patch': async (o) => { const patch = o.action === 'block' ? { status: 'blocked' } : o.action === 'unblock' ? { status: 'active' } : o.action === 'reset' ? { device_id: null, device_name: null } : o.action === 'logout' ? { logout_at: new Date().toISOString() } : o.action === 'rename' ? { name: String(o.name || '').slice(0, 60) } : null;
    if (!patch) throw new Error('Unknown action'); await team.adminPatch(teamSrv(), admKey(), o.id, patch); return true; },
  'team:admin:delete': async (id) => { await team.adminDelete(teamSrv(), admKey(), id); return true; },
  'team:admin:publish': async (o, e) => team.publish({ srv: teamSrv(), admKey: admKey(), PUBLIC, note: o?.note || '', onProgress: (i, n, label) => e.sender.send('team:progress', { i, n, label }) }),
  'library:list': () => libraryList(),
  'subs:load': async (dir) => { const S = await import('../pipeline/subs.mjs'); const f = path.join(OUTPUT, path.basename(dir)); let data = null;
    try { data = JSON.parse(fs.readFileSync(path.join(f, 'subtitles.json'), 'utf8')); } catch {}
    if (!data) { const tl = JSON.parse(fs.readFileSync(path.join(f, 'timeline.json'), 'utf8')); data = { lines: S.linesFromTimeline(tl), style: S.styleFrom(tl.subsPreset || tl.subs) }; }
    const canBurn = fs.existsSync(path.join(f, 'video_clean.mp4'));
    return { ...data, canBurn, video: `av://videos/${encodeURIComponent(path.basename(dir))}/${canBurn ? 'video_clean.mp4' : 'final.mp4'}`, presets: S.PRESETS, fonts: Object.keys(S.FONTS) }; },
  'subs:save': async (o, e) => { const S = await import('../pipeline/subs.mjs'); const f = path.join(OUTPUT, path.basename(o.dir)); const { WIDTH, HEIGHT } = await import('../pipeline/config.mjs');
    if (!fs.existsSync(path.join(f, 'video_clean.mp4'))) { fs.writeFileSync(path.join(f, 'subtitles.json'), JSON.stringify({ style: o.style, lines: o.lines }, null, 2)); S.writeSRT(o.lines, path.join(f, 'subtitles.srt'), o.style.lang === 'hindi' ? 'hindi' : o.style.lang === 'english' ? 'english' : 'hinglish'); return { ok: true, burned: false }; }
    const dur = Math.max(1, ...o.lines.map((l) => l.end + 4));
    await S.applySubs({ ffmpegPath, folder: f, lines: o.lines, style: o.style, W: WIDTH, H: HEIGHT, duration: dur, onProgress: (p) => e.sender.send('subs:progress', p) });
    try { const bf = path.join(f, 'brand.json'); if (fs.existsSync(bf)) await brandLib.applyBrand({ ffmpegPath, file: path.join(f, 'final.mp4'), brand: JSON.parse(fs.readFileSync(bf, 'utf8')), duration: dur, onProgress: (p) => e.sender.send('subs:progress', p) }); } catch (err) { console.warn(err); } /* the re-burned video gets the logo / intro / outro again */
    return { ok: true, burned: true }; },
  'subs:default': (style) => { const s = readSettings(); s.subStyle = style; writeSettings(s); return true; },
  'library:open': (dir) => { const v = dir ? vertMain(path.join(OUTPUT, dir)) : null; if (v) { shell.showItemInFolder(v); return ''; } return shell.openPath(dir ? path.join(OUTPUT, dir) : OUTPUT); },
  // v1.45: ✏️ edit a finished video again — a new editable copy (same story, voices, your editor changes); the old video stays
  'library:reedit': async (dir) => { const src = path.join(OUTPUT, path.basename(String(dir))); const rd = (f) => { try { return JSON.parse(fs.readFileSync(path.join(src, f), 'utf8')); } catch { return null; } };
    const pj = rd('project.vmedit.json'); const story = pj?.story || rd('story.json'), tl = pj?.timeline || rd('timeline.json'); if (!story || !tl) throw new Error('This video was made before editing was saved with it — it cannot be opened in the editor.');
    return reeditFrom(src, story, tl, pj?.subtitles || rd('subtitles.json')); },
  // v1.54.9 📂 open a project file (.json) → straight into the editor: project.vmedit.json, or a video folder's timeline.json / story.json
  'library:openJson': async (o, e) => { let f = process.env.AV_JSON_IN || o?.file;
    if (!f) { const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { title: 'Open a project file to edit', properties: ['openFile'], filters: [{ name: 'Project / story (.json)', extensions: ['json'] }] }); if (r.canceled || !r.filePaths[0]) return null; f = r.filePaths[0]; }
    const src = path.dirname(f); const rdAt = (p_) => { try { return JSON.parse(fs.readFileSync(p_, 'utf8')); } catch { return null; } };
    const j = rdAt(f); if (!j || typeof j !== 'object') throw new Error('This file is not a readable .json file.');
    let story = null, tl = null, subsJ = null;
    if (j.kind === 'edit-project' || (j.story && j.timeline)) ({ story, timeline: tl, subtitles: subsJ } = j); // project.vmedit.json
    else if (Array.isArray(j.scenes) && (j.durationInFrames || j.edits || j.lines)) { tl = j; story = rdAt(path.join(src, 'story.json')) || j.story || null; subsJ = rdAt(path.join(src, 'subtitles.json')); } // timeline.json
    else if (Array.isArray(j.scenes) && Array.isArray(j.characters)) { story = j; tl = rdAt(path.join(src, 'timeline.json')); subsJ = rdAt(path.join(src, 'subtitles.json')); } // story.json (alone: made again as an editable video)
    else if (Array.isArray(j.lines) && j.style) throw new Error('This is the subtitles file. Pick project.vmedit.json, timeline.json or story.json from the same video folder.');
    if (!story?.scenes?.length) throw new Error("No story found in this file. Pick project.vmedit.json, timeline.json or story.json from a video's folder (My videos → Folder).");
    return reeditFrom(src, story, tl, subsJ); },
  'library:delete': (dir) => { fs.rmSync(path.join(OUTPUT, dir), { recursive: true, force: true }); return libraryList(); },
  'chars:list': () => { const MC = mvChars(); return lib.listCharacters().map((c) => ({ ...c, mv: MC[c.id] || null, url: 'av://data/' + c.file.split('/').map(encodeURIComponent).join('/') })); },
  // v1.46 📦 Backup & transfer: one thing, some things or everything → a .vmpack file; import it here or on another PC (never API keys / licence / videos)
  'pack:catalog': async () => { const P = await import('../pipeline/pack.mjs'); return { cats: P.CATS, items: P.catalog() }; },
  'pack:export': async (o = {}, e) => { const P = await import('../pipeline/pack.mjs'); const name = String(o.name || `VM-Cartoon-Studio-backup-${new Date().toISOString().slice(0, 10)}`).replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80);
    let out = process.env.AV_PACK_OUT ? path.join(process.env.AV_PACK_OUT, name + '.vmpack') : null;
    if (!out) { const r = await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender), { title: 'Save the pack', defaultPath: path.join(app.getPath('documents'), name + '.vmpack'), filters: [{ name: 'VM Cartoon Studio pack', extensions: ['vmpack'] }] }); if (r.canceled || !r.filePath) return null; out = r.filePath; }
    sendAll('busy', { title: 'Exporting…', label: path.basename(out) }); await new Promise((ok) => setTimeout(ok, 50));
    try { return P.exportPack(out, o.sel || {}, app.getVersion()); } finally { sendAll('busy', { done: true }); } },
  'pack:show': (f) => { if (f && fs.existsSync(f)) shell.showItemInFolder(f); },
  'pack:pick': async (o, e) => { const P = await import('../pipeline/pack.mjs'); let f = process.env.AV_PACK_IN || o?.file;
    if (!f) { const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { title: 'Import a pack', properties: ['openFile'], filters: [{ name: 'VM Cartoon Studio pack', extensions: ['vmpack', 'zip'] }] }); if (r.canceled || !r.filePaths[0]) return null; f = r.filePaths[0]; }
    return P.inspectPack(f); },
  'pack:import': async (o = {}) => { const P = await import('../pipeline/pack.mjs'); sendAll('busy', { title: 'Importing…', label: path.basename(String(o.file || '')) }); await new Promise((ok) => setTimeout(ok, 50));
    try { return P.importPack(String(o.file), { sel: o.sel || null, mode: ['skip', 'copy', 'replace'].includes(o.mode) ? o.mode : 'copy' }); } finally { sendAll('busy', { done: true }); } },
  'chars:import': async (meta, e) => { const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: ['openFile', 'multiSelections'], filters: [{ name: '3D characters', extensions: ['vrm', 'glb', 'gltf', 'fbx'] }] });
    return r.canceled ? [] : importChars(r.filePaths, meta || {}, e); },
  'chars:importPaths': (paths, e) => importChars(paths, {}, e),
  'chars:convert': async (id, e) => { const c = lib.listCharacters().find((x) => x.id === id); if (!c || c.builtin) throw new Error('Not an imported character');
    const src = path.join(PUBLIC, c.file); const glb = await fbx.convertFbx(src, (m) => e.sender.send('busy', { title: 'Old FBX file', label: m })); const n = lib.replaceCharacterFile(id, glb); e.sender.send('busy', null); return n; },
  'chars:update': ({ id, patch }) => lib.updateCharacter(id, patch),
  'chars:delete': (id) => lib.deleteCharacter(id),
  'chars:openFolder': () => shell.openPath(CHARS),
  // v1.47 Moves library: a character zip (FBX + animations + vehicle props) → character + shared moves
  'moves:openZip': async (o, e) => { let f = process.env.AV_ZIP_IN || o?.file;
    if (!f) { const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { title: 'Import a character zip (with animations)', properties: ['openFile'], filters: [{ name: 'Character zip', extensions: ['zip'] }] }); if (r.canceled || !r.filePaths[0]) return null; f = r.filePaths[0]; }
    const { openZip } = await import('../pipeline/pack.mjs'); const z = openZip(f);
    try { const fbxs = z.names.filter((n) => /\.fbx$/i.test(n) && !/(^|\/)props\//i.test(n)); if (!fbxs.length) throw new Error('No .fbx character in this zip.');
      const main_ = fbxs.map((n) => [n, z.get(n)]).sort((a, b) => b[1].length - a[1].length)[0];
      const stem = path.basename(main_[0], path.extname(main_[0])); const tmpRel = 'moves/_import/' + Date.now(); const tmp = path.join(PUBLIC, tmpRel); fs.mkdirSync(path.join(tmp, 'props'), { recursive: true });
      const safe = (n) => path.basename(n).replace(/[^\w.\- ]+/g, '_');
      fs.writeFileSync(path.join(tmp, safe(main_[0])), main_[1]); const props = [];
      for (const n of z.names.filter((x) => /(^|\/)props\/[^/]+\.fbx$/i.test(x))) { fs.writeFileSync(path.join(tmp, 'props', safe(n)), z.get(n)); props.push(tmpRel + '/props/' + safe(n)); }
      for (const n of z.names.filter((x) => /(^|\/)(readme|license|licence)[^/]*\.txt$|preview\.png$/i.test(x))) fs.writeFileSync(path.join(tmp, safe(n)), z.get(n));
      let pack = stem.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'moves'; const base_ = pack; let k = 1; while (fs.existsSync(path.join(PUBLIC, 'moves', pack))) pack = base_ + '-' + ++k;
      const name = stem.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      return { tmp: tmpRel, fbx: tmpRel + '/' + safe(main_[0]), props, pack, name, stem, size: main_[1].length, zip: path.basename(f) }; }
    finally { z.close(); } },
  'moves:saveZip': (o) => { const tmp = path.join(PUBLIC, 'moves', '_import', path.basename(String(o.tmp || ''))); const pack = String(o.pack || '').replace(/[^a-z0-9-]/g, ''); if (!pack) throw new Error('No pack name');
    const dir = path.join(PUBLIC, 'moves', pack); fs.mkdirSync(path.join(dir, 'clips'), { recursive: true }); fs.mkdirSync(path.join(dir, 'props'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'rig.json'), JSON.stringify(o.rig)); fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(o.index));
    for (const [id, txt] of Object.entries(o.clips || {})) fs.writeFileSync(path.join(dir, 'clips', id.replace(/[^a-z0-9-]/g, '') + '.json'), txt);
    for (const p of o.props || []) fs.writeFileSync(path.join(dir, 'props', path.basename(p.file)), Buffer.from(p.glb));
    for (const f of fs.existsSync(tmp) ? fs.readdirSync(tmp) : []) if (/\.(txt|png)$/i.test(f)) fs.copyFileSync(path.join(tmp, f), path.join(dir, f));
    const glb = path.join(tmp, (o.stem || pack) + '.glb'); fs.writeFileSync(glb, Buffer.from(o.glb));
    const c = lib.importCharacter(glb, { name: o.name, gender: o.gender || 'male', age: o.age || 'adult', tags: [] });
    if (fs.existsSync(path.join(tmp, 'preview.png'))) fs.copyFileSync(path.join(tmp, 'preview.png'), path.join(CHARS, c.id, 'preview.png'));
    const MC = mvChars(); MC[c.id] = { pack, own: true, walk: 'walk', talk: true }; saveMvChars(MC);
    fs.rmSync(tmp, { recursive: true, force: true }); return { char: c, pack, moves: (o.index?.clips || []).length, props: (o.props || []).length }; },
  'moves:cancelZip': (o) => { fs.rmSync(path.join(PUBLIC, 'moves', '_import', path.basename(String(o?.tmp || ''))), { recursive: true, force: true }); return true; },
  'moves:list': () => { const d = path.join(PUBLIC, 'moves'); const out = []; for (const p of fs.existsSync(d) ? fs.readdirSync(d) : []) { if (p.startsWith('_')) continue; try { const x = JSON.parse(fs.readFileSync(path.join(d, p, 'index.json'), 'utf8')); out.push({ pack: p, name: x.name || p, builtin: !!x.builtin, clips: (x.clips || []).map(({ id, name, g, dur, loop, prop }) => ({ id, name, g, dur, loop, prop })), props: (x.props || []).map((q) => q.id) }); } catch {} } return out; },
  'moves:setChar': ({ id, cfg }) => { const MC = mvChars(); if (cfg) MC[id] = cfg; else delete MC[id]; saveMvChars(MC); return MC[id] || null; },
  'moves:deletePack': (pack) => { const p = String(pack || '').replace(/[^a-z0-9-]/g, ''); if (!p || p === 'basic') return false; fs.rmSync(path.join(PUBLIC, 'moves', p), { recursive: true, force: true }); const MC = mvChars(); for (const [k, v] of Object.entries(MC)) if (v?.pack === p) delete MC[k]; saveMvChars(MC); return true; },
  'bg:list': () => ({ places: bgs.PLACES, list: bgs.listBackgrounds().map((b) => ({ ...b, url: 'av://data/' + b.file.split('/').map(encodeURIComponent).join('/') })) }),
  'bg:import': async (_o, e) => { const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] }] }); return r.canceled ? [] : r.filePaths.map((f) => bgs.importBackground(f)); },
  'bg:importPaths': (paths) => paths.map((f) => bgs.importBackground(f)),
  'bg:importTall': async (_o, e) => { const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { title: 'A tall picture for the 9:16 video', properties: ['openFile'], filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] }] }); if (r.canceled) return []; /* v1.56.10 */
    return r.filePaths.map((f) => { const b = bgs.importBackground(f, { tall: true }); return { ...b, url: 'av://data/' + b.file.split('/').map(encodeURIComponent).join('/') }; }); },
  'bg:saveDrawn': (o) => { const b = bgs.saveDrawn(o); return { ...b, url: 'av://data/' + b.file.split('/').map(encodeURIComponent).join('/') }; },
  'bg:update': ({ id, patch }) => bgs.updateBackground(id, patch),
  'bg:delete': (id) => { const inFile = (f) => { try { return fs.readFileSync(f, 'utf8').includes(`backgrounds/${id}/`); } catch { return false; } }; const dirs = (d) => { try { return fs.readdirSync(d).map((x) => path.join(d, x)); } catch { return []; } };
    const used = [...dirs(path.join(OUTPUT, '.work')), ...dirs(JOBS)].some((d) => inFile(path.join(d, 'edit_timeline.json')) || inFile(path.join(d, 'timeline.json'))) || dirs(OUTPUT).some((d) => inFile(path.join(d, 'timeline.json'))); return bgs.deleteBackground(id, used); }, /* v1.80.1 */
  'bg:openFolder': () => shell.openPath(bgs.BG_DIR),
  'voice:list': () => [...tts.allVoices(), ...((readSettings().eleven?.voices || []).map((v) => ({ id: 'el:' + v.id, label: `⭐ ${v.name} (ElevenLabs, paid)`, gender: v.gender || 'male', age: 'adult', engine: 'eleven' })))],
  'voice:sample': async (id) => { const dir = path.join(PUBLIC, 'tmp'); fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, `voice_${id}.wav`); if (!fs.existsSync(f)) await tts.sampleVoice(id, null, f); return `av://data/tmp/voice_${id}.wav?${Date.now()}`; },
  'open:data': () => shell.openPath(process.env.AUTOVIDEO_DATA),
  // v1.54.11 📁 Save location: move everything (videos, characters, models, settings, queue) to another folder / drive, then restart
  'loc:get': () => { const d = process.env.AUTOVIDEO_DATA; return { dir: d, def: DEF_DATA, isDef: path.resolve(d) === path.resolve(DEF_DATA), oneDrive: /onedrive/i.test(d) }; },
  'loc:change': async (o = {}, e) => { if (running || queue.some((j) => j.status === 'running')) throw new Error('A video is being made — wait until it is done (or cancel it), then change the save location.');
    const cur = path.resolve(process.env.AUTOVIDEO_DATA); let pick = o.reset ? path.dirname(DEF_DATA) : process.env.AV_LOC_IN || null;
    if (!pick) { const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { title: 'Pick where VM Cartoon Studio saves everything (an "AutoVideo" folder is made inside it)', properties: ['openDirectory', 'createDirectory'] }); if (r.canceled || !r.filePaths[0]) return null; pick = r.filePaths[0]; }
    const target = path.resolve(/^autovideo$/i.test(path.basename(pick)) ? pick : path.join(pick, 'AutoVideo'));
    if (target.toLowerCase() === cur.toLowerCase()) return { same: true, dir: cur };
    if ((target.toLowerCase() + path.sep).startsWith(cur.toLowerCase() + path.sep)) throw new Error('Pick a folder outside the current save folder.');
    const used = fs.existsSync(path.join(target, 'settings.json')) || fs.existsSync(path.join(target, 'Videos'));
    if (!used) { sendAll('busy', { title: 'Moving your files…', label: `${cur} → ${target} (videos, characters, voices — this can take a few minutes)` });
      try { fs.mkdirSync(target, { recursive: true }); const list = (d, r = '') => fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? list(path.join(d, x.name), path.join(r, x.name)) : x.isFile() ? [path.join(r, x.name)] : []));
        const before = list(cur); await fs.promises.cp(cur, target, { recursive: true, force: true });
        for (const f of list(cur)) { const a_ = path.join(cur, f), b_ = path.join(target, f); let sa = -1, sb = -2; try { sa = fs.statSync(a_).size; sb = fs.statSync(b_).size; } catch {} if (sa !== sb) { fs.mkdirSync(path.dirname(b_), { recursive: true }); fs.copyFileSync(a_, b_); } } /* files that changed while copying (e.g. a voice still downloading) */
        const miss = before.filter((f) => !fs.existsSync(path.join(target, f)));
        if (miss.length) throw new Error(`${miss.length} file(s) could not be copied (is the drive full?), e.g. ${miss[0]}. The old folder is still used.`);
      } catch (err) { sendAll('busy', { done: true }); throw err; } }
    fs.mkdirSync(path.dirname(LOC_FILE), { recursive: true }); fs.writeFileSync(LOC_FILE, JSON.stringify({ dataDir: target, from: cur, at: new Date().toISOString() }));
    if (!used && o.deleteOld !== false) { try { fs.rmSync(cur, { recursive: true, force: true }); } catch {} } /* a file in use stays; the copy is complete */
    sendAll('busy', { done: true }); if (!process.env.AV_LOC_IN) setTimeout(() => { app.relaunch(); app.exit(0); }, 400); return { ok: true, dir: target, usedExisting: used }; },
  // Prompt Studio (story bible → scenes → shots with image / video prompts)
  'studio:options': async () => (await studio()).options(),
  'studio:list': async () => (await studio()).list(),
  'studio:get': async (id) => (await studio()).get(id),
  'studio:pasteAnswer': (o) => { const f = pastes.get(o.id); pastes.delete(o.id); f?.(o.text ?? null); return true; },
  'studio:create': async (o, e) => { if (Array.isArray(o.castIds) && o.castIds.length) o.cast = castLib.getCast(o.castIds).map((c) => ({ id: c.id, name: c.name, gender: c.gender, age: c.age, role: c.role, look: c.look, personality: c.personality })); return (await studio()).create(o, await sChain(o, e), slog(e)); },
  'studio:scenes': async (o, e) => (await studio()).scenes(o.id, await sChain(o, e), slog(e)),
  'studio:next': async (o, e) => (await studio()).next(o.id, await sChain(o, e), slog(e)),
  'studio:redo': async (o, e) => (await studio()).redo(o.id, o.scene, o.note, await sChain(o, e), slog(e)),
  'studio:tone': async (o) => (await studio()).tone(o.id, o.tone),
  'studio:thumbs': async (o, e) => (await studio()).thumbnails(o.id, await sChain(o, e), slog(e)),
  'studio:exports': async (id) => { const S = await studio(); return S.exportsOf(S.get(id)); },
  'studio:open': async (id) => { const S = await studio(); return shell.openPath(id ? S.folderOf(id) : S.STUDIO); },
  'studio:library': async () => shell.openPath((await studio()).libraryFolder()),
  'studio:delete': async (id) => { (await studio()).remove(id); return true; },
  'studio:toVideo': async (o) => { if (o.ai === 'paste') o.ai = 'auto'; /* the video maker needs an API key to turn the story into scenes */ const j = (await studio()).videoJob(o.id); return H['queue:add']({ shape: ['16:9', '9:16', 'both'].includes(o.shape) ? o.shape : ['16:9', '9:16', 'both'].includes(j.shape) ? j.shape : j.aspect === '9:16' ? '9:16' : '16:9', category: j.category, idea: '', myStory: j.text, minutes: j.minutes, count: 1, style: o.style || 'flat2d', look: 'auto', subs: o.subs || 'auto', chars: 'auto', demo: false, storyAI: o.ai || 'auto', edit: o.edit !== false, review: false, start: true }); },
  'studio:jobInfo': async (id) => { const j = (await studio()).videoJob(id); delete j.text; return j; },
  'update:get': () => upd,
  'update:check': () => checkUpdates(),
  'update:download': () => { autoUpdater.downloadUpdate().catch((e) => sendUpd({ state: 'error', msg: String(e.message || e) })); sendUpd({ state: 'downloading', percent: 0 }); return upd; },
  'update:install': () => { setImmediate(() => autoUpdater.quitAndInstall(false, true)); return true; },
  'queue:retryNow': (id) => { const j = queue.find((x) => x.id === id); if (j && j.status === 'queued') { j.retryAt = null; j.msg = 'Queued'; } autoRun = true; clearTimeout(wakeTimer); pump(); broadcast(true); return queueView(); },
};
const OPEN = new Set(['options', 'settings:get', 'update:get', 'update:check', 'update:download', 'update:install', 'setup:status', 'setup:run']);
for (const [ch, fn] of Object.entries(H)) ipcMain.handle(ch, (e, arg) => { if (!LIC.ok && !ch.startsWith('team:') && !OPEN.has(ch)) throw new Error('Sign in with your licence key first.'); return fn(arg, e); });

function createWindow() {
  const shots = process.argv.indexOf('--screens');
  const win = new BrowserWindow({ width: 1280, height: 860, minWidth: 980, minHeight: 640, title: 'VM Cartoon Studio', backgroundColor: '#0f1117', autoHideMenuBar: true,
    webPreferences: { preload: path.join(APP_DIR, 'app', 'ui', 'preload.cjs') } });
  win.__ui = true; win.loadURL('av://app/app/ui/index.html'); win.webContents.on('console-message', (_e, level, msg, line, src) => { if (level >= 2) console.log('[ui]', msg, src, line); });
  if (shots > 0) win.webContents.once('did-finish-load', async () => { // dev: screenshots of every tab
    const dir = process.argv[shots + 1]; const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)); await wait(2500);
    if (process.argv.includes('--mystory-ui')) { await win.webContents.executeJavaScript(`document.querySelector('#storyMode [data-m=mine]').click(); const t=document.querySelector('#myStory'); t.value='Inspector Arjun: "Raka, gaadi roko!"\\n\\n'+'Raka laal car me highway par bhaag raha tha. '.repeat(120); t.dispatchEvent(new Event('input'));`); await wait(2000); fs.writeFileSync(path.join(dir, 'mystory_ui.png'), (await win.webContents.capturePage()).toPNG()); return app.quit(); }
    if (process.argv.includes('--subed-ui')) { await win.webContents.executeJavaScript(`document.querySelector('[data-tab=library]').click()`); await wait(2000); await win.webContents.executeJavaScript(`document.querySelector('[data-subs]').click()`); await wait(2500); await win.webContents.executeJavaScript(`(()=>{const v=document.querySelector('#seVideo'); v.currentTime=13.4; document.querySelector('#sePreset').value='youtube'; document.querySelector('#sePreset').onchange();})()`); await wait(2500); fs.writeFileSync(path.join(dir, 'subed_ui.png'), (await win.webContents.capturePage()).toPNG()); return app.quit(); }
    if (process.argv.includes('--extras-ui')) { const js = (c) => win.webContents.executeJavaScript(c); const shot = async (n) => fs.writeFileSync(path.join(dir, n), (await win.webContents.capturePage()).toPNG());
      const v = libraryList()[0]; await js(`document.querySelector('[data-tab=help]').click()`); await wait(1500); await shot('x_help.png');
      await js(`document.querySelector('[data-tab=settings]').click()`); await wait(1500); await shot('x_settings.png');
      if (v) { await js(`window.AVShorts(${JSON.stringify(v.dir)}, 'Test video')`); await wait(2500); await shot('x_shorts.png'); await js(`document.querySelector('#shClose').click(); window.AVYouTube(${JSON.stringify(v.dir)}, 'Coffee Date')`); await wait(5000); await shot('x_yt.png');
        await js(`document.querySelector('[data-t=texts]').click()`); await wait(800); await shot('x_yt2.png'); await js(`document.querySelector('[data-t=up]').click()`); await wait(800); await shot('x_yt3.png'); }
      app.quit(); return; }
    if (process.argv.includes('--queue-run')) { // dev: run the queue; --add adds a demo job; --kill-after N simulates a crash
      if (process.argv.includes('--add')) await H['queue:add']({ category: 'romance', minutes: 1, count: 1, style: 'flat2d', look: 'auto', subs: 'auto', demo: true, start: false });
      const ka = process.argv.includes('--kill-after') ? Number(process.argv[process.argv.indexOf('--kill-after') + 1]) : 0; if (ka) setTimeout(() => { saveQueue(); console.log('KILLED', JSON.stringify(queue.map((j) => [j.status, j.msg]))); process.exit(1); }, ka * 1000);
      H['queue:start'](); for (let i = 0; i < 900 && queue.some((j) => j.status === 'queued' || j.status === 'running'); i++) await wait(1000); console.log('QUEUE DONE', JSON.stringify(queue.map((j) => [j.status, j.error || '', j.folder || '', j.msg]))); app.quit(); return; }
    if (process.argv.includes('--edit-ui')) { const js = (c) => win.webContents.executeJavaScript(c); const shot = async (n) => fs.writeFileSync(path.join(dir, n), (await win.webContents.capturePage()).toPNG());
      const aiu = process.argv.includes('--ai-url') ? process.argv[process.argv.indexOf('--ai-url') + 1] : null; const mins = process.argv.includes('--minutes') ? Number(process.argv[process.argv.indexOf('--minutes') + 1]) : 1;
      const myf = process.argv.includes('--my-story') ? fs.readFileSync(process.argv[process.argv.indexOf('--my-story') + 1], 'utf8') : ''; const sty = process.argv.includes('--style') ? process.argv[process.argv.indexOf('--style') + 1] : process.argv.includes('--bean') ? 'bean2d' : 'flat2d';
      await H['queue:add']({ category: 'romance', minutes: mins, count: 1, style: sty, look: 'auto', subs: 'auto', demo: !aiu && !myf, myStory: myf, myStoryMode: myf ? 'script' : undefined, edit: true, start: false });
      if (aiu) { const q = queue[queue.length - 1]; q.opts.testChain = [{ provider: 'custom', baseUrl: aiu, key: 'x', model: 'fake' }]; } H['queue:start']();
      for (let i = 0; i < 1500 && !queue.some((j) => j.status === 'edit' || j.status === 'error'); i++) await wait(1000); const j = queue.find((x) => x.status === 'edit'); if (!j) { console.log('NO EDIT JOB', queue.map((x) => x.status + ' ' + (x.error || ''))); app.quit(); return; }
      console.log('EDIT JOB', j.title, (j.stages?.story?.label || ''), JSON.stringify(j.log?.slice?.(-3) || ''));
      await js(`document.querySelector('[data-tab=queue]').click()`); await wait(600); await shot('ed_queue.png');
      console.log("OPEN", await js(`window.AVOpenEditor(${JSON.stringify(j.id)}).then(() => "ok", (e) => String(e.stack))`)); await wait(4000); await shot('ed_open.png');
      if (process.env.AV_TEST_SHOTS) { const inf = await js(`window.__edInfo()`); const X = new Function('S1', 'ID0', 'ID1', 'return (' + (process.env.AV_TEST_EDITS || '{}') + ')')(inf.s1, inf.ids[0], inf.ids[1] || inf.ids[0]); const s1 = await js(`window.__edTest(${JSON.stringify(X)}, false)`); await wait(3000); for (const [n, dt, w] of JSON.parse(process.env.AV_TEST_SHOTS)) { await js(`window.__edSeek(${s1 + dt}, ${!!w})`); await wait(1800); await shot('x_' + n + '.png'); } console.log('SHOTS done', s1); app.quit(); return; }
      await js(`document.querySelector('#edScrub').value = 30; document.querySelector('#edScrub').oninput({ target: document.querySelector('#edScrub') }); 1`); await wait(1500); await shot('ed_t30.png');
      await js(`document.querySelector('.blk.cam:nth-of-type(4)')?.click(); 1`); await wait(1000); await shot('ed_cam.png');
      await js(`document.querySelector('.blk.line')?.click(); 1`); await wait(1000); await shot('ed_line.png');
      await js(`document.querySelector('.edtabs [data-tab=pal]').click(); 1`); await wait(800); await shot('ed_pal.png');
      await js(`[...document.querySelectorAll('.chip.pal')].filter((c) => /"(wave|happy|door)"/.test(c.dataset.it)).forEach((c) => c.click()); 1`); await wait(1200); await shot('ed_added.png');
      await js(`document.querySelector('.chip.pal.tx-lower_third')?.click(); 1`); await wait(1500); await shot('ed_text.png'); await js(`document.querySelector('.edtabs [data-tab=pal]').click(); 1`); await wait(400);
      await js(`[...document.querySelectorAll('.chip.pal')].find((c) => c.dataset.it.includes('"type":"pose","name":"hands_up"'))?.click(); 1`); await wait(1500); console.log('POSE HANDLES', await js(`JSON.stringify(window.AVEditor.poseHandles((window.__edState && document.querySelector('#pChar')?.value) || ''))`)); await shot('ed_pose.png');
      { const r1 = await js(`(() => { const ev = document.querySelector('.blk.act.story'); if (!ev) return 'no story action'; ev.click(); return ev.title; })()`); await wait(800); await shot('ed_story_act.png'); console.log('STORY ACT', r1);
        await js(`document.querySelector('#evDel')?.click(); 1`); await wait(800); console.log('HIDDEN EVENTS', await js(`JSON.stringify(window.__edState2?.() || null)`));
        await js(`(() => { const b = document.querySelector('.blk.cam:not(.mine) .rz'); if (!b) return 0; const r = b.getBoundingClientRect(); const o = { bubbles: true, clientX: r.left + 3, clientY: r.top + 3 }; b.dispatchEvent(new MouseEvent('mousedown', o)); window.dispatchEvent(new MouseEvent('mousemove', { ...o, clientX: o.clientX - 40 })); window.dispatchEvent(new MouseEvent('mouseup', o)); return 1; })()`); await wait(800); await shot('ed_cam_resize.png'); console.log('AFTER CAM RESIZE', await js(`JSON.stringify(window.__edState2?.() || null)`));
        const n0 = await js(`window.__edState2().lines`); await js(`document.querySelector('.blk.scene')?.click(); 1`); await wait(600); await js(`document.querySelector('#nlText').value = 'Yeh nayi line hai'; document.querySelector('#nlAdd').click(); 1`); let n1 = n0; for (let i = 0; i < 90 && n1 === n0; i++) { await wait(1000); n1 = await js(`window.__edState2().lines`); } await wait(1500);
        await js(`document.querySelector('.blk.line').click(); 1`); await wait(500); await js(`window.confirm = () => true; document.querySelector('#lDelete').click(); 1`); let n2 = n1; for (let i = 0; i < 90 && n2 === n1; i++) { await wait(1000); n2 = await js(`window.__edState2().lines`); } console.log('LINES', n0, '-> add', n1, '-> delete', n2); await shot('ed_lines.png'); } await js(`document.querySelector('.edtabs [data-tab=pal]').click(); 1`); await wait(500);
      await js(`document.querySelector('.edtabs [data-tab=doc]').click(); document.querySelector('#docRun').click(); 1`); await wait(12000); await shot('ed_doc.png');
      await js(`document.querySelector('.edtabs [data-tab=edit]').click(); document.querySelector('.blk.scene')?.click(); 1`); await wait(1000); await shot('ed_scene.png');
      await js(`document.querySelector('.blk.act')?.click(); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', ctrlKey: true })); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', ctrlKey: true })); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' })); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true })); 1`); await wait(1200);
      console.log('UNDO TEST', await js(`JSON.stringify({ acts: (window.__edState?.() || {}).acts, msg: document.querySelector('#edMsg').textContent })`));
      await js(`document.querySelector('.blk.cam')?.click(); 1`); await wait(600); await js(`(() => { const s = document.querySelector('#cType'); if (s) { s.value = 'dutch'; } document.querySelector('#cApply')?.click(); return 1; })()`); await wait(1500); await shot('ed_dutch.png');
      if (process.argv.includes('--preview')) { const t = JSON.parse(fs.readFileSync(path.join(edWork(j.id), 'edit_timeline.json'), 'utf8')); const u = await H['editor:preview']({ id: j.id, tl: t, from: t.scenes[1].start, to: t.scenes[1].start + 8 }, { sender: { send() {} } }); console.log('PREVIEW', u, fs.statSync(path.join(JOBS, j.id, 'preview.mp4')).size); }
      if (process.argv.includes('--render')) { const t = JSON.parse(fs.readFileSync(path.join(edWork(j.id), 'edit_timeline.json'), 'utf8')); const sc = t.scenes[1]; const ids = sc.cast.filter((x) => x !== 'narrator');
        t.edits = { pos: { 1: { [ids[0]]: { x: 0.2, row: 0.1, seat: -1 } } }, bg: { 1: { zoom: 1.25, dx: 0.05, dy: 0.04 } }, walks: [{ scene: 1, char: ids[0], toX: 0.75, toRow: 0.2, at: 1.5, dur: 3 }], cams: [{ t0: sc.start + 1, t1: sc.start + 5, type: 'push', char: ids[0] }, { t0: sc.start + 6, t1: sc.start + 10, type: 'cu', char: ids[0], move: 'smooth' }, { t0: sc.start + 10, t1: sc.start + 14, type: 'dutch', char: ids[1] || ids[0] }, { t0: sc.start + 14, t1: sc.start + 18, type: process.argv.includes('--style') ? 'low' : 'pan' }], acts: [{ scene: 1, char: ids[0], name: 'wave', at: 5, dur: 2.5 }], faces: [{ scene: 1, char: ids[0], at: 5, dur: 4, emotion: 'surprised', lookAt: ids[1] }], trans: { 1: 'wipe', 2: 'white' } };
        if (process.env.AV_TEST_EDITS) { const X = new Function('S1', 'ID0', 'ID1', 'return (' + process.env.AV_TEST_EDITS + ')')(sc.start, ids[0], ids[1] || ids[0]); for (const [k, v] of Object.entries(X)) t.edits[k] = Array.isArray(v) ? [...(t.edits[k] || []), ...v] : v; }
        t.mix = { music: 0.3, sfx: 0.5, mutedLines: [t.lines[0].id], sfxList: [{ t: sc.start + 5, gen: 'door', vol: 1 }, { t: sc.start + 7, gen: 'sting', vol: 1 }] }; t.story.characters.find((c) => c.id === ids[0]).width = 1.2;
        await js(`(async () => { await window.api.call('editor:remix', { id: ${JSON.stringify(j.id)}, tl: ${JSON.stringify(t)} }); return 1; })()`);
        H['editor:render']({ id: j.id, tl: t }); for (let i = 0; i < 600 && j.status !== 'done' && j.status !== 'error'; i++) await wait(1000); console.log('EDIT RENDER', j.status, j.error || '', j.folder || '', JSON.stringify({ s1: sc.start, cam: sc.start + 6 })); }
      app.quit(); return; }
    if (process.argv.includes('--walkgrid')) { const js = (c) => win.webContents.executeJavaScript(c); await wait(2000);
      await js(`(() => { const W = window.AVDesigner.walkStyles; const box = document.createElement('div'); box.id = 'wg'; box.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#9fb4c8;display:flex;flex-wrap:wrap;gap:4px;padding:6px'; document.body.appendChild(box);
        for (const [k, v] of Object.entries(W)) for (const tt of [0.25, 0.55]) { const d = document.createElement('div'); d.style.cssText = 'width:120px;font:11px sans-serif;text-align:center;background:#dfe7ef'; const C = window.__wgc ||= Object.assign(document.createElement('canvas'), { width: 120, height: 160 }); window.AVDesigner.render(C, { id: 'w' + k, name: 'W', gender: 'male', age: 'adult', top_color: '#3a6ea5', walk_style: k }, ${process.env.AV_YAWS ? 1 : 0} ? { t: 0, view: [0, 0.15, 0.3, 0.42, 0.6, 1.05][Object.keys(W).indexOf(k) % 6], emotion: 'happy' } : { t: tt * 1.33, view: 'side', walk: true, emotion: 'neutral' }); const im = new Image(); im.src = C.toDataURL(); d.appendChild(im); d.appendChild(document.createElement('br')); d.appendChild(document.createTextNode(v.label)); box.appendChild(d); } return 1; })()`); await wait(1500);
      fs.writeFileSync(path.join(dir, 'walkgrid.png'), (await win.webContents.capturePage()).toPNG()); app.quit(); return; }
    if (process.env.AV_JS) { await wait(4000); for (const code of process.env.AV_JS.split('\n;;\n')) console.log('JS', await win.webContents.executeJavaScript(code).catch((e) => 'ERR ' + e.message)); app.quit(); return; }
    if (process.argv.includes('--cmkimp')) { const js = (c) => win.webContents.executeJavaScript(c); const shot = async (n) => fs.writeFileSync(path.join(dir, n), (await win.webContents.capturePage()).toPNG()); await wait(3000);
      const n0 = (await H['cast:list']()).length; await js(`window.AVCharMaker(); document.querySelector('#cmkPack [data-pack=world]').click(); 1`); await wait(400); await js(`document.querySelector('#cmkIdeas [data-pi="1"]').click(); 1`);
      console.log('PACK', await js(`JSON.stringify({ chips: document.querySelectorAll('#cmkIdeas .chip').length, prompt: document.querySelector('#cmkPrompt').value, g: document.querySelector('#cmkGender').value, style: document.querySelector('#cmkStyle .on').dataset.st })`));
      await js(`document.querySelector('#cmkImport').click(); 1`); await wait(2500); await shot('imp_res.png'); console.log('IMPORTED', await js(`JSON.stringify(window.__cmk.state.results.map((r) => [r.name, r.err || '', r.cut ? Math.round(r.cut.cut * 100) : null]))`), await js(`!document.querySelector('#cmkSaveAll').hidden`));
      await js(`document.querySelector('[data-g="0"]').value = 'female'; document.querySelector('[data-g="0"]').dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('#cmkSaveAll').click(); 1`); await wait(3000); await shot('imp_saved.png');
      const L = (await H['cast:list']()); console.log('SAVED', L.length - n0, JSON.stringify(L.slice(-3).map((c) => [c.name, c.gender, c.puppet?.mode])));
      app.quit(); return; }
    if (process.argv.includes('--cmk')) { const js = (c) => win.webContents.executeJavaScript(c); const shot = async (n) => fs.writeFileSync(path.join(dir, n), (await win.webContents.capturePage()).toPNG()); await wait(3000);
      await js(`window.AVCharMaker('a chai seller'); 1`); await wait(800);
      console.log('CMK', await js(`(async () => { const c = document.createElement('canvas'); c.width = 600; c.height = 1000; const x = c.getContext('2d'); x.fillStyle = '#fdfdfb'; x.fillRect(0, 0, 600, 1000);
        x.lineWidth = 8; x.strokeStyle = '#222'; x.fillStyle = '#f1c79a'; x.beginPath(); x.arc(300, 200, 90, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#c0283a'; x.fillRect(210, 300, 180, 300); x.strokeRect(210, 300, 180, 300); x.fillStyle = '#f1c79a'; x.fillRect(150, 310, 50, 260); x.strokeRect(150, 310, 50, 260); x.fillRect(400, 310, 50, 260); x.strokeRect(400, 310, 50, 260);
        x.fillStyle = '#2f3a4f'; x.fillRect(220, 600, 70, 330); x.strokeRect(220, 600, 70, 330); x.fillRect(310, 600, 70, 330); x.strokeRect(310, 600, 70, 330); x.fillStyle = '#fff'; x.beginPath(); x.arc(270, 190, 18, 0, 7); x.arc(330, 190, 18, 0, 7); x.fill();
        const img = await window.__cmk.loadImg(c.toDataURL('image/jpeg', 0.9)); const r = { src: img.src, img, model: 'test picture', tol: 38, holes: false, name: 'Chai Wala', o: { gender: 'male', age: 'adult', prompt: 'a chai seller', style: 'desi' } }; r.cut = window.__cmk.cutOut(img, r); window.__cmk.state.results.unshift(r); document.querySelector('#cmkStyle [data-st=desi]').click();
        document.querySelector('#cmkList').dispatchEvent(new Event('change')); const L = window.__cmk.state; return JSON.stringify({ cut: r.cut && { w: r.cut.w, h: r.cut.h, pct: +r.cut.cut.toFixed(3) } }); })()`));
      await js(`document.querySelector('#cmkN').value='2'; document.querySelector('[data-holes]') || (window.__cmk.state.results.length && document.querySelector('#cmkGo')); 1`);
      await js(`(() => { const r = window.__cmk.state.results[0]; r.holes = true; r.cut = window.__cmk.cutOut(r.img, r); document.querySelector('#cmkStyle .chip').click(); return 1; })()`);
      await js(`document.querySelector('#cmkList').innerHTML = ''; 1`); await js(`(async () => { const m = await import('./charmaker.js'); return 1; })().catch(() => 1)`);
      await js(`(() => { const ev = new Event('change'); const s = window.__cmk.state; s.busy = 1; return 1; })()`);
      await js(`(() => { const s = window.__cmk.state; s.busy = 0; document.querySelector('#cmkClose').click(); window.AVCharMaker(); return 1; })()`); await wait(300);
      await js(`(() => { const s = window.__cmk.state; const L = document.querySelector('#cmkList'); L.dispatchEvent(new Event('change')); return 1; })()`);
      await js(`(() => { document.querySelector('#cmkGo').disabled = false; const s = window.__cmk.state; s.busy = 1; s.busy = 0; return 1; })()`);
      await js(`window.__cmkDraw ? window.__cmkDraw() : 1`); await wait(500); await shot('cmk_res.png');
      await js(`document.querySelector('[data-save="0"]')?.click(); 1`); await wait(2500); await shot('cmk_saved.png');
      const c = (await H['cast:list']()).find((x) => x.name === 'Chai Wala'); console.log('SAVED', JSON.stringify(c?.puppet), c && fs.existsSync(path.join(PUBLIC, c.puppet.files.single)));
      await js(`document.querySelector('#cmkClose').click(); document.querySelector('[data-tab=chars]').click(); 1`); await wait(2500); await shot('cmk_chars.png');
      await js(`window.AVChar3D(); 1`); await wait(9000); await js(`document.querySelector('#c3dModal .sw i[data-k=top][data-c="#c0283a"]').click(); document.querySelector('#c3dName').value='Vikram 3D'; document.querySelector('#c3dName').dispatchEvent(new Event('input', {bubbles:true})); 1`); await wait(7000); await shot('c3d.png'); console.log('C3D', await js(`JSON.stringify(window.__c3d())`));
      await js(`document.querySelector('#c3dSave').click(); 1`); await wait(1500); console.log('C3D SAVED', JSON.stringify((await H['cast:list']()).filter((x) => x.kind === '3d').map((x) => [x.name, x.model, x.top_color])));
      await js(`document.querySelector('#c3dClose').click(); document.querySelector('#sideTog').click(); document.querySelector('[data-tab=manual]').click(); 1`); await wait(2500); await js(`document.querySelector('#msDim [data-dim="3d"]').click(); 1`); await wait(800); await shot('mini_3d.png');
      console.log('DIM3', await js(`JSON.stringify({ styles: [...document.querySelectorAll('#msStyle option')].map(o=>o.value), people: document.querySelectorAll('.msp').length, mini: document.body.classList.contains('sidemini') })`));
      await js(`document.querySelector('#msDim [data-dim="2d"]').click(); document.querySelector('#sideTog').click(); 1`); await wait(800); console.log('DIM2', await js(`JSON.stringify({ styles: [...document.querySelectorAll('#msStyle option')].map(o=>o.value), people: document.querySelectorAll('.msp').length, mini: document.body.classList.contains('sidemini') })`));
      await js(`document.querySelector('[data-tab=new]').click(); document.querySelector('#nvDim [data-dim="3d"]').click(); 1`); await wait(600); console.log('NV3', await js(`[...document.querySelectorAll('#style option')].map(o=>o.value).join()`)); await js(`document.querySelector('#nvDim [data-dim="2d"]').click(); 1`);
      app.quit(); return; }
    if (process.argv.includes('--dash')) { const js = (c) => win.webContents.executeJavaScript(c); await wait(9000); fs.writeFileSync(path.join(dir, 'dash.png'), (await win.webContents.capturePage()).toPNG()); console.log('HEALTH', await js(`JSON.stringify([...document.querySelectorAll('.hrow')].map((r) => r.textContent))`)); await js(`document.querySelector('#tabs [data-tab=new]').click(); 1`); await wait(1500); fs.writeFileSync(path.join(dir, 'dash_new.png'), (await win.webContents.capturePage()).toPNG()); app.quit(); return; }
    if (process.argv.includes('--v128')) { const js = (c) => win.webContents.executeJavaScript(c); const shot = async (n) => fs.writeFileSync(path.join(dir, n), (await win.webContents.capturePage()).toPNG()); await wait(1500);
      const PZD = process.env.AV_PZ; const files = {}; for (const k of ['head', 'body', 'armU', 'armL', 'legU', 'legL']) files[k] = (await H['puppet:pick']({ folder: 'robo', part: k, src: path.join(PZD, k + '.png') })).file; const single = (await H['puppet:pick']({ folder: 'cut', part: 'single', src: path.join(PZD, 'single.png') })).file;
      const robo = await H['cast:create']({ name: 'Robo', gender: 'male', age: 'adult', puppet: { mode: 'parts', files, mouth: true, mouthY: -0.3 } }); const cut = await H['cast:create']({ name: 'Cutout', gender: 'male', age: 'adult', puppet: { mode: 'single', files: { single } } }); const other = (await H['cast:list']()).find((c) => !c.puppet);
      await js(`document.querySelector('[data-tab=chars]').click(); window.AVReloadCast(); 1`); await wait(2500); await shot('g_list.png');
      await js(`window.AVDesign(${JSON.stringify(robo.id)}); 1`); await wait(3500); await shot('g_design.png'); await js(`document.querySelector('#dzClose').click(); 1`); await wait(500);
      const bl = (await H['bg:list']()).list.filter((b) => (b.tags || []).includes('flat'));
      await H['manual:create']({ title: 'Puppet test', style: 'flat2d', category: 'drama', language: 'hinglish', scenes: [{ title: 'Puppets', background: bl[2]?.id || bl[0]?.id, time: 'day', seconds: 10, chars: [robo.id, cut.id, other.id] }] });
      for (let i = 0; i < 300 && !queue.some((j) => j.status === 'edit' || j.status === 'error'); i++) await wait(1000); const j = queue.find((x) => x.status === 'edit'); if (!j) { console.log('NO EDIT JOB', queue.map((x) => x.status + ' ' + (x.error || ''))); app.quit(); return; }
      console.log('OPEN', await js(`window.AVOpenEditor(${JSON.stringify(j.id)}).then(() => "ok", (e) => String(e.stack))`)); await wait(4000);
      const t = JSON.parse(fs.readFileSync(path.join(edWork(j.id), 'edit_timeline.json'), 'utf8')); const sc = t.scenes[0]; const ids = sc.cast.filter((x) => x !== 'narrator'); console.log('CAST', JSON.stringify(ids), JSON.stringify(t.story.characters.map((c) => [c.id, !!c.puppet])));
      const rid = t.story.characters.find((c) => c.puppet?.mode === 'parts')?.id, cid = t.story.characters.find((c) => c.puppet?.mode === 'single')?.id;
      t.edits = { ...(t.edits || {}), pos: { 0: { [rid]: { x: 0.25, row: 0.2, seat: -1 }, [cid]: { x: 0.75, row: 0.25, seat: -1 } } }, poses: [{ scene: 0, char: rid, at: 2, dur: 2.5, armF: { ang: 142, ext: 1 }, armB: { ang: 142, ext: 1 } }, { scene: 0, char: rid, at: 5, dur: 2, crouch: 1 }], walks: [{ scene: 0, char: cid, toX: 0.5, toRow: 0.3, at: 1.5, dur: 3 }, { scene: 0, char: rid, toX: 0.4, toRow: 0.2, at: 7.5, dur: 2 }] };
      await js(`(async () => { await window.__edTest(${JSON.stringify({})}, true); return 1; })()`).catch(() => 0);
      console.log('TIMING', await js(`(() => { const r = []; for (const t of [1, 3.5, 5, 7]) { const a = performance.now(); window.__edSeek(t, true); r.push([t, Math.round(performance.now() - a)]); } return JSON.stringify(r); })()`)); await wait(1000); await js(`window.__edSeek(5.5, true); 1`); await wait(1500); await shot('g_edit.png');
      if (process.argv.includes('--ptime')) { const a0 = Date.now(); await H['editor:preview']({ id: j.id, tl: t, from: sc.start + 2.6, to: sc.start + 3.2 }, { sender: { send() {} } }); fs.copyFileSync(path.join(JOBS, j.id, 'preview.mp4'), path.join(dir, 'g_prev.mp4')); console.log('PTIME', Date.now() - a0); }
      if (process.argv.includes('--render')) { H['editor:render']({ id: j.id, tl: t }); for (let i = 0; i < 600 && j.status !== 'done' && j.status !== 'error'; i++) await wait(1000); console.log('EDIT RENDER', j.status, j.error || '', j.folder || '', JSON.stringify({ s0: sc.start })); }
      app.quit(); return; }
    if (process.argv.includes('--manual-ui')) { const js = (c) => win.webContents.executeJavaScript(c); const shot = async (n) => fs.writeFileSync(path.join(dir, n), (await win.webContents.capturePage()).toPNG()); await wait(1500);
      let cast = castLib.listCast ? castLib.listCast() : await H['cast:list'](); if ((cast || []).length < 4) { await H['cast:generate']({ count: 6 }); cast = await H['cast:list'](); } const ids = cast.slice(0, 4).map((c) => c.id);
      await js(`document.querySelector('[data-tab=manual]').click(); 1`); await wait(2500); await shot('ms_tab.png');
      const bl = (await H['bg:list']()).list.filter((b) => (b.tags || []).includes('flat'));
      await H['manual:create']({ title: 'Manual test', style: 'flat2d', category: 'drama', language: 'hinglish', scenes: [{ title: 'Cafe wait', background: bl[0]?.id, time: 'day', seconds: 12, chars: ids.slice(0, 2) }, { title: 'Park walk', background: bl[1]?.id, time: 'evening', seconds: 10, chars: ids.slice(1, 3) }] });
      for (let i = 0; i < 300 && !queue.some((j) => j.status === 'edit' || j.status === 'error'); i++) await wait(1000); const j = queue.find((x) => x.status === 'edit'); if (!j) { console.log('NO EDIT JOB', queue.map((x) => x.status + ' ' + (x.error || ''))); app.quit(); return; }
      console.log('OPEN', await js(`window.AVOpenEditor(${JSON.stringify(j.id)}).then(() => "ok", (e) => String(e.stack))`)); await wait(4000); await shot('ms_open.png');
      if (process.env.AV_DL) { const jn = queue.filter((x) => x.status === 'edit').pop(); await js(`window.AVOpenEditor(${JSON.stringify(jn.id)}).then(() => 1)`); await wait(4000);
        const L = async () => js(`JSON.stringify({ lines: window.__EDX.ED.tl.lines.map((l) => [l.char, +l.start.toFixed(2), +l.end.toFixed(2), l.english.slice(0, 20)]), sc: window.__EDX.ED.tl.scenes.map((s) => [+s.start.toFixed(2), +s.end.toFixed(2)]), ppl: window.__EDX.ED.tl.story.characters.map((c) => c.name) })`);
        const s0 = JSON.parse(await L()); console.log('D0', JSON.stringify(s0)); const nm = s0.ppl.filter((n) => n !== 'Narrator'); const f = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`; const a0 = s0.sc[0][0];
        const txt = [`${f(a0 + 2)} ${nm[0]}: Sab log aa gaye kya?`, `${f(a0 + 6)} ${nm[1]} (happy): Haan, sab yahin hain.`, `${f(a0 + 7)} ${nm[0]}: Achha chalo shuru karte hain.`, `${f(s0.sc[1][0] + 3)} Narrator: Thodi der baad.`, `9:99 Nobody: x`].join('\n');
        await js(`document.querySelector('#edRail [data-cat=voice]').click(); 1`); await wait(700); await js(`document.querySelector('[data-act=linelist]').click(); document.querySelector('#dlText').value = ${JSON.stringify(txt)}; document.querySelector('#dlText').dispatchEvent(new Event('input', { bubbles: true })); 1`); await wait(500); await shot('dl_check.png');
        console.log('CHECK', await js(`document.querySelector('#dlCheck').innerText`)); await js(`document.querySelector('#dlText').value = document.querySelector('#dlText').value.split('\\n').slice(0, 4).join('\\n'); document.querySelector('#dlGo').click(); 1`);
        for (let i = 0; i < 150 && !/Added|⚠/.test(await js(`document.querySelector('#dlMsg').textContent`)); i++) await wait(1000); console.log('MSG', await js(`document.querySelector('#dlMsg').textContent`)); console.log('D1', await L()); await shot('dl_done.png');
        await js(`document.querySelector('#dlClose').click(); 1`); await wait(800); await shot('dl_tl.png'); app.quit(); return; }
      if (process.env.AV_V145) { const X = (c) => js(`(async () => { const X = window.__EDX; ${c} })()`); await js(`window.confirm = () => true; window.prompt = () => 'x'; 1`);
        const st = async () => JSON.parse(await X(`return JSON.stringify({ e: { subs: X.ED.tl.edits.subs, vfx: X.ED.tl.edits.vfx, music: X.ED.tl.edits.music, trans: X.ED.tl.edits.trans, subsOn: X.ED.tl.edits.subsOn, dof: X.ED.tl.edits.life?.dof }, dur: +X.ED.tl.duration.toFixed(2), sc: X.ED.tl.scenes.map((s) => [+s.start.toFixed(2), +s.end.toFixed(2)]), lines: X.ED.tl.lines.map((l) => +l.start.toFixed(2)), rows: [...document.querySelectorAll('#edTracks .edtrk .lab')].map((l) => l.textContent.trim()).filter((t) => /Subt|Music|Effects/.test(t)), trm: document.querySelectorAll('#edTracks .trmk').length, msg: document.querySelector('#edMsg').textContent, side: document.querySelector('#edSide')?.innerText.slice(0, 200) })`));
        console.log('V0', JSON.stringify(await st())); await shot('v_0.png');
        await X(`X.seek(1); X.addSub(); return 1`); await wait(800); await js(`const t = document.querySelector('#vSub'); if (t) { t.value = 'Mera apna subtitle'; t.dispatchEvent(new Event('input', { bubbles: true })); t.dispatchEvent(new Event('change', { bubbles: true })); } 1`); await wait(600); await X(`X.seek(2); return 1`); await wait(900); await shot('v_sub.png'); console.log('V1', JSON.stringify(await st()));
        await X(`X.seek(4); X.addFx('flash'); X.seek(6); X.addFx('bw'); return 1`); await wait(500); await X(`X.seek(6.5); return 1`); await wait(900); await shot('v_fx.png');
        await X(`X.ED.inOut = [3, 7]; X.addMusic('cut'); return 1`); await wait(500); console.log('V2', JSON.stringify(await st()));
        await js(`document.querySelector('#edRail [data-cat=fx]').click(); 1`); await wait(700); await shot('v_libfx.png'); await js(`document.querySelector('[data-act=blur]').click(); 1`); await wait(700); console.log('BLUR', JSON.stringify((await st()).e.dof), await js(`document.querySelector('#edMsg').textContent`));
        await js(`document.querySelector('[data-act=trans]').click(); 1`); await wait(700); await shot('v_trans.png'); console.log('TR side', JSON.stringify((await st()).side)); await js(`document.querySelector('[data-tr=white]')?.click(); 1`); await wait(500); console.log('TR', JSON.stringify((await st()).e.trans));
        await js(`document.querySelector('#edRail [data-cat=text]').click(); 1`); await wait(700); await shot('v_libtext.png'); await js(`document.querySelector('#edRail [data-cat=audio]').click(); 1`); await wait(700); await shot('v_libaudio.png');
        const b0 = await st();
        const a = b0.sc[0][0] + 8, b = a + 3; await X(`X.cutRange(${a}, ${b}); return 1`); for (let i = 0; i < 120 && !/emoved/.test((await st()).msg); i++) await wait(1000); const b1 = await st(); console.log('CUT', a, b, JSON.stringify({ before: [b0.dur, b0.sc, b0.lines], after: [b1.dur, b1.sc, b1.lines], e: b1.e, msg: b1.msg })); await shot('v_cut.png');
        await X(`X.ED.inOut = [2, 5]; X.drawAll(); document.querySelector('.subtrk')?.scrollIntoView({ block: 'center' }); return 1`); await wait(500); console.log('ROWS', JSON.stringify((await st()).rows), (await st()).trm); await shot('v_range.png');
        app.quit(); return; }
      if (process.env.AV_LINE) { const L = async () => js(`JSON.stringify({ lines: window.__EDX.ED.tl.lines.map((l) => [l.scene, +l.start.toFixed(2), l.english]), sc: window.__EDX.ED.tl.scenes.map((s) => [+s.start.toFixed(2), +s.end.toFixed(2)]), msg: document.querySelector('#edMsg').textContent })`);
        const s0 = JSON.parse(await L()); console.log('L0', JSON.stringify(s0)); const at = s0.sc[0][0] + 5;
        await js(`window.__EDX.addLineAt(${at}); 1`); await wait(900); await js(`document.querySelector('#nlText').value = 'Hello, this line is in the middle.'; document.querySelector('#nlAdd').click(); 1`);
        for (let i = 0; i < 120 && !/added/.test(JSON.parse(await L()).msg); i++) await wait(1000); console.log('L1 asked', at, await L()); await shot('line_add.png');
        const x = window_ => 0; await js(`(() => { const X = window.__EDX; X.ED.sel = 'line:0'; X.seek(${at + 4}); X.drawAll(); return 1; })()`); await wait(800); await shot('line_sel.png');
        console.log('BTN', await js(`document.querySelector('#lMoveHere')?.textContent`)); await js(`document.querySelector('#lMoveHere').click(); 1`);
        for (let i = 0; i < 120 && !/moved/.test(JSON.parse(await L()).msg); i++) await wait(1000); console.log('L2 asked', at + 4, await L()); await shot('line_move.png'); app.quit(); return; }
      if (process.env.AV_ADDP) { const st = async () => JSON.parse(await js(`JSON.stringify({ cast: window.__edTl().scenes[0].cast, rows: [...document.querySelectorAll('#edTracks .edtrk.person .lab')].map((l) => l.textContent.trim()), msg: document.querySelector('#edMsg').textContent })`));
        await js(`window.__edSeek(2, true); document.querySelector('#edRail [data-cat=chars]').click(); 1`); await wait(800); const s0 = await st(); console.log('BEFORE', JSON.stringify(s0));
        for (const kind of ['addlib', 'addlib', 'addstory']) { const name = await js(`(() => { const c = document.querySelector('#edLib [data-${kind}]'); if (!c) return ''; window.__fps = []; let n = 0, last = performance.now(); window.__fpsOn = true; const f = () => { if (!window.__fpsOn) return; n++; const now = performance.now(); if (now - last >= 500) { window.__fps.push(Math.round(n * 1000 / (now - last))); n = 0; last = now; } requestAnimationFrame(f); }; requestAnimationFrame(f); window.__t0 = performance.now(); c.click(); return c.querySelector('b').textContent; })()`);
          if (!name) { console.log('NO', kind); continue; } let m = ''; for (let i = 0; i < 120 && !/Added|⚠|failed|Error/i.test(m); i++) { await wait(500); m = await js(`document.querySelector('#edMsg').textContent`); }
          const r = JSON.parse(await js(`(() => { window.__fpsOn = false; const blk = document.querySelector('.loader, #avLoader'); return JSON.stringify({ secs: +((performance.now() - window.__t0) / 1000).toFixed(1), fps: window.__fps, loader: !!(blk && !blk.hidden && getComputedStyle(blk).display !== 'none') }); })()`));
          await wait(1500); const s1 = await st(); console.log('ADD', kind, name, '|', m, '|', JSON.stringify(r), '| cast', s1.cast.length, '| rows', s1.rows.length); }
        await js(`document.querySelector('#edRail [data-cat=chars]').click(); 1`); await wait(500); await shot('addp_libclosed.png'); console.log('LIBCLOSED', await js(`JSON.stringify((() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [Math.round(b.left), Math.round(b.width)]; }; return { main: r('.edmain'), side: r('.edside'), view: r('.edview') }; })())`));
        await js(`document.querySelector('#edSideTog').click(); 1`); await wait(500); await shot('addp_bothclosed.png'); console.log('BOTHCLOSED', await js(`JSON.stringify((() => { const b = document.querySelector('.edmain').getBoundingClientRect(); return [Math.round(b.left), Math.round(b.width)]; })())`)); await js(`document.querySelector('#edSideTog').click(); document.querySelector('#edRail [data-cat=chars]').click(); 1`);
        await js(`document.querySelector('.edmain').scrollTop = 9999; 1`); await wait(600); await shot('addp.png'); console.log('AFTER', JSON.stringify(await st()));
        app.quit(); return; }
      if (process.env.AV_SMOKE) { const T = async (label, code, w = 300) => { const r = await js(`(async () => { const a = performance.now(); ${code}; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return Math.round(performance.now() - a); })()`).catch((e) => 'ERR ' + e.message); await wait(w); console.log('SMOKE', label, r + ' ms'); };
        await T('seek x10', `for (let i = 0; i < 10; i++) window.__edSeek(1 + i * 1.7, true)`);
        await T('timeline redraw (per person)', `document.querySelector('.blk.scene').click()`);
        await T('view by type', `const v = document.querySelector('#edView'); v.value = 'type'; v.dispatchEvent(new Event('change'))`); await T('view per person', `const v = document.querySelector('#edView'); v.value = 'person'; v.dispatchEvent(new Event('change'))`);
        for (const c of ['chars', 'bgs', 'objects', 'acting', 'voice', 'camera', 'text', 'audio', 'fx', 'ready', 'make']) await T('library ' + c, `document.querySelector('#edRail [data-cat=${c}]').click()`, 150);
        await T('person menu', `document.querySelector('#edRail [data-cat=chars]').click(); document.querySelector('#edLib [data-person]').click()`); await T('close menu', `document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'})); window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}))`);
        await T('hide/show panels', `document.querySelector('#edSideTog').click(); document.querySelector('#edLibTog').click(); document.querySelector('#edSideTog').click(); document.querySelector('#edLibTog').click()`);
        await T('zoom timeline x6', `const z = document.querySelector('#edZoom'); for (const v of [10, 30, 80, 160, 44, 20]) { z.value = v; z.dispatchEvent(new Event('input')); }`);
        console.log('SMOKE playback fps', await js(`(async () => { document.querySelector('#edPlay').click(); let n = 0; const a = performance.now(); await new Promise((r) => { const f = () => { n++; if (performance.now() - a < 3000) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); }); document.querySelector('#edPlay').click(); return Math.round(n / ((performance.now() - a) / 1000)); })()`));
        console.log('SMOKE heap MB', await js(`Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6)`));
        await js(`document.querySelector('#edClose').click(); 1`); await wait(800);
        for (const tab of ['dash', 'new', 'manual', 'studio', 'queue', 'library', 'chars', 'bgs', 'settings', 'help']) await T('tab ' + tab, `document.querySelector('[data-tab=${tab}]').click()`, 1200);
        await T('menu small/big', `document.querySelector('#sideTog').click(); document.querySelector('#sideTog').click()`);
        await T('AI maker open/close', `window.AVCharMaker(); document.querySelector('#cmkClose').click()`); await T('3D builder open', `await window.AVChar3D()`, 6000); console.log('SMOKE 3D', await js(`document.querySelector('#c3dInfo').textContent`)); await js(`document.querySelector('#c3dClose').click(); 1`);
        await T('2D/3D switch', `document.querySelector('[data-tab=manual]').click(); document.querySelector('#msDim [data-dim="3d"]').click(); document.querySelector('#msDim [data-dim="2d"]').click()`);
        await shot('smoke_end.png'); console.log('SMOKE heap MB end', await js(`Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6)`)); app.quit(); return; }
      if (process.env.AV_SHELL) { const sh = async (n) => { await wait(900); await shot(n); console.log(n, await js(`JSON.stringify(window.__shell())`)); };
        await js(`window.__edSeek(3, true); 1`); await sh('sh_chars.png');
        await js(`document.querySelector('#edLib [data-person]').click(); 1`); await sh('sh_float_lib.png');
        await js(`document.querySelector('#edFloat [data-f=spin]').click(); 1`); await sh('sh_spin.png'); console.log('POSES', await js(`JSON.stringify(window.__edTl().edits.poses.map(p=>[p.char,p.spin]))`));
        const pt = await js(`(() => { const r = document.querySelector('#edOv').getBoundingClientRect(); for (let y = 0.3; y < 0.95; y += 0.03) for (let x = 0.05; x < 0.95; x += 0.02) { const id = window.AVEditor.pick(x, y); if (id) return JSON.stringify([r.left + x * r.width, r.top + y * r.height, id]); } return 'null'; })()`); console.log('PICK', pt);
        const P = JSON.parse(pt); if (P) { win.webContents.sendInputEvent({ type: 'mouseDown', x: Math.round(P[0]), y: Math.round(P[1]), button: 'left', clickCount: 1 }); win.webContents.sendInputEvent({ type: 'mouseUp', x: Math.round(P[0]), y: Math.round(P[1]), button: 'left', clickCount: 1 }); await sh('sh_float_stage.png'); console.log('WALKS', await js(`window.__edTl().edits.walks?.length || 0`));
          await js(`document.querySelector('#edFloat [data-f=far]')?.click(); 1`); await sh('sh_far.png'); console.log('POS', await js(`JSON.stringify(window.__edTl().edits.pos)`)); }
        for (const c of ['bgs', 'objects', 'acting', 'voice', 'camera', 'text', 'audio', 'fx', 'ready', 'make']) { await js(`document.querySelector('#edRail [data-cat=${c}]').click(); 1`); await sh('sh_' + c + '.png'); }
        await js(`document.querySelector('#edSteps [data-step="3"]').click(); document.querySelector('#edNext').click(); 1`); await sh('sh_next.png');
        await js(`window.__edSeek(4.2, true); document.querySelector('#edRail [data-cat=chars]').click(); document.querySelector('.edmain').scrollTop = 9999; 1`); await sh('sh_rows.png');
        await js(`document.querySelector('#edView').value='type'; document.querySelector('#edView').dispatchEvent(new Event('change')); 1`); await sh('sh_type.png');
        await js(`document.querySelector('#edView').value='person'; document.querySelector('#edView').dispatchEvent(new Event('change')); 1`);
        await js(`document.querySelector('#edRail [data-cat=bgs]').click(); 1`); await wait(500); await js(`[...document.querySelectorAll('#edLib .bgc')].find(b=>!b.classList.contains('on'))?.click(); 1`); await wait(4000); await shot('sh_bgset.png'); console.log('BG', await js(`window.__edTl().scenes.map(s=>s.background).join()`));
        app.quit(); return; }
      await js(`document.querySelector('.edtabs [data-tab=pal]').click(); 1`); await wait(800); await js(`document.querySelector('.chip.propchip')?.click(); 1`); await wait(2500); await shot('ms_prop.png'); console.log('PROPS', await js(`document.querySelectorAll('.blk.prop').length`));
      await js(`document.querySelector('.edtabs [data-tab=edit]').click(); document.querySelector('.blk.scene')?.click(); 1`); await wait(1000); await shot('ms_scene.png');
      const p0 = await js(`document.querySelectorAll('#apWho option').length`); await js(`document.querySelector('#apAdd')?.click(); 1`); let msg = ''; for (let i = 0; i < 90 && !/Added/.test(msg); i++) { await wait(1000); msg = await js(`document.querySelector('#edMsg').textContent`); } await wait(2000); await shot('ms_added.png');
      const t = JSON.parse(fs.readFileSync(path.join(edWork(j.id), 'edit_timeline.json'), 'utf8')); const sc = t.scenes[0]; const t0chars = t.story.characters; const cs = sc.cast.filter((x) => x !== 'narrator'); console.log('ADD PERSON', p0, msg, JSON.stringify(sc.cast));
      if (process.env.AV_FIX6) { const T0 = JSON.parse(await js(`JSON.stringify(window.__edTl())`)); const c0 = T0.scenes[0].cast.filter((x) => x !== 'narrator'); const st = T0.scenes[0].start;
        await js(`(async () => { await window.__edTest(${JSON.stringify({ walks: [{ scene: 0, char: c0[0], toX: 0.3, toRow: 0.2, at: 1, dur: 4 }, { scene: 0, char: c0[1], toX: 0.6, toRow: 0.2, at: 2, dur: 4 }, { scene: 0, char: c0[0], toX: 0.5, toRow: 0.2, at: 3, dur: 3 }] })}, false); return 1; })()`); await wait(1200); await js(`window.__edSeek(${st + 2}, false); document.querySelector('.blk.scene').click(); 1`); await wait(800);
        console.log('DBG', await js(`JSON.stringify({ blk: [...document.querySelectorAll('#edTracks .blk')].map((b) => b.className).slice(0, 30), walks: (window.__edTl().edits.walks || []).length, err: window.__lastErr || null })`));
        console.log('LANES', await js(`JSON.stringify([...document.querySelectorAll('.blk.walk')].map((b) => b.style.top) .concat([document.querySelector('.blk.walk').parentElement.style.height]))`)); await js(`document.querySelector('.blk.walk').scrollIntoView({ block: 'center' }); 1`); await wait(400); await shot('fx_lanes.png');
        await js(`document.querySelector('#edAddLine').click(); 1`); await wait(1200); console.log('ADDLINE', await js(`JSON.stringify({ open: document.querySelector('#nlText')?.closest('details')?.open, focus: document.activeElement?.id, msg: document.querySelector('#edMsg').textContent })`));
        await js(`window.__edSeek(${st + 1}, true); document.querySelector('.blk.scene').click(); 1`); await wait(800); const who = await js(`document.querySelector('#apWho')?.value || ''`); await js(`document.querySelector('#apWho').closest('details').open = true; document.querySelector('#apAdd').click(); 1`);
        let m = ''; for (let i = 0; i < 90 && !/Added|⚠/.test(m); i++) { await wait(1000); m = await js(`document.querySelector('#edMsg').textContent`); } await wait(1500);
        console.log('ADDPERSON', who, m, await js(`JSON.stringify({ chars: window.__edTl().story.characters.map((c) => c.id), cast0: window.__edTl().scenes[0].cast, seen: (window.AVEditor.inspect(${st + 1})?.chars || []).map((c) => c.id), busy: !document.querySelector('#busy')?.hidden })`)); await shot('fx_person.png'); app.quit(); return; }
      if (process.env.AV_ENTER) { const T0 = JSON.parse(await js(`JSON.stringify(window.__edTl())`)); const st = T0.scenes[0].start; const X = (t) => js(`JSON.stringify((window.AVEditor.inspect(${t})?.chars || []).map((c) => [c.id, +c.x.toFixed(2)]))`);
        await js(`window.__edSeek(${st + 1}, true); document.querySelector('.blk.scene').click(); 1`); await wait(1000); console.log('BEFORE', await X(st + 0.5)); await js(`document.querySelectorAll('.edch')[1].querySelector('[data-enter="1"]').click(); 1`); await wait(1000); console.log('MSG', await js(`document.querySelector('#edMsg').textContent`));
        for (const dt of [0.5, 2, 4, 7]) console.log('T' + dt, await X(st + dt)); for (const [n, dt] of [['e1', 0.5], ['e2', 2.5], ['e3', 6]]) { await js(`window.__edSeek(${st + dt}, true); 1`); await wait(900); await shot(n + '.png'); } app.quit(); return; }
      if (process.env.AV_FORE) { const T0 = JSON.parse(await js(`JSON.stringify(window.__edTl())`)); const c0 = T0.scenes[0].cast.filter((x) => x !== 'narrator'); const t1 = T0.scenes[0].start + 1;
        await js(`(async () => { await window.__edTest(${JSON.stringify({ overlap: { 0: { all: true } }, pos: { 0: { [c0[0]]: { x: 0.18, row: 0.85, seat: -2 }, [c0[1]]: { x: 0.28, row: 0.15, seat: -1 } } } })}, true); return 1; })()`); await wait(1500); await js(`window.__edSeek(${t1}, true); document.querySelector('.blk.scene').click(); 1`); await wait(1000); await shot('f_before.png');
        await js(`document.querySelector('#foreDraw').click(); 1`); await wait(400);
        await js(`(() => { const ov = document.querySelector('#edOv'); const r = ov.getBoundingClientRect(); const P = (x, y) => ({ bubbles: true, clientX: r.left + r.width * x, clientY: r.top + r.height * y, button: 0 }); ov.dispatchEvent(new MouseEvent('mousedown', P(0.03, 0.53))); window.dispatchEvent(new MouseEvent('mousemove', P(0.2, 0.7))); window.dispatchEvent(new MouseEvent('mouseup', P(0.37, 0.8))); return 1; })()`); await wait(1200);
        console.log('FORE', await js(`JSON.stringify({ fore: window.__edTl().edits.fore, msg: document.querySelector('#edMsg').textContent })`)); await js(`window.__edSeek(${t1 + 0.1}, true); 1`); await wait(1000); await shot('f_after.png'); await js(`window.__edSeek(${t1 + 0.1}, false); 1`); await wait(1000); await shot('f_after_cam.png'); await js(`(async () => { const T = window.__edTl(); T.edits.fore[0][0].depth = 1; await window.__edTest({ fore: T.edits.fore }, true); return 1; })()`); await wait(1500); await js(`window.__edSeek(${t1 + 0.2}, true); 1`); await wait(1000); await shot('f_depth1.png'); app.quit(); return; }
      if (process.env.AV_CAMS) { const C = () => js(`JSON.stringify({ cams: (window.__edTl().edits.cams || []).map((c) => [c.type, c.t0, c.t1, c.char]), msg: document.querySelector('#edMsg').textContent })`);
        await js(`window.__edSeek(${sc.start + 2}, false); document.querySelector('#edAddCam').click(); 1`); await wait(1000); console.log('BUTTON', await C()); await shot('cam_btn.png');
        await js(`window.__edSeek(${sc.start + 6}, false); document.querySelector('.edtabs [data-tab=pal]').click(); 1`); await wait(600); await js(`[...document.querySelectorAll('.chip.pal')].find((c) => c.dataset.it.includes('"cam":"low"')).click(); 1`); await wait(1000); console.log('PALETTE', await C());
        await js(`(() => { const tr = document.querySelector('.camtrk'); tr.scrollIntoView({ block: 'center' }); const r = tr.getBoundingClientRect(); const t = document.querySelector('#edTracks'); const x = r.left + (${sc.start + 9.5}) * 44 - t.scrollLeft; tr.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, clientX: x, clientY: r.top + 10 })); return 1; })()`); await wait(1000); console.log('DBLCLICK', await C());
        await js(`(() => { const tr = document.querySelector('.camtrk'); const r = tr.getBoundingClientRect(); const t = document.querySelector('#edTracks'); const x = r.left + (${sc.start + 12}) * 44 - t.scrollLeft; tr.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: x, clientY: r.top + 10 })); return 1; })()`); await wait(500); console.log('CTX ROWS', await js(`[...document.querySelectorAll('#edCtx button')].map((b) => b.textContent).join(' | ')`)); await js(`document.querySelector('#edCtx button').click(); 1`); await wait(1000); console.log('CTX', await C()); await shot('cam_ctx.png'); app.quit(); return; }
      if (process.env.AV_CLOSE) { const T0 = JSON.parse(await js(`JSON.stringify(window.__edTl())`)); const c0 = T0.scenes[0].cast.filter((x) => x !== 'narrator'); const t1 = T0.scenes[0].start + 1;
        const X = () => js(`JSON.stringify((window.AVEditor.inspect(${t1})?.chars || []).map((c) => [c.id, +c.x.toFixed(3), c.sit]))`);
        await js(`(async () => { await window.__edTest(${JSON.stringify({ pos: { 0: { [c0[0]]: { x: 0.45, row: 0.2, seat: -1 }, [c0[1]]: { x: 0.5, row: 0.2, seat: -1 } } } })}, true); return 1; })()`); await wait(1200); console.log('SPACED', await X()); await js(`window.__edSeek(${t1}, true); 1`); await wait(800); await shot('c_spaced.png');
        await js(`window.__edSeek(${t1}, true); document.querySelector('.blk.scene').click(); 1`); await wait(800); await js(`document.querySelector('#ovAll').click(); 1`); await wait(800); console.log('CLOSE', await X()); await js(`window.__edSeek(${t1}, true); 1`); await wait(800); await shot('c_close.png');
        await js(`(async () => { await window.__edTest(${JSON.stringify({ pos: { 0: { [c0[0]]: { x: 0.45, row: 0.2, seat: -2 }, [c0[1]]: { x: 0.52, row: 0.2, seat: -2 } } } })}, true); return 1; })()`); await wait(1200); console.log('SIT FREE', await X()); await js(`window.__edSeek(${t1}, true); 1`); await wait(800); await shot('c_sit.png'); app.quit(); return; }
      if (process.env.AV_SCENES) { const S = () => js(`JSON.stringify({ n: window.__edTl().scenes.length, sc: window.__edTl().scenes.map((x) => [x.index, +(x.end - x.start).toFixed(1), x.background, x.cast.length]), poses: (window.__edTl().edits.poses || []).map((p) => [p.scene, p.at, p.label]), pos: Object.keys(window.__edTl().edits.pos || {}), msg: document.querySelector('#edMsg').textContent })`);
        const T0 = JSON.parse(await js(`JSON.stringify(window.__edTl())`)); const c1 = T0.scenes[1].cast.filter((x) => x !== 'narrator'); await js(`(async () => { await window.__edTest(${JSON.stringify({ poses: [{ scene: 1, char: c1[0], at: 1, dur: 2, label: 'S2 wave', armF: { ang: 140, ext: 1 } }], pos: { 1: { [c1[0]]: { x: 0.3, row: 0.2, seat: -1 } } } })}, true); return 1; })()`); await wait(1200); console.log('START', await S());
        const ctx = async (label) => { await js(`(() => { const b = document.querySelectorAll('.blk.scene')[0]; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: r.left + 20, clientY: r.top + 5 })); return 1; })()`); await wait(400); return js(`(() => { const btn = [...document.querySelectorAll('#edCtx button')].find((x) => x.textContent.includes(${JSON.stringify(label)})); if (!btn) return 'no ' + ${JSON.stringify(label)}; btn.click(); return 'ok'; })()`); };
        const waitMsg = async (re) => { for (let i = 0; i < 90; i++) { await wait(1000); if (re.test(await js(`document.querySelector('#edMsg').textContent`))) return; } };
        console.log('ADD', await ctx('Add a new scene')); await waitMsg(/added/); console.log('AFTER ADD', await S()); await shot('sc_add.png');
        console.log('DUP', await ctx('Duplicate')); await waitMsg(/duplicated/); console.log('AFTER DUP', await S());
        console.log('MOVE', await ctx('Move this scene later')); await waitMsg(/moved/); console.log('AFTER MOVE', await S());
        await js(`window.confirm = () => true; 1`); console.log('DEL', await ctx('Delete scene')); await waitMsg(/deleted/); console.log('AFTER DEL', await S()); await shot('sc_del.png'); app.quit(); return; }
      if (process.env.AV_PLACES) { const T0 = JSON.parse(await js(`JSON.stringify(window.__edTl())`)); const c0 = T0.scenes[0].cast.filter((x) => x !== 'narrator'), c1 = T0.scenes[1].cast.filter((x) => x !== 'narrator'); console.log('CASTS', JSON.stringify([c0, c1, T0.scenes.map((x) => x.background)]));
        const pos = { 0: Object.fromEntries(c0.map((id, i) => [id, { x: [0.2, 0.75, 0.5][i % 3], row: [0.1, 0.4, 0.25][i % 3], seat: -1, face: i % 2 ? -1 : 1 }])) }; await js(`(async () => { await window.__edTest(${JSON.stringify({ pos })}, true); return 1; })()`); await wait(1500);
        await js(`window.__edSeek(${T0.scenes[0].start + 1}, true); document.querySelector('.blk.scene').click(); 1`); await wait(1000); await js(`document.querySelector('#plTo').value = 'next'; document.querySelector('#plCopy').click(); 1`); await wait(1200);
        console.log('PLACES', await js(`JSON.stringify({ pos: window.__edTl().edits.pos, msg: document.querySelector('#edMsg').textContent })`)); await js(`window.__edSeek(${T0.scenes[1].start + 1}, true); 1`); await wait(1500); await js(`window.__edSeek(${T0.scenes[1].start + 1.1}, true); 1`); await wait(1200); await shot('pl_s2.png'); await js(`window.__edSeek(${T0.scenes[0].start + 1}, true); 1`); await wait(1200); await shot('pl_s1.png'); app.quit(); return; }
      if (process.env.AV_TURNTEST) { const S = () => js(`JSON.stringify({ poses: (window.__edTl().edits.poses || []).map((p) => [p.char, p.rot, p.spin]), rot: !!document.querySelector('#pRot'), msg: document.querySelector('#edMsg').textContent })`);
        await js(`window.__edSeek(${sc.start + 2}, true); document.querySelector('.blk.scene').click(); 1`); await wait(1000); await shot('t_row.png'); await js(`document.querySelector('.edch [data-turn]').click(); 1`); await wait(1200); await shot('t_panel.png'); console.log('ROW TURN', await S());
        await js(`document.querySelector('.edtabs [data-tab=pal]').click(); 1`); await wait(600); await js(`document.querySelector('[data-turnq]').click(); 1`); await wait(1000); console.log('PAL SPIN', await S()); app.quit(); return; }
      if (process.env.AV_BADCAST) { await js(`(async () => { const T = window.__edTl(); return 1; })()`); const T = JSON.parse(await js(`JSON.stringify(window.__edTl())`)); T.scenes[0].cast.push('ghost', 'narrator'); T.scenes[0].initial = [...(T.scenes[0].initial || []), 'ghost'];
        const a0 = Date.now(); try { await H['editor:preview']({ id: j.id, tl: T, from: T.scenes[0].start + 1, to: T.scenes[0].start + 1.5 }, { sender: { send() {} } }); console.log('BADCAST PREVIEW OK', Date.now() - a0); } catch (e) { console.log('BADCAST PREVIEW FAIL', e.message); } app.quit(); return; }
      if (process.env.AV_PARKONLY) { const s1 = JSON.parse(await js(`JSON.stringify(window.__edTl().scenes[1])`)); await js(`window.__edSeek(${s1.start + 3}, false); 1`); await wait(2500); await shot('p_first.png'); console.log('DBG', await js(`JSON.stringify(globalThis.__dbg)`)); await js(`window.__edSeek(${s1.start + 3.2}, false); 1`); await wait(1500); await shot('p_second.png'); app.quit(); return; }
      if (process.argv.includes('--v132')) { const drawn = t0chars.find((c) => !c.puppet && sc.cast.includes(c.id))?.id || sc.cast[0];
        await js(`window.__edSeek(${sc.start + 2}, true); document.querySelector('.blk.scene').click(); 1`); await wait(1200); await js(`document.querySelector('#ambAddT')?.closest('details').scrollIntoView(); 1`); await shot('a_list.png');
        console.log('AUTO', await js(`JSON.stringify([...document.querySelectorAll('.ambrow b')].map((b) => b.textContent))`));
        for (const ty of ['birds', 'rain']) { await js(`document.querySelector('#ambAddT').value = '${ty}'; document.querySelector('#ambAdd').click(); 1`); await wait(700); }
        await js(`(() => { const rows = [...document.querySelectorAll('.ambrow')]; const st = rows.find((r) => r.textContent.includes('Steam')); if (st) { const r = st.querySelector('[data-ak=speed]'); r.value = 3; r.oninput(); r.onchange(); } const du = [...document.querySelectorAll('.ambrow')].find((r) => r.textContent.includes('Dust')); du?.querySelector('[data-amdel]').click(); return 1; })()`); await wait(800);
        console.log('MINE', await js(`JSON.stringify(window.__edTl().edits.ambient)`));
        await js(`window.__edSeek(${sc.start + 2}, false); 1`); await wait(1200); await shot('a_life.png'); await js(`window.__edSeek(${sc.start + 2.5}, false); 1`); await wait(1200); await shot('a_life2.png'); console.log('AMB', await js(`JSON.stringify(globalThis.__amb || null)`)); { const s1 = JSON.parse(await js(`JSON.stringify(window.__edTl().scenes[1])`)); await js(`window.__edSeek(${s1.start + 3}, false); 1`); await wait(1500); await shot('a_park.png'); console.log('PARK AUTO', await js(`JSON.stringify(window.AVEditor.ambientAuto(1))`)); await js(`(async () => { await window.__edTest(${JSON.stringify({ life: { dof: 0 } })}, false); return 1; })()`); await js(`window.__edSeek(${s1.start + 3}, false); 1`); await wait(1500); await shot('a_park_nodof.png'); await js(`(async () => { await window.__edTest(${JSON.stringify({ ambient: { 1: [] } })}, false); return 1; })()`); await js(`window.__edSeek(${s1.start + 3}, false); 1`); await wait(1500); await shot('a_park_noamb.png'); console.log('PARK INFO', await js(`JSON.stringify({ shot: window.__edTl().shots.filter((x) => x.t0 <= ${s1.start + 3} && x.t1 > ${s1.start + 3}), s1: window.__edTl().scenes[1].start })`)); } if (process.env.AV_QUICK) { app.quit(); return; }
        await js(`document.querySelector('.blk.scene').click(); 1`); await wait(800); await js(`(() => { const p = document.querySelector('#grP'); p.value = 'night'; p.onchange({ target: p }); return 1; })()`); await wait(800); await js(`(() => { const v = document.querySelector('#grV'); v.value = 1.5; v.oninput({ target: v }); v.onchange(); return 1; })()`); await wait(800); await shot('a_grade.png');
        await js(`(async () => { await window.__edTest(${JSON.stringify({ grade: {}, poses: [{ scene: 0, char: 'DRAWN', at: 4, dur: 3, spin: true }] }).replace(/DRAWN/g, drawn)}, false); return 1; })()`); await wait(1500);
        for (const [n, dt] of [['a_spin1', 4.45], ['a_spin2', 4.7], ['a_spin3', 5.2], ['a_spin4', 5.6]]) { await js(`window.__edSeek(${sc.start + dt}, true); 1`); await wait(700); await shot(n + '.png'); }
        const T = JSON.parse(await js(`JSON.stringify(window.__edTl())`)); T.edits.cams = [{ t0: sc.start + 6, t1: sc.start + 9, type: 'cu', char: drawn }];
        await js(`(async () => { await window.__edTest(${JSON.stringify({ cams: [{ t0: 0, t1: 0, type: 'cu' }] })}, false); return 1; })()`).catch(() => 0);
        T.edits.render = { fps: 60, mblur: 2, aa: true }; const a0 = Date.now(); await H['editor:preview']({ id: j.id, tl: T, from: sc.start + 6.5, to: sc.start + 7.5 }, { sender: { send() {} } }); fs.copyFileSync(path.join(JOBS, j.id, 'preview.mp4'), path.join(dir, 'a_q.mp4')); console.log('QUALITY PREVIEW', Date.now() - a0);
        delete T.edits.render; const a1 = Date.now(); await H['editor:preview']({ id: j.id, tl: T, from: sc.start + 6.5, to: sc.start + 7.5 }, { sender: { send() {} } }); fs.copyFileSync(path.join(JOBS, j.id, 'preview.mp4'), path.join(dir, 'a_n.mp4')); console.log('NORMAL PREVIEW', Date.now() - a1);
        app.quit(); return; }
      if (process.argv.includes('--v131')) { const msg = () => js(`document.querySelector('#edMsg').textContent`); const ids = sc.cast.filter((x) => x !== 'narrator');
        await js(`window.__edSeek(${sc.start + 1}, true); document.querySelector('.blk.scene').click(); 1`); await wait(800); await js(`(() => { const w = document.querySelector('#nlWho'); w.value = ${JSON.stringify(ids[0])}; document.querySelector('#nlEmo').value = 'surprised'; document.querySelector('#nlText').value = 'Arre! Tum yahan kaise? Main to soch raha tha tum shehar mein ho, kitne din baad mile hain hum!'; document.querySelector('#nlAdd').click(); return 1; })()`);
        for (let i = 0; i < 90; i++) { await wait(1000); if (/✓|added/i.test(await msg())) break; } await wait(2000); const L = JSON.parse(await js(`JSON.stringify(window.__edInfoLine())`)); console.log('LINE', JSON.stringify(L));
        await js(`(async () => { await window.__edTest(${JSON.stringify({ life: { idle: 2, listen: 2, overshoot: 2, squash: 2, swing: 2, foot: 1.5 }, pos: { 0: { [ids[0]]: { x: 0.3, row: 0.2, seat: -1 }, [ids[1]]: { x: 0.6, row: 0.2, seat: -1 } } }, poses: [{ scene: 0, char: ids[1], at: 6, dur: 2, jump: 1, armF: { ang: 142, ext: 1 }, armB: { ang: 142, ext: 1 } }, { scene: 0, char: ids[0], at: 9.5, dur: 2.5, armF: { ang: 100, ext: 1 } }], walks: [{ scene: 0, char: ids[0], toX: 0.15, toRow: 0.25, at: 12.5, dur: 2.5, style: 'march' }] })}, true); return 1; })()`); await wait(2500);
        const shots = [['l_idle1', 1.0], ['l_idle2', 3.0], ['l_listen_a', L.start - sc.start + 1.0], ['l_listen_b', L.start - sc.start + 1.3], ['l_jump0', 6.05], ['l_jump1', 6.15], ['l_jump2', 7.0], ['l_jump3', 7.92], ['l_ov0', 9.55], ['l_ov1', 9.75], ['l_ov2', 10.3], ['l_walk', 13.3]];
        for (const [n, dt] of shots) { await js(`window.__edSeek(${sc.start + dt}, true); 1`); await wait(700); await shot(n + '.png'); }
        await js(`document.querySelector('#edLife').click(); 1`); await wait(800); await shot('l_panel.png');
        const t = JSON.parse(await js(`JSON.stringify(window.__edTl())`)); await js(`(async () => { await window.api.call('editor:remix', { id: ${JSON.stringify(j.id)}, tl: ${JSON.stringify(JSON.stringify(t))}.length ? JSON.parse(${JSON.stringify(JSON.stringify(t))}) : null }); return 1; })()`).catch((e) => console.log('REMIX ERR', e.message));
        const a0 = Date.now(); await H['editor:preview']({ id: j.id, tl: t, from: sc.start + 12, to: sc.start + 15 }, { sender: { send() {} } }); fs.copyFileSync(path.join(JOBS, j.id, 'preview.mp4'), path.join(dir, 'l_prev.mp4')); console.log('PREVIEW', Date.now() - a0);
        app.quit(); return; }
      if (process.argv.includes('--v130')) { const S6 = () => js(`JSON.stringify(window.__ed6())`); const key = (k) => js(`document.activeElement?.blur(); window.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(k)} })); 1`); const ids = sc.cast.filter((x) => x !== 'narrator');
        await js(`(async () => { await window.__edTest(${JSON.stringify({ walks: [{ scene: 0, char: ids[0], toX: 0.85, toRow: 0.2, at: 1, dur: 5, ease: 'smooth', style: 'brisk' }], poses: [{ scene: 0, char: ids[1], at: 2, dur: 3, armF: { ang: 140, ext: 1 }, blend: 'slow' }] })}, true); return 1; })()`); for (let i = 0; i < 20; i++) { await wait(1000); if (JSON.parse(await S6()).wave) break; } console.log('WAVE', await S6());
        await js(`document.querySelector('#edBeat').click(); 1`); await wait(500); await js(`window.__edSeek(${sc.start + 3}, true); 1`); await key('m'); await wait(600); await js(`window.__edSeek(${sc.start + 7}, true); 1`); await key('m'); await wait(600); console.log('MARK', await S6());
        await js(`(() => { const s = document.querySelector('#edSolo'); s.value = ${JSON.stringify(ids[0])}; s.onchange(); return 1; })()`); await wait(600); console.log('SOLO', await S6());
        await js(`[...document.querySelectorAll('.edtrk > .lab')].find((l) => l.textContent.startsWith('Poses')).querySelector('[data-tk=lock]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); 1`); await wait(400); await js(`[...document.querySelectorAll('.edtrk > .lab')].find((l) => l.textContent.startsWith('Text')).querySelector('[data-tk=hide]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); 1`); await wait(400); console.log('LOCK/HIDE', await S6());
        for (const t of [1.5, 3.5, 6]) { await js(`window.__edSeek(${sc.start + t}, true); 1`); await wait(300); } await js(`(() => { const m = document.querySelector('#edMini'); const r = m.getBoundingClientRect(); m.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: r.left + r.width * 0.5, clientY: r.top + 5 })); window.dispatchEvent(new MouseEvent('mouseup', {})); return 1; })()`); await wait(500); console.log('MINI', await S6());
        await js(`window.__edSeek(${sc.start + 2}, true); 1`); await wait(500); await shot('v130_full.png'); await js(`document.querySelector('#edTracks').scrollIntoView({ block: 'start' }); document.querySelector('#edTracks').scrollLeft = 0; 1`); await wait(800); await shot('v130_tracks.png');
        await js(`document.querySelector('#edLow').click(); 1`); await wait(4000); console.log('LOW', await S6()); await shot('v130_low.png');
        await js(`[...document.querySelectorAll('.edtrk > .lab')].forEach((l) => { const s = l.querySelector('.tk.on'); }); localStorage.removeItem('av.tracks'); 1`);
        app.quit(); return; }
      if (process.argv.includes('--v129')) { const S5 = () => js(`JSON.stringify(window.__ed5())`); const msg = () => js(`document.querySelector('#edMsg').textContent`); const key = (k, o = {}) => js(`window.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(k)}, ...${JSON.stringify(o)} })); 1`);
        const ids = sc.cast.filter((x) => x !== 'narrator'); const T0 = JSON.parse(await js(`JSON.stringify(window.__edTl().edits || {})`));
        await js(`(async () => { await window.__edTest(${JSON.stringify({ pos: { 0: { [ids[0]]: { x: 0.05, row: 0.1, seat: -1 }, [ids[1]]: { x: 0.05, row: 0.45, seat: -1 }, [ids[2]]: { x: 0.95, row: 0.3, seat: -1 } } }, walks: [{ scene: 0, char: ids[0], toX: 0.9, toRow: 0.1, at: 0.5, dur: 6, style: 'sneak' }, { scene: 0, char: ids[1], toX: 0.9, toRow: 0.45, at: 0.5, dur: 6, style: 'march' }, { scene: 0, char: ids[2], toX: 0.1, toRow: 0.3, at: 0.5, dur: 6, style: 'happy' }] })}, true); return 1; })()`); await wait(2500);
        for (const [n, dt] of [['w_a', 2.2], ['w_b', 2.6], ['w_c', 3.0]]) { await js(`window.__edSeek(${sc.start + dt}, true); 1`); await wait(1200); await shot(n + '.png'); }
        await js(`document.querySelector('.edtabs [data-tab=pal]').click(); 1`); await wait(400); await js(`window.__edSeek(${sc.start + 1}, true); document.querySelector('.edtabs [data-tab=pal]').click(); 1`); await wait(400);
        await js(`[...document.querySelectorAll('.chip.pal')].find((c) => c.dataset.it.includes('"name":"wave_high"')).click(); 1`); await wait(500); await js(`window.__edSeek(${sc.start + 5}, true); document.querySelector('.edtabs [data-tab=pal]').click(); 1`); await wait(400); await js(`[...document.querySelectorAll('.chip.pal')].find((c) => c.dataset.it.includes('"name":"shrug"')).click(); 1`); await wait(800);
        console.log('POSES', await S5());
        const blk = (i, sel = '.blk.pose') => js(`(() => { const b = document.querySelectorAll('${sel}')[${i}]; b.scrollIntoView({ block: 'center', inline: 'nearest' }); const r = b.getBoundingClientRect(); return JSON.stringify([r.left, r.top, r.width, r.height]); })()`);
        const drag = (x0, y0, x1, o = {}) => js(`(() => { const t = document.elementFromPoint(${x0}, ${y0}); const O = { bubbles: true, clientX: ${x0}, clientY: ${y0}, button: 0, ...${JSON.stringify(o)} }; t.dispatchEvent(new MouseEvent('mousedown', O)); window.dispatchEvent(new MouseEvent('mousemove', { ...O, clientX: ${x0} + (${x1} - ${x0}) / 2 })); window.dispatchEvent(new MouseEvent('mousemove', { ...O, clientX: ${x1} })); window.dispatchEvent(new MouseEvent('mouseup', { ...O, clientX: ${x1} })); if (${x1} === ${x0}) t.dispatchEvent(new MouseEvent('click', O)); return t.className; })()`);
        let [l, t_, w, h] = JSON.parse(await blk(0)); await drag(l + w / 2, t_ + h / 2, l + w / 2, {}); let [l2, t2, w2, h2] = JSON.parse(await blk(1)); await drag(l2 + w2 / 2, t2 + h2 / 2, l2 + w2 / 2, { shiftKey: true }); await wait(400); console.log('MULTI', await S5());
        [l, t_, w, h] = JSON.parse(await blk(0)); await drag(l + w / 2, t_ + h / 2, l + w / 2 + 88, {}); await wait(600); console.log('GROUP DRAG (+2s)', await S5());
        await key('Escape'); [l, t_, w, h] = JSON.parse(await blk(0)); await drag(l + 2, t_ + h / 2, l + 2 + 22, {}); await wait(500); console.log('LEFT TRIM (+0.5s)', await S5());
        [l, t_, w, h] = JSON.parse(await blk(0)); await drag(l + w / 2, t_ + h / 2, l + w / 2, {}); await wait(300); const P0 = JSON.parse(await S5()).poses[0]; await js(`window.__edSeek(${sc.start} + ${P0[0]} + ${P0[1]} / 2, false); 1`); await wait(300); await key('s'); await wait(500); console.log('SPLIT', await S5(), await msg());
        await js(`document.querySelector('#edRipple').checked = true; 1`); [l, t_, w, h] = JSON.parse(await blk(0)); await drag(l + w - 2, t_ + h / 2, l + w - 2 + 44, {}); await wait(500); console.log('RIPPLE (+1s)', await S5(), await msg());
        await js(`window.__edSeek(${sc.start + 2}, false); 1`); await js(`document.querySelector('#edTimeIns').click(); 1`); for (let i = 0; i < 60; i++) { await wait(1000); if (/Added|Nothing/.test(await msg())) break; } console.log('ADD TIME', await S5(), await msg());
        await js(`window.__edSeek(${sc.start + 2}, false); 1`); await js(`document.querySelector('#edTimeDel').click(); 1`); for (let i = 0; i < 60; i++) { await wait(1000); if (/Removed|No empty/.test(await msg())) break; } console.log('REMOVE TIME', await S5(), await msg());
        await js(`document.activeElement?.blur(); 1`); await js(`window.__edSeek(${sc.start + 1}, false); 1`); await key('l'); await wait(1200); const a1 = await S5(); await key('k'); await key('.'); await key('.'); await wait(300); console.log('JKL', a1, await S5());
        [l, t_, w, h] = JSON.parse(await blk(0)); await js(`document.elementFromPoint(${l + w / 2}, ${t_ + h / 2}).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: ${l + w / 2}, clientY: ${t_ + h / 2} })); 1`); await wait(500); await shot('w_ctx.png'); console.log('CTX', await S5(), await js(`[...document.querySelectorAll('#edCtx button')].map((b) => b.textContent).join(' | ')`));
        await js(`document.querySelector('#edCtx').hidden = true; document.querySelector('#edSave').click(); 1`); await wait(1500); await js(`document.querySelector('#edHist').click(); 1`); await wait(1500); await shot('w_hist.png'); console.log('HIST', await S5());
        app.quit(); return; }
      if (process.argv.includes('--v127')) { const S3 = () => js(`JSON.stringify(window.__edState4())`); const msg = () => js(`document.querySelector('#edMsg').textContent`); const scn = () => js(`document.querySelector('.blk.scene').click(); 1`);
        await scn(); await wait(800); await js(`window.__edSeek(${sc.start + 1}, true); document.querySelector('.blk.scene').click(); 1`); await wait(800);
        await js(`(() => { const s = document.querySelector('.edch select[data-k=layer]'); s.value = '2'; s.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`); await wait(800); console.log('LAYER', await S3());
        await js(`document.querySelectorAll('.edch')[1].querySelector('[data-look]').click(); 1`); await wait(1000);
        await js(`(() => { const set = (f, v) => { const el = document.querySelector('[data-lk=' + f + ']'); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }; set('outfit', 'police'); set('hat', 'cap'); set('top_color', '#ffcc00'); return 1; })()`); await wait(4000); await shot('f_look.png'); console.log('LOOK', await S3());
        await js(`window.__edSeek(${sc.start + 1}, true); document.querySelector('.blk.scene').click(); 1`); await wait(800); await js(`window.__edSeek(${sc.start + 4}, true); 1`); await wait(500); await js(`document.querySelectorAll('.edch')[2].querySelector('[data-showbtn=appear]').click(); 1`); await wait(800); console.log('SHOW', await S3(), await msg()); await js(`document.querySelector('#swFx').value = 'spin'; document.querySelector('#swFx').onchange({ target: document.querySelector('#swFx') }); 1`); await wait(300);
        await js(`window.__edSeek(${sc.start + 6}, true); document.querySelector('.blk.scene').click(); 1`); await wait(800); await js(`document.querySelector('#grpForm').value = 'line'; document.querySelector('#grpGo').click(); 1`); await wait(300);
        await js(`(() => { const r = document.querySelector('#edOv').getBoundingClientRect(); document.querySelector('#edOv').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: r.left + r.width * 0.5, clientY: r.top + r.height * 0.85 })); return 1; })()`); await wait(800); console.log('GROUP', await S3(), await msg());
        await js(`document.querySelector('.edtabs [data-tab=pal]').click(); 1`); await wait(500); await js(`window.__edSeek(${sc.start + 2}, true); document.querySelector('.edtabs [data-tab=pal]').click(); 1`); await wait(500); await js(`[...document.querySelectorAll('.chip.pal')].find((c) => c.dataset.it.includes('"name":"wave_high"')).click(); 1`); await wait(800);
        await js(`document.querySelector('#pMyName').value = 'Test move'; document.querySelector('#pMyClip').click(); 1`); await wait(1200); console.log('CLIP', await msg());
        await js(`window.__edSeek(${sc.start + 1}, true); document.querySelector('.blk.scene').click(); 1`); await wait(800); await js(`document.querySelector('#cpMirror').checked = true; document.querySelector('#cpGo').click(); 1`); await wait(800); console.log('COPY', await S3(), await msg());
        await js(`window.__edSeek(${sc.start + 3}, true); document.querySelector('.blk.scene').click(); 1`); await wait(800); await js(`document.querySelector('#nlText').value = 'Mera apna awaaz test'; document.querySelector('#nlAdd').click(); 1`); for (let i = 0; i < 90; i++) { await wait(1000); if (JSON.parse(await S3()).lines > 0) break; } await wait(1500);
        await js(`document.querySelector('.blk.line').click(); 1`); await wait(800); await js(`document.querySelector('#lrRec').click(); 1`); await wait(2500); console.log('REC', await js(`document.querySelector('#lrMsg').textContent`)); await js(`document.querySelector('#lrStop').click(); 1`);
        for (let i = 0; i < 90; i++) { await wait(1000); const m = await msg(); if (/voice is in|⚠/.test(m) || /⚠/.test(await js(`document.querySelector('#lrMsg')?.textContent || ''`))) break; } console.log('REC DONE', await msg(), await js(`document.querySelector('#lrMsg')?.textContent || ''`), await S3());
        await js(`window.__edSeek(${sc.start + 0.5}, true); 1`); await wait(1500); await shot('f_before.png'); await js(`window.__edSeek(${sc.start + 4.3}, true); 1`); await wait(1500); await shot('f_appear.png'); await js(`window.__edSeek(${sc.start + 9}, true); 1`); await wait(1500); await shot('f_group.png');
        const T = JSON.parse(await js(`JSON.stringify(window.__edTl())`)); fs.writeFileSync(path.join(dir, 'v127_tl.json'), JSON.stringify(T.edits, null, 1));
        if (process.argv.includes('--render')) { H['editor:render']({ id: j.id, tl: T }); for (let i = 0; i < 600 && j.status !== 'done' && j.status !== 'error'; i++) await wait(1000); console.log('EDIT RENDER', j.status, j.error || '', j.folder || '', JSON.stringify({ s0: sc.start, line: T.lines[0] && [T.lines[0].start, T.lines[0].end, T.lines[0].rec] })); }
        app.quit(); return; }
      if (process.argv.includes('--v126')) { const S3 = () => js(`JSON.stringify(window.__edState3())`); console.log('S3 start', await S3());
        await js(`document.querySelector('.blk.scene').click(); 1`); await wait(800); await js(`window.__edSeek(5, true); document.querySelector('.blk.scene').click(); 1`); await wait(800);
        await js(`document.querySelector('#nlText').value = 'Ye lo, tumhare liye ek gift'; document.querySelector('#nlAdd').click(); 1`); for (let i = 0; i < 90; i++) { await wait(1000); if (JSON.parse(await S3()).lines > 0) break; } await wait(2000); console.log('S3 line', await S3());
        await js(`document.querySelector('.blk.line').click(); 1`); await wait(1000);
        await js(`(() => { const s = (id, v) => { const el = document.querySelector(id); if (typeof v === 'number') el.selectedIndex = v; else el.value = v; }; s('#lwPose', 'p:cry'); s('#lwHold', 'props/phone.png'); s('#lwTo', 1); s('#lwLook', 1); document.querySelector('#lwAdd').click(); return 1; })()`); await wait(1500); await shot('v_line.png'); console.log('S3 linked', await S3(), await js(`document.querySelector('#edMsg').textContent`));
        await js(`[...document.querySelectorAll('.blk.pose')].find((b) => b.textContent.includes('💬'))?.click(); 1`); await wait(1500); await shot('v_pose.png'); await js(`document.querySelector('#pMyName').value = 'Test cry'; document.querySelector('#pMySave').click(); 1`); await wait(1500); console.log('S3 mypose', await S3(), await js(`document.querySelector('#edMsg').textContent`));
        const ln = await js(`(() => { const l = window.__edInfoLine(); return l; })()`); console.log('LINE', JSON.stringify(ln));
        await js(`window.__edSeek(${'${'}0}, true); 1`.replace('${0}', String((ln.start + ln.end) / 2))); await wait(2000); await shot('v_say.png');
        await js(`window.__edSeek(${(ln.end + 0.3).toFixed(2)}, true); 1`); await wait(2000); await shot('v_give.png'); for (const [n, dt] of [['v_give2', 0.6], ['v_recv', 1.5]]) { await js(`window.__edSeek(${(ln.end + dt).toFixed(2)}, true); 1`); await wait(1500); await shot(n + '.png'); }
        await js(`window.__edSeek(${(ln.end + 2).toFixed(2)}, true); document.querySelector('.blk.scene').click(); 1`); await wait(1000); await js(`window.__edSeek(${(ln.end + 2).toFixed(2)}, true); document.querySelector('.blk.scene').click(); document.querySelector('[data-path]').click(); 1`); await wait(500);
        for (const [x, y] of [[0.2, 0.8], [0.5, 0.75], [0.8, 0.85]]) { await js(`(() => { const r = document.querySelector('#edOv').getBoundingClientRect(); document.querySelector('#edOv').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: r.left + r.width * ${x}, clientY: r.top + r.height * ${y} })); return 1; })()`); await wait(500); }
        console.log('PATH MSG', await js(`document.querySelector('#edMsg').textContent`)); await js(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); 1`); await wait(800); console.log('S3 path', await S3(), await js(`document.querySelector('#edMsg').textContent`)); await shot('v_path.png');
        await js(`document.querySelector('#edSave')?.click(); 1`); await wait(2500);
        const t2 = await js(`JSON.stringify(window.__edTl())`); fs.writeFileSync(path.join(dir, 'v126_tl.json'), t2); const T = JSON.parse(t2);
        if (process.argv.includes('--render')) { H['editor:render']({ id: j.id, tl: T }); for (let i = 0; i < 600 && j.status !== 'done' && j.status !== 'error'; i++) await wait(1000); console.log('EDIT RENDER', j.status, j.error || '', j.folder || '', JSON.stringify({ line: ln })); }
        app.quit(); return; }
      if (process.argv.includes('--render')) { t.edits = { ...(t.edits || {}), pos: { 0: { [cs[0]]: { x: 1.15, row: 0.2 } } }, walks: [{ scene: 0, char: cs[0], toX: 0.6, toRow: 0.2, at: 0.5, dur: 3 }], poses: [{ scene: 0, char: cs[0], at: 4, dur: 3, rot: 180 }, { scene: 0, char: cs[0], at: 7.5, dur: 2.5, spin: true }], cams: [{ t0: sc.start + 10, t1: sc.end, type: 'free', char: cs[1] || cs[0], az: 0, el: 10, dist: 2 }],
          props: [...(t.edits?.props || []), { scene: 0, file: 'props/table.png', name: 'table', x: 0.45, row: 0.35, scale: 0.45 }] };
        H['editor:render']({ id: j.id, tl: t }); for (let i = 0; i < 600 && j.status !== 'done' && j.status !== 'error'; i++) await wait(1000); console.log('EDIT RENDER', j.status, j.error || '', j.folder || '', JSON.stringify({ s0: sc.start })); }
      app.quit(); return; }
    if (process.argv.includes('--plan-ui')) { const js = (c) => win.webContents.executeJavaScript(c); await H['queue:add']({ category: 'romance', minutes: 1, count: 1, style: 'flat2d', look: 'auto', subs: 'auto', demo: true, review: true, start: true });
      for (let i = 0; i < 60 && !queue.some((j) => j.status === 'review'); i++) await wait(1000); const j = queue.find((x) => x.status === 'review');
      await js(`document.querySelector('[data-tab=queue]').click()`); await wait(800); fs.writeFileSync(path.join(dir, 'plan_queue.png'), (await win.webContents.capturePage()).toPNG());
      if (j) { await js(`window.AVPlanPreview(${JSON.stringify(j.id)})`); await wait(1500); fs.writeFileSync(path.join(dir, 'plan.png'), (await win.webContents.capturePage()).toPNG());
        if (process.argv.includes('--approve')) { H['review:approve']({ id: j.id, edits: { scenes: [{ n: 1, background: 'bg_flat_cafe_out' }, { n: 2, background: 'bg_flat_cafe_in' }], characters: [{ id: j.plan.characters[0].id, name: 'Kabir', size: 0.85 }] } }); for (let i = 0; i < 400 && j.status !== 'done' && j.status !== 'error'; i++) await wait(1000); console.log('APPROVED JOB', j.status, j.error || '', j.folder || ''); } }
      app.quit(); return; }
    if (process.argv.includes('--designer-ui')) { const js = (c) => win.webContents.executeJavaScript(c); const shot = async (n) => fs.writeFileSync(path.join(dir, n), (await win.webContents.capturePage()).toPNG()); await wait(1500);
      await H['cast:generate']({ count: 8 }); await js(`document.querySelector('[data-tab=chars]').click(); window.AVReloadCast(); 1`); await wait(2500); await shot('dz_list.png');
      await js(`window.AVDesign(null, { name: 'Test Hero', gender: 'male', age: 'adult', skin_color: '#d79d6c', hair_style: 'spiky', hair_color: '#4a2f1d', outfit: 'jacket', coat_color: '#c0283a', top_color: '#f4f4f2', bottom_color: '#283593', shoes_color: '#f4f4f2', hat: 'cap', hat_color: '#1e6bff', glasses: 'sunglasses', beard: 'stubble', bag: 'backpack', bag_color: '#2f8f5b', tie: 'none' }); 1`); await wait(2000); await shot('dz_open.png');
      const looks = [{ hat: 'turban', glasses: 'round', beard: 'beard', outfit: 'kurta', bag: 'sling', tie: 'none' }, { gender: 'female', hair_style: 'ponytail', hat: 'fedora', glasses: 'square', beard: 'none', outfit: 'coat', bag: 'purse' }, { hat: 'topi', glasses: 'none', outfit: 'vest', tie: 'bow', beard: 'mustache', bag: 'none' }, { hat: 'beanie', outfit: 'apron', tie: 'tie', hair_style: 'bald' }];
      for (const [i, l] of looks.entries()) { await js(`(async () => { const sel = document.querySelectorAll('#dzForm [data-k]'); const L = ${JSON.stringify(l)}; for (const el of sel) if (el.dataset.k in L) { el.value = L[el.dataset.k]; el.dispatchEvent(new Event('change')); } return 1; })()`); await wait(900); await shot(`dz_look${i}.png`); }
      await js(`document.querySelector('#dzView [data-v=back]').click(); 1`); await wait(700); await shot('dz_back.png'); await js(`document.querySelector('#dzView [data-v=side]').click(); document.querySelector('#dzAnim [data-a="happy/wave"]').click(); 1`); await wait(900); await shot('dz_side.png');
      await js(`document.querySelector('#dzSave').click(); 1`); await wait(800); await js(`document.querySelector('#dzCopy').click(); 1`); await wait(1200); console.log('DZ MSG', await js(`document.querySelector('#dzMsg').textContent`)); app.quit(); return; }
    if (process.argv.includes('--v116-ui')) { const js = (c) => win.webContents.executeJavaScript(c); const shot = async (n) => fs.writeFileSync(path.join(dir, n), (await win.webContents.capturePage()).toPNG()); await wait(1500);
      await js(`document.querySelector('#fmt [data-f=series]').click(); 1`); await wait(1200); await js(`document.querySelector('#seriesBox').scrollIntoView(); document.querySelector('.sercard [data-a=eps]')?.click(); 1`); await wait(1200); await shot('v_series.png');
      await js(`document.querySelector('#castPick').scrollIntoView({ block: 'center' }); document.querySelector('#castPick .ddbtn')?.click(); document.querySelector('#castPick .ddlist').scrollTop = 99999; 1`); await wait(800); await shot('v_cast.png'); console.log('LEAD OPTIONS', await js(`[...document.querySelectorAll('#leadSel optgroup')].map((g) => g.label + ': ' + g.children.length).join(' | ')`));
      await js(`document.querySelector('#castPick .ddpanel').hidden = true; document.querySelector('#fmt [data-f=single]').click(); document.querySelector('#storyMode [data-m=mine]').click(); const t = document.querySelector('#myStory'); t.value = ${JSON.stringify(fs.existsSync(process.env.AV_SCRIPT || '') ? fs.readFileSync(process.env.AV_SCRIPT, 'utf8') : 'Ravi: Hi')}; t.oninput(); document.querySelector('#myMode').scrollIntoView({ block: 'start' }); 1`); await wait(1500); await shot('v_mine.png'); await js(`document.querySelector('.bdwrap').scrollIntoView({ block: 'start' }); 1`); await wait(500); await shot('v_break.png');
      await js(`window.dispatchEvent(new CustomEvent('av-call', { detail: { ch: 'editor:revoice', id: 99999 } })); 1`); await wait(2600); await shot('v_loader.png'); app.quit(); return; }
    if (process.argv.includes('--new-ui')) { const js = (c) => win.webContents.executeJavaScript(c); const shot = async (n) => fs.writeFileSync(path.join(dir, n), (await win.webContents.capturePage()).toPNG());
      await js(`document.querySelector('#storyMode [data-m=find]').click(); document.querySelector('#fmt [data-f=series]').click(); document.querySelector('#lang [data-l=english]').click(); document.querySelector('#bgMode [data-b=new]').click()`); await wait(1200); await shot('new_1.png');
      await js(`document.querySelector('#seriesSel').value = document.querySelector('#seriesSel option:nth-child(2)')?.value || ''; document.querySelector('#seriesSel').onchange(); document.querySelector('#castPick').scrollIntoView()`); await wait(1200); await shot('new_2.png');
      await js(`document.querySelector('[data-tab=chars]').click()`); await wait(1500); await shot('chars.png');
      await js(`document.querySelector('[data-tab=new]').click(); window.AVCastPreview([{id:'ravi',name:'Ravi',role:'victim',gender:'male',age:'young',main:true},{id:'kallu',name:'Kallu',role:'phone thief',gender:'male',age:'adult',main:true,castId:'kallu'},{id:'vikram',name:'Inspector Vikram',role:'inspector',gender:'male',age:'adult',main:false}], 'Phone Chor'); 1`); await wait(800); await shot('castmodal.png');
      const pr = await js(`window.api.call('story:prompt', { format: 'series', seriesId: 'battery_life', language: 'hindi', castIds: [], topics: [{ title: 'Phone chor', summary: 'A phone thief at the station.', real: true, place: 'Surat', date: 'Nov 2026' }], category: 'crime', minutes: 2, style: 'bean2d', chars: 'auto' })`); fs.writeFileSync(path.join(dir, 'prompt.txt'), pr); app.quit(); return; }
    if (process.argv.includes('--studio-ui')) { const js = (c) => win.webContents.executeJavaScript(c); await js(`document.querySelector('[data-tab=studio]').click()`); await wait(1500);
      fs.writeFileSync(path.join(dir, 'studio_new.png'), (await win.webContents.capturePage()).toPNG()); await js(`document.querySelector('#stList .it')?.click()`); await wait(1500);
      fs.writeFileSync(path.join(dir, 'studio_bible.png'), (await win.webContents.capturePage()).toPNG()); await js(`document.querySelector('.stscene').open=true; document.querySelector('.stscene').scrollIntoView()`); await wait(800);
      fs.writeFileSync(path.join(dir, 'studio_shots.png'), (await win.webContents.capturePage()).toPNG()); await js(`document.querySelector('[data-ex=voiceover]').click()`); await wait(1200);
      fs.writeFileSync(path.join(dir, 'studio_vo.png'), (await win.webContents.capturePage()).toPNG()); app.quit(); return; }
    if (process.argv.includes('--team-ui')) { const js = (c) => win.webContents.executeJavaScript(c); const shot = async (n) => fs.writeFileSync(path.join(dir, n), (await win.webContents.capturePage()).toPNG());
      await shot('team_login.png');
      await js(`document.querySelector('#lgAdmin').click(); document.querySelector('#lgUrl').value='http://127.0.0.1:18090'; document.querySelector('#lgPub').value='anon-test'; document.querySelector('#lgAdm').value='service-test'; document.querySelector('#lgAdminSave').click();`); await wait(2500);
      await js(`document.querySelector('#adName').value='Ramesh (PC 3)'; document.querySelector('#adNew').click();`); await wait(2500); await js(`document.querySelector('#adName').value='Admin (my PC)'; document.querySelector('#adNew').click();`); await wait(2500);
      await shot('team_admin.png'); const key = await js(`[...document.querySelectorAll('.keycode')].map((x) => x.textContent).filter((x) => x.startsWith('AVS-')).pop()`);
      await js(`document.querySelector('#adClose').click(); document.querySelector('#lgKey').value=${JSON.stringify(key)}; document.querySelector('#lgGo').click();`); await wait(5000);
      await js(`document.querySelector('[data-tab=settings]').click()`); await wait(1500); await shot('team_settings.png'); return app.quit(); }
    if (process.argv.includes('--paste-ui')) { const demo = fs.readFileSync(path.join(APP_DIR, 'pipeline', 'demo-story.json'), 'utf8');
      await win.webContents.executeJavaScript(`const ss=document.querySelector('#storySrc'); ss.value='paste'; ss.onchange(); const t=document.querySelector('#pasted'); t.value = ${JSON.stringify('Sure! Here is the story:\n' + demo)}; t.dispatchEvent(new Event('input'));`);
      await wait(2500); fs.writeFileSync(path.join(dir, 'paste_ui.png'), (await win.webContents.capturePage()).toPNG()); return app.quit(); }
    if (process.argv.includes('--queue-demo')) { await H['queue:add']({ category: 'romance', minutes: 1, count: 2, style: 'toon', look: 'auto', subs: 'auto', demo: true, start: true });
      await win.webContents.executeJavaScript(`document.querySelector('[data-tab=queue]').click()`);
      for (const [i, t] of [[1, 25000], [2, 60000]]) { await wait(t); fs.writeFileSync(path.join(dir, `queue_${i}.png`), (await win.webContents.capturePage()).toPNG()); }
      abort?.abort(); return app.quit(); }
    const only = process.argv.includes('--chars-only');
    if (only) { await win.webContents.executeJavaScript(`document.querySelector('[data-tab=chars]').click()`); await wait(6000);
      for (const id of process.argv[process.argv.indexOf('--chars-only') + 1].split(',')) { await win.webContents.executeJavaScript(`document.querySelector('.ch[data-id=${id}]').click()`); await wait(14000);
        fs.writeFileSync(path.join(dir, `char_${id}.png`), (await win.webContents.capturePage()).toPNG()); } return app.quit(); }
    for (const tab of ['new', 'queue', 'library', 'chars', 'bgs', 'settings']) { console.log('TAB', tab, await win.webContents.executeJavaScript(`(() => { try { document.querySelector('[data-tab=${tab}]').click(); return document.querySelector('#tab-' + '${tab}')?.className; } catch (e) { return 'ERR ' + e.message; } })()`)); await wait(tab === 'chars' ? 15000 : 1500); if (tab === 'bgs' && process.argv.includes('--bg-pick')) { await win.webContents.executeJavaScript(`document.querySelector('.bgc[data-id=${process.argv[process.argv.indexOf('--bg-pick') + 1]}]')?.click(); document.querySelector('.mchip')?.click()`); await wait(1500); }
      fs.writeFileSync(path.join(dir, `ui_${tab}.png`), (await win.webContents.capturePage()).toPNG()); }
    app.quit(); });
}

// v1.54.10 one copy of the app at a time: two windows ran the same queue in the same folders and deleted each other's voice files
const GOT_LOCK = app.requestSingleInstanceLock(); if (!GOT_LOCK) app.quit();
app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); } });
app.whenReady().then(async () => { if (!GOT_LOCK) return; await ensureBuiltinMoves();
  serve();
  // Windows portable build: make a Desktop shortcut once
  try { const s = readSettings(); if (process.platform === 'win32' && app.isPackaged && !s.shortcutDone) { shell.writeShortcutLink(path.join(app.getPath('desktop'), 'Auto Video Studio.lnk'), { target: process.execPath, description: 'Auto Video Studio' }); s.shortcutDone = true; writeSettings(s); } } catch {}
  if (process.argv.includes('--frames')) { // dev: node … --frames timeline.json 300,900 outDir
    const i = process.argv.indexOf('--frames'); const tl = JSON.parse(fs.readFileSync(process.argv[i + 1], 'utf8')); const only = process.argv[i + 2].split(',').map(Number); const dir = process.argv[i + 3];
    return chromeRender({ tl, mixFile: null, out: path.join(dir, 'x.mp4'), onProgress: () => {}, only }).then((r) => { r.shots.forEach((d, k) => fs.writeFileSync(path.join(dir, `f_${only[k]}.jpg`), Buffer.from(d.split(',')[1], 'base64'))); app.quit(); }).catch((e) => { console.error(e); app.quit(); }); }
  if (process.argv.includes('--demo-test')) return demoTest();
  createWindow(); licCheck().then((ok) => { if (ok && LIC.pack > team.localPackVersion(STATE) && !running) teamSync().catch(() => {}); }).catch(() => {});
  if (app.isPackaged && !isZip()) setTimeout(checkUpdates, 8000);
});
app.on('window-all-closed', () => { if (!process.argv.includes('--demo-test') && !process.argv.includes('--frames')) app.quit(); });

// headless self-test: node_modules/.bin/electron . --demo-test [--style toon]
async function demoTest() {
  const style = process.argv[process.argv.indexOf('--style') + 1] || 'toon';
  const t0 = Date.now();
  try {
    const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
    const mine = arg('--my-story') ? fs.readFileSync(arg('--my-story'), 'utf8') : '';
    const ai_ = arg('--ai-url'); let seriesId = arg('--series'); if (arg('--series-new')) seriesId = seriesLib.createSeries({ title: arg('--series-new'), category: arg('--category', 'romance'), style, language: arg('--language', 'hinglish') }).id;
    const r = await makeVideo({ demo: !mine && !ai_, myStory: mine, chain: ai_ ? [{ provider: 'custom', baseUrl: ai_, key: 'x', model: 'fake' }] : undefined, minutes: Number(arg('--minutes', 2)), demoFile: arg('--demo-file'), idea: arg('--idea', ''),
      castPlan: arg('--cast-plan') ? JSON.parse(arg('--cast-plan')) : null, language: arg('--language'), bgMode: arg('--bg-mode'), castIds: arg('--cast') ? arg('--cast').split(',') : [], seriesId, subsOn: arg('--subs') ? arg('--subs') === 'on' : undefined, category: arg('--category', 'romance'), style, ffmpegPath, renderFn: chromeRender }, (e) => console.log(`[${fmt(e.elapsed)}] ${e.step}: ${e.msg}`));
    console.log('DEMO OK', r.file, fmt((Date.now() - t0) / 1000));
  } catch (e) { console.error('DEMO FAIL', e); }
  app.quit();
}
