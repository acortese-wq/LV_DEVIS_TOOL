/* t149: UX-Runde 2 (25.11.2026) Punkt 2 – mehr Platz für die Karte (Layout A)
   - ohne gespeicherte Wahl: unterer Bereich eingeklappt, Multifunktionsleiste unter 1000 px Bildschirmhöhe minimiert
   - 1440×900: sichtbare Karte ≥ 60 % der Höhe (vorher 36 %); 1920×1080: Leiste offen, Karte trotzdem ≥ 60 %
   - Kennzahl anklicken öffnet den passenden Reiter (Kosten → «Kosten», Länge → «Ausmass»), Fokus auf dem Reiter; Tastatur (Enter)
   - eigene Wahl geht vor (lvd-ly-dock, lvd-ribbon) und gilt beim nächsten Öffnen; nie im Projekt
   - Handy: Tipp auf eine Kennzahl zeigt weiterhin alle Kennzahlen (kein unterer Bereich); axe ohne Verstösse */
process.env.LVD_LAYOUT_A = '1';
const K = require('./lib/k.js'), { chromium, ok, INDEX, AXE } = K;
const STUB = r => /wmts|wms\.geo|api3|SearchServer|cadastral|3d\.geo|profile\.json|geodienste/.test(r.request().url()) ? r.fulfill({ status: 204 }) : r.fallback();
const VIS = () => { const mm = document.querySelector('#kmMap'), m = mm.getBoundingClientRect(), cx = m.left + m.width / 2; let v = 0; for (let y = 0; y < innerHeight; y += 2) { const e = document.elementFromPoint(cx, y); if (e && mm.contains(e)) v += 2; } return Math.round(v / innerHeight * 100); };
const ST = () => ({ dockC: document.querySelector('dialog.kmlya').classList.contains('lydock-c'), rbMin: (document.querySelector('[data-rbmin]') || {}).getAttribute && document.querySelector('[data-rbmin]').getAttribute('aria-expanded') === 'false', tab: (document.querySelector('.lydtabs [aria-selected=true]') || {}).id, foc: document.activeElement && document.activeElement.id });
async function open(b, w, h, mob) {
  const keep = null, ctx = await b.newContext(mob ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } });
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(e.message)); pg.on('dialog', d => d.accept());
  if (!keep) await ctx.addInitScript(() => { if (!localStorage.getItem('t149')) { localStorage.setItem('lvd-layout', 'classic'); localStorage.setItem('t149', '1'); }   /* Merker im localStorage: sessionStorage ging bei file:// nach dem Neuladen gelegentlich verloren */ window.__LVD_START_OFF = 1; });
  await pg.route('**/*', STUB); await pg.goto(process.env.LVD_URL || INDEX); await pg.waitForTimeout(1500);
  if (!keep) { await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(1000); await pg.evaluate(() => localStorage.setItem('lvd-layout', 'a')); await pg.click('#bLyMap'); }
  for (let t = 0; t < 40 && !(await pg.locator('dialog.kmlya[open]').count()); t++) await pg.waitForTimeout(250);
  await pg.waitForSelector('dialog.kmlya[open] #lyKpi .lyk-net', { timeout: 30000 }); await pg.waitForTimeout(2000); return { ctx, pg };
}
(async () => {
  const b = await chromium.launch(), errs = [];
  // 1440×900
  let { ctx, pg } = await open(b, 1440, 900);
  let s = await pg.evaluate(ST), v = await pg.evaluate(VIS);
  ok(s.dockC && s.rbMin, '1440×900 ohne gespeicherte Wahl: unterer Bereich eingeklappt, Multifunktionsleiste minimiert');
  ok(v >= 60, '1440×900: sichtbare Karte ' + v + ' % der Bildschirmhöhe (vorher 36 %)');
  const kb = await pg.evaluate(() => [...document.querySelectorAll('#lyKpi button.lyc')].map(x => x.getAttribute('data-lykd') + ':' + x.textContent.trim().slice(0, 12)));
  ok(kb.length >= 5 && kb.filter(x => /^kost/.test(x)).length >= 2 && kb.filter(x => /^aus/.test(x)).length >= 3, 'Kennzahlen sind Knöpfe (' + kb.join(' | ') + ')');
  ok(/Kosten/.test(await pg.getAttribute('#lyKpi .lyk-net', 'title')), 'Knopf erklärt sein Ziel: ' + await pg.getAttribute('#lyKpi .lyk-net', 'title'));
  await pg.click('#lyKpi .lyk-net'); await pg.waitForTimeout(400); s = await pg.evaluate(ST);
  ok(!s.dockC && s.tab === 'lyT_kost' && s.foc === 'lyT_kost' && await pg.isVisible('#lyP_kost'), 'Klick auf «Kosten exkl. MWST» öffnet den Reiter Kosten, Fokus auf dem Reiter');
  await pg.focus('#lyKpi .lyk-len'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(400); s = await pg.evaluate(ST);
  ok(!s.dockC && s.tab === 'lyT_aus' && await pg.isVisible('#lyP_aus'), 'Tastatur: Enter auf «Länge» öffnet den Reiter Ausmass');
  await pg.click('[data-rbmin]'); await pg.waitForTimeout(300);
  const ls = await pg.evaluate(() => ({ d: localStorage.getItem('lvd-ly-dock'), r: localStorage.getItem('lvd-ribbon'), inS: /lvd-ly-dock|lvd-ribbon|"dockC"/.test(JSON.stringify(window.__LVD.S())) }));
  ok(/"c":false/.test(ls.d || '') && /"m":false/.test(ls.r || '') && !ls.inS, 'Wahl gemerkt (lvd-ly-dock, lvd-ribbon), nicht im Projekt');
  await pg.addScriptTag({ path: AXE }); const ax = await pg.evaluate(() => axe.run('.lybar').then(r => r.violations.map(v => v.id + ' ' + v.nodes[0].target)));
  ok(ax.length === 0, 'Kennzahlenleiste ohne axe-Verstösse ' + ax.join('|'));
  // «Neuladen»: Arbeitsplatz schliessen und neu öffnen – liest Vorgaben wieder aus dem Speicher (echtes reload/neue Seite verliert bei file:// in Chromium gelegentlich localStorage-Schreibvorgänge)
  await pg.evaluate(() => document.querySelector('dialog.kmlya').close()); await pg.waitForTimeout(500); await pg.evaluate(() => document.querySelector('#bLyMap').click());
  await pg.waitForSelector('dialog.kmlya[open] #lyKpi .lyk-net', { timeout: 30000 }); await pg.waitForTimeout(2000); s = await pg.evaluate(ST);
  ok(!s.dockC && !s.rbMin && s.tab === 'lyT_aus', 'neu geöffnet: eigene Wahl gilt (unten offen auf Ausmass, Leiste offen)');
  errs.push(...pg.errs); await ctx.close();
  // 1920×1080
  ({ ctx, pg } = await open(b, 1920, 1080)); s = await pg.evaluate(ST); v = await pg.evaluate(VIS);
  ok(s.dockC && !s.rbMin && v >= 60, '1920×1080: Leiste offen (Platz genug), unten eingeklappt, Karte ' + v + ' % ' + JSON.stringify(s));
  errs.push(...pg.errs); await ctx.close();
  // Handy
  ({ ctx, pg } = await open(b, 390, 844, true));
  const m = await pg.evaluate(() => { const k = document.querySelector('#lyKpi'); k.querySelector('.lyk-net').click(); return { all: k.classList.contains('all'), dock: document.querySelector('dialog.kmlya').classList.contains('lydock-c') }; });
  const ovf = await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  ok(m.all && !ovf, 'Handy: Tipp auf Kennzahl zeigt alle Kennzahlen, kein Seitenüberlauf');
  errs.push(...pg.errs); await ctx.close();
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|'));
  await b.close();
})();
