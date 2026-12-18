#!/usr/bin/env python3
"""Sprecher-Stimme mit Qwen3-TTS (Apache 2.0) und wortgenauen Zeiten.

Läuft in einer eigenen Python-Umgebung (Torch), die studio/setup-stimme.sh
anlegt. voice.py ruft das Skript auf, das Studio selbst braucht kein Torch.

  1. Qwen3-TTS-12Hz-0.6B-Base spricht den Text mit der Stimme aus
     studio/stimme/sprecher-b.wav (Stimm-Klon, immer derselbe Sprecher).
  2. Ein deutsches wav2vec2-Modell (CTC, Apache 2.0) legt die bekannten
     Wörter per erzwungener Ausrichtung (Viterbi) auf das Audio. So sitzen
     Untertitel und Animationen auf dem gesprochenen Wort (±20 ms).

Eingabe (JSON-Datei): {"out_dir": "...", "jobs": [{"id": "...", "text": "...",
  "words": ["...", ...], "seed": 1}]}
  text  = was gesprochen wird (Satzzeichen erlaubt)
  words = dieselben Wörter als Liste, in der Reihenfolge des Textes
Ausgabe je Job: <id>.wav (24 kHz, mono) und <id>.json {"spans": [[t0, t1] | null, ...], "dur": s}
"""
import json
import os
import re
import sys
import time
import unicodedata

import numpy as np
import soundfile as sf
import torch

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.expanduser(os.environ.get("JARVIS_QWEN_MODELS", "~/.cache/jarvis/qwen"))
TTS_DIR = os.path.join(MODELS, "Qwen3-TTS-12Hz-0.6B-Base")
ALIGN_DIR = os.path.join(MODELS, "wav2vec2-large-xlsr-53-german")
VOICE = os.environ.get("JARVIS_SPRECHER", "sprecher-b")
BATCH = int(os.environ.get("JARVIS_QWEN_BATCH", "8"))


def log(*a):
    print(*a, file=sys.stderr, flush=True)


# ---------------------------------------------------------------- Sprechen
_TTS = {}


def tts():
    if not _TTS:
        from qwen_tts import Qwen3TTSModel
        torch.set_num_threads(os.cpu_count() or 4)
        m = Qwen3TTSModel.from_pretrained(TTS_DIR, device_map="cpu", dtype=torch.bfloat16, attn_implementation="sdpa")
        with open(os.path.join(HERE, "stimme", VOICE + ".json"), encoding="utf-8") as f:
            ref = json.load(f)
        prompt = m.create_voice_clone_prompt(ref_audio=os.path.join(HERE, "stimme", VOICE + ".wav"),
                                             ref_text=ref["text"], x_vector_only_mode=False)
        _TTS.update(model=m, prompt=prompt)
    return _TTS["model"], _TTS["prompt"]


def trim(a, sr, margin=0.04):
    """Stille am Anfang und Ende entfernen (bis auf einen kleinen Rand)."""
    hop = int(sr * 0.01)
    n = len(a) // hop
    if n < 3:
        return a
    rms = np.sqrt(np.mean(a[: n * hop].reshape(n, hop) ** 2, axis=1) + 1e-12)
    thr = max(rms.max() * 0.03, 1e-4)
    idx = np.where(rms > thr)[0]
    if not len(idx):
        return a
    i0 = max(0, idx[0] * hop - int(margin * sr))
    i1 = min(len(a), (idx[-1] + 1) * hop + int(margin * sr))
    return a[i0:i1]


def level(a, target_db=-20.0):
    """Gleiche Lautstärke für alle Abschnitte (RMS der lauten Stellen)."""
    hop = 240
    n = len(a) // hop
    if n < 2:
        return a
    rms = np.sqrt(np.mean(a[: n * hop].reshape(n, hop) ** 2, axis=1) + 1e-12)
    loud = rms[rms > rms.max() * 0.1]
    cur = 20 * np.log10(np.sqrt(np.mean(loud ** 2)) + 1e-9)
    g = 10 ** ((target_db - cur) / 20)
    out = a * g
    peak = np.abs(out).max()
    return out * (0.97 / peak) if peak > 0.97 else out


# ---------------------------------------------------------------- Ausrichten
_AL = {}


def aligner():
    if not _AL:
        from transformers import Wav2Vec2ForCTC, Wav2Vec2Processor
        proc = Wav2Vec2Processor.from_pretrained(ALIGN_DIR)
        model = Wav2Vec2ForCTC.from_pretrained(ALIGN_DIR).eval()
        vocab = proc.tokenizer.get_vocab()
        _AL.update(proc=proc, model=model, vocab=vocab, blank=vocab.get("<pad>", 0), sep=vocab.get("|"))
    return _AL


def chars(word, vocab):
    w = word.lower().replace("ß", "ss")
    out = []
    for c in w:
        if c in vocab and c not in ("|", "<pad>", "<s>", "</s>", "<unk>"):
            out.append(c)
            continue
        base = "".join(x for x in unicodedata.normalize("NFKD", c) if not unicodedata.combining(x))
        out.extend(x for x in base if x in vocab and x != "|")
    return out


