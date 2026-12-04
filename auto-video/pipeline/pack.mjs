// v1.46 Backup & transfer: export any of your things (one, some or everything) to a single .vmpack file
// and import it on this or another PC. A .vmpack is a normal ZIP (pack.json + the files) — it never holds API keys,
// the licence, YouTube logins or the finished videos.
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { STATE, PUBLIC, CHARS } from './paths.mjs';

const FORMAT = 1;
const BG_DIR = path.join(PUBLIC, 'backgrounds');
const SOUNDS = path.join(STATE, 'sounds');
const SERIES = path.join(STATE, 'series');
const PROJ = path.join(STATE, 'studio', 'projects');
const BRAND = path.join(STATE, 'brand');
const PROPS = path.join(PUBLIC, 'props');
const J = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const W = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 2)); };
const dirs = (d) => (fs.existsSync(d) ? fs.readdirSync(d).filter((x) => fs.statSync(path.join(d, x)).isDirectory()) : []);
const walk = (d, base = d) => (fs.existsSync(d) ? fs.readdirSync(d).flatMap((x) => { const p = path.join(d, x); return fs.statSync(p).isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join('/')]; }) : []);
const safeRel = (r) => { const n = path.posix.normalize(String(r).replace(/\\/g, '/')); if (!n || n.startsWith('..') || n.startsWith('/') || /^[a-z]:/i.test(n)) throw new Error('bad path in pack: ' + r); return n; };
const size = (f) => { try { return fs.statSync(f).size; } catch { return 0; } };

