// v1.16: (1) loader — a spinner + top bar while anything runs in the background (AI, voices, previews, imports…)
//        and a "video being made" pill in the header while the queue renders;
//        (2) My series — every saved series as a card (continue, episodes, rename, delete);
//        (3) saved characters as a searchable drop-down with checkboxes (instead of many buttons).
const $ = (s) => document.querySelector(s); const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ---------------- loader ----------------
const LABEL = [[/^topics:/, 'Finding topics…'], [/^story:cast/, 'AI is planning the story and characters…'], [/^story:(prompt|parse)/, 'Reading the story…'], [/^studio:(create|scenes|next|redo|tone)/, 'Prompt Studio — AI is writing…'], [/^studio:/, 'Prompt Studio…'],
  [/^editor:revoice/, 'Making new voices…'], [/^editor:preview/, 'Making the preview MP4…'], [/^editor:(remix|music)/, 'Mixing the sound…'], [/^editor:get/, 'Opening the editor…'], [/^editor:render/, 'Starting the render…'], [/^review:/, 'Working on the plan…'],
  [/^yt:(write|texts|chapters|moments)/, 'AI is writing YouTube texts…'], [/^yt:upload/, 'Uploading to YouTube…'], [/^yt:/, 'YouTube…'], [/^shorts:make/, 'Making the Short…'], [/^shorts:/, 'Shorts…'],
  [/^chars:(import|convert)/, 'Importing characters…'], [/^bg/, 'Working on backgrounds…'], [/^sounds:import/, 'Importing sounds…'], [/^eleven:/, 'ElevenLabs…'], [/^voices:/, 'Downloading voices…'], [/^settings:testKey/, 'Testing the key…'], [/^update:/, 'Checking for updates…'], [/^team/, 'Team data…'], [/^series:/, 'Loading series…'], [/^cast:/, 'Loading characters…'], [/^library:/, 'Loading the library…']];
const QUIET = /^(queue:get|setup:status|update:get|estimate|story:checkScript|editor:save|options|settings:get|ai:get|cast:list|series:list|series:get|sounds:list|tpl:list|look:list|brand:get|eleven:get|yt:status|yt:thumbUrl|library:list|chars:list|team:status)$/;
const live = new Map(); let seq = 0, timer = null;
const ld = document.createElement('div'); ld.id = 'avLoader'; ld.hidden = true; ld.innerHTML = '<div class="ldbar"><i></i></div><div class="ldpill"><span class="spin"></span><span id="ldText">Working…</span><span id="ldSec" class="muted"></span></div>'; document.body.appendChild(ld);
function show() { const list = [...live.values()]; if (!list.length) { ld.hidden = true; clearInterval(timer); timer = null; return; } const old = list.reduce((a, b) => (a.t0 < b.t0 ? a : b)); if (Date.now() - old.t0 < 300) return;
  ld.hidden = false; $('#ldText').textContent = old.label + (list.length > 1 ? ` (+${list.length - 1})` : ''); const s = Math.round((Date.now() - old.t0) / 1000); $('#ldSec').textContent = s >= 2 ? ` ${s}s` : ''; }
window.addEventListener('av-call', (e) => { const { ch, id, end } = e.detail || {}; if (!ch || QUIET.test(ch)) return; if (end) live.delete(id); else live.set(id, { label: (LABEL.find(([re]) => re.test(ch)) || [0, 'Working…'])[1], t0: Date.now() });
  if (live.size && !timer) timer = setInterval(show, 250); setTimeout(show, 320); show(); });
void seq;
// the queue: a pill in the header while a video is being made (click → Queue)
const pill = document.createElement('button'); pill.id = 'avJob'; pill.className = 'ghost small-btn'; pill.hidden = true; pill.onclick = () => document.querySelector('[data-tab=queue]')?.click(); (document.querySelector('#side .sidefoot') || document.querySelector('.hdr-right'))?.prepend(pill);
api.on('queue', (q) => { const j = (q.jobs || []).find((x) => x.status === 'running'); if (!j) { pill.hidden = true; return; } pill.hidden = false; const p = Math.round((j.progress || 0) * 100);
  pill.innerHTML = `<span class="spin"></span> Making: ${esc((j.title || 'video').slice(0, 28))} · ${p}%<span class="muted"> · ${esc((j.msg || '').slice(0, 40))}</span>`; pill.style.setProperty('--p', p + '%'); });

