# Studio: Videos mit Sprecher-Stimme

Das Studio macht aus einer Szenen-Datei (JSON) ein fertiges Short (1080×1920, 30 fps) mit
**deutscher Sprecher-Stimme**, Wort-für-Wort-Untertiteln, Musik, Effekten und Cover.
Alles läuft lokal und **kostenlos**:

| Teil | Werkzeug | Lizenz |
|---|---|---|
| Stimme | „Sprecher B“: Qwen3-TTS 0.6B (Stimm-Klon von `studio/stimme/sprecher-b.wav`) | Apache 2.0 (frei, auch kommerziell) |
| Wort-Zeiten | wav2vec2-large-xlsr-53-german (erzwungene Ausrichtung) | Apache 2.0 |
| Aussprache-Kontrolle | Whisper small über sherpa-onnx | MIT / Apache 2.0 |
| Musik + Effekte | `engine/music.py` (selbst erzeugt) | eigenes Werk |
| Schriften | Nunito, Caveat (`studio/fonts/`) | SIL Open Font License |
| Bilder | eigene Kritzel-Icons (`studio/icons.js`), eigenes Maskottchen | eigenes Werk |

Einrichten (einmal pro Sitzung, `render-woche.sh` macht das selbst): `pip install -r studio/requirements.txt`
und `studio/setup-stimme.sh` (eigene Python-Umgebung `~/.venvs/qwen` mit Torch, Modelle von huggingface.co
nach `~/.cache/jarvis/qwen/`, feste Versionen; beim ersten Mal ca. 3–6 Minuten). Die Spracherkennung (ca. 380 MB)
lädt `check.py` beim ersten Aufruf von GitHub.

### Die Stimme

- **Sprecher B**: ruhige, tiefe Männerstimme (Erzähler-Stil). Sie wurde mit Qwen3-TTS-VoiceDesign aus einer
  Textbeschreibung entworfen (kein echter Mensch, Beschreibung in `studio/stimme/sprecher-b.json`) und wird bei
  jedem Video aus der Referenz `studio/stimme/sprecher-b.wav` geklont. So klingt jedes Video gleich.
- `voice.py` spricht alle Abschnitte eines Videos gebündelt (`qwen_stimme.py`, 8 gleichzeitig). Jeder Abschnitt
  wird von der Spracherkennung abgehört; versteht sie ihn schlechter als 6 % Wortfehler, wird er mit anderem
  Zufallswert neu gesprochen (bis zu 4 Durchgänge, die beste Aufnahme gewinnt).
- Die Wort-Zeiten für Untertitel, Textmarker und Grafiken kommen aus einer erzwungenen Ausrichtung (wav2vec2,
  ±20 ms). Abschnitte, deren Wörter nicht alle gefunden werden, gelten als unbrauchbar und werden neu gesprochen.
- Dauer: ca. 1–2 Minuten Stimme pro Video auf 4 CPU-Kernen, danach liegt sie im Cache (`~/.cache/jarvis/voice/`).
- Alte Stimme (Piper „Thorsten“) nur noch mit `JARVIS_VOICE=piper` (nicht für neue Videos).

## Befehle

```bash
node studio/render.js content/woche-02/03-thema.json output/woche-02/03-thema.mp4     # ein Video
node studio/render.js <spec> --sheet kontakt.jpg --every 1.0                          # Kontaktbogen (schnell)
node studio/render.js <spec> ordner/ --stills 2.5,10,17                               # Einzelbilder
python3 studio/check.py <spec> --video <mp4>                                          # Aussprache + Mischung prüfen
studio/render-woche.sh woche-02                                                       # ganze Woche rendern + prüfen
python3 studio/voice.py --say "Satz zum Testen" --check                               # Sprechform ansehen (Zahlen als Wörter)
python3 studio/voice.py --say "Satz zum Testen" --out test.wav                        # Satz sprechen + Wort-Zeiten
python3 studio/probe.py "Variante A" "Variante B"                                    # Aussprache-Probe (Wortfehler je Durchgang)
```

## Look

„Notizbuch“: warmes Papier, Tinte, Textmarker, Kritzel. Jede Rubrik hat eigene Farbe und eigenes Papier:

