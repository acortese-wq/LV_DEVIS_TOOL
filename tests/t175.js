/* t175: 3D-Ansicht «Untergrund» (30.12.2026): Swisscom-Rohre und Fremdleitungen in ihrer Tiefe, Konflikte mit K-Nummer wie im Bericht
   - Schalter «Untergrund» nur mit Leitungen/Fremdleitungen; mit Fremdleitungen von Anfang an ein
   - Gelände durchsichtig, Kamera darf unter die Oberfläche; aus = wieder normal
   - Tiefen: Rohrmitte = Überdeckung + DN/2, Graben als Wand bis zur Sohle, Fremdleitung = Überdeckung + Ø/2; unbekannte Tiefe gestrichelt
   - Überhöhung um die Geländehöhe des Projekts (verticalExaggerationRelativeHeight), Tiefen werden gleich überhöht
   Cesium wird durch eine Attrappe ersetzt (kein Netz). Am 30.12.2026 mit der echten Bibliothek (cesium 1.120.0) und dem swisstopo-Gelände in Chur geprüft. */
const K = require('./lib/k.js'), { chromium, ok, mk } = K;
const STUB = () => {
  const calls = { ds: {} };
  const col = { withAlpha(a) { return { css: this.css, a }; } };
  class DS { constructor(n) { this.name = n; this.show = true; const v = []; this.entities = { values: v, add(e) { v.push(e); return e; }, removeAll() { v.length = 0; } }; calls.ds[n] = this; } }
  window.__stub = calls;
  window.Cesium = {
    Ion: {}, Color: { fromCssColorString: c => ({ css: c, withAlpha(a) { return { css: c, a }; } }), WHITE: col }, Cartesian3: { fromDegreesArray: a => a, fromDegrees: (x, y, z) => [x, y, z] }, Cartesian2: function () { }, Cartographic: { fromDegrees: (x, y) => ({ x, y, height: 0 }) },
    UrlTemplateImageryProvider: function () { }, WebMercatorTilingScheme: function () { }, CesiumTerrainProvider: { fromUrl: () => Promise.resolve({ t: 1 }) },
    PolylineDashMaterialProperty: function (o) { this.dash = true; this.color = o.color; }, HeightReference: { CLAMP_TO_GROUND: 1 }, LabelStyle: { FILL_AND_OUTLINE: 2 }, HeadingPitchRange: function () { }, Math: { toRadians: x => x }, Matrix4: { IDENTITY: 1 },
    CustomDataSource: DS, ArcType: { NONE: 0 }, sampleTerrainMostDetailed: (tp, cs) => Promise.resolve(cs.map(c => ({ x: c.x, y: c.y, height: 500 }))),
    ShadowMode: { DISABLED: 0, ENABLED: 1, CAST_ONLY: 2, RECEIVE_ONLY: 3 }, JulianDate: { fromDate: d => ({ iso: d.toISOString() }) },
    ScreenSpaceEventType: { LEFT_CLICK: 2 }, ScreenSpaceEventHandler: function () { this.setInputAction = () => { }; },
    Cesium3DTileset: { fromUrl: () => Promise.resolve({ show: true }) },
    Viewer: function (el) {
      const cv = document.createElement('canvas'); cv.width = 1200; cv.height = 700; el.appendChild(cv);
      this.scene = { globe: { translucency: { enabled: false } }, canvas: cv, primitives: { add() { } }, requestRender() { }, pick: () => null, screenSpaceCameraController: { enableCollisionDetection: true }, verticalExaggeration: 1 };
      this.imageryLayers = { addImageryProvider() { } }; this.dataSources = { add() { } }; this.clock = {};
      this.shadowMap = {}; this.camera = { lookAt() { }, lookAtTransform() { } }; this.render = () => { }; this.destroy = () => { };
    },
  };
};
async function open3d(pg) {
  await pg.evaluate(STUB);
  await pg.evaluate(() => document.querySelector('[data-k=v3d]').click()); await pg.waitForTimeout(1500);
}
const ug = pg => pg.evaluate(() => { const d = window.__stub.ds.ug; if (!d) return null; const r = (a, n = 2) => Math.round(a * 10 ** n) / 10 ** n;
  return { show: d.show, walls: d.entities.values.filter(e => e.wall).map(e => ({ min: r(e.wall.minimumHeights[0]), max: r(e.wall.maximumHeights[0]) })),
    lines: d.entities.values.filter(e => e.polyline).map(e => ({ z: r(e.polyline.positions[0][2]), css: (e.polyline.material.color || e.polyline.material).css, dash: !!e.polyline.material.dash, n: e.polyline.positions.length })),
    pts: d.entities.values.filter(e => e.point).map(e => ({ t: e.label.text, z: r(e.position[2]), css: e.point.color.css })) }; });
