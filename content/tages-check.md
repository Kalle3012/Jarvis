# Täglicher Check (jeden Abend um 19:47, außer Mittwoch)

Ein kurzer Lauf, der jeden Abend nach dem 18-Uhr-Post und vor dem 21-Uhr-Bau-Video prüft, ob alles läuft, Lücken in Buffer auffüllt, die Zahlen holt und Kommentare beantwortet.
**Mittwochs** macht das der Wochen-Lauf mit (`wochen-ablauf.md`, Schritt 0 und 1), darum gibt es mittwochs keinen Tages-Check.

Alle Befehle laufen im Repo-Ordner. Den Buffer-Schlüssel setzt der Netzwerk-Proxy ein, er steht nirgends im Code.
**Buffer-API-Limit: 600 Anfragen pro 24 Stunden.** Jeden Befehl nur einmal pro Lauf ausführen, nichts „zum Testen“ wiederholen.
Der Tages-Check braucht normal 20–40 Anfragen (jeder Befehl zeigt am Ende den Verbrauch).
Meldet ein Befehl „Buffer-API-Tageslimit erreicht“: nicht wiederholen, im Bericht ein Satz mit der genannten Uhrzeit. Geplante Posts gehen trotzdem raus.
Hilfsdateien (Kommentare, Antwort-Entwürfe) kommen in den Scratchpad, **nicht ins Repo**: Das Repo ist öffentlich.

## 1. Posts prüfen und nachplanen

Wochen bestimmen: Die laufende Woche hat am letzten Freitag begonnen (Woche 1 am 18.12.2026, dann jede Woche eins höher).
Gibt es für die nächste Woche schon `content/woche-XX/posting.json`, gehört sie dazu.

```bash
node scripts/buffer.js status   woche-XX                          # laufende Woche
node scripts/buffer.js schedule woche-XX --start <ihr Freitag>    # füllt freie Plätze auf, nichts doppelt
node scripts/buffer.js schedule woche-YY --start <ihr Freitag>    # nächste Woche, falls schon geplant
```

- Jeden Tag gehen bis zu 3 Posts pro Kanal raus (Instagram und TikTok: 12, 18 und 21 Uhr; YouTube: 1), dadurch werden in Buffer Plätze frei. `schedule` füllt sie in Zeitreihenfolge auf.
  Wichtig: Das Bau-Video des Abends (21 Uhr) muss nach dem Lauf geplant sein. Fehlt es, ist das die erste Lücke, die geschlossen wird.
  Was nicht passt, meldet es als „übersprungen“. Das ist normal, der nächste Check plant es ein.
- Steht ein Post auf `error`: die Meldung lesen und die Ursache beheben.
  Liegt der Termin noch in der Zukunft, neu einplanen mit `--only <Tag>`. Liegt er in der Vergangenheit, nicht nachholen, sondern im Bericht nennen.
- Bei Kanal-Problemen `node scripts/buffer.js check` ausführen. Muss der Nutzer etwas tun (z. B. Kanal neu verbinden), das im Bericht klar sagen.

## 2. Zahlen holen

```bash
node scripts/buffer.js stats woche-XX        # laufende Woche
node scripts/buffer.js stats woche-(XX-1)    # vorige Woche, solange es sie gibt
```

- Die Befehle schreiben `content/woche-XX/zahlen.json`. Die Auswertung selbst macht der Mittwochs-Lauf.
- Hat ein Video mehr als das Dreifache des Medians der Woche an Aufrufen: im Bericht kurz erwähnen (gute Nachricht).
  Der Mittwochs-Lauf macht daraus eine Serie (`strategie.md` → Serien).

## 3. Kommentare beantworten

```bash
node scripts/buffer.js kommentare --tage 3 --json > <scratchpad>/kommentare.json
# Antworten schreiben → <scratchpad>/antworten.json: [{"id": "…", "text": "…", "video": "01-zinseszins"}]
node scripts/buffer.js antworten <scratchpad>/antworten.json --dry-run
node scripts/buffer.js antworten <scratchpad>/antworten.json
```

Wie geantwortet wird:
- **Ton:** Du-Form, freundlich, locker, kurz (1–2 Sätze, höchstens ca. 200 Zeichen), höchstens ein Emoji. Wie ein netter Mensch, nicht wie Werbung.
- **Jede Antwort anders formulieren.** Gleiche Texte wirken wie ein Bot und werden von den Plattformen als Spam gewertet.
  Das Skript lehnt einen Text ab, der in 7 Tagen schon 2-mal benutzt wurde.
- **Inhalt:** Nur das, was im Video steht oder sicher und allgemein bekannt ist.
  - Keine persönliche Geld-, Rechts-, Steuer- oder Gesundheitsberatung. Hängt etwas von der Lage der Person ab, das sagen und auf eine neutrale Stelle verweisen (Verbraucherzentrale, Steuerberater, Arzt).
  - Keine Links, keine Produktnamen als Empfehlung, keine Versprechen mit Datum.
