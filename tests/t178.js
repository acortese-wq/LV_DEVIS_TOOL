/* t178: UX-Runde 3 (02.01.2027) – was bei der Bedienung stört
   - Beispielprojekt bei leerem Projekt ohne Rückfrage; Brücke (Luft) zählt nicht als offene Änderung («In Datensätze übernehmen» ohne «(1)»)
   - Positionen (unterer Bereich): Tabellenkopf bleibt beim Scrollen unter der Suchleiste sichtbar
   - Zusammenfassung: Einzahl («1 Werkloch»), Bezeichnungen einzeilig; Statuszeile: Urheber ohne «…»
   - Zeichenleiste: «✓ Linie beenden» (Computer); Handy: einzeilig mit «✓ Linie beenden»/«↶», ohne Tastenziffern, «Assistent» verdeckt Startkarte/Leiste nicht, Hilfe «antippen»;
     Fremdleitung auf dem Handy mit «✓ Fertig»
     Lineal: «✓ Fertig» beendet die Messung; iPad quer (Touch > 860 px): «↶» und «✓ Fertig» ebenfalls
   - Mehrseitiges PDF: Seitenwahl mit Vorschaubildern statt Eingabefeld; Abbrechen ändert nichts
   - Klassische Ansicht: 12 Reiter ab 1366 px in einer Zeile */
