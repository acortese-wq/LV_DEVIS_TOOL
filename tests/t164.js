/* (Vorlage t163) */
/* t164: PDF-Datei (Vektor) für iPad/iPhone Betroffene Parzellen entlang der Trasse (Bericht)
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

(async () => {
  const b = await chromium.launch(); let { pg } = await setup(b, 'de'); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const get = () => pg.evaluate(() => Array.from(window.__LVD.pdfBytes()));
  const str = a => Buffer.from(a).toString('latin1');
  ok(await pg.locator('#bPdf').count() === 1 && /PDF/.test(await pg.locator('#bPdf').textContent()), 'Knopf «PDF-Datei» vorhanden');
  let a = await get(), s = str(a);
  ok(s.startsWith('%PDF-1.4') && /%%EOF\s*$/.test(s) && /\/Count (\d+)/.test(s), 'gültige PDF-Struktur, ' + (s.match(/\/Count (\d+)/) || [])[1] + ' Seiten');
  const xr = +s.match(/startxref\n(\d+)/)[1]; ok(s.substr(xr, 4) === 'xref', 'startxref zeigt auf die Verweistabelle');
  const offs = [...s.matchAll(/(\d{10}) 00000 n /g)].map(m => +m[1]); ok(offs.every((o, i) => s.substr(o, String(i + 1).length + 6) === (i + 1) + ' 0 obj'), 'alle Objekt-Offsets stimmen');
  ok(/Kostenvoranschlag Tiefbau|Kostenübersicht/.test(s) || s.includes('Kosten'), 'Inhalt enthält Kostenübersicht');
  await pg.click('[data-pzrun]'); await pg.waitForFunction(() => document.querySelectorAll('#form .pzed .pztab tbody tr').length > 0, null, { timeout: 15000 });
  a = await get(); s = str(a);
  if (process.env.PDF_OUT) require('fs').writeFileSync(process.env.PDF_OUT, Buffer.from(a));
  ok(/Betroffene Parzellen/.test(s) && /CH0+101/.test(s) && / re W n/.test(s), 'Parzellen-Abschnitt mit Kartenbild (Clip + Flächen)');
  ok(/\(101\)/.test(s) && /\(102\)/.test(s), 'Parzellennummern im Kartenbild');
  for (const l of ['fr', 'it', 'en']) { await pg.click('[data-lang=' + l + ']'); await pg.waitForTimeout(300); const x = str(await get()); ok(!/Kostenübersicht/.test(x) && x.startsWith('%PDF'), 'Sprache ' + l + ': PDF ohne deutsche Kopfzeile'); }
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|')); await b.close();
})();
