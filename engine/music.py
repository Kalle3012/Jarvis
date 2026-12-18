#!/usr/bin/env python3
"""Erzeugt lizenzfreie Hintergrundmusik (Lo-Fi-Beat) plus Soundeffekte.

Alles wird synthetisch aus Sinus-Wellen und Rauschen berechnet, es gibt
keine Samples von Dritten. Jede Seed-Zahl ergibt einen anderen Song
(Tonart, Tempo, Akkordfolge, Melodie).

Aufruf:
  python3 music.py --dur 27.5 --cues cues.json --seed 3 --out musik.wav
"""
import argparse
import json
import wave

import numpy as np

SR = 44100


def midi_hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def fft_filter(x, lo=None, hi=None, order=2):
    """Weicher Hoch-/Tiefpass im Frequenzbereich (kein scipy nötig)."""
    n = len(x)
    spec = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    g = np.ones_like(f)
    if hi:
        g *= 1 / np.sqrt(1 + (f / hi) ** (2 * order))
    if lo:
        with np.errstate(divide="ignore"):
            g *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** (2 * order))
    return np.fft.irfft(spec * g, n)


def fft_convolve(a, b):
    n = len(a) + len(b) - 1
    size = 1 << (n - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(a, size) * np.fft.rfft(b, size), size)[:n]


def add(buf, sig, start):
    i = int(start * SR)
    if i >= len(buf) or i + len(sig) <= 0:
        return
    if i < 0:
        sig = sig[-i:]
        i = 0
    end = min(len(buf), i + len(sig))
    buf[i:end] += sig[: end - i]


def tone(freq, dur, harm=(1.0, 0.35, 0.15, 0.07), detune=0.0, phase=0.0):
    t = np.arange(int(dur * SR)) / SR
    s = np.zeros_like(t)
    for k, a in enumerate(harm, 1):
        s += a * np.sin(2 * np.pi * freq * (1 + detune) * k * t + phase * k)
    return s


def env(n, a=0.01, r=0.1, curve=1.0):
    e = np.ones(n)
    na, nr = max(1, int(a * SR)), max(1, int(r * SR))
    na, nr = min(na, n), min(nr, n)
    e[:na] = np.linspace(0, 1, na)
    e[n - nr:] *= np.linspace(1, 0, nr) ** curve
    return e


# ---------------- Instrumente ----------------

def kick(rng):
    d = 0.42
    t = np.arange(int(d * SR)) / SR
    f = 46 + 95 * np.exp(-t * 32)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-t * 7.5)
    click = rng.standard_normal(len(t)) * np.exp(-t * 400) * 0.25
    return (s + click) * 0.95


def snare(rng):
    d = 0.32
    t = np.arange(int(d * SR)) / SR
    noise = fft_filter(rng.standard_normal(len(t)), lo=900, hi=6000, order=3)
    body = np.sin(2 * np.pi * 185 * t) * np.exp(-t * 28)
    return (noise * np.exp(-t * 17) * 0.55 + body * 0.5) * 0.8


def hat(rng, open_=False):
    d = 0.22 if open_ else 0.06
    t = np.arange(int(d * SR)) / SR
    n = fft_filter(rng.standard_normal(len(t)), lo=7000, hi=14000)
    return n * np.exp(-t * (14 if open_ else 70)) * 0.28


def pluck(freq, dur=0.9):
    s = tone(freq, dur, harm=(1.0, 0.45, 0.22, 0.1, 0.05))
    t = np.arange(len(s)) / SR
    return s * np.exp(-t * 5.5) * env(len(s), 0.004, 0.05)


# ---------------- Soundeffekte ----------------

def sfx_whoosh(rng):
    d = 0.55
    n = int(d * SR)
    t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    # Sweep: zwei Bänder überblenden, damit es "vorbeizieht"
    low = fft_filter(noise, lo=300, hi=1500)
    high = fft_filter(noise, lo=1500, hi=7000)
    sweep = np.clip(t / d, 0, 1)
    s = low * (1 - sweep) + high * sweep
    e = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 2
    return s * e * 0.55


