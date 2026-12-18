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
let matTex = null, matTile = 256;   // matTile: texels across one atlas tile (256 is a safe stand-in for the 1x1 placeholder)
function loadMatcap() {
  matTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, matTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([90, 90, 96, 255]));
  const img = new Image();
  img.onload = () => {
    gl.bindTexture(gl.TEXTURE_2D, matTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    // mipmapped: the shaders pick a level from each sprite's size (see mcapG). The tiles are power-of-two and aligned, so no level mixes two.
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // (no anisotropic filtering: every lookup gives its level explicitly, which anisotropy ignores, and on Metal it still cost frame time)
    matTile = (img.naturalWidth || img.width) / 4;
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
  bindTex(3, matTex); gl.uniform1i(u.u_mc, 3); gl.uniform1f(u.u_mcT, matTile);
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
  program('resolve', VS_FULL, FS_RESOLVE);   // smoothed exports: a supersampled tile filtered down to the output
  gl.bindVertexArray(emptyVAO);
  loadMatcap(); buildSim(); resize();
}

function drawFull() { gl.drawArrays(gl.TRIANGLES, 0, 3); }
function bindTex(unit, tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); }
function target(t) { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null); gl.viewport(0, 0, t ? t.w : W, t ? t.h : H); }

const ptr = { x: 0, y: 0, down: false, px: 0, py: 0, str: 0 };
const fxClock = { liq: 0, col: 0, t: 0 };
const beatMark = { n: 0, t: -99, c: 0 };   // last beat time, for bubble pops   // filter time: liquid flow, colour cycle, shake/melt

/* The scene into whatever framebuffer and viewport are bound: Wv x Hv is the frame being drawn (the output, or k x it), and (fx, fy) is where
   the bound framebuffer sits in that frame (non-zero only for a supersampled tile, whose viewport is offset instead). */
function drawScene(sc, k, fx, fy, Wv, Hv) {
  const { mat, M, Hm, simOn, poolOn, poolThr, dt } = sc;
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
    gl.uniform1f(u.u_outline, S.fill ? 0 : V.outline); gl.uniform1f(u.u_contrast, V.contrast); gl.uniform1f(u.u_pxs, Hv / frameRect.h);
    gl.disable(gl.BLEND); drawFull();
  }
  if (poolOn) {
    const D = FBO.mdens, q = use('mpool'); setPal(q); setMatcap(q); gl.enable(gl.BLEND);
    bindTex(4, D.tex); gl.uniform1i(q.u_dens, 4); gl.uniform2f(q.u_dtx, 1 / D.w, 1 / D.h);
    gl.uniform1f(q.u_pthr, poolThr); gl.uniform1f(q.u_gloss, V.gloss);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); drawFull(); gl.disable(gl.BLEND);
  }
  if (simOn) {
    const u = use('particle'); setField(u); setPal(u);
    bindTex(0, simTex[simCur]); gl.uniform1i(u.u_state, 0); gl.uniform1i(u.u_S, simS);
    bindTex(1, simOri[simCur]); gl.uniform1i(u.u_orient, 1); gl.uniform1f(u.u_shard, V.shardy);
    setMatcap(u);
    gl.uniform1i(u.u_kind, mat.id === 'glitter' ? 1 : mat.id === 'metal' ? 2 : mat.id === 'disco' ? 3 : mat.id === 'bugs' ? 5 : mat.id === 'quartz' ? 6 : 0); gl.uniform1f(u.u_gloss, V.gloss);
    gl.uniform1f(u.u_spread, V.spread); gl.uniform1f(u.u_thick, V.thick); gl.uniform1f(u.u_asp, Wv / Hv); gl.uniform1f(u.u_qt, plate.time * V.flow); gl.uniform1f(u.u_beat, F.beat);
    gl.uniformMatrix3fv(u.u_Hinv, false, new Float32Array(M));
    const dprS = Hv / frameRect.h;                // device px per css px of whatever is being drawn (k x when supersampled)
    gl.uniform1f(u.u_psz, (mat.id === 'bugs' ? V.bsize : mat.id === 'metal' ? V.dropSize : mat.id === 'disco' ? V.tileSize * (1 - 0.78 * V.fine) : mat.id === 'quartz' ? V.cSize * 5 : V.grain) * dprS * (mat.id === 'glitter' ? 1.3 : 1));
    gl.uniform1f(u.u_fine, mat.id === 'disco' ? V.fine : 0);
    gl.uniform1f(u.u_phase, plate.phase); gl.uniform1f(u.u_rock, V.rock); gl.uniform1f(u.u_bwob, V.bwob); gl.uniform1f(u.u_dtv, Math.min(dt, 0.05));
    gl.uniform1f(u.u_prism, V.prism); gl.uniform1f(u.u_pnorm, mat.id === 'glitter' ? Math.min(1, 14000 / (simS * simS)) : 1);
    gl.uniform1f(u.u_time, plate.time); gl.uniform1f(u.u_sparkle, V.sparkle); gl.uniform1f(u.u_glow, V.glow);
    bindTex(4, FBO.mdens ? FBO.mdens.tex : null); gl.uniform1i(u.u_dens, 4); gl.uniform2f(u.u_dinv, 1 / Wv, 1 / Hv); gl.uniform2f(u.u_fco, fx, fy); gl.uniform1f(u.u_pmax, 480 * k); gl.uniform1f(u.u_pthr, poolOn ? poolThr : 0);
    gl.enable(gl.BLEND);
    if (mat.id === 'glitter') gl.blendFunc(gl.ONE, gl.ONE); else if (mat.id === 'quartz') gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    // glass confetti: many more, much smaller pieces
    const count = mat.id === 'disco' ? Math.min(Math.round(V.shards * (1 + 6 * V.fine)), simS * simS) : mat.id === 'bugs' ? Math.min(Math.round(V.bdrops), simS * simS) : mat.id === 'metal' ? Math.min(Math.round(V.drops), simS * simS) : mat.id === 'quartz' ? Math.round(simS * simS * 0.03 * V.cDens) : simS * simS;
    if (mat.id === 'disco' && V.fine < 0.92) { gl.uniform1i(u.u_pass, 0); gl.drawArrays(gl.POINTS, 0, count); }   // every shadow first, then every tile over them (fine confetti casts none)
    gl.uniform1i(u.u_pass, 1); gl.drawArrays(gl.POINTS, 0, count);
    gl.disable(gl.BLEND);
  }
}
/* Supersampled scene, in tiles: each tile renders the whole k x frame through an offset viewport (the shaders don't know), then the resolve
   pass filters the tile's share of output pixels into FBO.scene. A guard band round each tile gives the filter its neighbours, so no seams. */
