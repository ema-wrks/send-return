#!/bin/sh
# Build, then check everything. Needs: node + `npm install` (jsdom) in this folder; python3. The real-GPU-compiler step runs on macOS only.
set -e
cd "$(dirname "$0")"
../build.sh
python3 -I extract-inline.py
node --check inline.js && echo "syntax ok"
node dump-shaders.js
if [ "$(uname)" = "Darwin" ]; then python3 -I glsl_validate.py; else echo "(skipping the real GLSL compiler step: macOS only)"; fi
node uniform-check.js | grep -v "unset in JS: none" || true
for t in jsdom-test gen-test audio-test; do printf "%s: " "$t"; node $t.js 2>&1 | grep -E "^(PASS|FAIL)" | awk '{c[$1]++} END{printf "PASS %d FAIL %d\n", c["PASS"], c["FAIL"]}'; done
