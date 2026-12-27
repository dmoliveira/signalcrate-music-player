#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
if ! command -v node >/dev/null; then
  echo "SignalCrate needs Node.js 24 or newer. Install it from https://nodejs.org/"
  exit 1
fi
if [ "$#" -gt 0 ]; then
  music_folder="$1"
else
  music_folder="$(osascript -e 'POSIX path of (choose folder with prompt "Choose a mounted music folder for SignalCrate")')"
fi
if [ ! -d "$music_folder" ]; then
  echo "Mount the network share in Finder and choose a music folder."
  exit 1
fi
if [ ! -f dist/index.html ]; then
  echo "Building the player for the first time…"
  npm ci && npm run build
fi
node local.mjs "$music_folder" | while IFS= read -r line; do
  case "$line" in
    http://127.0.0.1:4187/*) open "$line" ;;
    *) printf '%s\n' "$line" ;;
  esac
done
