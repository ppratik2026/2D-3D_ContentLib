// Character designer preview (v1.24): draws a 2D (Flat) character live in a canvas, and small thumbnails for the lists.
import * as THREE from 'three';
import { createFlatActor, poseFlat } from '../../remotion/engine/flat.js';

const views = new Map(); // canvas → { renderer, scene, cam, actor, key }
function viewOf(canvas) { let v = views.get(canvas); if (v) return v;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(canvas.width, canvas.height, false); renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene(); const asp = canvas.width / canvas.height, hh = 1.05; const cam = new THREE.OrthographicCamera(-hh * asp, hh * asp, hh, -hh, 0.1, 100); cam.position.set(0, 0.92, 20);
  v = { renderer, scene, cam, actor: null, key: '' }; views.set(canvas, v); return v; }
function draw(v, ch, o = {}) { const key = JSON.stringify(ch); if (key !== v.key || !v.actor) { if (v.actor) v.scene.remove(v.actor.o); v.actor = createFlatActor(v.scene, { id: ch.id || ch.name || 'designer', ...ch }); v.key = key; }
  const yaw = o.view === 'side' ? 1.05 : o.view === 'side_l' ? -1.05 : 0; poseFlat(v.actor, o.t || 0, { visible: true, pos: new THREE.Vector3(0, 0, 0), yaw, back: o.view === 'back', emotion: o.emotion || 'happy', mouth: o.talk ? Math.abs(Math.sin((o.t || 0) * 9)) * 0.6 : 0, talk: o.talk ? 0.5 : 0, gesture: o.wave ? { name: 'wave', k: 1, ph: ((o.t || 0) * 0.5) % 1 } : null });
  v.renderer.render(v.scene, v.cam); }
let thumbCanvas = null;
window.AVDesigner = {
  render(canvas, ch, o) { try { draw(viewOf(canvas), ch, o); return true; } catch (e) { console.warn('designer', e); return false; } },
  thumb(ch) { try { thumbCanvas ||= Object.assign(document.createElement('canvas'), { width: 150, height: 190 }); draw(viewOf(thumbCanvas), ch, { emotion: 'happy' }); return thumbCanvas.toDataURL('image/png'); } catch { return ''; } },
};
