// v1.47 Moves library on the Characters page: import a character zip (model + 200+ animations + vehicles), see every move
// grouped, ▶ try it on the selected 3D character, choose that character's walk style / talking hands, or switch moves off.
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const clean = (e) => String(e?.message || e).replace(/^Error invoking remote method[^:]*: (Error: )?/, '');
const M = { packs: [], pack: null, g: null, q: '', playing: null, char: null };
const GORDER = ['Basics', 'Talk & feelings', 'Daily life', 'Fight', 'Weapons', 'Vehicles', 'Sports', 'Fitness', 'Swim & climb', 'Other'];

// ---------- import ----------
const ov = document.createElement('div'); ov.className = 'modal'; ov.id = 'mvBusy'; ov.hidden = true;
ov.innerHTML = '<div class="card"><h3 id="mvBusyT">Importing…</h3><div class="mvbar"><i id="mvBar"></i></div><div id="mvBusyL" class="small muted">…</div><div class="btns" id="mvBusyB" hidden><button class="primary" id="mvBusyOk" type="button">OK</button></div></div>';
document.body.appendChild(ov);
$('#mvBusyOk', ov).onclick = () => { ov.hidden = true; };
async function importZip(file) {
  let job = null;
  try { job = await api.call('moves:openZip', file ? { file } : {}); if (!job) return;
    ov.hidden = false; $('#mvBusyB').hidden = true; $('#mvBusyT').textContent = 'Importing ' + job.name; $('#mvBar').style.width = '3%';
    const out = await window.AVPreview.convertPack(job, (m) => { $('#mvBusyL').textContent = m; const k = /Moves (\d+) \/ (\d+)/.exec(m); $('#mvBar').style.width = (k ? 20 + (70 * k[1]) / k[2] : /Vehicles/.test(m) ? 92 : /light/.test(m) ? 15 : 6) + '%'; });
    $('#mvBusyL').textContent = 'Saving…'; const r = await api.call('moves:saveZip', { ...job, ...out });
    $('#mvBar').style.width = '100%'; $('#mvBusyT').textContent = '✓ ' + job.name + ' imported';
    $('#mvBusyL').innerHTML = `The character is in <b>3D characters</b> (light file, no waiting). <b>${r.moves} moves</b> are now in the Moves library for <b>every</b> 3D character${r.props ? ` · ${r.props} vehicles / props` : ''}.<br>Use them in the editor: 🤸 Poses → 🎬 Moves.`;
    $('#mvBusyB').hidden = false; await loadPacks(); await window.AVReloadChars?.(r.char.id); }
  catch (e) { ov.hidden = false; $('#mvBusyT').textContent = '✗ Import failed'; $('#mvBusyL').textContent = clean(e); $('#mvBusyB').hidden = false; if (job) api.call('moves:cancelZip', { tmp: job.tmp }).catch(() => {}); }
}
const imp = $('#chImport'); if (imp) { const b = document.createElement('button'); b.type = 'button'; b.className = 'primary'; b.id = 'mvImport'; b.textContent = '📦 Import zip (with moves)'; b.title = 'A character zip with animations (Ara 3D Gen / Mixamo FBX): the character + all its moves + vehicles'; b.onclick = () => importZip(); imp.after(b); }
const tab = $('#tab-chars'); if (tab) tab.addEventListener('drop', (e) => { const f = [...(e.dataTransfer?.files || [])].map((x) => api.pathOf(x)).find((p) => /\.zip$/i.test(p || '')); if (f) { e.preventDefault(); importZip(f); } });

