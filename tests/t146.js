/* t146: Leitungskataster der Kantone (geodienste.ch, SIA 405 LKMap) als schweizweite Ebene in der Karte
   - Direktwahl-Chip «Leitungskataster (Kantone, geodienste.ch)» im Ebenen-Katalog, auch wenn der geo.admin-Katalog nicht lädt
   - Ein-/Ausblenden, WMS-Anfrage an geodienste.ch mit Ebene leitungskataster_v2_0 (Web-Mercator), Hinweis «ersetzt keine Werkleitungsauskunft»
   - Einstellung nur im Browser (lvd-km-ov), nie im Projekt; FR fragt den französischen Dienst ab; axe ohne Verstösse
   Der Dienst wird nachgebildet (kein Netz im Test); echt geprüft am 22.11.2026: Aarau (Leitungen), Zug (Freigabe erforderlich), Chur (im Aufbau). */
const K = require('./lib/k.js'), { chromium, ok, mk, AXE } = K;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
async function run(b, lang) {
  const pg = await mk(b, 1440, 900); const reqs = [];
  await pg.route('**/*', r => { const u = r.request().url(); if (/geodienste\.ch\/db\/leitungskataster/.test(u)) { reqs.push(u); return r.fulfill({ status: 200, contentType: 'image/png', body: PNG }); } return /wmts|wms\.geo|api3|SearchServer|cadastral|3d\.geo/.test(u) ? r.fulfill({ status: 204 }) : r.fallback(); });
  if (lang === 'fr') { await pg.click('[data-lang=fr]'); await pg.waitForTimeout(600); }
  await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(1000);
  await pg.click('#kmOpen'); for (let t = 0; t < 40 && !(await pg.locator('dialog[open]').count()); t++) await pg.waitForTimeout(250); await pg.waitForTimeout(1200);
  if (!(await pg.locator('#kmCat').isVisible())) { const eb = pg.locator('dialog[open] button', { hasText: /^(Ebenen|Couches)$/ }).first(); if (await eb.count()) await eb.click(); await pg.waitForTimeout(500); }
  if (!(await pg.evaluate(() => document.querySelector('#kmCat').open))) await pg.click('#kmCat > summary'); await pg.waitForTimeout(900);
  return { pg, reqs };
}
(async () => {
  const b = await chromium.launch(), errs = [];
  let { pg, reqs } = await run(b, 'de'); pg.on('pageerror', e => errs.push(e.message));
  const chip = pg.locator('#kmChips [data-ovq="geodienste.leitungskataster"]');
  ok(await chip.count() === 1 && /^\+ Leitungskataster \(Kantone, geodienste\.ch\)/.test(await chip.textContent()) && (await chip.getAttribute('aria-pressed')) === 'false', 'Chip «+ Leitungskataster (Kantone, geodienste.ch)» vorhanden (geo.admin-Katalog offline → Rückfall)');
  ok(/schweizweit/.test(await chip.getAttribute('title')), 'Chip erklärt: schweizweit, je Kanton Daten oder Status');
  await chip.click(); await pg.waitForTimeout(1200);
  const on = await pg.evaluate(() => ({ pressed: document.querySelector('#kmChips [data-ovq="geodienste.leitungskataster"]').getAttribute('aria-pressed'), sel: [...document.querySelectorAll('#kmCatS .kmovn')].map(x => x.textContent), note: (document.querySelector('#kmCatS .kmlknote') || {}).textContent || '', ls: localStorage.getItem('lvd-km-ov'), inS: JSON.stringify(window.__LVD.S()).indexOf('geodienste') >= 0 }));
  ok(on.pressed === 'true' && on.sel.includes('Leitungskataster (Kantone, geodienste.ch)'), 'eingeblendet, in «Gewählte Ebenen» mit Deckkraft');
  ok(/ersetzt keine Werkleitungsauskunft/.test(on.note) && /Freigabe erforderlich/.test(on.note) && /im Aufbau/.test(on.note), 'Hinweis: Status je Kanton, ersetzt keine Werkleitungsauskunft');
  ok(/geodienste\.leitungskataster/.test(on.ls || '') && !on.inS, 'Einstellung nur im Browser (lvd-km-ov), nicht im Projekt');
  const u = reqs[0] || ''; const q = new URL(u.replace('/deu?', '/deu?'));
  ok(reqs.length > 0 && /^https:\/\/geodienste\.ch\/db\/leitungskataster_v2_0_0\/deu\?/.test(u) && /layers=leitungskataster_v2_0/i.test(u) && /srs=EPSG%3A3857|srs=EPSG:3857/i.test(u) && /transparent=true/i.test(u), 'WMS-Anfragen an geodienste.ch (' + reqs.length + ' Kacheln, Ebene leitungskataster_v2_0, EPSG:3857)');
  const attr = await pg.evaluate(() => [...document.querySelectorAll('.leaflet-control-attribution')].map(x => x.textContent).join(' '));
  ok(/geodienste\.ch/.test(attr) && /SIA 405/.test(attr), 'Quellenangabe in der Karte: ' + attr.match(/© Kantone[^|]*/));
  await pg.addScriptTag({ path: AXE }); const ax = await pg.evaluate(() => axe.run('#kmCat').then(r => r.violations.map(v => v.id + ' ' + v.nodes[0].target)));
  ok(ax.length === 0, 'Ebenen-Katalog ohne axe-Verstösse ' + ax.join('|'));
  await pg.locator('#kmChips [data-ovq="geodienste.leitungskataster"]').click(); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => document.querySelector('#kmChips [data-ovq="geodienste.leitungskataster"]').getAttribute('aria-pressed') === 'false' && !document.querySelector('#kmCatS .kmlknote') && !/geodienste/.test(localStorage.getItem('lvd-km-ov') || '')), 'zweiter Klick blendet aus');
  errs.push(...pg.errs); await pg.close();
  // Französisch
  ({ pg, reqs } = await run(b, 'fr'));
  const fch = pg.locator('#kmChips [data-ovq="geodienste.leitungskataster"]');
  ok(/Cadastre des conduites \(cantons, geodienste\.ch\)/.test(await fch.textContent()), 'FR: Chip «Cadastre des conduites»');
  await fch.click(); await pg.waitForTimeout(1200);
  ok(reqs.some(x => /leitungskataster_v2_0_0\/fra\?/.test(x)) && /ne remplace pas/.test(await pg.textContent('#kmCatS')), 'FR: französischer Dienst (/fra), Hinweis übersetzt');
  errs.push(...pg.errs);
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|'));
  await b.close();
})();
