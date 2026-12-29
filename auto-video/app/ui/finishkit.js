// v1.77 ✨ Finishing: everything that makes a video look and sound finished, in one place and in plain words
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
import { BIG_KINDS, bigLines } from '../../remotion/engine/drama.js';
export const FIN_DEF = { room: 1, steps: 1, drama: 1, space: 1, flow: 1 };
export const FIN_SOUND = ['loud', 'level', 'room', 'steps', 'lip', 'space', 'flow'];
const LOUD = [[-14, 'YouTube level (best)'], [-18, 'Softer'], [-11, 'Extra loud'], [0, 'Leave as it is']];
const LIGHT = [['auto', '🪄 From the story'], ['normal', '☀️ Bright'], ['dim', '🌥 Low light'], ['dark', '🌑 Lights off']];
const mm = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// X: what the editor gives — { ED, ed, changed, drawSide, sceneAt, chName, is3D, play, remix, seek, frame, bgmOn, drawAudio, drawTracks, msg, check }
export function finishHtml(X) {
  const { ED } = X; const F = X.ed().finish || {}; const mx = ED.tl.mix || {}; const sc = X.sceneAt(ED.t); const d3 = X.is3D(); const L = X.ed().light || {}; const q = ED.qc;
  const row = (k, lab, help, min, max, st, def, lo, hi) => `<div class="liferow"><label>${lab} <b class="finv" id="fnv_${k}">${show(k, F[k] ?? def)}</b><input type="range" data-fn="${k}" min="${min}" max="${max}" step="${st}" value="${F[k] ?? def}"></label><div class="finends small muted"><span>${lo}</span><span>${hi}</span></div><span class="small muted">${help}</span></div>`;
  const tog = (k, lab, help, on) => `<label class="check fintog"><input type="checkbox" data-fnt="${k}"${on ? ' checked' : ''}><span>${lab}<small class="muted">${help}</small></span></label>`;
  const grp = (id, icon, name, sum, body) => `<details class="fingrp" data-fg="${id}"${(ED.finOpen ||= { sound: 1 })[id] ? ' open' : ''}><summary><span>${icon} ${name}</span><small class="muted">${sum}</small></summary><div>${body}</div></details>`;
  const DR = +F.drama > 0; const bigs = DR ? bigLines(ED.tl) : []; const offs = DR ? ED.tl.lines.filter((l) => X.ed().big?.[l.id] === 'off') : []; const bigRow = (l, kind) => `<div class="docit${kind === 'off' ? ' fixed' : ''}"><div><b>${esc((l.hinglish || l.text || '').slice(0, 60))}</b><div class="small muted">${mm(l.start)} · ${esc(X.chName(l.char))}</div></div><div class="btns"><button class="ghost small-btn" data-bgo="${l.id}">▶ Play</button><select data-bk="${l.id}">${Object.entries(BIG_KINDS).map(([k, n]) => `<option value="${k}"${k === kind ? ' selected' : ''}>${n}</option>`).join('')}<option value="off"${kind === 'off' ? ' selected' : ''}>✕ Not a big moment</option></select></div></div>`;
  const cur = L[sc.index] || 'auto'; const nLight = ED.tl.scenes.filter((s) => (L[s.index] || s.light) && (L[s.index] || s.light) !== 'normal').length;
  const loud = F.loud ?? -14; const bg = X.bgmOn();
  return `<div class="finhead"><h3>✨ Finishing</h3><div class="small muted">The last polish. Change anything — the preview follows at once, and Ctrl+Z takes it back.</div></div>
  <div class="btns"><button id="fnAuto" class="primary" title="checks the whole video, repairs what can be repaired and switches the recommended settings on">🪄 Do it for me</button><button id="fnReset" class="ghost">↺ Recommended</button></div>
  ${ED.finNote ? `<div class="ok small" id="fnNote">${esc(ED.finNote)}</div>` : ''}
  ${grp('sound', '🔊', 'Sound', loud === -14 ? 'YouTube level' : loud === 0 ? 'as it is' : loud + ' LUFS', `
    <div class="finlab">How loud</div><div class="chips finchips">${LOUD.map(([v, t]) => `<span class="chip${loud === v ? ' on' : ''}" data-fnl="${v}">${t}</span>`).join('')}</div>
    ${tog('level', 'Every voice equally loud', 'nobody is too quiet or too loud', F.level !== false)}
    ${row('room', '🏠 Soft room sound', 'so it never goes completely silent between two lines', 0, 2, 0.1, 0, 'off', 'more')}
    ${row('steps', '👣 Footsteps &amp; doors', 'soft steps when somebody walks, a door when they come in', 0, 2, 0.1, 0, 'off', 'more')}
    ${row('space', '🏛 The place is heard in the voice', 'echo in an old haveli, open outside, thin on the phone', 0, 1.5, 0.1, 0, 'off', 'more')}
    ${tog('bgm', '🎵 Background music', 'soft music under the whole video', bg)}
    ${bg ? `<div class="liferow"><label>Music volume <b class="finv" id="fnMv">${Math.round((mx.music ?? 1) * 100)}%</b><input type="range" id="fnMus" min="0" max="1.5" step="0.05" value="${mx.music ?? 1}"></label></div>${row('flow', '🎼 Music follows the story', 'grows slowly before a scary moment, stops at a reveal, swells at good news. It uses the big moments below', 0, 1.5, 0.1, 0, 'off', 'more')}` : ''}
    <div class="btns"><button id="fnListen" class="ghost">▶ Listen from here</button></div>`)}
  ${grp('light', '💡', 'Light &amp; place', nLight ? `${nLight} dark scene${nLight > 1 ? 's' : ''}` : 'all bright', `
    <div class="finlab">Scene ${sc.index + 1} — ${esc((sc.summary || '').slice(0, 44)) || 'this scene'}</div><div class="chips finchips">${LIGHT.map(([v, t]) => `<span class="chip${cur === v ? ' on' : ''}" data-fli="${v}">${t}</span>`).join('')}</div>
    <div class="small muted">"From the story" reads the words: dark until somebody puts the light on. "Puts the light on / off" also works as an action.</div>
    ${row('dark', '🌑 How dark is dark', 'less = faces are easier to see', 0.2, 1, 0.05, 0.8, 'a little', 'very')}
    <div class="btns"><button id="fnPlace" class="ghost">🏞 Change the place of this scene</button></div>
    ${ED.tl.scenes.length > 1 ? `<div class="finlab">All scenes</div><div class="finsc">${ED.tl.scenes.slice(0, 60).map((s) => `<label class="small"><a href="#" data-fgo="${s.index}">${s.index + 1}. ${esc((s.summary || s.location || 'Scene').slice(0, 26))}</a><select data-fls="${s.index}">${LIGHT.map(([v, t]) => `<option value="${v}"${(L[s.index] || 'auto') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`).join('')}</div>` : ''}`)}
  ${grp('big', '🎭', 'Big moments', DR ? (bigs.length ? bigs.length + ' in this video' : 'none found') : 'off', `
    <label class="check fintog"><input type="checkbox" id="fnDrama"${DR ? ' checked' : ''}><span>Make the big moments strong<small class="muted">bad news, a secret, a threat, "somebody is there": the face changes first, then the camera comes near, then the others react. New videos also wait a moment before the line</small></span></label>
    ${DR ? `<div class="doclist finbig">${[...bigs.map((b) => [b.l, b.kind]), ...offs.map((l) => [l, 'off'])].sort((a, b) => a[0].start - b[0].start).map(([l, k]) => bigRow(l, k)).join('') || '<div class="small muted">No line sounds like a big moment. Stop the video at a line and press the button.</div>'}</div><div class="btns"><button id="fnBigAdd" class="ghost">＋ Make the line at the playhead a big moment</button></div>` : ''}`)}
  ${grp('people', '🧍', 'People &amp; camera', d3 ? '3D' : '2D', `
    ${d3 ? row('near3', '🎥 Wide shots come nearer', 'people are bigger in the wide view; everybody stays in the picture', 0, 1.3, 0.05, 1, 'far', 'near') + row('face3', '🌙 Faces at night', 'a soft light on the faces only; the place stays dark', 0, 2, 0.1, 1, 'dark', 'bright') + tog('old3', '👴 Old people look old', 'white hair, beard for men, a small stoop', F.old3 !== false)
      : row('faces', '🤗 Faces stay visible in a hug', 'space between two heads', 0, 1.5, 0.1, 1, 'close', 'apart')}
    ${tog('marksIn', '❓ "?" and "!" stay inside the picture', 'in a close-up they come down beside the face', F.marksIn !== false)}`)}
  ${grp('lips', '👄', 'Lips &amp; voice', F.lip ? (F.lip > 0 ? '+' : '') + F.lip + ' ms' : 'matched', `
    ${row('lip', 'Voice earlier or later', 'the app matches them by itself. Move it only if your speaker or headphones are late', -300, 300, 10, 0, 'voice first', 'mouth first')}
    <div class="btns"><button id="fnLine" class="ghost">▶ Play a line to check</button>${F.lip ? '<button id="fnLip0" class="ghost">↺ 0 ms</button>' : ''}</div>`)}
  ${grp('check', '✅', 'Check', ED.issues?.length || q?.issues?.length ? `${(ED.issues || []).filter((i) => !i.fixed).length + (q?.issues || []).filter((i) => !i.fixed).length} to look at` : 'before and after export', `
    ${tog('qc', 'Check the finished MP4 by itself', 'after each export: low sound, silence, dark or black picture, heads cut off. The result is shown in the queue and in My videos', F.qc !== false)}
    <div class="btns"><button id="fnCheck" class="ghost">🩺 Check this video now</button></div>
    ${ED.issues ? (ED.issues.length ? `<div class="doclist">${ED.issues.map((x, i) => item(x, i, 'fd')).join('')}</div>` : '<div class="ok small">✓ No problems found in the picture.</div>') : ''}
    ${q ? `<div class="finlab">In the exported MP4${q.lufs != null ? ` (sound ${q.lufs} LUFS)` : ''}</div>${q.issues.length ? `<div class="doclist">${q.issues.map((x, i) => item(x, i, 'fq')).join('')}</div>` : '<div class="ok small">✓ Nothing wrong.</div>'}` : ''}`)}`;
}
const item = (x, i, k) => `<div class="docit${x.fixed ? ' fixed' : ''}"><div><b>${esc(x.title)}</b><div class="small muted">${mm(x.t)} · ${esc(x.text)}</div></div><div class="btns"><button class="ghost small-btn" data-${k}go="${i}">Go</button>${x.fixed ? '✓' : `<button class="primary small-btn" data-${k}="${i}">Fix</button>`}</div></div>`;
const show = (k, v) => (k === 'lip' ? (+v ? (v > 0 ? '+' : '') + v + ' ms' : 'matched') : +v === 0 ? 'off' : Math.round(v * 100) + '%');

// what the Fix buttons of the exported-video check do
export function fixQc(X, x) {
  const { ED } = X; const E = X.ed(); const F = (E.finish ||= {}); const at = ED.tl.scenes.filter((s) => s.start < x.t1 + 0.01 && s.end > x.t);
  if (x.kind === 'quiet' || x.kind === 'mute') { F.loud = -14; F.level = true; const mx = (ED.tl.mix ||= {}); if ((mx.voice ?? 1) < 0.5) mx.voice = 1; ED.audioDirty = true; }
  else if (x.kind === 'silence') { F.room = Math.max(1, F.room || 0); ED.audioDirty = true; }
  else if (x.kind === 'dark' || x.kind === 'black') { F.dark = Math.min(0.55, F.dark ?? 0.8); for (const s of at) { const now = E.light?.[s.index] || s.light; if (now === 'dark' && x.kind === 'dark') (E.light ||= {})[s.index] = 'dim'; const g = E.grade?.[s.index]; if (g && g.preset) g.amount = Math.min(0.4, g.amount ?? 0.85); if (!g && ED.tl.look === 'horror') (E.light ||= {})[s.index] = 'normal'; } }
  else if (x.kind === 'head') (E.cams ||= []).push({ t0: Math.max(0, x.t), t1: x.t1, type: 'wide' });
  x.fixed = true; ED.qcFixed = true;
}

export function bindFinish(X, root) {
  const { ED } = X; const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)]; const F = () => (X.ed().finish ||= {});
  const upd = (sound) => { if (sound) ED.audioDirty = true; ED.finNote = null; X.changed(); X.drawSide(); };
  $$('.fingrp').forEach((d) => (d.ontoggle = () => { ED.finOpen[d.dataset.fg] = d.open ? 1 : 0; }));
  $$('[data-fn]').forEach((r) => { const k = r.dataset.fn; r.oninput = () => { F()[k] = +r.value; $('#fnv_' + k).textContent = show(k, +r.value); if (FIN_SOUND.includes(k)) ED.audioDirty = true; else { window.AVEditor.invalidate(); X.frame(); } }; r.onchange = () => { X.changed(); X.drawSide(); }; });
  $$('[data-fnt]').forEach((c) => (c.onchange = () => { const k = c.dataset.fnt; if (k === 'bgm') { const mx = (ED.tl.mix ||= {}); mx.bgOn = c.checked; if (c.checked && mx.music == null) mx.music = 0.6; upd(true); X.drawTracks(); X.drawAudio(); return; } if (c.checked) delete F()[k]; else F()[k] = false; upd(FIN_SOUND.includes(k)); if (k === 'old3') X.reload(); }));
  { const both = () => { ED.audioDirty = true; window.AVEditor.invalidate(); upd(true); X.drawTracks(); X.frame(); }; const setBig = (id, k) => { ((X.ed().big ||= {}))[id] = k; both(); };
    const dc = $('#fnDrama'); if (dc) dc.onchange = () => { F().drama = dc.checked ? 1 : 0; both(); };
    $$('[data-bk]').forEach((s) => (s.onchange = () => setBig(s.dataset.bk, s.value))); $$('[data-bgo]').forEach((b) => (b.onclick = () => { const l = ED.tl.lines.find((x) => String(x.id) === b.dataset.bgo); if (l) X.play(Math.max(0, l.start - 1), Math.min(ED.tl.duration, l.end + 1.6)); }));
    const ad = $('#fnBigAdd'); if (ad) ad.onclick = () => { const D = ED.tl.lines.filter((l) => l.char !== 'narrator'); const l = D.find((q) => ED.t >= q.start - 0.3 && ED.t <= q.end + 0.3); if (!l) { X.msg('Stop the video on a line of dialogue first'); return; } setBig(l.id, bigLines(ED.tl).find((b) => b.id === l.id)?.kind || 'truth'); ED.finNote = 'Big moment added. Choose its kind in the list.'; X.drawSide(); }; }
  $$('[data-fnl]').forEach((b) => (b.onclick = () => { F().loud = +b.dataset.fnl; upd(true); }));
  const light = (i, v) => { const L = (X.ed().light ||= {}); if (v === 'auto') delete L[i]; else L[i] = v; upd(); };
  $$('[data-fli]').forEach((b) => (b.onclick = () => light(X.sceneAt(ED.t).index, b.dataset.fli))); $$('[data-fls]').forEach((s) => (s.onchange = () => { const i = +s.dataset.fls; const sc = ED.tl.scenes[i]; if (X.sceneAt(ED.t).index !== i) X.seek(sc.start + Math.min(1.5, (sc.end - sc.start) / 2)); light(i, s.value); }));
  $$('[data-fgo]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); const sc = ED.tl.scenes[+a.dataset.fgo]; X.seek(sc.start + Math.min(1.5, (sc.end - sc.start) / 2)); X.drawSide(); }));
  const mus = $('#fnMus'); if (mus) { mus.oninput = () => { (ED.tl.mix ||= {}).music = +mus.value; $('#fnMv').textContent = Math.round(mus.value * 100) + '%'; ED.audioDirty = true; }; mus.onchange = () => { X.changed(); X.drawAudio(); }; }
  const on = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  on('#fnListen', () => X.play(ED.t, Math.min(ED.tl.duration, ED.t + 10)));
  on('#fnPlace', () => document.querySelector('#edRail [data-cat="bgs"]')?.click());
  on('#fnLine', () => { const L = ED.tl.lines.filter((l) => l.char !== 'narrator'); const l = L.find((q) => q.end > ED.t) || L[0]; if (l) X.play(Math.max(0, l.start - 0.4), l.end + 0.4); else X.msg('No dialogue in this video'); });
  on('#fnLip0', () => { delete F().lip; upd(true); });
  on('#fnReset', () => { X.ed().finish = { ...FIN_DEF }; upd(true); ED.finNote = 'Recommended settings are on.'; X.drawSide(); });
  const check = async () => { X.msg('Checking…'); ED.issues = await X.check(); };
  on('#fnCheck', async (e) => { e.currentTarget.disabled = true; await check(); ED.finOpen.check = 1; X.msg(ED.issues.length ? `${ED.issues.length} thing(s) to look at` : 'No problems found ✓'); X.drawSide(); });
  const one = (L, i) => { const x = L[i]; if (!x) return; x.fix(); x.fixed = true; upd(); X.drawTracks(); };
  $$('[data-fd]').forEach((b) => (b.onclick = () => one(ED.issues, +b.dataset.fd))); $$('[data-fdgo]').forEach((b) => (b.onclick = () => X.seek(ED.issues[+b.dataset.fdgo].t)));
  $$('[data-fq]').forEach((b) => (b.onclick = () => { fixQc(X, ED.qc.issues[+b.dataset.fq]); upd(); X.drawTracks(); })); $$('[data-fqgo]').forEach((b) => (b.onclick = () => X.seek(Math.min(ED.tl.duration - 0.1, ED.qc.issues[+b.dataset.fqgo].t + 0.05))));
  on('#fnAuto', async (e) => { const b = e.currentTarget; b.disabled = true; b.textContent = 'Working…'; try { const f = F(); if (f.loud == null || f.loud === 0) f.loud = -14; delete f.level; f.room = f.room || 1; f.steps = f.steps || 1; f.drama = f.drama || 1; f.space = f.space || 1; f.flow = f.flow || 1; delete f.marksIn; delete f.old3; if ((f.face3 ?? 1) < 0.6) delete f.face3; if ((f.faces ?? 1) < 0.8) delete f.faces; if ((f.near3 ?? 1) < 0.6) delete f.near3; if (Math.abs(f.lip || 0) > 150) delete f.lip;
      await check(); let n = 0; for (const x of ED.issues) if (!x.fixed) { try { x.fix(); x.fixed = true; n++; } catch {} } for (const x of ED.qc?.issues || []) if (!x.fixed) { fixQc(X, x); n++; } ED.audioDirty = true; X.changed(); await X.remix();
      ED.finNote = `Done: YouTube loudness, room sound, footsteps, big moments and the sound of the place are on${n ? `, ${n} problem${n > 1 ? 's' : ''} repaired (see Check)` : ', no problems found in the picture'}. Ctrl+Z takes it back.`; if (n) ED.finOpen.check = 1; } catch (err) { X.msg('✗ ' + (err.message || err)); } X.drawTracks(); X.drawSide(); });
}