def sfx_ding():
    s = tone(1318.5, 0.9, harm=(1.0, 0.0, 0.25)) + 0.6 * tone(1975.5, 0.9, harm=(1.0,))
    t = np.arange(len(s)) / SR
    return s * np.exp(-t * 6) * env(len(s), 0.002, 0.05) * 0.22


def sfx_pop():
    d = 0.18
    t = np.arange(int(d * SR)) / SR
    f = 380 + 900 * np.exp(-t * 40)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 26)
    return s * 0.42


def sfx_tick():
    d = 0.08
    t = np.arange(int(d * SR)) / SR
    return np.sin(2 * np.pi * 2200 * t) * np.exp(-t * 90) * 0.25


def sfx_impact(rng):
    d = 1.4
    t = np.arange(int(d * SR)) / SR
    f = 32 + 70 * np.exp(-t * 9)
    boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3.2)
    air = fft_filter(rng.standard_normal(len(t)), lo=2000, hi=9000) * np.exp(-t * 9) * 0.25
    return (boom * 0.9 + air) * 0.9


def sfx_riser(rng, dur):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = 300 + 900 * (t / dur) ** 2
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.25
    s += fft_filter(rng.standard_normal(n), lo=3000, hi=8000, order=4) * 0.05
    e = (t / dur) ** 2.2 * env(n, 0.05, 0.04)
    return s * e * 0.22


def sfx_scribble(rng, dur):
    """Stift auf Papier: gefiltertes Rauschen mit unregelmäßigen Strichen."""
    dur = max(0.15, dur)
    n = int(dur * SR)
    t = np.arange(n) / SR
    band = fft_filter(rng.standard_normal(n), lo=1600, hi=6500, order=2)
    k = int(dur * 11) + 3
    pts = rng.uniform(0.25, 1.0, k)
    pts[rng.random(k) < 0.3] *= 0.15            # kurze Absetzer
    am = np.interp(t, np.linspace(0, dur, k), pts)
    am = fft_filter(am, hi=25)
    return band * np.clip(am, 0, None) * env(n, 0.02, 0.06) * 0.2


def sfx_swipe(rng):
    """Papier gleitet: weicher, kurzer Luftzug."""
    d = 0.46
    n = int(d * SR)
    t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    lo = fft_filter(noise, lo=250, hi=1800)
    hi = fft_filter(noise, lo=1800, hi=5000)
    sw = np.clip(t / d, 0, 1)
    e = np.sin(np.pi * sw) ** 2.2
    return (lo * (1 - sw) * 0.9 + hi * sw * 0.5) * e * 0.32


def sfx_marker(rng):
    """Textmarker-Strich: kurzes, helles Wischen."""
    d = 0.3
    n = int(d * SR)
    t = np.arange(n) / SR
    s = fft_filter(rng.standard_normal(n), lo=2200, hi=5200, order=3)
    s += 0.25 * np.sin(2 * np.pi * (2900 + 400 * t / d) * t) * fft_filter(rng.standard_normal(n), hi=60)
    e = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 0.8
    return s * e * 0.14


def sfx_stamp(rng):
    """Stempel: dumpfer Schlag + Papier."""
    d = 0.5
    t = np.arange(int(d * SR)) / SR
    f = 70 + 120 * np.exp(-t * 40)
    thud = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 18)
    slap = fft_filter(rng.standard_normal(len(t)), lo=300, hi=3500) * np.exp(-t * 45)
    return (thud * 0.9 + slap * 0.5) * 0.75


def sfx_click():
    d = 0.06
    t = np.arange(int(d * SR)) / SR
    return (np.sin(2 * np.pi * 1600 * t) * np.exp(-t * 120) + np.sin(2 * np.pi * 3400 * t) * np.exp(-t * 200) * 0.4) * 0.3


