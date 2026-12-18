#!/usr/bin/env python3
"""Sprecher-Stimme für das Studio: Text -> Sprache mit exakten Wort-Zeiten.

Standard (seit 18.12.2026): "Sprecher B", eine natürliche deutsche Männerstimme
aus Qwen3-TTS (Apache 2.0, kostenlos, lokal). Die Arbeit macht qwen_stimme.py
in einer eigenen Python-Umgebung (einrichten: studio/setup-stimme.sh). Wort-Zeiten
kommen dort aus einer erzwungenen Ausrichtung (wav2vec2, deutsch).
Alle Abschnitte eines Videos werden gebündelt gesprochen; jeder wird von der
Spracherkennung abgehört und bei Fehlern neu gesprochen.

Alte Stimme (nur noch auf Wunsch, JARVIS_VOICE=piper): Piper "Thorsten" (CC0).
Dort kommen die Wort-Zeiten direkt aus den Laut-Dauern des Modells (VITS-Knoten "/Ceil").

Schreibweise im Sprechtext ("say"):
  - Zahlen ganz normal: "100 €", "7 %", "1.000", "0,3 %", "2006"
    -> gesprochen als Wörter, angezeigt als Ziffern
  - {Anzeige|Gesprochen} für alles Besondere, z. B. {ETF|E T F},
    {116 116|eins eins sechs, eins eins sechs}, {Feynman|Feinmen}
  - {Anzeige|} wird nur angezeigt, {|Gesprochen} nur gesprochen
  - Häufige Problemwörter korrigiert das Aussprache-Lexikon unten automatisch.

Aufruf (für Tests):
  python3 studio/voice.py --say "Beide sparen 100 € im Monat." --out test.wav
  python3 studio/voice.py --spec content/woche-01/01-zinseszins.json --out-dir /tmp/x
"""
import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import tarfile
import urllib.request
import warnings
import wave

import numpy as np

warnings.filterwarnings("ignore", category=DeprecationWarning)

CACHE = os.path.expanduser(os.environ.get("JARVIS_CACHE", "~/.cache/jarvis"))
MODEL_NAME = "vits-piper-de_DE-thorsten-high"
MODEL_URL = f"https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/{MODEL_NAME}.tar.bz2"
MODEL_DIR = os.path.join(CACHE, "tts", MODEL_NAME)
ALIGN_MODEL = os.path.join(MODEL_DIR, "thorsten-align.onnx")
VOICE_VERSION = "v2"  # bei Änderungen an Lexikon/Zahlen hochzählen -> Cache neu

# Welche Stimme: "qwen" = Sprecher B (Standard), "piper" = alte Thorsten-Stimme
BACKEND = os.environ.get("JARVIS_VOICE", "qwen")
QWEN_PY = os.path.expanduser(os.environ.get("JARVIS_QWEN_PY", "~/.venvs/qwen/bin/python"))
QWEN_MODELS = os.path.expanduser(os.environ.get("JARVIS_QWEN_MODELS", "~/.cache/jarvis/qwen"))
SPRECHER = os.environ.get("JARVIS_SPRECHER", "sprecher-b")
QWEN_ID = "qwen3-tts-0.6b-" + SPRECHER
QWEN_ROUNDS = int(os.environ.get("JARVIS_VOICE_ROUNDS", "4"))   # 1 Aufnahme + bis zu 3 Neuversuche je Abschnitt
# Qwen spricht deutsche und englische Wörter (iPhone, WhatsApp, Feynman …) selbst richtig.
# Hier nur, was es sonst falsch liest (mit studio/probe.py prüfen).
LEXIKON_QWEN = {"MSCI": "M S C I"}

# Standard-Sprechweise der alten Stimme (zügig, aber deutlich)
DEFAULTS = {"length_scale": 0.9, "noise_scale": 0.667, "noise_w_scale": 0.8}
CHUNK_PAUSE = 0.12   # Pause zwischen zwei Sätzen innerhalb eines Abschnitts (s)

