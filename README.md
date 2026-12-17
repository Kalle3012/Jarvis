# Jarvis – automatische Kurzvideos

Jarvis baut animierte Erklärvideos für Instagram Reels, TikTok und YouTube Shorts, ohne Kamera und ohne Schnittprogramm.
Aus einer kurzen Szenen-Beschreibung (JSON) entsteht ein fertiges MP4 mit Animationen, eigener Musik, Soundeffekten und einem Cover-Bild.

Kanal-Konzept: **„Was dir keiner erklärt“**, kurze Erklärvideos zu wechselnden Themen (Geld, KI & Tech, Lernen, Kopf, Aktuelles). Welche Themen kommen, entscheiden jede Woche die Zahlen der letzten Videos und aktuelle Trends.

- **Einrichtung (einmalig):** [`SETUP.md`](SETUP.md)
- Strategie und Entscheidungs-Regeln: [`content/strategie.md`](content/strategie.md)
- Wöchentlicher Ablauf (Zahlen → Auswertung → Trends → neue Woche): [`content/wochen-ablauf.md`](content/wochen-ablauf.md)
- Auftrag des automatischen Wochen-Laufs: [`content/wochen-auftrag.md`](content/wochen-auftrag.md)

## Ordner

```
engine/            Video-Engine
  template.html      Bühne 1080×1920 (Hintergrund, Kopfzeile, Maskottchen)
  style.css          Design
  engine.js          Szenentypen und Zeitachse (jedes Bild exakt berechnet)
  music.py           Musik- und Soundeffekt-Generator (lizenzfrei, synthetisch)
  render.js          Rendert JSON → MP4 + Cover-JPG
content/
  strategie.md       Themenbereiche, Wochen-Mix, Kennzahlen, Regeln, Themen-Speicher
  wochen-ablauf.md   Anleitung für den automatischen Wochen-Lauf (jeden Mittwoch)
  wochen-auftrag.md  Auftragstext des geplanten Wochen-Laufs
  woche-01/          7 Szenen-Beschreibungen + posting.json (Texte, Hashtags, Titel, Uhrzeiten)
  woche-02/          feste Termine der nächsten Woche (z. B. Vorsätze am 30.12.)
  reserve/           Fertige Szenen für Fortsetzungen, wenn ein Bereich gut läuft
output/
  woche-01/          Fertige Videos (.mp4), Cover (.jpg), uebersicht.jpg
  profil/            Profilbild und YouTube-Banner
scripts/
  render-woche.sh    Rendert alle Videos einer Woche parallel
  preview.js         Schnelle Vorschau als Kontaktbogen
  buffer.js          Plant eine Woche über Buffer auf Instagram, TikTok und YouTube
  auswertung.py      Bewertet die Zahlen einer Woche nach den Regeln der Strategie
  profil.js          Erzeugt Profilbild und Banner neu
```

## Benutzen

Voraussetzungen: Node.js mit Playwright/Chromium, Python 3 mit numpy, ffmpeg.

```bash
# ein Video rendern (ca. 2 Minuten)
node engine/render.js content/woche-01/01-zinseszins.json output/woche-01/01-zinseszins.mp4

# ganze Woche rendern
scripts/render-woche.sh woche-01

# Vorschau-Bilder ohne komplettes Rendern
node scripts/preview.js content/woche-01/01-zinseszins.json vorschau.png
```

## Szenentypen

Jedes Video hat `series` (Themenbereich, oben links), `partLabel` (oben rechts), `accent` (Farbe) und eine Liste von Szenen mit `type` und `dur` (Sekunden). Im Text färben Markierungen Wörter ein:
`*Akzentfarbe*`, `#rot#`, `^grün^`. Ein geschütztes Leerzeichen (`\u00a0`) hält z. B. „100 €“ zusammen.

| Typ | Wofür | Wichtige Felder |
|---|---|---|
| `hook` | Einstieg, Wort für Wort | `kicker`, `lines`, `size` (xl/l/m/s) |
| `text` | Aussage mit Hervorhebung | `kicker`, `lines`, `sub`, `note` |
| `counter` | Große Zahl zählt hoch/runter | `label`, `from`, `to`, `suffix`, `color` |
| `compare` | Zwei Karten mit Balken | `title`, `items[] {name, detail, value, color}`, `result` |
| `line` | Wachstums-Kurve | `series[] {name, color, points, dashed}`, `xlabels`, `gap` |
| `bars` | Säulen-Diagramm | `items[] {label, value, text, color}`, `axis` |
| `list` | Punkte mit Icons | `items[] {icon: check/cross/1/2/3, text}` |
| `quiz` | Frage mit Auflösung | `question`, `options`, `correct`, `revealAt` |
| `dots` | Viele Punkte (z. B. Firmen im ETF) | `count`, `cols`, `label`, `failText` |
| `cta` | Abschluss, Folgen, Hinweis | `kicker`, `lines` |

## Posten

Gepostet wird über **Buffer** (offizieller Partner von Instagram, TikTok und YouTube; der kostenlose Plan reicht für 3 Kanäle).
Einrichtung: [`SETUP.md`](SETUP.md). Der API-Schlüssel steht nie im Code oder im Repo: In der Cloud-Sitzung setzt der Netzwerk-Proxy ihn ein, lokal kommt er aus `BUFFER_API_KEY`.

```bash
node scripts/buffer.js check                                   # Kanäle gefunden? Probleme?
node scripts/buffer.js test                                    # Entwurf je Kanal anlegen und löschen (veröffentlicht nichts)
node scripts/buffer.js plan     woche-01 --start 2026-12-18    # Zeitplan ansehen
node scripts/buffer.js schedule woche-01 --start 2026-12-18    # einplanen (--dry-run, --only 1,3, --plattform ig,tt,yt)
node scripts/buffer.js status   woche-01                       # geplant / gepostet / Fehler, mit Links
node scripts/buffer.js delete   woche-01 --only 4              # geplante Posts wieder entfernen
```

- Uhrzeit, Zeitzone und Feiertags-Uhrzeiten stehen in `posting.json` (`uhrzeit`, `zeitzone`, `feiertage`). Ein Post mit eigenem Feld `uhrzeit` bekommt genau diese Zeit, so sind 2 Videos pro Tag möglich (12:00 und 18:00).
- Feld `plattformen` je Post schränkt die Kanäle ein (YouTube erlaubt über Buffer nur 1 Video pro Tag).
- Kostenloser Buffer-Plan: max. 10 geplante Posts pro Kanal. Was nicht passt, meldet das Skript als „übersprungen“, der Sonntags-Lauf plant es nach.
- Videos werden zu Buffer hochgeladen. Geht das nicht, nimmt das Skript die öffentliche GitHub-URL, fest auf einen Commit.
- Erneutes Ausführen erzeugt keine Dubletten (`buffer-status.json` und Abgleich mit der Buffer-Warteschlange).

## Auswerten

```bash
python3 scripts/auswertung.py woche-01                # liest content/woche-01/zahlen.json
python3 scripts/auswertung.py woche-02 --mit woche-01 # inkl. Nachzügler der Vorwoche
```

Ergebnis: `auswertung.md` (Rangliste, Top/Flop, Bereiche, ausgelöste Regeln, Uhrzeiten im Vergleich, Vorschlag für die nächsten 14 Videos) und `auswertung.json`.
