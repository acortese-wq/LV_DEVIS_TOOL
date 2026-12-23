/* =====================================================================
   DLV-Entschädigung (Dienstbarkeitsvertrag Leitungen): Berechnung je Parzelle nach den Ansätzen «Entschädigungsansätze DLV»
   (src/data/dlv.js, generiert aus der Excel-Tabelle). Leitung nach Trassebreite (Z410–Z424, je m), Schächte (Z300–Z325, je Stück/m²),
   Verteiler und Pauschalen; Vertragspauschale Z600 und persönliche Teilnahme je Eigentümer. Deterministisch, keine Preise geschätzt.
   App-Konzept und Urheber: Alessandro Cortese
   ===================================================================== */
var DLV = (function () {
  "use strict";
  var D = typeof DLV_DATA !== "undefined" ? DLV_DATA : { stand: "", areas: {}, names: {}, codes: {}, flat: {}, teilnahme: 0 };
  var LI = { de: 0, fr: 1, it: 2, en: 0 };
  /* Aussendurchmesser der Rohre in cm (Blatt «Berechnung Trassebreite»); Trassebreite = Summe der Aussendurchmesser */
  var DIA = { 22: 4, 32: 4, 40: 4, 55: 6.3, 80: 9.2, 100: 11.2, 120: 13.2 };
  var UE = ["s", "u40", "u80", "t"];   /* sichtbar auf Terrainhöhe | Überdeckung ≤ 40 cm | 41–80 cm | Deckel über Terrain */
  var XP = ["Z500", "Z501", "Z502", "Z503", "Z603", "Z900"];   /* Stückpositionen von Hand */
  var AREAS = Object.keys(D.areas || {}).sort();
  function r2(v) { return Math.round(v * 100) / 100; }
  function pn(v) { var x = parseFloat(String(v == null ? "" : v).replace(/['’\s]/g, "").replace(",", ".")); return isFinite(x) ? x : 0; }
  function nm(z, lang) { var n = D.names[z]; return n ? (n[LI[lang] || 0] || n[0]) : z; }
  function areaName(g, lang) { var a = D.areas[g]; return a ? (a[LI[lang] || 0] || a[0]) : ""; }
  /* Gebietsart-Vorschlag aus der Nutzung (Arealstatistik, deutscher Text); leer = nicht ableitbar */
  function suggest(nu) {
    var s = String(nu || "").toLowerCase(); if (!s) return "";
    if (/wald|gehölz|aufforst|schlagfl|gebüsch/.test(s)) return "9008";
    if (/alp|weide/.test(s)) return "9007";
    if (/mager/.test(s)) return "9006";
    if (/acker/.test(s)) return "9002";
    if (/wiese/.test(s)) return "9004";
    if (/garten|obst|reb|baumschul/.test(s)) return "9009";
    if (/strasse|weg|parkplatz|platz|verkehr|gebäude|siedlung|industrie|bahn/.test(s)) return "9010";
    return "";
  }
  /* Trassebreite (cm) einer Linie aus ihren Rohren; Rohrblock (Beton) = 1 m wie im Blatt */
  function widthOf(l) {
    var c = l && l.cfg; if (!c || typeof c !== "object") return 0;
    if (c.art === "beton") return 100;
    var w = 0, any = false; Object.keys(c.rt || {}).forEach(function (k) { var dn = parseInt(k, 10), n = parseInt(c.rt[k], 10) || 0; if (n > 0) { any = true; w += n * (DIA[dn] != null ? DIA[dn] : dn * 0.112); } });
    return any ? w : 0;
  }
  function zOfWidth(w) { if (!(w > 0)) return ""; var k = Math.max(1, Math.ceil(w / 10 - 1e-9)); return k > 15 ? "" : "Z" + (409 + k); }
  function shaftArea(p) {   /* Aussenfläche (B + 0.4) × (L + 0.4) m² nach dem Blatt «Berechnung Schacht»; {a, ok} */
    var sz = typeof SIZES !== "undefined" ? SIZES.filter(function (x) { return x.id === p.typ; })[0] : null, l = 0, w = 0;
    if (sz && sz.id !== "OTHER") { var m = /(\d+(?:\.\d+)?)\s*×\s*(\d+(?:\.\d+)?)/.exec(sz.dim || ""), r = /Ø\s*(\d+(?:\.\d+)?)/.exec(sz.dim || ""); if (m) { l = +m[1]; w = +m[2]; } else if (r) l = w = +r[1]; }
    if (!(l > 0)) { l = pn(p.dl); w = pn(p.dw); }
    return l > 0 && w > 0 ? { a: r2((l + 0.4) * (w + 0.4)), ok: true } : { a: 0, ok: false };
  }
  function shaftCode(a, ue) {
    if (ue === "u40") return { z: "Z322", q: a > 1 ? a : 1, u: a > 1 ? "m²" : "Stk" };
    if (ue === "u80") return { z: a > 4 ? "Z324" : "Z323", q: 1, u: "Stk" };
    if (ue === "t") return { z: "Z325", q: a > 1 ? a : 1, u: a > 1 ? "m²" : "Stk" };
    return { z: a > 4 ? "Z311" : a > 1 ? "Z310" : "Z300", q: 1, u: "Stk" };
  }
  function rate(z, g) { var c = D.codes[z]; return c && c.r[g] != null ? +c.r[g] : null; }
  function ownerKey(it, i) { var e = String(it.eig || "").trim().toLowerCase().replace(/\s+/g, " "); return e || "#" + i; }
  /* Berechnung: { parcels:[{i, nr, g, rows[], sum, miss}], owners:[{key, name, parcels[], sum, z600, teil, total}], total, miss } */
  function calc(S, lang) {
    var P = S.parz || {}, items = P.items || [], G = (typeof PARZ !== "undefined" && PARZ.geo) || null, T = typeof PARZ !== "undefined" ? PARZ.traces(S) : [];
    var shafts = ((S.karte && S.karte.pts) || []).filter(function (p) { return p && p.pt && (!p.mode || p.mode === "neu"); });   /* nur neue Schächte: bestehende (Anschluss, nur Deckel) und Abzweiger lösen keine neue Entschädigung aus */
    var full = !!P.dlvFull, res = { stand: D.stand, full: full, parcels: [], owners: [], total: 0, miss: 0, assumed: { g: 0, z: 0 } }, own = {}, order = [];   /* vereinfacht (Standard, Kostenvoranschlag): Annahmen statt Eingaben */
    items.forEach(function (it, i) {
      var g0 = String(it.gb || suggest(it.nu) || ""), g = g0 || (full ? "" : "9004"), gAs = !g0 && !!g;   /* ohne Angabe/Vorschlag: Wiese intensiv */ if (gAs) res.assumed.g++; var rows = [], miss = 0, add = function (r) { if (r.ep == null) { miss++; r.amt = 0; } else r.amt = r2(r.q * r.ep); rows.push(r); };
      var gOk = !!(g && D.areas[g]);
      if (it.poly && T.length) {
        T.forEach(function (l, li) {
          var len = 0; for (var k = 1; k < l.pts.length; k++) len += G.clip(l.pts[k - 1], l.pts[k], it.poly).len;
          if (len < 0.05) return; var z = (full && it.zb && it.zb[li]) || zOfWidth(widthOf(l)), zAs = false; if (!z && !full) { z = "Z412"; zAs = true; res.assumed.z++; } len = Math.round(len * 10) / 10;
          add({ kind: "line", key: "L" + li, li: li, z: z, q: len, u: "m", ep: z && gOk ? rate(z, g) : null, auto: !(full && it.zb && it.zb[li]), w: widthOf(l), zAs: zAs });
        });
        shafts.forEach(function (p) {
          if (!G.inPoly(p.pt, it.poly)) return; var a = shaftArea(p), sx = (full && it.sx && it.sx[p.id]) || {}, ue = UE.indexOf(sx.ue) >= 0 ? sx.ue : "s", fl = pn(sx.fl) > 0 ? pn(sx.fl) : a.a, c = shaftCode(fl, ue);
          add({ kind: "shaft", key: "S" + p.id, sid: p.id, name: p.name || "", typ: p.typ || "", ue: ue, fl: fl, flOk: a.ok || pn(sx.fl) > 0, z: c.z, q: c.q, u: c.u, ep: gOk ? rate(c.z, g) : null });
        });
      } else if (pn(it.len) > 0) {   /* von Hand erfasste Parzelle: Länge von Hand, Trassebreite wählbar */
        var zm = (full && it.zb && it.zb.m) || (full ? "" : "Z412"); if (!full) res.assumed.z++; add({ kind: "line", key: "Lm", li: "m", z: zm, q: pn(it.len), u: "m", ep: zm && gOk ? rate(zm, g) : null, auto: false, w: 0 });
      }
      if (full) XP.forEach(function (z) { var n = pn((it.xp || {})[z]); if (!(n > 0)) return; var fl = D.flat[z]; add({ kind: "xp", key: z, z: z, q: n, u: "Stk", ep: fl != null ? fl : (gOk ? rate(z, g) : null) }); });
      if (full) ["Z601", "Z602"].forEach(function (z) { var v = pn((it.xp || {})[z]); if (v > 0) add({ kind: "xp", key: z, z: z, q: 1, u: "pausch", ep: v }); });
      if (pn(it.ent) > 0) add({ kind: "xp", key: "weitere", z: "", q: 1, u: "pausch", ep: pn(it.ent), text: true });
      var sum = r2(rows.reduce(function (a, r) { return a + r.amt; }, 0)); res.miss += miss;
      if (!rows.length) { if (gAs) res.assumed.g--; res.empty = (res.empty || 0) + 1; return; }   /* nichts in der Parzelle: nicht aufführen, kein Vertrag */
      res.parcels.push({ i: i, nr: it.nr, g: g, gOk: gOk, gAuto: !it.gb, gAs: gAs, rows: rows, sum: sum, miss: miss, noArea: !gOk });
      var k = ownerKey(it, i); if (!own[k]) { own[k] = { key: k, name: String(it.eig || "").trim(), parcels: [], sum: 0 }; order.push(k); } own[k].parcels.push(i); own[k].sum = r2(own[k].sum + sum);
    });
    order.forEach(function (k) {
      var o = own[k], teil = full && !!((P.own || {})[k] && P.own[k].teil), z600 = D.flat.Z600 || 0, tn = teil ? (D.teilnahme || 0) : 0;
      o.z600 = z600; o.teil = teil; o.tn = tn; o.total = r2(o.sum + z600 + tn); res.owners.push(o); res.total = r2(res.total + o.total);
    });
    res.hasData = items.length > 0; return res;
  }
  return { calc: calc, nm: nm, areaName: areaName, suggest: suggest, widthOf: widthOf, zOfWidth: zOfWidth, shaftArea: shaftArea, shaftCode: shaftCode, rate: rate, data: D, AREAS: AREAS, UE: UE, XP: XP, pn: pn, r2: r2, LI: LI };
})();
