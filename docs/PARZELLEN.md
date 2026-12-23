# Betroffene Parzellen im Bericht

Stand 30.11.2026. App-Konzept und Urheber: Alessandro Cortese.

## Entscheide (Fragen 1–7)
| Frage | Entscheid |
|---|---|
| Datenquelle | swisstopo CadastralWebMap (`ch.kantone.cadastralwebmap-farbe`), schweizweit einheitlich |
| Angaben je Parzelle | Nummer, Gemeinde, EGRID, Leitungslänge auf der Parzelle, Art/Eigentum (von Hand) |
| Zuordnung | Trassenachse mit Puffer 1 m; nur im Puffer = «Rand» (Länge 0) |
| Ausgabe | Bericht/Druck, Excel (Blatt «Parzellen»), JSON-Sicherung, Assistent, Skill |
| Zweck | Zustimmungs-/Dienstbarkeitsliste (Zustimmung: offen / erteilt / nicht nötig / abgelehnt, Datum, Bemerkung) |
| Ohne Internet/Treffer | Parzellen von Hand erfassen («von Hand» gekennzeichnet) |
| Kartenbild | Ja: SVG mit Parzellengrenzen, Nummern, Trasse, Nordpfeil, Massstab (offline, druckbar) |

## Technik
- Abfrage `api3.geo.admin.ch/rest/services/ech/MapServer/identify` mit `geometryType=esriGeometryPolyline`, `sr=2056`, `geometryFormat=geojson`, Abschnitte à höchstens 250 m je Linie (4 parallel), Toleranz 2 m (1 px = 1 m); die Antwort ist eine Obermenge, die exakte Auswertung (Länge in der Parzelle, Abstand ≤ 1 m) erfolgt im Browser.
- Gemeinde: Identify auf `ch.swisstopo.swissboundaries3d-gemeinde-flaeche.fill` (aktuelles Jahr), einmal je Grundbuchkreis (`identnd`).
- Die Daten liefern **keine Eigentümer** und keinen Parzellentyp (`realestate_type` ist leer); «Art / Eigentum» ist von Hand zu führen. Wo die Vermessung keine nummerierte Parzelle kennt (öffentliches Gut), meldet das Tool die Meter ohne Parzelle.
- Trasse = Linien der swisstopo-Karte (`S.karte.lines`, LV95); Plan-Linien in Pixeln zählen nicht. Änderung der Trasse nach der Abfrage → Hinweis «neu abfragen» (Signatur `S.parz.sig`).
- Erneute Abfrage behält Art, Zustimmung, Datum, Bemerkung (Zuordnung über EGRID) und die von Hand erfassten Zeilen.
- Datenschutz: Die Koordinaten der Trasse gehen an api3.geo.admin.ch (im Bericht, in der Anleitung und im Datenschutzkapitel vermerkt).
- Rechenkern unverändert; `S.parz` ist reiner Projektinhalt.

## Geprüft
- Echt gegen api3.geo.admin.ch am 30.11.2026 (Chur): Polygone in LV95, Attribute `number`, `egris_egrid`, `identnd`, `ak`.
- Test `t163` mit nachgebildetem Dienst (Länge je Parzelle, Rand, Reihenfolge, Gemeinde, Erhalt der Angaben, Handerfassung, Excel, Assistent, Sprachen, ohne Internet, ohne Trasse, axe).


## Bauzone und Nutzung (01.12.2026)
Je Parzelle werden am Punkt der Trasse (Mitte des ersten Abschnitts auf der Parzelle) zwei weitere Angaben abgefragt (api3.geo.admin.ch, identify, ohne Geometrie):
- **Bauzone**: ARE «Bauzonen Schweiz (harmonisiert)», Layer `ch.are.bauzonen`, Feld `ch_bez_d`/`ch_bez_f` (Bundeskategorien wie Wohn-, Misch-, Arbeitszonen; nicht die kommunale Bezeichnung). Kein Treffer = «ausserhalb Bauzone» (`bzc = "0"`).
- **Nutzung**: BFS Arealstatistik, Layer `ch.bfs.arealstatistik`, neuester Stand, 72 Kategorien (Wald, Naturwiesen, Gebäude …) in DE/FR/IT/EN; 100-m-Raster, nur Richtwert.
Beide Spalten sind überschreibbar (`bzMan`/`nuMan`, bleiben bei erneuter Abfrage erhalten) und stehen in Tabelle, Bericht, PDF, Excel-Blatt, JSON, Assistent und Skill. Test `t163`.

