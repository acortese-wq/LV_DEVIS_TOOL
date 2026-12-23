/* =====================================================================
   Kostenteiler (Baukooperation): Graben wird mit anderen Werken gemeinsam gebaut, die gemeinsamen Kosten werden nach Prozenten geteilt.
   Nachgelagerte Rechnung auf dem Ergebnis von KVE.calc (Rechenkern unverändert, Kosten ohne Teilung bleiben identisch):
   - geteilt: Grabenkosten (Belag, Abbruch, Aushub, Spriessung, Leitungszone, Verfüllung, Zwischenlager, Deponie, Belagseinbau, Böschung)
     der Graben-Datensätze mit Kostenteiler, dazu projektweit Baustelleneinrichtung/Regie und Wasserhaltung (im gewichteten Mittel der Graben-Anteile)
   - nicht geteilt: Rohre, Schächte/Bauwerke, Abdeckungen, Fremdleitungen, Schutz, Zusätze, Pauschalen, freie Positionen, Sondierung
   - Mehrkosten (CHF je Partner): Verursacher trägt allein, vorab abgezogen
   - Swisscom-Anteil: LV-Rabattstufe und Installationspauschale auf dem Swisscom-Anteil; Partner: Netto + MWST (kein Rabatt, keine Installation)
   App-Konzept und Urheber: Alessandro Cortese
   ===================================================================== */
