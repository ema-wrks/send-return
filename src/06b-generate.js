/* ---- Generators: colourways, whole looks, auto-evolve ------- */
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const hexOf = (h, s, v) => rgbToHex(...hsvToRgb(((h % 360) + 360) % 360, clamp(s, 0, 1), clamp(v, 0, 1)));
// grounds: a third stay dark; the rest are deep colour, pale paper / light, or a bold saturated ground
const bgFor = (h) => {
  const r = Math.random();
  if (r < 0.34) return hexOf(h + rnd(-20, 20), rnd(0.25, 0.7), rnd(0.035, 0.085));          // dark
  if (r < 0.58) return hexOf(h + rnd(-30, 30), rnd(0.55, 0.9), rnd(0.16, 0.32));            // deep colour
  if (r < 0.82) return hexOf(h + rnd(-40, 40), rnd(0.04, 0.16), rnd(0.88, 0.97));           // paper / light
  return hexOf(h + rnd(120, 240), rnd(0.6, 0.9), rnd(0.55, 0.8));                            // bold ground
};
const hiFor = (h) => hexOf(h + rnd(0, 40), rnd(0.03, 0.16), 1);

// every kind returns [background, colour 1, colour 2, colour 3, highlight]
const KINDS = [
  ['analogous',    () => { const h = rnd(0, 360), d = rnd(20, 36); return [bgFor(h), hexOf(h, rnd(.6, .9), rnd(.88, 1)), hexOf(h + d, rnd(.6, .9), rnd(.88, 1)), hexOf(h + 2 * d, rnd(.55, .9), rnd(.85, 1)), hiFor(h)]; }],
  ['complementary',() => { const h = rnd(0, 360); return [bgFor(h + 180), hexOf(h, rnd(.65, .95), rnd(.9, 1)), hexOf(h + 180, rnd(.6, .95), rnd(.9, 1)), hexOf(h + rnd(10, 30), rnd(.3, .5), 1), hiFor(h)]; }],
  ['split',        () => { const h = rnd(0, 360); return [bgFor(h), hexOf(h, rnd(.7, .95), 1), hexOf(h + 150, rnd(.65, .95), rnd(.9, 1)), hexOf(h + 210, rnd(.65, .95), rnd(.9, 1)), hiFor(h)]; }],
  ['triadic',      () => { const h = rnd(0, 360); return [bgFor(h + 60), hexOf(h, rnd(.7, .95), 1), hexOf(h + 120, rnd(.7, .95), rnd(.9, 1)), hexOf(h + 240, rnd(.7, .95), 1), hiFor(h)]; }],
  ['tetradic',     () => { const h = rnd(0, 360); return [bgFor(h), hexOf(h, .8, 1), hexOf(h + 90, .75, 1), hexOf(h + 180, .8, 1), hexOf(h + 270, .25, 1)]; }],
  ['monochrome',   () => { const h = rnd(0, 360); return [bgFor(h), hexOf(h, rnd(.8, 1), 1), hexOf(h, rnd(.5, .7), rnd(.7, .9)), hexOf(h + rnd(-8, 8), rnd(.2, .35), 1), hexOf(h, .06, 1)]; }],
  ['duotone',      () => { const h1 = rnd(0, 360), h2 = h1 + rnd(90, 180); return [bgFor(h1), hexOf(h1, rnd(.75, 1), 1), hexOf(h2, rnd(.75, 1), 1), hexOf((h1 + h2) / 2 + 20, rnd(.3, .6), 1), hiFor(h2)]; }],
  ['pastel',       () => { const h = rnd(0, 360); return [bgFor(h), hexOf(h, rnd(.22, .4), 1), hexOf(h + rnd(40, 120), rnd(.22, .4), 1), hexOf(h + rnd(150, 260), rnd(.22, .4), 1), hexOf(h, .05, 1)]; }],
  ['jewel',        () => { const h = rnd(0, 360); return [bgFor(h), hexOf(h, rnd(.8, .95), rnd(.62, .85)), hexOf(h + rnd(70, 140), rnd(.8, .95), rnd(.6, .85)), hexOf(h + rnd(190, 260), rnd(.75, .95), rnd(.62, .88)), hexOf(h + 30, .2, 1)]; }],
  ['earth',        () => { const h = rnd(10, 45); return [hexOf(h, .5, .06), hexOf(h + rnd(-5, 10), rnd(.4, .6), rnd(.7, .92)), hexOf(h + rnd(15, 35), rnd(.35, .6), rnd(.75, .95)), hexOf(h - rnd(5, 20), rnd(.3, .55), rnd(.55, .8)), hexOf(h + 10, .12, 1)]; }],
  ['metallic',     () => { const h = rnd(0, 360), a = rnd(0, 360); return [bgFor(h), hexOf(h, rnd(.05, .14), rnd(.72, .86)), hexOf(h + 30, rnd(.12, .22), 1), hexOf(h + 200, rnd(.1, .2), rnd(.55, .7)), hexOf(a, rnd(.2, .34), 1)]; }],
  ['sunset',       () => { const o = rnd(-14, 14); return [hexOf(280 + o, .65, .06), hexOf(350 + o, rnd(.7, .9), 1), hexOf(18 + o, rnd(.8, .95), 1), hexOf(46 + o, rnd(.6, .8), 1), hexOf(40 + o, .14, 1)]; }],
  ['ocean',        () => { const o = rnd(-14, 14); return [hexOf(222 + o, .85, .05), hexOf(195 + o, rnd(.65, .9), 1), hexOf(218 + o, rnd(.65, .9), 1), hexOf(168 + o, rnd(.4, .6), 1), hexOf(190 + o, .1, 1)]; }],
  ['candy',        () => { const o = rnd(0, 360); return [bgFor(o + 300), hexOf(330 + o, rnd(.35, .5), 1), hexOf(160 + o, rnd(.3, .45), 1), hexOf(50 + o, rnd(.35, .5), 1), hexOf(o, .05, 1)]; }],
  ['ink + accent', () => { const h = rnd(0, 360), a = rnd(0, 360); return [bgFor(h), hexOf(h, .05, .55), hexOf(h, .05, .92), hexOf(a, rnd(.85, 1), 1), hexOf(a, .12, 1)]; }],
  // material-like colourways: already muted, so they skip the saturation calming below
  ['copper + verdigris', () => { const h = rnd(14, 26); return [hexOf(rnd(170, 195), .4, .05), hexOf(h, rnd(.5, .65), rnd(.72, .88)), hexOf(rnd(158, 172), rnd(.3, .45), rnd(.6, .78)), hexOf(40, rnd(.12, .25), .93), hexOf(35, .1, 1)]; }, true],
  ['gold + ink',        () => [hexOf(rnd(220, 240), .5, .045), hexOf(rnd(38, 46), rnd(.55, .7), rnd(.84, .95)), hexOf(rnd(215, 235), rnd(.45, .6), rnd(.45, .6)), hexOf(48, rnd(.15, .3), .96), hexOf(45, .08, 1)], true],
  ['steel + ice',       () => [hexOf(215, .4, .05), hexOf(rnd(205, 220), .12, .7), hexOf(rnd(195, 210), rnd(.2, .3), .9), hexOf(rnd(210, 225), rnd(.3, .4), .62), hexOf(205, .05, 1)], true],
  ['terracotta + sage', () => [hexOf(rnd(15, 30), .4, .05), hexOf(rnd(10, 18), rnd(.5, .6), rnd(.72, .85)), hexOf(rnd(95, 110), rnd(.2, .3), rnd(.62, .75)), hexOf(rnd(35, 45), rnd(.25, .35), .92), hexOf(40, .08, 1)], true],
  ['moss + bone',       () => [hexOf(rnd(90, 120), .45, .045), hexOf(rnd(78, 95), rnd(.35, .45), rnd(.5, .6)), hexOf(rnd(42, 52), rnd(.12, .2), .9), hexOf(rnd(60, 75), rnd(.25, .35), rnd(.68, .78)), hexOf(50, .06, 1)], true],
  // vivid kinds with their own grounds
  ['neon',          () => { const h = rnd(0, 360); return [hexOf(h + 200, .7, .05), hexOf(h, 1, 1), hexOf(h + 120, 1, 1), hexOf(h + 250, .9, 1), hexOf(h + 60, .25, 1)]; }, true],
  ['acid',          () => { const o = rnd(-15, 15); return [hexOf(rnd(260, 300), .85, rnd(.12, .25)), hexOf(78 + o, 1, 1), hexOf(320 + o, .95, 1), hexOf(185 + o, .9, 1), hexOf(70, .3, 1)]; }, true],
  ['risograph',     () => { const p = pick([[330, 205], [350, 160], [20, 230], [300, 55]]); return [hexOf(rnd(35, 50), rnd(.06, .14), rnd(.92, .97)), hexOf(p[0], .85, .95), hexOf(p[1], .85, .7), hexOf((p[0] + p[1]) / 2, .6, .55), hexOf(p[0], .9, .45)]; }, true],
  ['y2k chrome',    () => { const h = rnd(180, 290); return [hexOf(h, rnd(.12, .25), rnd(.78, .9)), hexOf(h + 20, .15, .97), hexOf(h - 40, .55, .95), hexOf(h + 80, .45, .9), hexOf(0, 0, 1)]; }, true],
  ['peach blush',   () => [hexOf(rnd(15, 28), rnd(.18, .3), rnd(.92, .98)), hexOf(rnd(345, 360), rnd(.45, .6), .92), hexOf(rnd(20, 32), rnd(.55, .7), .98), hexOf(rnd(265, 285), rnd(.3, .45), .82), hexOf(10, .5, .55)], true],
  ['electric pop',  () => { const h = rnd(0, 360); return [hexOf(h, rnd(.75, .95), rnd(.6, .85)), hexOf(h + 180, .9, 1), hexOf(h + 60, .2, 1), hexOf(h + 140, .85, .35), hexOf(0, 0, 1)]; }, true],
  ['noir + one',    () => { const a = rnd(0, 360); return [hexOf(a, .1, .03), hexOf(0, 0, .85), hexOf(a, .95, 1), hexOf(0, 0, .5), hexOf(a, .25, 1)]; }, true],
  ['slate + rose',      () => [hexOf(rnd(220, 235), .4, .05), hexOf(rnd(215, 230), rnd(.15, .25), rnd(.5, .6)), hexOf(rnd(345, 358), rnd(.25, .35), rnd(.8, .9)), hexOf(rnd(20, 30), rnd(.14, .22), .93), hexOf(25, .06, 1)], true],
];
S.genKind = 0;     // 0 = any
// pure blues/violets are very dark in luma; lift the three main colours so they never sink into the background
function liftLuma(hex, floor) {
  const [r, g, b] = hexToRgb(hex), l = .299 * r + .587 * g + .114 * b;
  if (l >= floor) return hex;
  const t = (floor - l) / (1 - l);
  return rgbToHex(r + (1 - r) * t, g + (1 - g) * t, b + (1 - b) * t);
}
// real materials are rarely fully saturated: pull the vivid harmony kinds toward how pigment and metal actually read
function tame(hex) {                                   // a light touch now: colour should carry
  const [r, g, b] = hexToRgb(hex); let [h, sa, v] = rgbToHsv(r, g, b);
  sa = clamp(Math.pow(sa, 1.08) * 0.93, 0, 0.95); v = Math.min(v, 0.97);
  return rgbToHex(...hsvToRgb(h, sa, v));
}
const lumOf = (hex) => { const [r, g, b] = hexToRgb(hex); return .299 * r + .587 * g + .114 * b; };
// keep every colour readable against its ground: on a light ground darken and deepen it; on a dark one lift it
function contrastTo(hex, bgL) {
  const [r, g, b] = hexToRgb(hex); let [h, sa, v] = rgbToHsv(r, g, b);
  const L = lumOf(hex);
  if (bgL > 0.6 && L > bgL - 0.3) { v = Math.max(0.2, v * (bgL - 0.32) / Math.max(L, 0.05)); sa = Math.min(1, sa * 1.15 + 0.1); }
  else if (bgL < 0.35 && L < bgL + 0.25) return liftLuma(hex, bgL + 0.25);
  else if (bgL >= 0.35 && bgL <= 0.6 && Math.abs(L - bgL) < 0.22) v = L > bgL ? Math.min(1, v * 1.3) : v * 0.55;
  return rgbToHex(...hsvToRgb(h, clamp(sa, 0, 1), clamp(v, 0, 1)));
}
function genPalette(kindIdx) {
  const k = kindIdx > 0 ? KINDS[kindIdx - 1] : pick(KINDS);
  const raw = k[1](), bgL = lumOf(raw[0]);
  return { name: k[0], cols: raw.map((c, i) => i === 0 ? c : contrastTo(i <= 3 ? (k[2] ? c : tame(c)) : c, bgL)) };
}

