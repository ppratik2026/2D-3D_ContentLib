// Timeline editor (before the render): live preview, drag people, walks, seats, background zoom / swap,
// camera per moment, dialogue text + mute, music / effects / voice levels, your own music. Then "Render video".
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmt = (s) => { s = Math.max(0, s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return `${h ? h + ':' + String(m).padStart(2, '0') : m}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s % 1) * 10)}`; };
const parseT = (v) => { const p = String(v).trim().split(':').map(Number); if (p.some(isNaN)) return null; return p.reduce((a, x) => a * 60 + x, 0); };
let PX = 44; // timeline pixels per second (zoom)
const SHOT_GROUPS = {
  'Size': { wide: 'Wide (whole place)', static: 'Static (locked, no movement)', full: 'Full body', medium: 'Medium (waist up)', speaker: 'Speaker', two: 'Two-shot (2 people)', cu: 'Close-up', ecu: 'Extreme close-up (eyes)', react: 'Reaction close-up', hands: 'Hands', vehicle: 'Vehicle' },
  'Look': { silhouette: 'Silhouette (dark shape, sunset)', mirror: 'Mirror / reflection shot', window: 'Through the window (frame in frame)' },
  'Angle': { low: 'Low angle (looks strong)', high: 'High angle (looks small)', top_down: 'Top down (straight from above)', ots: 'Over the shoulder (OTS)', pov: 'POV (through their eyes)', selfie: 'Selfie (phone at arm\'s length)', dutch: 'Dutch tilt (tension)' },
  'Movement': { pan: 'Pan (turn left / right)', tilt_up: 'Tilt up (feet → face)', tilt_down: 'Tilt down (face → feet)', push: 'Push in / Dolly in', pull: 'Pull out / Dolly out', follow: 'Tracking (follow)', side_tracking: 'Side tracking', reverse_tracking: 'Reverse tracking (camera walks backwards in front)', s_curve: 'S-curve tracking', truck: 'Truck (slide sideways)', arc: 'Arc (half circle)', orbit: 'Orbit (circle around)', crane_up: 'Crane up (rise above)', crane_down: 'Crane down', handheld: 'Handheld (shaky, live)' },
  'Special': { snap_zoom_out: 'Snap zoom out (very fast zoom out)', yoyo: 'Yo-yo zoom (in → out)', focus_pull: 'Focus pull (from one person to the other)', split_diopter: 'Split diopter (near + far both sharp)', insert: 'Insert shot (hands / phone / object close-up)', crash_zoom: 'Crash zoom (very fast zoom in)', dolly_zoom: 'Dolly zoom (vertigo effect)', whip_pan: 'Whip pan (fast blur swing)', rack_focus: 'Rack focus (blur → sharp)', spiral: 'Spiral move (zoom + turn)', bullet_time: 'Bullet time (slow half circle)', fpv: 'FPV drone (fast fly-in)', aerial_orbit: 'Aerial orbit (drone circle)', top: 'Top view' } };
const SHOTS = Object.assign({}, ...Object.values(SHOT_GROUPS));
let ED = null; // { id, tl, bgs, moods, audio, t, playing, sel, dirty, tab }
const ACTS = { 'Gestures': ['wave', 'nod', 'laugh', 'point', 'think', 'shock', 'cry', 'angry', 'clap', 'namaste', 'salute', 'hands_up', 'cower', 'look_around', 'shiver', 'pray', 'dance'], 'With things': ['phone', 'scroll_phone', 'drink', 'sip', 'read', 'write', 'examine', 'torch', 'type', 'eat', 'cook', 'sweep'], 'Body': ['sit', 'stand', 'lie', 'sleep', 'faint', 'enter', 'exit', 'run_exit'] };
const TXT_SAMPLE = { lower_third: ['Coach Rathore', 'National Coach'], title: ['Aasman Ki Udaan', 'Ek kahani junoon ki'], chapter: ['Ek Naya Din', 'Chapter 1'], location: ['City Stadium, Mumbai', '6:00 AM'], news: ['Star runner Kabir ka accident, haalat gambhir', 'BREAKING NEWS'],
  comic: ['BOOM!', ''], neon: ['Love', ''], note: ['Kal 6 baje practice!', ''], quote: ['Haar mat maanna, kabhi nahi.', 'Coach Rathore'], digital: ['10.8 SEC', 'Personal best'], kinetic: ['Gold toh bas shuruat hai', ''], glitch: ['ERROR', ''], sticker: ['😂 LOL', ''], caption: ['Kuch din baad…', ''],
  hindi: ['आसमान की उड़ान', ''], sports: ['Kabir', '10.8 s'], outline: ['YE KAISE HUA?!', ''], thought: ['Ab kya karun?', ''] };
const EMOS = ['happy', 'sad', 'angry', 'surprised', 'scared', 'worried', 'tired', 'neutral'];
const GEN_SFX = ['door', 'knock', 'thud', 'whoosh', 'sting', 'slap', 'boom', 'bark', 'meow', 'cheer', 'clank', 'gavel', 'click', 'screech', 'brake', 'cardoor', 'heartbeat', 'step', 'thunder', 'bell'];
const TRANS = { fade: 'Fade through black', white: 'White flash', wipe: 'Wipe', cut: 'Hard cut', match: 'Match cut (same framing)', whip: 'Whip transition (fast swing)', zoom: 'Zoom transition (punch through)', glitch: 'Glitch transition' };

const audio = new Audio();
const T = () => ED.t;
const sceneAt = (t) => { let s = ED.tl.scenes[0]; for (const sc of ED.tl.scenes) if (t >= sc.start - 0.001) s = sc; return s; };
const ed = () => (ED.tl.edits ||= {});
const chName = (id) => ED.tl.story.characters.find((c) => c.id === id)?.name || id;
const visChars = (sc) => (sc.cast || []).filter((id) => id !== 'narrator' && ED.tl.story.characters.some((c) => c.id === id && !c.hidden));

export async function openEditor(id) {
  $('#edModal').hidden = false; $('#edMsg').textContent = 'Loading…';
  const d = await api.call('editor:get', id); ED = { id, ...d, t: 0, playing: false, sel: null, loop: null, tab: 'edit', sounds: await api.call('sounds:list').catch(() => []), tpls: await api.call('tpl:list').catch(() => []), issues: null }; audio.src = d.audio;
  $('#edScene').innerHTML = ED.tl.scenes.map((sc) => `<option value="${sc.index}">Scene ${sc.index + 1} · ${fmt(sc.start).replace(/\.\d$/, '')} · ${esc((sc.summary || '').slice(0, 40))}</option>`).join('');
  { const E_ = ed(); if (!E_.textsTaken) { E_.texts = [...(ED.tl.texts || []).map((x) => ({ ...x })), ...(E_.texts || [])]; E_.textsTaken = true; } if (!E_.posesTaken) { E_.poses = [...(ED.tl.poses || []).map((x) => JSON.parse(JSON.stringify(x))), ...(E_.poses || [])]; E_.posesTaken = true; } }
  ED.undo = []; ED.redo = []; ED.last = snapOf(); const w3 = is3D(); $('#edWide').closest('label').hidden = w3; if (w3) $('#edWide').checked = false;
  await reload(); drawAll(); $('#edMsg').textContent = w3 ? '3D style: camera, actions, faces, dialogue, sound and transitions can be edited (people are placed automatically).' : '';
}
async function reload() { $('#edMsg').textContent = 'Building the preview…'; await window.AVEditor.load($('#edGl'), $('#edOut'), ED.tl); $('#edMsg').textContent = ''; frame(); }
function frame() { if (!ED || !window.AVEditor.ready()) return; ED._ph = null; ED.tl._forceWide = $('#edWide').checked; window.AVEditor.frame(ED.t); $('#edTime').textContent = `${fmt(ED.t)} / ${fmt(ED.tl.duration)}`; $('#edScrub').value = ED.t; const si = sceneAt(ED.t).index; if (+$('#edScene').value !== si) $('#edScene').value = si; drawHead(); drawMarks(); drawPoseHandles(); }
const is3D = () => ED?.tl.mode !== 'stage';
const snapOf = () => JSON.stringify({ edits: ED.tl.edits || {}, mix: ED.tl.mix || {}, chars: ED.tl.story.characters, bgs: ED.tl.scenes.map((s) => s.background) });
function pushUndo() { const now = snapOf(); if (ED.last && ED.last !== now) { (ED.undo ||= []).push(ED.last); if (ED.undo.length > 100) ED.undo.shift(); ED.redo = []; } ED.last = now; }
function restore(json) { const o = JSON.parse(json); const before = snapOf(); const b0 = JSON.parse(before); ED.tl.edits = o.edits; ED.tl.mix = o.mix; ED.tl.story.characters = o.chars; ED.tl.scenes.forEach((s, i) => (s.background = o.bgs[i]));
  if (JSON.stringify(b0.mix) !== JSON.stringify(o.mix)) ED.audioDirty = true; ED.last = json; ED.dirty = true; window.AVEditor.invalidate(); ED.sel = null;
  if (JSON.stringify(b0.chars) !== JSON.stringify(o.chars) || b0.bgs.join() !== o.bgs.join()) reload(); else frame(); drawAll(); }
function undo() { if (!ED?.undo?.length) { $('#edMsg').textContent = 'Nothing to undo'; return; } (ED.redo ||= []).push(snapOf()); restore(ED.undo.pop()); $('#edMsg').textContent = `↶ Undone (${ED.undo.length} more)`; }
function redo() { if (!ED?.redo?.length) { $('#edMsg').textContent = 'Nothing to redo'; return; } (ED.undo ||= []).push(snapOf()); restore(ED.redo.pop()); $('#edMsg').textContent = '↷ Redone'; }
const changed = (rebuild) => { ED.dirty = true; pushUndo(); window.AVEditor.invalidate(); if (rebuild) reload(); else frame(); };

// ---------- transport ----------
function seek(t) { ED.t = Math.max(0, Math.min(ED.tl.duration - 0.01, t)); if (!ED.playing) audio.currentTime = ED.t; frame(); if (!ED.playing) drawSide(); }
function loop() { if (!ED?.playing) return; ED.t = audio.currentTime; if (ED.loop && ED.t >= ED.loop[1]) { audio.pause(); ED.playing = false; $('#edPlay').textContent = '▶ Play'; seek(ED.loop[0]); return; } frame(); requestAnimationFrame(loop); }
function play(from, to) { if (ED.playing) { audio.pause(); ED.playing = false; $('#edPlay').textContent = '▶ Play'; drawSide(); return; } ED.loop = to ? [from, to] : null; audio.currentTime = from ?? ED.t; audio.play(); ED.playing = true; $('#edPlay').textContent = '⏸ Pause'; requestAnimationFrame(loop); }
audio.onended = () => { ED.playing = false; $('#edPlay').textContent = '▶ Play'; };

// ---------- timeline tracks ----------
function drawAll() { drawTracks(); drawSide(); }
// only the part of the timeline on screen is drawn (a 2-hour film has thousands of blocks)
function drawTracks() { const tl = ED.tl; $('#edScrub').max = tl.duration; const W = Math.ceil(tl.duration * PX); const tr = $('#edTracks');
  const a = Math.max(0, (tr.scrollLeft - 400) / PX), b = (tr.scrollLeft + (tr.clientWidth || 900) + 400) / PX; const vis = (t0, t1) => t1 >= a && t0 <= b;
  const cams = [...tl.shots.map((s, i) => ({ ...s, i })), ...(ed().cams || []).map((s, i) => ({ ...s, i, mine: true }))].filter((s) => vis(s.t0, s.t1));
  const walks = (ed().walks || []).map((w, i) => ({ w, i, t0: tl.scenes[w.scene].start + w.at })).filter((x) => vis(x.t0, x.t0 + (x.w.dur || 2)));
  const step = PX >= 30 ? 1 : PX >= 12 ? 5 : 10, lab = PX >= 60 ? 1 : PX >= 30 ? 5 : PX >= 12 ? 10 : 30; let ticks = '';
  for (let t = Math.floor(a / step) * step; t <= Math.min(b, tl.duration); t += step) ticks += `<i class="tk${t % lab === 0 ? ' big' : ''}" style="left:${t * PX}px">${t % lab === 0 ? fmt(t).replace(/\.\d$/, '') : ''}</i>`;
  const muted = ed().mix?.mutedLines || tl.mix?.mutedLines || [];
  const poses = (ed().poses || []).map((x, i) => ({ sel: 'pose:' + i, t0: (tl.scenes[x.scene]?.start || 0) + (x.at || 0), dur: x.dur || 2, label: `🤸 ${chName(x.char)}: ${x.label || 'pose'}` })).filter((x) => vis(x.t0, x.t0 + x.dur));
  const txts = (ed().texts || []).map((x, i) => ({ sel: 'text:' + i, t0: (tl.scenes[x.scene]?.start || 0) + (x.at || 0), dur: x.dur || 3, label: `🔤 ${x.text}` })).filter((x) => vis(x.t0, x.t0 + x.dur));
  const acts = [...(ed().acts || []).map((x, i) => ({ sel: 'act:' + i, t0: tl.scenes[x.scene].start + x.at, dur: x.dur || 2, label: `${chName(x.char)}: ${x.name}` })), ...(ed().faces || []).map((x, i) => ({ sel: 'face:' + i, face: true, t0: tl.scenes[x.scene].start + x.at, dur: x.dur || 3, label: `${chName(x.char)}: ${x.emotion ? '🙂 ' + x.emotion : ''}${x.lookAt ? ' 👀 ' + chName(x.lookAt) : ''}` }))].filter((x) => vis(x.t0, x.t0 + x.dur));
  const sfx = (tl.mix?.sfxList || []).map((x, i) => ({ ...x, i })).filter((x) => vis(x.t, x.t + 2));
  tr.innerHTML = `<div class="edtrk ruler" style="width:${W}px">${ticks}</div>
    <div class="edtrk" style="width:${W}px"><span class="lab">Scenes</span>${tl.scenes.filter((sc) => vis(sc.start, sc.end)).map((sc) => `<div class="blk scene${sceneAt(ED.t) === sc ? ' on' : ''}" data-sel="scene:${sc.index}" style="left:${sc.start * PX}px;width:${(sc.end - sc.start) * PX}px">${sc.index + 1}. ${esc(sc.summary || '')}</div>`).join('')}</div>
    <div class="edtrk" style="width:${W}px"><span class="lab">Camera</span>${cams.map((s) => `<div class="blk cam${s.mine ? ' mine' : ''}${ED.sel === (s.mine ? 'mycam:' : 'cam:') + s.i ? ' sel' : ''}" data-sel="${s.mine ? 'mycam' : 'cam'}:${s.i}"${s.mine ? ` data-move="mycam:${s.i}"` : ''} style="left:${s.t0 * PX}px;width:${Math.max(4, (s.t1 - s.t0) * PX)}px" title="${esc(SHOTS[s.type] || s.type)}">${s.move === 'smooth' ? '↝ ' : s.move === 'cut' ? '✂ ' : ''}${esc(s.type)}${s.char ? ' ' + esc(chName(s.char)) : ''}${s.mine ? '<i class="rz"></i>' : ''}</div>`).join('')}</div>
    <div class="edtrk" style="width:${W}px"><span class="lab">Dialogue</span>${tl.lines.map((l, i) => [l, i]).filter(([l]) => vis(l.start, l.end)).map(([l, i]) => `<div class="blk line${muted.includes(l.id) ? ' muted' : ''}${ED.sel === 'line:' + i ? ' sel' : ''}" data-sel="line:${i}" style="left:${l.start * PX}px;width:${Math.max(4, (l.end - l.start) * PX)}px" title="${esc(l.hinglish)}">${esc(chName(l.char))}: ${esc(l.hinglish)}</div>`).join('')}</div>
    <div class="edtrk" style="width:${W}px"><span class="lab">Moves</span>${walks.map(({ w, i, t0 }) => `<div class="blk walk${ED.sel === 'walk:' + i ? ' sel' : ''}" data-sel="walk:${i}" data-move="walk:${i}" style="left:${t0 * PX}px;width:${Math.max(4, (w.dur || 2) * PX)}px">${w.key ? '📍 ' : ''}${esc(chName(w.char))} →<i class="rz"></i></div>`).join('')}</div>
    <div class="edtrk drop" data-drop="act" style="width:${W}px"><span class="lab">Actions</span>${acts.filter((x) => !x.face).map((x) => `<div class="blk act${x.face ? ' face' : ''}${ED.sel === x.sel ? ' sel' : ''}" data-sel="${x.sel}" data-move="${x.sel}" style="left:${x.t0 * PX}px;width:${Math.max(4, x.dur * PX)}px" title="${esc(x.label)}">${esc(x.label)}<i class="rz"></i></div>`).join('')}</div>
    <div class="edtrk drop" data-drop="face" style="width:${W}px"><span class="lab">Faces / looks</span>${acts.filter((x) => x.face).map((x) => `<div class="blk act${x.face ? ' face' : ''}${ED.sel === x.sel ? ' sel' : ''}" data-sel="${x.sel}" data-move="${x.sel}" style="left:${x.t0 * PX}px;width:${Math.max(4, x.dur * PX)}px" title="${esc(x.label)}">${esc(x.label)}<i class="rz"></i></div>`).join('')}</div>
    <div class="edtrk drop" data-drop="pose" style="width:${W}px"><span class="lab">Poses</span>${poses.map((x) => `<div class="blk pose${ED.sel === x.sel ? ' sel' : ''}" data-sel="${x.sel}" data-move="${x.sel}" style="left:${x.t0 * PX}px;width:${Math.max(4, x.dur * PX)}px" title="${esc(x.label)}">${esc(x.label)}<i class="rz"></i></div>`).join('')}</div>
    <div class="edtrk drop" data-drop="text" style="width:${W}px"><span class="lab">Text</span>${txts.map((x) => `<div class="blk txt${ED.sel === x.sel ? ' sel' : ''}" data-sel="${x.sel}" data-move="${x.sel}" style="left:${x.t0 * PX}px;width:${Math.max(4, x.dur * PX)}px" title="${esc(x.label)}">${esc(x.label)}<i class="rz"></i></div>`).join('')}</div>
    <div class="edtrk drop" data-drop="sfx" style="width:${W}px"><span class="lab">Sounds</span>${sfx.map((x) => `<div class="blk sfx${ED.sel === 'sfx:' + x.i ? ' sel' : ''}" data-sel="sfx:${x.i}" data-move="sfx:${x.i}" style="left:${x.t * PX}px;width:${Math.max(30, 1.2 * PX)}px">🔊 ${esc(x.name || x.gen || 'sound')}</div>`).join('')}</div>
    <div id="edHead" class="edhead"></div>`;
  ED.drawnA = a; ED.drawnB = b; drawHead(); }
function drawHead() { const h = $('#edHead'); if (!h) return; const x = ED.t * PX; h.style.left = x + 'px'; const tr = $('#edTracks'); if (x < tr.scrollLeft + 60 || x > tr.scrollLeft + tr.clientWidth - 60) tr.scrollLeft = Math.max(0, x - tr.clientWidth / 3); /* keep the playhead in view */ }
let scrollT = 0; $('#edTracks').onscroll = () => { if (!ED) return; cancelAnimationFrame(scrollT); scrollT = requestAnimationFrame(() => { const tr = $('#edTracks'); const a = tr.scrollLeft / PX, b = (tr.scrollLeft + tr.clientWidth) / PX; if (a < ED.drawnA + 1 || b > ED.drawnB - 1) drawTracks(); }); };
const snap = (t) => ($('#edSnap')?.checked ? Math.round(t) : t);
function itemOf(sel) { const [k, i] = sel.split(':'); const tl = ED.tl; const o = k === 'act' ? ed().acts?.[+i] : k === 'face' ? ed().faces?.[+i] : k === 'walk' ? ed().walks?.[+i] : k === 'sfx' ? tl.mix?.sfxList?.[+i] : k === 'mycam' ? ed().cams?.[+i] : k === 'text' ? ed().texts?.[+i] : k === 'pose' ? ed().poses?.[+i] : null; return { k, o }; }
let dragged = false;
$('#edTracks').addEventListener('mousedown', (e) => { const b = e.target.closest('[data-move]'); if (!b || !ED) return; const { k, o } = itemOf(b.dataset.move); if (!o) return; const resize = e.target.classList.contains('rz'); const x0 = e.clientX; dragged = false;
  const st = { at: o.at, dur: o.dur, t: o.t, t0: o.t0, t1: o.t1 };
  const move = (ev) => { const dt = (ev.clientX - x0) / PX; if (Math.abs(ev.clientX - x0) > 3) dragged = true; if (!dragged) return;
    if (k === 'sfx') o.t = Math.max(0, snap(st.t + dt));
    else if (k === 'mycam') { if (resize) o.t1 = Math.max(o.t0 + 0.5, snap(st.t1 + dt)); else { const len = st.t1 - st.t0; o.t0 = Math.max(0, snap(st.t0 + dt)); o.t1 = o.t0 + len; } }
    else if (resize) o.dur = Math.max(0.4, snap(st.dur + dt) || 0.4); else o.at = Math.max(0, snap(st.at + dt));
    if (k === 'sfx') ED.audioDirty = true; window.AVEditor.invalidate(); const tt = k === 'sfx' ? o.t : k === 'mycam' ? (resize ? o.t1 - 0.05 : o.t0) : (ED.tl.scenes[o.scene]?.start || 0) + (o.at || 0) + (resize ? (o.dur || 0) - 0.05 : 0.05); ED.t = Math.max(0, Math.min(ED.tl.duration - 0.05, tt)); frame(); drawTracks(); };
  const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); if (dragged) { changed(); ED.sel = b.dataset.move; drawAll(); setTimeout(() => (dragged = false), 0); } };
  window.addEventListener('mousemove', move); window.addEventListener('mouseup', up); });