let ssK = 1, ssTile = null;
const SS_TILE = 2048;
function renderSceneSS(sc) {
  const Ws = Math.round(W * ssK), Hs = Math.round(H * ssK), kx = Ws / W, ky = Hs / H;
  const G = Math.ceil(2 * Math.max(kx, ky)) + 2;                               // the resolve filter reaches 2 output px each way
  const TS = Math.min(SS_TILE, gl.getParameter(gl.MAX_TEXTURE_SIZE));
  if (!ssTile || ssTile.w !== TS) { freeTarget(ssTile); ssTile = makeTarget(TS, TS); }
  const step = Math.max(1, Math.floor((TS - 2 * G) / Math.max(kx, ky)));     // output px per tile
  for (let oy = 0; oy < H; oy += step) for (let ox = 0; ox < W; ox += step) {
    const sx = Math.floor(ox * kx) - G, sy = Math.floor(oy * ky) - G;
    gl.bindFramebuffer(gl.FRAMEBUFFER, ssTile.fbo); gl.viewport(-sx, -sy, Ws, Hs);
    drawScene(sc, ssK, sx, sy, Ws, Hs);
    gl.bindFramebuffer(gl.FRAMEBUFFER, FBO.scene.fbo); gl.viewport(0, 0, W, H);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(ox, oy, Math.min(step, W - ox), Math.min(step, H - oy));
    const u = use('resolve'); bindTex(5, ssTile.tex); gl.uniform1i(u.u_src, 5);
    gl.uniform2f(u.u_k, kx, ky); gl.uniform2f(u.u_org, sx, sy); gl.uniform2f(u.u_ssz, Ws, Hs);
    gl.disable(gl.BLEND); drawFull();
    gl.disable(gl.SCISSOR_TEST); bindTex(5, null);
  }
}
function freeSS() { freeTarget(ssTile); ssTile = null; }

function renderFrame(dt, snapPal, simOnly) {   // simOnly: advance the particles and clocks, draw nothing (a video frame that is not written)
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
  if (simOnly) { const fdt = Math.min(dt, 0.05); fxClock.liq += fdt * V.fLiqSpeed; fxClock.col += fdt * V.fPsySpeed; fxClock.t += fdt; return; }

  // 2. scene: the plate, then the liquid-metal pool, then the particles. A supersampled export (ssK > 1) draws them at ssK x the output in
  // tiles and filters each tile down into FBO.scene (renderSceneSS); trails, bloom and the finishing filters then run at the output size
  // exactly as at 1x, so supersampling smooths edges and shading without changing bloom radius, grain, halftone or any other look.
  // liquid metal pooling: beads close together fuse into mercury. Splat every bead's kernel into the density buffer, then draw the pool
  // surface wherever the density is over the threshold; the beads are drawn on top, so a lone bead looks exactly as before.
  const poolOn = simOn && mat.id === 'metal' && V.pool > 0.02 && HAS_FLOAT && !!FBO.mdens;
  const poolThr = 1.5 - V.pool;                    // 1.5 (never) .. 0.5 (even a lone bead's skirt): the density where mercury stands
  if (poolOn) {   // the density is splatted once per frame at the output size; it is smooth, and the pool and bead shadows read it filtered
    const D = FBO.mdens, n0 = Math.min(Math.round(V.drops), simS * simS), px0 = V.dropSize * (H / frameRect.h);
    const u = use('mdens'); target(D); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    bindTex(0, simTex[simCur]); gl.uniform1i(u.u_state, 0); gl.uniform1i(u.u_S, simS);
    gl.uniformMatrix3fv(u.u_Hinv, false, new Float32Array(M)); gl.uniform1f(u.u_psz, px0); gl.uniform1f(u.u_dsc, D.w / W);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.POINTS, 0, n0);
    gl.disable(gl.BLEND);
  }
  const sc = { mat, M, Hm, simOn, poolOn, poolThr, dt };
  if (ssK > 1) renderSceneSS(sc);
  else { target(FBO.scene); drawScene(sc, 1, 0, 0, W, H); }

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
