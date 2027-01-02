# LV-Devis Tiefbau

Einzeldatei-HTML-Tool für Kostenvoranschläge Swisscom-Tiefbau nach «LV Swisscom Infrastrukturarbeiten bei Baukooperationen V1.1 (10.07.2026)».
Produktname: **NIUcost – Kostenrechner Tiefbau** (Logo als SVG in `src/shell.html`, seit 06.11.2026). App-Konzept und Urheber: **Alessandro Cortese** (immer nennen). Sprache mit dem Benutzer: Deutsch. Bestehende Struktur, Farbwelt und Sprache respektieren. Farbwelt seit 06.11.2026: **Petrol** (Akzent `#0b6b72`, dunkel `#0a4f55`), **kein Swisscom-Logo** (stattdessen Zeichen «AC»); übrige Swisscom-Bezüge (LV, Handbuch, Links) bleiben auf Wunsch des Benutzers bestehen.

## Aufbau
- `src/` ist die Quelle, `index.html` wird daraus gebaut: `python3 build.py` (nach jeder Änderung in `src/`).
- `src/kve.js` Rechenkern (deterministisch, keine Preise schätzen), `src/model.js` Datensätze/Honorar, `src/app.js` Oberfläche, `src/fig.js` SVG-Grafiken, `src/app.css` + `src/kv.css` Gestaltung.
- Texte DE/FR/IT/EN: `src/i18n_app.js` (neue Keys immer in allen 4 Sprachen), `src/i18n_kv.js`. Assistent: Inhalte deutsch in `src/chat.js`/`src/chat_flows2.js`, Übersetzungen bausteinweise in `src/chat_i18n.js` (Schlüssel = deutscher Textbaustein → [FR, IT, EN]); neue Assistententexte dort ergänzen, Test `t76` findet deutsche Reste.
- Fremdbibliotheken: Leaflet 1.9.4 eingebettet aus `vendor/leaflet/` (build.py); pdf.js (jsDelivr, pdfjs-dist 3.11.174) und Cesium 1.120.0 (jsDelivr) mit SRI-Prüfsummen – bei Versionswechsel Prüfsummen neu berechnen. Sprache per Adresse `?lang=fr|it|en`. Vorschaubild `og-bild.png`, `sitemap.xml` im Wurzelordner (GitHub Pages).
- LV-Daten: `src/data/lv.js` (generiert, 599 Positionen). Zustand: `localStorage`, Sicherung als JSON.
- Skill «apple-design» (Emil Kowalski, emilkowalski/skills) liegt unter `.claude/skills/apple-design/` und wird von Claude Code in diesem Projekt automatisch angeboten (Bewegung, Material, Typografie im Apple-Stil; Audit in `docs/APPLE_AUDIT.md`).
- 3D-Ansicht (`src/v3d.js`, nur Computer): schweizweit mit swisstopo (Gelände, Luftbild, Gebäude, Bäume) und GWR (EGID/Adresse per Klick), Schattenwurf nach Datum/Uhrzeit; Befunde und Chur-Abklärung in `docs/3D_SCHWEIZ.md`, Test `t145`.
- Leitungsbestand schweizweit: Ebene «Leitungskataster (Kantone, geodienste.ch)» im Ebenen-Katalog der Karte (nur Anzeige), Abklärung Swisscom-Geoportal/LKCH in `docs/LEITUNGSKATASTER.md`, Test `t146`.
- Betroffene Parzellen (Bericht, `src/parz.js`, seit 30.11.2026): Abfrage swisstopo CadastralWebMap (identify, LV95), exakte Länge je Parzelle, Puffer 1 m («Rand»), Zustimmungsspalten, Kartenbild als SVG, Handerfassung; Daten in `S.parz` (JSON, Excel-Blatt, Assistent, Skill-Ausgabe); Details `docs/PARZELLEN.md`, Test `t163`.
- DLV-Entschädigung je Parzelle (01.12.2026): `src/dlv.js`, Daten `src/data/dlv.js` (generiert mit `tools/make_dlv.py` aus der Excel-Tabelle der Ansätze), Oberfläche im Reiter «Parzellen»; nur **neue** Schächte zählen (seit 23.12.2026); Details `docs/PARZELLEN.md`, Test `t168`.
- Reiter «Parzellen» (01.12.2026): klassisch in der Reiterleiste der Datensätze (Ergebnis zeigt nur Zusammenfassung + «Parzellen öffnen»), im Planungsfokus als Dock-Reiter; Kennzahlen im Planungsfokus springen: Honorar → Reiter Ingenieurhonorar, Rabatt/± → Kosten, Parzellen → Dock. Test `t165`.
- Fehler im Plan (01.12.2026): Prüfmeldungen der Karte (rcCheck) erscheinen als Zeichen direkt im Plan (rot «!», gelb «?», Klick nennt den Grund); Schalter in der Prüfung (`lvd-km-rcmap`). Test `t170`. Das Zeichen ist eine Nadel, deren Spitze am Fehlerort steht (Knick, Linienende, Abzweig, Gebäudedurchgang, Profilstelle); bei Zeichen-/Malwerkzeugen nicht klickbar.
- Kostenteiler (02.12.2026, `src/kt.js`, `docs/KOSTENTEILER.md`): Graben mit anderen Werken gemeinsam bauen, Prozente je Partner, Mehrkosten, Swisscom-Anteil mit Rabatt/Installation; nachgelagert, Rechenkern unverändert. Assistent beantwortet «Anteil Swisscom» (ohne Kostenteiler bleibt «Kostenteiler» die Handbuch-Antwort). Test `t171`.
- Fremdleitungen und Konfliktprüfung (30.12.2026, `src/fl.js`, `docs/WERKLEITUNGEN.md`): Leitungen anderer Werke als Notiz `type:"fl"` (Werkzeug «Fremdleitung», Übernahme aus Vektor-PDF nach Farbe), Prüfung Mindestabstand 0.20 m, unbekannte Tiefe → Überdeckung 0.80 m (gelb), Prüfwerte je Projekt `flc`; Nadeln im Plan, Höhenprofil, Ergebnis/Bericht/PDF/Excel/Assistent, 3D «Untergrund». Behinderungen längs/quer (kostenwirksam, NPK 151/241 + 242): quer = Kreuzungen im Aushub oder knapp unter der Sohle (t < T + a), längs = Länge im/neben dem Graben (neues Feld `kreuzL` im Rechenkern JS+PY), Übergabe per «In Datensätze übernehmen» (`flObst` → `applyObst`), Vorrang Linie > Datensatz > automatisch; ohne Fremdleitungen bleibt die Vorgabe 1 Kreuzung. Tests `t174`, `t175`, `t176`.
- Skill rechnet DLV-Entschädigung und Kostenteiler mit (23.12.2026): `skill/lv-devis-tiefbau/scripts/zusatz.py` (Portierung von `src/dlv.js`, `src/kt.js`, Geometrie aus `src/parz.js`), Daten `scripts/daten/dlv.json`; Vergleich Skill ↔ HTML-Tool mit `rechne.py --zusatz-json`, Test `t173`. Bei Änderungen an `dlv.js`/`kt.js`/Parzellen-Geometrie `zusatz.py` nachführen.
- Karte: «Plan ausblenden» (23.12.2026, Knopf `#kmOvVis` im Plan-Bereich und in der Multifunktionsleiste, nur Sitzung, Lage bleibt; Test `t12`). «Weiss durchsichtig» (02.01.2027, Schalter `#kmOvNw` neben «Deckkraft»): Plan-Hintergrund ohne Weiss – in der Karte Farbe zu Transparenz per Canvas (`nwPaint`, Fast-Weiss bis 8 Stufen ganz durchsichtig), im Bericht-Kartenbild `mix-blend-mode:multiply`; Wahl je Plan in `overlay.nw`, Vorgabe für den nächsten Plan im eigenen Schlüssel `lvd-ov-nw`; Test `t177`. Mittlere Maustaste (23.12.2026): ziehen = Karte verschieben in jedem Werkzeug (kein Punkt, keine Objekte mitgezogen; mousedown der mittleren Taste wird vor Leaflet abgefangen), Doppelklick = «Auf Bestand zoomen»; Test `t172`.
- «Sichern unter …» (01.12.2026, `saveAs()` in `src/app.js`): Dateiauswahl des Systems (showSaveFilePicker, Chrome/Edge), iPad/iPhone Teilen-Blatt, sonst Namensabfrage und Download; «Sichern» lädt wie bisher herunter. Test `t169`.
- PDF-Datei (seit 01.12.2026, `src/pdf.js` + `pdfBytes()`/`savePdf()` in `src/app.js`): eigener Vektor-PDF-Schreiber ohne Fremdbibliothek (Helvetica, A4), Knopf «PDF-Datei» in Export; iPad/iPhone über Teilen-Blatt (Web Share API mit Datei), sonst Download. Inhalt: Kopf, Kostenübersicht, Hinweise, Positionen, Parzellen mit Kartenbild. Der ausführliche Projektbericht bleibt Druck-basiert. Test `t164`.
- Skill für Claude-KI: `skill/lv-devis-tiefbau/` (Python-Portierung des Rechenkerns, `scripts/kve.py`). Neu erzeugen: `node tools/build_skill.mjs`.