# ---- Baustellen-Geräusche (für das Bau-Video-Format) ----

def sfx_swish(rng):
    """Kurzer Luftzug, z. B. wenn ein Busch verschwindet."""
    d = 0.32
    n = int(d * SR)
    t = np.arange(n) / SR
    s = fft_filter(rng.standard_normal(n), lo=900 + rng.uniform(-200, 300), hi=4200, order=2)
    e = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 1.6
    return s * e * 0.22


def sfx_rumble(rng, dur):
    """Bagger: tiefes Motorbrummen mit leichtem Rütteln."""
    dur = max(0.5, dur)
    n = int(dur * SR)
    t = np.arange(n) / SR
    f0 = 46 + 6 * np.sin(2 * np.pi * 0.35 * t)
    motor = np.sin(2 * np.pi * np.cumsum(f0) / SR)
    motor += 0.5 * np.sin(2 * np.pi * np.cumsum(f0 * 2.0) / SR)
    motor *= 0.75 + 0.25 * np.sin(2 * np.pi * 11 * t)          # Zylinder-Takt
    grit = fft_filter(rng.standard_normal(n), lo=120, hi=900) * 0.35
    am = fft_filter(rng.uniform(0.4, 1.0, n), hi=3)
    s = (motor * 0.55 + grit * am) * env(n, 0.4, 0.6)
    return s * 0.5


def sfx_pour(rng, dur):
    """Beton fließt: dichtes, weiches Rauschen mit Blubbern."""
    dur = max(0.5, dur)
    n = int(dur * SR)
    t = np.arange(n) / SR
    body = fft_filter(rng.standard_normal(n), lo=150, hi=1400, order=2)
    k = int(dur * 9)
    bub = np.zeros(n)
    for _ in range(k):
        i = int(rng.uniform(0, n - 4000))
        bd = int(0.05 * SR)
        tt = np.arange(bd) / SR
        f = rng.uniform(160, 380)
        bub[i:i + bd] += np.sin(2 * np.pi * f * tt * (1 + 3 * tt)) * np.exp(-tt * 60)
    return (body * 0.6 + bub * 0.25) * env(n, 0.3, 0.5) * 0.4


def sfx_clack(rng):
    """Stein auf Stein: kurzer, harter Klick mit etwas Körper."""
    d = 0.12
    n = int(d * SR)
    t = np.arange(n) / SR
    f = rng.uniform(900, 1500)
    s = np.sin(2 * np.pi * f * t) * np.exp(-t * 70) * 0.6
    s += np.sin(2 * np.pi * f * 2.4 * t) * np.exp(-t * 110) * 0.25
    s += fft_filter(rng.standard_normal(n), lo=1500, hi=7000) * np.exp(-t * 150) * 0.5
    return s * 0.35


def sfx_thud(rng):
    """Schweres Teil setzt auf: dumpfer Schlag."""
    d = 0.45
    n = int(d * SR)
    t = np.arange(n) / SR
    f = 55 + 90 * np.exp(-t * 30)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 11)
    s += fft_filter(rng.standard_normal(n), lo=200, hi=1800) * np.exp(-t * 40) * 0.35
    return s * 0.6


def sfx_knock(rng):
    """Hammer auf Holz: zwei schnelle, trockene Schläge."""
    d = 0.32
    n = int(d * SR)
    out = np.zeros(n)
    for off in (0.0, 0.13):
        i = int(off * SR)
        m = n - i
        t = np.arange(m) / SR
        f = rng.uniform(380, 520)
        hit = np.sin(2 * np.pi * f * t) * np.exp(-t * 55)
        hit += fft_filter(rng.standard_normal(m), lo=800, hi=4000) * np.exp(-t * 120) * 0.6
        out[i:] += hit * (1.0 if off == 0 else 0.7)
    return out * 0.4


