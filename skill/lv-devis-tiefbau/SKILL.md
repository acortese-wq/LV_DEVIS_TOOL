---
name: lv-devis-tiefbau
description: Erstellt Kostenvoranschläge (Devis) für Swisscom-Tiefbau bei Baukooperationen nach «LV Swisscom Infrastrukturarbeiten bei Baukooperationen V1.1 (10.07.2026)» – Leitungsgraben, Rohranlage, Schacht inkl. Abdeckungswahl, Werkloch, Fundamente VK/KVS, Gebäudeeinführung, Belag/Wiederinstandstellung, Baustelleneinrichtung und Ingenieurhonorar nach SIA 103-K / KBOB. Verwenden, wenn jemand Tiefbaukosten, ein Devis, eine LV-Position, einen Schacht/Deckel, Rabattstufen oder ein Ingenieurhonorar für Swisscom-Netzbau (FTTH, Wireline) berechnen oder prüfen will. Antwortet auf Deutsch, Französisch oder Italienisch.
---

# LV-Devis Tiefbau (Swisscom, Baukooperationen)

App-Konzept und Urheber: **Alessandro Cortese**. Dieser Skill verwendet denselben Rechenkern wie das HTML-Tool «LV-Devis Tiefbau»; Ergebnisse sind auf den Rappen identisch.

## ⚠ Zuerst lesen: Rechnen = Skript ausführen

- Kosten entstehen **nur durch Ausführen** von `python3 scripts/rechne.py eingabe.json` im Code-/Bash-Werkzeug. Das Skript lädt Preise und Rechenregeln selbst.
- Die Dateien in `scripts/daten/` und `scripts/kve.py` **nie öffnen oder lesen** – sie sind nicht zum Lesen gedacht, und ihr Inhalt wird für die Rechnung nicht im Chat gebraucht. Ein Grössenlimit beim Lesen ist deshalb **kein** Grund, nicht zu rechnen.
- **Selbsttest** bei Unsicherheit: `python3 scripts/rechne.py beispiele/beispiel_graben_schacht.json --md-only` → erwartet «Netto exkl. MWST 16'876.68». Klappt das, funktioniert der Skill.
- Nur wenn **kein** Werkzeug zur Code-Ausführung vorhanden ist (Befehl lässt sich gar nicht starten), gilt der Abschnitt «Falls keine Code-Ausführung möglich ist» am Schluss.

## Grundregeln (immer einhalten)

1. **Nie selbst rechnen oder Preise schätzen.** Mengen, Einheitspreise, Rabatt, Installationspauschale, MWST und Honorar kommen ausschliesslich aus `scripts/rechne.py`. Keine Preise aus dem Gedächtnis nennen – nachschlagen mit `scripts/lv_suche.py`. **Immer das Skript ausführen** – auch für eine schnelle Schätzung.
2. **OFFEN-Positionen** (kein LV-Preis) sind nicht im Total. Immer ausweisen und empfehlen, den Preis beim Unternehmer anzufragen. Nie einen Preis dafür erfinden. Nennt der Anwender einen Preis (z. B. aus einer Offerte), wird er im Datensatz unter `oep` erfasst: `"oep": {"<tk>|<Einheit>": {"ep": "45.00", "text": "…", "why": "Offerte …"}}` – `tk` und Einheit stammen aus der OFFEN-Zeile. Die Position zählt dann ins Total, ist als «erfasst» (ausserhalb LV) markiert und erzeugt die Warnung «offenErfasst».
3. **Warnungen der Stufe `stop`** (z. B. Schachtgrösse am Einbauort nicht zulässig) dem Benutzer vor der Summe nennen und eine Korrektur vorschlagen.
4. Fehlende Pflichtangaben **nachfragen**, statt Annahmen still zu treffen. Getroffene Annahmen (Vorgabewerte) am Schluss auflisten.
5. Sprache des Benutzers verwenden (DE/FR/IT; EN möglich). Positionstexte über `"lang"` steuern.

## Ablauf