# ---------------------------------------------------------------------------
# Aussprache-Lexikon: Wörter, die espeak (die Laut-Regeln von Piper) falsch
# betont oder falsch liest. Schlüssel = Wort wie im Text (ohne Satzzeichen),
# Wert = Schreibweise, die richtig klingt. Geprüft mit phonemize().
LEXIKON = {
    "Zinseszins": "Zinses-Zinns", "Zinseszinseffekt": "Zinses-Zinns-Effekt",
    "Aktie": "Akzie", "Aktien": "Akzien", "Aktien-ETF": "Akzien E T F",
    "Dividenden": "Divi-Denden", "Dividende": "Divi-Dende",
    "Kapitalerträge": "Kapital-Erträge", "Kapitalerträgen": "Kapital-Erträgen",
    "Ankereffekt": "Anker-Effekt", "Sparplan": "Spar-Plan", "Sparplans": "Spar-Plans",
    "Akkuschutz": "Akku-Schutz", "Lithium": "Lietium", "Lithium-Akkus": "Lietium-Akkus",
    "Sperr-Notruf": "Sperr-Not-Ruf", "Notruf": "Not-Ruf", "Ladekabel": "Lade-Kabel",
    "Girokonto": "Schiro-Konto", "Girokonten": "Schiro-Konten",
    "Tagesgeld": "Tages-Geld", "Tagesgeldkonto": "Tages-Geld-Konto",
    "Sparerpauschbetrag": "Sparer-Pauschbetrag", "Notgroschen": "Not-Groschen",
    "Kursgewinne": "Kurs-Gewinne", "Smartphone": "Smartfon", "Laptop": "Läptop",
    "ETF": "E T F", "ETFs": "E T Fs", "KI": "Ka I", "KI-Bild": "Ka I Bild",
    "KI-Bilder": "Ka I Bilder", "SMS": "Es Em Es", "App": "Äpp", "Apps": "Äpps",
    "iPhone": "Ei-Fon", "Android": "Ändreut", "WhatsApp": "Wotsäpp",
    "Feynman": "Feinmen", "Feynman-Methode": "Feinmen-Methode",
    "Tversky": "Twerski", "Kahneman": "Kahnemann", "Karpicke": "Karpicki",
    "MSCI": "Em Es Zeh I", "World": "Wörld", "Google": "Gugel", "Lens": "Lenns",
    "Freistellungsauftrag": "Freistellungs-Auftrag",
    "Freistellungsauftrags": "Freistellungs-Auftrags",
    "Online-Banking": "Onlein-Bänking", "Banking-App": "Bänking-Äpp",
    "Mythos": "Mütos", "Mythen": "Müten", "Fake": "Fejk", "Fake-SMS": "Fejk Es Em Es", "Checks": "Tschecks", "Check": "Tscheck", "UNO": "Uno", "Website": "Webseite", "Richard": "Richard",
}

# ---------------------------------------------------------------------------
# Zahlen -> deutsche Wörter (ohne Zusatzpakete)
_EINS = ["null", "eins", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun",
         "zehn", "elf", "zwölf", "dreizehn", "vierzehn", "fünfzehn", "sechzehn", "siebzehn",
         "achtzehn", "neunzehn"]
_ZEHN = ["", "", "zwanzig", "dreißig", "vierzig", "fünfzig", "sechzig", "siebzig", "achtzig", "neunzig"]


def _unter_tausend(n):
    if n < 20:
        return _EINS[n]
    if n < 100:
        e, z = n % 10, n // 10
        if e == 0:
            return _ZEHN[z]
        return ("ein" if e == 1 else _EINS[e]) + "und" + _ZEHN[z]
    h, r = divmod(n, 100)
    kopf = "hundert" if h == 1 else _EINS[h] + "hundert"
    return kopf + (_unter_tausend(r) if r else "")


def zahl_wort(n):
    """Ganze Zahl als deutsches Zahlwort (wie gesprochen, "hundert" statt "einhundert")."""
    if n < 0:
        return "minus " + zahl_wort(-n)
    if n < 1000:
        return _unter_tausend(n)
    words = []
    for wert, ein, mehr in ((10**9, "eine Milliarde", "Milliarden"), (10**6, "eine Million", "Millionen")):
        if n >= wert:
            k, n = divmod(n, wert)
            words.append(ein if k == 1 else zahl_wort(k) + " " + mehr)
    rest = ""
    if n >= 1000:
        k, n = divmod(n, 1000)
        rest = ("" if k == 1 else _unter_tausend(k)) + "tausend"
    if n:
        rest += _unter_tausend(n)
    if rest:
        words.append(rest)
    return " ".join(words)