def sfx_spray(rng, dur):
    """Putzmaschine / Sprühen: gleichmäßiges Zischen, leicht pulsierend."""
    dur = max(0.4, dur)
    n = int(dur * SR)
    t = np.arange(n) / SR
    s = fft_filter(rng.standard_normal(n), lo=2500, hi=9000, order=2)
    am = 0.7 + 0.3 * np.sin(2 * np.pi * 1.4 * t)
    return s * am * env(n, 0.25, 0.4) * 0.12


# ---------------- Song ----------------

PROGRESSIONS = [
    [(0, "m7"), (8, "maj7"), (3, "maj7"), (10, "7sus")],
    [(0, "m7"), (5, "m7"), (10, "7sus"), (3, "maj7")],
    [(8, "maj7"), (10, "7sus"), (0, "m7"), (0, "m9")],
    [(0, "m9"), (10, "7sus"), (8, "maj7"), (7, "m7")],
]
CHORD = {
    "m7": [0, 3, 7, 10],
    "m9": [0, 3, 7, 10, 14],
    "maj7": [0, 4, 7, 11],
    "7sus": [0, 5, 7, 10],
}
PENTA = [0, 3, 5, 7, 10]


def song(dur, seed, calm=False):
    rng = np.random.default_rng(seed)
    key = 45 + int(rng.integers(0, 12))          # Grundton (A2..G#3)
    if key > 51:
        key -= 12
    bpm = float(rng.choice([84, 86, 88, 90, 92, 94]))
    prog = PROGRESSIONS[int(rng.integers(0, len(PROGRESSIONS)))]
    beat = 60.0 / bpm
    bar = 4 * beat
    step = beat / 4
    swing = step * 0.16

    n = int(dur * SR) + SR
    drums = np.zeros(n)
    pads_l, pads_r = np.zeros(n), np.zeros(n)
    bass = np.zeros(n)
    lead = np.zeros(n)
    sidechain = np.ones(n)

    K, SN = kick(rng), snare(rng)
    kick_pat = [0, 7, 10] if rng.random() < 0.5 else [0, 6, 10]
    nbars = int(np.ceil(dur / bar)) + 1
    sc_env = 1 - 0.38 * np.exp(-np.arange(int(0.35 * SR)) / SR * 9)

    melody_rng = np.random.default_rng(seed * 7 + 1)
    motif = [int(melody_rng.integers(0, 5)) for _ in range(8)]

    for b in range(nbars):
        t0 = b * bar
        root, kind = prog[b % len(prog)]
        # Drums
        for s16 in range(16):
            t = t0 + s16 * step + (swing if s16 % 2 else 0)
            if s16 in kick_pat:
                add(drums, K, t)
                i = int(t * SR)
                seg = sidechain[i:i + len(sc_env)]
                sidechain[i:i + len(seg)] = np.minimum(seg, sc_env[:len(seg)])
            if s16 in (4, 12):
                add(drums, SN, t)
            if s16 % 2 == 0:
                add(drums, hat(rng) * (0.9 if s16 % 4 == 0 else 0.6), t)
            elif rng.random() < 0.25:
                add(drums, hat(rng) * 0.3, t)
            if s16 == 14 and b % 2 == 1:
                add(drums, hat(rng, open_=True) * 0.6, t)
        # Pads (Akkord, leicht verstimmt, weiche Hüllkurve)
        notes = [key + 12 + root + iv for iv in CHORD[kind]]
        notes = [m if m < key + 26 else m - 12 for m in notes]
        for j, m in enumerate(notes):
            f = midi_hz(m)
            for det, side in ((-0.0025, 0), (0.0025, 1)):
                s = tone(f, bar + 0.6, harm=(1.0, 0.28, 0.1), detune=det, phase=j)
                s *= env(len(s), 0.35, 0.6)
                (pads_l if side == 0 else pads_r)[int(t0 * SR):int(t0 * SR) + len(s)] += s[: max(0, min(len(s), n - int(t0 * SR)))] * 0.075
        # Bass
        bf = midi_hz(key + root - 12 if key + root - 12 > 33 else key + root)
        for s16, ln in ((0, 0.75), (10, 0.45)):
            s = tone(bf, beat * 2 * ln + 0.1, harm=(1.0, 0.3, 0.08))
            tt = np.arange(len(s)) / SR
            s *= np.exp(-tt * 2.2) * env(len(s), 0.006, 0.08)
            add(bass, s * 0.42, t0 + s16 * step)
        # Melodie (Pentatonik, Motiv mit Variation)
        if b % 4 != 3 or rng.random() < 0.5:
            for k in range(8):
                if melody_rng.random() < 0.42:
                    deg = (motif[k] + (b % 2) * int(melody_rng.integers(0, 2))) % 5
                    octv = 24 + (12 if melody_rng.random() < 0.3 else 0)
                    m = key + octv + PENTA[deg]
                    add(lead, pluck(midi_hz(m)) * 0.3, t0 + k * 2 * step + (swing if k % 2 else 0))

    # Mischen
    pads_l = fft_filter(pads_l, lo=170, hi=1900) * sidechain
    pads_r = fft_filter(pads_r, lo=170, hi=1900) * sidechain
    bass = fft_filter(bass, lo=38, hi=380) * (0.6 + 0.4 * sidechain)
    drums = fft_filter(drums, hi=9000)
    # Echo für die Melodie (punktierte Achtel)
    d = int(beat * 0.75 * SR)
    echo = lead.copy()
    for k in range(1, 4):
        echo[d * k:] += lead[:-d * k] * (0.38 ** k)
    lead = fft_filter(echo, hi=3500)

    # Hall (Rausch-Impulsantwort)
    ir_t = np.arange(int(1.6 * SR)) / SR
    ir_l = rng.standard_normal(len(ir_t)) * np.exp(-ir_t / 0.45)
    ir_r = rng.standard_normal(len(ir_t)) * np.exp(-ir_t / 0.45)
    ir_l, ir_r = ir_l / np.sum(np.abs(ir_l)) * 6, ir_r / np.sum(np.abs(ir_r)) * 6
    send = lead * 0.9 + (pads_l + pads_r) * 0.25 + drums * 0.05
    rev_l = fft_convolve(send, ir_l)[:n]
    rev_r = fft_convolve(send, ir_r)[:n]

    dg = 0.36 if calm else 0.62
    L = drums * dg + pads_l + bass + lead * 0.9 + rev_l * 0.5
    R = drums * dg + pads_r + bass + lead * 0.75 + rev_r * 0.5
    return np.stack([L, R], axis=1)[: int(dur * SR)], {"bpm": bpm, "key": key}


