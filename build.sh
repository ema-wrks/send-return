#!/bin/sh
# Rebuilds send-return.html from src/. The order matters (shader parts, then the renderer, audio, UI, generator, main loop).
cd "$(dirname "$0")/src" && cat 01-head.html 02-state.js 03a-shaders.js 03m-matcap.js 03b-materials.js 03c-post.js 04-render.js 05-audio.js 05b-video.js 06-ui.js 06b-generate.js 07-main.js > ../send-return.html && cp ../send-return.html ../index.html && echo "built send-return.html (+ index.html for GitHub Pages)"
