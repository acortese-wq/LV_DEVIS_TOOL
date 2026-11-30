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
- Test `t153` mit nachgebildetem Dienst (Länge je Parzelle, Rand, Reihenfolge, Gemeinde, Erhalt der Angaben, Handerfassung, Excel, Assistent, Sprachen, ohne Internet, ohne Trasse, axe).
