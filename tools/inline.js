/* ============================================================
   Send/Return. A generative Chladni plate that listens.
   Audio is the SEND; the plate, material and look are the RETURN.
   ============================================================ */
'use strict';
// The page exactly as it was delivered, before any UI is built into it: "save backdrop" bakes a look into a copy of this.
const SR_SOURCE = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
// Set by an exported backdrop file ({ energy, look }): no controls, no audio, the look is baked in and moves by itself.
const BACKDROP = window.SR_BACKDROP || null;
if (BACKDROP) document.documentElement.classList.add('backdrop', 'ui-off');
const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;

/* ---- Parameter registry ------------------------------------
   mod:true  => can be a destination in the RETURN routing matrix. */
const PARAMS = {
  // send
  gain:      { g:'send',  label:'input gain',    min:0.2, max:4,   step:0.01, def:1.2 },
  smooth:    { g:'send',  label:'smoothing',     min:0,   max:0.95,step:0.01, def:0.55 },
  beatSens:  { g:'send',  label:'beat threshold',min:0.5, max:3,   step:0.01, def:1.5 },
  beatDecay: { g:'send',  label:'beat decay',    min:0.8, max:0.99,step:0.005,def:0.9 },
  dance:     { g:'send',  label:'dance · particle beat response', min:0, max:2, step:0.01, def:1 },
  // plate
  modeN:     { g:'plate', label:'mode n',        min:1,   max:18,  step:0.01, def:4,   mod:true },
  modeM:     { g:'plate', label:'mode m',        min:1,   max:18,  step:0.01, def:7,   mod:true },
  symN:      { g:'plate', label:'n-fold symmetry',min:3,  max:12,  step:1,    def:5 },
  aspect:    { g:'plate', label:'aspect',        min:0.5, max:2,   step:0.01, def:1,   mod:true },
  edge:      { g:'plate', label:'edge · free ↔ clamped', min:0, max:1, step:0.01, def:0, mod:true },
  wave:      { g:'plate', label:'wave amount',   min:0,   max:4,   step:0.01, def:1.8, mod:true },
  cplx:      { g:'plate', label:'complexity',    min:2,   max:6,   step:1,    def:4 },
  harm:      { g:'plate', label:'overtone layer',min:0,   max:1,   step:0.01, def:0.0, mod:true },
  amp:       { g:'plate', label:'vibration',     min:0,   max:2,   step:0.01, def:0.9, mod:true },
  jitter:    { g:'plate', label:'agitation',     min:0,   max:3,   step:0.01, def:1.0, mod:true },
  settle:    { g:'plate', label:'settle pull',   min:0.1, max:4,   step:0.01, def:1.4, mod:true },
  response:  { g:'plate', label:'spring · response', min:0.5, max:12, step:0.01, def:3.5 },
  bounce:    { g:'plate', label:'spring · overshoot',min:0,  max:0.95,step:0.01, def:0.25 },
  sweepRate: { g:'plate', label:'sweep rate',    min:0,   max:2,   step:0.01, def:0.06 },
  sweepDepth:{ g:'plate', label:'sweep depth',   min:0,   max:8,   step:0.01, def:2.0, mod:true },
  rotSpeed:  { g:'plate', label:'spin',          min:-1,  max:1,   step:0.01, def:0.0, mod:true },
  rotation:  { g:'plate', label:'rotation',      min:-180,max:180, step:1,    def:0 },
  tilt:      { g:'plate', label:'tilt',          min:0,   max:75,  step:1,    def:0,   mod:true },
  zoom:      { g:'plate', label:'zoom',          min:0.4, max:2,   step:0.01, def:1.0, mod:true },
  warp:      { g:'plate', label:'warp',          min:0,   max:1,   step:0.01, def:0.0, mod:true },
  warpScale: { g:'plate', label:'warp scale',    min:1,   max:12,  step:0.1,  def:4 },
  warpSpeed: { g:'plate', label:'warp speed',    min:0,   max:2,   step:0.01, def:0.3 },
  gravity:   { g:'plate', label:'slope',         min:0,   max:1,   step:0.01, def:0.0, mod:true },
  gravDir:   { g:'plate', label:'slope direction',min:-180,max:180,step:1,    def:90 },
  // material
  grain:     { g:'mat',   label:'grain size',    min:0.5, max:6,   step:0.05, def:1.6 },
  thick:     { g:'mat',   label:'line weight',   min:0.1, max:3,   step:0.01, def:1.0, mod:true },
  bead:      { g:'mat',   label:'beading',       min:0,   max:1,   step:0.01, def:0.5, mod:true },
  gloss:     { g:'mat',   label:'gloss',         min:0,   max:1,   step:0.01, def:0.7 },
  glow:      { g:'mat',   label:'glow',          min:0,   max:3,   step:0.01, def:0.85, mod:true },
  sparkle:   { g:'mat',   label:'sparkle',       min:0,   max:1,   step:0.01, def:0.6, mod:true },
  ripple:    { g:'mat',   label:'surface ripple',min:0,   max:2,   step:0.01, def:0.8, mod:true },
  envmix:    { g:'mat',   label:'environment · dark ↔ light', min:0, max:1, step:0.01, def:0.35, mod:true },
  bdrops:    { g:'mat',   label:'bug count',    min:200, max:60000,step:200, def:9000 },
  bsize:     { g:'mat',   label:'bug size',     min:0.5, max:9,   step:0.05, def:3.0 },
  bloose:    { g:'mat',   label:'bug inertia',  min:0,   max:1,   step:0.01, def:0.55 },
  bgather:   { g:'mat',   label:'bug gather · cells ↔ lines', min:-1, max:1, step:0.01, def:0.9 },
  bcrawl:    { g:'mat',   label:'bug crawl speed', min:0,  max:1,   step:0.01, def:0.5, mod:true },
  bwander:   { g:'mat',   label:'bug wander · swirl', min:0, max:1, step:0.01, def:0.35, mod:true },
  bwob:      { g:'mat',   label:'bug body wobble', min:0,  max:1,   step:0.01, def:0.5 },
  rings:     { g:'mat',   label:'fine ripples',  min:6,   max:70,  step:1,    def:30,  mod:true },
  splash:    { g:'mat',   label:'splash rate',   min:0,   max:3,   step:0.01, def:1.0,  mod:true },
  splashSize:{ g:'mat',   label:'splash size',   min:0.4, max:2.5, step:0.01, def:1.0 },
  drops:     { g:'mat',   label:'bead / drop count', min:500, max:120000,step:500, def:30000 },
  dropSize:  { g:'mat',   label:'bead / drop size', min:0.5, max:9, step:0.05, def:2.4 },
  pool:      { g:'mat',   label:'pooling · beads ↔ mercury', min:0, max:1, step:0.01, def:0.4, mod:true },
  prism:     { g:'mat',   label:'dispersion · iridescence', min:0, max:1, step:0.01, def:0.6 },
  shards:    { g:'mat',   label:'tile count',   min:500, max:30000,step:250, def:6000 },
  tileSize:  { g:'mat',   label:'tile size',    min:4,   max:30,  step:0.5,  def:11 },
  shardy:    { g:'mat',   label:'shape · tiles ↔ shards', min:0, max:1, step:0.01, def:0 },
  cSize:     { g:'mat',   label:'crystal size',  min:0.4, max:2,   step:0.01, def:1 },
  cDens:     { g:'mat',   label:'crystal density', min:0.1, max:1, step:0.01, def:0.75, mod:true },
  spread:    { g:'mat',   label:'spread · aligned ↔ organic', min:0, max:1, step:0.01, def:0.65, mod:true },
  bubSize:   { g:'mat',   label:'bubble size',   min:0.4, max:3,   step:0.01, def:1 },
  pop:       { g:'mat',   label:'pop on beat',   min:0,   max:1,   step:0.01, def:0.5, mod:true },
  fine:      { g:'mat',   label:'delicacy · tiles ↔ confetti', min:0, max:1, step:0.01, def:0.75, mod:true },
  spin:      { g:'mat',   label:'tile spin',    min:0,   max:1,   step:0.01, def:0.5, mod:true },
  flip:      { g:'mat',   label:'beat flips',   min:0,   max:1,   step:0.01, def:0.4, mod:true },
  loose:     { g:'mat',   label:'inertia',      min:0,   max:1,   step:0.01, def:0.7 },
  rock:      { g:'mat',   label:'plate rock',   min:0,   max:1,   step:0.01, def:0.35 },
  trans:     { g:'mat',   label:'translucency',  min:0,   max:1,   step:0.01, def:0.6 },
  flow:      { g:'mat',   label:'flow speed',    min:0,   max:3,   step:0.01, def:1.0 },
  // colour
  hue:       { g:'col',   label:'hue shift',     min:-180,max:180, step:1,    def:0,   mod:true },
  hueDrift:  { g:'col',   label:'hue drift',     min:0,   max:1,   step:0.01, def:0.0 },
  sat:       { g:'col',   label:'saturation',    min:0,   max:2,   step:0.01, def:1.0, mod:true },
  contrast:  { g:'col',   label:'contrast',      min:0.5, max:2,   step:0.01, def:1.0 },
  colBeat:   { g:'col',   label:'beat colour swap', min:0, max:1, step:0.01, def:0.25, mod:true },
  colPulse:  { g:'col',   label:'colour pulse',  min:0,   max:1,   step:0.01, def:0.35, mod:true },
  // fx
  trails:    { g:'fx',    label:'trails',        min:0,   max:0.97,step:0.005,def:0.0, mod:true },
  bloom:     { g:'fx',    label:'bloom',         min:0,   max:2,   step:0.01, def:0.3, mod:true },
  chroma:    { g:'fx',    label:'chromatic split',min:0,  max:1,   step:0.01, def:0.0, mod:true },
  grainFx:   { g:'fx',    label:'film grain',    min:0,   max:1,   step:0.01, def:0.15 },
  vignette:  { g:'fx',    label:'vignette',      min:0,   max:1,   step:0.01, def:0.4 },
  exposure:  { g:'fx',    label:'exposure',      min:0.4, max:2.5, step:0.01, def:1.0, mod:true },
  outline:   { g:'fx',    label:'plate outline', min:0,   max:1,   step:0.01, def:0.5 },
  // filters: the liquid / chrome / psychedelic title-treatment set (all off by default)
  fLiquid:   { g:'fx',    label:'liquid warp',   min:0,   max:1,   step:0.01, def:0,   mod:true },
  fLiqScale: { g:'fx',    label:'liquid scale',  min:0.5, max:8,   step:0.1,  def:2.5 },
  fLiqSpeed: { g:'fx',    label:'liquid speed',  min:0,   max:2,   step:0.01, def:0.35 },
  fDisperse: { g:'fx',    label:'prism dispersion', min:0, max:1,  step:0.01, def:0,   mod:true },
  fPrism:    { g:'fx',    label:'rainbow bloom', min:0,   max:1,   step:0.01, def:0,   mod:true },
  fIrid:     { g:'fx',    label:'iridescent sheen', min:0, max:1,  step:0.01, def:0,   mod:true },
  fPsyche:   { g:'fx',    label:'psychedelic colour', min:0, max:1, step:0.01, def:0, mod:true },
  fPsySpeed: { g:'fx',    label:'colour cycle speed', min:0, max:2, step:0.01, def:0.3 },
  fMelt:     { g:'fx',    label:'melt · drips the trails', min:0, max:1, step:0.01, def:0, mod:true },
  fShake:    { g:'fx',    label:'beat shake',    min:0,   max:1,   step:0.01, def:0,   mod:true },
  fKaleido:  { g:'fx',    label:'kaleidoscope · segments', min:0, max:12, step:1, def:0 },
  fMirror:   { g:'fx',    label:'mirror · off / sides / top-bottom / quad', min:0, max:3, step:1, def:0 },
  fMosaic:   { g:'fx',    label:'mosaic',        min:0,   max:1,   step:0.01, def:0,   mod:true },
  fHalftone: { g:'fx',    label:'halftone print', min:0,  max:1,   step:0.01, def:0,   mod:true },
  fPoster:   { g:'fx',    label:'posterize',     min:0,   max:1,   step:0.01, def:0,   mod:true },
  fGlitch:   { g:'fx',    label:'VHS glitch',    min:0,   max:1,   step:0.01, def:0,   mod:true },
  fZoom:     { g:'fx',    label:'zoom tunnel · needs trails', min:0, max:1, step:0.01, def:0, mod:true },
  fStrobe:   { g:'fx',    label:'beat strobe',   min:0,   max:1,   step:0.01, def:0 },
  fGradMap:  { g:'fx',    label:'gradient map · palette', min:0, max:1, step:0.01, def:0, mod:true },
};

/* ---- Filters: one-tap combinations of the filter set. 'none' clears the set and puts back the
   standard finish values a filter had changed. Values not listed in a filter are zeroed (FX_KEYS) or left alone. ---- */
const FX_KEYS = ['fLiquid', 'fDisperse', 'fPrism', 'fIrid', 'fPsyche', 'fMelt', 'fShake', 'fKaleido', 'fMirror', 'fMosaic', 'fHalftone', 'fPoster', 'fGlitch', 'fZoom', 'fStrobe', 'fGradMap'];
const FX_STD = ['trails', 'bloom', 'chroma', 'grainFx', 'vignette', 'exposure'];
const FILTERS = [
  { n:'none',          set:{} },
  { n:'molten title',  set:{ fLiquid:.45, fLiqScale:2.2, fLiqSpeed:.35, fDisperse:.45, fPrism:.6, fIrid:.5, fPsyche:.3, fPsySpeed:.25, fShake:.45, bloom:.8, grainFx:.2, vignette:.5 } },
  { n:'liquid chrome', set:{ fLiquid:.3, fLiqScale:3, fLiqSpeed:.25, fDisperse:.3, fIrid:.8, fPrism:.35, bloom:.6, vignette:.45 } },
  { n:'acid melt',     set:{ fPsyche:.85, fPsySpeed:.6, fLiquid:.5, fLiqScale:2, fMelt:.6, trails:.85, fDisperse:.3, bloom:.5 } },
  { n:'prism bloom',   set:{ bloom:1.2, fPrism:1, fDisperse:.55, fIrid:.25 } },
  { n:'dream',         set:{ fPsyche:.4, fPsySpeed:.15, fLiquid:.2, fLiqScale:1.5, fMelt:.3, trails:.6, bloom:.9, fPrism:.4, grainFx:.25 } },
  { n:'kaleido',       set:{ fKaleido:6, fPrism:.5, bloom:.7, fDisperse:.25 } },
  { n:'riso print',    set:{ fHalftone:.85, fPoster:.45, fGradMap:.6, grainFx:.35, vignette:.2 } },
  { n:'vhs',           set:{ fGlitch:.7, chroma:.35, grainFx:.45, vignette:.55, fPoster:.15 } },
  { n:'tunnel',        set:{ fZoom:.7, trails:.9, bloom:.6, fPrism:.4 } },
  { n:'strobe',        set:{ fStrobe:.8, fMosaic:.25, bloom:.5, fShake:.3 } },
  { n:'mirror world',  set:{ fMirror:3, fLiquid:.25, fIrid:.4, bloom:.6 } },
];

const MATS = [
  { id:'sand',    name:'sand',         kind:'p', mat:0, ctl:['grain','jitter','settle'] },
  { id:'slime',   name:'slime',        kind:'f', mat:1, ctl:['thick','bead','flow','gloss','trans','ripple'] },
  { id:'metal',   name:'liquid metal', kind:'p', mat:0, ctl:['drops','dropSize','pool','loose','settle','jitter','envmix','gloss'] },
  { id:'glitter', name:'glitter',      kind:'p', mat:0, ctl:['grain','sparkle','glow'] },
  { id:'light',   name:'light',        kind:'f', mat:4, ctl:['thick','glow','flow'] },
  { id:'liquid',  name:'water',        kind:'f', mat:5, ctl:['ripple','rings','splash','splashSize','flow','gloss','prism','envmix','glow'] },
  { id:'disco',   name:'mirror glass', kind:'p', mat:0, ctl:['fine','shards','tileSize','shardy','loose','spin','flip','rock','envmix','jitter','settle'] },
  { id:'bugs',    name:'bugs',         kind:'p', mat:0, ctl:['bdrops','bsize','bcrawl','bwander','bloose','bgather','settle','jitter','bwob','gloss','prism','envmix'] },
  { id:'quartz',  name:'quartz',       kind:'f', mat:6, ctl:['cSize','cDens','spread','thick','prism','gloss','envmix','flow'] },
  { id:'soap',    name:'soap film',    kind:'f', mat:7, ctl:['bubSize','pop','prism','glow','gloss','flow','envmix'] },
];
const SHAPES = ['square','circle','n-fold'];
// pattern families per plate shape (index = u_fam in the shader)
const FAMS = [['classic','wavy','grid','organic'], ['bessel','wobble','organic'], ['single','double']];
const DENSITY = [{n:'64k',s:256},{n:'147k',s:384},{n:'262k',s:512},{n:'590k',s:768}];
const COLMODES = ['field','distance','position','solid'];
const SCALES = [{n:'1×',v:1},{n:'¾',v:0.75},{n:'½',v:0.5}];
const RATIOS = [{n:'16:9',w:16,h:9},{n:'9:16',w:9,h:16},{n:'1:1',w:1,h:1},{n:'4:5',w:4,h:5}];
const OUTRES = [{n:'screen',v:0},{n:'1080',v:1080},{n:'2160 · 4K',v:2160}];   // short side in px

const P = {};   // base values (what the sliders show)
const V = {};   // modulated values (what the renderer uses this frame)
for (const k in PARAMS) { P[k] = PARAMS[k].def; V[k] = PARAMS[k].def; }
const S = {     // discrete state
  shape: 0, mat: 4, density: 1, colMode: 0, scale: 1, paused: false,
  palette: ['#07080a', '#c9b79c', '#8f9ba6', '#b4764d', '#fff1de'],
  selSwatch: 1, ratio: 0, outRes: 1, fill: 1, fam: 0,
  locks: [false, false, false, false, false],        // palette swatch locks
  lockMat: false, lockPal: false, lockPlate: false, lockRoute: false,
  evolve: 0, evolveScope: 0,                        // 0 off; scope 0 colour, 1 colour+plate, 2 everything
  filter: 0,                                        // index into FILTERS (which chip is lit)
  recLen: 0,                                        // recording length: index into REC_LENS (manual, 30 s, 1 min, 3 min)
  bdMotion: 1,                                      // backdrop code: 0 calm, 1 lively
  overlay: 1,                                       // png overlay on/off (the png itself is per ratio, loaded in the out tab, never saved)
  ss: 0,                                            // png export smoothing: 0 standard, 1 = render at 2x and downsample (cleaner when another app rescales it)
  recCodec: 0,                                      // video codec: 0 mp4 (h.264), 1 webm (vp9)
};
const SWATCH_NAMES = ['plate / background', 'colour 1', 'colour 2', 'colour 3', 'highlight'];

/* ---- Send features (written by audio.js, read by the mod matrix) ---- */
const F = { level:0, sub:0, bass:0, mid:0, high:0, air:0, pitch:0, centroid:0, flux:0, beat:0, groove:0, lfo1:0, lfo2:0, peakHz:0 };
const SOURCES = [
  ['level','level'],['sub','sub'],['bass','bass'],['mid','mids'],['high','highs'],['air','air'],
  ['pitch','pitch'],['centroid','brightness'],['flux','flux'],['beat','beat'],['groove','groove'],['lfo1','lfo 1'],['lfo2','lfo 2'],
];
// default routing: pitch walks the modes, kick throws the grains, low end drives vibration
let MODS = [
  { src:'pitch',  dst:'modeN',   amt: 0.55 },
  { src:'pitch',  dst:'modeM',   amt: 0.8 },
  { src:'bass',   dst:'amp',     amt: 0.5 },
  { src:'beat',   dst:'jitter',  amt: 0.6 },
  { src:'high',   dst:'glow',    amt: 0.2 },
  { src:'mid',    dst:'warp',    amt: 0.12 },
];
const MOD_RANGE = {};   // filled in by registry walk
for (const k in PARAMS) if (PARAMS[k].mod) MOD_RANGE[k] = PARAMS[k].max - PARAMS[k].min;
const MODVAL = [];      // last pushed value per route, for the meters

/* ---- Pattern seed: what makes two 'organic' plates different. Re-rolled by 'reseed'. ---- */
const PAT = { sgn: -1, wb: 2, ph1: 0.7, ph2: 2.1, mix: [] };
function reseedPattern() {
  const rr = (a, b) => a + Math.random() * (b - a), pk = (a) => a[Math.floor(Math.random() * a.length)];
  const sym = Math.random() < 0.5;      // even offsets keep the mirror symmetry of a centre-driven plate
  PAT.sgn = pk([-1, 1]); PAT.wb = rr(0.8, 3); PAT.ph1 = rr(0, 6.28); PAT.ph2 = rr(0, 6.28);
  PAT.mix = [];
  for (let i = 0; i < 6; i++) PAT.mix.push({
    dn: sym ? pk([-2, 0, 0, 2]) : pk([-2, -1, -1, 0, 1, 1, 2]), dm: sym ? pk([-2, 0, 0, 2]) : pk([-2, -1, 0, 0, 1, 2]),
    amp: rr(0.35, 1), ph: rr(-1, 1) });
}
reseedPattern();

/* ---- Plate dynamics: spring on the mode numbers, so lines glide and overshoot ---- */
const splashes = [];             // live splash events (water): {x, y, t0, amp, size, seed}
let splashCool = 0, idleSplash = 0.4, lastBeatV = 0;
const plate = { n: P.modeN, m: P.modeM, vn: 0, vm: 0, rot: 0, phase: 0, time: 0, sweep: 0, hueAcc: 0, warpT: 0, slopeX: 0, slopeY: 0 };

/* ---- Colour helpers ---- */
function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
function rgbToHex(r, g, b) { return '#' + [r, g, b].map(v => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join(''); }
function hsvToRgb(h, s, v) { const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)]; }
function rgbToHsv(r, g, b) { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d) { if (mx === r) h = ((g - b) / d + 6) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; } return [h, mx ? d / mx : 0, mx]; }

