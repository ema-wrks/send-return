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
  try { updateExportHint(); } catch (_) {}          // smoothing can depend on the material's sprite sizes (not yet defined at startup)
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
function saveSoon() { if (BACKDROP) return; clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(LS_KEY, JSON.stringify({ P, S: { shape: S.shape, mat: S.mat, density: S.density, colMode: S.colMode, scale: S.scale, palette: S.palette, ratio: S.ratio, outRes: S.outRes, ss: S.ss, recMode: S.recMode, fill: S.fill, fam: S.fam, filter: S.filter }, PAT: { sgn: PAT.sgn, wb: PAT.wb, ph1: PAT.ph1, ph2: PAT.ph2, mix: PAT.mix }, MODS: MODS.map(m => ({ src: m.src, dst: m.dst, amt: m.amt })) })); } catch (_) {} }, 400); }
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
    if (s.ss === 0 || s.ss === 1) S.ss = s.ss;           // export smoothing (browser-saved only; look files don't carry it)
    if (s.recMode === 0 || s.recMode === 1) S.recMode = s.recMode;   // video: frame-exact or live (browser-saved only)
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
