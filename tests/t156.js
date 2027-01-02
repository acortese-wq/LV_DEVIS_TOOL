/* t156: Pflichtangabe im Planungsfokus (30.11.2026)
   - Datensatz mit Kartenobjekt: Klick auf die fehlende Angabe im Reiter «Hinweise» lässt die Karte offen, wählt das Objekt und fokussiert das Feld (z. B. Bezeichnung des Schachts)
   - Datensatz ohne Kartenobjekt: Feld direkt im Hinweis ausfüllen (z. B. Länge Graben), Hinweis verschwindet
   - Feld ohne Gegenstück in den Eigenschaften: Objekt gewählt, Meldung mit «Datensatz öffnen» */
process.env.LVD_LAYOUT_A = '1';
const K = require('./lib/k.js'), { chromium, ok, INDEX, AXE } = K;
const STUB = r => /wmts|wms\.geo|api3|SearchServer|cadastral|3d\.geo|profile\.json|geodienste/.test(r.request().url()) ? r.fulfill({ status: 204 }) : r.fallback();
(async () => {
  const b = await chromium.launch(), errs = [];
  // A: leeres Projekt, Graben ohne Kartenobjekt → Feld im Hinweis
  let pg = await b.newPage({ viewport: { width: 1440, height: 900 } }); pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.addInitScript(() => { if (!localStorage.getItem('t156')) { localStorage.setItem('lvd-layout', 'a'); localStorage.setItem('t156', '1'); } window.__LVD_START_OFF = 1; });
  await pg.route('**/*', STUB); await pg.goto(process.env.LVD_URL || INDEX); await pg.waitForSelector('dialog.kmlya[open] #lyKpi', { timeout: 30000 }); await pg.waitForTimeout(1500);
  await pg.evaluate(() => { window.__LVD.S().recs.graben[0].name = ''; window.__LVD.commit(); }); await pg.waitForTimeout(500); await pg.reload(); await pg.waitForSelector('dialog.kmlya[open] #lyKpi', { timeout: 30000 }); await pg.waitForTimeout(1500);   /* Länge ist keine Pflicht; es fehlt die Bezeichnung */
  await pg.click('[data-lywarn]'); await pg.waitForSelector('#lyP_warn input[data-rqi="graben:0:name"]', { state: 'attached', timeout: 10000 }).catch(() => {});   /* unter Last (Parallel-Lauf) kann der Reiter länger brauchen */
  const inp = pg.locator('#lyP_warn input[data-rqi="graben:0:name"]');
  ok(await inp.count() === 1 && /Bezeichnung/i.test(await pg.textContent('#lyP_warn label.lyrqi')), 'ohne Kartenobjekt: Feld «Bezeichnung» direkt im Hinweis');
  await pg.addScriptTag({ path: AXE }); const ax = await pg.evaluate(() => axe.run('#lyP_warn').then(r => r.violations.map(v => v.id + ' ' + v.nodes[0].target))); ok(ax.length === 0, 'Hinweise ohne axe-Verstösse ' + ax.join('|'));
  await inp.fill('Graben A'); await inp.press('Tab'); await pg.waitForTimeout(1500);
  const r = await pg.evaluate(() => ({ L: window.__LVD.S().recs.graben[0].name, still: !!document.querySelector('#lyP_warn input[data-rqi="graben:0:name"]'), open: !!document.querySelector('dialog.kmlya[open]') }));
  ok(r.L === 'Graben A' && !r.still && r.open, 'eingetippt: Datensatz-Bezeichnung gesetzt, Hinweis weg, Planungsfokus bleibt offen');
  errs.push(...[]); await pg.close();
  // B: Beispielprojekt, Bezeichnung eines Schachts fehlt → Objekt auf der Karte, Feld fokussiert
  pg = await b.newPage({ viewport: { width: 1440, height: 900 } }); pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.addInitScript(() => { if (!localStorage.getItem('t156b')) { localStorage.setItem('lvd-layout', 'classic'); localStorage.setItem('t156b', '1'); } window.__LVD_START_OFF = 1; window.__LVD_DOCK_DEFAULT = 'open'; });
  await pg.route('**/*', STUB); await pg.goto(process.env.LVD_URL || INDEX); await pg.waitForTimeout(1500); await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(800);
  const sid = await pg.evaluate(() => { const S = window.__LVD.S(), p = S.karte.pts.find(x => x.sid && x.mode !== 'abz'), i = S.recs.schacht.findIndex(r => r.uid === p.sid); S.recs.schacht[i].name = ''; p.name = ''; S.tab = 'schacht'; S.idx.schacht = i; window.__LVD.commit(); localStorage.setItem('lvd-layout', 'a'); return { id: p.id, i }; });
  await pg.click('#bLyMap'); await pg.waitForSelector('dialog.kmlya[open] #lyKpi', { timeout: 30000 }); await pg.waitForTimeout(1500);
  await pg.click('[data-lywarn]'); await pg.waitForTimeout(400);
  const bt = pg.locator('#lyP_warn [data-lygof="schacht:' + sid.i + ':name"]'); ok(await bt.count() === 1, 'Hinweis «Schacht · … Bezeichnung» vorhanden');
  await bt.click(); await pg.waitForTimeout(900);
  const f = await pg.evaluate(id => ({ open: !!document.querySelector('dialog.kmlya[open]'), sel: (document.querySelector('#kmObj .kmrow.on') || {}).getAttribute && document.querySelector('#kmObj .kmrow.on').getAttribute('data-rid'), foc: document.activeElement && document.activeElement.getAttribute('aria-label'), row: document.activeElement && document.activeElement.closest('[data-rid]') && document.activeElement.closest('[data-rid]').getAttribute('data-rid'), t: [...document.querySelectorAll('dialog.kmlya .kmtoast')].map(x => x.textContent).pop() }), sid.id);
  ok(f.open && f.row === sid.id && /Name|Bezeichnung/.test(f.foc || '') && /fehlt – hier ergänzen/.test(f.t || ''), 'mit Kartenobjekt: Karte bleibt, Schacht gewählt, Feld «' + f.foc + '» fokussiert (' + f.t + ')');
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
