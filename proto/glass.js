// JS mirror of the "liquid glass" liquid: clear ribbons pooled on the nodal lines, sloshing and rolling.
const { field, randomPattern, setSeed } = require('./field.js');
const { clamp, mix, sm, mcap, chromeEnv, PAL, ramp, png, grad, tone } = require('./lib.js');
function render(p, o, N) {
  const img = Buffer.alloc(N * N * 3), pw = 2 / N * o.pxs, G = grad(field, p), cph = Math.cos(o.phase), sph = Math.sin(o.phase), orb = o.t * 1.3 * o.flow;
  const L2 = [-.5 / Math.hypot(.5, .7), .7 / Math.hypot(.5, .7)];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + .5) / N * 2 - 1, y = -((j + .5) / N * 2 - 1);
    const [f, gx, gy] = G(x + .03 * Math.cos(orb * .6), y + .03 * Math.sin(orb * .5));                   // the whole pattern sloshes a little
    const g2 = G(x + .06 * Math.cos(orb), y + .06 * Math.sin(orb * .8)), gm = Math.hypot(gx, gy) + 1e-3, d = Math.abs(f) / gm, sg = f >= 0 ? 1 : -1;
    const swell = 1 + .35 * g2[0] * Math.cos(orb * .9), sheet = sm(.9, 1, o.pool);
    const wpx = o.thick * 19 * mix(.5, 4, o.pool * o.pool) * swell, X = d / (wpx * pw) * (1 - sheet), aa = .02;
    const cover = 1 - sm(1 - aa, 1 + aa, X), xc = Math.min(X, .995);
    const s1 = -xc / Math.sqrt(1 - xc * xc) * .8, dx = sg * gx / gm, dy = sg * gy / gm;
    const ux = -(gx * cph + g2[1] * sph) * .5 * o.ripple * .0035, uy = -(gy * cph + g2[2] * sph) * .5 * o.ripple * .0035;
    let nx = s1 * dx + ux, ny = s1 * dy + uy; const nl = Math.hypot(nx, ny, 1); nx /= nl; ny /= nl;
    const R = mcap(2, nx, ny).map(v => v * (.55 + .6 * o.gloss));                                         // reflection: black in the flat, bright on steep rims
    const inner = chromeEnv(-nx * .9, -ny * .9, 1, .5).map(v => v * .5);                                  // the room seen upside-down through the bead
    const bt = ramp(.3 + nx * .1).map(v => mix(1, v, .35));
    const depth = Math.sqrt(Math.max(1 - xc * xc, 0)), glassC = bt.map((b, k) => PAL[0][k] * 2.2 * .55 * b + R[k] + inner[k] * b * (.35 + .65 * depth) + b * .07 * depth);
    const side = clamp(-(dx * L2[0] + dy * L2[1]), 0, 1), pr = o.prism;
    const cz = [0, .12, .24].map(of => Math.exp(-Math.pow((X - 1.35 - of * pr * 1.1) / .3, 2)) * (X > 1 ? 1 : 0) * side);        // prismatic caustic on the plate
    const wc = [1, .96, .9].map((w, k) => mix(w, PAL[4][k], .75));
    const shade = 1 - .3 * (1 - sm(1, 1.8, X)) * (1 - sheet);
    const base = PAL[0].map((v, k) => v * 1.9 * shade + cz[k] * wc[k] * .8 * o.glow);
    const off = (j * N + i) * 3; for (let c = 0; c < 3; c++) img[off + c] = tone(mix(base[c], glassC[c], cover));
  }
  return img;
}
const N = 340, cfgs = [
  { shape: 0, fam: 0, seed: 3, pool: .45 }, { shape: 0, fam: 3, seed: 9, pool: .5 }, { shape: 0, fam: 1, seed: 5, pool: .4 }, { shape: 1, fam: 0, seed: 12, pool: .5 }];
const W = N * 2 + 6, sheet = Buffer.alloc(W * (N * 2 + 6) * 3, 20);
cfgs.forEach((c, k) => { setSeed(c.seed); const p = randomPattern(c.shape, c.fam, false); if (c.shape === 1) { p.n = 5; p.m = 3; }
  const img = render(p, { pool: c.pool, thick: 1, gloss: .85, ripple: 1, flow: 1, prism: .8, glow: 1, phase: .6, t: 1.4, pxs: .5 }, N);
  const ox = 2 + (k % 2) * (N + 2), oy = 2 + Math.floor(k / 2) * (N + 2); for (let j = 0; j < N; j++) img.copy(sheet, ((oy + j) * W + ox) * 3, j * N * 3, (j + 1) * N * 3); });
png(sheet, W, N * 2 + 6, process.argv[2] || 'glass.png'); console.log('wrote');