def effects(n, cues, seed):
    rng = np.random.default_rng(seed + 99)
    fx = np.zeros((n, 2))
    for c in cues:
        typ, t = c["type"], float(c["t"])
        g = float(c.get("gain", 1.0))
        if typ in ("whoosh", "swipe"):
            s = sfx_whoosh(rng) * 1.4 if typ == "whoosh" else sfx_swipe(rng)
            t -= 0.28 if typ == "whoosh" else 0.2  # Höhepunkt genau beim Szenenwechsel
            pan = np.linspace(0.3, 0.7, len(s))
            for ch, gg in ((0, 1 - pan), (1, pan)):
                tmp = np.zeros(n); add(tmp, s * gg * g, t); fx[:, ch] += tmp
            continue
        if typ == "ding":
            s = sfx_ding()
        elif typ == "pop":
            s = sfx_pop()
        elif typ == "tick":
            s = sfx_tick()
        elif typ == "impact":
            s = sfx_impact(rng)
        elif typ == "riser":
            s = sfx_riser(rng, float(c.get("dur", 1.5)))
        elif typ == "scribble":
            s = sfx_scribble(rng, float(c.get("dur", 0.5)))
        elif typ == "marker":
            s = sfx_marker(rng)
        elif typ == "stamp":
            s = sfx_stamp(rng)
        elif typ == "click":
            s = sfx_click()
        elif typ == "swish":
            s = sfx_swish(rng)
        elif typ == "rumble":
            s = sfx_rumble(rng, float(c.get("dur", 2.0)))
        elif typ == "pour":
            s = sfx_pour(rng, float(c.get("dur", 2.0)))
        elif typ == "clack":
            s = sfx_clack(rng)
        elif typ == "thud":
            s = sfx_thud(rng)
        elif typ == "knock":
            s = sfx_knock(rng)
        elif typ == "spray":
            s = sfx_spray(rng, float(c.get("dur", 2.0)))
        else:
            print(f"Warnung: unbekannter Effekt {typ!r} übersprungen", file=__import__("sys").stderr)
            continue
        tmp = np.zeros(n); add(tmp, s * g, t)
        fx[:, 0] += tmp; fx[:, 1] += tmp
    return fx


