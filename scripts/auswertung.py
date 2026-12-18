#!/usr/bin/env python3
"""Wertet die Zahlen einer Woche nach den Regeln in content/strategie.md aus.

  python3 scripts/auswertung.py woche-01            liest content/woche-01/zahlen.json
  python3 scripts/auswertung.py woche-02 --mit woche-01   bezieht Nachzügler der Vorwoche ein

Schreibt content/woche-XX/auswertung.md (für Menschen) und auswertung.json (für die nächste Planung).

Format von zahlen.json (fehlende Werte: weglassen oder null, NIE schätzen):
{
  "woche": "woche-01",
  "abgerufen": "2026-12-23T19:00:00+01:00",
  "quelle": "Buffer-API",               (schreibt: node scripts/buffer.js stats woche-01)
  "videos": [
    {
      "video": "01-zinseszins", "bereich": "Geld", "gepostet": "2026-12-18T18:00:00+01:00",
      "dauer_s": 24.6,
      "plattformen": {
        "instagram": {"aufrufe": 1200, "durchschauquote": 0.61, "likes": 80, "kommentare": 6,
                      "geteilt": 14, "gespeichert": 22, "neue_follower": 9},
        "tiktok":    {"aufrufe": 3400, "wiedergabe_s": 13.1, ...},
        "youtube":   {"aufrufe": 900, "durchschauquote": 74, ...}
      }
    }
  ]
}
durchschauquote darf als Anteil (0.61) oder Prozent (61) kommen. Fehlt sie, wird sie aus
wiedergabe_s / dauer_s berechnet (Ø Wiedergabedauer geteilt durch Videolänge).
"""
import argparse
import json
import statistics
import sys
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
GEWICHTE = {"durchschau": 40, "teilen_speichern": 30, "follower": 20, "reichweite": 10}
KAPPE = 3.0          # mehr als 3× Median zählt nicht extra
REIFE_STUNDEN = 72   # erst dann ist ein Video "fertig" bewertbar
PLATTFORMEN = ("instagram", "tiktok", "youtube")
BERLIN = ZoneInfo("Europe/Berlin")


def zahl(v):
    if v is None or v == "":
        return None
    try:
        if isinstance(v, str):
            s = v.strip().replace(" ", "").replace("%", "")
            if "," in s:  # deutsches Format: 1.234,5
                s = s.replace(".", "").replace(",", ".")
            return float(s)
        return float(v)
    except ValueError:
        return None


def zeit(s):
    if not s:
        return None
    d = datetime.fromisoformat(str(s).replace("Z", "+00:00"))
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def quote(p, dauer):
    q = zahl(p.get("durchschauquote"))
    if q is not None:
        return q / 100 if q > 1.5 else q
    w = zahl(p.get("wiedergabe_s"))
    if w is not None and dauer:
        return min(w / dauer, 1.5)  # >1 möglich durch Wiederholungen
    return None


def kennzahlen(v):
    dauer = zahl(v.get("dauer_s"))
    aufrufe = ts = fol = 0.0
    q_sum = q_gew = 0.0
    hat = {"aufrufe": False, "ts": False, "fol": False}
    for name in PLATTFORMEN:
        p = (v.get("plattformen") or {}).get(name) or {}
        a = zahl(p.get("aufrufe"))
        if a is None:
            continue
        aufrufe += a
        hat["aufrufe"] = True
        q = quote(p, dauer)
        if q is not None and a > 0:
            q_sum += q * a
            q_gew += a
        g, s = zahl(p.get("geteilt")), zahl(p.get("gespeichert"))
        if g is not None or s is not None:
            ts += (g or 0) + (s or 0)
            hat["ts"] = True
        f = zahl(p.get("neue_follower"))
        if f is not None:
            fol += f
            hat["fol"] = True
    return {
        "aufrufe": aufrufe if hat["aufrufe"] else None,
        "durchschau": q_sum / q_gew if q_gew else None,
        "teilen_speichern": ts / aufrufe * 1000 if hat["ts"] and aufrufe else None,
        "follower": fol / aufrufe * 1000 if hat["fol"] and aufrufe else None,
    }


