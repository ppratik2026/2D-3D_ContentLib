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
const blurBtn = (E) => { const on = (E.tl.edits?.life?.dof ?? 1) > 0; return `<button class="bigbtn" data-act="blur"><span>🔍</span><div><b>Background blur on close shots: ${on ? 'ON' : 'OFF'}</b><small>${on ? 'click to keep the background sharp in close-ups' : 'click to blur the background again in close-ups (film look)'}</small></div></button>`; };
// v1.54.2 re-drawing the library keeps the cursor in the box you are typing in (and never pulls it back from another box)
function lib() { const box_ = $('#edLib'); const a = document.activeElement; const keep = box_ && a && box_.contains(a) && a.id && /INPUT|TEXTAREA/.test(a.tagName) ? { id: a.id, s: a.selectionStart, e: a.selectionEnd } : null;
  lib0(); if (keep) { const n = document.getElementById(keep.id); if (n && n !== document.activeElement) { n.focus(); try { n.setSelectionRange(keep.s, keep.e); } catch {} } } }
function lib0() {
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
    const is3 = X().is3D(); const cur = is3 ? sc.picBg : sc.background;
    h = head('🏞 Scene & background', `${is3 ? `Scene ${sc.index + 1} is a 3D set (${esc(sc.location || 'place')}). Click a picture to put it behind the people instead of the 3D room (their shadows stay on the floor).` : `Click a picture to use it for scene ${sc.index + 1}.`} The scene settings (zoom, background life, colour, transition) are on the right.`)
      + (is3 ? `<button class="bigbtn${cur ? '' : ' primary'}" data-bg3d="room"><span>🧊</span><div><b>${cur ? 'Back to the 3D room' : 'Using the 3D room now'}</b><small>${esc(sc.location || 'place')} — built in 3D</small></div></button>${cur ? `<label class="small" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-pickeep style="width:auto"${sc.picKeep === false ? '' : ' checked'}> Keep the 3D chairs, tables and furniture in front of the picture</label>${sc.picKeep === false ? '' : `<label class="small" style="display:flex;gap:8px;align-items:center;margin:0 0 6px 22px"><input type="checkbox" data-picall style="width:auto"${sc.picKeep === 'all' ? ' checked' : ''}> Also the furniture far from the people (normally hidden)</label>`}${pfPanel(sc)}` : ''}` : (cur ? seatPanel(sc) : ''))
      + setupPanel(sc) + dayNight(E, cur) + roomBtns(E, cur) + (x.is3D() ? '' : dressBtns(E, sc))
      + `<input class="lsearch" id="libQ" placeholder="🔍 Search backgrounds" value="${esc(S.q)}"><div class="bgrid">${L.slice(0, 120).map((b) => `<div class="bgc${cur === b.id ? ' on' : ''}" data-bg="${esc(b.id)}" title="${esc(b.id)}">${b.url ? `<img loading="lazy" src="${esc(b.url)}" alt="">` : ''}<div>${esc(String(b.id).replace(/[_-]+/g, ' '))}</div></div>`).join('') || '<div class="small muted">No backgrounds found.</div>'}</div>`;
  } else if (S.cat === 'voice') {
    const L = E.tl.lines.map((l, i) => [l, i]).filter(([l]) => l.scene === sc.index);
    h = head('💬 Dialogue & voice', `Scene ${sc.index + 1}: click a line to change its words, voice, speed or emotion. Double-click a person's row in the timeline to add a line there.`)
      + `<button class="bigbtn primary" data-act="addline"><span>➕</span><div><b>Add a dialogue line</b><small>at the playhead · type or record your voice</small></div></button>`
      + `<button class="bigbtn" data-act="linelist"><span>📋</span><div><b>Many lines with times</b><small>paste: 1:03 Ravi: … · 1:10 Meena: … — all at once, lips move by themselves</small></div></button>`
      + L.map(([l, i]) => `<div class="lrow" data-line="${i}"><b style="color:${colorOf(l.char)}">${esc(x.chName(l.char))}</b><span>${esc(l.hinglish)}</span></div>`).join('') || '<div class="small muted">No lines in this scene.</div>';
  } else if (S.cat === 'fx') {
    h = head('✨ Effects', 'Click an effect = it goes on the Effects row at the playhead (or on the part you selected on the time ruler). Drag / stretch it there.')
      + `<div class="fxgrid">${Object.entries(x.VFX).map(([k, v]) => `<button type="button" data-fx="${k}">${esc(v)}</button>`).join('')}</div>`
      + blurBtn(E) + `<button class="bigbtn" data-act="trans"><span>◆</span><div><b>Transitions between scenes</b><small>click a ◆ on the Scenes row — fade, white flash, wipe, whip, zoom, glitch…</small></div></button>`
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
    const keys = { acting: ['gag', 'moves', 'turn', 'acts', 'face', 'look', 'poses', 'my'], objects: ['props', 'hold'], camera: ['cam'], text: ['text'], audio: ['sfx'] }[S.cat] || [];
    const T = { acting: ['🤸 Acting', 'Click = add at the playhead for the person chosen. Or drag onto their row in the timeline.'], objects: ['🪑 Objects', 'Place a picture in the scene, or put it in a hand.'], camera: ['🎥 Camera', 'Click = a camera angle at the playhead. Drag onto the Camera track for another time.'], text: ['🔤 Text', 'Click = add a text at the playhead, then type on the right.'], audio: ['🔊 Sound', 'Click = a sound effect at the playhead. Music and volumes are below the timeline.'] }[S.cat];
    const pre = S.cat === 'text' ? `<button class="bigbtn primary" data-act="sub"><span>🔤</span><div><b>Add a subtitle</b><small>at the playhead (or the selected part) · type the words on the right</small></div></button><button class="bigbtn" data-act="subson"><span>${E.tl.edits?.subsOn === false ? '🚫' : '✅'}</span><div><b>Subtitles in this video: ${E.tl.edits?.subsOn === false ? 'OFF' : 'ON'}</b><small>click to turn ${E.tl.edits?.subsOn === false ? 'on' : 'off'} · click a subtitle on the 🔤 row to change its words</small></div></button><div class="lsub" style="margin:8px 0 4px"><b>Text on screen</b></div>`
      : S.cat === 'audio' ? Object.entries(x.MCL).map(([k, v]) => `<button class="bigbtn" data-mus="${k}"><span>${v.split(' ')[0]}</span><div><b>${esc(v.slice(v.indexOf(' ') + 1))}</b><small>${k === 'cut' ? 'cut the background music on a part' : k === 'vol' ? 'make the music quieter (or louder) on a part' : 'a different song on a part (from your music library or a file)'}</small></div></button>`).join('') + '<div class="small muted" style="margin:4px 0 8px">Tip: drag on the time ruler to select the part first.</div><div class="lsub"><b>Sound effects</b></div>'
      : S.cat === 'camera' ? blurBtn(E) : '';
    h = head(T[0], T[1]) + pre + `<div id="libPal" data-keys="${keys.join(',')}"></div>`;
  }
  box.innerHTML = h;
  const pal = box.querySelector('#libPal');
  if (pal) { pal.innerHTML = x.palette(); const keys = (pal.dataset.keys || 'my').split(','); pal.querySelectorAll('.palg').forEach((g) => { if (!keys.includes(g.dataset.k)) g.remove(); }); const first = pal.firstElementChild; if (first && !first.classList.contains('palg')) first.remove(); if (!['acting', 'objects', 'camera', 'ready'].includes(S.cat)) pal.querySelector('.palfor')?.remove(); x.bindPalette(pal); }
  const q = box.querySelector('#libQ'); if (q) q.oninput = () => { S.q = q.value.trim().toLowerCase(); clearTimeout(S.qt); S.qt = setTimeout(lib, 250); };
}
// v1.54.51/52 your own 3D furniture in front of a picture background (3D sets): sc.picFurn = [{ type, x, z, rot, scale, color, who, who2.., file, sit, flip }]
// sc.picCam = { size, floor, shift, tilt } (match the 3D floor to the picture) · sc.picLight = { dir, power, shadow, tint }
const PF_TYPES = [['chair', '🪑', 'Chair'], ['stool', '🔘', 'Stool'], ['bench', '🟫', 'Bench (2)'], ['sofa', '🛋', 'Sofa (2)'], ['bed', '🛏', 'Bed (2)'], ['dining', '🍽', 'Dining set (4)'], ['table', '⚪', 'Round table'], ['table_sq', '⬜', 'Table'], ['desk', '🗄', 'Desk'], ['counter', '🧱', 'Counter'], ['cupboard', '🚪', 'Cupboard'], ['plant', '🪴', 'Plant'], ['lamp', '💡', 'Floor lamp']];
const PF_SEATS = { chair: 1, stool: 1, bench: 2, sofa: 2, bed: 2, dining: 4 };
const PF_W = { chair: 0.5, stool: 0.45, bench: 1.5, sofa: 1.75, bed: 2.05, dining: 1.3, table: 0.9, table_sq: 1.2, desk: 1.4, counter: 1.9, cupboard: 1.0, plant: 0.6, lamp: 0.45, png: 0.9 };
const pfSeats = (f) => (f.type === 'png' ? (f.sit ? 1 : 0) : PF_SEATS[f.type] || 0);
const whoKey = (k) => (k === 0 ? 'who' : 'who' + (k + 1));
// a picture's setup (furniture, match, light) is remembered on this PC and comes back when the same picture is used again
const LKEY = (bg) => 'avPicLayout:' + bg;
function saveLayout(sc) { if (!sc?.picBg) return; try { const o = { picFurn: sc.picFurn || [], picCam: sc.picCam || null, picLight: sc.picLight || null, picKeep: sc.picKeep ?? null }; localStorage.setItem(LKEY(sc.picBg), JSON.stringify(o)); } catch {} }
function loadLayout(bg) { try { const o = JSON.parse(localStorage.getItem(LKEY(bg)) || 'null'); return o && (o.picFurn?.length || o.picCam || o.picLight) ? o : null; } catch { return null; } }
function applyLayout(sc, o) { const c = JSON.parse(JSON.stringify(o)); if (c.picFurn?.length) sc.picFurn = c.picFurn; else delete sc.picFurn; for (const k of ['picCam', 'picLight']) { if (c[k]) sc[k] = c[k]; else delete sc[k]; } if (c.picKeep === null || c.picKeep === undefined) delete sc.picKeep; else sc.picKeep = c.picKeep; }
// v1.54.53 one-click rooms: furniture first, then the people of the scene take the seats in order
const ROOM_TPL = { drawing: ['🛋 Drawing room', [{ type: 'sofa', x: -0.5, z: 0 }, { type: 'chair', x: 1.35, z: 0.35, rot: -60 }, { type: 'table', x: -0.5, z: 0.95, scale: 0.7 }, { type: 'plant', x: -2.0, z: -0.3 }, { type: 'lamp', x: 2.2, z: -0.4 }]],
  classroom: ['🏫 Classroom', [{ type: 'desk', x: 1.7, z: -0.7, rot: -90 }, { type: 'bench', x: -0.9, z: 0.5 }, { type: 'bench', x: -0.9, z: -0.6 }, { type: 'chair', x: 2.35, z: -0.7, rot: -90 }]],
  office: ['💼 Office', [{ type: 'desk', x: 0, z: -0.5 }, { type: 'chair', x: 0, z: 0.1, rot: 180 }, { type: 'chair', x: 1.1, z: -0.2, rot: -90 }, { type: 'cupboard', x: -1.9, z: -0.9 }, { type: 'plant', x: 1.9, z: -0.8 }]],
  dining: ['🍽 Dining', [{ type: 'dining', x: 0, z: -0.3 }, { type: 'cupboard', x: -2.0, z: -1.0 }, { type: 'plant', x: 2.0, z: -0.9 }]],
  bedroom: ['🛏 Bedroom', [{ type: 'bed', x: -0.5, z: -0.2 }, { type: 'lamp', x: 0.8, z: -0.7 }, { type: 'cupboard', x: 2.0, z: -0.9 }, { type: 'chair', x: 1.5, z: 0.4, rot: -60 }]],
  cafe: ['☕ Cafe', [{ type: 'table', x: -0.3, z: -0.2 }, { type: 'chair', x: -1.05, z: -0.2, rot: 90 }, { type: 'chair', x: 0.45, z: -0.2, rot: -90 }, { type: 'counter', x: 1.9, z: -0.9 }, { type: 'plant', x: -2.1, z: -0.6 }]] };
