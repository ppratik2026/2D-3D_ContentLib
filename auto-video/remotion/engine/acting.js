// v1.54.16 "real feel": acting while speaking, personality, tiny eye movements, startle — for flat and 3D characters.
const h01 = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };

// personality presets: gest = size of hand movements, speed = how fast, idle = how much they move while standing,
// hunch = bent forward (elder), chin = head up (+) / down (−), bounce = hop while standing (kids), lean = body back (−) / forward (+)
export const ACTING = {
  normal: { label: '🙂 Normal', gest: 1, speed: 1, idle: 1 },
  energetic: { label: '⚡ Energetic / chulbula', gest: 1.45, speed: 1.35, idle: 1.6, chin: 0.03 },
  shy: { label: '☺️ Shy / sharmila', gest: 0.45, speed: 0.8, idle: 0.6, chin: -0.12, look: -0.25 },
  elder: { label: '👴 Elder / buzurg', gest: 0.75, speed: 0.7, idle: 0.7, hunch: 0.16, chin: -0.03 },
  kid: { label: '🧒 Kid / bachcha', gest: 1.3, speed: 1.4, idle: 1.4, bounce: 1 },
  proud: { label: '😎 Proud / akdu', gest: 0.8, speed: 0.85, idle: 0.7, chin: 0.1, lean: -0.05 },
  calm: { label: '😌 Calm / shaant', gest: 0.6, speed: 0.7, idle: 0.6 } };
export function actingOf(ch) {
  if (!ch) return ACTING.normal; if (ch.acting && ACTING[ch.acting]) return ACTING[ch.acting];
  if (ch.age === 'old') return ACTING.elder; if (ch.age === 'child') return ACTING.kid;
  const p = String(ch.personality || '') + ' ' + String(ch.role || '');
  if (/shy|sharm|introvert|quiet|darpok/i.test(p)) return ACTING.shy; if (/energ|funny|chulbul|naughty|shararti|hyper|cheerful|excit/i.test(p)) return ACTING.energetic;
  if (/arrogant|proud|ghamand|akdu|rich|boss|villain|don\b/i.test(p)) return ACTING.proud; if (/calm|wise|shaant|gentle|teacher|doctor|judge/i.test(p)) return ACTING.calm;
  return ACTING.normal;
}

// stressed moments of a spoken line: peaks of the voice loudness, at least 0.55 s apart (cached on the line)
function beats(line) {
  if (line._beats) return line._beats; const m = line.mouth || []; const out = []; const n = m.length; if (!n) return (line._beats = out);
  const sm = (i, r) => { let s = 0, c = 0; for (let j = Math.max(0, i - r); j <= Math.min(n - 1, i + r); j++) { s += m[j]; c++; } return s / c; };
  let mean = 0; for (const v of m) mean += v; mean /= n; let last = -99;
  for (let i = 3; i < n - 3; i++) { const v = sm(i, 2); if (v > mean * 1.35 && v > 0.25 && v >= sm(i - 3, 2) && v >= sm(i + 3, 2) && i - last >= 16) { out.push(i / 30); last = i; } }
  return (line._beats = out);
}
export function emphAt(line, t) { if (!line) return 0; const lt = t - line.start; let e = 0; for (const b of beats(line)) { const d = lt - b + 0.08; if (d > -0.12 && d < 0.4) e = Math.max(e, d < 0 ? 1 + d / 0.12 : 1 - d / 0.4); } return Math.max(0, Math.min(1, e)); }

