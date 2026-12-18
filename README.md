# Jarvis – automatische Kurzvideos

Jarvis baut animierte Erklärvideos für Instagram Reels, TikTok und YouTube Shorts, ohne Kamera und ohne Schnittprogramm.
Aus einem Sprechtext mit Szenen-Beschreibung (JSON) entsteht ein fertiges MP4 mit **deutscher Sprecher-Stimme**, Wort-für-Wort-Untertiteln, Notizbuch-Animationen, eigener Musik, Soundeffekten und einem Cover-Bild.
Alles läuft kostenlos und lokal: Sprecher-Stimme mit Qwen3-TTS (Apache 2.0), Wort-Zeiten mit wav2vec2 (Apache 2.0), Aussprache-Prüfung mit Whisper (MIT), keine Abos, keine API-Kosten.

Kanal-Konzept: **„Was dir keiner erklärt“**, Erklärvideos (mindestens 60 Sekunden) zu wechselnden Themen (Geld, KI & Tech, Lernen, Kopf, Aktuelles). Welche Themen kommen, entscheiden jede Woche die Zahlen der letzten Videos und aktuelle Trends.
Dazu jeden Abend ein **Bau-Video**: Ein Haus entsteht Stein für Stein in 3D, mit Bagger, Kran, Bau-Fakten und Musik, ohne Stimme. Takt: 3 Videos pro Tag (12, 18 und 21 Uhr).

- **Einrichtung (einmalig):** [`SETUP.md`](SETUP.md)
- Strategie und Entscheidungs-Regeln: [`content/strategie.md`](content/strategie.md)
- Wöchentlicher Ablauf (Zahlen → Auswertung → Trends → neue Woche): [`content/wochen-ablauf.md`](content/wochen-ablauf.md)
- Täglicher Check (Posts nachplanen, Zahlen, Kommentare beantworten): [`content/tages-check.md`](content/tages-check.md)
- Aufträge der automatischen Läufe (Mittwoch + täglich): [`content/wochen-auftrag.md`](content/wochen-auftrag.md)

## Ordner

```
studio/            Video-Studio mit Stimme (aktuell, Anleitung: studio/README.md)
  voice.py           Sprecher-Stimme mit exakten Wortzeiten, Abhören + Neu-Sprechen, Aussprache-Lexikon
  qwen_stimme.py     spricht mit Qwen3-TTS (Sprecher B) und richtet die Wörter aus (läuft in ~/.venvs/qwen)
  setup-stimme.sh    richtet die Stimme ein (Python-Umgebung + Modelle, feste Versionen)
  stimme/            Referenz-Aufnahme und Beschreibung von Sprecher B
  check.py           Prüft die Aussprache per Spracherkennung (Whisper)
  probe.py           Testet einzelne Sätze mehrmals auf Aussprache (schnell, ohne Video)
  render.js          Spec → Stimme → Bilder → Mischung → MP4 + Cover
  engine.js          Zeitachse, Untertitel, Animationen (synchron zur Stimme)
  scenes.js          Szenentypen (Vergleich, Kurve, Balken, Liste, Quiz, Mythos …)
  mascot.js          Sprechende Glühbirne (Mund folgt der Stimme)
  icons.js           Handgezeichnete Icons
  render-woche.sh    Rendert und prüft alle Videos einer Woche (Erklär- und Bau-Videos)
  bau/               Bau-Videos: 3D-Baustelle (bau.js, three.js in vendor/), Karten (bau.html, bau.css)
  render-bau.js      Bau-Spec → Bilder → Musik + Baustellen-Geräusche → MP4 + Cover
  requirements.txt   Python-Pakete (pip install -r studio/requirements.txt)
engine/            Alte Engine ohne Stimme (nur noch music.py wird benutzt: Musik und Soundeffekte)
content/
  strategie.md       Themenbereiche, Wochen-Mix, Kennzahlen, Regeln, Themen-Speicher
  wochen-ablauf.md   Anleitung für den automatischen Wochen-Lauf (jeden Mittwoch)
  wochen-auftrag.md  Auftragstexte der geplanten Läufe (Wochen-Lauf, Tages-Check)
  tages-check.md     Anleitung für den täglichen Check (außer mittwochs)
  themen-wuensche.md Themenwünsche aus den Kommentaren (ohne Namen)
  kommentare-log.json beantwortete Kommentare (nur ID und unsere Antwort)
  woche-01/          10 Studio-Specs, 5 Bau-Specs (bau-*.json) + posting.json (Texte, Hashtags, Titel, Uhrzeiten); v1/ = alte Fassungen
  woche-02/          feste Termine der nächsten Woche (z. B. Vorsätze am 30.12.)
  reserve/           Fertige Szenen für Fortsetzungen, wenn ein Bereich gut läuft
output/
  woche-01/          Fertige Videos (.mp4), Cover (.jpg). Nach einer abgeschlossenen Woche werden die MP4s aus dem
                     Arbeitsstand entfernt (bleiben in der Git-Historie und auf den Plattformen), damit das Repo klein bleibt.
  profil/            Profilbild und YouTube-Banner
scripts/
  buffer.js          Plant über Buffer (Instagram, TikTok, YouTube), holt Zahlen, beantwortet Kommentare
  auswertung.py      Bewertet die Zahlen einer Woche nach den Regeln der Strategie
  profil.js          Erzeugt Profilbild und Banner neu
```

