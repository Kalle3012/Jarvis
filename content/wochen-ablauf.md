# Wöchentlicher Ablauf (läuft automatisch jeden Mittwochabend)

Diese Anleitung befolgt Claude jede Woche. Sie ist so geschrieben, dass eine neue Sitzung ohne Vorwissen alles ausführen kann.

**Rhythmus:** Eine Woche läuft von **Freitag bis Donnerstag** (Woche 1: Fr 18.12. bis Do 24.12.2026).
Am Mittwochabend wird die nächste Woche gebaut und eingeplant, also die Woche, die zwei Tage später am Freitag beginnt.
Ab Woche 2 gibt es **3 Videos pro Tag (21 pro Woche)**: Erklär-Videos um 12:00 und 18:00 Uhr, dazu um 21:00 Uhr ein **Bau-Video** (ohne Stimme, siehe `strategie.md`).
**YouTube erlaubt über Buffer nur 1 Video pro Tag.** Darum bekommen das 12-Uhr-Video und das Bau-Video in `posting.json` das Feld `"plattformen": ["instagram", "tiktok"]`, und YouTube zeigt jeden Tag das 18-Uhr-Video.
**Jedes Video ist mindestens 60 Sekunden lang.** `studio/render-woche.sh` bricht bei kürzeren Videos ab.

| Woche | Zeitraum | Uhrzeiten |
|---|---|---|
| woche-01 | 18.–24.12.2026 | 18:00, dazu Sa–Mo 12:00 (Test); 24.12. nur 12:00 · Bau-Video Sa–Mi 21:00 |
| woche-02 | 25.–31.12.2026 | 25./26.12.: 11:00 + 17:00 + Bau 20:00 · 31.12.: 11:00 + 15:00 + Bau 18:00 · sonst 12:00 + 18:00 + Bau 21:00 · **30.12., 18:00 fest: `content/woche-02/fix-vorsaetze.json`** |
| woche-03 | 01.–07.01.2027 | 01.01.: 14:00 + 19:00 + Bau 21:00 · sonst 12:00 + 18:00 + Bau 21:00 |
| ab woche-04 | Fr–Do | 12:00 + 18:00 + Bau 21:00 |

**Buffer-Limit:** Der kostenlose Plan erlaubt höchstens 10 geplante Posts pro Kanal. Bei 3 Posts pro Tag reicht das für gut 3 Tage. Darum plant der Mittwochs-Lauf die ersten Tage ein, und der **Tages-Check** (jeden Abend um 19:47 Uhr außer mittwochs, `tages-check.md`) füllt die frei gewordenen Plätze auf (`buffer.js schedule` ist dafür gebaut: Was nicht passt, wird als „übersprungen“ gemeldet und beim nächsten Lauf ergänzt).
Der Tages-Check holt auch die Zahlen und beantwortet Kommentare. Mittwochs übernimmt der Wochen-Lauf das (Schritt 0 bis 1b).

Alle Befehle laufen im Repo-Ordner. `scripts/buffer.js` braucht keinen Schlüssel im Code: Der Netzwerk-Proxy der Cloud-Umgebung setzt ihn ein.
**Buffer-API-Limit: 600 Anfragen pro 24 Stunden** (kostenloser Plan). Der Wochen-Lauf braucht normal 60–120. Befehle nicht unnötig wiederholen
(`status` erst am Anfang und am Ende, `--dry-run` einmal). Meldet ein Befehl „Tageslimit erreicht“, den Rest nach der genannten Uhrzeit nicht erzwingen:
Was fehlt, plant der nächste Tages-Check nach. Im Bericht erwähnen.

## 0. Läuft die aktuelle Woche?

```bash
node scripts/buffer.js status woche-XX      # XX = laufende Woche
```

- Steht ein Post auf `error` oder fehlt einer: Ursache lesen und erneut einplanen
  (`node scripts/buffer.js schedule woche-XX --start <Freitag> --only <Tag>`). Doppelte Posts entstehen dabei nicht.
