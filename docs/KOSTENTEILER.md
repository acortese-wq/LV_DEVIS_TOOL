# Kostenteiler (Baukooperation, 02.12.2026)

Wird ein Graben mit anderen Werken gemeinsam gebaut, teilt das Tool die gemeinsamen Kosten nach Prozenten. Rechenkern (`src/kve.js`, Skill `kve.py`) bleibt **unverändert**; die Teilung ist eine nachgelagerte Rechnung in `src/kt.js` (`KT.calc(S, out)`), Kosten ohne Teilung sind identisch (Test `t78`).

**Eingabe:** Datensatz «Leitungsgraben» → «Mit anderen Werken gemeinsam gebaut (Kostenteiler)»: je Partner Name, Anteil % und Mehrkosten CHF; Rest = Anteil Swisscom. Projektweit: Rolle (federführend / Mitbenutzer) und Federführung im Ergebnis.

**Was geteilt wird:** Grabenkosten (Belag schneiden/aufbrechen, Ausbauasphalt, Abbruch, Aushub, erschwerter Aushub, Spriessung, Leitungszone, Verfüllung, Zwischenlager, Überschuss, Belagseinbau, Böschungsschutz) der Gräben mit Kostenteiler; projektweit Baustelleneinrichtung/Regie und Wasserhaltung im kostengewichteten Mittel der Graben-Anteile. **Nicht geteilt:** Rohre, Schächte/Bauwerke, Abdeckungen, Fremdleitungen, Schutz eigener Leitungen, Zusätze, Pauschalen, freie Positionen, Sondierung.

**Mehrkosten:** Betrag je Partner, den der Verursacher allein trägt (vorab von den geteilten Kosten abgezogen).

**Swisscom-Anteil:** LV-Rabattstufe und Installationspauschale auf dem Swisscom-Anteil, MWST (und Reserve) wie im Projekt. **Partner:** Netto + MWST, kein Rabatt, keine Installation. Kontrolle: Swisscom-Zwischensumme + Partner-Netto = Gesamt.

**Bauart «Kooperation»** (Bauherr baut den Graben, Grabenkosten ohnehin nicht gerechnet): nichts zu teilen, Hinweis im Block.

**Ausgabe:** Ergebnis und Reiter Kosten (Aufstellung, Zeile «Anteil Swisscom gemäss Kooperation» unter dem Total), Bericht, PDF, Excel-Blatt «Kostenteiler», Kennzahl «Anteil Swisscom» im Planungsfokus. Noch nicht: Assistent, Skill. Test `t171`.
