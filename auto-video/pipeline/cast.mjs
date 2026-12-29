// Story characters library ("cast"): every character a video used is saved here (name, look, colours, voice),
// so it can be picked again in a new video or kept the same in every episode of a series.
import fs from 'fs';
import path from 'path';
import { STATE } from './paths.mjs';
import { listCharacters } from './library.mjs';

const FILE = path.join(STATE, 'cast.json');
const read = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return []; } };
const write = (list) => fs.writeFileSync(FILE, JSON.stringify(list, null, 2));
const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 20) || 'char';
export const LOOK_FIELDS = ['name', 'gender', 'age', 'role', 'look', 'skin_color', 'hat', 'hat_color', 'top_color', 'bottom_color', 'hair_color', 'personality', 'size', 'width', 'shoes_color', 'glasses', 'bag', 'bag_color', 'beard', 'hair_style', 'outfit', 'coat_color', 'tie', 'tie_color', 'puppet', 'walk_style', 'acting', 'bean_clothes', 'look_style', 'top_pattern', 'bottom_pattern', 'pet', 'bindi', 'pet_voice', 'stick', 'shaky', 'stick_clothes', 'stick_pants', 'pattern_size', 'top_pattern_color', 'bottom_pattern_color', 'dupatta', 'dupatta_color', 'footwear', 'earrings', 'bangles', 'necklace', 'nath', 'gajra', 'tilak', 'shawl', 'shawl_color']; /* v1.67.1 pattern colours and the Indian clothes / jewellery choices are saved too */

export function listCast() { return read().sort((a, b) => (b.updated || '').localeCompare(a.updated || '')); }
// a 3D model from the Characters tab used as a story character ("model:<id>"): the story keeps it and it is played by that model
export function modelChar(id) { const m = listCharacters().find((x) => x.id === id); if (!m) return null; const name = String(m.name || id).replace(/\s*\(.*\)\s*$/, '').replace(/[_-]+/g, ' ').trim().replace(/\b\w/g, (c) => c.toUpperCase());
  return { id: 'model:' + id, name, gender: m.gender === 'female' ? 'female' : 'male', age: m.age || 'adult', role: (m.tags || []).join(', '), model: id, ...(m.voice ? { voice: m.voice } : {}), ...(m.size ? { size: m.size } : {}) }; }
export function getCast(ids = []) { const all = read(); return ids.map((id) => (String(id).startsWith('model:') ? modelChar(String(id).slice(6)) : all.find((c) => c.id === id))).filter(Boolean); }
export function updateCast(id, patch) { const all = read(); const c = all.find((x) => x.id === id); if (!c) throw new Error('not found'); for (const k of [...LOOK_FIELDS, 'voice']) if (k in patch) c[k] = patch[k]; c.updated = new Date().toISOString(); write(all); return c; }
export function deleteCast(id) { write(read().filter((c) => c.id !== id)); }
// character designer (v1.24): new, duplicate, random looks
const uniq = (all, base) => { let id = slug(base), k = 1; while (all.some((x) => x.id === id)) id = `${slug(base)}_${++k}`; return id; };
export function createCast(o = {}) { const all = read(); const now = new Date().toISOString(); const c = { id: uniq(all, o.name || 'character'), created: now, updated: now, used: 0, styles: [], series: [], designed: true };
  for (const k of [...LOOK_FIELDS, 'voice']) if (o[k] != null && o[k] !== '') c[k] = o[k]; if (o.model) { c.model = String(o.model); c.kind = '3d'; } c.name ||= 'New character'; c.gender ||= 'male'; c.age ||= 'adult'; all.push(c); write(all); return c; }
export function duplicateCast(id) { const src = read().find((c) => c.id === id); if (!src) throw new Error('not found'); const o = {}; for (const k of [...LOOK_FIELDS, 'voice']) if (src[k] != null) o[k] = src[k]; o.name = `${src.name} 2`; return createCast(o); }
const NAMES = { male: ['Aarav', 'Vivaan', 'Kabir', 'Rohan', 'Arjun', 'Ishaan', 'Raju', 'Sameer', 'Vikram', 'Aditya', 'Karan', 'Manoj', 'Suresh', 'Bunty', 'Pappu', 'Rahul', 'Imran', 'Harpreet', 'Joseph', 'Dev', 'Nikhil', 'Yash', 'Ramesh', 'Mohan', 'Sunil', 'Faizan', 'Gopal', 'Tushar', 'Hari', 'Ayaan'],
  female: ['Ananya', 'Priya', 'Meera', 'Riya', 'Kavya', 'Pooja', 'Sneha', 'Neha', 'Aisha', 'Simran', 'Tara', 'Isha', 'Nisha', 'Radha', 'Sunita', 'Fatima', 'Kiran', 'Divya', 'Payal', 'Shreya', 'Zoya', 'Lata', 'Gauri', 'Ritu', 'Anjali', 'Komal', 'Swati', 'Mary', 'Jasleen', 'Sana'] };
