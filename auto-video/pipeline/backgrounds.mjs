// Background library for the 2D Cartoon Stage: your own painted / AI images (Gemini, Flow…), tagged once, reused in every video.
// Each background knows where feet stand (near row / far row), how tall a character is, and optional seats.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import { PUBLIC } from './paths.mjs';
import { roomFromWords, seatsOf, TONES } from '../remotion/engine/chalkroom.js';

export const BG_DIR = path.join(PUBLIC, 'backgrounds');
fs.mkdirSync(BG_DIR, { recursive: true });
export const PLACES = {
  village_street: 'village lane / chaupal / outside huts', village_house_out: 'outside a village house (courtyard, charpai)', house_inside: 'inside a simple house / kitchen',
  rich_house: 'haveli / rich house / living room', field: 'farm field / khet', forest: 'forest / jungle', river: 'river / pond / ghat', temple: 'temple / mandir',
  market: 'market / bazaar / shop', city_street: 'city road / street', school: 'school / classroom', hospital: 'hospital', police: 'police station',
  office: 'office', factory: 'factory / mill', control_room: 'control room / CCTV room', corridor: 'corridor / hallway', interrogation: 'interrogation room', warehouse: 'warehouse / godown', lab: 'laboratory / forensic lab', parking: 'parking lot', cafe: 'tea stall / cafe / dhaba', haunted: 'old haunted house / ruins', haveli_inside: 'inside an old, abandoned haveli (cobwebs, broken furniture, candles)', graveyard: 'cremation ground / graveyard', road_night: 'lonely road at night',
  railway: 'railway station / train', palace: 'palace / court (king story)',
  jail: 'jail / lock-up', court: 'court room', lab: 'laboratory / forensic lab', bank: 'bank', restaurant: 'restaurant / dhaba inside', hotel: 'hotel room', shop: 'shop inside',
  highway: 'highway / long road (chases)', lane: 'narrow lane / galli (foot chases)', bus_stand: 'bus stand', college: 'college / hostel', other: 'other',
};
const meta = (id) => path.join(BG_DIR, id, 'background.json');
// starter backgrounds shipped with the app (flat explainer set): copied once; deleting one later keeps it deleted
export function seedStarter() { const src = path.join(path.dirname(fileURLToPath(import.meta.url)), 'starter', 'backgrounds'); /* fileURLToPath: works with spaces in the install folder */ const done = path.join(BG_DIR, '.starter.json');
  try { const seen = fs.existsSync(done) ? JSON.parse(fs.readFileSync(done, 'utf8')) : []; let changed = false;
    for (const id of fs.existsSync(src) ? fs.readdirSync(src) : []) { try { const nb = JSON.parse(fs.readFileSync(path.join(src, id, 'background.json'), 'utf8')); const mf = path.join(BG_DIR, id, 'background.json'); if (fs.existsSync(mf)) { const ob = JSON.parse(fs.readFileSync(mf, 'utf8')); if (nb.twin && !ob.twin && (nb.rev || 0) <= (ob.rev || 0)) { ob.twin = nb.twin; fs.writeFileSync(mf, JSON.stringify(ob, null, 2)); } /* v1.77 its night copy */ if ((nb.rev || 0) > (ob.rev || 0)) { fs.writeFileSync(mf, JSON.stringify(nb, null, 2)); for (const f of ['image.jpg', 'image.png']) { const sf = path.join(src, id, f); if (fs.existsSync(sf) && fs.existsSync(path.join(BG_DIR, id, f))) fs.copyFileSync(sf, path.join(BG_DIR, id, f)); } /* v1.54.55 a redrawn starter picture comes with it */ } } } catch {} /* newer ready-made settings (places, chair directions) */
      if (seen.includes(id)) continue; if (!fs.existsSync(path.join(BG_DIR, id))) fs.cpSync(path.join(src, id), path.join(BG_DIR, id), { recursive: true }); seen.push(id); changed = true; }
    if (changed) fs.writeFileSync(done, JSON.stringify(seen)); } catch (e) { console.warn('starter backgrounds:', e.message); } }
