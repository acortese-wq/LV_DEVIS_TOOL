# 3D-Ansicht schweizweit (22.11.2026)

App-Konzept und Urheber: **Alessandro Cortese**. Auslöser: Anfrage, den 3D-Stadtplan Chur (3dstadtplan.chur.ch) einzubinden, danach präzisiert: «es soll für die ganze Schweiz funktionieren».

## Umgesetzt (Variante 2: eigene 3D-Ansicht mit swisstopo-Daten ausbauen)

Datei `src/v3d.js` (3D-Ansicht am Computer, CesiumJS 1.120.0), Texte in `src/i18n_app.js` (DE/FR/IT/EN), Test `tests/t145.js`.

| Funktion | Quelle | Hinweis |
|---|---|---|
| **Bäume (3D)** | swisstopo `ch.swisstopo.vegetation.3d/v1/tileset.json` (i3dm, ganze CH) | wie Gebäude nur mit geladenem Gelände (sonst schweben sie) |
| **Schattenwurf** mit Datum und Uhrzeit | Sonnenstand in Cesium, Zeit = Schweizer Ortszeit (Europe/Zurich, Sommer-/Winterzeit) | Gebäude und Bäume werfen Schatten nur aufs Gelände (`CAST_ONLY`): Eigenschatten auf den Kachelflächen ergab im Echttest ein Streifenmuster |
| **Gebäudeinfo per Klick** | Kachel-Attribute swissBUILDINGS3D + GWR (BFS) über `api3.geo.admin.ch/rest/services/ech/MapServer/identify` (Ebene `ch.bfs.gebaeude_wohnungs_register`) | Objektart, Name, Gesamthöhe, Stand; EGID und Adresse aus dem GWR. Übertragen wird nur der Gebäudestandort, keine Projektdaten |

Unverändert: Projektobjekte, Gelände, Luftbild, Gebäude, Höhenkorrektur, «Ansicht für Bericht übernehmen» (das Bild enthält Bäume und Schatten), nur am Computer. **Kostenwirkung: keine** (Rechenkern unverändert, `t78` grün).

## Geprüft (Echttest, nicht nur Attrappe)

- Echte Bibliothek: npm-Paket `cesium@1.120.0`, `Build/Cesium/Cesium.js` hat dieselbe SRI-Prüfsumme wie in `v3d.js` hinterlegt (`sha384-u6lI9nKe…`), also dieselbe Datei wie von jsDelivr.
- Echte Dienste (Beispielprojekt in Chur): Gelände, Luftbild, Gebäude, Bäume geladen; Schatten 21.12.2026 10:00 → 09:00 UTC, deutlich sichtbar (27 % der Bildpunkte verändert); Klick auf ein Gebäude ergab «Gebäude: Im Bau · Gesamthöhe 15.2 m · Stand 2022 · EGID 191895466 (+1) · Gürtelstrasse 33, 7000 Chur». Keine JS-Fehler.
- **Befund zu den Attributen** (243 Gebäude ausgewertet): Die swisstopo-Gebäudekacheln liefern `OBJEKTART`, `NAME_KOMPLETT` (oft leer), `Height`, `Latitude`/`Longitude` (WGS84-Grad), `REVISION_JAHR`, `ERSTELLUNG_JAHR`, `UUID` – **keine EGID, keine Dachhöhen**. Deshalb die GWR-Abfrage.
- CORS: swisstopo 3D-Dienste und api3 antworten mit `Access-Control-Allow-Origin: *`.

![Echttest Chur: Bäume, Gebäude, Schatten 21.12. 10:00, Gebäudeinfo](3d/3d-schweiz-echttest.png)

## Geschwindigkeit (gemessen 22.11.2026, echte Cesium + echte swisstopo-Dienste, Beispielprojekt Chur)

Testbrowser ohne Grafikkarte (Software-Rendering): absolute Bildraten sind tiefer als auf einem echten Gerät, Vorher/Nachher ist vergleichbar.

