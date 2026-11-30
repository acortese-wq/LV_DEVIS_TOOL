/* t153: Pinsel (30.11.2026) – Eigenschaften von einem Objekt auf gleichartige Objekte übertragen (Layout A)
   - Werkzeug «Pinsel» in der Werkzeugspalte (Gruppe Auswahl), bleibt aktiv: Quelle anklicken, dann beliebig viele Ziele; Esc oder «Fertig» beendet
   - Linien: Rohre / Graben / Oberfläche wählbar (Wahl nur im Browser, lvd-km-paint); Geometrie, Name, Bögen und Verknüpfungen bleiben
   - Schacht → Schacht (Typ, Art …), Werkloch → Werkloch; andere Art: Meldung, keine Änderung
   - jede Übertragung einzeln rückgängig; Kosten folgen den neuen Eigenschaften; axe ohne Verstösse */
process.env.LVD_LAYOUT_A = '1';
const K = require('./lib/k.js'), { chromium, ok, INDEX, AXE } = K;
const STUB = r => /wmts|wms\.geo|api3|SearchServer|cadastral|3d\.geo|profile\.json|geodienste/.test(r.request().url()) ? r.fulfill({ status: 204 }) : r.fallback();
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.addInitScript(() => { if (!localStorage.getItem('t153')) { localStorage.setItem('lvd-layout', 'classic'); localStorage.setItem('t153', '1'); } window.__LVD_START_OFF = 1; });
  await pg.route('**/*', STUB); await pg.goto(process.env.LVD_URL || INDEX); await pg.waitForTimeout(1500); await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(800);
  await pg.evaluate(() => localStorage.setItem('lvd-layout', 'a')); await pg.click('#bLyMap'); await pg.waitForSelector('dialog.kmlya[open] #lyKpi .lyk-net', { timeout: 30000 }); await pg.waitForTimeout(1500);
  const at = (arr, i, mid) => pg.evaluate(([arr, i, mid]) => { const o = window.__KM.M()[arr][i], a = o.pts ? o.pts[0] : o.pt, c = o.pts ? o.pts[1] : o.pt, q = mid ? [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2] : a, m = window.__KM.map(), p = m.latLngToContainerPoint(KARTE.toWGS(q[0], q[1])), r = m.getContainer().getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; }, [arr, i, mid]);
  const clk = async (arr, i) => { const p = await at(arr, i, arr === 'lines'); await pg.mouse.click(p.x, p.y); await pg.waitForTimeout(450); };
  const L = () => pg.evaluate(() => window.__KM.M().lines.map(l => { const c = KARTE.cfgOf(l); return { rt: JSON.stringify(c.rt), art: c.art, fl: c.fl, T: c.T, n: l.pts.length, s: l.s, e: l.e }; }));
  const toast = () => pg.evaluate(() => { const t = [...document.querySelectorAll('dialog.kmlya .kmtoast')]; return t.length ? t[t.length - 1].textContent : ''; });
  const net = () => pg.evaluate(() => (document.querySelector('#lyKpi .lyk-net b') || {}).textContent || '');
  const btn = pg.locator('#kmToolsBody [data-k=mpaint]');
  ok(await btn.count() === 1 && await pg.evaluate(() => document.querySelector('#kmToolsBody [data-k=mpaint]').closest('[role=group]').getAttribute('aria-label')) === 'Auswahl', 'Werkzeug «Pinsel» in der Gruppe «Auswahl»');
  const l0 = await L(), n0 = await net();
  await btn.click(); await pg.waitForTimeout(300);
  ok(await btn.getAttribute('aria-pressed') === 'true' && /Quelle anklicken/.test(await pg.textContent('#kmPaint')) && /Pinsel: Objekt anklicken/.test(await pg.textContent('#kmHelp')), 'Pinsel aktiv: Leiste «Quelle anklicken», Hilfetext');
  await clk('lines', 0);
  ok(/Quelle: Linie 1/.test(await pg.textContent('#kmPaint')) && /Eigenschaften von «Linie 1» aufgenommen/.test(await toast()), 'Quelle Linie 1 aufgenommen, Leiste zeigt Rohre/Graben/Oberfläche');
  await clk('lines', 1); let l1 = await L();
  ok(l1[1].fl === l0[0].fl && l1[1].rt === l0[0].rt && l1[1].art === l0[0].art && l1[1].n === l0[1].n && l1[1].s === l0[1].s && l1[1].e === l0[1].e, 'Linie 2 übernimmt Rohre/Graben/Oberfläche (' + l0[1].fl + ' → ' + l1[1].fl + '), Geometrie und Anschlüsse bleiben');
  ok(/«Linie 2» übernimmt die Eigenschaften von «Linie 1»/.test(await toast()), 'Meldung mit Rückgängig');
  ok(await pg.evaluate(() => /\(\d+\)/.test((document.querySelector('[data-k=apply]') || {}).textContent || '')), '«In Datensätze übernehmen» zeigt die Änderung an');
  // Pinsel bleibt aktiv: drittes Ziel nur Oberfläche
  await pg.uncheck('#kmPaint [data-pac=r]'); await pg.uncheck('#kmPaint [data-pac=g]');
  await clk('lines', 3); let l2 = await L();
  ok(l2[3].fl === l0[0].fl && l2[3].rt === l0[3].rt && l2[3].art === l0[3].art, 'bleibt aktiv; nur «Oberfläche» angekreuzt → Linie 4 nur Oberfläche, Rohre bleiben ' + l2[3].rt);
  ok(await pg.evaluate(() => localStorage.getItem('lvd-km-paint')) === '{"r":0,"g":0,"f":1}' && !/lvd-km-paint|"r":0/.test(await pg.evaluate(() => JSON.stringify(window.__LVD.S()))), 'Wahl nur im Browser gespeichert');
  await pg.check('#kmPaint [data-pac=r]'); await pg.check('#kmPaint [data-pac=g]');
  // andere Art
  const p0 = await pg.evaluate(() => JSON.stringify(window.__KM.M().pts));
  await clk('pts', 1); ok(/Nur gleichartige Objekte: Quelle ist eine Linie, angeklickt ist ein Schacht/.test(await toast()) && await pg.evaluate(() => JSON.stringify(window.__KM.M().pts)) === p0, 'Schacht mit Linien-Quelle: Meldung, keine Änderung');
  // Rückgängig: letzte Übertragung
  await pg.keyboard.press('Control+z'); await pg.waitForTimeout(400); l2 = await L(); ok(l2[3].fl === l0[3].fl && l2[1].fl === l0[0].fl, 'Strg+Z macht nur die letzte Übertragung rückgängig');
  // Schacht → Schacht
  await pg.click('#kmPaint [data-pa=new]'); await pg.waitForTimeout(300); ok(/Quelle anklicken/.test(await pg.textContent('#kmPaint')), '«Neue Quelle» setzt zurück');
  const sh = await pg.evaluate(() => window.__KM.M().pts.map((p, i) => i + ':' + p.mode + ':' + p.typ));
  const ix = await pg.evaluate(() => { const P = window.__KM.M().pts, a = P.findIndex(p => p.mode !== 'abz' && p.typ), c = P.findIndex((p, i) => i !== a && p.mode !== 'abz' && p.typ !== P[a].typ); return [a, c]; });
  if (ix[1] >= 0) {
    await clk('pts', ix[0]); await clk('pts', ix[1]);
    const t = await pg.evaluate(ix => { const P = window.__KM.M().pts; return { a: P[ix[0]], c: P[ix[1]] }; }, ix);
    ok(t.c.typ === t.a.typ && (t.c.mode || 'neu') === (t.a.mode || 'neu') && t.c.name !== t.a.name, 'Schacht → Schacht: Typ ' + t.a.typ + ' übernommen, Name bleibt (' + sh.join(' ') + ')');
  } else ok(false, 'Beispielprojekt hat zwei Schächte mit verschiedenem Typ');
  await pg.addScriptTag({ path: AXE }); const ax = await pg.evaluate(() => axe.run('#kmPaint').then(r => r.violations.map(v => v.id + ' ' + v.nodes[0].target)));
  ok(ax.length === 0, 'Pinsel-Leiste ohne axe-Verstösse ' + ax.join('|'));
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
  ok(await btn.getAttribute('aria-pressed') === 'false' && await pg.evaluate(() => document.querySelector('#kmPaint').hidden) && await pg.locator('dialog.kmlya[open]').count() === 1, 'Esc beendet den Pinsel, Arbeitsplatz bleibt offen');
  await pg.click('[data-k=apply]'); await pg.waitForTimeout(2500); const n1 = await net(); ok(n1 && n1 !== n0, 'nach «Übernehmen» folgen die Kosten (' + n0 + ' → ' + n1 + ')');
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
