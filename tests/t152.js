/* t152: Fehler 25.11.2026 – Startkarte «Neues Projekt starten»: Treffer der Ortssuche erschienen am Ende der Karte (unter Vorlagen und Knöpfen),
   man musste scrollen. Ursache: Regel der Kartensuche (.kmws .kmhits absolut, top:100%) bezog sich auf die ganze Startkarte.
   Jetzt wie die Kartensuche: Liste direkt unter dem Suchfeld, über den Vorlagen, ohne Scrollen sichtbar
   - 1440×900, 1280×720, Handy 390 px; mehrere Treffer; Wahl → Karte springt hin
   - Tastatur: ↓ in die Liste, ↑/↓ wechseln; Esc schliesst zuerst nur die Liste, zweites Esc die Startkarte; axe ohne Verstösse */
process.env.LVD_LAYOUT_A = '1';
const K = require('./lib/k.js'), { chromium, ok, INDEX, AXE } = K;
const HITS = { results: [['Genfergasse 12 <b>3011 Bern</b>', 46.9497, 7.4385], ['Genfergasse 1 <b>3011 Bern</b>', 46.9493, 7.4379], ['Genfergasse 14 <b>3011 Bern</b>', 46.9498, 7.4387], ['Genfergasse 10 <b>3011 Bern</b>', 46.9496, 7.4384]].map(h => ({ attrs: { label: h[0], lat: h[1], lon: h[2] } })) };
async function pageA(b, vp) {
  const ctx = await b.newContext(vp); const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.addInitScript(() => { localStorage.setItem('lvd-layout', 'a'); });
  await pg.route('**/*', r => { const u = r.request().url(); if (/SearchServer/.test(u)) return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(HITS) }); return /wmts|wms\.geo|api3|cadastral|3d\.geo|profile\.json/.test(u) ? r.fulfill({ status: 204 }) : r.fallback(); });
  await pg.goto(process.env.LVD_URL || INDEX); await pg.waitForSelector('.kmstart #kmStQ', { timeout: 30000 }); await pg.waitForTimeout(800); return { ctx, pg };
}
const GEO = () => { const c = document.querySelector('.kmstart'), u = document.querySelector('#kmStHits'), row = document.querySelector('.kmst-sr').getBoundingClientRect(), r = u.getBoundingClientRect(), cr = c.getBoundingClientRect(), v = document.querySelector('.kmst-v').getBoundingClientRect();
  const top = document.elementFromPoint(r.left + 20, r.top + 12); return { n: u.querySelectorAll('.kmhit').length, gap: Math.round(r.top - row.bottom), inCard: r.bottom <= cr.bottom + 1 && r.top >= cr.top, scrolled: c.scrollTop, overV: r.bottom > v.top, onTop: !!(top && u.contains(top)) }; };
(async () => {
  const b = await chromium.launch(), errs = [];
  for (const [w, h, mob] of [[1440, 900], [1280, 720], [390, 844, 1]]) {
    const { ctx, pg } = await pageA(b, mob ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } });
    await pg.fill('#kmStQ', 'Genfergasse 12, bern'); await pg.press('#kmStQ', 'Enter'); await pg.waitForTimeout(800);
    const g = await pg.evaluate(GEO);
    ok(g.n === 4 && g.gap >= 0 && g.gap <= 8 && g.inCard && g.scrolled === 0 && g.onTop, w + ' px: 4 Treffer direkt unter dem Suchfeld (Abstand ' + g.gap + ' px), sichtbar ohne Scrollen, obenauf' + (g.overV ? ' (über den Vorlagen)' : ''));
    if (!mob) {
      await pg.keyboard.press('ArrowDown'); ok(await pg.evaluate(() => document.activeElement.classList.contains('kmhit') && /Genfergasse 12/.test(document.activeElement.textContent)), '↓ springt zum ersten Treffer');
      await pg.keyboard.press('ArrowDown'); ok(await pg.evaluate(() => /Genfergasse 1 /.test(document.activeElement.textContent + ' ')), '↓ nächster Treffer');
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
      ok(await pg.evaluate(() => !!document.querySelector('.kmstart') && document.querySelectorAll('#kmStHits .kmhit').length === 0 && document.activeElement.id === 'kmStQ' && document.querySelector('#kmStQ').value === 'Genfergasse 12, bern'), 'Esc schliesst nur die Liste (Startkarte und Eingabe bleiben)');
      await pg.press('#kmStQ', 'Enter'); await pg.waitForTimeout(800);
      if (w === 1440) { await pg.addScriptTag({ path: AXE }); const ax = await pg.evaluate(() => axe.run('.kmstart').then(r => r.violations.map(v => v.id + ' ' + v.nodes[0].target))); ok(ax.length === 0, 'Startkarte mit Trefferliste ohne axe-Verstösse ' + ax.join('|')); }
    }
    await pg.click('#kmStHits .kmhit >> nth=0'); await pg.waitForTimeout(600);
    const c = await pg.evaluate(() => { const m = window.__KM.map(), c = m.getCenter(); return { lat: c.lat, z: m.getZoom(), hits: document.querySelectorAll('#kmStHits .kmhit').length }; });
    ok(Math.abs(c.lat - 46.9497) < 0.001 && c.z >= 17 && c.hits === 0, w + ' px: Wahl → Karte bei Genfergasse 12 (Zoom ' + c.z + '), Liste zu');
    if (!mob) { await pg.focus('#kmStQ'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); ok(!(await pg.locator('.kmstart').count()), 'Esc ohne Liste schliesst die Startkarte'); }
    else ok(!(await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'Handy: kein Seitenüberlauf');
    errs.push(...pg.errs); await ctx.close();
  }
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
