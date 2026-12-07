const { JSDOM } = require('jsdom');
const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'send-return.html'), 'utf8');
const log = []; const ok = (c, m) => log.push((c ? 'PASS ' : 'FAIL ') + m);
let ctxAllowsResume = true, decodeFails = false, spyFreq = 0;
class FakeNode { connect() {} disconnect() {} }
class FakeAC {
  constructor() { this.state = ctxAllowsResume ? 'running' : 'suspended'; this.currentTime = 0; this.sampleRate = 48000; this.destination = new FakeNode(); FakeAC.last = this; }
  createAnalyser() { const n = new FakeNode(); n.fftSize = 2048; n.frequencyBinCount = 1024; n.getByteFrequencyData = (a) => { spyFreq++; a.fill(40); }; n.getByteTimeDomainData = (a) => a.fill(128); return n; }
  createGain() { const n = new FakeNode(); n.gain = { value: 1 }; return n; }
  createMediaStreamDestination() { const n = new FakeNode(); n.stream = { getAudioTracks: () => [] }; return n; }
  createBufferSource() { const n = new FakeNode(); n.started = null; n.stopped = false; n.loop = false; n.start = (when, off) => { n.started = off; }; n.stop = () => { n.stopped = true; }; (FakeAC.nodes = FakeAC.nodes || []).push(n); return n; }
  decodeAudioData(ab, res, rej) { if (decodeFails) { const e = new Error('EncodingError: unable to decode'); rej && rej(e); return Promise.reject(e); } const b = { duration: 294.552, sampleRate: 48000, numberOfChannels: 2 }; res && res(b); return Promise.resolve(b); }
  resume() { if (ctxAllowsResume) this.state = 'running'; return Promise.resolve(); }
}
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/',
  beforeParse(w) { w.matchMedia = () => ({ matches: false }); w.AudioContext = FakeAC; w.HTMLCanvasElement.prototype.getContext = (t) => t === '2d' ? new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) : null; } });
const w = dom.window, SR = w.SR, d = w.document, AU = SR.AU;
const file = (name) => ({ name, arrayBuffer: async () => new ArrayBuffer(16) });
const tick = () => new Promise(r => setTimeout(r, 20));
const last = () => FakeAC.nodes[FakeAC.nodes.length - 1];
(async () => {
  // 1. normal load: decodes, starts playing from 0, UI enabled
  await w.loadAudioFile(file('Fancy Duck v4.mp3')); await tick();
  ok(AU.mode === 'file' && AU.playing && last().started === 0, 'load → decoded, playing from 0');
  ok(d.getElementById('audio-name').textContent === 'Fancy Duck v4' && d.getElementById('btn-play').textContent === 'pause' && !d.getElementById('scrub').disabled, 'UI shows name, pause button, scrub enabled');
  // 2. pause / resume keeps position
  AU.ctx.currentTime = 30; await w.togglePlay();
  ok(!AU.playing && Math.abs(AU.pos - 30) < 0.01 && FakeAC.nodes[0].stopped && d.getElementById('btn-play').textContent === 'play', 'pause at 30 s keeps position, stops the node');
  AU.ctx.currentTime = 100; await w.togglePlay();
  ok(AU.playing && last().started === AU.pos && Math.abs(last().started - 30) < 0.01, 'resume restarts at 30 s');
  // 3. seek while playing + while paused
  const sc = d.getElementById('scrub'); sc.value = 500; sc.dispatchEvent(new w.Event('input'));
  ok(AU.playing && Math.abs(last().started - 147.276) < 0.05, 'scrub to 50% while playing → restarts at ' + last().started.toFixed(1) + ' s');
  AU.ctx.currentTime += 5; ok(Math.abs(w.curTime() - 152.276) < 0.05, 'clock advances: ' + w.curTime().toFixed(1) + ' s');
  await w.togglePlay(); sc.value = 250; sc.dispatchEvent(new w.Event('input'));
  ok(!AU.playing && Math.abs(AU.pos - 73.638) < 0.05, 'scrub while paused sets position ' + AU.pos.toFixed(1) + ' s');
  // 4. loop wraps, toggling loop reaches the live node
  await w.togglePlay(); d.getElementById('btn-loop').click(); ok(last().loop === true, 'loop button reaches the playing node');
  AU.ctx.currentTime += 400; ok(w.curTime() < 294.6 && w.curTime() >= 0, 'looped clock wraps: ' + w.curTime().toFixed(1) + ' s');
  d.getElementById('btn-loop').click();
  // 5. natural end resets
  last().onended && last().onended(); ok(!AU.playing && AU.pos === 0 && d.getElementById('btn-play').textContent === 'play', 'track end → stopped, rewound, button back to play');
  // 6. analysis only runs while playing
  spyFreq = 0; w.analyse(0.016); ok(spyFreq === 0, 'no analysis while stopped'); await w.togglePlay(); w.analyse(0.016); ok(spyFreq === 1, 'analysis reads the analyser while playing');
  // 7. autoplay-blocked browser: loads, does NOT pretend to play, then the play click works
  ctxAllowsResume = false; AU.ctx.state = 'suspended';
  await w.loadAudioFile(file('blocked.mp3')); await tick();
  ok(AU.mode === 'file' && !AU.playing && d.getElementById('toast').textContent.includes('press play'), 'blocked context: loaded but paused, user told to press play');
  await w.togglePlay(); ok(!AU.playing && d.getElementById('toast').textContent.includes('blocked'), 'still blocked → explains instead of failing silently');
  ctxAllowsResume = true; await w.togglePlay(); ok(AU.playing, 'once the browser allows it, play works');
  // 8. decode failure is reported
  decodeFails = true; await w.loadAudioFile(file('broken.mp3')); await tick();
  ok(AU.mode === 'none' && d.getElementById('audio-name').textContent.includes('could not decode') && d.getElementById('toast').textContent.includes('decode'), 'decode failure → visible message, no dead state');
  console.log(log.join('\n')); process.exit(0);
})();
