/* t159: Mehrfachauswahl wie CAD + Verbinden mehrerer Linien (30.11.2026), Layout A
   - Umschalt-Klick fügt hinzu, Strg-Klick entfernt – auch mit aktivem Werkzeug «Linie zeichnen» (ohne offene Linie wird dabei nichts gezeichnet)
   - Auswahl-Leiste «Verbinden (3)», Taste J, Rechtsklick «Gewählte Linien verbinden (3)»
   - Reihenfolge über die nächsten Enden (Auswahl in beliebiger Reihenfolge, Linien teils umgekehrt); gleiche Eigenschaften → eine Linie,
     andere Oberfläche → Kette (getrennt, Enden zusammengeführt); Lücke > 5 m → Meldung; ein Rückgängig-Schritt */
process.env.LVD_LAYOUT_A = '1';
const K = require('./lib/k.js'), { chromium, ok, INDEX } = K;
const STUB = r => /wmts|wms\.geo|api3|SearchServer|cadastral|3d\.geo|profile\.json|geodienste/.test(r.request().url()) ? r.fulfill({ status: 204 }) : r.fallback();
const E0 = 2761000, N0 = 1192000;
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1600, height: 1000 } }), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.addInitScript(() => { if (!localStorage.getItem('t159')) { localStorage.setItem('lvd-layout', 'a'); localStorage.setItem('t159', '1'); localStorage.setItem('lvd-ly-dock', '{"t":"kost","c":true}'); localStorage.setItem('lvd-ribbon', '{"t":"an","m":true}'); } window.__LVD_START_OFF = 1; });
  await pg.route('**/*', STUB); await pg.goto(process.env.LVD_URL || INDEX); await pg.waitForSelector('dialog.kmlya[open] #lyKpi', { timeout: 30000 }); await pg.waitForTimeout(1200);
  const setup = () => pg.evaluate(([E0, N0]) => { const M = window.__KM.M(); M.lines.length = 0; M.pts.length = 0; const cfg = fl => ({ rt: { 55: 2 }, art: 'kies', fl, T: '', B: '' }), Ln = (id, pts, fl) => ({ id, pts: pts.map(p => [E0 + p[0], N0 + p[1]]), rid: null, cfg: cfg(fl) });
    M.lines.push(Ln('j1', [[0, 0], [20, 0]], 'belag'), Ln('j2', [[40, 0], [20.6, 0]], 'belag'), Ln('j3', [[40.3, 0.2], [60, 0]], 'wiese'), Ln('j4', [[90, 0], [110, 0]], 'belag'));
    window.__KM.map().setView(KARTE.toWGS(E0 + 50, N0), 19, { animate: false }); window.__LYREF(); }, [E0, N0]);
  await setup();
  const px = (x, y) => pg.evaluate(([x, y]) => { const m = window.__KM.map(), p = m.latLngToContainerPoint(KARTE.toWGS(x, y)), r = m.getContainer().getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; }, [E0 + x, N0 + y]);
  const clk = async (x, y, mod) => { const p = await px(x, y); if (mod) await pg.keyboard.down(mod); await pg.mouse.click(p.x, p.y); if (mod) await pg.keyboard.up(mod); await pg.waitForTimeout(350); };
  const selN = () => pg.evaluate(() => [...document.querySelectorAll('#kmObj .kmrow')].length && (document.querySelector('#kmMsN') || {}).textContent);
  const ids = () => pg.evaluate(() => { const L = window.__KM.M().lines; return L.map(l => l.id + ':' + l.pts.length + (l.nx ? '>' + l.nx : '')).join(' '); });
  // Auswahl mit aktivem Werkzeug «Linie zeichnen»
  await pg.click('#kmToolsBody [data-k=mline]'); await pg.waitForTimeout(200);
  await clk(50, 0, 'Shift'); await clk(10, 0, 'Shift'); await clk(30, 0, 'Shift'); await clk(100, 0, 'Shift');
  let n = await pg.evaluate(() => (document.querySelector('#kmMsN') || {}).textContent || ''), nl = await pg.evaluate(() => window.__KM.M().lines.length);
  ok(/4/.test(n) && nl === 4, 'Umschalt-Klick fügt hinzu (auch mit «Linie zeichnen» aktiv, nichts gezeichnet): ' + n);
  await clk(100, 0, 'Control'); n = await pg.evaluate(() => (document.querySelector('#kmMsN') || {}).textContent || '');
  const jb = pg.locator('#kmMsb [data-ms=join]');
  ok(/3/.test(n) && /Verbinden \(3\)/.test(await jb.textContent()) && await jb.isEnabled(), 'Strg-Klick entfernt; Leiste «' + (await jb.textContent()) + '»');
  // Rechtsklick
  const p0 = await px(10, 0); await pg.mouse.click(p0.x, p0.y, { button: 'right' }); await pg.waitForTimeout(350);
  ok(await pg.evaluate(() => [...document.querySelectorAll('#kmCtx button')].some(x => /Gewählte Linien verbinden \(3\)/.test(x.textContent))), 'Rechtsklick: «Gewählte Linien verbinden (3)»');
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
  // J
  await pg.locator('#kmMap').focus(); await pg.keyboard.press('j'); await pg.waitForTimeout(500);
  const r = await pg.evaluate(([E0, N0]) => { const L = window.__KM.M().lines, R = p => [Math.round((p[0] - E0) * 10) / 10, Math.round((p[1] - N0) * 10) / 10], w = L.find(l => l.id === 'j3'), m = L.find(l => l.id !== 'j3' && l.id !== 'j4');
    const xs = m ? m.pts.map(p => R(p)[0]) : [], lk = m && w && ((m.nx === 'j3' && w.pv === m.id) || (w.nx === m.id && m.pv === 'j3')), jn = m && w && [m.pts[0], m.pts[m.pts.length - 1]].some(q => [w.pts[0], w.pts[w.pts.length - 1]].some(z => z[0] === q[0] && z[1] === q[1]));
    return { n: L.length, span: xs.length ? [Math.min(...xs), Math.max(...xs)] : null, lk, jn, t: [...document.querySelectorAll('dialog.kmlya .kmtoast')].map(x => x.textContent).pop() }; }, [E0, N0]);
  ok(r.n === 3 && r.span && r.span[0] === 0 && r.span[1] >= 40 && r.span[1] <= 40.5 && r.lk && r.jn, 'J: j1+j2 (gleiche Eigenschaften, eine davon umgekehrt) zu einer Linie 0–40 m (Lücke 0.4 m überbrückt); j3 (Wiese) als Kette verbunden, Enden zusammengeführt');
  ok(/3 Linien verbunden: 1× zu einer Linie zusammengefügt, 1× als Kette/.test(r.t || ''), 'Meldung: ' + r.t);
  await pg.click('#kmToolsBody [data-k=undo]'); await pg.waitForTimeout(400);
  ok(await pg.evaluate(() => window.__KM.M().lines.length) === 4, 'ein Rückgängig-Schritt stellt alle 4 Linien wieder her (' + await ids() + ')');
  // Lücke > 5 m
  if (await pg.getAttribute('#kmToolsBody [data-k=mline]', 'aria-pressed') === 'true') { await pg.click('#kmToolsBody [data-k=mline]'); await pg.waitForTimeout(200); }
  await clk(10, 0); await clk(100, 0, 'Shift'); await pg.click('#kmMsb [data-ms=join]'); await pg.waitForTimeout(400);
  ok(/keine Kette/.test(await pg.evaluate(() => [...document.querySelectorAll('dialog.kmlya .kmtoast')].map(x => x.textContent).pop() || '')) && await pg.evaluate(() => window.__KM.M().lines.length) === 4, 'Lücke > 5 m: Meldung, nichts verändert');
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
