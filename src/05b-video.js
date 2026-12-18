
/* ---- Frame-exact video (WebCodecs) ----------------------------
   Instead of filming the canvas in real time, every frame is simulated on a fixed 60 Hz clock, drawn, and handed to the browser's video
   encoder; the track is analysed from the decoded file at each frame's exact time and encoded beside it. So the file never drops or
   doubles a frame, however slow the machine (a 4K take just takes longer than it lasts), and the scene can be smoothed 2x at any size.
   The files are written here (mp4 with h.264 + aac/opus, webm with vp9 + opus), streamed to the browser's private storage as they render.
   Where the browser has no WebCodecs (or the source is the mic, which only exists live) the live recorder above is used instead. */
let ren = null;                                                         // the render in progress
function frameExactOK() { return typeof VideoEncoder === 'function' && typeof VideoFrame === 'function'; }
/* The render's smoothing: 1.5x up to ~1080p (it looks the same as 2x there and takes ~40% less time), none at 4K (its pixels are fine already) */
function videoSS(o) { return o.w * o.h > 2.2e6 ? 1 : Math.min(ssFactor(o), 1.5); }
function videoFps(o) { return SOCIAL(S.ratio) || o.w * o.h > 2.6e6 ? 30 : 60; }   // social formats: instagram plays 30, and it renders in half the time             // 4K is written at 30 fps (the scene still moves on the 60 Hz clock)

/* -- the track, analysed offline: the same numbers an AnalyserNode (fftSize 2048, smoothing 0.25, -100..-30 dB) gives at that moment -- */
const OFFN = 2048, offWin = new Float64Array(OFFN), offRe = new Float64Array(OFFN), offIm = new Float64Array(OFFN), offSm = new Float64Array(OFFN / 2);
for (let i = 0; i < OFFN; i++) offWin[i] = 0.42 - 0.5 * Math.cos(2 * Math.PI * i / OFFN) + 0.08 * Math.cos(4 * Math.PI * i / OFFN);
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const p = i + k, q = p + len / 2, xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr;
        re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
function offlineSpectrum(t) {
  const b = AU.buf, L = b.length, end = Math.round(t * b.sampleRate), nc = b.numberOfChannels, ch = [];
  for (let c = 0; c < nc; c++) ch.push(b.getChannelData(c));
  for (let j = 0; j < OFFN; j++) {
    let i = end - OFFN + j, v = 0;
    if (AU.loop) i = ((i % L) + L) % L;
    if (i >= 0 && i < L) { for (let c = 0; c < nc; c++) v += ch[c][i]; v /= nc; }   // down-mixed to mono, as the analyser does
    AU.td[j] = clamp(Math.floor(128 * (v + 1)), 0, 255);
    offRe[j] = v * offWin[j]; offIm[j] = 0;
  }
  fft(offRe, offIm);
  for (let k = 0; k < OFFN / 2; k++) {
    offSm[k] = 0.25 * offSm[k] + 0.75 * Math.hypot(offRe[k], offIm[k]) / OFFN;
    AU.bins[k] = clamp(Math.floor((20 * Math.log10(offSm[k]) + 100) * 255 / 70), 0, 255);
  }
}

/* -- byte helpers -- */
const vxCat = (parts) => { let n = 0; for (const p of parts) n += p.length; const o = new Uint8Array(n); let i = 0; for (const p of parts) { o.set(p, i); i += p.length; } return o; };
const vxBE = (v, n) => { const o = new Uint8Array(n); for (let i = n - 1; i >= 0; i--) { o[i] = v % 256; v = Math.floor(v / 256); } return o; };
const vxStr = (s) => Uint8Array.from(s, c => c.charCodeAt(0));
const vxZ = (n) => new Uint8Array(n);
function vxTable(n, per, fill) { const o = new Uint8Array(n * per), dv = new DataView(o.buffer); for (let i = 0; i < n; i++) fill(dv, i * per, i); return o; }

