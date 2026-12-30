# Fremdleitungen und Konfliktprüfung (30.12.2026)

Auftrag des Benutzers: Projekt in 3D anschauen und Konflikte mit anderen Leitungen sichtbar machen. Vorgaben: Werkleitungspläne als **PDF**, Mindestabstand **0.20 m**, unbekannte Tiefe → Überdeckung **0.80 m** annehmen.

Planungshilfe **ohne Kostenwirkung**: Der Rechenkern (`src/kve.js` / `kve.py`) ist unverändert, Golden-Test `t78` identisch.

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
- Hinweis bei Kreuzungen im Aushub: im Graben-Datensatz «Kreuzung Fremdleitung sichern/schützen» (NPK 151) erfassen. **Keine automatische Kopplung** (wäre kostenwirksam, nur auf Wunsch des Benutzers).

## 3D «Untergrund» (`src/v3d.js`, Daten aus `ugData()` in `src/karte.js`)
- Schalter «Untergrund (Leitungen in Tiefe)», mit Fremdleitungen von Anfang an ein.
- Gelände durchsichtig (`globe.translucency`, 45 %), Kamera darf unter die Oberfläche (`enableCollisionDetection = false`).
- Swisscom-Rohre petrol in Rohrmitte (Überdeckung + DN/2), Graben als Wand bis zur Sohle (nicht bei Bohrung); Fremdleitungen in Medienfarbe in Mitte (Überdeckung + Ø/2), gestrichelt bei unbekannter Tiefe; Konflikte als Punkt mit K-Nummer und Lotlinie.
- Höhen: Gelände abgetastet (`sampleTerrainMostDetailed`, Linien alle 2 m verdichtet). Überhöhung bezogen auf die Geländehöhe des Projekts (`scene.verticalExaggerationRelativeHeight`), damit die Kamera bei 3× über dem Boden bleibt; die Tiefen werden gleich überhöht.
- Von Hand eingeschaltet: Blick schräg auf die Konflikte.
- Am 30.12.2026 mit der echten Bibliothek (cesium 1.120.0, gleiche Prüfsumme) und dem swisstopo-Gelände in Chur geprüft.

## Tests
- `t174`: Prüfung, Nadeln, Prüfwerte, PDF-Import, Ergebnis, Bericht, Excel, PDF, Assistent, axe.
- `t175`: 3D-Untergrund mit Attrappe (Tiefen, Farben, K-Marken, Überhöhung, Schalter).
