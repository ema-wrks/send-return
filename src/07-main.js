/* ---- Plate dynamics + modulation ---------------------------- */
function step(dt) {
  for (const k in P) V[k] = P[k];
  MODS.forEach((m, i) => {
    const pr = PARAMS[m.dst]; if (!pr) return;
    const val = F[m.src] || 0; MODVAL[i] = val;
    V[m.dst] += m.amt * val * MOD_RANGE[m.dst] * 0.5;
    if (m._meter) m._meter.style.width = clamp(val * 100, 0, 100) + '%';
  });
  // dance: the beat drives the material itself (the particle hop is in the update shader), never the framing
  const dn = P.dance, env = F.beat;
  if (dn > 0) { V.amp += 0.45 * dn * env; V.jitter += 1.0 * dn * env; V.settle *= 1 - 0.35 * Math.min(1, dn * env); }
  for (const k in PARAMS) if (PARAMS[k].mod) V[k] = clamp(V[k], PARAMS[k].min, PARAMS[k].max);

  plate.sweep += dt * V.sweepRate * 6.2832;
  // water doesn't rescale its whole pattern (that reads as a concertina): it barely sweeps, and new modes glide in with no overshoot.
  // Its life comes from currents instead (in the shader).
  const water = MATS[S.mat].id === 'liquid', sd = V.sweepDepth * (water ? 0.15 : 1);
  const tn = Math.max(1, V.modeN + Math.sin(plate.sweep) * sd);
  const tm = Math.max(1, V.modeM + Math.sin(plate.sweep * 0.77 + 1) * sd * 0.8);
  // spring-damper on the mode numbers: lines glide into place, and can overshoot
  const w = water ? Math.min(V.response, 1.6) : V.response, kk = w * w, cc = 2 * w * (1 - (water ? 0 : P.bounce)), h = Math.min(dt, 0.033);
  plate.vn += ((tn - plate.n) * kk - plate.vn * cc) * h; plate.n += plate.vn * h;
  plate.vm += ((tm - plate.m) * kk - plate.vm * cc) * h; plate.m += plate.vm * h;
  plate.n = clamp(plate.n, 1, 22); plate.m = clamp(plate.m, 1, 22);

  plate.rotAcc = (plate.rotAcc || 0) + V.rotSpeed * 40 * dt;
  plate.rot = (P.rotation + plate.rotAcc) * Math.PI / 180;
  plate.phase += dt * 9;
  plate.time += dt;
  plate.warpT += dt * V.warpSpeed * 2;
  plate.hueAcc += P.hueDrift * dt * 40;
  updateSplashes(dt);
}

/* Splashes: a beat throws one at a random spot (idle, they fall on their own); a tap throws one where you click. */
function spawnSplash(x, y, amp) {
  splashes.push({ x, y, t0: plate.time, amp, size: V.splashSize * (0.75 + Math.random() * 0.7), seed: Math.random() * 50 });
  if (splashes.length > 16) splashes.shift();
}
function updateSplashes(dt) {
  for (let i = splashes.length - 1; i >= 0; i--) if (plate.time - splashes[i].t0 > 4.8) splashes.splice(i, 1);
  if (MATS[S.mat].id !== 'liquid' || V.splash <= 0.01) { lastBeatV = F.beat; return; }
  splashCool -= dt;
  const x = plateExt(), live = AU.ctx && (AU.mode === 'mic' || (AU.mode === 'file' && AU.playing));
  const rx = (Math.random() * 2 - 1) * x.hx * 0.88, ry = (Math.random() * 2 - 1) * x.hy * 0.88;
  if (live) {
    if (F.beat > 0.6 && lastBeatV <= 0.6 && splashCool <= 0 && Math.random() < Math.min(1, V.splash)) { spawnSplash(rx, ry, 0.55 + 0.7 * F.level + 0.5 * F.bass); splashCool = 0.12; }
  } else {
    idleSplash -= dt;
    if (idleSplash <= 0) { spawnSplash(rx, ry, 0.8 + Math.random() * 0.4); idleSplash = (0.9 + Math.random() * 1.6) / V.splash; }
  }
  lastBeatV = F.beat;
}

let last = performance.now(), frameN = 0, fpsAcc = 0, fps = 60, uiTick = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = clamp((now - last) / 1000, 0.001, 0.05); last = now;
  if (!S.paused) { analyse(dt); step(dt); tickEvolve(dt); }
  if (GL_OK) renderFrame(dt);
  fpsAcc += dt; frameN++;
  if (fpsAcc > 0.5) { fps = frameN / fpsAcc; frameN = 0; fpsAcc = 0; }
  if ((uiTick++ & 1) === 0) { drawSpectrum(); updateTransportUI(); }
  if ((uiTick & 7) === 0) {
    const hz = AU.mode !== 'none' && F.peakHz ? ' · ' + Math.round(F.peakHz) + ' Hz' : '';
    $('footer-read').textContent = 'n ' + plate.n.toFixed(2) + ' · m ' + plate.m.toFixed(2) + hz + ' · ' + MATS[S.mat].name + ' · ' + RATIOS[S.ratio].n + ' · ' + Math.round(fps) + ' fps';
    $('send-readout').innerHTML = 'level <b>' + F.level.toFixed(2) + '</b> · bass <b>' + F.bass.toFixed(2) + '</b> · pitch <b>' + F.pitch.toFixed(2) + '</b> · beat <b>' + F.beat.toFixed(2) + '</b>' + (tempoBpm() ? ' · <b>' + tempoBpm() + '</b> bpm' : '');
  }
}

/* ---- Boot ---------------------------------------------------- */
loadSaved();
layoutCanvas();
syncAllUI();
let bootOk = true;
try {
  if (!GL_OK) throw new Error('WebGL2 is not available in this browser.');
  initGL();
  if (!HAS_FLOAT) throw new Error('This browser/GPU lacks float render targets (EXT_color_buffer_float).');
  buildSim();
} catch (err) {
  bootOk = false; GL_OK = false; console.error(err);
  $('loader-text').textContent = String(err.message || err).split('\n')[0].slice(0, 120);
  $('loader').querySelector('.loader-dot').style.display = 'none';
}
$('panel').classList.add('visible');
if (window.matchMedia('(max-width: 1024px)').matches) { $('panel').classList.add('hidden-panel'); $('panel-open').classList.add('show'); }
requestAnimationFrame(() => { positionPanel(); });
if (bootOk) { requestAnimationFrame(loop); setTimeout(() => $('loader').classList.add('hidden'), 350); }
window.SR = { P, S, F, V, get MODS() { return MODS; }, plate, AU, loadAudioFile, shufflePlate, syncAllUI, generateLook, newColourway, PAT, FAMS, reseedPattern, genPalette, KINDS, applyState, lookObject, RATIOS, PARAMS, SOURCES };   // handy from the console
</script>
</body>
</html>
