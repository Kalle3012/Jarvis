# Wöchentlicher Ablauf (läuft automatisch jeden Sonntag)

Diese Anleitung befolgt Claude jede Woche. Sie ist so geschrieben, dass eine neue Sitzung ohne Vorwissen alles ausführen kann.

## 1. Zahlen der letzten Woche holen

- Für jedes Video der Vorwoche pro Plattform (Instagram, TikTok, YouTube) erfassen:
  Aufrufe, Durchschauquote bzw. Ø Wiedergabedauer, Likes, Kommentare, Teilen, Speichern, neue Follower.
- Quelle: Statistik-Konnektor (Windsor.ai) oder die Buffer-Statistik, je nachdem, was verbunden ist.
- Ergebnis speichern in `content/woche-XX/zahlen.json`.
- Fehlen Zahlen, das im Bericht klar sagen und nichts erfinden.

## 2. Auswerten

- Punktzahl pro Video nach den Gewichten in `strategie.md` berechnen.
- Rangliste erstellen, Top 2 und Flop 2 bestimmen, Gewichte der Themenbereiche anpassen.
- Kurz notieren, warum ein Video gut oder schlecht lief (Hook, Thema, Länge, Format).

## 3. Trends prüfen

- Websuche: aktuelle Themen in Deutschland (News, Feiertage, Jahreszeit, Plattform-Trends).
- Nur Trends nehmen, die zu einem Themenbereich passen und sich seriös erklären lassen.
- Keine Panikmache, keine unbestätigten Gerüchte.

## 4. Woche planen (7 Videos)

- Mix: ca. 50 % Gewinner-Fortsetzungen, 30 % Trends, 20 % Experimente.
- Reserve-Videos aus `content/reserve/` nutzen, wenn ihr Bereich gerade läuft.
- Reihenfolge so wählen, dass Bereiche abwechseln und der „Morgen“-Teaser jeweils auf das nächste Video zeigt.

## 5. Videos bauen

- Für jedes Video eine Szenen-Datei in `content/woche-XX/` schreiben (Format siehe README).
- Jede Zahl nachrechnen, jede Studie mit Quelle angeben.
- Vorschau prüfen (`scripts/preview.js`): keine abgeschnittenen Zeilen, nichts überlappt.
- Rendern: `scripts/render-woche.sh woche-XX`.
- Stichproben aus den fertigen Videos ansehen und Lautstärke prüfen (soll um -14 LUFS liegen).

## 6. Texte und Planung

- `content/woche-XX/posting.json` schreiben: Text, Hashtags, YouTube-Titel pro Video.
- Commit und Push, damit die Videos öffentlich abrufbar sind.
- Über Buffer für Montag bis Sonntag, 18:00 Uhr (Europe/Berlin), auf allen drei Kanälen einplanen.

## 7. Bericht an den Nutzer

Kurz und auf Deutsch:
- Top 2 und Flop 2 der Vorwoche mit Zahlen
- Was geändert wurde und warum
- Die 7 Themen der neuen Woche
- Probleme (z. B. fehlende Zahlen, ein Post schlug fehl)
