// JS mirror of the plate-field families (prototype for the GLSL port). Renders contact sheets as PNG.
const zlib = require('zlib'), fs = require('fs');
const PI = Math.PI, cos = Math.cos, sin = Math.sin;
let seed = 1; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const rr = (a, b) => a + R() * (b - a), pick = (a) => a[Math.floor(R() * a.length)];

function sqm(n, m, qx, qy, e) { return cos(n * PI * qx - e) * cos(m * PI * qy - e); }
function circm(nn, kr, r, th, e) { const x = Math.max(kr * r, 0.9); const env = Math.min(1, Math.max(0, (x / (0.55 * nn + 1.1)))); const sm = env * env * (3 - 2 * env); return Math.cos(x - nn * PI * 0.5 - PI * 0.25 + e) * Math.cos(nn * th) * 1.5 / Math.sqrt(x) * sm; }
function krOf(nn, m) { return (m * 0.3 + nn * 0.5 + 0.25) * PI; }
function circmix(x, kr, r, th, e) { const f0 = Math.floor(x), t = x - f0; return (1 - t) * circm(f0, kr, r, th, e) + t * circm(f0 + 1, kr, r, th, e); }
function ring(k, S, px, py, ph) { let s = 0; for (let i = 0; i < S; i++) { const a = i * PI / S; s += cos(k * (cos(a) * px + sin(a) * py) + ph); } return s * 1.6 / S; }

// pattern params: {shape, fam, n, m, sgn, wa, wb, ph1, ph2, mix:[{dn,dm,amp,ph}], nmix, S, edge, asp}
function field(p, x, y) {
  const e = p.edge * 1.5708;
  if (p.shape === 0) {
    const qx = (x + 1) * .5, qy = (y / p.asp + 1) * .5, n = p.n, m = p.m;
    if (p.fam === 0) return .5 * (sqm(n, m, qx, qy, e) + p.sgn * sqm(m, n, qx, qy, e));
    if (p.fam === 1) return cos(m * PI * qy - e + p.wa * sin(n * PI * qx + p.ph1));
    if (p.fam === 2) { const A = cos(m * PI * qy + p.wa * sin(n * .5 * PI * qx + p.ph1)), B = cos(n * PI * qx + p.wb * sin(m * .5 * PI * qy + p.ph2)); return A * B; }
    let s = 0, w = 0; for (let i = 0; i < p.nmix; i++) { const t = p.mix[i], a = t.amp, ni = Math.max(.5, n + t.dn), mi = Math.max(.5, m + t.dm); s += a * .5 * (sqm(ni, mi, qx, qy, e) + (t.ph > 0 ? 1 : -1) * sqm(mi, ni, qx, qy, e)); w += a * a; }
    return s / Math.sqrt(w);
  }
  if (p.shape === 1) {
    const r = Math.hypot(x, y), th = Math.atan2(y, x), nf = p.n;
    if (p.fam === 0) { const a = Math.floor(nf), t = nf - a; return (1 - t) * circm(a, krOf(a, p.m), r, th, e) + t * circm(a + 1, krOf(a + 1, p.m), r, th, e); }
    if (p.fam === 1) { const nn = Math.max(2, Math.round(nf)); return circm(0, krOf(0, p.m), r, th, e) + .35 * p.wa * circm(nn, krOf(nn, p.m * .5), r, th, e); }
    let s = 0, w = 0; for (let i = 0; i < p.nmix; i++) { const t = p.mix[i], q = Math.max(0, Math.round(nf + t.dn)); s += t.amp * circm(q, krOf(q, p.m + t.dm), r, th + t.ph, e); w += t.amp * t.amp; } return s / Math.sqrt(w);
  }
  const k1 = p.m * 1.7, k2 = p.n * 1.7;
  if (p.fam === 0) return .5 * (ring(k1, p.S, x, y, e * 2) + ring(k2, p.S, x, y, 0));
  const c = cos(p.ph1), s_ = sin(p.ph1); return .5 * (ring(k1, p.S, x, y, e * 2) + ring(k2, p.S, c * x - s_ * y, s_ * x + c * y, 0));
}
function inside(p, x, y) { return p.shape === 0 ? Math.max(Math.abs(x) - 1, Math.abs(y) - p.asp) < 0 : Math.hypot(x, y) < 1; }

function randomPattern(shape, fam, intn) {
  const sym = R() < .5;
  const n = intn ? Math.round(rr(2, 10)) : Math.round(rr(2, 11) * 2) / 2;
  let m = intn ? Math.round(rr(3, 12)) : Math.round(rr(3, 13) * 2) / 2; if (Math.abs(n - m) < 1) m += 2;
  const mix = []; for (let i = 0; i < 6; i++) mix.push({ dn: sym ? pick([-2, 0, 0, 2]) : pick([-2, -1, -1, 0, 1, 1, 2]), dm: sym ? pick([-2, 0, 0, 2]) : pick([-2, -1, 0, 0, 1, 2]), amp: rr(.35, 1), ph: rr(-1, 1) * (shape === 1 ? 0.5 : 1) });
  return { shape, fam, n, m, sgn: pick([-1, 1]), wa: rr(.8, 3.2), wb: rr(.8, 3), ph1: rr(0, 6.28), ph2: rr(0, 6.28), mix, nmix: pick([3, 4, 5, 6]), S: pick([3, 5, 5, 7, 8, 9]), edge: R() < .75 ? 0 : rr(0, 1), asp: 1 };
}

module.exports = { field, randomPattern, inside, setSeed: (v) => { seed = v; } };
if (require.main === module) {
// ---- contact sheet
const T = 150, G = 6, ROWS = +process.argv[3] || 4, shape = +process.argv[2] || 0, fam = process.argv[4] === undefined ? -1 : +process.argv[4];
const W = T * G + (G + 1) * 6, H = T * ROWS + (ROWS + 1) * 6; const img = Buffer.alloc(W * H * 3, 22);
seed = +process.argv[5] || 7;
for (let c = 0; c < G * ROWS; c++) {
  const f = fam >= 0 ? fam : Math.floor(c / G); const p = randomPattern(shape, f, false);
  const ox = 6 + (c % G) * (T + 6), oy = 6 + Math.floor(c / G) * (T + 6);
  for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
    const x = (i + .5) / T * 2 - 1, y = -((j + .5) / T * 2 - 1);
    let v = 238;
    if (!inside(p, x, y)) v = 30; else {
      const e = .004, f0 = field(p, x, y), gx = (field(p, x + e, y) - field(p, x - e, y)) / (2 * e), gy = (field(p, x, y + e) - field(p, x, y - e)) / (2 * e);
      const d = Math.abs(f0) / (Math.hypot(gx, gy) + 1e-3); const px = 2 / T; // distance in px
      const t = Math.min(1, Math.max(0, 1 - (d / px - 0.6) / 1.2)); v = 238 - t * 215;
    }
    const o = ((oy + j) * W + ox + i) * 3; img[o] = img[o + 1] = img[o + 2] = v;
  }
}
// minimal PNG
const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const raw = Buffer.alloc((W * 3 + 1) * H); for (let y = 0; y < H; y++) { raw[y * (W * 3 + 1)] = 0; img.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3); }
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
fs.writeFileSync(process.argv[6] || 'sheet.png', Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log('wrote', W, H);

}
