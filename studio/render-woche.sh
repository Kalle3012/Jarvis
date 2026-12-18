#!/usr/bin/env bash
# Rendert alle Studio-Videos einer Woche (mit Stimme) und prüft jedes Video:
# Aussprache (Spracherkennung), Lautheit (-14 LUFS), Länge.
# Aufruf: studio/render-woche.sh woche-02 [nur-diese-datei.json ...]
set -uo pipefail
cd "$(dirname "$0")/.."
WEEK="${1:?Woche angeben, z. B. woche-02}"; shift || true
python3 -c "import piper_tts, onnx, sherpa_onnx" 2>/dev/null || pip install -q -r studio/requirements.txt
studio/setup-stimme.sh || { echo "Sprecher-Stimme konnte nicht eingerichtet werden"; exit 1; }
mkdir -p "output/$WEEK"
if [ $# -gt 0 ]; then SPECS="$*"; else SPECS=$(grep -l '"studio": 2' content/$WEEK/[0-9]*.json); fi
FAIL=0
for s in $SPECS; do
  b=$(basename "$s" .json)
  echo "== $b"
  if ! node studio/render.js "$s" "output/$WEEK/$b.mp4" > "output/$WEEK/$b.render.log" 2>&1; then
    echo "   RENDER-FEHLER:"; tail -5 "output/$WEEK/$b.render.log"; FAIL=1; continue
  fi
  tail -1 "output/$WEEK/$b.render.log"
  if ! python3 -W ignore studio/check.py "$s" --video "output/$WEEK/$b.mp4" > "output/$WEEK/$b.check.log" 2>&1; then
    echo "   AUSSPRACHE PRÜFEN:"; grep -E '^!!|Abweichungen' "output/$WEEK/$b.check.log" | head -8; FAIL=1
  fi
  tail -1 "output/$WEEK/$b.check.log"
done
echo "Fertig: $(ls output/$WEEK/*.mp4 2>/dev/null | wc -l) Videos in output/$WEEK"
exit $FAIL
