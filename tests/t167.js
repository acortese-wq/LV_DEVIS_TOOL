/* t167: Entschädigung je Parzelle – Streifenbreite, Dauerfläche, temporäre Fläche, Eigentümer, Pächter, Entschädigung
   - Eingabe im Reiter «Parzellen» (Vorgabe-Breite oder je Parzelle), Dauerfläche = Länge × Breite, Summenzeile
   - Speicherung im Projekt, Excel-Blatt, Bericht, PDF */
const K = require('./lib/k.js'), { chromium, ok, mk } = K;
(async () => {
  const b = await chromium.launch(), pg = await mk(b, 1440, 900), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(800);
  await pg.evaluate(() => { const S = window.__LVD.S(); S.parz.items = [{ man: true, nr: '101', gem: 'Musterdorf', egrid: '', len: 80.1, art: '', zust: 'offen', datum: '', bem: '' }, { man: true, nr: '102', gem: 'Musterdorf', egrid: '', len: 140, art: '', zust: 'offen', datum: '', bem: '' }]; window.__LVD.renderResult(); });
  await pg.click('#result [data-go="parz:0"]'); await pg.waitForTimeout(500);
  ok(await pg.locator('#form .pzent').count() >= 1 && await pg.locator('#form [data-pzg=bre]').count() === 1, 'Tabelle «Entschädigung je Parzelle» mit Vorgabe-Breite');
  await pg.fill('#form [data-pzg=bre]', '1.5'); await pg.locator('#form [data-pzg=bre]').blur(); await pg.waitForTimeout(400);
  let t = await pg.locator('#form .pzent tbody tr').first().innerText(); ok(/120[.,]2/.test(t), 'Dauerfläche = 80.1 m × 1.5 m = 120.2 m²: ' + t.replace(/\s+/g, ' '));
  await pg.fill('#form .pzent input[data-pz=tmp][data-i="0"]', '300'); await pg.fill('#form .pzent input[data-pz=ent][data-i="0"]', '1200'); await pg.fill('#form .pzent input[data-pz=eig][data-i="0"]', 'Muster AG'); await pg.locator('#form .pzent input[data-pz=ent][data-i="0"]').blur(); await pg.waitForTimeout(400);
  await pg.fill('#form .pzent input[data-pz=bre][data-i="1"]', '2'); await pg.locator('#form .pzent input[data-pz=bre][data-i="1"]').blur(); await pg.waitForTimeout(400);
  const s = await pg.evaluate(() => { const P = window.__LVD.S().parz; return { b: P.bre, i0: P.items[0], i1: P.items[1] }; });
  ok(s.b === '1.5' && s.i0.tmp === '300' && s.i0.ent === '1200' && s.i0.eig === 'Muster AG' && s.i1.bre === '2', 'Eingaben im Projektspeicher');
  const f = await pg.locator('#form .pzed .pzent tfoot').first().innerText(); ok(/120[.,]2 *\+? *280|400[.,]\d/.test(f.replace(/\s+/g, ' ')) || /400/.test(f), 'Summenzeile: ' + f.replace(/\s+/g, ' '));
  const rep = await pg.evaluate(() => { const o = window.__LVD.S(); return document.querySelectorAll('.pzent').length; }); ok(rep >= 1, 'Tabelle im Reiter');
  const pdf = await pg.evaluate(() => Array.from(window.__LVD.pdfBytes())); const s2 = Buffer.from(pdf).toString('latin1'); ok(/Entsch/.test(s2) && /Muster AG/.test(s2), 'PDF enthält Entschädigung und Eigentümer');
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
