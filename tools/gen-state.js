// Settle particles on a known plate pattern (the same rule as the GPU sim) and write RGBA32F states: x, y, vx, vy.
const fs = require('fs'); const { field } = require('../proto/field.js'); const { grad, clamp } = require('../proto/lib.js');
const p = { shape: 0, fam: 0, n: 4.5, m: 7.5, sgn: -1, edge: 0, asp: 1, wa: 1.8, wb: 2, ph1: .7, ph2: 2.1, mix: [], nmix: 4, S: 5 };
let seed = 21; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const S = 128, n = S * S, G = grad(field, p);
function run(loose, amp, iters, seek = 1) {
  const P = new Float32Array(n * 4), dmp = loose * .93;
  for (let i = 0; i < n; i++) { P[4 * i] = R() * 2 - 1; P[4 * i + 1] = R() * 2 - 1; }
  for (let it = 0; it < iters; it++) for (let i = 0; i < n; i++) {
    let x = P[4 * i], y = P[4 * i + 1], vx = P[4 * i + 2], vy = P[4 * i + 3]; const [f, gx, gy] = G(x, y), gg = gx * gx + gy * gy, k = Math.min(.0015 * 1.4, .8 / (gg + 1)), kick = amp * clamp(Math.abs(f), 0, 1.2);
    const sx = -f * gx * k * seek + (R() - .5) * kick * .05 * (.4 + .6 * clamp(kick, 0, 1)), sy = -f * gy * k * seek + (R() - .5) * kick * .05 * (.4 + .6 * clamp(kick, 0, 1));
    if (loose > .001) { vx = vx * dmp + sx * (1 - dmp); vy = vy * dmp + sy * (1 - dmp); x += vx; y += vy; } else { vx *= .9; vy *= .9; x += sx + vx; y += sy + vy; }
    if (Math.abs(x) > 1) { x = Math.sign(x); vx *= -.3; } if (Math.abs(y) > 1) { y = Math.sign(y); vy *= -.3; }
    P[4 * i] = x; P[4 * i + 1] = y; P[4 * i + 2] = vx; P[4 * i + 3] = vy;
  }
  return Buffer.from(P.buffer);
}
fs.writeFileSync('/tmp/state_tight.bin', run(0, .9, 260)); fs.writeFileSync('/tmp/state_loose.bin', run(.8, .7, 260)); fs.writeFileSync('/tmp/state_cells.bin', run(.5, .7, 300, -0.8)); console.log('states written', n);
