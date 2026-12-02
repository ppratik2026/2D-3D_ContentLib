// VM Cartoon Studio — Animation Studio shell around the timeline editor:
// 7 steps on top, an icon rail + library on the left, a floating menu on a person in the preview.
const X = () => window.__EDX;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const msg = (s) => { const m = $('#edMsg'); if (m) m.textContent = s; };

const STEPS = [
  ['chars', 'Characters'], ['bgs', 'Scene & background'], ['objects', 'Objects'], ['acting', 'Acting'],
  ['voice', 'Dialogue & voice'], ['text', 'Text, sound & effects'], ['make', 'Make the video']];
const RAIL = [
  ['chars', '🧑', 'Characters'], ['bgs', '🏞', 'Background'], ['objects', '🪑', 'Objects'], ['acting', '🤸', 'Poses'],
  ['voice', '💬', 'Dialogue'], ['camera', '🎥', 'Camera'], ['text', '🔤', 'Text'], ['audio', '🔊', 'Sound'],
  ['fx', '✨', 'Effects'], ['ready', '📐', 'Ready-made'], ['make', '⬇', 'Export']];
const STEP_OF = { chars: 0, bgs: 1, objects: 2, acting: 3, voice: 4, camera: 3, text: 5, audio: 5, fx: 5, ready: 1, make: 6 };
const S = { cat: 'chars', step: 0, filter: 'all', q: '', open: true };
try { const v = localStorage.getItem('vm.edView'); if (v) S.view = v; } catch {}

const initials = (n) => String(n || '?').replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?';
function colorOf(id) { const x = X(); const ch = x.ED.tl.story.characters; const k = ch.filter((c) => !c.hidden && c.id !== 'narrator').findIndex((c) => c.id === id); return x.PCOL[(k < 0 ? 0 : k) % x.PCOL.length]; }
const thumbOf = (id) => { const E = X().ED; const ch = E.tl.story.characters.find((c) => c.id === id); const p = (E.people || []).find((q) => q.id === id || (ch && (q.id === ch.castId || q.id === ch.id))); if (p?.thumb) return p.thumb; if (!ch || (E._th ||= {})[id] === '') return ''; if (E._th[id]) return E._th[id]; try { E._th[id] = window.AVDesigner?.thumb(ch) || ''; } catch { E._th[id] = ''; } return E._th[id]; };
const avatar = (id, name) => { const t = thumbOf(id); return `<span class="pav" style="--pc:${colorOf(id)}">${t ? `<img src="${esc(t)}" alt="">` : esc(initials(name))}</span>`; };

function drawSteps() {
  $('#edSteps').innerHTML = STEPS.map(([k, l], i) => `<button class="edstep${i === S.step ? ' on' : ''}${i < S.step ? ' done' : ''}" data-step="${i}" title="Step ${i + 1}: ${l}"><i>${i < S.step ? '✓' : i + 1}</i><span>${l}</span></button>`).join('');
  $('#edRail').innerHTML = RAIL.map(([k, ic, l]) => `<button data-cat="${k}" class="${S.cat === k && S.open ? 'on' : ''}" title="${l}"><span>${ic}</span>${l}</button>`).join('');
  $('#edNext').textContent = S.step < STEPS.length - 1 ? `Next: ${STEPS[S.step + 1][1]} →` : '⬇ Export video';
}
function openCat(cat, { step = true } = {}) { S.cat = cat; S.open = true; if (step) S.step = STEP_OF[cat] ?? S.step; $('.edgrid').classList.remove('libclosed'); drawSteps(); lib(); }