- Liegt ein Termin schon in der Vergangenheit, nicht nachholen. Im Bericht erwähnen.
- `buffer.js check` meldet getrennte Kanäle oder eine pausierte Warteschlange: im Bericht klar sagen, was der Nutzer in Buffer tun muss.
- Repo-Größe prüfen: `gh api repos/Kalle3012/Jarvis --jq .size` (in KB). Über 4.000.000 (4 GB): im Bericht melden und eine Lösung vorschlagen
  (GitHub empfiehlt Repos unter 5 GB; die MP4s fertiger Wochen räumt der Tages-Check freitags aus dem Arbeitsstand).

## 1. Zahlen holen

Die Zahlen kommen kostenlos direkt aus Buffer (kein Zusatzdienst nötig):

```bash
node scripts/buffer.js stats woche-(XX-1)   # vorige Woche (Nachzügler, jetzt endgültig)
node scripts/buffer.js stats woche-XX       # laufende Woche (Zwischenstand)
```

- Schreibt je Woche `content/woche-XX/zahlen.json` im Format von `scripts/auswertung.py`: pro Video und Plattform
  Aufrufe, Likes, Kommentare, Teilen, Speichern, neue Follower, Reichweite, Ø Wiedergabe (falls Buffer sie liefert), Link zum Post.
- Nur gesendete Posts zählen. Ist noch keiner gesendet, schreibt das Skript nichts.
- Liefert eine Plattform einen Wert nicht (z. B. Ø Wiedergabe), fehlt er einfach. Die Rohdaten stehen im Feld `roh`.
  Hat der Nutzer Screenshots geschickt, fehlende Werte daraus von Hand ergänzen.
- **Fehlende Werte weglassen, nie schätzen oder erfinden.** Im Bericht sagen, was fehlt.
- `zahlen.json` beider Wochen committen.

## 1b. Kommentare beantworten und Wünsche sammeln

Genau wie im Tages-Check, Schritt 3 und 4 (`content/tages-check.md`): offene Kommentare holen, nach den Regeln dort antworten,
Themenwünsche in `content/themen-wuensche.md` eintragen, gemeldete Fehler prüfen (`content/fehler-log.md`).

## 2. Auswerten

```bash
python3 scripts/auswertung.py woche-XX --mit woche-(XX-1)
```

- Schreibt `content/woche-XX/auswertung.md` und `auswertung.json`: Punkte je Video, Top 2, Flop 2, Bereiche und ausgelöste Regeln.
- Videos unter 72 Stunden zählen als „Zwischenstand“ und werden nächste Woche endgültig bewertet.
- Zusätzlich kurz selbst begründen, warum ein Video gut oder schlecht lief (Hook, Thema, Länge, Format).
- Bei sehr kleinen Zahlen (die Auswertung warnt) Regeln mit Augenmaß anwenden und nicht nach einem einzelnen Video umsteuern.

## 3. Trends und Vorbilder recherchieren (immer, vor der Themenwahl)

- Websuche (Deutsch und Englisch): Was läuft gerade besonders gut auf TikTok, Instagram Reels und YouTube Shorts?
  Formate, Hooks, Länge, Aufbau, Themen und Hashtags in Deutschland, dazu Wissens- und Bau-Videos im Besonderen.
- Was ist in Deutschland gerade Thema (News, Feiertage, Jahreszeit)? Die Tages-Check-Notizen der Woche in `content/trends.md` mitlesen.
- Ergebnis als neuen Eintrag oben in `content/trends.md` festhalten: Erkenntnisse, 2–3 konkrete Änderungen für diese Woche
  („Umgesetzt“), Themen-Ideen mit geprüften Fakten und Quellen. Muster übernehmen, nichts kopieren, keine Creator-Namen.
- Die Änderungen auch wirklich umsetzen (Hooks, Aufbau, Bau-Vorlagen, Studio). Ideen aus den Vorwochen in der Auswertung
  nachprüfen: Was besser lief, bleibt; was schlechter lief, fliegt raus.
- Nur Trends nehmen, die zu einem Bereich passen und sich seriös erklären lassen.
- Keine Panikmache, keine unbestätigten Gerüchte, keine politischen Lager-Themen.

## 4. Woche planen (14 Erklär-Videos + 7 Bau-Videos)

