// Bundles the browser-side code (3D engine + Chrome renderer + character preview) with esbuild.
import { build } from 'esbuild';
import fs from 'fs';
const entries = { 'app/build/render.js': 'app/render/entry.js' };
if (fs.existsSync('app/ui/preview-entry.js')) entries['app/build/preview.js'] = 'app/ui/preview-entry.js';
if (fs.existsSync('app/ui/editor-entry.js')) entries['app/build/editor.js'] = 'app/ui/editor-entry.js';
if (fs.existsSync('app/ui/designer-entry.js')) entries['app/build/designer.js'] = 'app/ui/designer-entry.js';
for (const [out, inp] of Object.entries(entries)) {
  await build({ entryPoints: [inp], outfile: out, bundle: true, format: 'iife', platform: 'browser', target: 'chrome120', minify: true, sourcemap: false, logLevel: 'warning', loader: { '.js': 'jsx' } });
  console.log('built', out, (fs.statSync(out).size / 1e6).toFixed(2) + ' MB');
}
// every api.call('x:y') the UI makes must be allowed in preload.cjs, or the app shows "blocked: x:y"
{ const pre = fs.readFileSync('app/ui/preload.cjs', 'utf8'); const used = new Set();
  for (const f of fs.readdirSync('app/ui').filter((f) => f.endsWith('.js'))) for (const m of fs.readFileSync('app/ui/' + f, 'utf8').matchAll(/api\.call\(\s*'([a-z0-9]+:[a-zA-Z0-9]+)'/g)) used.add(m[1]);
  const miss = [...used].filter((c) => !pre.includes(`'${c}'`)); if (miss.length) { console.error('preload.cjs is missing channels:', miss.join(', ')); process.exit(1); } }
