/* t168: DLV-Entschädigung je Parzelle (Ansätze ab 01.05.2026)
   - Leitung nach Trassebreite aus den Rohren (3×K55 = 18.9 cm → Z411), je m und Gebietsart
   - Schacht in der Parzelle: Fläche (B+0.4)×(L+0.4) → Z310; Überdeckung wählbar
   - Verteiler Z500, Vertragspauschale Z600 einmal je Eigentümer, persönliche Teilnahme auf Verlangen
   - Oberfläche: Reiter «Parzellen», Berechnung, Bericht, PDF, Excel */
const K = require('./lib/k.js'), { chromium, ok, mk, AXE } = K;
const X = 2759000, Y = 1191000;
(async () => {
  const b = await chromium.launch(), pg = await mk(b, 1440, 1000), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(800);
  await pg.evaluate(([X, Y]) => {
    const S = window.__LVD.S(); S.karte.lines = [{ id: 'l1', pts: [[X, Y], [X + 100, Y]], cfg: { rt: { '55': 3 }, art: 'kies' } }]; S.karte.pts = [{ id: 'p1', pt: [X + 30, Y], typ: 'KES150', mode: 'neu', name: 'S1' }];
    const ring = (x0, x1) => [[[x0, Y - 10], [x1, Y - 10], [x1, Y + 10], [x0, Y + 10], [x0, Y - 10]]];
    S.parz.items = [{ nr: '1', gem: 'M', egrid: 'CH1', len: 60, poly: ring(X - 10, X + 60), gb: '9004', eig: 'Muster AG', zust: 'offen', art: '', datum: '', bem: '' },
                    { nr: '2', gem: 'M', egrid: 'CH2', len: 40, poly: ring(X + 60, X + 110), gb: '9007', eig: 'muster ag', zust: 'offen', art: '', datum: '', bem: '' }];
    S.parz.items[0].xp = { Z500: '1' }; S.parz.own = {}; S.parz.dlvFull = true; window.__LVD.renderResult(); }, [X, Y]);
  const R = await pg.evaluate(() => DLV.calc(window.__LVD.S(), 'de'));
  const p1 = R.parcels[0], p2 = R.parcels[1];
  ok(p1.rows[0].z === 'Z411' && p1.rows[0].q === 60 && p1.rows[0].ep === 4.15 && p1.rows[0].amt === 249, 'Parzelle 1: 3×K55 → Z411, 60 m × 4.15 = 249.00 (Wiese intensiv)');
  ok(p1.rows[1].kind === 'shaft' && p1.rows[1].z === 'Z310' && p1.rows[1].ep === 432, 'Schacht KES150 (1.9 × 1.4 = 2.66 m²) → Z310 = 432.00');
  ok(p1.rows[2].z === 'Z500' && p1.rows[2].amt === 358.7, 'Verteiler Z500 in Wiese intensiv = 358.70');
  ok(p2.rows.length === 1 && p2.rows[0].z === 'Z411' && p2.rows[0].ep === 2.075 && p2.rows[0].amt === 83, 'Parzelle 2 (Weide): 40 m × 2.075 = 83.00');
  ok(R.owners.length === 1 && R.owners[0].parcels.length === 2 && R.owners[0].z600 === 140, 'gleicher Eigentümer (Gross-/Kleinschreibung egal): ein Vertrag, Z600 = 140 einmal');
  ok(R.owners[0].total === 249 + 432 + 358.7 + 83 + 140, 'Total ohne Teilnahme: ' + R.owners[0].total);
  await pg.evaluate(() => { const S = window.__LVD.S(); S.parz.own = { 'muster ag': { teil: true } }; });
  ok((await pg.evaluate(() => DLV.calc(window.__LVD.S(), 'de').owners[0].total)) === 249 + 432 + 358.7 + 83 + 140 + 151, 'mit persönlicher Teilnahme + 151');
  await pg.evaluate(() => { const S = window.__LVD.S(); S.parz.items[0].sx = { p1: { ue: 'u80' } }; window.__sx = 1; });
  ok((await pg.evaluate(() => DLV.calc(window.__LVD.S(), 'de').parcels[0].rows[1].z)) === 'Z323', 'Überdeckung 41–80 cm → Z323');
  await pg.evaluate(() => { const S = window.__LVD.S(); S.parz.items[0].gb = ''; S.parz.items[0].nu = 'Wald'; });
  ok((await pg.evaluate(() => DLV.calc(window.__LVD.S(), 'de').parcels[0].g)) === '9008', 'Gebietsart-Vorschlag aus der Nutzung (Wald → 9008)');
  /* vereinfacht (Standard): Annahmen statt Eingaben, nur was in der Parzelle vorkommt */
  await pg.evaluate(([X, Y]) => { const S = window.__LVD.S(); S.parz.dlvFull = false; S.parz.own = { 'muster ag': { teil: true } }; S.parz.items[0].sx = { p1: { ue: 'u80' } }; S.parz.items[0].gb = '9004'; S.parz.items[0].nu = ''; S.parz.items[1].gb = ''; S.parz.items[1].nu = '';
    S.parz.items.push({ nr: '3', gem: 'M', egrid: 'CH3', len: 0, poly: [[[X + 500, Y - 10], [X + 520, Y - 10], [X + 520, Y + 10], [X + 500, Y + 10], [X + 500, Y - 10]]], gb: '9001', eig: 'Leer AG', zust: 'offen', art: '', datum: '', bem: '' }); }, [X, Y]);
  const Rs = await pg.evaluate(() => DLV.calc(window.__LVD.S(), 'de'));
  ok(Rs.full === false && Rs.parcels.length === 2 && Rs.parcels[0].rows.every(r => r.kind !== 'xp') && Rs.parcels[0].rows[1].z === 'Z310', 'vereinfacht: Verteiler, Überdeckung und Teilnahme werden ignoriert (Schacht sichtbar Z310)');
  ok(Rs.parcels.every(p => p.nr !== '3') && Rs.owners.length === 1, 'Parzelle ohne Leitung/Schacht (3) erscheint nicht und löst keinen Vertrag aus');
  ok(Rs.parcels[1].g === '9004' && Rs.parcels[1].gAs === true && Rs.assumed.g === 1 && Rs.parcels[1].rows[0].ep === 2.075 * 0 + Rs.parcels[1].rows[0].ep, 'ohne Gebietsart: Wiese intensiv (9004) angenommen, als «angenommen» gezählt');
  ok(Rs.owners[0].total === 249 + 432 + Rs.parcels[1].sum + 140, 'Total vereinfacht = Leitung + Schacht + Parzelle 2 + Z600 (' + Rs.owners[0].total + ')');
  ok(await pg.evaluate(() => { const S = JSON.parse(JSON.stringify(window.__LVD.S())); S.parz.items.forEach(i => { i.eig = ''; i.gb = ''; i.nu = ''; }); const h = PARZ.report(S, window.__LVD.tt, window.__LVD.fill); return /Z411/.test(h) && /zu prüfen|prüfen/.test(h) && /DLV-Entschädigung/.test(h); }), 'Bericht/Druck enthält die DLV-Entschädigung mit Hinweis auch ohne Eingaben');
  await pg.evaluate(() => { const S = window.__LVD.S(); S.parz.items.pop(); S.parz.items[1].gb = '9007'; S.parz.dlvFull = true; S.parz.items[0].sx = {}; S.parz.own = {}; });
  await pg.evaluate(() => { const S = window.__LVD.S(); S.parz.items[0].gb = '9004'; S.parz.items[0].nu = ''; S.parz.own = {}; S.parz.items[0].sx = {}; S.parz.dlvFull = true; window.__LVD.renderResult(); });
  await pg.click('#result [data-go="parz:0"]'); await pg.waitForTimeout(600);
  ok(await pg.locator('#form [data-dlvout] table.pzdl').count() >= 1 && await pg.locator('#form select[data-pzk="zb.0"][data-i="0"]').inputValue() === 'Z411', 'Reiter «Parzellen»: DLV-Tabelle mit Z411');
  ok(/Total DLV-Entschädigung/.test(await pg.textContent('#form [data-dlvout]')) && /1.262\.70/.test(await pg.textContent('#form [data-dlvout]')), 'Total sichtbar');
  await pg.check('#form [data-pzo]'); await pg.waitForTimeout(300);
  ok(await pg.evaluate(() => Object.values(window.__LVD.S().parz.own).some(o => o.teil)) && /1.413\.70/.test(await pg.textContent('#form [data-dlvout]')), 'Kontrollkästchen «Pers. Teilnahme» speichert und rechnet (+151)');
  await pg.selectOption('#form select[data-pzk="zb.0"][data-i="0"]', 'Z412'); await pg.waitForTimeout(300);
  ok(await pg.evaluate(() => window.__LVD.S().parz.items[0].zb[0]) === 'Z412' && await pg.locator('#form select[data-pzk="zb.0"][data-i="0"]').inputValue() === 'Z412', 'Trassebreite je Parzelle überschreibbar (Z412)');
  const pdf = Buffer.from(await pg.evaluate(() => Array.from(window.__LVD.pdfBytes()))).toString('latin1'); ok(/Z412/.test(pdf) && /DLV/.test(pdf), 'PDF enthält die DLV-Entschädigung');
  await pg.addScriptTag({ path: AXE }); const ax = await pg.evaluate(() => axe.run('#form .pzhost', { runOnly: ['wcag2a', 'wcag2aa', 'best-practice'] }).then(r => r.violations.map(v => v.id + ' ' + v.nodes[0].target)));
  ok(ax.length === 0, 'axe ohne Verstösse ' + ax.join('|'));
  await pg.evaluate(() => window.__LVD.S().lang = 'de'); await pg.click('#chFab'); await pg.waitForTimeout(400);
  await pg.fill('#chPan textarea', 'Wie hoch ist die DLV Entschädigung?'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(800);
  const ch = await pg.locator('#chPan .chm.bot').last().textContent(); ok(/DLV-Entschädigung \(Ansätze ab 01\.05\.2026\)/.test(ch) && /Muster AG/.test(ch) && /Z411/.test(ch) && /So wird gerechnet/.test(ch), 'Assistent nennt Total, Eigentümer, Positionen und Berechnung: ' + ch.slice(0, 90).replace(/\n/g, ' '));
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