- Mix laut `auswertung.json` → `vorschlag_naechste_woche`: ca. 7 Gewinner-Fortsetzungen, 4 Trends, 3 Experimente.
- Die Uhrzeit mit den besseren Zahlen (Tabelle „Uhrzeiten“ in der Auswertung) bekommt die stärksten Themen. Erst ab 3 Videos pro Uhrzeit ernst nehmen.
- Regeln aus der Auswertung umsetzen: Top 2 bekommen eine Fortsetzung, schwache Hooks einen neuen Versuch, Ausreißer eine 3-teilige Serie.
- `content/themen-wuensche.md` lesen: Passt ein Wunsch (oft gewünscht, seriös erklärbar), wird er eines der Videos. Im Post-Text dann „Ihr habt gefragt: …“, Status auf `geplant woche-YY` setzen.
- `content/fehler-log.md` lesen (falls vorhanden): Derselbe Fehler darf nicht noch einmal passieren.
- **Jede Woche eine 3-teilige Serie** an drei Tagen hintereinander um 18 Uhr (Regeln in `strategie.md` → Serien; Spec-Feld `"teil": "Teil 1/3"`).
- Fertige Videos aus `content/reserve/` nutzen, wenn ihr Bereich gerade läuft (alle schon im Studio-Format mit Sprechtext): Datei nach `content/woche-YY/0N-name.json` verschieben, `id` gleich dem Dateinamen setzen, `partLabel` und CTA anpassen. Der Ordner `v1/` enthält nur alte Fassungen ohne Stimme, nicht benutzen.
- Feste Termine beachten (siehe Tabelle oben). `content/woche-02/fix-vorsaetze.json` ist fertig (Studio-Format): umbenennen in `0N-vorsaetze.json`, `id` anpassen, in `posting.json` auf den 30.12., 18:00 legen.
- Reihenfolge: Bereiche abwechseln, auch zwischen 12- und 18-Uhr-Video desselben Tages.
- CTA: Das 18-Uhr-Video hat den „Morgen“-Teaser auf das 18-Uhr-Video des nächsten Tages. Das 12-Uhr-Video endet mit „Folge für mehr“ (oder „Teilen hilft“, wenn es zum Weiterschicken passt). Das letzte Video der Woche endet mit „Folge für mehr“.
- Lieber weniger Videos als schwache: Fehlt ein gutes Thema, bleibt ein 12-Uhr-Platz leer.
- **Bau-Videos (7, jeden Abend):** kein Haus zweimal gleich. Mischen nach `strategie.md` → Format Bau-Video (Lage, Größe, Dach, Wände, Fassade, Pool).
  Was laut Auswertung (Abschnitt „Bau-Videos“) gut lief, öfter; Schwaches seltener. Die Schluss-Karte kündigt das Bau-Video vom nächsten Tag an („Morgen: …“), das letzte der Woche sagt „Jeden Abend ein neues *Haus*.“

## 5. Videos bauen (Studio mit Stimme)

**Jedes Erklär-Video hat eine Sprecher-Stimme.** Gebaut wird nur noch mit dem Studio (`studio/README.md` lesen!).
Bau-Videos: Abschnitt 5b.
Die alte Engine (`engine/render.js`, ohne Stimme) wird nicht mehr benutzt.

- Einrichten einmal pro Sitzung (macht `render-woche.sh` auch selbst): `pip install -q -r studio/requirements.txt`
  und `studio/setup-stimme.sh` (Sprecher-Stimme Qwen3-TTS, ca. 3–6 Minuten beim ersten Mal). Schlägt es fehl:
  Fehler lesen und beheben (Netz zu pypi.org/huggingface.co?), nie mit der alten Stimme ausweichen.
- Für jedes Video `content/woche-YY/0N-name.json` mit `"studio": 2` schreiben. Beispiele: `content/woche-01/01-…` bis `10-…`.
  - Jede Szene hat einen Sprechtext `say`. Erst das Skript schreiben (laut gedacht, kurze Sätze, ca. 175–195 Wörter für 60–70 Sekunden), dann die Bilder.
    Mehr Länge heißt mehr Inhalt, nicht mehr Füllwörter: ein Beispiel, ein häufiger Irrtum, eine Studie oder „So prüfst du es selbst“.
  - Formate abwechseln (Vergleich, Checkliste, Mythos-Check, Quiz, Experiment, Warnung …), der Look bleibt gleich.
  - Jede Zahl nachrechnen, jede Studie mit Quelle in `note`. Finanz-Videos bekommen im CTA `disclaimer`.
