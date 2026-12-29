// v1.77 loudness like YouTube expects it (ITU BS.1770 / EBU R128): measure, bring to the target, soft limiter so nothing clips
const biquad = (x, b0, b1, b2, a1, a2) => { const o = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = x[i]; const y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; o[i] = y; } return o; };
function kWeight(x, rate) {
  let K = Math.tan(Math.PI * 1681.974450955533 / rate), Q = 0.7071752369554196; const Vh = Math.pow(10, 3.999843853973347 / 20), Vb = Math.pow(Vh, 0.4996667741545416); let a0 = 1 + K / Q + K * K;
  const a = biquad(x, (Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0);
  K = Math.tan(Math.PI * 38.13547087602444 / rate); Q = 0.5003270373238773; a0 = 1 + K / Q + K * K; return biquad(a, 1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0);
}
// integrated loudness (LUFS) of a mono track that is played on two speakers; -Infinity = silence
export function lufs(x, rate) {
  const k = kWeight(x, rate), win = Math.floor(0.4 * rate), hop = Math.floor(0.1 * rate), z = []; if (k.length < win) return -Infinity;
  for (let i = 0; i + win <= k.length; i += hop) { let s = 0; for (let j = i; j < i + win; j++) s += k[j] * k[j]; z.push(s / win); }
  const L = (m) => -0.691 + 10 * Math.log10(m); const avg = (a) => a.reduce((p, c) => p + c, 0) / a.length; const g1 = z.filter((m) => m > 0 && L(m) > -70); if (!g1.length) return -Infinity; const rel = L(avg(g1)) - 10; const g2 = g1.filter((m) => L(m) > rel); return L(avg(g2.length ? g2 : g1));
}
// look-ahead limiter: the gain goes down smoothly before a peak and comes back after it
export function limit(x, rate, top = 0.84) {
  const B = Math.max(8, Math.round(rate * 0.002)), n = Math.ceil(x.length / B), g = new Float32Array(n + 1).fill(1); for (let b = 0; b < n; b++) { let m = 0; for (let i = b * B; i < Math.min(x.length, (b + 1) * B); i++) m = Math.max(m, Math.abs(x[i])); g[b] = m > top ? top / m : 1; }
  const h = g.slice(); for (let b = 0; b < n; b++) h[b] = Math.min(g[Math.max(0, b - 1)], g[b], g[Math.min(n - 1, b + 1)]);
  for (let b = n - 2; b >= 0; b--) h[b] = Math.min(h[b], h[b + 1] + 0.25); for (let b = 1; b < n; b++) h[b] = Math.min(h[b], h[b - 1] + 0.02); h[n] = h[n - 1];
  for (let i = 0; i < x.length; i++) { const b = i / B, f = Math.floor(b), u = b - f; x[i] = Math.max(-top, Math.min(top, x[i] * (h[f] * (1 - u) + h[Math.min(n, f + 1)] * u))); } return x;
}
export function toLoudness(x, rate, target) { for (let k = 0; k < 3; k++) { const l = lufs(x, rate); if (!Number.isFinite(l) || l < -60) return x; const d = target - l; if (Math.abs(d) < 0.3) break; const g = Math.pow(10, Math.min(30, d) / 20); for (let i = 0; i < x.length; i++) x[i] *= g; limit(x, rate); } return x; }
