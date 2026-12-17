#!/usr/bin/env bash
# Rendert alle Videos einer Woche parallel.
# Aufruf: scripts/render-woche.sh woche-01 [parallel=3]
set -euo pipefail
cd "$(dirname "$0")/.."
WEEK="${1:-woche-01}"; PAR="${2:-3}"
mkdir -p "output/$WEEK"
ls content/$WEEK/[0-9]*.json | xargs -P "$PAR" -I{} sh -c 'b=$(basename {} .json); node engine/render.js {} output/'"$WEEK"'/$b.mp4 2>/dev/null'
echo "Fertig: $(ls output/$WEEK/*.mp4 | wc -l) Videos in output/$WEEK"