// the kind of hand gesture a line asks for: a question → open palms at the end, "I / main" → hand on the chest, "you / tum / aap" → point
const SELF = /(^|\s)(main|mai|mein|mujhe|mujhko|mera|meri|mere|maine|hum|humne|hamara|i|i'm|me|my|myself)(?=\s|[,.!?]|$)/i;
const YOU = /(^|\s)(tum|tu|tujhe|tumhe|tumhara|tumhari|aap|aapko|aapka|aapki|you|your|yours)(?=\s|[,.!?]|$)/i;
export function talkKind(line, t) {
  if (!line) return null; const txt = String(line.english || line.hindi || line.text || '') + ' ' + String(line.hindi || ''); const lt = t - line.start, d = Math.max(0.5, line.end - line.start);
  const env = (a, b) => (lt < a || lt > b ? 0 : Math.min(1, (lt - a) / 0.25, (b - lt) / 0.25));
  if (/\?/.test(txt)) { const k = env(d * 0.55, d + 0.2); if (k > 0) return { kind: 'open', k }; }
  if (SELF.test(txt)) { const k = env(0.1, Math.min(1.3, d * 0.5)); if (k > 0) return { kind: 'chest', k }; }
  if (YOU.test(txt)) { const k = env(Math.min(0.3, d * 0.2), Math.min(1.6, d * 0.6)); if (k > 0) return { kind: 'point', k }; }
  return null;
}
// tiny quick eye movements (saccades): a new small offset every ~0.4–1.2 s
export function saccade(id, t) { const s = h01(id) * 10; const slot = Math.floor((t + s) * 1.25); const q = (t + s) * 1.25 - slot; const a = h01(id + ':' + slot), b = h01(id + '#' + slot);
  const k = q < 0.08 ? q / 0.08 : 1; return { x: (a - 0.5) * 0.36 * k, y: (b - 0.5) * 0.5 * k }; }
// a startle at the start of a shock: 0 → 1 → 0 over 0.7 s
export const startle = (dt) => (dt < 0 || dt > 0.7 ? 0 : dt < 0.1 ? dt / 0.1 : 1 - (dt - 0.1) / 0.6);

// v1.54.17 comic timing shared by the picture (stage.js) and the sound mix (audio.mjs)
const SHOCK_EMO = new Set(['surprised', 'scared', 'shocked']);
const txtOf = (l) => `${l.hinglish || ''} ${l.english || ''} ${l.hindi || ''}`;
// "dhan-dhan-dhan": the first shocked line of each scene (surprised / scared with "!" or "?!") gets 3 quick zooms + 3 drum hits
const DRC = new WeakMap();
export function dramaLines(tl) { const LF = tl.edits?.life || {}; const key = `${(tl.lines || []).length}|${LF.dzoom ?? 1}|${(tl.lines || []).map((l) => l.start.toFixed(2) + (l.emotion || '')).join(',')}`; const ca = DRC.get(tl); if (ca && ca.key === key) return ca.out; const out = []; const seen = new Set();
  if ((LF.dzoom ?? 1) > 0) for (const l of [...(tl.lines || [])].sort((a, b) => a.start - b.start)) { if (l.char === 'narrator' || seen.has(l.scene)) continue; const e = String(l.emotion || '');
    if (e === 'shocked' || (SHOCK_EMO.has(e) && /!|\?\s*!|\bkya+\b[!?]|क्या[!?]/i.test(txtOf(l)))) { seen.add(l.scene); out.push({ id: l.id, scene: l.scene, char: l.char, t: l.start }); } }
  DRC.set(tl, { key, out }); return out; }
// a light laugh after a funny line: "haha" / "hehe" / 😂 in the text, or a happy line ending in "!" in a comedy or kids video (at most one per 14 s)
export function laughTimes(tl, mood) { const out = []; let last = -99; const fun = /comedy|kids|funny|masti/i.test(String(mood || tl.category || ''));
  for (const l of [...(tl.lines || [])].sort((a, b) => a.start - b.start)) { const tx = txtOf(l); const joke = /\b(ha){2,}|\bhehe|😂|🤣|हा\s?हा/i.test(tx) || String(l.emotion) === 'laugh' || (fun && l.emotion === 'happy' && /!\s*$/.test(String(l.hinglish || l.english || '').trim()));
    if (joke && l.end - last > 14) { out.push(l.end + 0.15); last = l.end; } }
  return out; }
