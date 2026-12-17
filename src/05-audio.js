/* ---- Audio: the SEND ---------------------------------------- */
const AU = { ctx:null, el:null, src:null, an:null, out:null, recDest:null, mic:null, micSrc:null, url:null,
             bins:null, prev:null, run:{}, flux:[], lastBeat:0, loop:false, mode:'none', pitchS:0, centS:0, fluxS:0, hits:0 };
/* Beat tracker. Onsets come from the low end (kick) first, the whole spectrum second; thresholds adapt over ~1.5 s
   (in seconds, so it behaves the same at any frame rate). Onsets feed a tempo estimate; once it is confident, a
   flywheel keeps the pulse going through gaps, and real onsets near the expected beat re-lock its phase. */
function beatReset() { AU.bt = { low: { m: 0, v: 0 }, broad: { m: 0, v: 0 }, ons: [], lastKick: -9, lastOther: -9, lastOnBeat: -9, lastFire: -9, period: 0, conf: 0, next: 0, missed: 0 }; }
beatReset();
function fireBeat(now, s) {
  const B = AU.bt; if (now - B.lastFire < 0.16) return false;
  B.lastFire = now; F.beat = Math.max(F.beat, s); AU.hits++; return true;
}
function estimateTempo() {
  const B = AU.bt, o = B.ons; if (o.length < 5) return;
  const iv = []; for (let i = 1; i < o.length; i++) for (let j = 1; j <= 3 && i - j >= 0; j++) iv.push(o[i] - o[i - j]);
  let best = 0, bp = 0;
  for (let p = 0.33; p <= 1.0; p += 0.004) {          // 60–180 bpm
    let s = 0; for (const d of iv) { const k = Math.round(d / p); if (k < 1 || k > 4) continue; const e = Math.abs(d - k * p) / p; if (e < 0.06) s += (1 - e / 0.06) / k; }
    if (p >= 0.4 && p <= 0.75) s *= 1.12;            // lean toward 80–150 bpm when two readings explain the onsets equally
    if (s > best) { best = s; bp = p; }
  }
  B.conf = Math.min(1, best / ((o.length - 1) * 1.6));
  if (!B.period || Math.abs(bp - B.period) / B.period > 0.08) B.period = bp; else B.period += (bp - B.period) * 0.3;
}
function trackBeats(dt, lowF, broadF) {
  const B = AU.bt, now = AU.off ? AU.off.t : performance.now() / 1000, a = 1 - Math.exp(-dt / 1.5);
  const z = (x, st) => { st.m += (x - st.m) * a; st.v += ((x - st.m) * (x - st.m) - st.v) * a; return (x - st.m) / Math.sqrt(st.v + 1e-6); };
  const zl = z(lowF, B.low), zb = z(broadF, B.broad);
  // kicks and other hits are tracked apart, so a hat between two kicks can't block the next kick
  const kickOn = zl > P.beatSens && lowF > 0.03 && now - B.lastKick > 0.2;
  const otherOn = !kickOn && zb > P.beatSens * 1.35 && broadF > 0.015 && now - B.lastOther > 0.2 && now - B.lastKick > 0.1;
  if (kickOn) B.lastKick = now; if (otherOn) B.lastOther = now;
  const kicks = now - B.lastKick < 3;            // music with a kick: only the kick counts as the beat
  const counts = kickOn || (otherOn && !kicks);
  const locked = B.conf > 0.35 && B.period > 0;
  if (counts) { B.ons.push(now); while (B.ons.length > 24 || (B.ons.length && now - B.ons[0] > 10)) B.ons.shift(); estimateTempo(); }
  if (kickOn || otherOn) {
    if (locked) {
      let d = (now - B.next) % B.period; if (d > B.period / 2) d -= B.period; if (d < -B.period / 2) d += B.period;
      if (counts && Math.abs(d) < B.period * 0.25) { B.next = now + B.period; B.missed = 0; B.lastOnBeat = now; fireBeat(now, 1); }   // on the beat: re-lock
      else if (kickOn) fireBeat(now, 0.5);       // a syncopated kick gets a lighter push; off-beat hats/snares don't count
    } else if (counts) { fireBeat(now, 1); B.lastOnBeat = now; B.next = now + (B.period || 0.5); }
  }
  if (locked) {
    if (now >= B.next) {                         // flywheel: keep pulsing through a missed kick, fading over ~4 misses
      if (now - B.lastOnBeat > B.period * 0.3) { B.missed++; fireBeat(now, 0.8 * Math.max(0, 1 - (B.missed - 1) / 4)); }
      B.next += B.period; if (B.next < now) B.next = now + B.period;
      if (B.missed > 4) { B.conf = 0; B.missed = 0; }   // the beat really stopped (a breakdown): let go
    }
    const ph = 1 - (B.next - now) / B.period;
    F.groove += (0.5 + 0.5 * Math.cos(6.2832 * ph) - F.groove) * (1 - Math.pow(0.5, dt * 60));
  } else F.groove *= Math.pow(0.95, dt * 60);
}
function tempoBpm() { return AU.bt.conf > 0.35 && AU.bt.period ? Math.round(60 / AU.bt.period) : 0; }
const BANDS = { sub:[20,80], bass:[80,250], mid:[250,2000], high:[2000,6000], air:[6000,16000] };