/* ---- palette plumbing ---- */
const palHist = [];
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200); }
function applyPalette(cols, remember) {
  cols.forEach((c, i) => { if (!S.locks[i]) S.palette[i] = c; });
  if (remember !== false) { palHist.unshift(S.palette.slice()); if (palHist.length > 14) palHist.pop(); renderHist(); }
  swatchSync(); saveSoon();
}
function palBar(cols, onClick) {
  const b = document.createElement('div'); b.className = 'pal-bar';
  cols.forEach(c => { const i = document.createElement('i'); i.style.background = c; b.appendChild(i); });
  b.addEventListener('click', onClick);
  b.addEventListener('mouseenter', () => cursor.classList.add('hover')); b.addEventListener('mouseleave', () => cursor.classList.remove('hover'));
  return b;
}
let candidates = [];
function renderCandidates() {
  const g = $('cand-grid'); if (!g) return; g.innerHTML = '';
  candidates.forEach(c => g.appendChild(palBar(c.cols, () => { applyPalette(c.cols); toast(c.name); })));
}
function newCandidates() { candidates = Array.from({ length: 10 }, () => genPalette(S.genKind)); renderCandidates(); }
function renderHist() {
  const h = $('pal-hist'); if (!h) return; h.innerHTML = '';
  palHist.forEach(p => h.appendChild(palBar(p, () => { S.palette = p.slice(); swatchSync(); saveSoon(); })));
}
function newColourway() { const g = genPalette(S.genKind); applyPalette(g.cols); toast(g.name + ' colourway'); return g; }

