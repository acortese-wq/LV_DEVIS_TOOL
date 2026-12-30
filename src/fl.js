/* =====================================================================
   Fremdleitungen (Werkleitungen anderer Werke) und Konfliktprüfung gegen die Swisscom-Leitungen (30.12.2026)
   - Fremdleitung = Notiz mit type "fl" im Kartenmodell (S.karte.notes, S.plan.notes): pts (LV95 [E, N] bzw. Planeinheiten), med (Medium),
     dn (Ø in mm, leer = unbekannt), t (Überdeckung bis Oberkante Leitung in m, leer = unbekannt), name (Werk/Bezeichnung), src ("pdf" = aus PDF übernommen)
   - Prüfwerte (Vorgabe Benutzer 30.12.2026, je Projekt änderbar in S.karte.flc): Mindestabstand 0.20 m (lichter Abstand),
     Tiefe unbekannt -> Überdeckung 0.80 m angenommen, Ø unbekannt -> 100 mm angenommen
   - Kreuzung: lichter Abstand vertikal. Fremdleitung oberhalb: Unterkante Fremdleitung bis Rohrscheitel Swisscom (Überdeckung der Linie);
     unterhalb: Grabensohle (Tiefe T) bis Oberkante Fremdleitung. Liegt die Fremdleitung höher als die Grabensohle, liegt sie im Aushub.
   - Annäherung (Parallelführung ausserhalb der Kreuzung): lichter Abstand horizontal Grabenrand bis Aussenkante Fremdleitung;
     bei bekannter Tiefe nur, wenn die Fremdleitung nicht mindestens den Mindestabstand unter der Grabensohle liegt
   - Stufen: "r" Abstand zu klein (Tiefe bekannt), "y" Tiefe unbekannt (Ergebnis mit Annahme), "ok" eingehalten (nur Kreuzungen)
   Nachgelagert (Rechenkern unverändert). Kostenwirksam sind nur die Behinderungen quer/längs, die «In Datensätze übernehmen» in den Graben einträgt (obst, NPK 151/241 + 242).
   Planungshilfe: ersetzt weder Werkleitungsauskunft noch Sondagen.
   PDF: farbige Vektorlinien aus der Operatorliste von pdf.js (Werkleitungspläne zeichnen jedes Medium in eigener Farbe).
   App-Konzept und Urheber: Alessandro Cortese
   ===================================================================== */
