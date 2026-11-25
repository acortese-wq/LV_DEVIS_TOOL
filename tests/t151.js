/* t151: UX-Runde 2 (25.11.2026) Punkt 4 – ein Status-Element statt drei Signalen in der Kennzahlenleiste (Layout A)
   - vorher: Status «Hinweise prüfen», Knopf «⚑ 10 Hinweise», Etikett «⚠ 8 offen (nicht im Total)»
   - nachher: ein Knopf «Status: Hinweise prüfen · 10 Hinweise · 8 offen»; Titel erklärt «nicht im Total»; Klick oder Enter öffnet den Reiter Hinweise (mit Zeile zu den offenen Positionen)
   - leeres Projekt: «Leer» ohne Zähler; Französisch übersetzt; Handy ohne Überlauf; axe ohne Verstösse */
process.env.LVD_LAYOUT_A = '1';
const K = require('./lib/k.js'), { chromium, ok, INDEX, AXE } = K;
const STUB = r => /wmts|wms\.geo|api3|SearchServer|cadastral|3d\.geo|profile\.json|geodienste/.test(r.request().url()) ? r.fulfill({ status: 204 }) : r.fallback();
async function open(b, w, h, mob, demo) {
  const ctx = await b.newContext(mob ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } }); const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(e.message)); pg.on('dialog', d => d.accept());
  await ctx.addInitScript(d => { if (!sessionStorage.getItem('t151')) { localStorage.setItem('lvd-layout', d ? 'classic' : 'a'); sessionStorage.setItem('t151', '1'); } window.__LVD_START_OFF = 1; }, demo);
  await pg.route('**/*', STUB); await pg.goto(process.env.LVD_URL || INDEX); await pg.waitForTimeout(1500);
  if (demo) { await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(1000); await pg.evaluate(() => localStorage.setItem('lvd-layout', 'a')); await pg.click('#bLyMap'); }
  for (let t = 0; t < 40 && !(await pg.locator('dialog.kmlya[open]').count()); t++) await pg.waitForTimeout(250); await pg.waitForTimeout(2000); return { ctx, pg };
}
const BAR = () => { const s = document.querySelectorAll('[data-lywarn]'), b = s[0]; return { n: s.length, old: document.querySelectorAll('.lywarnb, .lyoffb').length, txt: b ? b.textContent.replace(/\s+/g, ' ').trim() : '', title: b ? b.title : '', st: (document.querySelector('#lySt') || {}).textContent, kpi: document.querySelector('#lyKpi').textContent, oS: (window.__LVD.S().offen || []).length }; };
(async () => {
  const b = await chromium.launch(), errs = [];
  let { ctx, pg } = await open(b, 1440, 900, false, true);
  let r = await pg.evaluate(BAR);
  ok(r.n === 1 && r.old === 0, 'genau ein Status-Element, alte Signale «⚑ Hinweise» und «⚠ offen» entfernt');
  ok(/^Status Hinweise prüfen \d+ Hinweise · \d+ offen$/.test(r.txt) && r.st === 'Hinweise prüfen', 'Status mit Zähler: «' + r.txt + '»');
  ok(!/Hinweis|offen/.test(r.kpi), 'Kennzahlen ohne Hinweis-/Offen-Etiketten');
  ok(/nicht im Total/.test(r.title) && /Klick öffnet die Hinweise/.test(r.title), 'Titel erklärt: ' + r.title);
  await pg.click('[data-lywarn]'); await pg.waitForTimeout(400);
  const w = await pg.evaluate(() => ({ c: document.querySelector('dialog.kmlya').classList.contains('lydock-c'), tab: (document.querySelector('.lydtabs [aria-selected=true]') || {}).id, foc: document.activeElement.id, off: (document.querySelector('#lyP_warn .lyoff') || {}).textContent || '' }));
  ok(!w.c && w.tab === 'lyT_warn' && w.foc === 'lyT_warn' && /offen/.test(w.off), 'Klick öffnet den Reiter Hinweise (Fokus dort), mit Zeile «' + w.off.trim().slice(0, 50) + '»');
  await pg.click('[data-dcol]'); await pg.waitForTimeout(300); await pg.focus('[data-lywarn]'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(400);
  ok(await pg.evaluate(() => !document.querySelector('dialog.kmlya').classList.contains('lydock-c') && document.querySelector('#lyT_warn').getAttribute('aria-selected') === 'true'), 'Tastatur: Enter auf dem Status öffnet die Hinweise');
  await pg.addScriptTag({ path: AXE }); let ax = await pg.evaluate(() => axe.run('.lybar').then(r => r.violations.map(v => v.id + ' ' + v.nodes[0].target)));
  ok(ax.length === 0, 'Kennzahlenleiste ohne axe-Verstösse ' + ax.join('|'));
  await pg.click('[data-lylang=fr]'); for (let t = 0; t < 40 && !(await pg.locator('dialog.kmlya[open]').count()); t++) await pg.waitForTimeout(250); await pg.waitForTimeout(1500);
  r = await pg.evaluate(BAR); ok(/\d+ remarques · \d+ ouvert\(s\)/.test(r.txt) && /pas dans le total/.test(r.title), 'FR: «' + r.txt + '»');
  errs.push(...pg.errs); await ctx.close();
  // leeres Projekt
  ({ ctx, pg } = await open(b, 1440, 900, false, false)); r = await pg.evaluate(BAR);
  ok(r.n === 1 && r.st === 'Leer' && !/offen/.test(r.txt), 'leeres Projekt: «' + r.txt + '» (Pflichtangabe des leeren Datensatzes zählt als Hinweis), kein «offen»');
  errs.push(...pg.errs); await ctx.close();
  // Handy
  ({ ctx, pg } = await open(b, 390, 844, true, true));
  const m = await pg.evaluate(() => { const s = document.querySelector('[data-lywarn]'), r = s.getBoundingClientRect(); return { vis: r.width > 0 && r.right <= innerWidth + 1, ovf: document.documentElement.scrollWidth > innerWidth + 1, h: r.height }; });
  ok(m.vis && !m.ovf && m.h >= 24, 'Handy: Status sichtbar, kein Seitenüberlauf');
  errs.push(...pg.errs); await ctx.close();
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