/* ---- whole-look generator ---- */
function setP(id, v) { const pr = PARAMS[id]; P[id] = clamp(v, pr.min, pr.max); refreshSlider(id); }
const MAT_TUNE = {
  quartz:  () => { setP('cSize', rnd(.7, 1.4)); setP('cDens', rnd(.55, .95)); setP('spread', rnd(.4, .9)); setP('thick', rnd(.8, 1.6)); setP('prism', rnd(.3, .9)); setP('gloss', rnd(.7, 1)); setP('envmix', rnd(.2, .8)); setP('flow', rnd(.3, 1)); setP('bloom', rnd(.25, .55)); setP('trails', 0); },
  soap:    () => { setP('bubSize', rnd(.6, 1.6)); setP('pop', rnd(.3, .8)); setP('prism', rnd(.5, 1)); setP('glow', rnd(.8, 1.3)); setP('gloss', rnd(.6, 1)); setP('flow', rnd(.4, 1.4)); setP('envmix', rnd(.2, .7)); setP('bloom', rnd(.2, .5)); setP('trails', 0); },
  sand:    () => { setP('grain', rnd(1.2, 2.4)); setP('jitter', rnd(.8, 1.6)); setP('settle', rnd(1, 2.2)); setP('bloom', rnd(.2, .5)); setP('trails', rnd(0, .2)); },
  slime:   () => { setP('thick', rnd(.8, 1.5)); setP('gloss', rnd(.5, .95)); setP('trans', rnd(.4, .9)); setP('ripple', rnd(.3, 1)); setP('bead', rnd(.25, .85)); setP('flow', rnd(.4, 1.5)); setP('bloom', rnd(.3, .7)); setP('trails', 0); },
  metal:   () => { setP('drops', rnd(18000, 70000)); setP('dropSize', rnd(1.6, 3.2)); setP('pool', rnd(.35, .8)); setP('loose', rnd(.4, .8)); setP('settle', rnd(1, 2.2)); setP('jitter', rnd(.7, 1.4)); setP('envmix', rnd(0, 1)); setP('gloss', rnd(.75, 1)); setP('bloom', rnd(.1, .35)); setP('trails', 0); },
  glitter: () => { setP('grain', rnd(1.4, 2.8)); setP('sparkle', rnd(.5, 1)); setP('glow', rnd(.8, 1.6)); setP('trails', rnd(0, .6)); setP('bloom', rnd(.5, 1)); },
  light:   () => { setP('thick', rnd(.7, 1.6)); setP('glow', rnd(.9, 1.8)); setP('flow', rnd(.5, 2)); setP('bloom', rnd(.8, 1.4)); setP('trails', rnd(.3, .85)); setP('chroma', rnd(0, .4)); },
  bugs:    () => { setP('bdrops', rnd(4000, 16000)); setP('bsize', rnd(2.4, 4.6)); setP('bloose', rnd(.35, .7)); setP('settle', rnd(1, 2.2)); setP('jitter', rnd(.7, 1.5)); setP('bgather', Math.random() < .8 ? rnd(.6, 1) : rnd(-.9, -.4)); setP('bcrawl', rnd(.3, .8)); setP('bwander', rnd(.15, .6)); setP('bwob', rnd(.3, .8)); setP('gloss', rnd(.8, 1)); setP('prism', rnd(.4, 1)); setP('envmix', rnd(.1, .6)); setP('bloom', rnd(.1, .3)); setP('trails', 0); },
  disco:   () => { setP('fine', Math.random() < .8 ? rnd(.55, 1) : rnd(0, .25)); setP('shards', rnd(3500, 9000)); setP('tileSize', rnd(8, 15)); setP('loose', rnd(.6, .9)); setP('rock', rnd(.2, .55)); setP('envmix', rnd(.2, .8)); setP('spin', rnd(.3, .8)); setP('flip', rnd(.2, .7)); setP('shardy', Math.random() < .7 ? rnd(0, .15) : rnd(.5, 1)); setP('bloom', rnd(.15, .4)); setP('trails', 0); },
  liquid:  () => { setP('ripple', rnd(.6, 1.4)); setP('rings', Math.round(rnd(18, 46))); setP('splash', rnd(.5, 1.8)); setP('splashSize', rnd(.7, 1.6)); setP('flow', rnd(.6, 1.6)); setP('gloss', rnd(.6, 1)); setP('prism', rnd(.3, .9)); setP('envmix', rnd(.3, .8)); setP('glow', rnd(.8, 1.1)); setP('bloom', rnd(.15, .4)); setP('trails', 0); },
};
function randomPlate() {
  const prev = S.shape + ':' + S.fill;
  S.shape = pick([0, 0, 0, 0, 1, 1, 1, 2]);                 // squares and discs lead; the n-fold rosettes are the rare ones
  S.fam = Math.floor(Math.random() * FAMS[S.shape].length);
  reseedPattern();
  let n, m;
  if (S.shape === 1) { n = Math.round(rnd(2, 10)); m = Math.round(rnd(1, 9) * 2) / 2; }   // whole spoke counts: crisp radial plates
  else { n = Math.round(rnd(2, 11) * 2) / 2; m = Math.round(rnd(3, 13) * 2) / 2; if (Math.abs(n - m) < 1) m += 2; }
  setP('modeN', n); setP('modeM', m);
  setP('symN', pick([5, 5, 7, 8, 9, 6, 3, 4])); setP('cplx', pick([3, 4, 5, 6]));
  setP('wave', rnd(.8, 3.2));
  setP('aspect', Math.random() < .7 ? 1 : rnd(.75, 1.3));
  setP('edge', Math.random() < .75 ? 0 : rnd(0, 1));
  setP('harm', Math.random() < .65 ? 0 : rnd(.15, .5));
  setP('warp', Math.random() < .6 ? 0 : rnd(.08, .4)); setP('warpScale', rnd(2, 8)); setP('warpSpeed', rnd(.1, .8));
  setP('amp', rnd(.7, 1.2)); setP('response', rnd(2, 6)); setP('bounce', rnd(.1, .45));
  setP('sweepRate', rnd(.02, .14)); setP('sweepDepth', rnd(.5, 2.5));
  setP('rotSpeed', Math.random() < .6 ? 0 : rnd(-.12, .12)); setP('rotation', Math.random() < .55 ? 0 : rnd(-30, 30));
  setP('tilt', Math.random() < .65 ? 0 : rnd(10, 40)); setP('zoom', rnd(.95, 1.2));
  setP('gravity', Math.random() < .88 ? 0 : rnd(.1, .35)); setP('gravDir', rnd(-180, 180));
  shapeChips.sync(); buildFamChips(); applyShapeVisibility(); scatterGrains();
}
const ROUTE_POOL = [
  ['high', 'glow', .2, .5], ['mid', 'warp', .05, .2], ['level', 'bloom', .2, .6], ['beat', 'chroma', .2, .6], ['flux', 'trails', .1, .3],
  ['bass', 'zoom', .03, .1], ['centroid', 'hue', .2, .6], ['lfo1', 'rotSpeed', .2, .6], ['lfo2', 'tilt', .1, .3], ['beat', 'exposure', .1, .3],
  ['high', 'sparkle', .3, .6], ['mid', 'thick', .15, .4], ['bass', 'settle', -.4, -.1], ['beat', 'edge', .2, .5], ['air', 'harm', .2, .5], ['sub', 'amp', .2, .5],
];
function randomRoutes() {
  const particle = MATS[S.mat].kind === 'p';
  MODS = [{ src: 'pitch', dst: 'modeN', amt: rnd(.3, .7) }, { src: 'pitch', dst: 'modeM', amt: rnd(.4, .9) }, { src: 'bass', dst: 'amp', amt: rnd(.3, .7) },
          { src: 'beat', dst: particle ? 'jitter' : 'ripple', amt: rnd(.4, .9) }];
  const pool = ROUTE_POOL.slice().sort(() => Math.random() - .5).slice(0, 2 + Math.floor(Math.random() * 3));
  pool.forEach(([s, d, a, b]) => MODS.push({ src: s, dst: d, amt: rnd(a, b) * (Math.random() < .2 ? -1 : 1) }));
  rebuildMods();
}
function generateLook() {
  if (!S.lockMat) { let i; do { i = Math.floor(Math.random() * MATS.length); } while (i === S.mat && MATS.length > 1); S.mat = i; }
  const id = MATS[S.mat].id;
  let pal = null;
  if (!S.lockPal) { pal = newColourway(); S.colMode = pick([0, 0, 0, 1, 1, 2, 2, 3]); setP('hueDrift', Math.random() < .7 ? 0 : rnd(.02, .12)); setP('sat', 1); setP('hue', 0); }
  if (!S.lockPlate) randomPlate();
  MAT_TUNE[id]();
  setP('grainFx', rnd(.08, .25)); setP('vignette', rnd(.25, .55)); setP('exposure', 1);
  if (!S.lockRoute) randomRoutes();
  F.beat = 1;
  matChips.sync(); colChips.sync(); buildMatCtls(); swatchSync(); saveSoon();
  toast(MATS[S.mat].name + (pal ? ' · ' + pal.name : '') + ' · ' + SHAPES[S.shape] + ' ' + P.modeN + '/' + P.modeM);
}

