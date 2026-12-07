// JS mirror of the NEW disco material: thick mirrored-glass tiles that cluster on the nodal lines.
const { field, randomPattern, setSeed } = require('./field.js');
const { clamp, mix, sm, chromeEnv, PAL, ramp, png, hash, grad, tone } = require('./lib.js');
let seed = 11; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
// loose dynamics: the gradient flow becomes a force on a damped mass, so tiles carry momentum, overshoot and settle
function simulate(p, n, iters, amp, loose) {
  const G = grad(field, p), P = new Float32Array(n * 2), Vv = new Float32Array(n * 2), dmp = loose * .93;
  for (let i = 0; i < n; i++) { P[2 * i] = R() * 2 - 1; P[2 * i + 1] = R() * 2 - 1; }
  for (let it = 0; it < iters; it++) for (let i = 0; i < n; i++) {
    let x = P[2 * i], y = P[2 * i + 1]; const [f, gx, gy] = G(x, y), gg = gx * gx + gy * gy, k = Math.min(.0015 * 1.4, .8 / (gg + 1)), kick = amp * clamp(Math.abs(f), 0, 1.2);
    const sx = -f * gx * k + (R() - .5) * kick * .05 * (.4 + .6 * clamp(kick, 0, 1)), sy = -f * gy * k + (R() - .5) * kick * .05 * (.4 + .6 * clamp(kick, 0, 1));
    Vv[2 * i] = Vv[2 * i] * dmp + sx * (1 - dmp); Vv[2 * i + 1] = Vv[2 * i + 1] * dmp + sy * (1 - dmp);
    x += Vv[2 * i]; y += Vv[2 * i + 1];
    if (Math.abs(x) > 1) { x = Math.sign(x); Vv[2 * i] *= -.3; } if (Math.abs(y) > 1) { y = Math.sign(y); Vv[2 * i + 1] *= -.3; }
    P[2 * i] = x; P[2 * i + 1] = y;
  }
  return [P, Vv];
}
const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const GLASS_EDGE = [.10, .22, .19];
function tileEnv(n, o) {
  const m = chromeEnv(n[0], n[1], 1, o.envmix), wash = ramp(Math.atan2(n[1], n[0]) / 6.283 + n[2] * .3).map(v => v * (.05 + .16 * sm(-.2, .8, n[2])));
  return m.map((v, k) => v * .95 + wash[k]);
}
// c = sprite coordinates in [-1,1] (y up). Tile: half-extents hx,hy, in-plane angle th, lean vector tilt.
function shade(cx, cy, T) {
  const n = norm3([T.tx, T.ty, 1]), u1 = norm3(cross([0, 1, 0], n)), u2 = cross(n, u1), ct = Math.cos(T.th), st = Math.sin(T.th);
  const ax = [ct * u1[0] + st * u2[0], ct * u1[1] + st * u2[1], ct * u1[2] + st * u2[2]], bx = [-st * u1[0] + ct * u2[0], -st * u1[1] + ct * u2[1], -st * u1[2] + ct * u2[2]];
  const plane = (qx, qy, off) => { const h = (-off - (n[0] * qx + n[1] * qy)) / n[2]; const P = [qx, qy, h]; return [dot(P, ax), dot(P, bx)]; };
  const [a, b] = plane(cx, cy, 0), ex = T.hx - Math.abs(a), ey = T.hy - Math.abs(b), e = Math.min(ex, ey);
  if (e > 0) {                                                       // top face
    const bw = .05, edgeAxis = ex < ey ? ax.map(v => v * Math.sign(a)) : bx.map(v => v * Math.sign(b));
    let nn = n.slice();
    nn[0] += (a * ax[0] + b * bx[0]) * .05; nn[1] += (a * ax[1] + b * bx[1]) * .05; nn[2] += (a * ax[2] + b * bx[2]) * .05;   // a slight convex bow
    if (e < bw) { const k = .75 * (1 - e / bw); nn = [nn[0] + edgeAxis[0] * k, nn[1] + edgeAxis[1] * k, nn[2] + edgeAxis[2] * k]; }
    nn = norm3(nn);
    let col = tileEnv(nn, T.o); const arr = 1 - sm(0, .012, e);        // the arris catches light
    col = col.map((v, k) => v + arr * .5 * (e < bw ? 1 : 0));
    return [col, 1];
  }
  // side faces: sweep the top outline along the thickness direction
  for (let s = 1; s <= 5; s++) {
    const [a2, b2] = plane(cx + s / 5 * T.th_ * n[0], cy + s / 5 * T.th_ * n[1], 0);
    if (Math.abs(a2) < T.hx && Math.abs(b2) < T.hy) {
      const out = Math.max(-ex, -ey) === -ex ? ax.map(v => v * Math.sign(a)) : bx.map(v => v * Math.sign(b));
      const env = tileEnv(norm3(out), T.o), shadeS = .55 + .45 * clamp(dot(norm3(out), [0, 0, 1]) + .5, 0, 1);
      return [env.map((v, k) => mix(GLASS_EDGE[k], v, .55) * shadeS + .06), 1];
    }
  }
  const [as, bs] = plane(cx - T.sx, cy - T.sy, 0), es = Math.min(T.hx - Math.abs(as), T.hy - Math.abs(bs));    // soft contact shadow
  const al = .4 * sm(-.14, .05, es); return [[0, 0, 0], al];
}
function render(p, o, N) {
  const img = Buffer.alloc(N * N * 3); for (let i = 0; i < N * N; i++) { img[3 * i] = 9; img[3 * i + 1] = 9; img[3 * i + 2] = 10; }
  const G = grad(field, p), [P, Vv] = simulate(p, o.count, o.iters, o.amp, o.loose);
  for (let i = 0; i < o.count; i++) {
    const x = P[2 * i], y = P[2 * i + 1], rn = hash(i % 331 + .5, Math.floor(i / 331) + .5), rn2 = hash(Math.floor(i / 331) + .1, i % 331 * 1.3 + 7.1);
    const [f, gx, gy] = G(x, y), lean = .06 + .75 * rn2 * rn2, la = rn * 6.2832, cph = Math.cos(o.phase);
    const tx = lean * Math.cos(la) - gx * cph * o.rock * .004 - Vv[2 * i] * o.vtilt, ty = lean * Math.sin(la) - gy * cph * o.rock * .004 - Vv[2 * i + 1] * o.vtilt;
    const ar = .85 + .4 * hash(rn * 9 + .3, rn2 * 7 + .2), hx = .38 * ar, hy = .38 / ar, size = o.tile * o.pxs * 2.5, half = size / 2;
    const cxp = (x * .5 + .5) * N, cyp = (1 - (y * .5 + .5)) * N;
    const T = { tx, ty, th: rn * 6.2832, hx, hy, th_: .07, sx: .2 * (.6 + Math.hypot(tx, ty) * 2), sy: -.28 * (.6 + Math.hypot(tx, ty) * 2), o };
    for (let yy = Math.max(0, Math.floor(cyp - half)); yy < Math.min(N, Math.ceil(cyp + half)); yy++) for (let xx = Math.max(0, Math.floor(cxp - half)); xx < Math.min(N, Math.ceil(cxp + half)); xx++) {
      const sx = (xx + .5 - cxp) / half, sy = -(yy + .5 - cyp) / half;
      const [col, al] = shade(sx, sy, T); if (al <= 0) continue;
      const o3 = (yy * N + xx) * 3; for (let c = 0; c < 3; c++) img[o3 + c] = mix(img[o3 + c], tone(col[c]), al);
    }
  }
  return img;
}
const MACRO = process.argv[3] === 'macro';
const N = MACRO ? 560 : 520, cfgs = [{ shape: 0, fam: 0, seed: 3 }, { shape: 0, fam: 3, seed: 9 }];
const W = N * 2 + 6, sheet = Buffer.alloc(W * (N + 4) * 3, 20);
cfgs.forEach((c, k) => { setSeed(c.seed); const p = randomPattern(c.shape, c.fam, false);
  const img = render(p, MACRO ? { count: 14, iters: 30, amp: 1.5, loose: .8, rock: .35, vtilt: 9, tile: 120, envmix: .4, phase: .6, pxs: 1 } : { count: 1500, iters: 240, amp: .7, loose: .8, rock: .35, vtilt: 9, tile: 30, envmix: .5, phase: .6, pxs: .66 }, N);
  for (let j = 0; j < N; j++) img.copy(sheet, ((j + 2) * W + 2 + k * (N + 2)) * 3, j * N * 3, (j + 1) * N * 3); });
png(sheet, W, N + 4, process.argv[2] || 'tiles.png'); console.log('wrote');
