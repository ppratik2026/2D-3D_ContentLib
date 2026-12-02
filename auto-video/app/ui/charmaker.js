// VM Cartoon Studio — 🪄 AI Character Maker: describe a person → a full-body cartoon (free painter, no key; or Gemini with your key)
// → the white background is cut away here → saved as a one-picture puppet character in your library.
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const STYLES = [['desi', '🇮🇳 Desi cartoon'], ['flat', '▭ Flat 2D'], ['chibi', '🧸 Chibi (cute)'], ['comic', '💥 Comic'], ['anime', '✨ Anime'], ['painted', '🎨 Movie look']];
const IDEAS = ['a cheerful chai seller with a white kurta, brown vest and a small moustache', 'a school girl with two braids, blue school uniform and a red backpack', 'a strict police inspector in khaki uniform with a cap', 'a kind grandmother in a green saree with glasses', 'a young software engineer in a hoodie and jeans with a laptop bag', 'a village farmer with a turban, dhoti and a towel on the shoulder', 'a doctor in a white coat with a stethoscope', 'a naughty little boy in shorts and a striped t-shirt'];
const M = { style: 'desi', results: [], busy: 0 };

const modal = document.createElement('div'); modal.id = 'cmkModal'; modal.className = 'modal'; modal.hidden = true;
modal.innerHTML = `<div class="card wide cmk"><div class="qhead"><div><b>🪄 AI Character Maker</b><div class="small muted">Describe a person → the AI draws them → the background is removed → a new character for your videos.</div></div><div class="btns"><button id="cmkClose" class="ghost">✕ Close</button></div></div>
  <div class="cmkgrid"><div class="cmkform">
    <label>Who is it? <span class="small muted">(clothes, hair, things they carry…)</span><textarea id="cmkPrompt" rows="4" placeholder="e.g. a cheerful chai seller with a white kurta, brown vest and a small moustache"></textarea></label>
    <div class="chips" id="cmkIdeas">${IDEAS.slice(0, 4).map((x) => `<span class="chip" data-idea="${esc(x)}">💡 ${esc(x.split(' with ')[0])}</span>`).join('')}<span class="chip" data-idea="*">🎲 Another idea</span></div>
    <div class="row"><label>Boy / girl<select id="cmkGender"><option value="male">Male</option><option value="female">Female</option></select></label><label>Age<select id="cmkAge"><option value="child">Child</option><option value="young">Young</option><option value="adult" selected>Adult</option><option value="old">Old</option></select></label></div>
    <div class="small" style="margin-top:6px"><b>Drawing style</b></div><div class="chips" id="cmkStyle">${STYLES.map(([k, l]) => `<span class="chip${k === M.style ? ' on' : ''}" data-st="${k}">${l}</span>`).join('')}</div>
    <div class="row"><label>Painter<select id="cmkEngine"><option value="free">🆓 Free painter (no key needed)</option><option value="gemini">✨ Gemini (your key from Settings)</option></select></label><label>How many<select id="cmkN"><option>1</option><option selected>2</option><option>3</option><option>4</option></select></label></div>
    <div class="btns"><button id="cmkGo" class="primary">🪄 Draw the character</button></div>
    <div class="small muted">The free painter needs internet and takes about 10–40 seconds per picture. Gemini pictures need billing turned on for your key in Google AI Studio. If a picture is not good, press Draw again — every try is different.</div>
  </div><div class="cmkres"><div id="cmkList" class="cmklist"><div class="dempty">Your characters appear here.</div></div></div></div></div>`;
document.body.appendChild(modal);

