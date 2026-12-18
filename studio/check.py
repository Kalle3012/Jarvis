#!/usr/bin/env python3
"""Qualitätskontrolle der Stimme: Eine Spracherkennung (Whisper, lokal und
kostenlos über sherpa-onnx) hört jeden Sprech-Abschnitt ab und vergleicht das
Gehörte mit dem Skript. Unklar ausgesprochene Wörter fallen so automatisch auf.

Aufruf:
  python3 studio/check.py content/woche-01/01-zinseszins.json
  python3 studio/check.py spec.json --video output/woche-01/01-zinseszins.mp4   (zusätzlich: fertige Mischung mit Musik)

Ergebnis: Wortfehlerrate pro Abschnitt, abweichende Wörter, Exit-Code 1 bei Problemen.
Das Modell (ca. 380 MB) wird beim ersten Aufruf von GitHub geladen.
"""
import argparse
import difflib
import json
import os
import re
import subprocess
import sys
import tarfile
import urllib.request

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import voice  # noqa: E402

ASR_NAME = "sherpa-onnx-whisper-small"
ASR_URL = f"https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/{ASR_NAME}.tar.bz2"
ASR_DIR = os.path.join(voice.CACHE, "asr", ASR_NAME)
LIMIT = 0.12   # mehr als 12 % falsche Wörter in einem Abschnitt = prüfen
# Gleich klingende Wörter (die Erkennung kann sie nicht unterscheiden)
GLEICH = {"stadt": "statt", "folgt": "folg", "fotoecht": "foto echt", "ka": "k", "kai": "ki", "k.i": "ki", "k.i.": "ki"}
# Seltene Wörter, deren Lautschrift geprüft ist, die Whisper aber oft nicht kennt
SCHWER = {"zinseszins", "zinseszinseffekt", "sparerpauschbetrag", "freistellungsauftrag", "feynman", "karpicke", "roediger",
          "tversky", "kahneman", "msci"}


def asr_bereit():
    enc = os.path.join(ASR_DIR, "small-encoder.int8.onnx")
    if not os.path.exists(enc):
        os.makedirs(os.path.dirname(ASR_DIR), exist_ok=True)
        tmp = ASR_DIR + ".tar.bz2"
        print("Lade Spracherkennung (einmalig) ...", file=sys.stderr)
        urllib.request.urlretrieve(ASR_URL, tmp)
        with tarfile.open(tmp, "r:bz2") as tf:
            for m in tf.getmembers():
                if not (m.isfile() or m.isdir()) or m.name.startswith("/") or ".." in m.name:
                    raise RuntimeError("Unerwarteter Inhalt im Archiv: " + m.name)
            tf.extractall(os.path.dirname(ASR_DIR))
        os.remove(tmp)
    import sherpa_onnx
    return sherpa_onnx.OfflineRecognizer.from_whisper(
        encoder=enc, decoder=os.path.join(ASR_DIR, "small-decoder.int8.onnx"),
        tokens=os.path.join(ASR_DIR, "small-tokens.txt"), language="de", task="transcribe", num_threads=4)


def to16k(audio, sr):
    if sr == 16000:
        return audio.astype(np.float32)
    n = int(len(audio) * 16000 / sr)
    x = np.linspace(0, len(audio) - 1, n)
    return np.interp(x, np.arange(len(audio)), audio).astype(np.float32)


def hoeren(rec, audio16):
    s = rec.create_stream()
    pad = np.zeros(int(0.3 * 16000), np.float32)
    s.accept_waveform(16000, np.concatenate([pad, audio16, pad]))
    rec.decode_stream(s)
    return s.result.text.strip()


def woerter(text):
    """Vergleichbare Wortliste: klein, ohne Satzzeichen, Zahlen als Wörter."""
    text = re.sub(r"\{([^|{}]*)\|[^{}]*\}", r"\1", text)      # Anzeige-Form nehmen
    text = text.replace("€", " Euro ").replace("%", " Prozent ")
    text = re.sub(r"(\d)\s*[–-]\s*(\d)", r"\1 bis \2", text)   # "2–3" spricht die Stimme "zwei bis drei"
    out = []
    for tok in re.split(r"[\s\-–/]+", text):
        core = tok.strip(".,;:!?\"„“”'()…«»")
        if not core:
            continue
        z = voice.zahl_text(core)
        w = (z if z is not None else core).lower()
        w = GLEICH.get(w, w)
        out.extend(x for x in re.split(r"\s+", w) if x)
    return out


