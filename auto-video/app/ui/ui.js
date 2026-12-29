const $ = (s) => document.querySelector(s); const $$ = (s) => [...document.querySelectorAll(s)];
const api = window.api; let O, cat = 'romance', S;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (s) => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}h ${m}m` : m ? `${m}m ${x}s` : `${x}s`; };
const clock = (iso) => iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '';

// ---------- tabs ----------
$('#tabs').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $$('#tabs button').forEach((x) => x.classList.toggle('on', x === b)); $$('.tab').forEach((t) => t.classList.toggle('on', t.id === 'tab-' + b.dataset.tab));
  if (b.dataset.tab === 'new') { loadCastPick(); loadSeriesList(); } if (b.dataset.tab === 'library') loadLibrary(); if (b.dataset.tab === 'chars') loadChars(); else window.AVPreview?.stop(); if (b.dataset.tab === 'bgs') loadBgs(); if (b.dataset.tab === 'settings') loadSettings(); };

// ---------- new video ----------
const fill = (sel, obj, auto) => { sel.innerHTML = (auto ? '<option value="auto">Auto (based on category)</option>' : '') + Object.entries(obj).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join(''); };
async function initNew() {
  O = await api.call('options'); window.AVOptions = O; window.AVDrawSeries?.();
  drawCats(); $('#gMood').innerHTML = (O.moods || ['drama']).map((m) => `<option>${m}</option>`).join('');
  fill($('#style'), O.styles); window.__STYALL = $('#style').innerHTML; nvDim(null, true); fill($('#look'), O.looks, true); fill($('#subs'), O.subs, true); ensureMine(); loadSeriesList(); loadCastPick(); langNote();
  for (const id of ['#min', '#style', '#count']) $(id).oninput = est; est();
}
function drawCats() { $('#cats').innerHTML = Object.entries(O.categories).map(([k, v]) => `<span class="chip${k === cat ? ' on' : ''}" data-k="${k}">${esc(v.label)}${v.custom ? ` <b data-del="${k}" title="delete">×</b>` : ''}</span>`).join('') + '<span class="chip" data-add="1">＋ Add genre</span>'; }
$('#cats').onclick = async (e) => { if (e.target.dataset.del) { if (!confirm('Delete this genre?')) return; O.categories = await api.call('genre:delete', e.target.dataset.del); if (!O.categories[cat]) cat = 'drama'; drawCats(); return; }
  const c = e.target.closest('.chip'); if (!c) return; if (c.dataset.add) { $('#genreAdd').hidden = false; $('#gName').focus(); return; } const k = c.dataset.k; cat = k; $$('#cats .chip').forEach((x) => x.classList.toggle('on', x.dataset.k === k)); };
$('#gCancel').onclick = () => { $('#genreAdd').hidden = true; };
$('#gSave').onclick = async () => { const label = $('#gName').value.trim(); if (!label) return; const r = await api.call('genre:add', { label, hint: $('#gHint').value.trim() || `a ${label} story`, mood: $('#gMood').value }); O.categories = r.categories; cat = r.key; $('#genreAdd').hidden = true; $('#gName').value = $('#gHint').value = ''; drawCats(); };
async function est() {
  const m = $('#min').value, n = Math.max(1, +$('#count').value || 1); $('#minv').textContent = m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? (m % 60) + ' min' : ''}` : m + ' min';
  const e = await api.call('estimate', { style: $('#style').value, minutes: m });
  $('#estTotal').textContent = e.totalText;
  const names = { story: 'Story (AI)', voice: 'Hindi voices (Piper)', sound: 'Music + effects', prepare: 'Preparing', render: 'Drawing the video' };
  $('#estParts').innerHTML = Object.entries(e.partsText).map(([k, v]) => `<tr><td>${names[k]}</td><td>${v}</td></tr>`).join('');
  $('#estNote').textContent = e.measured ? 'Based on the real speed of this PC.' : 'Rough estimate — it becomes exact after the first video on this PC.';
  $('#estSum').textContent = n > 1 ? `${n} videos ≈ ${fmt(e.total * n)} (one after another)` : '';
}
let mode2 = 'idea';
$('#storyMode').onclick = (e) => { const c = e.target.closest('.chip'); if (!c) return; mode2 = c.dataset.m; $$('#storyMode .chip').forEach((x) => x.classList.toggle('on', x === c)); $('#ideaBox').hidden = mode2 !== 'idea'; $('#mineBox').hidden = mode2 !== 'mine'; $('#findBox').hidden = mode2 !== 'find'; $('#count').disabled = mode2 === 'mine'; if (mode2 === 'mine') $('#count').value = 1; storyInfo(); };
let ASKN = 0, MYMODE = 'auto', LOOKS_SCRIPT = false, chkT = null;
$('#myMode').onclick = (e) => { const c = e.target.closest('.chip'); if (!c) return; MYMODE = c.dataset.v; $$('#myMode .chip').forEach((x) => x.classList.toggle('on', x === c)); modeHelp(); };
const scriptNoAI = () => mode2 === 'mine' && (MYMODE === 'script' || (MYMODE === 'auto' && (LOOKS_SCRIPT || !S?.hasKey)));
function modeHelp(r) { const el = $('#myModeHelp'); if (r !== undefined) el.dataset.r = JSON.stringify(r); r = JSON.parse(el.dataset.r || 'null'); window.AVAskMove = scriptNoAI(); window.AVAskMoves = r?.moves || []; window.AVAskWho = (r?.characters || []).map((c) => c.name); ASKN = scriptNoAI() && r?.ok ? r.ask || 0 : 0;
  const how = scriptNoAI() ? '📝 <b>No AI:</b> your script is read on this PC exactly as written (no Gemini / Groq, no internet, no key needed).' : '🤖 <b>AI:</b> the story AI keeps your events and dialogue and picks backgrounds, actions and camera (needs a story AI key). Best for a story written as normal text.';
  el.innerHTML = how + (r ? (r.ok ? `<br>Found: <b>${r.scenes}</b> scene(s), <b>${r.lines}</b> line(s), characters: ${r.characters.map((c) => esc(c.name) + (c.gender === 'female' ? ' ♀' : ' ♂')).join(', ') || '—'}${r.looks ? '' : ' <span class="warn">— this looks like normal text; with "No AI" the narrator reads it</span>'}` : `<br><span class="warn">${esc(r.error)}</span>`) : '') + (r?.ok && r.ask ? `<div class="bdaskn">❓ <b>${r.ask}</b> line(s) not understood — choose the move below</div>` : '') + (r?.ok && r.breakdown?.length ? `<details class="bdwrap" open><summary>📋 Scene breakdown${r.screenplay ? ' (film script format)' : ''} — what comes in every scene</summary>${window.AVBreakdown(r.breakdown)}</details>` : ''); }
function storyInfo() { const t = $('#myStory').value.trim(); clearTimeout(chkT); if (t) chkT = setTimeout(async () => { const r = await api.call('story:checkScript', t).catch(() => null); LOOKS_SCRIPT = !!r?.looks; modeHelp(r); }, 400); else modeHelp(null); if (!t) { $('#storyInfo').textContent = ''; return; }
  const words = t.split(/\s+/).length; const min = Math.max(0.5, Math.min(30, Math.round((words / 95) * 2) / 2)); // ~95 spoken words a minute with acting
  $('#storyInfo').className = 'small muted'; $('#storyInfo').textContent = `${words} words · about ${min} min of video`; $('#min').max = Math.max(120, min); $('#min').value = min; est(); }
$('#myStory').oninput = storyInfo;
// v1.76 a line the reader does not know: the picked move is written into the script as "(Golu → jump)"
$('#myModeHelp').addEventListener('change', (e) => { const box = e.target.closest('.bdask'); if (!box) return; const mv = box.querySelector('[data-ask=move]'), to = box.querySelector('[data-ask=to]'), who = box.querySelector('[data-ask=who]'); const need = !!mv.selectedOptions[0]?.dataset.t; to.hidden = !need; if (need && to.value === who.value) { const o = [...to.options].find((x) => x.value !== who.value); if (o) to.value = o.value; } box.querySelector('[data-ask=ok]').disabled = !mv.value || (need && to.value === who.value); });
$('#myModeHelp').addEventListener('click', (e) => { const k = e.target.dataset?.ask; if (k !== 'ok' && k !== 'del') return; const box = e.target.closest('.bdask'), ta = $('#myStory'); const L = ta.value.split('\n'); const i = L.findIndex((x) => x.replace(/\r$/, '') === box.dataset.line || x.trim() === box.dataset.line.trim()); if (i < 0) return;
  if (k === 'del') L.splice(i, 1); else { const g = (n) => box.querySelector(`[data-ask=${n}]`); L[i] = `(${g('who').value} → ${g('move').value}${g('to').hidden ? '' : ' → ' + g('to').value})`; } ta.value = L.join('\n'); storyInfo(); });
$('#loadStory').onclick = () => $('#storyFile').click();
const putSample = async (k) => { const m = await import('./samples.js'); const ta = $('#myStory'); if (ta.value.trim() && !confirm('Replace the text in the box with the sample script?')) return; ta.value = m[k]; const sc = document.querySelector('#myMode .chip[data-v="script"]'); if (sc && !sc.classList.contains('on')) sc.click(); storyInfo(); ta.focus(); ta.setSelectionRange(0, 0); ta.scrollTop = 0; };
$('#sampleEn').onclick = () => putSample('SAMPLE_EN'); $('#sampleHi').onclick = () => putSample('SAMPLE_HI'); $('#sampleS2').onclick = () => putSample('SAMPLE_STORY2');
$('#storyFile').onchange = () => { const f = $('#storyFile').files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { $('#myStory').value = String(r.result || ''); storyInfo(); }; r.readAsText(f, 'utf-8'); $('#storyFile').value = ''; };
const src = () => { const v = $('#storySrc').value || 'auto'; return v === 'paste' || v === 'demo' ? v : 'api'; };
$('#storySrc').onchange = () => { $('#pasteBox').hidden = src() !== 'paste'; $('#demo').checked = src() === 'demo'; $('#keyWarn').hidden = src() !== 'api' || S?.hasKey; };
$('#copyPrompt').onclick = async () => { const p = await api.call('story:prompt', { format: FMT, seriesId: FMT === 'series' ? $('#seriesSel').value || null : null, seriesTitle: $('#seriesTitle').value.trim(), language: LANG, bgMode: BGM, castIds: [...castSel], leadId: $('#leadSel').value || null, mains: +$('#mainsSel').value || 0, topics: mode2 === 'find' ? TOPICS.filter((_, i) => topicSel.has(i)) : [], category: cat, minutes: $('#min').value, idea: $('#idea').value, style: $('#style').value, chars: $('#chars').value, myStory: mode2 === 'mine' ? $('#myStory').value : '' });
  try { await navigator.clipboard.writeText(p); $('#copyMsg').textContent = 'Copied ✓ — now paste it in the Gemini app'; } catch { $('#pasted').value = p; $('#copyMsg').textContent = 'Prompt placed in the box below — copy it from there'; } };
let pasteOk = false;
$('#pasted').oninput = async () => { const t = $('#pasted').value.trim(); if (!t) { $('#pasteMsg').textContent = ''; pasteOk = false; return; }
  const r = await api.call('story:parse', { text: t, minutes: $('#min').value }); pasteOk = r.ok;
  $('#pasteMsg').className = 'small ' + (r.ok ? '' : 'warn'); $('#pasteMsg').textContent = r.ok ? `✓ Story read: "${r.title}" · ${r.scenes} scenes · ${r.lines} lines · ${r.chars}` : r.msg; };