def jahr_wort(n):
    if 1100 <= n <= 1999:
        h, r = divmod(n, 100)
        return _unter_tausend(h) + "hundert" + (_unter_tausend(r) if r else "")
    return zahl_wort(n)


_NUM = re.compile(r"^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?$")


def zahl_text(s):
    """'272.000' -> zweihundertzweiundsiebzigtausend, '0,3' -> null Komma drei,
    '1965' -> neunzehnhundertfünfundsechzig. None, wenn keine Zahl."""
    m = _NUM.match(s)
    if not m:
        return None
    ganz, dez = m.group(1), m.group(2)
    if "." not in ganz and dez is None and len(ganz) == 4 and 1100 <= int(ganz) <= 2099:
        return jahr_wort(int(ganz))
    w = zahl_wort(int(ganz.replace(".", "")))
    if dez is not None:
        w += " Komma " + " ".join(_EINS[int(c)] for c in dez)
    return w


SYMBOLE = {"€": "Euro", "%": "Prozent", "&": "und", "+": "plus", "×": "mal", "=": "gleich", "/": "pro"}


def sprich_wort(core, lex=None):
    """Ein Wort ohne Satzzeichen in Sprechform bringen."""
    lex = aktives_lexikon() if lex is None else lex
    if core in lex:
        return lex[core]
    if "-" in core.strip("-") and not re.match(r"^\d", core):
        teile = core.split("-")
        neu = [lex.get(t, t) for t in teile]
        if neu != teile:      # z. B. KI-Hinweise -> Ka I-Hinweise, Fake-SMS -> Fejk-Es Em Es
            return "-".join(neu)
    if core in SYMBOLE:
        return SYMBOLE[core]
    z = zahl_text(core)
    if z is not None:
        return z
    m = re.match(r"^(\d+)×$", core)           # 4× -> viermal
    if m:
        return zahl_wort(int(m.group(1))) + "mal"
    m = re.match(r"^(\d+)[–-](\d+)$", core)   # 20–80 -> zwanzig bis achtzig
    if m:
        return zahl_text(m.group(1)) + " bis " + zahl_text(m.group(2))
    m = re.match(r"^(\d[\d.,]*)(€|%)$", core)  # 100€ -> hundert Euro
    if m and zahl_text(m.group(1)):
        return zahl_text(m.group(1)) + " " + SYMBOLE[m.group(2)]
    m = re.match(r"^(\d+)-(\w+)$", core)       # 0-%-Konto, 2-Minuten
    if m:
        return zahl_wort(int(m.group(1))) + "-" + m.group(2)
    return core


_PUNCT_L = "„“\"'‚‘(«»"
_PUNCT_R = "„“\"'‚‘)«».,;:!?…"


def aktives_lexikon():
    return LEXIKON_QWEN if BACKEND == "qwen" else LEXIKON


def tokenisieren(say):
    """Zerlegt den Sprechtext in Einheiten: [{"show": Anzeige, "speak": Sprechtext}]."""
    units = []
    pos = 0
    for m in re.finditer(r"\{([^|{}]*)\|([^{}]*)\}|(\S+)", say):
        if m.group(3) is None:
            units.append({"show": m.group(1).strip(), "speak": m.group(2).strip()})
            continue
        tok = m.group(3)
        core = tok.strip(_PUNCT_L).rstrip(_PUNCT_R)
        if not core:                       # reines Satzzeichen, z. B. "–"
            units.append({"show": tok, "speak": "," if tok in "–—-" else tok})
            continue
        i = tok.index(core)
        pre, post = tok[:i], tok[i + len(core):]
        units.append({"show": tok, "speak": pre + sprich_wort(core) + post})
    # "eins Euro" -> "ein Euro" (vor einem Nomen heißt es "ein")
    for a, b in zip(units, units[1:]):
        if re.fullmatch(r"eins", a["speak"]) and b["speak"][:1].isupper():
            a["speak"] = "ein"
    return units


# ---------------------------------------------------------------------------
# Modell

def _log(*a):
    print(*a, file=sys.stderr)


