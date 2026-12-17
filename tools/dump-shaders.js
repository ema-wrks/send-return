// Dump every GLSL program (vertex + fragment source) from the built page, for real-compiler validation.
const fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(require('path').join(__dirname, 'inline.js'), 'utf8');
const sandbox = {}; vm.createContext(sandbox);
const start = src.indexOf('/* ---- Shaders'), end = src.indexOf('/* ---- GL renderer');
vm.runInContext(src.slice(start, end).replace(/\bconst (\w+) =/g, 'var $1 ='), sandbox);
const progs = { update: ['VS_FULL', 'FS_UPDATE'], particle: ['VS_PARTICLE', 'FS_PARTICLE'], material: ['VS_FULL', 'FS_MATERIAL'], trail: ['VS_FULL', 'FS_TRAIL'], blur: ['VS_FULL', 'FS_BLUR'], final: ['VS_FULL', 'FS_FINAL'], overlay: ['VS_FULL', 'FS_OVERLAY'], mdens: ['VS_MDENS', 'FS_MDENS'], mpool: ['VS_FULL', 'FS_MPOOL'], resolve: ['VS_FULL', 'FS_RESOLVE'] };
const out = {}; for (const [p, [v, f]] of Object.entries(progs)) out[p] = { vs: sandbox[v], fs: sandbox[f] };
fs.writeFileSync('/tmp/sr-shaders.json', JSON.stringify(out)); console.log('dumped', Object.keys(out).join(', '));