| Rubrik (`series`) | Textmarker | Papier |
|---|---|---|
| Geld | gelb | Karo |
| KI & Tech | blau | Punkte |
| Tech & Alltag | türkis | Punkte |
| Lernen | grün | Karo |
| Kopf | rosa | liniert |
| Aktuell | orange | Karo |

Das Maskottchen (sprechende Glühbirne) bewegt den Mund passend zur Stimme. Im Hook steht es groß in der Mitte,
danach klein oben rechts, im CTA winkt es. **Die Marke bleibt gleich, das Format wechselt:** Vergleich,
Checkliste, Mythos-Check, Experiment, Quiz, Warnung, Zahl-Schock … (Feld `format`, nur zur Planung).

## Szenen-Datei

```json
{
  "id": "03-thema", "studio": 2, "series": "Geld", "format": "Mythos-Check", "seed": 33, "teil": "Teil 1/3",
  "scenes": [ { "type": "hook", "lines": ["…"], "say": "…" }, … ]
}
```

- `seed`: andere Zahl = andere Musik. `cover`: Sekunde fürs Cover (Standard: Ende des Hooks, ohne Untertitel).
- `teil`: nur bei Serien, z. B. `"Teil 2/3"`. Erscheint als Etikett oben rechts im Hook und damit auch im Vorschaubild.
- Jede Szene hat **`say`**: was der Sprecher sagt. Ein Text oder eine Liste von Abschnitten.
  Die Szene dauert genau so lange, wie gesprochen wird. Es gibt keine festen Dauern mehr.
- Abschnitt als Objekt: `{"t": "Text", "pause": 1.5, "wait": 0.3}` (Pause danach / Stille davor, z. B. Quiz-Denkpause).
- Szene: `"pre": 0.4` (Bild vor dem ersten Wort), `"hold": 0.8` (Bild nach dem letzten Wort), `"minDur": 3`.

### Sprechtext richtig schreiben

- Zahlen normal schreiben: `100 €`, `7 %`, `1.000`, `0,3 %`, `2–3`, `4×`, Jahre `1965`. Sie werden als Wörter
  gesprochen und als Ziffern angezeigt. Tausender immer mit Punkt (`14.400`). Vierstellig ohne Punkt = Jahreszahl.
- `{Anzeige|Gesprochen}` für Sonderfälle: `{116 116|eins eins sechs, eins eins sechs}`. `{Text|}` nur anzeigen, `{|Text}` nur sprechen.
- Sprecher B spricht englische Wörter (iPhone, WhatsApp, Google Lens, Feynman) und gängige Abkürzungen (KI, ETF, SMS)
  selbst richtig. Spricht er ein Wort falsch: mit `probe.py` testen, dann ins Aussprache-Lexikon `LEXIKON_QWEN`
  in `voice.py` (Beispiel: `"MSCI": "M S C I"`) oder als `{Anzeige|Gesprochen}` ins Skript.
  Lautschrift-Tricks der alten Stimme (`LEXIKON`, z. B. „Mütos“) nicht verwenden.
- **Keine Abkürzungen** wie „z. B.“ oder „u. a.“ im Sprechtext (gesprochen: „zum Beispiel“). In `lines`/`sub` sind sie erlaubt.
- Kurze, gesprochene Sätze. Ein Gedanke pro Satz. Ein Abschnitt = ein Satz oder zwei kurze.
- Ca. 175–195 Wörter pro Video (≈ 60–70 Sekunden). **Unter 60 Sekunden bricht `render-woche.sh` ab.**

### Zeitangaben (`at`)

Bilder erscheinen synchron zur Stimme. Wo ein Feld `at`, `labelAt`, `subAt`, `valueAt`, `stampAt` … erlaubt ist:

| Angabe | Bedeutung |
|---|---|
| `2` | Beginn von Abschnitt 2 (gezählt ab 0) |
| `1.5` | Mitte von Abschnitt 1 |
| `"w:Wort"` | genau wenn das Wort gesprochen wird (erstes Vorkommen in der Szene) |
| `"w:Wort@2"` | das Wort in Abschnitt 2 |
| `"e:Wort"` | wenn das Wort zu Ende gesprochen ist |
| `"end"`, `"t:1.2"` | Ende des Sprechens / feste Sekunde ab Szenenstart |
| `"w:Wort+0.4"` | mit Versatz |