/* ---- 3×3 matrix (column-major, as GLSL wants) ---- */
function mat3Inv(m) {
  const [a, b, c, d, e, f, g, h, i] = m;   // column-major: m[col*3+row]
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C || 1e-9, id = 1 / det;
  return [A * id, (c * h - b * i) * id, (b * f - c * e) * id,
          B * id, (a * i - c * g) * id, (c * d - a * f) * id,
          C * id, (b * g - a * h) * id, (a * e - b * d) * id];
}
/* plate (x,y,1) -> clip (x*w,y*w,w). Rotation about z, then tilt about x, then perspective. */
function plateMatrix(rotRad, tiltRad, zoom, aspect, fill) {
  const D = 3.2, Fo = (fill ? 1.0 : 0.78 * Math.min(1, aspect)) * D * zoom, c = Math.cos(rotRad), s = Math.sin(rotRad), ct = Math.cos(tiltRad), st = Math.sin(tiltRad);
  // rows: sx, sy, w   (applied to [x y 1])
  const r1 = [Fo * c / aspect, -Fo * s / aspect, 0];
  const r2 = [Fo * ct * s, Fo * ct * c, 0];
  const r3 = [st * s, st * c, D];
  // column-major pack
  return [r1[0], r2[0], r3[0], r1[1], r2[1], r3[1], r1[2], r2[2], r3[2]];
}
/* ---- Shaders ------------------------------------------------ */
const GLSL_HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
`;
// The plate itself. Everything (particles and surfaces) reads the same field.
const GLSL_FIELD = `
uniform int u_shape, u_fam, u_nmix;
uniform float u_n, u_m, u_edge, u_harm, u_symN, u_wtime, u_warp, u_wscale, u_sgn, u_wa, u_wb, u_ph1, u_ph2, u_R, u_fill;
uniform vec2 u_ext, u_ms;          // plate half-extents; per-axis mode scale (keeps cells square when the plate fills a wide/tall frame)
uniform vec4 u_mix[6];             // organic patterns: (d-n, d-m, amplitude, phase/sign)
const float PI = 3.14159265;
float sqt(float a, float b, vec2 q, float e){ return cos(a*u_ms.x*PI*q.x - e)*cos(b*u_ms.y*PI*q.y - e); }
float circm(float nn, float kr, float r, float th, float e){
  float x = max(kr*r, 0.9);
  float env = clamp(x/(0.55*nn + 1.1), 0., 1.); env = env*env*(3. - 2.*env);   // J_n(0)=0: fade the centre for higher orders
  return cos(x - nn*PI*0.5 - PI*0.25 + e)*cos(nn*th)*1.5/sqrt(x)*env;
}
float krOf(float nn, float m){ return (m*0.3 + nn*0.5 + 0.25)*PI; }
float circmix(float x, float m, float r, float th, float e){
  float a = floor(x), t = x - a;
  return mix(circm(a, krOf(a, m), r, th, e), circm(a + 1., krOf(a + 1., m), r, th, e), t);
}
float ringm(float k, vec2 p, float ph){
  float s = 0.;
  for (int i = 0; i < 12; i++){ if (float(i) >= u_symN) break; float a = float(i)*PI/u_symN; s += cos(k*dot(vec2(cos(a), sin(a)), p) + ph); }
  return s*1.6/u_symN;
}
vec2 warpP(vec2 p){
  if (u_warp <= 0.) return p;
  float t = u_wtime, s = u_wscale;
  return p + u_warp*0.12*vec2(sin(p.y*s + t*1.3) + 0.5*sin(p.x*s*1.7 - t), sin(p.x*s*1.1 - t*0.9) + 0.5*sin(p.y*s*1.9 + t*1.1));
}
float field(vec2 p){
  p = warpP(p);
  float f, e = u_edge*1.5708;
  if (u_shape == 0){
    vec2 q = (p/u_ext + 1.)*.5;
    float n = u_n, m = u_m;
    if (u_fam == 0){                                   // classic: the symmetric / antisymmetric pair of cosine products
      f = .5*(sqt(n, m, q, e) + u_sgn*sqt(m, n, q, e));
      if (u_harm > 0.) f += u_harm*.35*(sqt(n + 2., m + 1., q, e) + u_sgn*sqt(m + 1., n + 2., q, e));
    } else if (u_fam == 1){                            // wavy parallel lines
      f = cos(m*u_ms.y*PI*q.y - e + u_wa*sin(n*u_ms.x*PI*q.x + u_ph1));
      if (u_harm > 0.) f += u_harm*.5*cos((m + 2.)*u_ms.y*PI*q.y + u_wa*sin((n + 1.)*u_ms.x*PI*q.x + u_ph2));
    } else if (u_fam == 2){                            // wavy grid: two families of lines crossing
      float A = cos(m*u_ms.y*PI*q.y + u_wa*sin(n*.5*u_ms.x*PI*q.x + u_ph1));
      float B = cos(n*u_ms.x*PI*q.x + u_wb*sin(m*.5*u_ms.y*PI*q.y + u_ph2));
      f = A*B;
    } else {                                           // organic: several nearby modes superposed
      float s = 0., w = 0.;
      for (int i = 0; i < 6; i++){
        if (i >= u_nmix) break;
        vec4 t = u_mix[i];
        float ni = max(.5, n + t.x), mi = max(.5, m + t.y);
        s += t.z*.5*(sqt(ni, mi, q, e) + (t.w > 0. ? 1. : -1.)*sqt(mi, ni, q, e)); w += t.z*t.z;
      }
      f = s/sqrt(w);
    }
  } else if (u_shape == 1){
    p /= u_R;
    float r = length(p), th = atan(p.y, p.x);
    if (u_fam == 0){                                   // bessel: spokes + rings
      f = circmix(u_n, u_m, r, th, e);
    } else if (u_fam == 1){                            // rings that wobble
      float nn = max(2., u_n);
      float a = floor(nn), t = nn - a;
      float wob = mix(circm(a, krOf(a, u_m*.5), r, th, e), circm(a + 1., krOf(a + 1., u_m*.5), r, th, e), t);
      f = circm(0., krOf(0., u_m), r, th, e) + .35*u_wa*wob;
    } else {                                           // organic
      float s = 0., w = 0.;
      for (int i = 0; i < 6; i++){
        if (i >= u_nmix) break;
        vec4 t = u_mix[i];
        s += t.z*circmix(max(0., u_n + t.x), u_m + t.y, r, th + t.w, e); w += t.z*t.z;
      }
      f = s/sqrt(w);
    }
    if (u_harm > 0.) f += u_harm*.6*circmix(u_n + 2., u_m, r, th, e);
  } else {
    p /= u_R;
    float k1 = u_m*1.7, k2 = u_n*1.7;
    vec2 p2 = p;
    if (u_fam == 1){ float c = cos(u_ph1), sn = sin(u_ph1); p2 = vec2(c*p.x - sn*p.y, sn*p.x + c*p.y); }
    f = .5*(ringm(k1, p, e*2.) + ringm(k2, p2, 0.));
    if (u_harm > 0.) f += u_harm*.4*ringm((u_m + u_n)*1.7, p, 1.);
  }
  return f;
}
vec3 fieldG(vec2 p){
  float e = 0.003;
  float f0 = field(p);
  float fx = field(p + vec2(e, 0.)) - field(p - vec2(e, 0.));
  float fy = field(p + vec2(0., e)) - field(p - vec2(0., e));
  return vec3(f0, fx/(2.*e), fy/(2.*e));
}
float maskSd(vec2 p){ if (u_fill > .5) return -1000.; return u_shape == 0 ? max(abs(p.x) - u_ext.x, abs(p.y) - u_ext.y) : length(p) - u_R; }
float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
`;

const VS_FULL = GLSL_HEAD + `
out vec2 v_uv;
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); v_uv = p; gl_Position = vec4(p*2. - 1., 0., 1.); }`;

/* Particle physics: grains slide down the gradient of f² toward the nodal lines;
   they're thrown about in proportion to |f| (the plate is moving most at antinodes). */
const FS_UPDATE = GLSL_HEAD + GLSL_FIELD + `
uniform sampler2D u_state, u_orient;     // u_orient: (angle, spin, hop timer, rock phase) per piece — used by the mirror tiles
uniform float u_dt, u_amp, u_jit, u_settle, u_seed, u_loose, u_massK, u_seek, u_bug, u_crawl, u_wander, u_time;
uniform float u_disco, u_spin, u_flip, u_beat, u_hop;
uniform vec2 u_grav;
uniform vec4 u_ptr;
layout(location = 0) out vec4 o;
layout(location = 1) out vec4 o2;
// smooth value noise, and a drifting curl field from it (divergence-free: it stirs without bunching things up)
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p), u = f*f*(3. - 2.*f);
  return mix(mix(hash21(i), hash21(i + vec2(1., 0.)), u.x), mix(hash21(i + vec2(0., 1.)), hash21(i + vec2(1., 1.)), u.x), u.y);
}
float swirlN(vec2 p, float t){ return vnoise(p*2.2 + vec2(t*.13, -t*.11)) + .5*vnoise(p*4.7 - vec2(t*.17, t*.07)); }
vec2 curlN(vec2 p, float t){
  float e = .04;
  vec2 c = vec2(swirlN(p + vec2(0., e), t) - swirlN(p - vec2(0., e), t), -(swirlN(p + vec2(e, 0.), t) - swirlN(p - vec2(e, 0.), t)))/(2.*e);
  return c/max(1., length(c));
}
void main(){
  ivec2 id = ivec2(gl_FragCoord.xy);
  vec4 s = texelFetch(u_state, id, 0);
  vec2 p = s.xy, v = s.zw;
  vec3 g = fieldG(p);
  float gg = dot(g.yz, g.yz);
  float k = min(0.0015*u_settle, 0.8/(gg + 1.))*u_dt*60.;
  vec2 step_ = -g.x*g.yz*k*u_seek;                 // seek +1: down the slope to the nodal lines; -1: up it to the antinodes (the middle of each cell)
  vec2 rnd = vec2(hash21(gl_FragCoord.xy + u_seed), hash21(gl_FragCoord.yx*1.7 + u_seed*1.3)) - .5;
  float kick = u_jit*u_amp*clamp(abs(g.x), 0., 1.2);
  if (u_bug > .5){
    // Bugs are alive: they crawl. Herded onto the lines by the plate, they keep walking along them in streams, wander on
    // smooth noise (never white noise: that reads as twitching) and are stirred by a slow curl field. A beat scatters them.
    float rn = hash21(vec2(float(id.x), float(id.y)) + 0.5);
    float rm = hash21(vec2(float(id.y), float(id.x))*1.3 + 7.1);          // the same seed the sprite uses for size
    float glen = sqrt(gg);
    vec2 nrm = g.yz/(glen + 1e-5), tng = vec2(-nrm.y, nrm.x);           // tangent: along the lines of equal f, so along the nodal line itself
    float sd = dot(tng, v), dirS = abs(sd) > 1e-7 ? sign(sd) : (rn < .5 ? -1. : 1.);   // keep going the way it already walks
    float onLine = 1. - smoothstep(.15, .9, abs(g.x));                  // out in a cell it circles loosely; on a line it follows it
    float tw = smoothstep(.02, .3, glen);                               // at a crossing there is no single line: it wanders and picks a branch
    vec2 wn = vec2(vnoise(vec2(rn*97.1, u_time*.8)), vnoise(vec2(rn*53.7 + 11., u_time*.8)))*2. - 1.;
    float spd = u_crawl*.3*mix(1.25, .55, rm*rm*rm)*(.55 + .9*vnoise(vec2(rn*41.3, u_time*.45)));   // plate units/s: small ones scurry, big ones lumber; all pause and surge
    vec2 dir = tng*dirS*tw*mix(.35, 1., onLine) + (curlN(p, u_time)*.6 + wn*.8)*u_wander;
    vec2 tgt = dir*spd*u_dt + step_ + wn*kick*.004*u_dt*60. + rnd*u_hop*.006*u_dt*60. + u_grav*0.0008*u_dt*60.;   // a beat makes them skitter
    v = mix(tgt, v, u_loose*mix(.86, .975, rm*rm));                    // inertia: a big bug carries its momentum round the bends
  } else {
  step_ += rnd*kick*0.05*u_dt*60.*(0.4 + 0.6*clamp(kick, 0., 1.));
  // dance: every grain hops on the beat, wherever it sits (the kick above barely moves grains already on a nodal line),
  // then the plate pulls it back. Bigger grains hop less.
  float hm = 1. - .5*hash21(vec2(float(id.y), float(id.x))*1.3 + 7.1);
  step_ += rnd*u_hop*hm*.016*u_dt*60.;
  if (u_loose > .001){
    // loose: the gradient flow acts as a force on a damped mass, so pieces carry momentum, overshoot the lines and settle slowly
    // mass: a big bead keeps its momentum and rolls on (same size distribution as the sprite); small ones stop quickly
    float rm = hash21(vec2(float(id.y), float(id.x))*1.3 + 7.1);
    float dmp = u_loose*mix(.93, mix(.86, .975, rm*rm), u_massK);
    v = v*dmp + (step_ + u_grav*0.0008*u_dt*60.)*(1. - dmp);
  } else {
    v = v*0.9 + u_grav*0.0008*u_dt*60.;
  }
  }
  if (u_ptr.z > 0.){
    vec2 d = p - u_ptr.xy; float L = length(d);
    if (L < u_ptr.w){ float w = 1. - L/u_ptr.w; v += (d/(L + 1e-4))*u_ptr.z*w*0.02 + rnd*u_ptr.z*w*0.04; }
  }
  if (u_loose > .001 || u_bug > .5) p += v; else p += step_ + v;
  if (u_fill > .5){
    // an infinite plate: leaving the frame means coming back as the mirror image (the pattern is mirror-symmetric across its edges),
    // so pieces bounce with no loss and never pile up against a wall
    if (u_shape == 0){
      if (abs(p.x) > u_ext.x){ p.x = sign(p.x)*(2.*u_ext.x - abs(p.x)); v.x = -v.x; }
      if (abs(p.y) > u_ext.y){ p.y = sign(p.y)*(2.*u_ext.y - abs(p.y)); v.y = -v.y; }
      p = clamp(p, -u_ext, u_ext);
    } else {
      float r = length(p);
      if (r > u_R){ vec2 nr = p/r; p = nr*max(2.*u_R - r, 0.); v -= 2.*dot(v, nr)*nr; }
    }
  } else if (u_shape == 0){
    if (abs(p.x) > u_ext.x){ p.x = sign(p.x)*u_ext.x; v.x *= -0.3; }
    if (abs(p.y) > u_ext.y){ p.y = sign(p.y)*u_ext.y; v.y *= -0.3; }
  } else {
    float r = length(p); if (r > u_R){ p *= u_R/r; v *= 0.3; }
  }
  vec4 ori = texelFetch(u_orient, id, 0);
  if (u_disco > .5){
    // A mirror tile is a rigid body. It turns as it skids (it drags on an off-centre point), squares up to the line once it comes to rest
    // there, rocks on its own rhythm, and a beat can throw it up so it hops, turns and lands.
    float rn = hash21(vec2(float(id.x), float(id.y)) + 0.5);
    float h1 = hash21(vec2(rn*17.3, 3.1)), h2 = hash21(vec2(rn*5.9, 8.7));
    float sp = length(v)/max(u_dt, 1e-3);                                 // plate units per second
    float glen = length(g.yz); vec2 tng = vec2(-g.z, g.y)/(glen + 1e-5);
    float rest = (1. - smoothstep(.1, .6, abs(g.x)))*smoothstep(.02, .3, glen)*(1. - smoothstep(.03, .3, sp));
    float w = ori.y;
    w += (h1*2. - 1.)*sp*u_spin*40.*u_dt;
    w += -sin(4.*(ori.x - atan(tng.y, tng.x) - (h2 - .5)*.35))*16.*rest*u_dt;   // sin 4x: any of the four edges may lie along the line; each lands a little askew
    w *= exp(-u_dt*(2.5 + 7.*rest));                                      // friction, more of it once settled
    float z = max(ori.z - u_dt*2.2, 0.);                                  // hop timer: 1 at take-off, 0 when landed
    if (u_beat > .7 && z < .05 && hash21(vec2(rn*31.7, floor(u_time*10.))) < u_flip*.14*(.3 + .7*clamp(abs(g.x)*2., 0., 1.))){
      z = 1.; w += (h2 - .5)*30.; v += (vec2(h1, h2) - .5)*.004;          // the antinodes throw hardest
    }
    ori = vec4(mod(ori.x + w*u_dt, 6.2832), w, z, ori.w + u_dt*(3.8 + 9.*h2));
  }
  o = vec4(p, v); o2 = ori;
}`;

/* Material atlas, baked in Blender 4.5 (Cycles) by blender/bake_matcaps.py.
   Tiles (4x2): chrome-dark, slime, water, sand / glitter flake, satin plate, chrome-light, satin silver. */
const MATCAP_URL = 'data:image/jpeg;base64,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';
/* ---- Material shaders. Surfaces are shaded from the Blender-baked atlas (matcaps);
   normals are analytic (no screen-space derivatives), so nothing is quantised to pixels. ---- */
const GLSL_MC = `
uniform sampler2D u_mc;
uniform float u_rot, u_tilt, u_envmix;
vec3 mcap(int t, vec3 n){
  vec2 uv = n.xy; float l = length(uv); if (l > 0.97) uv *= 0.97/l;
  uv = uv*0.5 + 0.5;
  vec2 o = vec2(float(t - 4*(t/4)), float(1 - t/4));
  return textureLod(u_mc, (o + uv)/vec2(4., 2.), 0.).rgb;
}
// chrome: dark cinematic strips <-> pale studio with black flags (envmix); low gloss falls back to satin silver
vec3 chromeEnv(vec3 n, float gloss){
  vec3 sharp = mix(mcap(0, n), mcap(6, n), u_envmix);
  return mix(mcap(7, n), sharp, smoothstep(0., .55, gloss));
}
// Schlick's Fresnel: how much a surface reflects at this angle (c = cosine between normal and view), F0 = reflectance head-on
float schlick(float c, float F0){ return F0 + (1. - F0)*pow(1. - clamp(c, 0., 1.), 5.); }
// A softbox seen in a surface: the view ray reflected by normal n, compared with a rectangle that sits 'off' along direction L.
// inn / out are the half-sizes where it starts to fade and where it ends; roughness widens the fade and dims it a little (energy spreads out).
float softbox(vec3 n, vec2 L, float off, vec2 inn, vec2 out_, float rough){
  vec3 rv = vec3(2.*n.z*n.xy, 2.*n.z*n.z - 1.);
  vec2 wc = rv.xy - L*off, wr = vec2(dot(wc, L), dot(wc, vec2(-L.y, L.x)));
  float s = rough*.2;
  return (1. - smoothstep(inn.x, out_.x + s, abs(wr.x)))*(1. - smoothstep(inn.y, out_.y + s, abs(wr.y)))/(1. + rough*1.2);
}
vec3 tiltN(vec3 n){ float c = cos(u_tilt), s = sin(u_tilt); return normalize(vec3(n.x, n.y*c + n.z*s, -n.y*s + n.z*c)); }
vec2 rotv(vec2 v){ float c = cos(u_rot), s = sin(u_rot); return vec2(c*v.x - s*v.y, s*v.x + c*v.y); }
vec2 rotvi(vec2 v){ float c = cos(u_rot), s = sin(u_rot); return vec2(c*v.x + s*v.y, -s*v.x + c*v.y); }
float luma(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
float hsh21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
`;

const VS_PARTICLE = GLSL_HEAD + GLSL_FIELD + `
uniform sampler2D u_state, u_orient;
uniform int u_S, u_kind;     // kind 0 sand, 1 glitter
uniform mat3 u_Hinv;
uniform float u_psz, u_sparkle, u_phase, u_rock, u_bwob, u_dtv, u_fine;
uniform vec3 u_pal[5];
out vec3 v_alb; out float v_a, v_k, v_lit, v_th; out vec2 v_rn, v_tilt;
void main(){
  ivec2 id = ivec2(gl_VertexID % u_S, gl_VertexID / u_S);
  vec4 s = texelFetch(u_state, id, 0);
  vec3 h = u_Hinv*vec3(s.xy, 1.);
  gl_Position = vec4(h.xy/h.z, 0., 1.);
  float rn = hash21(vec2(float(id.x), float(id.y)) + 0.5);
  float rn2 = hash21(vec2(float(id.y), float(id.x))*1.3 + 7.1);
  float settled = 1. - smoothstep(0., 0.25, abs(field(s.xy)));
  float persp = 3.2/h.z;
  vec3 base = rn < .34 ? u_pal[1] : (rn < .67 ? u_pal[2] : u_pal[3]);
  v_rn = vec2(rn, rn2); v_k = float(u_kind); v_tilt = vec2(0.); v_th = 0.;
  if (u_kind == 0){
    v_alb = base*(0.72 + 0.5*rn2); v_a = mix(0.45, 0.97, settled); v_lit = 1.;
    gl_PointSize = u_psz*persp*(0.8 + 0.5*rn2)*1.25;     // the sprite is 1.25x the grain so its contact shadow fits
  } else if (u_kind == 1){
    v_alb = mix(base, vec3(1.), 0.25); v_a = 1.; v_lit = 0.3 + 0.7*settled;
    gl_PointSize = u_psz*persp*(1.0 + rn2*1.4 + u_sparkle*0.8);
  } else if (u_kind == 2){                             // chrome droplets: mostly small, a few fat ones
    v_alb = mix(vec3(1.), base, .12); v_a = 1.; v_lit = 1.;
    gl_PointSize = u_psz*persp*(.5 + 6.5*rn2*rn2*rn2)*1.35;   // a spread from fine beads to fat pearls; the sprite is 1.35x the bead so its shadow fits
  } else if (u_kind == 5){                             // bugs: organic bodies, fine to very large, stretched along their own motion
    float spd = length(s.zw);
    float h5 = hash21(vec2(rn2*13.1, rn*2.9));
    float big = smoothstep(.06, .5, rn2*rn2*rn2);                      // fine ones stay near-round; only bigger ones stretch and tail
    float mv = min(spd/max(u_dtv, 1e-3)*4., 1.);                       // 0 resting .. 1 crawling briskly (per second, so the frame rate doesn't change the look)
    float stretch = min(1. + (.9*h5*h5 + .45*mv)*(.08 + .92*big), 2.1);   // motion lengthens a body a little; the lobes still have to read
    // a crawl is a slow peristaltic pulse: the body lengthens and gathers itself, faster for small bugs, stronger when moving
    stretch = clamp(stretch*(1. + .14*u_bwob*sin(u_phase*mix(.55, .3, big)*(.8 + .4*rn) + rn*6.2832)*(.35 + .65*mv)), .8, 2.4);
    float ang = spd > 1e-6 ? atan(s.w, s.z) : rn*6.2832;               // the motion is smooth now, so even a slow bug's heading is steady
    v_tilt = vec2(cos(ang), sin(ang));
    v_a = stretch; v_alb = mix(vec3(1.), base, .22); v_lit = rn2*rn2*rn2;
    gl_PointSize = min(u_psz*persp*(.4 + 10.5*rn2*rn2*rn2)*1.72*max(1., .55*stretch + .45), 480.);     // the sprite grows with the stretch so a long blob still fits
  } else {                                             // mirrored glass tiles
    // a tile's lean: a random propping that turns with the tile (most lie nearly flat), its own rocking — each tile on its own rhythm,
    // hardest where the plate moves most — the plate's slope under it, its skid, and a hop when a beat throws it
    vec4 ori = texelFetch(u_orient, id, 0);
    float hop = sin(clamp(ori.z, 0., 1.)*3.1416);
    float lean = .04 + .45*rn2*rn2, la = rn*6.2832 + ori.x;
    vec3 gs = fieldG(s.xy);
    float shake = u_rock*(.05 + .3*clamp(abs(gs.x), 0., 1.));
    v_tilt = lean*vec2(cos(la), sin(la)) + shake*vec2(sin(ori.w), sin(ori.w*1.37 + rn*6.2832)) - gs.yz*sin(ori.w)*u_rock*.002 - s.zw*9.
           + hop*.9*vec2(cos(rn2*40.), sin(rn2*40.));
    // confetti: tiny foil pieces flutter, each on its own rhythm, so they flash in turn as they catch the lamps; a hop tumbles them
    v_tilt += u_fine*(.5*vec2(sin(u_phase*(.3 + .5*rn) + rn2*6.2832), sin(u_phase*(.25 + .45*rn2) + rn*6.2832)) + hop*.8*vec2(cos(rn*40.), sin(rn*40.)));
    v_alb = base; v_a = hop; v_lit = 1.; v_th = ori.x;
    gl_PointSize = u_psz*persp*(.85 + .35*hash21(vec2(rn*3.1, rn2*5.7)))*2.5*(1. + .25*hop);   // a tile is ~0.4 of its sprite; the rest holds the edge face and shadow
  }
}`;

const FS_PARTICLE = GLSL_HEAD + GLSL_MC + `
in vec3 v_alb; in float v_a, v_k, v_lit, v_th; in vec2 v_rn, v_tilt;
uniform float u_time, u_sparkle, u_glow, u_gloss, u_pnorm, u_prism, u_psz, u_bwob, u_shard, u_fine, u_phase;
uniform int u_pass;          // mirror tiles draw in two passes: 0 every shadow, then 1 every tile, so a pile reads as a stack
uniform vec3 u_pal[5];
uniform sampler2D u_dens;    // liquid metal: the pooling density buffer (u_pthr <= 0 means no pooling)
uniform vec2 u_dinv;         // 1 / screen size, to look the buffer up from a fragment
uniform float u_pthr;
vec3 rampP(float t){
  t = fract(t)*3.;
  if (t < 1.) return mix(u_pal[1], u_pal[2], smoothstep(0., 1., t));
  if (t < 2.) return mix(u_pal[2], u_pal[3], smoothstep(0., 1., t - 1.));
  return mix(u_pal[3], u_pal[1], smoothstep(0., 1., t - 2.));
}
vec2 planeAB(vec2 q, vec3 n, vec3 ax, vec3 bx){ vec3 P = vec3(q, -(n.x*q.x + n.y*q.y)/n.z); return vec2(dot(P, ax), dot(P, bx)); }
// What a mirror sees. Lying flat it shows the dark room above the plate; tipped, it catches one of the lights hung around it —
// a white key and three lamps in the palette colours — so a field of tiles is mostly dark glass with flashes moving through it.
vec3 mirrorEnv(vec3 nn){
  vec3 nt = tiltN(nn);
  vec3 r = vec3(2.*nt.z*nt.xy, 2.*nt.z*nt.z - 1.);                     // the view ray, reflected
  float pl = luma(u_pal[0]);
  vec3 col = mix(u_pal[0]*mix(.5, .28, smoothstep(.2, .7, pl)) + .015, vec3(.16, .17, .18)*mix(1., .55, pl), smoothstep(.95, .3, r.z))*(.6 + 1.2*u_envmix);   // a light plate still has a darker room above it: mirrors must keep their contrast
  for (int i = 0; i < 4; i++){
    float a = float(i)*1.5708 + .6, el = i == 0 ? .78 : .62 + .1*float(i), se = sqrt(1. - el*el);
    float c = dot(r, vec3(cos(a)*se, sin(a)*se, el));
    vec3 lc = i == 0 ? vec3(1., .97, .93)*1.6 : mix(u_pal[i], vec3(1.), .25)*1.25;
    col += lc*(smoothstep(.976, .99, c) + .25*smoothstep(.86, .985, c));  // a crisp lamp and its soft halo
  }
  col = mix(col, chromeEnv(nt, 1.), .14 + .18*u_envmix);              // a little of the baked studio for richness
  return col*vec3(.93, .98, .96);                                       // mirror glass is faintly green
}
// A tile's outline: five half-planes. As a rectangle the fifth cuts nothing; toward 'shards' they swing and pull in to an irregular
// broken piece. Returns the inset distance (> 0 inside) and the outward normal of the nearest edge.
float shapeE(vec2 q, float hx, float hy, float rn, float rn2, out vec2 en){
  float e = 1e5; en = vec2(1., 0.);
  for (int i = 0; i < 5; i++){
    float fi = float(i);
    float aR = i == 4 ? .785 : fi*1.5708, oR = i == 4 ? 2. : ((i == 1 || i == 3) ? hy : hx);
    float aS = (fi + (hsh21(vec2(rn*13.1 + fi, rn2*7.7)) - .5)*.7)*1.2566, oS = (.18 + .2*hsh21(vec2(rn2*5.3 + fi, rn*3.9)))*1.15;
    float a = mix(aR, aS, u_shard), off = mix(oR, oS, u_shard);
    vec2 nr = vec2(cos(a), sin(a));
    float di = off - dot(q, nr);
    if (di < e){ e = di; en = nr; }
  }
  return e;
}
out vec4 o;
void main(){
  vec2 c = gl_PointCoord*2. - 1.; c.y = -c.y;
  float r2 = dot(c, c);
  if (v_k > 3.5){
    // A bug: an organic body of black lacquer. A smooth, lopsided outline (more irregular as it gets bigger) that slowly reshapes itself,
    // stretched along its own motion with a teardrop tail, and thinner as it stretches (it keeps its volume).
    float stretch = v_a, ek = max(1., .55*stretch + .45), rb = .58/ek;
    vec2 q0 = c/rb;
    vec2 dirS = rotv(v_tilt), perp = vec2(-dirS.y, dirS.x);
    vec2 L = normalize(vec2(-.5, .7));
    float amp = (.28 + v_lit*1.6)*(.75 + .5*u_bwob);                             // bigger blobs are more irregular; wobble makes them lumpier
    float h3 = hsh21(vec2(v_rn.x*17.3, v_rn.y*3.1)), h4 = hsh21(vec2(v_rn.y*11.7, v_rn.x*5.3)), h5 = hsh21(vec2(v_rn.x*7.9 + 1.7, v_rn.y*19.1));
    float tt = u_time*(.25 + .45*h4)*u_bwob;                                     // the lobes drift round the body: it never holds one shape
    // outline radius as a function of angle; Q in blob units; gives r/edge (< 1 inside) and the position normalised by the edge
    #define DROPD(Q, OUTD, OUTQ) { vec2 qq = vec2(dot(Q, dirS), dot(Q, perp)); qq.x /= stretch; qq.y *= pow(stretch, .15); float rr = length(qq), th = atan(qq.y, qq.x); \
      float ed = 1. + amp*(.11*h5*sin(th + 6.28*h4 + tt) + .20*h3*sin(2.*th + 6.28*h4 - tt*.7) + .16*h4*sin(3.*th + 6.28*h5 + tt*.5) + .07*h5*sin(4.*th + 6.28*h3 - tt*.3)); \
      ed += .42*clamp(stretch - 1., 0., 1.5)*max(0., -cos(th))*exp(-pow(sin(th)*1.5, 2.)); ed = max(ed, .4); OUTD = rr/ed; OUTQ = qq/ed; }
    float d; vec2 nq;
    DROPD(q0, d, nq)
    // two shadows: a tight dark contact right under the body, and a soft cast shadow thrown away from the light
    float dc, ds; vec2 dq;
    DROPD(q0 - vec2(.08, -.11), dc, dq)
    DROPD(q0 - vec2(.24, -.33)*(.8 + .2*stretch), ds, dq)
    float sh = max((1. - smoothstep(.92, 1.14, dc))*.62, (1. - smoothstep(.25, 1.3, ds))*.4);
    if (d <= 1.){
      float rr = length(nq);
      // a convex dome with a couple of soft swells drifting over it, like a skin over something moving underneath
      vec2 nl = vec2(nq.x/stretch, nq.y)*.95;
      nl += .11*(.4 + .6*u_bwob)*vec2(sin(nq.x*3.1 + h3*6.28 + tt*.8), sin(nq.y*2.7 + h5*6.28 - tt*.6))*(1. - rr);
      vec3 n = normalize(vec3(dirS*nl.x + perp*nl.y, sqrt(max(1. - dot(nl, nl), .04))));
      float fres = schlick(n.z, .04);
      vec3 env = chromeEnv(tiltN(n), 1.);
      vec3 shell = vec3(.012) + v_alb*.02;                                                // black lacquer whatever the ground colour
      vec3 irid = rampP(.62 + .5*(1. - n.z) + .15*v_rn.x)*fres*.95*u_prism;                 // a shell flashes blue-green-violet toward its rim
      // elytra shimmer: a slow band of thin-film colour that travels across the wing cases as the body turns and crawls (it follows the view angle)
      irid += rampP(dot(nq, vec2(.55, .35)) + .5*h3 + u_phase*.035 + .4*(1. - n.z))*(.18 + .82*fres)*.32*u_prism*(1. - .4*rr);
      // the key light is a window, so lacquer shows it as a soft-cornered rectangle, not a dot; it slides over the body as it moves
      float rough = (1. - u_gloss)*.2;
      float win = softbox(n, L, .36 + .12*h3, vec2(.04, .08), vec2(.17, .26), rough)*.75;
      float sheen = pow(max(dot(n, normalize(vec3(L*.5, 1.))), 0.), 24.)*.35;              // the broad soft sheen of the room around the window
      float back = pow(max(dot(n, normalize(vec3(-L*.6, 1.))), 0.), 160.)*.7;              // a small second light behind
      float rimL = pow(1. - n.z, 5.)*max(0., dot(normalize(n.xy + 1e-5), -L))*.4*smoothstep(.45, .08, luma(u_pal[0]));   // a cool rim from behind, only on a dark plate (on a light one it reads as an outline)
      vec3 col = shell + env*(.2 + 1.5*fres)*(.55 + .7*u_gloss) + irid + (win + sheen + back)*u_gloss*vec3(1., .98, .95) + rimL*mix(vec3(.75, .85, 1.), u_pal[4], .5);
      col *= 1. - .35*smoothstep(.85, 1., rr);
      // the soft edge of the body sits over its own shadow, not over the bare plate (that showed as a pale outline)
      float a = 1. - smoothstep(.93, 1., d), A = a + sh*(1. - a);
      o = vec4(col*a/max(A, 1e-4), A);
    } else {
      if (sh <= .01) discard;
      o = vec4(0., 0., 0., sh);
    }
  } else if (v_k > 2.5){
    // a tile of mirrored glass ~2 mm thick: a flat mirror face with a chamfered edge, a visible edge face, and a soft shadow.
    // Its turn comes from the simulation (it spins as it skids and squares up to the line), plus the plate's own rotation.
    float rn = v_rn.x, rn2 = v_rn.y, hop = v_a;
    float ar = .85 + .4*hsh21(vec2(rn*9. + .3, rn2*7. + .2)), hx = .38*ar, hy = .38/ar;
    float th = v_th + u_rot, ct = cos(th), st = sin(th);
    vec2 tl = rotv(v_tilt);
    vec3 n = normalize(vec3(tl, 1.));
    vec3 u1 = normalize(vec3(n.z, 0., -n.x)), u2 = cross(n, u1);
    vec3 ax = ct*u1 + st*u2, bx = -st*u1 + ct*u2;
    vec2 en;
    if (u_pass == 0){
      // shadows, all drawn before any tile: the higher it sits (leaning, or mid-hop) the further and softer it falls
      float lift = min(.6 + length(tl)*2. + hop*1.2, 2.2);
      vec2 sv = planeAB(c - vec2(.2, -.28)*lift, n, ax, bx);
      float al = (.4 - .15*hop)*(1. - .85*u_fine)*smoothstep(-.14 - .1*hop, .05, shapeE(sv, hx, hy, rn, rn2, en));   // foil barely shadows
      if (al <= 0.) discard;
      o = vec4(0., 0., 0., al);
    } else {
      vec2 ab = planeAB(c, n, ax, bx);
      float e = shapeE(ab, hx, hy, rn, rn2, en);
      float fw = max(fwidth(e), 1e-4);                   // anti-aliased outline: tiny pieces stay crisp instead of stair-stepped
      if (e > -fw){                                      // top face
        float bw = .05;
        vec3 nn = n + (ab.x*ax + ab.y*bx)*.08;           // a slight bow across the face
        if (e > 0. && e < bw) nn += (en.x*ax + en.y*bx)*.75*(1. - e/bw)*(1. - u_fine);   // the chamfer turns the surface toward the edge: it catches the lamps first
        nn = normalize(nn);
        vec3 col = mirrorEnv(nn)*mix(vec3(1.), (.35 + v_alb*1.3)*.5, .75*u_fine);        // confetti is faintly tinted foil, quiet until it catches a lamp
        col += .3*(1. - smoothstep(0., .012, e))*(1. - u_fine);                          // the arris of a thick tile is a hairline of light
        // the bevel: a thin polished chamfer that lights up on the sides facing the key lamp, like cut glass
        if (e > 0. && e < bw){
          float facing = max(dot(normalize(en.x*ax.xy + en.y*bx.xy + 1e-5), normalize(vec2(-.5, .7))), 0.);
          col += vec3(.9, .96, .94)*(1. - e/bw)*(1. - e/bw)*(.1 + .55*facing)*(1. - u_fine);
        }
        vec3 nf = normalize(nn + u_fine*.35*vec3(sin(rn*91.), sin(rn2*77.), 0.));        // each foil piece is crinkled its own way
        float gl = pow(max(dot(nf, normalize(vec3(-.35, .45, 1.))), 0.), 140.) + .6*pow(max(dot(nf, normalize(vec3(.5, -.2, 1.))), 0.), 220.);   // two lamps
        col += gl*u_fine*4.*mix(vec3(1.), v_alb, .25);                                     // a piece flashes as its flutter turns it to a lamp
        o = vec4(col, smoothstep(-fw, fw, e));
      } else {
        if (u_fine > .5) discard;                        // foil is too thin to show an edge face
        bool hit = false; vec2 en2;
        for (int k = 1; k <= 5; k++){                    // sweep the outline along the thickness: that is the edge face
          if (shapeE(planeAB(c + float(k)/5.*.07*(1. - u_fine)*n.xy, n, ax, bx), hx, hy, rn, rn2, en2) > 0.){ hit = true; break; }
        }
        if (!hit) discard;
        vec3 oe = normalize(en.x*ax + en.y*bx);
        o = vec4(mix(vec3(.10, .22, .19), mirrorEnv(oe), .55)*(.55 + .45*clamp(oe.z + .5, 0., 1.)) + .06, 1.);   // glass edge: green-teal, reflecting the room
      }
    }
  } else if (v_k > 1.5){
    // a bead of mercury: a little mirror sphere in the same studio, with a soft shadow on the plate (none where a pool already covers the ground)
    vec2 cs = c/.74;
    float rs = dot(cs, cs);
    if (rs <= 1.){
      vec3 n = vec3(cs, sqrt(1. - rs)); n.xy = rotv(n.xy);
      o = vec4(chromeEnv(tiltN(n), u_gloss)*v_alb*(.9 + .3*u_gloss), smoothstep(1., .88, sqrt(rs)));
    } else {
      float sh = 1. - smoothstep(.15, 1., length((cs - vec2(.16, -.22))/.95));
      if (sh <= 0.) discard;
      float pa = u_pthr > 0. ? smoothstep(u_pthr - .07, u_pthr + .07, textureLod(u_dens, gl_FragCoord.xy*u_dinv, 0.).r) : 0.;
      o = vec4(0., 0., 0., sh*.42*(1. - pa));
    }
  } else if (v_k < .5){
    // a grain is a little rough sphere lit by the baked studio, resting on the plate with a small contact shadow;
    // now and then one catches the key lamp with a glint. (The sprite is drawn larger than the grain so the shadow fits.)
    vec2 cs = c/.8; float rs = dot(cs, cs);
    if (rs > 1.){
      float sh = 1. - smoothstep(.2, 1.4, length((cs - vec2(.14, -.2))/.95));
      if (sh <= 0.) discard;
      o = vec4(0., 0., 0., sh*.3*v_a);
    } else {
      vec3 n = vec3(cs, sqrt(1. - rs));
      n.xy = rotv(n.xy);
      vec3 nt = tiltN(n);
      vec3 m = mcap(3, nt);
      vec3 col = v_alb*m*1.3;
      float glint = step(.88, v_rn.x)*pow(max(dot(nt, normalize(vec3(-.35, .45, 1.))), 0.), 70.)*u_gloss;
      col += glint*.9;
      o = vec4(col, v_a*smoothstep(1., .82, sqrt(rs)));
    }
  } else {
    // a flake is a tiny mirror whose facet rolls with the vibration; it only lights when it faces a softbox
    float ang = v_rn.x*6.2832 + u_time*(0.4 + v_rn.y*2.2)*(0.3 + u_sparkle*2.);
    vec2 tv = (v_rn - .5)*1.5 + 0.55*u_sparkle*vec2(cos(ang), sin(ang));
    vec3 m = mcap(4, tiltN(normalize(vec3(rotv(tv), 0.9))));
    float a2 = v_rn.y*6.2832, ca = cos(a2), sa = sin(a2);
    vec2 q = vec2(ca*c.x - sa*c.y, sa*c.x + ca*c.y);
    float body = 1. - smoothstep(.62, .95, max(abs(q.x), abs(q.y)));
    float glint = pow(max(luma(m) - .3, 0.), 1.4)*u_sparkle;
    // a true flash: the flake's facet reflects the view ray, and it blazes only when that lands on a lamp (two lamps, one slowly circling)
    vec3 fn = tiltN(normalize(vec3(rotv(tv), 0.9)));
    vec3 rr = vec3(2.*fn.z*fn.xy, 2.*fn.z*fn.z - 1.);
    float la = u_time*.22;
    float flash = pow(max(dot(rr, normalize(vec3(cos(la)*.45, sin(la)*.45 + .1, .9))), 0.), 90.) + .7*pow(max(dot(rr, normalize(vec3(-.4, -.3, .85))), 0.), 120.);
    glint += flash*u_sparkle*1.6;
    float cross_ = max(0., 1. - abs(c.x)*4.)*max(0., 1. - abs(c.y)) + max(0., 1. - abs(c.y)*4.)*max(0., 1. - abs(c.x));
    vec3 col = v_alb*m*v_lit*.42*body + vec3(1.)*glint*cross_*.95;
    o = vec4(col*u_glow*u_pnorm, 1.);              // additive: u_pnorm keeps the total light the same however many flakes are drawn
  }
}`;

/* ---- Liquid-metal pooling. Beads that sit close together fuse into mercury, like metaballs. Two small passes, run before the beads are drawn:
   1. FS_MDENS splats a soft round kernel for every bead into a half-resolution density buffer (additive). R = summed density, which decides
      where mercury stands: one bead alone never reaches the threshold under its own body, but two or three neighbours do, and the gap between
      them fills in. GB = the summed exact slope of every kernel (small, well-behaved numbers), which gives the pool's surface its shape.
   2. FS_MPOOL draws the pool wherever density is over the threshold, as chrome in the same studio as the beads, shaded from that summed slope. ---- */
const VS_MDENS = GLSL_HEAD + `
uniform sampler2D u_state;
uniform int u_S;
uniform mat3 u_Hinv;
uniform float u_psz, u_dsc;       // bead size (px), and the density buffer's scale relative to the screen
out float v_rk;
float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
void main(){
  ivec2 id = ivec2(gl_VertexID % u_S, gl_VertexID / u_S);
  vec4 s = texelFetch(u_state, id, 0);
  vec3 h = u_Hinv*vec3(s.xy, 1.);
  gl_Position = vec4(h.xy/h.z, 0., 1.);
  float rn2 = hash21(vec2(float(id.y), float(id.x))*1.3 + 7.1);          // the same seed the bead sprite uses for its size
  float db = u_psz*(3.2/h.z)*(.5 + 6.5*rn2*rn2*rn2)*1.35*.74;            // the bead's drawn diameter in px (sprite 1.35x, sphere .74 of it)
  v_rk = db*.9;                                                           // kernel radius, px: just under the bead, so it hides beneath it
  gl_PointSize = max(2.*v_rk*u_dsc, 1.);
}`;
const FS_MDENS = GLSL_HEAD + `
in float v_rk; out vec4 o;
void main(){
  vec2 c = gl_PointCoord*2. - 1.; float r2 = dot(c, c);
  if (r2 >= 1.) discard;
  float g = 1. - r2; g *= g;                                              // smooth bump, 1 at the centre, 0 and flat at the rim
  // the bump's height is (radius x g), so its slope in screen px is exactly -4(1-r2)c, whatever the bead's size. Writing that, rather than the
  // height, keeps every value small: heights grow with bead size and a half-float buffer then steps visibly (stepped rings on the pool).
  vec2 cu = vec2(c.x, -c.y);                                              // y up, like the screen
  o = vec4(g, -4.*(1. - r2)*cu, 0.);
}`;
const FS_MPOOL = GLSL_HEAD + GLSL_MC + `
in vec2 v_uv; out vec4 o;
uniform sampler2D u_dens;
uniform vec2 u_dtx;               // one density texel, in uv
uniform float u_pthr, u_gloss;    // the density where mercury stands; gloss
uniform vec3 u_pal[5];
void main(){
  vec4 d = textureLod(u_dens, v_uv, 0.);
  float a = smoothstep(u_pthr - .07, u_pthr + .07, d.r);
  // a soft cast shadow, thrown down and to the right like the beads' own
  float sh = smoothstep(u_pthr*.35, u_pthr*.9, textureLod(u_dens, v_uv - vec2(.5, -.7)*u_dtx*3., 0.).r)*.4;
  if (a <= .003 && sh <= .01) discard;
  vec2 sl = d.gb;                                                          // surface slope, summed exactly from every bead's kernel
  vec3 n = normalize(vec3(-sl*1.5, 1.));
  n.xy = rotv(n.xy);
  vec3 tint = mix(vec3(1.), (u_pal[1] + u_pal[2] + u_pal[3])*.3333, .12);
  vec3 col = chromeEnv(tiltN(n), u_gloss)*tint*(.9 + .3*u_gloss);
  float A = a + sh*(1. - a);
  o = vec4(col*a/max(A, 1e-4), A);
}`;

const FS_MATERIAL = GLSL_HEAD + GLSL_FIELD + GLSL_MC + `
in vec2 v_uv; out vec4 o;
uniform mat3 u_H;
uniform int u_mat, u_colMode;
uniform float u_time, u_phase, u_amp, u_thick, u_gloss, u_glow, u_ripple, u_trans, u_flow, u_outline, u_contrast, u_pxs, u_prism, u_rings, u_bead, u_kk;
uniform int u_nspl;
uniform float u_beat, u_bass, u_high, u_level, u_beatAge, u_bubSize, u_pop, u_cSize, u_cDens, u_spread;
uniform int u_beatN;                      // counts beats: picks which bubbles pop
uniform vec4 u_spl[16], u_spl2[16];      // splash events: (x, y, age, strength) and (size, seed)
uniform vec3 u_pal[5];
vec3 ramp(float t){
  t = fract(t)*3.;
  if (t < 1.) return mix(u_pal[1], u_pal[2], smoothstep(0., 1., t));
  if (t < 2.) return mix(u_pal[2], u_pal[3], smoothstep(0., 1., t - 1.));
  return mix(u_pal[3], u_pal[1], smoothstep(0., 1., t - 2.));
}
float tcol(float f, float d, vec2 p){
  if (u_colMode == 0) return f*.5 + .5;
  if (u_colMode == 1) return clamp(d*5., 0., 1.);
  if (u_colMode == 2) return atan(p.y, p.x)/6.2832 + length(p)*.5 + u_time*.02;
  return 0.;
}
// the studio behind the quartz: the plate colour as a soft gradient from shadow to a cool light
vec3 quartzBg(vec2 p){
  vec3 b = u_pal[0];
  return mix(mix(b, vec3(.02, .025, .035), .5), mix(b, vec3(.75, .8, .88), .35), smoothstep(-1.5, 1.6, p.y*.8 - p.x*.3));
}
// Voronoi facets: returns (distance to the nearest seam, in cell units; offset to the facet's centre) and the facet's id
vec3 facetV(vec2 x, out vec2 cid){
  vec2 ip = floor(x), fp = fract(x), mr = vec2(0.), mg = vec2(0.); float md = 9.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
    vec2 g = vec2(float(i), float(j)), o = vec2(hash21(ip + g), hash21(ip + g + 7.3))*.85 + .075, r = g + o - fp;
    float dd = dot(r, r); if (dd < md){ md = dd; mr = r; mg = g; }
  }
  float ed = 9.;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++){
    vec2 g = mg + vec2(float(i), float(j)), o = vec2(hash21(ip + g), hash21(ip + g + 7.3))*.85 + .075, r = g + o - fp;
    if (dot(mr - r, mr - r) > 1e-5) ed = min(ed, dot(.5*(mr + r), normalize(r - mr)));
  }
  cid = ip + mg; return vec3(ed, mr);
}
vec3 pastel(vec3 c){ return mix(c, vec3(1.), .62); }
// the plate under the soap bubbles: a pale pastel wash with the pattern drawn in soft chalk (dl = distance to a line, in line widths)
vec3 soapBg(vec2 p){
  // a drifting peach / lilac / mint wash (pastel whatever the palette), lightly tinted by the palette
  vec3 w = .885 + .075*cos(6.2832*(p.y*.16 + p.x*.07 + u_time*.008 + vec3(0., .36, .68)));
  return mix(w, mix(pastel(u_pal[1]), pastel(u_pal[2]), smoothstep(-1.4, 1.4, p.y + .35*p.x)), .3);
}
// An exact integer hash of a grid cell: the same answer on every GPU. (A float hash of large cell numbers rounds differently from
// one loop iteration to the next on some GPUs, so neighbouring rows disagreed about which cells held bubbles: straight cuts.)
float chash(vec2 cell, float seed){
  uvec2 q = uvec2(ivec2(mod(cell, 1024.)) + ivec2(int(seed)*131 + 7, int(seed)*977 + 13));
  q = q*1597334677u ^ q.yx*3812015801u; uint n = (q.x ^ (q.y >> 15u))*1597334677u;
  return float(n >> 8u)/16777215.;
}
// one floating bubble per grid cell (or none): its centre, radius and phase at this moment
bool soapCell(vec2 cell, float fl, float occ, float tf, out vec2 cc, out float R, out float hh, out float ph){
  hh = chash(cell, fl*3. + 1.); float h2 = chash(cell, fl*3. + 2.);
  ph = tf*(.35 + .4*h2) + hh*6.2832;
  cc = cell + .5 + (vec2(h2, chash(cell, fl*3. + 3.)) - .5)*.35 + vec2(.13*sin(ph), .06*sin(ph*1.3 + 1.)*(1. + 1.5*u_bass));
  R = (.22 + .2*h2)*(1. + .12*u_level)*(1. + .05*u_beat);
  return hh <= occ;                                                    // most cells are empty air
}
float bead(float x){ float t = max(1. - x*x, 0.); return t*sqrt(t); }            // rounded bead profile, (1-x²)^1.5
float beadD(float x){ return -3.*x*sqrt(max(1. - x*x, 0.)); }                   // its slope
float sdRBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }   // rounded rectangle, signed distance
float vn2(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3. - 2.*f);
  return mix(mix(hash21(i), hash21(i + vec2(1., 0.)), u.x), mix(hash21(i + vec2(0., 1.)), hash21(i + vec2(1., 1.)), u.x), u.y); }