def viterbi(em, tokens, blank):
    """Erzwungene CTC-Ausrichtung. em: (T, C) log-Wahrscheinlichkeiten. Gibt für jedes Token (Start, Ende) in Frames."""
    T = em.shape[0]
    ext = [blank]
    for t in tokens:
        ext += [t, blank]
    L = len(ext)
    ext = np.array(ext)
    NEG = -1e30
    dp = np.full(L, NEG)
    dp[0] = em[0, ext[0]]
    if L > 1:
        dp[1] = em[0, ext[1]]
    back = np.zeros((T, L), dtype=np.int8)   # 0 = bleiben, 1 = von s-1, 2 = von s-2
    skip_ok = np.zeros(L, dtype=bool)
    skip_ok[2:] = (ext[2:] != blank) & (ext[2:] != ext[:-2])
    for t in range(1, T):
        stay = dp
        prev1 = np.concatenate([[NEG], dp[:-1]])
        prev2 = np.where(skip_ok, np.concatenate([[NEG, NEG], dp[:-2]]), NEG)
        stack = np.stack([stay, prev1, prev2])
        arg = stack.argmax(0)
        dp = stack[arg, np.arange(L)] + em[t, ext]
        back[t] = arg
    s = L - 1 if L == 1 or dp[L - 1] >= dp[L - 2] else L - 2
    path = np.empty(T, dtype=np.int32)
    s = int(s)
    for t in range(T - 1, -1, -1):
        path[t] = s
        s -= int(back[t, s])
    spans = []
    for k in range(len(tokens)):
        f = np.where(path == 2 * k + 1)[0]
        spans.append((int(f[0]), int(f[-1]) + 1) if len(f) else None)
    return spans


def align(audio, sr, words):
    al = aligner()
    import librosa
    x = librosa.resample(audio.astype(np.float32), orig_sr=sr, target_sr=16000) if sr != 16000 else audio
    inp = al["proc"](x, sampling_rate=16000, return_tensors="pt")
    with torch.inference_mode():
        logits = al["model"](inp.input_values).logits[0]
    em = torch.log_softmax(logits.float(), dim=-1).numpy()
    frame = len(x) / 16000 / em.shape[0]          # ca. 20 ms
    tokens, owner = [], []
    for wi, w in enumerate(words):
        cs = chars(w, al["vocab"])
        if not cs:
            continue
        if tokens and al["sep"] is not None:
            tokens.append(al["sep"]); owner.append(-1)
        for c in cs:
            tokens.append(al["vocab"][c]); owner.append(wi)
    spans = [None] * len(words)
    if not tokens:
        return spans
    if len(tokens) * 2 + 1 > em.shape[0] * 2:
        raise RuntimeError("Audio zu kurz für den Text – Aufnahme unvollständig")
    tsp = viterbi(em, tokens, al["blank"])
    for (sp, wi) in zip(tsp, owner):
        if wi < 0 or sp is None:
            continue
        a, b = sp[0] * frame, sp[1] * frame
        spans[wi] = [a, b] if spans[wi] is None else [min(spans[wi][0], a), max(spans[wi][1], b)]
    return [[round(s[0], 4), round(s[1], 4)] if s else None for s in spans]


# ---------------------------------------------------------------- Ablauf
def main():
    with open(sys.argv[1], encoding="utf-8") as f:
        job = json.load(f)
    out = job["out_dir"]
    os.makedirs(out, exist_ok=True)
    jobs = job["jobs"]
    model, prompt = tts()
    t0 = time.time()
    for i in range(0, len(jobs), BATCH):
        part = jobs[i:i + BATCH]
        torch.manual_seed(int(part[0].get("seed", 1)) * 1009 + i)
        # Obergrenze für die Länge (12 Codes pro Sekunde): etwa doppelt so lang wie nötig,
        # damit eine verunglückte Aufnahme nicht minutenlang weiterläuft
        limit = int(max(len(j["text"]) for j in part) * 1.8) + 48
        wavs, sr = model.generate_voice_clone(text=[j["text"] for j in part], language=["German"] * len(part),
                                              voice_clone_prompt=prompt, max_new_tokens=limit)
        for j, w in zip(part, wavs):
            a = level(trim(np.asarray(w, dtype=np.float32), sr))
            try:
                spans = align(a, sr, j["words"])
            except Exception as e:   # unbrauchbare Aufnahme: ohne Zeiten zurück, voice.py spricht sie neu
                log(f"  Stimme: Ausrichtung fehlgeschlagen ({j['id']}: {e})")
                spans = [None] * len(j["words"])
            sf.write(os.path.join(out, j["id"] + ".wav"), a, sr, subtype="PCM_16")
            with open(os.path.join(out, j["id"] + ".json"), "w", encoding="utf-8") as f:
                json.dump({"spans": spans, "dur": round(len(a) / sr, 4), "sr": sr}, f)
        log(f"  Stimme: {min(i + BATCH, len(jobs))}/{len(jobs)} Abschnitte ({time.time() - t0:.0f} s)")


if __name__ == "__main__":
    main()
