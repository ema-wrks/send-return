// JS mirror of the NEW liquid: spilled water. Thin, mostly clear puddles; the edge lip carries warped reflections and dispersed hues.
const { field, randomPattern, setSeed } = require('./field.js');
const { clamp, mix, sm, chromeEnv, PAL, ramp, png, hash, grad, tone } = require('./lib.js');
const hn = (x, y) => hash(x * .731 + 3.1, y * .619 + 7.7);
function vnoise(x, y) { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  return mix(mix(hn(ix, iy), hn(ix + 1, iy), ux), mix(hn(ix, iy + 1), hn(ix + 1, iy + 1), ux), uy); }
const fbmS = (x, y) => (vnoise(x, y) * .7 + vnoise(x * 2.03 + 5.2, y * 2.03 + 1.3) * .3) * 2 - 1;
function caust(px, py, t) {                      // iterated sine warp: an organic caustic network, no grid
  const TAU = 6.28318; px = ((px * TAU) % TAU + TAU) % TAU - 250; py = ((py * TAU) % TAU + TAU) % TAU - 250;
  let ix = px, iy = py, c = 1; const inten = .005;
  for (let n = 0; n < 5; n++) { const t2 = t * (1 - 3.5 / (n + 1)); ix = px + Math.cos(t2 - ix) + Math.sin(t2 + iy); iy = py + Math.sin(t2 - iy) + Math.cos(t2 + ix);
    c += 1 / Math.hypot(px / (Math.sin(ix + t2) / inten), py / (Math.cos(iy + t2) / inten)); }
  c /= 5; c = 1.17 - Math.pow(c, 1.4); return Math.pow(Math.abs(c), 8);
}
function render(p, o, N) {
  const img = Buffer.alloc(N * N * 3), pw = 2 / N * o.pxs, G = grad(field, p), cph = Math.cos(o.phase), sph = Math.sin(o.phase), K = o.scale, K2 = K * .5, e = pw * 1.4;
  const tx = o.t * .1 * o.flow, ty = o.t * .075 * o.flow, w = o.thick * 30 * pw * mix(1.5, .35, o.pool);
  const Phi = (x, y, f0, gm) => {
    const PhiL = Math.abs(f0) / gm / w - 1 + o.wobble * 1.1 * fbmS(x * K + 31.7 + tx, y * K + 11.9 + ty);           // water retreats from the nodal lines, filling the cells
    const PhiF = (fbmS(x * K2 + 47.3 - tx * .6, y * K2 + 9.1 + ty * .6) - mix(.7, .3, o.free)) * 3.2, kS = 7;
    return Math.log(Math.exp(kS * PhiL) + Math.exp(kS * PhiF)) / kS;
  };
  // a thin film: height rises quickly at the edge (the meniscus lip) and is nearly flat inside
  const Hh = (ph) => ph <= 0 ? 0 : .9 * (1 - Math.exp(-ph * 6)) + .08 * Math.min(ph, 2);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + .5) / N * 2 - 1, y = -((j + .5) / N * 2 - 1);
    const [f, gx, gy] = G(x, y), gm = Math.max(Math.hypot(gx, gy), 3), ph = Phi(x, y, f, gm), cover = sm(0, .03, ph);
    const hxp = Hh(Phi(x + e, y, field(p, x + e, y), gm)), hxm = Hh(Phi(x - e, y, field(p, x - e, y), gm)), hyp = Hh(Phi(x, y + e, field(p, x, y + e), gm)), hym = Hh(Phi(x, y - e, field(p, x, y - e), gm));
    let nx = -.55 * w * (hxp - hxm) / (2 * e), ny = -.55 * w * (hyp - hym) / (2 * e);
    // slow rolling swell in the body so the surface is never dead flat
    nx += -(gx * cph + 0) * o.ripple * .0009; ny += -(gy * cph) * o.ripple * .0009;
    const lip = sm(.04, .45, Math.hypot(nx, ny)) * cover;
    // reflections around the edge warp: wobble the normal before looking up the studio
    const wa = fbmS(x * 11 + tx * 3, y * 11 + ty * 3), wb = fbmS(x * 11 + 40 - tx * 3, y * 11 + 9 + ty * 3);
    const wnx = nx + wa * .4 * lip, wny = ny + wb * .4 * lip, d = .2 * o.prism;
    const eR = chromeEnv(wnx * (1 - d), wny * (1 - d), 1, o.envmix), eG = chromeEnv(wnx, wny, 1, o.envmix), eB = chromeEnv(wnx * (1 + d), wny * (1 + d), 1, o.envmix);
    const hueT = ramp(Math.atan2(wny, wnx) / 6.283 + .1), edge = [eR[0], eG[1], eB[2]].map((v, k) => v * mix(1, hueT[k] * 1.6, .5) * lip * (.8 + .7 * o.gloss));
    // water is clear: faint hue, a broad soft sheen of the studio over the whole surface, and moving caustic light
    const body = sm(0, .5, ph), hue = ramp(.2 + .6 * fbmS(x * 2.2 + 7 + tx, y * 2.2 + ty)).map(v => v * .16);
    const sx = .22 * fbmS(x * 1.6 + 3 + tx, y * 1.6 + ty), sy = .22 * fbmS(x * 1.6 + 20 - tx, y * 1.6 + 5 + ty), sheen = chromeEnv(sx, sy, 1, o.envmix).map((v, k) => v * mix(1, ramp(.45 + sx)[k] * 1.4, .35) * .16 * body * o.gloss);
    const cc = caust(x * .62, y * .62, o.t * .55 * o.flow + 5) * .5 * body * (1 - lip * .5) * o.glow;
    const plate = .05, base = PAL[0].map((v, k) => mix(plate, plate + hue[k] * body + sheen[k] + cc * [1, .96, .9][k], cover));
    const shade = 1 - .28 * sm(-.9, 0, ph) * (ph < 0 ? 1 : 0);
    const off = (j * N + i) * 3; for (let c = 0; c < 3; c++) img[off + c] = tone(base[c] * (ph < 0 ? shade : 1) + edge[c]);
  }
  return img;
}
const N = 380, cfgs = [{ shape: 0, fam: 0, seed: 3, pool: .5, wobble: 1.0, scale: 2.8 }, { shape: 0, fam: 3, seed: 9, pool: .5, wobble: 1.0, scale: 2.8 }, { shape: 0, fam: 1, seed: 5, pool: .5, wobble: .9, scale: 3.0 }, { shape: 1, fam: 0, seed: 12, pool: .5, wobble: 1.0, scale: 2.8 }];
const W = N * 2 + 6, sheet = Buffer.alloc(W * (N * 2 + 6) * 3, 20);
cfgs.forEach((c, k) => { setSeed(c.seed); const p = randomPattern(c.shape, c.fam, false); if (c.shape === 1) { p.n = 5; p.m = 3; }
  const img = render(p, { pool: c.pool, wobble: c.wobble, scale: c.scale, thick: 1, gloss: .85, ripple: 1, envmix: .6, flow: 1, free: .4, prism: .9, glow: 1, phase: .6, t: 2.2, pxs: .5 }, N);
  const ox = 2 + (k % 2) * (N + 2), oy = 2 + Math.floor(k / 2) * (N + 2); for (let j = 0; j < N; j++) img.copy(sheet, ((oy + j) * W + ox) * 3, j * N * 3, (j + 1) * N * 3); });
png(sheet, W, N * 2 + 6, process.argv[2] || 'water.png'); console.log('wrote');