// Slime beads: noise that slides along the strands (two phases cross-faded, so it can flow for ever without smearing out)
float gooN(vec2 q, vec2 t, float ft){
  float a = fract(ft), b = fract(ft + .5), wa = 1. - abs(2.*a - 1.);
  return mix(vn2(q - t*b*1.6 + 17.3), vn2(q - t*a*1.6), wa);
}
void main(){
  vec2 ndc = v_uv*2. - 1.;
  vec3 q = u_H*vec3(ndc, 1.);
  float valid = step(0.01, q.z);
  vec2 p = q.xy/max(q.z, 0.01);
  float pu = max(length(fwidth(p)), 1e-5);   // plate units per device pixel (edge AA)
  float pw = pu*u_pxs;                        // plate units per css pixel: line weights stay proportional at any export size
  float sd = maskSd(p);
  float inside = 1. - smoothstep(-pu, pu, sd);
  vec3 bg = u_pal[0];
  vec3 platec = mix(bg, vec3(1.), 0.028);
  vec3 g = fieldG(p);
  float f = g.x; vec2 gp = g.yz;
  float gm = length(gp) + 1e-3, d = abs(f)/gm, sg = f >= 0. ? 1. : -1.;
  vec2 gdir = rotv(gp/gm);                     // screen-space direction of increasing |f|
  float cph = cos(u_phase), sph = sin(u_phase);
  float tc = tcol(f, d, p);

  // the plate is a satin slab with a faint, even studio sheen. (It used to tilt with the field's slope as the plate vibrated, which drew
  // the pattern's contours — concentric rings on a disc — as a swaying overlay under every particle material.)
  platec += mcap(5, tiltN(vec3(0., 0., 1.)))*.085;
  vec3 col = platec;

  if (u_mat == 0){
    // particle materials: just the plate
  } else if (u_mat == 1){
    // Slime: a translucent goo that collects wherever the plate is nearly still. It is one smooth surface — a band of the field itself,
    // |f| small — not a tube drawn round each line, so where strands bend or meet they fuse in a smooth fillet (no creases, no holes)
    // and it is naturally fatter where the plate is calm and thinner where it is busy. A thread of it breaks into beads that slide
    // along the strands (Plateau–Rayleigh); it is deep in colour where thick, clear where thin, and it jiggles with the plate.
    float tw = smoothstep(.1, .4, gm/u_kk);                             // how well defined the strand direction is here
    vec2 tng = vec2(-gp.y, gp.x)/gm*tw;                                 // along the strand, plate frame (continuous across the line)
    float w0 = u_thick*9.*pw;                                           // base half-width, plate units
    float qs = 1./(w0*3.2), ft = u_time*u_flow*.22;
    float bn = gooN(p*qs, tng*.35, ft), e = .25/qs;
    vec2 gb = vec2(gooN((p + vec2(e, 0.))*qs, tng*.35, ft) - bn, gooN((p + vec2(0., e))*qs, tng*.35, ft) - bn)/e;
    float bk = u_bead*1.1, bw = 1. + bk*(bn - .5);
    float jig = 1. + .1*u_ripple*sin(u_phase*.5 + bn*4.) + .1*u_amp*sph;
    float wpl = w0*bw*jig;
    vec2 gw = wpl*bk*gb/bw;                                             // how the width changes across the plate (beads)
    float eps = u_kk*.7*wpl;                                            // the band: |f| below this is goo
    float x = abs(f)/eps;
    vec3 col0 = col;
    if (x < 1.){
      float g1 = bead(x);
      vec2 gx = sg*gp/eps - x*gw/wpl;                                   // exact: the band is a smooth function of the field
      vec2 gH = gw*g1 + wpl*beadD(x)*gx;                                // height = width × profile: a fat bead stands taller
      gH *= min(1., 2.5/(length(gH) + 1e-5));                           // no surface is steeper than a wall (the disc's centre is singular)
      // a faint surface-tension skin: a fine second layer of ripple on top of the bead normals, so the goo is never perfectly smooth
      vec2 skin = (vec2(vn2(p*qs*6. + 3.1 + ft*2.), vn2(p*qs*6. + 9.7 - ft*2.)) - .5)*.07*(.4 + u_ripple);
      vec3 n = normalize(vec3(-rotv(gH)*.9 - rotv(gp)*cph*u_ripple*.0022 + skin, 1.));
      vec3 nt = tiltN(n);
      float T = g1*wpl/w0;                                              // thickness, relative to a plain strand
      float absorb = 1. - exp(-T*2.2);
      float ts = u_colMode == 0 ? .5 + f*.1 + (bn - .5)*.3 : tc;       // field colouring: goo colour drifts along the strand, not split across it
      vec3 tint = ramp(ts);
      // subsurface: each colour channel is absorbed at its own rate (Beer-Lambert), so thick beads go deep and saturated while the thin edges
      // stay clear, and the thickest part glows from within as light scatters through it
      vec3 sig = -log(clamp(tint, .05, .98))*1.5 + .12;
      vec3 deep = tint*exp(-sig*T*.9)*.42;
      vec3 thin = mix(ramp(ts + .08), vec3(1.), .12)*1.1;
      vec3 body = mix(thin, deep, absorb*(.35 + .65*(1. - u_trans)));
      vec3 m = mcap(1, nt);
      vec3 goo = body*(.3 + .95*m) + ramp(ts + .22)*u_trans*.4*(1. - absorb)*(1. - nt.z*.3);   // light passing through the thin parts
      goo += tint*tint*pow(clamp(T, 0., 1.5), 1.6)*u_trans*.2*(.55 + .45*nt.z);                    // inner glow where it is thick
      vec2 L = normalize(vec2(-.5, .7));
      float rough = 1. - u_gloss;
      float win = softbox(nt, L, .4, vec2(.05, .1), vec2(.2, .3), rough);
      float spec = pow(max(dot(nt, normalize(vec3(L*.45, 1.))), 0.), mix(220., 60., rough));
      float Fr = schlick(nt.z, .04);
      goo += (win*.9 + spec*1.4*(1. - .5*rough) + .25*smoothstep(.75, 1., luma(m)))*u_gloss*mix(vec3(1.), u_pal[4], .35);
      goo += chromeEnv(nt, u_gloss)*Fr*.55*(.4 + .6*u_gloss);                                       // grazing reflection round the rim of each bead
      float cover = 1. - exp(-T*7.);                                    // the meniscus is nearly clear: no hard edge
      col = mix(col0, goo, cover);
    }
    col *= 1. - .22*smoothstep(2.4, 1., x)*step(1., x);                // the plate is damp just around the goo
    // the goo focuses a little light onto the plate beside it: a thin tinted caustic hugging its edge
    col += ramp(.5 + sg*.1 + (bn - .5)*.3)*.16*u_trans*exp(-pow((x - 1.3)/.28, 2.))*step(1., x);
  } else if (u_mat == 4){                      // light — a real source: tight falloff, warm-white core, palette only tints it
    float wv = .75 + .5*smoothstep(.2, 1., gm/max(u_kk, 1.));          // filament: the beam is a little fatter where the field is steep
    float w = u_thick*1.4*pw*wv;
    float core = exp(-pow(d/w, 2.));
    float halo = .22/(1. + pow(d/(w*5.), 2.)) + .06*exp(-d/(w*24.));
    float pulse = .86 + .14*sin(length(p)*9. - u_time*3.*u_flow + atan(p.y, p.x)*2.);
    vec3 lc = mix(ramp(tc), vec3(1., .96, .9), .38);
    col = platec*.5 + lc*(core*1.1*pulse + halo*.5)*u_glow + u_pal[4]*core*core*.9*u_glow;
    // a second, wider lobe in a shifted colour: the soft fringe round a bright tube, so the falloff has two scales instead of one
    col += ramp(tc + .35)*.1*exp(-pow(d/(w*3.4), 2.))*u_glow;
    // anamorphic streak: the line smears sideways across the frame, as through a cine lens. Taps are taken along the screen's horizontal.
    {
      vec2 hx = rotvi(vec2(1., 0.));
      float st = 0.;
      for (int i = 1; i <= 4; i++){
        float o_ = float(i)*.035;
        float d1 = abs(field(p + hx*o_))/gm, d2 = abs(field(p - hx*o_))/gm;
        st += (exp(-pow(d1/w, 2.)) + exp(-pow(d2/w, 2.)))*exp(-float(i)*.55);
      }
      col += mix(lc, vec3(.7, .85, 1.), .55)*st*.045*u_glow;
    }
    col += ramp(tc + .5)*.02*smoothstep(0., 1., abs(f))*(.5 + .5*cph)*u_amp;
    // the beam also falls on the satin plate as a soft reflection
    col += mcap(5, tiltN(normalize(vec3(-rotv(gp)*.02, 1.))))*lc*halo*.35*u_glow;
  } else if (u_mat == 5){
    // Water in a shallow dish on the plate (cymatics). The plate drives the whole surface into its own pattern, rising and falling with
    // the vibration; where it moves hardest, fine crossing Faraday ripples stand on it at half the drive frequency. You see it two ways:
    // a ring light and the palette lamps reflected in it, broken into a network of lines, and the light it focuses onto the plate below.
    // currents: the surface is carried by a slow, smooth flow, so its lines meander and sway locally instead of the whole pattern rescaling
    float tf = u_time*u_flow;
    vec2 cur = (vec2(vn2(p*1.4 + vec2(tf*.06, 3.1)), vn2(p*1.4 + vec2(7.3, -tf*.05))) - .5)*.09
             + (vec2(vn2(p*3.1 - vec2(tf*.09, 1.7)), vn2(p*3.1 + vec2(4.9, tf*.08))) - .5)*.03;
    vec3 gW = fieldG(p + cur*u_ripple);
    float f = gW.x; vec2 gp = gW.yz;                                                // this block's own (carried) surface
    float af = abs(f);
    float H0 = u_ripple*.3/max(u_kk, 1.);                                         // standing-wave height: slopes stay similar for any mode number, and steep
                                                                                    // enough that most of the surface is past the ring light (only thin contours catch it)
    // the swell breathes slowly and never passes through flat (flat would collapse every reflected line at once: that read as a flicker)
    float wb = .82 + .06*cos(u_time*u_flow*1.25);                                   // ~one breath every 5 s at flow 1, shallow: the lines drift, nothing flashes
    vec2 S = H0*wb*gp;                                                              // slope of the water surface, plate frame
    float Hs = H0*wb*f;                                                             // height
    float kr = u_rings*1.2, sph2 = sin(u_time*u_flow*.9), env2 = smoothstep(.35, .9, af)*u_ripple*.13;   // the fine ripples shimmer slowly too
    float ta = u_time*u_flow*.05;
    for (int i = 0; i < 3; i++){                                                    // three plane waves 60° apart: a crossing (hexagonal) lattice
      float a = float(i)*2.0944 + ta + .4;
      vec2 dv = vec2(cos(a), sin(a));
      float ph = kr*dot(p, dv) + float(i)*1.7;
      S += -sin(ph)*kr*dv*env2*sph2*.03/kr*4.;
      Hs += cos(ph)*env2*sph2*.004;
    }
    float foam = 0.;
    // 2. splashes: a white crown, a jet and a spray at the start, then rings that travel outward across the pattern and fade
    for (int i = 0; i < 16; i++){
      if (i >= u_nspl) break;
      vec4 ev = u_spl[i], ev2 = u_spl2[i];
      vec2 dv = p - ev.xy; float r = length(dv) + 1e-4, tau = ev.z, am = ev.w, sz = ev2.x;
      float lam = .085*sz, R = .42*tau*sqrt(sz);
      float dist = r - R, wdt = lam*(dist < 0. ? 4.5 : 1.2);
      float wp = exp(-pow(dist/wdt, 2.)), ph = 6.2832*dist/lam;
      float decay = am*exp(-tau*1.3)/(1. + r*8.)*smoothstep(0., .08, tau)*.35;      // a splash ruffles the pattern; it doesn't drown it
      float dr = decay*(-sin(ph)*6.2832/lam*wp + cos(ph)*wp*(-2.*dist/(wdt*wdt)));
      S += .008*dr*dv/r;
      Hs += decay*cos(ph)*wp*.05;
      if (tau < .5){                                                                 // the impact itself: a brief bloom of foam, no drawn crown
        float kf = 1. - tau/.5;
        foam += exp(-pow(r/((.025 + .05*tau)*sz), 2.))*kf*kf*.9;
      }
    }
    S *= min(1., .6/(length(S) + 1e-5));                                           // the disc's centre is singular: no slope steeper than this
    // lingering foam: where the surface is steepest the crests break a little, more with the level and a flash on each beat; it drifts and fades
    float ridge = smoothstep(.28, .55, length(S))*(.1 + .35*u_level + .5*u_beat);
    foam += ridge*.45*(.4 + .6*vn2(p*38. + vec2(tf*.4, -tf*.3)));
    vec3 n = normalize(vec3(-rotv(S), 1.));
    vec3 nt = tiltN(n);
    // reflection: what the surface mirrors. A ring light round the lens (dark in its middle: that is the camera), a key lamp, and palette lamps.
    float dd = .015*u_prism;
    vec3 refl = vec3(0.);
    for (int c = 0; c < 3; c++){                                                    // three slightly different slopes per channel: dispersion fringes
      vec3 nc = normalize(vec3(nt.xy*(1. + dd*(float(c) - 1.)), nt.z));
      vec3 r = vec3(2.*nc.z*nc.xy, 2.*nc.z*nc.z - 1.);
      float ringL = smoothstep(.993, .9946, r.z)*(1. - smoothstep(.9956, .997, r.z));   // a thin ring of light about 5° off the lens, edges softened a little
      float key = smoothstep(.993, .9975, dot(r, normalize(vec3(-.35, .5, .8))));
      vec3 e = ringL*1.1*mix(vec3(1.), u_pal[4], .6) + key*1.2;
      for (int i = 1; i < 4; i++){
        float a = float(i)*2.0944 + .9, el = .62 + .08*float(i), se = sqrt(1. - el*el);
        e += mix(u_pal[i], vec3(1.), .3)*smoothstep(.988, .996, dot(r, vec3(cos(a)*se, sin(a)*se, el)))*.8;
      }
      e += mcap(2, nc).rgb*.05*(.5 + u_envmix);                                     // the room, faintly
      refl[c] = e[c];
    }
    refl *= (.45 + .9*u_gloss)*mix(vec3(1.), ramp(.15 + Hs*20.), .2);
    // the plate seen through the water: the curved surface focuses light into caustics that move with the pattern
    float caus = clamp(1./max(.3, 1. - wb*H0*u_kk*u_kk*f*.12), .55, 1.8);        // the surface's curvature (its Laplacian is -k²h for a standing wave)
    vec3 body = u_pal[0]*1.04 + .012;
    float pl = luma(u_pal[0]);
    // depth: where the water is calm (near the nodal lines) it is shallow and clear; where it heaves it is deeper and takes on a cool tint
    // (Beer-Lambert: each channel is absorbed at its own rate). Seen through the surface, the pattern below is refracted by its slope.
    float dep = .25 + .75*smoothstep(.1, .9, af);
    vec3 absW = mix(vec3(.55, .22, .12), 1. - clamp(u_pal[2], .1, .95), .35);
    body *= mix(vec3(1.), exp(-absW*dep*1.6), .6);
    float tcr = tc + dot(S, vec2(.7, .4))*5.;
    vec3 floorc = body*mix(1., caus, mix(.5, .25, pl)) + ramp(tcr + .1)*mix(.1, .03, pl)*u_glow*clamp(caus - 1., 0., 1.);
    float Fr = schlick(nt.z, .03);
    col = floorc*(1. - Fr) + refl + foam*vec3(1., .97, .93)*u_glow*.8;
  } else if (u_mat == 6){
    // Quartz: a vein of clear crystal along the nodal lines, with points growing out of it like a geode. The vein's width wanders and its
    // outline is jagged facet by facet; its surface is faceted at two scales (big facets broken into smaller ones: a fractal cluster).
    // Points grow from its edges, fanning outward at organic angles; the vein covers their roots. Everything is clear: it refracts the
    // backdrop, catches the studio on its faces, draws hairline seams with a little spectral fire and is frosted toward the roots.
    // The key light circles slowly so whole facets flash in turn; the level grows the points and the beat flashes the glints.
    float tf = u_time*u_flow;
    col = quartzBg(p);
    vec3 Lh = normalize(normalize(vec3(cos(tf*.25)*.55, sin(tf*.25)*.55 + .25, 1.)) + vec3(0., 0., 1.));   // half vector to the key light
    float Wv = u_thick*.05*u_cSize;                                          // the vein's base half-width
    // 1. points, big and small, rooted at the vein's edge
    for (int s = 0; s < 2; s++){
      float fs = float(s), cs = u_cSize*(s == 0 ? .11 : .2);
      float dens = u_cDens*(s == 0 ? .85 : .6);
      vec2 sp = p/cs + fs*17.3, ip = floor(sp);
      for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++){
        vec2 cell = ip + vec2(float(i), float(j));
        float hh = hash21(cell + fs*41.7), h2 = hash21(cell*1.31 + 2.9 + fs), h3 = hash21(cell*.77 + 5.3 + fs*3.);
        if (hh > dens) continue;
        vec2 bp = (cell + .5 + (vec2(h2, h3) - .5)*.8 - fs*17.3)*cs;
        if (length(p - bp) > cs*2.35) continue;                              // cheap reject before touching the field
        vec3 g = fieldG(bp); float gl = length(g.yz) + 1e-4;
        float Wb = Wv*(.75 + .5*vn2(bp*2.5 + 3.1));
        if (abs(g.x)/gl > Wb + .35*cs) continue;                            // only seeds near a vein grow
        vec2 nd = g.yz/gl*(h3 < .5 ? -1. : 1.);
        vec2 root = bp - g.x*g.yz/(gl*gl) + nd*Wb*.55;                      // rooted just inside the vein's edge
        float ang = (hh/max(dens, 1e-3) - .5)*2.*u_spread + (h2 - .5)*.5;     // organic: each fans its own way
        vec2 dir = vec2(cos(ang)*nd.x - sin(ang)*nd.y, sin(ang)*nd.x + cos(ang)*nd.y), pr = vec2(-dir.y, dir.x);
        float L = cs*(.45 + .5*h2*h2)*(.85 + .2*u_level), w = L*(.2 + .1*h3), T = w*1.45;
        vec2 dd = p - root; float u = dot(dd, dir), v = dot(dd, pr);
        float ww = w*clamp((L + T - u)/T, 0., 1.);
        float sd = max(abs(v) - ww, max(-u, u - (L + T)));
        float cov = 1. - smoothstep(-pw, pw, sd);
        if (cov <= 0.) continue;
        float a = v/max(ww, 1e-5), fa = a < -.5 ? -1. : (a > .5 ? 1. : 0.);
        vec3 N = tiltN(normalize(vec3(rotv(dir*(u > L ? .55 : 0.) + pr*fa*.8), 1.)));
        float fres = .05 + .95*pow(1. - N.z, 3.);
        vec3 thru = mix(col, quartzBg(p - N.xy*cs*.25), .6)*(.9 + .07*fa);
        float spec = pow(max(dot(N, Lh), 0.), 60.)*(1. + 2.5*u_beat);
        float ePx = min(abs(abs(a) - .5)*ww, ww - abs(v))/pw, rPx = abs(u - L)/pw;
        float edge = exp(-ePx*ePx*.5) + .6*exp(-rPx*rPx*.5)*step(abs(v), ww);
        vec3 fire = .5 + .5*cos(6.2832*(u/cs*2. + hh*3. + vec3(0., .33, .67)));
        vec3 qc = thru + chromeEnv(N, .2)*fres*.22 + spec*vec3(1., .98, .95)*u_gloss + edge*(.34 + .25*fres)*mix(vec3(1.), fire, .6*u_prism);
        qc = mix(qc, vec3(.86, .88, .92)*(.7 + .3*luma(thru)), (1. - smoothstep(0., .4*L, u))*.4);   // frosted root
        col = mix(col, qc, cov);
      }
    }
    // 2. the vein: a faceted crystal mass with a jagged outline
    {
      float k1 = 9./u_cSize, k2 = k1*2.4;
      vec2 c1, c2; vec3 F1 = facetV(p*k1, c1), F2 = facetV(p*k2 + 11.7, c2);
      float W = Wv*(.75 + .5*vn2(p*2.5 + 3.1))*(.8 + .45*hash21(c1 + 9.1));  // each big facet sets its own reach: a jagged edge
      float x = d/W;
      float cover = 1. - smoothstep(1. - 1.5*pw/W, 1., x);
      if (cover > 0.){
        vec2 gd = sg*gp/gm;                                                  // the slope across the vein (a low faceted dome)
        vec2 dome = -beadD(min(x, .999))*gd*.12;
        vec2 tilt = (vec2(hash21(c1 + 1.1), hash21(c1 + 2.7)) - .5)*1.1 + (vec2(hash21(c2 + .3), hash21(c2 + 5.9)) - .5)*.45;
        vec3 N = tiltN(normalize(vec3(rotv(dome + tilt), 1.)));             // flat facets: each catches the light whole
        float fres = .05 + .95*pow(1. - N.z, 3.);
        vec3 thru = mix(col, quartzBg(p - N.xy*.06), .7)*.96;
        float spec = pow(max(dot(N, Lh), 0.), 70.)*.55*(1. + 1.2*u_beat);   // a facet flashes, but stays glass, not paint
        float e1 = F1.x/k1/pw, e2 = F2.x/k2/pw;                              // pixels to the nearest seam, big and small
        float edge = exp(-e1*e1*.4)*.5 + exp(-e2*e2*.5)*.22 + exp(-pow((1. - x)*W/pw, 2.)*.4)*.4;   // seams and the outline
        vec3 fire = .5 + .5*cos(6.2832*(dot(p, vec2(3.1, 1.7)) + hash21(c1)*3. + vec3(0., .33, .67)));
        vec3 qc = thru + chromeEnv(N, .2)*fres*.16 + spec*vec3(1., .98, .95)*u_gloss + edge*mix(vec3(1.), fire, .55*u_prism)*(.4 + .3*fres);   // clear: little reflection, the facets and seams carry it
        qc = mix(qc, vec3(.86, .88, .92)*(.7 + .3*luma(thru)), (1. - smoothstep(0., .6, x))*.18);   // milky at the heart of the vein
        qc += vn2(p*k2*.7 + hash21(c1)*20.)*.04;                             // faint veils inside
        col = mix(col, qc, cover);
      }
    }
  } else if (u_mat == 7){
    // Soap bubbles: clear, pastel bubbles floating at three depths above a pale pastel plate. Each layer rises at its own speed
    // (parallax); the bubbles sway, bob with the bass and wobble. Each casts a faint cool shadow on the plate, offset by its height,
    // with a bright caustic inside it. A bubble only tints what is behind it; pastel interference colour gathers toward the rim.
    // Every bubble covering a pixel is drawn (overlaps blend; picking only the nearest one cut a straight seam between them).
    // On a beat some pop and re-form.
    float tf = u_time*u_flow, ring = 0.;
    col = soapBg(p);
    vec2 L2 = vec2(.32, -.48);                                        // the light throws shadows this way, per unit of height
    vec2 cc; float R, hh, ph;
    for (int l = 0; l < 3; l++){                                       // pass 1: every layer's shadows fall on the plate
      float fl = float(l), cs = u_bubSize*(l == 0 ? .13 : (l == 1 ? .21 : .36)), rise = (.022 + .03*fl)*u_flow, hgt = .07 + .13*fl;
      float occ = l == 0 ? .3 : (l == 1 ? .22 : .13), blur = l == 1 ? 0. : (l == 0 ? .02 : .04);
      vec2 ss = p/cs + vec2(fl*13.7, -mod(u_time*rise/cs, 1024.)) - L2*hgt/cs, is_ = floor(ss);
      float sh = 0., caus = 0.;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
        vec2 cell = is_ + vec2(float(i), float(j));
        if (!soapCell(cell, fl, occ, tf, cc, R, hh, ph)) continue;
        if (chash(cell, float(u_beatN)*4. + fl + 20.) < u_pop*.35 && u_beatAge < 1.5) R *= smoothstep(.2, 1.5, u_beatAge);
        if (R < .02) continue;
        float rs = length(ss - cc)/R;
        sh = max(sh, (1. - smoothstep(.3, 1.15 + 2.5*blur, rs))*smoothstep(.05, .45, rs));   // a soft ring of shade, lit in the middle
        caus = max(caus, exp(-pow((rs - .5)/(.16 + blur), 2.)));
      }
      col = mix(col, col*vec3(.9, .88, .95), sh*(.55 + .25*fl));        // a clear bubble's shadow is faint and cool...
      col += caus*(.09 + .04*fl)*mix(vec3(1.), pastel(u_pal[4]), .5);    // ...with the light it focuses bright inside it
    }
    for (int l = 0; l < 3; l++){                                       // pass 2: the bubbles, far layer to near
      float fl = float(l), cs = u_bubSize*(l == 0 ? .13 : (l == 1 ? .21 : .36)), rise = (.022 + .03*fl)*u_flow;
      float occ = l == 0 ? .3 : (l == 1 ? .22 : .13), blur = l == 1 ? 0. : (l == 0 ? .02 : .04);
      vec2 sp = p/cs + vec2(fl*13.7, -mod(u_time*rise/cs, 1024.)), ip = floor(sp);
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
        vec2 cell = ip + vec2(float(i), float(j));
        if (!soapCell(cell, fl, occ, tf, cc, R, hh, ph)) continue;
        if (chash(cell, float(u_beatN)*4. + fl + 20.) < u_pop*.35 && u_beatAge < 1.5){       // popped on the last beat
          float rr = length(sp - cc)/min(R*(1. + u_beatAge*2.2), .62);   // capped: the ring never leaves the searched cells
          ring += exp(-pow((rr - 1.)*6., 2.))*max(0., 1. - u_beatAge*2.5)*(.5 + .25*fl);
          R *= smoothstep(.2, 1.5, u_beatAge);
        }
        if (R < .02) continue;
        vec2 dq = sp - cc; float wb = .045*sin(ph*2.3);
        vec2 q = dq*vec2(1. + wb, 1. - wb)/R;                          // the skin breathes as it floats
        float r = length(q), ew = max(1.5*pw, 1.25*pu)/(cs*R) + blur;                // edge: anti-aliasing plus depth of field
        float cov = 1. - smoothstep(1. - ew, 1. + ew, r);
        if (cov <= 0.) continue;
        vec2 qq = q*min(1., .995/max(r, 1e-4));
        vec3 n = vec3(qq, sqrt(max(1. - dot(qq, qq), 0.))); n.xy = rotv(n.xy); n = tiltN(n);
        float rim = pow(1. - n.z, 2.);
        float fres = schlick(n.z, .02);
        // Film thickness. A real film drains downward (thin and pale at the top, thicker and more banded lower down) and is stirred by slow
        // convection, so the colour swirls across the whole bubble in flowing bands, not just round the edge.
        vec2 sw = vec2(vn2(qq*1.6 + hh*20. + vec2(tf*.12, -tf*.09)), vn2(qq*1.6 + hh*31. + vec2(-tf*.1, tf*.11))) - .5;
        float th = .55 + .55*(.5 - .5*qq.y) + 1.1*vn2(qq*2.4 + sw*1.8 + hh*20.) + .1*(1. - rim)*vn2(qq*5. + sw*3. - tf*.2);   // fine detail only toward the middle: at the rim it would crinkle the outline
        th *= .75 + .25/max(n.z, .25);                                 // the path through the skin lengthens toward the rim
        vec3 film = .5 + .5*cos(6.2832*(th*1.15 + vec3(0., .33, .67)));   // thin-film interference colour
        film = mix(vec3(luma(film)), film, 1.3);                       // a little more saturated: real films are vivid
        film = mix(film, ramp(th), .4*(1. - u_prism));
        vec3 rv = vec3(2.*n.z*n.xy, 2.*n.z*n.z - 1.);                  // reflected view ray
        // What the bubble mirrors: a big soft rounded window (the key), the room's second, fainter and inverted image on the far side,
        // and a pin-point lamp. Their edges are soft in angle, not in pixels, so they stay clean at any export size.
        float w1 = 1. - smoothstep(-.03, .07, sdRBox(rv.xy - vec2(-.34, .40), vec2(.2, .14), .08));
        float w2 = (1. - smoothstep(-.03, .09, sdRBox(rv.xy - vec2(.30, -.34), vec2(.16, .1), .06)))*.3;
        float lamp = 1. - smoothstep(0., .03, length(rv.xy - vec2(.42, -.34)) - .015);
        float win = w1*.7 + w2 + lamp*.7;
        float skin = exp(-pow((r - .975)/.03, 2.));                    // the skin seen edge-on: a fine line
        // clear: the skin only tints what is behind it (including bubbles further back); film colour is faint head-on and strong toward the rim
        float tw = min((.12 + .88*rim)*(.55 + .45*u_prism)*(.7 + .3*u_glow), 1.);
        vec3 bub = col*mix(vec3(1.), .55 + .6*film, tw)*(1. - .18*rim);
        bub += film*(.04 + .3*rim*rim)*u_glow*.9;                      // the interference light the film adds
        bub += win*(.55 + .5*u_gloss)*(1. - blur*2.);
        bub += chromeEnv(n, u_gloss)*fres*.05;
        float lit = max(dot(normalize(n.xy + 1e-4), normalize(vec2(-.5, .7))), 0.);
        bub = mix(bub, bub*(.7 + .25*film), skin*.55);                 // a crisp, slightly dark outline...
        bub += skin*lit*(.18 + .25*u_gloss);                           // ...with the lit side of the rim catching the light
        col = mix(col, bub, cov*(l == 0 ? .8 : 1.));
      }
    }
    col += mix(vec3(1.), pastel(ramp(tc)), .5)*ring*.5*u_glow;
  }
  col = (col - .5)*u_contrast + .5;
  col = max(col, 0.);
  col = mix(bg, col, inside*valid);
  float ol = (1. - smoothstep(0., pu*1.6, abs(sd)));
  col += u_pal[4]*.55*ol*u_outline;
  o = vec4(col, 1.);
}`;

const FS_OVERLAY = GLSL_HEAD + `
in vec2 v_uv; out vec4 o;
uniform sampler2D u_ov;
void main(){ o = texture(u_ov, v_uv); }`;
const FS_TRAIL = GLSL_HEAD + `
in vec2 v_uv; out vec4 o;
uniform sampler2D u_scene, u_prev; uniform float u_trail, u_melt, u_ftime, u_zfb;
void main(){
  vec2 pu = v_uv;
  if (u_melt > 0.){
    // melt: the history drips down in columns of different speeds and swells slightly, so trails run like wet paint
    float col = fract(sin(floor(v_uv.x*70.)*12.9898)*43758.5453);
    vec2 d = vec2(sin(v_uv.y*14. + u_ftime*1.3)*.0015, .0015 + col*.0045)*u_melt;
    pu = (v_uv - .5)*(1. - .004*u_melt) + .5 + d;
  }
  if (u_zfb > 0.){                                   // zoom tunnel: the history is pulled in toward the centre and turns a little
    vec2 q = pu - .5; float cz = cos(.012*u_zfb), sz = sin(.012*u_zfb);
    pu = vec2(cz*q.x - sz*q.y, sz*q.x + cz*q.y)*(1. - .025*u_zfb) + .5;
  }
  vec3 a = texture(u_scene, v_uv).rgb, b = texture(u_prev, pu).rgb*u_trail; o = vec4(max(a, b), 1.); }`;

const FS_BLUR = GLSL_HEAD + `
in vec2 v_uv; out vec4 o;
uniform sampler2D u_tex; uniform vec2 u_dir; uniform float u_thresh;
void main(){
  float w[5] = float[5](.2270270, .1945946, .1216216, .0540540, .0162162);
  vec3 c0 = texture(u_tex, v_uv).rgb;
  if (u_thresh > 0.) c0 = max(c0 - u_thresh, 0.);
  vec3 c = c0*w[0];
  for (int i = 1; i < 5; i++){
    vec3 a = texture(u_tex, v_uv + u_dir*float(i)).rgb, b = texture(u_tex, v_uv - u_dir*float(i)).rgb;
    if (u_thresh > 0.){ a = max(a - u_thresh, 0.); b = max(b - u_thresh, 0.); }
    c += (a + b)*w[i];
  }
  o = vec4(c, 1.);
}`;

const FS_FINAL = GLSL_HEAD + `
in vec2 v_uv; out vec4 o;
uniform sampler2D u_tex, u_bloomA, u_bloomB;
uniform float u_bloom, u_chroma, u_grain, u_vig, u_exposure, u_time; uniform vec2 u_res;
// filters
uniform float u_liquid, u_lscale, u_ltime, u_disp, u_prism, u_irid, u_psyche, u_ptime; uniform vec3 u_shake;
uniform float u_kal, u_mir, u_mos, u_half, u_post, u_glitch, u_strobe, u_gmap, u_fbeat; uniform vec3 u_pal[5];
float h(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 3; i++){ s += a*vn(p); p = p*2.03 + vec2(1.7, 9.2); a *= .5; } return s/.875; }
vec3 cospal(float t){ return .5 + .5*cos(6.28318*(t + vec3(0., .33, .67))); }
vec3 spec(float t){ return clamp(vec3(1.5 - abs(4.*t - 3.), 1.5 - abs(4.*t - 2.), 1.5 - abs(4.*t - 1.)), 0., 1.); }
const vec3 LW = vec3(.299, .587, .114);
// luminance averaged over a ~3px ring: colour decisions use this, so hue varies smoothly across a line
// instead of flipping grain by grain (that per-pixel flipping is what reads as low-res)
float lumS(vec2 p){ vec2 r = 3./u_res; float s = dot(texture(u_tex, p).rgb, LW)*.2;
  for (int i = 0; i < 8; i++){ float a = float(i)*.7854; s += dot(texture(u_tex, p + r*vec2(cos(a), sin(a))).rgb, LW)*.1; } return s; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))); }   // interleaved gradient noise, for dithering