// ---------- tiny ZIP writer / reader (deflate, no zip64: up to 4 GB per pack) ----------
let CRC_T = null;
function crc32(b) { if (zlib.crc32) return zlib.crc32(b) >>> 0; CRC_T ||= Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }); let c = 0xffffffff; for (const x of b) c = CRC_T[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
class ZipW {
  constructor(file) { this.fd = fs.openSync(file, 'w'); this.pos = 0; this.cd = []; }
  w(b) { fs.writeSync(this.fd, b); this.pos += b.length; }
  add(name, data) {
    const nb = Buffer.from(name, 'utf8'); const crc = crc32(data); let body = data, method = 0;
    if (!/\.(jpe?g|png|webp|gif|mp3|m4a|mp4|ogg|zip)$/i.test(name) && data.length > 64) { const z = zlib.deflateRawSync(data, { level: 6 }); if (z.length < data.length * 0.95) { body = z; method = 8; } }
    if (this.pos + body.length > 0xfffff000) throw new Error('The pack would be bigger than 4 GB — export fewer things at a time.');
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(method, 8); h.writeUInt32LE(0x00210000, 10);
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nb.length, 26);
    this.cd.push({ nb, crc, method, c: body.length, u: data.length, off: this.pos }); this.w(h); this.w(nb); this.w(body);
  }
  close() {
    const start = this.pos;
    for (const e of this.cd) { const h = Buffer.alloc(46); h.writeUInt32LE(0x02014b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(20, 6); h.writeUInt16LE(0x0800, 8); h.writeUInt16LE(e.method, 10); h.writeUInt32LE(0x00210000, 12);
      h.writeUInt32LE(e.crc, 16); h.writeUInt32LE(e.c, 20); h.writeUInt32LE(e.u, 24); h.writeUInt16LE(e.nb.length, 28); h.writeUInt32LE(e.off, 42); this.w(h); this.w(e.nb); }
    const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(this.cd.length, 8); end.writeUInt16LE(this.cd.length, 10); end.writeUInt32LE(this.pos - start, 12); end.writeUInt32LE(start, 16);
    this.w(end); fs.closeSync(this.fd); }
}
export function openZip(file) {
  const fd = fs.openSync(file, 'r'); const n = fs.fstatSync(fd).size; const tail = Buffer.alloc(Math.min(n, 65557)); fs.readSync(fd, tail, 0, tail.length, n - tail.length);
  let i = tail.length - 22; while (i >= 0 && tail.readUInt32LE(i) !== 0x06054b50) i--; if (i < 0) { fs.closeSync(fd); throw new Error('This is not a .vmpack / ZIP file.'); }
  const cnt = tail.readUInt16LE(i + 10), cdSize = tail.readUInt32LE(i + 12), cdOff = tail.readUInt32LE(i + 16); const cd = Buffer.alloc(cdSize); fs.readSync(fd, cd, 0, cdSize, cdOff);
  const ent = new Map(); let p = 0;
  for (let k = 0; k < cnt; k++) { const method = cd.readUInt16LE(p + 10), c = cd.readUInt32LE(p + 20), u = cd.readUInt32LE(p + 24), nl = cd.readUInt16LE(p + 28), el = cd.readUInt16LE(p + 30), cl = cd.readUInt16LE(p + 32), off = cd.readUInt32LE(p + 42);
    const name = cd.slice(p + 46, p + 46 + nl).toString('utf8'); ent.set(name, { method, c, u, off }); p += 46 + nl + el + cl; }
  const get = (name) => { const e = ent.get(name); if (!e) return null; const h = Buffer.alloc(30); fs.readSync(fd, h, 0, 30, e.off); const b = Buffer.alloc(e.c); fs.readSync(fd, b, 0, e.c, e.off + 30 + h.readUInt16LE(26) + h.readUInt16LE(28));
    return e.method === 8 ? zlib.inflateRawSync(b) : b; };
  return { names: [...ent.keys()], has: (n) => ent.has(n), get, close: () => fs.closeSync(fd) };
}

// ---------- what you have ----------
const SECRET = /key|token|secret|pass|licen|auth|refresh|cookie|session/i;
const scrub = (o) => (Array.isArray(o) ? o.map(scrub) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).filter(([k]) => !SECRET.test(k)).map(([k, v]) => [k, scrub(v)])) : o);
const SETTINGS_KEEP = ['model', 'renderer', 'concurrency', 'subStyle', 'render', 'cams', 'ai', 'eleven'];
export const settingsPart = () => { const s = J(path.join(STATE, 'settings.json'), {}); const o = {}; for (const k of SETTINGS_KEEP) if (s[k] !== undefined) o[k] = scrub(s[k]); return o; };
const cast = () => J(path.join(STATE, 'cast.json'), []);
const chars3d = () => dirs(CHARS).map((id) => J(path.join(CHARS, id, 'character.json'), null)).filter(Boolean);
const bgs = () => dirs(BG_DIR).filter((d) => d.startsWith('bg_')).map((id) => J(path.join(BG_DIR, id, 'background.json'), null)).filter(Boolean);
const sounds = () => J(path.join(SOUNDS, 'index.json'), []).filter((s) => fs.existsSync(s.file));
const props = () => (fs.existsSync(PROPS) ? fs.readdirSync(PROPS).filter((f) => /\.(png|webp|gif|jpe?g)$/i.test(f)) : []);
const series = () => dirs(SERIES).map((id) => J(path.join(SERIES, id, 'series.json'), null)).filter(Boolean);
const projects = () => dirs(PROJ).map((id) => ({ id, ...(J(path.join(PROJ, id, 'project.json'), {}) || {}) }));
const brand = () => J(path.join(BRAND, 'brand.json'), null);

