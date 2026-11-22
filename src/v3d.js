/* 3D-Ansicht (swisstopo): Gelände und Luftbild als 3D-Szene (CesiumJS), Leitungen, Schächte, Werklöcher, Sondagen, Flächen und Aushubgruben des Projekts als Überlagerung auf dem Gelände.
   Schweizweit (swisstopo und GWR, frei nutzbar mit Quellenangabe): 3D-Gebäude mit Gebäudeinfo per Klick (Objektart, Höhe, EGID und Adresse aus dem GWR), 3D-Bäume (Vegetation), Schattenwurf nach Datum und Uhrzeit (Schweizer Zeit).
   Nur am Computer (kein Handy). Die Bibliothek wird erst beim Öffnen nachgeladen. Bild für den Projektbericht: «Ansicht übernehmen».
   Daten (WGS84, [Breite, Länge]): { lines:[[ll]], pts:[{p:ll, l:text}], wl:[{p,l}], sond:[{p,l}], areas:[[ll]], pits:[[ll]] } */
(function () {
  "use strict";
  var VER = "1.120.0", BASE = "https://cdn.jsdelivr.net/npm/cesium@" + VER + "/Build/Cesium/";
  var SRI_JS = "sha384-u6lI9nKeZ0sgcSQty6qC4XQHU/ZG7JJ8PfRvtUQTH83OstsiEivIu3F9k012EB3W", SRI_CSS = "sha384-ghEeMdcWWzRv/BPeUcX835vcKDGrxvROXisl/Btpv3GeekBUXTSPVcFJpI1Tcrgp";   /* Prüfsummen der npm-Dateien cesium 1.120.0 */
  var TERRAIN = ["https://3d.geo.admin.ch/ch.swisstopo.terrain.3d/v1/", "https://3d.geo.admin.ch/1.0.0/ch.swisstopo.terrain.3d/default/20200520/4326/"];   /* aktueller Dienst (layer.json), danach älterer Pfad */
  var BUILDINGS = "https://3d.geo.admin.ch/ch.swisstopo.swissbuildings3d.3d/v1/tileset.json";
  var VEGETATION = "https://3d.geo.admin.ch/ch.swisstopo.vegetation.3d/v1/tileset.json";   /* Einzelbäume (i3dm), ganze Schweiz */
  var VEG_SSE = 32;   /* Leistung: Bäume in der Ferne gröber (Vorgabe 16 lud im Echttest 11.9 MB) */
  var IMAGERY = "https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function desktop() { try { return window.matchMedia("(min-width: 861px)").matches && !window.matchMedia("(pointer: coarse)").matches; } catch (e) { return true; } }
  function webgl() { try { var c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; } }
  function load(ok, bad) {
    if (window.Cesium) { ok(); return; }
    var base = window.__LVD_CESIUM_BASE || BASE; window.CESIUM_BASE_URL = base;
    var l = document.createElement("link"); l.rel = "stylesheet"; l.href = base + "Widgets/widgets.css"; if (base === BASE) { l.integrity = SRI_CSS; l.crossOrigin = "anonymous"; } document.head.appendChild(l);
    var s = document.createElement("script"); s.src = base + "Cesium.js"; if (base === BASE) { s.integrity = SRI_JS; s.crossOrigin = "anonymous"; } s.onload = function () { window.Cesium ? ok() : bad(); }; s.onerror = bad; document.head.appendChild(s);
  }
  /* Schweizer Ortszeit (Europe/Zurich, Sommer-/Winterzeit) → Zeitpunkt UTC */
  function zurich(dateStr, hours) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || ""); if (!m) return null;
    var hh = Math.floor(hours), mm = Math.round((hours - hh) * 60), g = Date.UTC(+m[1], +m[2] - 1, +m[3], hh, mm);
    var off = function (t) { try { var p = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Zurich", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(t)), q = {}; p.forEach(function (x) { q[x.type] = +x.value; }); return Date.UTC(q.year, q.month - 1, q.day, q.hour % 24, q.minute) - t; } catch (e) { return 3600000; } };
    var t = g - off(g); return new Date(g - off(t));
  }
  function hhmm(h) { var a = Math.floor(h), b = Math.round((h - a) * 60); if (b === 60) { a++; b = 0; } return (a < 10 ? "0" : "") + a + ":" + (b < 10 ? "0" : "") + b; }
  function today() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function bearing(a, b) { var dy = b[0] - a[0], dx = (b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180); return Math.atan2(dx, dy); }
  function open(o) {
    var tt = o.tt, d0 = o.data || {}, all = [];
    ["lines", "areas", "pits"].forEach(function (k) { (d0[k] || []).forEach(function (a) { a.forEach(function (p) { all.push(p); }); }); });
    ["pts", "wl", "sond"].forEach(function (k) { (d0[k] || []).forEach(function (q) { all.push(q.p); }); });
    var old = document.getElementById("v3dDlg"); if (old) old.remove();
    var d = document.createElement("dialog"); d.id = "v3dDlg"; d.className = "v3dlg"; d.setAttribute("aria-labelledby", "v3T");
    d.innerHTML = '<div class="v3h"><h2 id="v3T">' + esc(tt("v3_title")) + '</h2><div class="v3ctl">' +
      '<label>' + esc(tt("v3_ex")) + ' <select id="v3Ex"><option value="1">1×</option><option value="1.5">1.5×</option><option value="2">2×</option><option value="3">3×</option></select></label>' +
      '<label><input type="checkbox" id="v3Obj" checked> ' + esc(tt("v3_obj")) + '</label><label><input type="checkbox" id="v3Pit" checked> ' + esc(tt("v3_pit")) + '</label><label><input type="checkbox" id="v3Bld"> ' + esc(tt("v3_bld")) + '</label><label><input type="checkbox" id="v3Veg"> ' + esc(tt("v3_veg")) + '</label><label>' + esc(tt("v3_bOff")) + ' <input type="number" id="v3Off" value="0" step="5" min="-150" max="150" style="width:5em"> m</label>' +
      '<span class="v3sh"><label><input type="checkbox" id="v3Sh"> ' + esc(tt("v3_sh")) + '</label><label class="v3shx">' + esc(tt("v3_shD")) + ' <input type="date" id="v3Date" value="' + today() + '"></label><label class="v3shx">' + esc(tt("v3_shT")) + ' <input type="range" id="v3Time" min="5" max="21.5" step="0.25" value="' + Math.min(21.5, Math.max(5, new Date().getHours())) + '" aria-describedby="v3TimeO"> <output id="v3TimeO" for="v3Time">' + hhmm(Math.min(21.5, Math.max(5, new Date().getHours()))) + '</output></label></span>' +
      '<button type="button" class="btn small" id="v3Img">' + esc(tt("v3_img")) + '</button><button type="button" class="btn ghost small" id="v3X">' + esc(tt("v3_close")) + '</button></div></div>' +
      '<div class="v3m" id="v3Map"></div><p class="v3s" id="v3S" role="status"></p><p class="v3b" id="v3B" role="status" aria-live="polite" hidden></p><p class="v3c" id="v3I"></p><p class="v3c">' + esc(tt("v3_cred")) + '</p>';
    document.body.appendChild(d);
    var st = function (m) { var e = d.querySelector("#v3S"); if (e) e.textContent = m || ""; }, viewer = null, gone = false;
    function close() { if (gone) return; gone = true; try { if (viewer) viewer.destroy(); } catch (e) { } viewer = null; d.remove(); if (o.onClose) o.onClose(); }
    d.addEventListener("close", close); d.querySelector("#v3X").addEventListener("click", function () { d.close(); });
    d.showModal();
    if (!all.length) { st(tt("v3_empty")); return { close: close }; }
    if (!webgl()) { st(tt("v3_nogl")); return { close: close }; }
    if (!window.Cesium && location.protocol === "file:") { st(tt("v3_file")); return { close: close }; }   /* als lokale Datei geöffnet laufen die Arbeitsprozesse der 3D-Bibliothek nicht */
    st(tt("v3_loading"));
    load(function () { if (gone) return; try { build(); } catch (e) { st(tt("v3_err") + " " + (e && e.message || "")); } }, function () { st(tt("v3_err")); });
    function build() {
      var C = window.Cesium; try { C.Ion.defaultAccessToken = ""; } catch (e) { }
      viewer = new C.Viewer(d.querySelector("#v3Map"), { baseLayer: false, baseLayerPicker: false, geocoder: false, homeButton: false, sceneModePicker: false, navigationHelpButton: false, animation: false, timeline: false, fullscreenButton: false, infoBox: false, selectionIndicator: false, contextOptions: { webgl: { preserveDrawingBuffer: true } },
        requestRenderMode: true, maximumRenderTimeChange: Infinity });   /* Leistung: nur bei Änderung neu zeichnen (Kamera, Nachladen, Schalter) – im Leerlauf keine Rechenlast */
      var v = viewer, rr = function () { try { v.scene.requestRender(); } catch (e) { } }; v.scene.globe.depthTestAgainstTerrain = true;
      ["change", "input"].forEach(function (ty) { d.addEventListener(ty, function () { setTimeout(rr, 0); }); });   /* jede Einstellung zeichnet einmal neu */ v.scene.globe.baseColor = C.Color.fromCssColorString("#5b6b5e");
      v.imageryLayers.addImageryProvider(new C.UrlTemplateImageryProvider({ url: IMAGERY, tilingScheme: new C.WebMercatorTilingScheme(), maximumLevel: 19, credit: "© swisstopo" }));
      var tp = null;
      var cand = window.__LVD_TERRAIN ? [window.__LVD_TERRAIN] : TERRAIN, tOk = false, noT = function () { if (gone) return; look(); st(tt("v3_noTerrain")); info(tt("v3_iNoT")); }, info = function (m) { var e = d.querySelector("#v3I"); if (e) e.textContent = m; };
      /* Vorprüfung je Adresse: Nur ein Dienst mit gültiger Beschreibung (layer.json) wird eingebunden; sonst bliebe der Globus leer bzw. flach */
      function tryT(k) {
        if (k >= cand.length) { noT(); return; }
        var ac = window.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (ac) ac.abort(); }, 8000);
        fetch(cand[k] + "layer.json", ac ? { signal: ac.signal } : {}).then(function (r) { clearTimeout(tm); if (!r.ok) throw new Error("terrain"); return r.json(); }).then(function (j) { if (!j || !j.tiles) throw new Error("terrain"); return C.CesiumTerrainProvider.fromUrl(cand[k]); })
          .then(function (t) { if (gone) return; tp = t; tOk = true; v.terrainProvider = t; look(); info(tt("v3_iT") + " " + cand[k]); }).catch(function () { clearTimeout(tm); tryT(k + 1); });
      }
      tryT(0);
      var c3 = function (a) { var f = []; a.forEach(function (p) { f.push(p[1], p[0]); }); return C.Cartesian3.fromDegreesArray(f); };
      var dsO = new C.CustomDataSource("obj"), dsP = new C.CustomDataSource("pit"); v.dataSources.add(dsO); v.dataSources.add(dsP);
      (d0.areas || []).forEach(function (a) { if (a.length > 2) dsO.entities.add({ polygon: { hierarchy: c3(a), material: C.Color.fromCssColorString("#f28c00").withAlpha(0.35), outline: false } }); });
      (d0.lines || []).forEach(function (a) { if (a.length < 2) return; var pos = c3(a);
        dsO.entities.add({ polyline: { positions: pos, width: 9, material: C.Color.WHITE.withAlpha(0.9), clampToGround: true } });
        dsO.entities.add({ polyline: { positions: pos, width: 5, material: C.Color.fromCssColorString("#0b6b72"), clampToGround: true } }); });
      (d0.pits || []).forEach(function (a) { var q = a.slice(); q.push(a[0]); dsP.entities.add({ polyline: { positions: c3(q), width: 2.5, material: new C.PolylineDashMaterialProperty({ color: C.Color.fromCssColorString("#d9e2e4"), dashLength: 10 }), clampToGround: true } }); });
      [["pts", "#f28c00"], ["wl", "#7b3fa0"], ["sond", "#8a5b00"]].forEach(function (k) { (d0[k[0]] || []).forEach(function (q) {
        dsO.entities.add({ position: C.Cartesian3.fromDegrees(q.p[1], q.p[0]), point: { pixelSize: 12, color: C.Color.fromCssColorString(k[1]), outlineColor: C.Color.WHITE, outlineWidth: 2, heightReference: C.HeightReference.CLAMP_TO_GROUND, disableDepthTestDistance: Number.POSITIVE_INFINITY },
          label: { text: q.l || "", font: "600 13px sans-serif", fillColor: C.Color.WHITE, outlineColor: C.Color.fromCssColorString("#0a4f55"), outlineWidth: 4, style: C.LabelStyle.FILL_AND_OUTLINE, pixelOffset: new C.Cartesian2(0, -18), heightReference: C.HeightReference.CLAMP_TO_GROUND, disableDepthTestDistance: Number.POSITIVE_INFINITY } }); }); });
      function look() {
        var la = 0, lo = 0; all.forEach(function (p) { la += p[0]; lo += p[1]; }); la /= all.length; lo /= all.length;
        var mx = 0; all.forEach(function (p) { mx = Math.max(mx, Math.hypot((p[0] - la) * 111320, (p[1] - lo) * 111320 * Math.cos(la * Math.PI / 180))); });
        var hd = (d0.lines || []).filter(function (a) { return a.length > 1; })[0], head = hd ? bearing(hd[0], hd[hd.length - 1]) : 0;
        var cg = [C.Cartographic.fromDegrees(lo, la)];
        var go = function (h) { if (gone) return; v.camera.lookAt(C.Cartesian3.fromDegrees(lo, la, h || 0), new C.HeadingPitchRange(head, C.Math.toRadians(-32), Math.max(120, mx * 3.2))); v.camera.lookAtTransform(C.Matrix4.IDENTITY); st(""); };
        if (tp && C.sampleTerrainMostDetailed) C.sampleTerrainMostDetailed(tp, cg).then(function (r) { go(r[0].height); }, function () { go(0); }); else go(0);
      }
      d.querySelector("#v3Ex").addEventListener("change", function (e) { try { v.scene.verticalExaggeration = parseFloat(e.target.value) || 1; } catch (x) { } });
      d.querySelector("#v3Obj").addEventListener("change", function (e) { dsO.show = e.target.checked; });
      d.querySelector("#v3Pit").addEventListener("change", function (e) { dsP.show = e.target.checked; });
      var bld = null, offB = function () { if (!bld) return; var off = parseFloat(d.querySelector("#v3Off").value) || 0, c = bld.boundingSphere && bld.boundingSphere.center; if (!c) return; var n = C.Cartesian3.normalize(c, new C.Cartesian3()); bld.modelMatrix = C.Matrix4.fromTranslation(C.Cartesian3.multiplyByScalar(n, off, new C.Cartesian3())); };
      d.querySelector("#v3Off").addEventListener("change", offB);
      d.querySelector("#v3Bld").addEventListener("change", function (e) {
        if (!e.target.checked) { if (bld) bld.show = false; return; }
        if (!tOk) { st(tt("v3_bldNoT")); e.target.checked = false; return; }   /* ohne Gelände würden die Gebäude in der Luft schweben */
        if (bld) { bld.show = true; return; }
        st(tt("v3_loading")); C.Cesium3DTileset.fromUrl(window.__LVD_BUILDINGS || BUILDINGS).then(function (t) { if (gone) return; bld = t; castOnly(t); v.scene.primitives.add(t); offB(); st(tt("v3_bHint")); }).catch(function () { st(tt("v3_noBld")); e.target.checked = false; });
      });
      /* Gebäude und Bäume werfen Schatten nur aufs Gelände: Eigenschatten auf den Kachelflächen ergäbe Streifen («shadow acne», am Echttest gesehen) */
      var castOnly = function (t) { try { if (C.ShadowMode) t.shadows = C.ShadowMode.CAST_ONLY; } catch (e) { } };
      /* 3D-Bäume (swisstopo Vegetation) – wie Gebäude nur mit Gelände */
      var veg = null;
      d.querySelector("#v3Veg").addEventListener("change", function (e) {
        if (!e.target.checked) { if (veg) veg.show = false; return; }
        if (!tOk) { st(tt("v3_vegNoT")); e.target.checked = false; return; }
        if (veg) { veg.show = true; return; }
        st(tt("v3_loading")); C.Cesium3DTileset.fromUrl(window.__LVD_VEGETATION || VEGETATION, { maximumScreenSpaceError: window.__LVD_VEG_SSE || VEG_SSE }).then(function (t) { if (gone) return; veg = t; castOnly(t); v.scene.primitives.add(t); st(""); }).catch(function () { st(tt("v3_noVeg")); e.target.checked = false; });
      });
      /* Schattenwurf: Sonnenstand nach Datum und Uhrzeit (Schweizer Zeit); Gebäude, Bäume und Gelände werfen Schatten */
      var shSet = function () {
        var on = d.querySelector("#v3Sh").checked, h = parseFloat(d.querySelector("#v3Time").value), dt = zurich(d.querySelector("#v3Date").value, h);
        d.querySelector("#v3TimeO").textContent = hhmm(h);
        ["#v3Date", "#v3Time"].forEach(function (q) { d.querySelector(q).disabled = !on; });
        try {
          v.shadows = on; if (C.ShadowMode) v.terrainShadows = on ? C.ShadowMode.RECEIVE_ONLY : C.ShadowMode.DISABLED;
          if (v.shadowMap) { v.shadowMap.softShadows = true; v.shadowMap.size = 2048; v.shadowMap.maximumDistance = 3000; v.shadowMap.darkness = 0.45; }
          if (on && dt && v.clock && C.JulianDate) { v.clock.shouldAnimate = false; v.clock.currentTime = C.JulianDate.fromDate(dt); }
          if (v.scene.requestRender) v.scene.requestRender();
        } catch (x) { }
        o.shadowAt = on && dt ? dt.toISOString() : null;
      };
      ["#v3Sh", "#v3Date", "#v3Time"].forEach(function (q) { var el = d.querySelector(q); el.addEventListener("input", shSet); el.addEventListener("change", shSet); });
      shSet();
      /* Gebäudeinfo per Klick (geprüft an echten Kacheln: swissBUILDINGS3D liefert OBJEKTART, NAME_KOMPLETT, Height, Latitude/Longitude, REVISION_JAHR – keine EGID).
         EGID und Adresse kommen aus dem eidg. Gebäude- und Wohnungsregister (GWR, BFS) über api3.geo.admin.ch (Gebäudestandort, keine Projektdaten). */
      var selF = null, selC = null, bInfo = d.querySelector("#v3B"), seq = 0;
      var prop = function (f, k) { try { var x = f.getProperty(k); return typeof x === "string" ? (x.trim() || null) : x; } catch (e) { return null; } };
      var unpick = function () { if (selF) { try { selF.color = selC; } catch (e) { } rr(); } selF = null; seq++; bInfo.hidden = true; bInfo.textContent = ""; };
      var show = function (a) { bInfo.textContent = a.filter(Boolean).join(" · "); bInfo.hidden = false; };
      if (C.ScreenSpaceEventHandler && C.ScreenSpaceEventType) {
        var hnd = new C.ScreenSpaceEventHandler(v.scene.canvas);
        hnd.setInputAction(function (ev) {
          var f = null; try { f = v.scene.pick(ev.position); } catch (e) { }
          unpick();
          if (!f || typeof f.getProperty !== "function" || !bld || !bld.show || (f.tileset && f.tileset !== bld)) return;
          selF = f; try { selC = f.color; f.color = C.Color.fromCssColorString("#f2c200"); } catch (e) { } rr();
          var oa = prop(f, "OBJEKTART"), nm = prop(f, "NAME_KOMPLETT"), h = parseFloat(prop(f, "Height")), yr = prop(f, "REVISION_JAHR") || prop(f, "ERSTELLUNG_JAHR"), la = parseFloat(prop(f, "Latitude")), lo = parseFloat(prop(f, "Longitude"));
          var base = [tt("v3_bInfo") + (oa ? ": " + oa : ""), nm, isFinite(h) && h > 0 ? tt("v3_bH") + " " + h.toFixed(1) + " m" : null, yr ? tt("v3_bYear") + " " + yr : null];
          o.picked = { objektart: oa, name: nm, h: isFinite(h) ? Math.round(h * 10) / 10 : null, lat: la, lon: lo, egid: null, adr: null };
          if (!isFinite(la) || !isFinite(lo)) { show(base); return; }
          show(base.concat([tt("v3_gwrLoad")])); var my = ++seq, e5 = 0.0005;
          var url = (window.__LVD_GWR_URL || "https://api3.geo.admin.ch/rest/services/ech/MapServer/identify") + "?geometryType=esriGeometryPoint&geometry=" + lo + "," + la + "&sr=4326&layers=all:ch.bfs.gebaeude_wohnungs_register&tolerance=20&imageDisplay=100,100,96&mapExtent=" + [lo - e5, la - e5, lo + e5, la + e5].join(",") + "&returnGeometry=false&lang=" + (o.lang || "de");
          fetch(url).then(function (r) { if (!r.ok) throw new Error("gwr"); return r.json(); }).then(function (j) {
            if (my !== seq) return; var rs = (j && j.results) || [], a = rs[0] && rs[0].attributes;
            if (!a || !a.egid) { show(base.concat([tt("v3_gwrNone")])); return; }
            var adr = (a.strname_deinr || a.label || "") + (a.dplz4 ? ", " + a.dplz4 + " " + (a.dplzname || a.ggdename || "") : "");
            o.picked.egid = String(a.egid); o.picked.adr = adr.trim();
            show(base.concat(["EGID " + a.egid + (rs.length > 1 ? " (+" + (rs.length - 1) + ")" : ""), adr.trim()]));
          }).catch(function () { if (my === seq) show(base.concat([tt("v3_gwrErr")])); });
        }, C.ScreenSpaceEventType.LEFT_CLICK);
      }
      d.querySelector("#v3Bld").addEventListener("change", function (e) { if (!e.target.checked) unpick(); });
      d.querySelector("#v3Img").addEventListener("click", function () {
        try { v.render(); var cv = v.scene.canvas, W = Math.min(1400, cv.width), H = Math.round(W * cv.height / cv.width), c2 = document.createElement("canvas"); c2.width = W; c2.height = H; c2.getContext("2d").drawImage(cv, 0, 0, W, H);
          var url = c2.toDataURL("image/jpeg", 0.85); if (o.onImage) o.onImage(url, { ex: parseFloat(d.querySelector("#v3Ex").value) || 1, w: W, h: H }); st(tt("v3_imgDone")); } catch (e) { st(tt("v3_err") + " " + (e && e.message || "")); }
      });
      o.viewer = v; window.__V3D_VIEWER = v; window.__V3D_O = o;   /* Testzugriff */
    }
    return { close: close };
  }
  window.V3D = { open: open, desktop: desktop, webgl: webgl, VER: VER, zurich: zurich };
})();
