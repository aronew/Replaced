#!/usr/bin/env bash
# Build one painted room as a standalone artifact page in dist-room/ (opens straight into the room).
# Usage: tools/build-room-artifact.sh [roomId=test]
set -euo pipefail
room="${1:-test}"
cd "$(dirname "$0")/.."
VITE_ROOM="$room" npx vite build --mode artifact --base ./ --outDir dist-room-build --emptyOutDir
python3 tools/pack-artifact.py dist-room-build dist-room "chars,hdri,models/service_pistol,rooms/$room"
rm -rf dist-room-build
python3 - "$room" <<'EOF'
import re, sys
room = sys.argv[1]
p = 'dist-room/index.html'
s = open(p).read()
s = re.sub(r'<title>.*?</title>', f'<title>HOLLOW SIGNAL · Painted Room ({room})</title>', s, flags=re.S)
desc = ('A playable test room for HOLLOW SIGNAL, a 2.5D cyberpunk side-scroller in three.js. The whole environment is one '
        'long painted strip projected onto a simple collision blockout, so the street looks like concept art yet has real '
        'parallax, reflections and platforms. A locked-down night street with an armoured truck, barriers, a loading dock '
        'and a catwalk, with enemies to fight using sword, fists and pistol.')
s = re.sub(r'<meta name="claude:search" content="[^"]*"', f'<meta name="claude:search" content="{desc}"', s)
open(p, 'w').write(s)
EOF
echo "built dist-room/ for room '$room'"
