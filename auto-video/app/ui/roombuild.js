// v1.54.56 Chalk room builder (v1.54.57: moving parts, seat dots you can drag, a moving preview): pick a wall colour, drag a window / door / sofa / TV / almari … onto a chalk board,
// save it as a background. Seats (sofa, chair, bed, stool) and the door are marked by themselves — no AI.
// the drawing itself lives in remotion/engine/chalkroom.js (the video engine draws the same room); the editor bundle puts it on window.AVChalk
const CH = window.AVChalk; const { W, H, FLOOR, ITEMS, COLS, TONES, LAYER, boxOf, drawRoom, seatsOf, fromStart, liveRoom, roomStateAt, roomFromWords } = CH;

// ---- the window ----
let M = null;
function ui() {
  if (M) return M; M = document.createElement('div'); M.className = 'modal'; M.id = 'roomB'; M.style.zIndex = 70; M.hidden = true;
  M.innerHTML = `<div class="card" style="width:min(1380px,97vw);max-height:96vh;overflow:auto;padding:12px 14px">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px"><b style="font-size:17px">🧱 Chalk room builder</b><span class="small muted">click a thing to add it · drag it · drag a yellow dot to move a seat</span><span style="flex:1"></span><label class="small" title="Shows the middle strip that a 9:16 Short keeps"><input type="checkbox" id="rbShortsG"> 📱 Shorts frame</label><button id="rbPlay" title="See the fan, clock, TV, door and lights move like in the video">▶ See it move</button><button id="rbClose">✕</button></div>
    <div style="display:grid;grid-template-columns:220px 1fr;gap:12px">
      <div id="rbSide" style="display:flex;flex-direction:column;gap:6px;max-height:80vh;overflow:auto"></div>
      <div><canvas id="rbCv" width="1920" height="1080" style="width:100%;border-radius:10px;cursor:grab;background:#222;touch-action:none"></canvas>
        <div id="rbSel" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px;min-height:34px"></div>
        <div style="display:flex;gap:8px;align-items:center;margin-top:8px"><label class="small">Name <input id="rbName" style="width:220px"></label><label class="small" title="Use this room as the home of a series: the AI puts every scene at home in it, episode after episode">🏠 Home of <select id="rbSeries"><option value="">— no series —</option></select></label><input id="rbHome" class="small" placeholder="Raju ka ghar" style="width:130px" hidden><label class="small" title="Saves a second copy: the night room (or the day room). The video picks the right one for night scenes."><input type="checkbox" id="rbTwin"> + <span id="rbTwinL">night</span> copy</label><span class="small muted">In the video: the fan turns, the clock ticks, people come in through the door. Story actions: TV on / off, lights off / on, fan on / off.</span><span style="flex:1"></span><button id="rbSave" class="primary">💾 Save as background</button></div></div></div></div>`;
  document.body.appendChild(M); return M;
}
let L = null, sel = null, onSave = null, editId = null, drag = null, raf = 0, play = null;
const $r = (q) => M.querySelector(q);
const fontReady = (async () => { try { if (!document.fonts.check('40px AVKalam')) { const f = new FontFace('AVKalam', 'url(av://app/app/fonts/Kalam-Bold.ttf)'); await f.load(); document.fonts.add(f); } } catch {} })(); /* the chalk writing on boards and signs */
const OUT_OK = new Set(['plant', 'stool', 'table', 'chair']); let shortsG = false; const B0 = 656, B1 = 1264; /* v1.54.59 the part of the picture a 9:16 Short shows */
function side() {
  const chip = (attr, v, lab, on) => `<button type="button" ${attr}="${v}" style="text-align:left;padding:5px 8px;${on ? 'outline:2px solid #ffd54a' : ''}">${lab}</button>`;
  $r('#rbSide').innerHTML = `<b class="small">✨ Make it from words</b><div style="display:flex;gap:4px"><input id="rbWords" placeholder="chhota ghar, sofa, TV, mandir" style="flex:1;min-width:0" value="${(L.words || '').replace(/"/g, '&quot;')}"><button type="button" id="rbWordsGo" title="Build the room from these words">Make</button></div>
    <b class="small">Start from</b><div style="display:grid;grid-template-columns:1fr 1fr;gap:4px">${[['living', '🛋 Drawing room'], ['bedroom', '🛏 Bedroom'], ['kitchen', '🍳 Kitchen'], ['empty', '⬜ Empty'], ['street', '🏘 Street'], ['park', '🌳 Park'], ['school_ground', '🏫 School ground'], ['bazaar', '🛍 Bazaar']].map(([k, l]) => chip('data-rbstart', k, l)).join('')}</div>
    <b class="small">Wall</b><div style="display:grid;grid-template-columns:1fr 1fr;gap:4px">${Object.entries(TONES).map(([k, [l]]) => chip('data-rbtone', k, l, L.tone === k)).join('')}</div>
    ${L.out ? `<b class="small">Ground</b><div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px">${[['road', '🛣 Road'], ['grass', '🌱 Grass'], ['mud', '🟫 Mud']].map(([k, l]) => chip('data-rbground', k, l, (L.ground || 'road') === k)).join('')}</div>`
      : `<b class="small">Floor</b><div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px">${[['lines', 'Lines'], ['tiles', 'Tiles'], ['none', 'Plain']].map(([k, l]) => chip('data-rbfloor', k, l, (L.floor || 'lines') === k)).join('')}</div>`}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px">${chip('data-rbnight', '0', '☀️ Day', !L.night)}${chip('data-rbnight', '1', '🌙 Night', L.night)}</div>
    <b class="small">Add</b>${Object.entries(ITEMS).filter(([k, D]) => (L.out ? D.out || OUT_OK.has(k) : !D.out)).map(([k, D]) => chip('data-rbadd', k, D.label)).join('')}
    <b class="small" style="margin-top:6px">📱 Shorts (9:16)</b><button type="button" id="rbFit" title="Puts the main things inside the middle strip that a 9:16 Short shows">Fit for Shorts</button>`;
}
function selBar() {
  const it = (L.items || []).find((x) => x.id === sel); const D = it && ITEMS[it.k];
  const extra = !it ? '' : it.k === 'tv' ? `<label class="small"><input type="checkbox" data-rbtog="on" ${it.on ? 'checked' : ''}> starts ON</label><select data-rbop="ch">${[['', 'channel: changes'], ['cricket', '🏏 cricket'], ['news', '📰 news'], ['cartoon', '🎈 cartoon'], ['serial', '💞 serial']].map(([v, l]) => `<option value="${v}"${(it.ch || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`
    : it.k === 'fan' ? `<label class="small"><input type="checkbox" data-rbtog="off" ${it.on === false ? 'checked' : ''}> starts OFF</label>`
    : ['shop', 'school'].includes(it.k) ? `<label class="small">board <input data-rblabel value="${String(it.label || '').replace(/"/g, '&quot;')}" placeholder="${it.k === 'shop' ? 'KIRANA STORE' : 'SCHOOL'}" maxlength="16" style="width:150px"></label>`
    : D.seats && it.sd && it.sd.some((v) => v) ? '<button data-rbop="seatreset">↺ Seats back</button>' : '';
  $r('#rbSel').innerHTML = !it ? '<span class="small muted">Click a thing in the picture to change it. Drag to move it.</span>' : `<b>${D.label}</b>
    <button data-rbop="flip">↔ Turn</button>${D.noScale ? '' : '<button data-rbop="smaller">➖ Smaller</button><button data-rbop="bigger">➕ Bigger</button>'}
    <select data-rbop="color">${['', ...Object.keys(COLS), ...(it.k === 'window' ? ['none'] : [])].map((c) => `<option value="${c}"${(it.c || '') === c ? ' selected' : ''}>${c ? (c === 'none' ? 'no curtains' : c) : 'colour: normal'}</option>`).join('')}</select>
    ${extra}<button data-rbop="copy">📋 Copy</button><button data-rbop="front">⬆ In front</button><button data-rbop="del" style="color:#ff8080">🗑 Remove</button>`;
}
// v1.54.59 put the main things in the middle strip that a 9:16 Short shows (the rest stays on the sides of the wide video)
const PRIO = ['sofa', 'bed', 'bench', 'chair', 'stool', 'tv', 'table', 'stall', 'kitchen', 'shop', 'almari', 'fridge', 'shelf', 'house', 'school', 'tree', 'car', 'lamp', 'plant', 'pole', 'bush', 'wall'];
function fitShorts() { const bw = B1 - B0, mid = W / 2; const wOf = (it) => ITEMS[it.k].w * (ITEMS[it.k].noScale ? 1 : it.s || 1);
  const fl = L.items.filter((it) => ['floor', 'back'].includes(ITEMS[it.k].at) && it.k !== 'door').sort((a, b) => (PRIO.indexOf(a.k) + 99) % 99 - (PRIO.indexOf(b.k) + 99) % 99 || 0);
  const main = fl[0]; if (main) { if (!ITEMS[main.k].noScale) main.s = Math.max(0.6, Math.min(main.s || 1, (bw * 0.78) / ITEMS[main.k].w)); main.x = mid; }
  const used = main ? [[mid - wOf(main) / 2, mid + wOf(main) / 2, ITEMS[main.k].at]] : [];
  for (const it of fl.slice(1)) { const w = wOf(it), at = ITEMS[it.k].at; let x = it.x; const inBand = x + w / 2 > B0 && x - w / 2 < B1; const hit = used.some(([a, b, u]) => u === at && x + w / 2 > a && x - w / 2 < b);
    if (inBand && hit) { x = x < mid ? B0 - w / 2 + Math.min(60, w * 0.3) : B1 + w / 2 - Math.min(60, w * 0.3); } it.x = Math.round(Math.max(w / 2 + 10, Math.min(W - w / 2 - 10, x))); used.push([it.x - w / 2, it.x + w / 2, at]); }
  for (const it of L.items) { const D = ITEMS[it.k]; if (it.k === 'door') it.x = B0 + 20; else if (it.k === 'window') { it.x = mid; it.s = Math.min(it.s || 1, (bw * 0.7) / D.w); } else if (D.at === 'ceil') it.x = mid; else if (D.at === 'wall' && it.x > B0 - 60 && it.x < B1 + 60) it.x = it.x < mid ? B0 + D.w / 2 + 10 : B1 - D.w / 2 - 10; }
  L.shorts = true; }
// every seat dot with the thing it belongs to (so it can be dragged)
const dots = () => { const out = []; for (const it of L.items || []) { const D = ITEMS[it.k]; if (!D?.seats) continue; D.seats(it).forEach((s, i) => out.push({ it, i, s })); } return out; };
function paint() { stopPlay(); cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const c = $r('#rbCv'); drawRoom(L, c); const g = c.getContext('2d'); const it = L.items.find((x) => x.id === sel); if (it) { const [x0, y0, x1, y1] = boxOf(it); g.save(); g.setLineDash([14, 10]); g.strokeStyle = '#ffd54a'; g.lineWidth = 4; g.strokeRect(x0 - 8, y0 - 8, x1 - x0 + 16, y1 - y0 + 16); g.restore(); }
  if (shortsG) { g.save(); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, 0, B0, H); g.fillRect(B1, 0, W - B1, H); g.setLineDash([18, 12]); g.strokeStyle = '#7fd4ff'; g.lineWidth = 4; g.strokeRect(B0, 2, B1 - B0, H - 4); g.font = 'bold 30px sans-serif'; g.fillStyle = '#7fd4ff'; g.fillText('📱 9:16 Short', B0 + 14, 40); g.restore(); }
  /* seat markers (not saved in the picture) */ g.save(); for (const { s } of dots()) { const x = s.x * W; g.fillStyle = s.type === 'door' ? 'rgba(120,200,255,.9)' : 'rgba(255,213,74,.95)'; g.beginPath(); g.arc(x, FLOOR + 22, 13, 0, Math.PI * 2); g.fill(); g.font = 'bold 26px sans-serif'; g.fillText(s.type === 'door' ? '🚪' : s.type === 'bed' ? '🛏' : s.face > 0 ? '→' : s.face < 0 ? '←' : '•', x + 16, FLOOR + 32); } g.restore(); }); }
