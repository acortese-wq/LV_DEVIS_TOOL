/* t154: Fang in beide Richtungen + Verbinden vereinfacht (30.11.2026), Layout A, Modus Bearbeiten
   - Linienende auf Schacht ziehen → hängt automatisch an (Ende in der Schachtmitte), Meldung mit Rückgängig; wieder herausziehen → gelöst
   - Zwischenpunkt auf Schacht → Linie am Schacht geteilt, beide Teile angeschlossen
   - Linienende auf fremde Linie (Mitte) → Abzweigung (T): Knoten eingefügt, Rückfrage zur Abzweigung
   - Linienende auf Gebäudeeinführung → angeschlossen
   - Schacht auf ein freies Linienende ziehen → hängt beim Ablegen an (Schacht → Linie)
   - ganze Linie verschieben: Enden an Schächten bleiben stehen, nur Zwischenpunkte wandern
   - Eigenschaften: Vorschlag «Ende an «Schacht …» anschliessen (3.0 m)» – ein Klick verbindet; axe ohne Verstösse */
process.env.LVD_LAYOUT_A = '1';
const K = require('./lib/k.js'), { chromium, ok, INDEX, AXE } = K;
const STUB = r => /wmts|wms\.geo|api3|SearchServer|cadastral|3d\.geo|profile\.json|geodienste/.test(r.request().url()) ? r.fulfill({ status: 204 }) : r.fallback();
const E0 = 2761000, N0 = 1192000;
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1600, height: 1000 } }), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.addInitScript(() => { if (!localStorage.getItem('t154')) { localStorage.setItem('lvd-layout', 'classic'); localStorage.setItem('t154', '1'); localStorage.setItem('lvd-km-eop', 'pt'); localStorage.setItem('lvd-ly-dock', '{"t":"kost","c":true}'); localStorage.setItem('lvd-ribbon', '{"t":"an","m":true}'); } window.__LVD_START_OFF = 1; });
  await pg.route('**/*', STUB); await pg.goto(process.env.LVD_URL || INDEX); await pg.waitForTimeout(1500); await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(800);
  await pg.evaluate(() => localStorage.setItem('lvd-layout', 'a')); await pg.click('#bLyMap'); await pg.waitForSelector('dialog.kmlya[open] #lyKpi .lyk-net', { timeout: 30000 }); await pg.waitForTimeout(1200);
  await pg.evaluate(([E0, N0]) => {
    const M = window.__KM.M(), cfg = () => ({ rt: { 55: 1 }, art: 'kies', fl: '', T: '', B: '' }), Ln = (id, pts, o) => Object.assign({ id, pts: pts.map(p => [E0 + p[0], N0 + p[1]]), rid: null, cfg: cfg() }, o || {}), P = (id, x, y) => ({ id, pt: [E0 + x, N0 + y], sid: null, typ: 'KES150', name: '', fl: '', mode: 'neu' });
    M.pts.push(P('tP1', 30, 0), P('tP2', 30, 16), P('tP3', 95, 40), P('tP4', 0, 60), P('tP5', 40, 60), P('tP6', 23, 80));
    M.geb.push({ id: 'tG1', pt: [E0 + 70, N0], sid: null, name: '', cm: '', abd: 'keine' });
    M.lines.push(Ln('tA', [[0, 0], [20, 0]]), Ln('tB', [[0, 10], [30, 10], [60, 10]]), Ln('tC', [[0, 30], [60, 30]]), Ln('tD', [[30, 45], [30, 38]]), Ln('tE', [[50, 0], [66, 0]]), Ln('tF', [[70, 30], [95, 30]]),
      Ln('tG', [[0, 60], [20, 60], [40, 60]], { s: 'tP4', e: 'tP5' }), Ln('tH', [[0, 80], [20, 80]]));
    window.__KM.map().setView(KARTE.toWGS(E0 + 48, N0 + 40), 19, { animate: false }); window.__LYREF();
  }, [E0, N0]);
  await pg.click('#kmToolsBody [data-k=medit]'); await pg.waitForTimeout(300); const eo = pg.locator('#kmEop [data-eop=pt]'); if (await eo.isVisible()) await eo.click(); await pg.waitForTimeout(300);
  const px = (x, y) => pg.evaluate(([x, y]) => { const m = window.__KM.map(), p = m.latLngToContainerPoint(KARTE.toWGS(x, y)), r = m.getContainer().getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; }, [E0 + x, N0 + y]);
  const drag = async (a, z) => { const A = await px(a[0], a[1]), Z = await px(z[0], z[1]); await pg.mouse.move(A.x, A.y); await pg.mouse.down(); for (let i = 1; i <= 8; i++) await pg.mouse.move(A.x + (Z.x - A.x) * i / 8, A.y + (Z.y - A.y) * i / 8); await pg.mouse.up(); await pg.waitForTimeout(500); };
  const selL = async (id, x, y) => { await pg.evaluate(() => { const a = document.querySelector('#kmAsk'); if (a) a.hidden = true; }); const p = await px(x, y); await pg.mouse.click(p.x, p.y); await pg.waitForTimeout(400); return pg.evaluate(id => { const f = window.__KM.M().lines.find(l => l.id === id); return !!f; }, id); };
  const L = id => pg.evaluate(id => { const l = window.__KM.M().lines.find(l => l.id === id); return l ? JSON.parse(JSON.stringify(l)) : null; }, id);
  const toast = () => pg.evaluate(() => { const t = [...document.querySelectorAll('dialog.kmlya .kmtoast')]; return t.length ? t[t.length - 1].textContent : ''; });
  const near = (p, x, y, t) => p && Math.abs(p[0] - (E0 + x)) < (t || 0.02) && Math.abs(p[1] - (N0 + y)) < (t || 0.02);   /* frei gezogene Punkte: Bildpunkt-Rundung (Zoom 19 ≈ 0.2 m/px) */
  // 1 Linienende → Schacht
  await selL('tA', 10, 0); await drag([20, 0], [29.6, 0.2]); let l = await L('tA');
  ok(l.e === 'tP1' && near(l.pts[1], 30, 0) && /Linienende an «Schacht \d+» angehängt/.test(await toast()), 'Linienende auf Schacht gezogen → angehängt, Ende in der Schachtmitte (' + await toast() + ')');
  // 2 herausziehen → gelöst
  await selL('tA', 10, 0); await drag([30, 0], [22, 0]); l = await L('tA');
  ok(!l.e && near(l.pts[1], 22, 0, 0.6) && /gelöst/.test(await toast()), 'aus dem Umriss gezogen → Verbindung gelöst');
  // 3 Zwischenpunkt → Schacht teilt
  await selL('tB', 15, 10); await drag([30, 10], [30.3, 15.8]); const nB = await pg.evaluate(() => window.__KM.M().lines.filter(l => l.id === 'tB' || l.s === 'tP2').map(l => l.id + ':' + l.s + '>' + l.e));
  l = await L('tB'); ok(l.e === 'tP2' && l.pts.length === 2 && nB.length === 2 && /geteilt/.test(await toast()), 'Zwischenpunkt auf Schacht → Linie geteilt und angeschlossen (' + nB.join(', ') + ')');
  // 4 Linienende → fremde Linie (T)
  await selL('tD', 30, 42); await drag([30, 38], [30.1, 30.4]); l = await L('tD'); const lc = await L('tC');
  const ask = await pg.evaluate(() => { const a = document.querySelector('#kmAsk'); return a && !a.hidden ? a.textContent : ''; });
  ok(l.to === 'tC' && near(l.pts[1], 30.1, 30, 0.6) && Math.abs(l.pts[1][1] - (N0 + 30)) < 0.001 && lc.pts.length === 3 && Math.abs(lc.pts[1][1] - (N0 + 30)) < 0.001 && /Abzweig|abzweig/i.test(ask), 'Linienende auf Linie → Abzweigung (T): Knoten exakt auf der Linie eingefügt, Rückfrage «' + ask.slice(0, 50) + '»');
  // 5 Linienende → Gebäudeeinführung
  await selL('tE', 58, 0); await drag([66, 0], [69.4, 0.3]); l = await L('tE'); const g = await pg.evaluate(() => window.__KM.M().geb.find(x => x.id === 'tG1'));
  ok(l.gid === 'tG1' && g.lid === 'tE' && near(l.pts[1], 70, 0), 'Linienende an Gebäudeeinführung → angeschlossen');
  // 6 Schacht → freies Linienende
  await pg.evaluate(() => { const a = document.querySelector('#kmAsk'); if (a) a.hidden = true; window.__KM.map().closePopup(); });
  await drag([95, 40], [95.2, 30.3]); l = await L('tF');
  const p3 = await pg.evaluate(() => window.__KM.M().pts.find(p => p.id === 'tP3').pt); ok(l.e === 'tP3' && near(l.pts[1], 95.2, 30.3, 0.6) && l.pts[1][0] === p3[0] && l.pts[1][1] === p3[1], 'Schacht auf Linienende abgelegt → Linie hängt an (' + await toast() + ')');
  // 7 ganze Linie verschieben
  await selL('tG', 10, 60); await pg.click('#kmEop [data-eop=line]'); await pg.waitForTimeout(300);
  await drag([14, 60], [14, 64]); l = await L('tG');
  ok(near(l.pts[0], 0, 60) && near(l.pts[2], 40, 60) && near(l.pts[1], 20, 64, 0.6) && l.pts.length === 3 && l.s === 'tP4' && l.e === 'tP5', 'ganze Linie verschoben: Enden bleiben an den Schächten, Zwischenpunkt wandert');
  await pg.click('#kmEop [data-eop=pt]'); await pg.waitForTimeout(200);
  // 8 Vorschlag im Eigenschaftenfeld
  await selL('tH', 10, 80); await pg.waitForTimeout(300);
  const bt = pg.locator('.kmcsug button[data-cs="1:pt"]').first();
  ok(await bt.count() === 1 && /Ende an «Schacht \d+» anschliessen \(3(\.0)? m\)/.test(await bt.textContent()), 'Eigenschaften: Vorschlag «' + (await bt.count() ? await bt.textContent() : '–') + '»');
  await pg.addScriptTag({ path: AXE }); const ax = await pg.evaluate(() => axe.run('.kmcsug').then(r => r.violations.map(v => v.id + ' ' + v.nodes[0].target)));
  ok(ax.length === 0, 'Vorschläge ohne axe-Verstösse ' + ax.join('|'));
  await bt.click(); await pg.waitForTimeout(400); l = await L('tH'); ok(l.e === 'tP6' && near(l.pts[1], 23, 80), 'ein Klick verbindet (Ende in der Schachtmitte)');
  await pg.click('#kmToolsBody [data-k=undo]'); await pg.waitForTimeout(300); l = await L('tH'); ok(!l.e && near(l.pts[1], 20, 80), 'Rückgängig stellt den Zustand wieder her');
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