const PAL = { skin: ['#f1c79a', '#e5b07e', '#d79d6c', '#f6d2b0', '#c98d5e', '#eab98c', '#b97a4a', '#8d5a36'], hair: ['#1c1612', '#2b1d14', '#4a2f1d', '#6b4a2b', '#1a1a1a', '#8a5a2b', '#a33b1d', '#d9d9de'], top: ['#3a6ea5', '#c0283a', '#2f8f5b', '#e8a33d', '#7a4fa0', '#1f9aa5', '#f06292', '#455a64', '#f4f4f2', '#8d6e63', '#ffca28', '#26a69a'],
  bottom: ['#2f3a4f', '#3b3b48', '#5d4037', '#1c1c22', '#37474f', '#6d4c41', '#283593', '#f2c418', '#795548'], shoes: ['#16161c', '#5d4037', '#f4f4f2', '#c0283a', '#37474f'], acc: ['#c0283a', '#1e6bff', '#2f8f5b', '#f4f4f2', '#16161c', '#e8a33d', '#7a4fa0'] };
const pick = (a, r) => a[Math.floor(r() * a.length)];
export function randomLook({ gender = 'mix', age = 'mix', seed = Date.now() } = {}) { let x = seed % 2147483647 || 7; const r = () => ((x = (x * 48271) % 2147483647) / 2147483647);
  const g = gender === 'mix' ? (r() < 0.5 ? 'male' : 'female') : gender; const ag = age === 'mix' ? pick(['young', 'young', 'adult', 'adult', 'child', 'old'], r) : age; const fem = g === 'female';
  return { name: pick(NAMES[g], r), gender: g, age: ag, role: '', skin_color: pick(PAL.skin, r), hair_color: ag === 'old' ? '#d9d9de' : pick(PAL.hair, r), top_color: pick(PAL.top, r), bottom_color: pick(PAL.bottom, r), shoes_color: pick(PAL.shoes, r),
    hair_style: fem ? pick(['auto', 'auto', 'bun', 'ponytail', 'long'], r) : pick(['auto', 'short', 'spiky', 'auto', ag === 'old' ? 'bald' : 'short'], r), glasses: r() < (ag === 'old' ? 0.6 : 0.22) ? pick(['round', 'square', 'sunglasses'], r) : 'none',
    hat: r() < 0.25 ? pick(fem ? ['beanie', 'fedora', 'cap'] : ['cap', 'beanie', 'topi', 'turban', 'fedora'], r) : 'none', hat_color: pick(PAL.acc, r), beard: fem ? 'none' : ag === 'child' ? 'none' : pick(['none', 'none', 'mustache', 'stubble', 'beard'], r),
    outfit: pick(['auto', 'auto', 'jacket', 'vest', 'kurta', 'stripes', 'coat'], r), coat_color: pick(PAL.acc, r), bag: r() < 0.3 ? pick(fem ? ['purse', 'sling', 'backpack'] : ['backpack', 'sling'], r) : 'none', bag_color: pick(['#6b3e22', '#16161c', '#c0283a', '#1e6bff', '#2f8f5b'], r),
    tie: !fem && r() < 0.15 ? pick(['tie', 'bow'], r) : 'none', tie_color: pick(PAL.acc, r), size: +(0.92 + r() * 0.16).toFixed(2) }; }
// v1.56.4 make many at once in a chosen look: flat 2D, 🧍 Stickman or 🫘 Bean (Stickman: clothes, hair and hats it can draw, a few "pure stick" ones)
export function lookFor(L, look, k) { if (look === 'bean') return { ...L, look_style: 'bean' }; if (look !== 'stick') return L; const fem = L.gender === 'female'; const r = (k * 2654435761 % 1000) / 1000;
  const clothes = fem ? (r < 0.55 ? 'dress' : 'shirt') : L.age === 'old' ? (r < 0.6 ? 'kurta' : 'shirt') : r < 0.12 ? 'none' : r < 0.25 ? 'kurta' : 'shirt';
  const hair = fem ? (r * 7 % 1 < 0.5 ? 'long' : 'bun') : L.age === 'old' ? (r * 3 % 1 < 0.6 ? 'bald' : 'short') : ['short', 'spiky', 'short', 'bald'][Math.floor((r * 11 % 1) * 4)];
  const hat = ['cap', 'beanie', 'turban', 'topi', 'helmet'].includes(L.hat) && !fem ? L.hat : 'none';
  return { ...L, look_style: 'stick', stick_clothes: clothes, hair_style: hair, hat, stick_pants: !fem && clothes === 'shirt' && r * 5 % 1 < 0.3 ? 'yes' : 'no', outfit: clothes === 'kurta' ? 'kurta' : L.outfit }; }