Markierungen im Text (`*gelb*`, `#rot#`, `^grün^`, `~durchgestrichen~`, `_unterstrichen_`) werden **automatisch**
in dem Moment gezogen, in dem ihr erstes Wort gesprochen wird. Deshalb sollen markierte Wörter auch im Sprechtext vorkommen.
Ein Wort, das es nicht gibt, oder ein Abschnitt, der fehlt, bricht das Rendern mit einer klaren Meldung ab.

### Szenen-Typen

| Typ | Wofür | Wichtige Felder |
|---|---|---|
| `hook` | Einstieg, steht ab Bild 1 | `lines` (2–4 kurze Zeilen), `size` xl/l/m/s, `kicker` (Standard „Was dir keiner erklärt“), `icon`, `iconX/Y`, `kommentar` (Zuschauerfrage als Kärtchen oben, ersetzt den Kicker; max. ca. 80 Zeichen, **ohne Benutzernamen**), `kommentarLabel` (Standard „Frage aus den Kommentaren“) |
| `text` | Aussage | `kicker`, `lines`, `size`, `sub`, `icon`, `at` (je Zeile), `stamp`, `note` |
| `big` | eine große Zahl | `label`, `value` oder `count` `{from,to,suffix,dur}`, `color` red/green/plain, `sub`, `icon`, `annot` `{text, below:true, at}`. Runterzählen zur Stimme: `count.at` (Start, vorher steht `from`) und `count.until` (Ende = Zielwort) |
| `versus` | zwei Zettel im Vergleich | `items` `[{name, icon, color, detail, value, suffix, at, valueAt}]`, `valueAt`, `result`, `note` |
| `chart` | Linien-Diagramm | `series` `[{name, points, dashed, area, color, stroke, label}]`, `legend`, `xlabels`, `xtitle`, `drawAt`, `until` |
| `bars` | Balken | `items` `[{label, value, text, color, at, valueAt, icon}]` (Balken wächst bei `at`, Zahl erscheint bei `valueAt`), `note` |
| `list` | 2–4 Punkte nacheinander | `items` `[{icon: "1"/"check"/"cross"/Icon-Name, text, sub, at}]`, `offset` (Abschnitt für Punkt 1) |
| `flow` | Schritte mit Pfeilen | `steps` `[{icon, text, sub, at, stamp}]` |
| `icons` | Raster aus Icons | `items` `[{icon, text, at, cross, check}]`, `cols` |
| `myth` | Mythos + Stempel | `quote`, `stamp` („Falsch“, „Stimmt“ mit `good:true`), `stampAt`, `sub`, `subAt` |
| `quiz` | Frage, Countdown, Auflösung | `question`, `options`, `correct`, `optAt`, `sub`; Denkpause über `pause` im 1. Abschnitt |
| `dots` | Korb aus vielen Punkten | `cols`, `rows`, `label`, `failAt` (ein Punkt fällt raus) |
| `cta` | Schluss | `kicker` („Morgen“ / „Folg für mehr“ / „Teilen hilft“), `lines`, `button`, `buttonAt`, `disclaimer` |

Standard-Positionen für das Maskottchen: `hook` groß, `cta` rechts winkend, sonst klein oben rechts
(überschreibbar mit `"mascot": "hero" | "side" | "corner" | "hide"`).

Icons: siehe `studio/icons.js` (euro, coins, piggy, chartUp, chartDown, calendar, clock, phone, battery:0.2, brain,
bulb, box, sms, link, warning, lock, search, check, cross, book, pencil, robot, camera, image, eye, person:a/b,
people, anchor, wheel, tag, cart, house, gift, percent, target, flame, snow, thermo, board, star, heart, bank, card,
shield, moon, medal, question, sun, trash, call, scale, stopwatch, paper, blank, child, speech, bell, basket …).

### Sichere Zonen

Inhalt: x 70–940, y 470–1190. Untertitel: y 1236–1420. Darunter und rechts unten liegen die Knöpfe der Apps.
Die Szenen halten das selbst ein und verkleinern zu lange Texte. Trotzdem jeden Kontaktbogen ansehen.

## Qualitäts-Check vor dem Einplanen (Pflicht)

1. Kontaktbogen ansehen: nichts abgeschnitten, nichts überlappt, Untertitel lesbar, kein leeres Bild länger als 2 Sekunden
   (Grafiken mit `at` auf das erste passende Wort legen, nicht erst auf die Zahl).
