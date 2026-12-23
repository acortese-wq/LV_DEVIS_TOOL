/* t171: Kostenteiler – Graben mit anderen Werken gemeinsam gebaut
   - Rechnung: Grabenkosten geteilt nach Prozenten, Mehrkosten trägt der Verursacher, Rohre/Schächte nicht geteilt; Swisscom-Zwischensumme + Partner = Gesamt
   - Rabattstufe und Installation auf dem Swisscom-Anteil, MWST je Partner; Bauart «Kooperation» teilt nichts
   - Eingabe im Datensatz Graben, Aufstellung und Zeile «Anteil Swisscom» im Ergebnis, Rolle, Excel, PDF, Kennzahl im Planungsfokus */
const K = require('./lib/k.js'), { chromium, ok, mk, AXE } = K;
(async () => {
  const b = await chromium.launch(), pg = await mk(b, 1440, 1000), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(800);
  const base = await pg.evaluate(() => ({ z: window.__OUT.sum.zwischen, n: window.__OUT.sum.netto, b: window.__OUT.sum.brutto }));
  ok(await pg.evaluate(() => KT.calc(window.__LVD.S(), window.__OUT).on === false) && !(await pg.locator('#result .kttab').count()), 'ohne Kostenteiler: keine Aufstellung, Kosten wie bisher (' + base.b + ')');
  await pg.click('#chFab'); await pg.waitForTimeout(300); await pg.fill('#chPan textarea', 'Kostenteiler'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(400);
  ok(/Strassenneubau/.test(await pg.locator('.chm.bot').last().textContent()), 'Assistent ohne Kostenteiler im Projekt: «Kostenteiler» bleibt die Handbuch-Antwort (Strassen/Werke)');
  await pg.click('#chFab'); await pg.waitForTimeout(200);
  /* Eingabe im Datensatz */
  await pg.evaluate(() => { const S = window.__LVD.S(); S.tab = 'graben'; S.idx.graben = 0; window.__LVD.commit(); }); await pg.waitForTimeout(500);
  ok(await pg.locator('.ktbox #ktOn').count() === 1, 'Datensatz Graben: Block «Kostenteiler» mit Kontrollkästchen');
  await pg.check('.ktbox #ktOn'); await pg.waitForTimeout(300);
  ok(await pg.locator('.ktbox tbody tr').count() === 1, 'Einschalten legt eine Partnerzeile an');
  await pg.fill('.ktbox input[data-ktf=n][data-i="0"]', 'Strom AG'); await pg.fill('.ktbox input[data-ktf=pct][data-i="0"]', '40');
  await pg.click('.ktbox [data-ktadd]'); await pg.waitForTimeout(200); await pg.fill('.ktbox input[data-ktf=n][data-i="1"]', 'Wasser'); await pg.fill('.ktbox input[data-ktf=pct][data-i="1"]', '20'); await pg.fill('.ktbox input[data-ktf=mehr][data-i="1"]', '500'); await pg.waitForTimeout(600);
  ok(/40 %/.test(await pg.textContent('.ktbox #ktSw')), 'Rest für Swisscom wird angezeigt: ' + (await pg.textContent('.ktbox .ktsw')).trim());
  const R = await pg.evaluate(() => { const r = KT.calc(window.__LVD.S(), window.__OUT); return { on: r.on, total: r.total, sh: r.shared, sw: r.swisscom, diff: r.diff, p: r.partners.map(p => [p.name, p.netto, p.mwst, p.brutto]), rec: r.recs[0], sp: r.swPct }; });
  ok(R.on && Math.abs(R.diff) <= 0.05 && R.total === base.z, 'Swisscom-Zwischensumme + Partner = Gesamt (Abweichung ' + R.diff + ')');
  const B = R.rec.B, M = R.rec.M, net = B - M;
  ok(Math.abs(R.rec.parts[1].amt - (net * 0.2 + 500)) < 0.01 && Math.abs(R.rec.parts[0].amt - net * 0.4) < 0.01, 'Mehrkosten 500 trägt Wasser allein, Strom 40 % und Wasser 20 % vom Rest: ' + R.rec.parts.map(p => p.amt).join(' / '));
  ok(R.sw.zwischen < base.z && R.sw.brutto < base.b && R.sw.inst > 0 && R.sw.stufe >= 1, 'Swisscom-Anteil kleiner als Gesamt, Rabatt/Installation auf dem Anteil (Stufe ' + R.sw.stufe + ', ' + R.sw.pct + ' %)');
  ok(R.p.every(p => Math.abs(p[2] - Math.round(p[1] * 0.081 * 100) / 100) < 0.011), 'MWST je Partner auf dem Netto (kein Rabatt, keine Installation)');
  /* Anzeige */
  ok(await pg.locator('#result .kttab').count() === 1 && /Strom AG/.test(await pg.textContent('#result .kttab')) && /Wasser/.test(await pg.textContent('#result .kttab')), 'Ergebnis: Tabelle der Partner');
  ok(/Anteil Swisscom gemäss Kooperation/.test(await pg.textContent('#result tr.kt')), 'Zeile «Anteil Swisscom gemäss Kooperation» unter dem Total');
  await pg.selectOption('#result [data-ktrolle]', 'mit'); await pg.waitForTimeout(400);
  ok(/Mitbenutzer|Beitrag Swisscom/.test(await pg.textContent('#result h3:has-text("Kostenteiler")')) && await pg.evaluate(() => window.__LVD.S().kt.rolle) === 'mit', 'Rolle «Mitbenutzer»: Überschrift «Beitrag Swisscom»');
  await pg.fill('#result [data-ktfuehr]', 'Gemeinde Chur'); await pg.evaluate(() => window.__LVD.renderResult()); await pg.waitForTimeout(300);
  const rol = (await pg.textContent('#result .ktrol')) || ''; ok(/Rolle von Swisscom: Mitbenutzer/.test(rol) && /Beitrag an: Gemeinde Chur/.test(rol), 'Rolle als Textzeile mit Empfänger (auch für Bericht/Druck): ' + rol);
  /* Assistent */
  await pg.click('#chFab'); await pg.waitForTimeout(300); await pg.fill('#chPan textarea', 'Wie hoch ist der Anteil Swisscom?'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(500);
  const ca = (await pg.locator('.chm.bot').last().textContent()) || '';
  ok(/Kostenteiler: Gesamtkosten CHF/.test(ca) && /Strom AG: Anteil geteilte Kosten [\d.]+ % · CHF [\d'.]+/.test(ca) && /Wasser: Anteil geteilte Kosten [\d.]+ %/.test(ca) && /Gemeinde Chur/.test(ca), 'Assistent nennt Anteil Swisscom, Partner und Rolle: ' + ca.slice(0, 600).replace(/\s+/g, ' '));
  ok(await pg.locator('#chPan .chopts button', { hasText: 'Strasse' }).count() >= 1, 'Assistent: Knopf zur geführten Beratung «wer zahlt»');
  await pg.click('#chFab'); await pg.waitForTimeout(200);
  /* Bericht: Rolle als Text, ohne Bedienelemente */
  await pg.evaluate(() => { window.print = () => {}; document.querySelector('#bReport').click(); }); await pg.waitForTimeout(900);
  await pg.evaluate(() => { const x = document.querySelector('#reportDlg button[value=print]'); if (x) x.click(); }); await pg.waitForTimeout(1500);
  const rp = await pg.evaluate(() => { const d = document.querySelector('#reportDoc'); return d ? { tab: d.querySelectorAll('.kttab').length, ctl: d.querySelectorAll('.ktctl, [data-ktrolle], [data-ktfuehr]').length, rol: (d.querySelector('.ktrol') || {}).textContent || '' } : null; });
  ok(rp && rp.tab === 1 && rp.ctl === 0 && /Gemeinde Chur/.test(rp.rol), 'Bericht: Kostenteiler mit Rolle, ohne Auswahlfelder ' + JSON.stringify(rp));
  await pg.evaluate(() => { document.body.classList.remove('report-print'); const d = document.querySelector('#reportDoc'); if (d) d.remove(); }); await pg.waitForTimeout(200);
  await pg.selectOption('#result [data-ktrolle]', 'fuehrend');
  /* Kooperation: Bauherr baut den Graben */
  const k = await pg.evaluate(() => { const S = window.__LVD.S(); S.recs.graben[0].bau = 'koop'; window.__LVD.renderResult(); const r = KT.calc(S, window.__OUT); S.recs.graben[0].bau = 'proj'; window.__LVD.renderResult(); return r.on; });
  ok(k === false, 'Bauart «Kooperation» (Bauherr baut den Graben): nichts zu teilen');
  /* Ausgaben */
  const x = Buffer.from(await pg.evaluate(() => Array.from(window.__LVD.xlsxBytes()))).toString('latin1'); ok(/Kostenteiler/.test(x), 'Excel enthält das Blatt «Kostenteiler»');
  const pdf = Buffer.from(await pg.evaluate(() => Array.from(window.__LVD.pdfBytes()))).toString('latin1'); ok(/Kostenteiler/.test(pdf) && /Strom AG/.test(pdf), 'PDF enthält den Kostenteiler');
  await pg.addScriptTag({ path: AXE }); const ax = await pg.evaluate(() => axe.run('.ktbox, #result .kostblk', { runOnly: ['wcag2a', 'wcag2aa', 'best-practice'] }).then(r => r.violations.map(v => v.id + ' ' + v.nodes[0].target)));
  ok(ax.length === 0, 'axe ohne Verstösse ' + ax.join('|'));
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