def modell_bereit():
    """Lädt das Stimm-Modell (einmalig) und baut die Variante mit Laut-Dauern."""
    if os.path.exists(ALIGN_MODEL) and os.path.exists(ALIGN_MODEL + ".json"):
        return ALIGN_MODEL
    os.makedirs(os.path.dirname(MODEL_DIR), exist_ok=True)
    base = os.path.join(MODEL_DIR, "de_DE-thorsten-high.onnx")
    if not os.path.exists(base):
        tmp = os.path.join(os.path.dirname(MODEL_DIR), MODEL_NAME + ".tar.bz2")
        _log(f"Lade Stimm-Modell (einmalig, ca. 110 MB) von GitHub ...")
        urllib.request.urlretrieve(MODEL_URL, tmp)
        with tarfile.open(tmp, "r:bz2") as tf:
            for mem in tf.getmembers():   # nur normale Dateien innerhalb des Ziels
                if not (mem.isfile() or mem.isdir()) or mem.name.startswith("/") or ".." in mem.name:
                    raise RuntimeError("Unerwarteter Inhalt im Modell-Archiv: " + mem.name)
            tf.extractall(os.path.dirname(MODEL_DIR))
        os.remove(tmp)
    import onnx
    from onnx import TensorProto, helper
    m = onnx.load(base)
    names = {o.name for o in m.graph.output}
    if "/Ceil_output_0" not in names:
        if not any("/Ceil_output_0" in n.output for n in m.graph.node):
            raise RuntimeError("Stimm-Modell hat keinen Dauer-Knoten /Ceil – Modell-Version prüfen.")
        m.graph.output.append(helper.make_tensor_value_info("/Ceil_output_0", TensorProto.FLOAT, None))
    onnx.save(m, ALIGN_MODEL)
    shutil.copy(base + ".json", ALIGN_MODEL + ".json")
    return ALIGN_MODEL


_VOICE = None
_PH_PUNCT = set(".,;:!?¡¿—…'\"«»()-^$")


def stimme():
    global _VOICE
    if _VOICE is None:
        from piper_tts import PiperVoice
        _VOICE = PiperVoice.load(modell_bereit())
    return _VOICE


def wort_anzahl(text):
    """Wie viele Wörter macht espeak aus diesem Text? (Wortgrenze = Leerzeichen-Laut)"""
    if not re.search(r"\w", text):
        return 0
    n = 0
    for sent in stimme().phonemize(text):
        n += len([w for w in "".join(sent).split(" ") if any(c not in _PH_PUNCT for c in w)])
    return n


def synth(say, opts=None):
    """Spricht einen Abschnitt. Ergebnis: (audio float32 @ sr, sr, words, info)
    words = [{"text": Anzeige, "t0": s, "t1": s}] relativ zum Abschnittsbeginn."""
    if BACKEND == "qwen":
        return synth_many([(say, 1)])[0]
    return synth_piper(say, opts)


# ---------------------------------------------------------------------------
# Sprecher B (Qwen3-TTS)

def qwen_bereit():
    tts = os.path.join(QWEN_MODELS, "Qwen3-TTS-12Hz-0.6B-Base", "model.safetensors")
    al = os.path.join(QWEN_MODELS, "wav2vec2-large-xlsr-53-german", "vocab.json")
    if not (os.path.exists(QWEN_PY) and os.path.exists(tts) and os.path.exists(al)):
        raise RuntimeError("Sprecher-Stimme nicht eingerichtet. Einmal ausführen: studio/setup-stimme.sh "
                           "(lädt Qwen3-TTS und das Ausrichtungs-Modell, ca. 5 Minuten).")


def _qwen_text(say):
    units = tokenisieren(say)
    words, owner = [], []
    for ui, u in enumerate(units):
        for w in u["speak"].split():
            words.append(w)
            owner.append(ui)
    text = re.sub(r"\s+([,.;:!?])", r"\1", " ".join(u["speak"] for u in units if u["speak"])).strip()
    return units, words, owner, text


def _qwen_words(units, owner, spans, dur):
    """Wort-Spannen (je gesprochenes Wort) auf die Anzeige-Einheiten abbilden."""
    words, exact = [], True
    for ui, u in enumerate(units):
        idx = [k for k, o in enumerate(owner) if o == ui]
        sp = [spans[k] for k in idx if spans[k]]
        if not u["show"]:
            continue
        if not sp:
            if re.search(r"\w", u["speak"]):
                exact = False
            if words:
                words[-1]["text"] += ("" if u["show"][0] in ".,;:!?…“\"" else " ") + u["show"]
            continue
        words.append({"text": u["show"], "t0": min(x[0] for x in sp), "t1": max(x[1] for x in sp)})
    # CTC markiert eher den Wortanfang: Ende bis kurz vor das nächste Wort strecken (höchstens +0,35 s)
    for i, w in enumerate(words):
        nxt = words[i + 1]["t0"] if i + 1 < len(words) else dur
        w["t1"] = round(max(w["t1"], min(nxt - 0.02, w["t1"] + 0.35)), 4)
        w["t0"] = round(w["t0"], 4)
    return words, exact