def _aehnlich(x, y, grenze):
    return difflib.SequenceMatcher(a=x, b=y, autojunk=False).ratio() >= grenze


def vergleich(soll, ist):
    """Wortfehlerrate. Kleine Schreibunterschiede (sparst/sparsst, foto echt/fotoecht)
    zählen nicht, deutlich anders Gehörtes schon (zinseszins/zinn wissins)."""
    a, b = woerter(soll), woerter(ist)
    sm = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
    fehler, diffs = 0, []
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        if op == "equal":
            continue
        A, B = a[i1:i2], b[j1:j2]
        if op == "replace":
            if len(A) == len(B) and all(_aehnlich(x, y, 0.8) for x, y in zip(A, B)):
                continue
            if _aehnlich("".join(A), "".join(B), 0.85):
                continue
            if set(A) <= SCHWER and "".join(B)[:4] == "".join(A)[:4]:
                diffs.append(f"({' '.join(A)} → {' '.join(B)}: seltenes Wort, Lautschrift geprüft)")
                continue
        fehler += max(len(A), len(B))
        diffs.append(f"{' '.join(A) or '∅'} → {' '.join(B) or '∅'}")
    return fehler / max(1, len(a)), diffs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("spec")
    ap.add_argument("--video", help="fertiges Video zusätzlich prüfen (Stimme unter Musik)")
    a = ap.parse_args()
    spec = json.load(open(a.spec, encoding="utf-8"))
    rec = asr_bereit()
    opts = spec.get("voice", {})
    probleme, gesamt_f, gesamt_w = [], 0, 0
    for si, sc in enumerate(spec["scenes"]):
        for gi, sg in enumerate(voice.segmente(sc)):
            audio, sr, _, _ = voice.synth_cached(sg["t"], dict(opts, **sg.get("voice", {})))
            gehoert = hoeren(rec, to16k(audio, sr))
            wer, diffs = vergleich(sg["t"], gehoert)
            n = len(woerter(sg["t"]))
            gesamt_f += wer * n
            gesamt_w += n
            mark = "OK " if wer <= LIMIT else "!! "
            print(f"{mark}Szene {si + 1}.{gi}: {wer * 100:4.0f} %  | gehört: {gehoert}")
            if diffs:
                print("      Abweichungen: " + " | ".join(diffs))
            if wer > LIMIT:
                probleme.append((si + 1, gi, diffs))
    res = {"wortfehler_prozent": round(100 * gesamt_f / max(1, gesamt_w), 1), "abschnitte_pruefen": len(probleme)}
    if a.video:
        # Ganze Mischung in Stücken abhören (Whisper-Fenster max. 30 s). Beginnt ein Stück mitten im Satz,
        # antwortet Whisper manchmal nur "[Musik]". Darum mehrere Stück-Längen probieren und die beste nehmen.
        wav = subprocess.run(["ffmpeg", "-v", "error", "-i", a.video, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
                             capture_output=True, check=True).stdout
        x = np.frombuffer(wav, dtype=np.float32)
        timing_text = " ".join(sg["t"] for sc in spec["scenes"] for sg in voice.segmente(sc))
        best = None
        for sek in (25, 20, 15):
            step = sek * 16000
            teile = [hoeren(rec, x[i:i + step]) for i in range(0, len(x), step)]
            wer, diffs = vergleich(timing_text, " ".join(teile))
            if best is None or wer < best[0]:
                best = (wer, diffs)
            if wer <= 0.05:
                break
        wer, diffs = best
        res["mischung_wortfehler_prozent"] = round(wer * 100, 1)
        mark = "OK " if wer <= LIMIT else "!! "
        print(f"{mark}Mischung (mit Musik): {wer * 100:.1f} % Wortfehler")
        if diffs:
            print("      Abweichungen: " + " | ".join(diffs[:20]))
        if wer > LIMIT:
            probleme.append(("Mischung", 0, diffs))
    print(json.dumps(res, ensure_ascii=False))
    sys.exit(1 if probleme else 0)


if __name__ == "__main__":
    main()