// ---------- the library on the left ----------
function lib() {
  const x = X(); if (!x?.ED) return; const E = x.ED; const sc = x.sceneAt(E.t); const box = $('#edLib'); let h = '';
  const head = (t, sub) => `<h3>${t}</h3><div class="lsub">${sub}</div>`;
  if (S.cat === 'chars') {
    const inScene = x.visChars(sc); const others = E.tl.story.characters.filter((c) => !c.hidden && c.id !== 'narrator' && !inScene.includes(c.id));
    const lib_ = (E.people || []).filter((p) => !E.tl.story.characters.some((c) => c.castId === p.id || c.id === p.id));
    const F = S.filter === 'all' ? (x.is3D() ? '3d' : '2d') : S.filter; const fl = lib_.filter((p) => (F === 'all' || (F === '3d' ? p.id.startsWith('model:') || p.k3 : !p.id.startsWith('model:') && !p.k3)) && (!S.q || p.name.toLowerCase().includes(S.q)));
    h = head('🧑 Characters', `Scene ${sc.index + 1}: click a person for everything they can do (or click them in the preview).`)
      + `<div class="pgrid">${inScene.map((id) => `<div class="pcard${E.palChar === id ? ' on' : ''}" data-person="${esc(id)}">${avatar(id, x.chName(id))}<b>${esc(x.chName(id))}</b><span class="small">in this scene</span></div>`).join('') || '<div class="small muted">Nobody in this scene yet.</div>'}</div>`
      + (others.length ? `<div class="lsub" style="margin-top:10px">Also in this story (not in scene ${sc.index + 1}):</div><div class="pgrid">${others.map((c) => `<div class="pcard" data-addstory="${esc(c.castId || c.id)}" title="add to this scene">${avatar(c.id, c.name)}<b>${esc(c.name)}</b><span class="small">➕ add to scene</span></div>`).join('')}</div>` : '')
      + `<div class="lsub" style="margin-top:12px"><b>➕ Add from your character library</b></div><input class="lsearch" id="libQ" placeholder="🔍 Search characters" value="${esc(S.q)}">
      <div class="fchips">${[['2d', '🎨 2D characters'], ['3d', '🧊 3D models']].map(([k, l]) => `<span data-filter="${k}" class="${F === k ? 'on' : ''}">${l}</span>`).join('')}</div>
      <div class="pgrid">${fl.slice(0, 60).map((p) => `<div class="pcard" data-addlib="${esc(p.id)}" title="add ${esc(p.name)} to scene ${sc.index + 1}">${avatar(p.id, p.name)}<b>${esc(p.name)}</b><span class="small">${esc(p.sub || '')}</span></div>`).join('') || '<div class="small muted">No more characters. Make new ones in <b>Characters</b> (left menu of the app).</div>'}</div>
      ${x.is3D() ? '<button class="bigbtn" data-act="char3d" style="margin-top:8px"><span>🧊</span><div><b>Build a 3D character</b><small>body, colours, height — live 3D preview</small></div></button>' : ''}<button class="bigbtn" data-act="charai" style="margin-top:8px"><span>🪄</span><div><b>Make a new character with AI</b><small>describe them — free painter, no key needed</small></div></button>
      <div class="small muted">Also: app menu → <b>Characters</b> → Designer or a PNG cut-out puppet.</div>`;
  } else if (S.cat === 'bgs') {
    const L = (E.backgrounds || []).filter((b) => !S.q || `${b.id} ${b.tag || ''}`.toLowerCase().includes(S.q));
    h = head('🏞 Scene & background', `Click a picture to use it for scene ${sc.index + 1}. The scene settings (zoom, background life, colour, transition) are on the right.`)
      + `<input class="lsearch" id="libQ" placeholder="🔍 Search backgrounds" value="${esc(S.q)}"><div class="bgrid">${L.slice(0, 120).map((b) => `<div class="bgc${sc.background === b.id ? ' on' : ''}" data-bg="${esc(b.id)}" title="${esc(b.id)}">${b.url ? `<img loading="lazy" src="${esc(b.url)}" alt="">` : ''}<div>${esc(String(b.id).replace(/[_-]+/g, ' '))}</div></div>`).join('') || '<div class="small muted">No backgrounds found.</div>'}</div>`;
  } else if (S.cat === 'voice') {
    const L = E.tl.lines.map((l, i) => [l, i]).filter(([l]) => l.scene === sc.index);
    h = head('💬 Dialogue & voice', `Scene ${sc.index + 1}: click a line to change its words, voice, speed or emotion. Double-click a person's row in the timeline to add a line there.`)
      + `<button class="bigbtn primary" data-act="addline"><span>➕</span><div><b>Add a dialogue line</b><small>at the playhead · type or record your voice</small></div></button>`
      + L.map(([l, i]) => `<div class="lrow" data-line="${i}"><b style="color:${colorOf(l.char)}">${esc(x.chName(l.char))}</b><span>${esc(l.hinglish)}</span></div>`).join('') || '<div class="small muted">No lines in this scene.</div>';
  } else if (S.cat === 'fx') {
    h = head('✨ Effects', 'Make it alive and cinematic.')
      + [['life', '✨', 'Life & motion', 'breathing, listening, smooth moves, camera breath'], ['scene', '🌿', 'Background life', 'birds, leaves, fan, rain… + speed'], ['scene', '🎨', 'Colour look', 'warm, cool, film, night…'], ['scene', '🎬', 'Scene transition', 'fade, wipe, whip, zoom…']].map(([a, ic, t, s]) => `<button class="bigbtn" data-act="${a}"><span>${ic}</span><div><b>${t}</b><small>${s}</small></div></button>`).join('');
  } else if (S.cat === 'ready') {
    h = head('📐 Ready-made', 'Re-use what you made before.')
      + `<button class="bigbtn" data-act="scene"><span>📐</span><div><b>Scene templates</b><small>save this scene's places, moves and cameras · use them in another scene</small></div></button>`
      + `<button class="bigbtn" data-act="copyplaces"><span>⧉</span><div><b>Same places in the next scene</b><small>everyone stands / sits where they are now</small></div></button>`
      + `<div class="lsub" style="margin-top:10px"><b>⭐ My poses and moves</b></div><div id="libPal"></div>`;
  } else if (S.cat === 'make') {
    h = head('⬇ Make the video', 'Last checks, then export.')
      + `<button class="bigbtn" data-act="doctor"><span>🩺</span><div><b>Check the video</b><small>overlaps, people outside the picture, long shots…</small></div></button>`
      + `<button class="bigbtn" data-act="prevscene"><span>🎞</span><div><b>Preview this scene as MP4</b><small>real video with sound</small></div></button>`
      + `<button class="bigbtn" data-act="life"><span>⚙️</span><div><b>Quality</b><small>60 fps, smooth edges, motion blur (in Life &amp; motion)</small></div></button>`
      + `<button class="bigbtn primary" data-act="render"><span>⬇</span><div><b>Export video</b><small>goes to the queue — you can keep working</small></div></button>`;
  } else {
    const keys = { acting: ['turn', 'acts', 'face', 'look', 'poses', 'my'], objects: ['props', 'hold'], camera: ['cam'], text: ['text'], audio: ['sfx'] }[S.cat] || [];
    const T = { acting: ['🤸 Acting', 'Click = add at the playhead for the person chosen. Or drag onto their row in the timeline.'], objects: ['🪑 Objects', 'Place a picture in the scene, or put it in a hand.'], camera: ['🎥 Camera', 'Click = a camera angle at the playhead. Drag onto the Camera track for another time.'], text: ['🔤 Text', 'Click = add a text at the playhead, then type on the right.'], audio: ['🔊 Sound', 'Click = a sound effect at the playhead. Music and volumes are below the timeline.'] }[S.cat];
    h = head(T[0], T[1]) + `<div id="libPal" data-keys="${keys.join(',')}"></div>`;
  }
  box.innerHTML = h;
  const pal = box.querySelector('#libPal');
  if (pal) { pal.innerHTML = x.palette(); const keys = (pal.dataset.keys || 'my').split(','); pal.querySelectorAll('.palg').forEach((g) => { if (!keys.includes(g.dataset.k)) g.remove(); }); const first = pal.firstElementChild; if (first && !first.classList.contains('palg')) first.remove(); if (!['acting', 'objects', 'camera', 'ready'].includes(S.cat)) pal.querySelector('.palfor')?.remove(); x.bindPalette(pal); }
  const q = box.querySelector('#libQ'); if (q) q.oninput = () => { S.q = q.value.trim().toLowerCase(); clearTimeout(S.qt); S.qt = setTimeout(() => { lib(); const n = $('#libQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); };
}
$('#edLib').addEventListener('click', async (e) => {
  const x = X(); if (!x?.ED) return; const E = x.ED; const sc = x.sceneAt(E.t);
  const p = e.target.closest('[data-person]'); if (p) { E.palChar = p.dataset.person; const r = p.getBoundingClientRect(); floatMenu(p.dataset.person, r.right + 6, r.top); lib(); return; }
  const f = e.target.closest('[data-filter]'); if (f) { S.filter = f.dataset.filter; lib(); return; }
  const al = e.target.closest('[data-addlib],[data-addstory]'); if (al) { const id = al.dataset.addlib || al.dataset.addstory; al.style.opacity = 0.5; await x.addPerson(id, sc); lib(); return; }
  const b = e.target.closest('[data-bg]'); if (b) { msg('Changing the background…'); await x.setBg(b.dataset.bg, sc); msg(`🏞 Scene ${sc.index + 1}: new background`); lib(); return; }
  const l = e.target.closest('[data-line]'); if (l) { const ln = E.tl.lines[+l.dataset.line]; E.sel = 'line:' + l.dataset.line; E.tab = 'edit'; x.seek(ln.start + 0.05); x.drawAll(); return; }
  const a = e.target.closest('[data-act]'); if (!a) return; const k = a.dataset.act;
  if (k === 'charai') window.AVCharMaker?.(); else if (k === 'char3d') window.AVChar3D?.();
  else if (k === 'addline') x.addLineAt(E.t, E.palChar);
  else if (k === 'life') $('#edLife')?.click();
  else if (k === 'scene') { E.sel = null; E.tab = 'edit'; x.drawAll(); $('#edSide').scrollTop = 0; msg('Scene settings are on the right →'); }
  else if (k === 'copyplaces') { const nx = E.tl.scenes[sc.index + 1]; if (!nx) msg('There is no next scene.'); else x.copyPlaces(sc, [nx]); }
  else if (k === 'doctor') { E.tab = 'doc'; x.drawSide(); $('#docRun')?.click(); }
  else if (k === 'prevscene') $('#edPrevScene')?.click();
  else if (k === 'render') $('#edRender')?.click();
});
$('#edRail').addEventListener('click', (e) => { const b = e.target.closest('[data-cat]'); if (!b) return; if (S.cat === b.dataset.cat && S.open) { S.open = false; $('.edgrid').classList.add('libclosed'); $('#edLibTog').classList.add('off'); drawSteps(); return; } $('#edLibTog').classList.remove('off'); openCat(b.dataset.cat); });
$('#edSteps').addEventListener('click', (e) => { const b = e.target.closest('[data-step]'); if (!b) return; S.step = +b.dataset.step; openCat(STEPS[S.step][0], { step: false }); stepSide(); });
$('#edNext').onclick = () => { if (S.step >= STEPS.length - 1) { $('#edRender')?.click(); return; } S.step++; openCat(STEPS[S.step][0], { step: false }); stepSide(); };
function stepSide() { const x = X(); const E = x?.ED; if (!E) return; const k = STEPS[S.step][0]; if (k === 'bgs' || k === 'chars') { E.sel = null; E.tab = 'edit'; x.drawSide(); } if (k === 'make') { E.tab = 'doc'; x.drawSide(); } }

// ---------- floating menu on a person ----------
function closeFloat() { $('#edFloat')?.remove(); }
function floatMenu(id, cx, cy) {
  const x = X(); const E = x.ED; const sc = x.sceneAt(E.t); if (!sc.cast.includes(id)) { msg(`${x.chName(id)} is not in this scene.`); return; } closeFloat(); E.palChar = id;
  const d = document.createElement('div'); d.id = 'edFloat';
  const items = [['walk', '🚶', 'Walk to…'], ['run', '🏃', 'Run to…'], ['spin', '🔄', 'Turn 360°'], ['back', '🔙', 'Turn around'], ['pose', '🤸', 'Pose / action'], ['face', '😀', 'Face & look'], ['hold', '✋', 'Hold a thing'], ['flip', '↔', 'Face the other way'], ['far', '⬆', 'Farther back'], ['near', '⬇', 'Closer'], ['line', '💬', 'Dialogue'], ['path', '🛤', 'Walk a path…'], ['in', '🚪', 'Comes in'], ['copy', '⧉', 'Same place next scene'], ['edit', '✏️', 'All settings'], ['hide', '🙈', 'Hide in this scene']];
  d.innerHTML = `<div class="fh">${avatar(id, x.chName(id))}<b>${esc(x.chName(id))}</b><span class="small muted">at ${x.fmt(E.t)}</span><button data-f="x" title="close">✕</button></div><div class="fg">${items.map(([k, ic, l]) => `<button data-f="${k}"${k === 'hide' ? ' class="danger"' : ''}><span>${ic}</span>${l}</button>`).join('')}</div>`;
  document.body.appendChild(d); const W = d.offsetWidth, H = d.offsetHeight; d.style.left = Math.max(8, Math.min(innerWidth - W - 8, cx)) + 'px'; d.style.top = Math.max(8, Math.min(innerHeight - H - 8, cy)) + 'px';
  d.onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; const k = b.dataset.f; closeFloat(); if (k !== 'x') act(k, id); };
}
function act(k, id) {
  const x = X(); const E = x.ED; const sc = x.sceneAt(E.t); const now = (window.AVEditor.inspect(E.t)?.chars || []).find((c) => c.id === id);
  const P = () => (((x.ed().pos ||= {})[sc.index] ||= {})[id] ||= {}); const wide = () => { if (!x.is3D()) { $('#edWide').checked = true; x.frame(); } };
  if (k === 'walk' || k === 'run') { E.walkFor = id; E.walkRun = k === 'run'; wide(); msg(`${k === 'run' ? '🏃' : '🚶'} Click in the preview where ${x.chName(id)} should ${k} to (from ${x.fmt(E.t)}) — Esc cancels`); }
  else if (k === 'spin') x.addTurn(id, sc, { spin: true });
  else if (k === 'back') x.addTurn(id, sc, { rot: 180 });
  else if (k === 'pose' || k === 'face') { openCat('acting'); setTimeout(() => $('#edLib .palg[data-k="' + (k === 'face' ? 'face' : 'poses') + '"]')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60); msg(`🤸 Pick a ${k === 'face' ? 'face or look' : 'pose or action'} for ${x.chName(id)} on the left`); }
  else if (k === 'hold') { openCat('objects'); setTimeout(() => $('#edLib .palg[data-k="hold"]')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60); msg(`✋ Pick the thing ${x.chName(id)} holds (left)`); }
  else if (k === 'flip') { P().face = -((P().face ?? now?.face) || 1); x.changed(); msg(`↔ ${x.chName(id)} now faces the other way`); }
  else if (k === 'far' || k === 'near') { const p = P(); if (p.x == null) p.x = +(now?.x ?? 0.5).toFixed(3); const r0 = p.row ?? now?.row ?? 0.2; p.row = +Math.max(0, Math.min(1, r0 + (k === 'far' ? 0.15 : -0.15))).toFixed(3); p.seat = -1; x.changed(); msg(k === 'far' ? `⬆ ${x.chName(id)} stands farther back` : `⬇ ${x.chName(id)} comes closer`); }
  else if (k === 'line') x.addLineAt(E.t, id);
  else if (k === 'path') { E.pathFor = { pid: 'p' + Date.now().toString(36), id, t: E.t, x: now?.x ?? 0.5, n: 0 }; wide(); msg(`🛤 Click the points ${x.chName(id)} walks through, one by one. Esc when done.`); }
  else if (k === 'in') { E.sel = null; E.tab = 'edit'; x.drawSide(); setTimeout(() => { const row = $(`#edSide .edch[data-id="${CSS.escape(id)}"]`); row?.scrollIntoView({ block: 'center' }); row?.querySelector('[data-enter]')?.classList.add('flash'); }, 60); msg(`🚪 Pick "Comes in ←" or "→" for ${x.chName(id)} on the right`); }
  else if (k === 'copy') { const nx = E.tl.scenes[sc.index + 1]; if (!nx) { msg('There is no next scene.'); return; } if (!nx.cast.includes(id)) { msg(`${x.chName(id)} is not in scene ${nx.index + 2}.`); return; } const src = { ...P(), x: +(now?.x ?? P().x ?? 0.5).toFixed(3), row: +(now?.row ?? P().row ?? 0.2).toFixed(3) }; (((x.ed().pos ||= {})[nx.index] ||= {})[id] = src); x.changed(); msg(`⧉ ${x.chName(id)} stands at the same place in scene ${nx.index + 1}`); }
  else if (k === 'edit') { E.sel = null; E.tab = 'edit'; x.drawSide(); setTimeout(() => $(`#edSide .edch[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60); }
  else if (k === 'hide') { if (!confirm(`Hide ${x.chName(id)} in scene ${sc.index + 1}? (Ctrl+Z brings them back)`)) return; P().hidden = true; x.changed(); x.drawAll(); msg(`🙈 ${x.chName(id)} is hidden in this scene`); }
}
// a click (no drag) on a person in the preview opens the menu
{ let down = null; const view = document.querySelector('#edModal .edview');
  view?.addEventListener('mousedown', (e) => { const E = X()?.ED; if (!E || e.button !== 0) { down = null; return; } down = { x: e.clientX, y: e.clientY, busy: !!(E.walkFor || E.pathFor || E.groupFor || E.foreDraw || /^(prop|text):/.test(E.sel || '')) }; closeFloat(); }, true);
  window.addEventListener('mouseup', (e) => { const d = down; down = null; const x = X(); if (!d || d.busy || !x?.ED || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) return; const r = $('#edOv').getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    const id = window.AVEditor.pick?.((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); if (id) floatMenu(id, e.clientX + 14, e.clientY - 20); else if (!$('#edWide').checked && !x.is3D()) msg('Tip: tick "Wide view" to click people in the preview'); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeFloat(); });
  document.addEventListener('mousedown', (e) => { if (!e.target.closest('#edFloat') && !e.target.closest('.edview') && !e.target.closest('[data-person]')) closeFloat(); }); }

// ---------- top bar, view switch ----------
setInterval(() => { const E = X()?.ED; if (!E || $('#edModal').hidden) return; const s = $('#edSaved'); if (s) { s.textContent = E.dirty ? '● Not saved yet' : '● Saved'; s.classList.toggle('dirty', !!E.dirty); } }, 800);
$('#edView').onchange = (e) => { const E = X()?.ED; if (!E) return; E.view = e.target.value; try { localStorage.setItem('vm.edView', E.view); } catch {} X().drawTracks(); };
$('#edClose')?.addEventListener('click', closeFloat);
// hide / show the library (left) and the settings panel (right) — remembered
{ const g = () => $('.edgrid'); let r0 = false; try { r0 = localStorage.getItem('vm.edSideOff') === '1'; } catch {} if (r0) { g().classList.add('sideclosed'); $('#edSideTog').classList.add('off'); }
  $('#edSideTog').onclick = () => { const off = g().classList.toggle('sideclosed'); $('#edSideTog').classList.toggle('off', off); try { localStorage.setItem('vm.edSideOff', off ? '1' : ''); } catch {} setTimeout(() => X()?.frame(), 50); };
  $('#edLibTog').onclick = () => { S.open = g().classList.contains('libclosed'); g().classList.toggle('libclosed', !S.open); $('#edLibTog').classList.toggle('off', !S.open); drawSteps(); if (S.open) lib(); setTimeout(() => X()?.frame(), 50); }; }
let lastSi = -1;
// called by the editor when it opens and when the playhead moves to another scene
window.AVCharMakerSaved = async (c) => { const E = X()?.ED; if (!E || $('#edModal').hidden) return; (E.people ||= []).unshift({ id: c.id, name: c.name, sub: 'AI character', thumb: (() => { try { return window.AVDesigner?.thumb(c) || ''; } catch { return ''; } })() }); if (S.cat === 'chars') lib(); msg(`🪄 ${c.name} is in your library — click them under "Add from your character library"`); };
window.AVShell = { lib: () => lib(), opened() { const E = X().ED; E.view = S.view || 'person'; $('#edView').value = E.view; $('#edTitle').innerHTML = `<span class="dimtag">${X().is3D() ? '3D' : '2D'}</span>${esc(E.tl.story?.title || E.tl.title || 'My video')}`; lastSi = -1; S.q = ''; drawSteps(); lib(); X().drawTracks(); },
  tick() { const E = X()?.ED; if (!E) return; const si = X().sceneAt(E.t).index; if (si !== lastSi) { lastSi = si; if (['chars', 'bgs', 'voice', 'acting', 'objects'].includes(S.cat)) lib(); } }, openCat };
window.__shell = () => ({ cat: S.cat, step: S.step, float: !!$('#edFloat'), floatBtns: document.querySelectorAll('#edFloat .fg button').length, libCards: document.querySelectorAll('#edLib .pcard, #edLib .bgc, #edLib .chip.pal, #edLib .lrow, #edLib .bigbtn').length, personRows: document.querySelectorAll('#edTracks .edtrk.person').length, view: X()?.ED?.view });
