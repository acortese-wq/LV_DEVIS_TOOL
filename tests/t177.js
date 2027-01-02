/* t177: PDF/Bild-Plan als Hintergrund «Weiss durchsichtig» (02.01.2027)
   - Schalter neben «Deckkraft»: Weiss wird durchsichtig (Farbe zu Transparenz), Linien bleiben deckend, aus = ursprüngliches Bild
   - Wahl je Plan (overlay.nw) wird gespeichert und nach Neuladen wieder angewendet; letzte Wahl gilt für den nächsten Plan (lvd-ov-nw)
   - Bericht-Kartenbild: Plan mit mix-blend-mode multiply (Weiss verschwindet auch im Ausdruck); axe ohne Verstösse */
const K = require('./lib/k.js'), { chromium, ok, fs, FX, INDEX, openMid, midRight, AXE } = K;
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1600, height: 1000 } }), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  const png = fs.readFileSync(FX('plan.png'));
  await pg.route('**/*', r => { const u = r.request().url(); if (u.includes('wms.geo.admin') && u.includes('GetMap')) return r.fulfill({ body: png, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }); if (/geo\.admin|geodienste|jsdelivr/.test(u)) return r.fulfill({ status: 204, body: '' }); r.continue(); });
  await pg.goto(INDEX);
  await pg.click('[data-tab=graben]'); await pg.click('#kmOpen'); await pg.waitForSelector('dialog[open]'); await openMid(pg); await midRight(pg); await pg.click('.kmovd summary');
  ok(await pg.evaluate(() => { const c = document.getElementById('kmOvNw'); return !!c && !c.checked && c.closest('label').textContent.trim() === 'Weiss durchsichtig'; }), 'Schalter «Weiss durchsichtig» vorhanden, Vorgabe aus');
  await pg.setInputFiles('#kmOvF', FX('plan.png')); await pg.waitForSelector('.kmovimg', { state: 'attached', timeout: 10000 }); await pg.waitForTimeout(500);
  const op0 = await pg.evaluate(() => document.querySelector('.kmovimg').style.opacity);
  ok(await pg.evaluate(() => document.querySelector('.kmovimg').tagName === 'IMG'), 'ohne Schalter: Plan als Bild wie bisher');
  /* einschalten: Canvas mit durchsichtigem Weiss */
  await pg.check('#kmOvNw'); await pg.waitForSelector('canvas.kmovimg[data-nw="1"]', { state: 'attached', timeout: 10000 });
  const px = await pg.evaluate(() => { const c = document.querySelector('canvas.kmovimg'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let t = 0, o = 0, n = d.length / 4; for (let i = 3; i < d.length; i += 4) { if (d[i] === 0) t++; else if (d[i] > 240) o++; } return { w: c.width, h: c.height, t: t / n, o: o / n, tr: c.style.transform.slice(0, 20), op: c.style.opacity }; });
  ok(px.w === 1200 && px.h === 850 && px.t > 0.5 && px.o > 0, 'Weiss durchsichtig: ' + Math.round(px.t * 100) + ' % durchsichtig, Linien deckend (' + (px.o * 100).toFixed(2) + ' %)');
  ok(/^matrix/.test(px.tr) && px.op === op0, 'Lage und Deckkraft wie beim Bild: ' + px.tr + ' / ' + px.op + ' = ' + op0);
  ok(await pg.evaluate(() => localStorage.getItem('lvd-ov-nw') === '1'), 'Wahl für den nächsten Plan gemerkt (lvd-ov-nw)');
  /* Deckkraft und «Plan ausblenden» wirken auch auf den Canvas */
  await pg.evaluate(() => { const r = document.getElementById('kmOvO'); r.value = '80'; r.dispatchEvent(new Event('input', { bubbles: true })); }); await pg.waitForTimeout(200);
  ok(await pg.evaluate(() => document.querySelector('.kmovimg').style.opacity === '0.8'), 'Deckkraft 80 % wirkt');
  await pg.click('[data-ov=vis]'); await pg.waitForTimeout(200); ok(await pg.evaluate(() => document.querySelector('.kmovimg').style.display === 'none'), '«Plan ausblenden» wirkt');
  await pg.click('[data-ov=vis]'); await pg.waitForTimeout(200);
  /* ausschalten: wieder Bild */
  await pg.uncheck('#kmOvNw'); await pg.waitForTimeout(300);
  ok(await pg.evaluate(() => document.querySelector('.kmovimg').tagName === 'IMG' && localStorage.getItem('lvd-ov-nw') === '0'), 'ausgeschaltet: wieder ursprüngliches Bild');
  await pg.check('#kmOvNw'); await pg.waitForSelector('canvas.kmovimg[data-nw="1"]', { state: 'attached', timeout: 10000 });
  await pg.addScriptTag({ path: AXE }); const ax = await pg.evaluate(() => axe.run(document.querySelector('.kmovd')).then(r => r.violations.map(v => v.id + ' ' + v.nodes[0].target)));
  ok(!ax.length, 'axe im Plan-Bereich ohne Verstösse ' + JSON.stringify(ax));
  /* übernehmen, speichern, neu laden */
  await pg.click('[data-k=apply]'); await pg.waitForTimeout(900);
  ok(await pg.evaluate(() => { const k = JSON.parse(localStorage.getItem('lv-devis-tiefbau-v2')).karte; return !!(k.overlay && k.overlay.img && k.overlay.nw === true); }), 'Wahl im Projekt gespeichert (overlay.nw)');
  await pg.reload(); await pg.click('[data-tab=graben]'); await pg.click('#kmOpen'); await pg.waitForSelector('dialog[open]');
  await pg.waitForSelector('canvas.kmovimg[data-nw="1"]', { state: 'attached', timeout: 10000 }); ok(await pg.evaluate(() => document.getElementById('kmOvNw').checked), 'nach Neuladen: Plan wieder ohne Weiss, Schalter an');
  /* nächster Plan übernimmt die letzte Wahl */
  await openMid(pg); await midRight(pg); const od = await pg.evaluate(() => document.querySelector('.kmovd').open); if (!od) await pg.click('.kmovd summary');
  await pg.click('[data-ov=x]'); await pg.waitForTimeout(300); await pg.setInputFiles('#kmOvF', FX('plan.png'));
  await pg.waitForSelector('canvas.kmovimg[data-nw="1"]', { state: 'attached', timeout: 10000 }); ok(true, 'neuer Plan: «Weiss durchsichtig» gleich aktiv (letzte Wahl)');
  await pg.click('[data-k=apply]'); await pg.waitForTimeout(900); await pg.click('[data-k=close]').catch(() => {});
  /* Bericht-Kartenbild */
  await pg.emulateMedia({ media: 'print' });
  const pr = await pg.evaluate(() => { const s = document.querySelector('.situ'); const im = s && [...s.querySelectorAll('image')].filter(i => (i.getAttribute('transform') || '').startsWith('matrix')); return { sit: !!s, n: im ? im.length : 0, st: im && im[0] ? im[0].getAttribute('style') : '' }; });
  ok(pr.sit && pr.n === 1 && /mix-blend-mode:\s*multiply/.test(pr.st), 'Bericht-Kartenbild: Plan ohne Weiss (multiply): ' + JSON.stringify(pr));
  ok(!errs.length, 'keine JS-Fehler: ' + errs.join(' | '));
  await b.close();
})();
