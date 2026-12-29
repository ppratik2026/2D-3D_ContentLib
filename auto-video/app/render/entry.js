// Chrome renderer page (runs in a hidden Electron window): Three.js engine → Canvas 2D overlays → WebCodecs H.264 → MP4 chunks to disk.
import { Muxer, StreamTarget } from 'mp4-muxer';
import { createEngine } from '../../remotion/engine/index.js';
import { makeComposer } from './compose.js';
import { loadTextFonts } from './textfx.js';

const W0 = 1280, H0 = 720, FPS = 30;
// v1.54.66 job.vert = { w, h, pts: [[t, x], …] }: draw a real 9:16 video; x (0 left … 1 right) is where the 9:16 window sits on the 16:9 world at time t
const viewAt = (pts, t) => { if (!pts?.length) return 0.5; if (t <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (t < pts[i][0]) { const [ta, a] = pts[i - 1], [tb, b] = pts[i]; return tb - ta > 1e-3 ? a + ((b - a) * (t - ta)) / (tb - ta) : b; } return pts[pts.length - 1][1]; };
const url = (rel) => 'av://data/' + rel.split('/').map(encodeURIComponent).join('/');

async function run(job) {
  const { tl } = job; const t0 = performance.now();
  const gl = document.getElementById('gl'), out = document.getElementById('out'); const ctx = out.getContext('2d');
  const V = job.vert || null; const W = V ? V.w : W0, H = V ? V.h : H0; if (V) { out.width = W; out.height = H; }
  const RQ = job.only ? {} : tl.edits?.render || {}; const SUB = RQ.fps === 60 ? 2 : 1, OUTF = FPS * SUB, AA = RQ.aa && !V ? 2 : 1, MB = Math.max(1, Math.min(4, Number(RQ.mblur) || 1)); /* v1.32 quality: 60 fps, smooth edges, motion blur */
  const note = (m) => window.av.note?.(m); note('loading the characters and backgrounds');
  const eng = await createEngine({ canvas: gl, width: V ? Math.round((V.h * 16) / 9) : W * AA, height: V ? V.h : H * AA, tl, url, view: V ? { w: V.w, h: V.h } : null });
  const at = (t) => { if (V) eng.setView?.(viewAt(V.pts, t)); eng.renderAt(t); };
  const acc = MB > 1 ? Object.assign(document.createElement('canvas'), { width: W, height: H }) : null; const actx = acc?.getContext('2d');
  const compose = makeComposer(W, H); note('loading the text fonts'); await loadTextFonts(); note('starting the video encoder');
  if (job.track) { /* v1.54.62 where the person talking is on screen (0–1), for a 9:16 copy that follows them */ const xs = []; let last = null;
    for (const t of job.track) { eng.renderAt(t); const I = eng.inspect?.(t); const sp = I?.speaker && I.speaker !== 'narrator' ? I.speaker : null; if (sp) last = sp; const id = sp || last; const h = id ? eng.poseHandles?.(id) : null;
      let x = h?.head ? h.head.x : null; if (x == null && I?.chars?.length) x = I.chars.reduce((a, c) => a + c.x, 0) / I.chars.length; xs.push(x == null || !isFinite(x) ? null : +x.toFixed(3)); }
    return window.av.done({ track: xs }); }
  if (job.heads) { /* v1.77 the check after the export: where is the head of the person talking */ const hs = []; for (const q of job.heads) { eng.renderAt(q.t); const h = eng.poseHandles?.(q.char)?.head; if (h && isFinite(h.x + h.y)) hs.push({ ...q, x: +h.x.toFixed(3), y: +h.y.toFixed(3) }); if (hs.length % 10 === 0) { window.av.note?.('checking the heads'); await new Promise((ok) => setTimeout(ok, 0)); } } return window.av.done({ heads: hs }); }
  if (job.only) { const shots = []; for (const f of job.only) { eng.renderAt(f / FPS); compose(ctx, gl, tl, f / FPS, f); shots.push(out.toDataURL('image/jpeg', 0.85)); } return window.av.done({ shots }); }
  const codec = ['avc1.640028', 'avc1.4d0028', 'avc1.42002a'];
  let cfg = null; for (const c of codec) { const test = { codec: c, width: W, height: H, bitrate: V ? 10_000_000 : 6_000_000, framerate: OUTF, latencyMode: 'quality', avc: { format: 'avc' }, ...(job.soft ? { hardwareAcceleration: 'prefer-software' } : {}) }; /* v1.54.63 soft: a retry without the graphics card's encoder (some PCs' encoders stop answering) */ if ((await VideoEncoder.isConfigSupported(test)).supported) { cfg = test; break; } }
  if (!cfg) throw new Error('This PC cannot encode H.264 with WebCodecs. Use the Remotion renderer in Settings.');
  let pending = Promise.resolve();
  const muxer = new Muxer({ target: new StreamTarget({ onData: (data, position) => { const copy = data.slice(); pending = pending.then(() => window.av.chunk(position, copy)); } }), video: { codec: 'avc', width: W, height: H, frameRate: OUTF }, fastStart: false, firstTimestampBehavior: 'offset' });
  let encErr = null;
  const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => (encErr = e) });
  enc.configure(cfg);
  const N = tl.durationInFrames; const [F0, F1] = job.range ? [Math.max(0, job.range[0]), Math.min(N, job.range[1])] : [0, N]; /* range: one part of a long video (resumable) or a draft preview */
  for (let f = F0; f < F1; f++) {
    if (encErr) throw encErr;
    for (let s = 0; s < SUB; s++) { const t = (f + s / SUB) / FPS; let src = out;
      if (MB > 1) { for (let m = 0; m < MB; m++) { const tm = t - ((MB - 1 - m) / MB) * (0.5 / OUTF); at(tm); compose(ctx, gl, tl, tm, f); actx.globalAlpha = 1 / (m + 1); actx.drawImage(out, 0, 0); } actx.globalAlpha = 1; src = acc; } else { at(t); compose(ctx, gl, tl, t, f); }
      const n = (f - F0) * SUB + s; const vf = new VideoFrame(src, { timestamp: Math.round((n * 1e6) / OUTF), duration: Math.round(1e6 / OUTF) });
      enc.encode(vf, { keyFrame: n % (OUTF * 2) === 0 }); vf.close();
      if (enc.encodeQueueSize > 4) { const w0 = performance.now(); while (enc.encodeQueueSize > 4) { if (encErr) throw encErr; if (performance.now() - w0 > 25000) throw new Error('ENCODER_STUCK: the video encoder stopped answering at frame ' + f); await new Promise((ok) => { const tm = setTimeout(ok, 250); enc.addEventListener('dequeue', () => { clearTimeout(tm); ok(); }, { once: true }); }); } } }
    if (f % 15 === 0 || f - F0 < 30) { window.av.progress(f - F0, F1 - F0, (performance.now() - t0) / 1000); await new Promise((ok) => setTimeout(ok, 0)); }
  }
  await enc.flush(); muxer.finalize(); await pending;
  window.av.done({ frames: F1 - F0, seconds: (performance.now() - t0) / 1000 });
}
window.av.onJob((job) => run(job).catch((e) => window.av.fail(String(e && e.stack || e))));
window.av.ready();
