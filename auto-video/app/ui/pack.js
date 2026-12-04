// v1.46 📦 Backup & transfer: export one / some / everything (characters, 3D models, backgrounds, music, props,
// series, poses, templates, genres, Prompt Studio projects, branding, settings) to a .vmpack file and import it.
const api = window.api; const $ = (s, r = document) => r.querySelector(s); const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const err = (e) => String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
const mb = (n) => (n > 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : n > 1e3 ? Math.round(n / 1e3) + ' KB' : n ? n + ' B' : '');
let CAT = null; const pick = {}; // cat → Set of chosen ids (missing = whole category when ticked)
const ORDER = ['cast', 'chars3d', 'backgrounds', 'sounds', 'props', 'series', 'poses', 'templates', 'genres', 'projects', 'brand', 'settings'];
const NAMES = { cast: 'Story characters', chars3d: '3D characters', backgrounds: 'Backgrounds', sounds: 'Music & sounds', props: 'Props', series: 'Series', poses: 'My poses', templates: 'Scene templates', genres: 'My genres', projects: 'Prompt Studio projects', brand: 'Branding', settings: 'Settings' };
const summary = (c) => Object.entries(c || {}).map(([k, n]) => `${n} ${NAMES[k] || k}`).join(', ');

// ---------- export ----------
async function doExport(sel, name) {
  try { const r = await api.call('pack:export', { sel, name }); if (!r) return null; toast(`✅ Saved ${mb(r.size)} — ${summary(r.counts) || 'nothing'}`, r.file); return r; }
  catch (e) { toast('⚠ ' + err(e)); return null; } }
export const exportOne = (cat, id, name) => doExport({ [cat]: [id] }, `${name || id}`);
function toast(msg, file) { let t = $('#packToast'); if (!t) { t = document.createElement('div'); t.id = 'packToast'; t.className = 'packtoast'; document.body.appendChild(t); }
  t.innerHTML = `<span>${esc(msg)}</span>${file ? '<button type="button" class="ghost" data-show>📂 Show</button>' : ''}<button type="button" class="ghost" data-x>✕</button>`; t.hidden = false;
  t.onclick = (e) => { if (e.target.closest('[data-show]')) api.call('pack:show', file); if (e.target.closest('[data-x]')) t.hidden = true; }; clearTimeout(t._h); t._h = setTimeout(() => (t.hidden = true), 12000); }

// ---------- Settings card ----------
function card() { const g = $('#tab-settings .grid2'); if (!g || $('#packCard')) return; const c = document.createElement('div'); c.className = 'card packcard'; c.id = 'packCard'; c.style.order = '-1'; c.style.gridColumn = '1 / -1';
  c.innerHTML = `<h3>📦 Backup &amp; transfer — export / import</h3><div class="small muted">Save your characters, backgrounds, music, series, poses, branding and settings to <b>one .vmpack file</b> — for a backup, or to move them to another PC / a team mate. Tick whole groups or click <b>Choose…</b> to pick single items. API keys, the licence, YouTube login and your finished videos are never put in a pack.</div>
    <div id="packCats" class="packcats"><div class="muted small">Loading…</div></div>
    <div class="btns"><button id="packAll" class="primary" type="button">⬇ Export everything</button><button id="packSel" class="ghost" type="button">⬇ Export selected</button><button id="packImp" class="primary" type="button">⬆ Import a pack…</button><span id="packMsg" class="small muted"></span></div>`;
  g.prepend(c);
  $('#packAll').onclick = () => doExport(Object.fromEntries(ORDER.map((k) => [k, 'all'])));
  $('#packSel').onclick = () => { const sel = {}; for (const k of ORDER) { const box = $(`#packCats [data-cat="${k}"] > .ph input`); if (!box?.checked && !(pick[k]?.size)) continue; sel[k] = pick[k]?.size ? [...pick[k]] : 'all'; }
    if (!Object.keys(sel).length) { $('#packMsg').textContent = 'Tick something first.'; return; } doExport(sel, 'VM-Cartoon-Studio-' + Object.keys(sel).join('-').slice(0, 40)); };
  $('#packImp').onclick = () => openImport();
  c.addEventListener('change', (e) => { const r = e.target.closest('[data-cat]'); if (!r) return; const k = r.dataset.cat;
    if (e.target.matches('.ph input')) { pick[k] = new Set(e.target.checked ? CAT.items[k].map((x) => x.id) : []); $$('.pi input', r).forEach((i) => (i.checked = e.target.checked)); }
    else if (e.target.matches('.pi input')) { (pick[k] ||= new Set())[e.target.checked ? 'add' : 'delete'](e.target.value); const all = CAT.items[k].length; const ph = $('.ph input', r); ph.checked = pick[k].size === all; ph.indeterminate = pick[k].size > 0 && pick[k].size < all; }
    cnt(); });
  c.addEventListener('click', (e) => { const b = e.target.closest('[data-more]'); if (b) { const r = b.closest('[data-cat]'); r.classList.toggle('open'); } });
  c.addEventListener('input', (e) => { if (!e.target.matches('.pfind')) return; const q = e.target.value.toLowerCase(); $$('.pi', e.target.closest('[data-cat]')).forEach((l) => (l.hidden = q && !l.textContent.toLowerCase().includes(q))); });
  load(); }
