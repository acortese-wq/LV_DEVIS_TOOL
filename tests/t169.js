/* t169: «Sichern unter …» (JSON)
   - Chrome/Edge: Dateiauswahl des Systems (showSaveFilePicker, hier nachgebildet), Vorschlag LV-Devis_<Projekt>.json, Abbruch ohne Fehler
   - ohne Dateiauswahl (Firefox/Safari): Abfrage des Dateinamens, Download unter dem gewählten Namen mit .json
   - «Sichern» bleibt wie bisher (Download) */
const K = require('./lib/k.js'), { chromium, ok, mk } = K;
(async () => {
  const b = await chromium.launch(), errs = []; const mo = pg => pg.evaluate(() => { document.querySelector('#mFile').open = true; });
  let pg = await mk(b, 1440, 900); pg.on('pageerror', e => errs.push(e.message));
  await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(600);
  ok(await pg.locator('#bSaveAs').count() === 1 && /Sichern unter/.test(await pg.textContent('#bSaveAs')), 'Knopf «Sichern unter …» vorhanden');
  /* 1) Dateiauswahl nachgebildet */
  await pg.evaluate(() => { window.__w = { name: null, text: '' }; window.showSaveFilePicker = o => { window.__w.name = o.suggestedName; return Promise.resolve({ createWritable: () => Promise.resolve({ write: t => { window.__w.text += t; return Promise.resolve(); }, close: () => Promise.resolve() }) }); }; });
  await pg.evaluate(() => { document.querySelector('#mFile').open = true; }); await pg.click('#bSaveAs'); await pg.waitForTimeout(600);
  const w = await pg.evaluate(() => window.__w); ok(/^LV-Devis_.*\.json$/.test(w.name) && /"tool": "LV-Devis Tiefbau"/.test(w.text), 'Dateiauswahl mit Namensvorschlag ' + w.name + ', Inhalt geschrieben (' + w.text.length + ' Zeichen)');
  /* 2) Abbruch in der Dateiauswahl: keine Meldung, kein Download */
  await pg.evaluate(() => { window.showSaveFilePicker = () => Promise.reject(Object.assign(new Error('x'), { name: 'AbortError' })); });
  let dl = 0; pg.on('download', () => dl++); await mo(pg); await pg.click('#bSaveAs'); await pg.waitForTimeout(600); ok(dl === 0, 'Abbruch: kein Download, kein Fehler');
  /* 3) ohne Dateiauswahl: Namensabfrage */
  pg.removeAllListeners('dialog');
  await pg.evaluate(() => { delete window.showSaveFilePicker; window.showSaveFilePicker = undefined; });
  pg.once('dialog', d => d.accept('Mein Projekt')); await mo(pg);
  const [d1] = await Promise.all([pg.waitForEvent('download', { timeout: 8000 }), pg.click('#bSaveAs')]); ok(d1.suggestedFilename() === 'Mein Projekt.json', 'ohne Dateiauswahl: Namensabfrage → «' + d1.suggestedFilename() + '»');
  pg.once('dialog', d => d.dismiss()); dl = 0; await mo(pg); await pg.click('#bSaveAs'); await pg.waitForTimeout(500); ok(dl === 0, 'Abfrage abgebrochen: kein Download');
  /* 4) normales Sichern unverändert */
  await mo(pg); const [d2] = await Promise.all([pg.waitForEvent('download', { timeout: 8000 }), pg.click('#bSave')]); ok(/^LV-Devis_.*\.json$/.test(d2.suggestedFilename()), '«Sichern» lädt direkt herunter: ' + d2.suggestedFilename());
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
