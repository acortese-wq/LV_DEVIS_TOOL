# Fremdleitungen und Konfliktprüfung (30.12.2026)

Auftrag des Benutzers: Projekt in 3D anschauen und Konflikte mit anderen Leitungen sichtbar machen. Vorgaben: Werkleitungspläne als **PDF**, Mindestabstand **0.20 m**, unbekannte Tiefe → Überdeckung **0.80 m** annehmen.

Die Prüfung selbst ist eine Planungshilfe. **Kostenwirksam** sind seit dem Nachtrag «Behinderungen längs und quer» (30.12.2026, siehe unten) nur die Behinderungen, die «In Datensätze übernehmen» in die Grabendatensätze einträgt. Projekte ohne Fremdleitungen rechnen unverändert (Golden-Test `t78` identisch).

## Daten
- Fremdleitung = Notiz `{ type: "fl", id, pts (LV95), med, t (Überdeckung m, Text), dn (Ø mm, Text), name, src ("pdf" | ""), color }` in `S.karte.notes` bzw. `S.plan.notes`. Speichern, Rückgängig, Kopieren laufen über die Notiz-Logik.
- Medien: `wasser`, `abwasser`, `gas`, `strom`, `fw` (Fernwärme), `tel` (Kommunikation), `andere`; Farbe und Strichart in `src/fl.js` (MED, DASH).
- Prüfwerte je Projekt: `flc = { a, t, d }` (Text; leer = 0.20 m / 0.80 m / 100 mm) in `S.karte.flc` bzw. `S.plan.flc`.
- UI-Einstellung (nicht im Projekt): `lvd-km-flmed` = Medium für neue Fremdleitungen.
- PDF-Vektoren (`ovVec`) nur in der Sitzung, nie gespeichert.

## Prüfregeln (`FL.calc` in `src/fl.js`)
- **Kreuzung** (senkrecht): Swisscom-Linie mit Überdeckung `cov` (= `l.pfC` oder `T − 0.05 − DN/1000`) und Sohle `T`. Abstand oberhalb `cov − (t + d)`, unterhalb `t − T`; massgebend ist der grössere Wert. Rot, wenn kleiner als der Mindestabstand; «im Aushub», wenn die Fremdleitung über der Sohle liegt (`t < T`).
- **Annäherung** (waagrecht): Abtastung alle 0.25 m, Abstand = Achsabstand − Grabenbreite/2 − Ø/2. Nicht geprüft, wenn die Fremdleitung mindestens um den Mindestabstand tiefer als die Sohle liegt.
- **Tiefe unbekannt**: immer gelb, mit dem Ergebnis unter der Annahme 0.80 m. Ø unbekannt: 100 mm.
- Bohrung (`hzArt` «bohr»): Breite = DN; Freileitung («luft») wird übersprungen.
- Reihenfolge und K-Nummern: nach Linie, Stationierung, Fremdleitung (gleich in Plan, Bericht, PDF, Excel, Assistent und 3D).

## Oberfläche
- Werkzeug «Fremdleitung» (≈, `mfl`) mit Medium-Auswahl, Eigenschaften (Medium, Überdeckung, Ø, Werk, Konfliktliste), Explorer-Gruppe mit Konfliktzahlen, Beschriftung und Legende im Plan.
- Prüfung (Reiter Auswertung): Meldungen mit Nadel am Konfliktort (rot «!», gelb «?»), Klick springt hin; Block «Prüfwerte Fremdleitungen».
- Höhenprofil: Kreise der Fremdleitungen an der Kreuzung (Grösse nach Ø × Überhöhung, Rand rot/gelb, gestrichelt bei unbekannter Tiefe).
- **PDF-Import**: Plan als Hintergrund laden und einpassen, Knopf «Leitungen aus PDF übernehmen …». Die Operatorliste von pdf.js wird ausgelesen (`FL.pdfPaths`), Linien nach Farbe gruppiert (`FL.pdfGroups`, höchstens 16 Gruppen), Zeichen < 1 m und kleine geschlossene Formen fallen weg, höchstens 400 Züge. Je Gruppe Medium wählen oder «nicht übernehmen»; Rückgängig im Hinweis. Nur Vektor-PDF; gescannte Pläne liefern keine Linien.
- Ergebnis, Bericht (Häkchen «Fremdleitungen»), PDF-Datei (fokussierte Karte mit K-Marken), Excel-Blatt «Fremdleitungen», Assistent («Gibt es Konflikte mit anderen Leitungen?»).
- Behinderungen je Linie (`FL.obst`, `FL.obstTxt`) erscheinen in Ergebnis, Bericht, PDF, Excel und Assistent; der Bedienhinweis («In Datensätze übernehmen» …) nur am Bildschirm.

