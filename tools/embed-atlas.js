// Writes src/03m-matcap.js from blender/atlas.png (the baked material atlas) as a base64 data URL, then rebuild with ./build.sh.
const fs = require('fs'), path = require('path');
const png = fs.readFileSync(path.join(__dirname, '..', 'blender', 'atlas.png'));
if (png.toString('latin1', 1, 4) !== 'PNG') throw new Error('blender/atlas.png is not a PNG');
const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
if (w !== 2 * h || (w / 4) & (w / 4 - 1)) throw new Error('atlas must be 4x2 power-of-two tiles, got ' + w + 'x' + h);
const out = `/* Material atlas, baked in Blender 4.5 (Cycles) by blender/bake_matcaps.py: ${w}x${h} PNG (lossless), embedded by tools/embed-atlas.js.
   Tiles (4x2): chrome-dark, slime, water, sand / glitter flake, satin plate, chrome-light, satin silver. The app mipmaps it. */
const MATCAP_URL = 'data:image/png;base64,${png.toString('base64')}';
`;
fs.writeFileSync(path.join(__dirname, '..', 'src', '03m-matcap.js'), out);
console.log('embedded atlas', w + 'x' + h, (png.length / 1e6).toFixed(2) + ' MB png ->', (out.length / 1e6).toFixed(2) + ' MB in src/03m-matcap.js');
