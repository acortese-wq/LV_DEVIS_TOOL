/* t150: UX-Runde 2 (25.11.2026) Punkt 3 – keine doppelten Befehle zwischen Multifunktionsleiste und Werkzeugspalte (Layout A)
   - Leiste nur noch Analyse / Ausgabe / Ansicht (vorher 8 Register, 59 Befehle, davon 34 doppelt mit der Werkzeugspalte)
   - Zeichnen, Ändern, Beschriften, Einfügen bleiben vollständig in der Werkzeugspalte und in der Befehlsleiste (Strg+K)
   - alle Modi (Einfach/Standard/Experte): kein Befehl doppelt; axe ohne Verstösse */
process.env.LVD_LAYOUT_A = '1';
const K = require('./lib/k.js'), { chromium, ok, INDEX, AXE } = K;
const STUB = r => /wmts|wms\.geo|api3|SearchServer|cadastral|3d\.geo|profile\.json|geodienste/.test(r.request().url()) ? r.fulfill({ status: 204 }) : r.fallback();
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.addInitScript(() => { if (!sessionStorage.getItem('t150')) { localStorage.setItem('lvd-layout', 'classic'); sessionStorage.setItem('t150', '1'); } window.__LVD_START_OFF = 1; });
  await pg.route('**/*', STUB); await pg.goto(process.env.LVD_URL || INDEX); await pg.waitForTimeout(1500);
  await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(1000); await pg.evaluate(() => localStorage.setItem('lvd-layout', 'a')); await pg.click('#bLyMap'); await pg.waitForTimeout(2500);
  const R = () => pg.evaluate(() => { const rb = [...document.querySelectorAll('.lyrb [data-rb]')].map(x => x.getAttribute('data-rb')); const tools = [...document.querySelectorAll('#kmToolsBody [data-k], #kmToolsBody [data-eop]')];
    const dup = rb.filter(s => { const t = document.querySelector(s); return t && tools.includes(t); }); return { tabs: [...document.querySelectorAll('.lyrb [role=tab]')].map(x => x.textContent).join('|'), n: rb.length, dup };
  });
  for (const m of ['s', 'x', 'e']) {
    await pg.evaluate(m => window.__LYCMD.mode(m), m); await pg.waitForTimeout(300); const r = await R();
    ok(r.tabs === 'Analyse|Ausgabe|Ansicht' && r.n > 0 && r.n <= 26 && r.dup.length === 0, 'Modus ' + m + ': Register ' + r.tabs + ', ' + r.n + ' Befehle, doppelt mit Werkzeugspalte: ' + r.dup.length);
  }
  await pg.evaluate(() => window.__LYCMD.mode('s')); await pg.waitForTimeout(300);
  const col = await pg.evaluate(() => ['medit', 'mline', 'end', 'route', 'mpt', 'mabz', 'mwl', 'mgeb', 'msond', 'marea', 'avfl', 'mtext', 'marrow', 'msline', 'mrect', 'mruler', 'dxfin', 'undo', 'redo', 'clear'].filter(k => !document.querySelector('#kmToolsBody [data-k=' + k + ']')));
  ok(col.length === 0, 'Werkzeugspalte vollständig (Zeichnen, Beschriften, Messen, Import, Rückgängig) ' + col.join(','));
  await pg.evaluate(() => window.__LYCMD.open()); await pg.waitForTimeout(300); await pg.keyboard.type('Linie zeichnen'); await pg.waitForTimeout(300);
  const hit = await pg.evaluate(() => [...document.querySelectorAll('#lykL [role=option]')].map(x => x.textContent).slice(0, 3));
  ok(hit.some(t => /Linie zeichnen/.test(t)), 'Befehlsleiste (Strg+K) findet «Linie zeichnen»: ' + hit[0]);
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
  await pg.evaluate(() => window.__LYRB.min(false)); await pg.waitForTimeout(200);
  await pg.addScriptTag({ path: AXE }); const ax = await pg.evaluate(() => axe.run(document.querySelector('.lyrb'), { rules: { region: { enabled: false } } }).then(r => r.violations.map(v => v.id + ':' + v.nodes.length)));
  ok(ax.length === 0, 'Multifunktionsleiste ohne axe-Verstösse ' + ax.join('|'));
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