seedStarter();
// v1.54.32 ready-made scene objects for scripts (covered body, paper roll, evidence bag, monitors…): copied into Props once each
export function seedProps() { try { const src = path.join(path.dirname(fileURLToPath(import.meta.url)), 'starter', 'props'); const dst = path.join(PUBLIC, 'props'); fs.mkdirSync(dst, { recursive: true }); const done = path.join(dst, '.starter.json'); const seen = fs.existsSync(done) ? JSON.parse(fs.readFileSync(done, 'utf8')) : []; let ch = false;
  for (const f of fs.existsSync(src) ? fs.readdirSync(src) : []) { if (seen.includes(f)) continue; if (!fs.existsSync(path.join(dst, f))) fs.copyFileSync(path.join(src, f), path.join(dst, f)); seen.push(f); ch = true; } if (ch) fs.writeFileSync(done, JSON.stringify(seen)); } catch (e) { console.warn('starter props:', e.message); } }
seedProps();
export function listBackgrounds() {
  if (!fs.readdirSync(BG_DIR).some((d) => d.startsWith('bg_'))) seedStarter(); /* nothing yet: copy the ready-made set */
  const out = [];
  for (const id of fs.readdirSync(BG_DIR)) { try { out.push(JSON.parse(fs.readFileSync(meta(id), 'utf8'))); } catch {} }
  return out.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
}
export function importBackground(src, m = {}) {
  const ext = path.extname(src).toLowerCase(); if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) throw new Error('Only .jpg, .png or .webp images');
  const base = path.basename(src, ext).toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 24) || 'bg';
  let id = 'bg_' + base, k = 1; while (fs.existsSync(path.join(BG_DIR, id))) id = `bg_${base}_${++k}`;
  fs.mkdirSync(path.join(BG_DIR, id), { recursive: true }); const file = 'image' + ext; fs.copyFileSync(src, path.join(BG_DIR, id, file));
  const guess = (re) => re.test(base);
  const b = { id, name: m.name || path.basename(src, ext), file: `backgrounds/${id}/${file}`,
    place: m.place || (guess(/police|thana/) ? 'police' : guess(/village|gaon|gav/) ? 'village_street' : guess(/field|khet/) ? 'field' : guess(/forest|jungle/) ? 'forest' : guess(/market|bazar/) ? 'market' : guess(/school|class/) ? 'school' : guess(/temple|mandir/) ? 'temple' : guess(/house|ghar|room|kitchen/) ? 'house_inside' : 'other'),
    time: m.time || (guess(/night|raat/) ? 'night' : guess(/evening|shaam/) ? 'evening' : 'day'), indoor: !!m.indoor, tags: m.tags || [],
    groundNear: 0.93, groundFar: 0.74, heightNear: 0.62, seats: [], ...(m.tall ? { tall: true, groundNear: 0.9, groundFar: 0.8, heightNear: 0.38, tags: ['flat', 'tall'] } : {}) }; /* v1.56.10 a tall 9:16 picture */
  fs.writeFileSync(meta(id), JSON.stringify(b, null, 2)); return b;
}
// v1.54.56 a room drawn in the chalk room builder: the picture comes as a data URL; seats and the layout (to edit it again) go in background.json
export function saveDrawn(o = {}) {
  const buf = Buffer.from(String(o.data || '').replace(/^data:image\/[a-z]+;base64,/, ''), 'base64'); if (buf.length < 2000) throw new Error('The picture is empty');
  const name = String(o.name || 'My chalk room').slice(0, 60); let id = o.id && /^bg_[a-z0-9_]+$/.test(o.id) && fs.existsSync(meta(o.id)) ? o.id : null;
  if (!id) { const base = 'room_' + (name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 20) || 'chalk'); id = 'bg_' + base; let k = 1; while (fs.existsSync(path.join(BG_DIR, id))) id = `bg_${base}_${++k}`; fs.mkdirSync(path.join(BG_DIR, id), { recursive: true }); }
  const made = Date.now(), fn = `image_${made}.jpg`; /* a new file name on every save: no old picture from a cache */ fs.writeFileSync(path.join(BG_DIR, id, fn), buf); let old = {}; try { old = JSON.parse(fs.readFileSync(meta(id), 'utf8')); } catch {}
  /* v1.54.57 the still parts of the room (the video draws the fan, clock, TV, door and lamp light on top) */ let liveFile = null; if (o.base) { const lb = Buffer.from(String(o.base).replace(/^data:image\/[a-z]+;base64,/, ''), 'base64'); if (lb.length > 2000) { const ln = `live_${made}.jpg`; fs.writeFileSync(path.join(BG_DIR, id, ln), lb); liveFile = `backgrounds/${id}/${ln}`; } }
  for (const f of fs.readdirSync(path.join(BG_DIR, id))) if (/^(image|live)(_\d+)?\.(jpg|png|webp)$/.test(f) && f !== fn && `backgrounds/${id}/${f}` !== liveFile) fs.rmSync(path.join(BG_DIR, id, f), { force: true });
  const pt = placeTags(o.builder, o.night); const b = { ...old, id, name, file: `backgrounds/${id}/${fn}`, place: o.builder?.out ? pt.place : old.place && old.place !== 'park' && old.place !== 'market' ? old.place : 'home', time: o.night ? 'night' : 'day', indoor: pt.indoor, tags: pt.tags,
    groundNear: 0.91, groundFar: 0.874, heightNear: 0.4, seats: Array.isArray(o.seats) ? o.seats : [], builder: o.builder || null, liveFile, made, pending: false };
  if (o.series !== undefined) b.series = o.series || null; if (o.home !== undefined) b.home = String(o.home || '').slice(0, 60) || null; if (o.twin !== undefined) b.twin = o.twin || null; if (b.home) b.tags = [...new Set([...b.tags, 'series home'])];
  fs.writeFileSync(meta(id), JSON.stringify(b, null, 2)); return b;
}
// v1.54.58 a room the story asked for in words ("room: chhota ghar, sofa, TV, mandir"): the layout is saved now and the picture is
// drawn by the video engine (and saved into the library the next time the app shows its backgrounds). Same words → the same room.
function solidPng(w, h, [r, g, b]) { const crc = (buf) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } c = 0xffffffff; for (const x of buf) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const L = Buffer.alloc(4); L.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const C = Buffer.alloc(4); C.writeUInt32BE(crc(td)); return Buffer.concat([L, td, C]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2; const row = Buffer.alloc(1 + w * 3); for (let x = 0; x < w; x++) row.set([r, g, b], 1 + x * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array(h).fill(row)))), chunk('IEND', Buffer.alloc(0))]); }
// v1.54.59 a built place: room (home) or outside (street, park, school ground, bazaar)
export function placeTags(L, night) { const its = (L?.items || []).map((i) => i.k); if (!L?.out) return { place: 'home', indoor: true, tags: ['bean', 'doodle', 'chalk', 'room', 'home', 'ghar', 'my room', night ? 'night' : 'day', ...(L?.shorts ? ['shorts'] : [])] };
  const place = its.includes('school') ? 'school' : its.some((k) => k === 'shop' || k === 'stall') ? 'market' : L.ground === 'grass' ? 'park' : 'city_street';
  return { place, indoor: false, tags: ['bean', 'doodle', 'chalk', 'outside', { school: 'school ground', market: 'bazaar', park: 'park', city_street: 'street' }[place], night ? 'night' : 'day', ...(L.shorts ? ['shorts'] : [])] }; }
