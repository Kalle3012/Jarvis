#!/usr/bin/env bash
# Rendert alle Videos einer Woche und prüft jedes Video:
#   Erklär-Videos (Spec mit "studio": 2): Stimme, Aussprache (Spracherkennung), Lautheit (-14 LUFS).
#   Bau-Videos (content/WOCHE/bau-*.json mit "studio": "bau"): ohne Stimme, Musik + Baustellen-Geräusche.
# Jedes Video muss mindestens 60 Sekunden lang sein, sonst schlägt das Skript fehl.
# Aufruf: studio/render-woche.sh woche-02 [nur-diese-datei.json ...]
#         BAU_WORKERS=4 studio/render-woche.sh ...   (parallele Browser-Seiten für Bau-Videos, Standard 4)
set -uo pipefail
cd "$(dirname "$0")/.."
WEEK="${1:?Woche angeben, z. B. woche-02}"; shift || true
MIN_SEK=60
mkdir -p "output/$WEEK"
if [ $# -gt 0 ]; then
  SPECS="$*"
else
  SPECS="$(grep -l '"studio": 2' content/$WEEK/[0-9]*.json 2>/dev/null) $(grep -l '"studio": "bau"' content/$WEEK/bau-*.json 2>/dev/null)"
fi
# Stimme nur einrichten, wenn Erklär-Videos dabei sind
if grep -lq '"studio": 2' $SPECS 2>/dev/null; then
  python3 -c "import piper_tts, onnx, sherpa_onnx" 2>/dev/null || pip install -q -r studio/requirements.txt
  studio/setup-stimme.sh || { echo "Sprecher-Stimme konnte nicht eingerichtet werden"; exit 1; }
fi
FAIL=0
for s in $SPECS; do
  b=$(basename "$s" .json)
  echo "== $b"
  if grep -q '"studio": "bau"' "$s"; then
    if ! node studio/render-bau.js "$s" "output/$WEEK/$b.mp4" --workers "${BAU_WORKERS:-4}" > "output/$WEEK/$b.render.log" 2>&1; then
      echo "   RENDER-FEHLER:"; tail -5 "output/$WEEK/$b.render.log"; FAIL=1; continue
    fi
    tail -1 "output/$WEEK/$b.render.log"
  else
    if ! node studio/render.js "$s" "output/$WEEK/$b.mp4" > "output/$WEEK/$b.render.log" 2>&1; then
      echo "   RENDER-FEHLER:"; tail -5 "output/$WEEK/$b.render.log"; FAIL=1; continue
    fi
    tail -1 "output/$WEEK/$b.render.log"
    if ! python3 -W ignore studio/check.py "$s" --video "output/$WEEK/$b.mp4" > "output/$WEEK/$b.check.log" 2>&1; then
      echo "   AUSSPRACHE PRÜFEN:"; grep -E '^!!|Abweichungen' "output/$WEEK/$b.check.log" | head -8; FAIL=1
    fi
    tail -1 "output/$WEEK/$b.check.log"
  fi
  d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "output/$WEEK/$b.mp4" 2>/dev/null || echo 0)
  if awk -v d="$d" -v m="$MIN_SEK" 'BEGIN { exit !(d < m) }'; then
    echo "   ZU KURZ: ${d} s (mindestens ${MIN_SEK} s). Mehr Inhalt ergänzen (Beispiel, Irrtum, Studie), nicht strecken."; FAIL=1
  fi
done
echo "Fertig: $(ls output/$WEEK/*.mp4 2>/dev/null | wc -l) Videos in output/$WEEK"
exit $FAIL
