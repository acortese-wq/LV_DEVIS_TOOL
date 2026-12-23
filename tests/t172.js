/* t172: Mittlere Maustaste in der Karte (CAD-Gewohnheit, 23.12.2026)
   - gedrückt ziehen verschiebt die Karte: ohne Werkzeug, beim Zeichnen (kein Punkt), im Bearbeiten-Modus (Linie bleibt liegen)
   - einfacher Klick mit der mittleren Taste setzt nichts; Doppelklick = «Auf Bestand zoomen»
   - Hilfe «Tasten und Maus» nennt die mittlere Taste in allen 4 Sprachen */
const { chromium, ok, mk } = require('./lib/k.js');
(async () => {
  const b = await chromium.launch(), pg = await mk(b, 1600, 1000);
  await pg.fill('#f_graben_L', '1'); await pg.waitForTimeout(400); await pg.click('#kmOpen'); await pg.waitForSelector('dialog[open]'); await pg.waitForTimeout(800);
  await pg.evaluate(() => window.__KM.map().setZoom(17, { animate: false })); await pg.waitForTimeout(300);
  const bx = await pg.locator('#kmMap').boundingBox();
  const ctr = () => pg.evaluate(() => { const c = window.__KM.map().getCenter(); return [c.lat, c.lng]; });
  const moved = (a, c) => Math.abs(a[0] - c[0]) + Math.abs(a[1] - c[1]) > 1e-5;
  const drag = async (x, y, dx, dy) => { await pg.mouse.move(bx.x + x, bx.y + y); await pg.mouse.down({ button: 'middle' }); await pg.mouse.move(bx.x + x + dx, bx.y + y + dy, { steps: 8 }); await pg.mouse.up({ button: 'middle' }); await pg.waitForTimeout(250); };
  const pts = () => pg.evaluate(() => JSON.stringify(window.__KM.M().lines.map(l => l.pts)));
  const none = async () => { const a = pg.locator('#kmAsk button', { hasText: 'Ohne Schacht' }); if (await a.count()) await a.click(); await pg.waitForTimeout(150); };

  /* 1) ohne Werkzeug */
  let c0 = await ctr(); await drag(600, 400, 160, 90); let c1 = await ctr();
  ok(moved(c0, c1), 'Mitte ziehen verschiebt die Karte (ohne Werkzeug)');
  ok(c1[0] > c0[0] && c1[1] < c0[1], 'Karte folgt der Maus (nach rechts unten gezogen: Ausschnitt wandert nach Nordwesten)');
  ok(!(await pg.evaluate(() => document.querySelector('#kmMap').classList.contains('kmmidpan'))), 'Zeiger «Greifen» nach dem Loslassen wieder weg');

  /* 2) beim Zeichnen: kein Punkt */
  await pg.click('[data-k=mline]'); await pg.waitForTimeout(200); await pg.mouse.click(bx.x + 300, bx.y + 300); await pg.waitForTimeout(250); await none();
  c0 = await ctr(); const p0 = await pts(); await drag(700, 450, -140, -70); c1 = await ctr();
  ok(moved(c0, c1) && (await pts()) === p0, 'Beim Zeichnen: Mitte ziehen verschiebt nur die Karte, kein zusätzlicher Punkt');
  await pg.mouse.click(bx.x + 650, bx.y + 420, { button: 'middle' }); await pg.waitForTimeout(600);
  ok((await pts()) === p0 && await pg.evaluate(() => { const m = document.querySelector('#kmCtx'); return !m || m.hidden; }), 'Einfacher Klick mit der mittleren Taste setzt nichts und öffnet kein Menü');
  await pg.mouse.click(bx.x + 600, bx.y + 300); await pg.waitForTimeout(250); await pg.click('[data-k=end]'); await none();
  const L1 = await pg.evaluate(() => window.__KM.M().lines.length); ok(L1 === 1, 'Linie normal fertig gezeichnet (' + L1 + ')');

  /* 3) Bearbeiten: Mitte auf der Linie ziehen verschiebt die Karte, nicht die Linie */
  await pg.click('[data-k=medit]'); await pg.waitForTimeout(300);
  const mp = await pg.evaluate(() => { const K = window.__KM, m = K.map(), l = K.M().lines[0], a = l.pts[0], z = l.pts[l.pts.length - 1], p = m.latLngToContainerPoint(K.ll([(a[0] + z[0]) / 2, (a[1] + z[1]) / 2])); return [p.x, p.y]; });
  const p1 = await pts(); c0 = await ctr(); await drag(mp[0], mp[1], 120, 80); c1 = await ctr();
  ok(moved(c0, c1) && (await pts()) === p1, 'Bearbeiten: Mitte auf der Linie ziehen verschiebt die Karte, die Linie bleibt liegen');

  /* 4) Doppelklick mittlere Taste: Auf Bestand zoomen */
  await pg.evaluate(() => { const m = window.__KM.map(); m.setZoom(13, { animate: false }); m.panBy([2500, 1800], { animate: false }); }); await pg.waitForTimeout(300);
  const vis = () => pg.evaluate(() => { const K = window.__KM, m = K.map(), bd = m.getBounds(); return K.M().lines[0].pts.every(p => bd.contains(K.ll(p))); });
  const v0 = await vis(); await pg.mouse.click(bx.x + 500, bx.y + 400, { button: 'middle' }); await pg.waitForTimeout(120); await pg.mouse.click(bx.x + 500, bx.y + 400, { button: 'middle' }); await pg.waitForTimeout(500);
  const v1 = await vis(), z1 = await pg.evaluate(() => window.__KM.map().getZoom());
  ok(!v0 && v1 && z1 > 13, 'Doppelklick mittlere Taste: Auf Bestand zoomen (Linie wieder ganz sichtbar, Zoom ' + z1 + ')');

  /* 5) Hilfe */
  const hp = await pg.evaluate(() => { const c = (window.LVHELP || []).filter(x => x.id === 'keys')[0]; return c ? [/Mittlere Maustaste/.test(c.b[0]), /bouton du milieu/i.test(c.b[1]), /tasto centrale/i.test(c.b[2]), /middle button/i.test(c.b[3])] : []; });
  ok(hp.length === 4 && hp.every(Boolean), 'Hilfe «Tasten und Maus» nennt die mittlere Taste in DE/FR/IT/EN ' + JSON.stringify(hp));
  ok(pg.errs.length === 0, 'keine JS-Fehler ' + pg.errs.join('|')); await b.close();
})();