function cnt() { const n = ORDER.reduce((a, k) => a + (pick[k]?.size || 0), 0); $('#packMsg').textContent = n ? `${n} item(s) selected` : ''; }
async function load() { try { CAT = await api.call('pack:catalog'); } catch (e) { $('#packCats').textContent = err(e); return; }
  $('#packCats').innerHTML = ORDER.filter((k) => CAT.items[k]).map((k) => { const L = CAT.items[k]; const sz = L.reduce((a, x) => a + (x.size || 0), 0);
    return `<div class="pcat${L.length ? '' : ' empty'}" data-cat="${k}"><div class="ph"><label><input type="checkbox"${L.length ? '' : ' disabled'}> ${esc(CAT.cats[k])}</label><span class="small muted">${L.length}${sz ? ' · ' + mb(sz) : ''}</span>${L.length > 1 ? '<button type="button" class="ghost sm" data-more>Choose…</button>' : ''}</div>
      ${L.length > 1 ? `<div class="pitems">${L.length > 8 ? '<input class="pfind" placeholder="Search…">' : ''}${L.map((x) => `<label class="pi"><input type="checkbox" value="${esc(x.id)}"${pick[k]?.has(x.id) ? ' checked' : ''}> ${esc(x.name)} <span class="muted small">${esc(x.sub || '')}${x.size ? ' · ' + mb(x.size) : ''}</span></label>`).join('')}</div>` : ''}</div>`; }).join('');
  cnt(); }

// ---------- import ----------
let IMP = null;
async function openImport(file) { let r; try { r = await api.call('pack:pick', file ? { file } : {}); } catch (e) { toast('⚠ ' + err(e)); return; } if (!r) return; IMP = r;
  let m = $('#packModal'); if (!m) { m = document.createElement('div'); m.id = 'packModal'; m.className = 'modal'; document.body.appendChild(m); }
  const L = r.list; const keys = ORDER.filter((k) => L[k]);
  m.innerHTML = `<div class="card packimp"><h3>⬆ Import a pack</h3><div class="small muted">${esc(r.file.split(/[\\/]/).pop())} · ${mb(r.size)}${r.version ? ' · made with v' + esc(r.version) : ''}${r.created ? ' · ' + esc(r.created.slice(0, 10)) : ''}</div>
    ${keys.length ? `<div class="packcats">${keys.map((k) => `<div class="pcat open" data-cat="${k}"><div class="ph"><label><input type="checkbox" checked> ${esc(CAT?.cats?.[k] || NAMES[k])}</label><span class="small muted">${L[k].length}${L[k].some((x) => x.exists) ? ` · ${L[k].filter((x) => x.exists).length} you already have` : ''}</span></div>
      ${L[k].length > 1 || k === 'cast' ? `<div class="pitems">${L[k].map((x) => `<label class="pi"><input type="checkbox" value="${esc(x.id)}" checked> ${esc(x.name)}${x.exists ? ' <span class="pill">you have it</span>' : ''}</label>`).join('')}</div>` : ''}</div>`).join('')}</div>` : '<div class="muted">This pack is empty.</div>'}
    <div class="small" style="margin-top:8px"><b>When I already have the same name:</b> <span class="muted">(things that are exactly the same are never copied twice)</span></div>
    <div class="chips pmode"><label class="chip"><input type="radio" name="pmode" value="copy" checked> Keep both (add "(imported)")</label><label class="chip"><input type="radio" name="pmode" value="skip"> Keep mine (skip)</label><label class="chip"><input type="radio" name="pmode" value="replace"> Use the pack's (replace mine)</label></div>
    <div class="btns"><button id="pkGo" class="primary" type="button"${keys.length ? '' : ' disabled'}>⬆ Import</button><button id="pkClose" class="ghost" type="button">Close</button><span id="pkMsg" class="small"></span></div></div>`;
  m.hidden = false;
  m.onchange = (e) => { const r_ = e.target.closest('[data-cat]'); if (!r_) return; if (e.target.matches('.ph input')) $$('.pi input', r_).forEach((i) => (i.checked = e.target.checked)); };
  $('#pkClose').onclick = () => (m.hidden = true);
  $('#pkGo').onclick = async () => { const sel = {}; for (const k of keys) { const r_ = $(`#packModal [data-cat="${k}"]`); const items = $$('.pi input', r_); if (items.length) { const v = items.filter((i) => i.checked).map((i) => i.value); if (v.length) sel[k] = v; } else if ($('.ph input', r_).checked) sel[k] = 'all'; }
    if (!Object.keys(sel).length) { $('#pkMsg').textContent = 'Tick something to import.'; return; }
    const mode = $('#packModal input[name=pmode]:checked').value; $('#pkGo').disabled = true; $('#pkMsg').textContent = 'Importing…';
    try { const x = await api.call('pack:import', { file: IMP.file, sel, mode });
      $('#pkMsg').innerHTML = `✅ Added: ${esc(summary(x.done) || 'nothing new')}${Object.keys(x.same || {}).length ? `<br><span class="muted">Already had the same: ${esc(summary(x.same))}</span>` : ''}${Object.keys(x.skipped || {}).length ? `<br><span class="muted">Kept yours: ${esc(summary(x.skipped))}</span>` : ''}`;
      $('#pkClose').textContent = 'Done'; window.__packLast = x; refresh(); }
    catch (e) { $('#pkMsg').textContent = '⚠ ' + err(e); $('#pkGo').disabled = false; } }; }
