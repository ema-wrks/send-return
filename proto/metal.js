// JS mirror of the liquid-metal branch of FS_MATERIAL, sampling the real baked atlas. Writes a PNG preview.
const fs = require('fs'), zlib = require('zlib');
const { field, randomPattern, setSeed } = require('./field.js');
const AW = 1024, AH = 512, atlas = fs.readFileSync('atlas.rgb');
function mcap(t, nx, ny) {                       // bilinear, like textureLod on the 4x2 atlas
  let l = Math.hypot(nx, ny); if (l > .97) { nx *= .97 / l; ny *= .97 / l; }
  const u = (nx * .5 + .5), v = (ny * .5 + .5), ox = t % 4, oy = 1 - Math.floor(t / 4);
  const x = (ox + u) / 4 * AW - .5, y = (1 - (oy + v) / 2) * AH - .5;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, out = [0, 0, 0];
  for (let c = 0; c < 3; c++) { const g = (X, Y) => atlas[(Math.min(AH - 1, Math.max(0, Y)) * AW + Math.min(AW - 1, Math.max(0, X))) * 3 + c] / 255;
    out[c] = (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y1(y0)) * (1 - fx) + g(x0 + 1, y1(y0)) * fx) * fy; }
  return out;
}
const y1 = (y) => y + 1;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
function chromeEnv(nx, ny, gloss, envmix) { const a = mcap(0, nx, ny), b = mcap(6, nx, ny), s = mcap(7, nx, ny), k = sm(0, .55, gloss);
  return [0, 1, 2].map(i => mix(s[i], mix(a[i], b[i], envmix), k)); }

function render(p, opt, N) {
  const img = Buffer.alloc(N * N * 3); const pw = 2 / N * (opt.pxs || 1);
  const grad = (pp, x, y) => { const e = .003, f0 = field(pp, x, y); return [f0, (field(pp, x + e, y) - field(pp, x - e, y)) / (2 * e), (field(pp, x, y + e) - field(pp, x, y - e)) / (2 * e)]; };
  const cph = Math.cos(opt.phase);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + .5) / N * 2 - 1, y = -((j + .5) / N * 2 - 1);
    const [f, gx, gy] = grad(p, x, y), gm = Math.hypot(gx, gy) + 1e-3, d = Math.abs(f) / gm, sg = f >= 0 ? 1 : -1;
    const [f3, g3x, g3y] = grad(p, x * .75 + .37, y * .75 + .61);
    const wmod = .3 + 1.7 * sm(-.9, .9, f3), sheet = sm(.9, 1, opt.pool);
    const wpx = opt.thick * 20 * mix(.5, 5, opt.pool * opt.pool) * wmod, X = d / (wpx * pw) * (1 - sheet);
    const aa = 0.02, cover = 1 - sm(1 - aa, 1 + aa, X);
    const xc = Math.min(X, .995), xb = Math.min(X * .5, .995);
    const s1 = -xc / Math.sqrt(1 - xc * xc) * .85 - xb / Math.sqrt(1 - xb * xb) * .25;
    const ux = -(gx * cph + 1.7 * g3x * .75 * Math.cos(opt.t * .9)) * opt.ripple * .0042, uy = -(gy * cph + 1.7 * g3y * .75 * Math.cos(opt.t * .9)) * opt.ripple * .0042;
    let nx = s1 * sg * gx / gm + ux, ny = s1 * sg * gy / gm + uy; const nz = 1, nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl;
    const m = chromeEnv(nx, ny, opt.gloss, opt.envmix), lum = (m[0] + m[1] + m[2]) / 3;
    const hi = Math.pow(Math.max(lum - .75, 0), 2) * 1.5 * opt.gloss;
    const chrome = m.map(v => v * (.9 + .3 * opt.gloss) + hi * .96);
    const shade = 1 - .5 * (1 - sm(1, 1.9, X)) * (1 - sheet), fl = .03 * shade;
    const o = (j * N + i) * 3; for (let c = 0; c < 3; c++) { const v = Math.max(0, mix(fl, chrome[c], cover)); img[o + c] = Math.min(255, Math.round(255 * v / (1 + Math.max(v - .8, 0) * .7))); }
  }
  return img;
}
function png(buf, W, H, file) {
  const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const ch = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const raw = Buffer.alloc((W * 3 + 1) * H); for (let y = 0; y < H; y++) buf.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', ih), ch('IDAT', zlib.deflateSync(raw)), ch('IEND', Buffer.alloc(0))]));
}
// 2x2 contact sheet: different patterns / pool settings / environments
const N = 340, cfgs = [
  { shape: 0, fam: 0, seed: 3, pool: .55, envmix: .1, thick: 1.0 }, { shape: 0, fam: 3, seed: 9, pool: .7, envmix: .6, thick: 1.0 },
  { shape: 0, fam: 1, seed: 5, pool: .6, envmix: .85, thick: 1.0 }, { shape: 1, fam: 0, seed: 12, pool: .75, envmix: .4, thick: 1.0 }];
const W = N * 2 + 6, H = N * 2 + 6, sheet = Buffer.alloc(W * H * 3, 20);
cfgs.forEach((c, k) => {
  setSeed(c.seed); const p = randomPattern(c.shape, c.fam, false); if (c.shape === 1) { p.n = 5; p.m = 3; }
  const img = render(p, { pool: c.pool, envmix: c.envmix, thick: c.thick, gloss: .9, ripple: 1.0, phase: .6, t: 1.1, pxs: 0.5 }, N);
  const ox = 2 + (k % 2) * (N + 2), oy = 2 + Math.floor(k / 2) * (N + 2);
  for (let j = 0; j < N; j++) img.copy(sheet, ((oy + j) * W + ox) * 3, j * N * 3, (j + 1) * N * 3);
});
png(sheet, W, H, process.argv[2] || 'metal.png'); console.log('wrote');