// drop palette items on the Actions / Sounds tracks (or click them in the palette = at the playhead)
$('#edTracks').addEventListener('dragover', (e) => { if (e.target.closest('[data-drop]')) e.preventDefault(); });
$('#edTracks').addEventListener('drop', (e) => { const tr = e.target.closest('[data-drop]'); if (!tr) return; e.preventDefault(); const box = $('#edTracks').getBoundingClientRect(); const t = snap((e.clientX - box.left + $('#edTracks').scrollLeft) / PX);
  try { addItem(JSON.parse(e.dataTransfer.getData('text/plain')), t); } catch {} });
function addItem(it, t) { const sc = sceneAt(t); const ch = $('#palChar')?.value; const at = +Math.max(0, t - sc.start).toFixed(2);
  if (it.type === 'sfx') { const mx = (ED.tl.mix ||= {}); (mx.sfxList ||= []).push({ t: +t.toFixed(2), ...(it.gen ? { gen: it.gen } : { file: it.file }), name: it.name, vol: 1 }); ED.audioDirty = true; ED.sel = 'sfx:' + (mx.sfxList.length - 1); pushUndo(); drawAll(); $('#edMsg').textContent = 'Sound added — press "Update sound" to hear it'; return; }
  if (it.type === 'text') { const [a_, b_] = TXT_SAMPLE[it.style] || ['Text', '']; (ed().texts ||= []).push({ scene: sc.index, at, dur: it.style === 'chapter' ? 2.5 : 3, style: it.style, text: a_, sub: b_, anim: 'auto' }); ED.sel = 'text:' + (ed().texts.length - 1); ED.tab = 'edit'; changed(); drawAll(); $('#edMsg').textContent = 'Text added — type your words on the right; drag it in the preview to move it'; return; }
  if (!ch || !sc.cast.includes(ch)) { $('#edMsg').textContent = `${chName(ch || '?')} is not in scene ${sc.index + 1} — pick a person who is in it (Palette → For).`; return; }
  if (it.type === 'pose') { const pr = (window.AVEditor.posePresets || {})[it.name] || {}; const { label, ...vals } = pr; (ed().poses ||= []).push({ scene: sc.index, char: ch, at, dur: 2.5, label: (label || it.name).replace(/^\S+\s/, ''), ...JSON.parse(JSON.stringify(vals)) }); ED.sel = 'pose:' + (ed().poses.length - 1); ED.tab = 'edit'; changed(); drawAll(); $('#edMsg').textContent = 'Pose added — drag the yellow dots (hands / head) in the preview, or use the sliders'; return; }
  if (it.type === 'act') { (ed().acts ||= []).push({ scene: sc.index, char: ch, name: it.name, at, dur: ['sit', 'stand', 'lie', 'sleep', 'faint'].includes(it.name) ? 1.2 : ['enter', 'exit', 'run_exit'].includes(it.name) ? 3 : 2.5 }); ED.sel = 'act:' + (ed().acts.length - 1); }
  else { (ed().faces ||= []).push({ scene: sc.index, char: ch, at, dur: 3, ...(it.type === 'look' ? { lookAt: it.who } : { emotion: it.name }) }); ED.sel = 'face:' + (ed().faces.length - 1); }
  changed(); drawAll(); }