/* -- where the file goes: the browser's private storage (as the live recorder does), or memory. Header fields are patched at the end -- */
async function vxSink(name) {
  const f = await openRecSink(name), mem = [], patches = [];
  let pos = 0;
  return {
    get pos() { return pos; },
    write(u8) {
      pos += u8.length;
      if (!f) { mem.push(u8); return; }
      f.chain = f.chain.then(() => f.failed ? null : f.writable.write(u8)).catch((e) => { if (!f.failed) { f.failed = true; console.error('video file write failed', e); if (ren) ren.err = 'could not write to disk (' + (e.name || 'error') + ')'; } });
    },
    patch(at, u8) { patches.push([at, u8]); },
    backlog() { return f ? f.chain : Promise.resolve(); },
    async close() {
      if (f) {
        await f.chain; if (f.failed) throw new Error('write failed');
        for (const [at, u8] of patches) await f.writable.write({ type: 'write', position: at, data: u8 });
        await f.writable.close(); return f.handle.getFile();
      }
      let off = 0; const starts = mem.map(p => { const s = off; off += p.length; return s; });
      for (const [at, u8] of patches) { let i = starts.length - 1; while (starts[i] > at) i--; mem[i].set(u8, at - starts[i]); }   // patches never straddle a write
      return new Blob(mem);
    },
  };
}

