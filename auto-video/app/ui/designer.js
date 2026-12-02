// 🎨 Character designer (v1.24): design your own 2D character — colours, hair, outfit, glasses, hat, bag, shoes, beard, tie —
// with a live preview (front / side / back, smile / talk / wave), duplicate it, randomise it, or generate many at once.
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const SEL = { gender: [['male', 'Male'], ['female', 'Female']], age: [['child', 'Child'], ['young', 'Young'], ['adult', 'Adult'], ['old', 'Old']],
  hair_style: [['auto', 'Auto'], ['short', 'Short'], ['spiky', 'Spiky'], ['long', 'Long'], ['bun', 'Bun'], ['ponytail', 'Ponytail'], ['bald', 'Bald']],
  outfit: [['auto', 'Auto (from the role)'], ['plain', 'Plain T-shirt'], ['jacket', 'Jacket'], ['coat', 'Long coat'], ['vest', 'Vest + shirt'], ['kurta', 'Kurta'], ['stripes', 'Striped'], ['apron', 'Apron'], ['police', 'Police uniform'], ['robe', 'Robe (judge)']],
  hat: [['none', 'None'], ['cap', 'Cap'], ['beanie', 'Woollen cap'], ['turban', 'Turban / pagdi'], ['topi', 'Gandhi topi'], ['fedora', 'Hat (fedora)']],
  glasses: [['none', 'None'], ['round', 'Round glasses'], ['square', 'Square glasses'], ['sunglasses', 'Sunglasses']],
  beard: [['auto', 'Auto'], ['none', 'None'], ['mustache', 'Moustache'], ['stubble', 'Stubble'], ['beard', 'Full beard']],
  bag: [['none', 'None'], ['backpack', 'Backpack'], ['sling', 'Sling bag'], ['purse', 'Purse (in hand)']], tie: [['none', 'None'], ['tie', 'Tie'], ['bow', 'Bow tie']] };
const SKIN = ['#f6d2b0', '#f1c79a', '#eab98c', '#e5b07e', '#d79d6c', '#c98d5e', '#b97a4a', '#8d5a36'];
const COLORS = [['skin_color', 'Skin'], ['hair_color', 'Hair'], ['top_color', 'Top / shirt'], ['coat_color', 'Jacket / coat / vest'], ['bottom_color', 'Pants / skirt'], ['shoes_color', 'Shoes'], ['hat_color', 'Hat'], ['bag_color', 'Bag'], ['tie_color', 'Tie']];
const DEF = { skin_color: '#e5b07e', hair_color: '#1c1612', top_color: '#3a6ea5', coat_color: '#1c1c22', bottom_color: '#2f3a4f', shoes_color: '#16161c', hat_color: '#c0283a', bag_color: '#6b3e22', tie_color: '#c0283a' };
let D = null, raf = 0, VOICES = null;