// ---------------- My series (cards) ----------------
async function drawSeries() { const box = $('#seriesList'); if (!box) return; let L = []; try { L = await api.call('series:list'); } catch {}
  $('#seriesCount').textContent = L.length ? `(${L.length})` : '';
  box.innerHTML = L.length ? L.map((s) => `<div class="sercard${$('#seriesSel').value === s.id ? ' on' : ''}" data-id="${esc(s.id)}"><div class="sertop"><b>📺 ${esc(s.title)}</b><span class="small muted">${esc(window.AVOptions?.categories?.[s.category]?.label || s.category || '')} · ${esc(s.style || '')} · ${esc(s.language || '')}</span></div>
      <div class="small">${s.episodes} episode(s) made · ${s.characters} character(s) · updated ${s.updated ? new Date(s.updated).toLocaleDateString() : '—'}</div>
      <div class="btns"><button class="primary small-btn" data-a="go">▶ Make episode ${s.episodes + 1}</button><button class="ghost small-btn" data-a="eps">Episodes</button><button class="ghost small-btn" data-a="ren">Rename</button><button class="ghost small-btn" data-a="del">Delete</button></div><div class="sereps" hidden></div></div>`).join('')
    : '<div class="small muted">No series yet. Pick "＋ New series", make episode 1 — it is saved here with its characters, backgrounds and story, and you can continue it any time.</div>'; }
