const { JSDOM } = require('jsdom');
const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'send-return.html'), 'utf8');
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/',
  beforeParse(w) { w.matchMedia = () => ({ matches: false }); w.HTMLCanvasElement.prototype.getContext = (t) => t === '2d' ? new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) : null; } });
const w = dom.window; const SR = w.SR;
const run = (n) => { for (let i = 0; i < n; i++) w.step(1 / 60); };
SR.P.sweepRate = 0; SR.P.bounce = 0.25;
SR.MODS.length = 0; SR.MODS.push({ src: 'pitch', dst: 'modeN', amt: 1 }, { src: 'bass', dst: 'amp', amt: 1 });
SR.F.pitch = 0; SR.F.bass = 0; run(180);
const n0 = SR.plate.n, a0 = SR.V.amp;
SR.F.pitch = 1; SR.F.bass = 1; run(180);
const n1 = SR.plate.n, a1 = SR.V.amp;
console.log('pitch 0 -> n', n0.toFixed(3), '| pitch 1 -> n', n1.toFixed(3), '(expected', (SR.P.modeN + 0.5 * 17).toFixed(2) + ')');
console.log('bass 0 -> amp', a0.toFixed(3), '| bass 1 -> amp', a1.toFixed(3), '(clamped to max 2)');
// overshoot check: step response with high bounce should exceed target, critical damping should not
function peak(b) { SR.P.bounce = b; SR.F.pitch = 0; run(300); SR.F.pitch = 1; let mx = 0; for (let i = 0; i < 300; i++) { w.step(1 / 60); mx = Math.max(mx, SR.plate.n); } return mx; }
const tgt = SR.P.modeN + 8.5;
console.log('overshoot bounce .9:', (peak(0.9) - tgt).toFixed(3), '| bounce 0:', (peak(0) - tgt).toFixed(3));
// spin + stability at extreme response
SR.P.response = 12; SR.P.bounce = 0.95; SR.F.pitch = 0; run(60); SR.F.pitch = 1; run(600);
console.log('extreme spring finite:', isFinite(SR.plate.n), SR.plate.n.toFixed(2));
// matrix sanity: identity-ish at tilt 0 maps plate (1,0) to the right and inverts cleanly
const M = w.plateMatrix(0, 0, 1, 16 / 9), Hm = w.mat3Inv(M);
const mul = (m, v) => [m[0]*v[0]+m[3]*v[1]+m[6]*v[2], m[1]*v[0]+m[4]*v[1]+m[7]*v[2], m[2]*v[0]+m[5]*v[1]+m[8]*v[2]];
const s = mul(M, [1, 0, 1]), back = mul(Hm, s);
console.log('plate(1,0)->clip', (s[0]/s[2]).toFixed(3), (s[1]/s[2]).toFixed(3), '| round trip', (back[0]/back[2]).toFixed(4), (back[1]/back[2]).toFixed(4));
const Mt = w.plateMatrix(0.4, 60 * Math.PI/180, 1, 16/9), sb = mul(Mt, [0, 1, 1]), st = mul(Mt, [0, -1, 1]);
console.log('tilt 60: far edge y', (sb[1]/sb[2]).toFixed(3), 'near edge y', (st[1]/st[2]).toFixed(3), '(far edge should be smaller in magnitude)');
process.exit(0);