## Redesign «Engineering-Arbeitsplatz» (Masterprompt 06.11.2026)
Plan, Bestandsanalyse, Tokens und Phasen D–J: `docs/NIUCOST_REDESIGN.md`; Abschlussbericht mit QS-Matrix und offenen Punkten: `docs/NIUCOST_ABSCHLUSSBERICHT.md` (Phasen A–J abgeschlossen). Mobile (≤ 860 px): Bereichsleiste `.lymtab` mit Bottom Sheets (`window.__LYMOB`), Befehlsleiste `window.__LYCMD`. Multifunktionsleiste (Ribbon, seit 10.11.2026) `.lyrb`/`window.__LYRB`: ergänzt die Werkzeugspalte, Knöpfe lösen bestehende Befehle aus; Einstellung `lvd-ribbon`; Testhilfe setzt `window.__LVD_RIBBON_DEFAULT='min'`, Test `t90`. UX-Runde 2 (25.11.2026, `docs/UX-Runde2_2026-11.md`): unterer Bereich startet eingeklappt (Kennzahl-Klick öffnet den Reiter), Leiste unter 1000 px Höhe minimiert; Testhilfe setzt für ältere Tests `window.__LVD_DOCK_DEFAULT='open'`, Test `t149`. Regressions-Referenz `tests/fixtures/golden.json` (64 Projekte; vor dem Redesign eingefroren, am 17.11.2026 bewusst neu erzeugt für V143 NPK 151 – Bögen, Mulde, Zwischenlager, Belag-Nachschnitt) – Test `t78` muss immer identisch bleiben; Referenz nie «passend machen», nur bei gewollter Fachänderung bewusst mit `node tools/make_golden.js` neu erzeugen und dem Benutzer melden. Rechenkern im Redesign nicht verändern; UI-Einstellungen nur in eigenen localStorage-Schlüsseln, nie im Projektzustand.

