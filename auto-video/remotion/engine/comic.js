// v1.54.17 comic effects for the 2D stage: hit bursts with a word ("DHISHOOM!"), steam from an angry head,
// speed streaks behind runners and dizzy stars. Drawn on canvases, shown on flat planes in front of the stage.
import * as THREE from 'three';

const FONT = '"AVKalam", "Kalam", "Comic Sans MS", cursive';
const noOut = (m) => { m.userData.outlineParameters = { visible: false }; return m; };
function plane(cv) { const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), noOut(new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })));
  m.renderOrder = 55; m.userData.aspect = cv.width / cv.height; m.visible = false; return m; }
const star = (x, cx, cy, n, r0, r1, rot = 0) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? r0 : r1 * (0.82 + 0.18 * Math.sin(i * 2.3)); const a = rot + (i / (n * 2)) * Math.PI * 2; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); };

export const HIT_WORDS = { slap: ['THAPP!', 'CHATAAK!'], punch: ['DHISHOOM!', 'POW!'], kick: ['DHAD!', 'BAM!'], push: ['DHAKKA!', 'WHAM!'], fight: ['DHISHOOM!', 'DHISHKYAON!', 'POW!'], fall: ['DHAPP!', 'BOINK!'], high_five: ['TAALI!', 'SMACK!'] };
// a jagged burst with a word on it (yellow / red, thick black edge)
export function makeImpact(word, seed = 0) { const cv = document.createElement('canvas'); cv.width = 560; cv.height = 400; const x = cv.getContext('2d');
  x.lineJoin = 'round'; star(x, 280, 200, 13, 105, 190, seed); x.fillStyle = '#ffde21'; x.fill(); x.lineWidth = 12; x.strokeStyle = '#111'; x.stroke();
  star(x, 280, 200, 11, 75, 135, seed + 0.4); x.fillStyle = '#ff4b2b'; x.fill();
  const fs = word.length > 8 ? 74 : 96; x.font = `700 ${fs}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.save(); x.translate(280, 205); x.rotate(-0.12);
  x.lineWidth = 16; x.strokeStyle = '#111'; x.strokeText(word, 0, 0); x.fillStyle = '#fff'; x.fillText(word, 0, 0); x.restore(); return plane(cv); }
// a soft white-grey puff (steam / dust)
export function makeDust() { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'); /* v1.54.53 dust puff at the feet (run start, skid stop) */
  const C = [[64, 76, 34], [36, 86, 24], [92, 86, 26], [62, 54, 24]]; for (const [a, b, r] of C) { x.beginPath(); x.arc(a, b, r, 0, Math.PI * 2); x.fillStyle = 'rgba(214,196,164,0.95)'; x.fill(); }
  x.globalCompositeOperation = 'destination-over'; x.lineWidth = 7; x.strokeStyle = 'rgba(70,58,40,0.85)'; for (const [a, b, r] of C) { x.beginPath(); x.arc(a, b, r, 0, Math.PI * 2); x.stroke(); } return plane(cv); }
export function makePuff() { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
  for (const [a, b, r] of [[64, 70, 40], [40, 78, 26], [88, 78, 28], [62, 48, 28]]) { x.beginPath(); x.arc(a, b, r, 0, Math.PI * 2); x.fillStyle = 'rgba(245,245,245,0.95)'; x.fill(); }
  x.globalCompositeOperation = 'destination-over'; x.lineWidth = 8; x.strokeStyle = 'rgba(40,40,40,0.9)'; for (const [a, b, r] of [[64, 70, 40], [40, 78, 26], [88, 78, 28], [62, 48, 28]]) { x.beginPath(); x.arc(a, b, r, 0, Math.PI * 2); x.stroke(); } return plane(cv); }
// one speed streak (fades to the tail)
export function makeStreak() { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 16; const x = cv.getContext('2d'); const g = x.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, 'rgba(30,30,30,0)'); g.addColorStop(1, 'rgba(30,30,30,0.85)');
  x.fillStyle = g; x.beginPath(); x.moveTo(0, 8); x.lineTo(240, 3); x.quadraticCurveTo(256, 8, 240, 13); x.closePath(); x.fill(); return plane(cv); }
// a small yellow star (dizzy)
export function makeStar() { const cv = document.createElement('canvas'); cv.width = cv.height = 96; const x = cv.getContext('2d'); x.lineJoin = 'round'; star(x, 48, 48, 5, 18, 42, -Math.PI / 2); x.fillStyle = '#ffd21f'; x.fill(); x.lineWidth = 6; x.strokeStyle = '#111'; x.stroke(); return plane(cv); }

// moments when someone gets hit in a scene: [{ t (impact time), who (the one hit, or null), by, kind }]
export function hitMoments(ev) { const out = []; const nm = (e) => (e.kind === 'gesture' ? e.name : e.kind);
  for (const e of ev) { const k = nm(e); const d = Math.max(0.3, (e.t1 ?? e.t0 + 1) - e.t0);
    if (k === 'slap') out.push({ t: e.t0 + d * 0.62, who: e.target || null, by: e.char, kind: 'slap' });
    else if (k === 'push') out.push({ t: e.t0 + d * 0.5, who: e.target || null, by: e.char, kind: 'push' });
    else if (k === 'fight' || k === 'beat') for (let x = e.t0 + d * 0.4, i = 0; x < e.t1 - 0.3; x += 0.68, i++) out.push({ t: x, who: i % 2 ? e.char : e.target || null, by: i % 2 ? e.target : e.char, kind: 'fight' });
    else if (k === 'knockback') { out.push({ t: e.t0 + 0.05, who: e.char, by: e.target || null, kind: 'punch' }); out.push({ t: e.t0 + d * 0.22, who: e.char, by: null, kind: 'fall', fall: true }); }
    else if (k === 'faint' || k === 'slip') out.push(/* v1.78 fainting is no joke: no comic word */ k === 'faint' ? { t: e.t0 + 0.6, who: e.char, by: null, kind: 'fall', fall: true, quiet: true } : { t: e.t0 + 0.6, who: e.char, by: null, kind: 'fall', fall: true });
    else if (k === 'high_five') out.push({ t: e.t0 + d * 0.55, who: e.target || null, by: e.char, kind: 'high_five' });
    else if (k === 'punch' || k === 'kick') for (let x = e.t0 + 0.35; x < e.t1 - 0.1; x += 0.7) out.push({ t: x, who: e.target || null, by: e.char, kind: k }); }
  return out.sort((a, b) => a.t - b.t); }
