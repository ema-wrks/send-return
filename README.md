# Send/Return

A generative Chladni-plate art studio that listens to a track. Audio is the **send**; the plate, the material and the look are the **return**.
Single-file web app, WebGL2, no server and no dependencies.

## Run it
Open **`send-return.html`** in Chrome or Safari (current versions; needs WebGL2 with float render targets).
Drop an audio file on the page (or *send → load track*), or use *live input*. Space = play/pause.
It works offline: the Blender-baked material textures are embedded in the file. **That one file is the whole app.**

## Moving to another machine
- Copy `send-return.html` (nothing else is needed to use it).
- Settings are saved in the browser (`localStorage`) and **do not travel**. To carry a look across: *out → save look* writes a `.json`; *load look* on the other machine restores it (parameters, material, palette, pattern seed, audio routing).
- If something looks stale after an update, *out → reset* clears the saved state.

## What's in it
Tabs: **send** (track, analysis) · **generate** (whole looks, colourways, auto-evolve) · **plate** (shape, pattern, motion) · **material** · **colour** · **return** (audio → parameter routing) · **out** (frame ratio, finish, export).
- Frame ratios 16:9 / 9:16 / 1:1 / 4:5; export PNG (single or all four ratios) and video, at screen / 1080 / 4K on the short side.
- Video (*out → video frame-exact*, the default where the browser has WebCodecs): every frame is simulated on a fixed 60 Hz clock, drawn and encoded, with the track analysed at that frame's exact time and encoded beside it, so nothing is dropped however slow the machine (a take can take longer than it lasts; the visuals are hidden behind a progress note while it renders, and the music pauses). 60 fps; 30 fps at 4K and for the social formats. The between frames are only simulated, not drawn, unless trails, melt or zoom carry them into the next. mp4 (h.264 + aac) or webm (vp9 + opus), written by the app's own muxers in `src/05b-video.js` and streamed to the browser's private storage. *Manual* length renders to the end of the track (or until stopped, with no track); stop saves what is rendered. *video live* films the canvas in real time instead: use it for the mic, or to capture knob moves as you play; browsers without WebCodecs always record live.
- Social formats: *4:5* (instagram feed, 1080 × 1350) and *9:16* (reels / stories, 1080 × 1920). Picking one sets the size to 1080 and the video to 30 fps, and the hint under the export buttons says when the size matches instagram. Instagram re-encodes at a few Mbps: fine, fast-moving grains suffer most, so lower *agitation* and *film grain* for looks meant for it.
- Export smoothing (*out → smooth 2×*, on by default): the plate and particles are drawn at 2× and filtered down, in tiles, so it works at 4K too. Frame-exact video is smoothed 1.5× up to 1080p (it looks the same as 2× and renders ~40% faster) and not at 4K; live video 2× up to 1080p. The hint under the export buttons says what will happen; very large sprites can lower the factor to stay within the GPU's point-size limit.
- Plate: square, circle, n-fold; pattern families per shape (classic, wavy, grid, organic, bessel, wobble…); *fit* or *fill* (fill = an infinite plate fixed to the screen).
- Materials (keys 1–9, 0): sand · slime · liquid metal (chrome beads) · glitter · light · water (cell ripples + splashes; beats and clicks splash) · mirror glass (tiles ↔ fine foil confetti) · bugs (black lacquer beetles) · quartz (tiny clear crystal shards that settle on the lines like glitter, flashing as the key light circles; the beat brightens the flash) · soap film (clear pastel bubbles floating at three depths; they pop on the beat).
- Keys: space play · 1–9, 0 material · R shuffle plate · G generate look · C new colourway · H hide UI · F fullscreen · drag on the plate to bow it.

## Folder map
- `send-return.html` — the built app.
- `src/` — the source in parts; `./build.sh` concatenates them (order matters) into `send-return.html`. Edit `src/`, not the built file.
  `03m-matcap.js` holds the embedded Blender texture atlas (base64).
- `blender/` — `bake_matcaps.py` renders the material atlas with Cycles (Blender 4.5): `blender -b -P blender/bake_matcaps.py` (CPU, about an hour at 1024 px tiles; `QUICK=1` for a 3-tile preview; `TILE`, `SS`, `SAMPLES` override). Writes `atlas.png` (8 tiles, 4096 × 2048, lossless) and `proto/atlas.rgb`; then `node tools/embed-atlas.js` puts it in `src/03m-matcap.js`, and rebuild. Tiles must stay power-of-two: the app mipmaps the atlas.
- `tools/` — checks. `npm install` once (jsdom), then `tools/run-checks.sh` rebuilds and runs: syntax check, shader extraction, real GLSL compile/link (**macOS only**, uses OpenGL.framework), a uniform cross-check, and the UI/logic/audio tests.
  `tools/gl_render.py` renders the real shaders headlessly to PNG from a small JSON spec (macOS; run `node tools/dump-shaders.js` and `node tools/gen-state.js` first). This is how the materials were judged. `"ss": 2` in the spec renders through the export smoothing; `SR_SHADERS` / `SR_ATLAS` point it at another build's shaders and atlas for before/after comparisons.
- `proto/` — JS mirrors used to design the materials before porting them to GLSL (several are superseded; kept for reference). `atlas.rgb` is the atlas they sample, at 1024 × 512 (raw RGB).

## Notes
- After editing any shader, run `tools/run-checks.sh` (on macOS) — a mistake in GLSL fails at page load in the browser and the jsdom tests cannot see it.
- Audio is decoded to memory and played through the Web Audio graph. If the browser holds the audio until a click, the page says so ("press play to start the audio").
