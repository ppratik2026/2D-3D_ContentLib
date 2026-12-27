// Character designer preview (v1.24): draws a 2D (Flat) character live in a canvas, and small thumbnails for the lists.
import * as THREE from 'three';
import { createFlatActor, poseFlat, WALK_STYLES } from '../../remotion/engine/flat.js';
import { createBeanActor } from '../../remotion/engine/bean.js';
import { createStickActor } from '../../remotion/engine/stick.js';
import { ACTING } from '../../remotion/engine/acting.js';

const TEX = new Map(); const loader = new THREE.TextureLoader(); // v1.28 PNG character pictures
const purl = (f) => (/^(av|https?|data|file):/.test(f) ? f : 'av://data/' + String(f).split('/').map(encodeURIComponent).join('/'));
function texOf(ch) { const files = ch?.puppet?.files; if (!files || !ch.puppet.mode) return null; const o = {}; let all = true;
  for (const [k, f] of Object.entries(files)) { if (!f) continue; const t = TEX.get(f); if (t) o[k] = t; else { all = false; if (!TEX.has(f)) { TEX.set(f, null); loader.load(purl(f), (tx) => { tx.colorSpace = THREE.SRGBColorSpace; TEX.set(f, tx); }, undefined, () => TEX.delete(f)); } } }
  o._all = all; return o; }
const views = new Map(); // canvas → { renderer, scene, cam, actor, key }
function viewOf(canvas) { let v = views.get(canvas); if (v) return v;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(canvas.width, canvas.height, false); renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene(); const asp = canvas.width / canvas.height, hh = 1.05; const cam = new THREE.OrthographicCamera(-hh * asp, hh * asp, hh, -hh, 0.1, 100); cam.position.set(0, 0.92, 20);
  v = { renderer, scene, cam, actor: null, key: '' }; views.set(canvas, v); return v; }
function draw(v, ch, o_ = {}) { const o = ch?.look_style === 'bean' && !ch?.puppet?.mode ? { ...o_, bean: true, stick: false } : ch?.look_style === 'stick' && !ch?.puppet?.mode ? { ...o_, stick: true, stick2: false, bean: false } : ch?.look_style === 'stick2' && !ch?.puppet?.mode ? { ...o_, stick2: true, stick: false, bean: false } : o_; /* v1.55 "Always a Stickman" */ /* v1.54.3 "Always a Bean" characters are beans everywhere */ const tx = texOf(ch); const { _all, ...tex } = tx || {}; const key = JSON.stringify(ch) + '|' + Object.keys(tex).length + (o.bean ? '|bean' : '') + (o.stick ? '|stick' : '') + (o.stick2 ? '|stick2' : ''); if (key !== v.key || !v.actor) { if (v.actor) v.scene.remove(v.actor.o); v.actor = (o.stick || o.stick2) && !tx ? createStickActor(v.scene, { id: ch.id || ch.name || 'designer', ...ch, _stickV: o.stick2 ? 2 : 1 }) : o.bean ? createBeanActor(v.scene, { id: ch.id || ch.name || 'designer', ...ch }) : createFlatActor(v.scene, { id: ch.id || ch.name || 'designer', ...ch }, tx ? tex : undefined); v.key = key; }
  const yaw = typeof o.view === 'number' ? o.view : o.view === 'side' ? 1.05 : o.view === 'side_l' ? -1.05 : 0; poseFlat(v.actor, o.t || 0, { visible: true, pos: new THREE.Vector3(0, 0, 0), yaw, back: o.view === 'back', emotion: o.emotion || 'happy', mouth: o.talk ? Math.abs(Math.sin((o.t || 0) * 9)) * 0.6 : 0, talk: o.talk ? 0.5 : 0, gesture: o.wave ? { name: 'wave', k: 1, ph: ((o.t || 0) * 0.5) % 1 } : null, ...(o.cloth ? { cloth: o.cloth } : {}), ...(o.walk ? { walk: 1, walkDist: (o.t || 0) * 0.9, walkStyle: ch.walk_style || 'normal' } : {}) });
  v.renderer.render(v.scene, v.cam); }
let thumbCanvas = null; const THUMBS = new Map();
window.AVDesigner = {
  walkStyles: WALK_STYLES, acting: ACTING,
  prepare(ch) { return new Promise((ok) => { let n = 0; const go = () => { const tx = texOf(ch); if (!tx || tx._all || ++n > 60) ok(true); else setTimeout(go, 100); }; go(); }); },
  render(canvas, ch, o) { try { draw(viewOf(canvas), ch, o); return true; } catch (e) { console.warn('designer', e); return false; } },
  // thumbnails are drawn once per look and kept (lists with many characters open fast); turned into blob URLs so the browser decodes each picture once
  thumb(ch) { let k; try { k = JSON.stringify(ch); } catch { k = null; } if (k && THUMBS.has(k)) return THUMBS.get(k); const r = this._thumb(ch); if (k && r) { let u = r; if (r.startsWith('data:')) { try { const bin = atob(r.split(',')[1]); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); u = URL.createObjectURL(new Blob([a], { type: 'image/png' })); } catch {} } if (THUMBS.size > 600) THUMBS.clear(); THUMBS.set(k, u); return u; } return r; },
  _thumb(ch) { const tx = texOf(ch); if (tx && !tx._all) { const f = ch.puppet.files.single || ch.puppet.files.head || Object.values(ch.puppet.files).find(Boolean); return f ? purl(f) : ''; } try { thumbCanvas ||= Object.assign(document.createElement('canvas'), { width: 150, height: 190 }); draw(viewOf(thumbCanvas), ch, { emotion: 'happy' }); return thumbCanvas.toDataURL('image/png'); } catch { return ''; } },
};
