/* t157: Neues Projekt im Planungsfokus + Sichern-Erinnerung (30.11.2026)
   - «Neues Projekt» im Projekt-Panel, in der Leiste (Ausgabe › Datei) und mit Strg+K; mit Inhalt Rückfrage «Als JSON sichern und neu / Ohne Sichern neu / Abbrechen»
   - Abbrechen: nichts passiert; Als JSON sichern: Datei wird heruntergeladen, danach leeres Projekt mit Startkarte; Rückgängig stellt das alte Projekt her
   - Sichern-Erinnerung: nach N Änderungen (Testhilfe __LVD_SVR) Leiste «Jetzt sichern / Später»; «Später» blendet aus; Sichern setzt den Zähler zurück */
process.env.LVD_LAYOUT_A = '1';
const K = require('./lib/k.js'), { chromium, ok, INDEX, AXE } = K;
const STUB = r => /wmts|wms\.geo|api3|SearchServer|cadastral|3d\.geo|profile\.json|geodienste/.test(r.request().url()) ? r.fulfill({ status: 204 }) : r.fallback();
(async () => {
  const b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }), pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await ctx.addInitScript(() => { if (!localStorage.getItem('t157')) { localStorage.setItem('lvd-layout', 'classic'); localStorage.setItem('t157', '1'); } window.__LVD_SVR = { min: 60, n: 4 }; });
  await pg.route('**/*', STUB); await pg.goto(process.env.LVD_URL || INDEX); await pg.waitForTimeout(3000); await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(800);
  await pg.evaluate(() => localStorage.setItem('lvd-layout', 'a')); await pg.click('#bLyMap'); await pg.waitForSelector('dialog.kmlya[open] #lyKpi .lyk-net', { timeout: 30000 }); await pg.waitForTimeout(1200);
  // Erinnerung
  ok(!(await pg.locator('#lvSvr').count()), 'direkt nach dem Laden keine Erinnerung');
  for (let i = 0; i < 4; i++) { await pg.evaluate(() => { const l = window.__KM.M().lines[0]; l.pts[0][0] += 0.01; }); await pg.evaluate(() => { const u = document.querySelector('#kmToolsBody [data-k=mpaint]'); u.click(); u.click(); }); await pg.evaluate(() => window.__LVD.commit && 0); await pg.evaluate(() => { const S = window.__LVD.S(); S.kopf.bemerkung = 'x' + Math.random(); window.__LVD.commit(); }); await pg.waitForTimeout(1700); }
  await pg.waitForSelector('dialog.kmlya[open] #lvSvr', { timeout: 5000 }).catch(() => {});
  let sv = await pg.evaluate(() => { const b = document.querySelector('#lvSvr'); return b ? { t: b.textContent, inDlg: !!b.closest('dialog.kmlya'), vis: b.getBoundingClientRect().height > 0 } : null; });
  ok(sv && sv.inDlg && sv.vis && /4 Änderungen seit \d+ Min\. nur im Browser gespeichert/.test(sv.t) && /Jetzt sichern/.test(sv.t) && /Später/.test(sv.t), 'nach 4 Änderungen (Test) Leiste im Planungsfokus: ' + (sv && sv.t));
  await pg.addScriptTag({ path: AXE }); let ax = await pg.evaluate(() => axe.run('#lvSvr').then(r => r.violations.map(v => v.id + ' ' + v.nodes[0].target))); ok(ax.length === 0, 'Erinnerung ohne axe-Verstösse ' + ax.join('|'));
  await pg.click('#lvSvr [data-svr=later]'); await pg.waitForTimeout(300); ok(!(await pg.locator('#lvSvr').count()), '«Später» blendet aus');
  await pg.evaluate(() => { const S = window.__LVD.S(); S.kopf.bemerkung = 'y'; window.__LVD.commit(); }); await pg.waitForTimeout(400); ok(!(await pg.locator('#lvSvr').count()), 'nach «Später» vorerst keine neue Erinnerung');
  // Neues Projekt: Knöpfe
  const np = await pg.evaluate(() => ({ rb: !!document.querySelector('.lyrb [data-rb="[data-k=newproj]"]'), hid: !!document.querySelector('dialog.kmlya [data-k=newproj]') }));
  await pg.click('.lynav [data-ly=proj]'); await pg.waitForTimeout(400); const pb = pg.locator('#lyProjD [data-k=newproj]');
  ok(np.rb && np.hid && await pb.count() === 1, '«Neues Projekt» im Projekt-Panel und in der Leiste Ausgabe › Datei');
  await pb.click(); await pg.waitForTimeout(400);
  const ask = await pg.evaluate(() => { const a = document.querySelector('#kmNewP'); return a ? { t: a.textContent, role: a.getAttribute('role'), foc: document.activeElement && document.activeElement.getAttribute('data-np') } : null; });
  ok(ask && ask.role === 'alertdialog' && /Beispielprojekt/.test(ask.t) && /Als JSON sichern und neu/.test(ask.t) && /Ohne Sichern neu/.test(ask.t) && ask.foc === 'save', 'Rückfrage mit Projektname, drei Möglichkeiten, Fokus auf «sichern»');
  ax = await pg.evaluate(() => axe.run('#kmNewP').then(r => r.violations.map(v => v.id + ' ' + v.nodes[0].target))); ok(ax.length === 0, 'Rückfrage ohne axe-Verstösse ' + ax.join('|'));
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); ok(!(await pg.locator('#kmNewP').count()) && /Dorfstrasse/.test(await pg.evaluate(() => window.__LVD.S().kopf.projekt || '')), 'Esc/Abbrechen: nichts geändert');
  await pg.evaluate(() => document.querySelector('dialog.kmlya [data-k=newproj]').click()); await pg.waitForTimeout(400);
  const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 10000 }), pg.click('#kmNewP [data-np=save]')]);
  ok(/\.json$/.test(dl.suggestedFilename()), 'JSON gesichert: ' + dl.suggestedFilename());
  await pg.waitForSelector('dialog.kmlya[open] .kmstart', { timeout: 20000 }).catch(() => {}); await pg.waitForTimeout(1500);
  const st = await pg.evaluate(() => ({ start: !!document.querySelector('dialog.kmlya[open] .kmstart'), proj: window.__LVD.S().kopf.projekt || '', lines: (window.__LVD.S().karte.lines || []).length, toast: [...document.querySelectorAll('dialog.kmlya .kmtoast')].map(x => x.textContent).pop() || '' }));
  ok(st.start && !st.proj && !st.lines && /neues Projekt gestartet/.test(st.toast), 'neues leeres Projekt, Startkarte im Planungsfokus (' + st.toast + ')');
  await pg.evaluate(() => { const x = [...document.querySelectorAll('dialog.kmlya .kmtoast button')].find(b => /Rückgängig/.test(b.textContent)); x.click(); }); await pg.waitForTimeout(2500);
  ok(/Dorfstrasse/.test(await pg.evaluate(() => window.__LVD.S().kopf.projekt || '')) && await pg.locator('dialog.kmlya[open]').count() === 1, 'Rückgängig: altes Projekt wieder da, Planungsfokus offen');
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