/* -- mp4: ftyp, one mdat (64-bit size) streamed as the chunks arrive, moov at the end -- */
const vxBox = (t, ...p) => { const b = vxCat(p.flat()); return vxCat([vxBE(b.length + 8, 4), vxStr(t), b]); };
const vxFull = (t, v, f, ...p) => vxBox(t, vxBE(v, 1), vxBE(f, 3), ...p);
const vxMatrix = () => vxCat([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].map(v => vxBE(v, 4)));
function mp4Mux(sink, v, a) {
  sink.write(vxBox('ftyp', vxStr('isom'), vxBE(0x200, 4), vxStr('isomiso2avc1mp41')));
  const mdatAt = sink.pos; sink.write(vxCat([vxBE(1, 4), vxStr('mdat'), vxZ(8)]));
  const vs = [], as = [];
  let aq = [], aTsr = 1;
  const audioUpTo = (sec) => { while (aq.length && aq[0].ts / aTsr <= sec) { const c = aq.shift(), off = sink.pos; sink.write(c.data); as.push({ off, size: c.data.length, ts: c.ts, dur: c.dur }); } };
  const put = (chunk) => { const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); const off = sink.pos; sink.write(d); return { off, size: d.length }; };
  function trak(id, tracks, ts, durTs, movieDur, entry, isV) {
    const n = tracks.length, stts = [];
    for (let i = 0; i < n; i++) { const d = tracks[i].dur; if (stts.length && stts[stts.length - 1][1] === d) stts[stts.length - 1][0]++; else stts.push([1, d]); }
    const st = [
      vxFull('stsd', 0, 0, vxBE(1, 4), entry),
      vxFull('stts', 0, 0, vxBE(stts.length, 4), vxTable(stts.length, 8, (dv, o, i) => { dv.setUint32(o, stts[i][0]); dv.setUint32(o + 4, stts[i][1]); })),
    ];
    if (tracks.some(s => s.cto)) st.push(vxFull('ctts', 0, 0, vxBE(n, 4), vxTable(n, 8, (dv, o, i) => { dv.setUint32(o, 1); dv.setUint32(o + 4, tracks[i].cto); })));
    if (isV && tracks.some(s => !s.key)) { const k = []; tracks.forEach((s, i) => { if (s.key) k.push(i + 1); }); st.push(vxFull('stss', 0, 0, vxBE(k.length, 4), vxTable(k.length, 4, (dv, o, i) => dv.setUint32(o, k[i])))); }
    if (!isV && a.codec !== 'opus') st.push(vxFull('sgpd', 1, 0, vxStr('roll'), vxBE(2, 4), vxBE(1, 4), vxBE(0xffff, 2)),   // aac: each packet needs the one before
                                            vxFull('sbgp', 0, 0, vxStr('roll'), vxBE(1, 4), vxBE(n, 4), vxBE(1, 4)));     // (without it QuickTime trims the priming twice)
    st.push(vxFull('stsz', 0, 0, vxBE(0, 4), vxBE(n, 4), vxTable(n, 4, (dv, o, i) => dv.setUint32(o, tracks[i].size))));
    st.push(vxFull('stsc', 0, 0, vxBE(1, 4), vxBE(1, 4), vxBE(1, 4), vxBE(1, 4)));
    st.push(vxFull('co64', 0, 0, vxBE(n, 4), vxTable(n, 8, (dv, o, i) => { const x = tracks[i].off; dv.setUint32(o, Math.floor(x / 4294967296)); dv.setUint32(o + 4, x >>> 0); })));
    const shift = tracks.shift || 0;
    return vxBox('trak',
      vxFull('tkhd', 0, 3, vxZ(8), vxBE(id, 4), vxZ(4), vxBE(movieDur, 4), vxZ(8), vxZ(4), vxBE(isV ? 0 : 0x100, 2), vxZ(2), vxMatrix(), vxBE(isV ? v.w * 65536 : 0, 4), vxBE(isV ? v.h * 65536 : 0, 4)),
      vxBox('edts', vxFull('elst', 0, 0, vxBE(1, 4), vxBE(movieDur, 4), vxBE(shift, 4), vxBE(0x10000, 4))),   // presentation starts at 0 (skips codec priming)
      vxBox('mdia',
        vxFull('mdhd', 0, 0, vxZ(8), vxBE(ts, 4), vxBE(durTs, 4), vxBE(0x55c4, 2), vxZ(2)),
        vxFull('hdlr', 0, 0, vxZ(4), vxStr(isV ? 'vide' : 'soun'), vxZ(12), vxStr(isV ? 'VideoHandler' : 'SoundHandler'), vxZ(1)),
        vxBox('minf', isV ? vxFull('vmhd', 0, 1, vxZ(8)) : vxFull('smhd', 0, 0, vxZ(4)),
          vxBox('dinf', vxFull('dref', 0, 0, vxBE(1, 4), vxFull('url ', 0, 1))), vxBox('stbl', ...st))));
  }
  function audioEntry() {
    if (a.codec === 'opus') {
      const pre = a.preskip;
      return vxBox('Opus', vxZ(6), vxBE(1, 2), vxZ(8), vxBE(a.ch, 2), vxBE(16, 2), vxZ(4), vxBE(48000 * 65536, 4),
        vxBox('dOps', vxBE(0, 1), vxBE(a.ch, 1), vxBE(pre, 2), vxBE(a.inSr, 4), vxZ(2), vxZ(1)));
    }
    const desc = (tag, body) => vxCat([[tag, 0x80, 0x80, 0x80, body.length], body]);
    const asc = a.desc || vxBE((2 << 11) | ([96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000].indexOf(a.sr) << 7) | (a.ch << 3), 2);
    const es = desc(3, vxCat([vxBE(0, 2), [0], desc(4, vxCat([[0x40, 0x15], vxZ(3), vxBE(a.br, 4), vxBE(a.br, 4), desc(5, asc)])), desc(6, Uint8Array.of(2))]));
    return vxBox('mp4a', vxZ(6), vxBE(1, 2), vxZ(8), vxBE(a.ch, 2), vxBE(16, 2), vxZ(4), vxBE(a.sr * 65536, 4), vxFull('esds', 0, 0, es));
  }
  return {
    queue(chunks, tsr) { aq = chunks.slice(); aTsr = tsr; },
    video(chunk) { audioUpTo(chunk.timestamp / 1e6); const s = put(chunk); s.pts = Math.round(chunk.timestamp * v.fps / 1e6); s.key = chunk.type === 'key'; vs.push(s); },
    finish(endSec) {
      audioUpTo(endSec);
      sink.patch(mdatAt + 8, vxBE(sink.pos - mdatAt, 8));
      vs.forEach(s => s.dur = 1);                                       // one tick per frame (the timescale is the frame rate)
      let m = 0; vs.forEach((s, i) => { s.cto = s.pts - i; m = Math.min(m, s.cto); });
      if (m < 0) vs.forEach(s => s.cto -= m); vs.shift = -m;            // reordered frames: offsets made positive, the edit list takes the shift back
      const vDur = vs.length, movieMs = Math.round(vDur / v.fps * 1000);
      const avc = vxBox('avc1', vxZ(6), vxBE(1, 2), vxZ(16), vxBE(v.w, 2), vxBE(v.h, 2), vxBE(0x480000, 4), vxBE(0x480000, 4), vxZ(4), vxBE(1, 2), vxZ(32), vxBE(0x18, 2), vxBE(0xffff, 2), vxBox('avcC', v.desc), vxBox('pasp', vxBE(1, 4), vxBE(1, 4)));
      const traks = [trak(1, vs, v.fps, vDur, movieMs, avc, true)];
      if (a && as.length) {
        const sr = a.codec === 'opus' ? 48000 : a.sr;
        as.forEach((s, i) => { s.dur = i + 1 < as.length ? as[i + 1].ts - s.ts : s.dur; });
        as.shift = a.codec === 'opus' ? a.preskip : a.prime;
        const aDur = as.reduce((x, s) => x + s.dur, 0);
        traks.push(trak(2, as, sr, aDur, Math.min(movieMs, Math.round((aDur - as.shift) / sr * 1000)), audioEntry(), false));
      }
      sink.write(vxBox('moov', vxFull('mvhd', 0, 0, vxZ(8), vxBE(1000, 4), vxBE(movieMs, 4), vxBE(0x10000, 4), vxBE(0x100, 2), vxZ(10), vxMatrix(), vxZ(24), vxBE(traks.length + 1, 4)), ...traks));
    },
  };
}