$('#edTracks').onclick = (e) => { if (dragged) return; const b = e.target.closest('[data-sel]'); const box = $('#edTracks').getBoundingClientRect(); const t = snap((e.clientX - box.left + $('#edTracks').scrollLeft) / PX);
  if (b) { ED.sel = b.dataset.sel; if (!ED.sel.startsWith('scene')) seek(Math.max(t, 0)); else { const sc = ED.tl.scenes[+ED.sel.split(':')[1]]; seek(Math.max(sc.start, t)); ED.sel = null; } drawAll(); } else seek(t); };

// ---------- side panel ----------
function drawSide() { if (!ED) return; const tabs = `<div class="chips edtabs">${[['edit', '✏️ Edit'], ['pal', '🧰 Palette'], ['doc', '🩺 Doctor']].map(([k, v]) => `<span class="chip${ED.tab === k ? ' on' : ''}" data-tab="${k}">${v}</span>`).join('')}</div>`;
  if (ED.tab === 'pal') { $('#edSide').innerHTML = tabs + palette(); bindPalette(); return; }
  if (ED.tab === 'doc') { $('#edSide').innerHTML = tabs + doctorHtml(); bindDoctor(); return; }
  const sc = sceneAt(ED.t); const [kind, idx] = (ED.sel || '').split(':'); let h = '';
  if (kind === 'act' || kind === 'face') { const o = kind === 'act' ? ed().acts[+idx] : ed().faces[+idx]; const people = visChars(ED.tl.scenes[o.scene]);
    h = `<h3>${kind === 'act' ? 'Action' : 'Expression / look'} — ${esc(chName(o.char))}</h3>
      ${kind === 'act' ? `<label>Action<select id="xName">${Object.values(ACTS).flat().map((a) => `<option${a === o.name ? ' selected' : ''}>${a}</option>`).join('')}</select></label>` : `<label>Face<select id="xEmo"><option value="">(keep)</option>${EMOS.map((a) => `<option${a === o.emotion ? ' selected' : ''}>${a}</option>`).join('')}</select></label><label>Looks at<select id="xLook"><option value="">(auto)</option>${people.filter((p) => p !== o.char).map((p) => `<option value="${esc(p)}"${p === o.lookAt ? ' selected' : ''}>${esc(chName(p))}</option>`).join('')}</select></label>`}
      <div class="row"><label>Starts (s after scene start)<input type="number" id="xAt" step="1" value="${o.at}"></label><label>Lasts (s)<input type="number" id="xDur" step="1" value="${o.dur}"></label></div>
      <div class="btns"><button id="xPlay" class="ghost">▶ Play it</button><button id="xDel" class="danger">Delete</button></div><div class="small muted">Drag the block on the Actions track to move it; drag its right edge to make it longer.</div>`; }
  else if (kind === 'pose') { const o = ed().poses[+idx]; const people = visChars(ED.tl.scenes[o.scene]); const arm = (key, lab) => `<div class="poserow"><label class="check"><input type="checkbox" id="p${key}On"${o[key] ? ' checked' : ''}> ${lab}</label><label>Up / down (°)<input type="range" id="p${key}Ang" min="-60" max="200" step="1" value="${o[key]?.ang ?? 0}"></label><label>Stretch<input type="range" id="p${key}Ext" min="0.25" max="1" step="0.01" value="${o[key]?.ext ?? 1}"></label></div>`;
    const rng = (k_, lab, min, max, st_) => `<label>${lab}<input type="range" data-pk="${k_}" min="${min}" max="${max}" step="${st_}" value="${o[k_] || 0}"></label>`;
    h = `<h3>🤸 Pose — <select id="pChar">${people.map((p) => `<option value="${esc(p)}"${p === o.char ? ' selected' : ''}>${esc(chName(p))}</option>`).join('')}</select></h3>
      <div class="small muted">Drag the <b style="color:#ffd400">yellow dots</b> in the preview: hands move the arms, the head dot turns / tilts the head (tick <i>Wide view</i>). Or use the sliders.</div>
      ${arm('armF', 'Front hand (right)')}${arm('armB', 'Back hand (left)')}
      <div class="row">${rng('turn', 'Head turn ← →', -1, 1, 0.05)}${rng('tilt', 'Head tilt', -1, 1, 0.05)}${rng('nod', 'Nod / bow', -1, 1, 0.05)}</div>
      <div class="row">${rng('lean', 'Lean back ↔ forward', -1, 1, 0.05)}${rng('jump', 'Jump', 0, 1, 0.05)}${rng('crouch', 'Crouch', 0, 1, 0.05)}</div>
      <div class="row"><label>Facing<select id="pFacing">${[['', 'Auto'], ['left', 'Left'], ['right', 'Right'], ['front', 'Front (camera)'], ['back', 'Back']].map(([k_, v]) => `<option value="${k_}"${(o.facing || '') === k_ ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Face<select id="pEmo"><option value="">(keep)</option>${EMOS.map((e_) => `<option${e_ === o.emotion ? ' selected' : ''}>${e_}</option>`).join('')}</select></label>
        <label>Eyes<select id="pEyes">${[['', 'Normal (blink)'], ['closed', 'Closed'], ['wink', 'Wink'], ['wide', 'Wide open']].map(([k_, v]) => `<option value="${k_}"${(o.eyes || '') === k_ ? ' selected' : ''}>${v}</option>`).join('')}</select></label></div>
      <div class="row">${rng('mouth', 'Mouth open', 0, 1, 0.05)}<label>Starts (s after scene start)<input type="number" id="pAt" step="0.5" value="${o.at}"></label><label>Holds (s)<input type="number" id="pDur" step="0.5" value="${o.dur}"></label></div>
      <div class="btns"><button id="pPlay" class="ghost">▶ Play it</button><button id="pDup" class="ghost">Duplicate (next pose)</button><button id="pReset" class="ghost">Reset</button><button id="pDel" class="danger">Delete</button></div>
      <div class="small muted">A pose blends in and out smoothly. Put several poses one after another for an animation (e.g. hand down → hand up → wave).</div>`; }
  else if (kind === 'text') { const o = ed().texts[+idx]; const TS = window.AVEditor.textStyles, TA = window.AVEditor.textAnims, TF = window.AVEditor.textFonts; const st = TS[o.style] || {};
    const subLab = { lower_third: 'Role / second line', title: 'Subtitle line', chapter: 'Small line above (e.g. Chapter 1)', location: 'Second line (time / date)', news: 'Label (BREAKING NEWS)', quote: 'Who said it', digital: 'Small label', sports: 'Score / time box', hindi: 'Line below' }[o.style] || 'Second line (optional)';
    h = `<h3>🔤 Text</h3><label>Text<textarea id="tText" rows="2">${esc(o.text)}</textarea></label><label>${subLab}<input id="tSub" value="${esc(o.sub || '')}"></label>
      <div class="row"><label>Style<select id="tStyle">${Object.entries(TS).map(([k, v]) => `<option value="${k}"${k === o.style ? ' selected' : ''}>${esc(v.label)}</option>`).join('')}</select></label><label>Animation<select id="tAnim">${Object.entries(TA).map(([k, v]) => `<option value="${k}"${k === (o.anim || 'auto') ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label></div>
      <div class="row"><label>Font<select id="tFont"><option value="">Style default</option>${Object.keys(TF).map((k) => `<option value="${k}"${k === o.font ? ' selected' : ''}>${k}</option>`).join('')}</select></label><label>Colour<input type="color" id="tColor" value="${esc(o.color || st.color || '#ffffff')}"></label><label>Size<input type="range" id="tSize" min="0.4" max="2.2" step="0.05" value="${o.size || 1}"></label></div>
      <div class="row"><label>Left ↔ right<input type="range" id="tX" min="0" max="1" step="0.005" value="${o.x ?? st.x ?? 0.5}"></label><label>Up ↕ down<input type="range" id="tY" min="0" max="1" step="0.005" value="${o.y ?? st.y ?? 0.5}"></label></div>
      <div class="row"><label>Starts (s after scene start)<input type="number" id="tAt" step="0.5" value="${o.at}"></label><label>Lasts (s)<input type="number" id="tDur" step="0.5" value="${o.dur}"></label></div>
      <div class="btns"><button id="tPlay" class="ghost">▶ Play it</button><button id="tReset" class="ghost">Style default place / colour</button><button id="tDup" class="ghost">Duplicate</button><button id="tDel" class="danger">Delete</button></div>
      <div class="small muted">While this text is selected, <b>drag in the preview</b> to place it. Hindi works in every style (Rozha, Teko, Yatra, Mukta fonts).</div>`; }
  else if (kind === 'sfx') { const o = ED.tl.mix.sfxList[+idx];
    h = `<h3>Sound — ${esc(o.name || o.gen)}</h3><label>At (s)<input type="number" id="fT" step="1" value="${o.t}"></label><label>Volume<input type="range" id="fV" min="0" max="2" step="0.05" value="${o.vol ?? 1}"></label><div class="btns"><button id="fPlay" class="ghost">▶ Play around it</button><button id="fDel" class="danger">Delete</button></div><div class="small muted">Press "Update sound" (below the timeline) to hear changes.</div>`; }
  else 
  if (kind === 'cam' || kind === 'mycam') { const s = kind === 'cam' ? ED.tl.shots[+idx] : ed().cams[+idx]; const people = visChars(sceneAt(s.t0));
    h = `<h3>Camera ${fmt(s.t0)}–${fmt(s.t1)}${kind === 'mycam' ? ' (your change)' : ''}</h3>
      <label>Angle / movement<select id="cType">${Object.entries(SHOT_GROUPS).map(([g, o]) => `<optgroup label="${g}">${Object.entries(o).map(([k, v]) => `<option value="${k}"${k === s.type ? ' selected' : ''}>${v}</option>`).join('')}</optgroup>`).join('')}</select></label>
      <label>Speed<select id="cSpeed"><option value="">Normal</option>${[['slow', 'Slow motion (×0.4)'], ['superslow', 'Super slow (×0.2)'], ['ramp', 'Speed ramp (fast → slow → fast)'], ['freeze', 'Freeze frame']].map(([k, v]) => `<option value="${k}"${s.speed === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
      <label>Direction (pan, truck, orbit, whip, dutch…)<select id="cDir"><option value="">→ right</option><option value="left"${s.dir === 'left' ? ' selected' : ''}>← left</option></select></label>
      <label>On<select id="cChar"><option value="">—</option>${people.map((id) => `<option value="${esc(id)}"${id === s.char ? ' selected' : ''}>${esc(chName(id))}</option>`).join('')}</select></label>
      <label>Listener (over-the-shoulder)<select id="cList"><option value="">—</option>${people.map((id) => `<option value="${esc(id)}"${id === s.listener ? ' selected' : ''}>${esc(chName(id))}</option>`).join('')}</select></label>
      <label>How it starts<select id="cMove"><option value="">Auto (smooth when the size changes)</option><option value="smooth"${s.move === 'smooth' ? ' selected' : ''}>Smooth camera move</option><option value="cut"${s.move === 'cut' ? ' selected' : ''}>Hard cut</option></select></label>
      ${kind === 'mycam' ? `<div class="row"><label>From (s)<input type="number" id="cT0" step="1" value="${Math.round(s.t0 * 10) / 10}"></label><label>To (s)<input type="number" id="cT1" step="1" value="${Math.round(s.t1 * 10) / 10}"></label></div>` : ''}
      <div class="btns"><button id="cApply" class="primary">Use this angle</button><button id="cSplit" class="ghost">Change only from the playhead</button>${kind === 'mycam' ? '<button id="cDel" class="danger">Remove my change</button>' : ''}</div>
      <div class="small muted">Tip: untick "Wide view" to see the camera while playing.</div>`; }
  else if (kind === 'line') { const l = ED.tl.lines[+idx]; const mx = (ED.tl.mix ||= {}); const muted = (mx.mutedLines || []).includes(l.id);
    h = `<h3>Dialogue — ${esc(chName(l.char))} (${fmt(l.start)})</h3>
      <label>Hinglish<textarea id="lHg" rows="2">${esc(l.hinglish)}</textarea></label><label>Hindi<textarea id="lHi" rows="2">${esc(l.hindi)}</textarea></label><label>English<textarea id="lEn" rows="2">${esc(l.english)}</textarea></label>
      <label>Emotion<select id="lEmo">${['neutral', 'happy', 'sad', 'angry', 'surprised', 'scared', 'tired', 'worried'].map((x) => `<option${x === l.emotion ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
      <div class="row"><label>Speed<input type="range" id="lSp" min="0.75" max="1.3" step="0.01" value="${l.tune?.speed ?? 1}"></label><label>Pitch<input type="range" id="lPi" min="0.85" max="1.2" step="0.01" value="${l.tune?.pitch ?? 1}"></label><label>Pause before (s)<input type="number" id="lPa" min="0" max="5" step="0.25" value="${l.pause ?? 0}"></label></div>
      <label class="check"><input type="checkbox" id="lMute"${muted ? ' checked' : ''}> Mute this line</label><label>Volume<input type="range" id="lVol" min="0" max="1.5" step="0.05" value="${mx.lineVol?.[l.id] ?? 1}"></label>
      <div class="btns"><button id="lRevoice" class="primary">Save &amp; make new voices</button><button id="lPlay" class="ghost">▶ Play line</button></div><div class="small muted">New voices change the timing a little; your camera changes made by time may need a check after it.</div>`; }
  else if (kind === 'walk') { const w = ed().walks[+idx];
    h = `<h3>Walk — ${esc(chName(w.char))}</h3><label>Starts (s after the scene start)<input type="number" id="wAt" step="1" value="${w.at}"></label><label>Takes (seconds)<input type="number" id="wDur" step="1" value="${w.dur}"></label><label class="check"><input type="checkbox" id="wRun"${w.run ? ' checked' : ''}> Run</label>
      <div class="btns"><button id="wDel" class="danger">Delete walk</button><button id="wPlay" class="ghost">▶ Play it</button></div>`; }
  else { const people = visChars(sc); const b = window.AVEditor.info?.(ED.t); const marks = (b?.marks || []).map((m, i) => ({ ...m, i })).filter((m) => m.type !== 'door' && m.type !== 'window'); const pos = ed().pos?.[sc.index] || {}; const be = ed().bg?.[sc.index] || {};
    h = `<h3>Scene ${sc.index + 1} <span class="small muted">${fmt(sc.start)}–${fmt(sc.end)}</span></h3><div class="small">${esc(sc.summary || '')}</div>
      <label>Background<select id="sBg">${ED.backgrounds.map((x) => `<option value="${esc(x.id)}"${x.id === sc.background ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      <div class="row"><label>Zoom<input type="range" id="sZoom" min="1" max="1.8" step="0.01" value="${be.zoom || 1}"></label><label>Left / right<input type="range" id="sDx" min="-0.4" max="0.4" step="0.005" value="${be.dx || 0}"></label><label>Up / down<input type="range" id="sDy" min="-0.3" max="0.3" step="0.005" value="${be.dy || 0}"></label></div>
      <div class="row"><label>Into this scene<select id="sTrans">${Object.entries(TRANS).map(([k, v]) => `<option value="${k}"${(ed().trans?.[sc.index] ?? ED.tl.transDefault ?? 'fade') === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Music in this scene<select id="sMusic"><option value="">Same as the video</option><option value="none"${ED.tl.mix?.sceneMusic?.[sc.index] === 'none' ? ' selected' : ''}>No music</option>${ED.sounds.filter((x) => x.kind === 'music').map((x) => `<option value="${esc(x.file)}"${ED.tl.mix?.sceneMusic?.[sc.index] === x.file ? ' selected' : ''}>🎵 ${esc(x.name)}${x.mood ? ' (' + esc(x.mood) + ')' : ''}</option>`).join('')}</select></label></div>
      <div class="btns"><button id="sPlay" class="ghost">▶ Play this scene</button></div>
      <details class="tplbox"><summary>📐 Scene templates (save this staging, use it in other scenes)</summary>
        <div class="row"><input id="tplName" placeholder="e.g. Cafe talk (2 people)"><button id="tplSave" class="ghost" type="button">Save this scene as a template</button></div>
        <div class="row"><select id="tplPick">${ED.tpls.map((t) => `<option value="${esc(t.name)}">${esc(t.name)} · ${t.people} people</option>`).join('') || '<option value="">(no templates yet)</option>'}</select><button id="tplApply" class="primary" type="button">Apply to this scene</button><button id="tplDel" class="ghost" type="button">Delete</button></div>
        <div class="small muted">A template keeps where people stand / sit, their walks, actions, faces, camera and the transition — people are matched in the order they appear in the scene.</div></details>
      <h3>People at the start of this scene</h3>
      <div class="planbox"><div class="plantabs"><b>🗺 Top view (floor plan)</b><span class="small muted">— seen from above: bottom = near the camera, top = far back</span></div><canvas id="edPlan" width="600" height="300"></canvas>
        <div class="small muted">Drag a person to place them. Drop on a <b style="color:#ffc83c">seat ■</b> to sit there; drop on empty floor to stand. Use <i>Faces</i> below to turn them left / right. The preview above is the front view (camera).</div></div>
      <div class="small muted">Or drag a person in the preview (Wide view) or use the sliders. "Add walk" then click where they should walk to.</div>
      ${people.map((id) => { const p = pos[id] || {}; const ch = ED.tl.story.characters.find((c) => c.id === id) || {}; return `<div class="edch" data-id="${esc(id)}"><b>${esc(chName(id))}</b>
        <label>Place<select data-k="seat"><option value="">auto</option><option value="-1"${p.seat === -1 ? ' selected' : ''}>standing (free)</option>${marks.map((m) => `<option value="${m.i}"${p.seat === m.i ? ' selected' : ''}>${m.type} ${m.i + 1}</option>`).join('')}</select></label>
        <label>Faces<select data-k="face"><option value="">auto</option><option value="1"${p.face === 1 ? ' selected' : ''}>right</option><option value="-1"${p.face === -1 ? ' selected' : ''}>left</option></select></label>
        <label class="check"><input type="checkbox" data-k="hidden"${p.hidden ? ' checked' : ''}> hidden</label>
        <label>Height<input type="range" data-k="size" min="0.7" max="1.3" step="0.02" value="${ch.size || 1}"></label><label>Width<input type="range" data-k="width" min="0.75" max="1.3" step="0.02" value="${ch.width || 1}"></label>
        <button class="ghost" data-walk="${esc(id)}">Add walk ➜</button></div>`; }).join('')}`; }
  $('#edSide').innerHTML = tabs + h; bindSide(kind, +idx); }
$('#edSide').addEventListener('click', (e) => { const c = e.target.closest('.edtabs .chip'); if (c) { ED.tab = c.dataset.tab; drawSide(); } });

function bindSide(kind, idx) { const on = (sel, ev, fn) => { const el = $(sel); if (el) el[ev] = fn; };
  if (!kind && !is3D()) drawPlanView(sceneAt(ED.t));
  if (kind === 'pose' && !$('#edWide').checked && !is3D()) { $('#edWide').checked = true; frame(); $('#edMsg').textContent = 'Wide view switched on so you can drag the hands and head (yellow dots).'; }
  if ((kind === 'cam' || kind === 'mycam') && $('#edWide').checked) { $('#edWide').checked = false; frame(); $('#edMsg').textContent = 'Wide view switched off so you see the real camera angle (tick it again to drag people).'; }
  if (is3D() && !kind) { const side = $('#edSide'); side.querySelector('#sBg')?.closest('label')?.remove(); side.querySelector('#sZoom')?.closest('.row')?.remove(); side.querySelectorAll('.edch').forEach((x) => x.remove());
    const h3 = [...side.querySelectorAll('h3')].find((x) => /People at the start/.test(x.textContent)); if (h3) { h3.nextElementSibling?.remove(); h3.nextElementSibling?.remove(); h3.outerHTML = '<div class="small muted">3D style: the 3D set and where people stand are chosen automatically. Use the Camera track for angles, the Palette for actions and faces, and the Dialogue track for voices.</div>'; } }
  if (kind === 'cam' || kind === 'mycam') { const src = kind === 'cam' ? ED.tl.shots[idx] : ed().cams[idx];
    const val = () => ({ type: $('#cType').value, char: $('#cChar').value || undefined, listener: $('#cList').value || undefined, dir: $('#cDir').value || undefined, speed: $('#cSpeed').value || undefined });
    on('#cMove', 'onchange', (e) => { src.move = e.target.value || undefined; changed(); drawAll(); });
    on('#cApply', 'onclick', () => { if (kind === 'mycam') Object.assign(src, val()); else (ed().cams ||= []).push({ t0: src.t0, t1: src.t1, move: src.move, ...val() }); changed(); drawAll(); });
    on('#cT0', 'onchange', (e) => { src.t0 = Math.max(0, Math.min(src.t1 - 0.5, +e.target.value)); changed(); drawAll(); }); on('#cT1', 'onchange', (e) => { src.t1 = Math.min(ED.tl.duration, Math.max(src.t0 + 0.5, +e.target.value)); changed(); drawAll(); });
    on('#cSplit', 'onclick', () => { const t0 = Math.max(src.t0, snap(ED.t)); (ed().cams ||= []).push({ t0, t1: src.t1, ...val() }); changed(); drawAll(); });
    on('#cDel', 'onclick', () => { ed().cams.splice(idx, 1); ED.sel = null; changed(); drawAll(); }); }
  if (kind === 'line') { const l = ED.tl.lines[idx]; const mx = (ED.tl.mix ||= {});
    on('#lMute', 'onchange', (e) => { mx.mutedLines = (mx.mutedLines || []).filter((x) => x !== l.id); if (e.target.checked) mx.mutedLines.push(l.id); ED.audioDirty = true; drawAll(); });
    on('#lVol', 'oninput', (e) => { (mx.lineVol ||= {})[l.id] = +e.target.value; ED.audioDirty = true; });
    on('#lPlay', 'onclick', () => play(l.start - 0.2, l.end + 0.3));
    on('#lRevoice', 'onclick', async () => { l.hinglish = $('#lHg').value; l.hindi = $('#lHi').value; l.english = $('#lEn').value; l.emotion = $('#lEmo').value; const sp = +$('#lSp').value, pi = +$('#lPi').value; l.tune = sp !== 1 || pi !== 1 ? { speed: sp, pitch: pi } : undefined; l.pause = +$('#lPa').value || undefined; $('#edMsg').textContent = 'Making new voices…';
      const r = await api.call('editor:revoice', { id: ED.id, tl: strip() }); ED.tl = r.tl; audio.src = r.audio; await reload(); drawAll(); $('#edMsg').textContent = 'New voices ready ✓'; }); }
  if (kind === 'act' || kind === 'face') { const o = kind === 'act' ? ed().acts[idx] : ed().faces[idx]; const sc0 = ED.tl.scenes[o.scene];
    on('#xName', 'onchange', (e) => { o.name = e.target.value; changed(); drawAll(); }); on('#xEmo', 'onchange', (e) => { o.emotion = e.target.value || undefined; changed(); drawAll(); }); on('#xLook', 'onchange', (e) => { o.lookAt = e.target.value || undefined; changed(); drawAll(); });
    on('#xAt', 'onchange', (e) => { o.at = Math.max(0, +e.target.value); changed(); drawAll(); }); on('#xDur', 'onchange', (e) => { o.dur = Math.max(0.4, +e.target.value); changed(); drawAll(); });
    on('#xPlay', 'onclick', () => play(sc0.start + o.at - 0.5, sc0.start + o.at + o.dur + 0.5)); on('#xDel', 'onclick', () => { (kind === 'act' ? ed().acts : ed().faces).splice(idx, 1); ED.sel = null; changed(); drawAll(); }); }
  if (kind === 'pose') { const o = ed().poses[idx]; const sc0 = ED.tl.scenes[o.scene]; const live = () => { ED.dirty = true; window.AVEditor.invalidate(); frame(); };
    for (const key of ['armF', 'armB']) { on(`#p${key}On`, 'onchange', (e) => { if (e.target.checked) o[key] = { ang: +$(`#p${key}Ang`).value || 90, ext: +$(`#p${key}Ext`).value || 1 }; else delete o[key]; changed(); drawSide(); });
      on(`#p${key}Ang`, 'oninput', (e) => { o[key] ||= { ang: 0, ext: 1 }; o[key].ang = +e.target.value; $(`#p${key}On`).checked = true; live(); }); on(`#p${key}Ang`, 'onchange', () => changed());
      on(`#p${key}Ext`, 'oninput', (e) => { o[key] ||= { ang: 90, ext: 1 }; o[key].ext = +e.target.value; $(`#p${key}On`).checked = true; live(); }); on(`#p${key}Ext`, 'onchange', () => changed()); }
    $('#edSide').querySelectorAll('[data-pk]').forEach((r) => { r.oninput = () => { o[r.dataset.pk] = +r.value || undefined; live(); }; r.onchange = () => changed(); });
    on('#pChar', 'onchange', (e) => { o.char = e.target.value; changed(); drawAll(); }); on('#pFacing', 'onchange', (e) => { o.facing = e.target.value || undefined; changed(); }); on('#pEmo', 'onchange', (e) => { o.emotion = e.target.value || undefined; changed(); }); on('#pEyes', 'onchange', (e) => { o.eyes = e.target.value || undefined; changed(); });
    on('#pAt', 'onchange', (e) => { o.at = Math.max(0, +e.target.value); changed(); drawAll(); }); on('#pDur', 'onchange', (e) => { o.dur = Math.max(0.3, +e.target.value); changed(); drawAll(); });
    on('#pPlay', 'onclick', () => play(sc0.start + o.at - 0.6, sc0.start + o.at + o.dur + 0.6)); on('#pDup', 'onclick', () => pasteItem({ k: 'pose', o: JSON.parse(JSON.stringify(o)) }, true));
    on('#pReset', 'onclick', () => { for (const k_ of ['armF', 'armB', 'turn', 'tilt', 'nod', 'lean', 'jump', 'crouch', 'facing', 'emotion', 'mouth', 'eyes']) delete o[k_]; changed(); drawSide(); }); on('#pDel', 'onclick', () => { ed().poses.splice(idx, 1); ED.sel = null; changed(); drawAll(); });
    if (ED.t < sc0.start + o.at + 0.4 || ED.t > sc0.start + o.at + o.dur - 0.4) seek(sc0.start + o.at + Math.min(1, o.dur / 2)); }
  if (kind === 'text') { const o = ed().texts[idx]; const sc0 = ED.tl.scenes[o.scene]; const live = () => { ED.dirty = true; frame(); drawTracks(); };
    on('#tText', 'oninput', (e) => { o.text = e.target.value; live(); }); on('#tText', 'onchange', () => changed()); on('#tSub', 'oninput', (e) => { o.sub = e.target.value; live(); }); on('#tSub', 'onchange', () => changed());
    on('#tStyle', 'onchange', (e) => { o.style = e.target.value; delete o.x; delete o.y; delete o.color; changed(); drawAll(); }); on('#tAnim', 'onchange', (e) => { o.anim = e.target.value; changed(); }); on('#tFont', 'onchange', (e) => { o.font = e.target.value || undefined; changed(); });
    on('#tColor', 'oninput', (e) => { o.color = e.target.value; live(); }); on('#tColor', 'onchange', () => changed()); on('#tSize', 'oninput', (e) => { o.size = +e.target.value; live(); }); on('#tSize', 'onchange', () => changed());
    on('#tX', 'oninput', (e) => { o.x = +e.target.value; live(); }); on('#tX', 'onchange', () => changed()); on('#tY', 'oninput', (e) => { o.y = +e.target.value; live(); }); on('#tY', 'onchange', () => changed());
    on('#tAt', 'onchange', (e) => { o.at = Math.max(0, +e.target.value); changed(); drawAll(); }); on('#tDur', 'onchange', (e) => { o.dur = Math.max(0.5, +e.target.value); changed(); drawAll(); });
    on('#tPlay', 'onclick', () => play(sc0.start + o.at - 0.3, sc0.start + o.at + o.dur + 0.3)); on('#tReset', 'onclick', () => { delete o.x; delete o.y; delete o.color; delete o.size; delete o.font; changed(); drawAll(); });
    on('#tDup', 'onclick', () => pasteItem({ k: 'text', o: JSON.parse(JSON.stringify(o)) }, true)); on('#tDel', 'onclick', () => { ed().texts.splice(idx, 1); ED.sel = null; changed(); drawAll(); });
    if (ED.t < sc0.start + o.at + 0.6 || ED.t > sc0.start + o.at + o.dur - 0.35) seek(sc0.start + o.at + Math.min(1, o.dur / 2)); }
  if (kind === 'sfx') { const o = ED.tl.mix.sfxList[idx];
    on('#fT', 'onchange', (e) => { o.t = Math.max(0, +e.target.value); ED.audioDirty = true; drawAll(); }); on('#fV', 'oninput', (e) => { o.vol = +e.target.value; ED.audioDirty = true; });
    on('#fPlay', 'onclick', async () => { if (ED.audioDirty) await remix(); play(Math.max(0, o.t - 1.5), o.t + 2.5); }); on('#fDel', 'onclick', () => { ED.tl.mix.sfxList.splice(idx, 1); ED.audioDirty = true; ED.sel = null; drawAll(); }); }
  if (kind === 'walk') { const w = ed().walks[idx];
    on('#wAt', 'oninput', (e) => { w.at = Math.max(0, +e.target.value); changed(); drawAll(); }); on('#wDur', 'oninput', (e) => { w.dur = Math.max(0.4, +e.target.value); changed(); drawAll(); });
    on('#wRun', 'onchange', (e) => { w.run = e.target.checked; changed(); }); on('#wDel', 'onclick', () => { ed().walks.splice(idx, 1); ED.sel = null; changed(); drawAll(); });
    on('#wPlay', 'onclick', () => { const sc = ED.tl.scenes[w.scene]; play(sc.start + w.at - 0.3, sc.start + w.at + w.dur + 0.5); }); }
  if (!kind) { const sc = sceneAt(ED.t); const be = () => ((ed().bg ||= {})[sc.index] ||= {});
    on('#sBg', 'onchange', async (e) => { const b = ED.backgrounds.find((x) => x.id === e.target.value); if (!b) return; const { url, tag, ...meta } = b; ED.tl.backgrounds[b.id] = meta; sc.background = b.id; ED.dirty = true; await reload(); drawAll(); });
    for (const [id, k] of [['#sZoom', 'zoom'], ['#sDx', 'dx'], ['#sDy', 'dy']]) on(id, 'oninput', (e) => { be()[k] = +e.target.value; changed(); });
    on('#sPlay', 'onclick', () => play(sc.start, sc.end));
    on('#sTrans', 'onchange', (e) => { (ed().trans ||= {})[sc.index] = e.target.value; changed(); });
    on('#sMusic', 'onchange', (e) => { const mx = (ED.tl.mix ||= {}); mx.sceneMusic ||= {}; if (e.target.value) mx.sceneMusic[sc.index] = e.target.value; else delete mx.sceneMusic[sc.index]; ED.audioDirty = true; $('#edMsg').textContent = 'Press "Update sound" to hear it'; });
    on('#tplSave', 'onclick', async () => { const name = $('#tplName').value.trim() || `Scene ${sc.index + 1} staging`; ED.tpls = await api.call('tpl:save', templateOf(sc, name)); $('#edMsg').textContent = `Template "${name}" saved ✓`; drawSide(); });
    on('#tplApply', 'onclick', () => { const t = ED.tpls.find((x) => x.name === $('#tplPick').value); if (t) { applyTemplate(t, sc); $('#edMsg').textContent = `Template "${t.name}" applied ✓`; } });
    on('#tplDel', 'onclick', async () => { if ($('#tplPick').value && confirm('Delete this template?')) { ED.tpls = await api.call('tpl:delete', $('#tplPick').value); drawSide(); } });
    $('#edSide').querySelectorAll('.edch').forEach((row) => { const id = row.dataset.id; const P = () => (((ed().pos ||= {})[sc.index] ||= {})[id] ||= {}); const ch = ED.tl.story.characters.find((c) => c.id === id);
      row.oninput = (e) => { const k = e.target.dataset.k; if (!k) return;
        if (k === 'seat') { const v = e.target.value; if (v === '') delete P().seat; else P().seat = +v; changed(); }
        else if (k === 'face') { const v = e.target.value; if (v === '') delete P().face; else P().face = +v; changed(); }
        else if (k === 'hidden') { P().hidden = e.target.checked; changed(); }
        else if (k === 'size' || k === 'width') { ch[k] = +e.target.value; clearTimeout(ED.rt); ED.rt = setTimeout(() => changed(true), 350); } };
      row.querySelector('[data-walk]').onclick = () => { ED.walkFor = id; $('#edMsg').textContent = `Click in the preview where ${chName(id)} should walk to (starts at ${fmt(ED.t)}).`; $('#edWide').checked = true; frame(); }; }); } }
const strip = () => { const t = { ...ED.tl }; delete t._forceWide; return t; };

// ---------- preview: drag people, pick walk targets ----------
function drawMarks() { const c = $('#edOv'); const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); if (!$('#edWide').checked) return; const info = window.AVEditor.info(ED.t); if (!info) return;
  const W = c.width, H = c.height; const toPx = (sx, sy) => [((sx * info.AR - info.cam.l) / (info.cam.r - info.cam.l)) * W, ((info.cam.t - (1 - sy)) / (info.cam.t - info.cam.b)) * H];
  x.strokeStyle = 'rgba(80,220,140,.7)'; x.setLineDash([6, 6]); const [, gn] = toPx(0, info.b.groundNear); const [, gf] = toPx(0, info.b.groundFar); x.beginPath(); x.moveTo(0, gn); x.lineTo(W, gn); x.stroke(); x.strokeStyle = 'rgba(100,170,255,.6)'; x.beginPath(); x.moveTo(0, gf); x.lineTo(W, gf); x.stroke(); x.setLineDash([]);
  x.save(); x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(8, 8, 480, 26); x.fillStyle = '#ffd400'; x.font = 'bold 14px sans-serif'; x.fillText('WIDE VIEW — camera angles are hidden (untick to see them)', 16, 26); x.restore();
  info.marks.forEach((m, i) => { const [px, py] = toPx(m.x, m.y); x.fillStyle = 'rgba(255,200,60,.9)'; x.beginPath(); x.arc(px, py, 5, 0, 7); x.fill(); x.font = '11px sans-serif'; x.fillText(`${m.type} ${i + 1}`, px + 7, py - 4); }); }
// ---------- 🗺 top view of the floor (2D stage): drag people, drop on seats ----------
function drawPlanView(sc, drag) { const c = $('#edPlan'); if (!c) return; const x = c.getContext('2d'); const W = c.width, H = c.height; const info = window.AVEditor.info(sc.start + 0.05); const I = window.AVEditor.inspect(sc.start + 0.3); if (!info || !I) return;
  const gN = info.b.groundNear, gF = info.b.groundFar; const rowOfY = (y) => Math.max(0, Math.min(1, (y - gN) / Math.min(-0.001, gF - gN))); const P = (xx, row) => { const w = 1 - row * 0.35; return [W / 2 + (xx - 0.5) * (W - 60) * w, H - 30 - row * (H - 60)]; };
  x.clearRect(0, 0, W, H); x.fillStyle = '#1b2030'; x.fillRect(0, 0, W, H); const [a1, b1] = P(0, 0), [a2, b2] = P(1, 0), [a3, b3] = P(1, 1), [a4, b4] = P(0, 1);
  x.fillStyle = '#2a3346'; x.beginPath(); x.moveTo(a1, b1); x.lineTo(a2, b2); x.lineTo(a3, b3); x.lineTo(a4, b4); x.closePath(); x.fill(); x.strokeStyle = 'rgba(255,255,255,.15)'; for (let r = 0; r <= 1.001; r += 0.25) { const [p1, q1] = P(0, r), [p2, q2] = P(1, r); x.beginPath(); x.moveTo(p1, q1); x.lineTo(p2, q2); x.stroke(); }
  x.fillStyle = 'rgba(255,255,255,.6)'; x.font = '18px sans-serif'; x.fillText('back (far)', W / 2 - 40, 20); x.fillText('🎥 camera (near)', W / 2 - 70, H - 6);
  const ms = info.marks.map((m, i) => ({ ...m, i, row: rowOfY(m.y) })); for (const m of ms) { if (m.type === 'door' || m.type === 'window') continue; const [px, py] = P(m.x, m.row); x.fillStyle = 'rgba(255,200,60,.9)'; x.fillRect(px - 9, py - 9, 18, 18); x.fillStyle = '#ffc83c'; x.font = '17px sans-serif'; x.fillText(`${m.type} ${m.i + 1}`, px + 12, py + 6); }
  const cols = ['#4dabf7', '#f783ac', '#69db7c', '#ffa94d', '#b197fc', '#ffd43b'];
  ED._plan = { P, ms, people: [] }; I.chars.forEach((ch_, k) => { const isD = drag && drag.id === ch_.id; const xx = isD ? drag.x : ch_.x, rr = isD ? drag.row : ch_.row; const [px, py] = P(xx, rr); ED._plan.people.push({ id: ch_.id, px, py });
    x.fillStyle = cols[k % cols.length]; x.beginPath(); x.arc(px, py, 15, 0, 7); x.fill(); x.strokeStyle = '#111'; x.lineWidth = 2; x.stroke(); x.lineWidth = 1; x.fillStyle = '#111'; x.font = 'bold 11px sans-serif'; x.fillText(ch_.sit ? 'S' : ch_.lie ? 'L' : '', px - 4, py + 4);
    const fdir = ch_.face || 1; x.strokeStyle = cols[k % cols.length]; x.lineWidth = 3; x.beginPath(); x.moveTo(px + fdir * 12, py); x.lineTo(px + fdir * 20, py); x.stroke(); x.lineWidth = 1; x.fillStyle = '#fff'; x.font = 'bold 18px sans-serif'; x.fillText(chName(ch_.id), px - 24, py - 20); });
  const inv = (px, py) => { const row = Math.max(0, Math.min(1, (H - 30 - py) / (H - 60))); const w = 1 - row * 0.35; return { x: Math.max(0, Math.min(1, 0.5 + (px - W / 2) / ((W - 60) * w))), row }; };
  c.onmousedown = (e) => { const r = c.getBoundingClientRect(); const sx = W / r.width, sy = H / r.height; const mx = (e.clientX - r.left) * sx, my = (e.clientY - r.top) * sy; const hit = ED._plan.people.find((p) => Math.hypot(p.px - mx, p.py - my) < 16); if (!hit) return;
    let cur = null; const mv = (ev) => { const qx = (ev.clientX - r.left) * sx, qy = (ev.clientY - r.top) * sy; cur = { id: hit.id, ...inv(qx, qy), qx, qy }; drawPlanView(sc, cur); };
    const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); if (!cur) return; const seat = ED._plan.ms.find((m) => m.type !== 'door' && m.type !== 'window' && Math.hypot(ED._plan.P(m.x, m.row)[0] - cur.qx, ED._plan.P(m.x, m.row)[1] - cur.qy) < 18);
      const p = (((ed().pos ||= {})[sc.index] ||= {})[hit.id] ||= {}); if (seat) { p.seat = seat.i; delete p.x; delete p.row; } else { p.seat = -1; p.x = +cur.x.toFixed(3); p.row = +cur.row.toFixed(3); }
      $('#edMsg').textContent = seat ? `${chName(hit.id)} sits on ${seat.type} ${seat.i + 1}` : `${chName(hit.id)} stands here`; changed(); drawSide(); };
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up); }; }
function curPose() { if (!ED?.sel?.startsWith('pose:')) return null; return ed().poses?.[+ED.sel.split(':')[1]] || null; }
function drawPoseHandles() { const o = curPose(); if (!o) return; if (!$('#edWide').checked && !is3D()) { ED._ph = null; return; } const H_ = window.AVEditor.poseHandles(o.char); ED._ph = H_; if (!H_) return; const c = $('#edOv'); const x = c.getContext('2d'); const P = (q) => [q.x * c.width, q.y * c.height];
  x.save(); x.lineWidth = 3; for (const [sh, hd, on_] of [[H_.shF, H_.hF, !!o.armF], [H_.shB, H_.hB, !!o.armB]]) { if (!sh || !hd) continue; const [a1, b1] = P(sh), [a2, b2] = P(hd); x.strokeStyle = on_ ? 'rgba(255,212,0,0.85)' : 'rgba(255,255,255,0.45)'; x.setLineDash(on_ ? [] : [5, 4]); x.beginPath(); x.moveTo(a1, b1); x.lineTo(a2, b2); x.stroke(); x.setLineDash([]);
    x.fillStyle = on_ ? '#ffd400' : 'rgba(255,255,255,0.8)'; x.beginPath(); x.arc(a2, b2, 9, 0, Math.PI * 2); x.fill(); x.strokeStyle = '#111'; x.lineWidth = 2; x.stroke(); x.lineWidth = 3; }
  if (H_.head) { const [a3, b3] = P(H_.head); x.strokeStyle = '#ffd400'; x.lineWidth = 3; x.beginPath(); x.arc(a3, b3, 14, 0, Math.PI * 2); x.stroke(); x.fillStyle = '#ffd400'; x.font = '12px sans-serif'; x.fillText('head', a3 + 16, b3 + 4); }
  x.restore(); }
function poseDrag(e) { const o = curPose(); const H_ = ED._ph; if (!o || !H_) return false; const c = $('#edOv'); const r = c.getBoundingClientRect(); const mx = (e.clientX - r.left) / r.width, my = (e.clientY - r.top) / r.height; const near = (q) => q && Math.hypot((q.x - mx) * r.width, (q.y - my) * r.height) < 18;
  let what = near(H_.hF) ? 'armF' : near(H_.hB) ? 'armB' : near(H_.head) ? 'head' : null; if (!what) return false; const h0 = H_.head ? { ...H_.head } : null; const st0 = { turn: o.turn || 0, tilt: o.tilt || 0 };
  const mv = (ev) => { const nx = (ev.clientX - r.left) / r.width, ny = (ev.clientY - r.top) / r.height;
    if (what === 'head') { o.turn = +Math.max(-1, Math.min(1, st0.turn + ((nx - h0.x) * r.width) / 60)).toFixed(2); o.tilt = +Math.max(-1, Math.min(1, st0.tilt + ((ny - h0.y) * r.height) / 60)).toFixed(2); }
    else { const sh = what === 'armF' ? H_.shF : H_.shB; const dx = (nx - sh.x) * r.width * (H_.fwd || 1), dy = (ny - sh.y) * r.height; const ang = (Math.atan2(dx, dy) * 180) / Math.PI; const lenPx = (H_.armLen || 0.05) * r.width;
      o[what] = { ang: Math.round(Math.max(-60, Math.min(200, ang < -90 ? ang + 360 : ang))), ext: +Math.max(0.25, Math.min(1, Math.hypot(dx, dy) / lenPx)).toFixed(2) }; }
    ED.dirty = true; window.AVEditor.invalidate(); frame(); };
  const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); changed(); drawSide(); }; window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up); return true; }
const ovXY = (e) => { const r = $('#edOv').getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
$('#edOv').onmousedown = (e) => { if (!ED) return; const [nx, ny] = ovXY(e); const sc = sceneAt(ED.t);
  if (ED.sel?.startsWith('pose:')) { if (poseDrag(e)) return; }
  if (ED.sel?.startsWith('text:')) { const o = ed().texts?.[+ED.sel.split(':')[1]]; if (o) { const mv = (ev) => { const [mx, my] = ovXY(ev); o.x = +Math.min(1, Math.max(0, mx)).toFixed(3); o.y = +Math.min(1, Math.max(0, my)).toFixed(3); ED.dirty = true; frame(); }; mv(e);
    const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); changed(); drawSide(); }; window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up); return; } }
  if (ED.walkFor) { const p = window.AVEditor.toStage(nx, ny, ED.t); if (p) { const from = (ed().pos?.[sc.index]?.[ED.walkFor]?.x ?? 0.5); (ed().walks ||= []).push({ scene: sc.index, char: ED.walkFor, toX: +p.x.toFixed(3), toRow: +p.row.toFixed(3), at: +snap(ED.t - sc.start).toFixed(2), dur: +Math.max(1, Math.abs(p.x - from) * 6).toFixed(1) }); ED.sel = 'walk:' + (ed().walks.length - 1); } ED.walkFor = null; $('#edMsg').textContent = ''; changed(); drawAll(); return; }
  if (!$('#edWide').checked) return; const id = window.AVEditor.pick(nx, ny); if (!id) return; ED.drag = id;
  if (ED.t > sc.start + 0.6) { // later in the scene: a keyframe (the person walks there and arrives at the playhead time)
    const rel = ED.t - sc.start; const now = (window.AVEditor.inspect(ED.t)?.chars || []).find((c) => c.id === id); const kf = { scene: sc.index, char: id, key: true, toX: now?.x ?? 0.5, toRow: now?.row ?? 0, at: rel, dur: 0.4 }; (ed().walks ||= []).push(kf); ED.sel = 'walk:' + (ed().walks.length - 1);
    const moveK = (ev) => { const [mx, my] = ovXY(ev); const p = window.AVEditor.toStage(mx, my, ED.t); if (!p) return; const d = Math.max(0.6, Math.min(8, Math.abs(p.x - (now?.x ?? p.x)) * 6)); kf.toX = +p.x.toFixed(3); kf.toRow = +p.row.toFixed(3); kf.dur = +d.toFixed(1); kf.at = +Math.max(0, rel - d).toFixed(2); window.AVEditor.invalidate(); window.AVEditor.frame(ED.t + 0.001); };
    const upK = () => { window.removeEventListener('mousemove', moveK); window.removeEventListener('mouseup', upK); ED.drag = null; $('#edMsg').textContent = `📍 ${chName(id)} will be there at ${fmt(ED.t)}`; changed(); drawAll(); }; window.addEventListener('mousemove', moveK); window.addEventListener('mouseup', upK); return; }
  const move = (ev) => { const [mx, my] = ovXY(ev); const p = window.AVEditor.toStage(mx, my, ED.t); if (!p) return; const P = (((ed().pos ||= {})[sc.index] ||= {})[id] ||= {}); P.x = +p.x.toFixed(3); P.row = +p.row.toFixed(3); P.seat = -1; changed(); };
  const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); ED.drag = null; drawSide(); }; window.addEventListener('mousemove', move); window.addEventListener('mouseup', up); };