function ensureAudio() {
  if (AU.ctx) { if (AU.ctx.state === 'suspended') AU.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  AU.ctx = new AC();
  AU.an = AU.ctx.createAnalyser(); AU.an.fftSize = 2048; AU.an.smoothingTimeConstant = 0.25;
  AU.out = AU.ctx.createGain(); AU.out.connect(AU.ctx.destination);
  AU.recDest = AU.ctx.createMediaStreamDestination();
  AU.bins = new Uint8Array(AU.an.frequencyBinCount); AU.prev = new Float32Array(AU.an.frequencyBinCount);
  AU.td = new Uint8Array(AU.an.fftSize);
}
function fmtTime(t) { if (!isFinite(t)) t = 0; return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'); }

/* The track is decoded to memory and played through the graph directly (no <audio> element in the path),
   so the only thing that can stop it is the browser's autoplay rule — which we detect and report. */
AU.off = null; AU.buf = null; AU.node = null; AU.playing = false; AU.pos = 0; AU.t0 = 0; AU.token = 0;
function setStatus(msg) { $('audio-name').textContent = msg; }
function syncPlayBtn() {
  const b = $('btn-play'); b.textContent = AU.playing ? 'pause' : 'play'; b.classList.toggle('active', AU.playing);
}
function stopNode() {
  if (!AU.node) return;
  AU.token++;
  try { AU.node.onended = null; AU.node.stop(); } catch (_) {}
  try { AU.node.disconnect(); } catch (_) {}
  AU.node = null;
}
function trackLen() { return AU.buf ? AU.buf.duration : 0; }
function curTime() {
  if (AU.mode !== 'file' || !AU.buf) return 0;
  if (!AU.playing) return AU.pos;
  const d = AU.buf.duration, t = AU.ctx.currentTime - AU.t0;
  return clamp(AU.loop ? t % d : t, 0, d);
}
function startAt(off) {
  stopNode();
  const s = AU.ctx.createBufferSource(); s.buffer = AU.buf; s.loop = AU.loop;
  s.connect(AU.an); s.connect(AU.out); s.connect(AU.recDest);
  const tok = ++AU.token;
  s.onended = () => { if (tok !== AU.token) return; AU.playing = false; AU.pos = 0; AU.node = null; syncPlayBtn(); };
  s.start(0, clamp(off, 0, Math.max(0, AU.buf.duration - 0.01)));
  AU.node = s; AU.t0 = AU.ctx.currentTime - off; AU.playing = true;
}
function pausePlayback() { if (!AU.playing) return; AU.pos = curTime(); stopNode(); AU.playing = false; }
function seekTo(t) { t = clamp(t, 0, trackLen()); if (AU.playing) startAt(t); else AU.pos = t; }

function stopSources() {
  stopNode(); AU.playing = false; AU.pos = 0; AU.buf = null;
  if (AU.micSrc) { try { AU.micSrc.disconnect(); } catch (_) {} AU.micSrc = null; }
  if (AU.mic) { AU.mic.getTracks().forEach(t => t.stop()); AU.mic = null; }
  AU.mode = 'none'; $('btn-mic').classList.remove('active'); syncPlayBtn(); beatReset();
}
function decodeBuffer(ab) {
  return new Promise((res, rej) => { const p = AU.ctx.decodeAudioData(ab, res, rej); if (p && p.catch) p.catch(rej); });
}
async function loadAudioFile(file) {
  if (!file) return;
  ensureAudio(); stopSources();
  const nm = file.name.replace(/\.[^.]+$/, '');
  setStatus('decoding ' + nm + '…'); $('btn-play').disabled = true; $('scrub').disabled = true;
  try {
    const buf = await decodeBuffer(await file.arrayBuffer());
    AU.buf = buf; AU.mode = 'file'; AU.pos = 0; AU.out.gain.value = 1;
    setStatus(nm); $('btn-play').disabled = false; $('scrub').disabled = false; $('drop-hint').classList.add('hidden');
    try { await AU.ctx.resume(); } catch (_) {}
    if (AU.ctx.state === 'running') startAt(0);
    else toast('press play to start the audio');          // the browser is holding the audio context until a click
    syncPlayBtn();
  } catch (e) {
    AU.mode = 'none'; setStatus('could not decode ' + file.name);
    toast('this browser could not decode the file' + (e && e.message ? ' · ' + e.message : ''));
  }
}
async function togglePlay() {
  if (AU.mode !== 'file' || !AU.buf) return;
  ensureAudio();
  if (AU.ctx.state !== 'running') { try { await AU.ctx.resume(); } catch (_) {} }
  if (AU.ctx.state !== 'running') { toast('audio is blocked by the browser — click the page, then press play'); return; }
  if (AU.playing) pausePlayback(); else startAt(AU.pos >= trackLen() - 0.05 ? 0 : AU.pos);
  syncPlayBtn();
}
async function toggleMic() {
  if (AU.mode === 'mic') { stopSources(); $('audio-name').textContent = 'no track'; $('btn-play').disabled = true; $('scrub').disabled = true; return; }
  try {
    ensureAudio(); stopSources();
    AU.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, autoGainControl: false, noiseSuppression: false } });
    AU.micSrc = AU.ctx.createMediaStreamSource(AU.mic); AU.micSrc.connect(AU.an);
    AU.out.gain.value = 0; AU.mode = 'mic';   // never monitor the mic: feedback
    $('audio-name').textContent = 'live input'; $('btn-mic').classList.add('active');
    $('btn-play').disabled = true; $('scrub').disabled = true; $('drop-hint').classList.add('hidden');
  } catch (e) { $('audio-name').textContent = 'input blocked'; }
}

