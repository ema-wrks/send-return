// shared preview helpers: the real baked atlas as a matcap lookup, palette ramp, PNG writer
const fs = require('fs'), zlib = require('zlib');
const AW = 1024, AH = 512, atlas = fs.readFileSync(__dirname + '/atlas.rgb');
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
const chromeEnv = (nx, ny, gloss, envmix) => { const a = mcap(0, nx, ny), b = mcap(6, nx, ny), s = mcap(7, nx, ny), k = sm(0, .55, gloss); return [0, 1, 2].map(i => mix(s[i], mix(a[i], b[i], envmix), k)); };
const PAL = [[.03, .03, .035], [.79, .72, .61], [.56, .61, .65], [.71, .46, .30], [1, .945, .87]];
function ramp(t, pal = PAL) { t = ((t % 1) + 1) % 1 * 3; const a = t < 1 ? [pal[1], pal[2], t] : t < 2 ? [pal[2], pal[3], t - 1] : [pal[3], pal[1], t - 2]; const k = sm(0, 1, a[2]); return a[0].map((v, i) => mix(v, a[1][i], k)); }
const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
const ch = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function png(buf, W, H, file) { const raw = Buffer.alloc((W * 3 + 1) * H); for (let y = 0; y < H; y++) buf.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', ih), ch('IDAT', zlib.deflateSync(raw)), ch('IEND', Buffer.alloc(0))])); }
const hash = (x, y) => { let px = (x * 123.34) % 1, py = (y * 456.21) % 1; if (px < 0) px += 1; if (py < 0) py += 1; const d = px * (px + 45.32) + py * (py + 45.32); px += d; py += d; return ((px * py) % 1 + 1) % 1; };
const grad = (field, p) => (x, y) => { const e = .003, f0 = field(p, x, y); return [f0, (field(p, x + e, y) - field(p, x - e, y)) / (2 * e), (field(p, x, y + e) - field(p, x, y - e)) / (2 * e)]; };
const tone = (v) => Math.min(255, Math.round(255 * Math.max(0, v) / (1 + Math.max(v - .8, 0) * .7)));
module.exports = { clamp, mix, sm, mcap, chromeEnv, PAL, ramp, png, hash, grad, tone };