// ---------- audio panel ----------
function drawAudio() { const mx = (ED.tl.mix ||= {}); $('#edAudio').innerHTML = `<h3>Sound</h3>
  <div class="row"><label>Voices<input type="range" id="aV" min="0" max="1.5" step="0.05" value="${mx.voice ?? 1}"></label><label>Music<input type="range" id="aM" min="0" max="1.5" step="0.05" value="${mx.music ?? 1}"></label><label>Effects &amp; ambience<input type="range" id="aX" min="0" max="1.5" step="0.05" value="${mx.sfx ?? 1}"></label></div>
  <div class="row"><label>Music style<select id="aMood"><option value="">Genre default (${esc(ED.mood)})</option>${ED.moods.map((m) => `<option${m === mx.mood ? ' selected' : ''}>${m}</option>`).join('')}</select></label><div><div class="small muted">${mx.musicName ? 'Your music: ' + esc(mx.musicName) : 'Your own music file (mp3 / wav)'}</div><div class="btns"><button id="aFile" class="ghost">Choose music…</button>${mx.musicWav ? '<button id="aFileX" class="ghost">Use generated music</button>' : ''}</div></div></div>
  <div class="btns"><button id="aApply" class="primary">Update sound</button><span class="small muted">Mute a single line: click it in the Dialogue track.</span></div>`;
  const set = (k) => (e) => { mx[k] = +e.target.value; ED.audioDirty = true; }; $('#aV').oninput = set('voice'); $('#aM').oninput = set('music'); $('#aX').oninput = set('sfx');
  $('#aMood').onchange = (e) => { mx.mood = e.target.value || undefined; ED.audioDirty = true; };
  $('#aFile').onclick = async () => { const r = await api.call('editor:music', { id: ED.id }); if (r) { mx.musicWav = r.file; mx.musicName = r.name; ED.audioDirty = true; drawAudio(); } };
  const x = $('#aFileX'); if (x) x.onclick = () => { delete mx.musicWav; delete mx.musicName; ED.audioDirty = true; drawAudio(); };
  $('#aApply').onclick = remix; }