// is a sound driving the plate? (while a video renders frame by frame, the track counts as playing at the frame's time: AU.off)
function audioLive() { if (AU.off) return AU.off.playing; return !!AU.ctx && AU.mode !== 'none' && !(AU.mode === 'file' && !AU.playing); }
function bandAvg(lo, hi) {
  const sr = AU.ctx.sampleRate, n = AU.bins.length, a = Math.max(1, Math.floor(lo / (sr / 2) * n)), b = Math.min(n - 1, Math.ceil(hi / (sr / 2) * n));
  let s = 0; for (let i = a; i <= b; i++) s += AU.bins[i]; return s / ((b - a + 1) * 255);
}
function track(name, raw, dt) {
  // slow auto-level so quiet tracks still move the plate, then fast-attack / slow-release smoothing
  const r = AU.run[name] || 0.15;
  AU.run[name] = Math.max(raw, r * Math.pow(0.9992, dt * 60), 0.08);
  const v = clamp(raw / AU.run[name] * P.gain * 0.85, 0, 1.6);
  const rel = (1 - P.smooth) * 0.5 + 0.02;
  const k = v > F[name] ? 0.7 : rel;
  F[name] += (v - F[name]) * (1 - Math.pow(1 - k, dt * 60));
}
function analyse(dt) {
  F.lfo1 = 0.5 + 0.5 * Math.sin(plate.time * 0.63);
  F.lfo2 = 0.5 + 0.5 * Math.sin(plate.time * 2.3 + 1.7);
  F.beat *= Math.pow(P.beatDecay, dt * 60);
  if (!audioLive()) { for (const k of ['level', 'sub', 'bass', 'mid', 'high', 'air', 'flux', 'groove']) F[k] *= Math.pow(0.9, dt * 60); return; }
  if (!AU.off) { AU.an.getByteFrequencyData(AU.bins); AU.an.getByteTimeDomainData(AU.td); }   // offline, offlineSpectrum has filled them for this frame's time
  let rms = 0; for (let i = 0; i < AU.td.length; i++) { const x = (AU.td[i] - 128) / 128; rms += x * x; } rms = Math.sqrt(rms / AU.td.length);
  track('level', rms * 2.2, dt);
  for (const b in BANDS) track(b, bandAvg(BANDS[b][0], BANDS[b][1]), dt);

  // spectral flux -> onsets: the low end (kick, 30–180 Hz) and the whole spectrum, tracked separately
  const n = AU.bins.length, binHz = AU.ctx.sampleRate / AU.an.fftSize, lowTop = Math.max(2, Math.round(180 / binHz));
  let flux = 0, lowF = 0;
  for (let i = 1; i < n * 0.45; i++) { const x = AU.bins[i] / 255, d = x - AU.prev[i]; if (d > 0) { flux += d; if (i <= lowTop) lowF += d; } AU.prev[i] = x; }
  flux /= 40; lowF /= lowTop * 0.25;
  F.flux += (clamp(flux * 2, 0, 1.5) - F.flux) * (1 - Math.pow(0.6, dt * 60));
  trackBeats(dt, lowF, flux);

  // dominant pitch (60 Hz – 4 kHz, log-scaled) and spectral centroid
  const sr = AU.ctx.sampleRate, hz = sr / AU.an.fftSize;
  const lo = Math.ceil(60 / hz), hi = Math.floor(4000 / hz); let best = 0, bi = lo, num = 0, den = 0;
  for (let i = lo; i <= hi; i++) { const w = AU.bins[i] * (1 - 0.25 * (i - lo) / (hi - lo)); if (w > best) { best = w; bi = i; } num += i * AU.bins[i]; den += AU.bins[i]; }
  if (best > 70) {
    const t = clamp(Math.log2(bi * hz / 60) / Math.log2(4000 / 60), 0, 1);
    AU.pitchS += (t - AU.pitchS) * (1 - Math.pow(0.9, dt * 60)); F.peakHz = bi * hz;
  }
  F.pitch = AU.pitchS;
  if (den > 0) { const c = clamp(Math.log2(Math.max(num / den * hz, 60) / 60) / Math.log2(4000 / 60), 0, 1); AU.centS += (c - AU.centS) * (1 - Math.pow(0.92, dt * 60)); }
  F.centroid = AU.centS;
}

