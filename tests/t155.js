/* t155: DXF-Lage exakt (30.11.2026)
   - LV95 → WGS84 streng (swisstopo-Formeln, Bessel + 3-Parameter-Verschiebung): Abweichung zu swisstopo REFRAME < 2 cm (Referenzwerte unten am 30.11.2026 bei REFRAME abgefragt),
     vorher Näherungsformel 0.3 m (Bern/Chur) bis 2.3 m (Genf); Rückweg auf 1 mm
   - LV03-DXF: exakte Umrechnung über REFRAME (hier nachgebildet: +0.84 / −0.32 m wie in Chur), Hinweis im Importfenster «Lage um bis 0.90 m korrigiert»
   - REFRAME nicht erreichbar: Näherung wie bisher, Warnhinweis, im Ebenen-Fenster «LV03 (Näherung)» + Knopf «LV03 exakt umrechnen»; später: übernommene Objekte auf Rückfrage mitverschieben
   - LV95-DXF: keine Anfrage an swisstopo */
process.env.LVD_LAYOUT_A = '1';
const K = require('./lib/k.js'), { chromium, ok, INDEX } = K;
const REF = [[2700000, 1100000, 46.04413033869967, 8.730497075536219], [2500000, 1118000, 46.20600709153606, 6.142954250133073]];
const DXF = (x, y) => ['0', 'SECTION', '2', 'ENTITIES', '0', 'LINE', '8', 'LEITUNG', '10', x, '20', y, '30', '0', '11', x + 40, '21', y, '31', '0', '0', 'LINE', '8', 'LEITUNG', '10', x + 40, '20', y, '30', '0', '11', x + 40, '21', y + 30, '31', '0', '0', 'ENDSEC', '0', 'EOF'].join('\n');
(async () => {
  const b = await chromium.launch(), errs = []; let refOk = true, refCalls = 0;
  const pg = await b.newPage({ viewport: { width: 1440, height: 900 } }); pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.addInitScript(() => { if (!localStorage.getItem('t155')) { localStorage.setItem('lvd-layout', 'a'); localStorage.setItem('t155', '1'); } window.__LVD_START_OFF = 1; });
  await pg.route('**/*', r => { const u = r.request().url();
    if (/geodesy\.geo\.admin\.ch\/reframe\/lv03tolv95/.test(u)) { refCalls++; if (!refOk) return r.fulfill({ status: 503, body: '' }); const q = new URL(u).searchParams; return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ easting: String(+q.get('easting') + 2000000.84), northing: String(+q.get('northing') + 999999.68) }) }); }
    return /wmts|wms\.geo|api3|SearchServer|cadastral|3d\.geo|profile\.json|geodienste/.test(u) ? r.fulfill({ status: 204 }) : r.fallback(); });
  await pg.goto(process.env.LVD_URL || INDEX); await pg.waitForSelector('dialog.kmlya[open] #lyKpi', { timeout: 30000 }); await pg.waitForTimeout(1200);
  // 1 strenge Umrechnung
  const g = await pg.evaluate(R => { const D = Math.PI / 180; return R.map(r => { const w = KARTE.toWGS(r[0], r[1]), bk = KARTE.toLV95(w[0], w[1]); return { d: Math.hypot((w[0] - r[2]) * 111195, (w[1] - r[3]) * 111195 * Math.cos(r[2] * D)), rt: Math.hypot(bk[0] - r[0], bk[1] - r[1]) }; }); }, REF);
  ok(g.every(x => x.d < 0.02 && x.rt < 0.002), 'LV95 → WGS84 streng: Abweichung zu swisstopo ' + g.map(x => (x.d * 100).toFixed(1) + ' cm').join(', ') + '; Rückweg ' + g.map(x => (x.rt * 1000).toFixed(1) + ' mm').join(', '));
  const imp = async (txt, nm) => { await pg.setInputFiles('#kmDxfF', { name: nm, mimeType: 'application/dxf', buffer: Buffer.from(txt) }); await pg.waitForSelector('#kmDxfAsk', { timeout: 15000 }); await pg.waitForTimeout(300);
    const h = await pg.evaluate(() => (document.querySelector('#kmDxfAsk .kmdxref') || {}).textContent || ''); await pg.click('#kmDxfAsk [data-dxg=go]'); await pg.waitForTimeout(800); return h; };
  const P0 = () => pg.evaluate(() => window.__KM.M().dxf.it[0].p[0]);
  // 2 LV03 mit swisstopo
  let h = await imp(DXF(759100, 191000), 'lv03.dxf'), p = await P0();
  ok(refCalls === 9 && Math.abs(p[0] - 2759100.84) < 0.001 && Math.abs(p[1] - 1190999.68) < 0.001, 'LV03-DXF exakt umgerechnet (9 Rasterpunkte bei swisstopo): ' + p.map(v => v.toFixed(2)).join(' / '));
  ok(/LV03 exakt nach LV95 umgerechnet \(swisstopo REFRAME\): Lage um bis 0[.,]90 m korrigiert/.test(h), 'Hinweis im Importfenster: ' + h);
  ok(/LV03 \(exakt\)/.test(await pg.textContent('#kmDxfB')) && !(await pg.locator('#kmDxfB [data-dxa=ref]').count()), 'Ebenen-Fenster: «LV03 (exakt)», kein Knopf nötig');
  // 3 swisstopo nicht erreichbar
  refOk = false; h = await imp(DXF(759200, 191100), 'lv03b.dxf'); p = await P0();
  ok(Math.abs(p[0] - 2759200) < 0.001 && Math.abs(p[1] - 1191100) < 0.001 && /nur näherungsweise/.test(h), 'ohne swisstopo: Näherung wie bisher, Warnhinweis');
  ok(/LV03 \(Näherung\)/.test(await pg.textContent('#kmDxfB')) && await pg.locator('#kmDxfB [data-dxa=ref]').count() === 1, 'Ebenen-Fenster: «LV03 (Näherung)» + Knopf «LV03 exakt umrechnen»');
  await pg.evaluate(() => { const M = window.__KM.M(); M.lines.push({ id: 'tDx', pts: [[2759200, 1191100], [2759240, 1191100]], rid: null, cfg: { rt: { 55: 1 }, art: 'kies', fl: '', T: '', B: '' }, dxf: 'LEITUNG' }); window.__LYREF(); });
  refOk = true; await pg.click('#kmDxfB [data-dxa=ref]'); await pg.waitForTimeout(1200); p = await P0();
  const t = await pg.evaluate(() => { const x = [...document.querySelectorAll('dialog.kmlya .kmtoast')]; return x.length ? x[x.length - 1].textContent : ''; });
  ok(Math.abs(p[0] - 2759200.84) < 0.001 && /1 übernommene Objekte aus dem DXF auch verschieben/.test(t), 'nachträglich exakt; Rückfrage: ' + t);
  await pg.evaluate(() => { const x = [...document.querySelectorAll('dialog.kmlya .kmtoast button')].find(b => /Auch verschieben/.test(b.textContent)); x.click(); }); await pg.waitForTimeout(500);
  const l = await pg.evaluate(() => window.__KM.M().lines.find(x => x.id === 'tDx').pts[0]);
  ok(Math.abs(l[0] - 2759200.84) < 0.001 && Math.abs(l[1] - 1191099.68) < 0.001, '«Auch verschieben»: übernommene Linie folgt dem DXF');
  // 4 LV95: keine Anfrage
  const c0 = refCalls; await imp(DXF(2759300, 1191200), 'lv95.dxf'); p = await P0();
  ok(refCalls === c0 && p[0] === 2759300, 'LV95-DXF: keine Anfrage an swisstopo, Koordinaten unverändert');
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
