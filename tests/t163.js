/* t163: Betroffene Parzellen entlang der Trasse (Bericht)
   - Abfrage CadastralWebMap (swisstopo, nachgebildet, kein Netz im Test): Parzellen je Abschnitt, Gemeinde über Gemeindegrenzen
   - Zuordnung mit exakter Geometrie: Länge der Leitung je Parzelle, «Rand» bei Berührung nur im 1-m-Puffer, entfernte Parzellen entfallen
   - Zustimmungsspalten bleiben bei erneuter Abfrage erhalten; Hinweis bei geänderter Trasse; Handerfassung; Kartenbild (SVG) und Druckfassung
   - Excel-Blatt «Parzellen», Projektspeicher, Assistent; ohne Internet klare Meldung; axe ohne Verstösse
   Echt geprüft am 30.11.2026: api3.geo.admin.ch identify mit ch.kantone.cadastralwebmap-farbe liefert Polygone in LV95 (Chur). */
const K = require('./lib/k.js'), { chromium, ok, mk, AXE } = K;
const X = 2759000, Y = 1191000;
const rect = (id, nr, x0, y0, x1, y1) => ({ type: 'Feature', featureId: id, id, layerBodId: 'ch.kantone.cadastralwebmap-farbe', geometry: { type: 'Polygon', coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] },
  properties: { ak: 'GR', number: nr, identnd: 'GR0000003901', egris_egrid: 'CH' + String(id).padStart(12, '0'), realestate_type: null } });
const FEATS = [rect(101, '101', X - 10, Y - 20, X + 80, Y + 20), rect(102, '102', X + 80, Y - 10, X + 210, Y + 10), rect(103, '103', X + 210, Y - 15, X + 330, Y + 15),
  rect(104, '104', X + 195, Y + 45.6, X + 205, Y + 80), rect(105, '105', X + 100, Y + 100, X + 110, Y + 120)];   /* 104: nur im Puffer (0.6 m); 105: weit weg */