async function remix() { $('#edMsg').textContent = 'Mixing the sound…'; const t = ED.t; audio.src = await api.call('editor:remix', { id: ED.id, tl: strip() }); audio.currentTime = t; ED.audioDirty = false; $('#edMsg').textContent = 'Sound updated ✓'; }

// ---------- buttons ----------
$('#edPlay').onclick = () => play(); $('#edScrub').oninput = (e) => seek(+e.target.value); $('#edWide').onchange = frame;
$('#edBack').onclick = () => seek(Math.round(ED.t) - 1); $('#edFwd').onclick = () => seek(Math.round(ED.t) + 1);
$('#edTracks').addEventListener('wheel', (e) => { if (!ED) return; const tr = $('#edTracks');
  if (e.ctrlKey || e.metaKey) { e.preventDefault(); const box = tr.getBoundingClientRect(); const tAt = (e.clientX - box.left + tr.scrollLeft) / PX; PX = Math.max(+$('#edZoom').min || 4, Math.min(+$('#edZoom').max || 200, PX * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); $('#edZoom').value = PX; drawTracks(); tr.scrollLeft = Math.max(0, tAt * PX - (e.clientX - box.left)); drawTracks(); }
  else if (!e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); tr.scrollLeft += e.deltaY; drawTracks(); } }, { passive: false });