async function add(start) {
  const mode = src();
  const picked = TOPICS.filter((_, i) => topicSel.has(i));
  if (mode2 === 'find' && !picked.length) { $('#topicMsg').className = 'small warn'; $('#topicMsg').textContent = 'Find topics and click one (or more) first.'; return; }
  const o = { shape: SHAPE, bgMusic: $('#bgMusic')?.value || 'none', musicLib: $('#bgMusic')?.value === 'lib', brand: $('#brandRow').hidden ? false : $('#useBrand').checked, edit: $('#editBefore').checked, review: $('#reviewPlan').checked, format: FMT, seriesId: FMT === 'series' ? $('#seriesSel').value || null : null, seriesTitle: $('#seriesTitle').value.trim(), language: LANG, bgMode: BGM, subsOn: SUBSON, ...(AUTOCAM ? {} : { autoCamOff: true }), castIds: [...castSel].filter((x) => x !== $('#leadSel').value), leadId: $('#leadSel').value || null, mains: +$('#mainsSel').value || 0, topics: mode2 === 'find' ? picked : [],
    category: cat, idea: mode2 === 'find' ? '' : $('#idea').value, minutes: $('#min').value, count: FMT === 'series' ? $('#epCount').value : $('#count').value, style: $('#style').value, look: $('#look').value, subs: $('#subs').value, chars: $('#chars').value, demo: mode === 'demo', storyAI: mode === 'api' ? $('#storySrc').value : null, start };
  if (mode2 === 'mine') { o.myStory = $('#myStory').value.trim(); o.idea = ''; o.count = 1; o.myStoryMode = scriptNoAI() ? 'script' : 'ai'; if (!o.myStory && mode !== 'demo' && (mode !== 'paste' || scriptNoAI())) { $('#storyInfo').className = 'small warn'; $('#storyInfo').textContent = 'Paste your story first.'; return; } }
  if (mode2 === 'mine' && ASKN && mode !== 'demo' && !confirm(`${ASKN} line(s) of your script have a move the app does not know (marked ❓ above).\n\nOK = make the video anyway (the narrator reads those lines)\nCancel = choose the moves first`)) { document.querySelector('#myModeHelp .bdask')?.scrollIntoView({ block: 'center' }); return; }
  if (mode2 === 'mine' && scriptNoAI() && mode !== 'demo') { o.storyAI = null; o.demo = false; }
  else if (mode === 'paste') { if (!pasteOk) { $('#pasteMsg').className = 'small warn'; $('#pasteMsg').textContent = 'Paste Gemini\'s answer first.'; return; } o.pasted = $('#pasted').value; }
  if (mode === 'api' && !S?.hasKey && !scriptNoAI()) { $('#keyWarn').hidden = false; return; }
  if ($('#reviewCast').checked && mode === 'api' && mode2 !== 'mine') { // AI plans the characters → the user checks them → then the script
    const many = FMT === 'series' ? +o.count > 1 : (mode2 === 'find' ? o.topics.length : +o.count) > 1;
    if (many) { if (!confirm('Checking characters works for one video at a time. Make just the first one now?')) return; o.count = 1; if (FMT !== 'series') o.topics = o.topics.slice(0, 1); }
    const plan = await castReview(o); if (!plan) return; Object.assign(o, plan); }
  renderQueue(await api.call('queue:add', o)); if (mode === 'paste') { $('#pasted').value = ''; $('#pasteMsg').textContent = ''; pasteOk = false; } $('[data-tab=queue]').click();
}
$('#addQ').onclick = () => add(false); $('#addStart').onclick = () => add(true);
// ---------- Plan board (after the script, before voices / render) ----------
let PL = null;
async function openPlan(id) { const d = await api.call('review:get', id); PL = { id, ...d, edits: { characters: d.plan.characters.map((c) => ({ id: c.id, name: c.name, role: c.role, castId: c.castId || '', size: c.size || 1 })), scenes: d.plan.scenes.map((x) => ({ n: x.n, background: x.background })), props: d.plan.props.map((p) => ({ ...p, to: p.value })) } };
  $('#plTitle').textContent = 'Plan — ' + (d.plan.title || ''); drawPlan(); $('#planModal').hidden = false; }