// ▶ a few seconds of the room as it moves in the video: fan, clock, TV on, the door opens, lights off and on
function stopPlay() { if (play) { cancelAnimationFrame(play.raf); play = null; const b = $r('#rbPlay'); if (b) b.textContent = '▶ See it move'; } }
function startPlay() { stopPlay(); const base = drawRoom(L, Object.assign(document.createElement('canvas'), { width: 1280, height: 720 }), { base: true }); const R = liveRoom(L, base, 1280, 720); const doors = R.doorIds; const t0 = performance.now(); const c = $r('#rbCv'); const g = c.getContext('2d'); $r('#rbPlay').textContent = '■ Stop';
  const tvOn = (L.items || []).some((it) => it.k === 'tv' && it.on); const sw = { S: { tv: tvOn ? [] : [[1.2, 1]], lights: L.night ? [[5, 0], [7, 1]] : [], fan: [] }, init: { tv: tvOn ? 1 : 0, lights: 1, fan: (L.items || []).some((it) => it.k === 'fan' && it.on !== false) ? 1 : 0 } };
  const step = () => { const t = (performance.now() - t0) / 1000; if (t > 9) { stopPlay(); paint(); return; } const st = roomStateAt(L, sw, t, 0); const dk = Math.sin(Math.max(0, Math.min(1, (t - 2.5) / 2.5)) * Math.PI); st.doors = Object.fromEntries(doors.map((id) => [id, dk])); R.update(st); g.drawImage(R.canvas, 0, 0, W, H); play.raf = requestAnimationFrame(step); };
  play = { raf: requestAnimationFrame(step) }; }
