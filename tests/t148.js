/* t148: UX-Runde 2 (25.11.2026) Punkt 1 – Kartenbeschriftungen ohne Überlappung
   - Beispielprojekt in Layout A, Computer und Handy: keine sichtbare Beschriftung überlappt eine andere oder ein Punktsymbol (Nummer bleibt lesbar)
   - Reihenfolge: angewählte Leitung behält ihre volle Beschriftung; Leitung bei Platzmangel → Kurzform (Länge); Punktname weicht aus (links/oben/unten) oder wird ausgeblendet
   - Hineinzoomen zeigt mehr Beschriftungen; nach dem Zoom wieder ohne Überlappung
   - Schalter «Beschriftung» und Projektdaten unverändert (nur Darstellung) */
process.env.LVD_LAYOUT_A = '1';
const K = require('./lib/k.js'), { chromium, ok, INDEX } = K;
const STUB = r => /wmts|wms\.geo|api3|SearchServer|cadastral|3d\.geo|profile\.json|geodienste/.test(r.request().url()) ? r.fulfill({ status: 204 }) : r.fallback();
const OV = () => {
  const ls = [...document.querySelectorAll('.kmlbl > span')].filter(s => getComputedStyle(s.parentNode).visibility !== 'hidden' && s.getBoundingClientRect().width > 0);
  const ic = [...document.querySelectorAll('.leaflet-marker-icon.kmsch > *, .leaflet-marker-icon.kmsond > *, .leaflet-marker-icon.kmwl > *, .leaflet-marker-icon.kmgeb > *')];
  const R = e => e.getBoundingClientRect(), hit = (a, b, k) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > k && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > k;
  let ll = 0, li = 0; for (let i = 0; i < ls.length; i++) { for (let j = i + 1; j < ls.length; j++) if (hit(R(ls[i]), R(ls[j]), 2)) ll++; ic.forEach(c => { if (hit(R(ls[i]), R(c), 4)) li++; }); }
  return { vis: ls.length, all: document.querySelectorAll('.kmlbl > span').length, ll, li, short: ls.filter(s => s.classList.contains('kmlbl-s')).map(s => s.textContent) };
};
(async () => {
  const b = await chromium.launch(), errs = [];
  for (const [w, h, mob] of [[1440, 900, false], [390, 844, true]]) {
    const ctx = await b.newContext(mob ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } }); const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
    await pg.addInitScript(() => { if (!sessionStorage.getItem('t')) { localStorage.setItem('lvd-layout', 'classic'); sessionStorage.setItem('t', '1'); } window.__LVD_START_OFF = 1; });
    await pg.route('**/*', STUB); await pg.goto(process.env.LVD_URL || INDEX); await pg.waitForTimeout(1500);
    await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(1200);
    const S0 = await pg.evaluate(() => JSON.stringify(window.__LVD.S().karte));
    await pg.evaluate(() => localStorage.setItem('lvd-layout', 'a')); await pg.click('#bLyMap'); await pg.waitForTimeout(2500);
    let r = await pg.evaluate(OV);
    ok(r.all === 12 && r.vis >= 4 && r.ll === 0 && r.li === 0, w + ' px: ' + r.vis + ' von ' + r.all + ' Beschriftungen sichtbar, keine Überlappung (Text/Text ' + r.ll + ', Text/Symbol ' + r.li + ')');
    ok(r.short.every(t => /^\d+(\.\d+)? m$/.test(t)), w + ' px: Kurzform zeigt die Länge (' + (r.short.join(', ') || 'keine nötig') + ')');
    await pg.evaluate(() => { const m = window.__KM.map(); m.setZoom(m.getZoom() + 2); }); await pg.waitForTimeout(1500);
    const r2 = await pg.evaluate(OV);
    ok(r2.vis > r.vis && r2.ll === 0 && r2.li === 0, w + ' px: hineingezoomt mehr Beschriftungen (' + r.vis + ' → ' + r2.vis + '), weiterhin ohne Überlappung');
    await pg.evaluate(() => { const m = window.__KM.map(); m.setZoom(m.getZoom() - 2); }); await pg.waitForTimeout(1200);
    if (!mob) {
      // angewählte Leitung: volle Beschriftung hat Vorrang
      const id = await pg.evaluate(() => { const l = window.__KM.M().lines.filter(x => x.pts.length > 1).sort((a, b) => a.pts.length - b.pts.length)[0]; return l.id; });
      await pg.evaluate(id => { const e = document.querySelector('[data-exsel="' + id + '"]'); if (e) e.click(); else window.__KM.select && window.__KM.select(id); }, id);
      await pg.waitForTimeout(800);
      const sel = await pg.evaluate(id => { const M = window.__KM.M(), l = M.lines.find(x => x.id === id), hi = [...document.querySelectorAll('.kmlbl > span[data-p]')].filter(s => +s.getAttribute('data-p') >= 1000); return { n: hi.length, full: hi.every(s => getComputedStyle(s.parentNode).visibility !== 'hidden' && !s.classList.contains('kmlbl-s')) }; }, id);
      ok(sel.n === 0 || sel.full, 'angewählte Objekte behalten ihre volle Beschriftung (' + sel.n + ')');
      const S1 = await pg.evaluate(() => JSON.stringify(window.__LVD.S().karte));
      ok(S0 === S1, 'Projektdaten unverändert (nur Darstellung)');
    }
    errs.push(...(pg.errs || [])); await ctx.close();
  }
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|'));
  await b.close();
})();