function delSel() { const [k, i] = ED.sel.split(':'); const arr = k === 'act' ? ed().acts : k === 'face' ? ed().faces : k === 'walk' ? ed().walks : k === 'sfx' ? ED.tl.mix?.sfxList : k === 'mycam' ? ed().cams : k === 'text' ? ed().texts : k === 'pose' ? ed().poses : null; if (!arr) return; arr.splice(+i, 1); if (k === 'sfx') ED.audioDirty = true; ED.sel = null; changed(); drawAll(); $('#edMsg').textContent = '🗑 Deleted (Ctrl+Z brings it back)'; }
function pasteItem({ k, o }, dup) { const t = dup ? (k === 'sfx' ? o.t + 1.5 : k === 'mycam' ? o.t1 : (ED.tl.scenes[o.scene]?.start || 0) + o.at + (o.dur || 2)) : ED.t; const sc = sceneAt(t); const x = JSON.parse(JSON.stringify(o));
  if (k === 'sfx') { x.t = +t.toFixed(2); (ED.tl.mix ||= {}).sfxList ||= []; ED.tl.mix.sfxList.push(x); ED.audioDirty = true; ED.sel = 'sfx:' + (ED.tl.mix.sfxList.length - 1); }
  else if (k === 'mycam') { const len = o.t1 - o.t0; x.t0 = +t.toFixed(2); x.t1 = +(t + len).toFixed(2); (ed().cams ||= []).push(x); ED.sel = 'mycam:' + (ed().cams.length - 1); }
  else if (k === 'pose' && !sc.cast.includes(x.char)) { $('#edMsg').textContent = `${chName(x.char)} is not in scene ${sc.index + 1} — cannot paste here.`; return; }
  else if (k === 'pose') { x.scene = sc.index; x.at = +Math.max(0, t - sc.start).toFixed(2); (ed().poses ||= []).push(x); ED.sel = 'pose:' + (ed().poses.length - 1); }
  else if (k === 'text') { x.scene = sc.index; x.at = +Math.max(0, t - sc.start).toFixed(2); (ed().texts ||= []).push(x); ED.sel = 'text:' + (ed().texts.length - 1); }
  else { if (!sc.cast.includes(x.char)) { $('#edMsg').textContent = `${chName(x.char)} is not in scene ${sc.index + 1} — cannot paste here.`; return; } x.scene = sc.index; x.at = +Math.max(0, t - sc.start).toFixed(2); const key = k === 'act' ? 'acts' : k === 'face' ? 'faces' : 'walks'; (ed()[key] ||= []).push(x); ED.sel = k + ':' + (ed()[key].length - 1); }
  changed(); drawAll(); $('#edMsg').textContent = dup ? '⧉ Duplicated' : '📋 Pasted at ' + fmt(t); }