- Kontaktbogen je Video ansehen: `node studio/render.js <spec> --sheet k.jpg --every 1.0`.
  Nichts abgeschnitten, nichts überlappt, Untertitel unten frei.
- Rendern und prüfen: `studio/render-woche.sh woche-YY` (rendert alle Erklär-Specs mit `"studio": 2` und alle Bau-Specs `bau-*.json`, prüft Aussprache und Lautheit und bricht unter 60 s ab; ca. 4 Minuten pro Erklär-Video).
  - Steht bei einem Abschnitt `!!` (Spracherkennung versteht ihn schlecht, obwohl die Stimme schon bis zu 4-mal neu gesprochen hat):
    Satz umformulieren (mit `studio/probe.py` testen) oder das Wort ins `LEXIKON_QWEN` in `studio/voice.py` aufnehmen,
    dann nur dieses Video neu rendern (`studio/render-woche.sh woche-YY content/woche-YY/0N-name.json`).
  - Ziel: Wortfehler unter 5 %, Mischung mit Musik unter 12 %, Lautheit −14 LUFS.
- Kontaktbogen der fertigen MP4 ansehen:
  `ffmpeg -i X.mp4 -vf "fps=1/2,scale=216:384,tile=8x3" -frames:v 1 k.jpg`

## 5b. Bau-Videos bauen (ohne Stimme)

- Für jedes Bau-Video `content/woche-YY/bau-0N-name.json` mit `"studio": "bau"` schreiben. Beispiele: `content/woche-01/bau-01-luecke.json` bis `bau-05-tiny.json`, alle Felder in `studio/README.md` → Bau-Videos.
- Zu 2–3 Schritten eine Fakt-Karte (`fakten`, max. 110 Zeichen, nachgeprüft). Titel höchstens 22 Zeichen pro Zeile.
- Kontaktbogen ansehen: `node studio/render-bau.js <spec> --sheet k.jpg --every 4`. Haus gut im Bild, nichts verdeckt die Karten, Abendbild schön.
- Gerendert werden sie von `studio/render-woche.sh` mit (ca. 5–7 Minuten pro Video). Länge mindestens 60 s (das Skript prüft es).

## 6. Texte schreiben und einplanen

1. `content/woche-YY/posting.json` schreiben (wie in Woche 1): Text, Hashtags, YouTube-Titel (max. 100 Zeichen, endet auf `#shorts`), `bereich`.
   **Jeder Post bekommt ein eigenes Feld `uhrzeit`** (z. B. `"12:00"`, `"18:00"`, `"21:00"`, Feiertage laut Tabelle oben). Posts am selben Tag haben dieselbe `tag`-Nummer.
   Bau-Videos: `"bereich": "Bau"`, `"plattformen": ["instagram", "tiktok"]`, Text mit einer Frage zum Kommentieren (z. B. „Würdest du so schmal wohnen?“), Hashtags wie `#hausbau #bauen #architektur #satisfying`.
2. Committen und pushen (Branch `claude/upbeat-ptolemy-sm8se1`).
3. Einplanen, erst als Probelauf, dann echt:
   ```bash
   node scripts/buffer.js plan     woche-YY --start <Freitag JJJJ-MM-TT>
   node scripts/buffer.js schedule woche-YY --start <Freitag> --dry-run
   node scripts/buffer.js schedule woche-YY --start <Freitag>
   ```
   - Videos werden direkt zu Buffer hochgeladen. Klappt das nicht, nimmt das Skript automatisch die öffentliche GitHub-URL (darum vorher pushen).
   - Lehnt Buffer ein einzelnes Feld ab, entfernt das Skript nur dieses Feld und versucht es erneut.
   - Kostenloser Plan: max. 10 geplante Posts pro Kanal. Was nicht passt, wird als „übersprungen“ gemeldet und vom Tages-Check nachgeplant. Das ist normal und kein Fehler.
4. `content/woche-YY/buffer-status.json` committen und pushen.

## 7. Bericht an den Nutzer

Kurz und auf Deutsch, als letzte Nachricht der Sitzung:
- Läuft die aktuelle Woche? (Status aus Schritt 0)
- Top 2 und Flop 2 mit Zahlen. Was daraus folgt.
- Die Themen der neuen Woche, mit Datum und Uhrzeit.
- Probleme und was der Nutzer tun muss (nur wenn wirklich nötig).