document.addEventListener('click', async (e) => { const b = e.target.closest('.sercard [data-a]'); if (!b) return; const card = b.closest('.sercard'); const id = card.dataset.id; const a = b.dataset.a;
  if (a === 'go') { $('#seriesSel').value = id; $('#seriesSel').onchange?.(); drawSeries(); $('#seriesSel').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  if (a === 'eps') { const box = card.querySelector('.sereps'); box.hidden = !box.hidden; if (box.hidden) return; const s = await api.call('series:get', id);
    box.innerHTML = s.episodes.length ? s.episodes.map((ep) => `<div class="serep"><b>Ep ${ep.n}</b> ${esc(ep.title)} <span class="small muted">${ep.made ? new Date(ep.made).toLocaleDateString() : ''}</span>${ep.folder ? ` <button class="ghost small-btn" data-open="${esc(ep.folder)}">Open folder</button>` : ''}<div class="small muted">${esc((ep.summary || '').slice(0, 220))}</div></div>`).join('') + `<div class="small">Characters: ${esc((s.castFull || []).map((c) => c.name).join(', ') || '—')}</div>` : '<div class="small muted">No episode finished yet.</div>'; }
  if (a === 'ren') { const t = prompt('New name for this series:', card.querySelector('b').textContent.replace('📺 ', '')); if (t && t.trim()) { await api.call('series:update', { id, patch: { title: t.trim() } }); drawSeries(); window.AVReloadSeries?.(); } }
  if (a === 'del') { if (confirm('Delete this series? Its saved episodes list is removed (finished videos stay in the Library, characters stay in the Characters tab).')) { await api.call('series:delete', id); if ($('#seriesSel').value === id) $('#seriesSel').value = ''; drawSeries(); window.AVReloadSeries?.(); } } });
document.addEventListener('click', (e) => { const o = e.target.closest('[data-open]'); if (o && o.closest('.sereps')) api.call('library:open', o.dataset.open.split(/[\\/]/).pop()); });
$('#seriesSel')?.addEventListener('change', () => drawSeries());
document.querySelector('#fmt')?.addEventListener('click', () => setTimeout(drawSeries, 50));
window.AVDrawSeries = drawSeries; drawSeries();

// ---------------- saved characters: drop-down with checkboxes ----------------
export function castDropdown({ list, selected, onChange }) { const root = $('#castPick'); if (!root) return;
  const count = () => selected.size; const label = () => (count() ? `${count()} picked: ${list.filter((c) => selected.has(c.id)).map((c) => c.name).slice(0, 4).join(', ')}${count() > 4 ? '…' : ''}` : 'Pick saved characters (optional)…');
  root.className = 'castdd'; root.innerHTML = list.length ? `<button type="button" class="ddbtn">${esc(label())} ▾</button><div class="ddpanel" hidden><input class="ddsearch" placeholder="Search name or role…"><div class="ddlist">${list.map((c, i) => `${c.group && c.group !== list[i - 1]?.group ? `<div class="ddgroup">${esc(c.group)}</div>` : ''}<label class="dditem" data-q="${esc((c.name + ' ' + (c.role || '') + ' ' + (c.gender || '') + ' ' + (c.age || '')).toLowerCase())}"><input type="checkbox" value="${esc(c.id)}"${selected.has(c.id) ? ' checked' : ''}><span class="dot" style="background:${esc(c.top_color || c.skin_color || '#888')}"></span><b>${esc(c.name)}</b><small class="muted">${esc([c.role, c.age, c.gender].filter(Boolean).join(' · '))}</small></label>`).join('')}</div><div class="btns"><button type="button" class="ghost small-btn" data-dd="clear">Clear</button><button type="button" class="primary small-btn" data-dd="done">Done</button></div></div>`
    : '<span class="small muted">No saved characters yet — every video you make adds its characters here (and to the Characters tab).</span>';
  if (!list.length) return; const btn = root.querySelector('.ddbtn'), panel = root.querySelector('.ddpanel');
  btn.onclick = () => { panel.hidden = !panel.hidden; if (!panel.hidden) root.querySelector('.ddsearch').focus(); };
  root.querySelector('.ddsearch').oninput = (e) => { const q = e.target.value.toLowerCase().trim(); root.querySelectorAll('.dditem').forEach((x) => (x.hidden = !!q && !x.dataset.q.includes(q))); root.querySelectorAll('.ddgroup').forEach((g) => (g.hidden = !!q)); };
  root.querySelectorAll('.dditem input').forEach((cb) => (cb.onchange = () => { if (cb.checked) selected.add(cb.value); else selected.delete(cb.value); btn.textContent = label() + ' ▾'; onChange?.(); }));
  root.querySelector('[data-dd=clear]').onclick = () => { selected.clear(); root.querySelectorAll('.dditem input').forEach((x) => (x.checked = false)); btn.textContent = label() + ' ▾'; onChange?.(); };
  root.querySelector('[data-dd=done]').onclick = () => (panel.hidden = true); }
document.addEventListener('mousedown', (e) => { const r = $('#castPick'); const p = r?.querySelector('.ddpanel'); if (p && !r.contains(e.target)) p.hidden = true; });
window.AVCastDropdown = castDropdown;

// ---------------- scene-by-scene breakdown (New Video script box + Plan board) ----------------
const CAMN = { snap_zoom_out: 'Snap zoom out', yoyo: 'Yo-yo zoom', focus_pull: 'Focus pull', split_diopter: 'Split diopter', insert: 'Insert shot', silhouette: 'Silhouette', mirror: 'Mirror shot', window: 'Through the window', static: 'Static', tilt_up: 'Tilt up', tilt_down: 'Tilt down', truck: 'Truck', orbit: 'Orbit', arc: 'Arc', aerial_orbit: 'Aerial orbit', crane_up: 'Crane up', crane_down: 'Crane down', crash_zoom: 'Crash zoom', dolly_zoom: 'Dolly zoom', whip_pan: 'Whip pan', fpv: 'FPV drone', rack_focus: 'Rack focus', bullet_time: 'Bullet time', pov: 'POV', selfie: 'Selfie', spiral: 'Spiral', side_tracking: 'Side tracking', s_curve: 'S-curve tracking', reverse_tracking: 'Reverse tracking', top_down: 'Top down', wide: 'Wide', two: 'Two-shot', speaker: 'Speaker', medium: 'Medium', full: 'Full body', ots: 'Over the shoulder', cu: 'Close-up', ecu: 'Extreme close-up', react: 'Reaction', low: 'Low angle', high: 'High angle', push: 'Push in', pull: 'Pull out', pan: 'Pan', follow: 'Tracking / follow', dutch: 'Dutch tilt', handheld: 'Handheld', top: 'Top view' };
const TIMEN = { morning: '🌅 Subah', day: '☀️ Din', evening: '🌇 Shaam', night: '🌙 Raat' };
export function breakdownHtml(list, { bgName } = {}) { if (!list?.length) return '';
  return `<div class="bdlist">${list.map((s) => `<details class="bdcard" ${list.length <= 3 ? 'open' : ''}><summary><b>SCENE ${s.n}</b>${s.trans ? ` <span class="bdtag">↪ ${esc(s.trans)}</span>` : ''} <span class="bdtag">${TIMEN[s.time] || esc(s.time)}${s.io ? ' · ' + esc(s.io) : ''}${s.weather && s.weather !== 'none' ? ' · ' + esc(s.weather) : ''}</span> <span class="muted">${esc(s.location || '')}</span> <span class="small muted">≈ ${Math.round(s.seconds || 0)} s</span></summary>
    <div class="bdgrid">
      ${s.location ? `<div><i>📍 Location</i>${esc(s.location)}</div>` : ''}${s.background ? `<div><i>🖼 Background used</i>${esc(bgName ? bgName(s.background) : s.background)}</div>` : ''}
      ${s.visual ? `<div><i>🎨 Visual &amp; lighting</i>${esc(s.visual)}</div>` : ''}${s.property ? `<div><i>🧰 Property</i>${esc(s.property)}</div>` : ''}
      <div><i>🎭 Artist</i>${esc(s.artists.join(', ') || '—')}</div>${s.objects?.length ? `<div><i>📦 Objects placed</i>${esc(s.objects.join(', '))}</div>` : ''}${s.bgm.length ? `<div><i>🎵 BGM</i>${esc(s.bgm.join(' · '))}</div>` : ''}${s.sfx.length ? `<div><i>🔊 SFX</i>${esc(s.sfx.join(' · '))}</div>` : ''}
    </div>
    <ol class="bdbeats">${s.beats.map((b) => b.k === 'line' ? `<li class="bl"><b>${esc(b.who)}</b>${b.how ? ` <span class="muted">(${esc(b.how)})</span>` : b.emotion && b.emotion !== 'neutral' ? ` <span class="muted">(${esc(b.emotion)})</span>` : ''}${b.camera ? ` <span class="bdcam" title="${esc(b.camLabel || '')}">🎥 ${esc(CAMN[b.camera] || b.camera)}${b.camera2 ? ' → ' + esc(CAMN[b.camera2] || b.camera2) : ''}</span>` : ''}${b.look ? ` <span class="bdtag">🎨 ${esc(b.look)}</span>` : ''}<div>“${esc(b.text)}”</div></li>`
      : b.k === 'shot' ? `<li class="bs"><span class="bdcam">🎥 ${esc(CAMN[b.camera] || b.camera)}${b.speed ? ' · ⏱ ' + esc({ slow: 'slow motion', superslow: 'super slow', ramp: 'speed ramp', freeze: 'freeze frame' }[b.speed] || b.speed) : ''}${b.label && (CAMN[b.camera] || '').toLowerCase() !== b.label.toLowerCase() ? ' <span class="muted">(' + esc(b.label) + ')</span>' : ''}</span> ${esc(b.text)}</li>`
      : b.k === 'action' ? `<li class="ba">🏃 ${esc(b.who)}: <b>${esc(b.action.replace(/_/g, ' '))}</b>${b.target ? ' → ' + esc(b.target) : ''}</li>`
      : b.k === 'sfx' ? `<li class="bx">🔊 sound: <b>${esc(b.sound)}</b></li>` : b.k === 'pose' ? `<li class="ba">🤸 ${esc(b.who)}: <b>${esc(b.preset.replace(/_/g, ' '))}</b></li>` : b.k === 'text' ? `<li class="bx">🔤 <b>${esc(b.style)}</b>: ${esc(b.text)}${b.sub ? ' <span class="muted">· ' + esc(b.sub) + '</span>' : ''}</li>`: b.k === 'black' ? `<li class="bk">⬛ Black screen — ${esc(b.text)}</li>` : `<li>🪧 ${esc(b.text)}</li>`).join('')}</ol>
    ${s.unread?.length ? `<div class="bdwarn">⚠ <b>Not understood — skipped</b> (write it more simply, see the sample):<br>${s.unread.map(esc).join('<br>')}</div>` : ''}${s.notes.length ? `<div class="bdnote">🎬 <b>Director note:</b> ${s.notes.map(esc).join('<br>')}</div>` : ''}</details>`).join('')}</div>`; }
window.AVBreakdown = breakdownHtml;