$('#edZoom').oninput = (e) => { const t = ED.t; PX = +e.target.value; drawTracks(); const tr = $('#edTracks'); tr.scrollLeft = Math.max(0, t * PX - tr.clientWidth / 3); drawTracks(); };
$('#edGo').onchange = (e) => { const t = parseT(e.target.value); if (t != null) seek(t); e.target.value = ''; };
$('#edScene').onchange = (e) => { const sc = ED.tl.scenes[+e.target.value]; if (sc) seek(sc.start); };
window.addEventListener('keydown', (e) => { if (!ED || $('#edModal').hidden || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  const mod = e.ctrlKey || e.metaKey; const k_ = e.key.toLowerCase();
  if (mod && k_ === 'z' && !e.shiftKey) { undo(); e.preventDefault(); return; } if (mod && (k_ === 'y' || (k_ === 'z' && e.shiftKey))) { redo(); e.preventDefault(); return; }
  if (mod && k_ === 'c' && ED.sel) { const { k, o } = itemOf(ED.sel); if (o) { ED.clip = { k, o: JSON.parse(JSON.stringify(o)) }; $('#edMsg').textContent = '📋 Copied — Ctrl+V pastes it at the playhead'; } e.preventDefault(); return; }
  if (mod && (k_ === 'v' || k_ === 'd')) { const src = k_ === 'd' && ED.sel ? (() => { const { k, o } = itemOf(ED.sel); return o ? { k, o: JSON.parse(JSON.stringify(o)) } : null; })() : ED.clip; if (src) pasteItem(src, k_ === 'd'); e.preventDefault(); return; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && ED.sel) { delSel(); e.preventDefault(); return; }
  if (e.key === '[' || e.key === ']') { const sc = sceneAt(ED.t); const n = ED.tl.scenes[sc.index + (e.key === ']' ? 1 : -1)]; seek(e.key === '[' && ED.t - sc.start > 1 ? sc.start : n ? n.start : sc.start); e.preventDefault(); return; }
  if (e.key === 'Home') { seek(0); return; } if (e.key === 'End') { seek(ED.tl.duration - 0.1); return; }
  if (e.key === 'ArrowRight') { seek(Math.round(ED.t) + (e.shiftKey ? 10 : 1)); e.preventDefault(); } else if (e.key === 'ArrowLeft') { seek(Math.round(ED.t) - (e.shiftKey ? 10 : 1)); e.preventDefault(); } else if (e.key === ' ') { play(); e.preventDefault(); } }); /* ← → = 1 second, Shift = 10 s, Space = play */
$('#edUndo').onclick = () => undo(); $('#edRedo').onclick = () => redo();
$('#edSave').onclick = async () => { await api.call('editor:save', { id: ED.id, tl: strip() }); ED.dirty = false; $('#edMsg').textContent = 'Saved ✓'; };
$('#edClose').onclick = async () => { if (ED?.playing) play(); if (ED) await api.call('editor:save', { id: ED.id, tl: strip() }); $('#edModal').hidden = true; };
$('#edRender').onclick = async () => { if (ED.playing) play(); if (ED.audioDirty) await remix(); const q = await api.call('editor:render', { id: ED.id, tl: strip() }); $('#edModal').hidden = true; window.AVRenderQueue?.(q); };
window.AVOpenEditor = async (id) => { await openEditor(id); drawAudio(); };

// ---------- draft preview: a real MP4 (with sound) of one part, made in a minute or two ----------
async function previewMp4(from, to) { if (ED.playing) play(); if (ED.audioDirty) await remix(); $('#edMsg').textContent = 'Making the preview MP4…';
  try { const u = await api.call('editor:preview', { id: ED.id, tl: strip(), from, to }); $('#playerVideo').src = u; $('#player').hidden = false; $('#playerVideo').play(); $('#edMsg').textContent = 'Preview ready ✓ (the final video looks the same, with subtitles added)'; }
  catch (e) { $('#edMsg').textContent = '✗ ' + String(e.message || e).replace(/^Error invoking remote method[^:]*: (Error: )?/, ''); } }
$('#edPrevScene').onclick = () => { const sc = sceneAt(ED.t); previewMp4(sc.start, sc.end); };
$('#edPrev30').onclick = () => previewMp4(ED.t, Math.min(ED.tl.duration, ED.t + 30));

// ---------- 🧰 Palette: drag onto the Actions / Sounds tracks, or click = add at the playhead ----------
function palette() { const sc = sceneAt(ED.t); const people = visChars(sc); const cur = ED.palChar && people.includes(ED.palChar) ? ED.palChar : people[0];
  const chip = (o, label) => `<span class="chip pal" draggable="true" data-it='${esc(JSON.stringify(o))}'>${esc(label)}</span>`;
  return `<div class="small muted">Drag a button onto the <b>Actions</b>, <b>Faces / looks</b>, <b>Text</b> or <b>Sounds</b> track at the time you want — or click it to add it at the playhead (${fmt(ED.t)}).</div>
    <label>For<select id="palChar">${people.map((p) => `<option value="${esc(p)}"${p === cur ? ' selected' : ''}>${esc(chName(p))}</option>`).join('')}</select></label>
    ${Object.entries(ACTS).map(([g, list]) => `<div class="palg"><b>${g}</b><div class="chips">${list.map((a) => chip({ type: 'act', name: a }, a.replace('_', ' '))).join('')}</div></div>`).join('')}
    <div class="palg"><b>Face</b><div class="chips">${EMOS.map((e) => chip({ type: 'face', name: e }, e)).join('')}</div></div>
    <div class="palg"><b>Looks at</b><div class="chips">${people.filter((p) => p !== cur).map((p) => chip({ type: 'look', who: p }, '👀 ' + chName(p))).join('') || '<span class="small muted">nobody else in this scene</span>'}</div></div>
    <div class="palg"><b>Poses (body puppet)</b><div class="chips">${Object.entries(window.AVEditor.posePresets || {}).map(([k, v]) => chip({ type: 'pose', name: k }, v.label)).join('')}${chip({ type: 'pose', name: 'custom' }, '✋ Custom (drag yourself)')}</div><div class="small muted">Drop on the <b>Poses</b> track. Then drag the yellow dots on the hands and head in the preview.</div></div>
    <div class="palg"><b>Text styles</b><div class="chips">${Object.entries(window.AVEditor.textStyles || {}).map(([k, v]) => chip({ type: 'text', style: k }, v.label).replace('class="chip pal"', `class="chip pal tx tx-${k}"`)).join('')}</div><div class="small muted">Drag onto the <b>Text</b> track (or click = at the playhead).</div></div>
    <div class="palg"><b>Sound effects</b><div class="chips">${GEN_SFX.map((g) => chip({ type: 'sfx', gen: g, name: g }, '🔊 ' + g)).join('')}${ED.sounds.filter((x) => x.kind === 'sfx').map((x) => chip({ type: 'sfx', file: x.file, name: x.name }, '🎧 ' + x.name)).join('')}</div><div class="small muted">Add your own sounds in Settings → Music &amp; sound library.</div></div>`; }
function bindPalette() { const sel = $('#palChar'); if (sel) { ED.palChar = sel.value; sel.onchange = () => { ED.palChar = sel.value; drawSide(); }; }
  $('#edSide').querySelectorAll('.pal').forEach((c) => { c.ondragstart = (e) => e.dataTransfer.setData('text/plain', c.dataset.it); c.onclick = () => addItem(JSON.parse(c.dataset.it), ED.t); }); }

// ---------- 🩺 Video Doctor ----------
function doctorHtml() { const L = ED.issues; return `<div class="small muted">Checks every second of the video for common problems. Each problem has <b>Go</b> (jump there) and <b>Fix</b>.</div>
  <div class="btns"><button id="docRun" class="primary">Check the video</button>${L?.length ? '<button id="docAll" class="ghost">Fix all</button>' : ''}</div>
  ${L == null ? '' : L.length ? `<div class="doclist">${L.map((x, i) => `<div class="docit${x.fixed ? ' fixed' : ''}"><div><b>${esc(x.title)}</b><div class="small muted">${fmt(x.t)} · scene ${x.scene + 1} · ${esc(x.text)}</div></div><div class="btns"><button class="ghost small-btn" data-go="${i}">Go</button>${x.fixed ? '✓' : `<button class="primary small-btn" data-fix="${i}">Fix</button>`}</div></div>`).join('')}</div>` : '<div class="ok">✓ No problems found.</div>'}`; }
function bindDoctor() { const on = (s_, fn) => { const el = $(s_); if (el) el.onclick = fn; };
  on('#docRun', async () => { $('#docRun').disabled = true; $('#edMsg').textContent = 'Checking…'; ED.issues = await checkVideo(); $('#edMsg').textContent = `Video Doctor: ${ED.issues.length} problem(s)`; drawSide(); });
  on('#docAll', () => { for (const x of ED.issues) if (!x.fixed) { x.fix(); x.fixed = true; } changed(); drawAll(); });
  $('#edSide').querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => seek(ED.issues[+b.dataset.go].t)));
  $('#edSide').querySelectorAll('[data-fix]').forEach((b) => (b.onclick = () => { const x = ED.issues[+b.dataset.fix]; x.fix(); x.fixed = true; changed(); drawAll(); })); }
