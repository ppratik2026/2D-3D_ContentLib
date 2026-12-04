// v1.47 Moves library for the story AI: which body moves exist (data/moves/<pack>/index.json) and name → "mv:<pack>/<id>"
import fs from 'fs';
import path from 'path';
import { PUBLIC } from './paths.mjs';

export function movesCatalog() { const d = path.join(PUBLIC, 'moves'); const out = [];
  for (const p of fs.existsSync(d) ? fs.readdirSync(d) : []) { if (p.startsWith('_')) continue; try { const x = JSON.parse(fs.readFileSync(path.join(d, p, 'index.json'), 'utf8')); for (const c of x.clips || []) out.push({ pack: p, id: c.id, name: c.name, g: c.g, dur: c.dur, loop: c.loop }); } catch {} }
  return out; }
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// "Handshake" / "handshake" / "mv:pack/handshake" / "hit-from-front" → the clip
export function resolveMove(name, cat = movesCatalog()) { const n = String(name || ''); if (!n) return null;
  if (n.startsWith('mv:')) { const s = n.slice(3); const i = s.indexOf('/'); return cat.find((c) => c.pack === s.slice(0, i) && c.id === s.slice(i + 1)) || null; }
  const k = norm(n); return cat.find((c) => norm(c.name) === k) || cat.find((c) => norm(c.id) === k) || cat.find((c) => norm(c.name).startsWith(k)) || null; }
export function movesHelp(cat = movesCatalog()) { if (!cat.length) return '';
  const G = {}; const seen = new Set(); for (const c of cat) { if (seen.has(c.name)) continue; seen.add(c.name); if (/tumble|crash and|bail out|board |alight |sit \(|passenger/i.test(c.name) && !/convertible|bicycle|horse|motorcycle/i.test(c.name)) continue; (G[c.g || 'Other'] ||= []).push(c.name); }
  return `- 3D BODY MOVES (only for 3D characters; real motion-capture, looks much better than gestures): {"type":"action","action":"move","move":"<exact name>","char":"id","target":"other id (for Handshake, Punch, Front kick, Pistol fire… the other person reacts / joins)","seconds":N (optional)}.
  Use them often for real acting (talk, walk styles, sit, phone, fights, handshakes, vehicles). Names:
${Object.entries(G).map(([g, l]) => `  ${g}: ${l.join(', ')}`).join('\n')}`; }
