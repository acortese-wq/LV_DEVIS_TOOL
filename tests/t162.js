/* t162: Knopf «Tiefe anheben» bei der Meldung «Überdeckung unter dem Mindestwert» (30.11.2026)
   - Prüfliste zeigt neben der Meldung den Knopf «Tiefe auf 0.75 m anheben» (DN 100: 0.60 + 0.05 Bettung + 0.10 = 0.75)
   - Klick: Tiefe 0.65 → 0.75 m, Meldung weg, Hinweis mit Rückgängig; Übernahme in den Datensatz (T = 0.75)
   - Rückgängig stellt 0.65 wieder her; von Hand gesetzte zu kleine Überdeckung wird beim Anheben entfernt
   - Rohplanie (keine Grabenarbeit): kein Knopf; Texte in 4 Sprachen */
const K = require('./lib/k.js'), { chromium, ok, mk } = K;
(async () => {
  const b = await chromium.launch(); const pg = await mk(b, 1440, 900);
  await pg.route('**/*', r => /wmts|wms\.geo|api3|SearchServer|cadastral|3d\.geo|profile\.json|geodienste/.test(r.request().url()) ? r.fulfill({ status: 204 }) : r.fallback());
  await pg.evaluate(() => { localStorage.setItem('lvd-km-pfc', JSON.stringify({ min: '0.6', max: '', ex: false })); window.__LVD.loadDemo(); }); await pg.waitForTimeout(1000);
  await pg.click('#kmOpen'); for (let t = 0; t < 40 && !(await pg.locator('dialog[open]').count()); t++) await pg.waitForTimeout(250); await pg.waitForTimeout(1200);
  const add = (id, y, T, extra) => pg.evaluate(([id, y, T, extra]) => { const K = window.__KM, M = K.M(); M.lines.push(Object.assign({ id, pts: [[2759000, y], [2759040, y]], rid: null, rohr: { sys: 'k55', dn: '100', len: '10', n: '1' }, cfg: { rt: { 100: 1 }, art: 'kies', fl: 'belag', T, B: '' } }, extra || {})); K.refresh(); }, [id, y, T, extra]);
  const chk = () => pg.evaluate(() => { const h = document.querySelector('#kmChk'); return [...h.querySelectorAll('li')].map(li => ({ t: li.querySelector('.kmrc').textContent, z: li.querySelector('.kmrc').dataset.z, fix: (li.querySelector('[data-rcfix]') || {}).textContent || '' })).filter(x => /Überdeckung/.test(x.t)); });
  const T = id => pg.evaluate(id => window.__KM.M().lines.find(l => l.id === id).cfg.T, id);
  await add('ta', 1191100, '0.65'); await pg.waitForTimeout(600);
  const live = await pg.evaluate(() => { const t = document.querySelector('dialog .kmtoast'); return t ? { m: t.textContent, b: (t.querySelector('button') || {}).textContent } : null; });
  ok(live && /Überdeckung/.test(live.m) && /Tiefe auf 0\.75 m anheben/.test(live.b || ''), 'Einblendung beim Zeichnen mit Knopf: ' + JSON.stringify(live));
  let c = await chk(), a = c.find(x => x.z === 'ta');
  ok(a && /0[.,]5 m unter dem Mindestwert 0\.6/.test(a.t) && /Tiefe auf 0\.75 m anheben/.test(a.fix), 'Meldung mit Knopf: ' + JSON.stringify(a));
  await pg.evaluate(() => document.querySelector('[data-rcfix=ta]').click()); await pg.waitForTimeout(700);
  const toast = await pg.evaluate(() => (document.querySelector('dialog .kmtoast') || {}).textContent || '');
  c = await chk();
  ok(await T('ta') === '0.75' && !c.some(x => x.z === 'ta') && /0\.65 → 0\.75 m/.test(toast) && /Rückgängig/.test(toast), 'Klick: Tiefe 0.65 → 0.75 m, Meldung weg, Hinweis (' + toast.slice(0, 90) + ')');
  await pg.evaluate(() => document.querySelector('dialog .kmtoast button').click()); await pg.waitForTimeout(500);
  ok(await T('ta') === '0.65' && (await chk()).some(x => x.z === 'ta'), 'Rückgängig: wieder 0.65 m, Meldung wieder da');
  await pg.evaluate(() => document.querySelector('[data-rcfix=ta]').click()); await pg.waitForTimeout(500);
  await pg.evaluate(() => document.querySelector('[data-k=apply]').click()); await pg.waitForTimeout(1500);
  const rec = await pg.evaluate(() => { const S = window.__LVD.S(); return (S.karte.lines || []).filter(x => x.id === 'ta').map(x => (S.recs.graben.find(g => g.uid === x.rid) || {}).T)[0]; });
  ok(rec === '0.75', 'übernommen: Datensatz T = ' + rec + ' m (Kosten mit 0.75 m)');
  await pg.click('#kmOpen').catch(() => { }); for (let t = 0; t < 40 && !(await pg.locator('dialog[open]').count()); t++) await pg.waitForTimeout(250); await pg.waitForTimeout(1200);
  // von Hand gesetzte Überdeckung 0.4 m bei T 0.90 → Anheben entfernt die eigene Angabe (Überdeckung folgt wieder der Tiefe 0.90 = 0.75 m)
  await add('tb', 1191200, '0.90', { pfC: '0.4' }); await pg.waitForTimeout(600);
  const bb = (await chk()).find(x => x.z === 'tb'); ok(bb && /Tiefe auf 0\.90 m anheben/.test(bb.fix), 'eigene Überdeckung 0.4 m: Knopf ' + (bb && bb.fix));
  await pg.evaluate(() => document.querySelector('[data-rcfix=tb]').click()); await pg.waitForTimeout(600);
  const tb = await pg.evaluate(() => { const l = window.__KM.M().lines.find(x => x.id === 'tb'); return { T: l.cfg.T, pfC: l.pfC }; });
  ok(tb.T === '0.90' && tb.pfC === undefined && !(await chk()).some(x => x.z === 'tb'), 'eigene zu kleine Überdeckung entfernt, Meldung weg ' + JSON.stringify(tb));
  // Rohplanie: kein Knopf
  await add('tc', 1191300, '0.30', { cfg: { rt: { 100: 1 }, art: 'kies', fl: 'roh', T: '0.30', B: '' } }); await pg.waitForTimeout(600);
  const cc = (await chk()).find(x => x.z === 'tc'); ok(!cc || !cc.fix, 'Rohplanie: kein Knopf «Tiefe anheben» (' + JSON.stringify(cc) + ')');
  ok(pg.errs.length === 0, 'keine JS-Fehler ' + pg.errs.join('|'));
  await b.close();
})();