/* ---- auto-evolve: the look keeps changing while the track plays ---- */
const EVOLVE = [{ n: 'off', v: 0 }, { n: '8 s', v: 8 }, { n: '16 s', v: 16 }, { n: '32 s', v: 32 }, { n: '64 s', v: 64 }];
let evolveT = 0;
function tickEvolve(dt) {
  if (!S.evolve) { evolveT = 0; return; }
  evolveT += dt; if (evolveT < S.evolve) return; evolveT = 0;
  if (S.evolveScope === 0) newColourway();
  else if (S.evolveScope === 1) { newColourway(); if (!S.lockPlate) { randomPlate(); } }
  else generateLook();
}

/* ---- generate tab UI ---- */
(function buildGen() {
  const look = $('gen-look');
  const t = document.createElement('div'); t.className = 'section-title'; t.textContent = 'generate a look'; look.appendChild(t);
  const hint = document.createElement('div'); hint.className = 'assign-hint';
  hint.textContent = 'rolls material, colourway, plate, motion, finish and audio routing together. lock any part to keep it.'; look.appendChild(hint);
  const r1 = document.createElement('div'); r1.className = 'btn-row';
  r1.innerHTML = '<button class="panel-btn" id="btn-gen-look">generate look</button><button class="panel-btn" id="btn-gen-col">new colourway</button>'; look.appendChild(r1);
  const lt = document.createElement('div'); lt.className = 'swatch-label'; lt.textContent = 'keep'; look.appendChild(lt);
  const lc = document.createElement('div'); lc.className = 'chips'; look.appendChild(lc);
  [['material', 'lockMat'], ['colour', 'lockPal'], ['plate', 'lockPlate'], ['routing', 'lockRoute']].forEach(([l, k]) => {
    const b = document.createElement('button'); b.className = 'chip'; b.textContent = l; b.classList.toggle('active', S[k]);
    b.addEventListener('click', () => { S[k] = !S[k]; b.classList.toggle('active', S[k]); }); lc.appendChild(b);
  });
  const et = document.createElement('div'); et.className = 'swatch-label'; et.textContent = 'auto-evolve'; look.appendChild(et);
  makeChips(look, EVOLVE.map(e => e.n), () => EVOLVE.findIndex(e => e.v === S.evolve), (i) => { S.evolve = EVOLVE[i].v; evolveT = 0; });
  const es = document.createElement('div'); es.className = 'swatch-label'; es.textContent = 'evolve changes'; look.appendChild(es);
  makeChips(look, ['colour', 'colour + plate', 'everything'], () => S.evolveScope, (i) => { S.evolveScope = i; });

  const g = $('gen-ui');
  const t2 = document.createElement('div'); t2.className = 'section-title'; t2.textContent = 'colourways'; g.appendChild(t2);
  makeChips(g, ['any'].concat(KINDS.map(k => k[0])), () => S.genKind, (i) => { S.genKind = i; newCandidates(); });
  const grid = document.createElement('div'); grid.className = 'pal-grid'; grid.id = 'cand-grid'; g.appendChild(grid);
  const r2 = document.createElement('div'); r2.className = 'btn-row'; r2.innerHTML = '<button class="panel-btn" id="btn-more-cands">more options</button>'; g.appendChild(r2);
  const t3 = document.createElement('div'); t3.className = 'swatch-label'; t3.textContent = 'recent'; g.appendChild(t3);
  const hs = document.createElement('div'); hs.className = 'pal-hist'; hs.id = 'pal-hist'; g.appendChild(hs);
  $('btn-gen-look').addEventListener('click', generateLook);
  $('btn-gen-col').addEventListener('click', newColourway);
  $('btn-more-cands').addEventListener('click', newCandidates);
  newCandidates();
  // swatch locks live under the swatches on the colour tab
  const lr = $('lock-row');
  S.palette.forEach((_, i) => { const b = document.createElement('button'); b.className = 'lk' + (S.locks[i] ? ' on' : ''); b.title = 'lock ' + SWATCH_NAMES[i];
    b.addEventListener('click', () => { S.locks[i] = !S.locks[i]; b.classList.toggle('on', S.locks[i]); }); lr.appendChild(b); });
})();
window.addEventListener('keydown', (e) => {
  if (BACKDROP) return;
  if (e.target.tagName === 'INPUT' && e.target.type === 'text' || e.target.tagName === 'SELECT' || e.metaKey || e.ctrlKey) return;
  if (e.key === 'g' || e.key === 'G') generateLook(); else if (e.key === 'c' || e.key === 'C') newColourway();
});