(async () => {
  const b = await chromium.launch(), errs = [];
  const pg = await mk(b, 1440, 900); pg.on('pageerror', e => errs.push(e.message));
  await pg.route('**/*', r => /wmts|wms\.geo|SearchServer|cadastral|3d\.geo|jsdelivr|api3|geodienste/.test(r.request().url()) ? r.fulfill({ status: 204 }) : r.fallback());
  await pg.route(/3d\.geo\.admin\.ch.*layer\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ tiles: ['{z}/{x}/{y}.terrain'] }) }));
  await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(1000);
  await pg.click('#kmOpen'); for (let t = 0; t < 40 && !(await pg.locator('dialog[open]').count()); t++) await pg.waitForTimeout(250); await pg.waitForTimeout(1200);
  const X = 2759000, Y = 1191000;
  /* nur die Swisscom-Leitung: Schalter da, aus */
  await pg.evaluate(([X, Y]) => { const M = window.__KM.M(); M.lines.length = 0; M.pts.length = 0; M.notes.length = 0; M.wl && (M.wl.length = 0); M.sond && (M.sond.length = 0); M.areas && (M.areas.length = 0);
    M.lines.push({ id: 'l1', pts: [[X, Y], [X + 40, Y]], cfg: { rt: { '100': 2 }, art: 'kies', fl: 'belag', T: '0.80', B: '' } }); window.__KM.refresh(); }, [X, Y]);
  await open3d(pg);
  ok(await pg.locator('#v3Ug').count() === 1 && !(await pg.isChecked('#v3Ug')), 'Schalter «Untergrund» vorhanden, ohne Fremdleitungen aus');
  ok(/Untergrund \(Leitungen in Tiefe\)/.test(await pg.textContent('#v3dDlg .v3ctl')), 'Beschriftung «Untergrund (Leitungen in Tiefe)»');
  await pg.click('#v3X'); await pg.waitForTimeout(300);
  /* mit Fremdleitungen wie t174: Gas oberhalb (rot), Strom Tiefe unbekannt (gelb), Wasser unterhalb (ok) */
  await pg.evaluate(([X, Y]) => { const M = window.__KM.M();
    M.notes.push({ id: 'f1', type: 'fl', med: 'wasser', pts: [[X + 5, Y - 5], [X + 5, Y + 5]], t: '1.20', dn: '150', name: 'IBC' },
      { id: 'f2', type: 'fl', med: 'gas', pts: [[X + 10, Y - 5], [X + 10, Y + 5]], t: '0.40', dn: '100' },
      { id: 'f3', type: 'fl', med: 'strom', pts: [[X + 15, Y - 5], [X + 15, Y + 5]], t: '', dn: '' }); window.__KM.refresh(); }, [X, Y]);
  await open3d(pg);
  ok(await pg.isChecked('#v3Ug'), 'mit Fremdleitungen: «Untergrund» von Anfang an ein');
  let u = await ug(pg);
  const gl = await pg.evaluate(() => { const v = window.__V3D_VIEWER; return { tr: v.scene.globe.translucency.enabled, a: v.scene.globe.translucency.frontFaceAlpha, col: v.scene.screenSpaceCameraController.enableCollisionDetection, h0: v.scene.verticalExaggerationRelativeHeight }; });
  ok(u && u.show && gl.tr === true && gl.a === 0.45 && gl.col === false, 'Gelände durchsichtig (45 %), Kamera darf unter die Oberfläche: ' + JSON.stringify(gl));
  ok(gl.h0 === 500, 'Überhöhung bezogen auf die Geländehöhe des Projekts (500 m)');
  /* Rohrscheitel 0.65 m + DN/2 0.05 = 0.70 m; Sohle 0.80 m */
  ok(u.walls.length === 1 && u.walls[0].max === 500 && u.walls[0].min === 499.2, 'Graben als Wand von der Oberfläche bis zur Sohle (0.80 m): ' + JSON.stringify(u.walls));
  const pipe = u.lines.find(l => l.css === '#0b6b72');
  ok(pipe && pipe.z === 499.3 && pipe.n > 15, 'Swisscom-Rohr petrol in Rohrmitte 0.70 m, Linie verdichtet (Gelände folgen): ' + JSON.stringify(pipe));
  const fz = u.lines.filter(l => l.css !== '#0b6b72' && l.n > 2).map(l => l.z + (l.dash ? 'd' : '')).sort().join(' ');
  ok(fz === '498.73 499.15d 499.55', 'Fremdleitungen in ihrer Tiefe (Wasser 1.20+0.075, Gas 0.40+0.05, Strom angenommen 0.80+0.05 gestrichelt): ' + fz);
  ok(u.pts.map(p => p.t + ':' + p.z + ':' + p.css).join(' ') === 'K2:499.55:#b8332a K3:499.15:#b25e00', 'Konflikte mit K-Nummer wie im Bericht (rot K2, gelb K3), Wasser (K1 ok) ohne Marke: ' + JSON.stringify(u.pts));
  /* Überhöhung 3×: Tiefen gleich überhöht wie das Gelände (um 500 m) */
  await pg.selectOption('#v3Ex', '3'); await pg.waitForTimeout(400);
  u = await ug(pg);
  ok(u.walls[0].min === 497.6 && u.lines.find(l => l.css === '#0b6b72').z === 497.9 && u.pts[0].z === 498.65, 'Überhöhung 3×: Sohle 2.40 m, Rohr 2.10 m, K2 1.35 m unter Gelände');
  /* aus: Gelände wieder deckend, Kamera über dem Boden */
  await pg.click('#v3Ug'); await pg.waitForTimeout(300);
  const off = await pg.evaluate(() => { const v = window.__V3D_VIEWER; return { show: window.__stub.ds.ug.show, tr: v.scene.globe.translucency.enabled, col: v.scene.screenSpaceCameraController.enableCollisionDetection }; });
  ok(!off.show && !off.tr && off.col, 'Untergrund aus: Gelände deckend, Kamera wieder über dem Boden');
  await pg.click('#v3Ug'); await pg.waitForTimeout(400);
  ok((await ug(pg)).show, 'wieder ein (von Hand)');
  ok(!errs.length, 'keine JS-Fehler: ' + errs.join(' | '));
  await b.close();
})();
