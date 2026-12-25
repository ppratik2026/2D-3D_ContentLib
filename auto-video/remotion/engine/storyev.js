// v1.54.44 Story actions (the 📜 blocks an AI story makes) as the engines see them, after the timeline editor:
//  • hidden ones (edits.hideEvents "scene|i") are left out — but a person who only came in because of the hidden
//    action (led in by the hand / by the arm) now walks in on their own, so deleting an effect never deletes a person;
//  • moved / stretched ones (edits.evMoves["scene|i"] = { at, dur }, relative to the scene start) play at the new time,
//    and the hand-holding that goes with a moved entry moves with it;
//  • people whose entries follow straight after each other (no line in between) come in TOGETHER: same start, same
//    pace, side by side (e._grp) — unless the editor marked one as "on their own" (edits.soloEnter["scene|i"]).
const LEAD = new Set(['hold_hands', 'escort']);
const IN = new Set(['enter', 'walk_to', 'go_to', 'run_in']);
const GK = new Set(['enter', 'exit']); // v1.54.47 people who leave one after another leave together too
const cache = new WeakMap();

export function storyEvents(tl, sc) {
  const E = tl.edits || {}; const pre = sc.index + '|';
  const hid = (E.hideEvents || []).filter((k) => k.startsWith(pre));
  const mv = Object.entries(E.evMoves || {}).filter(([k]) => k.startsWith(pre));
  const solo = Object.keys(E.soloEnter || {}).filter((k) => k.startsWith(pre) && E.soloEnter[k]);
  const key = JSON.stringify([hid, mv, solo, E.groupWalk === false, sc.start]);
  const c = cache.get(sc); if (c && c.key === key && c.src === sc.events) return c.ev;
  const src = sc.events || [];
  const H = new Set(hid), S = new Set(solo); const M = Object.fromEntries(mv.filter(([k, m]) => { const e = (sc.events || [])[+k.split('|')[1]]; return e && m && (Math.abs(sc.start + (+m.at) - e.t0) > 0.04 || (m.dur != null && Math.abs(+m.dur - ((e.t1 ?? e.t0 + 1) - e.t0)) > 0.04)); }));
  // 1) groups on the story's own timing: an entry that starts when the one before it ends (or at the same time)
  const grpOf = new Map(); let cur = null;
  if (E.groupWalk !== false) src.forEach((e, i) => { if (!GK.has(e.kind) || e.link || H.has(pre + i) || S.has(pre + i)) { /* v1.54.61 room-to-room walks go one by one, through the door */ if (e.kind !== 'gesture' && !LEAD.has(e.kind) && !GK.has(e.kind)) cur = null; return; }
    const last = cur && src[cur[cur.length - 1]];
    if (last && last.kind === e.kind && (Math.abs(e.t0 - last.t1) < 0.06 || Math.abs(e.t0 - last.t0) < 0.06) && !cur.some((j) => src[j].char === e.char)) cur.push(i); else { cur = [i]; }
    grpOf.set(i, cur); });
  // 2) times after the editor's moves; a group follows its first person, hand-holding follows the entry it belongs to
  const shift = new Map(); const out = [];
  src.forEach((e, i) => { const m = M[pre + i]; if (m && Number.isFinite(+m.at)) { const t0 = sc.start + +m.at; const d = Math.max(0.3, Number(m.dur) || (e.t1 ?? e.t0 + 1) - e.t0); shift.set(i, { t0, t1: t0 + d, dt: t0 - e.t0 }); } });
  src.forEach((e, i) => { if (shift.has(i)) return; const g = grpOf.get(i); if (g && g[0] !== i && shift.has(g[0])) { const s = shift.get(g[0]); shift.set(i, { t0: e.t0 + s.dt, t1: e.t1 + s.dt, dt: s.dt }); } });
  src.forEach((e, i) => { if (shift.has(i) || !LEAD.has(e.kind)) return; const j = src.findIndex((x, jj) => jj !== i && x.char === e.char && IN.has(x.kind) && Math.abs(x.t0 - e.t0) < 0.06 && shift.has(jj)); if (j >= 0) { const s = shift.get(j); shift.set(i, { t0: e.t0 + s.dt, t1: e.t1 + s.dt, dt: s.dt }); } });
  const idx = new Map(); src.forEach((e, i) => { if (H.has(pre + i)) return; const s = shift.get(i); const o = s ? { ...e, t0: s.t0, t1: s.t1, _moved: true } : e; idx.set(o, i); out.push(o); });
  // 3) somebody led in by a deleted hand-hold / escort walks in by themselves, next to the person who led them
  const extra = new Map(); // synthetic entry -> the group key it joins
  src.forEach((e, i) => { if (!H.has(pre + i) || !LEAD.has(e.kind) || !e.target || !sc.cast.includes(e.target) || (sc.initial || []).includes(e.target)) return;
    const s = shift.get(i); const t0 = s ? s.t0 : e.t0;
    if (out.some((x) => x.char === e.target && ['enter', 'get_out', 'drive_in'].includes(x.kind) && x.t0 <= t0 + 3) || out.some((x) => LEAD.has(x.kind) && x.target === e.target && x.t0 <= t0 + 0.06)) return; /* someone else still brings them in */ const lead = out.find((x) => x.char === e.char && IN.has(x.kind) && x.t0 >= t0 - 0.06);
    const o = { kind: 'enter', char: e.target, target: null, t0: lead ? lead.t0 : t0, t1: lead ? lead.t1 : t0 + 2.4, _synth: true }; out.push(o);
    if (lead && lead.kind === 'enter' && E.groupWalk !== false) { const li = idx.get(lead); let g = grpOf.get(li); if (!g) { g = [li]; grpOf.set(li, g); } extra.set(o, g); } });
  // 4) final groups: the same group key, minus anybody the editor moved on their own
  const byG = new Map();
  for (const o of out) { if (!GK.has(o.kind) || !sc.cast.includes(o.char)) continue; const i = idx.get(o); const g = i != null ? grpOf.get(i) : extra.get(o); if (!g) continue; if (i != null && M[pre + i] && g[0] !== i) continue; (byG.get(g) || byG.set(g, []).get(g)).push(o); }
  const groups = [...byG.values()].filter((g) => g.length > 1);
  const rep = new Map();
  for (const g of groups) { const t0 = g[0].t0; const d = Math.max(...g.map((x) => (x.t1 ?? x.t0 + 2.4) - x.t0), g.length >= 3 ? 1.8 + 0.4 * g.length : 0); /* v1.56.6 a big group needs a little more time to walk in / out without rushing */ const ids = g.map((x) => x.char);
    g.forEach((x, i) => rep.set(x, { ...x, t0, t1: t0 + d, _grp: { ids, i, n: g.length, lead: ids[0] } })); }
  const ev = (rep.size ? out.map((e) => rep.get(e) || e) : out).slice().sort((x, y) => x.t0 - y.t0);
  const times = new Map(); for (const [o, i] of idx) { const r = rep.get(o) || o; times.set(i, { t0: r.t0, t1: r.t1 ?? r.t0 + 1, grp: r._grp ? r._grp.n : 0 }); }
  cache.set(sc, { key, src: sc.events, ev, times }); return ev;
}
// the editor's timeline: where each story block (by its index) plays now
export function storyTimes(tl, sc) { storyEvents(tl, sc); return cache.get(sc)?.times || new Map(); }