const SEAT_CAP = { chair: 1, stool: 1, bench: 2, sofa: 2, bed: 2, dining: 4 };
function roomTpl(sc, key) { const ids = sc.cast.slice(); let i = 0; sc.picFurn = ROOM_TPL[key][1].map((f) => { const o = { rot: 0, scale: 1, ...f }; for (let k = 0; k < (SEAT_CAP[f.type] || 0) && i < ids.length; k++) o[whoKey(k)] = ids[i++]; return o; }); return i; }
// v1.54.53 a scene's setup (places, camera shots, poses, furniture, background) saved on this PC and used in any project
const SKEY = 'vm.sceneSetups'; const SKIP_E = new Set(['hideEvents', 'evMoves', 'posesTaken', 'markers', 'life', 'autoCam', 'subsOn', 'render', 'groupGap']);
const getSetups = () => { try { return JSON.parse(localStorage.getItem(SKEY) || '{}') || {}; } catch { return {}; } };
function grabSetup(sc) { const E = X().ED.tl.edits || {}; const i = sc.index, o = { cast: sc.cast.slice(), bg: sc.picBg || sc.background || null, pic: !!sc.picBg, maps: {}, arrs: {}, cams: [], sc: {} };
  for (const [k, v] of Object.entries(E)) { if (SKIP_E.has(k) || !v || typeof v !== 'object') continue; if (Array.isArray(v)) { if (k === 'cams') { o.cams = v.filter((c) => c.t0 >= sc.start && c.t0 < sc.end).map((c) => ({ ...c, t0: c.t0 - sc.start, t1: c.t1 - sc.start })); continue; } const a = v.filter((x) => x && x.scene === i); if (a.length) o.arrs[k] = a; } else if (v[i] != null) o.maps[k] = v[i]; }
  for (const k of ['picFurn', 'picCam', 'picLight', 'picKeep']) if (sc[k] != null) o.sc[k] = sc[k]; return JSON.parse(JSON.stringify(o)); }
async function useSetup(sc, o) { const x = X(), tl = x.ED.tl; const E = (tl.edits ||= {}); const i = sc.index; const M = {}; o.cast.forEach((id, k) => { if (sc.cast[k]) M[id] = sc.cast[k]; });
  const re = (v) => (typeof v === 'string' ? M[v] ?? v : Array.isArray(v) ? v.map(re) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([kk]) => !(kk in M) || M[kk]).map(([kk, vv]) => [M[kk] ?? kk, re(vv)])) : v);
  const okC = (it) => !it.char || sc.cast.includes(M[it.char] ?? it.char);
  for (const [k, v] of Object.entries(o.maps)) (E[k] ||= {})[i] = re(v);
  for (const [k, a] of Object.entries(o.arrs)) { E[k] = (E[k] || []).filter((it) => it.scene !== i).concat(a.map((it) => ({ ...re(it), scene: i })).filter(okC)); }
  if (o.cams.length) { const len = sc.end - sc.start; E.cams = (E.cams || []).filter((c) => !(c.t0 >= sc.start && c.t0 < sc.end)).concat(o.cams.filter((c) => c.t0 < len).map((c) => ({ ...re(c), t0: +(sc.start + c.t0).toFixed(2), t1: +Math.min(sc.end, sc.start + c.t1).toFixed(2) })).filter(okC)); }
  for (const [k, v] of Object.entries(o.sc)) sc[k] = re(v);
  if (o.bg && (x.is3D() ? o.pic : !o.pic) && (x.ED.backgrounds || []).some((b) => b.id === o.bg)) await window.__EDX.setBg(o.bg, sc);
  x.ED.dirty = true; x.pushUndo(); x.frame(); }