/* -- webm: EBML header, a segment with Info and Tracks, a cluster per keyframe (audio interleaved by time), Cues, and a SeekHead -- */
function ebId(id) { const b = []; while (id > 0) { b.unshift(id & 255); id = Math.floor(id / 256); } return Uint8Array.from(b); }
function ebSize(n) { let l = 1; while (n >= Math.pow(2, 7 * l) - 1) l++; const o = vxBE(n, l); o[0] |= 1 << (8 - l); return o; }
const ebEl = (id, ...p) => { const b = vxCat(p.flat()); return vxCat([ebId(id), ebSize(b.length), b]); };
const ebU = (id, v) => { let n = 1; while (v >= Math.pow(256, n)) n++; return ebEl(id, vxBE(v, n)); };
const ebF = (id, v) => { const o = new Uint8Array(8); new DataView(o.buffer).setFloat64(0, v); return ebEl(id, o); };
const ebS = (id, s) => ebEl(id, vxStr(s));
function webmMux(sink, v, a) {
  sink.write(ebEl(0x1A45DFA3, ebU(0x4286, 1), ebU(0x42F7, 1), ebU(0x42F2, 4), ebU(0x42F3, 8), ebS(0x4282, 'webm'), ebU(0x4287, 4), ebU(0x4285, 2)));
  const segAt = sink.pos; sink.write(vxCat([ebId(0x18538067), Uint8Array.of(0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff)]));   // size patched at the end
  const seg0 = sink.pos, rel = () => sink.pos - seg0;
  const voidAt = rel(), voidEl = ebEl(0xEC, vxZ(150)); sink.write(voidEl);   // room for the SeekHead
  const infoAt = rel(), info = ebEl(0x1549A966, ebU(0x2AD7B1, 1000000), ebS(0x4D80, 'send-return'), ebS(0x5741, 'send-return'), ebF(0x4489, 0));
  const durAt = seg0 + infoAt + info.length - 8; sink.write(info);
  const tracks = [ebEl(0xAE, ebU(0xD7, 1), ebU(0x73C5, 1), ebU(0x83, 1), ebS(0x86, v.vp8 ? 'V_VP8' : 'V_VP9'), ebU(0x9C, 0), ebU(0x23E383, Math.round(1e9 / v.fps)),
                         ebEl(0xE0, ebU(0xB0, v.w), ebU(0xBA, v.h)))];
  if (a) tracks.push(ebEl(0xAE, ebU(0xD7, 2), ebU(0x73C5, 2), ebU(0x83, 2), ebS(0x86, 'A_OPUS'), ebU(0x9C, 0), ebEl(0x63A2, a.head),
                          ebU(0x56AA, Math.round(a.preskip / 48000 * 1e9)), ebU(0x56BB, 80000000), ebEl(0xE1, ebF(0xB5, 48000), ebU(0x9F, a.ch))));
  const tracksAt = rel(); sink.write(ebEl(0x1654AE6B, ...tracks));
  const cues = [], aq = [];
  let cl = null, lastMs = 0;
  const block = (trackNo, ms, key, data) => vxCat([[0xA3], ebSize(data.length + 4), [0x80 | trackNo], vxBE((ms - cl.ms) & 0xffff, 2), [key ? 0x80 : 0], data]);
  const flush = () => { if (!cl) return; cues.push([cl.ms, rel()]); sink.write(ebEl(0x1F43B675, ebU(0xE7, cl.ms), ...cl.parts)); cl = null; };
  const audioUpTo = (ms) => { while (aq.length && aq[0].ms <= ms) { const c = aq.shift(); if (!cl) cl = { ms: c.ms, parts: [] }; cl.parts.push(block(2, c.ms, true, c.data)); } };
  return {
    queue(chunks) { chunks.forEach(c => aq.push({ ms: Math.round(c.ts / 48000 * 1000), data: c.data })); },
    video(chunk) {
      const ms = Math.round(chunk.timestamp / 1000), key = chunk.type === 'key', d = new Uint8Array(chunk.byteLength); chunk.copyTo(d);
      audioUpTo(ms - 1);
      if (key || (cl && ms - cl.ms > 30000)) { flush(); cl = { ms, parts: [] }; } else if (!cl) cl = { ms, parts: [] };
      cl.parts.push(block(1, ms, key, d)); lastMs = ms + 1000 / v.fps;
    },
    finish(endSec) {
      audioUpTo(Math.max(lastMs, endSec * 1000)); flush();
      const cuesAt = rel();
      sink.write(ebEl(0x1C53BB6B, ...cues.map(([t, p]) => ebEl(0xBB, ebU(0xB3, t), ebEl(0xB7, ebU(0xF7, 1), ebU(0xF1, p))))));
      sink.patch(segAt + 4, vxCat([[0x01], vxBE(rel(), 7)]));
      const dur = new Uint8Array(8); new DataView(dur.buffer).setFloat64(0, lastMs); sink.patch(durAt, dur);
      const seek = (id, p) => ebEl(0x4DBB, ebEl(0x53AB, ebId(id)), ebU(0x53AC, p));
      const sh = ebEl(0x114D9B74, seek(0x1549A966, infoAt), seek(0x1654AE6B, tracksAt), seek(0x1C53BB6B, cuesAt));
      const rest = voidEl.length - sh.length - 3, vs2 = vxBE(rest, 2); vs2[0] |= 0x40;   // what is left stays a Void (2-byte size)
      sink.patch(seg0 + voidAt, vxCat([sh, [0xEC], vs2, vxZ(rest)]));
    },
  };
}