/* ---- frame + export ---- */
let ratioChips, resChips;
function pxFor(ratioIdx, shortSide) {
  const r = RATIOS[ratioIdx];
  if (!shortSide) { const save = S.ratio; S.ratio = ratioIdx; layoutCanvas(); const dpr = Math.min(window.devicePixelRatio || 1, 2) * S.scale; const o = { w: Math.round(frameRect.w * dpr), h: Math.round(frameRect.h * dpr) }; S.ratio = save; layoutCanvas(); return o; }
  const k = shortSide / Math.min(r.w, r.h); return { w: Math.round(r.w * k), h: Math.round(r.h * k) };
}
function smoothHint(o) {              // what smoothing will actually do at this size, for this material, and how video is made
  if (!GL_OK) return '';
  const fx = S.recMode !== 1 && frameExactOK(), vid = fx ? ' · video frame-exact, ' + videoFps(o) + ' fps' : ' · video live';
  if (!S.ss) return vid;
  const k = ssFactor(o), kv = fx ? videoSS(o) : ssFactor(o, true);
  return smoothPart(o, k, kv) + vid;
}
function smoothPart(o, k, kv) {
  if (k > 1 && kv === k) return ' · smoothed ' + k + '× (png + video)';
  return (k > 1 ? ' · png smoothed ' + k + '×' : ' · png not smoothed (sprites too large for this GPU)')
       + (kv > 1 ? ', video ' + kv + '×' : o.w * o.h > 2.2e6 ? ', video not smoothed at 4K' : ', video not smoothed');
}
function socialHint(o) { if (!SOCIAL(S.ratio)) return ''; return Math.min(o.w, o.h) === 1080 ? ' · instagram ' + (S.ratio === 3 ? 'feed' : 'reels / stories') + ' size' : ' · instagram resizes this: pick 1080'; }
function updateExportHint() { const o = pxFor(S.ratio, OUTRES[S.outRes].v); $('export-hint').textContent = RATIOS[S.ratio].n + ' · ' + o.w + ' × ' + o.h + ' px' + socialHint(o) + smoothHint(o) + (S.overlay && overlays[S.ratio] ? ' · overlay on' : ''); syncOverlayUI(); }
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.style.display = 'none'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 300000); }
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
// Supersampling: render at 2x the size, then average down. Fine detail (grain, particles, thin film) gets properly anti-aliased, so when another
// app (Figma, a browser) rescales the image it has clean edges to work with and does not turn crunchy. Limited to ~9 million rendered pixels.
/* Export smoothing (S.ss): the scene is drawn at k x the output and filtered down (renderSceneSS). It is drawn in tiles, so any size
   works, 4K included. k is 2, except: video above ~1080p is not smoothed (it is drawn live); a material whose largest sprite would pass
   the GPU's point-size limit at k x gets a smaller k (sprites must keep their size); and the k x frame must fit the GPU's viewport. */
