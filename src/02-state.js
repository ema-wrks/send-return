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
  { id:'quartz',  name:'quartz',       kind:'p', mat:6, ctl:['cSize','cDens','spread','thick','prism','gloss','envmix','flow'] },
  { id:'soap',    name:'soap film',    kind:'f', mat:7, ctl:['bubSize','pop','prism','glow','gloss','flow','envmix'] },
];
const SHAPES = ['square','circle','n-fold'];
// pattern families per plate shape (index = u_fam in the shader)
const FAMS = [['classic','wavy','grid','organic'], ['bessel','wobble','organic'], ['single','double']];
const DENSITY = [{n:'64k',s:256},{n:'147k',s:384},{n:'262k',s:512},{n:'590k',s:768}];
const COLMODES = ['field','distance','position','solid'];
const SCALES = [{n:'1×',v:1},{n:'¾',v:0.75},{n:'½',v:0.5}];
const RATIOS = [{n:'16:9',w:16,h:9},{n:'9:16',w:9,h:16},{n:'1:1',w:1,h:1},{n:'4:5',w:4,h:5}];
/* 4:5 and 9:16 are the social formats (instagram feed, reels and stories): picking one sets 1080, and their video is 30 fps */
const SOCIAL = (r) => r === 1 || r === 3;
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
  ss: 1,                                            // export smoothing: 1 = the scene is drawn at 2x and filtered down (stills and video up to 1080p), 0 standard
  recMode: 0,                                       // video: 0 frame-exact render (WebCodecs, where the browser has it), 1 live recording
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