function drawPlan() { const P = PL.plan, E = PL.edits; const bgUrl = (id) => PL.backgrounds.find((b) => b.id === id)?.url || '';
  $('#plChars').innerHTML = '<div class="plchar small muted"><span>Main</span><span>Name</span><span>Role</span><span>Played by (saved look + voice)</span><span>Height</span><span>Scenes · lines</span></div>' + P.characters.map((c, i) => { const e = E.characters[i]; return `<div class="plchar" data-i="${i}"><span>${c.main ? '⭐' : ''}</span><input data-k="name" value="${esc(e.name)}"><input data-k="role" value="${esc(e.role)}">
    <select data-k="castId"><option value="">${c.castId ? 'New look' : 'New (as written)'}</option>${PL.cast.map((x) => `<option value="${esc(x.id)}"${x.id === e.castId ? ' selected' : ''}>${esc(x.name)}${x.role ? ' — ' + esc(x.role) : ''}</option>`).join('')}</select>
    <input type="range" data-k="size" min="0.7" max="1.3" step="0.02" value="${e.size}" title="height"><span class="small muted">${c.scenes.join(', ')} · ${c.lines} lines</span></div>`; }).join('');
  $('#plBreak').innerHTML = window.AVBreakdown(P.breakdown || [], { bgName: (id) => PL.backgrounds.find((b) => b.id === id)?.name || id }) || '<div class="small muted">—</div>';
  $('#plScenes').innerHTML = P.scenes.map((sc, i) => { const e = E.scenes[i]; const isNew = /^new\s*:/i.test(e.background); return `<div class="plscene" data-i="${i}"><b>${sc.n}</b><div><div>${esc(sc.summary)}</div><div class="small muted">${esc(sc.time)}${sc.weather !== 'none' ? ' · ' + esc(sc.weather) : ''}</div></div>
    ${isNew ? '<div class="small muted" style="width:220px">✨ new picture will be painted</div>' : `<img src="${esc(bgUrl(e.background))}" alt="">`}
    <div><select data-k="bg">${PL.backgrounds.map((b) => `<option value="${esc(b.id)}"${b.id === e.background ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}${PL.canPaint ? `<option value="__new"${isNew ? ' selected' : ''}>✨ Paint a new one…</option>` : ''}</select>${isNew ? `<input data-k="desc" placeholder="describe the place" value="${esc(e.background.replace(/^new\s*:\s*/i, ''))}">` : ''}</div></div>`; }).join('');
  const opts = P.options; $('#plProps').innerHTML = P.props.length ? P.props.map((p, i) => `<div class="plprop" data-i="${i}"><span class="small muted">${{ vehicle: 'Vehicle', animal: 'Animal', item: 'Given item', hand: 'In the hand' }[p.kind]}</span><b>${esc(p.value)}</b><select data-k="to">${(opts[p.kind === 'vehicle' ? 'vehicles' : p.kind === 'animal' ? 'animals' : p.kind === 'item' ? 'items' : 'hand'] || []).map((v) => `<option${v === E.props[i].to ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select><span class="small muted">scenes ${p.scenes.join(', ')}</span></div>`).join('') : '<div class="small muted">No special props in this story.</div>'; }
$('#plChars').oninput = (e) => { const r = e.target.closest('.plchar'); if (!r?.dataset.i) return; const c = PL.edits.characters[+r.dataset.i]; c[e.target.dataset.k] = e.target.type === 'range' ? +e.target.value : e.target.value; };
$('#plScenes').oninput = (e) => { const r = e.target.closest('.plscene'); if (!r) return; const sc = PL.edits.scenes[+r.dataset.i];
  if (e.target.dataset.k === 'bg') { sc.background = e.target.value === '__new' ? 'new: ' + (PL.plan.scenes[+r.dataset.i].summary || 'a place') : e.target.value; drawPlan(); } else if (e.target.dataset.k === 'desc') sc.background = 'new: ' + e.target.value; };
$('#plProps').oninput = (e) => { const r = e.target.closest('.plprop'); if (r) PL.edits.props[+r.dataset.i].to = e.target.value; };
$('#plClose').onclick = () => { $('#planModal').hidden = true; };
$('#plOk').onclick = async () => { $('#plOk').disabled = true; try { renderQueue(await api.call('review:approve', { id: PL.id, edits: PL.edits })); $('#planModal').hidden = true; } finally { $('#plOk').disabled = false; } };
window.AVPlanPreview = openPlan; // dev screenshots
// ---------- character check before the script ----------
let cmRows = [], cmDone = null;
function cmDraw() { const opt = (sel) => '<option value="">New character</option>' + CAST.map((c) => `<option value="${esc(c.id)}"${c.id === sel ? ' selected' : ''}>Saved: ${esc(c.name)}${c.role ? ' — ' + esc(c.role) : ''}</option>`).join('');
  $('#cmRows').innerHTML = `<div class="cmrow small muted"><span>Main</span><span>Name</span><span>Role in the story</span><span>Gender · age</span><span>Played by</span><span></span></div>` + cmRows.map((c, i) => `<div class="cmrow" data-i="${i}"><input type="checkbox" data-k="main"${c.main ? ' checked' : ''} title="main character"><input data-k="name" value="${esc(c.name)}"><input data-k="role" value="${esc(c.role)}">
    <select data-k="ga"><option value="male|young"${c.gender === 'male' && c.age === 'young' ? ' selected' : ''}>Man · young</option><option value="male|adult"${c.gender === 'male' && c.age === 'adult' ? ' selected' : ''}>Man · adult</option><option value="male|old"${c.gender === 'male' && c.age === 'old' ? ' selected' : ''}>Man · old</option><option value="male|child"${c.gender === 'male' && c.age === 'child' ? ' selected' : ''}>Boy</option><option value="female|young"${c.gender === 'female' && c.age === 'young' ? ' selected' : ''}>Woman · young</option><option value="female|adult"${c.gender === 'female' && c.age === 'adult' ? ' selected' : ''}>Woman · adult</option><option value="female|old"${c.gender === 'female' && c.age === 'old' ? ' selected' : ''}>Woman · old</option><option value="female|child"${c.gender === 'female' && c.age === 'child' ? ' selected' : ''}>Girl</option></select>
    <select data-k="castId">${opt(c.castId)}</select><button class="ghost x" data-k="del" title="remove">✕</button></div>`).join(''); }
$('#cmRows').oninput = (e) => { const r = e.target.closest('.cmrow'); if (!r?.dataset.i) return; const c = cmRows[+r.dataset.i]; const k = e.target.dataset.k;
  if (k === 'main') c.main = e.target.checked; else if (k === 'ga') [c.gender, c.age] = e.target.value.split('|'); else if (k === 'castId') { c.castId = e.target.value || null; const sv = CAST.find((x) => x.id === c.castId); if (sv) { c.name = sv.name; c.gender = sv.gender || c.gender; c.age = sv.age || c.age; cmDraw(); } } else if (k) c[k] = e.target.value; };
$('#cmRows').onclick = (e) => { if (e.target.dataset.k !== 'del') return; cmRows.splice(+e.target.closest('.cmrow').dataset.i, 1); cmDraw(); };
$('#cmAdd').onclick = () => { cmRows.push({ id: 'new' + Date.now().toString(36).slice(-4), name: '', role: '', gender: 'male', age: 'adult', main: false }); cmDraw(); };
$('#cmCancel').onclick = () => { $('#castModal').hidden = true; cmDone?.(null); };
$('#cmOk').onclick = () => { const rows = cmRows.filter((c) => c.name.trim()); if (!rows.length) { $('#cmLog').className = 'small warn'; $('#cmLog').textContent = 'Keep at least one character.'; return; }
  $('#castModal').hidden = true; cmDone?.({ castPlan: rows.map((c) => ({ ...c, name: c.name.trim(), role: c.role.trim() })) }); };
window.AVCastPreview = async (rows, title) => { CAST = await api.call('cast:list'); cmRows = rows; $('#cmTitle').textContent = title; cmDraw(); $('#castModal').hidden = false; }; // dev screenshots
async function castReview(o) {
  $('#cmTitle').textContent = 'AI is planning the story and its characters…'; $('#cmLog').className = 'small muted'; $('#cmLog').textContent = ''; $('#cmRows').innerHTML = '<div class="spin"></div>'; $('#castModal').hidden = false; $('#cmOk').disabled = true;
  CAST = await api.call('cast:list'); const r = await api.call('story:cast', o); $('#cmOk').disabled = false;
  if (!r.ok) { $('#cmTitle').textContent = 'Could not plan the characters'; $('#cmLog').className = 'small warn'; $('#cmLog').textContent = r.msg; $('#cmRows').innerHTML = ''; $('#cmOk').disabled = true; return new Promise((ok) => (cmDone = ok)); }
  $('#cmTitle').textContent = r.title || 'Characters of this story'; $('#cmLog').textContent = r.logline || ''; cmRows = r.characters.map((c) => ({ ...c, castId: c.castId || null })); cmDraw();
  const res = await new Promise((ok) => (cmDone = ok)); return res && { ...res, planTitle: r.title, planLogline: r.logline }; }
// ---------- format, series, topics, language, backgrounds, characters, subtitles ----------
let SHAPE = '16:9'; const shapeNote = () => { $('#shapeNote').textContent = SHAPE === '16:9' ? 'Only the wide 16:9 video (YouTube).' : SHAPE === '9:16' ? 'Only a tall 9:16 video (1080×1920), drawn on its own; the picture follows whoever is talking.' : 'Both videos: the wide 16:9 one and a tall 9:16 one drawn on its own.'; $$('#shape .chip').forEach((x) => x.classList.toggle('on', SHAPE === 'both' || x.dataset.s === SHAPE)); }; /* v1.54.66 16:9 and 9:16 are two ticks: one, or both */
let FMT = 'single', LANG = 'hinglish', BGM = 'existing', SUBSON = true, TOPICS = [], topicSel = new Set(), CAST = [], castSel = new Set(), SERIES = [];
const chipGroup = (sel, key, set) => { $(sel).onclick = (e) => { const c = e.target.closest('.chip'); if (!c) return; $$(sel + ' .chip').forEach((x) => x.classList.toggle('on', x === c)); set(c.dataset[key]); }; };
const toggleIn = (set, v) => { if (set.has(v)) set.delete(v); else set.add(v); };
chipGroup('#fmt', 'f', (v) => { FMT = v; $('#seriesBox').hidden = v !== 'series'; $('#count').closest('div').hidden = v === 'series'; topicSel = new Set(); drawTopics(); seriesInfo(); });
chipGroup('#lang', 'l', (v) => { LANG = v; langNote(); });
$('#shape').onclick = (e) => { const c = e.target.closest('.chip'); if (!c) return; const on = new Set($$('#shape .chip.on').map((x) => x.dataset.s)); if (on.has(c.dataset.s)) on.delete(c.dataset.s); else on.add(c.dataset.s); if (!on.size) { $('#shapeNote').textContent = 'Keep at least one shape ticked.'; return; }
  SHAPE = on.size === 2 ? 'both' : [...on][0]; shapeNote(); api.call('settings:set', { shape: SHAPE }).catch(() => {}); window.AVShapeSyncManual?.(SHAPE); const st = document.querySelector('#stAspect'); if (st) st.value = SHAPE; };
window.AVShapeSync = (sh) => { SHAPE = sh; $$('#shape .chip').forEach((x) => x.classList.toggle('on', (x.dataset.s === '16:9' && sh !== '9:16') || (x.dataset.s === '9:16' && sh !== '16:9'))); shapeNote(); const st = document.querySelector('#stAspect'); if (st) st.value = sh; };
chipGroup('#bgMode', 'b', (v) => { BGM = v; $('#bgNote').textContent = v === 'new' ? 'A new picture for every place, in the same art theme, saved to your Backgrounds. Painter: Gemini if Gemini is your story AI (needs billing), otherwise the free painter (Pollinations, no key). If painting fails, the closest existing background is used.' : 'Your library backgrounds of this style, picked for the genre and each scene.'; });
chipGroup('#subsOn', 's', (v) => { SUBSON = v === 'on'; $('#subs').disabled = !SUBSON; try { localStorage.setItem('vm.subsOn', v); } catch {} });
/* v1.56.14 subtitles and auto camera remember the last choice (they used to go back to On every time) */
let AUTOCAM = true; chipGroup('#autoCamC', 'a', (v) => { AUTOCAM = v === 'on'; try { localStorage.setItem('vm.autoCam', v); } catch {} });
try { const so = localStorage.getItem('vm.subsOn'), ac = localStorage.getItem('vm.autoCam'); if (so === 'off') { SUBSON = false; $$('#subsOn .chip').forEach((x) => x.classList.toggle('on', x.dataset.s === 'off')); $('#subs').disabled = true; } if (ac === 'off') { AUTOCAM = false; $$('#autoCamC .chip').forEach((x) => x.classList.toggle('on', x.dataset.a === 'off')); } } catch {}
function langNote() { $('#langNote').textContent = LANG === 'english' ? (O?.englishReady ? 'English voices, English story, bubbles and subtitles.' : 'English voices download once (~130 MB) with the first English video.') : LANG === 'hindi' ? 'Hindi voices; on-screen text in Devanagari.' : 'Hindi voices; on-screen text in Roman Hinglish.'; }
async function loadSeriesList() { SERIES = await api.call('series:list'); const v = $('#seriesSel').value; $('#seriesSel').innerHTML = '<option value="">＋ New series</option>' + SERIES.map((x) => `<option value="${esc(x.id)}">${esc(x.title)} (${x.episodes} ep · ${x.characters} characters)</option>`).join(''); $('#seriesSel').value = v; seriesInfo(); }
async function seriesInfo() { const id = $('#seriesSel').value; $('#serTitleL').hidden = !!id; if (!id) { $('#seriesInfo').textContent = 'A new series: episode 1 introduces the characters. Everything (story, characters with names, looks and voices, backgrounds) is saved so the next episode continues it.'; return; }
  const s = await api.call('series:get', id); $('#seriesInfo').innerHTML = `Next: <b>episode ${s.episodes.length + 1}</b> · ${esc(O?.categories[s.category]?.label || s.category)} · ${esc(s.language)} · characters: ${esc(s.castFull.map((c) => c.name).join(', ') || '—')}${s.episodes.length ? '<br>Last: ' + esc(s.episodes.at(-1).title) : ''}`;
  if (s.category && O.categories[s.category]) { cat = s.category; $$('#cats .chip').forEach((c) => c.classList.toggle('on', c.dataset.k === cat)); } if (s.style) { nvDim(['flat2d', 'bean2d', 'cartoon2d', 'stick2d', 'stick2d2'].includes(s.style) ? '2d' : '3d'); $('#style').value = s.style; } if (s.language) { LANG = s.language; $$('#lang .chip').forEach((c) => c.classList.toggle('on', c.dataset.l === LANG)); langNote(); } if (s.bgMode) { BGM = s.bgMode; $$('#bgMode .chip').forEach((c) => c.classList.toggle('on', c.dataset.b === BGM)); } }
$('#seriesSel').onchange = seriesInfo; window.AVReloadSeries = () => loadSeriesList();
function drawTopics() { $('#topicList').innerHTML = TOPICS.map((t, i) => `<div class="topic${topicSel.has(i) ? ' on' : ''}" data-i="${i}"><input type="checkbox"${topicSel.has(i) ? ' checked' : ''}><div><b>${esc(t.title)}</b><div class="small">${esc(t.summary)}</div><div class="src">${esc([t.place, t.date, t.source].filter(Boolean).join(' · '))}${t.real ? ' · real' : ''}</div></div></div>`).join('');
  $('#topicMsg').className = 'small muted'; if (TOPICS.length) $('#topicMsg').textContent = FMT === 'series' ? `${TOPICS.length} topics · pick ONE for the series` : `${TOPICS.length} topics · ${topicSel.size} picked (each picked topic = one video)`; }
$('#topicList').onclick = (e) => { const d = e.target.closest('.topic'); if (!d) return; const i = +d.dataset.i; if (FMT === 'series') topicSel = new Set(topicSel.has(i) ? [] : [i]); else toggleIn(topicSel, i); drawTopics(); };
$('#findTopics').onclick = async () => { const b = $('#findTopics'); b.disabled = true; $('#topicMsg').className = 'small muted'; $('#topicMsg').textContent = $('#topicMode').value === 'real' ? 'Searching recent real stories with Gemini + Google Search…' : 'Gemini is inventing ideas…';
  try { const r = await api.call('topics:find', { category: cat, mode: $('#topicMode').value, language: LANG, series: FMT === 'series', extra: $('#topicExtra').value, storyAI: $('#storySrc').value });
    if (!r.ok) { $('#topicMsg').className = 'small warn'; $('#topicMsg').textContent = r.msg; return; } TOPICS = r.topics; topicSel = new Set(); drawTopics(); } finally { b.disabled = false; } };
api.on('topics:log', (m) => { $('#topicMsg').textContent = m; });
async function loadCastPick() { CAST = await api.call('cast:list'); let MODELS = []; try { MODELS = (await api.call('chars:list')).map((m) => ({ id: 'model:' + m.id, name: '🧍 ' + String(m.name || m.id).replace(/[_-]+/g, ' '), role: `3D model${(m.tags || []).length ? ' · ' + m.tags.join(', ') : ''}`, gender: m.gender, age: m.age, builtin: m.builtin, group: m.builtin ? '🧍 Built-in 3D characters' : '📥 Imported by you (3D)' })).sort((a, b) => (a.builtin ? 1 : 0) - (b.builtin ? 1 : 0)); } catch {} castSel = new Set([...castSel].filter((id) => String(id).startsWith('model:') || CAST.some((c) => c.id === id)));
  const lv = $('#leadSel').value; $('#leadSel').innerHTML = '<option value="">AI creates one for this genre</option>' + (CAST.length ? `<optgroup label="🕘 Recently created (from your videos, newest first)">${CAST.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}${c.role ? ' — ' + esc(c.role) : ''}</option>`).join('')}</optgroup>` : '') + [['📥 Imported by you (3D — Toon / Anime / Realistic / 2D Cartoon Stage)', MODELS.filter((m) => !m.builtin)], ['🧍 Built-in 3D characters', MODELS.filter((m) => m.builtin)]].filter(([, l]) => l.length).map(([g, l]) => `<optgroup label="${esc(g)}">${l.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} — ${esc(c.role)}</option>`).join('')}</optgroup>`).join(''); $('#leadSel').value = [...CAST, ...MODELS].some((c) => c.id === lv) ? lv : '';
  castSel = new Set([...castSel].filter((id) => CAST.some((c) => c.id === id) || MODELS.some((m) => m.id === id))); CAST = [...CAST.map((c) => ({ ...c, group: '🕘 Recently created (newest first)' })), ...MODELS.filter((m) => !m.builtin), ...MODELS.filter((m) => m.builtin)];
  window.AVCastDropdown({ list: CAST, selected: castSel }); }

// ---------- queue ----------
const STATUS = { edit: 'Ready to edit', review: 'Waiting for you', queued: 'Queued', running: 'Rendering', done: 'Ready ✓', error: 'Error', cancelled: 'Cancelled' };
const STAGE_NAMES = { story: 'Story', voice: 'Voices', sound: 'Music & sound', render: '3D render', save: 'Save MP4' };
const WEIGHT = { story: 0.06, voice: 0.04, sound: 0.02, render: 0.85, save: 0.03 };
function overall(j) { if (j.status === 'done') return 1; if (!j.stages) return 0; let p = 0;
  for (const [k, w] of Object.entries(WEIGHT)) { const st = j.stages[k]; if (!st) continue; p += w * (st.state === 'done' ? 1 : st.state === 'active' && st.total ? Math.min(1, st.done / st.total) : 0); } return p; }
function stepper(j) {
  if (!j.stages) return '';
  return `<div class="steps">${Object.keys(STAGE_NAMES).map((k, i) => { const st = j.stages[k] || {}; const icon = st.state === 'done' ? '✓' : st.state === 'active' ? '●' : st.state === 'failed' ? '✕' : '○';
    const count = st.total > 1 ? ` ${st.done}/${st.total}` : '';
    return `<div class="step ${st.state || 'todo'}"><span class="ic">${icon}</span><span><b>${i + 1}. ${STAGE_NAMES[k]}</b>${count}<br><small>${esc(st.state === 'active' ? st.label : st.state === 'done' ? 'done' : st.state === 'failed' ? 'failed' : 'waiting')}</small></span></div>`; }).join('')}</div>`;
}
function renderQueue(q) {
  const c = q.counts || {}; const left = q.jobs.filter((j) => j.status === 'queued' || j.status === 'running').length;
  $('#qbadge').hidden = !left; $('#qbadge').textContent = left;
  $('#qRemain').textContent = left ? fmt(q.remainSec) + ' left' : 'Empty';
  $('#qInfo').textContent = left ? `${c.current ? `Video ${c.current} of ${c.total}` : `${c.total} video(s)`} · ${c.done || 0} done${c.failed ? ` · ${c.failed} failed` : ''} · ${c.waiting} waiting · finishes around ${clock(q.finishAt)}${q.autoRun ? '' : ' (press Start)'}` : (c.total ? `All done · ${c.done} ready${c.failed ? ` · ${c.failed} failed` : ''}` : 'Add videos from the New Video tab');
  $('#qStart').disabled = q.autoRun; $('#qPause').disabled = !q.autoRun;
  $('#qList').innerHTML = q.jobs.slice().reverse().map((j) => { const o = j.opts || {}; const p = Math.round(overall(j) * 100);
    return `<div class="card job"><div><span class="t">${esc(j.title || (O?.categories[o.category]?.label || o.category))}</span><span class="pill ${j.status}">${STATUS[j.status] || j.status}${j.status === 'running' ? ' ' + p + '%' : ''}</span>
      <div class="meta">${esc(O?.categories[o.category]?.label || '')} · ${o.minutes} min · ${esc(o.style)}${o.myStory ? ' · my story (' + o.myStory.split(/\s+/).length + ' words)' : o.idea ? ' · ' + esc(o.idea.slice(0, 60)) : ''}${o.demo ? ' · demo' : ''}</div>
      ${j.status === 'running' ? `<div class="bar"><div style="width:${p}%"></div></div>${stepper(j)}<div class="meta">${esc(j.msg || '')}</div><div class="meta">Elapsed ${fmt(j.elapsed)}${j.eta ? ' · about ' + fmt(j.eta) + ' left' : ''}</div>` : ''}
      ${j.status === 'queued' ? `<div class="meta">${j.retryAt ? esc(j.msg) : 'Estimate: ' + fmt(j.estimate?.total)}</div>${j.retryAt && j.error ? `<div class="meta warn">${esc(j.error)}</div>` : ''}` : ''}
      ${j.status === 'done' ? `<div class="meta">Made in ${fmt(j.elapsed)}${j.duration ? ' · video ' + fmt(j.duration) : ''}</div>${j.qc ? `<div class="meta${j.qc.n ? ' warn' : ''}">${esc(j.qc.line)}${j.qc.n ? ' — ✏️ Edit again → ✨ Finishing → Check has a Fix button for each' : ''}</div>` : ''}` : ''}
      ${j.status === 'error' ? `${stepper(j)}<div class="meta warn">${esc(j.error)}</div>` : ''}</div>
      <div class="acts">${j.status === 'queued' ? `<button data-a="up" data-id="${j.id}">↑</button><button data-a="down" data-id="${j.id}">↓</button>` : ''}
        ${j.status === 'queued' && j.retryAt ? `<button data-a="retryNow" data-id="${j.id}">Retry now</button>` : ''}
        ${j.status === 'running' || j.status === 'queued' ? `<button data-a="cancel" data-id="${j.id}">Cancel</button>` : ''}
        ${j.status === 'error' || j.status === 'cancelled' ? `<button data-a="toEditor" data-id="${j.id}" class="primary" title="Open this video in the editor and finish it there (missing voices are made again or kept silent)">✏️ Open in editor</button><button data-a="retry" data-id="${j.id}">Retry</button>` : ''}
        ${j.status === 'review' ? `<button data-a="plan" data-id="${j.id}" class="primary">Review plan</button>` : ''}${j.status === 'edit' ? `<button data-a="edit" data-id="${j.id}" class="primary">Open editor</button>` : ''}
        ${j.status === 'done' && j.folder ? `<button data-a="reedit" data-id="${esc(j.folder)}" class="primary" title="Open a copy in the editor (this video stays)">✏️ Edit again</button>` : ''}${j.status === 'done' && j.file ? `<button data-a="play" data-id="${esc(j.id)}">▶ Play${j.file16 ? ' ▯ 9:16' : ''}</button>` : ''}${j.status === 'done' ? `<button data-a="open" data-id="${esc(j.folder)}">Open folder</button>` : ''}
        ${j.status !== 'running' ? `<button data-a="remove" data-id="${j.id}">✕</button>` : ''}</div></div>`; }).join('');
}
$('#qList').onclick = async (e) => { const b = e.target.closest('button'); if (!b) return; const id = b.dataset.id, a = b.dataset.a;
  if (a === 'play') { const q = await api.call('queue:get'); const j = q.jobs.find((x) => x.id === id); if (j?.file) { const f = j.file.replace(/\\/g, '/'); const m = f.match(/\/Videos\/([^/]+)\/(.+)$/); $('#playerVideo').src = m ? `av://videos/${encodeURIComponent(m[1])}/${m[2].split('/').map(encodeURIComponent).join('/')}` : 'file:///' + f; $('#player').hidden = false; $('#playerVideo').play(); } return; }
  if (a === 'open') return api.call('library:open', id.split(/[\\/]/).pop()); if (a === 'plan') return openPlan(id); if (a === 'edit') return window.AVOpenEditor(id); if (a === 'toEditor') { try { const q = await api.call('queue:toEditor', id); reeditJob = id; renderQueue(q); } catch (err) { alert(String(err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); } return; } if (a === 'reedit') return reeditGo(() => api.call('library:reedit', id.split(/[\\/]/).pop()), b, '✏️ Edit again');
  const map = { up: ['queue:move', { id, dir: 1 }], down: ['queue:move', { id, dir: -1 }], cancel: ['queue:cancel', id], retry: ['queue:retry', id], retryNow: ['queue:retryNow', id], remove: ['queue:remove', id] };
  renderQueue(await api.call(...map[a])); };
$('#qStart').onclick = async () => renderQueue(await api.call('queue:start'));
$('#qPause').onclick = async () => renderQueue(await api.call('queue:pause'));
$('#qClear').onclick = async () => renderQueue(await api.call('queue:clearDone'));
api.on('queue', renderQueue); window.AVRenderQueue = renderQueue;
let reeditJob = null; api.on('queue', (q) => { if (!reeditJob) return; const j = (q.jobs || []).find((x) => x.id === reeditJob); if (j?.status === 'edit') { reeditJob = null; window.AVOpenEditor?.(j.id); } else if (j?.status === 'error') reeditJob = null; }); // ✏️ Edit again: open the copy as soon as it is ready

// ---------- library ----------
let libIO = null;
async function loadLibrary() {
  const list = await api.call('library:list'); $('#libPath').textContent = (S?.dataDir || '') + '\\Videos';
  $('#libList').innerHTML = list.length ? list.map((v) => `<div class="card lib"><video data-src="${v.shape === '9:16' && v.vertical ? v.vertical : v.video}#t=4" preload="metadata" data-play="${v.shape === '9:16' && v.vertical ? v.vertical : v.video}"${v.shape === '9:16' && v.vertical ? ' style="object-fit:contain;background:#000"' : ''}></video><div class="t">${v.vertical ? (v.shape === '9:16' ? '▯ ' : '▭+▯ ') : ''}${esc(v.title)}</div>
    <div class="muted small">${new Date(v.created).toLocaleString('en-IN')} · ${v.sizeMB} MB</div>${v.qc ? `<div class="small ${v.qc.n ? 'warn' : 'muted'}">${esc(v.qc.line)}</div>` : ''}<div class="btns"><button class="primary" data-reedit="${esc(v.dir)}" title="Open a copy in the timeline editor (the old video stays)">✏️ Edit again</button><button class="ghost" data-subs="${esc(v.dir)}">Subtitles</button>${v.vertical && v.shape !== '9:16' ? `<button class="ghost" data-play="${v.vertical}" title="Play the 9:16 video">▯ Play 9:16</button>` : ''}<button class="ghost" data-shorts="${esc(v.dir)}">📱 Shorts</button><button class="ghost" data-yt="${esc(v.dir)}">▶ YouTube</button><button class="ghost" data-open="${esc(v.dir)}">Folder</button><button class="danger" data-del="${esc(v.dir)}">Delete</button></div></div>`).join('') : '<div class="muted">No videos yet.</div>';
  libIO?.disconnect(); libIO = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { const v = e.target; libIO.unobserve(v); v.src = v.dataset.src; } }, { rootMargin: '250px' }); document.querySelectorAll('#libList video[data-src]').forEach((v) => libIO.observe(v)); // v1.75 only the pictures on the screen load, so they show at once
}
$('#libList').onclick = async (e) => { const t = e.target;
  if (t.dataset.play) { $('#playerVideo').src = t.dataset.play; $('#player').hidden = false; $('#playerVideo').play(); }
  if (t.dataset.open) api.call('library:open', t.dataset.open); const ttl = t.closest('.lib')?.querySelector('.t')?.textContent || ''; if (t.dataset.shorts) window.AVShorts(t.dataset.shorts, ttl); if (t.dataset.yt) window.AVYouTube(t.dataset.yt, ttl);
  if (t.dataset.reedit) { t.disabled = true; t.textContent = 'Preparing…'; try { const q = await api.call('library:reedit', t.dataset.reedit); reeditJob = q?.jobs?.[q.jobs.length - 1]?.id || null; renderQueue(q); $('[data-tab=queue]').click(); } catch (err) { alert(String(err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); } finally { t.disabled = false; t.textContent = '✏️ Edit again'; } return; }
  if (t.dataset.subs) openSubEd(t.dataset.subs, t.closest('.lib')?.querySelector('.t')?.textContent || '');
  if (t.dataset.del && confirm('Delete this video?')) { await api.call('library:delete', t.dataset.del); loadLibrary(); } };
$('#playerClose').onclick = () => { $('#playerVideo').pause(); $('#player').hidden = true; };
// v1.54.9 Edit again from the Queue / a project file: make the editable copy, then open the editor when it is ready
async function reeditGo(fn, btn, label) { if (btn) { btn.disabled = true; btn.textContent = 'Preparing…'; }
  try { const q = await fn(); if (!q) return; reeditJob = q?.jobs?.[q.jobs.length - 1]?.id || null; renderQueue(q); $('[data-tab=queue]').click(); }
  catch (err) { alert(String(err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); } finally { if (btn) { btn.disabled = false; btn.textContent = label; } } }
window.AVReedit = reeditGo;
$('#libJson').onclick = (e) => reeditGo(() => api.call('library:openJson', {}), e.currentTarget, '📂 Open project file (.json)');
$('#libOpen').onclick = () => api.call('library:open'); $('#libRefresh').onclick = loadLibrary;

// ---------- characters ----------
let chars = [], sel = null;
// v1.54.1 the list is drawn once; typing in Search only shows / hides cards (instant, also with hundreds of characters)
const castQ = (c) => [c.name, c.role, c.gender, c.age, c.look, c.personality, ...(c.styles || []), ...(c.series || []).map((x) => x.title || x), c.hat, c.hair_style, c.outfit, c.kind, c.look_style === 'stick' ? 'stickman stick' : c.look_style === 'bean' ? 'bean' : ''].filter((x) => x && typeof x === 'string').join(' ').toLowerCase();
function filterCast() { const q = ($('#castFind')?.value || '').toLowerCase().trim(); const words = q.split(/\s+/).filter(Boolean); let n = 0, all = 0;
  $('#castList').querySelectorAll('.castc').forEach((el) => { all++; const ok = !words.length || words.every((w) => el.dataset.q.includes(w)); el.hidden = !ok; if (ok) n++; });
  const m = $('#castFindN'); if (m) m.textContent = !all ? '' : words.length ? (n ? `${n} of ${all} found` : `No character matches "${q}"`) : `${all} characters`; }
async function loadCastList() { let list = []; try { list = await api.call('cast:list'); } catch (e) { $('#castList').innerHTML = `<div class="small muted">⚠ Could not load the characters: ${esc(String(e.message || e))}</div>`; return; } if (!VOICES) VOICES = await api.call('voice:list').catch(() => []);
  $('#castList').innerHTML = list.length ? list.map((c) => `<div class="castc" data-id="${esc(c.id)}" data-q="${esc(castQ(c))}"><div class="castthumb"><img alt="" src="${esc(window.AVDesigner?.thumb(c) || '')}"></div><b>${esc(c.name)}</b><div class="small muted">${esc([c.role, c.gender, c.age].filter(Boolean).join(' · '))}${(c.series || []).length ? ' · series' : ''} · used ${c.used || 0}×${c.designed ? ' · designed by you' : ''}${(c.styles || []).length ? ' · ' + esc(c.styles.join(', ')) : ''}</div>
    <div class="btns"><button class="primary small-btn" data-design="${esc(c.id)}">✏️ Design</button><button class="ghost small-btn" data-dup="${esc(c.id)}">⧉ Duplicate</button><button class="ghost small-btn" data-use="${esc(c.id)}">➕ Use in New Video</button></div>
    <div class="sw">${['skin_color', 'top_color', 'bottom_color', 'hair_color', 'hat_color'].filter((k) => c[k]).map((k) => `<i title="${k}" style="background:${esc(c[k])}"></i>`).join('')}${c.hat && c.hat !== 'none' ? `<small>${esc(c.hat)}</small>` : ''}</div>
    <label class="small">Height <input type="range" data-size="${esc(c.id)}" min="0.7" max="1.3" step="0.02" value="${c.size || 1}"></label>
    <select data-voice="${esc(c.id)}"><option value="">Voice: auto</option>${VOICES.map((v) => `<option value="${v.id}"${v.id === c.voice ? ' selected' : ''}>${esc(v.label)}</option>`).join('')}</select>
    <div class="btns"><button class="danger" data-castdel="${esc(c.id)}">Delete</button></div></div>`).join('') : '<div class="small muted">None yet — make a video and its characters appear here.</div>'; filterCast(); }
$('#castList').onchange = async (e) => { const id = e.target.dataset.voice; if (id) await api.call('cast:update', { id, patch: { voice: e.target.value } }); const sz = e.target.dataset.size; if (sz) await api.call('cast:update', { id: sz, patch: { size: +e.target.value } }); };
window.AVReloadCast = () => { loadCastList(); loadCastPick(); };
$('#castNew').onclick = () => window.AVDesign(null); $('#castBean').onclick = () => window.AVBeanPick(); $('#castStick').onclick = () => window.AVStickPick(); $('#castFind').oninput = () => filterCast();
if (window.AVIndian && $('#famPick')) $('#famPick').innerHTML = Object.entries(window.AVIndian.FAMILIES).map(([k, F]) => `<option value="${k}">${F.label}</option>`).join('');
$('#castFamily').onclick = async () => { const b = $('#castFamily'); if (!window.AVIndian) return; b.disabled = true; try { const look = $('#genL').value, fk = $('#famPick')?.value || 'ghar', FM = window.AVIndian.FAMILIES[fk]; const have = new Set((await api.call('cast:list')).map((c) => c.name + '|' + (c.look_style || ''))); let n = 0; for (const f of window.AVIndian.familyFor(look, fk)) { if (have.has(f.name + '|' + (f.look_style || ''))) continue; await api.call('cast:create', f); n++; } window.AVReloadCast(); alert(n ? `👪 ${n} family members added (${look === 'stick' ? 'Stickman' : look === 'bean' ? 'Bean' : 'Flat 2D'} look): ${FM.list.map((f) => f.name).join(', ')}. Open any of them to change clothes.` : 'This family is already in your library for this look.'); } catch (e) { alert(e.message || e); } finally { b.disabled = false; } }; /* v1.68 ready Indian family */
$('#castGen').onclick = async () => { const b = $('#castGen'); b.disabled = true; try { const l = await api.call('cast:generate', { count: +$('#genN').value || 20, gender: $('#genG').value, age: $('#genA').value, look: $('#genL').value }); window.AVReloadCast(); alert(`${l.length} new characters made — they are at the top of the list. Click ✏️ Design on any of them to change it.`); } finally { b.disabled = false; } };
$('#castList').addEventListener('click', async (e) => { const d = e.target.dataset; if (d.design) window.AVDesign(d.design); if (d.dup) { const n = await api.call('cast:duplicate', d.dup); window.AVReloadCast(); window.AVDesign(n.id); }
  if (d.use) { castSel.add(d.use); await loadCastPick(); document.querySelector('[data-tab=new]').click(); document.querySelector('#castPick')?.scrollIntoView({ block: 'center' }); } });
$('#castList').onclick = async (e) => { const id = e.target.dataset.castdel; if (id && confirm('Delete this saved character?')) { await api.call('cast:delete', id); loadCastList(); loadCastPick(); } };
// v1.56.4 select many characters and delete them together
const castSelN = () => { $('#castSelN').textContent = $('#castList').querySelectorAll('.castsel:checked').length; };
const castSelOn = (on) => { $('#castSelBar').hidden = !on; $('#castSelMode').hidden = on; $('#castList').classList.toggle('selmode', on); $('#castList').querySelectorAll('.castc').forEach((el) => { let cb = el.querySelector('.castsel'); if (on && !cb) { const l_ = document.createElement('label'); l_.className = 'check castselL'; l_.innerHTML = '<input type="checkbox" class="castsel"> select'; el.prepend(l_); } if (!on) el.querySelector('.castselL')?.remove(); }); castSelN(); };
$('#castSelMode').onclick = () => castSelOn(true); $('#castSelDone').onclick = () => castSelOn(false);
$('#castList').addEventListener('change', (e) => { if (e.target.classList.contains('castsel')) castSelN(); });
$('#castSelAll').onclick = () => { $('#castList').querySelectorAll('.castc:not([hidden]) .castsel').forEach((c) => { c.checked = true; }); castSelN(); };
$('#castSelDel').onclick = async () => { const ids = [...$('#castList').querySelectorAll('.castsel:checked')].map((c) => c.closest('.castc').dataset.id); if (!ids.length) return alert('Tick the characters to delete first.'); if (!confirm(`Delete ${ids.length} character(s)? Videos already made are not changed.`)) return; for (const id of ids) await api.call('cast:delete', id); castSelOn(false); loadCastList(); loadCastPick(); };
async function loadChars() { loadCastList(); chars = await api.call('chars:list');
  $('#chList').innerHTML = chars.map((c) => `<div class="ch${sel === c.id ? ' on' : ''}" data-id="${c.id}"><div class="t">${esc(c.name)}</div><div class="tags">${c.gender === 'female' ? 'Female' : 'Male'} · ${esc(c.age)} · ${esc((c.styles || []).join('/'))}</div>
    <div class="tags">${esc((c.tags || []).join(', '))}${c.builtin ? ' · built-in' : ''}${c.mv?.pack && !c.mv.off ? ' · 🎬 ' + (c.mv.own ? 'own moves' : 'library walk') : ''}</div></div>`).join('');
  if (!sel && chars[0]) pick(chars[0].id); }
let VOICES = null; const audio = new Audio();
async function fillVoices(c) { VOICES ||= await api.call('voice:list'); const v = document.querySelector('#chForm [name=voice]');
  v.innerHTML = '<option value="">Auto (by gender / age)</option>' + VOICES.map((x) => `<option value="${x.id}">${esc(x.label)}</option>`).join(''); v.value = c.voice || ''; }
$('#chPlay').onclick = async () => { const c = chars.find((y) => y.id === sel); const v = document.querySelector('#chForm [name=voice]').value || (VOICES || []).find((x) => c && x.gender === c.gender && x.age === c.age)?.id || (VOICES || []).find((x) => c && x.gender === c.gender)?.id;
  if (!v) return; $('#chPlay').textContent = '…'; try { audio.src = await api.call('voice:sample', v); await audio.play(); } finally { $('#chPlay').textContent = '▶ Play'; } };
async function pick(id) { sel = id; const c = chars.find((x) => x.id === id); $$('.ch').forEach((x) => x.classList.toggle('on', x.dataset.id === id)); if (!c) return;
  const f = $('#chForm'); f.name.value = c.name; f.gender.value = c.gender; f.age.value = c.age; f.tags.value = (c.tags || []).join(', '); f.size.value = c.size || 1;
  for (const s of ['toon', 'anime', 'realistic']) f['st_' + s].checked = (c.styles || []).includes(s);
  await fillVoices(c);
  [...f.elements].forEach((el) => (el.disabled = !!c.builtin && el.name !== 'voice' && el.name !== 'size' && el.type !== 'submit')); $('#chDelete').hidden = !!c.builtin;
  $('#chInfo').textContent = 'Loading…';
  const r = await window.AVPreview.show($('#chCanvas'), c); window.dispatchEvent(new CustomEvent('av:charpick', { detail: c }));
  $('#chInfo').innerHTML = r.ok ? `✓ Works · ${r.rig || ''} · lip-sync: ${r.lipSync ? 'yes' : 'no (head moves only)'}${c.builtin ? ' · built-in (read-only)' : ''}` : `<span class="warn">✗ ${esc(r.error)}</span>${/FBX version not supported|FileVersion: [0-6]\d{3}/i.test(r.error || '') && !c.builtin ? ' <button type="button" class="primary" id="chConvert">Convert to the new format</button><div class="small muted">This FBX is the old 6.x format. The app converts it to GLB (one time, downloads a free 4 MB converter).</div>' : ''}`;
  const cb = $('#chConvert'); if (cb) cb.onclick = async () => { cb.disabled = true; cb.textContent = 'Converting…'; try { await api.call('chars:convert', c.id); await loadChars(); pick(c.id); } catch (err) { $('#chInfo').innerHTML = `<span class="warn">✗ ${esc(String(err.message || err).replace(/^Error invoking remote method[^:]*: (Error: )?/, ''))}</span>`; } }; }
$('#chList').onclick = (e) => { const d = e.target.closest('.ch'); if (d) pick(d.dataset.id); };
window.AVReloadChars = async (id) => { if (id) sel = id; await loadChars(); if (sel) await pick(sel); }; window.AVCharSel = () => chars.find((x) => x.id === sel) || null; /* v1.47 moves panel */
$('#chForm').onsubmit = async (e) => { e.preventDefault(); const f = e.target; const styles = ['toon', 'anime', 'realistic'].filter((s) => f['st_' + s].checked);
  const c = chars.find((x) => x.id === sel); await api.call('chars:update', { id: sel, patch: c.builtin ? { voice: f.voice.value, size: +f.size.value } : { size: +f.size.value, name: f.name.value, gender: f.gender.value, age: f.age.value, tags: f.tags.value.split(',').map((x) => x.trim()).filter(Boolean), styles, voice: f.voice.value } }); loadChars(); };
$('#chDelete').onclick = async () => { if (confirm('Delete this character?')) { await api.call('chars:delete', sel); sel = null; loadChars(); } };
$('#chImport').onclick = async () => { const r = await api.call('chars:import', {}); if (r.length) { sel = r[0].id; loadChars(); } };
$('#chFolder').onclick = () => api.call('chars:openFolder');
const dz = $('#tab-chars'); dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('drop'); }; dz.ondragleave = () => dz.classList.remove('drop');
dz.ondrop = async (e) => { e.preventDefault(); dz.classList.remove('drop'); const paths = [...e.dataTransfer.files].map((f) => api.pathOf(f)).filter((p) => /\.(vrm|glb|gltf|fbx)$/i.test(p));
  if (paths.length) { const r = await api.call('chars:importPaths', paths); sel = r[0]?.id; loadChars(); } };

// ---------- backgrounds ----------
let BG = { list: [], places: {} }, bsel = null, seatMode = false, pend = null, msel = -1;
const MK = { seat: ['Seat', '#ff6b6b'], desk: ['Behind desk (sits)', '#ffb547'], judge: ['Judge bench', '#c792ea'], witness: ['Witness box', '#6ab0ff'], counter: ['Behind counter (stands)', '#4cd486'], bed: ['Bed (lies down)', '#ff9ad5'], cell: ['Jail cell (bars)', '#a0a8b8'], board: ['Blackboard spot', '#ffe66b'], climb: ['Climb to (tree / wall top)', '#9be15d'], window: ['Window (moving view)', '#8fd3ff'], door: ['Door', '#d0a060'] };
const COVER = new Set(['desk', 'judge', 'witness', 'counter', 'cell', 'window']); const WDEF = { judge: 0.26, desk: 0.22, bed: 0.3, witness: 0.12, counter: 0.22, cell: 0.24, window: 0.3 };
async function loadBgs() {
  BG = await api.call('bg:list');
  if (window.AVRoomBuilder?.fillPending && BG.list.some((b) => b.pending)) { await window.AVRoomBuilder.fillPending(BG.list); BG = await api.call('bg:list'); } /* v1.54.58 rooms built from words */
  $('#bgList').innerHTML = BG.list.length ? BG.list.map((b) => `<div class="bgc${bsel === b.id ? ' on' : ''}" data-id="${b.id}"><img src="${b.url}" loading="lazy" decoding="async"><div class="t">${esc(b.name)}</div><div class="tags">${esc((BG.places[b.place] || b.place || '').split(' (')[0])} · ${esc(b.time)}${b.tags?.length ? ' · ' + esc(b.tags.join(', ')) : ''}</div></div>`).join('')
    : '<div class="muted">No backgrounds yet. Import empty painted scenes (see the prompts file).</div>';
  $('#bgForm').place.innerHTML = Object.entries(BG.places).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  $('#bgPanel').hidden = !BG.list.length; if (BG.list.length) bpick(BG.list.find((b) => b.id === bsel) ? bsel : BG.list[0].id);
}
const curBg = () => BG.list.find((b) => b.id === bsel);
function drawBg() {
  const b = curBg(); if (!b) return; $('#bgNear').style.top = b.groundNear * 100 + '%'; $('#bgFar').style.top = b.groundFar * 100 + '%'; $('#bgH').value = b.heightNear;
  const farScale = Math.max(0.45, 1 - (b.groundNear - b.groundFar) * 1.9); const ih = $('#bgImg').clientHeight || 300;
  $('#bgFigs').innerHTML = [[0.3, b.groundNear, 1], [0.7, b.groundFar, farScale]].map(([x, y, k]) => `<div class="fig" style="left:${x * 100}%;top:${y * 100}%"><div style="height:${b.heightNear * k * ih}px;width:${b.heightNear * k * ih * 0.32}px"></div></div>`).join('');
  const ms = b.seats || [];
  $('#bgSeats').innerHTML = ms.map((p, i) => { const [lab, c] = MK[p.type || 'seat'] || MK.seat; const w = p.w || WDEF[p.type] || 0;
    const rect = (p.cover != null || p.type === 'cell' || p.type === 'bed') && w ? `<div class="mrect${i === msel ? ' on' : ''}" style="left:${(p.x - w / 2) * 100}%;width:${w * 100}%;top:${(p.type === 'bed' ? p.y - 0.06 : p.cover ?? p.y - b.heightNear * 1.3) * 100}%;height:${(p.type === 'bed' ? 0.06 : p.y - (p.cover ?? p.y - b.heightNear * 1.3)) * 100}%;border-color:${c}"></div>` : '';
    return `${rect}<div class="seat${i === msel ? ' on' : ''}" data-i="${i}" title="${lab}" style="left:${p.x * 100}%;top:${p.y * 100}%;background:${c}"><span>${esc(lab.split(' (')[0])}</span></div>`; }).join('');
  $('#bgMarks').innerHTML = ms.map((p, i) => `<span class="mchip${i === msel ? ' on' : ''}" data-i="${i}" style="border-color:${(MK[p.type || 'seat'] || MK.seat)[1]}">${esc((MK[p.type || 'seat'] || MK.seat)[0])} <b data-del="${i}">×</b></span>`).join('') || '<span class="muted small">No places marked yet.</span>';
  const m = ms[msel]; $('#bgWWrap').hidden = !(m && (COVER.has(m.type) || m.type === 'bed')); if (m) $('#bgW').value = m.w || WDEF[m.type] || 0.2;
}
function bpick(id) {
  bsel = id; const b = curBg(); $$('.bgc').forEach((x) => x.classList.toggle('on', x.dataset.id === id)); $('#bgImg').src = b.url; $('#bgImg').onload = drawBg;
  const f = $('#bgForm'); f.name.value = b.name; f.place.value = b.place || 'other'; f.time.value = b.time || 'day'; f.tags.value = (b.tags || []).join(', '); f.indoor.checked = !!b.indoor; drawBg();
}
$('#bgList').onclick = (e) => { const d = e.target.closest('.bgc'); if (d) bpick(d.dataset.id); };
const bgSave = (patch) => { const b = curBg(); Object.assign(b, patch); drawBg(); return api.call('bg:update', { id: b.id, patch }); };
for (const [el, key] of [['#bgNear', 'groundNear'], ['#bgFar', 'groundFar']]) $(el).onpointerdown = (e) => {
  e.preventDefault(); const box = $('#bgEdit').getBoundingClientRect();
  const mv = (ev) => { const y = Math.min(0.99, Math.max(0.3, (ev.clientY - box.top) / box.height)); const b = curBg(); b[key] = +y.toFixed(3); if (b.groundFar > b.groundNear - 0.02) b.groundFar = +(b.groundNear - 0.02).toFixed(3); drawBg(); };
  const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); const b = curBg(); bgSave({ groundNear: b.groundNear, groundFar: b.groundFar }); };
  window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
};
$('#bgH').oninput = () => { curBg().heightNear = +$('#bgH').value; drawBg(); }; $('#bgH').onchange = () => bgSave({ heightNear: +$('#bgH').value });
$('#bgSeat').onclick = () => { seatMode = true; pend = null; $('#bgHint').textContent = 'Click where the feet go' + ($('#bgMType').value === 'bed' ? ' (on the mattress, middle of the bed)' : '') + '…'; };
$('#bgClearSeats').onclick = () => { msel = -1; bgSave({ seats: [] }); };
$('#bgMarks').onclick = (e) => { const d = e.target.closest('[data-del]'); if (d) { const b = curBg(); const ms = [...(b.seats || [])]; ms.splice(+d.dataset.del, 1); msel = -1; bgSave({ seats: ms }); return; } const c = e.target.closest('.mchip'); if (c) { msel = +c.dataset.i; drawBg(); } };
$('#bgW').oninput = () => { const b = curBg(); const m = b.seats?.[msel]; if (m) { m.w = +$('#bgW').value; drawBg(); } }; $('#bgW').onchange = () => bgSave({ seats: curBg().seats });
$('#bgEdit').onclick = (e) => {
  const dot = e.target.closest('.seat'); if (!seatMode && dot) { msel = +dot.dataset.i; drawBg(); return; }
  if (!seatMode || e.target.closest('.gline')) return; const box = $('#bgImg').getBoundingClientRect(); const b = curBg();
  const x = +((e.clientX - box.left) / box.width).toFixed(3), y = +((e.clientY - box.top) / box.height).toFixed(3); const type = $('#bgMType').value;
  if (!pend) { pend = { type, x, y }; if (COVER.has(type)) { $('#bgHint').textContent = type === 'cell' ? 'Now click where the top of the bars should be…' : type === 'bed' ? 'Now click the top edge of the blanket / bed side (the body is hidden below it)…' : 'Now click the TOP EDGE of the ' + (type === 'witness' ? 'witness box' : type === 'judge' ? "judge's bench" : type) + ' (everything below it hides the person)…'; return; } }
  else pend.cover = Math.min(y, pend.y - 0.01);
  if (COVER.has(pend.type) || pend.type === 'bed') pend.w = WDEF[pend.type];
  const ms = [...(b.seats || []), pend]; msel = ms.length - 1; pend = null; seatMode = false; $('#bgHint').textContent = ''; bgSave({ seats: ms });
};
$('#bgForm').onsubmit = async (e) => { e.preventDefault(); const f = e.target; await bgSave({ name: f.name.value, place: f.place.value, time: f.time.value, indoor: f.indoor.checked, tags: f.tags.value.split(',').map((x) => x.trim()).filter(Boolean) }); loadBgs(); };
$('#bgDelete').onclick = async () => { if (confirm('Delete this background?')) { await api.call('bg:delete', bsel); bsel = null; loadBgs(); } };
$('#bgImport').onclick = async () => { const r = await api.call('bg:import'); if (r.length) { bsel = r[0].id; loadBgs(); } };
$('#bgFolder').onclick = () => api.call('bg:openFolder');
const bz = $('#tab-bgs'); bz.ondragover = (e) => { e.preventDefault(); bz.classList.add('drop'); }; bz.ondragleave = () => bz.classList.remove('drop');
bz.ondrop = async (e) => { e.preventDefault(); bz.classList.remove('drop'); const paths = [...e.dataTransfer.files].map((f) => api.pathOf(f)).filter((p) => /\.(jpe?g|png|webp)$/i.test(p)); if (paths.length) { const r = await api.call('bg:importPaths', paths); bsel = r[0]?.id; loadBgs(); } };