def synth_many(items):
    """Spricht viele Abschnitte in einem Durchgang. items = [(say, seed)] -> [(audio, sr, words, info)]"""
    import tempfile
    import subprocess
    qwen_bereit()
    tmp = tempfile.mkdtemp(prefix="jarvis-stimme-")
    jobs, meta = [], []
    for i, (say, seed) in enumerate(items):
        units, words, owner, text = _qwen_text(say)
        jobs.append({"id": f"s{i:03d}", "text": text, "words": words, "seed": int(seed)})
        meta.append((units, owner, text))
    jf = os.path.join(tmp, "jobs.json")
    with open(jf, "w", encoding="utf-8") as f:
        json.dump({"out_dir": tmp, "jobs": jobs}, f, ensure_ascii=False)
    env = dict(os.environ, PYTHONWARNINGS="ignore", TOKENIZERS_PARALLELISM="false")
    p = subprocess.Popen([QWEN_PY, os.path.join(os.path.dirname(os.path.abspath(__file__)), "qwen_stimme.py"), jf],
                         stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True, env=env)
    tail = []
    for line in p.stderr:           # Fortschritt live zeigen, Warnungen der Bibliotheken schlucken
        line = line.rstrip()
        tail = (tail + [line])[-15:]
        if line.startswith("  Stimme:"):
            _log(line.strip())
    if p.wait() != 0:
        raise RuntimeError("Sprecher-Stimme fehlgeschlagen:\n" + "\n".join(tail))
    out = []
    for j, (units, owner, text) in zip(jobs, meta):
        with wave.open(os.path.join(tmp, j["id"] + ".wav")) as w:
            sr = w.getframerate()
            audio = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32767
        with open(os.path.join(tmp, j["id"] + ".json"), encoding="utf-8") as f:
            res = json.load(f)
        words, exact = _qwen_words(units, owner, res["spans"], len(audio) / sr)
        out.append((audio, sr, words, {"spoken": text, "exact": exact}))
    shutil.rmtree(tmp, ignore_errors=True)
    return out


def vorbereiten(items):
    """Sprecher B: alle noch nicht gesprochenen Abschnitte gebündelt sprechen, abhören und
    schlecht verstandene neu sprechen. items = [(say, opts)]. Ergebnis landet im Cache."""
    d = os.path.join(CACHE, "voice")
    os.makedirs(d, exist_ok=True)
    todo, seen = [], set()
    for say, opts in items:
        key = _cache_key(say, opts)
        if key in seen or (os.path.exists(os.path.join(d, key + ".wav")) and os.path.exists(os.path.join(d, key + ".json"))):
            continue
        seen.add(key)
        todo.append((key, say))
    if not todo:
        return
    asr = _asr()
    best = {}
    offen = todo
    for runde in range(max(1, QWEN_ROUNDS)):
        _log(f"Stimme: {len(offen)} Abschnitt(e) sprechen (Durchgang {runde + 1})")
        res = synth_many([(say, runde + 1) for _, say in offen])
        for (key, say), (audio, sr, words, info) in zip(offen, res):
            wer, heard, diffs = 0.0, "", []
            if asr:
                chk, rec = asr
                heard = chk.hoeren(rec, chk.to16k(audio, sr))
                wer, diffs = chk.vergleich(say, heard)
            if not info["exact"]:
                wer = max(wer, 0.5)        # Wort-Zeiten unvollständig -> lieber neu sprechen
            if key not in best or wer < best[key][0] - 1e-9:
                best[key] = (wer, (audio, sr, words, dict(info, takes=runde + 1, asr_wer=round(wer, 3), heard=heard, diffs=diffs)))
        offen = [(k, s) for k, s in offen if best[k][0] > GOOD_WER]
        if not offen or not asr:
            break
    for key, _ in todo:
        audio, sr, words, info = best[key][1]
        write_wav(os.path.join(d, key + ".wav"), audio, sr)
        with open(os.path.join(d, key + ".json"), "w", encoding="utf-8") as f:
            json.dump({"words": words, "info": dict(info, extra=True)}, f, ensure_ascii=False)


