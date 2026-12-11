// VM Cartoon Studio — 🧊 3D Character Builder: pick a 3D body, choose clothes / hair colours and height, see it walk in 3D, save it.
// The saved character plays in the 3D styles with exactly this body and these colours.
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const SW = { top: ['#3a6ea5', '#c0283a', '#2f8f5b', '#e8a33d', '#7a4fa0', '#1f9aa5', '#f4f4f2', '#16161c', '#d94f8a', '#8a5a2b'], bottom: ['#2f3a4f', '#3b3b48', '#5d4037', '#1c1c22', '#37474f', '#283593', '#f2c418', '#795548', '#f4f4f2'], hair: ['#1c1612', '#2b1d14', '#4a2f1d', '#6b4a2b', '#8a5a2b', '#a33b1d', '#d9d9de', '#f2c418'] };
const B = { list: [], c: { name: '', gender: 'male', age: 'adult', model: '', top_color: '#3a6ea5', bottom_color: '#2f3a4f', hair_color: '#1c1612', size: 1 }, t: 0 };

const modal = document.createElement('div'); modal.id = 'c3dModal'; modal.className = 'modal'; modal.hidden = true;
modal.innerHTML = `<div class="card wide c3d"><div class="qhead"><div><b>🧊 3D Character Builder</b><div class="small muted">Pick a 3D body, then colours and height. It walks in the preview. Saved characters play in the 3D styles (Toon 3D, Anime 3D, Realistic 3D).</div></div><div class="btns"><button id="c3dClose" class="ghost">✕ Close</button></div></div>
  <div class="c3dgrid"><div class="c3dview"><canvas id="c3dCanvas" width="460" height="560"></canvas><div id="c3dInfo" class="small muted"></div></div>
  <div class="c3dform">
    <div class="row"><label>Name<input id="c3dName" placeholder="e.g. Inspector Vikram"></label><label>Boy / girl<select id="c3dGender"><option value="male">Male</option><option value="female">Female</option></select></label><label>Age<select id="c3dAge"><option value="child">Child</option><option value="young">Young</option><option value="adult" selected>Adult</option><option value="old">Old</option></select></label></div>
    <div class="small"><b>1. Body</b> <span class="muted">(3D models — import more in Characters → 3D models)</span></div><div id="c3dBodies" class="c3dbodies"></div>
    <div class="small"><b>2. Colours</b></div>
    ${[['top', 'Shirt / top'], ['bottom', 'Trousers / skirt'], ['hair', 'Hair']].map(([k, l]) => `<div class="c3drow"><span>${l}</span><div class="sw">${SW[k].map((c) => `<i data-k="${k}" data-c="${c}" style="background:${c}"></i>`).join('')}<input type="color" data-k="${k}"></div></div>`).join('')}
    <label class="small"><b>3. Height</b> <input type="range" id="c3dSize" min="0.8" max="1.2" step="0.02" value="1"></label>
    <div class="btns"><button id="c3dRandom" class="ghost">🎲 Random colours</button><button id="c3dSave" class="primary">💾 Save 3D character</button></div><div id="c3dMsg" class="small"></div>
    <div class="small muted">Some 3D models have fixed clothes — the colours change only what the model allows (most built-in toon / anime models: shirt, trousers and hair).</div>
  </div></div></div>`;
document.body.appendChild(modal);

const bodies = () => B.list.filter((m) => (m.styles || []).some((s) => ['toon', 'anime', 'realistic'].includes(s)));
function drawBodies() { $('#c3dBodies').innerHTML = bodies().map((m) => `<button type="button" class="${m.id === B.c.model ? 'on' : ''}" data-m="${esc(m.id)}"><b>${esc(String(m.name || m.id).replace(/[_-]+/g, ' '))}</b><small>${esc([m.gender, m.age, (m.styles || []).join('/')].filter(Boolean).join(' · '))}</small></button>`).join('') || '<div class="small muted">No 3D models yet — run the setup (Dashboard → Studio health) or import a .vrm in Characters.</div>'; }
function syncForm() { const c = B.c; $('#c3dName').value = c.name; $('#c3dGender').value = c.gender; $('#c3dAge').value = c.age; $('#c3dSize').value = c.size;
  modal.querySelectorAll('.sw i').forEach((i) => i.classList.toggle('on', B.c[i.dataset.k + '_color'] === i.dataset.c)); modal.querySelectorAll('.sw input[type=color]').forEach((i) => (i.value = B.c[i.dataset.k + '_color'])); }
function preview() { clearTimeout(B.t); B.t = setTimeout(async () => { const m = B.list.find((x) => x.id === B.c.model); if (!m || !window.AVPreview) return; $('#c3dInfo').textContent = 'Loading the 3D model…';
  const r = await window.AVPreview.show($('#c3dCanvas'), { ...m, ...B.c, name: B.c.name || m.name }); $('#c3dInfo').textContent = r.ok ? `✓ ${r.rig || ''} · lip-sync: ${r.lipSync ? 'yes' : 'head only'}` : '✗ ' + (r.error || 'could not load'); }, 250); }
modal.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-m]'); if (b) { B.c.model = b.dataset.m; const m = B.list.find((x) => x.id === B.c.model); if (m?.gender) B.c.gender = m.gender; if (m?.age) B.c.age = m.age; drawBodies(); syncForm(); preview(); return; }
  const s = e.target.closest('.sw i'); if (s) { B.c[s.dataset.k + '_color'] = s.dataset.c; syncForm(); preview(); return; }
  if (e.target.closest('#c3dRandom')) { for (const k of ['top', 'bottom', 'hair']) B.c[k + '_color'] = SW[k][Math.floor(Math.random() * SW[k].length)]; syncForm(); preview(); return; }
  if (e.target.closest('#c3dClose')) { modal.hidden = true; window.AVPreview?.stop(); return; }
  if (e.target.closest('#c3dSave')) { if (!B.c.model) { $('#c3dMsg').textContent = 'Pick a body first.'; return; } const name = $('#c3dName').value.trim() || 'New 3D character';
    try { const c = await api.call('cast:create', { ...B.c, name }); $('#c3dMsg').innerHTML = `✓ Saved <b>${esc(c.name)}</b> — pick them in New Video, Make it yourself (3D project) or the editor.`; window.AVReloadCast?.(); window.AVCharMakerSaved?.(c); } catch (err) { $('#c3dMsg').textContent = '⚠ ' + String(err.message || err); } } });
modal.addEventListener('input', (e) => { const t = e.target; if (t.type === 'color') { B.c[t.dataset.k + '_color'] = t.value; syncForm(); preview(); } else if (t.id === 'c3dSize') { B.c.size = +t.value; preview(); } else if (t.id === 'c3dName') B.c.name = t.value; else if (t.id === 'c3dGender') B.c.gender = t.value; else if (t.id === 'c3dAge') B.c.age = t.value; });
window.AVChar3D = async () => { modal.hidden = false; B.list = await api.call('chars:list').catch(() => []); if (!B.c.model) B.c.model = bodies()[0]?.id || ''; drawBodies(); syncForm(); preview(); };
window.__c3d = () => ({ bodies: bodies().length, model: B.c.model, info: $('#c3dInfo').textContent, c: B.c });

// v1.54.13 the Characters page button (an inline onclick is blocked by the app's security policy)
document.getElementById('cast3D')?.addEventListener('click', () => window.AVChar3D());