// ---------- settings ----------
function ensureMine(force) { if ((force || S?.hasSubStyle) && !$('#subs option[value=mine]')) $('#subs').insertAdjacentHTML('beforeend', '<option value="mine">My style (saved in the subtitle editor)</option>'); }
async function loadSettings() { S = await api.call('settings:get'); if (S.shape) { SHAPE = S.shape; } shapeNote(); ensureMine(); $('#conc').value = S.concurrency; $('#dataDir').textContent = S.dataDir;
  $$('input[name=renderer]').forEach((r) => (r.checked = r.value === S.renderer)); $('#keyWarn').hidden = S.hasKey || src() !== 'api'; }
$('#conc').onchange = () => api.call('settings:set', { concurrency: Math.max(1, Math.min(8, +$('#conc').value || 2)) });
$$('input[name=renderer]').forEach((r) => (r.onchange = async () => { await api.call('settings:set', { renderer: r.value }); est(); }));
$('#openData').onclick = () => api.call('open:data');
// v1.54.11 📁 Save location
async function loadLoc() { const L = await api.call('loc:get').catch(() => null); if (!L) return; $('#dataDir').textContent = L.dir; $('#locWarn').hidden = !L.oneDrive; $('#locReset').hidden = L.isDef; }
async function moveLoc(o) { if (!confirm(o.reset ? 'Move everything back to Documents\\AutoVideo? The app restarts when it is done.' : 'Pick a new folder. Everything (videos, characters, voices, settings, queue) is moved there and the app restarts. Continue?')) return;
  try { const r = await api.call('loc:change', o); if (r?.same) alert('That is already the save location.'); else if (r?.ok) alert((r.usedExisting ? 'That folder already has VM Cartoon Studio files — the app will use them.' : 'Everything was moved to:') + '\n' + r.dir + '\n\nThe app restarts now.'); }
  catch (err) { alert(String(err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); } }
$('#locChange').onclick = () => moveLoc({}); $('#locReset').onclick = () => moveLoc({ reset: true }); loadLoc(); $('#reSetup').onclick = () => checkSetup(true);

// ---------- first run ----------
async function checkSetup(force) {
  const st = await api.call('setup:status'); if (st.done && !force) return;
  $('#boot').hidden = true; $('#setup').hidden = false; $('#setupRetry').hidden = true; $('#setupMsg').textContent = 'Preparing voices and models (first time only)…';
  try { const r = await api.call('setup:run'); if (r.done) { $('#setupMsg').textContent = 'All ready ✓'; setTimeout(() => ($('#setup').hidden = true), 800); } else throw new Error('Still missing: ' + r.missing.join(', ')); }
  catch (e) { $('#boot').hidden = true; $('#setupMsg').innerHTML = `<span class="warn">Download stopped: ${esc(e.message)}. Check the internet and try again.</span>`; $('#setupRetry').hidden = false; }
}
api.on('setup:progress', (p) => { const pct = ((p.index + (p.total ? p.got / p.total : 0)) / p.count) * 100; $('#setupBar').style.width = pct.toFixed(1) + '%';
  $('#setupMsg').textContent = `${p.label} ${p.total > 1 ? Math.round((p.got / p.total) * 100) + '%' : ''} (${Math.min(p.index + 1, p.count)}/${p.count})`; });
$('#setupRetry').onclick = () => checkSetup(true);

// ---------- Story AI ----------
let AI = null;
function fillStorySrc() { const cur = $('#storySrc').value || 'auto'; const P = AI.providers; const withKey = Object.entries(P).filter(([, p]) => p.hasKey);
  const order = [AI.primary, ...Object.keys(P).filter((n) => n !== AI.primary)].filter((n) => P[n]?.hasKey).map((n) => P[n].label).join(' → ');
  $('#storySrc').innerHTML = (withKey.length ? `<option value="auto">Auto: ${esc(order)}</option>` : '') + withKey.map(([n, p]) => `<option value="${n}">${esc(p.label)}${p.model ? ' · ' + esc(p.model) : ''}</option>`).join('') +
    '<option value="paste">Paste from Gemini app (no API)</option><option value="demo">Demo story (test)</option>';
  $('#storySrc').value = [...$('#storySrc').options].some((o) => o.value === cur) ? cur : withKey.length ? 'auto' : 'paste'; $('#storySrc').onchange(); }
function showProv() { const n = $('#aiProv').value, p = AI.providers[n];
  $('#aiFree').textContent = p.free; $('#aiKeyLink').innerHTML = p.keyUrl ? `· get a key: ${esc(p.keyUrl)}` : ''; $('#aiBaseWrap').hidden = n !== 'custom'; $('#aiBase').value = p.baseUrl || '';
  $('#aiKey').value = ''; $('#aiKey').placeholder = p.hasKey ? `Saved: ${p.keyHint}` : 'Paste key';
  $('#aiModel').innerHTML = `<option value="">Auto (best free model)</option>${p.model ? `<option value="${esc(p.model)}">${esc(p.model)}</option>` : ''}`; $('#aiModel').value = p.model || '';
  $('#aiPrimary').checked = AI.primary === n; $('#aiFallback').checked = AI.fallback; $('#aiMsg').textContent = '';
  const order = [AI.primary, ...Object.keys(AI.providers).filter((x) => x !== AI.primary)].filter((x) => AI.providers[x].hasKey);
  $('#aiOrder').textContent = order.length ? 'Order used for videos: ' + (AI.fallback ? order : order.slice(0, 1)).map((x) => AI.providers[x].label + (AI.providers[x].model ? ` (${AI.providers[x].model})` : '')).join(' → ') : 'No AI key saved yet.';
  if (p.hasKey) loadModels(); }
async function loadAI() { AI = await api.call('ai:get'); const cur = $('#aiProv').value || AI.primary;
  $('#aiProv').innerHTML = Object.entries(AI.providers).map(([n, p]) => `<option value="${n}">${esc(p.label)}${p.hasKey ? ' ✓' : ''}</option>`).join(''); $('#aiProv').value = cur; showProv(); fillStorySrc(); }
async function loadModels() { const n = $('#aiProv').value; $('#aiMsg').textContent = 'Loading models…'; const r = await api.call('ai:models', n); if (n !== $('#aiProv').value) return;
  if (!r.ok) { $('#aiMsg').className = 'small warn'; $('#aiMsg').textContent = r.msg; return; }
  const sel = AI.providers[n].model; $('#aiModel').innerHTML = '<option value="">Auto (best free model)</option>' + r.ids.map((id) => `<option value="${esc(id)}">${esc(id)}</option>`).join(''); $('#aiModel').value = sel && r.ids.includes(sel) ? sel : '';
  $('#aiMsg').className = 'small muted'; $('#aiMsg').textContent = `${r.ids.length} models available on this key.`; }
$('#aiProv').onchange = showProv; $('#aiRefresh').onclick = loadModels;
$('#aiSave').onclick = async () => { const n = $('#aiProv').value; const o = { provider: n }; if ($('#aiKey').value.trim()) o.key = $('#aiKey').value.trim(); if (n === 'custom') o.baseUrl = $('#aiBase').value.trim();
  if (!AI.providers[AI.primary]?.hasKey) o.primary = true; AI = await api.call('ai:set', o); S = await api.call('settings:get'); await loadAI(); $('#aiMsg').className = 'small'; $('#aiMsg').textContent = 'Saved ✓'; };
$('#aiModel').onchange = async () => { AI = await api.call('ai:set', { provider: $('#aiProv').value, model: $('#aiModel').value }); fillStorySrc(); showProv(); };
$('#aiPrimary').onchange = async () => { if ($('#aiPrimary').checked) { AI = await api.call('ai:set', { provider: $('#aiProv').value, primary: true }); await loadAI(); } };
$('#aiFallback').onchange = async () => { AI = await api.call('ai:set', { provider: $('#aiProv').value, fallback: $('#aiFallback').checked }); await loadAI(); };
$('#aiTest').onclick = async () => { $('#aiMsg').className = 'small'; $('#aiMsg').textContent = 'Testing…'; const r = await api.call('ai:test', $('#aiProv').value); $('#aiMsg').className = 'small ' + (r.ok ? '' : 'warn'); $('#aiMsg').textContent = r.msg; };

// ---------- updates ----------
let queueBusy = false;
function renderUpd(u) {
  $('#ver').textContent = 'v' + (u.current || '');
  const map = { idle: '', checking: 'Checking for updates…', latest: `You have the latest version (v${u.current}) ✓`, available: `New version v${u.version} is available.`, downloading: `Downloading v${u.version || ''}… ${u.percent || 0}%`,
    ready: `v${u.version} downloaded. Restart to install.`, error: `Update: ${u.msg || 'error'}`, dev: 'Updates work in the installed app.' };
  $('#updStatus').textContent = map[u.state] ?? ''; $('#updStatus').className = 'small ' + (u.state === 'error' ? 'warn' : '');
  $('#updDownload').hidden = u.state !== 'available'; $('#updInstall').hidden = u.state !== 'ready';
  $('#updBarWrap').hidden = u.state !== 'downloading'; $('#updBar').style.width = (u.percent || 0) + '%';
  $('#updBtn').hidden = !['available', 'downloading', 'ready'].includes(u.state);
  $('#updBtn').textContent = u.state === 'ready' ? 'Restart & install' : u.state === 'downloading' ? `Updating ${u.percent || 0}%` : `Update to v${u.version}`;
}
api.on('update', renderUpd);
$('#updCheck').onclick = async () => renderUpd(await api.call('update:check'));
$('#updDownload').onclick = async () => renderUpd(await api.call('update:download'));
async function install() { if (queueBusy && !confirm('A video is rendering. Restart now and continue it after the update?')) return; await api.call('update:install'); }
$('#updInstall').onclick = install;
$('#updBtn').onclick = async () => { const u = await api.call('update:get'); if (u.state === 'available') renderUpd(await api.call('update:download')); else if (u.state === 'ready') install(); else $('[data-tab=settings]').click(); };
api.on('queue', (q) => (queueBusy = q.running));

(async () => { const setup = checkSetup(false).catch(() => {}); // first-run setup starts at once (also before sign-in)
  try { renderUpd(await api.call('update:get')); await loadSettings(); await loadAI(); await initNew(); renderQueue(await api.call('queue:get')); } catch {} finally { $('#boot').hidden = true; } await setup; })();
// background work started by the app itself (team data update after sign-in…): a small box with a progress bar
api.on('busy', (b) => { $('#busy').hidden = !b || b.done; if (!b || b.done) return; $('#busyTitle').textContent = b.title || 'Working…'; $('#busyBar').style.width = (b.n ? Math.round((b.i / b.n) * 100) : 0) + '%'; $('#busyMsg').textContent = b.label ? `${b.label}${b.n ? ` (${b.i}/${b.n})` : ''}` : ''; });

// ---------- subtitle editor ----------
let SE = null; const seF = (id) => document.getElementById(id);
const SE_MAP = { font: 'seFont', lang: 'seLang', position: 'sePos', size: 'seSize', margin: 'seMargin', outlineW: 'seOutW', color: 'seColor', nameColor: 'seNameColor', outline: 'seOutline', boxColor: 'seBoxColor', boxOpacity: 'seBoxOp', karaokeColor: 'seKColor', box: 'seBox', showName: 'seName', karaoke: 'seKara', italic: 'seItalic', upper: 'seUpper' };
const PRESET_LABEL = { classic: 'Classic (box)', youtube: 'YouTube bold', karaoke: 'Karaoke', pop: 'Shorts pop (big words)', cinematic: 'Cinematic', dual: 'Hinglish + English', hindi: 'Hindi', kids: 'Kids (handwritten)', none: 'No subtitles' };
async function openSubEd(dir, title) {
  const d = await api.call('subs:load', dir); SE = { dir, ...d, cur: -1 };
  seF('seTitle').textContent = 'Edit subtitles — ' + title; seF('seWarn').hidden = d.canBurn; seF('seSave').textContent = d.canBurn ? 'Save & burn subtitles' : 'Save (.srt only)';
  seF('sePreset').innerHTML = '<option value="">— keep my settings —</option>' + Object.keys(d.presets).map((k) => `<option value="${k}">${PRESET_LABEL[k] || k}</option>`).join('');
  seF('seFont').innerHTML = d.fonts.map((f) => `<option>${f}</option>`).join('');
  seFill(); seLines(); seF('seVideo').src = d.video; seF('seMsg').textContent = ''; seF('subEd').hidden = false;
}
function seFill() { for (const [k, id] of Object.entries(SE_MAP)) { const el = seF(id); if (el.type === 'checkbox') el.checked = !!SE.style[k]; else el.value = SE.style[k]; } seDraw(); }
function seRead() { for (const [k, id] of Object.entries(SE_MAP)) { const el = seF(id); SE.style[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value; } SE.style.off = false; }
const fieldOf = () => (SE.style.lang === 'hindi' ? 'hindi' : SE.style.lang === 'english' ? 'english' : 'hinglish');
function seLines() { const f = fieldOf();
  seF('seLines').innerHTML = SE.lines.map((l, i) => `<div class="seline${i === SE.cur ? ' on' : ''}" data-i="${i}"><div class="h"><b>${esc(l.char === 'narrator' ? 'Narrator' : l.name)}</b><input type="number" step="0.1" data-k="start" value="${l.start}"> – <input type="number" step="0.1" data-k="end" value="${l.end}"></div>
    <textarea rows="2" data-k="${f}">${esc(l[f] || '')}</textarea>${SE.style.lang === 'dual' ? `<textarea rows="1" data-k="english">${esc(l.english || '')}</textarea>` : ''}</div>`).join(''); }
seF('seLines').oninput = (e) => { const row = e.target.closest('.seline'); if (!row) return; const l = SE.lines[+row.dataset.i]; const k = e.target.dataset.k; l[k] = k === 'start' || k === 'end' ? +e.target.value : e.target.value; seDraw(); };
seF('seLines').onclick = (e) => { const row = e.target.closest('.seline'); if (!row || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return; const l = SE.lines[+row.dataset.i]; seF('seVideo').currentTime = l.start + 0.05; };
for (const id of Object.values(SE_MAP)) seF(id).addEventListener('input', () => { const langBefore = SE.style.lang; seRead(); if (SE.style.lang !== langBefore) seLines(); seDraw(); });
seF('sePreset').onchange = () => { const k = seF('sePreset').value; if (!k) return; SE.style = { ...SE.presets[k] }; seFill(); seLines(); };
seF('seVideo').ontimeupdate = seDraw;
seF('seOv').addEventListener('mousedown', (e) => { if (!SE || !e.target.closest('.t')) return; e.preventDefault(); const box = seF('seVideo').getBoundingClientRect();
  const move = (ev) => { const y = Math.min(0.97, Math.max(0.03, (ev.clientY - box.top) / box.height)); const pos = y < 0.38 ? 'top' : y > 0.62 ? 'bottom' : 'middle'; seF('sePos').value = pos; seF('seMargin').value = pos === 'top' ? Math.max(1, Math.min(30, y * 100 - 3)) : pos === 'bottom' ? Math.max(1, Math.min(30, (1 - y) * 100 - 3)) : 5; seRead(); seDraw(); };
  const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); }; window.addEventListener('mousemove', move); window.addEventListener('mouseup', up); }); /* drag the subtitle up / down */
function seDraw() { if (!SE) return; const st = SE.style, v = seF('seVideo'), ov = seF('seOv'); const t = v.currentTime || 0; const i = SE.lines.findIndex((l) => t >= l.start && t < l.end + 0.15);
  if (i !== SE.cur) { SE.cur = i; document.querySelectorAll('.seline').forEach((r) => r.classList.toggle('on', +r.dataset.i === i)); }
  let l = SE.lines[i]; if (!l || st.off) { ov.innerHTML = ''; return; }
  const H = v.clientHeight || 360; const fs = (st.size / 100) * H * 1.4 * 0.72; const nar = l.char === 'narrator';
  let text = st.lang === 'hindi' ? l.hindi : st.lang === 'english' ? l.english : l.hinglish; if (st.upper) text = String(text).toUpperCase();
  if (st.pop && !nar) { const w = String(text).split(/\s+/).filter(Boolean); const a = l.v0 ?? l.start, b = Math.max(a + 0.2, l.v1 ?? l.end); const wt = w.map((x) => x.replace(/[^\p{L}\p{N}]/gu, '').length + 1.5); const tot = wt.reduce((x, y) => x + y, 0) || 1; let acc = a, cur = w.length - 1; for (let j = 0; j < w.length; j++) { acc += ((b - a) * wt[j]) / tot; if (t < acc) { cur = j; break; } }
    const c0 = Math.floor(cur / 4) * 4; text = w.slice(c0, c0 + 4).map((x, j) => (c0 + j === cur ? `<span style="color:${st.karaokeColor};font-size:1.18em">${esc(x)}</span>` : esc(x))).join(' '); l = { ...l, name: '' }; }
  else if (st.karaoke && !nar) { const w = String(text).split(/\s+/); const k = Math.floor(((t - l.start) / Math.max(0.3, l.end - l.start)) * w.length); text = w.map((x, j) => `<span style="color:${j <= k ? st.karaokeColor : st.color}">${esc(x)}</span>`).join(' '); } else text = esc(text);
  const font = { Poppins: "'Poppins'", Mukta: "'Mukta'", Hind: "'Hind SemiBold'", Kalam: "'Kalam'" }[st.font] || 'sans-serif';
  const outline = st.box ? 'none' : [...Array(8)].map((_, j) => `${Math.cos(j * Math.PI / 4) * st.outlineW * 0.6}px ${Math.sin(j * Math.PI / 4) * st.outlineW * 0.6}px 0 ${st.outline}`).join(',');
  const bg = st.box ? `background:${st.boxColor}${Math.round(st.boxOpacity * 255).toString(16).padStart(2, '0')};` : '';
  const name = st.showName && !nar && l.name ? `<span style="color:${st.nameColor}">${esc(l.name)}:</span> ` : '';
  const second = st.lang === 'dual' && l.english ? `<br><span class="t" style="${bg}font-size:.72em;color:${st.secondColor || '#cfe8ff'}">${esc(l.english)}</span>` : '';
  ov.style.cssText = `font-family:${font};font-weight:700;font-size:${fs}px;color:${nar ? '#ffe9a8' : st.color};font-style:${st.italic || nar ? 'italic' : 'normal'};text-shadow:${outline};${st.position === 'top' ? `top:${st.margin}%` : st.position === 'middle' ? 'top:45%' : `bottom:${st.margin}%`}`;
  ov.innerHTML = `<span class="t" style="${bg}">${name}${text}</span>${second}`;
}
seF('seClose').onclick = () => { seF('seVideo').pause(); seF('subEd').hidden = true; SE = null; };
seF('seDefault').onclick = async () => { await api.call('subs:default', SE.style); ensureMine(true); seF('seMsg').textContent = 'Saved as your default style ✓ (New Video → Subtitles → "My style")'; };
seF('seSave').onclick = async () => { seRead(); seF('seSave').disabled = true; seF('seMsg').className = 'small'; seF('seMsg').textContent = SE.canBurn ? 'Burning subtitles… (a few minutes for a long video)' : 'Saving…';
  try { const r = await api.call('subs:save', { dir: SE.dir, lines: SE.lines, style: SE.style }); seF('seMsg').textContent = r.burned ? 'Done ✓ final.mp4 has the new subtitles.' : 'Saved ✓ subtitles.srt updated.'; loadLibrary(); }
  catch (e) { seF('seMsg').className = 'small warn'; seF('seMsg').textContent = String(e.message || e); } finally { seF('seSave').disabled = false; } };
api.on('subs:progress', (p) => { if (SE) seF('seMsg').textContent = `Burning subtitles… ${Math.round(p * 100)}%`; });

// ---------- team: licence login, data updates, admin ----------
let TM = null;
function renderTeam(v) { TM = v; if (!v) return;
  $('#login').hidden = v.ok; if (!v.ok) { $('#lgMsg').className = 'small warn'; $('#lgMsg').textContent = v.msg || ''; $('#lgDevice').textContent = 'This PC: ' + v.device; $('#lgCodeWrap').hidden = v.hasServer && !!v.code; } $('#lgRetry').hidden = v.ok || !v.hasKey;
  $('#teamName').textContent = v.ok ? `👤 ${v.name || ''}${v.offline ? ' (offline)' : ''}` : ''; $('#teamLogout').hidden = !v.ok || v.dev;
  $('#teamData').hidden = !(v.ok && v.serverPack > v.localPack);
  $('#tmStatus').textContent = !v.hasServer ? 'No team server set.' : `Team data on this PC: v${v.localPack}` + (v.serverPack ? ` · on the server: v${v.serverPack}` : '') + (v.serverPack > v.localPack ? ' → update available' : ' ✓');
  $('#tmAdminOpen').hidden = !v.admin; $('#tmCode').value = v.code || ''; if (v.adminUrl) $('#tmUrl').value = v.adminUrl; }
api.on('team', renderTeam); api.call('team:status').then(renderTeam);
$('#lgGo').onclick = async () => { $('#lgGo').disabled = true; $('#lgMsg').className = 'small'; $('#lgMsg').textContent = 'Checking…';
  const r = await api.call('team:login', { key: $('#lgKey').value, code: $('#lgCode').value.trim() || undefined }); $('#lgGo').disabled = false;
  if (!r.ok) { $('#lgMsg').className = 'small warn'; $('#lgMsg').textContent = r.msg; return; } renderTeam(r.view); $('#lgKey').value = ''; location.reload(); };
$('#lgRetry').onclick = async () => { $('#lgRetry').disabled = true; $('#lgMsg').className = 'small'; $('#lgMsg').textContent = 'Checking…'; try { renderTeam(await api.call('team:check')); } finally { $('#lgRetry').disabled = false; } }; /* v1.54.66 the key is kept after a server hiccup */
$('#lgKey').onkeydown = (e) => { if (e.key === 'Enter') $('#lgGo').click(); };
$('#lgAdmin').onclick = () => { $('#lgAdminBox').hidden = !$('#lgAdminBox').hidden; };
$('#lgAdminSave').onclick = async () => { try { renderTeam(await api.call('team:admin:set', { url: $('#lgUrl').value, pub: $('#lgPub').value, adm: $('#lgAdm').value })); $('#lgAdm').value = ''; openAdmin(); } catch (e) { $('#lgMsg').className = 'small warn'; $('#lgMsg').textContent = String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); } };
$('#teamLogout').onclick = async () => { if (confirm('Log out from this PC? You need your licence key to sign in again.')) renderTeam(await api.call('team:logout')); };
const tmProgress = (bar, wrap, msg) => (p) => { $(wrap).hidden = false; $(bar).style.width = ((p.i / Math.max(1, p.n)) * 100).toFixed(0) + '%'; $(msg).textContent = `${p.label} (${p.i}/${p.n})`; };
let tmProg = null; api.on('team:progress', (p) => tmProg && tmProg(p));
async function tmSync() { tmProg = tmProgress('#tmBar', '#tmBarWrap', '#tmMsg'); $('#tmSync').disabled = true; $('#teamData').disabled = true;
  try { const r = await api.call('team:sync'); $('#tmMsg').textContent = `Team data v${r.version} ✓ (${r.changed} new / changed, ${r.removed || 0} removed)${r.note ? ' — ' + r.note : ''}`; renderTeam(await api.call('team:status')); }
  catch (e) { $('#tmMsg').textContent = String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); } finally { $('#tmSync').disabled = false; $('#teamData').disabled = false; $('#tmBarWrap').hidden = true; } }