// ---------- library panel ----------
const box = document.createElement('div'); box.className = 'card mvlib'; box.id = 'mvLib';
const panel = $('#chPanel'); if (panel) panel.appendChild(box);
async function loadPacks() { try { M.packs = await api.call('moves:list'); } catch { M.packs = []; } if (!M.packs.some((p) => p.pack === M.pack)) M.pack = M.packs[0]?.pack || null; draw(); }
const is3D = (c) => c && (c.styles || []).some((s) => ['toon', 'anime', 'realistic'].includes(s));
function draw() { const c = M.char; const P = M.packs.find((p) => p.pack === M.pack);
  if (!M.packs.length) { box.innerHTML = `<b>🎬 Moves library</b><div class="small muted">No moves yet. Press <b>📦 Import zip (with moves)</b> above and pick a character zip that has animations (for example from Ara 3D Gen: 261 moves — walk styles, talk, handshake, fight, vehicles, sports…). The moves then work for <b>all</b> your 3D characters.</div>`; return; }
  const cfg = c?.mv || null; const own = cfg?.own; const walks = []; for (const p of M.packs) for (const x of p.clips) if (x.loop && /walk/i.test(x.name) && !/backward|strafe|pistol|rifle|carry|head-load|crouch/i.test(x.name)) walks.push([p.pack + '/' + x.id, x.name + (M.packs.length > 1 ? ' · ' + p.name : '')]);
  const wcur = cfg?.pack && cfg.walk ? cfg.pack + '/' + cfg.walk : '';
  const groups = {}; for (const x of P?.clips || []) { if (M.q && !x.name.toLowerCase().includes(M.q)) continue; (groups[x.g || 'Other'] ||= []).push(x); }
  const gs = GORDER.filter((g) => groups[g]); if (!gs.includes(M.g)) M.g = gs[0] || null;
  box.innerHTML = `<div class="qhead"><div><b>🎬 Moves library</b> <span class="small muted">${M.packs.reduce((n, p) => n + p.clips.length, 0)} moves · for every 3D character</span></div>
      <div class="btns">${M.packs.length > 1 ? `<select id="mvPack">${M.packs.map((p) => `<option value="${esc(p.pack)}"${p.pack === M.pack ? ' selected' : ''}>${esc(p.name)} (${p.clips.length})</option>`).join('')}</select>` : ''}<button type="button" class="ghost" id="mvDelPack" title="Delete this moves pack">🗑</button></div></div>
    ${c ? `<div class="mvcfg">${is3D(c) ? `<b>${esc(c.name)}</b>
      <label class="check"><input type="checkbox" id="mvOn"${cfg?.off ? '' : ' checked'}> Can use library moves</label>
      <label>Walk style<select id="mvWalk"${cfg?.off ? ' disabled' : ''}><option value="">Normal (built-in)</option>${walks.map(([v, l]) => `<option value="${esc(v)}"${v === wcur ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      <label class="check"><input type="checkbox" id="mvTalk"${cfg?.talk && !cfg?.off ? ' checked' : ''}${cfg?.off ? ' disabled' : ''}> Moves hands while talking (“Talk with gestures”)</label>${own ? '<span class="small muted">own moves: idle / walk / run come with this character</span>' : ''}` : `<span class="small muted">${esc(c.name)} is not a 3D character.</span>`}</div>` : ''}
    <div class="row"><input id="mvQ" placeholder="Search moves (handshake, punch, car…)" value="${esc(M.q)}"><button type="button" class="ghost" id="mvStop"${M.playing ? '' : ' hidden'}>■ Stop</button></div>
    <div class="chips mvgs">${gs.map((g) => `<span class="chip${g === M.g ? ' on' : ''}" data-mvg="${esc(g)}">${esc(g)} <small>${groups[g].length}</small></span>`).join('')}</div>
    <div class="mvlist">${(groups[M.g] || []).map((x) => `<button type="button" class="mvb${M.playing === M.pack + '/' + x.id ? ' on' : ''}" data-mv="${esc(M.pack + '/' + x.id)}" title="${esc(x.name)} · ${x.dur}s${x.loop ? ' · loops' : ''}${x.prop ? ' · with ' + x.prop.replace(/_/g, ' ') : ''}">▶ ${esc(x.name)}${x.prop ? ' 🚗' : ''}</button>`).join('') || '<span class="small muted">No match.</span>'}</div>
    <div class="small muted">▶ plays it on the character above. In the editor: 🤸 Poses → <b>🎬 Moves</b> — drag onto a person's row. <b>Handshake</b>, punches, kicks and shots: pick the other person (“With”) and both act together.</div>`;
}
box.addEventListener('click', async (e) => { const g = e.target.closest('[data-mvg]'); if (g) { M.g = g.dataset.mvg; draw(); return; }
  const b = e.target.closest('[data-mv]'); if (b) { if (!M.char || !is3D(M.char)) { alert('Pick a 3D character in the list first.'); return; } M.playing = b.dataset.mv; draw(); const ok = await window.AVPreview.play(M.playing); if (!ok) { M.playing = null; draw(); $('#chInfo').textContent = 'This move could not be played on this character.'; } return; }
  if (e.target.id === 'mvStop') { M.playing = null; await window.AVPreview.play(null); draw(); }
  if (e.target.id === 'mvDelPack') { const P = M.packs.find((p) => p.pack === M.pack); if (P && confirm(`Delete the moves pack "${P.name}" (${P.clips.length} moves)? Videos that use these moves will show the normal pose instead. The character itself stays.`)) { await api.call('moves:deletePack', P.pack); await loadPacks(); window.AVReloadChars?.(); } } });
box.addEventListener('input', (e) => { if (e.target.id === 'mvQ') { M.q = e.target.value.trim().toLowerCase(); clearTimeout(M.t); M.t = setTimeout(() => { draw(); const q = $('#mvQ'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }, 200); } });
box.addEventListener('change', async (e) => { const c = M.char; const id = e.target.id; if (id === 'mvPack') { M.pack = e.target.value; draw(); return; } if (!c) return;
  const cur = { ...(c.mv || {}) }; let cfg = cur;
  if (id === 'mvOn') cfg = { ...cur, off: !e.target.checked };
  if (id === 'mvWalk') { const v = e.target.value; if (!v) { cfg = { ...cur }; if (!cur.own) { delete cfg.pack; delete cfg.walk; } else cfg.walk = 'walk'; } else { const i = v.indexOf('/'); cfg = { ...cur, pack: v.slice(0, i), walk: v.slice(i + 1) }; } }
  if (id === 'mvTalk') { cfg = { ...cur, talk: e.target.checked }; if (e.target.checked && !cfg.pack) cfg.pack = M.pack; }
  if (!cfg.pack && !cfg.off && !cfg.talk) cfg = null; await api.call('moves:setChar', { id: c.id, cfg: cfg || null });
  M.playing = null; await window.AVReloadChars?.(c.id); });
window.addEventListener('av:charpick', (e) => { M.char = e.detail; M.playing = null; draw(); });
window.AVMoves = { importZip, reload: loadPacks, list: () => M.packs };
loadPacks();
