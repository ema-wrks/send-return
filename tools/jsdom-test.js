const { JSDOM } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync(require('path').join(__dirname, '..', 'send-return.html'), 'utf8');
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/',
  beforeParse(w) {
    w.HTMLCanvasElement.prototype.getContext = function (t) { return t === '2d' ? new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) : null; };
    w.matchMedia = w.matchMedia || (() => ({ matches: false, addListener() {}, addEventListener() {} }));
  } });
const w = dom.window, d = w.document;
setTimeout(() => {
  const SR = w.SR; const out = [];
  const ok = (c, m) => out.push((c ? 'PASS ' : 'FAIL ') + m);
  ok(!!SR, 'SR hook exposed (script ran to the end)');
  ok(d.querySelectorAll('#plate-ctls input[type=range]').length >= 22, 'plate sliders: ' + d.querySelectorAll('#plate-ctls input[type=range]').length);
  ok(d.querySelectorAll('#mat-chips .chip').length === 8, '8 material chips');
  ok(d.querySelectorAll('#mod-rows .mod-row').length === 6, '6 default routes');
  ok(d.querySelectorAll('#color-line .color-swatch').length === 5, '5 swatches');
  // each material builds its slider set
  for (let i = 0; i < 8; i++) { d.querySelectorAll('#mat-chips .chip')[i].click(); ok(d.querySelectorAll('#mat-ctls input[type=range]').length === SR.S && 0 || d.querySelectorAll('#mat-ctls input[type=range]').length >= 3, 'material ' + i + ' sliders ' + d.querySelectorAll('#mat-ctls input[type=range]').length); }
  // shape visibility
  const byLabel = (t) => [...d.querySelectorAll('#plate-ctls .ctl')].find(c => c.querySelector('.ctl-label').textContent === t);
  d.querySelectorAll('#plate-ctls .chips')[0].children[2].click();             // n-fold
  ok(byLabel('n-fold symmetry').style.display === '' , 'n-fold shows symmetry slider');
  d.querySelectorAll('#plate-ctls .chips')[1].children[0].click();             // fit
  d.querySelectorAll('#plate-ctls .chips')[0].children[0].click();             // square
  ok(byLabel('n-fold symmetry').style.display === 'none' && byLabel('aspect').style.display === '', 'square + fit: symmetry hidden, aspect shown');
  d.querySelectorAll('#plate-ctls .chips')[1].children[1].click();             // fill
  ok(byLabel('aspect').style.display === 'none', 'fill hides the aspect slider');
  ok(['tilt', 'zoom', 'spin', 'rotation'].every(l => byLabel(l).style.display === 'none'), 'fill hides tilt / zoom / spin / rotation (the plate is fixed; materials move)');
  d.querySelectorAll('#plate-ctls .chips')[1].children[0].click();
  ok(['tilt', 'zoom', 'spin', 'rotation'].every(l => byLabel(l).style.display === ''), 'fit brings them back');
  d.querySelectorAll('#plate-ctls .chips')[1].children[1].click();
  // mod matrix math: pitch route pushes modeN up
  SR.F.pitch = 1; SR.F.bass = 1; SR.P.modeN = 4;
  w.dispatchEvent(new w.Event('x'));
  // run a frame of step via rAF
  setTimeout(() => {
    ok(SR.plate.n > 3.5, 'plate.n springs toward modulated target: ' + SR.plate.n.toFixed(2));
    ok(SR.V.amp >= SR.P.amp, 'bass route raises vibration: V.amp ' + SR.V.amp.toFixed(2) + ' vs P ' + SR.P.amp);
    ok(isFinite(SR.plate.n) && isFinite(SR.plate.m), 'no NaN in plate');
    // persistence round trip
    SR.P.warp = 0.5; d.querySelector('#btn-mod-add').click();
    setTimeout(() => {
      const saved = JSON.parse(w.localStorage.getItem('sendreturn.v2'));
      ok(saved && saved.P.warp === 0.5 && saved.MODS.length === 7, 'autosave holds warp + 7 routes');
      d.querySelector('#btn-rand-colour').click(); ok(/^#[0-9a-f]{6}$/.test(SR.S.palette[1]) && SR.S.palette.length === 5, 'random palette valid: ' + SR.S.palette.join(' '));
      d.querySelector('#btn-shuffle').click(); ok(SR.P.modeN >= 2 && SR.P.modeM >= 3, 'shuffle sets modes ' + SR.P.modeN + '/' + SR.P.modeM);
      console.log(out.join('\n')); process.exit(0);
    }, 600);
  }, 800);
}, 300);