const wordsKey = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function roomFromStory(words, { night = null, name = '', series = null, home = null } = {}) {
  const L = roomFromWords(words, night == null ? {} : { night }); const key = wordsKey(words) + (L.night ? ' #night' : ' #day');
  const old = listBackgrounds().find((b) => b.builder && b.wordsKey === key && (!series || !b.series || b.series === series)); if (old) return { bg: old, reused: true };
  const nm = String(name || words).replace(/^room\s*:\s*/i, '').trim().slice(0, 48) || 'Room'; const base = 'room_' + (wordsKey(nm).replace(/ /g, '_').slice(0, 20) || 'ai'); let id = 'bg_' + base, k = 1; while (fs.existsSync(path.join(BG_DIR, id))) id = `bg_${base}_${++k}`;
  fs.mkdirSync(path.join(BG_DIR, id), { recursive: true }); const fn = 'image_pending.png'; fs.writeFileSync(path.join(BG_DIR, id, fn), solidPng(192, 108, (TONES[L.tone] || TONES.board)[1].map((v) => (L.night ? Math.round(v * 0.6) : v))));
  const pt = placeTags(L, L.night); const b = { id, name: nm.charAt(0).toUpperCase() + nm.slice(1) + (L.night ? ' (night)' : ''), file: `backgrounds/${id}/${fn}`, place: pt.place, time: L.night ? 'night' : 'day', indoor: pt.indoor, tags: [...pt.tags, 'ai room'],
    groundNear: 0.91, groundFar: 0.874, heightNear: 0.4, seats: seatsOf(L), builder: { v: 2, ...L }, liveFile: null, made: Date.now(), pending: true, wordsKey: key, series: series || null, home: home || null };
  fs.writeFileSync(meta(id), JSON.stringify(b, null, 2)); return { bg: b, reused: false }; }
