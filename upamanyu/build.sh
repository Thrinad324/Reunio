#!/bin/sh
# Rebuild the film. Needs the Lemo-Opuscar library (LIB) and ffmpeg 7+.
set -e
HERE=$(cd "$(dirname "$0")" && pwd); LIB=${LIB:-$HOME/lemo-opuscar}; export LIB PATH="$LIB/.venv/bin:$PATH"; mkdir -p "$HERE/out"; cd "$LIB"
node core/render/events.mjs "$HERE" --size 1080x1920
node core/render/video.mjs "$HERE" --fps 24 --size 1080x1920 --out "$HERE/out/video.mp4"
python "$HERE/mix.py"
sh core/render/mux.sh "$HERE/out/video.mp4" "$HERE/out/mix.wav" "$HERE/upamanyu.mp4" 24 0
