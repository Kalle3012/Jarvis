# Trends und Vorbilder

Was läuft gerade auf TikTok, Instagram Reels und YouTube Shorts besonders gut, und was übernehmen wir davon?
Diese Datei ist das Logbuch dazu. Neueste Einträge oben.

## Regeln

- **Wann:**
  - Jede Woche vor der Themenwahl ausführlich (`wochen-ablauf.md`, Schritt 3).
  - Jeden Abend beim Tages-Check kurz, mit 2–3 Suchen (`tages-check.md`, Schritt 3b).
- **Was suchen:**
  1. Formate und Hooks, die gerade viel Reichweite holen (Wissen, Erklärvideos, Bau- und Zeitraffer-Videos).
  2. Themen und Hashtags, die in Deutschland gerade laufen (Feiertage, News, Jahreszeit).
  3. Was bei vergleichbaren gesichtslosen Kanälen funktioniert (Länge, Aufbau, Text im Bild).
- **Wie:** Websuche auf Deutsch und Englisch, zum Beispiel:
  - „TikTok Trends Deutschland diese Woche“
  - „TikTok trends this week“
  - „short form hook retention“
  - „viral construction timelapse“
  - „Was ist gerade Thema [Monat]“
- **Quellen:**
  - Trend-Seiten wie virlo.ai, ignix.social/de, tiktokranking.de.
  - Für Fakten nur seriöse Quellen: Verbraucherzentrale, Behörden, Studien.
  - Viele Trend-Seiten sind Werbeblogs. Ihre Zahlen nur als Richtung nehmen, nie als Fakt ins Video.
- **Übernehmen, nicht kopieren:**
  - Wir übernehmen Muster: Aufbau, Hook-Art, Tempo, Länge, Thema.
  - Keine fremden Videos, Texte, Figuren oder Musik.
  - Hier keine Namen von Creatorn oder Kommentierenden (das Repo ist öffentlich).
- **Wirkung prüfen:**
  - Jede übernommene Idee bekommt hier eine Zeile „Umgesetzt“.
  - In der Wochen-Auswertung prüfen, ob sie besser lief.
  - Schlechter gelaufene Ideen fliegen wieder raus.

## Logbuch

### 19.12.2026

**Erkenntnisse**

1. **Bau- und Zeitraffer-Videos leben vom bekannten Ende:**
   - Erfolgreiche Bau-Videos zeigen das Ergebnis schon in der ersten Sekunde. Danach schauen die Leute bis zum Schluss, um zu sehen, wie es dahin kommt.
   - Sie kommen ohne Sprache aus und funktionieren darum international.
   - Echte Baustellen-Geräusche (Schaufeln, Steine, Bohrer) machen den Reiz aus.
   - Viele virale Beispiele sind KI-generiert. Unseres ist 3D und damit kostenlos und gleichbleibend gut.
2. **Hook in 1–3 Sekunden:**
   - Viele schauen ohne Ton, darum ist der Text im Bild oft der eigentliche Hook. Der gesprochene Hook hat höchstens 8–15 Wörter und ist in 3 Sekunden gesagt.
   - Bewährte Muster: konkreter Fehler und seine Lösung, gewagte Behauptung mit Beweis, Vorher-Nachher.
   - In Sekunde 3–5 kommt das Versprechen, was folgt („3 Warnzeichen“, „der dritte ist der wichtigste“).
3. **Alle 10–15 Sekunden ein neuer Grund zum Weiterschauen:**
   - Zum Beispiel eine überraschende Zahl, ein Quiz, eine Wendung oder ein Teaser auf das, was gleich kommt.
   - Um Sekunde 12–15 ein Mini-Hook.
4. **Deutschland:**
   - Edutainment (Wissen unterhaltsam) gehört zu den stärksten Trends.
   - Längere Videos (Minuten statt Sekunden) holen auf. Das passt zu unserer 60-Sekunden-Regel.
   - Reine Tanz-Trends ziehen hier weniger als in den USA.
5. **Saison:**
   - Hashtags vor Weihnachten: #weihnachtsmarkt, #adventskalender, #festtagsdeals, #spotifywrapped.
   - Vom 19. bis 24.12. laufen Last-Minute-Geschenke, danach Jahresrückblicke, Vorsätze und Silvester.
6. **Eigene Zahlen vom ersten Video:**
   - TikTok gab 1.514 Aufrufe in 6 Stunden, aber Ø nur 4,4 s Wiedergabe. Auf Instagram waren es 7,8 s.
   - Der Einstieg ist die größte Baustelle.

**Umgesetzt**

- Bau-Videos starten mit einer 2,2 s langen Vorschau:
  - Das fertige Haus am Abend mit der Karte „So sieht es am Ende aus: Das bauen wir jetzt von null.“
  - Dann spult das Video in 0,75 s durch den ganzen Bau zurück zum leeren Grundstück.
  - Standard für alle neuen Bau-Videos (`"teaser"` in der Vorlage, `false` schaltet sie ab).
  - Test: bau-01 lief ohne Vorschau, bau-02 bis bau-05 laufen mit Vorschau. Vergleich in der Auswertung nach Durchschauquote.