2. `check.py`: Die Stimme wird von einer Spracherkennung abgehört. Abschnitte mit `!!` anhören bzw. umformulieren
   oder ins Lexikon aufnehmen. Ziel: Wortfehler unter 5 %, Mischung (mit Musik) unter 12 %.
   Schnellster Weg: 2–3 Varianten mit `studio/probe.py` testen und die nehmen, die 4/4 fehlerfrei ist
   (Beispiel: „Fang winzig an“ 0/4 → „Fang ganz klein an“ 4/4).
   Nach einer Lexikon-Änderung `VOICE_VERSION` in `voice.py` hochzählen oder den alten Eintrag im Stimmen-Cache
   (`~/.cache/jarvis/voice/*.json`, Feld `heard`) löschen, sonst wird die alte Aufnahme wiederverwendet.
3. Lautheit −14 LUFS (steht in der Ausgabe von `render.js`).

## Bau-Videos (ohne Stimme)

Ein Haus entsteht Schritt für Schritt in 3D (three.js, MIT-Lizenz, liegt in `bau/vendor/`), mit Bagger, Kran, Schritt-Karten,
Bau-Fakten, Steinzähler und Abendlicht. Ton: Musik aus `engine/music.py` plus Baustellen-Geräusche, Lautheit −14 LUFS.

```bash
node studio/render-bau.js content/woche-YY/bau-0N-name.json --sheet k.jpg --every 4   # Kontaktbogen (Sekunden)
node studio/render-bau.js content/woche-YY/bau-0N-name.json output/woche-YY/bau-0N-name.mp4 --workers 4
```

Die Spec-Datei (`"studio": "bau"`):

| Feld | Bedeutung |
|---|---|
| `id`, `seed` | Name (= Dateiname) und Zufallszahl (Nachbarhäuser, Pflanzen, Farbnuancen) |
| `ort` | `luecke` (Baulücke zwischen Reihenhäusern), `wiese` (freistehend), `winter` (freistehend, Schnee und Schneefall) |
| `haus.breite`, `haus.tiefe` | Meter, wird auf 0,5 m gerundet. Baulücke: 4,5–7 m breit |
| `haus.geschosse` | 1–3 |
| `haus.dach` | `flach` (mit Attika) oder `sattel` (Giebel, Dachstuhl, Ziegel) |
| `haus.wand` | `block` (Kalksandstein), `ziegel`, `beton` |
| `haus.fassade`, `haus.akzent` | `weiss`, `creme`, `sand`, `grau`, `anthrazit`, `holz`, `ziegel`, `salbei`, `terrakotta`, `blau` oder ein Farbwert; `keine` = Mauerwerk bleibt sichtbar |
| `pool` | `true`: Schritt „Pool bauen“ (nur freistehend) |
| `titel`, `untertitel` | Titel-Karte am Anfang und im Abendbild; max. 22 Zeichen pro Zeile, `*Wort*` = Textmarker |
| `fakten` | `{ "<Schritt-ID>": "Text" }`, max. 110 Zeichen, nur geprüfte Fakten. Schritt-IDs: `raeumen`, `aushub`, `fundament`, `mauern0`…, `decke0`…, `dachplatte<n>`, `attika`, `giebel`, `dachstuhl`, `dach`, `fenster`, `fassade`, `garten`, `pool` |
| `ende` | `{ "kicker": "Folg für mehr", "lines": ["Morgen:", "ein *Tiny House*."] }` |
| `teaser` | Vorschau am Anfang, Standard an: 2,2 s das fertige Haus am Abend, dann Zurückspulen. Anpassen mit `{ "kicker": "So sieht es am Ende aus", "lines": ["Das bauen wir", "jetzt *von null*."], "dauer": 2.2 }`, `false` = keine Vorschau |
| `bagger`, `kran`, `schneefall`, `arbeiter` | `false` schaltet Bagger, Kran, Schneefall oder Bauarbeiter ab |

Das Skript warnt (und bricht ohne `--allow-warnings` ab) bei unter 60 s, zu langen Titelzeilen oder Fakten.
Länge je nach Haus 65–85 s. Rendern dauert mit `--workers 4` ca. 5–7 Minuten pro Video (Software-Grafik, kein Grafikchip nötig; jeder Worker bekommt einen eigenen Browser).