/* ---- Spectrum + transport UI ---- */
const specCv = $('spectrum'), specCtx = specCv.getContext('2d');
function drawSpectrum() {
  const w = specCv.width, h = specCv.height; specCtx.clearRect(0, 0, w, h);
  if (!AU.bins || AU.mode === 'none') { specCtx.fillStyle = '#222'; specCtx.fillRect(0, h - 2, w, 2); return; }
  const n = AU.bins.length, sr = AU.ctx.sampleRate, bars = 72;
  const tint = { sub:'#e8d5a3', bass:'#e8d5a3', mid:'#fff', high:'#fff', air:'#fff' };
  for (let i = 0; i < bars; i++) {
    const f0 = 30 * Math.pow(16000 / 30, i / bars), f1 = 30 * Math.pow(16000 / 30, (i + 1) / bars);
    const a = Math.floor(f0 / (sr / 2) * n), b = Math.max(a + 1, Math.ceil(f1 / (sr / 2) * n));
    let m = 0; for (let k = a; k < b; k++) m = Math.max(m, AU.bins[k]);
    const bh = (m / 255) * (h - 4), x = i * (w / bars);
    specCtx.fillStyle = f1 < 250 ? '#e8d5a3' : '#ddd';
    specCtx.globalAlpha = 0.35 + 0.65 * m / 255;
    specCtx.fillRect(x, h - bh - 1, w / bars - 2, Math.max(2, bh));
  }
  specCtx.globalAlpha = 1;
}
const bandEls = {};
(function () {
  const wrap = $('bands');
  [['bass', 'bass'], ['mid', 'mids'], ['high', 'highs'], ['beat', 'beat']].forEach(([k, l]) => {
    const d = document.createElement('div'); d.className = 'band'; d.innerHTML = l + '<div><i></i></div>'; wrap.appendChild(d); bandEls[k] = d.querySelector('i');
  });
})();
function updateTransportUI() {
  for (const k in bandEls) bandEls[k].style.width = clamp(F[k] * 100, 0, 100) + '%';
  if (AU.mode === 'file' && AU.buf) {
    const d = trackLen(), t = curTime(); $('audio-time').textContent = fmtTime(t) + ' / ' + fmtTime(d);
    if (!scrubbing && d) $('scrub').value = t / d * 1000;
  } else $('audio-time').textContent = AU.mode === 'mic' ? 'live' : '0:00 / 0:00';
}
let scrubbing = false;
$('scrub').addEventListener('pointerdown', () => { scrubbing = true; });
window.addEventListener('pointerup', () => { scrubbing = false; });
$('scrub').addEventListener('input', () => { if (AU.buf) seekTo($('scrub').value / 1000 * trackLen()); });
$('btn-add-audio').addEventListener('click', () => $('audio-file-input').click());
$('audio-file-input').addEventListener('change', (e) => { if (e.target.files[0]) loadAudioFile(e.target.files[0]); e.target.value = ''; });
$('btn-play').addEventListener('click', togglePlay);
$('btn-mic').addEventListener('click', toggleMic);
$('btn-loop').addEventListener('click', () => { AU.loop = !AU.loop; $('btn-loop').classList.toggle('active', AU.loop); if (AU.node) AU.node.loop = AU.loop; });