## Pflicht bei jeder Änderung am Rechenkern
Rechenlogik gilt zweimal: `src/kve.js` **und** `skill/lv-devis-tiefbau/scripts/kve.py` (identisch halten). Danach:
1. `python3 build.py && node tools/build_skill.mjs`
2. `sh tests/skill_test.sh` – muss «0 Abweichungen» zeigen (300 Zufallsprojekte, Skill gegen HTML-Tool).
Reine Oberflächenänderungen: Build + betroffene Tests, z. B. `node tests/run.js t64 --no-skill`.

## Tests (siehe tests/README.md)
- Einmalig: `npm ci --omit=optional --prefix tests` (Leaflet, axe-core, pdf.js in festen Versionen). Alles Weitere liegt im Repo (`tests/lib/k.js`, `tests/fixtures/`).
- Alle Tests: `node tests/run.js` (Browser-Tests, ui_qa mit axe, Skill-Vergleich); Teilmengen: `node tests/run.js t50 t64`, `--from=60`, `--no-ui`, `--no-skill`.
- Neue Tests als `tests/tNN.js` mit `require('./lib/k.js')`; keine Pfade ausserhalb des Repos verwenden.

## Qualitätsregeln
- Barrierefreiheit: axe-core ohne Verstösse, Kontrast ≥ 4.5:1, Tastatur bedienbar, Handy (390 px) ohne Seitenüberlauf.
- Eingaben sind Text; Zahlen wie «1'200» werden markiert.
- Änderungen mit Kostenwirkung dem Benutzer klar melden. Vorher/Nachher-Liste: `docs/UX-Audit_2026-10.md`.
- Branch: `claude/dreamy-cray-x10m0g` (Hauptstand, Standard-Branch), kein Pull Request ohne Auftrag.
- Layout A: abgeschlossen und am 05.11.2026 über PR #1 in `claude/dreamy-cray-x10m0g` übernommen, siehe unten.
- Branch `neutral` (06.11.2026): früherer Versuch «Swisscom-Bezüge entfernen»; nur Logo/Farben wurden in den Hauptstand übernommen, der Branch wird nicht weitergeführt.