1. **Projekt erfassen:** Projektname, SAP-/BK-Nummer, Ort, Bearbeiter, Rolle `kopf.rolle` (`anv` = ANV, `bl` = Bauleiter, `bhv` = BHV), ob der Belag durch Dritte eingebaut wird (`kopf.belagLief`).
2. **Bauteile abfragen** – nur die Reiter, die vorkommen. Pro Reiter wenige, gezielte Fragen (siehe unten). Mehrere Datensätze pro Reiter sind möglich (z. B. Graben Trottoir + Graben Strasse).
3. **Eingabe-JSON schreiben** (Format unten) – nur Werte angeben, die von der Vorgabe abweichen.
4. **Rechnen:** `python3 scripts/rechne.py eingabe.json --out <ordner>` (Pfad relativ zum Skill-Ordner; Ausgabe: Markdown-Zusammenfassung + `LV-Devis_<SAP>.json` + `LV-Devis_<SAP>.xlsx`). Nur Python-Standardbibliothek, keine Installation nötig.
5. **Ergebnis präsentieren:** Elemente, Summen (Zwischensumme → Rabattstufe → Installationspauschale → Netto exkl. MWST → MWST → Total), Honorar, OFFEN-Positionen, Warnungen, offene Punkte der Vollständigkeitsprüfung. Excel und JSON als Dateien anbieten.
6. Hinweis geben: Die JSON-Datei lässt sich im HTML-Tool «LV-Devis Tiefbau» über **Laden** öffnen – dort sind Druck/PDF, Zeichnungen und das ausführliche Excel verfügbar.
7. Änderungswünsche: Eingabe-JSON anpassen und erneut rechnen (nie Summen von Hand nachführen).

## Wichtigste Fragen je Reiter

| Reiter (`recs.…`) | Mindestens klären |
|---|---|
| `graben` | Länge `L`, Tiefe `T`, Breitenregel `bmode`, Handaushub-Anteil `hand` (eng bei Fremdleitungen), Direktverlad `direkt`, Rohrsystem (`k55`/`laengs`/`block`) mit DN und Anzahl Rohre, Bogen, Oberfläche `belag.mode` (`none`/`bit`/`humus`/`pflaster`) inkl. Belagsdicke `belag.d` (mm) und Belagslänge `Lb`, Fremdleitungskreuzungen, Erschwernisse |
| `rohr` | Nur Rohre/Bogen/Muffen ohne Graben: Listen `rohre`, `schn`, `boe`, `muf` mit `typ` aus Katalog (siehe Feldreferenz) und Menge `q`; `verl` = auch verlegen |
| `schacht` | `modus` (`neu`/`ersatz`/`deckel`), Einbauort `einbauort` (HLS, HVS, VS50, VS49, SS, ESS, GEH, WIES), Typ `typ` (KS80U … PLS3), Anzahl `n`, Deckelform/-system; Abdeckungen werden automatisch gewählt (liefern + versetzen). **Umbau eines bestehenden Plattenschachts (PS) in KES = `typ` `PLS1`/`PLS2`/`PLS3`** (Pos. 151/623.001–003, innen 1.00 × 1.00 / 1.50 / 2.00 m, Abdeckung inbegriffen) mit `modus` `neu` – nicht `KES150`. Abbruch der alten Abdeckplatten 120 × 53 cm über `platten` (Anzahl). |
| `werkloch` | Anzahl Standard-Werklöcher `ts`/`bo`/`sg`/`zs` oder individuelle Masse `iL`/`iB`/`iT`, Pumpenschächte `p0`–`p3`, Oberfläche |
| `fund` | Fundament VK (`vk`) bzw. KVS (`kvs`), Oberfläche |
| `geb` | Anzahl Hauseinführungen `n`, Wandstärke `cm`, Abdichtung `abd` |
| `belag` | Wiederinstandstellung nach Belagsklasse `bk` (gehweg/strasse/kanton), Dicke `d` (m), Fläche `B` × `L`, Typ `wi` (A–C2) |
| `allg` | Kleinmaterial `km`, Akkordarbeiten `ak` (CHF); global: Sondierungen `sond.m3`, Wasserhaltung `wasser.h`/`wasser.sumpf`, **Baustelleneinrichtung `be.pct` (%)** |
| `hon` | Ingenieurhonorar SIA 103-K: Baukosten `src` (`lv` = LV-Netto, `man` mit `B`), **Stundenansatz `h` (Pflicht)**, Nebenkosten `nk` %, Faktoren `n` (Schwierigkeit) und `r` (Anpassung), Teilphasen `ph`, Gesamtleitung `gl` |

Vollständige Felder, Optionen, Vorgaben und Bedingungen: **`references/felder.md`** (vor dem Erstellen der Eingabe lesen, wenn ein Reiter vorkommt).

## Eingabeformat (`eingabe.json`)

```json
{
  "lang": "de",
  "kopf": { "projekt": "FTTH Chur Masanserstrasse", "sap": "BK-4711", "ort": "Chur", "bearb": "…", "belagLief": false },
  "be": { "pct": "3" },
  "mwst": "8.1",
  "recs": {
    "graben":  [ { "name": "Graben Trottoir", "L": 45, "T": 0.8, "n": 2, "belag": { "mode": "bit", "d": "100" }, "Lb": 45 } ],
    "schacht": [ { "name": "Schacht S1", "modus": "neu", "einbauort": "GEH", "typ": "KES150", "n": 1 } ],
    "hon":     [ { "name": "Projekt + Bauleitung", "src": "lv", "h": 140, "nk": 3 } ]
  }
}
```

