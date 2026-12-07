const { JSDOM } = require('jsdom');
const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'send-return.html'), 'utf8');
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/', 
  beforeParse(w) { w.matchMedia = () => ({ matches: false }); w.innerWidth = 1440; w.innerHeight = 900;
    w.HTMLCanvasElement.prototype.getContext = (t) => t === '2d' ? new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) : null; } });
const w = dom.window, SR = w.SR, d = w.document; const out = []; const ok = (c, m) => out.push((c ? 'PASS ' : 'FAIL ') + m);
// 1. frame geometry for each ratio
const cv = d.getElementById('gl');
[[0,16/9],[1,9/16],[2,1],[3,4/5]].forEach(([i, r]) => {
  d.querySelectorAll('#frame-ui .chip')[i].click();
  const cw = parseInt(cv.style.width), ch = parseInt(cv.style.height), l = parseInt(cv.style.left), t = parseInt(cv.style.top);
  ok(Math.abs(cw / ch - r) < 0.02 && cw <= 1440 - 48 && ch <= 900 - 110 && l >= 0 && t >= 56, SR.RATIOS[i].n + ' frame ' + cw + '×' + ch + ' @' + l + ',' + t);
});
// 2. export pixel sizes (short side)
const exp = [];
SR.RATIOS.forEach((r, i) => exp.push(r.n + ' ' + ['1080', '2160'].map(s => { const o = w.pxFor(i, +s); return o.w + '×' + o.h; }).join(' / ')));
ok(w.pxFor(0, 1080).w === 1920 && w.pxFor(1, 1080).h === 1920 && w.pxFor(2, 2160).w === 2160 && w.pxFor(3, 1080).h === 1350 && w.pxFor(0, 2160).w === 3840, 'export sizes: ' + exp.join(' | '));
// 3. palette kinds: every kind valid, many distinct
const hexRe = /^#[0-9a-f]{6}$/; let bad = 0; const seen = new Set();
SR.KINDS.forEach((k, i) => { for (let n = 0; n < 200; n++) { const g = SR.genPalette(i + 1); if (g.cols.length !== 5 || !g.cols.every(c => hexRe.test(c))) bad++; seen.add(g.cols.join()); } });
ok(bad === 0 && seen.size > 3000, SR.KINDS.length + ' colourway kinds, ' + seen.size + ' distinct palettes from 3400 draws, ' + bad + ' invalid');
// 4. generated palettes are usable: bg dark, colours bright enough, highlight light
const lum = (h) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; };
let dark = 0, tot = 0, hiOk = 0, lowc = 0; SR.KINDS.forEach((k, i) => { for (let n = 0; n < 100; n++) { const c = SR.genPalette(i + 1).cols; tot++; if (lum(c[0]) < 0.12) dark++; if (lum(c[4]) > 0.7) hiOk++; if ([1,2,3].some(j => lum(c[j]) < 0.18)) lowc++; } });
ok(dark === tot && hiOk / tot > 0.97, 'backgrounds all dark (' + dark + '/' + tot + '), highlights light (' + hiOk + '/' + tot + '); colours below 0.18 luma in ' + lowc + ' palettes');
// 5. whole-look generator: 500 runs keep state valid
let issues = [];
for (let n = 0; n < 500; n++) {
  SR.generateLook();
  for (const k in SR.P) { const pr = SR.PARAMS[k]; if (!(SR.P[k] >= pr.min && SR.P[k] <= pr.max) || !isFinite(SR.P[k])) issues.push('P.' + k + '=' + SR.P[k]); }
  if (!(SR.S.mat >= 0 && SR.S.mat < 8) || !(SR.S.shape >= 0 && SR.S.shape < 3) || !(SR.S.colMode >= 0 && SR.S.colMode < 4)) issues.push('S out of range');
  if (!SR.S.palette.every(c => hexRe.test(c))) issues.push('palette');
  if (!SR.MODS.every(m => SR.PARAMS[m.dst] && SR.PARAMS[m.dst].mod && SR.SOURCES.some(s => s[0] === m.src) && isFinite(m.amt))) issues.push('route');
  if (SR.MODS.length < 5 || SR.MODS.length > 8) issues.push('route count ' + SR.MODS.length);
}
ok(issues.length === 0, '500 generated looks all valid' + (issues.length ? ': ' + [...new Set(issues)].slice(0, 6).join(', ') : ''));
// 6. variety across looks + locks respected
const mats = new Set(), shapes = new Set(), cms = new Set(); for (let n = 0; n < 200; n++) { SR.generateLook(); mats.add(SR.S.mat); shapes.add(SR.S.shape); cms.add(SR.S.colMode); }
ok(mats.size === 8 && shapes.size === 3 && cms.size >= 3, 'variety: ' + mats.size + ' materials, ' + shapes.size + ' plate types, ' + cms.size + ' colour mappings');
SR.S.lockMat = true; SR.S.lockPal = true; const m0 = SR.S.mat, p0 = SR.S.palette.join(); for (let n = 0; n < 30; n++) SR.generateLook();
ok(SR.S.mat === m0 && SR.S.palette.join() === p0, 'locks hold material + colour across 30 generations'); SR.S.lockMat = false; SR.S.lockPal = false;
SR.S.locks[1] = true; const c1 = SR.S.palette[1]; for (let n = 0; n < 20; n++) SR.newColourway(); ok(SR.S.palette[1] === c1, 'swatch lock keeps colour 1 through 20 new colourways'); SR.S.locks[1] = false;
// 7. look file round trip
SR.generateLook(); const L = JSON.parse(JSON.stringify(SR.lookObject())); SR.generateLook(); SR.applyState(L); 
ok(JSON.stringify(SR.P) === JSON.stringify(L.P) && SR.S.mat === L.S.mat && SR.S.palette.join() === L.S.palette.join() && SR.MODS.length === L.MODS.length, 'look save → load restores params, material, palette, routes');
// 8. evolve ticks
SR.S.evolve = 8; SR.S.evolveScope = 0; const before = SR.S.palette.join(); for (let i = 0; i < 20; i++) w.tickEvolve(0.5); ok(SR.S.palette.join() !== before, 'auto-evolve changed the colourway after 8 s of ticks'); 
// 9. fill mode: plate rectangle (A,1) maps exactly onto the frame at zoom 1; fit mode leaves margin
const mul = (m, v) => [m[0]*v[0]+m[3]*v[1]+m[6]*v[2], m[1]*v[0]+m[4]*v[1]+m[7]*v[2], m[2]*v[0]+m[5]*v[1]+m[8]*v[2]];
[16/9, 9/16, 1, 4/5].forEach(A => { const M = w.plateMatrix(0, 0, 1, A, 1), c = mul(M, [A, 1, 1]), fit = w.plateMatrix(0, 0, 1, A, 0), f2 = mul(fit, [1, 1, 1]);
  ok(Math.abs(c[0]/c[2] - 1) < 1e-6 && Math.abs(c[1]/c[2] - 1) < 1e-6 && Math.max(Math.abs(f2[0]/f2[2]), Math.abs(f2[1]/f2[2])) < 0.85, 'aspect ' + A.toFixed(2) + ': fill corner → (' + (c[0]/c[2]).toFixed(3) + ',' + (c[1]/c[2]).toFixed(3) + '), fit extent ' + Math.max(Math.abs(f2[0]/f2[2]), Math.abs(f2[1]/f2[2])).toFixed(2)); });
