// JS mirror of the NEW liquid metal: an implicit surface (metaball-like), not a ribbon with a centre line.
const { field, randomPattern, setSeed } = require('./field.js');
const { clamp, mix, sm, chromeEnv, PAL, ramp, png, hash, grad, tone } = require('./lib.js');
// smooth value noise + fbm (the same construction goes in the shader)
const hn = (x, y) => hash(x * .731 + 3.1, y * .619 + 7.7);
function vnoise(x, y) { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  return mix(mix(hn(ix, iy), hn(ix + 1, iy), ux), mix(hn(ix, iy + 1), hn(ix + 1, iy + 1), ux), uy); }
const fbm = (x, y) => (vnoise(x, y) * .55 + vnoise(x * 2.03 + 5.2, y * 2.03 + 1.3) * .3 + vnoise(x * 4.1 + 9.7, y * 4.1 + 3.9) * .15) * 2 - 1;
const fbmS = (x, y) => (vnoise(x, y) * .7 + vnoise(x * 2.03 + 5.2, y * 2.03 + 1.3) * .3) * 2 - 1;     // two octaves only: smooth bodies
function render(p, o, N) {
  const img = Buffer.alloc(N * N * 3), pw = 2 / N * o.pxs, G = grad(field, p), cph = Math.cos(o.phase), K = o.scale, K2 = K * .55, e = pw * 1.4;
  const tx = o.t * .12 * o.flow, ty = o.t * .09 * o.flow, w = o.thick * 26 * pw * mix(.6, 2.2, o.pool * o.pool);
  // Phi > 0 is metal. Line metal pinches into beads; free metal forms loose puddles; a smooth max joins them like surface tension.
  const Phi = (x, y, f0, gm) => {
    const PhiL = 1 - Math.abs(f0) / gm / w + o.wobble * 1.15 * fbmS(x * K + tx, y * K + ty) + (o.pool - .5) * .6;
    const PhiF = (fbmS(x * K2 + 17.3 - tx * .6, y * K2 + 4.1 + ty * .6) - mix(.55, .15, o.free)) * 3.2, kS = 7;
    return Math.log(Math.exp(kS * PhiL) + Math.exp(kS * PhiF)) / kS;
  };
  const Hh = (ph) => { const u = clamp(ph, 0, 1); return Math.sqrt(u * (2 - u)) + (ph > 1 ? .25 * sm(1, 2.2, ph) : 0); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + .5) / N * 2 - 1, y = -((j + .5) / N * 2 - 1);
    const [f, gx, gy] = G(x, y), gm = Math.max(Math.hypot(gx, gy), 4.5);
    const ph = Phi(x, y, f, gm), cover = sm(0, .03, ph);
    // height = w * H(Phi); the normal is the true slope of that surface
    const fxp = field(p, x + e, y), fxm = field(p, x - e, y), fyp = field(p, x, y + e), fym = field(p, x, y - e);
    const hxp = Hh(Phi(x + e, y, fxp, gm)), hxm = Hh(Phi(x - e, y, fxm, gm)), hyp = Hh(Phi(x, y + e, fyp, gm)), hym = Hh(Phi(x, y - e, fym, gm));
    let nx = -.85 * w * (hxp - hxm) / (2 * e), ny = -.85 * w * (hyp - hym) / (2 * e);
    nx += -(gx * cph) * o.ripple * .0016 * sm(.6, 1.4, ph); ny += -(gy * cph) * o.ripple * .0016 * sm(.6, 1.4, ph);
    const nl = Math.hypot(nx, ny, 1); nx /= nl; ny /= nl;
    const m = chromeEnv(nx, ny, o.gloss, o.envmix), lum = (m[0] + m[1] + m[2]) / 3, hi = Math.pow(Math.max(lum - .75, 0), 2) * 1.5 * o.gloss;
    const chrome = m.map(v => v * (.9 + .3 * o.gloss) + hi * .96);
    const fl = .03 * (ph < 0 ? 1 - .5 * sm(-.9, 0, ph) : 1);
    const off = (j * N + i) * 3; for (let c = 0; c < 3; c++) img[off + c] = tone(mix(fl, chrome[c], cover));
  }
  return img;
}
if (require.main === module) {
  const N = 380, cfgs = [{ shape: 0, fam: 0, seed: 3, pool: .45, wobble: 1.5, scale: 4.2 }, { shape: 0, fam: 3, seed: 9, pool: .5, wobble: 1.5, scale: 4.2 }, { shape: 0, fam: 1, seed: 5, pool: .45, wobble: 1.4, scale: 4.6 }, { shape: 1, fam: 0, seed: 12, pool: .5, wobble: 1.5, scale: 4 }];
  const W = N * 2 + 6, sheet = Buffer.alloc(W * (N * 2 + 6) * 3, 20);
  cfgs.forEach((c, k) => { setSeed(c.seed); const p = randomPattern(c.shape, c.fam, false); if (c.shape === 1) { p.n = 5; p.m = 3; }
    const img = render(p, { pool: c.pool, wobble: c.wobble, scale: c.scale, thick: 1, gloss: .9, ripple: 1, envmix: .45, flow: 1, free: .45, phase: .6, t: 2.2, pxs: .5 }, N);
    const ox = 2 + (k % 2) * (N + 2), oy = 2 + Math.floor(k / 2) * (N + 2); for (let j = 0; j < N; j++) img.copy(sheet, ((oy + j) * W + ox) * 3, j * N * 3, (j + 1) * N * 3); });
  png(sheet, W, N * 2 + 6, process.argv[2] || 'merc.png'); console.log('wrote');
}
module.exports = { vnoise, fbm };