function spriteMaxPx(h) {                // the largest point sprite the current material draws, px, for an output h px tall
  const m = MATS[S.mat]; if (m.kind !== 'p') return 0;
  const d = h / frameRect.h, pb = S.fill ? 1 : 3.2 / Math.max(3.2 - Math.abs(Math.sin((V.tilt || 0) * Math.PI / 180)) * 1.6, 1);
  const s = m.id === 'bugs' ? Math.min(V.bsize * d * 33.2 * pb, 480)              // mirrors VS_PARTICLE's gl_PointSize, at its largest
          : m.id === 'metal' ? V.dropSize * d * 9.45 * pb
          : m.id === 'disco' ? V.tileSize * (1 - 0.78 * V.fine) * d * 3.75 * pb
          : m.id === 'quartz' ? V.cSize * 5 * d * 5.7 * pb
          : m.id === 'glitter' ? V.grain * 1.3 * d * (2.4 + 0.8 * V.sparkle) * pb
          : V.grain * d * 1.625 * pb;
  return s * 1.15;                       // headroom: audio routing can push a size up mid-export
}
function ssFactor(o, video) {
  if (!S.ss || !gl) return 1;
  let k = video && o.w * o.h > 2.2e6 ? 1 : 2;
  const sp = spriteMaxPx(o.h);
  if (sp > 0) k = Math.min(k, gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1] / sp);
  const vp = gl.getParameter(gl.MAX_VIEWPORT_DIMS); k = Math.min(k, vp[0] / o.w, vp[1] / o.h);
  k = Math.floor(k * 4) / 4;
  return k >= 1.25 ? k : 1;
}
function renderStill(ratioIdx) {
  const prevRatio = S.ratio, prevOut = outOverride;
  const tgt = pxFor(ratioIdx, OUTRES[S.outRes].v);
  S.ratio = ratioIdx; outOverride = tgt; resize(true);
  const k = ssFactor(tgt);                                         // after the resize: the sprite limit depends on this ratio's layout
  const regrain = ratioIdx !== prevRatio && S.fill && MATS[S.mat].kind === 'p';
  if (regrain) { buildSim(); for (let i = 0; i < 160; i++) renderFrame(1 / 60, true); }   // let the grains find this frame's nodal lines
  ssK = k; renderFrame(1 / 60, true); renderFrame(1 / 60, true); ssK = 1; freeSS();   // smoothed: the scene at k x, filtered down on the GPU
  return new Promise((res) => {
    const done = (b) => { S.ratio = prevRatio; outOverride = prevOut; resize(true); if (regrain) buildSim(); res({ blob: b, w: tgt.w, h: tgt.h }); };
    canvas.toBlob(done, 'image/png');
  });
}
async function savePNG(ratioIdx) {
  if (!GL_OK) return;
  const r = await renderStill(ratioIdx);
  download(r.blob, 'send-return_' + RATIOS[ratioIdx].n.replace(':', 'x') + '_' + r.w + 'x' + r.h + '_' + stamp() + '.png');
}
async function saveAllRatios() {
  for (let i = 0; i < RATIOS.length; i++) { await savePNG(i); await new Promise(r => setTimeout(r, 350)); }
  toast('saved 4 ratios');
}
/* ---- backdrop code: the look as a tiny standalone web page instead of a video ----
   A copy of this very page with the current look baked in, no controls and no audio: it runs the same shaders live, so it stays sharp at any
   size and weighs a few hundred KB instead of a video's tens of MB. Use it as a page, or as a full-window iframe behind a site. */
