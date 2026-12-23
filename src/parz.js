/* =====================================================================
   Betroffene Parzellen entlang der Trasse
   Quelle: swisstopo CadastralWebMap (Amtliche Vermessung der Kantone) über api3.geo.admin.ch (Identify, LV95).
   Zuordnung: exakte Geometrie (Länge der Achse innerhalb der Parzelle), Puffer 1 m für Messungenauigkeit.
   Ergebnis im Projekt (S.parz): Liste mit Zustimmungsspalten, Kartenbild als SVG (offline, druckbar).
   Rechenkern unberührt. App-Konzept und Urheber: Alessandro Cortese
   ===================================================================== */
var PARZ = (function () {
  "use strict";
  var API = "https://api3.geo.admin.ch/rest/services/ech/MapServer/identify";
  var LAYER = "ch.kantone.cadastralwebmap-farbe", GEM = "ch.swisstopo.swissboundaries3d-gemeinde-flaeche.fill", BAUZ = "ch.are.bauzonen", AREAL = "ch.bfs.arealstatistik";   /* ARE: Bauzonen Schweiz (harmonisiert), nur Bauzonen – ausserhalb: keine Treffer = Nichtbauzone */
  var BUF = 1, CHUNK = 250, EDGE = 0.5;   /* Puffer m · Abschnittslänge der Abfrage m · «nur berührt» unter dieser Länge m */
  var ART = ["", "privat", "gemeinde", "kanton", "bund", "strasse", "andere"], ZUST = ["offen", "erteilt", "nichtn", "abgel"];
  var cx = null, busy = false, prog = "";

  /* ---------- Geometrie (LV95, Meter) ---------- */
  function hyp(a, b) { return Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1])); }
  function segT(a, b, c, d) {
    var rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], den = rx * sy - ry * sx; if (Math.abs(den) < 1e-12) return null;
    var t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
  }
  function inPoly(p, rings) {
    var c = false; rings.forEach(function (r) { for (var i = 0, j = r.length - 1; i < r.length; j = i++) {
      if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; } });
    return c;
  }
  function ptSeg(p, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
    return hyp(p, [a[0] + t * dx, a[1] + t * dy]);
  }
  /* Länge der Strecke a-b innerhalb der Parzelle, Beginn (m ab a) und ein Punkt innerhalb */
  function clip(a, b, rings) {
    var ts = [0, 1]; rings.forEach(function (r) { for (var i = 0; i < r.length - 1; i++) { var t = segT(a, b, r[i], r[i + 1]); if (t != null) ts.push(t); } });
    ts.sort(function (x, y) { return x - y; });
    var L = hyp(a, b), len = 0, first = null, ip = null;
    for (var i = 0; i < ts.length - 1; i++) { if (ts[i + 1] - ts[i] < 1e-9) continue; var m = (ts[i] + ts[i + 1]) / 2, p = [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m];
      if (inPoly(p, rings)) { len += (ts[i + 1] - ts[i]) * L; if (first == null) { first = ts[i] * L; ip = p; } } }
    return { len: len, first: first, ip: ip };
  }
  function minDist(a, b, rings) {
    var d = Infinity; rings.forEach(function (r) { for (var i = 0; i < r.length - 1; i++) {
      if (segT(a, b, r[i], r[i + 1]) != null) { d = 0; return; }
      d = Math.min(d, ptSeg(a, r[i], r[i + 1]), ptSeg(b, r[i], r[i + 1]), ptSeg(r[i], a, b), ptSeg(r[i + 1], a, b)); } });
    return d;
  }
  function simplify(pts, tol) {
    if (pts.length < 5) return pts; var keep = new Array(pts.length), st = [[0, pts.length - 1]]; keep[0] = keep[pts.length - 1] = true;
    while (st.length) { var s = st.pop(), mx = 0, ix = -1; for (var i = s[0] + 1; i < s[1]; i++) { var d = ptSeg(pts[i], pts[s[0]], pts[s[1]]); if (d > mx) { mx = d; ix = i; } }
      if (mx > tol && ix > 0) { keep[ix] = true; st.push([s[0], ix], [ix, s[1]]); } }
    return pts.filter(function (p, i) { return keep[i]; });
  }
  function r1(v) { return Math.round(v * 10) / 10; }
  function rings(g) {
    if (!g) return []; var out = []; if (g.type === "Polygon") out = g.coordinates; else if (g.type === "MultiPolygon") g.coordinates.forEach(function (p) { out = out.concat(p); });
    return out.map(function (r) { return r.map(function (p) { return [p[0], p[1]]; }); });
  }
  /* Trasse = alle Linien der swisstopo-Karte (LV95); Plan-Linien in Pixeln sind keine Geodaten */
  function traces(S) { return ((S.karte && S.karte.lines) || []).filter(function (l) { return l.pts && l.pts.length > 1 && l.pts.every(function (p) { return isFinite(p[0]) && isFinite(p[1]) && p[0] > 2e6; }); }); }
  function sig(S) {
    var s = JSON.stringify(traces(S).map(function (l) { return l.pts.map(function (p) { return [Math.round(p[0]), Math.round(p[1])]; }); })), h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return String(h);
  }
  function totalLen(S) { return traces(S).reduce(function (a, l) { var s = 0; for (var i = 1; i < l.pts.length; i++) s += hyp(l.pts[i - 1], l.pts[i]); return a + s; }, 0); }
  function chunks(pts) {   /* Abschnitte von höchstens CHUNK Metern für die Abfrage */
    var out = [], cur = [pts[0]], acc = 0;
    for (var i = 1; i < pts.length; i++) { cur.push(pts[i]); acc += hyp(pts[i - 1], pts[i]); if (acc >= CHUNK && i < pts.length - 1) { out.push(cur); cur = [pts[i]]; acc = 0; } }
    out.push(cur); return out;
  }

  /* ---------- Abfrage ---------- */
  function ident(layer, geomType, geom, ext, geo) {
    var cxm = (ext[0] + ext[2]) / 2, cym = (ext[1] + ext[3]) / 2, e = [cxm - 50, cym - 50, cxm + 50, cym + 50];   /* 100 m auf 100 px: 1 px = 1 m */
    var u = (window.__LVD_PARZ_URL || API) + "?geometryType=" + geomType + "&geometry=" + encodeURIComponent(geom) + "&sr=2056&layers=all:" + layer + "&tolerance=" + (geo ? 2 : 0) +
      "&imageDisplay=100,100,96&mapExtent=" + e.join(",") + "&returnGeometry=" + (geo ? "true" : "false") + (geo ? "&geometryFormat=geojson" : "") + "&lang=de";
    return fetch(u).then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.json(); }).then(function (j) { return (j && j.results) || []; });
  }
  function bbox(pts) { var x0 = 1e12, y0 = 1e12, x1 = -1e12, y1 = -1e12; pts.forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }); return [x0, y0, x1, y1]; }
  function pool(tasks, n, step) {
    var i = 0, done = 0, res = []; return new Promise(function (ok, ko) { var fail = false;
      function next() { if (fail) return; if (i >= tasks.length) { if (done === tasks.length) ok(res); return; } var k = i++; tasks[k]().then(function (v) { res[k] = v; done++; step(done, tasks.length); next(); }, function (e) { fail = true; ko(e); }); }
      for (var w = 0; w < Math.min(n, tasks.length); w++) next(); if (!tasks.length) ok(res); });
  }
  function gemOf(pt) {
    return ident(GEM, "esriGeometryPoint", pt[0] + "," + pt[1], [pt[0], pt[1], pt[0], pt[1]], false).then(function (rs) {
      var best = null; rs.forEach(function (r) { var a = r.attributes || {}; if (!a.gemname) return; if (!best || a.is_current_jahr === true || (best.is_current_jahr !== true && (a.jahr || 0) > (best.jahr || 0))) best = a; });
      return best ? best.gemname : ""; }).catch(function () { return ""; });
  }
  function bzOf(pt) {   /* Bauzone am Punkt: {d, f, c}; {c:"0"} = ausserhalb der Bauzonen; null = Abfrage fehlgeschlagen */
    return ident(BAUZ, "esriGeometryPoint", pt[0] + "," + pt[1], [pt[0], pt[1], pt[0], pt[1]], false).then(function (rs) {
      var a = rs.length ? (rs[0].attributes || {}) : null; return a ? { d: a.ch_bez_d || "", f: a.ch_bez_f || "", c: String(a.ch_code_hn || "") } : { d: "", f: "", c: "0" }; }).catch(function () { return null; });
  }
  function nuOf(pt) {   /* Nutzung (Arealstatistik BFS, 100-m-Raster, neuester Stand): Wald, Wiese, … in vier Sprachen; null = Abfrage fehlgeschlagen */
    return ident(AREAL, "esriGeometryPoint", pt[0] + "," + pt[1], [pt[0], pt[1], pt[0], pt[1]], false).then(function (rs) {
      var best = null; rs.forEach(function (r) { var a = r.attributes || {}; if (a.desc_as_72_de && (!best || (a.year || 0) > (best.year || 0))) best = a; });
      return best ? { d: best.desc_as_72_de, f: best.desc_as_72_fr || "", i: best.desc_as_72_it || "", e: best.desc_as_72_en || "" } : { d: "", f: "", i: "", e: "" }; }).catch(function () { return null; });
  }
  function nuLab(it, lang) {
    if (it.nuMan) return it.nu || ""; var k = { fr: "nuf", it: "nui", en: "nue" }[lang]; return (k && it[k]) || it.nu || "";
  }
  function bzLab(it, lang, tt) {   /* Anzeige: eigene Eingabe, sonst Dienstwert in der Sprache; «ausserhalb Bauzone» für c = 0 */
    if (it.bzMan || (it.bz && !it.bzc)) return it.bz || "";
    if (it.bzc === "0") return tt ? tt("pz_bzNone") : "";
    return (lang === "fr" && it.bzf ? it.bzf : it.bz) || "";
  }
  function analyse(S, feats) {
    var T = traces(S), items = [];
    feats.forEach(function (f) {
      var rg = rings(f.geometry); if (!rg.length) return; var p = f.properties || f.attributes || {}, len = 0, dist = Infinity, pos = Infinity, ip = null;
      T.forEach(function (l, li) { var cum = 0; for (var i = 1; i < l.pts.length; i++) { var a = l.pts[i - 1], b = l.pts[i], c = clip(a, b, rg);
        if (c.len > 0) { len += c.len; if (c.first != null && li * 1e7 + cum + c.first < pos) { pos = li * 1e7 + cum + c.first; ip = c.ip; } dist = 0; }
        else { var d = minDist(a, b, rg); if (d < dist) dist = d; if (d <= BUF && pos === Infinity) pos = li * 1e7 + cum + hyp(a, b) / 2; }
        cum += hyp(a, b); } });
      if (!(len > 0) && !(dist <= BUF)) return;
      var poly = rg.map(function (r) { var s = simplify(r, 0.2), t = 0.2; while (s.length > 300) { t *= 2; s = simplify(r, t); } return s.map(function (q) { return [r1(q[0]), r1(q[1])]; }); });
      items.push({ egrid: p.egris_egrid || "", nr: String(p.number || ""), ak: p.ak || "", identnd: p.identnd || "", typ: p.realestate_type == null ? "" : String(p.realestate_type),
        len: r1(len), rand: len < EDGE, gem: "", pos: pos, ip: ip || rg[0][0], poly: poly });
    });
    items.sort(function (a, b) { return a.pos - b.pos; }); return items;
  }
  function run() {
    var S = cx.S(), T = traces(S);
    if (busy) return Promise.resolve(); if (!T.length) { S.parz.err = "nolines"; cx.rerender(); return Promise.resolve(); }
    busy = true; prog = "0/1"; S.parz.err = ""; cx.rerender();
    var tasks = []; T.forEach(function (l) { chunks(l.pts).forEach(function (c) { var bb = bbox(c);
      tasks.push(function () { return ident(LAYER, "esriGeometryPolyline", JSON.stringify({ paths: [c] }), bb, true); }); }); });
    var seen = {}, feats = [], cut = false;
    return pool(tasks, 4, function (d, n) { prog = d + "/" + n; var tx = cx.fill(cx.tt("pz_loading"), { n: d, m: n }); [].forEach.call(document.querySelectorAll(".pzprog"), function (e) { e.textContent = tx; }); })
      .then(function (all) { all.forEach(function (rs) { if (rs.length >= 200) cut = true; rs.forEach(function (f) { var k = f.featureId || (f.properties || {}).egris_egrid; if (!seen[k]) { seen[k] = 1; feats.push(f); } }); });
        var items = analyse(S, feats), ids = {}; items.forEach(function (it) { ids[it.identnd] = it.ip; });
        var keys = Object.keys(ids); return pool(keys.map(function (k) { return function () { return gemOf(ids[k]).then(function (g) { return [k, g]; }); }; }), 4, function () { })
          .then(function (gs) { var gm = {}; gs.forEach(function (g) { gm[g[0]] = g[1]; }); items.forEach(function (it) { it.gem = gm[it.identnd] || ""; delete it.pos; });
            return pool(items.map(function (it) { return function () { return Promise.all([bzOf(it.ip), nuOf(it.ip)]).then(function (z) { if (z[0]) { it.bz = z[0].d; it.bzf = z[0].f; it.bzc = z[0].c; } if (z[1]) { it.nu = z[1].d; it.nuf = z[1].f; it.nui = z[1].i; it.nue = z[1].e; } }); }; }), 4, function () { }); })
          .then(function () { items.forEach(function (it) { delete it.ip; }); return { items: items, cut: cut }; }); })
      .then(function (r) {
        var old = {}; (S.parz.items || []).forEach(function (o) { if (!o.man && o.egrid) old[o.egrid] = o; });
        var man = (S.parz.items || []).filter(function (o) { return o.man; });
        var now = new Date(), d = ("0" + now.getDate()).slice(-2) + "." + ("0" + (now.getMonth() + 1)).slice(-2) + "." + now.getFullYear();
        r.items.forEach(function (it) { var o = old[it.egrid]; it.art = o ? o.art : ""; it.zust = o ? o.zust : "offen"; it.datum = o ? o.datum : ""; it.bem = o ? o.bem : ""; if (o && o.bzMan) { it.bz = o.bz; it.bzf = ""; it.bzc = ""; it.bzMan = 1; } if (o && o.nuMan) { it.nu = o.nu; it.nuf = it.nui = it.nue = ""; it.nuMan = 1; } });
        S.parz.items = r.items.concat(man); S.parz.stand = d; S.parz.sig = sig(S); S.parz.cut = r.cut; S.parz.err = ""; S.parz.tot = r1(totalLen(S));
      }).catch(function () { S.parz.err = "net"; })
      .then(function () { busy = false; cx.save(); cx.rerender(); });
  }

  /* ---------- Darstellung ---------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fm(v) { return (Math.round(v * 10) / 10).toLocaleString("de-CH", { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  /* Entschädigung je Parzelle: Dauerfläche = Länge × Streifenbreite (je Parzelle oder Vorgabe des Projekts), temporäre Fläche und Entschädigung von Hand */
  function pn(v) { var x = parseFloat(String(v == null ? "" : v).replace(/['’\s]/g, "").replace(",", ".")); return isFinite(x) ? x : 0; }
  function brOf(it, P) { return pn(it.bre) > 0 ? pn(it.bre) : pn(P && P.bre); }
  function dfl(it, P) { return Math.round(pn(it.len) * brOf(it, P) * 10) / 10; }
  function entSum(P) { var s = { d: 0, t: 0, e: 0 }; (P.items || []).forEach(function (i) { s.d += dfl(i, P); s.t += pn(i.tmp); s.e += pn(i.ent); }); return s; }
  function entUsed(P, S) { return !!((S && DLV.calc(S, S.lang).total > 0) || pn(P.bre) || (P.items || []).some(function (i) { return i.eig || i.pae || pn(i.bre) || pn(i.tmp) || pn(i.ent) || i.gb || (i.xp && Object.keys(i.xp).some(function (k) { return pn(i.xp[k]) > 0; })) || DLV.suggest(i.nu); })); }
  function fch(v) { return (Math.round(v * 100) / 100).toLocaleString("de-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function sel(opts, val, attrs, cls) { return '<select' + (cls ? ' class="' + cls + '"' : "") + " " + attrs + ">" + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(val) ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select>"; }
  function entTable(S, tt, ed) {
    var P = S.parz, items = P.items || []; if (!items.length) return ""; var s = entSum(P), lang = S.lang || "de";
    var def = ed ? '<div class="pzdef"><label>' + esc(tt("pz_bre_def")) + ' <input class="mini" data-pzg="bre" inputmode="decimal" value="' + esc(P.bre || "") + '"></label> <span class="hint">' + esc(tt("pz_ent_hint")) + "</span></div>" : "";
    var th = "<thead><tr><th>#</th><th>" + esc(tt("pz_c_nr")) + "</th><th>" + esc(tt("pz_c_eig")) + "</th><th>" + esc(tt("pz_c_pae")) + "</th><th>" + esc(tt("pz_c_gb")) + "</th><th class='num'>" + esc(tt("pz_c_len")) + "</th><th class='num'>" + esc(tt("pz_c_bre")) + "</th><th class='num'>" + esc(tt("pz_c_dfl")) + "</th><th class='num'>" + esc(tt("pz_c_tfl")) + "</th><th class='num'>" + esc(tt("dl_weitere")) + "</th></tr></thead>";
    var rows = items.map(function (it, i) {
      var inp = function (k, cls, lab) { return ed ? '<input class="' + cls + '" data-pz="' + k + '" data-i="' + i + '" value="' + esc(it[k] || "") + '" aria-label="' + esc(tt(lab)) + '" inputmode="' + (cls === "mini" ? "decimal" : "text") + '">' : esc(it[k] || ""); };
      var sg = DLV.suggest(it.nu), gb = it.gb || "", gbTxt = gb ? DLV.areaName(gb, lang) : (sg ? tt("dl_gbSug").replace("{n}", DLV.areaName(sg, lang)) : tt("dl_gbPick"));
      var gsel = ed ? sel([["", gbTxt]].concat(DLV.AREAS.map(function (g) { return [g, DLV.areaName(g, lang)]; })), gb, 'data-pz="gb" data-i="' + i + '" aria-label="' + esc(tt("pz_c_gb")) + '"') : esc(gbTxt);
      return "<tr><td>" + (i + 1) + "</td><td>" + esc(it.nr) + "</td><td>" + inp("eig", "mid", "pz_c_eig") + "</td><td>" + inp("pae", "mid", "pz_c_pae") + "</td><td>" + gsel + '</td><td class="num">' + (it.len === "" ? "—" : fm(+it.len || 0)) + '</td><td class="num">' + (ed ? inp("bre", "mini", "pz_c_bre") : esc(it.bre || (P.bre ? P.bre : ""))) + '</td><td class="num" data-dfl="' + i + '">' + (brOf(it, P) ? fm(dfl(it, P)) : "—") + '</td><td class="num">' + inp("tmp", "mini", "pz_c_tfl") + '</td><td class="num">' + inp("ent", "mini", "dl_weitere") + "</td></tr>"; }).join("");
    var tot = '<tr class="pztot"><td colspan="7">' + esc(tt("pz_ent_sum")) + '</td><td class="num" data-tot="d">' + fm(s.d) + '</td><td class="num" data-tot="t">' + fm(s.t) + '</td><td class="num" data-tot="e">' + fch(s.e) + "</td></tr>";
    var xp = "", full = !!P.dlvFull;
    if (ed && full) {
      var xh = "<thead><tr><th>#</th><th>" + esc(tt("pz_c_nr")) + "</th>" + DLV.XP.concat(["Z601", "Z602"]).map(function (z) { return "<th class='num' title='" + esc(DLV.nm(z, lang)) + "'>" + esc(z) + "<br><small>" + esc(DLV.nm(z, lang)) + "</small></th>"; }).join("") + "</tr></thead>";
      var xr = items.map(function (it, i) { return "<tr><td>" + (i + 1) + "</td><td>" + esc(it.nr) + "</td>" + DLV.XP.concat(["Z601", "Z602"]).map(function (z) { return '<td class="num"><input class="mini" data-pzk="xp.' + z + '" data-i="' + i + '" inputmode="decimal" value="' + esc((it.xp || {})[z] || "") + '" aria-label="' + esc(z + " " + DLV.nm(z, lang)) + ' ' + esc(it.nr) + '"></td>'; }).join("") + "</tr>"; }).join("");
      xp = '<h4 class="pzh4">' + esc(tt("dl_xp_h")) + '</h4><div class="pzwrap" tabindex="0"><table class="pzent pzx">' + xh + "<tbody>" + xr + "</tbody></table></div>";
    }
    return '<h4 class="pzh4">' + esc(tt("pz_h_ent")) + "</h4>" + def + '<div class="pzwrap" tabindex="0"><table class="pzent pzx">' + th + "<tbody>" + rows + "</tbody><tfoot>" + tot + "</tfoot></table></div>" +
      xp + '<h4 class="pzh4">' + esc(tt("dl_h")) + '</h4>' + (ed ? '<label class="pzchk"><input type="checkbox" data-pzg="full"' + (full ? " checked" : "") + '> ' + esc(tt("dl_full")) + "</label>" : "") + '<p class="hint">' + esc(tt("dl_stand").replace("{d}", DLV.data.stand)) + '</p><div data-dlvout="' + (ed ? 1 : 0) + '">' + dlvOut(S, tt, ed) + "</div>";
  }
  /* DLV-Positionen je Parzelle und Zusammenfassung je Eigentümer (ed: Auswahl Trassebreite/Überdeckung, Kontrollkästchen) */
  function dlvOut(S, tt, ed) {
    var R = DLV.calc(S, S.lang), lang = S.lang || "de", items = S.parz.items || []; if (!items.length) return "";
    var full = R.full; ed = ed && full;   /* vereinfacht: keine Auswahl je Linie/Schacht */
    var zOpts = [["", tt("dl_pick")]]; for (var k = 410; k <= 424; k++) zOpts.push(["Z" + k, "Z" + k + " · " + DLV.nm("Z" + k, lang)]);
    var body = "";
    R.parcels.forEach(function (pc) {
      var first = true, it = items[pc.i];
      var lead = function () { var s = first ? "<td>" + esc(pc.nr) + "</td><td>" + (pc.gOk ? esc(DLV.areaName(pc.g, lang)) + (pc.gAs ? " <small>(" + esc(tt("dl_assumed")) + ")</small>" : pc.gAuto ? " <small>(" + esc(tt("dl_gbSug").split(":")[0]) + ")</small>" : "") : '<span class="pzmiss">' + esc(tt("dl_gbPick")) + "</span>") + "</td>" : '<td></td><td></td>'; first = false; return s; };
      if (!pc.rows.length) body += "<tr>" + lead() + '<td colspan="6"><small>—</small></td></tr>';
      pc.rows.forEach(function (r) {
        var z = r.z ? esc(r.z) : "—", txt = r.text ? esc(tt("dl_weitere")) : esc(DLV.nm(r.z, lang)), zc = z;
        if (r.kind === "line") {
          zc = ed ? sel(zOpts, r.z, 'data-pzk="zb.' + r.li + '" data-i="' + pc.i + '" aria-label="' + esc(tt("dl_pick") + " " + pc.nr) + '"') : z;
          txt = r.zAs ? esc(DLV.nm(r.z, lang)) + " <small>(" + esc(tt("dl_assumed")) + ")</small>" : r.w > 0 && r.auto ? esc(tt("dl_wid").replace("{w}", fm(r.w))) : (r.z ? esc(DLV.nm(r.z, lang)) : '<span class="pzmiss">' + esc(tt("dl_pick")) + "</span>");
        } else if (r.kind === "shaft") {
          txt = esc((r.name || r.typ || "") + " · " + fm(r.fl) + " m²") + (ed ? " " + sel(DLV.UE.map(function (u) { return [u, tt("dl_ue_" + u)]; }), r.ue, 'data-pzk="sx.' + r.sid + '.ue" data-i="' + pc.i + '" aria-label="' + esc(tt("dl_ue_l") + " " + (r.name || r.typ || "")) + '"') : " · " + esc(tt("dl_ue_" + r.ue)));
        }
        body += "<tr>" + lead() + "<td>" + zc + "</td><td>" + txt + '</td><td class="num">' + esc(fm2(r.q)) + "</td><td>" + esc(r.u) + '</td><td class="num">' + (r.ep == null ? '<span class="pzmiss">—</span>' : fch(r.ep)) + '</td><td class="num">' + (r.ep == null ? "—" : fch(r.amt)) + "</td></tr>";
      });
      body += '<tr class="pzsub"><td colspan="7">' + esc(tt("dl_sub")) + " " + esc(pc.nr) + '</td><td class="num">' + fch(pc.sum) + "</td></tr>";
    });
    var th = "<thead><tr><th>" + esc(tt("pz_c_nr")) + "</th><th>" + esc(tt("pz_c_gb")) + "</th><th>" + esc(tt("dl_c_z")) + "</th><th>" + esc(tt("dl_c_txt")) + "</th><th class='num'>" + esc(tt("dl_c_q")) + "</th><th>" + esc(tt("dl_c_u")) + "</th><th class='num'>" + esc(tt("dl_c_ep")) + "</th><th class='num'>" + esc(tt("dl_c_amt")) + "</th></tr></thead>";
    var warn = (R.miss ? '<p class="pzwarn">' + esc(tt("dl_miss")) + "</p>" : "") + dlvNotes(R, tt).map(function (s, i) { return '<p class="' + (i ? "hint" : "pzwarn") + '">' + esc(s) + "</p>"; }).join("");
    var oth = "<thead><tr><th>" + esc(tt("dl_c_own")) + "</th><th>" + esc(tt("dl_c_par")) + "</th><th class='num'>" + esc(tt("dl_c_pos")) + "</th><th class='num'>" + esc(tt("dl_c_z600")) + "</th>" + (full ? "<th class='num'>" + esc(tt("dl_c_teil")) + "</th>" : "") + "<th class='num'>" + esc(tt("dl_c_tot")) + "</th></tr></thead>";
    var orows = R.owners.map(function (o) {
      var nr = o.parcels.map(function (i) { return items[i].nr; }).join(", "), tk = ed ? '<label class="pzchk"><input type="checkbox" data-pzo="' + esc(o.key) + '"' + (o.teil ? " checked" : "") + ' aria-label="' + esc(tt("dl_c_teil") + " " + (o.name || nr)) + '"> ' + fch(DLV.data.teilnahme || 0) + "</label>" : (o.teil ? fch(o.tn) : "—");
      return "<tr><td>" + (o.name ? esc(o.name) : '<span class="hint">' + esc(tt("dl_noown")) + "</span>") + "</td><td>" + esc(nr) + '</td><td class="num">' + fch(o.sum) + '</td><td class="num">' + fch(o.z600) + "</td>" + (full ? '<td class="num">' + tk + "</td>" : "") + '<td class="num">' + fch(o.total) + "</td></tr>"; }).join("");
    return warn + '<div class="pzwrap" tabindex="0"><table class="pzent pzx pzdl">' + th + "<tbody>" + body + "</tbody></table></div>" +
      '<h4 class="pzh4">' + esc(tt("dl_own_h")) + '</h4><div class="pzwrap" tabindex="0"><table class="pzent pzx">' + oth + "<tbody>" + orows + '</tbody><tfoot><tr class="pztot"><td colspan="' + (full ? 5 : 4) + '">' + esc(tt("dl_total")) + '</td><td class="num">' + fch(R.total) + "</td></tr></tfoot></table></div>";
  }
  /* Annahmen der vereinfachten Schätzung («zu prüfen»); leer im detaillierten Modus */
  function dlvNotes(R, tt) {
    if (R.full) return []; var n = [tt("dl_check"), tt("dl_simp")];
    if (R.assumed.g) n.push(tt("dl_asG").replace("{n}", R.assumed.g)); if (R.assumed.z) n.push(tt("dl_asZ").replace("{n}", R.assumed.z)); return n;
  }
  function fm2(v) { return (Math.round(v * 100) / 100).toLocaleString("de-CH", { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
  function artLab(tt, a) { return a ? tt("pz_art_" + a) : "—"; }
  function zLab(tt, z) { return tt("pz_z_" + (z || "offen")); }
  function mapSvg(S, tt, uid) {
    var T = traces(S), items = (S.parz.items || []).filter(function (i) { return i.poly; }); if (!T.length || !items.length) return "";
    var all = []; T.forEach(function (l) { all = all.concat(l.pts); }); var b = bbox(all), w = Math.max(b[2] - b[0], 20), h = Math.max(b[3] - b[1], 20), pad = Math.max(w, h) * 0.18 + 8;
    var x0 = b[0] - pad, y0 = b[1] - pad, W = b[2] - b[0] + 2 * pad, H = b[3] - b[1] + 2 * pad, PW = 760, s = PW / W, PH = Math.min(Math.round(H * s), 560); s = Math.min(s, PH / H); PW = Math.round(W * s); PH = Math.round(H * s);
    var X = function (e) { return r1((e - x0) * s); }, Y = function (n) { return r1((y0 + H - n) * s); }, d = function (pts) { return "M" + pts.map(function (p) { return X(p[0]) + " " + Y(p[1]); }).join("L"); };
    var o = '<svg class="pzmap" viewBox="0 0 ' + PW + " " + PH + '" role="img" aria-label="' + esc(tt("pz_mapT")) + '" xmlns="http://www.w3.org/2000/svg"><rect width="' + PW + '" height="' + PH + '" fill="#fff"/><defs><clipPath id="pzc' + uid + '"><rect width="' + PW + '" height="' + PH + '"/></clipPath></defs><g clip-path="url(#pzc' + uid + ')">';
    items.forEach(function (it, i) { o += '<path d="' + it.poly.map(function (r) { return d(r) + "Z"; }).join("") + '" fill="' + (it.rand ? "#f4f4f4" : ["#dcecee", "#e8f1e2", "#efe9dc"][i % 3]) + '" fill-rule="evenodd" stroke="#6b7a80" stroke-width="1"/>'; });
    T.forEach(function (l) { o += '<path d="' + d(l.pts) + '" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/><path d="' + d(l.pts) + '" fill="none" stroke="#0b6b72" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>'; });
    items.forEach(function (it) { var ring = it.poly[0], bx = bbox(ring), vx0 = Math.max(bx[0], x0), vx1 = Math.min(bx[2], x0 + W), vy0 = Math.max(bx[1], y0), vy1 = Math.min(bx[3], y0 + H), c = [(vx0 + vx1) / 2, (vy0 + vy1) / 2];
      if (!inPoly(c, it.poly)) { var best = null, bd = 1e12; ring.forEach(function (p) { if (p[0] < x0 || p[0] > x0 + W || p[1] < y0 || p[1] > y0 + H) return; var q = [p[0] + (c[0] - p[0]) * 0.15, p[1] + (c[1] - p[1]) * 0.15], dd = hyp(q, c); if (inPoly(q, it.poly) && dd < bd) { bd = dd; best = q; } }); if (best) c = best; }
      o += '<text x="' + X(c[0]) + '" y="' + Y(c[1]) + '" text-anchor="middle" font-size="13" font-weight="700" fill="#10292c" stroke="#fff" stroke-width="3.5" paint-order="stroke" font-family="Arial,sans-serif">' + esc(it.nr) + "</text>"; });
    o += "</g>";
    var step = [5, 10, 20, 50, 100, 200, 500, 1000].filter(function (v) { return v * s <= PW * 0.3; }).pop() || 5;   /* Massstabbalken */
    o += '<g font-family="Arial,sans-serif" font-size="11" fill="#10292c"><rect x="12" y="' + (PH - 24) + '" width="' + r1(step * s) + '" height="5" fill="#10292c"/><text x="12" y="' + (PH - 28) + '">' + step + ' m</text>' +
      '<g transform="translate(' + (PW - 26) + ' 30)"><path d="M0 -18L7 6L0 1L-7 6Z" fill="#10292c"/><text y="22" text-anchor="middle" font-weight="700">N</text></g>' +
      '<rect x="' + (PW - 158) + '" y="' + (PH - 26) + '" width="146" height="18" fill="#fff" opacity=".85"/><path d="M' + (PW - 152) + " " + (PH - 17) + 'h22" stroke="#0b6b72" stroke-width="3.2"/><text x="' + (PW - 124) + '" y="' + (PH - 13) + '">' + esc(tt("pz_legTr")) + '</text></g></svg>';
    return o;
  }
  function html(S, tt, fill, mode) {   /* mode "print": statische Tabelle für den Druck */
    var P = S.parz, items = P.items || [], T = traces(S), changed = P.sig && P.sig !== sig(S), h = "";
    var err = P.err === "net" ? tt("pz_offline") : P.err === "nolines" ? tt("pz_nolines") : "";
    var head = '<h3>' + esc(tt("pz_title")) + "</h3>";
    if (mode === "sum") {   /* Ergebnis: nur Zusammenfassung, Bearbeitung im Reiter «Parzellen» */
      var sm = items.length ? esc(fill(tt("pz_sum"), { n: items.length, l: fm(items.reduce(function (a, i) { return a + (+i.len || 0); }, 0)) })) + (P.stand ? " · " + esc(fill(tt("pz_stand"), { d: P.stand })) : "") : esc(T.length ? tt("pz_none") : tt("pz_nolines"));
      return '<div class="pzblk no-summary no-print">' + head + '<p class="pzstat">' + sm + '</p><button type="button" class="btn ghost small" data-go="parz:0">' + esc(tt("pz_open")) + "</button></div>";
    }
    var stat = items.length ? '<p class="pzstat">' + esc(fill(tt("pz_sum"), { n: items.length, l: fm(items.reduce(function (a, i) { return a + (+i.len || 0); }, 0)) })) + (P.stand ? " · " + esc(fill(tt("pz_stand"), { d: P.stand })) : "") + "</p>" : "";
    var warn = (changed ? '<p class="pzwarn">' + esc(tt("pz_changed")) + "</p>" : "") + (P.cut ? '<p class="pzwarn">' + esc(tt("pz_limit")) + "</p>" : "");
    var rest = P.tot && items.some(function (i) { return !i.man; }) ? Math.round((P.tot - items.reduce(function (a, i) { return a + (i.man ? 0 : +i.len || 0); }, 0)) * 10) / 10 : 0;
    if (rest > 1 && !changed) warn += '<p class="pzwarn">' + esc(fill(tt("pz_rest"), { l: fm(rest) })) + "</p>";
    var touch = items.some(function (i) { return i.rand; }) ? '<p class="pzstat">' + esc(tt("pz_touchNote")) + "</p>" : "";
    var rows = function (ed) {
      return items.map(function (it, i) {
        var len = ed && it.man ? '<input class="mini" data-pz="len" data-i="' + i + '" inputmode="decimal" value="' + esc(it.len) + '" aria-label="' + esc(tt("pz_c_len")) + '">' : (it.len === "" ? "—" : fm(+it.len || 0)) + (it.rand ? ' <span class="pztag" title="' + esc(tt("pz_touch")) + '">' + esc(tt("pz_touchS")) + "</span>" : "");
        var nr = ed && it.man ? '<input class="mini" data-pz="nr" data-i="' + i + '" value="' + esc(it.nr) + '" aria-label="' + esc(tt("pz_c_nr")) + '">' : esc(it.nr);
        var gem = ed && it.man ? '<input class="mid" data-pz="gem" data-i="' + i + '" value="' + esc(it.gem) + '" aria-label="' + esc(tt("pz_c_gem")) + '">' : esc(it.gem);
        var eg = ed && it.man ? '<input class="mid" data-pz="egrid" data-i="' + i + '" value="' + esc(it.egrid) + '" aria-label="EGRID">' : esc(it.egrid);
        var art = ed ? '<select data-pz="art" data-i="' + i + '" aria-label="' + esc(tt("pz_c_art")) + '">' + ART.map(function (a) { return '<option value="' + a + '"' + (a === it.art ? " selected" : "") + ">" + esc(artLab(tt, a)) + "</option>"; }).join("") + "</select>" : esc(artLab(tt, it.art));
        var bz = ed ? '<input class="mid" data-pz="bz" data-i="' + i + '" value="' + esc(bzLab(it, S.lang, tt)) + '" aria-label="' + esc(tt("pz_c_bz")) + '">' : esc(bzLab(it, S.lang, tt));
        var nu = ed ? '<input class="mid" data-pz="nu" data-i="' + i + '" value="' + esc(nuLab(it, S.lang)) + '" aria-label="' + esc(tt("pz_c_nu")) + '">' : esc(nuLab(it, S.lang));
        var zu = ed ? '<select data-pz="zust" data-i="' + i + '" aria-label="' + esc(tt("pz_c_zust")) + '">' + ZUST.map(function (a) { return '<option value="' + a + '"' + (a === it.zust ? " selected" : "") + ">" + esc(zLab(tt, a)) + "</option>"; }).join("") + "</select>" : esc(zLab(tt, it.zust));
        var da = ed ? '<input class="mini" data-pz="datum" data-i="' + i + '" value="' + esc(it.datum) + '" placeholder="TT.MM.JJJJ" aria-label="' + esc(tt("pz_c_datum")) + '">' : esc(it.datum);
        var be = ed ? '<input class="wide" data-pz="bem" data-i="' + i + '" value="' + esc(it.bem) + '" aria-label="' + esc(tt("pz_c_bem")) + '">' : esc(it.bem);
        return "<tr" + (it.rand ? ' class="pzr"' : "") + "><td>" + (i + 1) + "</td><td>" + nr + (it.man ? ' <span class="pztag">' + esc(tt("pz_man")) + "</span>" : "") + "</td><td>" + gem + "</td><td class='pzeg'>" + eg + '</td><td class="num">' + len + "</td><td>" + art + "</td><td>" + bz + "</td><td>" + nu + "</td><td>" + zu + "</td><td>" + da + "</td><td>" + be + "</td>" +
          (ed ? '<td class="no-print">' + (it.man ? '<button type="button" class="btn ghost small" data-pzdel="' + i + '" aria-label="' + esc(tt("pz_del")) + '">×</button>' : "") + "</td>" : "") + "</tr>";
      }).join("");
    };
    var th = '<thead><tr><th>#</th><th>' + esc(tt("pz_c_nr")) + "</th><th>" + esc(tt("pz_c_gem")) + "</th><th>EGRID</th><th class='num'>" + esc(tt("pz_c_len")) + "</th><th>" + esc(tt("pz_c_art")) + "</th><th>" + esc(tt("pz_c_bz")) + "</th><th>" + esc(tt("pz_c_nu")) + "</th><th>" + esc(tt("pz_c_zust")) + "</th><th>" + esc(tt("pz_c_datum")) + "</th><th>" + esc(tt("pz_c_bem")) + "</th>";
    if (mode === "print") return items.length ? '<div class="pzblk print-only">' + head + stat + touch + mapSvg(S, tt, "p") + '<table class="pztab">' + th + "</tr></thead><tbody>" + rows(false) + "</tbody></table>" + (entUsed(P, S) ? entTable(S, tt, false) : "") + "<p class=\"pznote\">" + esc(tt("pz_disc")) + "</p></div>" : "";
    var bar = '<div class="pzbar no-print"><button type="button" class="btn" data-pzrun="1"' + (busy || !T.length ? " disabled" : "") + ">" + esc(tt(P.stand ? "pz_requery" : "pz_query")) + '</button><button type="button" class="btn ghost" data-pzadd="1">' + esc(tt("pz_add")) + '</button><span class="pzprog" role="status" aria-live="polite">' + (busy ? esc(fill(tt("pz_loading"), { n: prog.split("/")[0], m: prog.split("/")[1] })) : "") + "</span></div>";
    var empty = !items.length ? '<p class="pzstat no-print">' + esc(T.length ? tt("pz_none") : tt("pz_nolines")) + "</p>" : "";
    var tab = items.length ? '<div class="pzwrap no-print" tabindex="0"><table class="pztab">' + th + '<th class="no-print"><span class="vh">' + esc(tt("pz_del")) + '</span></th></tr></thead><tbody>' + rows(true) + "</tbody></table></div>" : "";
    return '<div class="pzblk no-summary"><div class="pzed no-print">' + head + bar + (err ? '<p class="pzerr" role="alert">' + esc(err) + "</p>" : "") + empty + stat + warn + touch + tab + (items.length ? '<div class="pzmapw">' + mapSvg(S, tt, mode === "dock" ? "d" : "e") + "</div>" : "") + '<div class="no-print">' + entTable(S, tt, true) + "</div>" + '<p class="pznote">' + esc(tt("pz_disc")) + "</p></div>" + html(S, tt, fill, "print") + "</div>";
  }

  /* Daten für das PDF (Vektor): Trasse, Parzellenflächen mit Nummern in einem Ausschnitt um die Trasse */
  function mapData(S) {
    var T = traces(S), items = (S.parz.items || []).filter(function (i) { return i.poly; }); if (!T.length || !items.length) return null;
    var all = []; T.forEach(function (l) { all = all.concat(l.pts); }); var b = bbox(all), w = Math.max(b[2] - b[0], 20), h = Math.max(b[3] - b[1], 20), pad = Math.max(w, h) * 0.18 + 8;
    var v = [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad], tint = [[220, 236, 238], [232, 241, 226], [239, 233, 220]];
    var polys = items.map(function (it, i) { return { rings: it.poly, fill: it.rand ? [244, 244, 244] : tint[i % 3] }; });
    var labels = items.map(function (it) {
      var ring = it.poly[0], bx = bbox(ring), vx0 = Math.max(bx[0], v[0]), vx1 = Math.min(bx[2], v[2]), vy0 = Math.max(bx[1], v[1]), vy1 = Math.min(bx[3], v[3]), c = [(vx0 + vx1) / 2, (vy0 + vy1) / 2];
      if (!inPoly(c, it.poly)) { var best = null, bd = 1e12; ring.forEach(function (p) { if (p[0] < v[0] || p[0] > v[2] || p[1] < v[1] || p[1] > v[3]) return; var q = [p[0] + (c[0] - p[0]) * 0.15, p[1] + (c[1] - p[1]) * 0.15], dd = hyp(q, c); if (inPoly(q, it.poly) && dd < bd) { bd = dd; best = q; } }); if (best) c = best; }
      return { t: it.nr, x: c[0], y: c[1] }; });
    return { lines: T.map(function (l) { return l.pts; }), polys: polys, labels: labels, view: v };
  }
  /* Abschnitt für den Projekt- und den Machbarkeitsbericht (statisch, druckfertig); leer, wenn keine Parzellen erfasst sind */
  function report(S, tt, fill) {
    var P = S.parz || {}, items = P.items || []; if (!items.length) return "";
    var tot = items.reduce(function (a, i) { return a + (+i.len || 0); }, 0), changed = P.sig && P.sig !== sig(S);
    var th = "<thead><tr><th>#</th><th>" + esc(tt("pz_c_nr")) + "</th><th>" + esc(tt("pz_c_gem")) + "</th><th>EGRID</th><th class='num'>" + esc(tt("pz_c_len")) + "</th><th>" + esc(tt("pz_c_art")) + "</th><th>" + esc(tt("pz_c_bz")) + "</th><th>" + esc(tt("pz_c_nu")) + "</th><th>" + esc(tt("pz_c_zust")) + "</th><th>" + esc(tt("pz_c_datum")) + "</th><th>" + esc(tt("pz_c_bem")) + "</th></tr></thead>";
    var body = items.map(function (it, i) { return "<tr><td>" + (i + 1) + "</td><td>" + esc(it.nr) + (it.man ? " <small>(" + esc(tt("pz_man")) + ")</small>" : "") + "</td><td>" + esc(it.gem) + '</td><td class="pzeg">' + esc(it.egrid) + '</td><td class="num">' + (it.len === "" ? "—" : fm(+it.len || 0)) + (it.rand ? " <small>(" + esc(tt("pz_touchS")) + ")</small>" : "") + "</td><td>" + esc(artLab(tt, it.art)) + "</td><td>" + esc(bzLab(it, S.lang, tt)) + "</td><td>" + esc(nuLab(it, S.lang)) + "</td><td>" + esc(zLab(tt, it.zust)) + "</td><td>" + esc(it.datum) + "</td><td>" + esc(it.bem) + "</td></tr>"; }).join("");
    return '<section class="rp-sec rp-parz"><h2>' + esc(tt("pz_title")) + "</h2><p>" + esc(fill(tt("pz_sum"), { n: items.length, l: fm(tot) })) + (P.stand ? " · " + esc(fill(tt("pz_stand"), { d: P.stand })) : "") + "</p>" +
      (changed ? "<p><b>" + esc(tt("pz_changed")) + "</b></p>" : "") + (items.some(function (i) { return i.rand; }) ? "<p><small>" + esc(tt("pz_touchNote")) + "</small></p>" : "") +
      mapSvg(S, tt, "r") + '<table class="rp-tab pztab">' + th + "<tbody>" + body + "</tbody></table>" + (entUsed(P, S) ? entTable(S, tt, false) : "") + "<p><small>" + esc(tt("pz_disc")) + "</small></p></section>";
  }
  /* ---------- Bedienung (einmal am Ergebnisbereich) ---------- */
  function init(o) {
    cx = o; if (!o.root || o.root.__pz) return; o.root.__pz = 1;
    o.root.addEventListener("click", function (e) {
      var t = e.target.closest("[data-pzrun],[data-pzadd],[data-pzdel]"); if (!t) return; var P = cx.S().parz;
      if (t.hasAttribute("data-pzrun")) { run(); return; }
      if (t.hasAttribute("data-pzadd")) { P.items.push({ man: true, nr: "", gem: "", egrid: "", len: "", ak: "", art: "", zust: "offen", datum: "", bem: "" }); cx.save(); cx.rerender(); return; }
      P.items.splice(+t.getAttribute("data-pzdel"), 1); cx.save(); cx.rerender();
    });
    var chg = function (e) { var t = e.target; if (!t.getAttribute || !t.getAttribute("data-pz")) return; var it = cx.S().parz.items[+t.getAttribute("data-i")]; if (!it) return; var kk = t.getAttribute("data-pz"); it[kk] = t.value; if (kk === "bz") { it.bzMan = 1; it.bzf = ""; it.bzc = ""; } if (kk === "nu") { it.nuMan = 1; it.nuf = it.nui = it.nue = ""; } if (kk === "gb") it.gbMan = 1; cx.save();
      if (e.type === "change" && /^(art|zust)$/.test(t.getAttribute("data-pz"))) cx.rerender(); else recalc(o.root); };
    var chg3 = function (e) {   /* verschachtelte Felder: xp.Z500 (weitere Positionen), zb.<Linie> (Trassebreite), sx.<Schacht>.ue (Überdeckung) */
      var t = e.target; if (!t.getAttribute) return; var pa = t.getAttribute("data-pzk"), ow = t.getAttribute("data-pzo"), Pj = cx.S().parz;
      if (ow != null) { if (e.type !== "change") return; Pj.own = Pj.own || {}; Pj.own[ow] = Pj.own[ow] || {}; Pj.own[ow].teil = t.checked; cx.save(); recalc(o.root); return; }
      if (!pa) return; var it = Pj.items[+t.getAttribute("data-i")]; if (!it) return; var ks = pa.split("."), ob = it, i;
      for (i = 0; i < ks.length - 1; i++) { ob[ks[i]] = ob[ks[i]] || {}; ob = ob[ks[i]]; } ob[ks[ks.length - 1]] = t.value; cx.save(); if (e.type === "change" || t.tagName === "SELECT") recalc(o.root);
    };
    o.root.addEventListener("input", chg3); o.root.addEventListener("change", chg3);
    function recalc(root) {   /* Dauerfläche und Summen an Ort aktualisieren (kein Neuzeichnen: Tab-Taste und Eingabe bleiben erhalten) */
      var Pj = cx.S().parz, s = entSum(Pj); [].forEach.call(root.querySelectorAll("[data-dfl]"), function (c) { var it = Pj.items[+c.getAttribute("data-dfl")]; if (it) c.textContent = brOf(it, Pj) ? fm(dfl(it, Pj)) : "—"; });
      [].forEach.call(root.querySelectorAll('[data-dlvout="1"]'), function (el) { var ao = document.activeElement, keep = ao && el.contains(ao) && /SELECT|INPUT/.test(ao.tagName) && ao.getAttribute("data-pzk"); if (!keep || true) el.innerHTML = dlvOut(cx.S(), cx.tt, true); });
      [["d", fm(s.d)], ["t", fm(s.t)], ["e", fch(s.e)]].forEach(function (a) { [].forEach.call(root.querySelectorAll('[data-tot="' + a[0] + '"]'), function (c) { c.textContent = a[1]; }); });
    }
    var chg2 = function (e) { var t = e.target; if (!t.getAttribute || !/^(bre|full)$/.test(t.getAttribute("data-pzg") || "")) return; var Pg = cx.S().parz; if (t.getAttribute("data-pzg") === "full") { if (e.type === "change") { Pg.dlvFull = t.checked; cx.save(); cx.rerender(); } return; } Pg.bre = t.value; cx.save(); recalc(o.root); };
    o.root.addEventListener("input", chg2); o.root.addEventListener("change", chg2);
    o.root.addEventListener("input", chg); o.root.addEventListener("change", chg);
  }
  function lines(S, tt, fill) {   /* kurze Textfassung für Assistent und Export */
    var P = S.parz || {}, it = P.items || []; if (!it.length) return null;
    return it.map(function (p, i) { return (i + 1) + ". " + (p.nr || "?") + (p.gem ? ", " + p.gem : "") + (p.egrid ? " (" + p.egrid + ")" : "") + " · " + (p.len === "" ? "—" : fm(+p.len || 0) + " m") + (bzLab(p, S.lang, tt) ? " · " + bzLab(p, S.lang, tt) : "") + (nuLab(p, S.lang) ? " · " + nuLab(p, S.lang) : "") + " · " + zLab(tt, p.zust); });
  }
  return { dlvNotes: dlvNotes, dlvOut: dlvOut, pn: pn, dfl: dfl, brOf: brOf, entSum: entSum, entUsed: entUsed, bzLab: bzLab, nuLab: nuLab, init: init, html: html, report: report, mapData: mapData, run: run, analyse: analyse, traces: traces, sig: sig, lines: lines, ART: ART, ZUST: ZUST, geo: { clip: clip, minDist: minDist, inPoly: inPoly }, busy: function () { return busy; } };
})();
