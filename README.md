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
- Plate: square, circle, n-fold; pattern families per shape (classic, wavy, grid, organic, bessel, wobble…); *fit* or *fill* (fill = an infinite plate fixed to the screen).
- Materials (keys 1–9, 0): sand · slime · liquid metal (chrome beads) · glitter · light · water (cell ripples + splashes; beats and clicks splash) · mirror glass (tiles ↔ fine foil confetti) · bugs (black lacquer beetles) · quartz (clear crystal points growing from the lines in three sizes; the level grows them) · soap film (clear pastel bubbles floating at three depths; they pop on the beat).
- Keys: space play · 1–9, 0 material · R shuffle plate · G generate look · C new colourway · H hide UI · F fullscreen · drag on the plate to bow it.

## Folder map
- `send-return.html` — the built app.
- `src/` — the source in parts; `./build.sh` concatenates them (order matters) into `send-return.html`. Edit `src/`, not the built file.
  `03m-matcap.js` holds the embedded Blender texture atlas (base64).
- `blender/` — `bake_matcaps.py` renders the material atlas with Cycles (Blender 4.5): `blender -b -P blender/bake_matcaps.py` (about 2 min; `QUICK=1` for a 3-tile preview). Writes `atlas.jpg`; to use a new atlas, base64 it into `src/03m-matcap.js` (the file shows the format) and rebuild.
- `tools/` — checks. `npm install` once (jsdom), then `tools/run-checks.sh` rebuilds and runs: syntax check, shader extraction, real GLSL compile/link (**macOS only**, uses OpenGL.framework), a uniform cross-check, and the UI/logic/audio tests.
  `tools/gl_render.py` renders the real shaders headlessly to PNG from a small JSON spec (macOS; run `node tools/dump-shaders.js` and `node tools/gen-state.js` first). This is how the materials were judged.
- `proto/` — JS mirrors used to design the materials before porting them to GLSL (several are superseded; kept for reference). `atlas.rgb` is the decoded atlas they sample.

## Notes
- After editing any shader, run `tools/run-checks.sh` (on macOS) — a mistake in GLSL fails at page load in the browser and the jsdom tests cannot see it.
- Audio is decoded to memory and played through the Web Audio graph. If the browser holds the audio until a click, the page says so ("press play to start the audio").