- Nicht angegebene Felder erhalten die Vorgabe des Tools; Zahlen dürfen als Zahl oder Text kommen.
- **Weitere LV-Positionen** pro Datensatz: `"x": { "151/485.004": "12" }` (Position → Menge). Jede der 599 Positionen ist so erfassbar; Nummer mit `lv_suche.py` ermitteln.
- **Freie Positionen** pro Datensatz: `"free": [ { "key": "151/672.401", "qty": "2", "note": "…" } ]` oder ausserhalb LV `{ "custom": true, "text": "…", "unit": "St", "qty": "1", "ep": "350", "reason": "Offerte XY" }` – ausserhalb LV immer mit Begründung, sonst Warnung `stop`.
- Ingenieurhonorar-Teilphasen: `"ph": [ { "k": "31", "on": true }, … ]` mit k = 31, 32, 33, 41, 51, 52a, 52b, 52c, 53 (q fest nach SIA 103-K Art. 7.7). Ohne Angabe: alle ausser 52c.
- Eine vollständige Sicherung aus dem HTML-Tool (`{ "v": 2, "data": … }`) wird ebenfalls akzeptiert.

## Fachliche Leitplanken

- **Rabatt / Installationspauschale** (R151/R152) nach Zwischensumme: bis 10 000 → 0 % / 0; bis 30 000 → 3 % / 700; bis 50 000 → 5 % / 900; bis 100 000 → 7 % / 1 200; darüber 9 % / 1 500. Massgebend ist die Summe der **LV-Positionen**; eigene Preise (erfasste OFFEN-Positionen `oep`, freie Positionen mit eigenem Preis) zählen ohne Rabatt und ohne Einfluss auf die Stufe ins Total. Wird vom Skript angewendet.
- **Zahlen:** Tausendertrennung mit Apostroph oder Leerzeichen wird verstanden («1'200» = 1200); Dezimaltrennung Punkt oder Komma.
- **Honorar SIA 103-K (2018) Art. 7:** Tm = B × p/100 × n × q/100 × r, p = Z1 + Z2/∛B; Z1/Z2, i, s sind fest hinterlegt und nicht verhandelbar im Skill; n und r ohne besondere Vereinbarung 1.0 (übliche Bandbreite n 0.8–1.2, r 0.75–1.25). Der Stundenansatz h ist auftragsbezogen zu vereinbaren (KBOB 2026 publiziert keine Ansätze).
- **Schachtwahl:** Einbauort bestimmt zulässige Typen und Abdeckung (HVS: ES/KES vermeiden; HLS: keine Schächte; Gehweg rund DS 600 – D400; Wiesland Betonplatten). Abdeckung wird inkl. Versetzen (151/632.2xx) gerechnet.
- **Zubehör neuer Rohre** (Graben mit Rohren, Reiter Rohr mit «verlegen»): Fehlen Warnband, Schnur/Draht einziehen oder Kalibrieren, meldet das Skript eine `stop`-Warnung. Den Benutzer **ausdrücklich fragen**. Nur wenn er bestätigt, dass es bewusst nicht ausgeführt wird, im Datensatz `"zubV": { "warn": true, "schnur": true, "kal": true }` (nur die bestätigten Punkte) setzen – nie von sich aus.
- **Leitungszone** wird aus Bettung (`bett`, cm, Vorgabe 5) + Rohrlagen + Umhüllung (`umh`, cm, min. 5) über die Grabenbreite berechnet; `umhMode: "manuell"` mit `umhArea` (m²/m) nur auf Wunsch.
- **Grabenbreite** «begangen/nicht begangen»: ohne `aussen` wird das Aussenmass aus den Rohren abgeleitet (max. 4 je Lage, 4 cm Abstand).
- **Mehrere Rohrtypen im selben Graben** (Kies/Betonkies): `mix: [{"dn":"100","n":"2"},{"dn":"55","n":"2"}]` – grösster DN zuunterst, jeder Typ in eigener Lage (max. 4 je Lage, 4 cm Abstand). Bestimmt Rohrhöhe und Material der Leitungszone sowie das Aussenmass (breiteste Lage). `dn`/`n` bleiben der Haupttyp; Lieferung/Verlegen der weiteren Typen als eigene Rohranlage erfassen.
- **Betroffene Parzellen:** Die Abfrage bei swisstopo (CadastralWebMap, Puffer 1 m) macht das HTML-Tool im Bericht; der Skill hat kein Internet und fragt nicht ab. Kommt eine Sicherung des HTML-Tools mit `parz` (Parzellenliste), gibt `rechne.py` sie im Bericht und im Excel-Blatt «Parzellen» aus. Auf Wunsch Parzellen von Hand erfassen: `"parz": { "items": [ { "nr": "1445", "gem": "Chur", "egrid": "CH…", "len": 15.5, "art": "privat", "zust": "erteilt", "datum": "12.11.2026", "bem": "…" } ] }` (`art`: privat, gemeinde, kanton, bund, strasse, andere; `zust`: offen, erteilt, nichtn, abgel). Fragt der Benutzer, über welche Parzellen die Leitung führt: aus `parz.items` antworten; ist die Liste leer, auf «Parzellen abfragen» im Bericht des HTML-Tools hinweisen – nie Parzellen erfinden.
- **DLV-Entschädigung je Parzelle** (Dienstbarkeitsvertrag Leitungen, Ansätze aus der Excel-Tabelle «Entschädigungsansätze DLV», `scripts/daten/dlv.json`): `rechne.py` rechnet sie wie das HTML-Tool, sobald `parz.items` vorhanden sind – Leitung je m nach Trassebreite (Summe der Rohr-Aussendurchmesser aus `karte.lines[].cfg`, Rohrblock 1 m), **nur neue Schächte** aus `karte.pts` (bestehende/Deckel lösen nichts aus), Vertragspauschale Z600 je Eigentümer. Standard ist die **vereinfachte Schätzung**: ohne Gebietsart gilt Wiese intensiv, ohne Rohre Trassebreite bis 30 cm – im Bericht als Annahme «zu prüfen» markiert. Detailliert (`parz.dlvFull: true`) gelten die Eingaben je Parzelle (`gb`, `zb`, `sx`, `xp`, Teilnahme in `parz.own`). Nur Parzellen mit Leitung, Schacht oder Eintrag erscheinen. Ausgabe: Abschnitt im Bericht, Excel-Blatt «DLV-Entschädigung». Die Entschädigung ist **nicht** Teil der Baukosten (Total des Kostenvoranschlags unverändert).
- **Kostenteiler (gemeinsamer Graben):** je Graben-Datensatz `"kt": { "on": true, "p": [ { "n": "EW Chur", "pct": "40", "mehr": "500" } ] }` (Anteil % der Grabenkosten, Mehrkosten trägt der Partner allein); Rolle projektweit `"kt": { "rolle": "fuehrend" | "mit", "fuehrung": "Name" }`. Geteilt werden Graben, Belag, Aushub, Deponie und anteilig Baustelleneinrichtung/Verkehr; Rohre und Schächte nicht. Rabatt und Installation gelten auf dem Swisscom-Anteil, MWST je Partner. Bei Bauart «Kooperation» (Bauherr baut den Graben) wird nichts geteilt. Ausgabe: Abschnitt im Bericht, Excel-Blatt «Kostenteiler». Der Kostenvoranschlag selbst bleibt unverändert (nachgelagerte Aufteilung).
- Positionen ohne LV-Preis bleiben OFFEN, ausser der Anwender erfasst einen eigenen Einheitspreis (`oep`); Abweichungen vom LV-Preis werden als «EP geändert» markiert.

## Skripte

| Skript | Zweck |
|---|---|
| `python3 scripts/rechne.py eingabe.json [--out dir] [--lang fr] [--md-only] [--json-only]` | Berechnung → Markdown + JSON (für HTML-Tool) + Excel |
| `python3 scripts/rechne.py eingabe.json --zusatz-json` | Prüfhilfe: DLV-Entschädigung und Kostenteiler als JSON (Vergleich mit dem HTML-Tool) |
| `scripts/zusatz.py` | DLV-Entschädigung und Kostenteiler (Portierung aus dem HTML-Tool) – nicht lesen |
| `python3 scripts/lv_suche.py <Begriff/Nummer> [--lang fr] [--max 50]` | LV-Positionen suchen (Nummer, Einheit, Preis, Text) |
| `scripts/kve.py` | Rechenkern (Python-Portierung des HTML-Tools, rappengenau geprüft) – nicht lesen |
| `scripts/daten/*.json` | LV-Daten, Schachtauswahl, Texte, Vorgaben (automatisch erzeugt) – nicht lesen, das Skript lädt sie |

Benötigt nur Python 3 (Standardbibliothek). Beispiele: `beispiele/`.

## Falls keine Code-Ausführung möglich ist

Dann **keine Summen nennen**. Stattdessen die Angaben wie oben erfassen, die vollständige Eingabe als JSON-Codeblock ausgeben und erklären:
«Datei als `.json` speichern und im HTML-Tool LV-Devis Tiefbau über **Laden** öffnen – das Tool rechnet die Kosten.»
Das Eingabeformat oben lädt das HTML-Tool direkt, wenn zuoberst **`"v": 2`** steht (z. B. `{ "v": 2, "lang": "de", "kopf": {…}, "recs": {…} }`). Fehlende Reiter und Felder ergänzt das Tool beim Laden mit den Vorgaben.