| Messpunkt | vorher | nachher | Massnahme |
|---|---|---|---|
| App-Start (lokal) | 0.25 s | 0.23 s | unverändert: 3D-Bibliothek wird erst beim Öffnen geladen (6.2 MB, danach im Browser-Cache) |
| Gelände bereit | 1.1 s | 1.1 s | – |
| Leerlauf (nichts bewegt) | dauernd 4–9 Bilder/s gerechnet | **0 Bilder/s** | `requestRenderMode`: nur bei Änderung neu zeichnen (Kamera, Nachladen, Schalter, Markierung) – schont Akku und Lüfter |
| Drehen ohne Schatten | Median 277 ms/Bild | **22 ms/Bild** | dito (kein Wettbewerb mit Dauer-Rendering) |
| Bäume nah (Baustelle) | 24 Anfr. / 11.8 MB | 24 Anfr. / 11.9 MB | gleich – in der Nähe nötig; Bäume sind standardmässig aus |
| Bäume herausgezoomt | 114 Anfr. / 852 KB | **17 Anfr. / 276 KB** | Detailstufe 32 statt 16 (optisch kein Unterschied, Vergleichsbilder nah/fern geprüft) |
| Gebäude | 39 Anfr. / 4.3 MB | gleich | – |
| GWR-Abfrage beim Klick | – | 0.23–0.47 s | Gebäudedaten erscheinen sofort, EGID/Adresse danach |
| Schatten im Leerlauf | – | 0 Bilder/s (nach Abschluss des Nachladens) | – |

## Untergrund (30.12.2026)

Schalter «Untergrund (Leitungen in Tiefe)»: Gelände durchsichtig, Swisscom-Rohre und Fremdleitungen in ihrer Tiefe, Konflikte mit K-Nummer wie im Bericht. Überhöhung bezogen auf die Geländehöhe des Projekts (`verticalExaggerationRelativeHeight`), damit die Kamera bei 3× über dem Boden bleibt. Details und Regeln in `docs/WERKLEITUNGEN.md`, Test `t175`. Echttest 30.12.2026 in Chur mit cesium 1.120.0 und swisstopo-Gelände.

## Abklärung 3D-Stadtplan Chur (nicht umgesetzt)

- Technik: PlexMap-Viewer 9.0 (Geoplex GIS GmbH) auf CesiumJS. Ebenen u. a. 3D-Mesh 2026/2023/2020, DGM (quantized-mesh), 3D-Gebäude, Baumkataster, Schrägluftbilder 2023, Orthofotos bis 4 cm, Zonenplan. Keine Werkleitungen.
- CORS: Kacheln und Gelände nur für die eigene Seite freigegeben (`Access-Control-Allow-Origin` nur für `https://3dstadtplan.chur.ch`).
- Impressum: «Eine kommerzielle Nutzung des Portals oder der enthaltenen Daten in jeglicher Form ist strikt untersagt … ausschliesslich für den privaten Gebrauch»; Grafiken in anderen Publikationen nur mit Zustimmung. Herausgeber: Stadt Chur, Tiefbaudienste, Abteilung Geoinformatik.
- Absprung möglich (live geprüft): `https://3dstadtplan.chur.ch/?lat=…&lon=…&yaw=…&pitch=…&elevation=…` (lat/lon = Zielpunkt, elevation = Abstand Kamera–Ziel), Suche `q=`.
- Ergebnis: nur Chur, nur mit schriftlicher Zustimmung und CORS-Freigabe der Stadt – daher für eine Schweiz-Lösung nicht geeignet.

## Weitere Optionen (nicht umgesetzt)

- **Absprung in den amtlichen 3D-Viewer** (live geprüft, Chur und Lugano): `https://map.geo.admin.ch/#/map?lang=de&sr=3857&3d&camera=<Länge>,<Breite>,<Höhe m ü. M.>,<Neigung>,<Richtung>,` (sechs Werte, `sr=3857` nötig; mit `sr=4326` wird falsch umgerechnet). In der offiziellen Parameterliste nicht dokumentiert, im Viewer-Code (v1.62.1) vorhanden.
- Google Photorealistic 3D Tiles: landesweiter Mesh, aber kostenpflichtig (Enterprise), Schlüssel im öffentlichen HTML, Koordinaten gehen an Google – für Swisscom-Projekte nicht empfohlen.
- swisstopo-Namen 3D (`ch.swisstopo.swissnames3d.3d`): öffentlich gesperrt (403).
