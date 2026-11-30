/* t158: Rechtsklick nur mit sinnvollen Einträgen (30.11.2026), Layout A
   - beim Zeichnen einer Linie: «Linie hier beenden», «Letzten Punkt entfernen», «Hier mit neuem Schacht/Abzweiger beenden», ggf. «An Schacht … anschliessen» –
     kein «Löschen», «Kopieren», «Schacht setzen» (vorher traf der Rechtsklick die offene Linie)
   - auf Objekt: nur Objektbefehle (inkl. «Pinsel: Eigenschaften von hier übertragen»), keine Setzen-Befehle
   - leere Karte: Modus «Einfach» kurz (Linie, Schacht, Werkloch …), «Experte» alles (Sondage, Fläche …) */
process.env.LVD_LAYOUT_A = '1';
const K = require('./lib/k.js'), { chromium, ok, INDEX, AXE } = K;
const STUB = r => /wmts|wms\.geo|api3|SearchServer|cadastral|3d\.geo|profile\.json|geodienste/.test(r.request().url()) ? r.fulfill({ status: 204 }) : r.fallback();
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.addInitScript(() => { if (!localStorage.getItem('t158')) { localStorage.setItem('lvd-layout', 'a'); localStorage.setItem('t158', '1'); localStorage.setItem('lvd-uimode', 's'); } window.__LVD_START_OFF = 1; });
  await pg.route('**/*', STUB); await pg.goto(process.env.LVD_URL || INDEX); await pg.waitForSelector('dialog.kmlya[open] #lyKpi', { timeout: 30000 }); await pg.waitForTimeout(1200);
  await pg.evaluate(() => window.__KM.map().setView(KARTE.toWGS(2759175, 1191000), 19, { animate: false })); await pg.waitForTimeout(500);
  const bb = await pg.locator('#kmMap').boundingBox(), P = (fx, fy) => ({ x: bb.x + bb.width * fx, y: bb.y + bb.height * fy });
  const menu = () => pg.evaluate(() => { const m = document.querySelector('#kmCtx'); return m && !m.hidden ? { t: (m.querySelector('.kmask-t') || {}).textContent, b: [...m.querySelectorAll('button')].map(x => x.textContent) } : null; });
  const rc = async (fx, fy) => { const p = P(fx, fy); await pg.mouse.click(p.x, p.y, { button: 'right' }); await pg.waitForTimeout(400); return menu(); };
  const pick = async re => { await pg.evaluate(src => { const r = new RegExp(src); [...document.querySelectorAll('#kmCtx button')].find(x => r.test(x.textContent)).click(); }, re.source); await pg.waitForTimeout(500); };
  // Linie zeichnen
  await pg.click('#kmToolsBody [data-k=mline]'); await pg.waitForTimeout(200);
  for (const f of [[0.3, 0.5], [0.45, 0.5]]) { const p = P(f[0], f[1]); await pg.mouse.click(p.x, p.y); await pg.waitForTimeout(250); }
  let m = await rc(0.6, 0.5);
  ok(m && m.t === 'Linie zeichnen' && m.b.some(x => /^Linie hier beenden$/.test(x)) && m.b.some(x => /^Letzten Punkt entfernen \(2\)$/.test(x)) && m.b.some(x => /neuem Schacht beenden/.test(x)) && m.b.some(x => /Abzweiger beenden/.test(x)), 'beim Zeichnen: Zeichenbefehle (' + (m && m.b.slice(0, 4).join(' | ')) + ')');
  ok(m && !m.b.some(x => /Löschen|Kopieren|Schacht setzen|Werkloch setzen|Ähnliche/.test(x)), 'beim Zeichnen kein «Löschen», «Kopieren», «Schacht setzen»');
  await pg.addScriptTag({ path: AXE }); const ax = await pg.evaluate(() => axe.run('#kmCtx').then(r => r.violations.map(v => v.id + ' ' + v.nodes[0].target))); ok(ax.length === 0, 'Menü ohne axe-Verstösse ' + ax.join('|'));
  await pick(/^Letzten Punkt entfernen/); let L = await pg.evaluate(() => { const M = window.__KM.M(); return M.lines.map(l => l.pts.length); });
  ok(L.length === 1 && L[0] === 1, '«Letzten Punkt entfernen»: Linie hat noch 1 Punkt, Zeichnen läuft weiter');
  m = await rc(0.6, 0.5); await pick(/neuem Schacht beenden/);
  const r = await pg.evaluate(() => { const M = window.__KM.M(), l = M.lines[0], p = M.pts.find(x => x.id === l.e); return { n: l.pts.length, e: !!p, at: p && l.pts[l.pts.length - 1][0] === p.pt[0], ask: !document.querySelector('#kmAsk') || document.querySelector('#kmAsk').hidden }; });
  ok(r.n === 2 && r.e && r.at && r.ask, '«Hier mit neuem Schacht beenden»: Linie endet am neuen Schacht, keine weitere Rückfrage');
  // auf Objekt
  await pg.click('#kmToolsBody [data-k=mline]'); await pg.waitForTimeout(200); if (await pg.evaluate(() => document.querySelector('#kmToolsBody [data-k=mline]').getAttribute('aria-pressed') === 'true')) { await pg.click('#kmToolsBody [data-k=mline]'); await pg.waitForTimeout(200); }
  m = await rc(0.375, 0.5);
  ok(m && /Linie 1/.test(m.t) && m.b.some(x => /Pinsel: Eigenschaften von hier übertragen/.test(x)) && m.b.some(x => /Löschen/.test(x)) && !m.b.some(x => /Schacht setzen|Werkloch setzen|Linie hier starten/.test(x)), 'auf Objekt: nur Objektbefehle inkl. Pinsel (' + (m && m.b.length) + ' Einträge)');
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
  // leere Karte: Einfach vs. Experte
  await pg.evaluate(() => window.__LYCMD.mode('e')); await pg.waitForTimeout(300); m = await rc(0.5, 0.2);
  const nE = m ? m.b.length : 0; ok(m && m.b.some(x => /Linie hier starten/.test(x)) && m.b.some(x => /Schacht setzen/.test(x)) && !m.b.some(x => /Sondage|Fläche|Gebäudeeinführung/.test(x)), 'Einfach: kurzes Menü (' + (m && m.b.join(' | ')) + ')');
  await pg.keyboard.press('Escape'); await pg.evaluate(() => window.__LYCMD.mode('x')); await pg.waitForTimeout(300); m = await rc(0.5, 0.2);
  ok(m && m.b.some(x => /Sondage/.test(x)) && m.b.some(x => /Fläche/.test(x)) && m.b.length > nE, 'Experte: alles (' + (m && m.b.length) + ' statt ' + nE + ' Einträge)');
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