function form() { const c = D.c; const sel = (k, lab) => `<label>${lab}<select data-k="${k}">${SEL[k].map(([v, l]) => `<option value="${v}"${(c[k] || SEL[k][0][0]) === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
  return `<div class="row"><label>Name<input data-k="name" value="${esc(c.name || '')}"></label><label>Role / tags<input data-k="role" value="${esc(c.role || '')}" placeholder="e.g. police, student, shopkeeper"></label></div>
    <div class="row">${sel('gender', 'Gender')}${sel('age', 'Age')}<label>Height<input type="range" data-k="size" min="0.7" max="1.3" step="0.02" value="${c.size || 1}"></label><label>Width<input type="range" data-k="width" min="0.75" max="1.3" step="0.02" value="${c.width || 1}"></label></div>
    <div class="row">${sel('hair_style', 'Hair style')}${sel('outfit', 'Outfit')}${sel('hat', 'Hat')}</div>
    <div class="row">${sel('glasses', 'Glasses')}${sel('beard', 'Beard / moustache')}${sel('bag', 'Bag')}${sel('tie', 'Tie')}</div>
    <div class="dzcolors">${COLORS.map(([k, l]) => `<label>${l}<input type="color" data-k="${k}" value="${esc(c[k] || DEF[k])}"></label>`).join('')}</div>
    <div class="chips dzskin">${SKIN.map((s) => `<span class="chip" data-skin="${s}" style="background:${s};color:#222">skin</span>`).join('')}</div>
    <label>How they walk<select data-k="walk_style">${Object.entries(window.AVDesigner?.walkStyles || { normal: { label: 'Normal' } }).map(([k, v]) => `<option value="${k}"${(c.walk_style || 'normal') === k ? ' selected' : ''}>${esc(v.label)}</option>`).join('')}</select></label>
    ${puppetForm(c)}
    <label>Voice<select data-k="voice"><option value="">Auto (by gender / age)</option>${(VOICES || []).map((v) => `<option value="${esc(v.id)}"${v.id === c.voice ? ' selected' : ''}>${esc(v.label)}</option>`).join('')}</select></label>`; }
const PZ_PARTS = { single: [['single', 'Whole body']], parts: [['head', 'Head'], ['body', 'Body (neck to hips)'], ['armU', 'Upper arm'], ['armL', 'Lower arm + hand'], ['legU', 'Thigh'], ['legL', 'Lower leg + foot']] };
const pimg = (f) => 'av://data/' + String(f).split('/').map(encodeURIComponent).join('/');
function puppetForm(c) { const pz = c.puppet || {}; const mode = pz.mode || ''; const rng = (k, lab, min, max, st, d) => `<label>${lab}<input type="range" data-pk="${k}" min="${min}" max="${max}" step="${st}" value="${pz[k] ?? d}"></label>`;
  return `<details class="tplbox"${mode ? ' open' : ''}><summary>🧩 Your own picture (PNG) instead of the drawing</summary>
    <label>Use<select id="pzMode"><option value="">No — the drawn character</option><option value="single"${mode === 'single' ? ' selected' : ''}>One picture of the whole body (moves as a cut-out)</option><option value="parts"${mode === 'parts' ? ' selected' : ''}>Body parts: head, body, arms, legs (they really move)</option></select></label>
    ${mode ? `<div class="pzparts">${PZ_PARTS[mode].map(([k, l]) => { const f = pz.files?.[k]; return `<div class="pzp"><div class="pzimg">${f ? `<img src="${esc(pimg(f))}" alt="">` : '—'}</div><b>${l}</b><div class="btns"><button class="ghost small-btn" type="button" data-pz="${k}">⬆ ${f ? 'Change' : 'Upload'}</button>${f ? `<button class="ghost small-btn" type="button" data-pzx="${k}">✕</button>` : ''}</div></div>`; }).join('')}</div>
    <div class="row">${mode === 'parts' ? rng('headScale', 'Head size', 0.5, 2, 0.05, 1) + rng('headY', 'Head up / down', -0.6, 0.6, 0.02, 0) : ''}${rng('bodyScale', mode === 'single' ? 'Picture size' : 'Body size', 0.5, 1.6, 0.02, 1)}</div>
    ${mode === 'parts' ? `<div class="row"><label class="check"><input type="checkbox" id="pzMouth"${pz.mouth ? ' checked' : ''}> Draw a talking mouth on the head picture</label>${rng('mouthY', 'Mouth up / down', -1, 0.6, 0.02, 0)}</div>` : ''}
    <div class="small muted">PNG with a transparent background looks best. ${mode === 'parts' ? 'Draw arms and legs <b>hanging straight down</b> (top = shoulder / hip); the lower arm includes the hand, the lower leg includes the foot. Missing parts reuse the other part (e.g. only an upper arm → used for both).' : 'The whole picture walks with a little sway, turns left / right and bobs while talking.'} Works in the 2D styles (Flat, Bean); 3D styles use a 3D model.</div>` : ''}</details>`; }
function loop() { cancelAnimationFrame(raf); const t0 = performance.now(); const tick = () => { if (!D || $('#dzModal').hidden) return; const t = (performance.now() - t0) / 1000; window.AVDesigner?.render($('#dzCanvas'), D.c, { t, view: D.view, emotion: D.emo, talk: D.anim === 'talk', wave: D.anim === 'wave', walk: D.anim === 'walk' }); raf = requestAnimationFrame(tick); }; tick(); }
function paint() { $('#dzForm').innerHTML = form(); $('#dzTitle').textContent = D.id ? `🎨 ${D.c.name || 'Character'}` : '🎨 New character';
  $('#dzForm').querySelectorAll('[data-k]').forEach((el) => { el.oninput = el.onchange = () => { const k = el.dataset.k; D.c[k] = el.type === 'range' ? +el.value : el.value; D.dirty = true; $('#dzMsg').textContent = 'Not saved yet'; }; });
  const PZ = () => (D.c.puppet ||= { mode: 'parts', files: {} }); const pm = $('#pzMode'); if (pm) pm.onchange = () => { if (!pm.value) delete D.c.puppet; else { PZ().mode = pm.value; PZ().files ||= {}; } D.dirty = true; paint(); };
  $('#dzForm').querySelectorAll('[data-pz]').forEach((b) => (b.onclick = async () => { D.pzFolder ||= D.id || 'new_' + Date.now().toString(36); const r = await api.call('puppet:pick', { folder: D.pzFolder, part: b.dataset.pz }); if (!r) return; PZ().files[b.dataset.pz] = r.file; D.dirty = true; $('#dzMsg').textContent = 'Not saved yet'; await window.AVDesigner?.prepare(D.c); paint(); }));
  $('#dzForm').querySelectorAll('[data-pzx]').forEach((b) => (b.onclick = () => { delete PZ().files[b.dataset.pzx]; D.dirty = true; paint(); }));
  $('#dzForm').querySelectorAll('[data-pk]').forEach((r) => (r.oninput = () => { PZ()[r.dataset.pk] = +r.value; D.dirty = true; }));
  const mo = $('#pzMouth'); if (mo) mo.onchange = () => { PZ().mouth = mo.checked; D.dirty = true; };
  $('#dzForm').querySelectorAll('[data-skin]').forEach((el) => (el.onclick = () => { D.c.skin_color = el.dataset.skin; D.dirty = true; paint(); })); }
window.AVDesign = async (id, preset) => { VOICES ||= await api.call('voice:list').catch(() => []); const list = await api.call('cast:list'); const c = id ? list.find((x) => x.id === id) : preset || (await api.call('cast:random', {}));
  D = { id: id || null, c: { ...c }, view: 'front', emo: 'happy', anim: '', dirty: !id }; $('#dzModal').hidden = false; paint(); loop(); $('#dzMsg').textContent = id ? '' : 'A new character — change anything, then Save'; };
const close = async () => { if (D?.dirty && !confirm('Close without saving?')) return; $('#dzModal').hidden = true; cancelAnimationFrame(raf); D = null; window.AVReloadCast?.(); };
$('#dzClose').onclick = close;
$('#dzView').onclick = (e) => { const c = e.target.closest('[data-v]'); if (!c) return; D.view = c.dataset.v; document.querySelectorAll('#dzView .chip').forEach((x) => x.classList.toggle('on', x === c)); };
$('#dzAnim').onclick = (e) => { const c = e.target.closest('[data-a]'); if (!c) return; const [emo, anim] = c.dataset.a.split('/'); D.emo = emo; D.anim = anim || ''; document.querySelectorAll('#dzAnim .chip').forEach((x) => x.classList.toggle('on', x === c)); };
$('#dzRandom').onclick = async () => { const r = await api.call('cast:random', { gender: D.c.gender }); const keep = { name: D.c.name, role: D.c.role, voice: D.c.voice }; D.c = { ...D.c, ...r, ...(D.id ? keep : {}) }; D.dirty = true; paint(); };
const save = async () => { const patch = { ...D.c }; delete patch.id; if (D.id) await api.call('cast:update', { id: D.id, patch }); else { const n = await api.call('cast:create', patch); D.id = n.id; } D.dirty = false; $('#dzMsg').textContent = 'Saved ✓ — pick it in New Video → Characters'; $('#dzTitle').textContent = `🎨 ${D.c.name}`; window.AVReloadCast?.(); };
$('#dzSave').onclick = save;
$('#dzCopy').onclick = async () => { if (D.dirty || !D.id) await save(); const n = await api.call('cast:duplicate', D.id); D = { id: n.id, c: { ...n }, view: D.view, emo: D.emo, anim: D.anim, dirty: false }; paint(); $('#dzMsg').textContent = `Copy made: ${n.name} — change the colours / clothes and Save`; window.AVReloadCast?.(); };
$('#dzDelete').onclick = async () => { if (!D.id) { D.dirty = false; return close(); } if (!confirm('Delete this character?')) return; await api.call('cast:delete', D.id); D.dirty = false; close(); };