$('#tmSync').onclick = tmSync; $('#teamData').onclick = () => { $('[data-tab=settings]').click(); tmSync(); };
$('#tmAdminSave').onclick = async () => { try { renderTeam(await api.call('team:admin:set', { url: $('#tmUrl').value, pub: $('#tmPub').value, adm: $('#tmAdm').value })); $('#tmAdm').value = ''; $('#tmAdminMsg').className = 'small'; $('#tmAdminMsg').textContent = 'Saved ✓'; }
  catch (e) { $('#tmAdminMsg').className = 'small warn'; $('#tmAdminMsg').textContent = String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); } };
$('#tmAdminClear').onclick = async () => renderTeam(await api.call('team:admin:clear'));
$('#tmCodeCopy').onclick = () => navigator.clipboard.writeText($('#tmCode').value).catch(() => {});
$('#tmAdminOpen').onclick = openAdmin;
// admin panel
const ago = (t) => { if (!t) return '–'; const m = (Date.now() - new Date(t)) / 60000; return m < 2 ? 'now' : m < 60 ? Math.round(m) + ' min ago' : m < 2880 ? Math.round(m / 60) + ' h ago' : new Date(t).toLocaleDateString('en-IN'); };
async function openAdmin() { $('#admin').hidden = false; await loadAdmin(); }
async function loadAdmin() { $('#adRows').innerHTML = '<tr><td colspan="7" class="muted">Loading…</td></tr>';
  try { const rows = await api.call('team:admin:list');
    $('#adRows').innerHTML = rows.length ? rows.map((r) => `<tr><td>${esc(r.name || '–')}</td><td>${r.key ? `<span class="keycode">${esc(r.key)}</span> <button class="ghost" data-copy="${esc(r.key)}">Copy</button>` : `<span class="muted">…${esc(r.key_hint)}</span>`}</td>
      <td class="st-${r.status}">${r.status}</td><td>${esc(r.device_name || '— not used yet')}</td><td>${ago(r.last_seen)}</td><td>${esc(r.app_version || '')}</td>
      <td><div class="btns">${r.status === 'active' ? `<button class="ghost" data-act="block" data-id="${r.id}">Block</button>` : `<button class="ghost" data-act="unblock" data-id="${r.id}">Unblock</button>`}
      <button class="ghost" data-act="logout" data-id="${r.id}">Log out now</button><button class="ghost" data-act="reset" data-id="${r.id}">Reset PC</button><button class="danger" data-del="${r.id}">Delete</button></div></td></tr>`).join('') : '<tr><td colspan="7" class="muted">No keys yet. Add one above.</td></tr>'; }
  catch (e) { $('#adRows').innerHTML = `<tr><td colspan="7" class="warn">${esc(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))}</td></tr>`; } }