async function setup(b, lang, fail) {
  const pg = await mk(b, 1440, 1000); const reqs = { par: 0, gem: 0 };
  await pg.route('**/api3.geo.admin.ch/rest/services/ech/MapServer/identify*', r => {
    const u = r.request().url(); if (fail) return r.abort();
    const h = { 'access-control-allow-origin': '*' };
    if (/cadastralwebmap/.test(u)) { reqs.par++; return r.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify({ results: FEATS }) }); }
    if (/ch\.are\.bauzonen/.test(u)) { reqs.bz = (reqs.bz || 0) + 1; const n = parseFloat(decodeURIComponent(u).split('geometry=')[1]) >= 2759210; return r.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify({ results: n ? [] : [{ attributes: { ch_bez_d: 'Wohnzonen', ch_bez_f: 'Zones d\'habitation', ch_code_hn: '11' } }] }) }); }
    if (/arealstatistik/.test(u)) { reqs.nu = (reqs.nu || 0) + 1; return r.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify({ results: [{ attributes: { year: 1984, desc_as_72_de: 'Alt', desc_as_72_fr: 'Vieux', desc_as_72_it: 'Vecchio', desc_as_72_en: 'Old' } }, { attributes: { year: 2020, desc_as_72_de: 'Naturwiesen', desc_as_72_fr: 'Prairies naturelles', desc_as_72_it: 'Prati naturali', desc_as_72_en: 'Meadows' } }] }) }); }
    reqs.gem++; return r.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify({ results: [{ attributes: { gemname: 'Alt-Musterdorf', is_current_jahr: false, jahr: 1850 } }, { attributes: { gemname: 'Musterdorf', is_current_jahr: true, jahr: 2026 } }] }) });
  });
  if (lang && lang !== 'de') { await pg.click('[data-lang=' + lang + ']'); await pg.waitForTimeout(500); }
  await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(1200);
  await pg.click('#result [data-go="parz:0"]'); await pg.waitForTimeout(500);   /* Reiter «Parzellen» */
  return { pg, reqs };
}
const rows = pg => pg.evaluate(() => [...document.querySelectorAll('#form .pzed .pztab tbody tr')].map(r => ({ cls: r.className, t: [...r.children].map(c => { const f = c.querySelector('select,input'); return f ? (f.tagName === 'SELECT' ? f.selectedOptions[0].textContent : f.value) : c.textContent.trim(); }) })));
(async () => {
  const b = await chromium.launch(); let { pg, reqs } = await setup(b, 'de');
  ok(await pg.locator('#result .pzblk h3').first().textContent() === 'Betroffene Parzellen', 'Abschnitt «Betroffene Parzellen» im Bericht');
  ok(await pg.locator('[data-pzrun]').isEnabled() && /Trasse|Parzellen abfragen/.test(await pg.locator('.pzbar').textContent()), 'Knopf «Parzellen abfragen» aktiv (Trasse vorhanden)');
  await pg.click('[data-pzrun]'); await pg.waitForFunction(() => document.querySelectorAll('#form .pzed .pztab tbody tr').length > 0, null, { timeout: 15000 }); await pg.waitForTimeout(300);
  let R = await rows(pg);
  ok(R.length === 4, '4 Parzellen (105 liegt weit weg und entfällt): ' + R.map(r => r.t[1]).join(','));
  ok(R.map(r => r.t[1].replace(/\D/g, '')).join(',') === '101,102,103,104', 'Reihenfolge entlang der Trasse');
  const len = R.map(r => parseFloat(r.t[4].replace(/[^\d.]/g, '')));
  ok(Math.abs(len[0] - 80.1) < 0.3 && Math.abs(len[1] - 140.1) < 0.3 && Math.abs(len[2] - 110.6) < 0.3, 'Länge je Parzelle exakt aus der Geometrie: ' + len.join(' / '));
  ok(R[3].cls === 'pzr' && /Rand/.test(R[3].t[4]) && len[3] === 0, '104 nur im 1-m-Puffer: «Rand», Länge 0');
  ok(R.every(r => r.t[2] === 'Musterdorf') && /^CH0+101$/.test(R[0].t[3]), 'Gemeinde aktuell (nicht historisch), EGRID');
  ok(reqs.par >= 4 && reqs.gem === 1, 'Abfragen: Abschnitte je Linie (' + reqs.par + '), Gemeinde einmal je Grundbuchkreis (' + reqs.gem + ')');
  ok(R[0].t[6] === 'Wohnzonen' && R[2].t[6] === 'ausserhalb Bauzone' && R.every(r => r.t[7] === 'Naturwiesen'), 'Bauzone (ARE) und Nutzung (Arealstatistik, neuester Stand) je Parzelle: ' + R.map(r => r.t[6] + '/' + r.t[7]).join(' · '));
  ok(reqs.bz >= 4 && reqs.nu >= 4, 'je Parzelle eine Abfrage Bauzone/Nutzung (' + reqs.bz + '/' + reqs.nu + ')');
  ok(/4 Parzellen/.test(await pg.locator('.pzed .pzstat').first().textContent()) && /Abfrage vom \d\d\.\d\d\.\d{4}/.test(await pg.locator('.pzed .pzstat').first().textContent()), 'Zusammenfassung mit Abfragedatum');
  ok(/35[.,]\d m der Trasse liegen auf keiner nummerierten Parzelle/.test(await pg.locator('.pzed .pzwarn').first().textContent()), 'Hinweis: Trassenlänge ohne Parzelle (35 m Hausanschluss)');
  const map = await pg.evaluate(() => { const s = document.querySelector('#form .pzed svg.pzmap'); return s ? { paths: s.querySelectorAll('path').length, labels: [...s.querySelectorAll('text')].map(t => t.textContent).join(' ') } : null; });
  ok(map && /101/.test(map.labels) && /102/.test(map.labels) && /103/.test(map.labels) && /N/.test(map.labels) && /m/.test(map.labels), 'Kartenbild (SVG) mit Parzellennummern, Nordpfeil, Massstab');
  ok(await pg.locator('.pzblk.print-only table.pztab tbody tr').count() === 4 && await pg.locator('.pzblk.print-only svg.pzmap').count() === 1, 'Druckfassung: statische Tabelle und Kartenbild');
  const dup = await pg.evaluate(() => { const ids = [...document.querySelectorAll('#form [id]')].map(e => e.id); return ids.filter((x, i) => ids.indexOf(x) !== i); });
  ok(dup.length === 0, 'keine doppelten IDs im Bericht (zwei Kartenbilder)' + (dup.length ? ': ' + dup.join(',') : ''));
  /* Zustimmung erfassen, erneut abfragen: Angaben bleiben */
  await pg.selectOption('#form .pzed select[data-pz=zust][data-i="0"]', 'erteilt'); await pg.selectOption('#form .pzed select[data-pz=art][data-i="0"]', 'privat');
  await pg.fill('#form .pzed input[data-pz=bem][data-i="0"]', 'Telefon 12.11.'); await pg.fill('#form .pzed input[data-pz=datum][data-i="0"]', '12.11.2026'); await pg.waitForTimeout(500);
  let st = await K.getS(pg); ok(st.parz.items[0].zust === 'erteilt' && st.parz.items[0].art === 'privat' && st.parz.items[0].bem === 'Telefon 12.11.', 'Zustimmung, Art, Datum, Bemerkung im Projektspeicher');
  await pg.click('[data-pzrun]'); await pg.waitForTimeout(1200);
  R = await rows(pg); ok(R.length === 4 && R[0].t[8] === 'erteilt' && R[0].t[5] === 'Privat' && R[0].t[10] === 'Telefon 12.11.', 'erneute Abfrage behält die Angaben');
  ok(await pg.locator('.pzblk.print-only').textContent().then(t => /erteilt/.test(t) && /Telefon 12\.11\./.test(t) && /Privat/.test(t)), 'Druckfassung zeigt Zustimmung, Art und Bemerkung');
  /* Handerfassung */
  await pg.click('[data-pzadd]'); await pg.waitForTimeout(300);
  await pg.fill('#form .pzed input[data-pz=nr][data-i="4"]', '77'); await pg.fill('#form .pzed input[data-pz=gem][data-i="4"]', 'Muster'); await pg.fill('#form .pzed input[data-pz=len][data-i="4"]', '12.5'); await pg.waitForTimeout(400);
  R = await rows(pg); ok(R.length === 5 && R[4].t[1] === '77' && R[4].t[4] === '12.5' && await pg.locator('#form .pzed tbody tr').nth(4).locator('.pztag').textContent() === 'von Hand', 'Parzelle von Hand erfasst, als «von Hand» gekennzeichnet');
  /* Excel */
  const xl = await pg.evaluate(() => { const b = window.__LVD.xlsxBytes(); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return { ok: /Parzellen/.test(s) && /Musterdorf/.test(s) || /Parzellen/.test(s), n: b.length }; });
  ok(xl.ok, 'Excel enthält das Blatt «Parzellen»');
  /* Assistent */
  await pg.click('#chFab'); await pg.waitForTimeout(300); await pg.fill('#chPan textarea', 'Über welche Parzellen führt die Leitung?'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(800);
  const ch = await pg.locator('#chPan .chm.bot').last().textContent(); ok(/5 Parzellen/.test(ch) && /101/.test(ch) && /Musterdorf/.test(ch), 'Assistent nennt die Parzellen: ' + ch.slice(0, 60).replace(/\n/g, ' '));
  await pg.click('#chFab'); await pg.waitForTimeout(200);
  /* Trasse geändert */
  await pg.evaluate(() => { const S = window.__LVD.S(); S.karte.lines[0].pts[1][0] += 15; window.__LVD.renderResult(); }); await pg.waitForTimeout(300);
  ok(/Trasse wurde seit der Abfrage geändert/.test(await pg.locator('.pzed .pzwarn').first().textContent()), 'Hinweis bei geänderter Trasse: neu abfragen');
  /* Projekt speichern und laden */
  const j = await pg.evaluate(() => JSON.stringify(window.__LVD.S().parz)); ok(JSON.parse(j).items.length === 5 && JSON.parse(j).items[0].poly.length > 0, 'Parzellen samt Geometrie im Projekt');
  await pg.addScriptTag({ path: AXE }); const ax = await pg.evaluate(() => axe.run('#form .pzblk', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] }).then(r => r.violations.map(v => v.id + ':' + v.nodes.length + ' ' + v.nodes[0].target)));
  ok(ax.length === 0, 'axe ohne Verstösse im Parzellenbereich' + (ax.length ? ' – ' + ax.join('; ') : ''));
  ok(pg.errs.length === 0, 'keine Skriptfehler ' + pg.errs.join('|')); await pg.context().close();
  /* Projektbericht und Machbarkeitsbericht («Bericht erstellen») */
  const rep = async (art, parz) => { await pg2.evaluate(() => { window.__p = 0; document.getElementById('bReport').click(); }); await pg2.waitForSelector('#reportDlg[open]');
    await pg2.check('input[name=rpa][value=' + art + ']'); const cb = pg2.locator('#reportDlg input[data-rp=parz]'); const had = await cb.count(); if (had) await cb.setChecked(parz);
    await pg2.click('#rpGo'); await pg2.waitForFunction(() => window.__p > 0, null, { timeout: 15000 }); const r = await pg2.evaluate(() => ({ sec: !!document.querySelector('#reportDoc .rp-parz'), rows: document.querySelectorAll('#reportDoc .rp-parz table.pztab tbody tr').length, svg: !!document.querySelector('#reportDoc .rp-parz svg.pzmap') }));
    await pg2.evaluate(() => window.dispatchEvent(new Event('afterprint'))); return { had, ...r }; };
  const s3 = await setup(b, 'de'); var pg2 = s3.pg; await pg2.evaluate(() => { window.print = () => { window.__p = (window.__p || 0) + 1; }; }); await pg2.click('[data-pzrun]'); await pg2.waitForTimeout(1200);
  let rr = await rep('pb', true); ok(rr.had === 1 && rr.sec && rr.rows === 4 && rr.svg, 'Projektbericht: Abschnitt «Betroffene Parzellen» mit Tabelle und Kartenbild');
  rr = await rep('pb', false); ok(!rr.sec, 'Projektbericht: Abschnitt abwählbar');
  rr = await rep('mb', true); ok(rr.sec && rr.rows === 4, 'Machbarkeitsbericht: Abschnitt «Betroffene Parzellen» enthalten'); await pg2.context().close();
  const s4 = await setup(b, 'de'); await s4.pg.evaluate(() => { window.print = () => { window.__p = 1; }; document.getElementById('bReport').click(); }); await s4.pg.waitForSelector('#reportDlg[open]');
  ok(await s4.pg.locator('#reportDlg input[data-rp=parz]').count() === 0, 'ohne Parzellen: keine Auswahl im Berichtsdialog'); await s4.pg.context().close();
  /* Sprachen */
  for (const [lg, h, c] of [['fr', 'Parcelles concernées', 'Interroger les parcelles'], ['it', 'Particelle interessate', 'Interroga le particelle'], ['en', 'Affected parcels', 'Query parcels']]) {
    const s2 = await setup(b, lg); ok(await s2.pg.locator('#result .pzblk h3').first().textContent() === h && /./.test(await s2.pg.locator('[data-pzrun]').textContent()) && (await s2.pg.locator('[data-pzrun]').textContent()) === c, lg.toUpperCase() + ': «' + h + '» / «' + c + '»'); await s2.pg.context().close();
  }
  /* ohne Internet */
  const o = await setup(b, 'de', true); await o.pg.click('[data-pzrun]'); await o.pg.waitForTimeout(1500);
  ok(/Abfrage nicht möglich/.test(await o.pg.locator('.pzed .pzerr').textContent()) && await o.pg.locator('[data-pzadd]').isEnabled(), 'ohne Internet: klare Meldung, Handerfassung bleibt möglich'); await o.pg.context().close();
  /* ohne Trasse */
  const e = await mk(b, 1440, 1000); await e.goto(process.env.LVD_URL || K.INDEX); await e.waitForTimeout(800); await e.click('#tabs [data-tab=parz]'); await e.waitForTimeout(400);
  ok(await e.locator('[data-pzrun]').isDisabled() && /Keine Trasse/.test(await e.locator('.pzed .pzstat').textContent()), 'ohne Trasse: Abfrage gesperrt, Hinweis'); await e.context().close();
  await b.close();
})();
