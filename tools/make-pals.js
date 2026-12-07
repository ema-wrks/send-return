const { JSDOM } = require('jsdom');
const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'send-return.html'), 'utf8');
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/', beforeParse(w) { w.matchMedia = () => ({ matches: false }); w.HTMLCanvasElement.prototype.getContext = (t) => t === '2d' ? new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) : null; } });
const SR = dom.window.SR; SR.S.bgMode = 2; const out = [];
// vivid palettes for 6 looks (the last two are for additive materials: deeper grounds)
for (const [kind, add] of [[0, false], [0, false], [0, false], [0, false], [0, true], [0, false]]) { const g = SR.genPalette(kind, add); out.push({ name: g.name, cols: g.cols }); }
require('fs').writeFileSync('/tmp/pals.json', JSON.stringify(out)); console.log(out.map(o => o.name + ' ' + o.cols.join(' ')).join('\n')); process.exit(0);
