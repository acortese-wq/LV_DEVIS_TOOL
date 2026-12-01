/* t166: Linie löschen entfernt die zugehörigen Schacht-Vorschläge (Layout A, Karte)
   - Schächte, die nur an der gelöschten Linie hängen (neu, ohne Namen), verschwinden mit; Meldung mit Rückgängig
   - Schächte an einer weiteren Linie, benannte oder bestehende Schächte bleiben
   - Rückgängig stellt Linie und Schächte wieder her */
process.env.LVD_LAYOUT_A = '1';
const K = require('./lib/k.js'), { chromium, ok, INDEX } = K;
const STUB = r => /wmts|wms\.geo|api3|SearchServer|cadastral|3d\.geo|profile\.json|geodienste/.test(r.request().url()) ? r.fulfill({ status: 204 }) : r.fallback();
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.addInitScript(() => { if (!localStorage.getItem('t166')) { localStorage.setItem('lvd-layout', 'classic'); localStorage.setItem('t166', '1'); } window.__LVD_START_OFF = 1; });
  await pg.route('**/*', STUB); await pg.goto(process.env.LVD_URL || INDEX); await pg.waitForTimeout(1500);
  await pg.evaluate(() => localStorage.setItem('lvd-layout', 'a')); await pg.click('#bLyMap'); await pg.waitForSelector('dialog.kmlya[open] #lyKpi .lyk-net', { timeout: 30000 }); await pg.waitForTimeout(1500);
  const X = 2759000, Y = 1191000;
  await pg.evaluate(([X, Y]) => { const M = window.__KM.M(); M.lines.length = 0; M.pts.length = 0;
    M.lines.push({ id: 'lA', pts: [[X, Y], [X + 50, Y]], s: 'pA1', e: 'pA2' }, { id: 'lB', pts: [[X + 50, Y], [X + 90, Y]], s: 'pA2', e: 'pB' }, { id: 'lC', pts: [[X, Y + 40], [X + 60, Y + 40]], s: 'pC1', e: 'pC2' });
    M.pts.push({ id: 'pA1', pt: [X, Y], mode: 'neu', name: '', typ: 'K55' }, { id: 'pA2', pt: [X + 50, Y], mode: 'neu', name: '', typ: 'K55' }, { id: 'pB', pt: [X + 90, Y], mode: 'neu', name: '', typ: 'K55' },
      { id: 'pC1', pt: [X, Y + 40], mode: 'neu', name: '', typ: 'K55' }, { id: 'pC2', pt: [X + 60, Y + 40], mode: 'neu', name: 'Mein Schacht', typ: 'K55' });
    }, [X, Y]); await pg.evaluate(() => window.__KM.select('lA')); await pg.evaluate(() => document.querySelector('#kmMap').focus());
  await pg.evaluate(() => { document.querySelector('[data-k=medit]').click(); document.querySelector('#kmMap').focus(); }); await pg.waitForTimeout(300);
  const ids = () => pg.evaluate(() => ({ l: window.__KM.M().lines.map(l => l.id).join(','), p: window.__KM.M().pts.map(p => p.id).join(',') }));
  await pg.keyboard.press('Delete'); await pg.waitForTimeout(500);
  let s = await ids(); ok(s.l === 'lB,lC', 'Linie A gelöscht: ' + s.l);
  ok(s.p === 'pA2,pB,pC1,pC2', 'nur Schacht pA1 (hing nur an Linie A) verschwindet, pA2 bleibt an Linie B: ' + s.p);
  ok(/zugehörige Schächte mit entfernt/.test(await pg.evaluate(() => [...document.querySelectorAll('dialog.kmlya .kmtoast')].map(t => t.textContent).join('|'))), 'Meldung nennt die entfernten Schächte');
  await pg.evaluate(() => { window.__KM.select('lC'); document.querySelector('#kmMap').focus(); }); await pg.keyboard.press('Delete'); await pg.waitForTimeout(500);
  s = await ids(); ok(s.p === 'pA2,pB,pC2', 'Linie C: Schacht ohne Namen entfällt, benannter «Mein Schacht» bleibt: ' + s.p);
  await pg.keyboard.press('Control+z'); await pg.waitForTimeout(500); s = await ids(); ok(s.l === 'lB,lC' && s.p === 'pA2,pB,pC1,pC2', 'Rückgängig stellt Linie C und Schacht wieder her');
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