async function checkVideo() { const tl = ED.tl; const out = []; const seen = new Set(); const step = tl.duration > 1800 ? 2 : 1; const add = (key, o) => { if (seen.has(key)) return; seen.add(key); out.push(o); };
  const P = (sc, id) => (((ed().pos ||= {})[sc] ||= {})[id] ||= {});
  for (let t = 0.5; t < tl.duration; t += step) { const I = window.AVEditor.inspect(t); if (!I) continue; const free = I.chars.filter((c) => !c.sit && !c.lie && !c.touch);
    for (let i = 0; i < free.length; i++) for (let j = i + 1; j < free.length; j++) { const a = free[i], b = free[j]; if (Math.abs(a.feetY - b.feetY) > 0.03 || Math.abs(a.x - b.x) > I.gapNear * 0.55) continue;
      add(`ov|${I.scene}|${a.id}|${b.id}`, { t, scene: I.scene, title: 'People overlap', text: `${chName(a.id)} and ${chName(b.id)} stand inside each other`, fix: () => { const sc = tl.scenes[I.scene]; const ppl = visChars(sc); ppl.forEach((id, k) => { const p = P(I.scene, id); if (p.seat == null || p.seat === -1) { p.x = +(0.2 + (0.6 * k) / Math.max(1, ppl.length - 1 || 1)).toFixed(3); p.seat = -1; } }); } }); }
    for (const c of I.chars) if (!c.leaving && (c.x < 0.05 || c.x > 0.95)) add(`off|${I.scene}|${c.id}`, { t, scene: I.scene, title: 'Person at the edge / outside the picture', text: chName(c.id), fix: () => { const p = P(I.scene, c.id); p.x = c.x < 0.5 ? 0.14 : 0.86; p.seat = -1; } });
    if (I.speaker && I.speaker !== 'narrator') { const sp = I.chars.find((c) => c.id === I.speaker); const l = tl.lines.find((x) => t >= x.start && t < x.end);
      if (!sp && l) add(`hid|${l.id}`, { t, scene: I.scene, title: 'Speaker not on screen', text: `${chName(I.speaker)} talks but is not visible`, fix: () => (ed().cams ||= []).push({ t0: l.start, t1: l.end, type: 'wide' }) });
      if (sp?.back && l) add(`back|${l.id}`, { t, scene: I.scene, title: 'Talking with the back to the camera', text: chName(I.speaker), fix: () => { const p = P(I.scene, I.speaker); p.face = sp.x < 0.5 ? 1 : -1; } }); }
    if ((t | 0) % 10 === 0) await new Promise((r) => setTimeout(r, 0)); }
  const cams = [...tl.shots, ...(ed().cams || [])]; for (const s of cams) { if (s.t1 - s.t0 > 12) add(`long|${s.t0}`, { t: s.t0, scene: sceneAt(s.t0).index, title: 'Very long shot', text: `${Math.round(s.t1 - s.t0)} s with the same camera`, fix: () => { const m = (s.t0 + s.t1) / 2; const people = visChars(sceneAt(m)); (ed().cams ||= []).push({ t0: m, t1: s.t1, type: people.length > 1 ? 'two' : 'speaker', char: people[0], move: 'smooth' }); } }); }
  let run = null; for (const l of tl.lines) { if (run && run.char === l.char && l.start - run.end < 1.5) { run.end = l.end; run.n++; } else { if (run && run.end - run.start > 15 && run.n > 2) { const r = run; add(`mono|${r.start}`, { t: r.start, scene: sceneAt(r.start).index, title: 'Long speech without a reaction', text: `${chName(r.char)} talks ${Math.round(r.end - r.start)} s`, fix: () => { const ppl = visChars(sceneAt(r.start)).filter((p) => p !== r.char); if (ppl[0]) (ed().cams ||= []).push({ t0: (r.start + r.end) / 2, t1: (r.start + r.end) / 2 + 2.5, type: 'react', char: ppl[0] }); } }); } run = { char: l.char, start: l.start, end: l.end, n: 1 }; } }
  const mx = tl.mix || {}; if ((mx.voice ?? 1) > 1.3 || (mx.music ?? 1) > 1.3 || (mx.sfx ?? 1) > 1.3) add('loud', { t: 0, scene: 0, title: 'Sound may be too loud', text: 'a volume slider is above 130%', fix: () => { for (const k of ['voice', 'music', 'sfx']) if ((mx[k] ?? 1) > 1.3) mx[k] = 1.1; ED.audioDirty = true; } });
  return out.sort((a, b) => a.t - b.t); }

// ---------- 📐 Scene templates ----------
function templateOf(sc, name) { const ppl = visChars(sc); const ix = (id) => ppl.indexOf(id); const rel = (t) => +(t - sc.start).toFixed(2); const inSc = (x) => x.scene === sc.index && ix(x.char) >= 0;
  return { name, people: ppl.length, pos: ppl.map((id) => ed().pos?.[sc.index]?.[id] || null), walks: (ed().walks || []).filter(inSc).map((w) => ({ ...w, char: ix(w.char) })), acts: (ed().acts || []).filter(inSc).map((a) => ({ ...a, char: ix(a.char) })),
    faces: (ed().faces || []).filter(inSc).map((f) => ({ ...f, char: ix(f.char), lookAt: f.lookAt ? ix(f.lookAt) : undefined })), cams: (ed().cams || []).filter((c) => c.t0 >= sc.start && c.t0 < sc.end).map((c) => ({ ...c, t0: rel(c.t0), t1: rel(c.t1), char: c.char ? ix(c.char) : undefined, listener: c.listener ? ix(c.listener) : undefined })), trans: ed().trans?.[sc.index] }; }
function applyTemplate(t, sc) { const ppl = visChars(sc); const who = (i) => (i == null || i < 0 ? undefined : ppl[i]); const E_ = ed(); const len = sc.end - sc.start;
  E_.pos ||= {}; E_.pos[sc.index] = {}; t.pos.forEach((p, i) => { if (p && ppl[i]) E_.pos[sc.index][ppl[i]] = { ...p }; });
  for (const k of ['walks', 'acts', 'faces']) { E_[k] = (E_[k] || []).filter((x) => x.scene !== sc.index); for (const x of t[k] || []) { const c = who(x.char); if (c && x.at < len) E_[k].push({ ...x, scene: sc.index, char: c, ...(k === 'faces' && x.lookAt != null ? { lookAt: who(x.lookAt) } : {}) }); } }
  E_.cams = (E_.cams || []).filter((c) => !(c.t0 >= sc.start && c.t0 < sc.end)); for (const c of t.cams || []) if (c.t0 < len) E_.cams.push({ ...c, t0: sc.start + c.t0, t1: Math.min(sc.end, sc.start + c.t1), char: who(c.char), listener: who(c.listener) });
  if (t.trans) (E_.trans ||= {})[sc.index] = t.trans; changed(); drawAll(); }
window.__edState = () => ED && { acts: (ED.tl.edits?.acts || []).length, undo: ED.undo?.length || 0, redo: ED.redo?.length || 0 };