def finish(mix, fade_out=1.2):
    mix[:, 0] = fft_filter(mix[:, 0], lo=30)
    mix[:, 1] = fft_filter(mix[:, 1], lo=30)
    n = len(mix)
    fade_in, fo = int(0.03 * SR), int(fade_out * SR)
    mix[:fade_in] *= np.linspace(0, 1, fade_in)[:, None]
    mix[n - fo:] *= np.linspace(1, 0, fo)[:, None] ** 1.5
    return mix


def render(dur, cues, seed):
    music, info = song(dur, seed)
    music *= 0.5
    fx = effects(len(music), cues, seed)
    mix = finish(music + fx * 0.8)
    # Sanfter Limiter
    mix /= max(1e-9, np.max(np.abs(mix)))
    mix = np.tanh(mix * 1.6) / np.tanh(1.6)
    mix /= max(1e-9, np.max(np.abs(mix))) / 0.89
    return mix, info


def render_stems(dur, cues, seed, calm=False):
    """Musik und Effekte getrennt (für das Studio: Musik wird unter der Stimme abgesenkt)."""
    music, info = song(dur, seed, calm=calm)
    music = finish(music)
    music /= max(1e-9, np.max(np.abs(music)))
    music = np.tanh(music * 1.4) / np.tanh(1.4)
    music *= 0.89 / max(1e-9, np.max(np.abs(music)))
    fx = finish(effects(len(music), cues, seed), fade_out=0.05)
    fx = np.clip(fx, -0.98, 0.98)
    return music, fx, info


def write_wav(path, data):
    pcm = (np.clip(data, -1, 1) * 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dur", type=float, required=True)
    ap.add_argument("--cues", required=True)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--out", help="fertige Mischung (Musik + Effekte)")
    ap.add_argument("--stems", help="Ordner: schreibt music.wav und fx.wav getrennt")
    ap.add_argument("--calm", action="store_true", help="ruhigere Drums (unter Sprache)")
    a = ap.parse_args()
    with open(a.cues, encoding="utf-8") as f:
        cues = json.load(f)
    if a.stems:
        import os
        os.makedirs(a.stems, exist_ok=True)
        music, fx, info = render_stems(a.dur, cues, a.seed, calm=a.calm)
        write_wav(os.path.join(a.stems, "music.wav"), music)
        write_wav(os.path.join(a.stems, "fx.wav"), fx)
        print(json.dumps({"stems": a.stems, "dur": a.dur, **info}))
        return
    if not a.out:
        ap.error("--out oder --stems angeben")
    mix, info = render(a.dur, cues, a.seed)
    write_wav(a.out, mix)
    print(json.dumps({"out": a.out, "dur": a.dur, **info}))


if __name__ == "__main__":
    main()