export const CATS = {
  cast: '🧑 Story characters (2D, AI-made, PNG puppets)', chars3d: '🧍 3D characters', backgrounds: '🏞 Backgrounds', sounds: '🎵 Music & sounds', props: '🪑 Props / pictures',
  series: '📺 Series', poses: '🤸 My poses', templates: '🎬 Scene templates', genres: '🏷 My genres', projects: '🧠 Prompt Studio projects', brand: '🏷 Branding (logo, intro, outro)', settings: '⚙ Settings (no API keys)',
};
// every category with its items: [{ id, name, size }]
export function catalog() {
  const castL = cast(); const pupSize = (c) => Object.values(c.puppet?.files || {}).reduce((a, r) => a + size(path.join(PUBLIC, r)), 0);
  const br = brand();
  return {
    cast: castL.map((c) => ({ id: c.id, name: c.name || c.id, sub: [c.gender, c.age, c.role, c.puppet ? 'picture' : c.model ? '3D' : '2D'].filter(Boolean).join(' · '), size: pupSize(c) })),
    chars3d: chars3d().map((c) => ({ id: c.id, name: c.name || c.id, sub: c.type, size: walk(path.join(CHARS, c.id)).reduce((a, f) => a + size(path.join(CHARS, c.id, f)), 0) })),
    backgrounds: bgs().map((b) => ({ id: b.id, name: b.name || b.id, sub: [b.place, b.time].filter(Boolean).join(' · '), size: walk(path.join(BG_DIR, b.id)).reduce((a, f) => a + size(path.join(BG_DIR, b.id, f)), 0) })),
    sounds: sounds().map((s) => ({ id: s.id, name: s.name || s.id, sub: s.kind + (s.dur ? ` · ${Math.round(s.dur)} s` : ''), size: size(s.file) })),
    props: props().map((f) => ({ id: f, name: f.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '), size: size(path.join(PROPS, f)) })),
    series: series().map((s) => ({ id: s.id, name: s.title || s.id, sub: `${(s.episodes || []).length} episode(s) · with its characters and backgrounds`, size: 0 })),
    poses: J(path.join(STATE, 'my_poses.json'), []).map((p) => ({ id: p.name, name: p.name, size: 0 })),
    templates: J(path.join(STATE, 'scene_templates.json'), []).map((t) => ({ id: t.name, name: t.name, size: 0 })),
    genres: Object.entries(J(path.join(STATE, 'categories.json'), {})).map(([k, v]) => ({ id: k, name: v.label || k, size: 0 })),
    projects: projects().map((p) => ({ id: p.id, name: p.title || p.name || p.topic?.title || p.id, size: 0 })),
    brand: br && (br.logo || br.intro || br.outro) ? [{ id: 'brand', name: 'Logo / intro / outro', size: ['logo', 'intro', 'outro'].reduce((a, k) => a + size(br[k] || ''), 0) }] : [],
    settings: [{ id: 'settings', name: 'Render, camera, subtitle style, AI model choices', size: 0 }],
  };
}

// ---------- export ----------
// sel: { cast: ['id', …] | 'all', … } — things another thing needs come along (a series' characters and backgrounds,
// a character's 3D model or PNG pictures)
export function exportPack(out, sel = {}, appVersion = '') {
  const want = (k) => { const v = sel[k]; if (!v) return new Set(); if (v === 'all') return new Set(catalog()[k].map((x) => x.id)); return new Set([].concat(v).map(String)); };
  const S = Object.fromEntries(Object.keys(CATS).map((k) => [k, want(k)]));
  for (const s of series()) if (S.series.has(s.id)) { for (const c of s.cast || []) S.cast.add(String(c).replace(/^model:/, '')); for (const b of s.backgrounds || []) S.backgrounds.add(b); }
  const castL = cast().filter((c) => S.cast.has(c.id)); for (const c of castL) if (c.model) S.chars3d.add(c.model);
  for (const id of [...S.cast]) if (chars3d().some((m) => m.id === id)) S.chars3d.add(id); // "model:<id>" series members
  const tmp = out + '.part'; const z = new ZipW(tmp); const man = { app: 'VM Cartoon Studio', format: FORMAT, version: appVersion, created: new Date().toISOString(), items: {} }; const I = man.items;
  const addFile = (zipName, abs) => { if (fs.existsSync(abs) && fs.statSync(abs).isFile()) { z.add(zipName, fs.readFileSync(abs)); return true; } return false; };
  try {
    if (castL.length) { I.cast = castL; for (const c of castL) for (const r of Object.values(c.puppet?.files || {})) addFile('data/' + safeRel(r), path.join(PUBLIC, r)); }
    const m3 = chars3d().filter((c) => S.chars3d.has(c.id)); if (m3.length) { I.chars3d = m3.map((c) => c.id); for (const c of m3) for (const f of walk(path.join(CHARS, c.id))) addFile(`data/characters/${c.id}/${f}`, path.join(CHARS, c.id, f));
      /* v1.47 their moves library comes along */ const MC = J(path.join(PUBLIC, 'moves', 'chars.json'), {}); const mv = {}; const packs = new Set(); for (const c of m3) if (MC[c.id]) { mv[c.id] = MC[c.id]; if (MC[c.id].pack) packs.add(MC[c.id].pack); }
      if (Object.keys(mv).length) { I.moves = mv; for (const p of packs) for (const f of walk(path.join(PUBLIC, 'moves', p))) addFile(`data/moves/${p}/${f}`, path.join(PUBLIC, 'moves', p, f)); } }
    const bl = bgs().filter((b) => S.backgrounds.has(b.id)); if (bl.length) { I.backgrounds = bl.map((b) => b.id); for (const b of bl) for (const f of walk(path.join(BG_DIR, b.id))) addFile(`data/backgrounds/${b.id}/${f}`, path.join(BG_DIR, b.id, f)); }
    const sl = sounds().filter((s) => S.sounds.has(s.id)); if (sl.length) { I.sounds = sl.map((s) => ({ ...s, file: 'state/sounds/' + path.basename(s.file) })); for (const s of sl) addFile('state/sounds/' + path.basename(s.file), s.file); }
    const pl = props().filter((f) => S.props.has(f)); if (pl.length) { I.props = pl; for (const f of pl) addFile('data/props/' + f, path.join(PROPS, f)); }
    const sr = series().filter((s) => S.series.has(s.id)); if (sr.length) { I.series = sr.map((s) => s.id); for (const s of sr) for (const f of walk(path.join(SERIES, s.id))) addFile(`state/series/${s.id}/${f}`, path.join(SERIES, s.id, f)); }
    const po = J(path.join(STATE, 'my_poses.json'), []).filter((p) => S.poses.has(p.name)); if (po.length) I.poses = po;
    const tp = J(path.join(STATE, 'scene_templates.json'), []).filter((t) => S.templates.has(t.name)); if (tp.length) I.templates = tp;
    const gn = Object.fromEntries(Object.entries(J(path.join(STATE, 'categories.json'), {})).filter(([k]) => S.genres.has(k))); if (Object.keys(gn).length) I.genres = gn;
    const pj = projects().filter((p) => S.projects.has(p.id)); if (pj.length) { I.projects = pj.map((p) => p.id); for (const p of pj) for (const f of walk(path.join(PROJ, p.id))) addFile(`state/studio/projects/${p.id}/${f}`, path.join(PROJ, p.id, f)); }
    const br = brand(); if (S.brand.size && br) { const b = { ...br }; for (const k of ['logo', 'intro', 'outro']) if (b[k]) { const n = 'state/brand/' + path.basename(b[k]); b[k] = addFile(n, b[k]) ? n : null; } I.brand = b; }
    if (S.settings.size) I.settings = settingsPart();
    z.add('pack.json', Buffer.from(JSON.stringify(man, null, 2))); z.close(); fs.renameSync(tmp, out);
  } catch (e) { try { fs.closeSync(z.fd); } catch {} fs.rmSync(tmp, { force: true }); throw e; }
  return { file: out, size: size(out), counts: countOf(I) };
}
const countOf = (I) => Object.fromEntries(Object.entries(I).map(([k, v]) => [k, Array.isArray(v) ? v.length : v && typeof v === 'object' ? (k === 'genres' ? Object.keys(v).length : 1) : 0]).filter(([, n]) => n));

// ---------- import ----------
function readMan(zip) { const b = zip.get('pack.json'); if (!b) throw new Error('This file has no pack.json — it was not made by VM Cartoon Studio.'); const m = JSON.parse(b.toString('utf8')); if (m.format > FORMAT) throw new Error('This pack was made by a newer version of the app — update the app first.'); return m; }
// what is in a pack, and which of those you already have
export function inspectPack(file) {
  const zip = openZip(file); try { const m = readMan(zip); const I = m.items || {}; const have = catalog(); const has = (k, id) => have[k].some((x) => x.id === id);
    const list = {
      cast: (I.cast || []).map((c) => ({ id: c.id, name: c.name || c.id, exists: has('cast', c.id) })),
      chars3d: (I.chars3d || []).map((id) => ({ id, name: J0(zip, `data/characters/${id}/character.json`)?.name || id, exists: has('chars3d', id) })),
      backgrounds: (I.backgrounds || []).map((id) => ({ id, name: J0(zip, `data/backgrounds/${id}/background.json`)?.name || id, exists: has('backgrounds', id) })),
      sounds: (I.sounds || []).map((s) => ({ id: s.id, name: s.name || s.id, exists: has('sounds', s.id) })),
      props: (I.props || []).map((f) => ({ id: f, name: f, exists: has('props', f) })),
      series: (I.series || []).map((id) => ({ id, name: J0(zip, `state/series/${id}/series.json`)?.title || id, exists: has('series', id) })),
      poses: (I.poses || []).map((p) => ({ id: p.name, name: p.name, exists: has('poses', p.name) })),
      templates: (I.templates || []).map((t) => ({ id: t.name, name: t.name, exists: has('templates', t.name) })),
      genres: Object.entries(I.genres || {}).map(([k, v]) => ({ id: k, name: v.label || k, exists: has('genres', k) })),
      projects: (I.projects || []).map((id) => ({ id, name: J0(zip, `state/studio/projects/${id}/project.json`)?.title || id, exists: has('projects', id) })),
      brand: I.brand ? [{ id: 'brand', name: 'Logo / intro / outro', exists: have.brand.length > 0 }] : [],
      settings: I.settings ? [{ id: 'settings', name: 'Render, camera, subtitle style, AI model choices (your API keys stay as they are)', exists: true }] : [],
    };
    return { file, app: m.app, version: m.version, created: m.created, size: size(file), list: Object.fromEntries(Object.entries(list).filter(([, v]) => v.length)) };
  } finally { zip.close(); }
}
const J0 = (zip, n) => { try { const b = zip.get(n); return b ? JSON.parse(b.toString('utf8')) : null; } catch { return null; } };

// sel: { cat: [ids] | 'all' } (default everything); mode: 'skip' (keep mine) | 'copy' (keep both) | 'replace' (use the pack's)
export function importPack(file, { sel = null, mode = 'copy' } = {}) {
  const zip = openZip(file); const done = {}, skipped = {}, same = {}; const bump = (o, k) => (o[k] = (o[k] || 0) + 1);
  try {
    const m = readMan(zip); const I = m.items || {}; const want = (k, id) => !sel || sel[k] === 'all' || (Array.isArray(sel[k]) && sel[k].map(String).includes(String(id)));
    const put = (zipName, abs) => { const b = zip.get(zipName); if (!b) return false; fs.mkdirSync(path.dirname(abs), { recursive: true }); fs.writeFileSync(abs, b); return true; };
    const putTree = (prefix, destDir) => { for (const n of zip.names) if (n.startsWith(prefix) && !n.endsWith('/')) put(n, path.join(destDir, safeRel(n.slice(prefix.length)))); };
    const freeId = (exists, id) => { let k = 2, n = `${id}_${k}`; while (exists(n)) n = `${id}_${++k}`; return n; };
    const decide = (cat, exists) => (exists ? (mode === 'skip' ? 'skip' : mode === 'replace' ? 'replace' : 'copy') : 'new');
    const idMap = { cast: {}, chars3d: {}, backgrounds: {} };
    // already there and exactly the same → just use it (no "(imported)" copies of things you already have)
    const sameTree = (prefix, dir) => { const zs = zip.names.filter((n) => n.startsWith(prefix) && !n.endsWith('/')); const ds = walk(dir); if (zs.length !== ds.length) return false; return zs.every((n) => { const b = zip.get(n); const f = path.join(dir, n.slice(prefix.length)); return fs.existsSync(f) && size(f) === b.length && b.equals(fs.readFileSync(f)); }); };
    const looks = (c) => JSON.stringify(Object.fromEntries(Object.entries(c).filter(([k]) => !['used', 'updated', 'created', 'series'].includes(k)).sort()));

    // 3D models first (characters can point at them)
    for (const id of I.chars3d || []) { if (!want('chars3d', id)) continue; const ex = fs.existsSync(path.join(CHARS, id)); if (ex && sameTree(`data/characters/${id}/`, path.join(CHARS, id))) { bump(same, 'chars3d'); idMap.chars3d[id] = id; continue; } const d = decide('chars3d', ex); if (d === 'skip') { bump(skipped, 'chars3d'); continue; }
      const nid = d === 'copy' ? freeId((x) => fs.existsSync(path.join(CHARS, x)), id) : id; if (d === 'replace') fs.rmSync(path.join(CHARS, id), { recursive: true, force: true });
      putTree(`data/characters/${id}/`, path.join(CHARS, nid)); const f = path.join(CHARS, nid, 'character.json'); const c = J(f, {}); c.id = nid; if (c.file) c.file = String(c.file).replace(`characters/${id}/`, `characters/${nid}/`); if (nid !== id) c.name = (c.name || id) + ' (imported)'; W(f, c); idMap.chars3d[id] = nid; bump(done, 'chars3d'); }
    if (I.moves) { const MF = path.join(PUBLIC, 'moves', 'chars.json'); const MC = J(MF, {}); const packs = new Set(Object.values(I.moves).map((v) => v?.pack).filter(Boolean));
      for (const p of packs) if (!fs.existsSync(path.join(PUBLIC, 'moves', p, 'index.json'))) putTree(`data/moves/${p}/`, path.join(PUBLIC, 'moves', safeRel(p)));
      for (const [id, v] of Object.entries(I.moves)) if (idMap.chars3d[id]) MC[idMap.chars3d[id]] = v; fs.mkdirSync(path.dirname(MF), { recursive: true }); W(MF, MC); }
    for (const id of I.backgrounds || []) { if (!want('backgrounds', id)) continue; const ex = fs.existsSync(path.join(BG_DIR, id)); if (ex && sameTree(`data/backgrounds/${id}/`, path.join(BG_DIR, id))) { bump(same, 'backgrounds'); idMap.backgrounds[id] = id; continue; } const d = decide('backgrounds', ex); if (d === 'skip') { bump(skipped, 'backgrounds'); idMap.backgrounds[id] = id; continue; }
      const nid = d === 'copy' ? freeId((x) => fs.existsSync(path.join(BG_DIR, x)), id) : id; if (d === 'replace') fs.rmSync(path.join(BG_DIR, id), { recursive: true, force: true });
      putTree(`data/backgrounds/${id}/`, path.join(BG_DIR, nid)); const f = path.join(BG_DIR, nid, 'background.json'); const t = fs.readFileSync(f, 'utf8').split(`backgrounds/${id}/`).join(`backgrounds/${nid}/`); const b = JSON.parse(t); b.id = nid; if (nid !== id) b.name = (b.name || id) + ' (imported)'; W(f, b); idMap.backgrounds[id] = nid; bump(done, 'backgrounds'); }
    // story characters (+ their PNG pictures)
    if (I.cast?.length) { const all = cast(); const castF = path.join(STATE, 'cast.json');
      for (const c0 of I.cast) { if (!want('cast', c0.id)) continue; const i = all.findIndex((x) => x.id === c0.id); if (i >= 0 && looks(all[i]) === looks(c0) && Object.values(c0.puppet?.files || {}).every((r) => { const b = zip.get('data/' + r); const f = path.join(PUBLIC, r); return !b || (fs.existsSync(f) && b.equals(fs.readFileSync(f))); })) { bump(same, 'cast'); idMap.cast[c0.id] = c0.id; continue; } const d = decide('cast', i >= 0); if (d === 'skip') { bump(skipped, 'cast'); idMap.cast[c0.id] = c0.id; continue; }
        const c = JSON.parse(JSON.stringify(c0)); for (const [part, r] of Object.entries(c.puppet?.files || {})) { const rel = safeRel(r); let dst = rel; const abs = () => path.join(PUBLIC, dst);
          if (fs.existsSync(abs()) && mode !== 'replace') { const b = zip.get('data/' + rel); if (b && !b.equals(fs.readFileSync(abs()))) { const e = path.posix.extname(rel); let k = 2; do dst = rel.slice(0, -e.length) + '_imp' + k++ + e; while (fs.existsSync(abs())); } }
          put('data/' + rel, abs()); c.puppet.files[part] = dst; }
        if (c.model && idMap.chars3d[c.model]) c.model = idMap.chars3d[c.model];
        if (d === 'replace') all[i] = c; else { if (d === 'copy') { c.id = freeId((x) => all.some((y) => y.id === x), c0.id); c.name = (c.name || c0.id) + ' (imported)'; } all.push(c); }
        idMap.cast[c0.id] = c.id; bump(done, 'cast'); }
      W(castF, all); }
    // music & sounds
    if (I.sounds?.length) { const idx = path.join(SOUNDS, 'index.json'); const all = J(idx, []);
      for (const s0 of I.sounds) { if (!want('sounds', s0.id)) continue; const i = all.findIndex((x) => x.id === s0.id); if (i >= 0 && size(all[i].file) === (zip.get(s0.file)?.length ?? -1)) { bump(same, 'sounds'); continue; } const d = decide('sounds', i >= 0); if (d === 'skip') { bump(skipped, 'sounds'); continue; }
        const id = d === 'copy' ? freeId((x) => all.some((y) => y.id === x), s0.id) : s0.id; const file = path.join(SOUNDS, id + path.extname(s0.file)); if (!put(safeRel(s0.file), file)) continue;
        const s = { ...s0, id, file, ...(d === 'copy' ? { name: s0.name + ' (imported)' } : {}) }; if (d === 'replace') all[i] = s; else all.push(s); bump(done, 'sounds'); }
      W(idx, all); }
    for (const f of I.props || []) { if (!want('props', f)) continue; const ex = fs.existsSync(path.join(PROPS, f)); if (ex && zip.get('data/props/' + f)?.equals(fs.readFileSync(path.join(PROPS, f)))) { bump(same, 'props'); continue; } const d = decide('props', ex); if (d === 'skip') { bump(skipped, 'props'); continue; }
      let n = f; if (d === 'copy') { const e = path.extname(f), b = f.slice(0, -e.length); let k = 2; while (fs.existsSync(path.join(PROPS, n))) n = `${b}_${k++}${e}`; } put('data/props/' + safeRel(f), path.join(PROPS, n)); bump(done, 'props'); }
    for (const id of I.series || []) { if (!want('series', id)) continue; const ex = fs.existsSync(path.join(SERIES, id)); if (ex && sameTree(`state/series/${id}/`, path.join(SERIES, id))) { bump(same, 'series'); continue; } const d = decide('series', ex); if (d === 'skip') { bump(skipped, 'series'); continue; }
      const nid = d === 'copy' ? freeId((x) => fs.existsSync(path.join(SERIES, x)), id) : id; if (d === 'replace') fs.rmSync(path.join(SERIES, id), { recursive: true, force: true });
      putTree(`state/series/${id}/`, path.join(SERIES, nid)); const f = path.join(SERIES, nid, 'series.json'); const s = J(f, {}); s.id = nid; if (nid !== id) s.title = (s.title || id) + ' (imported)';
      s.cast = (s.cast || []).map((c) => (String(c).startsWith('model:') ? 'model:' + (idMap.chars3d[String(c).slice(6)] || String(c).slice(6)) : idMap.cast[c] || c)); s.backgrounds = (s.backgrounds || []).map((b) => idMap.backgrounds[b] || b);
      if (s.castMap && typeof s.castMap === 'object') for (const k of Object.keys(s.castMap)) s.castMap[k] = idMap.cast[s.castMap[k]] || s.castMap[k];
      W(f, s); bump(done, 'series'); }
    const byName = (cat, fileName, items) => { if (!items?.length) return; const f = path.join(STATE, fileName); const all = J(f, []);
      for (const x0 of items) { if (!want(cat, x0.name)) continue; const i = all.findIndex((y) => y.name === x0.name); const strip = (o) => JSON.stringify({ ...o, saved: 0 }); if (i >= 0 && strip(all[i]) === strip(x0)) { bump(same, cat); continue; } const d = decide(cat, i >= 0); if (d === 'skip') { bump(skipped, cat); continue; }
        const x = { ...x0 }; if (d === 'replace') all[i] = x; else { if (d === 'copy') { let k = 2; while (all.some((y) => y.name === `${x0.name} (${k})`)) k++; x.name = `${x0.name} (${k})`; } all.push(x); } bump(done, cat); }
      W(f, all); };
    byName('poses', 'my_poses.json', I.poses); byName('templates', 'scene_templates.json', I.templates);
    if (I.genres) { const f = path.join(STATE, 'categories.json'); const all = J(f, {}); for (const [k, v] of Object.entries(I.genres)) { if (!want('genres', k)) continue; if (k in all && JSON.stringify(all[k]) === JSON.stringify(v)) { bump(same, 'genres'); continue; } const d = decide('genres', k in all); if (d === 'skip') { bump(skipped, 'genres'); continue; } let nk = k; if (d === 'copy') { let i = 2; while (`${k}_${i}` in all) i++; nk = `${k}_${i}`; } all[nk] = v; bump(done, 'genres'); } W(f, all); }
    for (const id of I.projects || []) { if (!want('projects', id)) continue; const ex = fs.existsSync(path.join(PROJ, id)); if (ex && sameTree(`state/studio/projects/${id}/`, path.join(PROJ, id))) { bump(same, 'projects'); continue; } const d = decide('projects', ex); if (d === 'skip') { bump(skipped, 'projects'); continue; }
      const nid = d === 'copy' ? freeId((x) => fs.existsSync(path.join(PROJ, x)), id) : id; if (d === 'replace') fs.rmSync(path.join(PROJ, id), { recursive: true, force: true }); putTree(`state/studio/projects/${id}/`, path.join(PROJ, nid));
      const f = path.join(PROJ, nid, 'project.json'); if (fs.existsSync(f) && nid !== id) { const p = J(f, {}); p.id = nid; W(f, p); } bump(done, 'projects'); }
    if (I.brand && want('brand', 'brand')) { const cur = brand(); if (cur && (cur.logo || cur.intro || cur.outro) && mode === 'skip') bump(skipped, 'brand'); else { const b = { ...I.brand }; for (const k of ['logo', 'intro', 'outro']) if (b[k]) { const dst = path.join(BRAND, path.basename(b[k])); b[k] = put(safeRel(b[k]), dst) ? dst : null; } W(path.join(BRAND, 'brand.json'), b); bump(done, 'brand'); } }
    if (I.settings && want('settings', 'settings')) { if (mode === 'skip') bump(skipped, 'settings'); else { const f = path.join(STATE, 'settings.json'); const s = J(f, {}); const inc = scrub(I.settings);
      for (const k of SETTINGS_KEEP) if (inc[k] !== undefined) { if (k === 'ai' || k === 'eleven') { const cur = s[k] || {}; const prov = { ...(cur.providers || {}) }; for (const [n, p] of Object.entries(inc[k].providers || {})) prov[n] = { ...(prov[n] || {}), ...p }; s[k] = { ...cur, ...inc[k], ...(cur.providers || inc[k].providers ? { providers: prov } : {}) }; } else s[k] = inc[k]; }
      W(f, s); bump(done, 'settings'); } }
    return { done, skipped, same };
  } finally { zip.close(); }
}