export function generateCast({ count = 20, gender = 'mix', age = 'mix', look = 'flat' } = {}) { const n = Math.max(1, Math.min(50, Number(count) || 20)); const used = new Set(read().map((c) => c.name)); const out = [];
  for (let i = 0; i < n; i++) { let L = randomLook({ gender, age, seed: Date.now() + i * 7919 + Math.floor(Math.random() * 1e6) }); for (let k = 0; k < 6 && used.has(L.name); k++) L = { ...L, name: randomLook({ gender: L.gender, seed: Date.now() + k * 104729 + i }).name }; used.add(L.name); out.push(createCast(lookFor(L, look, i + out.length * 31 + Date.now() % 997))); }
  return out; }

// a saved character → a story character (keeps its story id short and stable)
export function toStoryChar(c) { const o = { id: c.storyId || slug(c.name).slice(0, 14), castId: c.id }; for (const k of LOOK_FIELDS) if (c[k] != null && c[k] !== '') o[k] = c[k]; if (c.voice) o.voice = c.voice; if (c.model) o.model = c.model; return o; }

// after a video: add new characters, refresh known ones (matched by castId, else by name + gender)
export function saveFromStory(story, { style, voices = {}, seriesId = null } = {}) {
  const all = read(); const now = new Date().toISOString(); const out = {};
  for (const ch of story.characters || []) {
    if (ch.hidden || ch.id === 'narrator' || /^extra/.test(ch.id)) continue;
    let c = ch.castId && all.find((x) => x.id === ch.castId);
    if (!c) c = all.find((x) => x.name.toLowerCase() === String(ch.name || '').toLowerCase() && x.gender === ch.gender && (!seriesId || (x.series || []).includes(seriesId) || !(x.series || []).length));
    if (!c) { let id = slug(ch.name), k = 1; while (all.some((x) => x.id === id)) id = `${slug(ch.name)}_${++k}`; c = { id, created: now, used: 0, styles: [], series: [] }; all.push(c); }
    for (const k of LOOK_FIELDS) if (ch[k] != null && ch[k] !== '') c[k] = ch[k];
    c.storyId = ch.id; if (voices[ch.id]) c.voice = voices[ch.id];
    if (style && !c.styles.includes(style)) c.styles.push(style); if (seriesId && !c.series.includes(seriesId)) c.series.push(seriesId);
    c.used = (c.used || 0) + 1; c.updated = now; out[ch.id] = c.id;
  }
  write(all); return out; // story id → cast id
}

// v1.76 Bean story made without looks: everybody gets an own colour / hair / cap, so two people are never the same white bean; police wear a khaki uniform and cap
const BEAN_M = [{ skin_color: '#ecebdf', hair_style: 'bald' }, { skin_color: '#d8a878', hair_style: 'short', hair_color: '#1c1612' }, { skin_color: '#f1ede2', hat: 'beanie', hat_color: '#e2452f' }, { skin_color: '#c08a5e', hair_style: 'spiky', hair_color: '#3b2f2a' }, { skin_color: '#ecebdf', hat: 'cap', hat_color: '#3e5fa8' }, { skin_color: '#dcae80', hair_style: 'short', hair_color: '#7a4a2a' }];
const BEAN_F = [{ skin_color: '#ecebdf', hair_style: 'long', hair_color: '#1c1612' }, { skin_color: '#d8a878', hair_style: 'bun', hair_color: '#3b2f2a' }, { skin_color: '#f1ede2', hair_style: 'ponytail', hair_color: '#7a4a2a' }, { skin_color: '#c08a5e', hair_style: 'long', hair_color: '#1c1612' }];
export function beanLooks(chars) { let m = 0, f = 0; for (const c of chars || []) { if (c.id === 'narrator' || c.castId) continue; const r = `${c.role || ''} ${c.name || ''}`.toLowerCase(); const own = c.skin_color || c.hair_style || (c.hat && c.hat !== 'none') || c.bean_clothes || c.stick_clothes || (c.pet && c.pet !== 'none') || String(c.look || '').trim();
    if (/police|inspector|constable|hawaldar|havaldar|daroga|\bthanedar|\bsho\b|\bacp\b|\bdcp\b/.test(r) && !c.bean_clothes && !c.stick_clothes) { Object.assign(c, { hat: 'cap', hat_color: '#8f6f3c', bean_clothes: 'clothes', top_color: '#c2a26b', bottom_color: '#a07f4a', shoes_color: '#3a2a1c' }); if (!c.skin_color && !own) c.skin_color = '#dcae80'; continue; }
    if (own || c.age === 'old' || c.age === 'baby' || /inner|shadow|aatma|bhoot|ghost|chudail/.test(r)) continue; Object.assign(c, c.gender === 'female' ? BEAN_F[f++ % BEAN_F.length] : BEAN_M[m++ % BEAN_M.length]); } return chars; }