$('#adRows').onclick = async (e) => { const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.copy) { navigator.clipboard.writeText(b.dataset.copy).catch(() => {}); b.textContent = 'Copied'; return; }
  if (b.dataset.del) { if (!confirm('Delete this key? The PC using it is logged out at its next check.')) return; await api.call('team:admin:delete', +b.dataset.del); return loadAdmin(); }
  if (b.dataset.act) { const msg = { block: 'Block this key? The PC stops working within 10 minutes.', logout: 'Log this PC out now (within 10 minutes)?', reset: 'Free this key so it can be used on another PC?' }[b.dataset.act];
    if (msg && !confirm(msg)) return; await api.call('team:admin:patch', { id: +b.dataset.id, action: b.dataset.act }); loadAdmin(); } };
$('#adNew').onclick = async () => { $('#adNewKey').className = 'small'; $('#adNewKey').textContent = 'Creating…'; try { const k = await api.call('team:admin:create', { name: $('#adName').value }); $('#adNewKey').innerHTML = `New key: <span class="keycode">${esc(k)}</span> — give it to the worker together with the team server code (Settings → Team).`; $('#adName').value = ''; loadAdmin(); }
  catch (e) { $('#adNewKey').className = 'small warn'; $('#adNewKey').textContent = '⚠ ' + String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); } };
