# Einrichtung (einmalig, ca. 30 Minuten)

Alles andere ist vorbereitet: 7 fertige Videos, Texte, Hashtags, Zeitplan, Posting-Skript und Auswertung.
Du musst nur die Konten anlegen und verbinden. Danach schreibst du Claude **„fertig“**, und Claude übernimmt.

**Zeitplan Woche 1:** Fr 18.12. bis Do 24.12., jeden Tag um 18:00 Uhr, an Heiligabend um 12:00 Uhr.
Ist die Einrichtung bis Freitagnachmittag fertig, geht das erste Video am Freitag um 18:00 Uhr online.

---

## 1. Drei neue Konten anlegen (15 Min.)

Am besten frische Konten nur für diesen Kanal, damit die Algorithmen das Thema sauber zuordnen.

**Name:** Was dir keiner erklärt
**Nutzername:** `@wasdirkeinererklaert`. Ist er vergeben: `@keinererklaert` oder `@wasdirkeinersagt`. Überall denselben nehmen.
**Profilbild (für alle drei):** [`output/profil/profilbild.png`](output/profil/profilbild.png)

| Plattform | Was zu tun ist |
|---|---|
| **Instagram** | Neues Konto anlegen → Einstellungen → **Kontotyp und Tools** → **Zu professionellem Konto wechseln** → **Creator** → Kategorie „Bildung“. Ohne Creator-Konto kann Buffer nicht posten. |
| **TikTok** | Konto anlegen. Fragt Buffer später nach einem Business-Konto: Einstellungen → Konto → **Zu Unternehmenskonto wechseln**. (Kein Problem für uns, weil wir eigene Musik haben.) |
| **YouTube** | Mit einem Google-Konto auf youtube.com → **Kanal erstellen**. Banner: [`output/profil/youtube-banner.png`](output/profil/youtube-banner.png) |

**Bio-Texte zum Kopieren:**

- Instagram:
  ```
  Geld, KI, Lernen & Kopf 💡
  Jeden Tag in 30 Sekunden erklärt.
  Folge für das, was dir keiner erklärt.
  ```
- TikTok (max. 80 Zeichen):
  ```
  Jeden Tag in 30 Sek. erklärt: Geld, KI, Lernen & Kopf 💡
  ```
- YouTube (Kanalbeschreibung):
  ```
  Was dir keiner erklärt: jeden Tag ein Thema in 30 Sekunden.
  Geld und Finanzen, KI und Technik, besser lernen und wie unser Kopf tickt.
  Einfach erklärt, mit Zahlen und Quellen. Keine Anlageberatung.
  ```

## 2. Buffer verbinden (5 Min.)

1. Auf **buffer.com** ein kostenloses Konto anlegen.
2. **Kanäle verbinden:** Instagram, TikTok, YouTube. Dem Assistenten folgen. Der kostenlose Plan erlaubt genau 3 Kanäle.
3. In Buffer sonst nichts einstellen. Claude setzt feste Termine, eigene Posting-Zeiten in Buffer sind nicht nötig.

## 3. API-Schlüssel erzeugen (2 Min.)

1. **publish.buffer.com/settings/api** öffnen → neuen Schlüssel erstellen → kopieren.
2. **Nicht in den Chat einfügen.** Wenn du „fertig“ schreibst, zeigt Claude dir eine sichere Eingabe-Karte. Dort fügst du ihn ein.
   Es kommen zwei Karten (für `api.buffer.com` und `uploads.buffer.com`). In beide denselben Schlüssel eintragen.
3. Kommt eine Karte **„Netzwerk freigeben: api.buffer.com, uploads.buffer.com“**: auf **Erlauben** tippen.
   Sonst kann Claude Buffer nicht erreichen.

## 4. Statistik verbinden (5 Min., empfohlen)

Damit Claude jede Woche sieht, was läuft:
- In claude.ai: **Einstellungen → Konnektoren → Windsor.ai** hinzufügen und dort Instagram, TikTok und YouTube anmelden.
- Vorher die Preise bei Windsor.ai ansehen. Ist es dir zu teuer, lass es weg. Dann schickst du Claude einmal pro Woche Screenshots der Statistik (Aufrufe, Wiedergabedauer, Teilen, Speichern, Follower). Das reicht auch.
- Optional: **vidIQ** als Konnektor für Trend-Ideen.

## 5. Kurz prüfen (3 Min.)

- **Benachrichtigungen** der Claude-App erlauben, damit du den Wochenbericht bekommst.
- **Ein, zwei Videos ansehen**, mit Ton: [`output/woche-01/`](output/woche-01/). Gefällt dir die Musik nicht, sag es, sie lässt sich ändern.

## 6. „fertig“ schreiben

Dann macht Claude ohne weitere Fragen:
1. Schlüssel sicher hinterlegen (Karten aus Schritt 3).
2. `check`: Sind alle drei Kanäle verbunden?
3. `test`: je Kanal einen Entwurf anlegen und sofort wieder löschen. Es wird nichts veröffentlicht.
4. Woche 1 einplanen: 10 Videos × 3 Plattformen = 30 Posts (7 um 18 Uhr, 3 Extra-Videos um 12 Uhr).
5. Nach dem ersten Post (Freitag, kurz nach 18 Uhr) prüfen, ob er auf allen drei Plattformen online ist.
6. Den wöchentlichen Lauf einrichten: jeden Mittwochabend Zahlen holen, auswerten, Trends prüfen, die nächsten 14 Videos (2 pro Tag) bauen und einplanen, dir einen kurzen Bericht schicken. Sonntags plant ein kurzer Lauf nach, was wegen des Buffer-Limits noch nicht passte.

---

### Wenn etwas hakt

| Problem | Lösung |
|---|---|
| Buffer findet das Instagram-Konto nicht | Es ist noch kein Creator- oder Business-Konto (Schritt 1). |
| TikTok-Post kommt als Benachrichtigung aufs Handy statt automatisch | Claude Bescheid sagen. Dann in der TikTok-App einmal auf „Posten“ tippen, oder in Buffer die direkte Veröffentlichung erlauben. |
| Schlüssel versehentlich in den Chat kopiert | In Buffer löschen und neu erzeugen. |
| Ein Video soll nicht raus | Claude sagen, welches. Es wird mit `scripts/buffer.js delete` entfernt. |