/* ---- Recording: canvas + the track, at the chosen ratio and export size ----
   Every recording owns its recorder, its chunk list and its name, so a recorder that is slow to wind down (the encoder can take many
   seconds to flush at 4K) can never write into the NEXT recording. (It used to share one global chunk list: a leftover recorder's
   fragments were spliced into the next file, which then began mid-stream and would not open.)
   Stop waits for the encoder to flush, then saves; if it never answers we save what was captured. A timed length (30 s / 1 min / 3 min)
   counts down on the button and saves itself. */
const REC_LENS = [{ n: 'manual', s: 0 }, { n: '30 s', s: 30 }, { n: '1 min', s: 60 }, { n: '3 min', s: 180 }];
let rec = null, recPrevOut = null, recTimer = 0, recT0 = 0, recStarting = false;
const recLive = new Set();                                              // file names of takes still being written (never swept away by the next take)
function recLabel(t) { return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'); }
/* Each take streams to its own file in the browser's private storage (OPFS) as it records, instead of piling up in memory:
   long or 4K takes held in RAM made Safari kill and reload the tab. Falls back to memory where OPFS writing is missing.
   Older takes' files are swept when a new take starts, so their downloads have time to finish; a file still being written is left alone. */
async function openRecSink(name) {
  try {
    if (!navigator.storage || !navigator.storage.getDirectory) return null;
    const dir = await navigator.storage.getDirectory();
    const old = [];
    for await (const n of dir.keys()) if (n.startsWith('rec-') && !recLive.has(n.slice(4))) old.push(n);
    for (const n of old) await dir.removeEntry(n).catch(() => {});
    const handle = await dir.getFileHandle('rec-' + name, { create: true });
    if (!handle.createWritable) return null;
    return { handle, writable: await handle.createWritable(), chain: Promise.resolve(), failed: false };
  } catch (e) { console.warn('recording to memory (no file storage):', e); return null; }
}
// does the file look like the start of a real one? (mp4 begins 'ftyp', webm with the EBML header) — otherwise warn, still save
async function recLooksValid(blob, mime) {
  try {
    const h = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
    if (/mp4/.test(mime)) return String.fromCharCode(h[4], h[5], h[6], h[7]) === 'ftyp';
    return h[0] === 0x1A && h[1] === 0x45 && h[2] === 0xDF && h[3] === 0xA3;
  } catch (_) { return true; }
}
async function finishRec(r, note) {
  if (!r || r._done) return; r._done = true;
  clearInterval(recTimer); clearTimeout(r._fallback);
  r.ondataavailable = null; r.onstop = null; r.onerror = null;          // nothing more from this recorder may touch anything
  if (r._raf) cancelAnimationFrame(r._raf);
  try { if (r.state !== 'inactive') r.stop(); } catch (_) {}
  r._stream.getVideoTracks().forEach(t => t.stop());                     // end the canvas capture (the shared audio track stays alive for the next take)
  const btn = $('btn-rec');
  if (r === rec) { rec = null; ssK = 1; freeSS(); outOverride = recPrevOut; resize(true); clearTargets(); btn.classList.remove('rec'); syncRecBtn(); }
  let blob = null; const sink = r._sink;
  if (sink) {
    try { await sink.chain; await sink.writable.close(); const f = await sink.handle.getFile(); if (f.size) blob = f; }
    catch (e) { console.error('could not finish the recording file', e); }
  }
  if (!blob && r._chunks.length) blob = new Blob(r._chunks, { type: r._mime || 'video/webm' });
  recLive.delete(r._name);
  if (blob) {
    const ok = await recLooksValid(blob, r._mime);
    download(blob, r._name);
    toast(ok ? (note || 'video saved') : 'video saved, but its header looks wrong: try another browser or length');
  } else toast(note || 'recording failed: the browser produced no video');
}
function stopRecord() {
  const r = rec; if (!r || r._stopping) return; r._stopping = true;
  const btn = $('btn-rec'); btn.textContent = 'saving…';
  if (r.state === 'inactive') { finishRec(r); return; }
  r.onstop = () => finishRec(r);                                         // the encoder says it has flushed: now the file is complete
  try { r.requestData(); } catch (_) {}
  try { r.stop(); } catch (_) { finishRec(r); return; }
  r._fallback = setTimeout(() => finishRec(r, 'saved what was captured (the encoder did not finish)'), 30000);   // a 4K flush can take a while: never cut it short, never hang either
}
async function toggleRecord() {
  if (ren) { ren.stop = true; $('btn-rec').textContent = 'saving…'; return; }   // a frame-exact render: stop and save what is rendered
  if (rec) { stopRecord(); return; }
  if (recStarting) return;
  if (S.recMode !== 1 && frameExactOK()) {
    if (AU.mode !== 'mic') return renderVideo();
    toast('the mic only exists live: recording in real time');
  }
  return startLiveRecord();
}
async function startLiveRecord() {                                     // the live recorder: films the canvas in real time (the mic, and browsers without WebCodecs)
  const btn = $('btn-rec');
  if (!canvas.captureStream || !window.MediaRecorder) { btn.textContent = 'not supported'; return; }
  recPrevOut = outOverride;
  const tgt = S.outRes > 0 ? pxFor(S.ratio, OUTRES[S.outRes].v) : { w: W, h: H };       // the size of the file
  if (S.outRes > 0) { outOverride = tgt; resize(true); }
  // smoothing: the scene is drawn at k x and filtered down on the GPU, straight into the canvas that is recorded (see renderSceneSS)
  const k = ssFactor({ w: W, h: H }, true);
  const big = tgt.w * tgt.h > 2600000, fps = (big || k > 1) ? 30 : 60;   // 4K, or a smoothed render: 30 fps keeps the machine and the encoder up
  const raf = 0;
  ssK = k;
  const stream = canvas.captureStream(fps);
  stream.getVideoTracks().forEach(t => { try { t.contentHint = 'detail'; } catch (_) {} });   // tell the encoder this is fine detail, not motion: keep the sharpness
  if (AU.recDest) AU.recDest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
  const types = S.recCodec === 1 ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4']
                                  : ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  // Bitrate: grain, particles and thin film are the hardest thing for a live encoder (every frame is new fine detail). About 0.28 bits per
  // pixel per frame keeps them clean: ~35 Mbps at 1080p60, ~70 Mbps at 4K30. (It used to ask for 10 Mbps at 1080p, which blocked up badly.)
  let mime = types.find(t => MediaRecorder.isTypeSupported(t)) || '', r;
  try {
    r = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: clamp(tgt.w * tgt.h * fps * 0.28, 16e6, 110e6) } : {});
  } catch (e) {
    try { r = new MediaRecorder(stream); mime = r.mimeType || 'video/webm'; } catch (e2) { stream.getVideoTracks().forEach(t => t.stop()); ssK = 1; freeSS(); outOverride = recPrevOut; resize(true); toast('this browser cannot record the canvas'); return; }
  }
  const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';
  const len = REC_LENS[S.recLen || 0].s;
  r._raf = raf; r._chunks = []; r._stream = stream; r._mime = mime; r._done = false; r._stopping = false; r._sink = null;
  r._name = 'send-return_' + RATIOS[S.ratio].n.replace(':', 'x') + '_' + tgt.w + 'x' + tgt.h + (len ? '_' + len + 's' : '') + '_' + stamp() + '.' + ext;
  recStarting = true; btn.textContent = 'starting…';
  const sink = await openRecSink(r._name);
  recStarting = false;
  r._sink = sink; if (sink) recLive.add(r._name);
  r.ondataavailable = (e) => {
    if (!e.data || !e.data.size) return;
    if (!sink) { r._chunks.push(e.data); return; }
    const d = e.data;
    sink.chain = sink.chain.then(() => sink.failed ? null : sink.writable.write(d)).catch((err) => {
      if (sink.failed) return; sink.failed = true;
      console.error('recording file write failed', err);
      toast('recording stopped: could not write to disk (' + (err.name || 'error') + ') · saved what was captured');
      if (rec === r) stopRecord();
    });
  };
  r.onstop = () => finishRec(r);
  r.onerror = (e) => { console.error('recorder error', e.error || e); if (rec === r) stopRecord(); toast('recording stopped: ' + ((e.error && e.error.name) || 'encoder error') + ' · saved what was captured'); };
  rec = r; r.start(500); recT0 = performance.now();
  if (S.recCodec === 1 && !/vp9/.test(mime)) toast('this browser cannot record vp9: recording as ' + ext);
  btn.classList.add('rec');
  const tick = () => {
    if (r._stopping) return;
    const el = (performance.now() - recT0) / 1000;
    btn.textContent = len ? 'stop & save · ' + recLabel(Math.max(0, len - el)) : 'stop & save · ' + recLabel(el);
    if (len && el >= len) stopRecord();
  };
  tick(); recTimer = setInterval(tick, 250);
}