// 10. pattern families: UI follows the plate shape, generator keeps fam/PAT valid, look file carries the seed
SR.S.lockMat = SR.S.lockPal = false; let pbad = [];
for (let n = 0; n < 400; n++) { SR.generateLook(); const nf = SR.FAMS[SR.S.shape].length;
  if (!(SR.S.fam >= 0 && SR.S.fam < nf)) pbad.push('fam ' + SR.S.fam + '/' + nf);
  if (SR.PAT.mix.length !== 6 || !SR.PAT.mix.every(t => [t.dn, t.dm, t.amp, t.ph].every(Number.isFinite))) pbad.push('mix');
  if (SR.S.shape === 1 && !Number.isInteger(SR.P.modeN)) pbad.push('circle n not whole ' + SR.P.modeN); }
ok(pbad.length === 0, '400 generated looks keep family + pattern seed valid' + (pbad.length ? ': ' + [...new Set(pbad)].slice(0, 4) : ''));
const fams = new Set(); const shapeCount = [0, 0, 0]; for (let n = 0; n < 600; n++) { SR.generateLook(); fams.add(SR.S.shape + ':' + SR.S.fam); shapeCount[SR.S.shape]++; }
ok(fams.size === 9, 'all 9 shape × family combinations are reachable (' + fams.size + '/9); shape mix sq/circle/n-fold = ' + shapeCount.join('/'));
d.querySelectorAll('#plate-ctls .chips')[0].children[1].click();           // circle
const famNames = [...d.querySelectorAll('#plate-ctls .chips')[2].children].map(b => b.textContent).join(',');
ok(famNames === 'bessel,wobble,organic', 'circle shows its own families: ' + famNames);
d.querySelectorAll('#plate-ctls .chips')[0].children[0].click();           // square
ok([...d.querySelectorAll('#plate-ctls .chips')[2].children].map(b => b.textContent).join(',') === 'classic,wavy,grid,organic', 'square shows classic,wavy,grid,organic');
d.querySelectorAll('#plate-ctls .chips')[1].children[0].click();           // fit
ok(SR.S.fill === 0 && SR.SL_aspect_visible !== false, 'fit mode selected');
const patBefore = JSON.stringify(SR.PAT); d.getElementById('btn-reseed').click(); ok(JSON.stringify(SR.PAT) !== patBefore, 'reseed changes the pattern seed');
const L2 = JSON.parse(JSON.stringify(SR.lookObject())); SR.reseedPattern(); SR.applyState(L2); ok(JSON.stringify(SR.PAT.mix) === JSON.stringify(L2.PAT.mix) && SR.S.fill === L2.S.fill, 'look file restores the pattern seed and fill/fit');
console.log(out.join('\n'));
process.exit(0);