- **Frage zum Thema:** kurz und richtig beantworten. Ist die Antwort zu lang für einen Kommentar: „Gute Frage, dazu mache ich ein eigenes Video!“ und in die Themenwünsche eintragen (Schritt 4).
- **Themenwunsch:** bedanken, in die Themenwünsche eintragen.
- **Lob:** kurz danken, gern mit einer Rückfrage („Welches Thema soll als Nächstes kommen?“). Bringt weitere Kommentare.
- **Kritik an einer Aussage im Video:** in Ruhe prüfen (Quelle suchen).
  - Hat die Person recht: ehrlich danken und richtigstellen, in `content/fehler-log.md` eintragen (Datum, Video, Fehler, Korrektur, Quelle) und im Bericht nennen.
    Steckt derselbe Fehler in einem noch nicht gesendeten Video, dieses korrigieren und den Post ersetzen (`delete --only <Tag>`, dann `schedule --only <Tag>`).
  - Stimmt die Kritik nicht: sachlich und freundlich mit der Quelle aus dem Video antworten, ohne Link.
- **Frage „Bist du eine KI?“:** ehrlich antworten, z. B. „Ja, die Videos entstehen mit KI, aber jede Zahl wird nachgerechnet 🙂“.
- **Nicht antworten** auf: Spam, Werbung, „schau auf mein Profil“, Beleidigungen, Hass, Streit über Politik, sexuelle Inhalte, Kommentare in Antworten anderer, die uns nicht direkt fragen.
- **Höchstens 20 Antworten pro Tag.** Das Skript stoppt danach von selbst. Fragen haben Vorrang, danach Themenwünsche, dann Lob.
- Meldet das Skript „Buffer-Limit für Antworten erreicht“, ist das Antworten im kostenlosen Plan begrenzt: im Bericht einmal erwähnen und am nächsten Tag weitermachen.
- Commit: `content/kommentare-log.json`. Die Datei enthält nur die Kommentar-ID und unsere Antwort, **keine Namen und keine fremden Texte**.

## 3b. Trend-Blick (kurz, 2–3 Suchen)

- Websuche: Was geht heute auf TikTok, Reels und Shorts in Deutschland besonders gut (Formate, Hooks, Themen)? Gibt es ein
  aktuelles Ereignis, das zu einem unserer Bereiche passt?
- 2–4 Stichpunkte mit Datum oben ins Logbuch von `content/trends.md` (Abschnitt „Tages-Notizen“ im neuesten Eintrag).
  Keine Creator-Namen, Fakten nur mit seriöser Quelle.
- Ist etwas so aktuell, dass es nicht bis zur nächsten Woche warten kann: im Bericht erwähnen, nicht selbst ein Video bauen.

## 4. Themenwünsche sammeln

`content/themen-wuensche.md` pflegen: Thema, Bereich, wie oft gewünscht, wann zuerst gesehen, Status.
- Nur das Thema in eigenen Worten eintragen, **keine Benutzernamen und keine Zitate** (öffentliches Repo).
- Gleiches Thema noch einmal gewünscht: die Zahl erhöhen.
- Der Mittwochs-Lauf baut pro Woche ein Wunsch-Video ein, wenn ein Wunsch gut passt. Im Text steht dann „Ihr habt gefragt: …“.

## 5. Aufräumen (nur freitags)

Die MP4s einer **abgeschlossenen Woche** werden aus dem Arbeitsstand entfernt, damit das Repo für die automatischen Läufe klein bleibt
(jede Woche bringt ca. 350 MB Videos mit). Die Videos bleiben in der Git-Historie, in Buffer und auf den Plattformen. Cover-Bilder und `*.info.json` bleiben.

Bedingung: Die Woche ist vorbei (ihr Donnerstag liegt zurück) und `status` zeigt nur noch `sent` (oder Fehler, die nicht mehr nachgeholt werden).

```bash
git rm -q output/woche-(XX-1)/*.mp4
git commit -m "Videos von woche-(XX-1) nach Veröffentlichung aus dem Arbeitsstand entfernt (bleiben in der Historie)"
```

## 6. Abschluss

- Committen und pushen (Branch `claude/upbeat-ptolemy-sm8se1`): `buffer-status.json`, `zahlen.json`, `kommentare-log.json`, `themen-wuensche.md`, `trends.md`, ggf. `fehler-log.md`.
  Wurde der Push abgelehnt, weil gleichzeitig ein anderer Lauf gepusht hat: `git pull --no-rebase`, dann erneut pushen.
- Bericht auf Deutsch, **nur ein Satz**, wenn alles läuft, z. B.:
  „Läuft: heute 3 Videos online, 5 Kommentare beantwortet, 4 Posts nachgeplant.“
  Ausführlicher nur, wenn etwas schiefging, ein Video außergewöhnlich gut läuft oder der Nutzer etwas tun muss.