// ---- background removal: everything connected to the edges that looks like the paper colour becomes transparent ----
function cutOut(img, { tol = 38, holes = false } = {}) {
  const W = img.naturalWidth, H = img.naturalHeight; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); const D = x.getImageData(0, 0, W, H); const d = D.data;
  const corners = [[2, 2], [W - 3, 2], [2, H - 3], [W - 3, H - 3], [W >> 1, 2]].map(([a, b]) => (b * W + a) * 4); const ref = [0, 1, 2].map((k) => corners.map((i) => d[i + k]).sort((p, q) => p - q)[2]);
  const dist = (i) => Math.max(Math.abs(d[i] - ref[0]), Math.abs(d[i + 1] - ref[1]), Math.abs(d[i + 2] - ref[2]));
  const bg = new Uint8Array(W * H); const q = new Int32Array(W * H); let qh = 0, qt = 0; const push = (p) => { if (!bg[p] && dist(p * 4) <= tol) { bg[p] = 1; q[qt++] = p; } };
  for (let i = 0; i < W; i++) { push(i); push((H - 1) * W + i); } for (let j = 0; j < H; j++) { push(j * W); push(j * W + W - 1); }
  while (qh < qt) { const p = q[qh++]; const px = p % W; if (px > 0) push(p - 1); if (px < W - 1) push(p + 1); if (p >= W) push(p - W); if (p < W * (H - 1)) push(p + W); }
  if (holes) { const seen = new Uint8Array(W * H); const min = W * H * 0.006; for (let p0 = 0; p0 < W * H; p0++) { if (bg[p0] || seen[p0] || dist(p0 * 4) > tol * 0.6) continue; const comp = []; seen[p0] = 1; comp.push(p0); for (let k = 0; k < comp.length; k++) { const p = comp[k]; const px = p % W; for (const n of [px > 0 ? p - 1 : -1, px < W - 1 ? p + 1 : -1, p - W, p + W]) if (n >= 0 && n < W * H && !seen[n] && !bg[n] && dist(n * 4) <= tol * 0.6) { seen[n] = 1; comp.push(n); } } if (comp.length > min) for (const p of comp) bg[p] = 1; } }
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let p = 0; p < W * H; p++) { const i = p * 4; if (bg[p]) { d[i + 3] = 0; continue; } const px = p % W, py = (p / W) | 0; const edge = (px > 0 && bg[p - 1]) || (px < W - 1 && bg[p + 1]) || (p >= W && bg[p - W]) || (p < W * (H - 1) && bg[p + W]);
    if (edge) { const k = Math.min(1, dist(i) / (tol * 2.2)); d[i + 3] = Math.round(255 * Math.max(0.25, k)); } if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
  if (x1 < 0) return null; x.putImageData(D, 0, 0); const m = 6; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(W - 1, x1 + m); y1 = Math.min(H - 1, y1 + m);
  const s = Math.min(1, 1100 / (y1 - y0 + 1)); const o = document.createElement('canvas'); o.width = Math.round((x1 - x0 + 1) * s); o.height = Math.round((y1 - y0 + 1) * s); const ox = o.getContext('2d'); ox.imageSmoothingQuality = 'high'; ox.drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, 0, 0, o.width, o.height);
  const fill = (bg.reduce((a, v) => a + v, 0) / (W * H)); return { url: o.toDataURL('image/png'), w: o.width, h: o.height, cut: fill };
}
const loadImg = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
async function recut(r) { r.cut = cutOut(r.img, { tol: r.tol, holes: r.holes }); draw(); }