## Veröffentlichung
Artefakt-URL (immer dieselbe aktualisieren): https://claude.ai/artifact/F2BDoDDnQFxmsbmzGnwKxx
GitHub Pages: automatisch aus `claude/dreamy-cray-x10m0g` bei jedem Push → https://acortese-wq.github.io/LV_DEVIS_TOOL/ (Status über `gh api repos/acortese-wq/LV_DEVIS_TOOL/deployments?environment=github-pages`). Repo kurz privat (Pages dabei abgeschaltet), am 30.11.2026 auf Wunsch des Benutzers wieder öffentlich, Pages neu eingeschaltet. Repo-Einstellungen (Sichtbarkeit, Pages) kann nur der Benutzer ändern.
Geschützte Kopie (seit 26.11.2026): https://tiefbauleitung.com/app/niucost/ (Swizzonic, Verzeichnisschutz per cPanel, eigene Benutzer). Datei von Hand hochgeladen: `python3 build.py --release "tiefbauleitung.com geschuetzter Bereich" --days 90` → in `public_html/app/niucost/index.html`; nie ins öffentliche tiefbauleitung-Repo, keine Zugangsdaten im Chat oder Repo. Prüfung von aussen: ohne Anmeldung Status 401.

## Layout A «Planungsfokus» (abgeschlossen, im Hauptstand)
Vom Benutzer am 05.11.2026 festgelegt (Masterprompt «Four Live Layouts», Referenzgrafik A–D):
- **Umfang:** nur Layout A «Planungsfokus» – Karte als Startbildschirm; oben Projekt, Gemeinde, Status, Kennzahlen (Länge, Aushub, Schächte, Kosten exkl./inkl. MWST); links Werkzeuge in Gruppen; rechts kontextabhängige Eigenschaften; unten Reiter Höhenprofil, Ausmass, Kosten, Positionen, Hinweise. Datensätze, Ergebnis und Bericht bleiben als Panels erreichbar. Layout-Umschalter: A Planungsfokus und B Klassische Ansicht (Entscheid 19.11.2026: C/D entfallen).
- **Technik:** bestehende Technik behalten (Vanilla-JS, Leaflet, Einzeldatei), keine Migration. Rechenkern unverändert; Kosten vor/nach identisch.
- **Veröffentlichung:** PR #1 übernommen (05.11.2026); Haupt-Artefakt mit Layout A aktualisiert. Das frühere Vorschau-Artefakt wurde am 05.11.2026 gelöscht; Änderungen nur noch im Hauptstand.
- **Stand:** umgesetzt (siehe `docs/LAYOUT_A.md`), Test `t65`. Einstellung `lvd-layout` (`a`/`classic`); die Testhilfe `tests/lib/k.js` setzt die Vorgabe `window.__LVD_LAYOUT_DEFAULT='classic'` (Speicher bleibt unberührt), damit ältere Tests auf der klassischen Seite starten; eine gespeicherte Wahl geht vor.
- **Offen:** Layout B – Reserve/Zuschläge (nicht Teil von Layout A).