## 3D «Untergrund» (`src/v3d.js`, Daten aus `ugData()` in `src/karte.js`)
- Schalter «Untergrund (Leitungen in Tiefe)», mit Fremdleitungen von Anfang an ein.
- Gelände durchsichtig (`globe.translucency`, 45 %), Kamera darf unter die Oberfläche (`enableCollisionDetection = false`).
- Swisscom-Rohre petrol in Rohrmitte (Überdeckung + DN/2), Graben als Wand bis zur Sohle (nicht bei Bohrung); Fremdleitungen in Medienfarbe in Mitte (Überdeckung + Ø/2), gestrichelt bei unbekannter Tiefe; Konflikte als Punkt mit K-Nummer und Lotlinie.
- Höhen: Gelände abgetastet (`sampleTerrainMostDetailed`, Linien alle 2 m verdichtet). Überhöhung bezogen auf die Geländehöhe des Projekts (`scene.verticalExaggerationRelativeHeight`), damit die Kamera bei 3× über dem Boden bleibt; die Tiefen werden gleich überhöht.
- Von Hand eingeschaltet: Blick schräg auf die Konflikte.
- Am 30.12.2026 mit der echten Bibliothek (cesium 1.120.0, gleiche Prüfsumme) und dem swisstopo-Gelände in Chur geprüft.

## Behinderungen längs und quer (Nachtrag 30.12.2026, kostenwirksam)
Auftrag: «Behinderungen längs und quer anhand der bestehenden Leitungen und neuen Leitungen einbauen». LV-Positionen NPK 151/241 «Mehrleistungen bei Behinderungen durch Leitungen» und 151/242 «Mehrleistungen für Sichern und Schützen», je .001 längs und .002 quer.
- **Quer** je Swisscom-Linie = Anzahl Kreuzungen mit `aus` oder `short`, d. h. Oberkante Fremdleitung über der Grabensohle oder weniger als den Mindestabstand darunter (t < T + a; unbekannte Tiefe = Annahme 0.80 m). Gleiche Tiefenregel wie längs. Menge = Anzahl × «Länge je Kreuzung» des Datensatzes (Vorgabe 1.00 m) → 241.002 + 242.002 (bestehendes Feld `kreuz`).
- **Längs** je Linie = Summe der Annäherungen mit `short` (Fremdleitung im oder neben dem Graben näher als der Mindestabstand und nicht tiefer als Sohle + Mindestabstand), auf 0.1 m gerundet → neues Feld `kreuzL = {on, n, len}` (Menge n × len) → 241.001 + 242.001, **zusätzlich** zur Kreuzung. Bohrungen ohne Graben und Luftleitungen zählen nicht.
- Rechenkern: `kreuzL` in `fremdleitungen()` von `src/kve.js` **und** `kve.py` (identisch), Gruppe `g_fremd`; Vorgabe im Modell `kreuzL: {on:false, n:"1", len:"0"}`; Zufallsprojekte des Skill-Tests (`tests/skill_fuzz.py`) erzeugen `kreuzL`.
- Übergabe: `flObst()` in `src/karte.js` → `fns.flo` → `applyObst()` in `src/app.js` (`karteApply`, auch Kostenvorschau der Karte). Vorrang: Eingabe an der Linie (`kr` Anzahl quer, neu `krl` Meter längs; 0 = keine) > Änderung im Datensatz (Vergleich mit dem zuletzt übernommenen Wert `kreuzA`/`kreuzLA`) > automatisch. Ohne Fremdleitungen bleibt die Vorgabe 1 Kreuzung quer; eine früher automatisch gesetzte Kreuzung kehrt dorthin zurück.
- Eigenschaften der Linie: Platzhalter «auto: n» bei «Kreuzungen (Anzahl)» und «Längsführung Fremdleitung (m)» (nur wenn Fremdleitungen erfasst sind).
- Datensatz «Leitungsgraben»: neues Feld «Längsführung Fremdleitung sichern/schützen» mit Anzahl und Länge; ältere Datensätze ohne `kreuzL` erhalten beim Ankreuzen die Vorgabe.

## Tests
- `t174`: Prüfung, Nadeln, Prüfwerte, PDF-Import, Ergebnis, Bericht, Excel, PDF, Assistent, axe.
- `t175`: 3D-Untergrund mit Attrappe (Tiefen, Farben, K-Marken, Überhöhung, Schalter).
- `t176`: Behinderungen längs/quer (Vorschlag an der Linie, Übernahme, Vorrang Linie/Datensatz, ohne Fremdleitungen Vorgabe, Positionen 151/241 + 242, Ergebnis, Assistent).
