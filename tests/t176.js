/* t176: Behinderungen durch Leitungen längs und quer aus den Fremdleitungen (30.12.2026, NPK 151/241 + 151/242)
   - quer = Kreuzungen mit Fremdleitung im Aushub (Oberkante über der Grabensohle), längs = Länge der Fremdleitung im oder neben dem Graben
   - Vorschlag in den Eigenschaften der Linie (Platzhalter «auto:»), «In Datensätze übernehmen» trägt beides im Graben ein
   - Vorrang: Eingabe an der Linie > Änderung im Datensatz > automatisch; ohne Fremdleitungen bleibt die Vorgabe (1 Kreuzung quer)
   - Rechenkern: Längsführung kreuzL zusätzlich zur Kreuzung (151/241.001 + 151/242.001) */
process.env.LVD_LAYOUT_A = '1';
const K = require('./lib/k.js'), { chromium, ok, INDEX } = K;
const STUB = r => /wmts|wms\.geo|api3|SearchServer|cadastral|3d\.geo|profile\.json|geodienste|jsdelivr/.test(r.request().url()) ? r.fulfill({ status: 204 }) : r.fallback();
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.addInitScript(() => { if (!localStorage.getItem('t176')) { localStorage.setItem('lvd-layout', 'classic'); localStorage.setItem('t176', '1'); } window.__LVD_START_OFF = 1; });
  await pg.route('**/*', STUB); await pg.goto(process.env.LVD_URL || INDEX); await pg.waitForTimeout(1500);
  await pg.evaluate(() => localStorage.setItem('lvd-layout', 'a')); await pg.click('#bLyMap'); await pg.waitForSelector('dialog.kmlya[open] #lyKpi .lyk-net', { timeout: 30000 }); await pg.waitForTimeout(1500);
  const X = 2759000, Y = 1191000;
  const apply = async () => { await pg.evaluate(() => document.querySelector('dialog.kmlya [data-k=apply]').click()); await pg.waitForTimeout(1500); };
  const rec = () => pg.evaluate(() => { const r = window.__LVD.S().recs.graben[0]; return { kreuz: r.kreuz, kreuzL: r.kreuzL, fremd: !!(r.mods && r.mods.fremd) }; });
  const pos = () => pg.evaluate(() => { const o = window.__LVD.calc ? window.__LVD.calc() : null; const S = window.__LVD.S(), out = o || KVE.calc(S, window.LV); return out.elems.filter(e => e.tab === 'graben')[0].lines.filter(l => l.grp === 'g_fremd').map(l => l.key + '=' + l.qty).join(' '); });
  /* 1) ohne Fremdleitungen: Vorgabe 1 Kreuzung quer bleibt, keine Längsführung */
  await pg.evaluate(([X, Y]) => { const M = window.__KM.M(); M.lines.length = 0; M.pts.length = 0; M.notes.length = 0;
    M.lines.push({ id: 'l1', pts: [[X, Y], [X + 40, Y]], cfg: { rt: { '100': 2 }, art: 'kies', fl: 'belag', T: '0.80', B: '' } }); window.__KM.refresh(); }, [X, Y]);
  await apply();
  let r = await rec();
  ok(r.kreuz.on && r.kreuz.n === '1' && r.kreuz.richtung === 'quer' && !(r.kreuzL && r.kreuzL.on), 'ohne Fremdleitungen: Vorgabe 1 Kreuzung quer, keine Längsführung: ' + JSON.stringify(r));
  ok(await pos() === '151/241.002=1 151/242.002=1', 'Positionen wie bisher (1 × 1.00 m quer)');
  /* 2) Fremdleitungen wie t174: Gas oberhalb (im Aushub), Wasser 0.40 m unter der Sohle (zählt nicht), Strom unbekannt (Annahme 0.80 m = auf der Sohle, zählt), Tel längs 10 m neben dem Graben */
  await pg.evaluate(([X, Y]) => { const M = window.__KM.M();
    M.notes.push({ id: 'f1', type: 'fl', med: 'wasser', pts: [[X + 5, Y - 5], [X + 5, Y + 5]], t: '1.20', dn: '150' },
      { id: 'f2', type: 'fl', med: 'gas', pts: [[X + 10, Y - 5], [X + 10, Y + 5]], t: '0.40', dn: '100' },
      { id: 'f3', type: 'fl', med: 'strom', pts: [[X + 15, Y - 5], [X + 15, Y + 5]], t: '', dn: '' },
      { id: 'f4', type: 'fl', med: 'tel', pts: [[X + 20, Y + 0.5], [X + 30, Y + 0.5]], t: '0.50', dn: '50' });
    window.__KM.refresh(); window.__KM.select('l1'); }, [X, Y]);
  await pg.waitForTimeout(800);
  const ph = await pg.evaluate(() => { const g = id => [...document.querySelectorAll('dialog.kmlya .kmmore input')].find(i => i.getAttribute('aria-label') === id); const a = g('Kreuzungen (Anzahl)'), c = g('Längsführung Fremdleitung (m)'); return [a && a.placeholder, c && c.placeholder, a && a.title.slice(0, 40), c ? Math.round(c.getBoundingClientRect().width) : 0]; });
  ok(ph[0] === 'auto: 2' && ph[1] === 'auto: 10.0', 'Eigenschaften der Linie: Vorschlag quer 2, längs 10.0 m: ' + JSON.stringify(ph));
  ok(/^Leer lassen = automatisch aus den Fremdl/.test(ph[2] || ''), 'Hinweis am Feld: automatisch aus den Fremdleitungen');
  ok(ph[3] >= 100, 'Feld Längsführung breit genug für «auto: 10.0» (' + ph[3] + ' px)');
  await apply();
  r = await rec();
  ok(r.kreuz.on && r.kreuz.n === '2' && r.kreuz.richtung === 'quer' && r.kreuzL.on && r.kreuzL.len === '10.0' && r.fremd, 'übernommen: quer 2 (Gas im Aushub, Strom auf der Sohle), längs 10.0 m (Tel), Abschnitt Fremdleitung sichtbar: ' + JSON.stringify(r));
  ok(await pos() === '151/241.002=2 151/242.002=2 151/241.001=10 151/242.001=10', 'Positionen Behinderung und Sichern/Schützen quer und längs: ' + await pos());
  /* 3) Eingabe an der Linie geht vor, leer = wieder automatisch */
  await pg.evaluate(() => { window.__KM.M().lines[0].cfg.kr = '3'; window.__KM.M().lines[0].cfg.krl = '4.5'; window.__KM.refresh(); }); await apply();
  r = await rec(); ok(r.kreuz.n === '3' && r.kreuzL.len === '4.5', 'Eingabe an der Linie geht vor (3 quer, 4.5 m längs)');
  await pg.evaluate(() => { window.__KM.M().lines[0].cfg.kr = ''; window.__KM.M().lines[0].cfg.krl = ''; window.__KM.refresh(); }); await apply();
  r = await rec(); ok(r.kreuz.n === '2' && r.kreuzL.len === '10.0', 'Feld leer: wieder automatisch aus den Fremdleitungen');
  /* 4) im Datensatz von Hand geändert: bleibt */
  await pg.evaluate(() => { const g = window.__LVD.S().recs.graben[0]; g.kreuzL.len = '15'; g.kreuz.len = '1.50'; }); await apply();
  r = await rec(); ok(r.kreuzL.len === '15' && r.kreuz.len === '1.50' && r.kreuz.n === '2', 'Änderung im Datensatz bleibt (längs 15 m, Länge je Kreuzung 1.50 m)');
  /* 5) Fremdleitungen gelöscht: automatisch übernommene Kreuzung zurück auf die Vorgabe, Handwert längs bleibt */
  await pg.evaluate(() => { const M = window.__KM.M(); M.notes.length = 0; window.__KM.refresh(); }); await apply();
  r = await rec(); ok(r.kreuz.on && r.kreuz.n === '1' && r.kreuz.len === '1.50' && r.kreuzL.len === '15', 'ohne Fremdleitungen: Kreuzung wieder Vorgabe (1), Handwert längs bleibt: ' + JSON.stringify(r));
  /* 6) keine Kreuzung im Aushub: Vorgabe entfällt, Bericht nennt die Behinderungen */
  await pg.evaluate(([X, Y]) => { const g = window.__LVD.S().recs.graben[0]; g.kreuzL = { on: false, n: '1', len: '0' }; delete g.kreuzLA; const M = window.__KM.M();
    M.notes.push({ id: 'f5', type: 'fl', med: 'wasser', pts: [[X + 5, Y - 5], [X + 5, Y + 5]], t: '1.20', dn: '150' }); window.__KM.refresh(); }, [X, Y]); await apply();
  r = await rec(); ok(!r.kreuz.on && !(r.kreuzL && r.kreuzL.on), 'nur Kreuzung unterhalb der Sohle: keine Behinderung (Vorgabe 1 Kreuzung entfällt)');
  ok(await pos() === '', 'keine Positionen Behinderung');
  await pg.evaluate(([X, Y]) => { const M = window.__KM.M(); M.notes.push({ id: 'f6', type: 'fl', med: 'gas', pts: [[X + 25, Y - 5], [X + 25, Y + 5]], t: '0.30', dn: '' },
    { id: 'f7', type: 'fl', med: 'strom', pts: [[X + 32, Y - 5], [X + 32, Y + 5]], t: '0.95', dn: '' }); window.__KM.refresh(); }, [X, Y]); await apply();   /* f7: 0.15 m unter der Sohle (< 0.20 m) -> zählt */
  r = await rec(); ok(r.kreuz.on && r.kreuz.n === '2', 'Kreuzung im Aushub und knapp unter der Sohle zählen (gleiche Tiefenregel wie längs), 1.20 m tief nicht: ' + JSON.stringify(r.kreuz));
  await pg.evaluate(() => window.__LVD.renderResult()); await pg.waitForTimeout(400);
  const ob = await pg.evaluate(() => { const p = document.querySelector('#result .rp-fl .flob'); return p ? p.textContent : ''; });
  ok(/^Behinderungen durch Leitungen \(NPK 151\/241 und 151\/242\) aus der Zeichnung: Linie 1: quer 2, längs 0\.0 m\./.test(ob), 'Ergebnis nennt die Behinderungen je Linie: ' + ob.slice(0, 120));
  const ans = await pg.evaluate(() => window.__LVCHAT.answer('Gibt es Konflikte mit anderen Leitungen?').t || '');
  ok(/ℹ Behinderungen durch Leitungen/.test(ans), 'Assistent nennt die Behinderungen');
  const ans2 = await pg.evaluate(() => window.__LVCHAT.answer('Wie werden Behinderungen längs und quer gerechnet?').t || '');
  ok(/Behinderungen durch Leitungen \(NPK 151\/241 und 151\/242\) aus der Zeichnung: Linie 1: quer 2/.test(ans2) && /Quer = Kreuzungen, bei denen die Fremdleitung im Aushub oder weniger als den Mindestabstand unter der Grabensohle liegt/.test(ans2), 'Frage «Behinderungen längs und quer» führt zur Antwort mit den Werten je Linie');
  ok(!errs.length, 'keine JS-Fehler: ' + errs.join(' | '));
  await b.close();
})();
