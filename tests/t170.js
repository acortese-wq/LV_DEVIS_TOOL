/* t170: Fehler und Hinweise direkt im Plan (Layout A, Karte)
   - rotes Zeichen «!» an einem KS mit K100 (Kombination geht nicht), gelbes «?» am freien Leitungsende («hier fehlt ein Schacht?»)
   - Klick auf das Zeichen wählt das Objekt und nennt den Grund; Schalter «Fehler und Hinweise im Plan anzeigen» blendet alle aus
   - angeschlossene Enden (Schacht, Gebäude) lösen keinen Hinweis aus */
process.env.LVD_LAYOUT_A = '1';
const K = require('./lib/k.js'), { chromium, ok, INDEX } = K;
const STUB = r => /wmts|wms\.geo|api3|SearchServer|cadastral|3d\.geo|profile\.json|geodienste/.test(r.request().url()) ? r.fulfill({ status: 204 }) : r.fallback();
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.addInitScript(() => { if (!localStorage.getItem('t170')) { localStorage.setItem('lvd-layout', 'classic'); localStorage.setItem('t170', '1'); } window.__LVD_START_OFF = 1; });
  await pg.route('**/*', STUB); await pg.goto(process.env.LVD_URL || INDEX); await pg.waitForTimeout(1500);
  await pg.evaluate(() => localStorage.setItem('lvd-layout', 'a')); await pg.click('#bLyMap'); await pg.waitForSelector('dialog.kmlya[open] #lyKpi .lyk-net', { timeout: 30000 }); await pg.waitForTimeout(1500);
  const X = 2759000, Y = 1191000;
  await pg.evaluate(([X, Y]) => { const M = window.__KM.M(); M.lines.length = 0; M.pts.length = 0; M.geb.length = 0;
    M.lines.push({ id: 'l1', pts: [[X, Y], [X + 40, Y]], s: 'p1', cfg: { rt: { '100': 1 }, art: 'kies', fl: '', T: '', B: '' } }, { id: 'l2', pts: [[X, Y + 30], [X + 40, Y + 30]], s: 'p2', e: 'p3', cfg: { rt: { '55': 1 }, art: 'kies', fl: '', T: '', B: '' } });
    M.pts.push({ id: 'p1', pt: [X, Y], mode: 'neu', name: '', typ: 'KS80' }, { id: 'p2', pt: [X, Y + 30], mode: 'neu', name: '', typ: 'KES150' }, { id: 'p3', pt: [X + 40, Y + 30], mode: 'neu', name: '', typ: 'KES150' });
    window.__KM.select('l1'); }, [X, Y]);
  await pg.waitForTimeout(700);
  const r = await pg.evaluate(() => [...document.querySelectorAll('dialog.kmlya .kmrcb')].map(e => e.className.replace('kmrcb ', '').replace(/ leaflet.*/, '') + ':' + (e.getAttribute('title') || e.getAttribute('alt') || '')));
  ok(r.some(s => /r:Schacht 1/.test(s)) && r.some(s => /y:Linie 1: Ende ohne Schacht/.test(s)), 'rotes Zeichen (KS mit K100) und gelbes Zeichen (freies Ende) im Plan: ' + r.join(' | ').slice(0, 220));
  ok(r.filter(s => /Linie 2/.test(s)).length === 0, 'nur das freie Ende von Linie 1 wird gemeldet, Linie 2 (beide Enden an Schächten) nicht');
  await pg.evaluate(() => document.querySelector('dialog.kmlya .kmrcb.r').dispatchEvent(new MouseEvent('click', { bubbles: true }))); await pg.waitForTimeout(400);
  ok(/KS|K100|100/.test(await pg.evaluate(() => [...document.querySelectorAll('dialog.kmlya .kmtoast')].map(t => t.textContent).join('|'))), 'Klick nennt den Grund');
  await pg.evaluate(() => { const c = document.querySelector('dialog.kmlya [data-rcmap]'); c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); }); await pg.waitForTimeout(400);
  ok(await pg.locator('dialog.kmlya .kmrcb').count() === 0, 'Schalter blendet die Zeichen aus');
  await pg.evaluate(() => { const c = document.querySelector('dialog.kmlya [data-rcmap]'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); }); await pg.waitForTimeout(400); ok(await pg.locator('dialog.kmlya .kmrcb').count() >= 2, 'und wieder ein');
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
