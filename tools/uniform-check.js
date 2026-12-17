// Static check: every uniform declared in each GLSL program must be set from JS (or be a known per-pass sampler).
const fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(require('path').join(__dirname, 'inline.js'), 'utf8');
const sandbox = { document: { getElementById: () => ({ getContext: () => null, classList: { add() {}, toggle() {}, remove() {} }, addEventListener() {}, style: {} }), querySelectorAll: () => [], addEventListener() {}, documentElement: { classList: { add() {}, toggle() {}, remove() {} } }, createElement: () => ({ style: {}, classList: { add() {}, toggle() {} }, appendChild() {}, addEventListener() {} }) }, window: {}, navigator: {}, localStorage: {}, performance: { now: () => 0 }, requestAnimationFrame() {}, setTimeout() {}, console };
// pull only the shader strings out of the source: they are plain template literals
const names = ['GLSL_HEAD', 'GLSL_FIELD', 'GLSL_MC', 'VS_FULL', 'FS_UPDATE', 'VS_PARTICLE', 'FS_PARTICLE', 'FS_MATERIAL', 'FS_TRAIL', 'FS_BLUR', 'FS_FINAL'];
const start = src.indexOf('/* ---- Shaders'), end = src.indexOf('/* ---- GL renderer');
vm.createContext(sandbox); vm.runInContext(src.slice(start, end).replace(/\bconst (\w+) =/g, 'var $1 ='), sandbox);
const progs = { update: ['VS_FULL', 'FS_UPDATE'], particle: ['VS_PARTICLE', 'FS_PARTICLE'], material: ['VS_FULL', 'FS_MATERIAL'], trail: ['VS_FULL', 'FS_TRAIL'], blur: ['VS_FULL', 'FS_BLUR'], final: ['VS_FULL', 'FS_FINAL'], overlay: ['VS_FULL', 'FS_OVERLAY'], mdens: ['VS_MDENS', 'FS_MDENS'], mpool: ['VS_FULL', 'FS_MPOOL'], resolve: ['VS_FULL', 'FS_RESOLVE'] };
const decl = (t) => { const out = new Set(); for (const m of t.matchAll(/uniform\s+[\w\s]*?\s(\w+(?:\s*,\s*\w+)*(?:\[\d+\])?(?:\s*,\s*\w+(?:\[\d+\])?)*)\s*;/g)) m[1].split(',').forEach(x => out.add(x.trim().replace(/\[.*\]/, ''))); return out; };
// JS side: which u_ names does each pass set? (setField/setMatcap/setPal are shared helpers)
const js = src.slice(src.indexOf('/* Uniforms every plate-aware'));
const fnBody = (name) => { const i = js.indexOf('function ' + name); return js.slice(i, js.indexOf('\n}\n', i)); };
const shared = { field: new Set([...fnBody('setField').matchAll(/u\.(u_\w+)/g)].map(m => m[1])), mc: new Set([...fnBody('setMatcap').matchAll(/u\.(u_\w+)/g)].map(m => m[1])), pal: new Set(['u_pal']) };
const rf = js.slice(js.indexOf('function drawScene'));          // drawScene + renderSceneSS + renderFrame: every pass that sets uniforms
const block = (tag) => { const i = rf.indexOf("use('" + tag + "')"); const j = rf.indexOf('\n  }', i); return rf.slice(i, j); };
let bad = 0;
for (const [p, [vs, fs_]] of Object.entries(progs)) {
  const text = sandbox[vs] + sandbox[fs_]; const d = decl(text);
  const b = block(p); const set = new Set([...b.matchAll(/\b[uq]\.(u_\w+)/g)].map(m => m[1]));
  if (/setField\([uq]/.test(b)) shared.field.forEach(x => set.add(x));
  if (/setMatcap\([uq]/.test(b)) shared.mc.forEach(x => set.add(x));
  if (/setPal\([uq]/.test(b)) set.add('u_pal');
  const missing = [...d].filter(x => !set.has(x));
  console.log(p.padEnd(9), 'declared', String(d.size).padStart(2), '| unset in JS:', missing.length ? missing.join(', ') : 'none'); bad += missing.length;
}
process.exit(bad ? 1 : 0);
