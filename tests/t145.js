/* t145: 3D-Ansicht schweizweit (swisstopo + GWR) – Bäume (Vegetation 3D), Schattenwurf nach Datum/Uhrzeit (Schweizer Zeit), Gebäudeinfo per Klick mit EGID und Adresse aus dem GWR
   Cesium wird durch eine Attrappe ersetzt, die GWR-Antwort (api3.geo.admin.ch identify) nachgebildet: kein Netz im Test.
   Die echte Bibliothek (cesium 1.120.0, SRI-identisch) und die echten swisstopo-/GWR-Dienste wurden am 22.11.2026 separat geprüft (Chur: Bäume, Schatten 21.12. 10:00, EGID 191895466 Gürtelstrasse 33). */
const K = require('./lib/k.js'), { chromium, ok, mk, AXE } = K;
const STUB = () => {
  const calls = { tilesets: [], click: null, clock: null, picked: null };
  const col = { withAlpha() { return this; } }, col0 = () => col;
  class DS { constructor() { this.show = true; this.entities = { add() { } }; } }
  window.__stub = calls;
  window.Cesium = {
    Ion: {}, Color: { fromCssColorString: c => ({ css: c, withAlpha() { return this; } }), WHITE: col }, Cartesian3: { fromDegreesArray: a => a, fromDegrees: (x, y, z) => [x, y, z] }, Cartesian2: function () { }, Cartographic: { fromDegrees: (x, y) => ({ x, y, height: 500 }) },
    UrlTemplateImageryProvider: function () { }, WebMercatorTilingScheme: function () { }, CesiumTerrainProvider: { fromUrl: () => Promise.resolve({}) },
    PolylineDashMaterialProperty: function () { }, HeightReference: { CLAMP_TO_GROUND: 1 }, LabelStyle: { FILL_AND_OUTLINE: 2 }, HeadingPitchRange: function () { }, Math: { toRadians: x => x }, Matrix4: { IDENTITY: 1 },
    CustomDataSource: DS, sampleTerrainMostDetailed: () => Promise.resolve([{ height: 800 }]),
    ShadowMode: { DISABLED: 0, ENABLED: 1, CAST_ONLY: 2, RECEIVE_ONLY: 3 }, JulianDate: { fromDate: d => ({ iso: d.toISOString() }) },
    ScreenSpaceEventType: { LEFT_CLICK: 2 }, ScreenSpaceEventHandler: function () { this.setInputAction = (fn, ty) => { if (ty === 2) calls.click = fn; }; },
    Cesium3DTileset: { fromUrl: (u, op) => { const t = { url: u, show: true, shadows: 1, sse: op && op.maximumScreenSpaceError }; calls.tilesets.push(t); return Promise.resolve(t); } },
    Viewer: function (el, op) {
      calls.opts = op || {};
      const cv = document.createElement('canvas'); cv.width = 1200; cv.height = 700; el.appendChild(cv);
      this.scene = { globe: {}, canvas: cv, primitives: { add() { } }, requestRender() { }, pick: () => calls.picked };
      this.imageryLayers = { addImageryProvider() { } }; this.dataSources = { add() { } }; this.clock = { currentTime: null, shouldAnimate: true };
      this.shadowMap = {}; this.camera = { lookAt() { }, lookAtTransform() { } }; this.render = () => { }; this.destroy = () => { };
    },
  };
};
const GWR = { results: [{ attributes: { egid: '191895466', strname_deinr: 'Gürtelstrasse 33', dplz4: 7000, dplzname: 'Chur' } }, { attributes: { egid: '191895467' } }] };
async function open3d(pg, terrain) {
  if (terrain) await pg.route(/3d\.geo\.admin\.ch.*layer\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ tiles: ['{z}/{x}/{y}.terrain'] }) }));
  await pg.evaluate(STUB);
  await pg.evaluate(() => document.querySelector('[data-k=v3d]').click()); await pg.waitForTimeout(1200);
}
(async () => {
  const b = await chromium.launch(), errs = [];
  // Zeitumrechnung Schweizer Zeit → UTC (Winter-/Sommerzeit, Umstellungstage 29.03. und 25.10.2026)
  let pg = await mk(b, 1440, 900); pg.on('pageerror', e => errs.push(e.message));
  const z = await pg.evaluate(() => [['2026-01-15', 12], ['2026-03-28', 12], ['2026-03-29', 12], ['2026-06-21', 17], ['2026-10-24', 12], ['2026-10-25', 12], ['2026-12-21', 10.25]].map(([d, h]) => V3D.zurich(d, h).toISOString().slice(0, 16)));
  ok(z.join(' ') === '2026-01-15T11:00 2026-03-28T11:00 2026-03-29T10:00 2026-06-21T15:00 2026-10-24T10:00 2026-10-25T11:00 2026-12-21T09:15', 'Schweizer Zeit → UTC inkl. Sommerzeit: ' + z.join(' '));
  await pg.route('**/*', r => /wmts|wms\.geo|SearchServer|cadastral|3d\.geo|jsdelivr/.test(r.request().url()) ? r.fulfill({ status: 204 }) : r.fallback());
  let gwrUrl = null; await pg.route(/api3\.geo\.admin\.ch\/rest\/services\/ech\/MapServer\/identify/, r => { gwrUrl = r.request().url(); r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(GWR) }); });
  await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(1000);
  await pg.click('#kmOpen'); for (let t = 0; t < 40 && !(await pg.locator('dialog[open]').count()); t++) await pg.waitForTimeout(250); await pg.waitForTimeout(1200);
  // ohne Gelände: Bäume abgelehnt (würden schweben)
  await open3d(pg, false);
  await pg.click('#v3Veg'); await pg.waitForTimeout(300);
  ok(!(await pg.isChecked('#v3Veg')) && /Geländemodell/.test(await pg.textContent('#v3S')), 'ohne Gelände: Bäume nicht geladen, Hinweis');
  await pg.click('#v3X'); await pg.waitForTimeout(300);
  // mit Gelände
  await open3d(pg, true);
  const lab = await pg.evaluate(() => [...document.querySelectorAll('#v3dDlg .v3ctl label')].map(l => l.textContent.trim().split(/\s+/)[0]));
  ok(['Bäume', 'Schattenwurf', 'Datum', 'Uhrzeit'].every(x => lab.includes(x)), 'Schalter «Bäume (3D)», «Schattenwurf», Datum, Uhrzeit vorhanden');
  ok(await pg.evaluate(() => document.querySelector('#v3Date').disabled && document.querySelector('#v3Time').disabled && window.__V3D_VIEWER.shadows === false), 'Schatten aus: Datum/Uhrzeit gesperrt, keine Schatten');
  await pg.check('#v3Veg'); await pg.waitForTimeout(300);
  let ts = await pg.evaluate(() => window.__stub.tilesets.map(t => ({ u: t.url, s: t.shadows })));
  ok(ts.length === 1 && ts[0].u === 'https://3d.geo.admin.ch/ch.swisstopo.vegetation.3d/v1/tileset.json' && ts[0].s === 2, 'Bäume: swisstopo Vegetation 3D geladen, wirft nur Schatten (kein Eigenschatten)');
  const perf = await pg.evaluate(() => ({ rm: window.__stub.opts.requestRenderMode, mt: window.__stub.opts.maximumRenderTimeChange, sse: window.__stub.tilesets[0].sse }));
  ok(perf.rm === true && perf.mt === Infinity && perf.sse === 32, 'Leistung: Neuzeichnen nur bei Änderung (kein Dauerrechnen im Leerlauf), Bäume mit Detailstufe 32');
  // Schatten 21.12.2026 10:00 Schweizer Zeit
  await pg.check('#v3Sh'); await pg.fill('#v3Date', '2026-12-21'); await pg.evaluate(() => { const r = document.querySelector('#v3Time'); r.value = '10'; r.dispatchEvent(new Event('input', { bubbles: true })); }); await pg.waitForTimeout(200);
  const sh = await pg.evaluate(() => { const v = window.__V3D_VIEWER; return { on: v.shadows, ts: v.terrainShadows, t: v.clock.currentTime && v.clock.currentTime.iso, anim: v.clock.shouldAnimate, out: document.querySelector('#v3TimeO').textContent, dis: document.querySelector('#v3Date').disabled }; });
  ok(sh.on === true && sh.ts === 3 && sh.t === '2026-12-21T09:00:00.000Z' && sh.anim === false && sh.out === '10:00' && !sh.dis, 'Schattenwurf: Sonnenstand 21.12.2026 10:00 (= 09:00 UTC), Gelände empfängt Schatten');
  // Gebäude laden, anklicken → Objektart, Höhe, Stand + EGID/Adresse aus dem GWR
  await pg.check('#v3Bld'); await pg.waitForTimeout(300);
  ok(/anklicken/.test(await pg.textContent('#v3S')), 'Hinweis «Gebäude anklicken» nach dem Laden');
  ts = await pg.evaluate(() => window.__stub.tilesets.map(t => ({ u: t.url, s: t.shadows })));
  ok(ts[1] && /swissbuildings3d/.test(ts[1].u) && ts[1].s === 2, 'Gebäude werfen nur Schatten (kein Streifenmuster)');
  await pg.evaluate(() => { const bld = window.__stub.tilesets[1], P = { OBJEKTART: 'Gebaeude Einzelhaus', NAME_KOMPLETT: '\n\t\t', Height: 15.234, REVISION_JAHR: 2022, Latitude: 46.854143, Longitude: 9.527832 }; window.__stub.picked = { tileset: bld, color: null, getProperty: k => P[k] }; window.__stub.click({ position: {} }); });
  await pg.waitForTimeout(500);
  const info = await pg.evaluate(() => ({ t: document.querySelector('#v3B').textContent, h: document.querySelector('#v3B').hidden, p: window.__V3D_O.picked, c: window.__stub.picked.color }));
  ok(!info.h && info.t === 'Gebäude: Gebaeude Einzelhaus · Gesamthöhe 15.2 m · Stand 2022 · EGID 191895466 (+1) · Gürtelstrasse 33, 7000 Chur', 'Gebäudeinfo: «' + info.t + '»');
  ok(info.p.egid === '191895466' && info.c && info.c.css === '#f2c200', 'EGID übernommen, Gebäude gelb markiert');
  ok(gwrUrl && /geometry=9\.527832,46\.854143/.test(gwrUrl) && /layers=all:ch\.bfs\.gebaeude_wohnungs_register/.test(gwrUrl) && /lang=de/.test(gwrUrl) && !/Dorfstrasse|Beispiel/i.test(gwrUrl), 'GWR-Abfrage nur mit Gebäudestandort (keine Projektdaten)');
  // Klick daneben: Info verschwindet, Farbe zurück
  await pg.evaluate(() => { window.__stub.picked = null; window.__stub.click({ position: {} }); }); await pg.waitForTimeout(200);
  ok(await pg.evaluate(() => document.querySelector('#v3B').hidden), 'Klick ins Leere: Gebäudeinfo weg');
  await pg.addScriptTag({ path: AXE }); const ax = await pg.evaluate(() => axe.run('#v3dDlg .v3h').then(r => r.violations.map(v => v.id + ' ' + v.nodes[0].target)));
  ok(ax.length === 0, 'Steuerleiste ohne axe-Verstösse ' + ax.join('|'));
  await pg.click('#v3X'); await pg.waitForTimeout(300);
  errs.push(...pg.errs); await pg.close();
  // Französisch: Beschriftung und GWR-Sprache
  pg = await mk(b, 1440, 900);
  if (pg) {
    await pg.route('**/*', r => /wmts|wms\.geo|SearchServer|cadastral|3d\.geo|jsdelivr/.test(r.request().url()) ? r.fulfill({ status: 204 }) : r.fallback());
    let u2 = null; await pg.route(/api3\.geo\.admin\.ch\/rest\/services\/ech\/MapServer\/identify/, r => { u2 = r.request().url(); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: [] }) }); });
    await pg.click('[data-lang=fr]');
    await pg.waitForTimeout(800); await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(1000);
    await pg.click('#kmOpen'); await pg.waitForTimeout(1500); await open3d(pg, true);
    const fr = await pg.evaluate(() => document.querySelector('#v3dDlg .v3h').textContent);
    await pg.check('#v3Bld'); await pg.waitForTimeout(300);
    await pg.evaluate(() => { const P = { OBJEKTART: 'Gebaeude Einzelhaus', Height: 9, Latitude: 46.5, Longitude: 7.4 }; window.__stub.picked = { tileset: window.__stub.tilesets[0], getProperty: k => P[k] }; window.__stub.click({ position: {} }); }); await pg.waitForTimeout(400);
    const t2 = await pg.textContent('#v3B');
    ok(/Arbres \(3D\)/.test(fr) && /Ombres portées/.test(fr) && /Bâtiment/.test(t2) && /aucune entrée au RegBL/.test(t2) && /lang=fr/.test(u2 || ''), 'FR: Beschriftung, Gebäudeinfo, GWR auf Französisch (' + t2 + ')');
    errs.push(...pg.errs);
  }
  ok(errs.length === 0, 'keine JS-Fehler ' + errs.join('|'));
  await b.close();
})();