const toW = (e) => { const r = $r('#rbCv').getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
// put a new thing where it covers the least of what is already there (rugs only look at rugs)
const freeSpot = (it) => CH.freeSpot(L, it);
function hit(x, y) { const its = [...L.items].map((it, i) => [it, i]).sort((p, q) => LAYER[ITEMS[q[0].k].at] - LAYER[ITEMS[p[0].k].at] || q[1] - p[1]); for (const [it] of its) { const [x0, y0, x1, y1] = boxOf(it); if (x >= x0 - 10 && x <= x1 + 10 && y >= y0 - 10 && y <= y1 + 10) return it; } return null; }
function bind() {
  M.onclick = (e) => { const t = e.target;
    if (t.closest('#rbClose')) { stopPlay(); M.hidden = true; return; }
    if (t.closest('#rbPlay')) { if (play) { stopPlay(); paint(); } else startPlay(); return; }
    const st = t.closest('[data-rbstart]'); if (st) { if (L.items.length && !confirm('Start again from this room? Things you placed will go.')) return; L = fromStart(st.dataset.rbstart); sel = null; side(); selBar(); paint(); return; }
    const tn = t.closest('[data-rbtone]'); if (tn) { L.tone = tn.dataset.rbtone; side(); paint(); return; }
    const fl = t.closest('[data-rbfloor]'); if (fl) { L.floor = fl.dataset.rbfloor; side(); paint(); return; }
    const nt = t.closest('[data-rbnight]'); if (nt) { L.night = nt.dataset.rbnight === '1'; side(); paint(); twinLabel(); return; }
    const gd = t.closest('[data-rbground]'); if (gd) { L.ground = gd.dataset.rbground; side(); paint(); return; }
    if (t.id === 'rbFit') { fitShorts(); $r('#rbShortsG').checked = shortsG = true; selBar(); paint(); return; }
    if (t.id === 'rbShortsG') { shortsG = t.checked; paint(); return; }
    if (t.id === 'rbWordsGo') { const w = ($r('#rbWords').value || '').trim(); if (!w) return; if (L.items.length && !confirm('Make a new room from these words? Things you placed will go.')) return; const seed = L.seed; L = roomFromWords(w); if (!/night|raat/i.test(w)) L.night = false; sel = null; side(); selBar(); paint(); twinLabel(); if (!$r('#rbName').value) $r('#rbName').value = w.slice(0, 40); return; }
    const ad = t.closest('[data-rbadd]'); if (ad) { const k = ad.dataset.rbadd, D = ITEMS[k]; const it = { id: `${k}${Date.now() % 1e7}`, k, x: W / 2, y: D.y ?? 200, s: 1, face: 1 }; freeSpot(it); L.items.push(it); sel = it.id; selBar(); paint(); return; }
    const op = t.closest('[data-rbop]'); if (op && op.tagName !== 'SELECT') { const i = L.items.findIndex((x) => x.id === sel); if (i < 0) return; const it = L.items[i]; const o = op.dataset.rbop;
      if (o === 'flip') it.face = -(it.face || 1); else if (o === 'smaller') it.s = Math.max(0.6, +(((it.s || 1) - 0.1).toFixed(2))); else if (o === 'bigger') it.s = Math.min(1.6, +(((it.s || 1) + 0.1).toFixed(2)));
      else if (o === 'seatreset') delete it.sd;
      else if (o === 'copy') { const c = { ...it, id: `${it.k}${Date.now() % 1e7}`, x: Math.min(W - 60, it.x + 160) }; L.items.push(c); sel = c.id; } else if (o === 'front') { L.items.splice(i, 1); L.items.push(it); } else if (o === 'del') { L.items.splice(i, 1); sel = null; }
      selBar(); paint(); return; }
    if (t.closest('#rbSave')) save(); };
  M.oninput = (e) => { const lb = e.target.closest('[data-rblabel]'); if (!lb) return; const it = L.items.find((x) => x.id === sel); if (!it) return; it.label = lb.value.toUpperCase().slice(0, 16); paint(); };
  M.onchange = (e) => { const it = L.items.find((x) => x.id === sel); if (!it) return; const tg = e.target.closest('[data-rbtog]'); if (tg) { if (tg.dataset.rbtog === 'on') { if (tg.checked) it.on = true; else delete it.on; } else { if (tg.checked) it.on = false; else delete it.on; } paint(); return; }
    const op = e.target.closest('select[data-rbop]'); if (!op) return; const key = op.dataset.rbop === 'ch' ? 'ch' : 'c'; if (op.value) it[key] = op.value; else delete it[key]; paint(); };
  const c = $r('#rbCv');
  c.onpointerdown = (e) => { stopPlay(); const [x, y] = toW(e);
    if (Math.abs(y - (FLOOR + 22)) < 30) { const d = dots().filter((q) => q.s.type !== 'door').map((q) => ({ ...q, dx: Math.abs(q.s.x * W - x) })).sort((p, q) => p.dx - q.dx)[0]; if (d && d.dx < 26) { sel = d.it.id; selBar(); drag = { seat: d, x0: x, v0: (d.it.sd || [])[d.i] || 0 }; c.setPointerCapture(e.pointerId); c.style.cursor = 'ew-resize'; paint(); return; } }
    const it = hit(x, y); sel = it ? it.id : null; selBar(); paint(); if (it) { drag = { it, dx: x - it.x, dy: y - (it.y ?? 0) }; c.setPointerCapture(e.pointerId); c.style.cursor = 'grabbing'; } };
  c.onpointermove = (e) => { if (!drag) return; const [x, y] = toW(e);
    if (drag.seat) { const { it, i } = drag.seat; it.sd = [...(it.sd || [])]; while (it.sd.length <= i) it.sd.push(0); it.sd[i] = Math.round(Math.max(-220, Math.min(220, drag.v0 + x - drag.x0))); paint(); return; }
    const D = ITEMS[drag.it.k]; const s = D.noScale ? 1 : drag.it.s || 1; drag.it.x = Math.round(Math.min(W - 20, Math.max(20, x - drag.dx))); if (D.at === 'wall') drag.it.y = Math.round(Math.min(FLOOR - D.h * s - 10, Math.max(10, y - drag.dy))); paint(); };
  c.onpointerup = () => { if (drag?.seat) selBar(); drag = null; c.style.cursor = 'grab'; };
  window.addEventListener('keydown', (e) => { if (M.hidden || !sel || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '')) return; if (e.key === 'Delete' || e.key === 'Backspace') { L.items = L.items.filter((x) => x.id !== sel); sel = null; selBar(); paint(); e.preventDefault(); } });
}
async function save() {
  await fontReady; stopPlay(); const name = ($r('#rbName').value || '').trim() || 'My chalk room'; const mk = () => Object.assign(document.createElement('canvas'), { width: W, height: H });
  const full = drawRoom(L, mk()); /* a clean picture: no selection box, no seat dots */ const base = drawRoom(L, mk(), { base: true }); /* the still parts: the video draws the fan, clock, TV, door and lamp light on top */
  const btn = $r('#rbSave'); btn.disabled = true; btn.textContent = 'Saving…';
  const series = $r('#rbSeries').value || null, home = series ? ($r('#rbHome').value || '').trim() || $r('#rbSeries').selectedOptions[0]?.dataset.home || '' : null;
  try { let b = await window.api.call('bg:saveDrawn', { id: editId, name, data: full.toDataURL('image/jpeg', 0.9), base: base.toDataURL('image/jpeg', 0.9), night: !!L.night, seats: seatsOf(L), builder: { v: 2, ...L }, series, home });
    if ($r('#rbTwin').checked) { btn.textContent = L.night ? 'Saving the day copy…' : 'Saving the night copy…'; const tw = await saveTwin(b, L); if (tw) b = { ...b, twin: tw.id }; }
    else if (b.twin) await saveTwin(b, L, true); /* keep its day / night copy the same room */
    M.hidden = true; onSave && (await onSave(b)); }
  catch (e) { alert('Could not save: ' + (e.message || e)); } finally { btn.disabled = false; btn.textContent = '💾 Save as background'; }
}
// v1.54.58 the same room at the other time of day (night ↔ day), linked both ways; the video uses the right one for night scenes
async function saveTwin(b, L0, onlyIfThere = false) { await fontReady; const L2 = JSON.parse(JSON.stringify(L0)); L2.night = !L0.night; const mk = () => Object.assign(document.createElement('canvas'), { width: W, height: H });
  let twinId = b.twin; if (twinId) { const all = (await window.api.call('bg:list')).list; if (!all.some((x) => x.id === twinId)) twinId = null; } if (onlyIfThere && !twinId) return null;
  const nm = String(b.name || 'Room').replace(/\s*\((night|day)\)$/i, '') + (L2.night ? ' (night)' : ' (day)');
  const t = await window.api.call('bg:saveDrawn', { id: twinId, name: nm, data: drawRoom(L2, mk()).toDataURL('image/jpeg', 0.9), base: drawRoom(L2, mk(), { base: true }).toDataURL('image/jpeg', 0.9), night: L2.night, seats: seatsOf(L2), builder: { v: 2, ...L2 }, series: b.series ?? null, home: b.home ?? null, twin: b.id });
  await window.api.call('bg:update', { id: b.id, patch: { twin: t.id } }); return t; }
