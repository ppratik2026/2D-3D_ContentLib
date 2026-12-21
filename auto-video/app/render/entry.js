// Chrome renderer page (runs in a hidden Electron window): Three.js engine → Canvas 2D overlays → WebCodecs H.264 → MP4 chunks to disk.
import { Muxer, StreamTarget } from 'mp4-muxer';
import { createEngine } from '../../remotion/engine/index.js';
import { makeComposer } from './compose.js';
import { loadTextFonts } from './textfx.js';

const W = 1280, H = 720, FPS = 30;
const url = (rel) => 'av://data/' + rel.split('/').map(encodeURIComponent).join('/');

async function run(job) {
  const { tl } = job; const t0 = performance.now();
  const gl = document.getElementById('gl'), out = document.getElementById('out'); const ctx = out.getContext('2d');
  const RQ = job.only ? {} : tl.edits?.render || {}; const SUB = RQ.fps === 60 ? 2 : 1, OUTF = FPS * SUB, AA = RQ.aa ? 2 : 1, MB = Math.max(1, Math.min(4, Number(RQ.mblur) || 1)); /* v1.32 quality: 60 fps, smooth edges, motion blur */
  const note = (m) => window.av.note?.(m); note('loading the characters and backgrounds');
  const eng = await createEngine({ canvas: gl, width: W * AA, height: H * AA, tl, url });
  const acc = MB > 1 ? Object.assign(document.createElement('canvas'), { width: W, height: H }) : null; const actx = acc?.getContext('2d');
  const compose = makeComposer(W, H); note('loading the text fonts'); await loadTextFonts(); note('starting the video encoder');
  if (job.track) { /* v1.54.62 where the person talking is on screen (0–1), for a 9:16 copy that follows them */ const xs = []; let last = null;
    for (const t of job.track) { eng.renderAt(t); const I = eng.inspect?.(t); const sp = I?.speaker && I.speaker !== 'narrator' ? I.speaker : null; if (sp) last = sp; const id = sp || last; const h = id ? eng.poseHandles?.(id) : null;
      let x = h?.head ? h.head.x : null; if (x == null && I?.chars?.length) x = I.chars.reduce((a, c) => a + c.x, 0) / I.chars.length; xs.push(x == null || !isFinite(x) ? null : +x.toFixed(3)); }
    return window.av.done({ track: xs }); }
  if (job.only) { const shots = []; for (const f of job.only) { eng.renderAt(f / FPS); compose(ctx, gl, tl, f / FPS, f); shots.push(out.toDataURL('image/jpeg', 0.85)); } return window.av.done({ shots }); }
  const codec = ['avc1.640028', 'avc1.4d0028', 'avc1.42002a'];
  let cfg = null; for (const c of codec) { const test = { codec: c, width: W, height: H, bitrate: 6_000_000, framerate: OUTF, latencyMode: 'quality', avc: { format: 'avc' }, ...(job.soft ? { hardwareAcceleration: 'prefer-software' } : {}) }; /* v1.54.63 soft: a retry without the graphics card's encoder (some PCs' encoders stop answering) */ if ((await VideoEncoder.isConfigSupported(test)).supported) { cfg = test; break; } }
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
      if (MB > 1) { for (let m = 0; m < MB; m++) { const tm = t - ((MB - 1 - m) / MB) * (0.5 / OUTF); eng.renderAt(tm); compose(ctx, gl, tl, tm, f); actx.globalAlpha = 1 / (m + 1); actx.drawImage(out, 0, 0); } actx.globalAlpha = 1; src = acc; } else { eng.renderAt(t); compose(ctx, gl, tl, t, f); }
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