function setupPanel(sc) { const esc = X().esc; const L = Object.keys(getSetups()); return `<details class="tplbox"${S.suOpen ? ' open' : ''} data-suopen><summary>📋 Scene setups — save this scene, use it in any project</summary><div class="small muted">Saves the places, camera shots, poses, walks, furniture and background of scene ${sc.index + 1} on this PC. Using one puts the people of the other scene in the same order (1st person → 1st person …).</div>
  <div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0"><button class="btn small primary" data-susave>💾 Save this scene's setup</button></div>${L.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><select data-supick style="max-width:220px">${L.map((n) => `<option${n === S.suPick ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select><button class="btn small" data-suuse>📥 Use here</button><button class="btn small" data-sudel>🗑</button></div>` : '<div class="small muted">No saved setups yet.</div>'}</details>`; }
function autoSeats(sc) { const ids = sc.cast.slice(); const n = ids.length; const L = [];
  if (n <= 1) L.push({ type: 'chair', x: 0, z: 0, rot: 15, scale: 1, who: ids[0] });
  else if (n === 2) L.push({ type: 'table', x: 0, z: -0.2, rot: 0, scale: 1 }, { type: 'chair', x: -0.75, z: -0.2, rot: 90, scale: 1, who: ids[0] }, { type: 'chair', x: 0.75, z: -0.2, rot: -90, scale: 1, who: ids[1] });
  else if (n <= 4) { const f = { type: 'dining', x: 0, z: -0.3, rot: 0, scale: 1 }; ids.forEach((id, k) => { f[whoKey(k)] = id; }); L.push(f); }
  else { const m = Math.ceil(n / 2); for (let i = 0; i < m; i++) { const f = { type: 'sofa', x: +((i - (m - 1) / 2) * 1.95).toFixed(2), z: 0, rot: 0, scale: 1, who: ids[i * 2] }; if (ids[i * 2 + 1]) f.who2 = ids[i * 2 + 1]; L.push(f); } }
  sc.picFurn = L; }
function pfPanel(sc) { const x = X(); const L = sc.picFurn || []; const esc = x.esc; const props = x.ED.props || []; const pc = sc.picCam || {}, pl = sc.picLight || {};
  const who = (i, k, v) => `<select data-pf="${i}" data-k="${k}" style="width:auto;font-size:12px;max-width:150px"><option value=""${!v ? ' selected' : ''}>auto</option><option value="-"${v === '-' ? ' selected' : ''}>nobody</option>${sc.cast.map((id) => `<option value="${esc(id)}"${v === id ? ' selected' : ''}>${esc(x.chName(id))}</option>`).join('')}</select>`;
  const sl = (attr, k, label, min, max, st, v) => `<label class="small" style="display:grid;grid-template-columns:78px 1fr 40px;gap:6px;align-items:center">${label}<input type="range" ${attr} data-k="${k}" min="${min}" max="${max}" step="${st}" value="${v}"><span data-v="${k}">${v}</span></label>`;
  const box = 'border:1px solid #ffffff22;border-radius:10px;padding:8px;margin:6px 0';
  const name = (f) => (f.type === 'png' ? ['🖼', (props.find((p) => p.file === f.file)?.name) || 'Your picture'] : (PF_TYPES.find((q) => q[0] === f.type) || [0, '•', f.type]).slice(1));
  const piece = (f, i) => { const [ic, nm] = name(f); const ns = pfSeats(f); const sitters = Array.from({ length: ns }, (_, k) => f[whoKey(k)]).filter((v) => v && v !== '-').map((v) => x.chName(v));
    return `<details data-pfbox="${i}"${S.pfOpen === i ? ' open' : ''} style="border-top:1px solid #ffffff18;margin-top:6px;padding-top:4px"><summary style="cursor:pointer;display:flex;gap:6px;align-items:center"><b>${ic} ${esc(nm)}</b><span class="small muted" style="flex:1">${ns ? (sitters.length ? '· ' + esc(sitters.join(', ')) : '· auto') : ''}</span><button class="btn small" data-pfdup="${i}" title="Copy">⧉</button><button class="btn small" data-pfdel="${i}" title="Delete">🗑</button></summary>
      ${ns ? `<div class="small" style="display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin:4px 0">Sits: ${Array.from({ length: ns }, (_, k) => who(i, whoKey(k), f[whoKey(k)])).join('')}</div>` : ''}
      ${sl(`data-pf="${i}"`, 'x', '← →', -5, 5, 0.05, f.x ?? 0)}${sl(`data-pf="${i}"`, 'z', 'Back / front', -5, 3, 0.05, f.z ?? 0)}${sl(`data-pf="${i}"`, 'rot', 'Turn °', -180, 180, 5, f.rot ?? 0)}${sl(`data-pf="${i}"`, 'scale', 'Size', 0.5, 1.8, 0.05, f.scale ?? 1)}
      <div class="small" style="display:flex;gap:10px;align-items:center;margin-top:4px">${f.type === 'png' ? `<label><input type="checkbox" data-pfchk="${i}" data-k="sit" style="width:auto"${f.sit ? ' checked' : ''}> people can sit on it</label><label><input type="checkbox" data-pfchk="${i}" data-k="flip" style="width:auto"${f.flip ? ' checked' : ''}> flip</label>` : `<label>Colour <input type="color" data-pf="${i}" data-k="color" value="${esc(f.color || (f.type === 'sofa' ? '#5d6f8a' : f.type === 'bed' ? '#dfe6f0' : '#6b4a30'))}" style="width:32px;height:22px;padding:0;vertical-align:middle"></label>`}</div></details>`; };
  const layout = sc.picBg && loadLayout(sc.picBg);
  return `<div style="${box}"><b>🪑 Your furniture</b><div class="small muted" style="margin:2px 0 6px">Add pieces in front of the picture. <b>Drag them in the preview</b> with the mouse · <b>wheel</b> on a piece turns it · <b>Shift+wheel</b> resizes. People sit on the seats (pick who, or leave “auto”).</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px"><button class="btn small primary" data-pfauto title="Puts a seat for everyone in this scene (and turns off the 3D room furniture)">🪄 Seats for everyone</button>${Object.entries(ROOM_TPL).map(([k, [n]]) => `<button class="btn small" data-pftpl="${k}" title="A whole room in one click — everyone in the scene gets a seat">${esc(n)}</button>`).join('')}${L.length ? '<button class="btn small" data-pfclear>✖ Remove all</button>' : ''}</div>
    <div style="display:flex;flex-wrap:wrap;gap:4px">${PF_TYPES.map(([t, ic, n]) => `<button class="btn small" data-pfadd="${t}" title="Add: ${esc(n)}">${ic} ${esc(n)}</button>`).join('')}</div>
    ${props.length ? `<select data-pfpng style="margin-top:6px;font-size:12px"><option value="">🖼 Add one of your PNG pictures as furniture…</option>${props.map((p) => `<option value="${esc(p.file)}">${esc(p.name || p.file)}</option>`).join('')}</select>` : '<div class="small muted" style="margin-top:6px">🖼 Add your own PNG furniture: import pictures in Objects first.</div>'}
    ${L.map(piece).join('')}</div>
  <details style="${box}"${S.pcOpen ? ' open' : ''} data-sec="pc"><summary style="cursor:pointer"><b>📐 Match the picture</b> <span class="small muted">people size, floor, angle</span></summary><div class="small muted" style="margin:4px 0">Move these until the people's feet stand on the picture's floor and they are the right size next to the painted things. The picture does not move.</div>
    ${sl('data-pc', 'size', 'People size', 0.5, 1.8, 0.02, pc.size ?? 1)}${sl('data-pc', 'floor', 'Floor ↑ ↓', -1.2, 1.2, 0.02, pc.floor ?? 0)}${sl('data-pc', 'shift', 'Floor ← →', -2.5, 2.5, 0.05, pc.shift ?? 0)}${sl('data-pc', 'tilt', 'Floor angle', -15, 15, 0.5, pc.tilt ?? 0)}<button class="btn small" data-pcreset>↺ Reset</button></details>
  <details style="${box}"${S.plOpen ? ' open' : ''} data-sec="pl"><summary style="cursor:pointer"><b>💡 Light like the picture</b> <span class="small muted">${pl.dir == null || pl.dir === '' ? 'auto' : 'your setting'}</span></summary><div class="small muted" style="margin:4px 0">Normally automatic: the light comes from the bright side of the picture and takes its colour. Change it here if the shadows go the wrong way.</div>
    <label class="small"><input type="checkbox" data-plauto style="width:auto"${pl.dir == null || pl.dir === '' ? ' checked' : ''}> Light side: automatic</label>
    ${pl.dir == null || pl.dir === '' ? '' : sl('data-pl', 'dir', 'Light from ←→', -90, 90, 5, pl.dir)}${sl('data-pl', 'power', 'Brightness', 0.4, 1.8, 0.05, pl.power ?? 1)}${sl('data-pl', 'shadow', 'Shadow', 0, 0.7, 0.02, pl.shadow ?? 0.32)}
    <label class="small"><input type="checkbox" data-pltint style="width:auto"${pl.tint === false ? '' : ' checked'}> Take the picture's colour</label></details>
  <div style="${box}"><b>📋 Use this setup again</b><div class="small muted" style="margin:2px 0 6px">${layout ? '✅ Saved for this picture on this PC — it comes back by itself when you use this picture in another scene or project.' : 'Saved by itself once you add furniture or match the picture.'}</div>
    <button class="btn small" data-pfcopy="same">Copy to scenes with this picture</button> <button class="btn small" data-pfcopy="all">Copy to all scenes (+ this picture)</button></div>`; }
// 2D pictures: mark where people sit, right here in the editor (was only in Backgrounds)
function seatPanel(sc) { const x = X(); const esc = x.esc; const b = x.ED.tl.backgrounds?.[sc.background]; if (!b) return ''; const ms = (b.seats || []).map((m, i) => [m, i]).filter(([m]) => (m.type || 'seat') === 'seat'); const P = x.ED.tl.edits?.pos?.[sc.index] || {};
  const whoOf = (i) => Object.keys(P).find((id) => P[id]?.seat === i && sc.cast.includes(id)) || '';
  return `<div style="border:1px solid #ffffff22;border-radius:10px;padding:8px;margin:6px 0 10px"><b>🪑 Seats in this picture</b><div class="small muted" style="margin:2px 0 6px">Press the button, then click in the preview <b>where the person's feet are when sitting</b> on a chair or sofa in the picture. Pick who sits there.</div>
    <button class="btn small ${x.ED.seatMark ? '' : 'primary'}" data-seatmark>${x.ED.seatMark ? '👆 Now click in the preview… (Esc = cancel)' : '➕ Add a seat'}</button>
    ${ms.map(([m, i], n) => `<div class="small" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px"><b>Seat ${n + 1}</b> sits: <select data-seatwho="${i}" style="width:auto;font-size:12px"><option value="">auto (nearest)</option>${sc.cast.map((id) => `<option value="${esc(id)}"${whoOf(i) === id ? ' selected' : ''}>${esc(x.chName(id))}</option>`).join('')}</select>
      faces <select data-seatface="${i}" style="width:auto;font-size:12px"><option value=""${!m.face ? ' selected' : ''}>auto</option><option value="-1"${m.face === -1 ? ' selected' : ''}>← left</option><option value="1"${m.face === 1 ? ' selected' : ''}>right →</option></select><button class="btn small" data-seatdel="${i}">🗑</button></div>`).join('') || '<div class="small muted" style="margin-top:6px">No seats yet.</div>'}</div>`; }
async function saveSeats(sc, seats) { const x = X(); const id = sc.background; const b = x.ED.tl.backgrounds[id]; b.seats = seats; const lb = (x.ED.backgrounds || []).find((q) => q.id === id); if (lb) lb.seats = seats; try { await window.api.call('bg:update', { id, patch: { seats } }); } catch (e) { console.warn(e); } x.ED.dirty = true; x.pushUndo(); window.AVEditor.invalidate(); x.frame(); lib(); }
window.addEventListener('av:seatmark', async (e) => { const x = X(); if (!x?.ED) return; const sc = x.sceneAt(x.ED.t); const b = x.ED.tl.backgrounds?.[sc.background]; if (!b) return; x.ED.seatMark = false; await saveSeats(sc, [...(b.seats || []), { type: 'seat', x: e.detail.x, y: e.detail.y }]); msg('🪑 Seat added — pick who sits there'); });
window.addEventListener('av:furn', () => { const x = X(); if (x?.ED && x.ED.furnSel != null) S.pfOpen = x.ED.furnSel; const sc = x?.ED && x.sceneAt(x.ED.t); if (sc) saveLayout(sc); if (S.cat === 'bgs') lib(); });
const pfTarget = (sc, el) => (el.hasAttribute('data-pf') ? sc.picFurn?.[+el.dataset.pf] : el.hasAttribute('data-pc') ? (sc.picCam ||= {}) : el.hasAttribute('data-pl') ? (sc.picLight ||= {}) : null);
$('#edLib').addEventListener('input', (e) => { const el = e.target.closest('[data-pf],[data-pc],[data-pl]'); if (!el) return; const x = X(); if (!x?.ED) return; const sc = x.sceneAt(x.ED.t); const f = pfTarget(sc, el); if (!f) return; const k = el.dataset.k;
  f[k] = el.type === 'range' ? Number(el.value) : el.value; if (!f[k] && /^who/.test(k)) delete f[k]; const v = el.parentElement.querySelector(`[data-v="${k}"]`); if (v) v.textContent = el.value; x.ED.dirty = true; x.frame(); });
$('#edLib').addEventListener('change', async (e) => { const x = X(); if (!x?.ED) return; const sc = x.sceneAt(x.ED.t); const t = e.target;
  if (t.closest('[data-pf],[data-pc],[data-pl]')) { x.pushUndo(); saveLayout(sc); if (t.tagName === 'SELECT') lib(); return; }
  if (t.matches('[data-pfchk]')) { const f = sc.picFurn?.[+t.dataset.pfchk]; if (f) { f[t.dataset.k] = t.checked; x.ED.dirty = true; x.pushUndo(); saveLayout(sc); x.frame(); lib(); } return; }
  if (t.matches('[data-plauto]')) { const pl = (sc.picLight ||= {}); if (t.checked) delete pl.dir; else pl.dir = -40; x.ED.dirty = true; x.pushUndo(); saveLayout(sc); x.frame(); S.plOpen = true; lib(); return; }
  if (t.matches('[data-pltint]')) { (sc.picLight ||= {}).tint = t.checked; x.ED.dirty = true; x.pushUndo(); saveLayout(sc); x.frame(); return; }
  if (t.matches('[data-pfpng]') && t.value) { const L = (sc.picFurn ||= []); L.push({ type: 'png', file: t.value, x: pfNextX(L, 'png'), z: -0.4, rot: 0, scale: 1 }); S.pfOpen = L.length - 1; x.ED.dirty = true; x.pushUndo(); saveLayout(sc); x.frame(); setTimeout(() => x.frame(), 700); lib(); return; }
  if (t.matches('[data-seatwho]')) { const i = +t.dataset.seatwho; const P = (((x.ED.tl.edits.pos ||= {})[sc.index]) ||= {}); for (const id of Object.keys(P)) if (P[id]?.seat === i) delete P[id].seat; if (t.value) { const q = (P[t.value] ||= {}); delete q.x; delete q.row; q.seat = i; } x.ED.dirty = true; x.pushUndo(); window.AVEditor.invalidate(); x.frame(); return; }
  if (t.matches('[data-seatface]')) { const b = x.ED.tl.backgrounds[sc.background]; const seats = b.seats.map((m, i) => (i === +t.dataset.seatface ? { ...m, face: t.value ? Number(t.value) : undefined } : m)); await saveSeats(sc, seats); return; } });
$('#edLib').addEventListener('toggle', (e) => { const d = e.target; if (d.dataset?.pfbox != null) { if (d.open) S.pfOpen = +d.dataset.pfbox; else if (S.pfOpen === +d.dataset.pfbox) S.pfOpen = null; } if (d.dataset?.sec === 'pc') S.pcOpen = d.open; if (d.dataset?.sec === 'pl') S.plOpen = d.open; }, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && X()?.ED?.seatMark) { X().ED.seatMark = false; msg(''); lib(); } });
function pfNextX(L, ty) { const w = PF_W[ty] || 0.6; const right = L.length ? Math.max(...L.map((f) => (Number(f.x) || 0) + ((PF_W[f.type] || 0.6) * (Number(f.scale) || 1)) / 2)) : -1.4 - w / 2 - 0.25; let nx = right + 0.25 + w / 2; if (nx > 4.5) nx = -2 + (L.length % 4) * 1.2; return Math.round(nx * 100) / 100; }
$('#edLib').addEventListener('click', async (e) => {
  const x = X(); if (!x?.ED) return; const E = x.ED; const sc = x.sceneAt(E.t);
  const p = e.target.closest('[data-person]'); if (p) { E.palChar = p.dataset.person; const r = p.getBoundingClientRect(); floatMenu(p.dataset.person, r.right + 6, r.top); lib(); return; }
  const f = e.target.closest('[data-filter]'); if (f) { S.filter = f.dataset.filter; lib(); return; }
  const al = e.target.closest('[data-addlib],[data-addstory]'); if (al) { const id = al.dataset.addlib || al.dataset.addstory; al.style.opacity = 0.5; await x.addPerson(id, sc); lib(); return; }
  const pfa = e.target.closest('[data-pfadd]'); if (pfa) { const L = (sc.picFurn ||= []); const ty = pfa.dataset.pfadd; L.push({ type: ty, x: pfNextX(L, ty), z: PF_SEATS[ty] ? 0 : -0.5, rot: 0, scale: 1 }); S.pfOpen = L.length - 1; x.ED.dirty = true; x.pushUndo(); saveLayout(sc); x.frame(); lib(); msg('🪑 Added — drag it in the preview to place it'); return; }
  const ptp = e.target.closest('[data-pftpl]'); if (ptp) { const n = roomTpl(sc, ptp.dataset.pftpl); S.pfOpen = null; const wasKeep = sc.picKeep; sc.picKeep = false; x.ED.dirty = true; x.pushUndo(); saveLayout(sc); if (wasKeep !== false) await window.__EDX.setBg(sc.picBg, sc); else x.frame(); lib(); msg(`${ROOM_TPL[ptp.dataset.pftpl][0]} placed — ${n} seat(s) taken. Drag pieces to match the picture`); return; }
  if (e.target.closest('[data-susave]')) { const nm = (prompt('Name for this scene setup (e.g. "Sharma ji drawing room")', `Scene ${sc.index + 1} setup`) || '').trim(); if (!nm) return; const all = getSetups(); all[nm] = grabSetup(sc); S.suPick = nm; try { localStorage.setItem(SKEY, JSON.stringify(all)); } catch {} S.suOpen = true; lib(); msg(`📋 Saved "${nm}" — open any project, Background step, and press "Use here"`); return; }
  if (e.target.closest('[data-suuse]')) { const nm = document.querySelector('[data-supick]')?.value; const o = getSetups()[nm]; if (!o) return; S.suPick = nm; await useSetup(sc, o); S.suOpen = true; lib(); msg(`📋 "${nm}" used on scene ${sc.index + 1}`); return; }
  if (e.target.closest('[data-sudel]')) { const nm = document.querySelector('[data-supick]')?.value; const all = getSetups(); if (!nm || !all[nm] || !confirm(`Delete the setup "${nm}"?`)) return; delete all[nm]; try { localStorage.setItem(SKEY, JSON.stringify(all)); } catch {} S.suOpen = true; lib(); return; }
  const pfau = e.target.closest('[data-pfauto]'); if (pfau) { autoSeats(sc); S.pfOpen = null; const wasKeep = sc.picKeep; sc.picKeep = false; x.ED.dirty = true; x.pushUndo(); saveLayout(sc); if (wasKeep !== false) await window.__EDX.setBg(sc.picBg, sc); else x.frame(); lib(); msg(`🪄 ${sc.cast.length} seat(s) placed — drag them to match the picture`); return; }
  if (e.target.closest('[data-pfclear]')) { delete sc.picFurn; S.pfOpen = null; x.ED.dirty = true; x.pushUndo(); saveLayout(sc); x.frame(); lib(); return; }
  if (e.target.closest('[data-pcreset]')) { delete sc.picCam; x.ED.dirty = true; x.pushUndo(); saveLayout(sc); x.frame(); S.pcOpen = true; lib(); return; }
  const pcp = e.target.closest('[data-pfcopy]'); if (pcp) { const o = { picFurn: sc.picFurn || [], picCam: sc.picCam || null, picLight: sc.picLight || null, picKeep: sc.picKeep ?? null }; let n = 0; for (const s2 of E.tl.scenes) { if (s2 === sc) continue; if (pcp.dataset.pfcopy === 'same' && s2.picBg !== sc.picBg) continue; s2.picBg = sc.picBg; applyLayout(s2, o); n++; } x.ED.dirty = true; x.pushUndo(); await window.__EDX.setBg(sc.picBg, sc); lib(); msg(`📋 Copied to ${n} scene(s)`); return; }
  if (e.target.closest('[data-seatmark]')) { E.seatMark = !E.seatMark; const w = document.querySelector('#edWide'); lib(); msg(E.seatMark ? '👆 Click in the preview where the feet go when sitting (Esc = cancel)' : ''); return; }
  const sdel = e.target.closest('[data-seatdel]'); if (sdel) { const i = +sdel.dataset.seatdel; const b = E.tl.backgrounds[sc.background]; const P = E.tl.edits?.pos?.[sc.index] || {}; for (const id of Object.keys(P)) { if (P[id]?.seat === i) delete P[id].seat; else if (P[id]?.seat > i) P[id].seat--; } await saveSeats(sc, b.seats.filter((_, k) => k !== i)); return; }
  const pfd = e.target.closest('[data-pfdel]'); if (pfd) { e.preventDefault(); sc.picFurn.splice(+pfd.dataset.pfdel, 1); if (!sc.picFurn.length) delete sc.picFurn; S.pfOpen = null; x.ED.dirty = true; x.pushUndo(); saveLayout(sc); x.frame(); lib(); return; }
  const pfc = e.target.closest('[data-pfdup]'); if (pfc) { e.preventDefault(); const f = sc.picFurn[+pfc.dataset.pfdup]; const c = { ...f, x: Math.min(5, (Number(f.x) || 0) + (PF_W[f.type] || 0.9) * (Number(f.scale) || 1) + 0.2) }; for (const k of Object.keys(c)) if (/^who/.test(k)) delete c[k]; sc.picFurn.push(c); S.pfOpen = sc.picFurn.length - 1; x.ED.dirty = true; x.pushUndo(); saveLayout(sc); x.frame(); lib(); return; }
  const pa = e.target.closest('[data-picall]'); if (pa) { if (pa.checked) sc.picKeep = 'all'; else delete sc.picKeep; x.ED.dirty = true; x.pushUndo(); await window.__EDX.setBg(sc.picBg, sc); lib(); return; }
  const pk = e.target.closest('[data-pickeep]'); if (pk) { if (pk.checked) delete sc.picKeep; else sc.picKeep = false; x.ED.dirty = true; x.pushUndo(); await window.__EDX.setBg(sc.picBg, sc); lib(); return; }
  const rb = e.target.closest('[data-roomb]'); if (rb) { const cur = x.is3D() ? sc.picBg : sc.background; const old = rb.dataset.roomb === 'edit' ? (x.ED.backgrounds || []).find((b) => b.id === cur) : null;
    window.AVRoomBuilder?.open({ edit: old, onSave: async (b) => { const L = (x.ED.backgrounds ||= []); const i = L.findIndex((q) => q.id === b.id); if (i >= 0) L[i] = b; else L.unshift(b); if (b.twin && !L.some((q) => q.id === b.twin)) { const t = (await window.api.call('bg:list')).list.find((q) => q.id === b.twin); if (t) L.push(t); } msg('🧱 Room saved — putting it in this scene…'); await x.setBg(b.id, sc); msg(`🧱 "${b.name}" is the background of scene ${sc.index + 1} (${(b.seats || []).filter((q) => q.type === 'seat').length} seat(s) marked)`); lib(); } }); return; }
  const tw = e.target.closest('[data-bgtwin]'); if (tw) { const twb = (x.ED.backgrounds || []).find((b) => b.id === tw.dataset.bgtwin); await x.setBg(tw.dataset.bgtwin, sc); msg((twb?.time ? twb.time === 'night' : /_night$/.test(tw.dataset.bgtwin)) ? '🌙 Night version' : '☀️ Day version'); lib(); return; }
  const dc = e.target.closest('[data-decor]'); if (dc) { const E2 = x.ED.tl; E2.edits ||= {}; (E2.edits.decor ||= {})[sc.index] = dc.dataset.decor; x.ED.dirty = true; x.pushUndo(); window.AVEditor.invalidate(); x.frame(); msg(dc.dataset.decor === 'none' ? 'No decoration' : `🎉 Scene ${sc.index + 1}: ${dc.textContent}`); lib(); return; }
  const fo = e.target.closest('[data-folk]'); if (fo) { const E2 = x.ED.tl; E2.edits ||= {}; const k = fo.dataset.folk; (E2.edits.folk ||= {})[sc.index] = k === 'none' ? { kind: 'none' } : { kind: k, n: FOLK_N[k] || 10 }; x.ED.dirty = true; x.pushUndo(); window.AVEditor.invalidate(); x.frame(); msg(k === 'none' ? 'No crowd' : `👥 Scene ${sc.index + 1}: ${fo.textContent}`); lib(); return; }
  const mt = e.target.closest('[data-bgmktwin]'); if (mt) { const me = (x.ED.backgrounds || []).find((b) => b.id === mt.dataset.bgmktwin); if (!me) return; msg('Drawing the other copy of this room…'); try { const t = await window.AVRoomBuilder.makeTwin(me); me.twin = t.id; (x.ED.backgrounds ||= []).unshift(t); await x.setBg(t.id, sc); msg(t.time === 'night' ? '🌙 Night copy made and put in this scene' : '☀️ Day copy made and put in this scene'); } catch (er) { msg('Could not make it: ' + (er.message || er)); } lib(); return; }
  if (e.target.closest('[data-bg3d]')) { msg('Back to the 3D room…'); await x.setBg(null, sc); msg(`🧊 Scene ${sc.index + 1}: 3D room`); lib(); return; }
  const b = e.target.closest('[data-bg]'); if (b) { msg('Changing the background…'); let back = false; if (x.is3D() && !sc.picFurn && !sc.picCam) { const o = loadLayout(b.dataset.bg); if (o) { applyLayout(sc, o); back = true; } } await x.setBg(b.dataset.bg, sc); if (back) { msg(`🏞 Scene ${sc.index + 1}: new background — your saved furniture for this picture is back`); lib(); return; } msg(`🏞 Scene ${sc.index + 1}: new background`); lib(); return; }
  const l = e.target.closest('[data-line]'); if (l) { const ln = E.tl.lines[+l.dataset.line]; E.sel = 'line:' + l.dataset.line; E.tab = 'edit'; x.seek(ln.start + 0.05); x.drawAll(); return; }
  const fx = e.target.closest('[data-fx]'); if (fx) { x.addFx(fx.dataset.fx); return; }
  const mu = e.target.closest('[data-mus]'); if (mu) { x.addMusic(mu.dataset.mus); return; }
  const a = e.target.closest('[data-act]'); if (!a) return; const k = a.dataset.act;
  if (k === 'charai') window.AVCharMaker?.(); else if (k === 'char3d') window.AVChar3D?.();
  else if (k === 'addline') x.addLineAt(E.t, E.palChar);
  else if (k === 'linelist') openLineList();
  else if (k === 'sub') x.addSub();
  else if (k === 'subson') { const ed_ = (E.tl.edits ||= {}); ed_.subsOn = ed_.subsOn === false ? undefined : false; x.changed(); x.drawAll(); lib(); msg(ed_.subsOn === false ? '🚫 Subtitles off for this video' : '✅ Subtitles on'); }
  else if (k === 'blur') { const L = ((E.tl.edits ||= {}).life ||= {}); L.dof = (L.dof ?? 1) ? 0 : 1; x.changed(); window.AVEditor.invalidate?.(); x.frame(); lib(); msg(L.dof ? '🔍 Background blur on close shots: ON' : '🔍 Background blur: OFF — backgrounds stay sharp'); }
  else if (k === 'trans') { const sc2 = E.tl.scenes[Math.max(1, sc.index)] || E.tl.scenes[1]; if (!sc2) msg('There is only one scene.'); else { E.sel = 'trans:' + sc2.index; E.tab = 'edit'; x.drawAll(); } }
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
// v1.54.55 day <-> night twin of a background (id / id_night)
function nightTwin(E, cur) { if (!cur) return null; const has = (id) => (E.backgrounds || []).some((b) => b.id === id); const me = (E.backgrounds || []).find((b) => b.id === cur); if (me?.twin && has(me.twin)) return me.twin; const tw = /_night$/.test(cur) ? cur.replace(/_night$/, '') : cur + '_night'; return has(tw) ? tw : null; }
function dayNight(E, cur) { const tw = nightTwin(E, cur); const me = cur && (E.backgrounds || []).find((b) => b.id === cur); if (!tw && me?.builder) return `<button class="bigbtn" data-bgmktwin="${esc(cur)}"><span>${me.builder.night ? '☀️' : '🌙'}</span><div><b>${me.builder.night ? 'Make a day copy' : 'Make a night copy'}</b><small>the same room ${me.builder.night ? 'in daylight' : 'at night — moon, stars, lamps glow'}; night scenes use it by themselves</small></div></button>`; if (!tw) return ''; const twb = (E.backgrounds || []).find((b) => b.id === tw); const toN = twb?.time ? twb.time === 'night' : /_night$/.test(tw); return `<button class="bigbtn" data-bgtwin="${esc(tw)}"><span>${toN ? '🌙' : '☀️'}</span><div><b>${toN ? 'Make it night' : 'Make it day'}</b><small>same place — ${toN ? 'moon, stars, lights on' : 'sun, clouds, daylight'}</small></div></button>`; }
// v1.54.56 chalk room builder (no AI): make a new room, or edit one made with it
// v1.54.59 one click: festival decor + a chalk crowd in the back of this scene (any background)
const FOLK_N = { guests: 12, class: 10, bazaar: 9, watch: 8 };
function dressBtns(E, sc) { const C = window.AVChalk || {}; const D = C.DECOR || {}, F = C.FOLK || {}; const d = E.tl.edits?.decor?.[sc.index] ?? sc.decor ?? 'none', f = E.tl.edits?.folk?.[sc.index]?.kind || 'none';
  const chip = (attr, k, l, on) => `<button type="button" ${attr}="${k}" style="padding:4px 8px;${on ? 'outline:2px solid #ffd54a' : ''}">${l}</button>`;
  return `<div class="small" style="margin:10px 0 4px"><b>🎉 Decorate this scene</b> <span class="muted">toran, diyas, lights, balloons… on top of the background</span></div><div style="display:flex;flex-wrap:wrap;gap:4px">${[['none', 'None'], ...Object.entries(D)].map(([k, l]) => chip('data-decor', k, l, d === k)).join('')}</div>
    <div class="small" style="margin:10px 0 4px"><b>👥 Chalk crowd in the back</b> <span class="muted">drawn in chalk, they clap / dance / walk</span></div><div style="display:flex;flex-wrap:wrap;gap:4px">${[['none', 'None'], ...Object.entries(F)].map(([k, l]) => chip('data-folk', k, l, f === k)).join('')}</div>`; }
function roomBtns(E, cur) { const b = cur && (E.backgrounds || []).find((x) => x.id === cur); return `<button class="bigbtn" data-roomb="new"><span>🧱</span><div><b>Build a chalk room</b><small>wall colour, window, door, sofa, TV, almari… drag them — seats are set by themselves (no AI)</small></div></button>` + (b?.builder ? `<button class="bigbtn" data-roomb="edit"><span>✏️</span><div><b>Edit this room</b><small>move / add / remove things in "${esc(b.name || b.id)}"</small></div></button>` : ''); }
function stepSide() { const x = X(); const E = x?.ED; if (!E) return; const k = STEPS[S.step][0]; if (k === 'bgs' || k === 'chars') { E.sel = null; E.tab = 'edit'; x.drawSide(); } if (k === 'make') { E.tab = 'doc'; x.drawSide(); } }

// ---------- floating menu on a person ----------
function closeFloat() { $('#edFloat')?.remove(); }
function floatMenu(id, cx, cy) {
  const x = X(); const E = x.ED; const sc = x.sceneAt(E.t); if (!sc.cast.includes(id)) { msg(`${x.chName(id)} is not in this scene.`); return; } closeFloat(); E.palChar = id;
  const d = document.createElement('div'); d.id = 'edFloat';
  const mvOk = !E.tl.flat && (window.AVMoves?.list() || []).length; const items = [...(mvOk ? [['move', '🎬', 'What they do now (stand, talk, sit…)']] : []), ['cam', '📷', 'Face the camera'], ['body', '🧍', 'Body language (sliders)'], ['walk', '🚶', 'Walk to…'], ['run', '🏃', 'Run to…'], ['spin', '🔄', 'Turn 360°'], ['back', '🔙', 'Turn around'], ['pose', '🤸', 'Pose / action'], ['face', '😀', 'Face & look'], ['hold', '✋', 'Hold a thing'], ['flip', '↔', 'Face the other way'], ['far', '⬆', 'Farther back'], ['near', '⬇', 'Closer'], ['line', '💬', 'Dialogue'], ['path', '🛤', 'Walk a path…'], ['in', '🚪', 'Comes in'], ['copy', '⧉', 'Same place next scene'], ['edit', '✏️', 'All settings'], ['hide', '🙈', 'Hide in this scene']];
  d.innerHTML = `<div class="fh">${avatar(id, x.chName(id))}<b>${esc(x.chName(id))}</b><span class="small muted">at ${x.fmt(E.t)}</span><button data-f="x" title="close">✕</button></div><div class="fg">${items.map(([k, ic, l]) => `<button data-f="${k}"${k === 'hide' ? ' class="danger"' : ''}><span>${ic}</span>${l}</button>`).join('')}</div>`;
  document.body.appendChild(d); const W = d.offsetWidth, H = d.offsetHeight; d.style.left = Math.max(8, Math.min(innerWidth - W - 8, cx)) + 'px'; d.style.top = Math.max(8, Math.min(innerHeight - H - 8, cy)) + 'px';
  d.onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; const k = b.dataset.f; closeFloat(); if (k !== 'x') act(k, id); };
}
// v1.51 quick moves for a 3D person at the playhead — as many as you like in one scene (each is a block on their row)
const QUICK = [['idle', '🧍 Stand straight'], ['talk-with-gestures', '🗣 Talk with hands'], ['talk', '💬 Talk (calm)'], ['wave', '👋 Wave'], ['handshake', '🤝 Handshake'], ['sit-down-chair', '🪑 Sit down'], ['sit-idle-chair', '🪑 Sitting'], ['stand-up-chair', '⬆ Stand up'], ['phone-call', '📱 Phone call'], ['texting', '📲 Texting'], ['clap', '👏 Clap'], ['point', '👉 Point'], ['thumbs-up', '👍 Thumbs up'], ['laugh', '😂 Laugh'], ['cry', '😢 Cry'], ['look-around', '👀 Look around'], ['bow', '🙇 Bow'], ['cheer', '🙌 Cheer'], ['lean-on-wall', '🧱 Lean on wall'], ['fighting-stance', '🥊 Fight stance'], ['lie-down', '🛌 Lie down'], ['sleep', '😴 Sleep'], ['dance-groove', '💃 Dance']];
function moveMenu(id) { const x = X(); const E = x.ED; const P = (window.AVMoves?.list() || [])[0]; if (!P) return; const has = new Set(P.clips.map((c) => c.id)); closeFloat(); const d = document.createElement('div'); d.id = 'edFloat'; d.classList.add('mvq');
  d.innerHTML = `<div class="fh">${avatar(id, x.chName(id))}<b>${esc(x.chName(id))}</b><span class="small muted">from ${x.fmt(E.t)}</span><button data-f="x" title="close">✕</button></div><input class="lsearch" id="mvqQ" placeholder="🔍 Search all ${P.clips.length} moves (jump, punch, car…)"><div class="fg" id="mvqL">${QUICK.filter(([k]) => has.has(k)).map(([k, l]) => `<button data-mq="${k}">${l}</button>`).join('')}</div><div class="small muted" style="padding:4px 8px">Adds a block on ${esc(x.chName(id))}'s row at the playhead — drag it, stretch it, add more. Handshake / punch: pick the other person on the right.</div>`;
  document.body.appendChild(d); d.style.left = Math.max(8, innerWidth / 2 - d.offsetWidth / 2) + 'px'; d.style.top = Math.max(8, innerHeight / 2 - d.offsetHeight / 2) + 'px';
  const q = d.querySelector('#mvqQ'); q.focus(); q.oninput = () => { const v = q.value.trim().toLowerCase(); d.querySelector('#mvqL').innerHTML = (v ? P.clips.filter((c) => c.name.toLowerCase().includes(v)).slice(0, 40).map((c) => [c.id, '🎬 ' + c.name]) : QUICK.filter(([k]) => has.has(k))).map(([k, l]) => `<button data-mq="${k}">${esc(l)}</button>`).join('') || '<span class="small muted">No match</span>'; };
  d.onclick = (e) => { if (e.target.closest('[data-f="x"]')) { closeFloat(); return; } const b = e.target.closest('[data-mq]'); if (!b) return; closeFloat(); E.dropChar = id; try { const c = P.clips.find((z) => z.id === b.dataset.mq); x.addItem({ type: 'act', name: 'mv:' + P.pack + '/' + b.dataset.mq, dur: c ? (c.loop ? 4 : c.dur) : 2.5 }, E.t); } finally { E.dropChar = null; } msg(`🎬 ${x.chName(id)}: ${b.textContent} from ${x.fmt(E.t)} — move the playhead and add the next one`); }; }
function act(k, id) { if (k === 'move') { moveMenu(id); return; }
  if (k === 'cam' || k === 'body') { const x = X(); const E = x.ED; const sc = x.sceneAt(E.t); const at = +Math.max(0, E.t - sc.start).toFixed(2); const dur = k === 'cam' ? Math.max(0.5, +(sc.end - E.t).toFixed(2)) : 3; /* v1.52 a pose block at the playhead — as many as you like */
    (x.ed().poses ||= []).push({ scene: sc.index, char: id, at, dur, label: k === 'cam' ? 'Face the camera' : 'Body language', rot: 0 }); E.sel = 'pose:' + (x.ed().poses.length - 1); E.tab = 'edit'; x.changed(); x.drawAll();
    msg(k === 'cam' ? `📷 ${x.chName(id)} faces the camera from ${x.fmt(E.t)} to the scene end — slide "Body turn" on the right to turn left / right` : `🧍 ${x.chName(id)}: use the sliders on the right (body turn, head, lean, arms, crouch). Move the playhead and add another for the next change.`); return; }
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
window.AVShell = { lib: () => lib(), opened() { const E = X().ED; E.view = S.view || 'person'; $('#edView').value = E.view; $('#edTitle').innerHTML = `<span class="dimtag">${X().is3D() || !E.tl.flat ? '3D' : '2D'}</span>${esc(E.tl.story?.title || E.tl.title || 'My video')}`; lastSi = -1; S.q = ''; drawSteps(); lib(); X().drawTracks(); },
  tick() { const E = X()?.ED; if (!E) return; const si = X().sceneAt(E.t).index; if (si !== lastSi) { lastSi = si; if (['chars', 'bgs', 'voice', 'acting', 'objects'].includes(S.cat)) lib(); } }, openCat };
window.__shell = () => ({ cat: S.cat, step: S.step, float: !!$('#edFloat'), floatBtns: document.querySelectorAll('#edFloat .fg button').length, libCards: document.querySelectorAll('#edLib .pcard, #edLib .bgc, #edLib .chip.pal, #edLib .lrow, #edLib .bigbtn').length, personRows: document.querySelectorAll('#edTracks .edtrk.person').length, view: X()?.ED?.view });

// ---------- v1.44: 📋 many dialogue lines with times ----------
const DL = document.createElement('div'); DL.id = 'dlModal'; DL.className = 'modal'; DL.hidden = true;
DL.innerHTML = `<div class="card wide dlm"><div class="qhead"><div><b>📋 Dialogue with times</b><div class="small muted">One line each: <code>time  Name: words</code>. The voice is made for every line and the person's lips move with it — they stay where they are.</div></div><div class="btns"><button id="dlClose" class="ghost">✕ Close</button></div></div>
  <div class="dlgrid"><div><textarea id="dlText" rows="12" placeholder="1:03 Ravi: Aaj meeting me sab aa gaye?\n1:10 Meena: Haan, bas Sunil late hai.\n1:16 Sunil (worried): Sorry sorry, traffic tha!\n1:22 Boss (angry): Chalo shuru karte hain."></textarea>
    <label class="check"><input type="checkbox" id="dlWide" checked> Keep the camera wide (everyone in the picture, no close-ups)</label>
    <div class="btns"><button id="dlAt" class="ghost" type="button">⏱ Insert the playhead time</button><button id="dlGo" class="primary" type="button">💬 Add all lines</button></div><div id="dlMsg" class="small"></div></div>
  <div><div class="small"><b>People</b> <span class="muted">(click a name to add it)</span></div><div id="dlPeople" class="dlpeople"></div><div class="small"><b>Check</b></div><div id="dlCheck" class="dlcheck"></div>
    <div class="small muted">Time: <code>1:03</code>, <code>1:03.5</code>, <code>0:01:03</code> or <code>63s</code>. Feeling (optional): <code>Ravi (happy): …</code> — happy, sad, angry, surprised, scared, worried, tired. If someone is still talking at that time, the next line starts right after.</div></div></div></div>`;
document.body.appendChild(DL);
const dlPeople = () => { const x = X(); const ch = (x?.ED?.tl?.story?.characters || []).filter((c) => !c.hidden && c.id !== 'narrator'); const seen = {}; return [...ch.map((c) => { const n = x.chName(c.id); seen[n] = (seen[n] || 0) + 1; return { id: c.id, name: seen[n] > 1 ? `${n} ${seen[n]}` : n }; }), { id: 'narrator', name: 'Narrator' }]; };
const tsec = (s) => { s = s.trim().replace(/s$/i, ''); if (/^\d+(\.\d+)?$/.test(s)) return +s; const p = s.split(':').map(Number); if (p.some((n) => !Number.isFinite(n))) return NaN; return p.reduce((a, n) => a * 60 + n, 0); };
function dlParse(txt) { const P = dlPeople(); const norm = (s) => s.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, '');
  const find = (n) => { const k = norm(n); if (!k) return null; return P.find((p) => norm(p.name) === k || norm(p.id) === k) || P.find((p) => norm(p.name).startsWith(k) || norm(p.name.split(/\s+/)[0]) === k) || null; };
  return txt.split(/\n/).map((raw, i) => { const line = raw.trim(); if (!line) return null; const m = line.match(/^\[?((?:\d+:)?\d+:\d+(?:\.\d+)?|\d+(?:\.\d+)?s?)\]?\s*[-|,.]?\s*([^:：]+?)\s*(?:\(([a-z]+)\))?\s*[:：]\s*(.+)$/i);
    if (!m) return { n: i + 1, raw: line, err: 'Write it like:  1:03 Ravi: words' };
    const at = tsec(m[1]), who = find(m[2]), emo = (m[3] || '').toLowerCase(); if (!Number.isFinite(at)) return { n: i + 1, raw: line, err: 'Time not clear' };
    if (!who) return { n: i + 1, raw: line, err: `No person called "${m[2].trim()}" in this video` };
    return { n: i + 1, at, char: who.id, name: who.name, emotion: EMOS_.includes(emo) ? emo : 'neutral', text: m[4].trim() }; }).filter(Boolean); }
const EMOS_ = ['happy', 'sad', 'angry', 'surprised', 'scared', 'worried', 'tired', 'neutral'];
function dlCheck() { const x = X(); const L = dlParse($('#dlText').value); const dur = x?.ED?.tl?.duration || 0;
  $('#dlCheck').innerHTML = L.map((l) => l.err ? `<div class="bad">Line ${l.n}: ⚠ ${esc(l.err)}</div>` : `<div><b>${x.fmt(l.at)}</b> <span style="color:${colorOf(l.char)}">${esc(l.name)}</span>${l.emotion !== 'neutral' ? ' · ' + l.emotion : ''} — ${esc(l.text.slice(0, 60))}${l.at > dur ? ' <i class="bad">(after the end — goes at the end)</i>' : ''}</div>`).join('') || '<div class="small muted">Nothing yet.</div>';
  return L; }
function openLineList() { DL.hidden = false; $('#dlPeople').innerHTML = dlPeople().map((p) => `<button type="button" class="chip" data-dlp="${esc(p.name)}" style="border-color:${colorOf(p.id)}">${esc(p.name)}</button>`).join(''); dlCheck(); $('#dlText').focus(); }
const dlIns = (s) => { const ta = $('#dlText'); const a = ta.selectionStart ?? ta.value.length; ta.value = ta.value.slice(0, a) + s + ta.value.slice(ta.selectionEnd ?? a); ta.selectionStart = ta.selectionEnd = a + s.length; ta.focus(); dlCheck(); };
DL.addEventListener('input', (e) => { if (e.target.id === 'dlText') dlCheck(); });
DL.addEventListener('click', async (e) => { const x = X();
  if (e.target.closest('#dlClose')) { DL.hidden = true; return; }
  const p = e.target.closest('[data-dlp]'); if (p) { dlIns(p.dataset.dlp + ': '); return; }
  if (e.target.closest('#dlAt')) { const ta = $('#dlText'); const a = ta.selectionStart ?? ta.value.length; dlIns((a && ta.value[a - 1] !== '\n' ? '\n' : '') + x.fmt(x.ED.t).replace(/^0(\d:)/, '$1') + ' '); return; }
  if (e.target.closest('#dlGo')) { const L = dlCheck(); const bad = L.filter((l) => l.err); if (bad.length) { $('#dlMsg').textContent = `⚠ Fix ${bad.length} line${bad.length > 1 ? 's' : ''} first (see Check).`; return; } if (!L.length) { $('#dlMsg').textContent = 'Type at least one line.'; return; }
    const b = $('#dlGo'); b.disabled = true; $('#dlMsg').textContent = `Making ${L.length} voices… (a few seconds per line)`;
    try { const got = await x.addLinesBatch(L, $('#dlWide').checked); if (got) { $('#dlMsg').innerHTML = '✓ Added: ' + got.map((g) => `${esc(g.name)} ${x.fmt(g.start ?? g.at)}`).join(' · '); $('#dlText').value = ''; dlCheck(); lib(); } else $('#dlMsg').textContent = '⚠ Could not add the lines.'; }
    catch (err) { $('#dlMsg').textContent = '⚠ ' + String(err.message || err); } finally { b.disabled = false; } } });
window.__dl = { parse: dlParse, open: openLineList };
