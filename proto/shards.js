// JS mirror of the mirror-shards material: particles settle on the nodal lines (same rule as the GPU sim), drawn as angular mirror facets.
const { field, randomPattern, setSeed } = require('./field.js');
const { clamp, mix, sm, mcap, PAL, ramp, png, hash, grad, tone } = require('./lib.js');
let seed = 5; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function simulate(p, n, iters, amp, jit, settle) {
  const G = grad(field, p), P = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { P[2 * i] = R() * 2 - 1; P[2 * i + 1] = R() * 2 - 1; }
  for (let it = 0; it < iters; it++) for (let i = 0; i < n; i++) {
    let x = P[2 * i], y = P[2 * i + 1]; const [f, gx, gy] = G(x, y), gg = gx * gx + gy * gy, k = Math.min(.0015 * settle, .8 / (gg + 1));
    const kick = jit * amp * clamp(Math.abs(f), 0, 1.2);
    x += -f * gx * k + (R() - .5) * kick * .05 * (.4 + .6 * clamp(kick, 0, 1)); y += -f * gy * k + (R() - .5) * kick * .05 * (.4 + .6 * clamp(kick, 0, 1));
    P[2 * i] = clamp(x, -1, 1); P[2 * i + 1] = clamp(y, -1, 1);
  }
  return P;
}
function lights(refl, thr, tintAll) {
  let lc = [0, 0, 0];
  for (let k = 0; k < 14; k++) {
    const Lz = 1 - 2 * (k + .5) / 14, a = k * 2.399, rl = Math.sqrt(1 - Lz * Lz), Lx = rl * Math.cos(a), Ly = rl * Math.sin(a);
    const c = sm(thr, thr + .012, refl[0] * Lx + refl[1] * Ly + refl[2] * Lz), colk = k % 4 === 0 ? PAL[4] : ramp(k * .17).map((v, q) => mix(v, PAL[4][q], .22));
    for (let q = 0; q < 3; q++) lc[q] += colk[q] * c;
  }
  return lc;
}
function render(p, o, N) {
  const img = Buffer.alloc(N * N * 3); for (let i = 0; i < N * N; i++) { img[3 * i] = 9; img[3 * i + 1] = 9; img[3 * i + 2] = 10; }
  const G = grad(field, p), P = simulate(p, o.count, o.iters, o.amp, 1, 1.4), thr = mix(.99, .962, o.sparkle);
  for (let i = 0; i < o.count; i++) {
    const x = P[2 * i], y = P[2 * i + 1], rn = hash(i % 331 + .5, Math.floor(i / 331) + .5), rn2 = hash(Math.floor(i / 331) + .1, i % 331 * 1.3 + 7.1);
    const f = G(x, y)[0], settled = 1 - sm(0, .25, Math.abs(f));
    const size = o.grain * (1.15 + 2.5 * rn2 * rn2 * rn2) * o.pxs, kgon = 3 + Math.floor(rn * 3), asp = 1 + 1.6 * hash(rn * 9 + .3, rn2 * 7 + .2), th = rn * 6.283 + o.t * (rn2 - .5) * .6 * (1 - settled * .7);
    const wob = (.12 + .55 * (1 - settled)) * o.sparkle, ang = rn * 50 + o.t * (2 + rn2 * 5);
    let nx = (rn - .5) * 1.1 + wob * Math.cos(ang), ny = (rn2 - .5) * 1.1 + wob * Math.sin(ang); const nl = Math.hypot(nx, ny, 1); nx /= nl; ny /= nl; const nz = 1 / nl;
    const refl = [2 * nz * nx, 2 * nz * ny, 2 * nz * nz - 1], env = mcap(0, nx, ny).map((v, k) => mix(v, mcap(6, nx, ny)[k], .3)), lc = lights(refl, thr);
    const tint = ramp(rn * 3).map((v, k) => mix(1, mix(v, PAL[4][k], .5), .3)), lsum = (lc[0] + lc[1] + lc[2]) / 3;
    const col = env.map((v, k) => (v * .62 * tint[k] + lc[k] * 1.7 * o.glow));
    const cx = (x * .5 + .5) * N, cy = (1 - (y * .5 + .5)) * N, ext = size * asp + 2, ca = Math.cos(th), sa = Math.sin(th);
    for (let yy = Math.max(0, Math.floor(cy - ext)); yy < Math.min(N, Math.ceil(cy + ext)); yy++) for (let xx = Math.max(0, Math.floor(cx - ext)); xx < Math.min(N, Math.ceil(cx + ext)); xx++) {
      const dx = (xx + .5 - cx) / size, dy = (yy + .5 - cy) / size, qx = (ca * dx + sa * dy) / asp, qy = (-sa * dx + ca * dy);
      const r = Math.hypot(qx, qy); if (r > 1.6) continue; const a = Math.atan2(qy, qx), seg = 2 * Math.PI / kgon, m = ((a % seg) + seg) % seg;
      const edge = Math.cos(Math.PI / kgon) / Math.cos(m - Math.PI / kgon), inside = 1 - sm(edge - .12, edge + .02, r); if (inside <= 0) continue;
      const bev = mix(.62, 1.05, sm(.2, .85, 1 - r / edge)), o3 = (yy * N + xx) * 3;
      for (let c = 0; c < 3; c++) img[o3 + c] = mix(img[o3 + c], tone(col[c] * bev + PAL[4][c] * lsum * .4 * (1 - r / edge) * o.sparkle * .5), inside);
    }
  }
  return img;
}
const N = 380, cfgs = [{ shape: 0, fam: 0, seed: 3 }, { shape: 0, fam: 3, seed: 9 }, { shape: 0, fam: 1, seed: 5 }, { shape: 1, fam: 0, seed: 12 }];
const W = N * 2 + 6, sheet = Buffer.alloc(W * (N * 2 + 6) * 3, 20);
cfgs.forEach((c, k) => { setSeed(c.seed); const p = randomPattern(c.shape, c.fam, false); if (c.shape === 1) { p.n = 5; p.m = 3; }
  const img = render(p, { count: 26000, iters: 320, amp: .3, sparkle: .6, glow: 1, grain: 1.6, pxs: .62, t: 1.7 }, N);
  const ox = 2 + (k % 2) * (N + 2), oy = 2 + Math.floor(k / 2) * (N + 2); for (let j = 0; j < N; j++) img.copy(sheet, ((oy + j) * W + ox) * 3, j * N * 3, (j + 1) * N * 3); });
png(sheet, W, N * 2 + 6, process.argv[2] || 'shards.png'); console.log('wrote');
