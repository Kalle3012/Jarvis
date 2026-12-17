# Jarvis – automatische Kurzvideos

Jarvis baut animierte Erklärvideos für Instagram Reels, TikTok und YouTube Shorts, ohne Kamera und ohne Schnittprogramm.
Aus einer kurzen Szenen-Beschreibung (JSON) entsteht ein fertiges MP4 mit Animationen, eigener Musik, Soundeffekten und einem Cover-Bild.

Kanal-Konzept: **„Was dir keiner erklärt“**, kurze Erklärvideos zu wechselnden Themen (Geld, KI & Tech, Lernen, Kopf, Aktuelles). Welche Themen kommen, entscheiden jede Woche die Zahlen der letzten Videos und aktuelle Trends.

- Strategie und Entscheidungs-Regeln: [`content/strategie.md`](content/strategie.md)
- Wöchentlicher Ablauf (Zahlen → Auswertung → Trends → neue Woche): [`content/wochen-ablauf.md`](content/wochen-ablauf.md)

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
  wochen-ablauf.md   Anleitung für den automatischen Wochen-Lauf
  woche-01/          7 Szenen-Beschreibungen + posting.json (Texte, Hashtags, Titel)
  reserve/           Fertige Szenen für Fortsetzungen, wenn ein Bereich gut läuft
output/woche-01/     Fertige Videos (.mp4) und Cover (.jpg)
scripts/
  render-woche.sh    Rendert alle Videos einer Woche parallel
  preview.js         Schnelle Vorschau als Kontaktbogen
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

Geplant ist das Posten über **Buffer**. Buffer ist offizieller Partner von Instagram, TikTok und YouTube, und die kostenlose Version reicht für 3 Kanäle. Texte, Hashtags und YouTube-Titel für jedes Video stehen in `content/woche-01/posting.json`.

Einmalige Einrichtung (ca. 10 Minuten):
1. Kostenloses Konto bei buffer.com anlegen.
2. Instagram (Business- oder Creator-Konto), TikTok und YouTube verbinden.
3. Unter developers.buffer.com einen API-Schlüssel erstellen und Claude über das sichere Formular geben, nicht in den Chat.

Danach plant Claude die Videos automatisch für 18:00 Uhr ein.