# ---------------------------------------------------------------------------
# Alte Stimme (Piper "Thorsten")

def synth_piper(say, opts=None):
    from piper_tts import SynthesisConfig
    o = dict(DEFAULTS, **(opts or {}))
    units = tokenisieren(say)
    spoken = " ".join(u["speak"] for u in units if u["speak"]).strip()
    spoken = re.sub(r"\s+([,.;:!?])", r"\1", spoken)
    v = stimme()
    sr = v.config.sample_rate
    cfg = SynthesisConfig(length_scale=o["length_scale"], noise_scale=o["noise_scale"],
                          noise_w_scale=o["noise_w_scale"])
    audio_parts, words_ph = [], []   # words_ph: (start_sample, end_sample)
    cursor = 0
    pause = np.zeros(int(CHUNK_PAUSE * sr), dtype=np.float32)
    for ci, chunk in enumerate(v.synthesize(spoken, cfg, include_alignments=True)):
        if ci > 0:
            audio_parts.append(pause)
            cursor += len(pause)
        al = chunk.phoneme_alignments
        a = chunk.audio_float_array.astype(np.float32)
        if not al or sum(x.num_samples for x in al) != len(a):
            raise RuntimeError("Keine exakten Laut-Dauern vom Modell – thorsten-align.onnx prüfen.")
        pos = cursor
        cur = None
        for x in al:
            p = x.phoneme
            if p == " ":
                if cur:
                    words_ph.append(cur)
                cur = None
            elif p in _PH_PUNCT:
                pass  # Satzzeichen/Start/Ende: Pause, gehört zu keinem Wort
            else:
                if cur is None:
                    cur = (pos, pos + x.num_samples)
                else:
                    cur = (cur[0], pos + x.num_samples)
            pos += x.num_samples
        if cur:
            words_ph.append(cur)
        audio_parts.append(a)
        cursor += len(a)
    audio = np.concatenate(audio_parts) if audio_parts else np.zeros(1, np.float32)

    # Anzeige-Einheiten auf gesprochene Wörter abbilden
    counts = [wort_anzahl(u["speak"]) for u in units]
    if sum(counts) != len(words_ph):
        # Im Satzzusammenhang zählen (espeak verbindet manche Wörter nur im Kontext)
        counts, prev, acc = [], 0, ""
        for u in units:
            acc = (acc + " " + u["speak"]).strip()
            n = wort_anzahl(acc)
            counts.append(max(0, n - prev))
            prev = n
    words = []
    if sum(counts) == len(words_ph):
        k = 0
        for u, c in zip(units, counts):
            if c == 0:
                if words and u["show"]:
                    words[-1]["text"] += ("" if u["show"][0] in ".,;:!?…“\"" else " ") + u["show"]
                continue
            s0, s1 = words_ph[k][0], words_ph[k + c - 1][1]
            k += c
            if u["show"]:
                words.append({"text": u["show"], "t0": s0 / sr, "t1": s1 / sr})
        exact = True
    else:
        # Notfall: Zeiten proportional zur Länge verteilen (sollte nie passieren)
        _log(f"WARNUNG Wortzahl passt nicht ({sum(counts)} erwartet, {len(words_ph)} gesprochen): {say!r}")
        total = len(audio) / sr
        lens = [max(1, len(u["speak"])) for u in units if u["show"]]
        acc, tot = 0.0, float(sum(lens))
        for u in [u for u in units if u["show"]]:
            l = max(1, len(u["speak"]))
            words.append({"text": u["show"], "t0": acc / tot * total, "t1": (acc + l) / tot * total})
            acc += l
        exact = False
    return audio, sr, words, {"spoken": spoken, "exact": exact}


def _cache_key(say, opts):
    model = QWEN_ID if BACKEND == "qwen" else MODEL_NAME
    raw = json.dumps([VOICE_VERSION, model, say, dict(DEFAULTS, **(opts or {}))], ensure_ascii=False, sort_keys=True)
    return hashlib.sha1(raw.encode()).hexdigest()[:20]


_ASR = None