## Entschädigung je Parzelle (01.12.2026)
Im Reiter «Parzellen» unter dem Kartenbild: Tabelle «Entschädigung je Parzelle». Vorgabe-Streifenbreite (`S.parz.bre`) oder je Parzelle (`bre`); Dauerfläche = Länge × Breite (berechnet); von Hand: Eigentümer (`eig`), Pächter/Mieter (`pae`), temporäre Fläche m² (`tmp`: Arbeitsstreifen, Installationsplatz), Entschädigung CHF (`ent`). Summenzeile; Ausgabe in Bericht, PDF und im Excel-Blatt «Parzellen». Keine Verknüpfung mit dem Kostenvoranschlag. Test `t167`.

## DLV-Entschädigung (01.12.2026)
Berechnung je Parzelle nach «Entschädigungsansätze DLV» (gültig ab 01.05.2026, 25 Jahre). Ansätze und Texte (DE/FR/IT) in `src/data/dlv.js`, **generiert** aus der Excel-Tabelle mit `python3 tools/make_dlv.py <datei.xlsx>`; Rechnung in `src/dlv.js` (`DLV.calc`), Oberfläche im Reiter «Parzellen» (`src/parz.js`: `entTable`, `dlvOut`).
- **Gebietsart** (9001–9010) je Parzelle: Auswahl; ohne Auswahl Vorschlag aus der Nutzung (Wald → 9008 usw.; Acker-/Wiesenstufen nicht ableitbar: Vorschlag Acker intensiv 9002 bzw. Wiese intensiv 9004).
- **Leitung** (Z410–Z424, je m): Länge der Linie auf der Parzelle (exakt aus der Geometrie, je Linie); Trassebreite = Summe der Aussendurchmesser der Rohre (K22–K40 4 cm, K55 6.3, K80 9.2, K100 11.2, K120 13.2; Rohrblock = 1 m → Z419), aufgerundet auf die Stufe; je Parzelle überschreibbar. Von Hand erfasste Parzellen: Länge von Hand, Z-Code wählen.
- **Schächte** (Z300–Z325): Schacht in der Parzelle (Punkt in der Fläche), Fläche aussen (B + 0.4) × (L + 0.4) aus den Schachtmassen; ≤ 1 m² Z300, ≤ 4 m² Z310, > 4 m² Z311; Überdeckung je Schacht wählbar (≤ 40 cm Z322, 41–80 cm Z323/Z324, über Terrain Z325; bei > 1 m² Menge in m²).
- **Weitere Positionen** je Parzelle von Hand: Verteiler Z500–Z503, Dachständer Z603 (123), Gemeinschaftstragewerk Z900 (800), Z601 Pauschalbetrag, Z602 Inkonvenienz; «Weitere Entschädigung» (CHF).
- **Je Eigentümer** (Feld «Eigentümer», Gross-/Kleinschreibung egal; ohne Namen je Parzelle ein Vertrag): Vertragspauschale Z600 (140) einmal, persönliche Teilnahme (151, nur auf Verlangen, Kontrollkästchen).
- Nur «Ansatz neu». Fehlt Gebietsart oder Trassebreite, wird der Betrag nicht berechnet (Hinweis). Keine Verknüpfung mit dem Kostenvoranschlag.
- Ausgabe: Reiter, Projekt-/Machbarkeitsbericht, PDF, Excel-Blatt «DLV-Entschädigung», Assistent (seit 01.12.2026), Skill (seit 23.12.2026, `scripts/zusatz.py`, Vergleich Test `t173`). Test `t168`.
- **Nur neue Schächte** (seit 23.12.2026): bestehende Schächte (Modus «Anschluss», «nur Deckel») und Abzweiger lösen keine neue Entschädigung aus. Kostenwirkung: Projekte mit bestehenden Schächten in Parzellen haben eine tiefere DLV-Summe als vorher.

### Vereinfachte Schätzung (Standard, 01.12.2026)
Für den Kostenvoranschlag rechnet die DLV-Entschädigung **vereinfacht** (`S.parz.dlvFull` = aus): Leitung nach Trassebreite aus den Rohren (ohne Rohrangabe angenommen Z412), Schächte sichtbar (Fläche aus den Schachtmassen), Vertragspauschale Z600 je Eigentümer; ohne Gebietsart/Vorschlag angenommen Wiese intensiv (9004). Nicht enthalten: Verteiler, Masten/Anker, Pauschalen, persönliche Teilnahme, Überdeckung, temporäre Flächen, Kulturschäden, Hangzuschläge. Hinweis «zu prüfen» und Liste der Annahmen in Reiter, Bericht, PDF, Excel und Assistent. Aufgeführt wird nur, was in der Parzelle vorkommt: Parzellen ohne Leitung und ohne Schacht erscheinen nicht und lösen keine Vertragspauschale aus. Der Schalter «Detaillierte Eingabe» schaltet die volle Berechnung (Eingaben je Parzelle) wieder ein.
