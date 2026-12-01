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
  /* Ort: Zeichen steht am Fehler, nicht in der Linienmitte */
  await pg.evaluate(([X, Y]) => { const M = window.__KM.M(); M.lines.push({ id: 'l3', pts: [[X, Y + 60], [X + 30, Y + 60], [X + 30, Y + 90]], cfg: { rt: { '100': 1 }, art: 'kies', fl: '', T: '', B: '' } }); window.__KM.select('l3'); }, [X, Y]); await pg.waitForTimeout(700);
  await pg.evaluate(([X, Y]) => { window.__KM.map().setView(KARTE.toWGS(X + 15, Y + 45), 19, { animate: false }); }, [X, Y]); await pg.waitForTimeout(500);
  const pos = await pg.evaluate(([X, Y]) => { const m = window.__KM.map(), cr = m.getContainer().getBoundingClientRect(), P = q => { const p = m.latLngToContainerPoint(KARTE.toWGS(q[0], q[1])); return [cr.left + p.x, cr.top + p.y]; };
    const ic = [...document.querySelectorAll('dialog.kmlya .kmrcb')].map(e => { const r = e.getBoundingClientRect(); return { t: e.getAttribute('title') || '', c: [r.left + r.width / 2, r.top + r.height / 2] }; }), d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const bend = P([X, Y + 60]), mid = P([X + 15, Y + 75]), free = P([X + 40, Y]);
    return { dbg: JSON.stringify(ic.map(i => [i.t.slice(0, 22), Math.round(i.c[0]), Math.round(i.c[1])])) + JSON.stringify([bend, mid, free].map(p => p.map(Math.round))), bend: ic.some(i => /Linie 3: Anfang ohne Schacht/.test(i.t) && d(i.c, [bend[0], bend[1] - 20]) < 9), mid: ic.some(i => d(i.c, [mid[0], mid[1] - 20]) < 9), free: ic.some(i => /Ende ohne Schacht/.test(i.t) && d(i.c, [free[0], free[1] - 20]) < 9) }; }, [X, Y]);
  ok(pos.bend && !pos.mid, 'Linie 3: Zeichen «Anfang ohne Schacht» steht mit der Spitze am Linienanfang (nicht in der Linienmitte)'); ok(pos.free, 'freies Ende: Zeichen steht mit der Spitze am Leitungsende');
  await pg.evaluate(() => document.querySelector('dialog.kmlya .kmrcb.r').dispatchEvent(new MouseEvent('click', { bubbles: true }))); await pg.waitForTimeout(400);
  ok(/KS|K100|100/.test(await pg.evaluate(() => [...document.querySelectorAll('dialog.kmlya .kmtoast')].map(t => t.textContent).join('|'))), 'Klick nennt den Grund');
  await pg.evaluate(() => { const c = document.querySelector('dialog.kmlya [data-rcmap]'); c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); }); await pg.waitForTimeout(400);
  ok(await pg.locator('dialog.kmlya .kmrcb').count() === 0, 'Schalter blendet die Zeichen aus');
  await pg.evaluate(() => { const c = document.querySelector('dialog.kmlya [data-rcmap]'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); }); await pg.waitForTimeout(400); ok(await pg.locator('dialog.kmlya .kmrcb').count() >= 2, 'und wieder ein');
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