def _asr():
    """Spracherkennung für die Auswahl der deutlichsten Aufnahme (falls verfügbar)."""
    global _ASR
    if _ASR is None:
        try:
            import check
            _ASR = (check, check.asr_bereit())
        except Exception as e:  # ohne Erkennung: einfach eine Aufnahme
            _log("Hinweis: keine Spracherkennung für die Auswahl (" + str(e)[:80] + ")")
            _ASR = False
    return _ASR


EXTRA_TAKES = int(os.environ.get("JARVIS_VOICE_EXTRA", "4"))
GOOD_WER = 0.06    # ab hier gilt ein Take als gut verständlich


def synth_best(say, opts=None, takes=None):
    """Spricht den Abschnitt mehrmals (die Stimme variiert leicht) und nimmt die
    Aufnahme, die die Spracherkennung am besten versteht."""
    takes = int(os.environ.get("JARVIS_VOICE_TAKES", "3")) if takes is None else takes
    asr = _asr() if takes > 1 else False
    best = None
    # Versteht die Erkennung nach den normalen Takes noch zu viel falsch, gibt es Extra-Takes
    for k in range(max(1, takes) + (EXTRA_TAKES if takes > 1 else 0)):
        if best is not None and k >= takes and best[0] <= GOOD_WER:
            break
        audio, sr, words, info = synth(say, opts)
        if not asr:
            return audio, sr, words, dict(info, takes=1)
        chk, rec = asr
        audio = (np.clip(audio, -1, 1) * 32767).astype("<i2").astype(np.float32) / 32767  # wie im Cache
        heard = chk.hoeren(rec, chk.to16k(audio, sr))
        wer, diffs = chk.vergleich(say, heard)
        if best is None or wer < best[0] - 1e-9:
            best = (wer, (audio, sr, words, dict(info, takes=k + 1, asr_wer=round(wer, 3), heard=heard, diffs=diffs)))
        if wer == 0:
            break
    return best[1]


def synth_cached(say, opts=None):
    d = os.path.join(CACHE, "voice")
    os.makedirs(d, exist_ok=True)
    key = _cache_key(say, opts)
    wpath, jpath = os.path.join(d, key + ".wav"), os.path.join(d, key + ".json")
    if os.path.exists(wpath) and os.path.exists(jpath):
        with wave.open(wpath) as w:
            sr = w.getframerate()
            audio = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32767
        with open(jpath, encoding="utf-8") as f:
            meta = json.load(f)
        inf = meta["info"]
        # alte Aufnahmen ohne Extra-Takes, die schlecht verstanden wurden, neu sprechen
        if not (inf.get("asr_wer", 0) > GOOD_WER and not inf.get("extra")):
            return audio, sr, meta["words"], inf
    if BACKEND == "qwen":
        vorbereiten([(say, opts)])
        return synth_cached(say, opts)
    audio, sr, words, info = synth_best(say, opts)
    info = dict(info, extra=True)
    write_wav(wpath, audio, sr)
    with open(jpath, "w", encoding="utf-8") as f:
        json.dump({"words": words, "info": info}, f, ensure_ascii=False)
    return audio, sr, words, info