/* -- audio: the stretch of the track the video covers, encoded first (it is quick); the muxers interleave it -- */
async function encodeTrack(t0, len, codec) {
  let buf = AU.buf;
  const ch = Math.min(2, buf.numberOfChannels), conf = (sr) => codec === 'opus' ? { codec: 'opus', sampleRate: sr, numberOfChannels: ch, bitrate: 192000 }
                                                                              : { codec: 'mp4a.40.2', sampleRate: sr, numberOfChannels: ch, bitrate: 256000 };
  const ok = async (c) => { try { return (await AudioEncoder.isConfigSupported(c)).supported; } catch (_) { return false; } };
  let sr = buf.sampleRate;
  if (!(await ok(conf(sr)))) {                                           // e.g. a 44.1 kHz context and an encoder that wants 48 kHz: resample once
    sr = 48000; if (!(await ok(conf(sr)))) return null;
    const oc = new OfflineAudioContext(ch, Math.ceil(buf.duration * sr), sr), s = oc.createBufferSource(); s.buffer = buf; s.connect(oc.destination); s.start(); buf = await oc.startRendering();
  }
  const out = [], meta = { codec, ch, sr, inSr: sr, br: conf(sr).bitrate, desc: null, preskip: 312, prime: codec === 'opus' ? 0 : 2112 };
  let err = null;
  const enc = new AudioEncoder({ output: (c, m) => {
      if (m && m.decoderConfig && m.decoderConfig.description && !meta.desc) meta.desc = new Uint8Array(m.decoderConfig.description.buffer || m.decoderConfig.description).slice();
      const d = new Uint8Array(c.byteLength); c.copyTo(d);
      out.push({ data: d, us: c.timestamp, dur: c.duration || 0 });
    }, error: (e) => { err = e; } });
  enc.configure(conf(sr));
  const L = buf.length, n0 = Math.round(t0 * sr), total = Math.round(len * sr), src = [];
  for (let c = 0; c < ch; c++) src.push(buf.getChannelData(c));
  for (let at = 0; at < total && !err; at += 4800) {
    const n = Math.min(4800, total - at), pl = new Float32Array(n * ch);
    for (let c = 0; c < ch; c++) for (let j = 0; j < n; j++) { let i = n0 + at + j; if (AU.loop) i %= L; if (i < L) pl[c * n + j] = src[c][i]; }
    const ad = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: n, numberOfChannels: ch, timestamp: Math.round(at / sr * 1e6), data: pl });
    enc.encode(ad); ad.close();
    if (enc.encodeQueueSize > 20) await new Promise(r => setTimeout(r, 0));
  }
  await enc.flush(); enc.close();
  if (err) throw err;
  // timestamps in samples of the timescale each container uses (opus is always 48 kHz inside); the first packet sits at 0
  const tsr = codec === 'opus' ? 48000 : sr, u0 = out.length ? out[0].us : 0;
  out.forEach(c => { c.ts = Math.round((c.us - u0) / 1e6 * tsr); c.dur = Math.round(c.dur / 1e6 * tsr) || (codec === 'opus' ? 960 : 1024); });
  if (codec === 'opus') {
    if (meta.desc && meta.desc.length >= 19 && String.fromCharCode(...meta.desc.slice(0, 8)) === 'OpusHead') { meta.preskip = meta.desc[10] | (meta.desc[11] << 8); meta.inSr = new DataView(meta.desc.buffer, meta.desc.byteOffset).getUint32(12, true); }
    const h = new Uint8Array(19); h.set(vxStr('OpusHead')); h[8] = 1; h[9] = ch; h[10] = meta.preskip & 255; h[11] = meta.preskip >> 8; new DataView(h.buffer).setUint32(12, meta.inSr, true);
    meta.head = meta.desc && meta.desc.length >= 19 ? meta.desc : h;
  }
  return { chunks: out, meta };
}