function draw() {
  const L = $('#cmkList'); if (!M.results.length && !M.busy) { L.innerHTML = '<div class="dempty">Your characters appear here.</div>'; return; }
  L.innerHTML = M.results.map((r, i) => r.err ? `<div class="cmkc err"><b>⚠ Could not draw</b><div class="small">${esc(r.err)}</div></div>` : `<div class="cmkc${r.saved ? ' saved' : ''}">
    <div class="cmkpic"><img src="${esc(r.cut?.url || r.src)}" alt=""></div>
    <div class="small muted">${esc(r.model || '')} · ${r.cut ? `background removed (${Math.round(r.cut.cut * 100)}%)` : 'background not removed'}</div>
    <label class="small">Cut strength<input type="range" data-tol="${i}" min="8" max="90" value="${r.tol}"></label>
    <label class="check small"><input type="checkbox" data-holes="${i}"${r.holes ? ' checked' : ''}> also cut white gaps (between arms and body)</label>
    ${r.saved ? `<div class="ok">✓ Saved as <b>${esc(r.saved)}</b> — find them in Characters and in the editor</div>` : `<div class="row"><label>Name<input data-name="${i}" value="${esc(r.name)}"></label></div><div class="btns"><button class="primary" data-save="${i}">💾 Save as character</button><button class="ghost" data-orig="${i}">${r.showOrig ? 'Show cut' : 'Original'}</button></div>`}</div>`).join('')
    + Array.from({ length: M.busy }, () => '<div class="cmkc wait"><div class="spin"></div><div class="small muted">Drawing…</div></div>').join('');
}
const NAMES = { male: ['Raju', 'Kabir', 'Arjun', 'Pappu', 'Mohan', 'Imran', 'Dev', 'Gopal'], female: ['Priya', 'Meera', 'Radha', 'Kavya', 'Zoya', 'Gauri', 'Simran', 'Lata'] };
async function make() {
  const prompt = $('#cmkPrompt').value.trim() || $('#cmkPrompt').placeholder.replace(/^e\.g\. /, ''); const n = +$('#cmkN').value || 1; const o = { prompt, style: M.style, gender: $('#cmkGender').value, age: $('#cmkAge').value, engine: $('#cmkEngine').value };
  M.busy += n; draw(); $('#cmkGo').disabled = true;
  await Promise.all(Array.from({ length: n }, async (_, k) => { try { await new Promise((r) => setTimeout(r, k * 1200)); const res = await api.call('charai:make', { ...o, seed: Math.floor(Math.random() * 1e6) }); const img = await loadImg(res.dataUrl);
      const r = { src: res.dataUrl, img, model: res.model, tol: 38, holes: false, name: NAMES[o.gender][Math.floor(Math.random() * 8)], o }; r.cut = cutOut(img, r); M.results.unshift(r); }
    catch (e) { M.results.unshift({ err: String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '') }); } finally { M.busy--; draw(); } }));
  $('#cmkGo').disabled = false;
}
$('#cmkGo').onclick = make;
$('#cmkClose').onclick = () => (modal.hidden = true);
$('#cmkIdeas').onclick = (e) => { const c = e.target.closest('[data-idea]'); if (!c) return; $('#cmkPrompt').value = c.dataset.idea === '*' ? IDEAS[Math.floor(Math.random() * IDEAS.length)] : c.dataset.idea; };
$('#cmkStyle').onclick = (e) => { const c = e.target.closest('[data-st]'); if (!c) return; M.style = c.dataset.st; $('#cmkStyle').querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', x === c)); };
$('#cmkList').addEventListener('change', (e) => { const t = e.target; if (t.dataset.tol) { const r = M.results[+t.dataset.tol]; r.tol = +t.value; recut(r); } else if (t.dataset.holes) { const r = M.results[+t.dataset.holes]; r.holes = t.checked; recut(r); } else if (t.dataset.name) M.results[+t.dataset.name].name = t.value; });
$('#cmkList').addEventListener('click', async (e) => { const o = e.target.closest('[data-orig]'); if (o) { const r = M.results[+o.dataset.orig]; r.showOrig = !r.showOrig; o.closest('.cmkc').querySelector('img').src = r.showOrig ? r.src : r.cut?.url || r.src; o.textContent = r.showOrig ? 'Show cut' : 'Original'; return; }
  const s = e.target.closest('[data-save]'); if (!s) return; const r = M.results[+s.dataset.save]; if (!r.cut) { alert('The background could not be removed — change "Cut strength" first.'); return; } s.disabled = true; s.textContent = 'Saving…';
  try { const c = await api.call('charai:save', { png: r.cut.url, name: r.name, gender: r.o.gender, age: r.o.age, prompt: r.o.prompt, style: r.o.style }); r.saved = c.name; draw(); window.AVReloadCast?.(); window.AVCharMakerSaved?.(c); } catch (err) { s.disabled = false; s.textContent = '💾 Save as character'; alert(String(err.message || err)); } });
window.AVCharMaker = (prompt) => { modal.hidden = false; if (prompt) $('#cmkPrompt').value = prompt; api.call('settings:get').then((S) => { if (S.hasKey) $('#cmkEngine').querySelector('[value=gemini]').textContent = '✨ Gemini (your saved key)'; }).catch(() => {}); };
window.__cmk = { cutOut, loadImg, state: M }; window.__cmkDraw = draw;
