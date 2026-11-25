/* t147: Fehler 25.11.2026 – neues Projekt in Layout A: Ort im Projekt-Panel eingetragen, Karte blieb auf der Schweiz-Übersicht
   (der Ort wurde nur beim Öffnen der Karte gesucht). Jetzt: Ort geändert → Suche wie in der Startkarte
   - leeres Projekt: Karte springt hin (Gemeinde Zoom 16, Adresse mit Nummer Zoom 18), Meldung «Karte auf … gesetzt»
   - nichts gefunden: Meldung mit Beispiel; Projekt mit Objekten: Karte bleibt, Meldung mit «Anzeigen»
   Suchdienst nachgebildet (kein Netz im Test); echt geprüft auf GitHub Pages (Startkarte findet «Masanserstrasse 2 Chur»). */
process.env.LVD_LAYOUT_A = '1';
const K = require('./lib/k.js'), { chromium, ok, INDEX } = K;
const HITS = { davos: { lat: 46.8027, lon: 9.8360, label: '<b>Davos (GR)</b>' }, 'masanserstrasse 2, chur': { lat: 46.8558, lon: 9.5329, label: 'Masanserstrasse 2 <b>7000 Chur</b>' } };
const STUB = r => {
  const u = r.request().url();
  if (/SearchServer/.test(u)) { const q = decodeURIComponent(u.split('searchText=')[1] || '').replace(/\+/g, ' ').toLowerCase(), h = HITS[q]; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: h ? [{ attrs: h }] : [] }) }); }
  return /wmts|wms\.geo|api3|cadastral|3d\.geo|profile\.json/.test(u) ? r.fulfill({ status: 204 }) : r.fallback();
};
(async () => {
  const b = await chromium.launch(), errs = [];
  const pg = await b.newPage({ viewport: { width: 1440, height: 900 } }); pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.addInitScript(() => { if (!sessionStorage.getItem('t147')) { localStorage.setItem('lvd-layout', 'a'); sessionStorage.setItem('t147', '1'); } window.__LVD_START_OFF = 1; });
  await pg.route('**/*', STUB); await pg.goto(process.env.LVD_URL || INDEX); await pg.waitForTimeout(2500);
  const cen = () => pg.evaluate(() => { const m = window.__KM.map(), c = m.getCenter(); return { lat: c.lat, lon: c.lng, z: m.getZoom() }; });
  const toast = () => pg.evaluate(() => ((document.querySelector('dialog.kmlya .kmtoast') || {}).textContent || '').trim());
  const ort = async v => { await pg.evaluate(() => { if (!document.querySelector('#lyProjD')) document.querySelector('.lynav [data-ly=proj]').click(); }); await pg.waitForTimeout(300); await pg.fill('#lyProjD #p_ort', v); await pg.press('#lyProjD #p_ort', 'Tab'); await pg.waitForTimeout(700); };
  const c0 = await cen();
  await ort('Davos');
  let c = await cen(), t = await toast();
  ok(Math.abs(c.lat - 46.8027) < 0.002 && Math.abs(c.lon - 9.836) < 0.002 && c.z === 16, 'leeres Projekt: Ort «Davos» → Karte springt hin (Zoom ' + c.z + ', vorher ' + c0.z + ')');
  ok(/Karte auf «Davos \(GR\)» gesetzt/.test(t), 'Meldung: ' + t);
  await ort('Masanserstrasse 2, Chur'); c = await cen();
  ok(Math.abs(c.lat - 46.8558) < 0.002 && c.z === 18, 'Adresse mit Hausnummer → Zoom 18');
  await ort('Xyzzy'); c = await cen(); t = await toast();
  ok(/«Xyzzy» nicht gefunden/.test(t) && /Masanserstrasse 2, Chur/.test(t) && Math.abs(c.lat - 46.8558) < 0.002, 'nichts gefunden: Meldung mit Beispiel, Karte bleibt');
  // Projekt mit Objekten: Karte bleibt, Angebot «Anzeigen»
  await pg.evaluate(() => { const d = document.querySelector('#lyProjD'); if (d) document.querySelector('.lynav [data-ly=map]').click(); });
  await pg.evaluate(() => document.querySelector('#kmToolsBody [data-k=mpt]').click()); const bb = await pg.locator('#kmMap').boundingBox();
  await pg.mouse.click(bb.x + bb.width * 0.5, bb.y + bb.height * 0.6); await pg.waitForTimeout(400); await pg.keyboard.press('Escape');
  const c1 = await cen(); await ort('Davos'); c = await cen(); t = await toast();
  ok(Math.abs(c.lat - c1.lat) < 1e-6 && /schon Objekte/.test(t) && /Anzeigen/.test(t), 'mit Objekten: Karte bleibt, Meldung mit «Anzeigen»');
  await pg.evaluate(() => { const b = [...document.querySelectorAll('dialog.kmlya .kmtoast button')].find(x => /Anzeigen/.test(x.textContent)); b.click(); }); await pg.waitForTimeout(500);
  c = await cen(); ok(Math.abs(c.lat - 46.8027) < 0.002, '«Anzeigen» springt zum Ort');
  ok(await pg.evaluate(() => window.__LVD.S().kopf.ort === 'Davos'), 'Ort im Projekt gespeichert');
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|'));
  await b.close();
})();
