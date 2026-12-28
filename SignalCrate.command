#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
if ! command -v node >/dev/null; then
  echo "SignalCrate needs Node.js 24 or newer. Install it from https://nodejs.org/"
  exit 1
fi
# Reopening the launcher should never ask for a folder and then fail on a busy port.
if curl -fsSI --noproxy '*' --max-time 2 http://127.0.0.1:4187/ 2>/dev/null | grep -iq '^X-SignalCrate-Launcher: ready'; then
  echo "SignalCrate is already running. Choose the folder in Add music."
  open "http://127.0.0.1:4187/?add=folder"
  exit 0
fi
if [ "$#" -eq 0 ]; then
  music_folder="$(osascript -e 'POSIX path of (choose folder with prompt "Choose a mounted music folder for SignalCrate")')" || exit 0
  set -- "$music_folder"
fi
if [ ! -d "$1" ]; then
  echo "Mount the network share in Finder and choose a music folder."
  exit 1
fi
if [ ! -f dist/index.html ]; then
  echo "Building the player for the first time…"
  npm ci && npm run build
fi
node local.mjs "$@" | while IFS= read -r line; do
  case "$line" in
    http://127.0.0.1:4187/*) open "$line" ;;
    *) printf '%s\n' "$line" ;;
  esac
done