def bezug(werte):
    """Median als Vergleichswert; ist er 0, der Mittelwert; ist auch der 0: Kennzahl fällt raus."""
    w = [x for x in werte if x is not None]
    if not w:
        return None
    m = statistics.median(w)
    if m > 0:
        return m
    m = statistics.fmean(w)
    return m if m > 0 else None


def bewerte(videos):
    for v in videos:
        v["k"] = kennzahlen(v)
    basis = {
        "durchschau": bezug(v["k"]["durchschau"] for v in videos),
        "teilen_speichern": bezug(v["k"]["teilen_speichern"] for v in videos),
        "follower": bezug(v["k"]["follower"] for v in videos),
        "reichweite": bezug(v["k"]["aufrufe"] for v in videos),
    }
    for v in videos:
        roh = {
            "durchschau": v["k"]["durchschau"],
            "teilen_speichern": v["k"]["teilen_speichern"],
            "follower": v["k"]["follower"],
            "reichweite": v["k"]["aufrufe"],
        }
        summe = gew = 0.0
        teil = {}
        for key, w in GEWICHTE.items():
            if roh[key] is None or not basis[key]:
                continue
            r = min(roh[key] / basis[key], KAPPE)
            teil[key] = round(r, 2)
            summe += w * r
            gew += w
        v["punkte"] = round(summe / gew * 100, 1) if gew else None  # 100 = Median-Video
        v["teil"] = teil
        v["vollstaendig"] = gew == sum(GEWICHTE.values())
    return basis