def write_wav(path, audio, sr):
    pcm = (np.clip(audio, -1, 1) * 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


# ---------------------------------------------------------------------------
# Zeitplan für ein ganzes Video

LEAD = 0.18        # Stille vor dem ersten Wort (Bild steht sofort)
GAP = 0.20         # Pause zwischen zwei Abschnitten einer Szene
SCENE_GAP = 0.34   # Pause beim Szenenwechsel
TAIL = 1.0         # Nachlauf am Ende


def segmente(scene):
    """say kann ein Text, eine Liste von Texten oder Objekten {t, pause, wait} sein."""
    say = scene.get("say", [])
    if isinstance(say, str):
        say = [say]
    out = []
    for s in say:
        if isinstance(s, str):
            out.append({"t": s})
        else:
            out.append(dict(s))
    return out


def plan(spec):
    """Spricht alle Abschnitte und legt die Zeiten fest. Ergebnis: (audio, sr, timing)"""
    opts = spec.get("voice", {})
    if BACKEND == "qwen":   # alle Abschnitte gebündelt sprechen (deutlich schneller)
        vorbereiten([(sg["t"], dict(opts, **sg.get("voice", {}))) for sc in spec["scenes"] for sg in segmente(sc)])
    t = LEAD
    scenes, pieces = [], []
    sr = None
    for si, sc in enumerate(spec["scenes"]):
        segs = segmente(sc)
        start = 0.0 if si == 0 else t - SCENE_GAP / 2
        t += float(sc.get("pre", 0))
        seg_out = []
        for gi, sg in enumerate(segs):
            t += float(sg.get("wait", 0))
            audio, sr_, words, info = synth_cached(sg["t"], dict(opts, **sg.get("voice", {})))
            sr = sr or sr_
            dur = len(audio) / sr_
            pieces.append((t, audio))
            seg_out.append({"start": round(t, 4), "end": round(t + dur, 4), "text": sg["t"],
                            "words": [{"text": w["text"], "t0": round(t + w["t0"], 4), "t1": round(t + w["t1"], 4)} for w in words],
                            "exact": info["exact"], "spoken": info["spoken"]})
            t += dur + float(sg.get("pause", 0))
            if gi < len(segs) - 1:
                t += GAP
        t += float(sc.get("hold", 0))
        if sc.get("minDur") and t - start < float(sc["minDur"]):
            t = start + float(sc["minDur"])
        last = si == len(spec["scenes"]) - 1
        end = t + (TAIL if last else SCENE_GAP / 2)
        scenes.append({"start": round(start, 4), "end": round(end, 4), "segments": seg_out})
        t += TAIL if last else SCENE_GAP
    duration = scenes[-1]["end"]
    sr = sr or 22050
    track = np.zeros(int(duration * sr) + 1, dtype=np.float32)
    for st, a in pieces:
        i = int(round(st * sr))
        track[i:i + len(a)] += a[: max(0, len(track) - i)]
    timing = {"duration": round(duration, 4), "scenes": scenes, "mouth": mund_kurve(track, sr)}
    return track, sr, timing


def mund_kurve(track, sr, fps=60):
    """Wie weit der Mund offen ist (0..1), 60 Werte pro Sekunde, aus der Lautstärke."""
    hop = sr // fps
    n = len(track) // hop
    frames = track[: n * hop].reshape(n, hop)
    rms = np.sqrt(np.mean(frames ** 2, axis=1) + 1e-12)
    db = 20 * np.log10(rms + 1e-9)
    x = np.clip((db + 42) / 26, 0, 1)            # -42 dB .. -16 dB -> 0..1
    out, cur = [], 0.0
    for v in x:                                     # schnell auf, etwas langsamer zu
        cur = cur + (v - cur) * (0.65 if v > cur else 0.35)
        out.append(round(float(cur), 3))
    return {"fps": fps, "data": out}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--spec")
    ap.add_argument("--out-dir")
    ap.add_argument("--say")
    ap.add_argument("--out")
    ap.add_argument("--check", action="store_true", help="nur Text + Lautschrift zeigen")
    a = ap.parse_args()
    if a.say:
        units = tokenisieren(a.say)
        spoken = " ".join(u["speak"] for u in units if u["speak"])
        print("Gesprochen:", spoken)
        if BACKEND != "qwen":
            print("Laute:", " | ".join("".join(s) for s in stimme().phonemize(spoken)))
        if a.check:
            return
        audio, sr, words, info = synth(a.say)
        if a.out:
            write_wav(a.out, audio, sr)
        print(json.dumps({"dur": round(len(audio) / sr, 3), "words": words, **info}, ensure_ascii=False, indent=1))
        return
    if not (a.spec and a.out_dir):
        ap.error("--spec und --out-dir (oder --say) angeben")
    with open(a.spec, encoding="utf-8") as f:
        spec = json.load(f)
    os.makedirs(a.out_dir, exist_ok=True)
    track, sr, timing = plan(spec)
    write_wav(os.path.join(a.out_dir, "voice.wav"), track, sr)
    with open(os.path.join(a.out_dir, "timing.json"), "w", encoding="utf-8") as f:
        json.dump(timing, f, ensure_ascii=False)
    bad = [s["text"] for sc in timing["scenes"] for s in sc["segments"] if not s["exact"]]
    print(json.dumps({"duration": timing["duration"], "segments": sum(len(s["segments"]) for s in timing["scenes"]),
                      "inexact": bad}, ensure_ascii=False))


if __name__ == "__main__":
    main()
