#!/usr/bin/env python3
"""Aussprache-Probe: spricht jeden Satz mehrmals und zeigt, wie gut die
Spracherkennung ihn versteht (Wortfehler in % je Durchgang).

Nutzen, wenn check.py bei einem Abschnitt "!!" meldet: zwei, drei Varianten
des Satzes testen und die nehmen, die überall 0 % hat.

  python3 studio/probe.py "Fang winzig an." "Fang ganz klein an."
  python3 studio/probe.py --runs 6 "Das ist ein {Mythos|Mütos}."

Schreibweise wie im Sprechtext der Specs: {Anzeige|Aussprache} ist erlaubt.
Lexikon-Einträge (LEXIKON_QWEN in voice.py) werden automatisch angewendet.
Sprecher B spricht alle Sätze und Durchgänge gebündelt (ein Lauf, verschiedene Seeds).
"""
import argparse
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import voice  # noqa: E402


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("saetze", nargs="+", help="Sätze in Anführungszeichen")
    ap.add_argument("--runs", type=int, default=4, help="Durchgänge je Satz (Standard 4)")
    a = ap.parse_args()
    chk, rec = voice._asr()
    runs = max(1, a.runs)
    if voice.BACKEND == "qwen":   # alles in einem Lauf: Durchgang k = Seed k
        res = voice.synth_many([(say, k + 1) for k in range(runs) for say in a.saetze])
        takes = {say: [res[k * len(a.saetze) + i] for k in range(runs)] for i, say in enumerate(a.saetze)}
    for say in a.saetze:
        werte, heard = [], ""
        for k in range(runs):
            audio, sr, _words, _info = takes[say][k] if voice.BACKEND == "qwen" else voice.synth(say)
            audio = (np.clip(audio, -1, 1) * 32767).astype("<i2").astype(np.float32) / 32767
            heard = chk.hoeren(rec, chk.to16k(audio, sr))
            wer, _diffs = chk.vergleich(say, heard)
            werte.append(round(wer * 100))
        gut = sum(1 for w in werte if w == 0)
        print(f"{gut}/{len(werte)} fehlerfrei  {werte}  | {say}\n    zuletzt gehört: {heard}")


if __name__ == "__main__":
    main()
