# Wöchentlicher Ablauf (läuft automatisch jeden Mittwochabend)

Diese Anleitung befolgt Claude jede Woche. Sie ist so geschrieben, dass eine neue Sitzung ohne Vorwissen alles ausführen kann.

**Rhythmus:** Eine Woche läuft von **Freitag bis Donnerstag** (Woche 1: Fr 18.12. bis Do 24.12.2026).
Am Mittwochabend wird die nächste Woche gebaut und eingeplant, also die Woche, die zwei Tage später am Freitag beginnt.

| Woche | Zeitraum | Besonderheiten |
|---|---|---|
| woche-01 | 18.–24.12.2026 | 24.12. um 12:00 Uhr |
| woche-02 | 25.–31.12.2026 | 25./26./31.12. um 12:00 Uhr; **30.12. fest: `content/woche-02/fix-vorsaetze.json`** |
| woche-03 | 01.–07.01.2027 | 01.01. um 14:00 Uhr |
| ab woche-04 | Fr–Do | 18:00 Uhr |

Alle Befehle laufen im Repo-Ordner. `scripts/buffer.js` braucht keinen Schlüssel im Code: Der Netzwerk-Proxy der Cloud-Umgebung setzt ihn ein.

## 0. Läuft die aktuelle Woche?

```bash
node scripts/buffer.js status woche-XX      # XX = laufende Woche
```

- Steht ein Post auf `error` oder fehlt einer: Ursache lesen und erneut einplanen
  (`node scripts/buffer.js schedule woche-XX --start <Freitag> --only <Tag>`). Doppelte Posts entstehen dabei nicht.
- Liegt ein Termin schon in der Vergangenheit, nicht nachholen. Im Bericht erwähnen.
- `buffer.js check` meldet getrennte Kanäle oder eine pausierte Warteschlange: im Bericht klar sagen, was der Nutzer in Buffer tun muss.

## 1. Zahlen holen

- Für jedes Video der **laufenden und der vorigen Woche** pro Plattform (Instagram, TikTok, YouTube) erfassen:
  Aufrufe, Durchschauquote (oder Ø Wiedergabedauer in Sekunden), Likes, Kommentare, Teilen, Speichern, neue Follower.
- Quelle: Windsor.ai-Konnektor. Ist er nicht verbunden: Buffer-Statistik oder Screenshots, die der Nutzer geschickt hat.
- Speichern in `content/woche-XX/zahlen.json`. Das Format steht oben in `scripts/auswertung.py`.
- **Fehlende Werte weglassen, nie schätzen oder erfinden.** Im Bericht sagen, was fehlt.

## 2. Auswerten

```bash
python3 scripts/auswertung.py woche-XX --mit woche-(XX-1)
```

- Schreibt `content/woche-XX/auswertung.md` und `auswertung.json`: Punkte je Video, Top 2, Flop 2, Bereiche und ausgelöste Regeln.
- Videos unter 72 Stunden zählen als „Zwischenstand“ und werden nächste Woche endgültig bewertet.
- Zusätzlich kurz selbst begründen, warum ein Video gut oder schlecht lief (Hook, Thema, Länge, Format).
- Bei sehr kleinen Zahlen (die Auswertung warnt) Regeln mit Augenmaß anwenden und nicht nach einem einzelnen Video umsteuern.

## 3. Trends prüfen

- Websuche: Was ist in Deutschland gerade Thema (News, Feiertage, Jahreszeit, Plattform-Trends)?
- Nur Trends nehmen, die zu einem Bereich passen und sich seriös erklären lassen.
- Keine Panikmache, keine unbestätigten Gerüchte, keine politischen Lager-Themen.

## 4. Woche planen (7 Videos)

- Mix laut `auswertung.json` → `vorschlag_naechste_woche`: ca. 4 Gewinner-Fortsetzungen, 2 Trends, 1 Experiment.
- Regeln aus der Auswertung umsetzen: Top 2 bekommen eine Fortsetzung, schwache Hooks einen neuen Versuch, Ausreißer eine 3-teilige Serie.
- Fertige Szenen aus `content/reserve/` nutzen, wenn ihr Bereich gerade läuft (Datei nach `content/woche-YY/` verschieben, `partLabel` und CTA setzen).
- Feste Termine beachten (siehe Tabelle oben).
- Reihenfolge: Bereiche abwechseln. Der „Morgen“-Teaser im CTA zeigt immer auf das Video des nächsten Tages, das letzte Video endet mit „Folge für mehr“.

## 5. Videos bauen

- Für jedes Video eine Szenen-Datei `content/woche-YY/0N-name.json` schreiben (Format: README, Beispiele in `content/woche-01/`).
- Jede Zahl nachrechnen, jede Studie mit Quelle nennen. Finanz-Videos bekommen im CTA den Hinweis „Keine Anlageberatung …“.
- Vorschau prüfen: `node scripts/preview.js <spec> vorschau.png`. Keine abgeschnittenen Zeilen, nichts darf sich überlappen, Text bleibt in den sicheren Zonen.
- Rendern: `scripts/render-woche.sh woche-YY` (ca. 2 Minuten je Video, parallel).
- Kontaktbogen der fertigen Videos ansehen und die Lautstärke prüfen (soll bei ca. -14 LUFS liegen):
  `ffmpeg -i X.mp4 -af ebur128 -f null - 2>&1 | grep "I:"`

## 6. Texte schreiben und einplanen

1. `content/woche-YY/posting.json` schreiben (wie in Woche 1): Text, Hashtags, YouTube-Titel (max. 100 Zeichen, endet auf `#shorts`), `bereich`, `feiertage` mit abweichenden Uhrzeiten.
2. Committen und pushen (Branch `claude/upbeat-ptolemy-sm8se1`).
3. Einplanen, erst als Probelauf, dann echt:
   ```bash
   node scripts/buffer.js plan     woche-YY --start <Freitag JJJJ-MM-TT>
   node scripts/buffer.js schedule woche-YY --start <Freitag> --dry-run
   node scripts/buffer.js schedule woche-YY --start <Freitag>
   ```
   - Videos werden direkt zu Buffer hochgeladen. Klappt das nicht, nimmt das Skript automatisch die öffentliche GitHub-URL (darum vorher pushen).
   - Lehnt Buffer ein einzelnes Feld ab, entfernt das Skript nur dieses Feld und versucht es erneut.
   - Kostenloser Plan: max. 10 geplante Posts pro Kanal. Was nicht passt, wird als „übersprungen“ gemeldet und nächste Woche nachgeplant.
4. `content/woche-YY/buffer-status.json` committen und pushen.

## 7. Bericht an den Nutzer

Kurz und auf Deutsch, als letzte Nachricht der Sitzung:
- Läuft die aktuelle Woche? (Status aus Schritt 0)
- Top 2 und Flop 2 mit Zahlen. Was daraus folgt.
- Die 7 Themen der neuen Woche, mit Datum.
- Probleme und was der Nutzer tun muss (nur wenn wirklich nötig).