- Hook-Regeln in `strategie.md` verschärft: Text-Hook im ersten Bild, Versprechen bis Sekunde 5, alle 10–15 s ein neuer Grund.

**Themen-Ideen für Woche 2 (25.–31.12.), Fakten geprüft**

- **Geschenk gefällt nicht – umtauschen?** (Geld/Alltag, 25.–27.12.)
  - Im Laden gibt es kein gesetzliches Umtauschrecht, nur Kulanz.
  - Online gekauft: 14 Tage Widerrufsrecht ab Erhalt der Ware. Bei fehlerhafter Belehrung bis zu 1 Jahr und 14 Tage.
  - Ausnahmen sind zum Beispiel Kosmetik, Unterwäsche und Tickets.
  - Ist das Geschenk kaputt, gilt die Gewährleistung, egal wo gekauft: 2 Jahre.
  - Quellen: [Verbraucherzentrale](https://www.verbraucherzentrale.de/kundenrechte/geschenke-umtauschen-das-sind-ihre-rechte-10498), [VZ Niedersachsen](https://www.verbraucherzentrale-niedersachsen.de/wissen/vertraege-reklamation/kundenrechte/weihnachtsgeschenke-umtauschen-ihre-rechte-und-wichtige-tipps-120009)
- **Gutschein verfällt? Meist erst nach 3 Jahren** (Geld, 26.–28.12.)
  - Die Regelverjährung beträgt 3 Jahre und beginnt mit dem Ende des Jahres, in dem der Gutschein ausgestellt wurde (§§ 195, 199 BGB). Ein Gutschein von 2026 gilt also bis 31.12.2029.
  - Zu knappe Fristen sind unwirksam.
  - Quelle: [Verbraucherzentrale](https://www.verbraucherzentrale.de/wissen/vertraege-reklamation/kundenrechte/gutscheine-als-geschenk-so-lange-sind-sie-gueltig-13861)
- **Silvester: Wann darf man böllern?** (Aktuell, 28.–30.12.)
  - Verkauf von Kategorie F2 nur Di 29. bis Do 31.12.2026. Zünden ohne Erlaubnis nur am 31.12. und 1.1., ab 18 Jahren.
  - Nie in der Nähe von Kirchen, Krankenhäusern, Kinder- und Altenheimen. Städte legen eigene Verbotszonen fest.
  - Das CE-Zeichen ist Pflicht.
  - Kein bundesweites Böllerverbot (Stand Mitte Dezember).
  - Quellen: [Erste SprengV § 22 (zitiert)](https://silvester-staedte.de/feuerwerk-kaufen/), [Übersicht](https://www.drohnen.de/74281/feuerwerk-2025-2026-in-deutschland-ab-wann-verkauf-was-ist-erlaubt-und-wo-gilt-boellerverbot/). Vor dem Video den Gesetzestext selbst prüfen.
- **Bleigießen ist seit 2018 verboten – warum?** (Kopf/Alltag, 30.–31.12.)
  - Seit April 2018 dürfen in der EU keine Bleigieß-Sets mit mehr als 0,3 % Blei mehr verkauft werden (REACH). Alte Sets enthielten zum Teil über 70 % Blei.
  - Wachsgießen ist die übliche Alternative.
  - Den Grenzwert vor dem Video an der Verordnung prüfen, eine Quelle nennt 0,05 %.
  - Quellen: [Öko-Test](https://www.oekotest.de/freizeit-technik/EU-Gesetz-Bleigiessen-ist-jetzt-verboten-_600757_1.html), [test.de](https://www.test.de/Bleigiessen-Besser-bleifrei-ins-Neue-Jahr-4484000-0/)
- **Warum uns Jahresrückblicke wie Spotify Wrapped so packen** (Kopf, Experiment)
  - Psychologie: Selbstbild, Teilen, Nostalgie. Vor dem Video Studien suchen.
- **Bau-Video zur Saison:** ein Haus mit Lichterketten im Schnee oder ein Silvester-Abend mit Feuerwerk über dem fertigen Haus.

**Tages-Notizen** (Tages-Check, neueste oben)

- 19.12.: noch keine.

**Quellen der Recherche**

- [virlo.ai: Trends der Woche](https://virlo.ai/trending-on-tiktok-this-week)
- [ignix.social: TikTok-Trends Deutschland](https://ignix.social/de/trends/tiktok)
- [tiktokranking.de: Trends Deutschland](https://tiktokranking.de/themen/tiktok-trends-deutschland)
- [tikaccss.com: Dezember-Trends](https://tikaccss.com/blog/tiktok-viral-trends-december-2026)
- [virvid.ai: Hooks für gesichtslose Shorts](https://virvid.ai/blog/first-3-seconds-hook-faceless-shorts-2026)
- [Terra Market Group: Retention-Hooks](https://www.terramarketgroup.com/blog/short-form-video-retention-hooks-2026-30-tested-opening-patterns-for-reels-tiktok-and-shorts)
- [ViewPress: Zeitraffer und Bau-Videos](https://viewpress.ai/guides/viral-timelapse)