def lade_verlauf(bis_woche):
    """Frühere auswertung.json-Dateien (für die Regel 'zwei/drei Wochen im unteren Drittel')."""
    verlauf = []
    for f in sorted((ROOT / "content").glob("woche-*/auswertung.json")):
        if f.parent.name >= bis_woche:
            continue
        try:
            verlauf.append(json.loads(f.read_text()))
        except (ValueError, OSError):
            pass
    return verlauf


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("woche")
    ap.add_argument("--mit", action="append", default=[], help="weitere Woche(n), deren Videos mitbewertet werden")
    ap.add_argument("--datei", help="andere zahlen.json (zum Testen)")
    ap.add_argument("--ausgabe", help="anderer Ausgabeordner (zum Testen)")
    ap.add_argument("--plaetze", type=int, default=14, help="Erklär-Videos pro Woche (Standard 14 = 2 pro Tag; Bau-Videos kommen dazu)")
    a = ap.parse_args()

    quellen = [Path(a.datei)] if a.datei else [ROOT / "content" / a.woche / "zahlen.json"]
    quellen += [ROOT / "content" / w / "zahlen.json" for w in a.mit]
    videos, abgerufen, quelle_namen, fehlend = [], None, set(), []
    for q in quellen:
        if not q.exists():
            fehlend.append(str(q.relative_to(ROOT)) if q.is_relative_to(ROOT) else str(q))
            continue
        d = json.loads(q.read_text())
        t = zeit(d.get("abgerufen"))
        abgerufen = max(filter(None, [abgerufen, t]), default=None)
        quelle_namen.add(d.get("quelle") or "?")
        for v in d.get("videos", []):
            v["_woche"] = d.get("woche", q.parent.name)
            videos.append(v)
    if not videos:
        print(f"Keine Zahlen gefunden ({', '.join(fehlend) or 'leer'}). Nichts auszuwerten.", file=sys.stderr)
        return 2
    jetzt = abgerufen or datetime.now(timezone.utc)
    # Bau-Videos (ohne Stimme, eigenes Format) bekommen eine eigene Rangliste,
    # damit sie die Regeln für die Erklär-Videos nicht verzerren.
    bau_alle = [v for v in videos if ist_bau(v)]
    videos = [v for v in videos if not ist_bau(v)]
    for v in bau_alle:
        g = zeit(v.get("gepostet"))
        v["alter_h"] = round((jetzt - g).total_seconds() / 3600, 1) if g else None
        v["reif"] = v["alter_h"] is not None and v["alter_h"] >= REIFE_STUNDEN
    if not videos:
        print("Nur Bau-Videos mit Zahlen, keine Erklär-Videos.", file=sys.stderr)

    # nur Videos mit Aufrufen bewerten; Reife bestimmen
    for v in videos:
        g = zeit(v.get("gepostet"))
        v["alter_h"] = round((jetzt - g).total_seconds() / 3600, 1) if g else None
        v["reif"] = v["alter_h"] is not None and v["alter_h"] >= REIFE_STUNDEN
    mit_zahlen = [v for v in videos if kennzahlen(v)["aufrufe"]]
    ohne_zahlen = [v["video"] for v in videos + bau_alle if not kennzahlen(v)["aufrufe"]]
    reif = [v for v in mit_zahlen if v["reif"]]
    # Rangliste aus reifen Videos; sind es weniger als 3, alle nehmen (als vorläufig markiert)
    gruppe = reif if len(reif) >= 3 else mit_zahlen
    vorlaeufig = gruppe is not reif or len(reif) < len(mit_zahlen)
    basis = bewerte(gruppe)
    nachzuegler = [v for v in mit_zahlen if v not in gruppe]
    if nachzuegler:
        # mit denselben Vergleichswerten einordnen, aber nicht in die Rangliste
        for v in nachzuegler:
            bewerte_einzeln(v, basis)

    rang = sorted([v for v in gruppe if v["punkte"] is not None], key=lambda v: v["punkte"], reverse=True)
    median_aufrufe = basis["reichweite"] or 0
    top2 = rang[:2]
    flop2 = rang[-2:][::-1] if len(rang) >= 4 else []

    entscheidungen = []
    for v in top2:
        entscheidungen.append({"video": v["video"], "regel": "top2", "aktion": "Fortsetzung oder neuer Blickwinkel nächste Woche"})
    for v in rang + nachzuegler:
        dq = v["k"]["durchschau"]
        hinweis = "" if v.get("reif") else f" (vorläufig, erst {v['alter_h']:.0f} h online)" if v.get("alter_h") is not None else " (vorläufig)"
        if dq is not None and dq < 0.5:
            entscheidungen.append({"video": v["video"], "regel": "durchschau<50", "vorlaeufig": bool(hinweis), "aktion": f"Hook zu schwach ({dq:.0%}): gleiches Thema mit neuem Hook neu testen{hinweis}"})
        if median_aufrufe and v["k"]["aufrufe"] and v["k"]["aufrufe"] > 3 * median_aufrufe:
            entscheidungen.append({"video": v["video"], "regel": "ausreisser", "vorlaeufig": bool(hinweis), "aktion": f"Ausreißer ({v['k']['aufrufe'] / median_aufrufe:.1f}× Median): Serie mit 3 Folgen{hinweis}"})

    # Bereiche
    bereiche = {}
    for v in rang:
        bereiche.setdefault(v.get("bereich") or "?", []).append(v["punkte"])
    b_rang = sorted(((b, round(statistics.fmean(p), 1), len(p)) for b, p in bereiche.items()), key=lambda x: x[1], reverse=True)
    n = len(b_rang)
    unten = {b for b, _, _ in b_rang[n - max(1, n // 3):]} if n >= 3 else set()
    verlauf = lade_verlauf(a.woche)
    b_status = {}
    for b, schnitt, anzahl in b_rang:
        serie = 0
        if b in unten:
            serie = 1
            for alt in reversed(verlauf):
                if b in (alt.get("bereiche_unteres_drittel") or []):
                    serie += 1
                else:
                    break
        aktion = "normal"
        if serie >= 3:
            aktion = "ersetzen"
        elif serie == 2:
            aktion = "halbieren"
        elif serie == 1:
            aktion = "beobachten"
        b_status[b] = {"schnitt": schnitt, "videos": anzahl, "wochen_unten": serie, "aktion": aktion}
        if aktion in ("halbieren", "ersetzen"):
            entscheidungen.append({"bereich": b, "regel": "unteres_drittel", "aktion": f"{serie} Wochen im unteren Drittel → Anteil {aktion}"})

    # Vorschlag für die nächste Woche: ca. 50 % Gewinner, 30 % Trends, 20 % Experimente
    n_gew = round(a.plaetze * 0.5)
    n_trend = round(a.plaetze * 0.3)
    n_exp = a.plaetze - n_gew - n_trend
    gewinner_plaetze = verteile(n_gew, {b: s["schnitt"] * (0.5 if s["aktion"] == "halbieren" else 0 if s["aktion"] == "ersetzen" else 1) for b, s in b_status.items()})

    # Uhrzeiten vergleichen (z. B. 12 Uhr gegen 18 Uhr)
    slots = {}
    for v in rang:
        g = zeit(v.get("gepostet"))
        if g:
            slots.setdefault(g.astimezone(BERLIN).strftime("%H:%M"), []).append(v["punkte"])
    uhrzeiten = {k: {"schnitt": round(statistics.fmean(p), 1), "videos": len(p)} for k, p in sorted(slots.items())}

    bau = bau_auswertung(bau_alle, mit_zahlen)

    ergebnis = {
        "woche": a.woche,
        "abgerufen": jetzt.isoformat(),
        "quellen": sorted(quelle_namen),
        "vorlaeufig": vorlaeufig,
        "gesamt_aufrufe": int(sum(v["k"]["aufrufe"] or 0 for v in mit_zahlen) + sum(x["aufrufe"] for x in bau["rangliste"])),
        "vergleichswerte": {k: (round(x, 3) if x else None) for k, x in basis.items()},
        "rangliste": [eintrag(v) for v in rang],
        "nachzuegler": [eintrag(v) for v in nachzuegler],
        "ohne_zahlen": ohne_zahlen,
        "fehlende_dateien": fehlend,
        "top2": [v["video"] for v in top2],
        "flop2": [v["video"] for v in flop2],
        "bereiche": b_status,
        "bereiche_unteres_drittel": sorted(unten),
        "entscheidungen": entscheidungen,
        "uhrzeiten": uhrzeiten,
        "vorschlag_naechste_woche": {"plaetze": a.plaetze, "gewinner": gewinner_plaetze, "trends": n_trend, "experiment": n_exp},
        "bau": bau,
    }
    ziel = Path(a.ausgabe) if a.ausgabe else ROOT / "content" / a.woche
    ziel.mkdir(parents=True, exist_ok=True)
    (ziel / "auswertung.json").write_text(json.dumps(ergebnis, ensure_ascii=False, indent=2) + "\n")
    (ziel / "auswertung.md").write_text(bericht(ergebnis))
    print(bericht(ergebnis))
    return 0


def ist_bau(v):
    return (v.get("bereich") or "").strip().lower() == "bau" or str(v.get("video", "")).startswith("bau-")


def bau_auswertung(bau_alle, erklaer):
    """Eigene Rangliste der Bau-Videos (100 = mittleres Bau-Video) und Vergleich der Formate."""
    mit = [v for v in bau_alle if kennzahlen(v)["aufrufe"]]
    if not mit:
        return {"rangliste": [], "vergleich": None, "empfehlung": None}
    reif = [v for v in mit if v["reif"]]
    gruppe = reif if len(reif) >= 2 else mit
    bewerte(gruppe)
    rang = sorted([v for v in gruppe if v["punkte"] is not None], key=lambda v: v["punkte"], reverse=True)

    def med(vs, key):
        w = [v["k"][key] for v in vs if v["k"][key] is not None]
        return statistics.median(w) if w else None

    vergleich = {
        "bau": {"videos": len(gruppe), "aufrufe_median": med(gruppe, "aufrufe"), "durchschau_median": med(gruppe, "durchschau"),
                "follower_pro_1000_median": med(gruppe, "follower")},
        "erklaer": {"videos": len(erklaer), "aufrufe_median": med(erklaer, "aufrufe"), "durchschau_median": med(erklaer, "durchschau"),
                    "follower_pro_1000_median": med(erklaer, "follower")},
    }
    empfehlung = None
    ba, ea = vergleich["bau"]["aufrufe_median"], vergleich["erklaer"]["aufrufe_median"]
    if ba and ea and len(gruppe) >= 3 and len(erklaer) >= 3:
        if ba > 2 * ea:
            empfehlung = f"Bau-Videos laufen klar besser ({ba / ea:.1f}× Aufrufe): YouTube bekommt das Bau-Video, ein zweites Bau-Video pro Tag testen."
        elif ba < 0.5 * ea:
            empfehlung = f"Bau-Videos laufen klar schlechter ({ba / ea:.1f}× Aufrufe): Titel und Hook der Bau-Videos ändern, nach 3 Wochen ohne Besserung auf 3 pro Woche reduzieren."
        else:
            empfehlung = "Beide Formate ähnlich: Takt beibehalten."
    return {"rangliste": [eintrag(v) for v in rang], "vergleich": vergleich, "empfehlung": empfehlung,
            "top": rang[0]["video"] if rang else None, "flop": rang[-1]["video"] if len(rang) >= 3 else None}


def bewerte_einzeln(v, basis):
    v["k"] = kennzahlen(v)
    roh = {"durchschau": v["k"]["durchschau"], "teilen_speichern": v["k"]["teilen_speichern"],
           "follower": v["k"]["follower"], "reichweite": v["k"]["aufrufe"]}
    summe = gew = 0.0
    v["teil"] = {}
    for key, w in GEWICHTE.items():
        if roh[key] is None or not basis[key]:
            continue
        r = min(roh[key] / basis[key], KAPPE)
        v["teil"][key] = round(r, 2)
        summe += w * r
        gew += w
    v["punkte"] = round(summe / gew * 100, 1) if gew else None
    v["vollstaendig"] = gew == sum(GEWICHTE.values())


def verteile(plaetze, gewichte):
    """Verteilt Plätze proportional (größte Reste), Bereiche mit Gewicht 0 bekommen nichts."""
    g = {b: w for b, w in gewichte.items() if w > 0}
    if not g:
        return {}
    summe = sum(g.values())
    roh = {b: plaetze * w / summe for b, w in g.items()}
    ganz = {b: int(x) for b, x in roh.items()}
    rest = plaetze - sum(ganz.values())
    for b in sorted(roh, key=lambda b: roh[b] - ganz[b], reverse=True)[:rest]:
        ganz[b] += 1
    return {b: n for b, n in sorted(ganz.items(), key=lambda x: -x[1]) if n}


def eintrag(v):
    k = v["k"]
    return {
        "video": v["video"], "woche": v.get("_woche"), "bereich": v.get("bereich"), "punkte": v["punkte"],
        "vollstaendig": v.get("vollstaendig"), "alter_h": v.get("alter_h"), "reif": v.get("reif"),
        "aufrufe": int(k["aufrufe"] or 0),
        "durchschau": round(k["durchschau"], 3) if k["durchschau"] is not None else None,
        "teilen_speichern_pro_1000": round(k["teilen_speichern"], 1) if k["teilen_speichern"] is not None else None,
        "follower_pro_1000": round(k["follower"], 1) if k["follower"] is not None else None,
        "anteile": v.get("teil"),
    }


def tsd(n):
    return f"{int(n):,}".replace(",", ".")


def bericht(e):
    pz = lambda x: "–" if x is None else f"{x:.0%}"
    z = lambda x: "–" if x is None else f"{x:.1f}"
    out = [f"# Auswertung {e['woche']}", ""]
    out.append(f"Stand: {e['abgerufen'][:16].replace('T', ' ')} · Quelle: {', '.join(e['quellen'])} · Aufrufe gesamt: {tsd(e['gesamt_aufrufe'])}")
    if e["vorlaeufig"]:
        out.append("")
        out.append("> **Vorläufig:** Nicht alle Videos sind schon 72 Stunden online. Die Nachzügler werden nächste Woche endgültig bewertet.")
    if e["gesamt_aufrufe"] < 2000:
        out.append("")
        out.append("> **Achtung, kleine Zahlen:** Unter 2.000 Aufrufen insgesamt ist vieles noch Zufall. Entscheidungen vorsichtig treffen.")
    if e["ohne_zahlen"] or e["fehlende_dateien"]:
        out.append("")
        out.append(f"> **Es fehlen Zahlen für:** {', '.join(e['ohne_zahlen'] + e['fehlende_dateien'])}")
    out += ["", "## Rangliste", "", "Punkte: 100 = so gut wie das mittlere Video der Woche.", "",
            "| # | Video | Bereich | Punkte | Aufrufe | Durchschau | Teilen+Speichern /1.000 | Follower /1.000 |",
            "|---|---|---|---|---|---|---|---|"]
    for i, v in enumerate(e["rangliste"], 1):
        out.append(f"| {i} | {v['video']} | {v['bereich']} | {z(v['punkte'])}{'' if v['vollstaendig'] else '*'} | {tsd(v['aufrufe'])} | {pz(v['durchschau'])} | {z(v['teilen_speichern_pro_1000'])} | {z(v['follower_pro_1000'])} |")
    if any(not v["vollstaendig"] for v in e["rangliste"]):
        out.append("")
        out.append("\\* nicht alle Kennzahlen vorhanden, Punkte aus den vorhandenen berechnet")
    if e["nachzuegler"]:
        out += ["", "## Zwischenstand (noch keine 72 Stunden online)", ""]
        for v in e["nachzuegler"]:
            out.append(f"- {v['video']} ({v['bereich']}): {z(v['punkte'])} Punkte nach {v['alter_h']:.0f} h, {tsd(v['aufrufe'])} Aufrufe")
    out += ["", "## Top 2 und Flop 2", ""]
    out.append(f"- **Top:** {', '.join(e['top2']) or '–'}")
    out.append(f"- **Flop:** {', '.join(e['flop2']) or '– (zu wenige Videos)'}")
    out += ["", "## Bereiche", "", "| Bereich | Ø Punkte | Videos | Wochen im unteren Drittel | Aktion |", "|---|---|---|---|---|"]
    for b, s in e["bereiche"].items():
        out.append(f"| {b} | {s['schnitt']} | {s['videos']} | {s['wochen_unten']} | {s['aktion']} |")
    out += ["", "## Was die Regeln sagen", ""]
    if e["entscheidungen"]:
        for d in e["entscheidungen"]:
            out.append(f"- **{d.get('video') or d.get('bereich')}:** {d['aktion']}")
    else:
        out.append("- Keine Regel ausgelöst.")
    if len(e.get("uhrzeiten") or {}) > 1:
        out += ["", "## Uhrzeiten", "", "| Uhrzeit | Ø Punkte | Videos |", "|---|---|---|"]
        for k, u in e["uhrzeiten"].items():
            out.append(f"| {k} | {u['schnitt']} | {u['videos']} |")
        if min(u["videos"] for u in e["uhrzeiten"].values()) < 3:
            out.append("")
            out.append("Noch zu wenige Videos pro Uhrzeit für ein sicheres Urteil.")
    b = e.get("bau") or {}
    if b.get("rangliste"):
        out += ["", "## Bau-Videos (eigene Rangliste)", "", "Punkte: 100 = so gut wie das mittlere Bau-Video.", "",
                "| # | Video | Punkte | Aufrufe | Durchschau | Teilen+Speichern /1.000 | Follower /1.000 |", "|---|---|---|---|---|---|---|"]
        for i, v in enumerate(b["rangliste"], 1):
            out.append(f"| {i} | {v['video']} | {z(v['punkte'])}{'' if v['vollstaendig'] else '*'} | {tsd(v['aufrufe'])} | {pz(v['durchschau'])} | {z(v['teilen_speichern_pro_1000'])} | {z(v['follower_pro_1000'])} |")
        vg = b.get("vergleich") or {}
        if vg:
            out += ["", "| Format | Videos | Aufrufe (Median) | Durchschau (Median) | Follower /1.000 (Median) |", "|---|---|---|---|---|"]
            for name, key in (("Erklär-Video", "erklaer"), ("Bau-Video", "bau")):
                x = vg[key]
                out.append(f"| {name} | {x['videos']} | {tsd(x['aufrufe_median'] or 0)} | {pz(x['durchschau_median'])} | {z(x['follower_pro_1000_median'])} |")
        if b.get("empfehlung"):
            out += ["", f"**Formate:** {b['empfehlung']}"]
    vs = e["vorschlag_naechste_woche"]
    out += ["", f"## Vorschlag für die nächsten {vs.get('plaetze', 7)} Erklär-Videos", ""]
    out.append("- **Gewinner (≈50 %):** " + (", ".join(f"{n}× {b}" for b, n in vs["gewinner"].items()) or "–"))
    out.append(f"- **Trends (≈30 %):** {vs['trends']} Videos zu aktuellen Themen, passend zu einem Bereich")
    out.append(f"- **Experimente (≈20 %):** {vs['experiment']} Videos mit neuem Bereich, Format oder Hook-Typ")
    out.append("")
    return "\n".join(out)


if __name__ == "__main__":
    sys.exit(main())