function backdropHTML() {
  const look = lookObject(); look.S.fill = 1;
  const cfg = { v: 1, energy: S.bdMotion ? 1 : 0.5, look };
  const json = JSON.stringify(cfg).replace(/</g, '\\u003c');
  const open = '<scr' + 'ipt>', close = '</scr' + 'ipt>';             // never written whole inside this script: the page would end here
  const i = SR_SOURCE.indexOf(open);
  return (SR_SOURCE.slice(0, i) + open + 'window.SR_BACKDROP = ' + json + ';' + close + '\n' + SR_SOURCE.slice(i)).replace('<title>Send/Return</title>', '<title>Send/Return backdrop</title>');
}
function saveBackdrop() {
  if (!GL_OK) return;
  const html = backdropHTML();
  download(new Blob([html], { type: 'text/html' }), 'send-return-backdrop_' + stamp() + '.html');
  toast('backdrop saved · ' + Math.round(html.length / 1024) + ' KB');
}
const EMBED_SNIPPET = '<iframe src="send-return-backdrop.html" title="" aria-hidden="true" tabindex="-1" style="position:fixed;inset:0;width:100%;height:100%;border:0;z-index:-1;pointer-events:none"></iframe>';
async function copyEmbed() {
  try { await navigator.clipboard.writeText(EMBED_SNIPPET); toast('embed code copied · rename the saved file to match'); }
  catch (_) { window.prompt('copy this embed code:', EMBED_SNIPPET); }
}
let recChips = null, overlayChips = null;
function syncOverlayUI() {
  const o = overlays[S.ratio], h = $('overlay-hint'); if (!h) return;
  h.textContent = o ? RATIOS[S.ratio].n + ' overlay: ' + o.name + ' (' + o.w + ' × ' + o.h + ')' : 'no png loaded for ' + RATIOS[S.ratio].n + ' yet · each ratio keeps its own png';
  $('btn-overlay-clear').disabled = !o;
  if (overlayChips) overlayChips.sync();
}
function loadOverlayFile(f) {
  if (!f || !GL_OK) return;
  const url = URL.createObjectURL(f), img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    const a = img.naturalWidth / img.naturalHeight;
    let idx = S.ratio;
    const near = RATIOS.findIndex(r => Math.abs(r.w / r.h / a - 1) < 0.02);   // file the png under the ratio it was made for
    if (near >= 0) idx = near; else toast('png is ' + img.naturalWidth + ' × ' + img.naturalHeight + ', not a frame ratio: it will be stretched to ' + RATIOS[idx].n);
    setOverlay(idx, img, f.name); S.overlay = 1;
    if (idx !== S.ratio && !rec) { S.ratio = idx; resize(true); clearTargets(); scatterGrains(); ratioChips.sync(); }
    if (near >= 0) toast('overlay loaded for ' + RATIOS[idx].n);
    updateExportHint();
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('could not read that image'); };
  img.src = url;
}
(function buildFrame() {
  const f = $('frame-ui');
  const t = document.createElement('div'); t.className = 'section-title'; t.textContent = 'frame'; f.appendChild(t);
  ratioChips = makeChips(f, RATIOS.map(r => r.n), () => S.ratio, (i) => { if (rec) return; S.ratio = i; if (SOCIAL(i) && S.outRes !== 1) { S.outRes = 1; resChips.sync(); } resize(true); clearTargets(); updateExportHint(); scatterGrains(); });
  resChips = makeChips($('res-chips'), OUTRES.map(r => r.n), () => S.outRes, (i) => { S.outRes = i; updateExportHint(); });
  { // recording length: manual, or a timed take that saves itself
    const host = document.createElement('div'); host.className = 'chips'; host.style.marginTop = '8px';
    $('res-chips').insertAdjacentElement('afterend', host);
    recChips = makeChips(host, REC_LENS.map(r => 'rec ' + r.n), () => S.recLen || 0, (i) => { if (rec) return; S.recLen = i; });
    host.replaceWith(recChips);
  }
  { // backdrop code
    const bt = document.createElement('div'); bt.className = 'swatch-label'; bt.textContent = 'website backdrop · live code, no video'; $('res-chips').parentElement.appendChild(bt);
    const bh = document.createElement('div'); bh.className = 'chips'; $('res-chips').parentElement.appendChild(bh);
    makeChips(bh, ['calm', 'lively'], () => S.bdMotion, (i) => { S.bdMotion = i; });
    const row = document.createElement('div'); row.className = 'btn-row';
    row.innerHTML = '<button class="panel-btn" id="btn-backdrop">save backdrop code</button><button class="panel-btn" id="btn-embed">copy embed code</button>';
    $('res-chips').parentElement.appendChild(row);
    $('btn-backdrop').addEventListener('click', saveBackdrop); $('btn-embed').addEventListener('click', copyEmbed);
  }
  { // png smoothing, and the video codec
    const h1 = document.createElement('div'); h1.className = 'chips'; h1.style.marginTop = '8px'; recChips.insertAdjacentElement('afterend', h1);
    const ssChips = makeChips(h1, ['standard', 'smooth 2×'], () => S.ss, (i) => { S.ss = i; updateExportHint(); saveSoon(); }); h1.replaceWith(ssChips);
    const h2 = document.createElement('div'); h2.className = 'chips'; h2.style.marginTop = '8px'; ssChips.insertAdjacentElement('afterend', h2);
    const codecChips = makeChips(h2, ['video mp4 · h.264', 'video webm · vp9'], () => S.recCodec, (i) => { if (rec) return; S.recCodec = i; }); h2.replaceWith(codecChips);
    // video: rendered frame by frame (every frame, smoothed at any size, takes as long as it takes), or filmed live (the mic, knob moves)
    const h3 = document.createElement('div'); h3.className = 'chips'; h3.style.marginTop = '8px'; codecChips.insertAdjacentElement('afterend', h3);
    const modeChips = makeChips(h3, ['video frame-exact', 'video live'], () => S.recMode, (i) => { if (rec) return; S.recMode = i; syncRecBtn(); updateExportHint(); saveSoon(); }); h3.replaceWith(modeChips);
    if (!frameExactOK()) { modeChips.title = 'this browser has no WebCodecs: video is recorded live'; }
    syncRecBtn();
  }
  const rs = document.createElement('div'); rs.className = 'swatch-label'; rs.textContent = 'short side in px'; $('res-chips').after(rs);
  overlayChips = makeChips($('overlay-chips'), ['overlay off', 'overlay on'], () => S.overlay, (i) => { S.overlay = i; updateExportHint(); });
  $('btn-overlay-up').addEventListener('click', () => $('overlay-file-input').click());
  $('overlay-file-input').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; loadOverlayFile(f); });
  $('btn-overlay-clear').addEventListener('click', () => { const o = overlays[S.ratio]; if (o) { gl.deleteTexture(o.tex); delete overlays[S.ratio]; updateExportHint(); } });
  updateExportHint();
  $('btn-save').addEventListener('click', () => savePNG(S.ratio));
  $('btn-save-all').addEventListener('click', saveAllRatios);
  window.addEventListener('resize', updateExportHint);
})();

/* ---- looks as files ---- */
function lookObject() { return { app: 'send-return', v: 1, P, S: { shape: S.shape, mat: S.mat, density: S.density, colMode: S.colMode, scale: S.scale, palette: S.palette, ratio: S.ratio, outRes: S.outRes, fill: S.fill, fam: S.fam, filter: S.filter }, PAT: { sgn: PAT.sgn, wb: PAT.wb, ph1: PAT.ph1, ph2: PAT.ph2, mix: PAT.mix }, MODS: MODS.map(m => ({ src: m.src, dst: m.dst, amt: m.amt })) }; }
$('btn-look-save').addEventListener('click', () => download(new Blob([JSON.stringify(lookObject(), null, 1)], { type: 'application/json' }), 'send-return-look_' + stamp() + '.json'));
$('btn-look-load').addEventListener('click', () => $('look-file-input').click());
$('look-file-input').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { applyState(JSON.parse(await f.text())); syncAllUI(); resize(true); clearTargets(); scatterGrains(); saveSoon(); toast('look loaded'); } catch (_) { toast('not a look file'); }
});
function syncExtra() { ratioChips.sync(); resChips.sync(); if (recChips) recChips.sync(); updateExportHint(); swatchSync(); }