export function updateBackground(id, patch) { const f = meta(id); const b = { ...JSON.parse(fs.readFileSync(f, 'utf8')), ...patch, id }; fs.writeFileSync(f, JSON.stringify(b, null, 2)); return b; }
// v1.80.1 a picture that a project still uses is taken out of the library but kept aside, so that project opens as before
export const BG_KEPT = path.join(PUBLIC, 'backgrounds_kept');
export function healBackgrounds(tl) { const done = []; let lib = null; const there = (f) => !!f && fs.existsSync(path.join(PUBLIC, f)); const key = (s) => String(s || '').trim().toLowerCase();
  for (const [id, b] of Object.entries(tl.backgrounds || {})) { if (b.pending || there(b.file)) continue; lib ||= listBackgrounds(); /* the room was drawn again (new file name), it was taken out of the library, or the same picture was added again */
    let h = lib.find((x) => x.id === id && there(x.file)); if (!h) { try { const k = JSON.parse(fs.readFileSync(path.join(BG_KEPT, id, 'background.json'), 'utf8')); const f = (x) => (x ? `backgrounds_kept/${id}/${path.basename(x)}` : null); if (there(f(k.file))) h = { file: f(k.file), liveFile: there(f(k.liveFile)) ? f(k.liveFile) : null }; } catch {} }
    if (!h && b.name) h = lib.find((x) => key(x.name) === key(b.name) && !!x.tall === !!b.tall && there(x.file)); if (!h) continue; b.file = h.file; b.liveFile = there(h.liveFile) ? h.liveFile : null; if (h.builder) b.builder = h.builder; done.push(b.name || id); } return done; }
export function deleteBackground(id, keep = false) { if (!/^bg_/.test(id)) throw new Error('bad id'); if (keep && fs.existsSync(path.join(BG_DIR, id))) { fs.mkdirSync(BG_KEPT, { recursive: true }); fs.rmSync(path.join(BG_KEPT, id), { recursive: true, force: true }); fs.cpSync(path.join(BG_DIR, id), path.join(BG_KEPT, id), { recursive: true }); } fs.rmSync(path.join(BG_DIR, id), { recursive: true, force: true }); }
// best background for a scene when the AI's choice is missing
const OUTDOOR = /jungle|forest|jangal|park|garden|bagh|maidan|field|khet|street|road|gali|sadak|river|nadi|beach|hill|pahad|desert|village_lane/i; // v1.77 no matching picture: at least never a bedroom for a jungle
export function pickBackground(list, want = {}) {
  let best = null, bs = -1e9; const outs = OUTDOOR.test(`${want.place || ''} ${want.text || ''}`), wild = /jungle|forest|jangal|garden|bagh|maidan|field|khet/i.test(`${want.place || ''} ${want.text || ''}`);
  for (const b of list) { let s = 0; if (b.id === want.background) s += 100; if (b.place === want.place) s += 30; if (b.time === want.time) s += 10; if (want.text) for (const t of [...(b.tags || []), b.name]) if (String(want.text).toLowerCase().includes(String(t).toLowerCase())) s += 3; if (want.weather === 'snow') s += /snow|hill|mountain|pahad|barf|himal/i.test([b.name, ...(b.tags || [])].join(' ')) ? 40 : -20; if (outs) { if (b.indoor === true) s -= 15; else if (b.indoor === false) s += 6; if (wild && /\b(park|garden|trees?|forest|jungle|field)\b/i.test([b.name, ...(b.tags || [])].join(' '))) s += 6; } s -= (want.used?.get(b.id) || 0) * 2; if (s > bs) { bs = s; best = b; } }
  return best;
}
