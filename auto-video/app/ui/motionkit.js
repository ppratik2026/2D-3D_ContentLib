// v1.58 Motion kit: walk patterns, walking speed and move sets for the editor.
// Everything is made of the editor's normal blocks (walks on the person's row, actions on the Actions track),
// so each part can still be dragged, stretched or deleted on the timeline afterwards.
(() => {
  const X = () => window.__EDX; const $ = (s) => document.querySelector(s); const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  // seconds to walk across the whole picture (0 → 1): the "speed" of a walk
  const PACE = { slow: 9, normal: 6, fast: 3.6, run: 2.4 };
  const PACE_LABEL = { slow: '🐢 Slow', normal: '🚶 Normal', fast: '⚡ Fast', run: '🏃 Run' };
  const segDur = (a, b, pace) => Math.max(0.42, Math.hypot(b.x - a.x, (b.row - a.row) * 0.6) * (PACE[pace] || 6));
  const posAt = (id, t) => { const c = (window.AVEditor.charsAt?.(t) || window.AVEditor.inspect(t)?.chars || []).find((z) => z.id === id); return c ? { x: c.x ?? 0.5, row: c.row ?? 0.2 } : null; };

  const PATTERNS = {
    pace: { label: '↔ Back and forth', hint: 'walks a few steps and comes back (tehelna)' },
    circle: { label: '⭕ Circle', hint: 'walks round in a circle and ends where it started' },
    zigzag: { label: '〰 Zig-zag', hint: 'zig-zag forward across the place' },
    eight: { label: '∞ Figure of eight', hint: 'two loops, like an 8' },
    wander: { label: '🌀 Wander around', hint: 'slowly walks to a few spots nearby' },
    outback: { label: '🚪 Go out and come back', hint: 'walks off the side, waits, comes back' },
    follow: { label: '👣 Follow someone', hint: 'walks behind another person, wherever they go' },
    square: { label: '⬜ Square', hint: 'walks round a square with soft corners and ends where it started' }, /* v1.66 new patterns */
    spiral: { label: '🐚 Spiral', hint: 'walks round and round, getting wider, then comes back' },
    nervous: { label: '😰 Nervous pacing', hint: 'small quick steps, stops and turns again and again (tension, waiting)' },
    phone: { label: '📱 Walk and talk on phone', hint: 'slowly walks up and down holding the phone, stopping at each end' },
    chase: { label: '🏃 Chase round (pakdam-pakdai)', hint: 'runs round in a circle; the person picked in Follow runs after them' },
    march: { label: '🥁 March in a line', hint: 'marches across and back; tick other people + One after another for a line' },
  };

  // the points a pattern walks through, starting at p (positions: x 0..1 left→right, row 0 front … 1 back)
  function points(kind, p, size, reps, { follow, sc, t0, id, tight = 0 } = {}) {
    const dir = p.x < 0.5 ? 1 : -1; const rs = p.row < 0.5 ? 1 : -1; const s = size; /* towards the middle and into the place */ let out = [];
    for (let r = 0; r < reps; r++) {
      if (kind === 'pace') { out.push({ x: p.x + dir * 0.28 * s, row: p.row }, { x: p.x, row: p.row }); }
      else if (kind === 'circle') { const R = 0.13 * s, RR = 0.2 * s; const cr = p.row + rs * RR; const a0 = Math.atan2(p.row - cr, 0); /* the circle goes into the place (never off the front) and ends where it started */
        for (let k = 1; k <= 12; k++) { const a = a0 + dir * (k / 12) * Math.PI * 2; /* v1.58.1 12 points: softer turns */ out.push({ x: p.x + Math.sin(a - a0) * R * dir, row: cr + Math.sin(a) * RR }); } }
      else if (kind === 'eight') { const A = 0.12 * s, B = 0.4 * s; for (let k = 1; k <= 16; k++) { const u = (k / 16) * Math.PI * 2; out.push({ x: p.x + dir * A * Math.sin(2 * u), row: p.row + rs * B * (1 - Math.cos(u)) / 2 }); } }
      else if (kind === 'zigzag') { for (let k = 1; k <= 4; k++) out.push({ x: p.x + dir * (0.09 * k + r * 0.36) * s, row: p.row + rs * (k % 2 ? 0.22 : 0) * s }); }
      else if (kind === 'wander') { const off = [[0.12, 0.15], [-0.05, 0.3], [-0.15, 0.08], [0, 0]]; for (const [dx, dr] of off) out.push({ x: p.x + dir * dx * s * (r % 2 ? -1 : 1), row: p.row + rs * dr * s }); }
      else if (kind === 'square') { const A = 0.24 * s, B = 0.3 * s; for (const [dx, dr] of [[A, 0], [A, B], [0, B], [0, 0]]) out.push({ x: p.x + dir * dx, row: p.row + rs * dr }); }
      else if (kind === 'spiral') { const Rx = 0.15 * s, Rr = 0.2 * s, r0 = 0.3; const cx = p.x + dir * Rx * r0, cr = p.row + rs * Rr * r0; const a0 = Math.atan2(-rs, -dir); /* starts at p, near the middle, and winds outwards 1.5 times */ for (let k = 1; k <= 15; k++) { const f = k / 15, a = a0 + f * Math.PI * 3, g = r0 + (1 - r0) * f; out.push({ x: cx + Math.cos(a) * Rx * g, row: cr + Math.sin(a) * Rr * g }); } out.push({ x: p.x, row: p.row }); }
      else if (kind === 'nervous') { for (const [dx, dr, w] of [[0.12, 0.03, 0.25], [-0.04, 0.09, 0.35], [0.09, 0.05, 0.2], [-0.02, 0.01, 0.3], [0, 0, 0.4]]) out.push({ x: p.x + dir * dx * s, row: p.row + rs * dr * s, wait: w, keepX: true }); }
      else if (kind === 'phone') { out.push({ x: p.x + dir * 0.2 * s, row: p.row + rs * 0.04 * s, wait: 1.0, keepX: true }, { x: p.x, row: p.row, wait: 1.0, keepX: true }); }
      else if (kind === 'chase') { const R = 0.18 * s, RR = 0.26 * s; const cr = p.row + rs * RR; const a0 = Math.atan2(p.row - cr, 0); for (let k = 1; k <= 14; k++) { const a = a0 + dir * (k / 14) * Math.PI * 2; out.push({ x: p.x + Math.sin(a - a0) * R * dir, row: cr + Math.sin(a) * RR }); } }
      else if (kind === 'march') { out.push({ x: p.x + dir * 0.45 * s, row: p.row }, { x: p.x, row: p.row }); }
      else if (kind === 'outback') { out.push({ x: dir > 0 ? -0.16 : 1.16, row: p.row, wait: 1.2 }, { x: p.x, row: p.row }); }
    }
    if (kind === 'follow' && follow) { // sample where the other person is, a little behind them
      const dt = tight ? 0.5 : 1.2, T = tight || 4 * reps; let prev = p; for (let k = 1; k <= Math.ceil(T / dt); k++) { const t = t0 + k * dt; if (t > sc.end - 0.2) break; const q = typeof follow === 'function' ? follow(t - 0.7) : posAt(follow, t); if (!q) break; const back = tight ? 0 : q.x > prev.x ? -0.1 : 0.1; out.push({ x: q.x + back, row: q.row + 0.02, follow: dt }); prev = q; } } /* v1.66 tight: runs right behind (a chase) */
    if ((kind === 'zigzag' || kind === 'wander' || kind === 'square') && out.length > 1) { const R = []; /* v1.59.1 round the corners: cut each corner with two points */
      for (let i = 0; i < out.length; i++) { const b = out[i], a_ = i ? out[i - 1] : p, c = out[i + 1]; if (!c || b.wait != null || a_.wait != null) { R.push(b); continue; }
        R.push({ x: b.x + (a_.x - b.x) * 0.3, row: b.row + (a_.row - b.row) * 0.3 }, { x: b.x + (c.x - b.x) * 0.3, row: b.row + (c.row - b.row) * 0.3 }); }
      out = R; }
    if (kind !== 'follow' && kind !== 'outback' && out.length) { /* v1.59.1 near the edge: move (or shrink) the whole shape so it stays round, instead of flattening it on the edge */
      const fit = (vals, lo, hi, c0) => { const mn = Math.min(...vals), mx = Math.max(...vals); const k = mx - mn > hi - lo ? (hi - lo) / (mx - mn) : 1; const m2 = c0 + (mn - c0) * k, M2 = c0 + (mx - c0) * k; const d = m2 < lo ? lo - m2 : M2 > hi ? hi - M2 : 0; return (v) => c0 + (v - c0) * k + d; };
      const fx = fit(out.map((q) => q.x), 0.12, 0.88, p.x), fr = fit(out.map((q) => q.row), 0.03, 0.92, p.row); out = out.map((q) => ({ ...q, x: fx(q.x), row: fr(q.row) })); }
    return out.map((q) => ({ ...q, x: q.wait != null ? q.x : cl(q.x, 0.05, 0.95), row: cl(q.row, 0.01, 0.95) }));
  }

  function addPattern(id, kind, { size = 1, reps = 1, pace = 'normal', follow = null, delay = 0, silent = false, tight = 0 } = {}) {
    const x = X(); const E = x.ED; const sc = x.sceneAt(E.t); const p = posAt(id, E.t); if (!p) return { n: 0, absent: true }; /* v1.58.1 not in the picture yet (still coming in) */
    const pts = points(kind, p, size, reps, { follow, sc, t0: E.t + delay, id, tight }); if (!pts.length) return { n: 0 };
    const pid = 'pt' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); let t = E.t - sc.start + delay, cur = p, n = 0, cut = false; const W = (x.ed().walks ||= []);
    for (const q of pts) { const d = q.follow ? (typeof q.follow === 'number' ? Math.max(q.follow, Math.hypot(q.x - cur.x, (q.row - cur.row) * 0.6) * PACE.run) : 1.2) : kind === 'chase' ? Math.max(0.25, Math.hypot(q.x - cur.x, (q.row - cur.row) * 0.6) * PACE.run) : segDur(cur, q, pace); if (sc.start + t + d > sc.end - 0.1) { cut = true; break; }
      W.push({ scene: sc.index, char: id, toX: +q.x.toFixed(3), toRow: +q.row.toFixed(3), at: +t.toFixed(2), dur: +d.toFixed(2), path: true, pid, pattern: kind, ...(pace === 'run' ? { run: true } : {}), ...(pace !== 'normal' ? { pace } : {}) });
      t += d + (q.wait || 0); cur = q; n++; }
    if (n && !tight) t = natural(W.slice(W.length - n), p, sc, E.t - sc.start) ?? t; /* a chaser keeps the runner's own timing */
    if (n && tight) W[W.length - n].ease = 'start';
    if (n && !silent) { E.sel = 'walk:' + (W.length - n); x.changed(); x.drawAll(); }
    return { n, cut, end: sc.start + t, p, segs: n ? W.slice(W.length - n) : [], sc };
  }
  // where a person is at time t on walks just made (before the preview has them): straight lines between the parts
  const along = (p, segs, sc) => (t) => { const r = t - sc.start; let c = p; for (const w of segs) { const to = { x: w.toX, row: w.toRow }; if (r < w.at) return c; if (r <= w.at + w.dur) { const k = (r - w.at) / (w.dur || 1); return { x: c.x + (to.x - c.x) * k, row: c.row + (to.row - c.row) * k }; } c = to; } return c; };

  function natural(P, p, sc, tStart) { const n = P.length; if (!n) return null; const x = X(), E = x.ED; const gaps = P.map((w, i) => { const g = i ? +(w.at - P[i - 1].at - P[i - 1].dur).toFixed(2) : 0; return Math.abs(g) < 0.03 ? 0 : g; }); /* parts join exactly, no 0.01 s holes */ const at0 = P[0].at; /* v1.59.1 natural start and stop: no jump from standing to full speed */
      const S_ = new Set([0]), T_ = new Set([n - 1]); /* S_: starts from standing, T_: comes to a stop */
      for (let i = 1; i < n; i++) { if (gaps[i] > 0) { T_.add(i - 1); S_.add(i); continue; } const a0 = i > 1 ? P[i - 2] : p, b0 = P[i - 1], c0 = P[i]; const u = [b0.toX - (a0.toX ?? a0.x), b0.toRow - (a0.toRow ?? a0.row)], v = [c0.toX - b0.toX, c0.toRow - b0.toRow];
        const cos = (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1); if (cos < -0.5) { T_.add(i - 1); S_.add(i); } } /* a sharp turn back (more than 120°): slow down, turn, speed up */
      { const len = (i) => { const a0 = i ? P[i - 1] : p; return Math.hypot(P[i].toX - (a0.toX ?? a0.x), ((P[i].toRow ?? 0) - (a0.toRow ?? a0.row ?? 0)) * 0.6); }; /* v1.59.2 one steady speed between a start and a stop: short corner parts no longer slow the person down and speed them up again */
        let r0 = 0; for (let i = 0; i < n; i++) { if (i < n - 1 && !T_.has(i)) continue; if (i > r0) { let v = Infinity; for (let j = r0; j <= i; j++) { const L = len(j); if (L > 1e-4 && P[j].dur > 0) v = Math.min(v, L / P[j].dur); } if (isFinite(v)) for (let j = r0; j <= i; j++) { const L = len(j); if (L > 1e-4) P[j].dur = +Math.max(0.42, L / v).toFixed(2); } } r0 = i + 1; } }
      P.forEach((w, i) => { const s0 = S_.has(i), t0 = T_.has(i); if (s0 && t0) { w.ease = 'both'; w.dur = +(w.dur / 0.78).toFixed(2); } else if (s0) { w.ease = 'start'; w.dur = +(w.dur / 0.89).toFixed(2); } else if (t0) { w.ease = 'stop'; w.dur = +(w.dur / 0.89).toFixed(2); } });
      let tt = at0; P.forEach((w, i) => { tt += gaps[i]; w.at = +tt.toFixed(2); tt += w.dur; }); const over = sc.start + tt - (sc.end - 0.1); if (over > 0) { const L = P[n - 1]; L.dur = +Math.max(0.3, L.dur - over).toFixed(2); } return tt; }
  // v1.58.1 several people do the pattern: all together, or one after another (like a queue)
  function addPatternGroup(ids, kind, opts = {}, mode = 'together') { const x = X(); let n = 0, cut = false, end = 0; const absent = [];
    ids.forEach((id, i) => { const r = addPattern(id, kind, { ...opts, delay: mode === 'chain' ? i * 0.8 : 0, silent: true, follow: kind === 'follow' ? (i ? ids[i - 1] : opts.follow) : null }); if (r.absent) absent.push(id); n += r.n; cut ||= r.cut; end = Math.max(end, r.end || 0); });
    if (n) { x.changed(); x.drawAll(); } return { n, cut, end, absent, people: ids.length - absent.length }; }
  // speed of a walk (and the rest of its path / group): the time each part takes follows the distance
  function setPace(w, pace, all) {
    const x = X(); const sc = x.ED.tl.scenes[w.scene]; const W = x.ed().walks || [];
    const list = (all && (w.pid || w.gid) ? W.filter((z) => (w.pid && z.pid === w.pid) || (w.gid && z.gid === w.gid)) : [w]).sort((a, b) => a.at - b.at);
    const byChar = {}; for (const z of list) (byChar[z.char] ||= []).push(z);
    for (const segs of Object.values(byChar)) { let cur = posAt(segs[0].char, sc.start + segs[0].at - 0.02) || { x: segs[0].toX, row: segs[0].toRow }; let t = segs[0].at;
      for (let i = 0; i < segs.length; i++) { const z = segs[i]; const gap = i ? Math.max(0, z.at - (segs[i - 1]._oldEnd ?? z.at)) : 0; z._oldEnd = z.at + z.dur; if (i) t += gap; z.at = +t.toFixed(2);
        const to = { x: z.toX, row: z.toRow ?? cur.row }; z.dur = +segDur(cur, to, pace).toFixed(2); if (pace === 'run') z.run = true; else delete z.run; if (pace === 'normal') delete z.pace; else z.pace = pace; t += z.dur; cur = to; }
      for (const z of segs) delete z._oldEnd; }
    x.changed(); x.drawAll(); return list.length;
  }

  // ---------- move sets ----------
  const READY_SETS = [
    { name: '🙏 Greeting', steps: ['wave', 'namaste', 'nod'] },
    { name: '😄 Happy', steps: ['laugh', 'clap', 'dance'] },
    { name: '😠 Angry', steps: ['angry', 'point', 'angry'] },
    { name: '🤔 Thinking', steps: ['scratch_head', 'think', 'nod'] },
    { name: '😱 Shocked', steps: ['shock', 'hands_up', 'cower'] },
    { name: '😢 Sad', steps: ['cry', 'sit'] },
    { name: '📱 Phone call', steps: ['phone', 'look_around', 'phone'] },
    { name: '☕ Tea time', steps: ['hold_cup', 'sip', 'nod'] },
    { name: '🪔 Pooja', steps: ['namaste', 'pray', 'aarti'] },
    { name: '🍌 Funny slip', steps: ['slip', 'scratch_head', 'laugh'] },
    { name: '👋 Goodbye', steps: ['wave', 'exit'] },
  ];
  // 3D people play moves from the moves library: the nearest library move for each step (none → left out, and the message says so)
  const MAP3 = { wave: 'wave', namaste: 'bow', pray: 'bow', aarti: 'bow', nod: 'thumbs-up', laugh: 'laugh', clap: 'clap', dance: 'cheer', angry: 'fighting-stance', point: 'point', think: 'look-around', scratch_head: 'look-around', look_around: 'look-around', shock: 'cheer', hands_up: 'cheer', cry: 'cry', sit: 'sit-down-chair', phone: 'phone-call', hold_cup: 'talk', sip: 'talk', slip: 'lie-down', sleep: 'sleep', lie: 'lie-down' };
  function step3D(name) { if (/^mv:/.test(name)) return { name }; const P = (window.AVMoves?.list() || [])[0]; const id = MAP3[name]; const c = P && id && P.clips.find((z) => z.id === id); return c ? { name: 'mv:' + P.pack + '/' + c.id, dur: c.loop ? 2.5 : c.dur } : null; }
  const mySets = () => { try { return JSON.parse(localStorage.getItem('vm.moveSets') || '[]'); } catch { return []; } };
  const saveSets = (L) => localStorage.setItem('vm.moveSets', JSON.stringify(L.slice(0, 60)));

  function addSet(id, set, gap = 0.2) {
    const x = X(); const E = x.ED; const sc = x.sceneAt(E.t); let t = E.t, n = 0, skipped = [];
    for (const st of set.steps) { const s = typeof st === 'string' ? { name: st } : st; if (t > sc.end - 0.4) { skipped.push(s.name); continue; }
      let it = { type: 'act', name: s.name, dur: s.dur }; if (x.is3D() && x.ED.tl.mode !== 'stage' && !/^mv:/.test(s.name)) { const m = step3D(s.name); if (!m) { skipped.push(s.name); continue; } it = { type: 'act', name: m.name, dur: s.dur || m.dur }; }
      const before = (x.ed().acts || []).length; E.dropChar = id; try { x.addItem(it, t); } finally { E.dropChar = null; } const A = x.ed().acts || []; if (A.length === before) { skipped.push(s.name); continue; }
      const a = A[A.length - 1]; if (s.dur) a.dur = s.dur; a.at = +Math.max(0, t - sc.start).toFixed(2); t = sc.start + a.at + a.dur + gap; n++; }
    x.changed(); x.drawAll(); return { n, skipped, end: t };
  }
  // save what this person does from the playhead to the end of the scene as a set
  function saveSetFrom(id, name) { const x = X(); const E = x.ED; const sc = x.sceneAt(E.t); const rel = E.t - sc.start;
    const A = (x.ed().acts || []).filter((a) => a.scene === sc.index && a.char === id && a.at + (a.dur || 2) > rel).sort((a, b) => a.at - b.at);
    if (!A.length) return 0; const L = mySets().filter((s) => s.name !== name); L.unshift({ name, steps: A.map((a) => ({ name: a.name, dur: +(a.dur || 2.5).toFixed(2) })), mine: true }); saveSets(L); return A.length; }

  // ---------- floating windows (same look as the person menu) ----------
  function float(html) { document.getElementById('edFloat')?.remove(); const d = document.createElement('div'); d.id = 'edFloat'; d.classList.add('mvq', 'mkit'); d.innerHTML = html; document.body.appendChild(d);
    d.style.left = Math.max(8, innerWidth / 2 - d.offsetWidth / 2) + 'px'; d.style.top = Math.max(8, Math.min(innerHeight - d.offsetHeight - 8, innerHeight / 2 - d.offsetHeight / 2)) + 'px'; return d; }
  const msg = (t) => { const m = $('#edMsg'); if (m) m.textContent = t; };
  const chips = (name, opts, on) => `<div class="chips" data-g="${name}">${opts.map(([k, l]) => `<span class="chip${k === on ? ' on' : ''}" data-v="${k}">${l}</span>`).join('')}</div>`;
  const pick = (d, g) => d.querySelector(`[data-g="${g}"] .chip.on`)?.dataset.v;

  function patternMenu(id) { const x = X(); const E = x.ED; const sc = x.sceneAt(E.t); const others = x.visChars(sc).filter((c) => c !== id && c !== 'narrator');
    const pace0 = x.ed().walkPace || 'normal';
    const d = float(`<div class="fh"><b>🔁 Walk pattern — ${esc(x.chName(id))}</b><span class="small muted">from ${x.fmt(E.t)}</span><button data-f="x" title="close">✕</button></div>
      <div class="fg mkpat">${Object.entries(PATTERNS).map(([k, v]) => `<button data-pat="${k}" title="${esc(v.hint)}"${(k === 'follow' || k === 'chase') && !others.length ? ' disabled' : ''}>${v.label}</button>`).join('')}</div>
      <div class="mkrow"><b>Speed</b>${chips('pace', Object.entries(PACE_LABEL), pace0)}</div>
      <div class="mkrow"><b>Size</b>${chips('size', [['0.6', 'Small'], ['1', 'Medium'], ['1.5', 'Big']], '1')}</div>
      <div class="mkrow"><b>Repeat</b>${chips('reps', [['1', '1×'], ['2', '2×'], ['3', '3×'], ['4', '4×']], '1')}</div>
      ${others.length ? `<div class="mkrow"><b>Who</b><label class="check" style="display:inline-flex;gap:5px;align-items:center;width:auto;margin-right:10px"><input type="checkbox" style="width:auto" checked disabled> ${esc(x.chName(id))}</label>${others.map((c) => `<label class="check" style="display:inline-flex;gap:5px;align-items:center;width:auto;margin-right:10px"><input type="checkbox" style="width:auto" data-who="${esc(c)}"> ${esc(x.chName(c))}</label>`).join('')}</div>
      <div class="mkrow"><b>Group</b>${chips('gmode', [['together', '👥 All together'], ['chain', '🚶‍♂️🚶 One after another']], 'together')}</div>` : ''}
      ${others.length ? `<div class="mkrow"><b>Follow</b><select id="mkFollow">${others.map((c) => `<option value="${esc(c)}">${esc(x.chName(c))}</option>`).join('')}</select></div>` : ''}
      <div class="small muted" style="padding:4px 8px">Each part is a walk block on ${esc(x.chName(id))}'s row: drag it, stretch it or delete it. Click a walk to change its speed later.</div>`);
    d.onclick = (e) => { if (e.target.closest('[data-f="x"]')) { d.remove(); return; } const c = e.target.closest('.chip[data-v]'); if (c) { c.parentElement.querySelectorAll('.chip').forEach((z) => z.classList.toggle('on', z === c)); if (c.parentElement.dataset.g === 'pace') { x.ed().walkPace = c.dataset.v === 'normal' ? undefined : c.dataset.v; } return; }
      const b = e.target.closest('[data-pat]'); if (!b || b.disabled) return; const kind = b.dataset.pat; const pace = pick(d, 'pace') || 'normal';
      const who = [id, ...[...d.querySelectorAll('[data-who]:checked')].map((c) => c.dataset.who)]; const gm = pick(d, 'gmode') || 'together';
      if (kind === 'chase') { const ch = d.querySelector('#mkFollow')?.value; const size = +pick(d, 'size') || 1, reps = +pick(d, 'reps') || 1; const r1 = addPattern(id, 'chase', { size, reps, pace: 'run', silent: true }); if (!r1.n) { d.remove(); msg(r1.absent ? `${x.chName(id)} is not in the picture at ${x.fmt(E.t)} yet — move the playhead to when they stand there.` : 'No room for a chase before the scene ends — move the playhead earlier.'); return; }
        let r2 = { n: 0 }; if (ch) r2 = addPattern(ch, 'follow', { pace: 'run', follow: along(r1.p, r1.segs, r1.sc), tight: r1.end - E.t, delay: 0.4, silent: true }); x.changed(); x.drawAll(); d.remove(); if (!x.is3D()) { const w = $('#edWide'); if (w && !w.checked) { w.checked = true; x.frame(); } }
        msg(`🏃 Chase: ${x.chName(id)} runs round${ch && r2.n ? `, ${x.chName(ch)} runs after them` : ch ? ` (${x.chName(ch)} is not in the picture now, so only one runs)` : ''}, until ${x.fmt(r1.end)}${r1.cut ? ' — shortened, the scene ends' : ''}. ▶ Play to see it.`); return; } /* v1.66 pakdam-pakdai */
      const pace2 = kind === 'phone' ? 'slow' : kind === 'nervous' && pace === 'normal' ? 'fast' : pace;
      const r = addPatternGroup(who, kind, { size: +pick(d, 'size') || 1, reps: +pick(d, 'reps') || 1, pace: pace2, follow: kind === 'follow' ? d.querySelector('#mkFollow')?.value : null }, gm);
      if (kind === 'phone' && r.n) { const sc_ = x.sceneAt(E.t); for (const w_ of who) { const before = (x.ed().acts || []).length; E.dropChar = w_; try { x.addItem({ type: 'act', name: 'phone', dur: +(r.end - E.t).toFixed(2) }, E.t); } finally { E.dropChar = null; } const A = x.ed().acts || []; if (A.length > before) { const a = A[A.length - 1]; a.at = +Math.max(0, E.t - sc_.start).toFixed(2); a.dur = +(r.end - E.t).toFixed(2); } } x.changed(); x.drawAll(); } /* holds the phone to the ear the whole time */
      if (who.length > 1 && r.n) { d.remove(); msg(`${PATTERNS[kind].label}: ${r.people} people ${gm === 'chain' ? 'one after another' : 'together'}, ${r.n} walk parts, until ${x.fmt(r.end)}${r.absent.length ? ` — not in the picture now: ${r.absent.map(x.chName).join(', ')}` : ''}${r.cut ? ' — shortened, the scene ends' : ''}. ▶ Play to see it.`); return; }
      if (r.absent.includes(id)) r.absent_ = true;
      d.remove(); if (!x.is3D()) { const w = $('#edWide'); if (w && !w.checked) { w.checked = true; x.frame(); } }
      msg(r.absent_ ? `${x.chName(id)} is not in the picture at ${x.fmt(E.t)} yet (maybe still walking in) — move the playhead to when they stand there.` : r.n ? `${PATTERNS[kind].label} for ${x.chName(id)}: ${r.n} walk part${r.n > 1 ? 's' : ''}, ${PACE_LABEL[pace]}, until ${x.fmt(r.end)}${r.cut ? ' — shortened, the scene ends' : ''}. ▶ Play to see it.` : `No room for this pattern before the scene ends — move the playhead earlier.`); };
  }

  // v1.58.1 preview a move set: add it for a moment, play that part once, then take it away again
  let PV = null;
  function stopPreview() { if (!PV) return; const x = X(), E = x.ED, p = PV; PV = null; cancelAnimationFrame(p.raf); if (E.playing) x.play(); x.ed().acts = p.acts; E.sel = p.sel; x.changed(); x.drawAll(); x.seek(p.t0); }
  function preview(id, s) { stopPreview(); const x = X(), E = x.ED; if (E.playing) x.play(); const snap = { acts: JSON.parse(JSON.stringify(x.ed().acts || [])), sel: E.sel, t0: E.t };
    const r = addSet(id, s); if (!r.n) { x.ed().acts = snap.acts; x.changed(); x.drawAll(); msg(`Could not preview this set here${r.skipped.length ? ' (' + r.skipped.join(', ') + ' not available for this person)' : ''}.`); return; }
    PV = { ...snap, raf: 0 }; msg(`▶ Preview: ${s.name} (${r.n} moves, ${x.fmt(snap.t0)}–${x.fmt(r.end)}). It goes away after playing — click the set's name to keep it.`); x.seek(snap.t0); x.play();
    const watch = () => { if (!PV) return; if (!E.playing && E.t > snap.t0 + 0.2) { stopPreview(); return; } if (E.t >= r.end) { stopPreview(); msg(`Preview of ${s.name} done. Click its name to add it.`); return; } PV.raf = requestAnimationFrame(watch); }; PV.raf = requestAnimationFrame(watch); }
  function setMenu(id) { const x = X(); const E = x.ED; const L = mySets();
    const card = (s, i, mine) => `<button class="ghost" data-prev="${mine ? 'm' : 'r'}${i}" title="Preview: plays the set once, then takes it away">▶</button><button data-set="${mine ? 'm' : 'r'}${i}" title="${esc(s.steps.map((z) => (typeof z === 'string' ? z : z.name).replace(/^mv:[^/]*\//, '').replace(/_/g, ' ')).join(' → '))}">${esc(s.name)}<span class="small muted"> ${s.steps.length} moves</span></button>`;
    const d = float(`<div class="fh"><b>🎞 Move set — ${esc(x.chName(id))}</b><span class="small muted">from ${x.fmt(E.t)}</span><button data-f="x" title="close">✕</button></div>
      <div class="small muted" style="padding:2px 8px">Ready sets — ▶ to preview, the name to add</div><div class="fg" style="grid-template-columns:auto 1fr auto 1fr">${READY_SETS.map((s, i) => card(s, i, false)).join('')}</div>
      <div class="small muted" style="padding:2px 8px">My sets${L.length ? '' : ' — none yet'}</div><div class="fg" style="grid-template-columns:auto 1fr auto">${L.map((s, i) => card(s, i, true) + `<button data-del="${i}" class="ghost" title="Delete this set">🗑</button>`).join('')}</div>
      <div class="mkrow"><input id="mkSetName" placeholder="Name for a new set"><button id="mkSave" class="ghost" title="Saves the actions ${esc(x.chName(id))} does from the playhead to the end of the scene">💾 Save ${esc(x.chName(id))}'s moves from here</button></div>
      <div class="small muted" style="padding:4px 8px">The moves come one after another on the Actions track from the playhead. A set works for any person (also in other videos).</div>`);
    d.onclick = (e) => { if (e.target.closest('[data-f="x"]')) { stopPreview(); d.remove(); return; }
      const del = e.target.closest('[data-del]'); if (del) { const M = mySets(); M.splice(+del.dataset.del, 1); saveSets(M); setMenu(id); return; }
      if (e.target.closest('#mkSave')) { const nm = d.querySelector('#mkSetName').value.trim() || `${x.chName(id)}'s moves`; const n = saveSetFrom(id, nm); if (!n) { msg(`${x.chName(id)} has no actions from ${x.fmt(E.t)} to the end of this scene — add some first, or move the playhead back.`); return; } msg(`💾 Set “${nm}” saved (${n} moves)`); setMenu(id); return; }
      const pv = e.target.closest('[data-prev]'); if (pv) { const k = pv.dataset.prev; const s = k[0] === 'r' ? READY_SETS[+k.slice(1)] : mySets()[+k.slice(1)]; if (s) preview(id, s); return; }
      const b = e.target.closest('[data-set]'); if (!b) return; stopPreview(); const k = b.dataset.set; const s = k[0] === 'r' ? READY_SETS[+k.slice(1)] : mySets()[+k.slice(1)]; if (!s) return; d.remove();
      const r = addSet(id, s); msg(r.n ? `🎞 ${s.name} for ${x.chName(id)}: ${r.n} moves until ${x.fmt(r.end)}${r.skipped.length ? ` (left out: ${r.skipped.join(', ')})` : ''}. ▶ Play to see it.` : `Could not add this set here${r.skipped.length ? ' (' + r.skipped.join(', ') + ' not available for this person)' : ''}.`); };
  }

  window.AVMotionKit = { PACE, PACE_LABEL, PATTERNS, READY_SETS, points, addPattern, setPace, addSet, saveSetFrom, mySets, patternMenu, setMenu, segDur, preview, stopPreview, addPatternGroup, natural };
})();
