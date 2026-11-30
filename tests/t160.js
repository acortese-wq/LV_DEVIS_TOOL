/* t160: Pflästerung in der Oberfläche (30.11.2026), Layout A
   - Oberfläche «Pflästerung» → darunter «Art der Pflästerung» (Betonstein / Platten / Naturstein), sonst kein Pflästerungs-Feld
     (vorher immer sichtbar: «Bestehende Pflästerung abbrechen»); Sonderfall «kein Abbruch» unter «Weitere Angaben»
   - Übernehmen: Abbruch und Wiederherstellung in derselben Art (Naturstein → Abbruch Naturstein, Natursteinplatten 40 mm); «kein Abbruch» → abbruchAlt aus
   - Schacht: Oberfläche Pflästerung → Art-Feld; Linien ohne gewählte Art behalten das bisherige Verhalten (Kosten unverändert, t78) */
process.env.LVD_LAYOUT_A = '1';
const K = require('./lib/k.js'), { chromium, ok, INDEX, AXE } = K;
const STUB = r => /wmts|wms\.geo|api3|SearchServer|cadastral|3d\.geo|profile\.json|geodienste/.test(r.request().url()) ? r.fulfill({ status: 204 }) : r.fallback();
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.addInitScript(() => { if (!localStorage.getItem('t160')) { localStorage.setItem('lvd-layout', 'classic'); localStorage.setItem('t160', '1'); } window.__LVD_START_OFF = 1; });
  await pg.route('**/*', STUB); await pg.goto(process.env.LVD_URL || INDEX); await pg.waitForTimeout(1500); await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(800);
  await pg.evaluate(() => localStorage.setItem('lvd-layout', 'a')); await pg.click('#bLyMap'); await pg.waitForSelector('dialog.kmlya[open] #lyKpi .lyk-net', { timeout: 30000 }); await pg.waitForTimeout(1500);
  const lid = await pg.evaluate(() => window.__KM.M().lines[0].id);
  const p = await pg.evaluate(() => { const l = window.__KM.M().lines[0], a = l.pts[0], c = l.pts[1], m = window.__KM.map(), q = m.latLngToContainerPoint(KARTE.toWGS((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)), r = m.getContainer().getBoundingClientRect(); return { x: r.left + q.x, y: r.top + q.y }; });
  await pg.mouse.click(p.x, p.y); await pg.waitForTimeout(600);
  const row = '#kmObj [data-rid="' + lid + '"]', lab = t => row + ' [aria-label="' + t + '"]';
  ok(await pg.locator(lab('Oberfläche')).count() === 1 && await pg.locator(lab('Art der Pflästerung')).count() === 0 && await pg.locator(row + ' .kmlg >> text=Bestehende Pflästerung abbrechen').count() === 0, 'Belag: kein Pflästerungs-Feld (vorher immer «Bestehende Pflästerung abbrechen»)');
  await pg.selectOption(lab('Oberfläche'), 'pflaster'); await pg.waitForTimeout(400);
  ok(await pg.locator(lab('Art der Pflästerung')).count() === 1 && await pg.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label')) === 'Art der Pflästerung', 'Pflästerung gewählt → «Art der Pflästerung» erscheint und hat den Fokus');
  await pg.selectOption(lab('Art der Pflästerung'), 'natur'); await pg.waitForTimeout(300);
  await pg.addScriptTag({ path: AXE }); const ax = await pg.evaluate(r => axe.run(r).then(x => x.violations.map(v => v.id + ' ' + v.nodes[0].target)), row); ok(ax.length === 0, 'Eigenschaften ohne axe-Verstösse ' + ax.join('|'));
  await pg.click('[data-k=apply]'); await pg.waitForTimeout(2500);
  let pf = await pg.evaluate(lid => { const S = window.__LVD.S(), l = S.karte.lines.find(x => x.id === lid), r = S.recs.graben.find(x => x.uid === l.rid); return { mode: r.belag.mode, P: r.belag.pflaster }; }, lid);
  ok(pf.mode === 'pflaster' && pf.P.abbruchAlt === true && pf.P.abbruchArt === 'natur' && pf.P.material === 'natur' && pf.P.dicke === '40', 'Übernommen: Abbruch Naturstein + Wiederherstellung Naturstein 40 mm (' + JSON.stringify({ a: pf.P.abbruchArt, m: pf.P.material, d: pf.P.dicke }) + ')');
  // kein Abbruch unter «Weitere Angaben»
  await pg.mouse.click(p.x, p.y); await pg.waitForTimeout(500); await pg.evaluate(r => { const d = document.querySelector(r + ' details.kmmore'); if (d) d.open = true; }, row);
  ok(await pg.locator(lab('Bestehende Pflästerung abbrechen')).count() === 1, '«Bestehende Pflästerung abbrechen» nur noch unter «Weitere Angaben»');
  await pg.selectOption(lab('Bestehende Pflästerung abbrechen'), '0'); await pg.waitForTimeout(300); await pg.click('[data-k=apply]'); await pg.waitForTimeout(2500);
  pf = await pg.evaluate(lid => { const S = window.__LVD.S(), l = S.karte.lines.find(x => x.id === lid), r = S.recs.graben.find(x => x.uid === l.rid); return r.belag.pflaster; }, lid);
  ok(pf.abbruchAlt === false && pf.material === 'natur', '«Nein – neue Fläche»: kein Abbruch, Wiederherstellung bleibt Naturstein');
  // Schacht
  const sid = await pg.evaluate(() => window.__KM.M().pts.find(x => x.mode !== 'abz').id);
  const sp = await pg.evaluate(id => { const o = window.__KM.M().pts.find(x => x.id === id), m = window.__KM.map(), q = m.latLngToContainerPoint(KARTE.toWGS(o.pt[0], o.pt[1])), r = m.getContainer().getBoundingClientRect(); return { x: r.left + q.x, y: r.top + q.y }; }, sid);
  await pg.evaluate(id => window.__KM.select(id), sid); await pg.waitForTimeout(600);
  const srow = '#kmObj [data-rid="' + sid + '"]';
  await pg.evaluate(r => { const x = document.querySelector(r + ' [aria-label="Oberfläche"]'); x.value = 'pflaster'; x.dispatchEvent(new Event('change', { bubbles: true })); }, srow); await pg.waitForTimeout(400);
  ok(await pg.locator(srow + ' [aria-label="Art der Pflästerung"]').count() === 1, 'Schacht: Oberfläche Pflästerung → Art-Feld');
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
