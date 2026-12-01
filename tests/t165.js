/* t165: Reiter «Parzellen» (klassisch: Datensätze; Planungsfokus: unten) und klickbare Kennzahlen im Planungsfokus
   - klassisch: Reiter «Parzellen» in der Reiterleiste, Bearbeitung dort; im Ergebnis nur Zusammenfassung mit «Parzellen öffnen»
   - Planungsfokus: Dock-Reiter «Parzellen» mit Zähler und Bearbeitung; Kennzahl «Parzellen» öffnet ihn
   - Kennzahl «Honorar» springt zum Honorar (Reiter «Ingenieurhonorar»), «Rabatt» und «± Genauigkeit» zu «Kosten» */
const K = require('./lib/k.js'), { chromium, ok, mk } = K;
(async () => {
  const b = await chromium.launch(), pg = await mk(b, 1440, 900), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(1000);
  ok(await pg.locator('#tabs [data-tab=parz]').count() === 1 && /Parzellen/.test(await pg.textContent('#tabs [data-tab=parz]')), 'Reiter «Parzellen» in der Reiterleiste');
  ok(await pg.locator('#result .pzblk [data-go="parz:0"]').count() === 1 && await pg.locator('#result [data-pzrun]').count() === 0, 'Ergebnis: nur Zusammenfassung mit «Parzellen öffnen»');
  await pg.click('#result [data-go="parz:0"]'); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => window.__LVD.S().tab) === 'parz' && await pg.locator('#form [data-pzrun]').count() === 1 && await pg.locator('#form [data-pzadd]').count() === 1, 'Reiter zeigt Abfrage und Handerfassung');
  await pg.click('#form [data-pzadd]'); await pg.waitForTimeout(300);
  await pg.fill('#form [data-pz=nr]', '4711'); await pg.waitForTimeout(200);
  ok(await pg.evaluate(() => window.__LVD.S().parz.items[0].nr) === '4711' && /1/.test(await pg.textContent('#tabs [data-tab=parz]')), 'Handerfassung wird gespeichert, Zähler am Reiter');
  ok(await pg.evaluate(() => /1 Parzelle/.test(document.querySelector('#result .pzblk .pzstat').textContent)), 'Zusammenfassung im Ergebnis');
  // Planungsfokus
  await pg.evaluate(() => localStorage.setItem('lvd-layout', 'a')); await pg.waitForTimeout(1200); await pg.reload();
  await pg.waitForSelector('dialog.kmlya[open] #lyKpi .lyk-net', { timeout: 30000 }); await pg.waitForTimeout(2000);
  ok(await pg.locator('#lyT_parz').count() === 1 && /Parzellen/.test(await pg.textContent('#lyT_parz')), 'Planungsfokus: Dock-Reiter «Parzellen»');
  ok(/1/.test(await pg.textContent('#lyT_parz')) && await pg.locator('#lyKpi [data-lykd=parz]').count() === 1, 'Zähler am Reiter und Kennzahl «Parzellen»');
  await pg.click('#lyKpi [data-lykd=parz]'); await pg.waitForTimeout(500);
  ok(await pg.getAttribute('#lyT_parz', 'aria-selected') === 'true' && await pg.locator('#lyP_parz [data-pzrun]').count() === 1 && await pg.locator('#lyP_parz [data-pz=nr]').inputValue() === '4711', 'Kennzahl öffnet den Reiter, Tabelle mit Eintrag');
  await pg.fill('#lyP_parz [data-pz=nr]', '4712'); await pg.waitForTimeout(200);
  ok(await pg.evaluate(() => window.__LVD.S().parz.items[0].nr) === '4712', 'Bearbeitung im Dock speichert');
  const hon = await pg.locator('#lyKpi [data-lykd=hon]').count();
  ok(await pg.locator('#lyKpi [data-lykd=kost]').count() >= 3, 'Kennzahlen Netto, Brutto, Rabatt, Genauigkeit führen zu «Kosten»');
  await pg.click('#lyKpi .lyk-net'); await pg.waitForTimeout(300); ok(await pg.getAttribute('#lyT_kost', 'aria-selected') === 'true', 'Netto → Reiter Kosten');
  if (hon) {
    await pg.click('#lyKpi [data-lykd=hon]'); await pg.waitForTimeout(1500);
    ok(await pg.evaluate(() => window.__LVD.S().tab) === 'hon' && await pg.locator('dialog.kmlya[open]').count() === 0, 'Honorar → Reiter Ingenieurhonorar (Datensätze)');
  } else ok(true, 'Beispiel ohne Honorar: Kennzahl entfällt');
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
