/* t99: Kartenstart (30.11.2026): Planungsfokus und klassische Karte starten immer mit dem Luftbild (vorher Parzellenplan bzw. gespeicherte Wahl);
   eine früher gespeicherte Wahl (lvd-km-base) gilt beim Öffnen nicht mehr; Wechsel während der Arbeit wirkt wie bisher */
const K = require('./lib/k.js'), { chromium, ok, mk } = K;
(async () => {
  const b = await chromium.launch();
  const open = async (lay, pre) => {
    const pg = await mk(b, 1440, 900); const req = [];
    await pg.route('**/*', r => { const u = r.request().url(); if (/cadastralwebmap|swissimage|pixelkarte/.test(u)) { req.push(u); return r.fulfill({ status: 204 }); } return /wmts|wms\.geo|api3|SearchServer|swisstopo/.test(u) ? r.fulfill({ status: 204 }) : r.fallback(); });
    await pg.evaluate(([l, p]) => { window.__LVD.loadDemo(); localStorage.setItem('lvd-layout', l); if (p) localStorage.setItem('lvd-km-base', p); else localStorage.removeItem('lvd-km-base'); }, [lay, pre]); await pg.waitForTimeout(900);
    await pg.reload();
    if (lay === 'a') { for (let t = 0; t < 60 && !(await pg.locator('dialog.kmlya[open]').count()); t++) await pg.waitForTimeout(250); }
    else { await pg.click('#kmOpen'); for (let t = 0; t < 40 && !(await pg.locator('dialog[open]').count()); t++) await pg.waitForTimeout(250); }
    await pg.waitForTimeout(2200); return { pg, req };
  };
  let o = await open('a', null); const l0 = await o.pg.textContent('.lybtn .lybt');
  ok(/Luftbild/.test(l0) && !/Strassen/.test(l0), 'Planungsfokus: Kartenquelle «' + l0.trim() + '»');
  ok(o.req.some(u => /swissimage/.test(u)) && !o.req.some(u => /LAYERS=ch\.kantone\.cadastralwebmap-farbe&STYLES=&SRS=EPSG:3857/.test(u)), 'Luftbild wird geladen, kein Parzellenplan als Kartenbild (' + o.req.length + ' Anfragen)');
  await o.pg.click('.lybase .lybtn'); await o.pg.click('.lybase [data-lyb=kataster]'); await o.pg.waitForTimeout(800);
  ok(await o.pg.getAttribute('.lybase [data-lyb=kataster]', 'aria-pressed') === 'true', 'Wechsel auf Parzellenplan während der Arbeit wirkt');
  o = await open('a', 'kataster'); const l1 = await o.pg.textContent('.lybtn .lybt'); ok(/Luftbild/.test(l1), 'früher gespeicherte Wahl «Parzellenplan»: Start trotzdem mit Luftbild (' + l1.trim() + ')');
  o = await open('classic', 'farbe'); const v = await o.pg.inputValue('#kmBase').catch(() => '');
  ok(v === 'luft', 'klassische Karte startet ebenfalls mit Luftbild (' + v + ')');
  await b.close();
})();
