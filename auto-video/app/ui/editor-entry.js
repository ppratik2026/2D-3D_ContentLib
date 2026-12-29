// Timeline editor preview: the same stage engine + overlays as the renderer, drawn live into a canvas in the app window.
import { createEngine } from '../../remotion/engine/index.js';
import { makeComposer, SUBPREV } from '../render/compose.js';
SUBPREV.on = true;
import { loadTextFonts, TEXT_STYLES, TEXT_ANIMS, FONTS } from '../render/textfx.js';
import { GRADES } from '../render/compose.js';
import { styleShot, CAM_STYLES } from '../../remotion/engine/camfx.js';
import { POSE_PRESETS, FACE_LIST, LOOK_DIRS } from '../../remotion/engine/pose.js';
import { WALK_STYLES } from '../../remotion/engine/flat.js';
import { storyTimes } from '../../remotion/engine/storyev.js';
import * as CHALK from '../../remotion/engine/chalkroom.js';
window.AVChalk = CHALK; /* v1.54.57 the room builder draws with the same code as the video */

let W = 1280, H = 720;
const url = (rel) => 'av://data/' + rel.split('/').map(encodeURIComponent).join('/');
let E = null; let LN = 0; let QK = 1; /* v1.56.13 preview sharpness: 1 = full; less while playing / dragging so it stays smooth */
const free = (c) => { if (!c) return; c._freed = true; try { (c.getContext('webgl2') || c.getContext('webgl'))?.getExtension('WEBGL_lose_context')?.loseContext(); } catch {} c.width = c.height = 1; };
window.AVEditor = { subPrev: SUBPREV, tallAt: (t) => !!E?.eng.tallAt?.(t), vcamAt: (t) => E?.eng.vcamAt?.(t) ?? null, setVert: (on) => !!E?.eng.setVert?.(on),
  grades: Object.fromEntries(Object.entries(GRADES).map(([k, v]) => [k, v.label])), walkStyles: WALK_STYLES, posePresets: POSE_PRESETS, faceList: FACE_LIST, lookDirs: LOOK_DIRS, textStyles: TEXT_STYLES, textAnims: TEXT_ANIMS, textFonts: FONTS,
  storyTimes: (tl, sc) => storyTimes(tl, sc),
  quality(k) { QK = k; E?.eng.setScale?.(k); }, getQuality: () => QK, styleShot: (tl, x) => styleShot(tl, x), CAM_STYLES,
  setLow(on) { W = on ? 640 : 1280; H = on ? 360 : 720; },
  async load(_gl, out, tl) { const my = ++LN; const old = E; E = null; free(old?.gl); /* v1.80.1 every load gets its own fresh canvas and the old one gives its graphics memory back; a lost graphics connection is gone with the old canvas */ const gl = document.createElement('canvas'); gl.width = W; gl.height = H; gl.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (gl._freed) return; if (E?.gl === gl) E = null; window.dispatchEvent(new Event('av:gllost')); }); if (out.width !== W) { out.width = W; out.height = H; } await loadTextFonts(); tl.subs = 'none'; /* subtitles are added after the render */ let eng; try { eng = await createEngine({ canvas: gl, width: W, height: H, tl, url, live: true }); } catch (e) { free(gl); throw e; } if (my !== LN) { free(gl); return false; } /* a newer load has started */ eng.setScale?.(QK); E = { eng, tl, gl, ctx: out.getContext('2d'), compose: makeComposer(W, H) }; return true; },
  frame(t) { if (!E) return; E.eng.renderAt(t); E.compose(E.ctx, E.gl, E.tl, t, Math.round(t * 30)); },
  pick: (nx, ny) => E?.eng.pick?.(nx, ny) || null,
  pickFurn: (nx, ny) => (E?.eng.pickFurn ? E.eng.pickFurn(nx, ny) : -1),
  floorAt: (nx, ny, h, grab) => E?.eng.floorAt?.(nx, ny, h, grab) || null,
  furnY: () => E?.eng.furnY?.() || 0,
  floorScreen: (x, z) => E?.eng.floorScreen?.(x, z) || null,
  toStage: (nx, ny, t) => E?.eng.toStage?.(nx, ny, t) || null,
  info: (t) => E?.eng.editorInfo?.(t) || null,
  invalidate: () => { const p = E?.eng.invalidate?.(); if (p && p.then) p.then((n) => { if (n) window.dispatchEvent(new Event('av:movesready')); }).catch(() => {}); },
  inspect: (t) => E?.eng.inspect?.(t) || null, walkPoint: (nx, ny, t) => E?.eng.toStage?.(nx, ny, t) || E?.eng.walkPoint?.(nx, ny, t) || null, charsAt: (t) => { const I = E?.eng.inspect?.(t); return I?.chars?.length ? I.chars : E?.eng.charsXY?.(t) || []; }, /* v1.58.1 walks in 3D rooms too */
  poseHandles: (id) => E?.eng.poseHandles?.(id) || null,
  ambientAuto: (i) => E?.eng.ambientAuto?.(i) || [],
  loadProp: async (f) => (E?.eng.loadProp ? E.eng.loadProp(f) : false),
  ready: () => !!E, missing: () => E?.eng.missing || [], canvas: () => E?.gl || null,
};