process.env.LVD_LAYOUT_A = '1';
const K = require('./lib/k.js'), { chromium, ok, fs, INDEX, AXE, V } = K, { devices } = require('playwright');
const STUB = r => { const u = r.request().url();
  if (u.endsWith('pdf.min.js')) return r.fulfill({ body: fs.readFileSync(V.pdf), contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' } });
  if (u.endsWith('pdf.worker.min.js')) return r.fulfill({ body: fs.readFileSync(V.pdfWorker), contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' } });
  if (/wmts|geo\.admin|geodienste|jsdelivr|SearchServer|cadastral|overpass|routing/.test(u)) return r.fulfill({ status: 204, body: '' }); return r.fallback(); };
(async () => {
  const b = await chromium.launch(), errs = [];
  /* ---------- A: Computer, Planungsfokus ---------- */
  const pg = await b.newPage({ viewport: { width: 1440, height: 900 } }), dl = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => { dl.push(d.message().slice(0, 60)); d.accept(); });
  await pg.addInitScript(() => { if (!sessionStorage.getItem('t178')) { localStorage.clear(); localStorage.setItem('lvd-layout', 'a'); sessionStorage.setItem('t178', '1'); } });
  await pg.route('**/*', STUB); await pg.goto(INDEX); await pg.waitForSelector('.kmstart', { timeout: 30000 }); await pg.waitForTimeout(600);
  await pg.locator('.kmstart button', { hasText: /Beispielprojekt/ }).first().click(); await pg.waitForTimeout(2500);
  ok(dl.length === 0, 'Beispielprojekt bei leerem Projekt ohne Rückfrage ' + JSON.stringify(dl));
  const ap = await pg.evaluate(() => { const x = document.querySelector('[data-k=apply]'); return { t: x.textContent, d: x.disabled, luft: window.__KM.M().lines.filter(l => l.hzArt === 'luft' && !l.rid).length }; });
  ok(ap.luft === 1 && !/\(\d+\)/.test(ap.t) && ap.d, 'Brücke (Luft, ohne Datensatz): «In Datensätze übernehmen» ohne Zähler und inaktiv ' + JSON.stringify(ap));
  /* Zusammenfassung + Urheber */
  const sm = await pg.evaluate(() => { const s = document.querySelector('#kmSum'); return { txt: s.textContent, dtH: Math.max(...[...s.querySelectorAll('dt')].map(d => d.getBoundingClientRect().height)) }; });
  ok(/1 Werkloch\b/.test(sm.txt) && !/1 Werklöcher/.test(sm.txt) && /5 Schächte/.test(sm.txt) && /2 Gebäude/.test(sm.txt), 'Zusammenfassung: «5 Schächte · 1 Werkloch · 2 Gebäude»');
  ok(sm.dtH < 24, 'Zusammenfassung: Bezeichnungen einzeilig (' + Math.round(sm.dtH) + ' px)');
  const cr = await pg.evaluate(() => { const c = document.querySelector('.lycred'); return c ? { t: c.innerText.trim(), cut: c.scrollWidth > c.clientWidth + 1, ti: c.title } : null; });
  ok(cr && cr.t === 'App-Konzept und Urheber: Alessandro Cortese' && !cr.cut && /Fachliche Struktur/.test(cr.ti), 'Statuszeile: Urheber vollständig ohne «…», ganzer Text als Tooltip ' + JSON.stringify(cr));
  /* Positionen: Tabellenkopf beim Scrollen */
  await pg.locator('[role=tab]', { hasText: /^Positionen/ }).first().click(); await pg.waitForTimeout(1200);
  await pg.evaluate(() => { const p = document.querySelector('#lyP_pos'); p.scrollTop = 160; p.dispatchEvent(new Event('scroll')); }); await pg.waitForTimeout(300);
  const st = await pg.evaluate(() => { const p = document.querySelector('#lyP_pos'), th = p.querySelector('thead th'), tb = p.querySelector('.lyptools'), r = th.getBoundingClientRect(), t = tb.getBoundingClientRect(), hit = document.elementFromPoint(r.left + 30, r.top + r.height / 2); return { sc: p.scrollTop, thTop: Math.round(r.top), tbBot: Math.round(t.bottom), hitTh: !!(hit && hit.closest('thead')) }; });
  ok(st.sc > 100 && st.hitTh && Math.abs(st.thTop - st.tbBot) <= 4, 'Positionen: Tabellenkopf bleibt beim Scrollen direkt unter der Suchleiste sichtbar ' + JSON.stringify(st));
  /* Zeichenleiste am Computer */
  await pg.click('[data-k=mline]'); await pg.waitForTimeout(300); const bx = await pg.locator('#kmMap').boundingBox();
  await pg.mouse.click(bx.x + bx.width * 0.3, bx.y + bx.height * 0.25); await pg.waitForTimeout(150); await pg.mouse.click(bx.x + bx.width * 0.45, bx.y + bx.height * 0.28); await pg.waitForTimeout(300);
  const pd = await pg.evaluate(() => { const d = document.querySelector('#kmPal .kmpaldone'), u = document.querySelector('#kmPal .kmpalu'); return { d: d && d.getBoundingClientRect().width > 0 ? d.textContent : null, u: u ? getComputedStyle(u).display : null, kbd: document.querySelectorAll('#kmPal kbd').length, n: window.__KM.M().lines.length }; });
  ok(pd.d === '✓ Linie beenden' && pd.u === 'none' && pd.kbd === 4, 'Computer: Zeichenleiste mit «✓ Linie beenden», Tastenziffern bleiben ' + JSON.stringify(pd));
  await pg.click('#kmPal .kmpaldone'); await pg.waitForTimeout(600);
  const pe = await pg.evaluate(() => ({ d: !!document.querySelector('#kmPal .kmpaldone'), n: window.__KM.M().lines.length, last: window.__KM.M().lines.slice(-1)[0].pts.length }));
  ok(!pe.d && pe.n === pd.n && pe.last === 2, '«✓ Linie beenden» schliesst die Linie ab ' + JSON.stringify(pe));
  await pg.locator('#kmAsk button', { hasText: /Ohne Schacht/ }).first().click({ timeout: 3000 }).catch(() => {});
  await pg.click('[data-k=mline]'); await pg.waitForTimeout(200);   /* Werkzeug aus */
  /* Mehrseitiges PDF: Seitenwahl */
  const pp = await b.newPage(); await pp.setContent('<style>@page{size:A4;margin:0}body{margin:0}.p{height:296mm;display:flex;align-items:center;justify-content:center;font:bold 160px sans-serif;break-after:page}</style><div class="p">1</div><div class="p">2</div><div class="p">3</div>');
  const pdfPath = K.tmp('t178_') + 'drei-seiten.pdf'; await pp.pdf({ path: pdfPath, width: '210mm', height: '297mm', printBackground: true }); await pp.close();
  await pg.setInputFiles('#kmOvF', pdfPath); await pg.waitForSelector('dialog.kmpgdlg[open]', { timeout: 30000 });
  const pk = await pg.evaluate(() => [...document.querySelectorAll('.kmpgdlg .kmpgb')].map(x => x.textContent));
  ok(pk.length === 3 && pk[1] === 'Seite 2' && dl.length === 0, 'Mehrseitiges PDF: Seitenwahl mit 3 Seiten statt Eingabefeld ' + JSON.stringify(pk));
  await pg.waitForFunction(() => [...document.querySelectorAll('.kmpgdlg .kmpgi')].every(s => /url\(/.test(s.style.backgroundImage)), null, { timeout: 30000 }).catch(() => {});
  const nth = await pg.evaluate(() => [...document.querySelectorAll('.kmpgdlg .kmpgi')].filter(s => /url\(/.test(s.style.backgroundImage)).length); ok(nth === 3, 'Vorschaubilder aller Seiten: ' + nth);
  await pg.addScriptTag({ path: AXE }); const ax = await pg.evaluate(() => axe.run(document.querySelector('.kmpgdlg')).then(r => r.violations.map(v => v.id + ' ' + v.nodes[0].target)));
  ok(!ax.length, 'Seitenwahl ohne axe-Verstösse ' + JSON.stringify(ax));
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
  ok(await pg.evaluate(() => !document.querySelector('dialog.kmpgdlg') && !window.__KM.ov()), 'Esc: Seitenwahl zu, kein Plan eingesetzt');
  await pg.setInputFiles('#kmOvF', []); await pg.setInputFiles('#kmOvF', pdfPath); await pg.waitForSelector('dialog.kmpgdlg[open]', { timeout: 30000 });
  await pg.locator('.kmpgdlg .kmpgb', { hasText: 'Seite 2' }).click(); await pg.waitForSelector('.kmovimg', { state: 'attached', timeout: 30000 });
  ok(await pg.evaluate(() => !document.querySelector('dialog.kmpgdlg') && !!(window.__KM.ov() && window.__KM.ov().img)), 'Seite 2 gewählt: Plan eingesetzt, Dialog zu');
  await pg.close();
  /* ---------- B: Handy (iPhone 13), Planungsfokus ---------- */
  const ctx = await b.newContext(Object.assign({}, devices['iPhone 13'])), mp = await ctx.newPage(); mp.on('pageerror', e => errs.push(e.message)); mp.on('dialog', d => d.accept());
  await mp.addInitScript(() => { if (!sessionStorage.getItem('t178')) { localStorage.clear(); sessionStorage.setItem('t178', '1'); } });
  await mp.route('**/*', STUB); await mp.goto(INDEX); await mp.waitForSelector('.kmstart', { timeout: 30000 }); await mp.waitForTimeout(600);
  const fab = () => mp.evaluate(() => getComputedStyle(document.getElementById('chFab')).display);
  ok(await fab() === 'none', 'Handy: «Assistent» verdeckt die Startkarte nicht');
  await mp.locator('.kmstart button', { hasText: /Beispielprojekt/ }).first().tap(); await mp.waitForTimeout(2200);
  ok(await fab() !== 'none', 'Handy: «Assistent» nach der Startkarte wieder sichtbar');
  const tool = async re => { await mp.locator('.lymtab button', { hasText: /Werkzeuge/ }).tap(); await mp.waitForTimeout(600); await mp.locator('#kmToolsBody button', { hasText: re }).first().tap(); await mp.waitForTimeout(600); };
  await tool(/^Linie zeichnen$/);
  const hp = await mp.evaluate(() => document.getElementById('kmHelp').textContent); ok(/antippen/.test(hp) && !/Doppelklick|Pfeiltasten/.test(hp), 'Handy: Hilfe «antippen» statt Tastatur/Doppelklick');
  const mb = await mp.locator('#kmMap').boundingBox(), X = mb.x + mb.width / 2, Y = mb.y + mb.height * 0.3;
  await mp.touchscreen.tap(X - 110, Y); await mp.waitForTimeout(350); await mp.touchscreen.tap(X, Y - 30); await mp.waitForTimeout(350); await mp.touchscreen.tap(X + 110, Y + 10); await mp.waitForTimeout(500);
  const m1 = await mp.evaluate(() => { const p = document.getElementById('kmPal'), d = p.querySelector('.kmpaldone'), u = p.querySelector('.kmpalu'), r = p.getBoundingClientRect(); return { h: Math.round(r.height), d: !!d && d.getBoundingClientRect().width > 0 && d.getBoundingClientRect().left >= r.left - 1, u: !!u && getComputedStyle(u).display !== 'none', kbd: [...p.querySelectorAll('kbd')].some(k => getComputedStyle(k).display !== 'none'), fab: getComputedStyle(document.getElementById('chFab')).display, n: window.__KM.M().lines.slice(-1)[0].pts.length, over: document.scrollingElement.scrollWidth - innerWidth }; });
  ok(m1.d && m1.u && m1.h <= 70 && !m1.kbd && m1.fab === 'none' && m1.n === 3 && m1.over <= 0, 'Handy: Zeichenleiste einzeilig mit «✓ Linie beenden» und «↶», ohne Tastenziffern, Assistent ausgeblendet ' + JSON.stringify(m1));
  await mp.locator('#kmPal .kmpalu').tap(); await mp.waitForTimeout(400);
  ok(await mp.evaluate(() => window.__KM.M().lines.slice(-1)[0].pts.length) === 2, 'Handy: «↶» nimmt den letzten Punkt zurück');
  await mp.locator('#kmPal .kmpaldone').tap(); await mp.waitForTimeout(600);
  ok(await mp.evaluate(() => !document.querySelector('#kmPal .kmpaldone') && window.__KM.M().lines.slice(-1)[0].pts.length === 2), 'Handy: «✓ Linie beenden» schliesst die Linie ab');
  await mp.locator('#kmAsk button', { hasText: /Ohne Schacht/ }).first().tap({ timeout: 3000 }).catch(() => {});
  await tool(/^Fremdleitung$/); const nf0 = await mp.evaluate(() => window.__KM.M().notes.filter(n => n.type === 'fl').length);
  await mp.touchscreen.tap(X + 30, Y - 55); await mp.waitForTimeout(350); await mp.touchscreen.tap(X + 150, Y - 45); await mp.waitForTimeout(500);   /* freie Fläche (nicht auf Objekten des Beispielprojekts) */
  const fl = await mp.evaluate(() => { const p = document.getElementById('kmPal'), d = p && p.querySelector('.kmpaldone'); return { vis: !!p && !p.hidden && getComputedStyle(p).display !== 'none', t: d ? d.textContent : null, chips: p ? p.querySelectorAll('.kmpalb').length : -1, n: (window.__KM.M().notes.filter(n => n.type === 'fl').slice(-1)[0] || { pts: [] }).pts.length }; });
  ok(fl.vis && fl.t === '✓ Fertig' && fl.chips === 0 && fl.n === 2, 'Handy: Fremdleitung zeichnen mit «✓ Fertig» ' + JSON.stringify(fl));
  await mp.locator('#kmPal .kmpaldone').tap(); await mp.waitForTimeout(600);
  const fe = await mp.evaluate(() => ({ n: window.__KM.M().notes.filter(n => n.type === 'fl').length, pal: (() => { const p = document.getElementById('kmPal'); return !p.hidden && getComputedStyle(p).display !== 'none'; })() }));
  ok(fe.n === nf0 + 1 && !fe.pal, 'Handy: Fremdleitung abgeschlossen, Leiste weg ' + JSON.stringify(fe));
  const palS = p => p.evaluate(() => { const q = document.getElementById('kmPal'), d = q.querySelector('.kmpaldone'), u = q.querySelector('.kmpalu'); return { vis: !q.hidden && getComputedStyle(q).display !== 'none', d: d ? d.textContent : null, u: !!u && getComputedStyle(u).display !== 'none' }; });
  await tool(/^Lineal/); await mp.touchscreen.tap(X + 30, Y - 55); await mp.waitForTimeout(300); await mp.touchscreen.tap(X + 150, Y - 45); await mp.waitForTimeout(300); await mp.touchscreen.tap(X + 170, Y + 5); await mp.waitForTimeout(400);
  const r1 = await palS(mp); ok(r1.vis && r1.d === '✓ Fertig' && r1.u, 'Handy: Lineal mit «✓ Fertig» und «↶» ' + JSON.stringify(r1));
  await mp.locator('#kmPal .kmpalu').tap(); await mp.waitForTimeout(300); ok((await palS(mp)).vis, 'Handy: Lineal «↶» nimmt einen Messpunkt zurück (Messung bleibt)');
  await mp.locator('#kmPal .kmpaldone').tap(); await mp.waitForTimeout(400); ok(!(await palS(mp)).vis, 'Handy: Lineal «✓ Fertig» beendet die Messung (wie Esc)');
  await ctx.close();
  /* ---------- D: iPad quer (Touch, breiter als 860 px), Planungsfokus ---------- */
  const ictx = await b.newContext(Object.assign({}, devices['iPad Pro 11 landscape'])), ip = await ictx.newPage(); ip.on('pageerror', e => errs.push(e.message)); ip.on('dialog', d => d.accept());
  await ip.addInitScript(() => { if (!sessionStorage.getItem('t178')) { localStorage.clear(); sessionStorage.setItem('t178', '1'); } });
  await ip.route('**/*', STUB); await ip.goto(INDEX); await ip.waitForSelector('.kmstart', { timeout: 30000 }); await ip.waitForTimeout(600);
  await ip.locator('.kmstart button', { hasText: /Beispielprojekt/ }).first().tap(); await ip.waitForTimeout(2200);
  await ip.locator('[data-k=mline]:visible').first().tap(); await ip.waitForTimeout(500);
  const fp = await ip.evaluate(() => { for (let y = 370; y < 470; y += 10) for (let x = 250; x < 600; x += 10) if ([[0, 0], [120, 10], [160, 40], [0, 40], [120, 40]].every(([a, c]) => { const e = document.elementFromPoint(x + a, y + c); return e && e.classList.contains('leaflet-container'); })) return [x, y]; return null; });
  ok(!!fp, 'iPad: freie Kartenfläche gefunden ' + JSON.stringify(fp));
  if (fp) {
    await ip.touchscreen.tap(fp[0], fp[1]); await ip.waitForTimeout(300); await ip.touchscreen.tap(fp[0] + 120, fp[1] + 10); await ip.waitForTimeout(400);
    const i1 = await palS(ip); ok(i1.vis && i1.d === '✓ Linie beenden' && i1.u, 'iPad quer: «✓ Linie beenden» und «↶» beim Zeichnen ' + JSON.stringify(i1));
    await ip.locator('#kmPal .kmpaldone').tap(); await ip.waitForTimeout(500); await ip.locator('#kmAsk button', { hasText: /Ohne Schacht/ }).first().tap({ timeout: 2000 }).catch(() => {});
    const f0 = await ip.evaluate(() => window.__KM.M().notes.filter(n => n.type === 'fl').length);
    await ip.locator('[data-k=mfl]:visible').first().tap(); await ip.waitForTimeout(500); await ip.touchscreen.tap(fp[0], fp[1] + 40); await ip.waitForTimeout(300); await ip.touchscreen.tap(fp[0] + 120, fp[1] + 40); await ip.waitForTimeout(400);
    const i2 = await palS(ip); ok(i2.vis && i2.d === '✓ Fertig' && i2.u, 'iPad quer: Fremdleitung mit «✓ Fertig» und «↶» ' + JSON.stringify(i2));
    await ip.locator('#kmPal .kmpaldone').tap(); await ip.waitForTimeout(500);
    ok(await ip.evaluate(f0 => window.__KM.M().notes.filter(n => n.type === 'fl').length === f0 + 1, f0), 'iPad quer: Fremdleitung abgeschlossen');
  }
  await ictx.close();
  /* ---------- C: Klassische Ansicht, Reiterleiste ---------- */
  for (const w of [1366, 1440]) {
    const cp = await b.newPage({ viewport: { width: w, height: 900 } }); cp.on('pageerror', e => errs.push(e.message)); cp.on('dialog', d => d.accept());
    await cp.addInitScript(() => { if (!sessionStorage.getItem('t178')) { localStorage.clear(); localStorage.setItem('lvd-layout', 'classic'); sessionStorage.setItem('t178', '1'); } });
    await cp.route('**/*', STUB); await cp.goto(INDEX); await cp.waitForTimeout(1200); await cp.evaluate(() => window.__LVD.loadDemo()); await cp.waitForTimeout(1500);   /* mit Zählern (Beispielprojekt) – vorher brach «Annahmen» allein um */
    const rows = await cp.evaluate(() => ({ n: document.querySelectorAll('#tabs .tab').length, cnt: document.querySelectorAll('#tabs .tab .cnt, #tabs .tab [class*=cnt], #tabs .tab .badge').length, r: new Set([...document.querySelectorAll('#tabs .tab')].map(x => Math.round(x.getBoundingClientRect().top))).size }));
    ok(rows.n === 12 && rows.r === 1, 'Klassisch ' + w + ' px (Beispielprojekt mit Zählern): alle 12 Reiter in einer Zeile ' + JSON.stringify(rows));
    await cp.close();
  }
  ok(!errs.length, 'keine JS-Fehler: ' + errs.join(' | '));
  await b.close();
})();