## Benutzen

Voraussetzungen: Node.js mit Playwright/Chromium, Python 3, ffmpeg, `pip install -r studio/requirements.txt`
und `studio/setup-stimme.sh` (Stimme: Python-Umgebung mit Torch und Modelle von huggingface.co, ca. 10 GB, 3–6 Minuten).
Die Spracherkennung lädt `check.py` beim ersten Start von GitHub (ca. 380 MB, danach im Cache).

```bash
# ein Video rendern (Stimme, Bilder, Mischung; ca. 4 Minuten)
node studio/render.js content/woche-01/01-zinseszins.json output/woche-01/01-zinseszins.mp4

# Kontaktbogen (1 Bild pro Sekunde) zum Prüfen des Layouts
node studio/render.js content/woche-01/01-zinseszins.json --sheet k.jpg --every 1.0

# Aussprache prüfen (Stimme allein und im fertigen Video unter Musik)
python3 studio/check.py content/woche-01/01-zinseszins.json --video output/woche-01/01-zinseszins.mp4

# ganze Woche rendern und prüfen
studio/render-woche.sh woche-01
```

Spec-Format, Sprechtext-Regeln, Szenentypen und Qualitäts-Grenzen: [`studio/README.md`](studio/README.md).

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
node scripts/buffer.js stats    woche-01                       # echte Zahlen je Post → content/woche-01/zahlen.json
node scripts/buffer.js kommentare --tage 3                     # offene Kommentare unter unseren Videos
node scripts/buffer.js antworten antworten.json --dry-run      # Antworten senden (max. 20 pro Tag, keine Links)
```

- Uhrzeit, Zeitzone und Feiertags-Uhrzeiten stehen in `posting.json` (`uhrzeit`, `zeitzone`, `feiertage`). Ein Post mit eigenem Feld `uhrzeit` bekommt genau diese Zeit, so sind 2 Videos pro Tag möglich (12:00 und 18:00).
- Feld `plattformen` je Post schränkt die Kanäle ein (YouTube erlaubt über Buffer nur 1 Video pro Tag).
- Kostenloser Buffer-Plan: max. 10 geplante Posts pro Kanal. Was nicht passt, meldet das Skript als „übersprungen“, der Tages-Check plant es nach.
- Videos werden zu Buffer hochgeladen. Geht das nicht, nimmt das Skript die öffentliche GitHub-URL, fest auf einen Commit.
- Erneutes Ausführen erzeugt keine Dubletten (`buffer-status.json` und Abgleich mit der Buffer-Warteschlange).
- **API-Limit (kostenloser Plan): 600 Anfragen pro 24 Stunden, 150 pro 15 Minuten.** Das Skript fragt darum Listen ab statt jeden Post einzeln
  (`status` ≈ 2–3 Anfragen, `stats` ≈ 1–2, `schedule` ≈ 5 + 1 pro neuem Post) und zeigt am Ende, wie viele Anfragen es gebraucht hat und wie viele übrig sind.
  Ist das Tageslimit erreicht, hört es sofort auf und nennt die Uhrzeit, ab der es wieder geht. Geplante Posts veröffentlicht Buffer trotzdem.

## Auswerten

Die Zahlen kommen kostenlos aus Buffer (`buffer.js stats`), kein Zusatzdienst nötig.

```bash
node scripts/buffer.js stats woche-01                 # schreibt content/woche-01/zahlen.json
python3 scripts/auswertung.py woche-01                # liest content/woche-01/zahlen.json
python3 scripts/auswertung.py woche-02 --mit woche-01 # inkl. Nachzügler der Vorwoche
```

Ergebnis: `auswertung.md` (Rangliste, Top/Flop, Bereiche, ausgelöste Regeln, Uhrzeiten im Vergleich, Vorschlag für die nächsten 14 Videos) und `auswertung.json`.
