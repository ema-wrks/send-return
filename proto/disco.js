// JS mirror of the disco-ball material, sampling the real baked atlas for the mirror environment. Writes a PNG preview.
const fs = require('fs'), zlib = require('zlib');
const { field, randomPattern, setSeed } = require('./field.js');
const AW = 1024, AH = 512, atlas = fs.readFileSync('atlas.rgb');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function mcap(t, nx, ny) {
  const l = Math.hypot(nx, ny); if (l > .97) { nx *= .97 / l; ny *= .97 / l; }
  const u = nx * .5 + .5, v = ny * .5 + .5, ox = t % 4, oy = 1 - Math.floor(t / 4);
  const x = (ox + u) / 4 * AW - .5, y = (1 - (oy + v) / 2) * AH - .5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, out = [0, 0, 0];
  const g = (X, Y, c) => atlas[(clamp(Y, 0, AH - 1) * AW + clamp(X, 0, AW - 1)) * 3 + c] / 255;
  for (let c = 0; c < 3; c++) out[c] = (g(x0, y0, c) * (1 - fx) + g(x0 + 1, y0, c) * fx) * (1 - fy) + (g(x0, y0 + 1, c) * (1 - fx) + g(x0 + 1, y0 + 1, c) * fx) * fy;
  return out;
}
const hash = (x, y) => { let px = (x * 123.34) % 1, py = (y * 456.21) % 1; if (px < 0) px += 1; if (py < 0) py += 1; const d = px * (px + 45.32) + py * (py + 45.32); px += d; py += d; return ((px * py) % 1 + 1) % 1; };
// a palette: natural default
const PAL = [[.03, .03, .035], [.79, .72, .61], [.56, .61, .65], [.71, .46, .30], [1, .945, .87]];
function ramp(t) { t = ((t % 1) + 1) % 1 * 3; const a = t < 1 ? [PAL[1], PAL[2], t] : t < 2 ? [PAL[2], PAL[3], t - 1] : [PAL[3], PAL[1], t - 2]; const k = sm(0, 1, a[2]); return a[0].map((v, i) => mix(v, a[1][i], k)); }
function render(p, o, N) {
  const img = Buffer.alloc(N * N * 3), pu = 2 / N, rb = o.bsize;
  const grad = (x, y) => { const e = .003, f0 = field(p, x, y); return [f0, (field(p, x + e, y) - field(p, x - e, y)) / (2 * e), (field(p, x, y + e) - field(p, x, y - e)) / (2 * e)]; };
  const cph = Math.cos(o.phase), psi = o.t * o.spin, cp = Math.cos(psi), sp = Math.sin(psi);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + .5) / N * 2 - 1, y = -((j + .5) / N * 2 - 1), sx = x / rb, sy = y / rb, rr = sx * sx + sy * sy;
    // room: spots sweeping across the walls
    const cs = mix(.5, .26, clamp((o.tiles - 10) / 40, 0, 1)), ang = o.t * o.spin * .7, ca = Math.cos(ang), sa = Math.sin(ang);
    const qx = (ca * x - sa * y) / cs, qy = (sa * x + ca * y) / cs, idx = Math.floor(qx), idy = Math.floor(qy), fx = qx - idx - .5, fy = qy - idy - .5;
    const h1 = hash(idx, idy), h2 = hash(idx + 7.7, idy + 7.7), h3 = hash(idx + 19.1, idy + 19.1);
    const ox = (h2 - .5) * .5, oy = (h3 - .5) * .5, dist = Math.hypot(fx - ox, fy - oy), rad = .16 + .2 * h2;
    const spot = h1 > .5 ? Math.exp(-Math.pow(dist / rad, 2) * 2) : 0, flick = .6 + .4 * Math.sin(o.t * (1.5 + 3 * h3) + h1 * 40);
    const pcx = ca * ((idx + .5 + ox) * cs) + sa * ((idy + .5 + oy) * cs), pcy = -sa * ((idx + .5 + ox) * cs) + ca * ((idy + .5 + oy) * cs);
    const fv = Math.abs(field(p, pcx, pcy)), sc = ramp(h1 * 3 + .1).map((v, k) => mix(v, PAL[4][k], .4));
    const out = sm(.98, 1.12, Math.sqrt(rr));
    let col = PAL[0].map((v, k) => v * 1.4 + sc[k] * spot * flick * (.3 + .9 * fv) * o.glow * 2.4 * out);
    if (rr < 1.05) {
      const z = Math.sqrt(Math.max(1 - rr, 0)), Px = sx, Py = sy, Pz = z;
      const Prx = cp * Px + sp * Pz, Prz = -sp * Px + cp * Pz, lon = Math.atan2(Prx, Prz), lat = Math.asin(clamp(Py, -1, 1));
      const dl = Math.PI / o.tiles, rowf = (lat + Math.PI / 2) / dl, row = Math.floor(rowf), latc = (row + .5) * dl - Math.PI / 2;
      const ncol = Math.max(3, Math.floor(2 * Math.PI * Math.cos(latc) / dl + .5)), dlon = 2 * Math.PI / ncol, colf = (lon + Math.PI) / dlon, ci = Math.floor(colf), lonc = (ci + .5) * dlon - Math.PI;
      const Ncx = Math.cos(latc) * Math.sin(lonc), Ncy = Math.sin(latc), Ncz = Math.cos(latc) * Math.cos(lonc);
      const Nvx = cp * Ncx - sp * Ncz, Nvy = Ncy, Nvz = sp * Ncx + cp * Ncz;
      const th = hash(ci + 3.7, row + 3.7), gt = grad(Nvx * rb, Nvy * rb);
      let nx = Nvx - gt[1] * cph * o.ripple * .006 + (th - .5) * .04, ny = Nvy - gt[2] * cph * o.ripple * .006 + (hash(ci + 9.1, row + 1.3) - .5) * .04, nz = Nvz;
      const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = -1 + 2 * nz * nz;
      const env = mcap(0, nx, ny), env2 = mcap(6, nx, ny), amb = env.map((v, k) => mix(v, env2[k], .25));
      let lc = [0, 0, 0];
      const thr = mix(.99, .962, o.sparkle);
      for (let k = 0; k < 14; k++) {
        const Lz = 1 - 2 * (k + .5) / 14, a = k * 2.399, rr_ = Math.sqrt(1 - Lz * Lz), Lx = rr_ * Math.cos(a), Ly = rr_ * Math.sin(a);   // evenly spread over the sphere
        const c = sm(thr, thr + .012, rx * Lx + ry * Ly + rz * Lz), colk = k % 4 === 0 ? PAL[4] : ramp(k * .17).map((v, q) => mix(v, PAL[4][q], .22));
        for (let q = 0; q < 3; q++) lc[q] += colk[q] * c;
      }
      const shade = .9 + .2 * th, rim = mix(.45, 1, sm(0, .5, z));
      // the room's coloured walls wash the mirrors, so neighbouring tiles differ in hue
      const wa = Math.atan2(ry, rx) / (2 * Math.PI) + rz * .3, wash = ramp(wa).map(v => v * (.16 + .42 * sm(-.3, .8, rz)));
      const lsum = (lc[0] + lc[1] + lc[2]) / 3, tx = colf - ci - .5, ty = rowf - row - .5;
      const star = Math.pow(Math.max(0, 1 - Math.abs(tx) * 3.2), 2) * Math.max(0, 1 - Math.abs(ty) * 1.2) + Math.pow(Math.max(0, 1 - Math.abs(ty) * 3.2), 2) * Math.max(0, 1 - Math.abs(tx) * 1.2);
      const bev = mix(.8, 1.05, sm(0, .3, Math.min(Math.min(colf - ci, 1 - (colf - ci)), Math.min(rowf - row, 1 - (rowf - row)))));
      let tile = amb.map((v, k) => ((v * .55 + wash[k]) * shade * bev + lc[k] * 1.8 * o.glow + PAL[4][k] * Math.min(lsum, 1.5) * star * .9 * o.sparkle) * rim);
      const edge = Math.min(Math.min(colf - ci, 1 - (colf - ci)), Math.min(rowf - row, 1 - (rowf - row))), fw = Math.min(.5, (pu / rb) / dl * 1.5);
      const grout = 1 - sm(o.grout * .5, o.grout * .5 + fw, edge);
      tile = tile.map(v => mix(v, .02, grout));
      const m = 1 - sm(-pu, pu, (Math.sqrt(rr) - 1) * rb);
      col = col.map((v, k) => mix(v, tile[k], m));
    }
    const off = (j * N + i) * 3; for (let c = 0; c < 3; c++) { const v = Math.max(0, col[c]); img[off + c] = Math.min(255, Math.round(255 * v / (1 + Math.max(v - .8, 0) * .7))); }
  }
  return img;
}
const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
const ch = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function png(buf, W, H, file) { const raw = Buffer.alloc((W * 3 + 1) * H); for (let y = 0; y < H; y++) buf.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', ih), ch('IDAT', zlib.deflateSync(raw)), ch('IEND', Buffer.alloc(0))])); }
const N = 400; setSeed(4); const p = randomPattern(0, 0, false);
const sheet = Buffer.alloc((N * 2 + 6) * N * 3, 20), W = N * 2 + 6;
[{ t: 1.0, tiles: 22 }, { t: 4.3, tiles: 34 }].forEach((c, k) => {
  const img = render(p, { t: c.t, tiles: c.tiles, bsize: .9, spin: .35, glow: 1, ripple: 1, sparkle: .6, grout: .14, phase: .6 }, N);
  for (let j = 0; j < N; j++) img.copy(sheet, (j * W + 2 + k * (N + 2)) * 3, j * N * 3, (j + 1) * N * 3);
});
png(sheet, W, N, process.argv[2] || 'disco.png'); console.log('wrote');