/* -- which codec this browser can encode, for the container asked for (falls back to the other container if it must) -- */
async function pickVideoCodec(want, o, fps, br) {
  const tries = { mp4: ['avc1.640033', 'avc1.640034', 'avc1.64003C', 'avc1.4D0033', 'avc1.42E033'], webm: ['vp09.00.51.08', 'vp09.00.41.08', 'vp8'] };
  for (const cont of want === 'webm' ? ['webm', 'mp4'] : ['mp4', 'webm']) for (const codec of tries[cont]) {
    const c = { codec, width: o.w, height: o.h, bitrate: br, framerate: fps, bitrateMode: 'variable', latencyMode: 'quality' };
    if (cont === 'mp4') c.avc = { format: 'avc' };
    try { if ((await VideoEncoder.isConfigSupported(c)).supported) return { cont, config: c }; } catch (_) {}
  }
  return null;
}
async function pickAudioCodec(cont) {
  const ok = async (codec) => { try { return (await AudioEncoder.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 })).supported; } catch (_) { return false; } };
  if (typeof AudioEncoder !== 'function') return null;
  if (cont === 'mp4' && await ok('mp4a.40.2')) return 'aac';
  return (await ok('opus')) ? 'opus' : null;
}

const vxYield = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
async function renderVideo() {
  const btn = $('btn-rec'), file = AU.mode === 'file' && AU.buf;
  recPrevOut = outOverride;
  const t = S.outRes > 0 ? pxFor(S.ratio, OUTRES[S.outRes].v) : { w: W, h: H }, tgt = { w: t.w & ~1, h: t.h & ~1 };   // the encoders want even sizes
  const fps = videoFps(tgt), sub = 60 / fps, br = clamp(tgt.w * tgt.h * fps * 0.28, 16e6, 110e6);
  const dur = file ? AU.buf.duration : 0, wasPlaying = file && AU.playing;
  let t0 = file ? curTime() : 0; if (file && !AU.loop && t0 >= dur - 0.05) t0 = 0;
  const lenSet = REC_LENS[S.recLen || 0].s, len = lenSet || (file && !AU.loop ? dur - t0 : Infinity);   // manual: to the end of the track, or until stopped
  ren = { stop: false, err: null }; rec = ren;                           // rec: the ratio, length and codec stay locked while it renders
  btn.textContent = 'starting…'; btn.classList.add('rec');
  const renNote = $('ren-note'), why = file ? 'the music is paused until it is done · the saved file plays smooth with sound' : 'the saved file plays smooth';
  const progress = (txt) => { renNote.textContent = txt + ' · ' + why; };
  progress('rendering the video'); renNote.classList.add('show'); canvas.style.visibility = 'hidden';   // nothing to watch: the screen does not redraw the frames while they render
  let venc = null, sink = null, name = '', frames = 0;
  const tidy = () => {
    if (venc && venc.state !== 'closed') try { venc.close(); } catch (_) {}
    AU.off = null; beatReset(); ssK = 1; freeSS(); outOverride = recPrevOut; resize(true); clearTargets();
    if (file) { AU.pos = t0; if (wasPlaying) startAt(t0); syncPlayBtn(); }
    renNote.classList.remove('show'); canvas.style.visibility = '';
    ren = null; rec = null; btn.classList.remove('rec'); syncRecBtn();
  };
  try {
    const vc = await pickVideoCodec(S.recCodec === 1 ? 'webm' : 'mp4', tgt, fps, br);
    if (!vc) { tidy(); toast('this browser cannot encode video here: recording live instead'); return startLiveRecord(); }
    const ac = file ? await pickAudioCodec(vc.cont) : null;
    if (file && !ac) { tidy(); toast('this browser cannot encode audio here: recording live instead'); return startLiveRecord(); }
    if (S.recCodec === 1 && vc.cont !== 'webm') toast('this browser cannot encode vp9: rendering mp4');
    if (S.recCodec !== 1 && vc.cont !== 'mp4') toast('this browser cannot encode h.264: rendering webm');
    if (file && wasPlaying) pausePlayback();
    outOverride = tgt; resize(true);
    const k = videoSS(tgt);
    name = 'send-return_' + RATIOS[S.ratio].n.replace(':', 'x') + '_' + tgt.w + 'x' + tgt.h + (lenSet ? '_' + lenSet + 's' : '') + '_' + stamp() + '.' + vc.cont;
    let audio = null;
    if (file) {
      btn.textContent = 'encoding audio…'; await vxYield();
      audio = await encodeTrack(t0, isFinite(len) ? len : Math.max(0, (AU.loop ? 3600 : dur - t0)), ac);
      if (!audio) throw new Error('audio encoder refused the track');
    }
    sink = await vxSink(name); recLive.add(name);
    let vdesc = null, mux = null;
    const am = audio && audio.meta;
    const makeMux = () => vc.cont === 'mp4' ? mp4Mux(sink, { w: tgt.w, h: tgt.h, fps, get desc() { return vdesc; } }, am)
                                            : webmMux(sink, { w: tgt.w, h: tgt.h, fps, vp8: vc.config.codec === 'vp8' }, am);
    mux = makeMux();
    const aTsr = am ? (am.codec === 'opus' ? 48000 : am.sr) : 1, aShift = am ? (am.codec === 'opus' ? am.preskip : am.prime) : 0;
    if (audio) mux.queue(audio.chunks, aTsr);
    venc = new VideoEncoder({
      output: (chunk, m) => { if (m && m.decoderConfig && m.decoderConfig.description && !vdesc) vdesc = new Uint8Array(m.decoderConfig.description.buffer || m.decoderConfig.description).slice(); mux.video(chunk); },
      error: (e) => { ren && (ren.err = 'encoder error (' + (e.name || e.message || 'unknown') + ')'); },
    });
    venc.configure(vc.config);
    const dequeued = () => new Promise(r => { if ('ondequeue' in venc) venc.addEventListener('dequeue', r, { once: true }); else setTimeout(r, 4); });

    // the scene, from where the preview is now, on a fixed clock; the track analysed at each step's exact time
    AU.off = { t: t0, playing: false }; beatReset(); offSm.fill(0);
    if (file && !AU.td) ensureAudio();
    const step60 = 1 / 60, tStart = performance.now(), total = isFinite(len) ? Math.round(len * fps) : Infinity;
    let lastUI = 0;
    for (let i = 0; i < total && !ren.stop && !ren.err; i++) {
      for (let s = 0; s < sub; s++) {
        const tt = t0 + (i * sub + s) * step60;
        AU.off.t = tt; AU.off.playing = !!file && (AU.loop || tt < dur);
        if (AU.off.playing) offlineSpectrum(tt);
        if (!S.paused) { analyse(step60); if (BACKDROP) fakeSend(step60); step(step60); tickEvolve(step60); }
        const last = s === sub - 1;
        ssK = last ? k : 1;                                              // only the frame that is written is drawn smoothed
        renderFrame(step60, undefined, !last && V.trails < 0.005 && !(V.fMelt > 0) && !(V.fZoom > 0));   // a frame between written ones only moves the particles, unless trails carry it into the next
      }
      const vf = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
      venc.encode(vf, { keyFrame: i % (fps * 2) === 0 }); vf.close(); frames = i + 1;
      while (venc.encodeQueueSize > 3 && !ren.err) await dequeued();
      const now = performance.now();
      if (now - lastUI > 200) {
        lastUI = now; const done = frames / fps, el = (now - tStart) / 1000;
        btn.textContent = isFinite(total) ? 'rendering ' + Math.floor(frames / total * 100) + '% · ' + recLabel(Math.max(0, (total - frames) / fps * el / done)) + ' left · stop'
                                          : 'rendering ' + recLabel(done) + ' · stop & save';
        progress(isFinite(total) ? 'rendering the video · ' + Math.floor(frames / total * 100) + '% · ' + recLabel(Math.max(0, (total - frames) / fps * el / done)) + ' left' : 'rendering the video · ' + recLabel(done));
        await vxYield();
      }
    }
    btn.textContent = 'saving…';
    await venc.flush();
    if (!frames) throw new Error(ren.err || 'no frames');
    mux.finish(frames / fps + aShift / aTsr - 1e-6);                     // the audio the video covers (a stopped take is trimmed to match)
    const blob = await sink.close(); recLive.delete(name); sink = null;
    const note = ren.err ? 'saved what was rendered (' + ren.err + ')' : ren.stop ? 'video saved · stopped at ' + recLabel(frames / fps) : 'video saved · ' + recLabel(frames / fps) + ' at ' + fps + ' fps' + (k > 1 ? ', smoothed ' + k + '×' : '');
    tidy(); download(blob, name); toast(note);
  } catch (e) {
    console.error('video render failed', e);
    if (sink) { try { await sink.close(); } catch (_) {} recLive.delete(name); }
    tidy(); toast('video render failed: ' + (e && e.message ? e.message : e));
  }
}
function syncRecBtn() { const b = $('btn-rec'); if (b && !rec) b.textContent = S.recMode === 1 || !frameExactOK() ? 'record video' : 'render video'; }