function refresh() { load(); const on = $('nav [data-tab].on, [data-tab].on'); if (on && ['chars', 'bgs', 'settings'].includes(on.dataset.tab)) on.click(); }

// ---------- single export buttons on the cards + group buttons on the Characters / Backgrounds pages ----------
const SPOTS = [['#castList', '.castc', 'cast', (el) => $('b', el)?.textContent], ['#chList', '.ch', 'chars3d', (el) => $('.t', el)?.textContent], ['#bgList', '.bgc', 'backgrounds', (el) => $('.t', el)?.textContent]];
function decorate() { for (const [list, item, cat, nm] of SPOTS) for (const el of $$(`${list} ${item}[data-id]`)) { if ($('.pkx', el)) continue; const b = document.createElement('button'); b.type = 'button'; b.className = 'pkx'; b.title = 'Export only this one (.vmpack)'; b.textContent = '⬇'; b.onclick = (e) => { e.stopPropagation(); e.preventDefault(); exportOne(cat, el.dataset.id, nm(el)); }; el.appendChild(b); } }
function headers() {
  const add = (where, cats, label) => { const h = $(where); if (!h || h.querySelector('.pkgrp')) return; const s = document.createElement('span'); s.className = 'pkgrp';
    s.innerHTML = `<button type="button" class="ghost" data-pe>⬇ Export all ${esc(label)}</button><button type="button" class="ghost" data-pi>⬆ Import pack</button>`; h.appendChild(s);
    s.onclick = (e) => { if (e.target.closest('[data-pe]')) doExport(Object.fromEntries(cats.map((k) => [k, 'all'])), 'VM-' + label.replace(/\W+/g, '-')); if (e.target.closest('[data-pi]')) openImport(); }; };
  add('#tab-chars .card .btns', ['cast'], 'story characters');
  const b3 = $('#chImport')?.parentElement; if (b3 && !b3.querySelector('.pkgrp')) { const s = document.createElement('span'); s.className = 'pkgrp'; s.innerHTML = '<button type="button" class="ghost" title="Export all your 3D characters">⬇ Export all</button>'; s.onclick = () => doExport({ chars3d: 'all' }, 'VM-3D-characters'); b3.appendChild(s); }
  const bb = $('#bgImport')?.parentElement; if (bb && !bb.querySelector('.pkgrp')) { const s = document.createElement('span'); s.className = 'pkgrp'; s.innerHTML = '<button type="button" class="ghost" title="Export all backgrounds">⬇ Export all</button>'; s.onclick = () => doExport({ backgrounds: 'all' }, 'VM-backgrounds'); bb.appendChild(s); } }

function boot() { card(); headers(); decorate(); new MutationObserver(() => decorate()).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('click', (e) => { if (e.target.closest('[data-tab="settings"]')) setTimeout(load, 100); });
  // drop a .vmpack anywhere in the window → import it
  window.addEventListener('drop', (e) => { const f = [...(e.dataTransfer?.files || [])].find((x) => /\.vmpack$/i.test(x.name)); if (!f) return; e.preventDefault(); e.stopPropagation(); const p = window.api.pathOf?.(f) || f.path; if (p) openImport(p); }, true); }
window.AVPack = { exportOne, doExport, openImport, reload: load };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