$('#adRefresh').onclick = loadAdmin; $('#adClose').onclick = () => { $('#admin').hidden = true; };
$('#adPublish').onclick = async () => { tmProg = tmProgress('#adBar', '#adBarWrap', '#adMsg'); $('#adPublish').disabled = true;
  try { const r = await api.call('team:admin:publish', { note: $('#adNote').value }); $('#adMsg').textContent = `Published team data v${r.version} ✓ — ${r.files} files, ${r.uploaded} uploaded (${(r.bytes / 1e6).toFixed(1)} MB).`; $('#adNote').value = ''; renderTeam(await api.call('team:status')); }
  catch (e) { $('#adMsg').textContent = String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); } finally { $('#adPublish').disabled = false; $('#adBarWrap').hidden = true; } };

// v1.42 hide / show the left menu (remembered)
{ const set = (on) => { document.body.classList.toggle('sidemini', on); try { localStorage.setItem('vm.sidemini', on ? '1' : ''); } catch {} const b = document.querySelector('#sideTog'); if (b) b.title = on ? 'Show the menu (Ctrl+B)' : 'Hide the menu (Ctrl+B)'; document.querySelectorAll('#tabs button').forEach((x) => (x.title = on ? x.querySelector('.nl')?.textContent.trim() || '' : '')); };
  let v = false; try { v = localStorage.getItem('vm.sidemini') === '1'; } catch {} set(v);
  document.querySelector('#sideTog')?.addEventListener('click', () => set(!document.body.classList.contains('sidemini')));
  window.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b' && !e.target.closest('input,textarea,select')) { e.preventDefault(); set(!document.body.classList.contains('sidemini')); } }); }

// v1.42 2D / 3D: the style list shows the styles of the chosen kind
function nvDim(dim, keep) { const all = window.__STYALL; if (!all) return; let d = dim; if (!d) { try { d = localStorage.getItem('vm.dim'); } catch {} } d ||= '2d'; const D2 = ['flat2d', 'bean2d', 'cartoon2d', 'stick2d', 'stick2d2']; const sel = document.querySelector('#style'); const cur = sel.value; const box = document.createElement('div'); box.innerHTML = `<select>${all}</select>`;
  const opts = [...box.querySelectorAll('option')].filter((o) => (d === '2d') === D2.includes(o.value)); sel.innerHTML = opts.map((o) => o.outerHTML).join(''); if (keep && opts.some((o) => o.value === cur)) sel.value = cur; sel.dispatchEvent(new Event('change'));
  document.querySelectorAll('#nvDim [data-dim]').forEach((c) => c.classList.toggle('on', c.dataset.dim === d)); if (dim) { try { localStorage.setItem('vm.dim', d); } catch {} } }
document.querySelector('#nvDim')?.addEventListener('click', (e) => { const c = e.target.closest('[data-dim]'); if (c) nvDim(c.dataset.dim); });
