// VM Cartoon Studio — Dashboard: numbers, your latest videos, studio health (with one-click fixes), recent projects, quick actions.
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const go = (tab) => document.querySelector(`#tabs [data-tab="${tab}"]`)?.click();
const ago = (ms) => { const s = (Date.now() - ms) / 1000; if (s < 90) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' days ago'; };
const STATUS = { edit: ['Ready to edit', 'edit'], review: ['Waiting for you', 'review'], queued: ['Queued', ''], running: ['Making…', 'running'], done: ['Ready ✓', 'done'], error: ['Error', 'error'], cancelled: ['Cancelled', ''] };
const spark = (vals, col) => { const v = vals.length > 1 ? vals : [0, ...vals, 0]; const mx = Math.max(1, ...v); const pts = v.map((y, i) => `${(i / (v.length - 1)) * 70},${22 - (y / mx) * 18}`).join(' '); return `<svg viewBox="0 0 70 24" class="spark"><polyline points="${pts}" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`; };

async function load(withHealth) {
  const [lib, q, cast, models, bgs, voices, S] = await Promise.all([api.call('library:list').catch(() => []), api.call('queue:get').catch(() => ({ jobs: [] })), api.call('cast:list').catch(() => []), api.call('chars:list').catch(() => []), api.call('bg:list').catch(() => ({ list: [] })), api.call('voice:list').catch(() => []), api.call('settings:get').catch(() => ({}))]);
  const jobs = q.jobs || []; const week = Date.now() - 7 * 86400e3; const days = (arr, key) => { const d = Array(7).fill(0); for (const x of arr) { const k = Math.floor((Date.now() - x[key]) / 86400e3); if (k >= 0 && k < 7) d[6 - k]++; } return d; };
  $('#dStats').innerHTML = [
    ['🎬', 'Videos', lib.length, `${lib.filter((v) => v.created > week).length} made this week`, spark(days(lib, 'created'), '#a78bfa'), 'library'],
    ['🧑', 'Characters', cast.length + models.length, `${cast.length} designed · ${models.length} 3D models`, spark([3, 5, 4, 6, 7, 6, 8], '#f472b6'), 'chars'],
    ['🎙', 'Voices', voices.length, `${voices.filter((v) => (v.lang || '') === 'en').length} English · ${voices.filter((v) => (v.lang || 'hi') !== 'en').length} Hindi`, spark([2, 3, 3, 4, 4, 5, 5], '#fb923c'), 'settings'],
    ['🏞', 'Backgrounds', (bgs.list || []).length, 'ready in the library', spark([1, 2, 2, 3, 3, 4, 5], '#34d399'), 'bgs']]
    .map(([ic, t, n, sub, sp, tab]) => `<button class="dstat" data-go="${tab}"><span class="dic">${ic}</span><span><span class="dn">${t} <b>${n}</b></span><span class="small muted">${esc(sub)}</span></span>${sp}</button>`).join('');
  $('#dReel').innerHTML = lib.slice(0, 10).map((v) => `<div class="reelc" data-dir="${esc(v.dir)}"><video src="${esc(v.shape === '9:16' && v.vertical ? v.vertical : v.video)}#t=2" preload="metadata" muted${v.shape === '9:16' && v.vertical ? ' style="object-fit:contain;background:#000"' : ''}></video><div class="rt">${esc(v.title)}</div><div class="small muted">${esc(v.category || '')} · ${ago(v.created)}</div></div>`).join('') || '<div class="dempty">No videos yet — press <b>✨ Make with AI</b> or <b>✋ Make it yourself</b>.</div>';
  $('#dReelN').textContent = lib.length;
  $('#dRecent').innerHTML = jobs.slice(-8).reverse().map((j) => { const [lab, cls] = STATUS[j.status] || [j.status, '']; return `<button class="drow" data-job="${esc(j.id)}" data-st="${esc(j.status)}"><span class="dric">${j.status === 'edit' ? '✏️' : j.status === 'done' ? '✅' : j.status === 'error' ? '⚠️' : '🎬'}</span><span class="drt"><b>${esc(j.title || j.opts?.idea || 'Video')}</b><span class="small muted">${esc([j.opts?.category, j.opts?.style, j.opts?.minutes ? j.opts.minutes + ' min' : ''].filter(Boolean).join(' · '))}</span></span><span class="pill ${cls}">${lab}</span></button>`; }).join('') || '<div class="dempty">Nothing yet.</div>';
  $('#dKey').textContent = S.hasKey ? '✓ AI key saved' : 'No AI key (free mode)';
  if (withHealth) health();
}
async function health() { $('#dHealth').innerHTML = '<div class="small muted">Checking…</div>'; let H = []; try { H = await api.call('health:check'); } catch (e) { H = [{ label: 'Health check', ok: false, hint: String(e.message || e) }]; }
  const ok = H.filter((x) => x.ok).length; const pct = Math.round((ok / Math.max(1, H.length)) * 100); $('#dPct').textContent = pct + '%'; $('#dRing').style.setProperty('--p', pct); $('#dHN').textContent = `${ok} / ${H.length}`;
  $('#dHealth').innerHTML = H.map((x) => `<div class="hrow"><span class="hdot ${x.ok ? 'ok' : x.warn ? 'warn' : 'bad'}"></span><span>${esc(x.label)}${x.ok ? '' : `<span class="small muted"> — ${esc(x.hint || '')}</span>`}</span>${x.ok ? '<b class="hok">OK</b>' : x.fix ? `<button class="ghost small-btn" data-fix="${esc(x.fix)}">${esc(x.fixLabel || 'Fix')}</button>` : '<b class="hbad">!</b>'}</div>`).join(''); }
$('#tab-dash').addEventListener('click', async (e) => {
  const g = e.target.closest('[data-go]'); if (g) { if (g.dataset.go === 'charai') window.AVCharMaker?.(); else if (g.dataset.go === 'char3d') window.AVChar3D?.(); else if (g.dataset.go === 'new2d' || g.dataset.go === 'new3d') window.AVNewProject?.(g.dataset.go.slice(3)); else go(g.dataset.go); return; }
  const r = e.target.closest('.reelc'); if (r) { go('library'); return; }
  const j = e.target.closest('[data-job]'); if (j) { if (j.dataset.st === 'edit') window.AVOpenEditor?.(j.dataset.job); else go('queue'); return; }
  const f = e.target.closest('[data-fix]'); if (f) { const k = f.dataset.fix; if (k === 'setup') { f.disabled = true; f.textContent = 'Downloading…'; try { await api.call('setup:run'); } catch {} health(); } else go(k); return; }
  if (e.target.closest('#dRefresh')) load(true); if (e.target.closest('#dRecheck')) health(); });
document.querySelector('#tabs [data-tab="dash"]')?.addEventListener('click', () => load(false));
window.AVDash = load; setTimeout(() => load(true), 400);
