// Minimal WAV (PCM 16-bit) read/write helpers.
import fs from 'fs';

export function readWav(file) {
  const b = fs.readFileSync(file);
  let p = 12, fmt = null, data = null;
  while (p + 8 <= b.length) {
    const id = b.toString('ascii', p, p + 4), size = b.readUInt32LE(p + 4);
    if (id === 'fmt ') fmt = { channels: b.readUInt16LE(p + 10), rate: b.readUInt32LE(p + 12), bits: b.readUInt16LE(p + 22) };
    if (id === 'data') { data = b.subarray(p + 8, p + 8 + size); break; }
    p += 8 + size + (size % 2);
  }
  if (!fmt || !data || fmt.bits !== 16) throw new Error('Unsupported WAV: ' + file);
  const n = Math.floor(data.length / 2 / fmt.channels), out = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < fmt.channels; c++) s += data.readInt16LE((i * fmt.channels + c) * 2); out[i] = s / fmt.channels / 32768; }
  return { rate: fmt.rate, samples: out, duration: n / fmt.rate };
}

export function writeWav(file, channels, rate) {
  // channels: array of Float32Array (1 = mono, 2 = stereo)
  const n = channels[0].length, ch = channels.length, buf = Buffer.alloc(44 + n * ch * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * ch * 2, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(ch, 22); buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * ch * 2, 28); buf.writeUInt16LE(ch * 2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * ch * 2, 40);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const v = Math.max(-1, Math.min(1, channels[c][i])); buf.writeInt16LE(Math.round(v * 32767), o); o += 2; }
  fs.writeFileSync(file, buf);
}

// RMS envelope per video frame, normalised to 0..1 (used for lip-sync)
export function envelope(samples, rate, fps) {
  const hop = rate / fps, n = Math.ceil(samples.length / hop), env = new Array(n);
  let max = 1e-6;
  for (let f = 0; f < n; f++) { const a = Math.floor(f * hop), b = Math.min(samples.length, Math.floor((f + 1) * hop)); let s = 0; for (let i = a; i < b; i++) s += samples[i] * samples[i]; env[f] = Math.sqrt(s / Math.max(1, b - a)); max = Math.max(max, env[f]); }
  return env.map((v) => Math.round(Math.min(1, Math.pow(v / max, 0.7) * 1.15) * 100) / 100);
}

// mouth shapes per video frame from the sound: wide (ee / i / s / f: many zero crossings) and round (oo / o: few), 0..1
export function visemes(samples, rate, fps) {
  const hop = rate / fps, n = Math.ceil(samples.length / hop), vw = new Array(n), vr = new Array(n); let max = 1e-6; const en = new Array(n), zc = new Array(n);
  for (let f = 0; f < n; f++) { const a = Math.floor(f * hop), b = Math.min(samples.length, Math.floor((f + 1) * hop)); let s = 0, z = 0; for (let i = a; i < b; i++) { s += samples[i] * samples[i]; if (i > a && (samples[i] >= 0) !== (samples[i - 1] >= 0)) z++; } en[f] = Math.sqrt(s / Math.max(1, b - a)); zc[f] = (z / Math.max(1, b - a)) * (rate / 24000); max = Math.max(max, en[f]); }
  const voiced = zc.filter((z, f) => en[f] / max > 0.2).sort((x, y) => x - y); const q = (p) => (voiced.length ? voiced[Math.floor(p * (voiced.length - 1))] : 0.04); /* each voice is different: compare with this line's own range */
  const p05 = q(0.05), p30 = q(0.3), p55 = q(0.55), p90 = q(0.9);
  for (let f = 0; f < n; f++) { const e = en[f] / max; const z = zc[f]; const on = e > 0.12 ? 1 : e / 0.12;
    vw[f] = Math.round(Math.min(1, Math.max(0, (z - p55) / Math.max(1e-4, p90 - p55))) * on * 10) / 10; vr[f] = Math.round(Math.min(1, Math.max(0, (p30 - z) / Math.max(1e-4, p30 - p05))) * on * 10) / 10; }
  return { vw, vr };
}