export async function makeTwin(b) { if (!b?.builder) return null; return saveTwin(b, b.builder); }
// rooms the story asked for in words ("room: chhota ghar, sofa, TV") are saved without a picture: draw and save them now
export async function fillPending(list = []) { await fontReady; const out = []; const mk = () => Object.assign(document.createElement('canvas'), { width: W, height: H });
  for (const b of list) { if (!b?.pending || !b.builder) continue; try { const L2 = b.builder; out.push(await window.api.call('bg:saveDrawn', { id: b.id, name: b.name, data: drawRoom(L2, mk()).toDataURL('image/jpeg', 0.9), base: drawRoom(L2, mk(), { base: true }).toDataURL('image/jpeg', 0.9), night: !!L2.night, seats: b.seats || seatsOf(L2), builder: L2 })); } catch (e) { console.warn('room picture', e.message); } }
  return out; }
function twinLabel() { const l = M && $r('#rbTwinL'); if (l) l.textContent = L.night ? 'day' : 'night'; }
// open({ edit: background with .builder (optional), onSave(b) })
export function openRoomBuilder(o = {}) {
  ui(); if (!M._bound) { bind(); M._bound = true; }
  editId = o.edit?.builder ? o.edit.id : null; L = editId ? JSON.parse(JSON.stringify(o.edit.builder)) : fromStart(o.start || 'living'); delete L.v; L.items ||= []; sel = null; onSave = o.onSave || null;
  $r('#rbName').value = editId ? o.edit.name || '' : o.name || ''; $r('#rbSave').textContent = '💾 Save as background'; M.hidden = false; side(); selBar(); paint(); twinLabel(); fontReady.then(() => paint());
  if (o.words) { L = roomFromWords(o.words); side(); paint(); twinLabel(); }
  $r('#rbTwin').checked = !!o.edit?.twin; const ss = $r('#rbSeries'), hm = $r('#rbHome'); hm.value = o.edit?.home || ''; hm.hidden = true;
  window.api.call('series:list').then((list) => { ss.innerHTML = '<option value="">— no series —</option>' + (list || []).map((x) => `<option value="${x.id}" data-home="${String(x.title).replace(/"/g, '&quot;')} ka ghar">${String(x.title).replace(/</g, '&lt;')}</option>`).join(''); ss.value = o.edit?.series || o.series || ''; hm.hidden = !ss.value; if (ss.value && !hm.value) hm.value = ss.selectedOptions[0]?.dataset.home || ''; }).catch(() => {});
  ss.onchange = () => { hm.hidden = !ss.value; if (ss.value && !hm.value) hm.value = ss.selectedOptions[0]?.dataset.home || ''; if (ss.value) $r('#rbTwin').checked = true; };
}
window.AVRoomBuilder = { open: openRoomBuilder, drawRoom, seatsOf, ITEMS, makeTwin, fillPending };
