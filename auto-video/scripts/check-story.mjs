// v1.76 checks the script reader on real stage directions (scripts/story-lines*.txt).  node scripts/check-story.mjs [file]
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { readMoves } from '../pipeline/actread.mjs';
const dir = path.dirname(fileURLToPath(import.meta.url)); const files = process.argv[2] ? [process.argv[2]] : fs.readdirSync(dir).filter((f) => /^story-lines.*\.txt$/.test(f)).map((f) => path.join(dir, f));
const chars = [{ id: 'golu', name: 'Golu' }, { id: 'chintu', name: 'Chintu' }, { id: 'dadi', name: 'Dadi' }]; const deva = { golu: 'गोलू', chintu: 'चिंटू', dadi: 'दादी' };
let n = 0, bad = 0; for (const f of files) for (const l of fs.readFileSync(f, 'utf8').split('\n')) { if (!l.trim() || l.startsWith('#')) continue; const [text, want] = l.split(' = ').map((x) => x.trim());
  const r = readMoves(text, { chars, present: ['golu', 'chintu'] }); const got = r.unread ? '?' : r.beats.map((b) => `${b.char || ''}:${b.action || b.preset}${b.target ? '>' + b.target : ''}`).join(' ') || '-'; n++;
  if (got !== want) { bad++; console.log(`  ✘ ${text}\n      want ${want}\n      got  ${got}`); } }
console.log(bad ? `${bad} of ${n} lines read wrong` : `All ${n} stage directions read right`); process.exitCode = bad ? 1 : 0;