var KT = (function () {
  "use strict";
  var SHARED = { g_belag: 1, g_deponieBelag: 1, g_abbruch: 1, g_aushub: 1, g_ersch: 1, g_spries: 1, g_zone: 1, g_verf: 1, g_zwl: 1, g_deponie: 1, g_belagNeu: 1, g_boesch: 1 };
  function r2(v) { return Math.round(v * 100) / 100; }
  function pn(v) { var x = parseFloat(String(v == null ? "" : v).replace(/['’\s]/g, "").replace(",", ".")); return isFinite(x) ? x : 0; }
  function nameKey(n) { return String(n || "").trim().toLowerCase().replace(/\s+/g, " "); }
  function isKoop(S, rec) { return rec && (rec.bau === "koop" || (rec.bau !== "allein" && S.bau === "koop")); }   /* Bauherr baut den Graben: Grabenkosten ohnehin nicht gerechnet */
  function active(S, rec) { return !!(rec && rec.kt && rec.kt.on && (rec.kt.p || []).some(function (p) { return pn(p.pct) > 0 || pn(p.mehr) > 0; })); }
  function lineTot(l) { return l && l.total ? l.total : 0; }
  function isEig(l) { return l.flag === "erfasst" || l.flag === "ausserLV"; }

  function calc(S, out) {
    var P = S.recs || {}, res = { on: false, rolle: (S.kt && S.kt.rolle) || "fuehrend", fuehrung: (S.kt && S.kt.fuehrung) || "", recs: [], partners: [], warn: [] };
    var recs = [];   /* [{e, rec, B, M, Sh, parts:[{key,name,pct,mehr,amt}], f}] */
    out.elems.forEach(function (e) {
      if (e.tab !== "graben") return; var rec = (P.graben || [])[e.idx];
      var B = r2(e.lines.reduce(function (s, l) { return s + (SHARED[l.grp] ? lineTot(l) : 0); }, 0)), on = active(S, rec) && !isKoop(S, rec) && B > 0;
      var o = { e: e, rec: rec, B: B, on: on, parts: [], M: 0, Sh: B, f: 1 };
      if (on) {
        var ps = (rec.kt.p || []).filter(function (p) { return pn(p.pct) > 0 || pn(p.mehr) > 0; }), M = r2(ps.reduce(function (s, p) { return s + pn(p.mehr); }, 0)), net = Math.max(0, B - M), sp = ps.reduce(function (s, p) { return s + pn(p.pct); }, 0);
        if (sp > 100.0001) res.warn.push({ id: "pct", name: rec.name || e.name, v: sp });
        if (M > B + 0.005) res.warn.push({ id: "mehr", name: rec.name || e.name, v: M });
        var parts = ps.map(function (p) { return { key: nameKey(p.n) || "#" + (e.idx + 1) + "." + ps.indexOf(p), name: String(p.n || "").trim(), pct: pn(p.pct), mehr: pn(p.mehr), amt: r2(net * pn(p.pct) / 100 + pn(p.mehr)) }; });
        var pSum = r2(parts.reduce(function (s, p) { return s + p.amt; }, 0));
        o.parts = parts; o.M = M; o.Sh = r2(B - pSum); o.f = B > 0 ? Math.max(0, o.Sh / B) : 1;
      }
      recs.push(o); if (on) res.on = true;
    });
    if (!res.on) return res;
    /* projektweit geteilte Positionen: gewichtetes Mittel der Anteile über alle Graben-Datensätze */
    var BT = recs.reduce(function (s, o) { return s + o.B; }, 0), ST = recs.reduce(function (s, o) { return s + o.Sh; }, 0), fProj = BT > 0 ? ST / BT : 1;
    var projShared = function (l, grp) { return grp === "be" ? l.grp === "g_be" : /^151\/13/.test(l.key || ""); };   /* Baustelleneinrichtung/Regie; Wasserhaltung */
    var all = [], sh = 0, zwS = 0, eigS = 0, tot = 0, projG = 0;
    recs.forEach(function (o) { o.e.lines.forEach(function (l) { var t = lineTot(l); tot += t; var f = SHARED[l.grp] ? o.f : 1; if (SHARED[l.grp] && o.on) sh += t; zwS += t * f; if (isEig(l)) eigS += t * f; }); });
    out.vor.lines.forEach(function (l) { var t = lineTot(l), pr = projShared(l, "vor"), f = pr ? fProj : 1; tot += t; if (pr) { sh += t; projG += t; } zwS += t * f; if (isEig(l)) eigS += t * f; });
    out.be.lines.forEach(function (l) { var t = lineTot(l), f = fProj; tot += t; sh += t; projG += t; zwS += t * f; if (isEig(l)) eigS += t * f; });
    out.elems.forEach(function (e) { if (e.tab === "graben") return; e.lines.forEach(function (l) { var t = lineTot(l); tot += t; zwS += t; if (isEig(l)) eigS += t; }); });
    zwS = r2(zwS); eigS = r2(eigS); tot = r2(tot);
    var lvz = r2(zwS - eigS), ST_ = (typeof KVE !== "undefined" ? KVE.STAFFEL : []), st = ST_.filter(function (s) { return lvz <= s.bis; })[0] || ST_[ST_.length - 1] || { pct: 0, inst: 0 }, idx = ST_.indexOf(st);
    var mwS = pn(S.mwst) > 0 ? pn(S.mwst) / 100 : (out.sum.mwSatz || 0.081);
    var rabatt = r2(lvz * st.pct / 100), nach = r2(zwS - rabatt), inst = lvz > 0 ? st.inst : 0, netto = r2(nach + inst), resP = Math.max(0, pn(S.reserve)), reserve = r2(netto * resP / 100), mwst = r2((netto + reserve) * mwS);
    res.swisscom = { zwischen: zwS, eigen: eigS, rabattBasis: lvz, stufe: idx + 1, pct: st.pct, rabatt: rabatt, nachRabatt: nach, inst: inst, netto: netto, reserve: reserve, reservePct: resP, mwst: mwst, mwSatz: mwS, brutto: r2(netto + reserve + mwst) };
    /* Partner (nach Name zusammengefasst): Anteil je Graben + Anteil an den projektweit geteilten Positionen */
    var pm = {}, order = [];
    recs.forEach(function (o) { if (!o.on) return; o.parts.forEach(function (p) {
      var k = p.key; if (!pm[k]) { pm[k] = { name: p.name, sum: 0, rows: [], proj: 0 }; order.push(k); } pm[k].sum += p.amt; pm[k].rows.push({ rec: o.rec.name || o.e.name, pct: p.pct, mehr: p.mehr, amt: p.amt }); if (!pm[k].name) pm[k].name = p.name; }); });
    order.forEach(function (k) {
      var own = pm[k].sum;
      var projAmt = BT > 0 ? r2(projG * (recs.reduce(function (s, o) { return s + (o.on ? o.parts.filter(function (p) { return p.key === k; }).reduce(function (a, p) { return a + p.amt; }, 0) : 0); }, 0) / BT)) : 0;
      var net = r2(own + projAmt), mw = r2(net * mwS);
      res.partners.push({ key: k, name: pm[k].name || tKey("kt_partner"), rows: pm[k].rows, grabenAmt: r2(own), projAmt: projAmt, netto: net, mwst: mw, brutto: r2(net + mw), pct: sh > 0 ? Math.round(net / sh * 1000) / 10 : 0 });
    });
    res.total = tot; res.shared = r2(sh); res.fProj = fProj; res.recs = recs.filter(function (o) { return o.on; }).map(function (o) { return { name: o.rec.name || o.e.name, B: o.B, M: o.M, Sh: o.Sh, parts: o.parts }; });
    var pn_ = res.partners.reduce(function (s, p) { return s + p.netto; }, 0), swShared = r2(sh - pn_);
    res.swShared = swShared; res.swPct = sh > 0 ? Math.round(swShared / sh * 1000) / 10 : 100;
    res.diff = r2(zwS + pn_ - tot);
    return res;
  }
  var tKey = function (k) { return typeof window !== "undefined" && window.__LVD && window.__LVD.tt ? window.__LVD.tt(k) : k; };
  return { calc: calc, active: active, isKoop: isKoop, pn: pn, r2: r2, SHARED: SHARED, nameKey: nameKey };
})();
