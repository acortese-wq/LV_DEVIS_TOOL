/* t174: Fremdleitungen (Werkleitungen anderer Werke) und Konfliktprüfung (30.12.2026)
   - Werkzeug «Fremdleitung» zeichnet eine Linie mit Medium (Auswahl), Farbe nach Medium
   - Prüfung: Mindestabstand 0.20 m, Tiefe unbekannt -> Überdeckung 0.80 m (gelb), Kreuzung oben/unten, Annäherung (Grabenrand)
   - Nadeln im Plan (rot/gelb) am Kreuzungspunkt, Meldungen in der Prüfung, Eigenschaften mit Konflikten, Prüfwerte je Projekt (gespeichert) */
process.env.LVD_LAYOUT_A = '1';
const K = require('./lib/k.js'), { chromium, ok, INDEX } = K;
const { fs, tmp } = K;
const STUB = r => { const u = r.request().url();
  if (u.endsWith('pdf.min.js')) return r.fulfill({ body: fs.readFileSync(K.V.pdf), contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' } });
  if (u.endsWith('pdf.worker.min.js')) return r.fulfill({ body: fs.readFileSync(K.V.pdfWorker), contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' } });
  return /wmts|wms\.geo|api3|SearchServer|cadastral|3d\.geo|profile\.json|geodienste/.test(u) ? r.fulfill({ status: 204 }) : r.fallback(); };
/* Vektor-PDF A4 quer 1:500 mit Plankopf (Geo-Portal, Zentrumskoordinate 2600000 / 1200000), farbige Leitungen:
   blau waagrecht y=300 (zwei Stücke, werden verbunden), rot senkrecht x=400, orange (in Transformation verschoben), kleines grünes Zeichen (fällt weg), schwarzer Rahmen (nicht farbig) */
function pdf() {
  const st = 'q 1.5 w 0 0 0 RG 20 20 722 555 re S Q q 2 w 0 0 1 RG 100 300 m 400 300 l S 400 300 m 700 300 l S Q q 2 w 1 0 0 RG 400 100 m 400 500 l S Q q 2 w 1 0.5 0 RG 1 0 0 1 0 -50 cm 100 300 m 700 300 l S Q q 0 0.6 0 RG 200 200 4 4 re S Q ' +
    'BT /F1 9 Tf 560 60 Td (Netzauskunft) Tj ET BT /F1 8 Tf 560 48 Td (Auskunftnummer) Tj ET BT /F1 8 Tf 560 40 Td (Zentrumskoordinate) Tj ET BT /F1 8 Tf 640 48 Td (2026-11-06-00280) Tj ET BT /F1 8 Tf 640 40 Td (2600000 / 1200000) Tj ET BT /F1 8 Tf 700 40 Td (3 Monate) Tj ET BT /F1 8 Tf 560 30 Td (Massstab) Tj ET BT /F1 8 Tf 600 30 Td (1:500) Tj ET';
  const o = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    '<< /Length ' + st.length + ' >>\nstream\n' + st + '\nendstream', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let s = '%PDF-1.4\n', off = []; o.forEach((x, i) => { off.push(s.length); s += (i + 1) + ' 0 obj\n' + x + '\nendobj\n'; });
  const xr = s.length; s += 'xref\n0 ' + (o.length + 1) + '\n0000000000 65535 f \n' + off.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (o.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xr + '\n%%EOF\n';
  return s;
}
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.addInitScript(() => { if (!localStorage.getItem('t174')) { localStorage.setItem('lvd-layout', 'classic'); localStorage.setItem('t174', '1'); } window.__LVD_START_OFF = 1; });
  await pg.route('**/*', STUB); await pg.goto(process.env.LVD_URL || INDEX); await pg.waitForTimeout(1500);
  await pg.evaluate(() => localStorage.setItem('lvd-layout', 'a')); await pg.click('#bLyMap'); await pg.waitForSelector('dialog.kmlya[open] #lyKpi .lyk-net', { timeout: 30000 }); await pg.waitForTimeout(1500);
  const X = 2759000, Y = 1191000;
  /* Swisscom-Leitung 40 m, T 0.80 m, 2×K100 -> Rohrscheitel 0.80 − 0.05 − 0.10 = 0.65 m, Grabenbreite 0.60 m */
  await pg.evaluate(([X, Y]) => { const M = window.__KM.M(); M.lines.length = 0; M.pts.length = 0; M.notes.length = 0;
    M.lines.push({ id: 'l1', pts: [[X, Y], [X + 40, Y]], cfg: { rt: { '100': 2 }, art: 'kies', fl: 'belag', T: '0.80', B: '' } });
    M.notes.push({ id: 'f1', type: 'fl', med: 'wasser', pts: [[X + 5, Y - 5], [X + 5, Y + 5]], t: '1.20', dn: '150', name: 'IBC' },   /* unterhalb: 1.20 − 0.80 = 0.40 m ok */
      { id: 'f2', type: 'fl', med: 'gas', pts: [[X + 10, Y - 5], [X + 10, Y + 5]], t: '0.40', dn: '100' },   /* oberhalb: 0.65 − 0.50 = 0.15 m -> rot */
      { id: 'f3', type: 'fl', med: 'strom', pts: [[X + 15, Y - 5], [X + 15, Y + 5]], t: '', dn: '' },   /* unbekannt -> gelb */
      { id: 'f4', type: 'fl', med: 'tel', pts: [[X + 20, Y + 0.5], [X + 30, Y + 0.5]], t: '0.50', dn: '50' });   /* Annäherung 0.5 − 0.3 − 0.025 = 0.175 m -> rot */
    window.__KM.refresh(); window.__KM.map().setView(KARTE.toWGS(X + 15, Y), 19, { animate: false }); }, [X, Y]);
  await pg.waitForTimeout(900);
  const chk = await pg.evaluate(() => KARTE.live.check().filter(t => /Fremdleitung/.test(t)));
  ok(chk.length === 3 && chk.some(t => /Kreuzung Linie 1 \(bei 10\.0 m\) mit Fremdleitung 2 \(Gas\): Abstand 0\.15 m, verlangt 0\.20 m/.test(t)), 'Kreuzung oberhalb zu knapp (0.15 m < 0.20 m): ' + chk.join(' | ').slice(0, 300));
  ok(chk.some(t => /Fremdleitung 3 \(Elektrizität\): Tiefe unbekannt, bei Überdeckung 0\.80 m Abstand 0\.00 m – bei dieser Annahme zu knapp/.test(t)), 'Tiefe unbekannt: Annahme 0.80 m, gelb mit Ergebnis');
  ok(chk.some(t => /Annäherung Linie 1 an Fremdleitung 4 \(Kommunikation\) auf 10\.0 m: Abstand zum Grabenrand 0\.18 m/.test(t)), 'Annäherung (Parallelführung) neben dem Graben gemeldet');
  ok(!chk.some(t => /Fremdleitung 1/.test(t)), 'Kreuzung unterhalb mit 0.40 m Abstand: keine Meldung');
  const pins = await pg.evaluate(() => [...document.querySelectorAll('dialog.kmlya .kmrcb')].map(e => (e.classList.contains('r') ? 'r' : e.classList.contains('y') ? 'y' : '?') + ':' + (e.getAttribute('title') || '')).filter(s => /Fremdleitung/.test(s)));
  ok(pins.filter(s => /^r:/.test(s)).length === 2 && pins.filter(s => /^y:/.test(s)).length === 1, 'Nadeln im Plan: 2 rot, 1 gelb: ' + pins.map(s => s.slice(0, 40)).join(' | '));
  /* Nadel steht am Kreuzungspunkt */
  const at = await pg.evaluate(([X, Y]) => { const m = window.__KM.map(), cr = m.getContainer().getBoundingClientRect(), p = m.latLngToContainerPoint(KARTE.toWGS(X + 10, Y)), e = [...document.querySelectorAll('dialog.kmlya .kmrcb.r')].find(e => /Fremdleitung 2/.test(e.getAttribute('title') || '')); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left + r.width / 2 - cr.left - p.x), Math.round(r.bottom - cr.top - p.y)]; }, [X, Y]);
  ok(at && Math.abs(at[0]) <= 3 && Math.abs(at[1]) <= 3, 'Spitze der Nadel am Kreuzungspunkt: ' + JSON.stringify(at));
  /* Prüfwerte je Projekt: Mindestabstand 0.10 m -> Gas-Kreuzung (0.15 m) wird ok */
  const setA = v => pg.evaluate(v => { const i = document.querySelector('dialog.kmlya [data-flc=a]'); i.dispatchEvent(new FocusEvent('focusin', { bubbles: true })); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  ok(await pg.locator('dialog.kmlya [data-flc]').count() === 3, 'Prüfwerte (Abstand, Überdeckung, Ø) in der Prüfung');
  await setA('0.10'); await pg.waitForTimeout(900);
  const chk2 = await pg.evaluate(() => KARTE.live.check().filter(t => /Fremdleitung 2/.test(t)));
  ok(chk2.length === 0, 'Mindestabstand 0.10 m: Gas-Kreuzung mit 0.15 m ist eingehalten (keine Meldung)');
  ok((await pg.evaluate(() => window.__KM.M().flc || {})).a === '0.10', 'Prüfwert im Projekt gespeichert (M.flc)');
  await setA(''); await pg.waitForTimeout(900);
  ok((await pg.evaluate(() => KARTE.live.check().filter(t => /Fremdleitung 2/.test(t)).length)) === 1, 'leer = wieder 0.20 m');
  /* Eigenschaften: Konfliktliste der gewählten Fremdleitung, Medium ändern */
  await pg.evaluate(() => window.__KM.select('f2')); await pg.waitForTimeout(500);
  ok(/Abstand 0\.15 m, verlangt 0\.20 m/.test(await pg.evaluate(() => (document.querySelector('dialog.kmlya [data-flx="f2"]') || {}).textContent || '')), 'Eigenschaften zeigen den Konflikt der Fremdleitung');
  /* B) Leitungen aus Vektor-PDF übernehmen */
  const P = tmp('t174_werk.pdf'); fs.writeFileSync(P, pdf());
  await pg.evaluate(() => { const M = window.__KM.M(); M.notes.length = 0; window.__KM.refresh(); });
  await pg.setInputFiles('#kmOvF', P);
  for (let t = 0; t < 80 && await pg.evaluate(() => { const b = document.querySelector('#kmOvFlB'); return !b || b.hidden; }); t++) await pg.waitForTimeout(250);
  ok(await pg.evaluate(() => !document.querySelector('#kmOvFlB').hidden), 'Knopf «Leitungen aus PDF übernehmen» erscheint nach dem Laden des Vektor-PDF');
  await pg.evaluate(() => document.querySelector('#kmOvFl').click()); await pg.waitForSelector('#kmFlPdf[open]');
  const gr = await pg.evaluate(() => [...document.querySelectorAll('#kmFlPdf tbody tr')].map(tr => tr.querySelector('code').textContent + '|' + tr.querySelector('select').value + '|' + tr.children[2].textContent + '|' + tr.children[3].textContent));
  ok(gr.length === 3 && gr.some(g => /^#0000ff\|wasser\|1\|105\.8 m/.test(g)) && gr.some(g => /^#ff0000\|strom\|1\|70\.6 m/.test(g)) && gr.some(g => /^#ff8000\|fw\|1\|105\.8 m/.test(g)), 'Gruppen je Farbe mit Vorschlag Medium (blau = Wasser, rot = Elektrizität), blaue Stücke verbunden, grünes Zeichen und schwarzer Rahmen fallen weg: ' + gr.join(' ; '));
  await pg.selectOption('#kmFlPdf select[aria-label*="#ff8000"]', ''); await pg.click('#kmFlPdf button[value=ok]'); await pg.waitForTimeout(800);
  const fl = await pg.evaluate(() => window.__KM.M().notes.filter(n => n.type === 'fl').map(n => ({ med: n.med, src: n.src, p: n.pts })));
  const bl = fl.find(f => f.med === 'wasser'), E0 = 2600000 + (100 - 381) * 0.176389, N0 = 1200000 + (300 - 297.5) * 0.176389;
  ok(fl.length === 2 && fl.every(f => f.src === 'pdf') && bl && bl.p.length === 2, 'zwei Fremdleitungen übernommen (orange abgewählt), Herkunft PDF: ' + JSON.stringify(fl.map(f => [f.med, f.p.length])));
  ok(bl && Math.abs(Math.min(bl.p[0][0], bl.p[1][0]) - E0) < 0.4 && Math.abs(bl.p[0][1] - N0) < 0.4, 'Lage aus der Planeinpassung (Plankopf): ' + JSON.stringify(bl && bl.p) + ' erwartet ' + E0.toFixed(2) + ' / ' + N0.toFixed(2));
  ok(/2 Fremdleitung\(en\) aus dem PDF übernommen/.test(await pg.evaluate(() => [...document.querySelectorAll('dialog.kmlya .kmtoast')].map(t => t.textContent).join('|'))), 'Meldung mit Rückgängig');
  /* C) Ergebnis, Situationskarte (K-Nummern), Bericht, Excel, PDF-Datei */
  await pg.evaluate(([X, Y]) => { const M = window.__KM.M(); M.notes.length = 0;
    M.notes.push({ id: 'f1', type: 'fl', med: 'wasser', pts: [[X + 5, Y - 5], [X + 5, Y + 5]], t: '1.20', dn: '150', name: 'IBC' }, { id: 'f2', type: 'fl', med: 'gas', pts: [[X + 10, Y - 5], [X + 10, Y + 5]], t: '0.40', dn: '100' },
      { id: 'f3', type: 'fl', med: 'strom', pts: [[X + 15, Y - 5], [X + 15, Y + 5]], t: '', dn: '' }, { id: 'f4', type: 'fl', med: 'tel', pts: [[X + 20, Y + 0.5], [X + 30, Y + 0.5]], t: '0.50', dn: '50' });
    window.__KM.refresh(); }, [X, Y]); await pg.waitForTimeout(600);
  await pg.evaluate(() => document.querySelector('dialog.kmlya [data-k=apply]').click()); await pg.waitForTimeout(1500);
  ok((await pg.evaluate(() => (window.__LVD.S().karte.notes || []).filter(n => n.type === 'fl').length)) === 4, 'Fremdleitungen im Projekt gespeichert (S.karte.notes)');
  await pg.evaluate(() => window.__LVD.renderResult()); await pg.waitForTimeout(400);
  const rs = await pg.evaluate(() => { const s = document.querySelector('#result .rp-fl'); return s ? { n: s.querySelectorAll('table.flx tbody tr').length, r: [...s.querySelectorAll('table.flx tbody tr')].map(t => t.className + ':' + t.children[0].textContent + ':' + t.children[6].textContent).join(' | '), txt: s.textContent } : null; });
  ok(rs && rs.n === 4 && /fl-ok:K1:eingehalten/.test(rs.r) && /fl-r:K2:zu knapp · liegt im Aushub/.test(rs.r) && /fl-y:K3:Tiefe unbekannt – bei dieser Annahme zu knapp/.test(rs.r) && /fl-r:K4:zu knapp/.test(rs.r), 'Ergebnis: Tabelle Kreuzungen/Annäherungen mit K-Nummern: ' + (rs && rs.r));
  ok(rs && /4 Fremdleitung\(en\) · 3 Kreuzung\(en\), 1 Annäherung\(en\) · 2 zu knapp, 1 Tiefe unbekannt, 1 eingehalten/.test(rs.txt) && /1 Kreuzung\(en\) im Aushub/.test(rs.txt), 'Zusammenfassung und Hinweis «im Aushub» (NPK 151)');
  const sv = await pg.evaluate(() => { window.__LVD.S().ui.situOpen = true; window.__LVD.renderResult(); const f = document.querySelector('#result .situfig svg'); return f ? [...f.querySelectorAll('text')].map(t => t.textContent).filter(t => /^K\d+$/.test(t)).join(',') : null; });
  ok(sv === 'K2,K3,K4', 'Situationskarte: K-Nummern nur bei Konflikten (' + sv + ')');
  await pg.evaluate(() => { window.print = () => {}; document.querySelector('#bReport').click(); }); await pg.waitForTimeout(700);
  ok(await pg.evaluate(() => !!document.querySelector('#reportDlg [data-rp=fl]')), 'Bericht: Auswahl «Fremdleitungen» vorhanden');
  await pg.evaluate(() => { const x = document.querySelector('#reportDlg button[value=print]'); if (x) x.click(); }); await pg.waitForTimeout(1500);
  ok(await pg.evaluate(() => { const d = document.querySelector('#reportDoc .rp-fl'); return !!d && d.querySelectorAll('tbody tr').length === 8; }), 'Projektbericht enthält den Abschnitt Fremdleitungen (4 Leitungen, 4 Konflikte)');
  await pg.evaluate(() => { document.body.classList.remove('report-print'); const d = document.querySelector('#reportDoc'); if (d) d.remove(); });
  const x = Buffer.from(await pg.evaluate(() => Array.from(window.__LVD.xlsxBytes()))).toString('latin1'); ok(/Fremdleitungen/.test(x), 'Excel enthält das Blatt «Fremdleitungen»');
  const pdfb = Buffer.from(await pg.evaluate(() => Array.from(window.__LVD.pdfBytes()))).toString('latin1');
  ok(/Fremdleitungen/.test(pdfb) && /Kreuzungen und Ann/.test(pdfb), 'PDF-Datei enthält den Abschnitt Fremdleitungen');
  ok(/\(K2\)/.test(pdfb) && /zu knapp/.test(pdfb), 'PDF-Datei: K-Nummern und Ergebnis');
  const ch = await pg.evaluate(() => window.__LVCHAT.answer('Gibt es Konflikte mit anderen Leitungen?').t);
  ok(/4 Fremdleitung\(en\)/.test(ch) && /⛔ K2 · Kreuzung, Fremdleitung oberhalb · Linie 1 bei 10\.0 m · Fremdleitung 2 · Gas · Abstand 0\.15 m \(verlangt 0\.20 m\) → zu knapp/.test(ch) && /⚠ K3/.test(ch) && !/K1 ·/.test(ch), 'Assistent nennt die Konflikte: ' + ch.slice(0, 400).replace(/\s+/g, ' '));
  await pg.addScriptTag({ path: K.AXE }); const ax = await pg.evaluate(() => axe.run('#result .rp-fl', { runOnly: ['wcag2a', 'wcag2aa', 'best-practice'] }).then(r => r.violations.map(v => v.id + ' ' + v.nodes[0].target)));
  ok(ax.length === 0, 'axe ohne Verstösse (Abschnitt Fremdleitungen) ' + ax.join('|'));
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