var FL = (function () {
  "use strict";
  /* Farbe und Strichart je Medium: auch ohne Farbsehen unterscheidbar (Beschriftung mit dem Medium zusätzlich) */
  var MED = { wasser: "#1565c0", abwasser: "#6d4c41", gas: "#8f6a00", strom: "#c62828", fw: "#8e24aa", tel: "#2e7d32", andere: "#546e7a" };
  var DASH = { wasser: "", abwasser: "10 3 2 3", gas: "12 4", strom: "5 3", fw: "12 3 2 3 2 3", tel: "2 3", andere: "7 4" };
  var ORDER = ["wasser", "abwasser", "gas", "strom", "fw", "tel", "andere"];
  var DEF = { a: 0.2, t: 0.8, d: 100 };
  function pn(v) { if (v == null) return null; var s = String(v).replace(/['’\s]/g, "").replace(",", "."); if (s === "") return null; var x = parseFloat(s); return isFinite(x) ? x : null; }
  function r2(v) { return Math.round(v * 100) / 100; }
  function f2(v) { return (Math.round(v * 100) / 100).toFixed(2); }
  function par(K) {
    var c = (K && K.flc) || {}, a = pn(c.a), t = pn(c.t), d = pn(c.d);
    return { a: a != null && a >= 0 && a <= 5 ? a : DEF.a, t: t != null && t >= 0 && t <= 20 ? t : DEF.t, d: d != null && d > 0 && d <= 5000 ? d : DEF.d };
  }
  function isFl(n) { return !!(n && n.type === "fl"); }
  function list(K) { return ((K && K.notes) || []).filter(isFl); }
  function med(m) { return MED[m] ? m : "andere"; }
  function col(m) { return MED[med(m)]; }
  function dash(m) { return DASH[med(m)]; }
  function mk(o) { return { id: o.id, type: "fl", pts: o.pts, med: med(o.med), dn: o.dn == null ? "" : String(o.dn), t: o.t == null ? "" : String(o.t), name: o.name || "", src: o.src || "", color: col(o.med) }; }

  /* ---------- Geometrie (Meter) ---------- */
  function cum(p) { var c = [0]; for (var i = 1; i < p.length; i++) c.push(c[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return c; }
  function bbox(p, m) { var b = [Infinity, Infinity, -Infinity, -Infinity]; p.forEach(function (q) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }); return [b[0] - m, b[1] - m, b[2] + m, b[3] + m]; }
  function bbHit(a, b) { return a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]; }
  function segX(a, b, c, d) {   /* Schnittpunkt der Strecken ab und cd (t auf ab, u auf cd), sin = Kreuzungswinkel */
    var rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], den = rx * sy - ry * sx, lr = Math.hypot(rx, ry), ls = Math.hypot(sx, sy);
    if (!(lr > 0) || !(ls > 0) || Math.abs(den) < 1e-9 * lr * ls) return null;
    var qx = c[0] - a[0], qy = c[1] - a[1], t = (qx * sy - qy * sx) / den, u = (qx * ry - qy * rx) / den;
    if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
    return { t: Math.max(0, Math.min(1, t)), u: Math.max(0, Math.min(1, u)), p: [a[0] + t * rx, a[1] + t * ry], sin: Math.abs(den) / (lr * ls) };
  }
  function nearest(L, q) {
    var best = { d: Infinity, s: 0 };
    for (var j = 1; j < L.p.length; j++) {
      var a = L.p[j - 1], b = L.p[j], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 ? ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
      var d = Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy); if (d < best.d) best = { d: d, s: L.c[j - 1] + t * (L.c[j] - L.c[j - 1]) };
    }
    return best;
  }
  /* Swisscom-Linien für die Prüfung: Achse, Tiefe T (Grabensohle), Überdeckung bis Rohrscheitel, Grabenbreite wie im Kostenvoranschlag */
  function lineData(K, o, sc) {
    var Ls = [];
    (K.lines || []).forEach(function (l, i) {
      if (!l || !l.pts || l.pts.length < 2 || l.hzArt === "luft") return;
      var c = (o.cfgOf ? o.cfgOf(l) : l.cfg) || {}, pl = o.pipeList ? o.pipeList(c) : [], dn = pl.length ? Math.max.apply(null, pl.map(function (e) { return e[0]; })) : (parseInt(l.rohr && l.rohr.dn, 10) || 55);
      var T = pn(c.T); if (T == null || !(T > 0)) T = 0.6;
      var cov = pn(l.pfC); if (cov == null) cov = Math.max(0, T - 0.05 - dn / 1000);
      var Bm = pn(c.B), B = l.hzArt === "bohr" ? dn / 1000 : (o.kve && o.kve.grabenBreite ? o.kve.grabenBreite({ bmode: Bm > 0 ? "manuell" : "min60", bman: Bm > 0 ? String(Bm) : "0.6" }).b : (Bm > 0 ? Bm : 0.6));
      var p = l.pts.map(function (q) { return [q[0] * sc, q[1] * sc]; });
      Ls.push({ i: i, id: l.id, p: p, c: cum(p), T: T, cov: Math.min(cov, T), B: B, dn: dn, bohr: l.hzArt === "bohr", bb: bbox(p, 0) });
    });
    return Ls;
  }

  /* ---------- Konfliktprüfung ----------
     K: Kartenmodell (lines, notes, flc), o: { cfgOf, pipeList, kve, sc (Meter je Karteneinheit, Plan: Massstab) }
     Ergebnis: { par, fl:[…], items:[{typ "x"|"p", f, fid, l, lid, pt (Karteneinheiten), sL, sF, gap, lvl, pos, aus, short, len, med, t, tUnk, d, dUnk, T, cov, B}], n } */
  function calc(K, o) {
    o = o || {}; var P = par(K), sc = o.sc > 0 ? o.sc : 1, res = { par: P, fl: [], items: [], n: { r: 0, y: 0, ok: 0, x: 0, p: 0 } };
    var fls = list(K); if (!fls.length) return res;
    var Ls = lineData(K, o, sc), H = 0.25;
    var add = function (it) { res.items.push(it); res.n[it.lvl]++; res.n[it.typ]++; var F = res.fl[it.f]; F.n++; if (it.lvl === "r") F.r++; if (it.lvl === "y") F.y++; };
    fls.forEach(function (n, k) {
      var t = pn(n.t), d = pn(n.dn), p = (n.pts || []).map(function (q) { return [q[0] * sc, q[1] * sc]; }), tU = !(t != null && t >= 0), dU = !(d != null && d > 0);
      var f = { k: k, id: n.id, med: med(n.med), t: tU ? P.t : t, tUnk: tU, d: (dU ? P.d : d) / 1000, dUnk: dU, p: p, c: cum(p) };
      res.fl.push({ k: k, id: n.id, med: f.med, name: n.name || "", t: f.t, tUnk: tU, d: f.d, dUnk: dU, len: r2(f.c[f.c.length - 1] || 0), src: n.src || "", n: 0, r: 0, y: 0 });
      if (p.length < 2) return;
      var fb = bbox(p, 0);
      Ls.forEach(function (L) {
        var reach = L.B / 2 + f.d / 2 + P.a + 0.05, lb = [L.bb[0] - reach, L.bb[1] - reach, L.bb[2] + reach, L.bb[3] + reach]; if (!bbHit(fb, lb)) return;
        var base = { f: k, fid: n.id, l: L.i, lid: L.id, med: f.med, t: r2(f.t), tUnk: tU, d: r2(f.d), dUnk: dU, T: r2(L.T), cov: r2(L.cov), B: r2(L.B), bohr: L.bohr };
        var xs = [];
        for (var i = 1; i < p.length; i++) for (var j = 1; j < L.p.length; j++) {
          var h = segX(p[i - 1], p[i], L.p[j - 1], L.p[j]); if (!h) continue;
          var sF = f.c[i - 1] + h.t * (f.c[i] - f.c[i - 1]), sL = L.c[j - 1] + h.u * (L.c[j] - L.c[j - 1]);
          if (xs.some(function (x) { return Math.abs(x.sF - sF) < 0.02 && Math.abs(x.sL - sL) < 0.02; })) continue;   /* Schnitt genau auf einem Stützpunkt nur einmal */
          xs.push({ sF: sF, sL: sL, pt: h.p, sin: h.sin });
        }
        xs.forEach(function (x) {
          var va = L.cov - (f.t + f.d), vb = f.t - L.T, gap = Math.max(va, vb), short = gap < P.a - 1e-9;
          add(Object.assign({ typ: "x", pt: [x.pt[0] / sc, x.pt[1] / sc], sL: r2(x.sL), sF: r2(x.sF), gap: r2(gap), lvl: tU ? "y" : short ? "r" : "ok", pos: va >= vb ? "ob" : "unt", aus: f.t < L.T - 1e-9, short: short, ang: Math.round(Math.asin(Math.min(1, x.sin)) * 180 / Math.PI) }, base));
        });
        /* Annäherung: Fremdleitung in Abständen von 25 cm abtasten (Kreuzungsbereich ausgenommen) */
        var deep = f.t >= L.T + P.a - 1e-9; if (deep && !tU) return;
        var zone = xs.map(function (x) { var w = Math.min(5, (L.B / 2 + f.d / 2 + P.a) / Math.max(0.2, x.sin)) + 0.05; return [x.sF - w, x.sF + w]; });
        var run = null, runs = [], flush = function () { if (run) runs.push(run); run = null; };
        for (var i2 = 1; i2 < p.length; i2++) {
          var a = p[i2 - 1], b = p[i2], sl = f.c[i2] - f.c[i2 - 1]; if (!(sl > 0)) continue;
          if (!bbHit(bbox([a, b], reach), L.bb)) { flush(); continue; }
          var ns = Math.max(1, Math.ceil(sl / H));
          for (var s = i2 === 1 ? 0 : 1; s <= ns; s++) {
            var u = s / ns, q = [a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])], sF2 = f.c[i2 - 1] + u * sl;
            if (zone.some(function (z) { return sF2 >= z[0] && sF2 <= z[1]; })) { flush(); continue; }
            var nb = nearest(L, q), dx = nb.d - L.B / 2 - f.d / 2;
            if (dx < P.a - 1e-9) { if (!run) run = { s0: sF2, s1: sF2, min: dx, q: q, sL: nb.s }; else { run.s1 = sF2; if (dx < run.min) { run.min = dx; run.q = q; run.sL = nb.s; } } }
            else flush();
          }
        }
        flush();
        runs.forEach(function (r) {
          add(Object.assign({ typ: "p", pt: [r.q[0] / sc, r.q[1] / sc], sL: r2(r.sL), sF: r2((r.s0 + r.s1) / 2), gap: r2(r.min), len: r2(Math.max(H, r.s1 - r.s0)), lvl: tU ? "y" : "r", pos: "neben", aus: r.min < 0, short: !deep }, base));
        });
      });
    });
    res.items.sort(function (a, b) { return a.l - b.l || a.sL - b.sL || a.f - b.f; });
    return res;
  }

  /* ---------- Texte (gleich in Karte, Bericht, PDF, Excel, Assistent) ---------- */
  function fill(s, o) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }); }
  function medName(m, tt) { return tt("fl_m_" + med(m)); }
  function label(n, P, tt) {   /* Kartenbeschriftung: «Gas · Ø 100 · Ü 1.20 m» (unbekannt mit ?) */
    var t = pn(n.t), d = pn(n.dn); P = P || DEF;
    return [medName(n.med, tt) + (n.name ? " " + n.name : ""), "Ø " + (d > 0 ? Math.round(d) : "?"), (t != null && t >= 0 ? tt("fl_lbl_t").replace("{t}", f2(t)) : tt("fl_lbl_tu"))].join(" · ");
  }
  function txt(it, tt) {
    var o = { l: it.l + 1, f: it.f + 1, m: medName(it.med, tt), s: (Math.round(it.sL * 10) / 10).toFixed(1), g: f2(it.gap), a: f2(it.a != null ? it.a : DEF.a), t: f2(it.t), len: (Math.round(it.len * 10) / 10).toFixed(1) };
    var k = (it.typ === "x" ? "fl_x_" : "fl_p_") + it.lvl, s = fill(tt(k), o);
    if (it.typ === "x" && it.lvl === "y") s += " – " + tt(it.short ? "fl_y_short" : "fl_y_ok");
    if (it.typ === "x" && it.aus) s += " · " + tt("fl_aus");
    return s;
  }
  function withPar(R) { R.items.forEach(function (it) { it.a = R.par.a; }); return R; }
  /* ---------- Tabellen für Bericht, PDF-Datei, Excel und Assistent (Texte als Zeichenketten) ---------- */
  function artTxt(it, tt) { return it.typ === "x" ? tt(it.tUnk ? "fl_art_xq" : it.pos === "ob" ? "fl_art_xo" : "fl_art_xu") : fill(tt("fl_art_p"), { len: (Math.round(it.len * 10) / 10).toFixed(1) }); }
  function resTxt(it, tt) { var s = tt("fl_res_" + it.lvl); if (it.lvl === "y") s += " – " + tt(it.short ? "fl_y_short" : "fl_y_ok"); if (it.typ === "x" && it.aus) s += " · " + tt("fl_aus"); return s; }
  function tabFl(R, K, tt) {   /* Fremdleitungen: Nr, Medium, Werk, Länge, Überdeckung, Ø, Herkunft, Prüfung */
    var P = R.par;
    return list(K).map(function (n, i) { var F = R.fl[i] || {};
      return [String(i + 1), medName(n.med, tt), n.name || "", (Math.round((F.len || 0) * 10) / 10).toFixed(1), F.tUnk ? fill(tt("fl_t_unk"), { v: f2(P.t) }) : f2(F.t), F.dUnk ? fill(tt("fl_t_unk"), { v: Math.round(P.d) }) : String(Math.round(F.d * 1000)), tt(n.src === "pdf" ? "fl_src_pdf" : "fl_src_hand"),
        [F.r ? F.r + " " + tt("fl_res_r") : "", F.y ? F.y + " " + tt("fl_res_y") : ""].filter(Boolean).join(", ") || tt("fl_res_none")]; });
  }
  function tabX(R, tt) {   /* Kreuzungen und Annäherungen: K-Nr, Art, Swisscom-Linie, Fremdleitung, Abstand, verlangt, Ergebnis */
    return R.items.map(function (it, i) { return ["K" + (i + 1), artTxt(it, tt), fill(tt("fl_t_lineAt"), { l: it.l + 1, s: (Math.round(it.sL * 10) / 10).toFixed(1) }), (it.f + 1) + " · " + medName(it.med, tt), f2(it.gap), f2(it.a != null ? it.a : DEF.a), resTxt(it, tt), it.lvl]; });
  }
  /* Behinderungen je Swisscom-Linie (30.12.2026, NPK 151/241 + 242), beide nach derselben Tiefenregel t < T + a (Oberkante Fremdleitung im Aushub oder weniger als
     den Mindestabstand unter der Grabensohle; unbekannte Tiefe = Annahme): quer = solche Kreuzungen (aus oder zu knapp), längs = Länge der Annäherungen
     (Fremdleitung im oder neben dem Graben näher als der Mindestabstand); Bohrung ohne Graben zählt nicht */
  function obst(R, K) {
    var o = {}; (K.lines || []).forEach(function (l, i) { if (l && l.id) o[l.id] = { i: i + 1, q: 0, l: 0 }; });
    (R && R.items || []).forEach(function (x) { var e = o[x.lid]; if (!e || x.bohr) return; if (x.typ === "x" && (x.aus || x.short)) e.q++; else if (x.typ === "p" && x.short) e.l += x.len || 0; });
    Object.keys(o).forEach(function (k) { o[k].l = Math.round(o[k].l * 10) / 10; }); return o;
  }
  function obstTxt(R, K, tt, how) {   /* Satz für Ergebnis, Bericht, PDF, Excel und Assistent (how: Bedienhinweis nur am Bildschirm); leer ohne Fremdleitungen */
    if (!R || !R.fl.length) return ""; var O = obst(R, K), a = Object.keys(O).map(function (k) { return O[k]; }).filter(function (e) { return e.q > 0 || e.l > 0; }).sort(function (x, y) { return x.i - y.i; });
    return fill(tt("fl_ob"), { list: a.length ? a.map(function (e) { return fill(tt("fl_ob_l"), { l: e.i, q: e.q, m: e.l.toFixed(1) }); }).join("; ") : tt("fl_ob_none") }) + " " + tt("fl_ob_rule") + (how ? " " + tt("fl_ob_how") : "");
  }
  function sumTxt(R, tt) { var n = R.n; return fill(tt("fl_sum"), { f: R.fl.length, x: n.x, p: n.p, r: n.r, y: n.y, ok: n.ok }); }
  function parTxt(R, tt) { return fill(tt("fl_par_sum"), { a: f2(R.par.a), t: f2(R.par.t), d: Math.round(R.par.d) }); }
  function ausN(R) { return R.items.filter(function (it) { return it.typ === "x" && it.aus; }).length; }
  function marks(R) { return R.items.map(function (it, i) { return it.lvl === "ok" ? null : { pt: it.pt, lvl: it.lvl, t: "K" + (i + 1) }; }).filter(Boolean); }
  function escH(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  /* Abschnitt im Ergebnis und im Projektbericht (statisch, druckfertig); leer ohne Fremdleitungen */
  function html(R, K, tt, o) {
    o = o || {}; if (!R || !R.fl.length) return ""; var e = escH, a = ausN(R);
    var t1 = tabFl(R, K, tt), t2 = tabX(R, tt), num = { 3: 1, 4: 1, 5: 1 };
    var h1 = [tt("fl_t_nr"), tt("fl_c_med"), tt("fl_c_name"), tt("fl_t_len"), tt("fl_c_t"), tt("fl_c_dn"), tt("fl_t_src"), tt("fl_t_chk")];
    var h2 = ["K", tt("fl_t_art"), tt("fl_t_line"), tt("fl_t_fl"), tt("fl_t_gap"), tt("fl_t_req"), tt("fl_t_res")];
    var th = function (h, nm) { return "<thead><tr>" + h.map(function (x, i) { return "<th" + (nm[i] ? ' class="num"' : "") + ">" + e(x) + "</th>"; }).join("") + "</tr></thead>"; };
    var H1 = o.h || "h2", H2 = H1 === "h2" ? "h3" : "h4";
    return '<section class="' + (o.cls || "rp-sec") + ' rp-fl"><' + H1 + ">" + e(tt("fl_rep_h")) + "</" + H1 + "><p>" + e(sumTxt(R, tt)) + " · " + e(parTxt(R, tt)) + "</p>" + (o.fig || "") +
      (o.compact ? "<details class=\"flls\"><summary>" + e(tt("fl_eGrp")) + " (" + t1.length + ")</summary>" : "") + '<table class="rp-tab fltab">' + th(h1, num) + "<tbody>" + t1.map(function (r) { return "<tr>" + r.map(function (c, i) { return "<td" + (num[i] ? ' class="num"' : "") + ">" + e(c) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>" + (o.compact ? "</details>" : "") +
      (t2.length ? "<" + H2 + ">" + e(tt("fl_rep_hx")) + "</" + H2 + '><table class="rp-tab fltab flx">' + th(h2, { 4: 1, 5: 1 }) + "<tbody>" + t2.map(function (r) { return '<tr class="fl-' + r[7] + '">' + r.slice(0, 7).map(function (c, i) { return "<td" + (i === 4 || i === 5 ? ' class="num"' : "") + ">" + (i === 6 && r[7] !== "ok" ? "<b>" + e(c) + "</b>" : e(c)) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>" : "<p>" + e(tt("fl_none")) + "</p>") +
      (a ? "<p><b>" + e(fill(tt("fl_rep_aus"), { n: a })) + "</b></p>" : "") + '<p class="flob">' + e(obstTxt(R, K, tt, o.how)) + "</p><p><small>" + e(tt("fl_rules")) + "</small></p><p><small>" + e(tt("fl_disc")) + "</small></p></section>";
  }

  /* ---------- PDF: farbige Linien aus der Operatorliste (pdf.js 3.x: constructPath [ops, coords, minMax]) ----------
     vt = Viewport-Transform (PDF-Seite -> Bildpunkte des gerenderten Plans). Ergebnis: [{ c:"#rrggbb", p:[[x,y]…], cl, w }] nur farbige Striche */
  function mul(m, n) { return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]; }
  function hex(c) { return "#" + [0, 1, 2].map(function (i) { var v = Math.max(0, Math.min(255, Math.round(+c[i] || 0))); return (v < 16 ? "0" : "") + v.toString(16); }).join(""); }
  function hsv(h) { var r = parseInt(h.slice(1, 3), 16) / 255, g = parseInt(h.slice(3, 5), 16) / 255, b = parseInt(h.slice(5, 7), 16) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, hu = 0;
    if (d) { if (mx === r) hu = ((g - b) / d) % 6; else if (mx === g) hu = (b - r) / d + 2; else hu = (r - g) / d + 4; hu *= 60; if (hu < 0) hu += 360; }
    return { h: hu, s: mx ? d / mx : 0, v: mx }; }
  function colorful(h) { var x = hsv(h); return x.s >= 0.3 && x.v >= 0.2; }
  function pdfPaths(fn, args, OPS, vt, lim) {
    lim = lim || 80000; var cur = { m: [1, 0, 0, 1, 0, 0], c: "#000000", w: 1 }, st = [], path = null, out = [], n = 0;
    var cp = function () { return { m: cur.m.slice(), c: cur.c, w: cur.w }; };
    var emit = function (closeAll) {
      if (!path || !colorful(cur.c)) { path = null; return; }
      var T = mul(vt, cur.m), sw = Math.max(0.1, cur.w * Math.sqrt(Math.abs(T[0] * T[3] - T[1] * T[2]))), ops = path[0] || [], co = path[1] || [], j = 0, sub = null;
      var ap = function (x, y) { return [Math.round((T[0] * x + T[2] * y + T[4]) * 100) / 100, Math.round((T[1] * x + T[3] * y + T[5]) * 100) / 100]; };
      var fin = function (cl) { if (sub && sub.length > 1 && out.length < lim) { if (cl || closeAll) { if (sub[0][0] !== sub[sub.length - 1][0] || sub[0][1] !== sub[sub.length - 1][1]) sub.push(sub[0].slice()); } out.push({ c: cur.c, p: sub, cl: !!(cl || closeAll), w: Math.round(sw * 10) / 10 }); } sub = null; };
      for (var i = 0; i < ops.length; i++) {
        var op = ops[i];
        if (op === OPS.moveTo) { fin(false); sub = [ap(co[j], co[j + 1])]; j += 2; }
        else if (op === OPS.lineTo) { if (!sub) sub = []; sub.push(ap(co[j], co[j + 1])); j += 2; }
        else if (op === OPS.curveTo) { if (!sub) sub = []; sub.push(ap(co[j + 4], co[j + 5])); j += 6; }
        else if (op === OPS.curveTo2 || op === OPS.curveTo3) { if (!sub) sub = []; sub.push(ap(co[j + 2], co[j + 3])); j += 4; }
        else if (op === OPS.rectangle) { fin(false); var x = co[j], y = co[j + 1], w = co[j + 2], h = co[j + 3]; sub = [ap(x, y), ap(x + w, y), ap(x + w, y + h), ap(x, y + h)]; fin(true); j += 4; }
        else if (op === OPS.closePath) { fin(true); }
      }
      fin(false); path = null; n++;
    };
    for (var i = 0; i < fn.length; i++) {
      var f = fn[i], a = args[i];
      if (f === OPS.save) st.push(cp());
      else if (f === OPS.restore) { if (st.length) cur = st.pop(); }
      else if (f === OPS.transform) cur.m = mul(cur.m, a);
      else if (f === OPS.paintFormXObjectBegin) { st.push(cp()); if (a && a[0] && a[0].length === 6) cur.m = mul(cur.m, a[0]); }
      else if (f === OPS.paintFormXObjectEnd) { if (st.length) cur = st.pop(); }
      else if (f === OPS.setStrokeRGBColor) cur.c = typeof a[0] === "string" ? a[0] : hex(a);
      else if (f === OPS.setLineWidth) cur.w = +a[0] || 0;
      else if (f === OPS.setGState) { (a[0] || []).forEach(function (kv) { if (kv && kv[0] === "LW") cur.w = +kv[1] || 0; }); }
      else if (f === OPS.constructPath) path = a;
      else if (f === OPS.stroke || f === OPS.fillStroke || f === OPS.eoFillStroke) emit(false);
      else if (f === OPS.closeStroke || f === OPS.closeFillStroke || f === OPS.closeEOFillStroke) emit(true);
      else if (f === OPS.fill || f === OPS.eoFill || f === OPS.endPath) path = null;
      if (out.length >= lim) break;
    }
    return out;
  }
  /* Vorschlag Medium nach Farbton (nur Vorschlag, im Fenster änderbar) */
  function hueMed(h) {
    var x = hsv(h), u = x.h;
    if (u < 15 || u >= 345) return "strom"; if (u < 40) return x.v < 0.62 ? "abwasser" : "fw"; if (u < 70) return "gas";
    if (u < 165) return "tel"; if (u < 250) return "wasser"; if (u < 290) return "abwasser"; return "fw";
  }
  function dpSimp(p, tol) {
    if (p.length < 3) return p; var keep = p.map(function () { return false; }); keep[0] = keep[p.length - 1] = true; var stk = [[0, p.length - 1]];
    while (stk.length) { var ab = stk.pop(), a = p[ab[0]], b = p[ab[1]], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, mx = -1, mi = -1;
      for (var i = ab[0] + 1; i < ab[1]; i++) { var t = L2 ? ((p[i][0] - a[0]) * dx + (p[i][1] - a[1]) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t)); var d = Math.hypot(p[i][0] - a[0] - t * dx, p[i][1] - a[1] - t * dy); if (d > mx) { mx = d; mi = i; } }
      if (mx > tol) { keep[mi] = true; stk.push([ab[0], mi], [mi, ab[1]]); } }
    return p.filter(function (_, i) { return keep[i]; });
  }
  function len(p) { var s = 0; for (var i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; }
  /* Linienstücke gleicher Farbe zu Zügen verbinden (Endpunkte bis tol m) */
  function chains(polys, tol) {
    var cell = function (q) { return Math.round(q[0] / tol) + "/" + Math.round(q[1] / tol); }, idx = {}, used = polys.map(function () { return false; }), out = [];
    var put = function (q, k, e) { var c = cell(q); (idx[c] = idx[c] || []).push([k, e]); };
    polys.forEach(function (p, k) { put(p[0], k, 0); put(p[p.length - 1], k, 1); });
    var find = function (q) {
      var gx = Math.round(q[0] / tol), gy = Math.round(q[1] / tol);
      for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) { var L0 = idx[(gx + dx) + "/" + (gy + dy)] || []; for (var i = 0; i < L0.length; i++) { var k = L0[i][0], e = L0[i][1], p = polys[k]; if (used[k]) continue; var r = e ? p[p.length - 1] : p[0]; if (Math.hypot(r[0] - q[0], r[1] - q[1]) <= tol) return L0[i]; } }
      return null;
    };
    polys.forEach(function (p, k) {
      if (used[k]) return; used[k] = true; var c = p.slice(), g;
      while ((g = find(c[c.length - 1]))) { used[g[0]] = true; var q = polys[g[0]].slice(); if (g[1]) q.reverse(); c = c.concat(q.slice(1)); }
      while ((g = find(c[0]))) { used[g[0]] = true; var q2 = polys[g[0]].slice(); if (!g[1]) q2.reverse(); c = q2.slice(0, -1).concat(c); }
      out.push(c);
    });
    return out;
  }
  /* Gruppen je Farbe in Kartenkoordinaten (m): toM(x, y) -> [E, N]; ähnliche Farben (Abstand < 30) zusammen; kleine Zeichen (Symbole, Pfeile) weg */
  function pdfGroups(paths, toM, o) {
    o = o || {}; var tol = o.tol || 0.05, minLen = o.min || 1.0, G = [], near = function (a, b) { var A = hsv(a), B = hsv(b); return Math.abs(parseInt(a.slice(1, 3), 16) - parseInt(b.slice(1, 3), 16)) + Math.abs(parseInt(a.slice(3, 5), 16) - parseInt(b.slice(3, 5), 16)) + Math.abs(parseInt(a.slice(5, 7), 16) - parseInt(b.slice(5, 7), 16)) < 30 && Math.abs(A.h - B.h) < 12; };
    paths.forEach(function (p) {
      var g = null; for (var i = 0; i < G.length; i++) if (G[i].c === p.c || near(G[i].c, p.c)) { g = G[i]; break; }
      if (!g) { g = { c: p.c, raw: [] }; G.push(g); }
      g.raw.push(p.p.map(function (q) { return toM(q[0], q[1]); }));
    });
    G.forEach(function (g) {
      g.chains = chains(g.raw, tol).map(function (c) { return dpSimp(c, tol).map(function (q) { return [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100]; }); })
        .filter(function (c) { if (c.length < 2) return false; var L0 = len(c); if (L0 < minLen) return false; var cl = Math.hypot(c[0][0] - c[c.length - 1][0], c[0][1] - c[c.length - 1][1]) < tol * 2, b = bbox(c, 0); return !(cl && Math.hypot(b[2] - b[0], b[3] - b[1]) < 3); });
      g.len = g.chains.reduce(function (s, c) { return s + len(c); }, 0); g.n = g.chains.length; g.med = hueMed(g.c); delete g.raw;
    });
    return G.filter(function (g) { return g.n && g.len >= (o.minG || 2); }).sort(function (a, b) { return b.len - a.len; });
  }

  return { MED: MED, ORDER: ORDER, DEF: DEF, par: par, isFl: isFl, list: list, med: med, col: col, dash: dash, mk: mk, calc: function (K, o) { return withPar(calc(K, o)); },
    txt: txt, label: label, medName: medName, tabFl: tabFl, tabX: tabX, sumTxt: sumTxt, parTxt: parTxt, obst: obst, obstTxt: obstTxt, ausN: ausN, marks: marks, html: html, artTxt: artTxt, resTxt: resTxt, pdfPaths: pdfPaths, pdfGroups: pdfGroups, chains: chains, hueMed: hueMed, colorful: colorful, segX: segX, lineData: lineData, f2: f2 };
})();
if (typeof module !== "undefined") module.exports = FL;
