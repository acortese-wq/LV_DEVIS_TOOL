# Kostenteiler (Baukooperation, 02.12.2026)

Wird ein Graben mit anderen Werken gemeinsam gebaut, teilt das Tool die gemeinsamen Kosten nach Prozenten. Rechenkern (`src/kve.js`, Skill `kve.py`) bleibt **unverändert**; die Teilung ist eine nachgelagerte Rechnung in `src/kt.js` (`KT.calc(S, out)`), Kosten ohne Teilung sind identisch (Test `t78`).

**Eingabe:** Datensatz «Leitungsgraben» → «Mit anderen Werken gemeinsam gebaut (Kostenteiler)»: je Partner Name, Anteil % und Mehrkosten CHF; Rest = Anteil Swisscom. Projektweit: Rolle (federführend / Mitbenutzer) und Federführung im Ergebnis.

**Was geteilt wird:** Grabenkosten (Belag schneiden/aufbrechen, Ausbauasphalt, Abbruch, Aushub, erschwerter Aushub, Spriessung, Leitungszone, Verfüllung, Zwischenlager, Überschuss, Belagseinbau, Böschungsschutz) der Gräben mit Kostenteiler; projektweit Baustelleneinrichtung/Regie und Wasserhaltung im kostengewichteten Mittel der Graben-Anteile. **Nicht geteilt:** Rohre, Schächte/Bauwerke, Abdeckungen, Fremdleitungen, Schutz eigener Leitungen, Zusätze, Pauschalen, freie Positionen, Sondierung.

**Mehrkosten:** Betrag je Partner, den der Verursacher allein trägt (vorab von den geteilten Kosten abgezogen).

**Swisscom-Anteil:** LV-Rabattstufe und Installationspauschale auf dem Swisscom-Anteil, MWST (und Reserve) wie im Projekt. **Partner:** Netto + MWST, kein Rabatt, keine Installation. Kontrolle: Swisscom-Zwischensumme + Partner-Netto = Gesamt.

**Bauart «Kooperation»** (Bauherr baut den Graben, Grabenkosten ohnehin nicht gerechnet): nichts zu teilen, Hinweis im Block.

**Ausgabe:** Ergebnis und Reiter Kosten (Aufstellung, Zeile «Anteil Swisscom gemäss Kooperation» unter dem Total), Bericht, PDF, Excel-Blatt «Kostenteiler», Kennzahl «Anteil Swisscom» im Planungsfokus. Noch nicht: Assistent, Skill. Test `t171`.

## Ergänzungen 23.12.2026

- **Rolle als Textzeile:** Unter der Überschrift steht die Rolle von Swisscom als Text (federführend / Mitbenutzer, bei Mitbenutzer mit «Beitrag an: …»). Die Auswahlfelder sind Bedienelemente und erscheinen weder im Bericht noch im Druck.
- **Warnungen je Graben:** Summe der Prozente über 100 % und neu Mehrkosten höher als die teilbaren Grabenkosten («Mehrkosten … übersteigen die Grabenkosten») – beides mit Namen des Datensatzes.
- **Assistent:** Fragen wie «Wie hoch ist der Anteil Swisscom?», «gemeinsamer Graben», «Mitbenutzer» beantwortet der Assistent mit Gesamtkosten, geteiltem Anteil, Swisscom-Anteil (netto/brutto, Rabattstufe), Rolle und Partnern; dazu ein Knopf zur geführten Beratung «wer zahlt» (Strassen/Werke). Ohne Kostenteiler im Projekt bleibt die Frage «Kostenteiler» bei der Handbuch-Antwort (Kostenteiler Strassen/Werke, Handbuch 2.5).
- **Skill:** `rechne.py` übernimmt `kt` (Rolle) und die `kt`-Angaben der Graben-Datensätze und gibt den Kostenteiler im Bericht und im Excel-Blatt «Kostenteiler» aus (`scripts/zusatz.py`). Vergleich mit dem HTML-Tool: Test `t173`. Dabei behoben: Der Skill übernahm die Projekt-Bauart (`bau`, Alleinbau/Kooperation) bisher nicht.
