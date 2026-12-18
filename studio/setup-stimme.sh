#!/usr/bin/env bash
# Richtet die Sprecher-Stimme ein (einmal pro Rechner/Sitzung, danach sofort fertig):
#   - eigene Python-Umgebung ~/.venvs/qwen mit Torch + Qwen3-TTS (feste Versionen)
#   - Modelle nach ~/.cache/jarvis/qwen (feste Revisionen):
#       Qwen3-TTS-12Hz-0.6B-Base       spricht (Apache 2.0)
#       wav2vec2-large-xlsr-53-german  Wort-Zeiten für Untertitel (Apache 2.0)
# Braucht Netz zu pypi.org und huggingface.co. Dauer beim ersten Mal: ca. 3-6 Minuten, ca. 10 GB.
set -euo pipefail
cd "$(dirname "$0")"
VENV="${JARVIS_QWEN_VENV:-$HOME/.venvs/qwen}"
MODELS="${JARVIS_QWEN_MODELS:-$HOME/.cache/jarvis/qwen}"
PY="$VENV/bin/python"

if ! "$PY" -c "import qwen_tts, torch, librosa, soundfile, transformers" >/dev/null 2>&1; then
  echo "Stimme: lege Python-Umgebung an ($VENV) ..."
  python3 -m venv "$VENV"
  "$VENV/bin/pip" install -q --disable-pip-version-check -r requirements-stimme.txt
fi

"$PY" - "$MODELS" <<'PYEOF'
import os, sys
from huggingface_hub import snapshot_download
root = sys.argv[1]
os.makedirs(root, exist_ok=True)
models = [
    ("Qwen/Qwen3-TTS-12Hz-0.6B-Base", "5d83992436eae1d760afd27aff78a71d676296fc", None,
     "model.safetensors"),
    ("jonatasgrosman/wav2vec2-large-xlsr-53-german", "4b8a02957378d0f2da2ef74091156b032c485a89",
     ["*.json", "pytorch_model.bin"], "pytorch_model.bin"),
]
for repo, rev, pat, probe in models:
    d = os.path.join(root, repo.split("/")[1])
    if os.path.exists(os.path.join(d, probe)) and os.path.exists(os.path.join(d, "config.json")):
        continue
    print("Stimme: lade", repo, "...", flush=True)
    snapshot_download(repo, revision=rev, local_dir=d, allow_patterns=pat)
PYEOF

echo "Stimme bereit."