void main(){
  float asp = u_res.x/u_res.y;
  // shake + liquid both push the image around, so zoom in a touch to keep the frame edges out of view
  vec2 uv = v_uv;
  // mirror: fold the frame onto itself (1 sides, 2 top-bottom, 3 both)
  if (u_mir > .5){ if (u_mir < 1.5 || u_mir > 2.5) uv.x = .5 - abs(uv.x - .5); if (u_mir > 1.5) uv.y = .5 - abs(uv.y - .5); }
  // kaleidoscope: wedges of the frame mirrored round the centre, turning slowly
  if (u_kal > .5){
    vec2 kp = (uv - .5)*vec2(asp, 1.); float kr = length(kp), seg = 6.28318/u_kal;
    float ka = mod(atan(kp.y, kp.x) + u_ptime*.15, seg); ka = abs(ka - seg*.5);
    uv = vec2(cos(ka), sin(ka))*kr/vec2(asp, 1.) + .5;
  }
  // VHS glitch: bands of lines tear sideways, more on the beat
  if (u_glitch > 0.){
    float band = floor(uv.y*48.), tq = floor(u_time*14.);
    float hb = h(vec2(band, tq));
    if (hb < .08*u_glitch*(1. + 3.*u_fbeat)) uv.x += (h(vec2(band + 7., tq)) - .5)*.12*u_glitch;
    uv.x += sin(uv.y*900. + u_time*40.)*.0006*u_glitch;
  }
  // mosaic: chunkier on the beat
  if (u_mos > 0.){ vec2 bs = vec2(mix(2., 48., u_mos*u_mos)*(1. + .6*u_fbeat))/u_res; uv = (floor(uv/bs) + .5)*bs; }
  uv = (uv - .5)*(1. - u_shake.z - u_liquid*.1) + .5 + u_shake.xy;
  if (u_liquid > 0.){
    // twice domain-warped noise: a slow, molten flow field
    vec2 q = vec2((uv.x - .5)*asp, uv.y - .5)*u_lscale;
    vec2 w = vec2(fbm(q + vec2(0., u_ltime)), fbm(q + vec2(5.2, 1.3) - vec2(u_ltime*.7, 0.)));
    w = vec2(fbm(q + 3.*w + vec2(1.7, 9.2) + u_ltime*.3), fbm(q + 3.*w + vec2(8.3, 2.8) - u_ltime*.2));
    uv += (w - .5)*u_liquid*vec2(.2/asp, .2);
  }
  vec2 c = uv - .5;
  vec2 off = c*u_chroma*.03;
  vec3 col = vec3(texture(u_tex, uv + off).r, texture(u_tex, uv).g, texture(u_tex, uv - off).b);
  if (u_disp > 0.){
    // lens dispersion: radial taps across the spectrum instead of a three-way RGB split
    // 16 taps, dithered per pixel so the spectrum is a smooth smear rather than stepped copies
    vec3 acc = vec3(0.), ws = vec3(0.); float jt = ign(gl_FragCoord.xy)/15.;
    for (int i = 0; i < 16; i++){ float t = clamp(float(i)/15. + jt - .5/15., 0., 1.); vec3 wt = spec(t); acc += texture(u_tex, .5 + c*(1. + (t - .5)*u_disp*.08)).rgb*wt; ws += wt; }
    col = mix(col, acc/ws, clamp(u_disp*3., 0., 1.));
  }
  vec3 bl = texture(u_bloomA, uv).rgb*.5 + texture(u_bloomB, uv).rgb*.7;
  if (u_prism > 0.){
    float a = atan(c.y, c.x*asp)/6.28318 + length(c)*1.5 - u_ptime*.15;
    bl = mix(bl, dot(bl, LW)*cospal(a)*2.2, u_prism);
  }
  col += bl*u_bloom;
  col *= u_exposure;
  float ls = (u_psyche > 0. || u_irid > 0.) ? lumS(uv)*u_exposure*1.8 : 0.;
  if (u_psyche > 0.){
    // gradient-map the luminance through a cycling rainbow over a slow flowing colour field; the forms stay brightest
    float l = clamp(dot(col, LW), 0., 1.2), lh = clamp(ls, 0., 1.2);
    float fl = fbm(uv*vec2(asp, 1.)*2.2 + vec2(u_ptime*.12, -u_ptime*.07));
    vec3 g = cospal(lh*.9 + u_ptime*.25 + fl*.7)*(.3 + .95*smoothstep(0., .9, mix(lh, l, .6)));
    col = mix(col, g, u_psyche);
  }
  if (u_irid > 0.){
    // thin-film sheen: hue follows brightness and the local slope of the image, like oil on chrome
    vec2 sl = vec2(dFdx(ls), dFdy(ls))*4.;                // slope of the smoothed image: a pseudo surface normal
    float l = dot(col, LW);
    vec3 sheen = cospal(ls*1.2 + dot(sl, vec2(.7, .4)) + length(c)*.8 + u_ptime*.08);
    float edge = smoothstep(.02, .25, length(sl));
    col = mix(col, col*(.45 + sheen*1.1), u_irid*smoothstep(.1, .7, ls)) + sheen*edge*u_irid*.12*smoothstep(.05, .5, ls);
  }
  // film-like shoulder: over-bright colour bleeds toward white instead of clipping saturated (that clipping is what reads as neon)
  float mx = max(col.r, max(col.g, col.b)), lm = dot(col, LW);
  col = mix(col, vec3(max(lm, mx*.92)), smoothstep(.8, 2.4, mx)*.85);
  col = col/(1. + max(col - .8, 0.)*.7);
  if (u_glitch > 0.){                                // colour slip and scanlines
    vec2 sl = vec2(.006*u_glitch*(1. + 2.*u_fbeat), 0.);
    col = mix(col, vec3(texture(u_tex, uv + sl).r, col.g, texture(u_tex, uv - sl).b)*u_exposure, u_glitch);
    col *= 1. - .22*u_glitch*(.5 + .5*sin(gl_FragCoord.y*3.14159));
  }
  if (u_gmap > 0.){                                  // gradient map: the whole frame re-coloured through the palette
    float l = clamp(dot(col, LW), 0., 1.)*4.;
    vec3 gm = l < 1. ? mix(u_pal[0], u_pal[1], l) : l < 2. ? mix(u_pal[1], u_pal[2], l - 1.) : l < 3. ? mix(u_pal[2], u_pal[3], l - 2.) : mix(u_pal[3], u_pal[4], l - 3.);
    col = mix(col, gm, u_gmap);
  }
  if (u_post > 0.){ float lv = mix(14., 3., u_post); col = mix(col, floor(col*lv + .5)/lv, smoothstep(0., .25, u_post)); }
  if (u_half > 0.){
    // riso halftone, part of the motion: two inks from the palette, each its own dot screen at its own angle, overprinting on a
    // paper ground. The screens turn and drift slowly and flow with a soft liquid warp; dots swell on the beat and the second ink
    // slips out of register on a kick, then settles.
    float cell = 7.*u_res.y/1080.*(1. + .12*u_fbeat);
    vec2 fc = gl_FragCoord.xy;
    vec2 wq = fc/u_res.y*2.5;
    vec2 warp = (vec2(fbm(wq + vec2(u_ltime*.3, 0.)), fbm(wq + vec2(4.1, -u_ltime*.25))) - .5)*cell*3.;   // the screens flow
    // separation as a riso would: the darker ink carries the shadows, the brighter ink the saturated mid-tones; highlights stay paper
    vec3 inkA = u_pal[1], inkB = u_pal[3];
    if (dot(inkA, LW) < dot(inkB, LW)){ vec3 tmp = inkA; inkA = inkB; inkB = tmp; }
    vec3 paper = mix(u_pal[0], vec3(.95, .93, .89), .55 + .3*step(.5, dot(u_pal[0], LW)));
    float lum = clamp(dot(col, LW), 0., 1.), dk = 1. - lum;
    float sat = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
    float amtB = smoothstep(.3, .95, dk);
    float amtA = clamp(sat*1.4 + .35*smoothstep(.15, .6, dk), 0., 1.)*(1. - .45*amtB);
    float swell = 1. + .18*u_fbeat;
    float angA = .26 + u_ptime*.02, angB = 1.31 - u_ptime*.015;
    vec2 mis = vec2(cos(u_ptime*.7), sin(u_ptime*.5))*1.5 + vec2(1., -.6)*u_fbeat*cell*.9;         // misregistration
    vec2 pa = mat2(cos(angA), -sin(angA), sin(angA), cos(angA))*(fc + warp)/cell + vec2(u_ltime*.15, 0.);
    vec2 pb = mat2(cos(angB), -sin(angB), sin(angB), cos(angB))*(fc + warp + mis)/cell - vec2(0., u_ltime*.12);
    float aa = 1.2/cell;
    float dA = 1. - smoothstep(-aa, aa, length(fract(pa) - .5) - sqrt(amtA)*.6*swell);
    float dB = 1. - smoothstep(-aa, aa, length(fract(pb) - .5) - sqrt(amtB)*.6*swell);
    vec3 riso = paper*mix(vec3(1.), inkA*.92, dA)*mix(vec3(1.), inkB*.92, dB);           // inks overprint
    col = mix(col, riso, u_half);
  }
  if (u_strobe > 0.) col = mix(col, 1. - col, u_strobe*step(.72, u_fbeat));   // a flash of negative on a kick
  col *= 1. - u_vig*smoothstep(.35, .95, length(v_uv - .5)*1.3);
  col += (h(gl_FragCoord.xy + fract(u_time)*91.) - .5)*u_grain*.12;
  col += (ign(gl_FragCoord.xy) - .5)/255.;   // sub-bit dither: the dark gradients (vignette, bloom falloff) stop banding when quantised to 8 bits. Fixed in place, not re-rolled each frame: moving noise costs a video encoder bits and blocks it up
  o = vec4(clamp(col, 0., 1.), 1.);
}`;
/* ---- GL renderer -------------------------------------------- */
const canvas = $('gl');
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
let GL_OK = !!gl, HAS_FLOAT = false;
const progs = {};
let FBO = {};            // scene, trailA/B, bloom targets
let simTex = [], simOri = [], simFbo = [], simCur = 0, simS = 0;
let W = 1, H = 1;
const emptyVAO = gl ? gl.createVertexArray() : null;

function compile(type, src) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n').slice(0, 4000));
  return s;
}
function program(name, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + gl.getProgramInfoLog(p));
  const uni = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); const nm = a.name.replace('[0]', ''); uni[nm] = gl.getUniformLocation(p, a.name); }
  progs[name] = { p, u: uni };
}
function use(name) { const o = progs[name]; gl.useProgram(o.p); return o.u; }

function makeTarget(w, h, float) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  const half = HAS_FLOAT;
  gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  return { tex: t, fbo: f, w, h };
}
function freeTarget(t) { if (!t) return; gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); }

function buildTargets() {
  for (const k in FBO) { if (Array.isArray(FBO[k])) FBO[k].forEach(freeTarget); else freeTarget(FBO[k]); }
  FBO = {};
  FBO.scene = makeTarget(W, H);
  FBO.trail = [makeTarget(W, H), makeTarget(W, H)];
  const q = (d) => [Math.max(2, W >> d), Math.max(2, H >> d)];
  FBO.b1 = [makeTarget(...q(2)), makeTarget(...q(2))];
  FBO.b2 = [makeTarget(...q(3)), makeTarget(...q(3))];
  FBO.mdens = makeTarget(W, H);   // full-res density for liquid-metal pooling (half-res looked blocky)
  FBO.trailCur = 0;
  clearTargets();
}
function clearTargets() {
  if (!GL_OK || !FBO.scene) return;
  const bg = hexToRgb(S.palette[0]);
  for (const t of [FBO.scene, FBO.trail[0], FBO.trail[1]]) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT); }
}

/* Particle state: RGBA32F, xy = position (plate units), zw = velocity.
   A second texture, written in the same pass (MRT), holds each piece's orientation: angle, spin, hop timer, rock phase. */
function simTexture(Sz, data) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, Sz, Sz, 0, gl.RGBA, gl.FLOAT, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
function buildSim() {
  const Sz = DENSITY[S.density].s; simS = Sz;
  simTex.concat(simOri).forEach(t => gl.deleteTexture(t)); simFbo.forEach(f => gl.deleteFramebuffer(f)); simTex = []; simOri = []; simFbo = [];
  const data = new Float32Array(Sz * Sz * 4), ori = new Float32Array(Sz * Sz * 4), ex = plateExt();
  for (let i = 0; i < Sz * Sz; i++) {
    let x, y;
    if (S.shape === 0) { x = (Math.random() * 2 - 1) * ex.hx; y = (Math.random() * 2 - 1) * ex.hy; }
    else { const r = Math.sqrt(Math.random()) * ex.R, a = Math.random() * 6.2832; x = r * Math.cos(a); y = r * Math.sin(a); }
    data[i * 4] = x; data[i * 4 + 1] = y;
    ori[i * 4] = Math.random() * 6.2832; ori[i * 4 + 3] = Math.random() * 6.2832;
  }
  for (let k = 0; k < 2; k++) {
    const t = simTexture(Sz, data), o = simTexture(Sz, ori);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, o, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    simTex.push(t); simOri.push(o); simFbo.push(f);
  }
  simCur = 0;
}

/* The stage is an artboard of the chosen ratio, centred in the space between header and footer. */
let outOverride = null;            // {w,h} in device px while exporting
const frameRect = { w: 1, h: 1 };  // css px
function layoutCanvas() {
  if (BACKDROP) {                                                  // exported backdrop: the canvas is the whole window
    frameRect.w = Math.max(40, window.innerWidth); frameRect.h = Math.max(40, window.innerHeight);
    canvas.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;';
    return;
  }
  const r = RATIOS[S.ratio], availW = window.innerWidth - 48, availH = window.innerHeight - 56 - 54;
  const k = Math.min(availW / r.w, availH / r.h);
  frameRect.w = Math.max(40, Math.floor(r.w * k)); frameRect.h = Math.max(40, Math.floor(r.h * k));
  canvas.style.width = frameRect.w + 'px'; canvas.style.height = frameRect.h + 'px';
  canvas.style.left = Math.round((window.innerWidth - frameRect.w) / 2) + 'px';
  canvas.style.top = Math.round(56 + (availH - frameRect.h) / 2) + 'px';
}
function resize(force) {
  layoutCanvas();
  const dpr = Math.min(window.devicePixelRatio || 1, BACKDROP ? 1.5 : 2) * S.scale;   // a backdrop caps at 1.5x: it runs all day behind a page
  const w = outOverride ? outOverride.w : Math.max(2, Math.round(frameRect.w * dpr));
  const h = outOverride ? outOverride.h : Math.max(2, Math.round(frameRect.h * dpr));
  if (!force && w === W && h === H && FBO.scene) return;
  W = w; H = h; canvas.width = W; canvas.height = H;
  if (GL_OK) buildTargets();
}

/* Uniforms every plate-aware program shares. */
/* Plate extent. fit: a plate sitting inside the frame. fill: the pattern spans the whole frame at any ratio
   (square -> the frame rectangle; circle / n-fold -> a disc big enough to cover the frame corners). */
function plateExt() {
  const asp = W / H;
  if (S.fill) return { hx: asp, hy: 1, R: Math.hypot(asp, 1), msx: Math.max(1, asp), msy: Math.max(1, 1 / asp) };
  return { hx: 1, hy: V.aspect, R: 1, msx: 1, msy: 1 };
}
const mixBuf = new Float32Array(24);
function setField(u, st) {
  const x = plateExt();
  gl.uniform1i(u.u_shape, S.shape); gl.uniform1i(u.u_fam, Math.min(S.fam, FAMS[S.shape].length - 1));
  gl.uniform1f(u.u_n, plate.n); gl.uniform1f(u.u_m, plate.m);
  gl.uniform2f(u.u_ext, x.hx, x.hy); gl.uniform2f(u.u_ms, x.msx, x.msy); gl.uniform1f(u.u_R, x.R); gl.uniform1f(u.u_fill, S.fill);
  gl.uniform1f(u.u_sgn, PAT.sgn); gl.uniform1f(u.u_wa, V.wave); gl.uniform1f(u.u_wb, PAT.wb); gl.uniform1f(u.u_ph1, PAT.ph1); gl.uniform1f(u.u_ph2, PAT.ph2);
  gl.uniform1i(u.u_nmix, Math.round(V.cplx));
  for (let i = 0; i < 6; i++) { const t = PAT.mix[i]; mixBuf.set([t.dn, t.dm, t.amp, S.shape === 1 ? t.ph * 0.5 : t.ph], i * 4); }
  gl.uniform4fv(u.u_mix, mixBuf);
  gl.uniform1f(u.u_edge, V.edge); gl.uniform1f(u.u_harm, V.harm);
  gl.uniform1f(u.u_symN, V.symN); gl.uniform1f(u.u_wtime, plate.warpT); gl.uniform1f(u.u_warp, V.warp); gl.uniform1f(u.u_wscale, V.warpScale);
}
function setPal(u) { if (u && u.u_pal) gl.uniform3fv(u.u_pal, palFlat); }

let palFlat = new Float32Array(15);
const palCur = new Float32Array(15); let palInit = false;
const palReact = { rot: 0, seen: 0 };    // beat colour swap: how far the three main colours have rotated
function updatePalette(dt, snap) {
  // colourways crossfade; hue shift + saturation are applied once per frame, in JS, to all five colours.
  // Reactive colour: on a beat the three main colours may rotate places (crossfading); bass and beat pump saturation and
  // brightness, and the background flushes toward colour 1 on a hit.
  if (AU.hits !== palReact.seen) { palReact.seen = AU.hits; if (Math.random() < V.colBeat) palReact.rot = (palReact.rot + 1) % 3; }
  const hs = V.hue + plate.hueAcc, k = (snap || !palInit) ? 1 : 1 - Math.exp(-dt * (3.2 + 6 * V.colBeat));
  const pump = V.colPulse * (0.6 * F.bass + 0.8 * F.beat);
  for (let i = 0; i < 5; i++) {
    const src = (i >= 1 && i <= 3) ? 1 + ((i - 1 + palReact.rot) % 3) : i;
    const t = hexToRgb(S.palette[src]);
    for (let c = 0; c < 3; c++) palCur[i * 3 + c] += (t[c] - palCur[i * 3 + c]) * k;
    const r = palCur[i * 3], g = palCur[i * 3 + 1], b = palCur[i * 3 + 2];
    if (i === 0) {                                           // plate/background keeps its identity, but flushes on a hit
      const fl = V.colPulse * F.beat * 0.22, c1 = hexToRgb(S.palette[1 + (palReact.rot % 3)]);
      palFlat.set([r + (c1[0] - r) * fl, g + (c1[1] - g) * fl, b + (c1[2] - b) * fl], 0); continue;
    }
    let [h, s, v] = rgbToHsv(r, g, b);
    h = ((h + hs) % 360 + 360) % 360; s = clamp(s * V.sat * (1 + 0.35 * pump), 0, 1); v = clamp(v * (1 + 0.3 * pump), 0, 1);
    palFlat.set(hsvToRgb(h, s, v), i * 3);
  }
  palInit = true;
}

/* Blender-baked material atlas */
let matTex = null;
function loadMatcap() {
  matTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, matTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([90, 90, 96, 255]));
  const img = new Image();
  img.onload = () => {
    gl.bindTexture(gl.TEXTURE_2D, matTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  img.src = MATCAP_URL;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
}
/* PNG overlays for social assets: one per frame ratio, stretched to the frame. Not saved with looks (they change every time). */
const overlays = {};   // ratio index -> { tex, name, w, h }
function setOverlay(ratioIdx, img, name) {
  if (overlays[ratioIdx]) gl.deleteTexture(overlays[ratioIdx].tex);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D);                                  // clean when the frame is smaller than the png
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  overlays[ratioIdx] = { tex, name, w: img.naturalWidth || img.width, h: img.naturalHeight || img.height };
}
const view = { rot: 0, tilt: 0, zoom: 1 };   // fill mode pins this to identity: an infinite plate, fixed to the screen
function setMatcap(u) {
  bindTex(3, matTex); gl.uniform1i(u.u_mc, 3);
  gl.uniform1f(u.u_rot, view.rot); gl.uniform1f(u.u_tilt, view.tilt); gl.uniform1f(u.u_envmix, V.envmix);
}

function initGL() {
  HAS_FLOAT = !!gl.getExtension('EXT_color_buffer_float');
  gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear');
  program('update', VS_FULL, FS_UPDATE);
  program('particle', VS_PARTICLE, FS_PARTICLE);
  program('material', VS_FULL, FS_MATERIAL);
  program('trail', VS_FULL, FS_TRAIL);
  program('blur', VS_FULL, FS_BLUR);
  program('final', VS_FULL, FS_FINAL);
  program('overlay', VS_FULL, FS_OVERLAY);
  program('mdens', VS_MDENS, FS_MDENS);      // liquid metal pooling: bead density splat, then the pool surface
  program('mpool', VS_FULL, FS_MPOOL);
  gl.bindVertexArray(emptyVAO);
  loadMatcap(); buildSim(); resize();
}

function drawFull() { gl.drawArrays(gl.TRIANGLES, 0, 3); }
function bindTex(unit, tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); }
function target(t) { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null); gl.viewport(0, 0, t ? t.w : W, t ? t.h : H); }

const ptr = { x: 0, y: 0, down: false, px: 0, py: 0, str: 0 };
const fxClock = { liq: 0, col: 0, t: 0 };
const beatMark = { n: 0, t: -99, c: 0 };   // last beat time, for bubble pops   // filter time: liquid flow, colour cycle, shake/melt

function renderFrame(dt, snapPal) {
  const mat = MATS[S.mat], isP = mat.kind === 'p';
  const simOn = isP;
  updatePalette(dt, snapPal);
  const asp = W / H;
  view.rot = S.fill ? 0 : plate.rot; view.tilt = S.fill ? 0 : V.tilt * Math.PI / 180; view.zoom = S.fill ? 1 : V.zoom;
  const M = plateMatrix(view.rot, view.tilt, view.zoom, asp, S.fill);
  const Hm = mat3Inv(M);

  // pointer -> plate coords (for "bowing" the plate)
  let pz = 0, pxp = 0, pyp = 0;
  if (ptr.down) {
    const rc = canvas.getBoundingClientRect();
    const ndc = [(ptr.x - rc.left) / rc.width * 2 - 1, 1 - (ptr.y - rc.top) / rc.height * 2];
    const q = [Hm[0] * ndc[0] + Hm[3] * ndc[1] + Hm[6], Hm[1] * ndc[0] + Hm[4] * ndc[1] + Hm[7], Hm[2] * ndc[0] + Hm[5] * ndc[1] + Hm[8]];
    if (q[2] > 0.01) { pxp = q[0] / q[2]; pyp = q[1] / q[2]; pz = 1; }
  }
  if (ptr.down && !ptr.was && mat.id === 'liquid' && pz) spawnSplash(pxp, pyp, 1.3);   // tap the water
  ptr.was = ptr.down;
  const gr = V.gravDir * Math.PI / 180;

  // 1. particles
  if (simOn && !S.paused) {
    const u = use('update'); setField(u);
    target({ fbo: simFbo[1 - simCur], w: simS, h: simS });
    bindTex(0, simTex[simCur]); gl.uniform1i(u.u_state, 0); bindTex(1, simOri[simCur]); gl.uniform1i(u.u_orient, 1);
    gl.uniform1f(u.u_disco, mat.id === 'disco' ? 1 : 0); gl.uniform1f(u.u_spin, V.spin); gl.uniform1f(u.u_flip, V.flip); gl.uniform1f(u.u_beat, F.beat);
    gl.uniform1f(u.u_hop, P.dance * (F.beat + 0.25 * F.bass));   // dance: grains hop on the beat, simmer with the bass
    gl.uniform1f(u.u_dt, Math.min(dt, 0.05)); gl.uniform1f(u.u_amp, V.amp); gl.uniform1f(u.u_jit, V.jitter); gl.uniform1f(u.u_settle, V.settle);
    gl.uniform1f(u.u_seed, Math.random() * 100); gl.uniform1f(u.u_loose, mat.id === 'bugs' ? V.bloose : mat.id === 'disco' || mat.id === 'metal' ? V.loose : 0); gl.uniform1f(u.u_massK, mat.id === 'metal' || mat.id === 'bugs' ? 1 : 0); gl.uniform1f(u.u_seek, mat.id === 'bugs' ? V.bgather : 1);
    gl.uniform1f(u.u_bug, mat.id === 'bugs' ? 1 : 0); gl.uniform1f(u.u_crawl, V.bcrawl); gl.uniform1f(u.u_wander, V.bwander); gl.uniform1f(u.u_time, plate.time);
    gl.uniform2f(u.u_grav, Math.cos(gr) * V.gravity * 10, Math.sin(gr) * V.gravity * 10);
    gl.uniform4f(u.u_ptr, pxp, pyp, pz * 2.2, 0.25);
    gl.disable(gl.BLEND); drawFull();
    simCur = 1 - simCur;
  }

  // 2. scene
  target(FBO.scene);
  const bg = hexToRgb(S.palette[0]);
  gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT);
  {
    const u = use('material'); setField(u); setPal(u);
    gl.uniformMatrix3fv(u.u_H, false, new Float32Array(Hm));
    setMatcap(u);
    gl.uniform1i(u.u_mat, mat.mat); gl.uniform1i(u.u_colMode, S.colMode);
    gl.uniform1f(u.u_time, plate.time); gl.uniform1f(u.u_phase, plate.phase); gl.uniform1f(u.u_amp, V.amp);
    gl.uniform1f(u.u_thick, V.thick); gl.uniform1f(u.u_gloss, V.gloss); gl.uniform1f(u.u_glow, V.glow);
    gl.uniform1f(u.u_ripple, V.ripple);
    gl.uniform1f(u.u_prism, V.prism); gl.uniform1f(u.u_rings, V.rings); gl.uniform1f(u.u_bead, V.bead);
    { // the pattern's wavenumber (how fast f changes per plate unit), so the slime band has a real width in every shape
      const pe = plateExt();
      const kk = S.shape === 0 ? 0.5 * Math.PI * Math.hypot(plate.n * pe.msx / pe.hx, plate.m * pe.msy / pe.hy)
               : S.shape === 1 ? Math.PI * (0.3 * plate.m + 0.5 * plate.n + 0.25) / pe.R
               : 0.85 * (plate.n + plate.m) / pe.R;
      const organic = (S.shape === 0 && S.fam === 3) || (S.shape === 1 && S.fam === 2);   // several modes mixed: the field swings less, so its band would bloat
      gl.uniform1f(u.u_kk, kk * (organic ? 0.55 : 1)); } gl.uniform1f(u.u_trans, V.trans); gl.uniform1f(u.u_flow, V.flow);
    { const n = Math.min(splashes.length, 16), A = new Float32Array(64), B = new Float32Array(64);
      for (let i = 0; i < n; i++) { const e = splashes[i]; A.set([e.x, e.y, plate.time - e.t0, e.amp], i * 4); B.set([e.size, e.seed, 0, 0], i * 4); }
      gl.uniform1i(u.u_nspl, n); gl.uniform4fv(u.u_spl, A); gl.uniform4fv(u.u_spl2, B); }
    { // audio + material controls for quartz / soap film
      if (AU.hits !== beatMark.n) { beatMark.n = AU.hits; beatMark.t = plate.time; beatMark.c = (beatMark.c + 1) % 1000; }
      gl.uniform1f(u.u_beat, F.beat); gl.uniform1f(u.u_bass, F.bass); gl.uniform1f(u.u_high, F.high); gl.uniform1f(u.u_level, F.level);
      gl.uniform1f(u.u_beatAge, plate.time - beatMark.t); gl.uniform1i(u.u_beatN, beatMark.c);
      gl.uniform1f(u.u_bubSize, V.bubSize); gl.uniform1f(u.u_pop, V.pop);
      gl.uniform1f(u.u_cSize, V.cSize); gl.uniform1f(u.u_cDens, V.cDens); gl.uniform1f(u.u_spread, V.spread); }
    gl.uniform1f(u.u_outline, S.fill ? 0 : V.outline); gl.uniform1f(u.u_contrast, V.contrast); gl.uniform1f(u.u_pxs, H / frameRect.h);
    gl.disable(gl.BLEND); drawFull();
  }
  // liquid metal pooling: beads close together fuse into mercury. Splat every bead's kernel into the density buffer, then draw the pool
  // surface wherever the density is over the threshold; the beads are drawn on top, so a lone bead looks exactly as before.
  const poolOn = simOn && mat.id === 'metal' && V.pool > 0.02 && HAS_FLOAT && !!FBO.mdens;
  const poolThr = 1.5 - V.pool;                    // 1.5 (never) .. 0.5 (even a lone bead's skirt): the density where mercury stands
  if (poolOn) {
    const D = FBO.mdens, n0 = Math.min(Math.round(V.drops), simS * simS), px0 = V.dropSize * (H / frameRect.h);
    const u = use('mdens'); target(D); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    bindTex(0, simTex[simCur]); gl.uniform1i(u.u_state, 0); gl.uniform1i(u.u_S, simS);
    gl.uniformMatrix3fv(u.u_Hinv, false, new Float32Array(M)); gl.uniform1f(u.u_psz, px0); gl.uniform1f(u.u_dsc, D.w / W);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.POINTS, 0, n0);
    target(FBO.scene);
    const q = use('mpool'); setPal(q); setMatcap(q);
    bindTex(4, D.tex); gl.uniform1i(q.u_dens, 4); gl.uniform2f(q.u_dtx, 1 / D.w, 1 / D.h);
    gl.uniform1f(q.u_pthr, poolThr); gl.uniform1f(q.u_gloss, V.gloss);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); drawFull(); gl.disable(gl.BLEND);
  }
  if (simOn) {
    const u = use('particle'); setField(u); setPal(u);
    bindTex(0, simTex[simCur]); gl.uniform1i(u.u_state, 0); gl.uniform1i(u.u_S, simS);
    bindTex(1, simOri[simCur]); gl.uniform1i(u.u_orient, 1); gl.uniform1f(u.u_shard, V.shardy);
    setMatcap(u);
    gl.uniform1i(u.u_kind, mat.id === 'glitter' ? 1 : mat.id === 'metal' ? 2 : mat.id === 'disco' ? 3 : mat.id === 'bugs' ? 5 : 0); gl.uniform1f(u.u_gloss, V.gloss);
    gl.uniformMatrix3fv(u.u_Hinv, false, new Float32Array(M));
    const dprS = H / frameRect.h;
    gl.uniform1f(u.u_psz, (mat.id === 'bugs' ? V.bsize : mat.id === 'metal' ? V.dropSize : mat.id === 'disco' ? V.tileSize * (1 - 0.78 * V.fine) : V.grain) * dprS * (mat.id === 'glitter' ? 1.3 : 1));
    gl.uniform1f(u.u_fine, mat.id === 'disco' ? V.fine : 0);
    gl.uniform1f(u.u_phase, plate.phase); gl.uniform1f(u.u_rock, V.rock); gl.uniform1f(u.u_bwob, V.bwob); gl.uniform1f(u.u_dtv, Math.min(dt, 0.05));
    gl.uniform1f(u.u_prism, V.prism); gl.uniform1f(u.u_pnorm, mat.id === 'glitter' ? Math.min(1, 14000 / (simS * simS)) : 1);
    gl.uniform1f(u.u_time, plate.time); gl.uniform1f(u.u_sparkle, V.sparkle); gl.uniform1f(u.u_glow, V.glow);
    bindTex(4, FBO.mdens ? FBO.mdens.tex : null); gl.uniform1i(u.u_dens, 4); gl.uniform2f(u.u_dinv, 1 / W, 1 / H); gl.uniform1f(u.u_pthr, poolOn ? poolThr : 0);
    gl.enable(gl.BLEND);
    if (mat.id === 'glitter') gl.blendFunc(gl.ONE, gl.ONE); else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    // glass confetti: many more, much smaller pieces
    const count = mat.id === 'disco' ? Math.min(Math.round(V.shards * (1 + 6 * V.fine)), simS * simS) : mat.id === 'bugs' ? Math.min(Math.round(V.bdrops), simS * simS) : mat.id === 'metal' ? Math.min(Math.round(V.drops), simS * simS) : simS * simS;
    if (mat.id === 'disco' && V.fine < 0.92) { gl.uniform1i(u.u_pass, 0); gl.drawArrays(gl.POINTS, 0, count); }   // every shadow first, then every tile over them (fine confetti casts none)
    gl.uniform1i(u.u_pass, 1); gl.drawArrays(gl.POINTS, 0, count);
    gl.disable(gl.BLEND);
  }

  // filter clocks: integrated, so moving a speed slider never makes the flow jump
  const fdt = Math.min(dt, 0.05);
  fxClock.liq += fdt * V.fLiqSpeed; fxClock.col += fdt * V.fPsySpeed; fxClock.t += fdt;

  // 3. trails (max of fresh frame and decayed history; melt drips the history)
  const cur = FBO.trailCur, nxt = 1 - cur;
  {
    const u = use('trail'); target(FBO.trail[nxt]);
    bindTex(0, FBO.scene.tex); bindTex(1, FBO.trail[cur].tex);
    gl.uniform1i(u.u_scene, 0); gl.uniform1i(u.u_prev, 1); gl.uniform1f(u.u_trail, V.trails);
    gl.uniform1f(u.u_melt, V.fMelt); gl.uniform1f(u.u_ftime, fxClock.t); gl.uniform1f(u.u_zfb, V.fZoom);
    drawFull(); FBO.trailCur = nxt;
  }
  const trailTex = FBO.trail[nxt].tex;

  // 4. bloom: bright-pass + separable blur at 1/4 and 1/8
  {
    const u = use('blur');
    const pass = (src, dst, dx, dy, th) => { target(dst); bindTex(0, src); gl.uniform1i(u.u_tex, 0); gl.uniform2f(u.u_dir, dx, dy); gl.uniform1f(u.u_thresh, th); drawFull(); };
    pass(trailTex, FBO.b1[0], 1.5 / FBO.b1[0].w, 0, 0.8);
    pass(FBO.b1[0].tex, FBO.b1[1], 0, 1.5 / FBO.b1[0].h, 0);
    pass(FBO.b1[1].tex, FBO.b2[0], 2.5 / FBO.b2[0].w, 0, 0);
    pass(FBO.b2[0].tex, FBO.b2[1], 0, 2.5 / FBO.b2[0].h, 0);
  }

  // 5. final
  {
    const u = use('final'); target(null);
    bindTex(0, trailTex); bindTex(1, FBO.b1[1].tex); bindTex(2, FBO.b2[1].tex);
    gl.uniform1i(u.u_tex, 0); gl.uniform1i(u.u_bloomA, 1); gl.uniform1i(u.u_bloomB, 2);
    gl.uniform1f(u.u_bloom, V.bloom); gl.uniform1f(u.u_chroma, V.chroma); gl.uniform1f(u.u_grain, P.grainFx);
    gl.uniform1f(u.u_vig, P.vignette); gl.uniform1f(u.u_exposure, V.exposure); gl.uniform1f(u.u_time, plate.time);
    gl.uniform2f(u.u_res, W, H);
    gl.uniform1f(u.u_liquid, V.fLiquid); gl.uniform1f(u.u_lscale, V.fLiqScale); gl.uniform1f(u.u_ltime, fxClock.liq);
    gl.uniform1f(u.u_disp, V.fDisperse); gl.uniform1f(u.u_prism, V.fPrism); gl.uniform1f(u.u_irid, V.fIrid);
    gl.uniform1f(u.u_psyche, V.fPsyche); gl.uniform1f(u.u_ptime, fxClock.col);
    gl.uniform1f(u.u_kal, Math.round(V.fKaleido)); gl.uniform1f(u.u_mir, Math.round(V.fMirror)); gl.uniform1f(u.u_mos, V.fMosaic);
    gl.uniform1f(u.u_half, V.fHalftone); gl.uniform1f(u.u_post, V.fPoster); gl.uniform1f(u.u_glitch, V.fGlitch);
    gl.uniform1f(u.u_strobe, V.fStrobe); gl.uniform1f(u.u_gmap, V.fGradMap); gl.uniform1f(u.u_fbeat, F.beat); setPal(u);
    { // beat shake: a little all the time, a lot on the kick
      const k = V.fShake * (0.2 + 0.8 * F.beat), t = fxClock.t;
      const sx = (Math.sin(t * 41.3) + 0.6 * Math.sin(t * 23.9 + 1.7) + 0.3 * Math.sin(t * 71.1)) * 0.0075 * k;
      const sy = (Math.sin(t * 37.7 + 0.4) + 0.6 * Math.sin(t * 29.3 + 2.2) + 0.3 * Math.sin(t * 63.7)) * 0.0075 * k;
      gl.uniform3f(u.u_shake, sx, sy, V.fShake * 0.03);
    }
    drawFull();
  }

  // 6. overlay: the uploaded png for this frame ratio, alpha-blended over the finished image (so it is in previews, pngs and video alike)
  const ov = S.overlay && overlays[S.ratio];
  if (ov) {
    const u = use('overlay'); target(null);
    bindTex(0, ov.tex); gl.uniform1i(u.u_ov, 0);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    drawFull(); gl.disable(gl.BLEND);
  }
}
/* ---- Audio: the SEND ---------------------------------------- */
const AU = { ctx:null, el:null, src:null, an:null, out:null, recDest:null, mic:null, micSrc:null, url:null,
             bins:null, prev:null, run:{}, flux:[], lastBeat:0, loop:false, mode:'none', pitchS:0, centS:0, fluxS:0, hits:0 };
/* Beat tracker. Onsets come from the low end (kick) first, the whole spectrum second; thresholds adapt over ~1.5 s
   (in seconds, so it behaves the same at any frame rate). Onsets feed a tempo estimate; once it is confident, a
   flywheel keeps the pulse going through gaps, and real onsets near the expected beat re-lock its phase. */
function beatReset() { AU.bt = { low: { m: 0, v: 0 }, broad: { m: 0, v: 0 }, ons: [], lastKick: -9, lastOther: -9, lastOnBeat: -9, lastFire: -9, period: 0, conf: 0, next: 0, missed: 0 }; }
beatReset();
function fireBeat(now, s) {
  const B = AU.bt; if (now - B.lastFire < 0.16) return false;
  B.lastFire = now; F.beat = Math.max(F.beat, s); AU.hits++; return true;
}
function estimateTempo() {
  const B = AU.bt, o = B.ons; if (o.length < 5) return;
  const iv = []; for (let i = 1; i < o.length; i++) for (let j = 1; j <= 3 && i - j >= 0; j++) iv.push(o[i] - o[i - j]);
  let best = 0, bp = 0;
  for (let p = 0.33; p <= 1.0; p += 0.004) {          // 60–180 bpm
    let s = 0; for (const d of iv) { const k = Math.round(d / p); if (k < 1 || k > 4) continue; const e = Math.abs(d - k * p) / p; if (e < 0.06) s += (1 - e / 0.06) / k; }
    if (p >= 0.4 && p <= 0.75) s *= 1.12;            // lean toward 80–150 bpm when two readings explain the onsets equally
    if (s > best) { best = s; bp = p; }
  }
  B.conf = Math.min(1, best / ((o.length - 1) * 1.6));
  if (!B.period || Math.abs(bp - B.period) / B.period > 0.08) B.period = bp; else B.period += (bp - B.period) * 0.3;
}
function trackBeats(dt, lowF, broadF) {
  const B = AU.bt, now = performance.now() / 1000, a = 1 - Math.exp(-dt / 1.5);
  const z = (x, st) => { st.m += (x - st.m) * a; st.v += ((x - st.m) * (x - st.m) - st.v) * a; return (x - st.m) / Math.sqrt(st.v + 1e-6); };
  const zl = z(lowF, B.low), zb = z(broadF, B.broad);
  // kicks and other hits are tracked apart, so a hat between two kicks can't block the next kick
  const kickOn = zl > P.beatSens && lowF > 0.03 && now - B.lastKick > 0.2;
  const otherOn = !kickOn && zb > P.beatSens * 1.35 && broadF > 0.015 && now - B.lastOther > 0.2 && now - B.lastKick > 0.1;
  if (kickOn) B.lastKick = now; if (otherOn) B.lastOther = now;
  const kicks = now - B.lastKick < 3;            // music with a kick: only the kick counts as the beat
  const counts = kickOn || (otherOn && !kicks);
  const locked = B.conf > 0.35 && B.period > 0;
  if (counts) { B.ons.push(now); while (B.ons.length > 24 || (B.ons.length && now - B.ons[0] > 10)) B.ons.shift(); estimateTempo(); }
  if (kickOn || otherOn) {
    if (locked) {
      let d = (now - B.next) % B.period; if (d > B.period / 2) d -= B.period; if (d < -B.period / 2) d += B.period;
      if (counts && Math.abs(d) < B.period * 0.25) { B.next = now + B.period; B.missed = 0; B.lastOnBeat = now; fireBeat(now, 1); }   // on the beat: re-lock
      else if (kickOn) fireBeat(now, 0.5);       // a syncopated kick gets a lighter push; off-beat hats/snares don't count
    } else if (counts) { fireBeat(now, 1); B.lastOnBeat = now; B.next = now + (B.period || 0.5); }
  }
  if (locked) {
    if (now >= B.next) {                         // flywheel: keep pulsing through a missed kick, fading over ~4 misses
      if (now - B.lastOnBeat > B.period * 0.3) { B.missed++; fireBeat(now, 0.8 * Math.max(0, 1 - (B.missed - 1) / 4)); }
      B.next += B.period; if (B.next < now) B.next = now + B.period;
      if (B.missed > 4) { B.conf = 0; B.missed = 0; }   // the beat really stopped (a breakdown): let go
    }
    const ph = 1 - (B.next - now) / B.period;
    F.groove += (0.5 + 0.5 * Math.cos(6.2832 * ph) - F.groove) * (1 - Math.pow(0.5, dt * 60));
  } else F.groove *= Math.pow(0.95, dt * 60);
}
function tempoBpm() { return AU.bt.conf > 0.35 && AU.bt.period ? Math.round(60 / AU.bt.period) : 0; }
const BANDS = { sub:[20,80], bass:[80,250], mid:[250,2000], high:[2000,6000], air:[6000,16000] };

function ensureAudio() {
  if (AU.ctx) { if (AU.ctx.state === 'suspended') AU.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  AU.ctx = new AC();
  AU.an = AU.ctx.createAnalyser(); AU.an.fftSize = 2048; AU.an.smoothingTimeConstant = 0.25;
  AU.out = AU.ctx.createGain(); AU.out.connect(AU.ctx.destination);
  AU.recDest = AU.ctx.createMediaStreamDestination();
  AU.bins = new Uint8Array(AU.an.frequencyBinCount); AU.prev = new Float32Array(AU.an.frequencyBinCount);
  AU.td = new Uint8Array(AU.an.fftSize);
}
function fmtTime(t) { if (!isFinite(t)) t = 0; return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'); }

/* The track is decoded to memory and played through the graph directly (no <audio> element in the path),
   so the only thing that can stop it is the browser's autoplay rule — which we detect and report. */
AU.buf = null; AU.node = null; AU.playing = false; AU.pos = 0; AU.t0 = 0; AU.token = 0;
function setStatus(msg) { $('audio-name').textContent = msg; }
function syncPlayBtn() {
  const b = $('btn-play'); b.textContent = AU.playing ? 'pause' : 'play'; b.classList.toggle('active', AU.playing);
}
function stopNode() {
  if (!AU.node) return;
  AU.token++;
  try { AU.node.onended = null; AU.node.stop(); } catch (_) {}
  try { AU.node.disconnect(); } catch (_) {}
  AU.node = null;
}
function trackLen() { return AU.buf ? AU.buf.duration : 0; }
function curTime() {
  if (AU.mode !== 'file' || !AU.buf) return 0;
  if (!AU.playing) return AU.pos;
  const d = AU.buf.duration, t = AU.ctx.currentTime - AU.t0;
  return clamp(AU.loop ? t % d : t, 0, d);
}
function startAt(off) {
  stopNode();
  const s = AU.ctx.createBufferSource(); s.buffer = AU.buf; s.loop = AU.loop;
  s.connect(AU.an); s.connect(AU.out); s.connect(AU.recDest);
  const tok = ++AU.token;
  s.onended = () => { if (tok !== AU.token) return; AU.playing = false; AU.pos = 0; AU.node = null; syncPlayBtn(); };
  s.start(0, clamp(off, 0, Math.max(0, AU.buf.duration - 0.01)));
  AU.node = s; AU.t0 = AU.ctx.currentTime - off; AU.playing = true;
}
function pausePlayback() { if (!AU.playing) return; AU.pos = curTime(); stopNode(); AU.playing = false; }
function seekTo(t) { t = clamp(t, 0, trackLen()); if (AU.playing) startAt(t); else AU.pos = t; }

function stopSources() {
  stopNode(); AU.playing = false; AU.pos = 0; AU.buf = null;
  if (AU.micSrc) { try { AU.micSrc.disconnect(); } catch (_) {} AU.micSrc = null; }
  if (AU.mic) { AU.mic.getTracks().forEach(t => t.stop()); AU.mic = null; }
  AU.mode = 'none'; $('btn-mic').classList.remove('active'); syncPlayBtn(); beatReset();
}
function decodeBuffer(ab) {
  return new Promise((res, rej) => { const p = AU.ctx.decodeAudioData(ab, res, rej); if (p && p.catch) p.catch(rej); });
}
async function loadAudioFile(file) {
  if (!file) return;
  ensureAudio(); stopSources();
  const nm = file.name.replace(/\.[^.]+$/, '');
  setStatus('decoding ' + nm + '…'); $('btn-play').disabled = true; $('scrub').disabled = true;
  try {
    const buf = await decodeBuffer(await file.arrayBuffer());
    AU.buf = buf; AU.mode = 'file'; AU.pos = 0; AU.out.gain.value = 1;
    setStatus(nm); $('btn-play').disabled = false; $('scrub').disabled = false; $('drop-hint').classList.add('hidden');
    try { await AU.ctx.resume(); } catch (_) {}
    if (AU.ctx.state === 'running') startAt(0);
    else toast('press play to start the audio');          // the browser is holding the audio context until a click
    syncPlayBtn();
  } catch (e) {
    AU.mode = 'none'; setStatus('could not decode ' + file.name);
    toast('this browser could not decode the file' + (e && e.message ? ' · ' + e.message : ''));
  }
}
async function togglePlay() {
  if (AU.mode !== 'file' || !AU.buf) return;
  ensureAudio();
  if (AU.ctx.state !== 'running') { try { await AU.ctx.resume(); } catch (_) {} }
  if (AU.ctx.state !== 'running') { toast('audio is blocked by the browser — click the page, then press play'); return; }
  if (AU.playing) pausePlayback(); else startAt(AU.pos >= trackLen() - 0.05 ? 0 : AU.pos);
  syncPlayBtn();
}
async function toggleMic() {
  if (AU.mode === 'mic') { stopSources(); $('audio-name').textContent = 'no track'; $('btn-play').disabled = true; $('scrub').disabled = true; return; }
  try {
    ensureAudio(); stopSources();
    AU.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, autoGainControl: false, noiseSuppression: false } });
    AU.micSrc = AU.ctx.createMediaStreamSource(AU.mic); AU.micSrc.connect(AU.an);
    AU.out.gain.value = 0; AU.mode = 'mic';   // never monitor the mic: feedback
    $('audio-name').textContent = 'live input'; $('btn-mic').classList.add('active');
    $('btn-play').disabled = true; $('scrub').disabled = true; $('drop-hint').classList.add('hidden');
  } catch (e) { $('audio-name').textContent = 'input blocked'; }
}

function bandAvg(lo, hi) {
  const sr = AU.ctx.sampleRate, n = AU.bins.length, a = Math.max(1, Math.floor(lo / (sr / 2) * n)), b = Math.min(n - 1, Math.ceil(hi / (sr / 2) * n));
  let s = 0; for (let i = a; i <= b; i++) s += AU.bins[i]; return s / ((b - a + 1) * 255);
}
function track(name, raw, dt) {
  // slow auto-level so quiet tracks still move the plate, then fast-attack / slow-release smoothing
  const r = AU.run[name] || 0.15;
  AU.run[name] = Math.max(raw, r * Math.pow(0.9992, dt * 60), 0.08);
  const v = clamp(raw / AU.run[name] * P.gain * 0.85, 0, 1.6);
  const rel = (1 - P.smooth) * 0.5 + 0.02;
  const k = v > F[name] ? 0.7 : rel;
  F[name] += (v - F[name]) * (1 - Math.pow(1 - k, dt * 60));
}
function analyse(dt) {
  F.lfo1 = 0.5 + 0.5 * Math.sin(plate.time * 0.63);
  F.lfo2 = 0.5 + 0.5 * Math.sin(plate.time * 2.3 + 1.7);
  F.beat *= Math.pow(P.beatDecay, dt * 60);
  const live = AU.ctx && AU.mode !== 'none' && !(AU.mode === 'file' && !AU.playing);
  if (!live) { for (const k of ['level', 'sub', 'bass', 'mid', 'high', 'air', 'flux', 'groove']) F[k] *= Math.pow(0.9, dt * 60); return; }
  AU.an.getByteFrequencyData(AU.bins); AU.an.getByteTimeDomainData(AU.td);
  let rms = 0; for (let i = 0; i < AU.td.length; i++) { const x = (AU.td[i] - 128) / 128; rms += x * x; } rms = Math.sqrt(rms / AU.td.length);
  track('level', rms * 2.2, dt);
  for (const b in BANDS) track(b, bandAvg(BANDS[b][0], BANDS[b][1]), dt);

  // spectral flux -> onsets: the low end (kick, 30–180 Hz) and the whole spectrum, tracked separately
  const n = AU.bins.length, binHz = AU.ctx.sampleRate / AU.an.fftSize, lowTop = Math.max(2, Math.round(180 / binHz));
  let flux = 0, lowF = 0;
  for (let i = 1; i < n * 0.45; i++) { const x = AU.bins[i] / 255, d = x - AU.prev[i]; if (d > 0) { flux += d; if (i <= lowTop) lowF += d; } AU.prev[i] = x; }
  flux /= 40; lowF /= lowTop * 0.25;
  F.flux += (clamp(flux * 2, 0, 1.5) - F.flux) * (1 - Math.pow(0.6, dt * 60));
  trackBeats(dt, lowF, flux);

  // dominant pitch (60 Hz – 4 kHz, log-scaled) and spectral centroid
  const sr = AU.ctx.sampleRate, hz = sr / AU.an.fftSize;
  const lo = Math.ceil(60 / hz), hi = Math.floor(4000 / hz); let best = 0, bi = lo, num = 0, den = 0;
  for (let i = lo; i <= hi; i++) { const w = AU.bins[i] * (1 - 0.25 * (i - lo) / (hi - lo)); if (w > best) { best = w; bi = i; } num += i * AU.bins[i]; den += AU.bins[i]; }
  if (best > 70) {
    const t = clamp(Math.log2(bi * hz / 60) / Math.log2(4000 / 60), 0, 1);
    AU.pitchS += (t - AU.pitchS) * (1 - Math.pow(0.9, dt * 60)); F.peakHz = bi * hz;
  }
  F.pitch = AU.pitchS;
  if (den > 0) { const c = clamp(Math.log2(Math.max(num / den * hz, 60) / 60) / Math.log2(4000 / 60), 0, 1); AU.centS += (c - AU.centS) * (1 - Math.pow(0.92, dt * 60)); }
  F.centroid = AU.centS;
}

/* ---- Spectrum + transport UI ---- */
const specCv = $('spectrum'), specCtx = specCv.getContext('2d');
function drawSpectrum() {
  const w = specCv.width, h = specCv.height; specCtx.clearRect(0, 0, w, h);
  if (!AU.bins || AU.mode === 'none') { specCtx.fillStyle = '#222'; specCtx.fillRect(0, h - 2, w, 2); return; }
  const n = AU.bins.length, sr = AU.ctx.sampleRate, bars = 72;
  const tint = { sub:'#e8d5a3', bass:'#e8d5a3', mid:'#fff', high:'#fff', air:'#fff' };
  for (let i = 0; i < bars; i++) {
    const f0 = 30 * Math.pow(16000 / 30, i / bars), f1 = 30 * Math.pow(16000 / 30, (i + 1) / bars);
    const a = Math.floor(f0 / (sr / 2) * n), b = Math.max(a + 1, Math.ceil(f1 / (sr / 2) * n));
    let m = 0; for (let k = a; k < b; k++) m = Math.max(m, AU.bins[k]);
    const bh = (m / 255) * (h - 4), x = i * (w / bars);
    specCtx.fillStyle = f1 < 250 ? '#e8d5a3' : '#ddd';
    specCtx.globalAlpha = 0.35 + 0.65 * m / 255;
    specCtx.fillRect(x, h - bh - 1, w / bars - 2, Math.max(2, bh));
  }
  specCtx.globalAlpha = 1;
}
const bandEls = {};
(function () {
  const wrap = $('bands');
  [['bass', 'bass'], ['mid', 'mids'], ['high', 'highs'], ['beat', 'beat']].forEach(([k, l]) => {
    const d = document.createElement('div'); d.className = 'band'; d.innerHTML = l + '<div><i></i></div>'; wrap.appendChild(d); bandEls[k] = d.querySelector('i');
  });
})();
function updateTransportUI() {
  for (const k in bandEls) bandEls[k].style.width = clamp(F[k] * 100, 0, 100) + '%';
  if (AU.mode === 'file' && AU.buf) {
    const d = trackLen(), t = curTime(); $('audio-time').textContent = fmtTime(t) + ' / ' + fmtTime(d);
    if (!scrubbing && d) $('scrub').value = t / d * 1000;
  } else $('audio-time').textContent = AU.mode === 'mic' ? 'live' : '0:00 / 0:00';
}
let scrubbing = false;
$('scrub').addEventListener('pointerdown', () => { scrubbing = true; });
window.addEventListener('pointerup', () => { scrubbing = false; });
$('scrub').addEventListener('input', () => { if (AU.buf) seekTo($('scrub').value / 1000 * trackLen()); });
$('btn-add-audio').addEventListener('click', () => $('audio-file-input').click());
$('audio-file-input').addEventListener('change', (e) => { if (e.target.files[0]) loadAudioFile(e.target.files[0]); e.target.value = ''; });
$('btn-play').addEventListener('click', togglePlay);
$('btn-mic').addEventListener('click', toggleMic);
$('btn-loop').addEventListener('click', () => { AU.loop = !AU.loop; $('btn-loop').classList.toggle('active', AU.loop); if (AU.node) AU.node.loop = AU.loop; });

/* ---- Recording: canvas + the track, at the chosen ratio and export size ----
   Every recording owns its recorder, its chunk list and its name, so a recorder that is slow to wind down (the encoder can take many
   seconds to flush at 4K) can never write into the NEXT recording. (It used to share one global chunk list: a leftover recorder's
   fragments were spliced into the next file, which then began mid-stream and would not open.)
   Stop waits for the encoder to flush, then saves; if it never answers we save what was captured. A timed length (30 s / 1 min / 3 min)
   counts down on the button and saves itself. */
const REC_LENS = [{ n: 'manual', s: 0 }, { n: '30 s', s: 30 }, { n: '1 min', s: 60 }, { n: '3 min', s: 180 }];
let rec = null, recPrevOut = null, recTimer = 0, recT0 = 0, recStarting = false;
const recLive = new Set();                                              // file names of takes still being written (never swept away by the next take)
function recLabel(t) { return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'); }
/* Each take streams to its own file in the browser's private storage (OPFS) as it records, instead of piling up in memory:
   long or 4K takes held in RAM made Safari kill and reload the tab. Falls back to memory where OPFS writing is missing.
   Older takes' files are swept when a new take starts, so their downloads have time to finish; a file still being written is left alone. */
async function openRecSink(name) {
  try {
    if (!navigator.storage || !navigator.storage.getDirectory) return null;
    const dir = await navigator.storage.getDirectory();
    const old = [];
    for await (const n of dir.keys()) if (n.startsWith('rec-') && !recLive.has(n.slice(4))) old.push(n);
    for (const n of old) await dir.removeEntry(n).catch(() => {});
    const handle = await dir.getFileHandle('rec-' + name, { create: true });
    if (!handle.createWritable) return null;
    return { handle, writable: await handle.createWritable(), chain: Promise.resolve(), failed: false };
  } catch (e) { console.warn('recording to memory (no file storage):', e); return null; }
}
// does the file look like the start of a real one? (mp4 begins 'ftyp', webm with the EBML header) — otherwise warn, still save
async function recLooksValid(blob, mime) {
  try {
    const h = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
    if (/mp4/.test(mime)) return String.fromCharCode(h[4], h[5], h[6], h[7]) === 'ftyp';
    return h[0] === 0x1A && h[1] === 0x45 && h[2] === 0xDF && h[3] === 0xA3;
  } catch (_) { return true; }
}
async function finishRec(r, note) {
  if (!r || r._done) return; r._done = true;
  clearInterval(recTimer); clearTimeout(r._fallback);
  r.ondataavailable = null; r.onstop = null; r.onerror = null;          // nothing more from this recorder may touch anything
  if (r._raf) cancelAnimationFrame(r._raf);
  try { if (r.state !== 'inactive') r.stop(); } catch (_) {}
  r._stream.getVideoTracks().forEach(t => t.stop());                     // end the canvas capture (the shared audio track stays alive for the next take)
  const btn = $('btn-rec');
  if (r === rec) { rec = null; outOverride = recPrevOut; resize(true); clearTargets(); btn.textContent = 'record video'; btn.classList.remove('rec'); }
  let blob = null; const sink = r._sink;
  if (sink) {
    try { await sink.chain; await sink.writable.close(); const f = await sink.handle.getFile(); if (f.size) blob = f; }
    catch (e) { console.error('could not finish the recording file', e); }
  }
  if (!blob && r._chunks.length) blob = new Blob(r._chunks, { type: r._mime || 'video/webm' });
  recLive.delete(r._name);
  if (blob) {
    const ok = await recLooksValid(blob, r._mime);
    download(blob, r._name);
    toast(ok ? (note || 'video saved') : 'video saved, but its header looks wrong: try another browser or length');
  } else toast(note || 'recording failed: the browser produced no video');
}
function stopRecord() {
  const r = rec; if (!r || r._stopping) return; r._stopping = true;
  const btn = $('btn-rec'); btn.textContent = 'saving…';
  if (r.state === 'inactive') { finishRec(r); return; }
  r.onstop = () => finishRec(r);                                         // the encoder says it has flushed: now the file is complete
  try { r.requestData(); } catch (_) {}
  try { r.stop(); } catch (_) { finishRec(r); return; }
  r._fallback = setTimeout(() => finishRec(r, 'saved what was captured (the encoder did not finish)'), 30000);   // a 4K flush can take a while: never cut it short, never hang either
}
async function toggleRecord() {
  const btn = $('btn-rec');
  if (rec) { stopRecord(); return; }
  if (recStarting) return;
  if (!canvas.captureStream || !window.MediaRecorder) { btn.textContent = 'not supported'; return; }
  recPrevOut = outOverride;
  const tgt = S.outRes > 0 ? pxFor(S.ratio, OUTRES[S.outRes].v) : { w: W, h: H };       // the size of the file
  const k = S.ss ? ssFactor(tgt) : 1;                                // 2x smoothing: render double size, average each frame down before encoding
  if (S.outRes > 0 || k > 1) { outOverride = k > 1 ? { w: tgt.w * k, h: tgt.h * k } : tgt; resize(true); }
  const big = tgt.w * tgt.h > 2600000, fps = (big || k > 1) ? 30 : 60;   // 4K, or a double-size render: 30 fps keeps the machine and the encoder up
  let src = canvas, raf = 0;
  if (k > 1) {
    src = document.createElement('canvas'); src.width = tgt.w; src.height = tgt.h;
    const x = src.getContext('2d', { alpha: false }); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    const pump = () => { x.drawImage(canvas, 0, 0, tgt.w, tgt.h); raf = requestAnimationFrame(pump); };
    pump();
  }
  const stream = src.captureStream(fps);
  stream.getVideoTracks().forEach(t => { try { t.contentHint = 'detail'; } catch (_) {} });   // tell the encoder this is fine detail, not motion: keep the sharpness
  if (AU.recDest) AU.recDest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
  const types = S.recCodec === 1 ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4']
                                  : ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  // Bitrate: grain, particles and thin film are the hardest thing for a live encoder (every frame is new fine detail). About 0.28 bits per
  // pixel per frame keeps them clean: ~35 Mbps at 1080p60, ~70 Mbps at 4K30. (It used to ask for 10 Mbps at 1080p, which blocked up badly.)
  let mime = types.find(t => MediaRecorder.isTypeSupported(t)) || '', r;
  try {
    r = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: clamp(tgt.w * tgt.h * fps * 0.28, 16e6, 110e6) } : {});
  } catch (e) {
    try { r = new MediaRecorder(stream); mime = r.mimeType || 'video/webm'; } catch (e2) { if (raf) cancelAnimationFrame(raf); stream.getVideoTracks().forEach(t => t.stop()); outOverride = recPrevOut; resize(true); toast('this browser cannot record the canvas'); return; }
  }
  const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';
  const len = REC_LENS[S.recLen || 0].s;
  r._raf = raf; r._chunks = []; r._stream = stream; r._mime = mime; r._done = false; r._stopping = false; r._sink = null;
  r._name = 'send-return_' + RATIOS[S.ratio].n.replace(':', 'x') + '_' + tgt.w + 'x' + tgt.h + (len ? '_' + len + 's' : '') + '_' + stamp() + '.' + ext;
  recStarting = true; btn.textContent = 'starting…';
  const sink = await openRecSink(r._name);
  recStarting = false;
  r._sink = sink; if (sink) recLive.add(r._name);
  r.ondataavailable = (e) => {
    if (!e.data || !e.data.size) return;
    if (!sink) { r._chunks.push(e.data); return; }
    const d = e.data;
    sink.chain = sink.chain.then(() => sink.failed ? null : sink.writable.write(d)).catch((err) => {
      if (sink.failed) return; sink.failed = true;
      console.error('recording file write failed', err);
      toast('recording stopped: could not write to disk (' + (err.name || 'error') + ') · saved what was captured');
      if (rec === r) stopRecord();
    });
  };
  r.onstop = () => finishRec(r);
  r.onerror = (e) => { console.error('recorder error', e.error || e); if (rec === r) stopRecord(); toast('recording stopped: ' + ((e.error && e.error.name) || 'encoder error') + ' · saved what was captured'); };
  rec = r; r.start(500); recT0 = performance.now();
  if (S.recCodec === 1 && !/vp9/.test(mime)) toast('this browser cannot record vp9: recording as ' + ext);
  btn.classList.add('rec');
  const tick = () => {
    if (r._stopping) return;
    const el = (performance.now() - recT0) / 1000;
    btn.textContent = len ? 'stop & save · ' + recLabel(Math.max(0, len - el)) : 'stop & save · ' + recLabel(el);
    if (len && el >= len) stopRecord();
  };
  tick(); recTimer = setInterval(tick, 250);
}
/* ---- UI builders -------------------------------------------- */
const SL = {};   // slider registry: id -> {input, val, wrap}
function fmtVal(id, v) { const st = PARAMS[id].step; return st >= 1 ? String(Math.round(v)) : v.toFixed(st < 0.02 ? 2 : 1); }
function makeSlider(id, host, shapes) {
  const pr = PARAMS[id], wrap = document.createElement('div'); wrap.className = 'ctl';
  wrap.innerHTML = '<div class="ctl-head"><span class="ctl-label">' + pr.label + '</span><span class="ctl-val"></span></div><input type="range">';
  const inp = wrap.querySelector('input'), val = wrap.querySelector('.ctl-val');
  inp.min = pr.min; inp.max = pr.max; inp.step = pr.step; inp.value = P[id]; val.textContent = fmtVal(id, P[id]);
  inp.addEventListener('input', () => { P[id] = parseFloat(inp.value); val.textContent = fmtVal(id, P[id]); saveSoon(); });
  inp.addEventListener('dblclick', () => { P[id] = pr.def; refreshSlider(id); saveSoon(); });
  if (shapes) wrap.dataset.shapes = shapes;
  host.appendChild(wrap); SL[id] = { inp, val, wrap };
  return wrap;
}
function refreshSlider(id) { const s = SL[id]; if (!s) return; s.inp.value = P[id]; s.val.textContent = fmtVal(id, P[id]); }
function section(host, title) {
  const s = document.createElement('div'); s.className = 'panel-section';
  if (title) { const t = document.createElement('div'); t.className = 'section-title'; t.textContent = title; s.appendChild(t); }
  host.appendChild(s); return s;
}
function makeChips(host, labels, get, set) {
  const row = document.createElement('div'); row.className = 'chips';
  labels.forEach((l, i) => {
    const b = document.createElement('button'); b.className = 'chip'; b.textContent = l;
    b.addEventListener('click', () => { set(i); sync(); saveSoon(); });
    row.appendChild(b);
  });
  const sync = () => [...row.children].forEach((b, i) => b.classList.toggle('active', i === get()));
  sync(); host.appendChild(row); row.sync = sync; return row;
}

/* plate tab */
let shapeChips, densityChips, matChips, colChips, scaleChips;
const VIS = {
  symN:   () => S.shape === 2,
  aspect: () => S.shape === 0 && !S.fill,
  wave:   () => (S.shape === 0 && (S.fam === 1 || S.fam === 2)) || (S.shape === 1 && S.fam === 1),
  cplx:   () => (S.shape === 0 && S.fam === 3) || (S.shape === 1 && S.fam === 2),
  // fill = an infinite plate fixed to the screen: it does not spin, tilt or zoom — the materials move on it
  tilt:   () => !S.fill, zoom: () => !S.fill, rotSpeed: () => !S.fill, rotation: () => !S.fill,
};
function applyShapeVisibility() {
  for (const id in VIS) if (SL[id]) SL[id].wrap.style.display = VIS[id]() ? '' : 'none';
  document.querySelectorAll('#plate-ctls .panel-section').forEach(sec => {          // a section whose sliders are all hidden hides too
    const ctls = [...sec.querySelectorAll('.ctl')]; if (ctls.length && sec.children.length <= ctls.length + 1) sec.style.display = ctls.some(c => c.style.display !== 'none') ? '' : 'none';
  });
}
let fillChips, famChips, famHost;
function scatterGrains() { if (GL_OK) buildSim(); }
function buildFamChips() {
  famHost.innerHTML = '';
  if (S.fam >= FAMS[S.shape].length) S.fam = 0;
  famChips = makeChips(famHost, FAMS[S.shape], () => S.fam, (i) => { S.fam = i; applyShapeVisibility(); });
}
(function buildPlate() {
  const host = $('plate-ctls');
  let s = section(host, 'plate');
  shapeChips = makeChips(s, SHAPES, () => S.shape, (i) => { S.shape = i; buildFamChips(); applyShapeVisibility(); scatterGrains(); });
  const sz = document.createElement('div'); sz.className = 'swatch-label'; sz.textContent = 'plate size'; s.appendChild(sz);
  fillChips = makeChips(s, ['fit in frame', 'fill frame'], () => S.fill, (i) => { S.fill = i; applyShapeVisibility(); scatterGrains(); });
  const pt = document.createElement('div'); pt.className = 'swatch-label'; pt.textContent = 'pattern'; s.appendChild(pt);
  famHost = document.createElement('div'); s.appendChild(famHost); buildFamChips();
  const rs = document.createElement('div'); rs.className = 'btn-row'; rs.innerHTML = '<button class="panel-btn" id="btn-reseed">reseed pattern</button>'; s.appendChild(rs);
  $('btn-reseed').addEventListener('click', () => { reseedPattern(); F.beat = 1; saveSoon(); });
  makeSlider('modeN', s); makeSlider('modeM', s); makeSlider('symN', s); makeSlider('aspect', s); makeSlider('wave', s); makeSlider('cplx', s); makeSlider('edge', s); makeSlider('harm', s);
  s = section(host, 'excitation');
  makeSlider('amp', s); makeSlider('jitter', s); makeSlider('settle', s);
  s = section(host, 'motion');
  makeSlider('response', s); makeSlider('bounce', s); makeSlider('sweepRate', s); makeSlider('sweepDepth', s); makeSlider('rotSpeed', s); makeSlider('rotation', s);
  s = section(host, 'pose');
  makeSlider('tilt', s); makeSlider('zoom', s);
  s = section(host, 'warp');
  makeSlider('warp', s); makeSlider('warpScale', s); makeSlider('warpSpeed', s);
  s = section(host, 'slope');
  makeSlider('gravity', s); makeSlider('gravDir', s);
  s = section(host, 'grains');
  densityChips = makeChips(s, DENSITY.map(d => d.n), () => S.density, (i) => { S.density = i; scatterGrains(); });
  const row = document.createElement('div'); row.className = 'btn-row';
  row.innerHTML = '<button class="panel-btn" id="btn-scatter">scatter grains</button>'; s.appendChild(row);
  $('btn-scatter').addEventListener('click', scatterGrains);
  applyShapeVisibility();
})();
(function buildSend() { const h = $('send-ctls'); h.style.cssText = 'display:flex;flex-direction:column;gap:12px'; ['gain', 'smooth', 'beatSens', 'beatDecay', 'dance'].forEach(id => makeSlider(id, h)); })();

/* material tab */
function buildMatCtls() {
  const host = $('mat-ctls'); host.innerHTML = '';
  const t = document.createElement('div'); t.className = 'section-title'; t.textContent = MATS[S.mat].name; host.appendChild(t);
  MATS[S.mat].ctl.forEach(id => makeSlider(id, host));
}
matChips = makeChips($('mat-chips'), MATS.map(m => m.name), () => S.mat, (i) => { S.mat = i; buildMatCtls(); });
buildMatCtls();

/* colour tab */
const swatches = [];
(function buildColour() {
  const line = $('color-line');
  S.palette.forEach((c, i) => {
    const d = document.createElement('div'); d.className = 'color-swatch'; d.style.background = c;
    d.addEventListener('click', () => { S.selSwatch = i; swatchSync(); openPicker(d); });
    line.appendChild(d); swatches.push(d);
  });
  const host = $('colour-ctls');
  const t = document.createElement('div'); t.className = 'section-title'; t.textContent = 'colour mapping'; host.appendChild(t);
  colChips = makeChips(host, COLMODES, () => S.colMode, (i) => { S.colMode = i; });
  ['hue', 'hueDrift', 'sat', 'contrast'].forEach(id => makeSlider(id, host));
  const t2 = document.createElement('div'); t2.className = 'section-title'; t2.textContent = 'reactive colour'; host.appendChild(t2);
  ['colBeat', 'colPulse'].forEach(id => makeSlider(id, host));
})();
function swatchSync() {
  swatches.forEach((d, i) => { d.style.background = S.palette[i]; d.classList.toggle('active', i === S.selSwatch); });
  $('swatch-label').textContent = SWATCH_NAMES[S.selSwatch];
}
swatchSync();
function randomPalette() {
  const h0 = Math.random() * 360, mode = Math.floor(Math.random() * 3);
  const hs = mode === 0 ? [0, 30, 60] : mode === 1 ? [0, 150, 210] : [0, 120, 240];
  const out = [rgbToHex(...hsvToRgb((h0 + 220) % 360, 0.5, 0.045 + Math.random() * 0.03))];
  hs.forEach((o, i) => out.push(rgbToHex(...hsvToRgb((h0 + o) % 360, 0.45 + Math.random() * 0.5, 0.8 + Math.random() * 0.2))));
  out.push(rgbToHex(...hsvToRgb((h0 + 20) % 360, 0.12, 1)));
  S.palette = out; swatchSync(); saveSoon();
}
$('btn-rand-colour').addEventListener('click', randomPalette);
$('btn-paste-colour').addEventListener('click', () => {
  const txt = window.prompt('Paste hex colours (comma, space or line separated). Up to 5: background, 3 colours, highlight.\nWith 4 or fewer, the background is left alone.');
  if (!txt) return;
  const hx = (txt.match(/#?[0-9a-fA-F]{6}\b/g) || []).map(h => '#' + h.replace('#', '').toLowerCase());
  if (!hx.length) return;
  if (hx.length >= 5) S.palette = hx.slice(0, 5);
  else hx.slice(0, 4).forEach((h, i) => { S.palette[i + 1] = h; });
  swatchSync(); saveSoon();
});

/* colour picker (same widget as the other lab tools) */
const cpEl = $('color-picker'), cpSv = $('cp-sv-canvas'), cpCtx = cpSv.getContext('2d'), cpCur = $('cp-sv-cursor'), cpHue = $('cp-hue'), cpHex = $('cp-hex'), cpPrev = $('cp-preview');
let cp = { h: 0, s: 1, v: 1 };
function cpDraw() {
  const w = cpSv.width, h = cpSv.height;
  cpCtx.fillStyle = 'hsl(' + cp.h + ',100%,50%)'; cpCtx.fillRect(0, 0, w, h);
  let g = cpCtx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); cpCtx.fillStyle = g; cpCtx.fillRect(0, 0, w, h);
  g = cpCtx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000'); cpCtx.fillStyle = g; cpCtx.fillRect(0, 0, w, h);
  cpCur.style.left = cp.s * 100 + '%'; cpCur.style.top = (1 - cp.v) * 100 + '%';
  const hex = rgbToHex(...hsvToRgb(cp.h, cp.s, cp.v)); cpHex.value = hex; cpPrev.style.background = hex; return hex;
}
function cpCommit() { S.palette[S.selSwatch] = cpDraw(); swatchSync(); saveSoon(); }
function openPicker(anchor) {
  const [r, g, b] = hexToRgb(S.palette[S.selSwatch]); [cp.h, cp.s, cp.v] = rgbToHsv(r, g, b); cpHue.value = cp.h; cpDraw();
  const pr = $('panel').getBoundingClientRect();
  cpEl.classList.add('open');
  const x = pr.left - 212 > 8 ? pr.left - 212 : pr.left + 8, y = clamp(anchor.getBoundingClientRect().top - 40, 70, window.innerHeight - 280);
  cpEl.style.left = x + 'px'; cpEl.style.top = y + 'px';
}
let svDrag = false;
const svPick = (e) => { const r = cpSv.getBoundingClientRect(); cp.s = clamp((e.clientX - r.left) / r.width, 0, 1); cp.v = 1 - clamp((e.clientY - r.top) / r.height, 0, 1); cpCommit(); };
$('cp-sv-wrap').addEventListener('pointerdown', (e) => { svDrag = true; svPick(e); });
window.addEventListener('pointermove', (e) => { if (svDrag) svPick(e); });
window.addEventListener('pointerup', () => { svDrag = false; });
cpHue.addEventListener('input', () => { cp.h = +cpHue.value; cpCommit(); });
cpHex.addEventListener('change', () => { if (/^#[0-9a-f]{6}$/i.test(cpHex.value)) { [cp.h, cp.s, cp.v] = rgbToHsv(...hexToRgb(cpHex.value)); cpHue.value = cp.h; cpCommit(); } });
document.addEventListener('pointerdown', (e) => { if (!cpEl.contains(e.target) && !e.target.classList.contains('color-swatch')) cpEl.classList.remove('open'); });

/* return tab: routing matrix */
function rebuildMods() {
  const host = $('mod-rows'); host.innerHTML = '';
  const dsts = Object.keys(PARAMS).filter(k => PARAMS[k].mod);
  MODS.forEach((m, i) => {
    const row = document.createElement('div'); row.className = 'mod-row';
    const ss = document.createElement('select'); SOURCES.forEach(([k, l]) => { const o = document.createElement('option'); o.value = k; o.textContent = l; ss.appendChild(o); }); ss.value = m.src;
    const ds = document.createElement('select'); dsts.forEach(k => { const o = document.createElement('option'); o.value = k; o.textContent = PARAMS[k].label; ds.appendChild(o); }); ds.value = m.dst;
    const x = document.createElement('button'); x.className = 'mod-x'; x.textContent = '×';
    const aw = document.createElement('div'); aw.className = 'mod-amt-wrap';
    const am = document.createElement('input'); am.type = 'range'; am.className = 'mod-amt'; am.min = -1; am.max = 1; am.step = 0.01; am.value = m.amt;
    const av = document.createElement('span'); av.className = 'mod-val'; av.textContent = m.amt.toFixed(2);
    aw.appendChild(am); aw.appendChild(av);
    const mt = document.createElement('div'); mt.className = 'mod-meter'; mt.innerHTML = '<i></i>';
    ss.addEventListener('change', () => { m.src = ss.value; saveSoon(); }); ds.addEventListener('change', () => { m.dst = ds.value; saveSoon(); });
    am.addEventListener('input', () => { m.amt = +am.value; av.textContent = m.amt.toFixed(2); saveSoon(); });
    am.addEventListener('dblclick', () => { m.amt = 0; am.value = 0; av.textContent = '0.00'; });
    x.addEventListener('click', () => { MODS.splice(i, 1); rebuildMods(); saveSoon(); });
    row.append(ss, ds, x, aw, mt); host.appendChild(row);
    m._meter = mt.firstChild;
  });
}
$('btn-mod-add').addEventListener('click', () => { MODS.push({ src: 'level', dst: 'amp', amt: 0.3 }); rebuildMods(); saveSoon(); });
$('btn-mod-clear').addEventListener('click', () => { MODS = []; rebuildMods(); saveSoon(); });
rebuildMods();

/* filters: a filter zeroes the filter set, then writes its own values. The standard finish values it touches are
   remembered the first time you leave 'none', and 'none' puts them back. */
let filterChips, fxStdSnap = null;
function applyFilter(i) {
  const f = FILTERS[i]; if (!f) return;
  if (S.filter === 0 || !fxStdSnap) { fxStdSnap = {}; FX_STD.forEach(k => fxStdSnap[k] = P[k]); }
  if (i === 0) { FX_STD.forEach(k => { if (fxStdSnap && k in fxStdSnap) P[k] = fxStdSnap[k]; }); fxStdSnap = null; }
  else FX_STD.forEach(k => { if (fxStdSnap && k in fxStdSnap) P[k] = fxStdSnap[k]; });   // switching filter to filter starts from your own finish
  FX_KEYS.forEach(k => P[k] = 0);
  for (const k in f.set) if (PARAMS[k]) P[k] = clamp(f.set[k], PARAMS[k].min, PARAMS[k].max);
  S.filter = i;
  FX_KEYS.concat(FX_STD, ['fLiqScale', 'fLiqSpeed', 'fPsySpeed']).forEach(refreshSlider);
}

/* out tab */
(function () {
  const h = $('fx-ctls');
  const t = document.createElement('div'); t.className = 'section-title'; t.textContent = 'finish'; h.appendChild(t);
  ['trails', 'bloom', 'chroma', 'grainFx', 'vignette', 'exposure', 'outline'].forEach(id => makeSlider(id, h));
  const tf = document.createElement('div'); tf.className = 'section-title'; tf.textContent = 'filters'; h.appendChild(tf);
  filterChips = makeChips(h, FILTERS.map(f => f.n), () => S.filter, applyFilter);
  ['fLiquid', 'fLiqScale', 'fLiqSpeed', 'fDisperse', 'fPrism', 'fIrid', 'fPsyche', 'fPsySpeed', 'fMelt', 'fShake', 'fKaleido', 'fMirror', 'fMosaic', 'fHalftone', 'fPoster', 'fGlitch', 'fZoom', 'fStrobe', 'fGradMap'].forEach(id => makeSlider(id, h));
  const t2 = document.createElement('div'); t2.className = 'section-title'; t2.textContent = 'render scale'; h.appendChild(t2);
  scaleChips = makeChips(h, SCALES.map(s => s.n), () => SCALES.findIndex(s => s.v === S.scale), (i) => { S.scale = SCALES[i].v; resize(); });
})();

/* ---- actions ---- */
function shufflePlate() {
  let n = 2 + Math.random() * 10, m = 3 + Math.random() * 11; if (Math.abs(n - m) < 1) m += 2;
  P.modeN = Math.round(n * 2) / 2; P.modeM = Math.round(m * 2) / 2; refreshSlider('modeN'); refreshSlider('modeM'); F.beat = 1; saveSoon();
}
$('btn-shuffle').addEventListener('click', shufflePlate);
$('btn-pause').addEventListener('click', () => { S.paused = !S.paused; $('btn-pause').classList.toggle('active', S.paused); $('btn-pause').textContent = S.paused ? 'resume' : 'pause'; });
$('btn-rec').addEventListener('click', toggleRecord);
function toggleFull() { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); }
$('btn-full').addEventListener('click', toggleFull);
$('btn-reset').addEventListener('click', () => { try { localStorage.removeItem(LS_KEY); } catch (_) {} location.reload(); });
$('close-btn').addEventListener('click', () => { try { localStorage.removeItem(LS_KEY); } catch (_) {} location.reload(); });

/* tabs */
document.querySelectorAll('#tabs .tab').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('#tabs .tab').forEach(x => x.classList.toggle('active', x === b));
  document.querySelectorAll('.tab-page').forEach(p => p.classList.toggle('active', p.dataset.page === b.dataset.tab));
  cpEl.classList.remove('open');
}));

/* persistence (versioned; reset clears it) */
const LS_KEY = 'sendreturn.v2'; let saveT = 0;
function saveSoon() { if (BACKDROP) return; clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(LS_KEY, JSON.stringify({ P, S: { shape: S.shape, mat: S.mat, density: S.density, colMode: S.colMode, scale: S.scale, palette: S.palette, ratio: S.ratio, outRes: S.outRes, fill: S.fill, fam: S.fam, filter: S.filter }, PAT: { sgn: PAT.sgn, wb: PAT.wb, ph1: PAT.ph1, ph2: PAT.ph2, mix: PAT.mix }, MODS: MODS.map(m => ({ src: m.src, dst: m.dst, amt: m.amt })) })); } catch (_) {} }, 400); }
function loadSaved() { try { const j = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (j) applyState(j); } catch (_) {} }
function applyState(j) {
  {
    for (const k in j.P || {}) if (k in PARAMS && typeof j.P[k] === 'number') P[k] = clamp(j.P[k], PARAMS[k].min, PARAMS[k].max);
    const s = j.S || {};
    if (Number.isInteger(s.shape) && s.shape < SHAPES.length) S.shape = s.shape;
    if (Number.isInteger(s.mat) && s.mat < MATS.length) S.mat = s.mat;
    if (Number.isInteger(s.density) && s.density < DENSITY.length) S.density = s.density;
    if (Number.isInteger(s.colMode) && s.colMode < COLMODES.length) S.colMode = s.colMode;
    if (SCALES.some(x => x.v === s.scale)) S.scale = s.scale;
    if (Number.isInteger(s.ratio) && s.ratio < RATIOS.length) S.ratio = s.ratio;
    if (Number.isInteger(s.outRes) && s.outRes < OUTRES.length) S.outRes = s.outRes;
    if (s.fill === 0 || s.fill === 1) S.fill = s.fill;
    if (Number.isInteger(s.fam) && s.fam >= 0 && s.fam < FAMS[S.shape].length) S.fam = s.fam;
    S.filter = Number.isInteger(s.filter) && s.filter >= 0 && s.filter < FILTERS.length ? s.filter : 0;
    const q = j.PAT;
    if (q && Array.isArray(q.mix) && q.mix.length === 6 && q.mix.every(t => [t.dn, t.dm, t.amp, t.ph].every(Number.isFinite)) && [q.sgn, q.wb, q.ph1, q.ph2].every(Number.isFinite)) {
      PAT.sgn = q.sgn < 0 ? -1 : 1; PAT.wb = q.wb; PAT.ph1 = q.ph1; PAT.ph2 = q.ph2; PAT.mix = q.mix.map(t => ({ dn: t.dn, dm: t.dm, amp: t.amp, ph: t.ph }));
    }
    if (Array.isArray(s.palette) && s.palette.length === 5 && s.palette.every(c => /^#[0-9a-f]{6}$/i.test(c))) S.palette = s.palette;
    if (Array.isArray(j.MODS)) MODS = j.MODS.filter(m => SOURCES.some(x => x[0] === m.src) && PARAMS[m.dst] && PARAMS[m.dst].mod && typeof m.amt === 'number');
  }
}
function syncAllUI() {
  for (const id in SL) refreshSlider(id);
  shapeChips.sync(); fillChips.sync(); buildFamChips(); densityChips.sync(); matChips.sync(); colChips.sync(); scaleChips.sync(); filterChips.sync();
  buildMatCtls(); swatchSync(); rebuildMods(); applyShapeVisibility();
  if (typeof syncExtra === 'function') syncExtra();
}

/* ---- panel: collapse + drag (as Lattice) ---- */
let panelDragged = false;
function anchorPanel(el) {
  if (!el || panelDragged) return;
  if (window.matchMedia('(max-width: 1024px)').matches) { ['left', 'top', 'right', 'bottom', 'transform'].forEach(k => el.style[k] = ''); return; }
  el.style.right = '24px'; el.style.left = 'auto'; el.style.transform = 'none'; el.style.top = '68px'; el.style.bottom = 'auto';
}
function positionPanel() {
  const panel = $('panel'), opener = $('panel-open'), f = document.querySelector('.footer-copy');
  if (window.matchMedia('(max-width: 1024px)').matches) { panel.style.maxHeight = ''; anchorPanel(panel); anchorPanel(opener); return; }
  panel.style.maxHeight = (f.getBoundingClientRect().top - 68 - 24) + 'px';
  anchorPanel(panel.classList.contains('hidden-panel') ? opener : panel);
}
(function () {
  const panel = $('panel'), grip = $('panel-grip'), collapse = $('panel-collapse'), opener = $('panel-open'), pos = { x: null, y: null };
  const maxTop = (el) => document.querySelector('.footer-copy').getBoundingClientRect().top - el.offsetHeight - 8;
  function applyPos(el) {
    if (pos.x == null) { anchorPanel(el); return; }
    const x = clamp(pos.x, 8, window.innerWidth - el.offsetWidth - 8), y = clamp(pos.y, 60, maxTop(el));
    el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.transform = 'none'; el.style.left = x + 'px'; el.style.top = y + 'px';
  }
  let ghost = false;
  const openPanel = () => { panel.classList.remove('hidden-panel'); opener.classList.remove('show'); applyPos(panel); ghost = true; };
  const closePanel = () => { panel.classList.add('hidden-panel'); opener.classList.add('show'); applyPos(opener); cpEl.classList.remove('open'); };
  panel.addEventListener('click', (e) => { if (ghost) { ghost = false; e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('pointerdown', () => { ghost = false; }, true);
  collapse.addEventListener('click', (e) => { e.stopPropagation(); closePanel(); });
  function drag(handle, el, onTap) {
    let on = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0;
    handle.addEventListener('pointerdown', (e) => {
      if (e.target === collapse) return; on = true; moved = false; sx = e.clientX; sy = e.clientY;
      const r = el.getBoundingClientRect(); el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.transform = 'none'; el.style.left = r.left + 'px'; el.style.top = r.top + 'px';
      el.classList.add('dragging'); ox = e.clientX - r.left; oy = e.clientY - r.top;
      try { handle.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault();
    });
    handle.addEventListener('pointermove', (e) => {
      if (!on) return; if (!moved && Math.hypot(e.clientX - sx, e.clientY - sy) < 4) return;
      moved = true; panelDragged = true;
      const nx = clamp(e.clientX - ox, 8, window.innerWidth - el.offsetWidth - 8), ny = clamp(e.clientY - oy, 60, maxTop(el));
      el.style.left = nx + 'px'; el.style.top = ny + 'px'; pos.x = nx; pos.y = ny;
    });
    const end = () => { if (!on) return; on = false; el.classList.remove('dragging'); if (!moved && onTap) onTap(); };
    handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
  }
  drag(grip, panel, closePanel); drag(opener, opener, openPanel);
})();

/* ---- cursor, pointer-bow, drop, keys ---- */
const cursor = $('cursor');
document.addEventListener('mousemove', (e) => { cursor.style.left = e.clientX + 'px'; cursor.style.top = e.clientY + 'px'; cursor.classList.add('ready'); });
document.querySelectorAll('button, select, input[type=range], .color-swatch, #panel-open').forEach(el => {
  el.addEventListener('mouseenter', () => cursor.classList.add('hover')); el.addEventListener('mouseleave', () => cursor.classList.remove('hover'));
});
canvas.addEventListener('pointerdown', (e) => { ptr.down = true; ptr.x = e.clientX; ptr.y = e.clientY; });
window.addEventListener('pointermove', (e) => { if (ptr.down) { ptr.x = e.clientX; ptr.y = e.clientY; } });
window.addEventListener('pointerup', () => { ptr.down = false; });

['dragenter', 'dragover'].forEach(ev => window.addEventListener(ev, (e) => { e.preventDefault(); document.documentElement.classList.add('drag-over'); }));
['dragleave', 'drop'].forEach(ev => window.addEventListener(ev, (e) => { if (ev === 'drop') e.preventDefault(); document.documentElement.classList.remove('drag-over'); }));
window.addEventListener('drop', (e) => {
  if (BACKDROP) return;
  const f = e.dataTransfer && [...e.dataTransfer.files].find(x => x.type.startsWith('audio/') || /\.(mp3|wav|m4a|aac|flac|ogg|aif|aiff)$/i.test(x.name));
  if (f) loadAudioFile(f);
});
window.addEventListener('keydown', (e) => {
  if (BACKDROP) return;
  if (e.target.tagName === 'INPUT' && e.target.type === 'text' || e.target.tagName === 'SELECT') return;
  if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
  else if ((e.key >= '1' && e.key <= '9') || e.key === '0') { const i = e.key === '0' ? 9 : +e.key - 1; if (i < MATS.length) { S.mat = i; matChips.sync(); buildMatCtls(); saveSoon(); } }
  else if (e.key === 'r' || e.key === 'R') shufflePlate();
  else if (e.key === 'h' || e.key === 'H') document.documentElement.classList.toggle('ui-off');
  else if (e.key === 'f' || e.key === 'F') toggleFull();
});
window.addEventListener('resize', () => { resize(); positionPanel(); if (BACKDROP) { clearTimeout(window._bdT); window._bdT = setTimeout(() => { if (GL_OK) buildSim(); }, 250); } });   // grains are laid out for the window's shape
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
function updateExportHint() { const o = pxFor(S.ratio, OUTRES[S.outRes].v); $('export-hint').textContent = RATIOS[S.ratio].n + ' · ' + o.w + ' × ' + o.h + ' px' + (S.ss ? ' · 2× smoothed' : '') + (S.overlay && overlays[S.ratio] ? ' · overlay on' : ''); syncOverlayUI(); }
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.style.display = 'none'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 300000); }
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
// Supersampling: render at 2x the size, then average down. Fine detail (grain, particles, thin film) gets properly anti-aliased, so when another
// app (Figma, a browser) rescales the image it has clean edges to work with and does not turn crunchy. Limited to ~9 million rendered pixels.
function ssFactor(o) {
  if (!S.ss) return 1;
  const ok = o.w * o.h * 4 <= 9e6 && o.w * 2 <= gl.getParameter(gl.MAX_TEXTURE_SIZE) && o.h * 2 <= gl.getParameter(gl.MAX_TEXTURE_SIZE);
  if (!ok) toast('2× smoothing needs a smaller size (screen or 1080): saved without it');
  return ok ? 2 : 1;
}
function renderStill(ratioIdx) {
  const prevRatio = S.ratio, prevOut = outOverride;
  const tgt = pxFor(ratioIdx, OUTRES[S.outRes].v), k = ssFactor(tgt);
  S.ratio = ratioIdx; outOverride = k > 1 ? { w: tgt.w * k, h: tgt.h * k } : tgt; resize(true);
  const regrain = ratioIdx !== prevRatio && S.fill && MATS[S.mat].kind === 'p';
  if (regrain) { buildSim(); for (let i = 0; i < 160; i++) renderFrame(1 / 60, true); }   // let the grains find this frame's nodal lines
  renderFrame(1 / 60, true); renderFrame(1 / 60, true);
  return new Promise((res) => {
    const done = (b) => { S.ratio = prevRatio; outOverride = prevOut; resize(true); if (regrain) buildSim(); res({ blob: b, w: tgt.w, h: tgt.h }); };
    if (k > 1) {                                                   // average the double-size render down to the chosen size
      const c2 = document.createElement('canvas'); c2.width = tgt.w; c2.height = tgt.h;
      const x = c2.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(canvas, 0, 0, tgt.w, tgt.h);
      c2.toBlob(done, 'image/png');
    } else canvas.toBlob(done, 'image/png');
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
  ratioChips = makeChips(f, RATIOS.map(r => r.n), () => S.ratio, (i) => { if (rec) return; S.ratio = i; resize(true); clearTargets(); updateExportHint(); scatterGrains(); });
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
    const ssChips = makeChips(h1, ['png standard', 'png 2× smooth'], () => S.ss, (i) => { S.ss = i; updateExportHint(); }); h1.replaceWith(ssChips);
    const h2 = document.createElement('div'); h2.className = 'chips'; h2.style.marginTop = '8px'; ssChips.insertAdjacentElement('afterend', h2);
    const codecChips = makeChips(h2, ['video mp4 · h.264', 'video webm · vp9'], () => S.recCodec, (i) => { if (rec) return; S.recCodec = i; }); h2.replaceWith(codecChips);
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
/* ---- Plate dynamics + modulation ---------------------------- */
function step(dt) {
  for (const k in P) V[k] = P[k];
  MODS.forEach((m, i) => {
    const pr = PARAMS[m.dst]; if (!pr) return;
    const val = F[m.src] || 0; MODVAL[i] = val;
    V[m.dst] += m.amt * val * MOD_RANGE[m.dst] * 0.5;
    if (m._meter) m._meter.style.width = clamp(val * 100, 0, 100) + '%';
  });
  // dance: the beat drives the material itself (the particle hop is in the update shader), never the framing
  const dn = P.dance, env = F.beat;
  if (dn > 0) { V.amp += 0.45 * dn * env; V.jitter += 1.0 * dn * env; V.settle *= 1 - 0.35 * Math.min(1, dn * env); }
  for (const k in PARAMS) if (PARAMS[k].mod) V[k] = clamp(V[k], PARAMS[k].min, PARAMS[k].max);

  plate.sweep += dt * V.sweepRate * 6.2832;
  // water doesn't rescale its whole pattern (that reads as a concertina): it barely sweeps, and new modes glide in with no overshoot.
  // Its life comes from currents instead (in the shader).
  const water = MATS[S.mat].id === 'liquid', sd = V.sweepDepth * (water ? 0.15 : 1);
  const tn = Math.max(1, V.modeN + Math.sin(plate.sweep) * sd);
  const tm = Math.max(1, V.modeM + Math.sin(plate.sweep * 0.77 + 1) * sd * 0.8);
  // spring-damper on the mode numbers: lines glide into place, and can overshoot
  const w = water ? Math.min(V.response, 1.6) : V.response, kk = w * w, cc = 2 * w * (1 - (water ? 0 : P.bounce)), h = Math.min(dt, 0.033);
  plate.vn += ((tn - plate.n) * kk - plate.vn * cc) * h; plate.n += plate.vn * h;
  plate.vm += ((tm - plate.m) * kk - plate.vm * cc) * h; plate.m += plate.vm * h;
  plate.n = clamp(plate.n, 1, 22); plate.m = clamp(plate.m, 1, 22);

  plate.rotAcc = (plate.rotAcc || 0) + V.rotSpeed * 40 * dt;
  plate.rot = (P.rotation + plate.rotAcc) * Math.PI / 180;
  plate.phase += dt * 9;
  plate.time += dt;
  plate.warpT += dt * V.warpSpeed * 2;
  plate.hueAcc += P.hueDrift * dt * 40;
  updateSplashes(dt);
}

/* Splashes: a beat throws one at a random spot (idle, they fall on their own); a tap throws one where you click. */
function spawnSplash(x, y, amp) {
  splashes.push({ x, y, t0: plate.time, amp, size: V.splashSize * (0.75 + Math.random() * 0.7), seed: Math.random() * 50 });
  if (splashes.length > 16) splashes.shift();
}
function updateSplashes(dt) {
  for (let i = splashes.length - 1; i >= 0; i--) if (plate.time - splashes[i].t0 > 4.8) splashes.splice(i, 1);
  if (MATS[S.mat].id !== 'liquid' || V.splash <= 0.01) { lastBeatV = F.beat; return; }
  splashCool -= dt;
  const x = plateExt(), live = AU.ctx && (AU.mode === 'mic' || (AU.mode === 'file' && AU.playing));
  const rx = (Math.random() * 2 - 1) * x.hx * 0.88, ry = (Math.random() * 2 - 1) * x.hy * 0.88;
  if (live) {
    if (F.beat > 0.6 && lastBeatV <= 0.6 && splashCool <= 0 && Math.random() < Math.min(1, V.splash)) { spawnSplash(rx, ry, 0.55 + 0.7 * F.level + 0.5 * F.bass); splashCool = 0.12; }
  } else {
    idleSplash -= dt;
    if (idleSplash <= 0) { spawnSplash(rx, ry, 0.8 + Math.random() * 0.4); idleSplash = (0.9 + Math.random() * 1.6) / V.splash; }
  }
  lastBeatV = F.beat;
}

/* Backdrop: there is no track, so a slow synthetic performance drives the same audio -> plate routing the look was made with: drifting
   levels, a wandering pitch and, when lively, a soft pulse every few seconds. People who ask for less motion get a still frame. */
const bd = { t: 0, next: 2.5 }, reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function fakeSend(dt) {
  const e = BACKDROP.energy, t = bd.t += dt, w = (f, p) => .5 + .5 * Math.sin(t * f + p);
  F.bass = e * (.25 + .5 * w(.37, 0)); F.sub = e * (.2 + .4 * w(.23, 2)); F.mid = e * (.2 + .5 * w(.53, 1.3));
  F.high = e * (.15 + .45 * w(.91, 2.1)); F.air = e * (.1 + .3 * w(1.3, 4)); F.flux = e * .25 * w(.7, 1);
  F.level = (F.bass + F.mid + F.high) / 3 * 1.2;
  F.pitch = clamp(.5 + .32 * Math.sin(t * .11) + .12 * Math.sin(t * .29 + 1), 0, 1);
  F.centroid = clamp(.45 + .3 * Math.sin(t * .17 + 2), 0, 1);
  if (e > .75 && t > bd.next) { F.beat = Math.max(F.beat, .8); AU.hits++; bd.next = t + 2.2 + Math.random() * 2.2; }
}
let last = performance.now(), frameN = 0, fpsAcc = 0, fps = 60, uiTick = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = clamp((now - last) / 1000, 0.001, 0.05); last = now;
  if (BACKDROP && reduceMotion && plate.time > 2.5) S.paused = true;       // let the grains settle, then hold the frame
  if (!S.paused) { analyse(dt); if (BACKDROP) fakeSend(dt); step(dt); tickEvolve(dt); }
  if (GL_OK) renderFrame(dt);
  fpsAcc += dt; frameN++;
  if (fpsAcc > 0.5) { fps = frameN / fpsAcc; frameN = 0; fpsAcc = 0; }
  if ((uiTick++ & 1) === 0) { drawSpectrum(); updateTransportUI(); }
  if ((uiTick & 7) === 0) {
    const hz = AU.mode !== 'none' && F.peakHz ? ' · ' + Math.round(F.peakHz) + ' Hz' : '';
    $('footer-read').textContent = 'n ' + plate.n.toFixed(2) + ' · m ' + plate.m.toFixed(2) + hz + ' · ' + MATS[S.mat].name + ' · ' + RATIOS[S.ratio].n + ' · ' + Math.round(fps) + ' fps';
    $('send-readout').innerHTML = 'level <b>' + F.level.toFixed(2) + '</b> · bass <b>' + F.bass.toFixed(2) + '</b> · pitch <b>' + F.pitch.toFixed(2) + '</b> · beat <b>' + F.beat.toFixed(2) + '</b>' + (tempoBpm() ? ' · <b>' + tempoBpm() + '</b> bpm' : '');
  }
}

/* ---- Boot ---------------------------------------------------- */
if (BACKDROP) { applyState(BACKDROP.look); S.fill = 1; S.paused = false; } else loadSaved();   // a backdrop carries its own look and fills any window
layoutCanvas();
syncAllUI();
let bootOk = true;
try {
  if (!GL_OK) throw new Error('WebGL2 is not available in this browser.');
  initGL();
  if (!HAS_FLOAT) throw new Error('This browser/GPU lacks float render targets (EXT_color_buffer_float).');
  buildSim();
} catch (err) {
  bootOk = false; GL_OK = false; console.error(err);
  $('loader-text').textContent = String(err.message || err).split('\n')[0].slice(0, 120);
  $('loader').querySelector('.loader-dot').style.display = 'none';
}
$('panel').classList.add('visible');
if (window.matchMedia('(max-width: 1024px)').matches) { $('panel').classList.add('hidden-panel'); $('panel-open').classList.add('show'); }
requestAnimationFrame(() => { positionPanel(); });
if (bootOk) { requestAnimationFrame(loop); setTimeout(() => $('loader').classList.add('hidden'), 350); }
window.SR = { P, S, F, V, get MODS() { return MODS; }, plate, AU, loadAudioFile, shufflePlate, syncAllUI, generateLook, newColourway, PAT, FAMS, reseedPattern, genPalette, KINDS, applyState, lookObject, RATIOS, PARAMS, SOURCES };   // handy from the console
