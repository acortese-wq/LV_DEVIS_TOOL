/* =====================================================================
   PDF-Schreiber (Vektor-PDF, Schrift Helvetica, A4 hoch) – ohne Fremdbibliothek, läuft offline.
   Zweck: PDF-Datei auch auf iPad/iPhone (dort gibt es kein «Als PDF speichern» im Druckdialog).
   Bausteine: Text mit Umbruch, Tabellen mit Kopfwiederholung und Seitenumbruch, Flächen/Linien (Kartenbild),
   Fusszeile mit Seitenzahl, Dokumenteigenschaften. App-Konzept und Urheber: Alessandro Cortese
   ===================================================================== */
var PDFX = (function () {
  "use strict";
  var W = 595.28, H = 841.89;
  /* Unicode → WinAnsi (CP1252); nicht darstellbare Zeichen werden ersetzt */
  var WIN = { 0x20AC: 128, 0x201A: 130, 0x0192: 131, 0x201E: 132, 0x2026: 133, 0x2020: 134, 0x2021: 135, 0x02C6: 136, 0x2030: 137, 0x0160: 138, 0x2039: 139, 0x0152: 140, 0x017D: 142,
    0x2018: 145, 0x2019: 146, 0x201C: 147, 0x201D: 148, 0x2022: 149, 0x2013: 150, 0x2014: 151, 0x02DC: 152, 0x2122: 153, 0x0161: 154, 0x203A: 155, 0x0153: 156, 0x017E: 158, 0x0178: 159 };
  var FALL = { 0x2248: "~", 0x2264: "<=", 0x2265: ">=", 0x2713: "ok", 0x2714: "ok", 0x26A0: "!", 0x2212: "-", 0x2192: "->", 0x2190: "<-", 0x2193: "v", 0x2191: "^", 0x2715: "x", 0x2716: "x",
    0x25CB: "o", 0x25D0: "o", 0x2716: "x", 0x00A0: " ", 0x202F: " ", 0x2009: " ", 0x2007: " " };
  function enc(s) {
    var o = "", i, c;
    s = String(s == null ? "" : s);
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      if (c < 32 && c !== 10) { o += " "; continue; }
      if (c === 10) { o += "\n"; continue; }
      if (c < 256 && !(c >= 127 && c < 160 && !(c >= 128 && c !== 129 && c !== 141 && c !== 143 && c !== 144 && c !== 157))) o += String.fromCharCode(c);   /* 128–159: bereits WinAnsi (zweite Kodierung) */
      else if (WIN[c]) o += String.fromCharCode(WIN[c]);
      else if (FALL[c] != null) o += FALL[c];
      else o += "?";
    }
    return o;
  }
  function esc(s) { return s.replace(/[\\()]/g, "\\$&").replace(/[\u0080-\u00ff]/g, function (c) { return "\\" + ("00" + c.charCodeAt(0).toString(8)).slice(-3); }); }
  function hex16(s) { var h = "FEFF", i; s = String(s || ""); for (i = 0; i < s.length; i++) h += ("0000" + s.charCodeAt(i).toString(16)).slice(-4); return "<" + h + ">"; }
  var N = function (v) { return (Math.round(v * 100) / 100).toString(); };

  /* Zeichenbreiten: Messung mit der Systemschrift Arial/Helvetica (gleiche Metrik wie Helvetica) */
  var cv = null, cache = { r: {}, b: {} };
  function cw(ch, bold) {
    var k = bold ? "b" : "r", w = cache[k][ch];
    if (w != null) return w;
    try { if (!cv) { cv = document.createElement("canvas").getContext("2d"); } cv.font = (bold ? "bold " : "") + "1000px Helvetica, Arial, sans-serif"; w = cv.measureText(ch).width / 1000; } catch (e) { w = 0; }
    if (!(w > 0)) w = ch === " " ? 0.278 : /[A-Z0-9]/.test(ch) ? 0.64 : /[ilj.,:;|!'\u00b7]/.test(ch) ? 0.26 : 0.52;
    cache[k][ch] = w; return w;
  }
  function tw(s, size, bold) { var t = 0, i; for (i = 0; i < s.length; i++) t += cw(s.charAt(i), bold); return t * size; }
  function wrap(s, width, size, bold) {   /* → Zeilen; harte Trennung bei zu langen Wörtern */
    var out = [], paras = enc(s).split("\n");
    paras.forEach(function (p) {
      var words = p.split(" "), line = "";
      words.forEach(function (w) {
        var cand = line ? line + " " + w : w;
        if (tw(cand, size, bold) <= width) { line = cand; return; }
        if (line) { out.push(line); line = ""; }
        while (tw(w, size, bold) > width && w.length > 1) { var n = w.length - 1; while (n > 1 && tw(w.slice(0, n), size, bold) > width) n--; out.push(w.slice(0, n)); w = w.slice(n); }
        line = w;
      });
      out.push(line);
    });
    return out;
  }
  function rgb(c) { c = c || [0, 0, 0]; return N(c[0] / 255) + " " + N(c[1] / 255) + " " + N(c[2] / 255); }

  function Doc(o) {
    o = o || {}; this.mL = 40; this.mR = 40; this.mT = 44; this.mB = 54; this.pages = []; this.o = o; this.newPage();
  }
  Doc.prototype.newPage = function () { this.pg = { c: [] }; this.pages.push(this.pg); this.y = this.mT; if (this.o.onPage) this.o.onPage(this, this.pages.length); };
  Doc.prototype.bottom = function () { return H - this.mB; };
  Doc.prototype.cw = function () { return W - this.mL - this.mR; };
  Doc.prototype.need = function (h) { if (this.y + h > this.bottom()) this.newPage(); };
  /* Text an Position (x, yTop = Oberkante); align l|r|c */
  Doc.prototype.text = function (s, x, yTop, o) {
    o = o || {}; var size = o.size || 9, t = enc(s), w = tw(t, size, o.bold), px = o.align === "r" ? x - w : o.align === "c" ? x - w / 2 : x, py = H - yTop - size * 0.82;
    this.pg.c.push("BT /" + (o.bold ? "F2" : "F1") + " " + N(size) + " Tf " + rgb(o.color) + " rg " + N(px) + " " + N(py) + " Td (" + esc(t) + ") Tj ET");
  };
  Doc.prototype.rect = function (x, yTop, w, h, fill, stroke, lw) {
    var op = fill && stroke ? "B" : fill ? "f" : "S";
    this.pg.c.push((fill ? rgb(fill) + " rg " : "") + (stroke ? rgb(stroke) + " RG " + N(lw || 0.5) + " w " : "") + N(x) + " " + N(H - yTop - h) + " " + N(w) + " " + N(h) + " re " + op);
  };
  Doc.prototype.line = function (x1, y1, x2, y2, color, lw) { this.pg.c.push(rgb(color) + " RG " + N(lw || 0.5) + " w " + N(x1) + " " + N(H - y1) + " m " + N(x2) + " " + N(H - y2) + " l S"); };
  Doc.prototype.path = function (pts, closed, fill, stroke, lw, cap) {
    if (pts.length < 2) return; var s = (fill ? rgb(fill) + " rg " : "") + (stroke ? rgb(stroke) + " RG " + N(lw || 0.5) + " w " + (cap ? "1 J 1 j " : "") : ""), i;
    s += N(pts[0][0]) + " " + N(H - pts[0][1]) + " m "; for (i = 1; i < pts.length; i++) s += N(pts[i][0]) + " " + N(H - pts[i][1]) + " l ";
    s += closed ? "h " : ""; s += fill && stroke ? "B*" : fill ? "f*" : "S"; this.pg.c.push(s);
  };
  Doc.prototype.clipStart = function (x, yTop, w, h) { this.pg.c.push("q " + N(x) + " " + N(H - yTop - h) + " " + N(w) + " " + N(h) + " re W n"); };
  Doc.prototype.clipEnd = function () { this.pg.c.push("Q"); };
  Doc.prototype.gap = function (h) { this.y += h; };
  Doc.prototype.heading = function (s, o) {
    o = o || {}; var size = o.size || 12, lines = wrap(s, this.cw(), size, true), h = lines.length * size * 1.25 + (o.before == null ? 10 : o.before) + 4;
    this.need(h + 30); this.y += (o.before == null ? 10 : o.before);
    lines.forEach(function (l, i) { this.text(l, this.mL, this.y + i * size * 1.25, { size: size, bold: true, color: o.color || [16, 32, 43] }); }, this);
    this.y += lines.length * size * 1.25 + 1; if (o.rule !== false) { this.line(this.mL, this.y, W - this.mR, this.y, [11, 107, 114], 0.8); } this.y += 4;
  };
  Doc.prototype.para = function (s, o) {
    o = o || {}; var size = o.size || 9, lead = size * 1.3, lines = wrap(s, (o.w || this.cw()) - (o.indent || 0), size, o.bold), i;
    for (i = 0; i < lines.length; i++) { this.need(lead); this.text(lines[i], this.mL + (o.indent || 0), this.y, { size: size, bold: o.bold, color: o.color }); this.y += lead; }
    this.y += o.after == null ? 3 : o.after;
  };
  /* Tabelle: cols = [{w (Anteil), a: "l"|"r", b: fett}], head = [Text], rows = [[Zelle] | {grp: Text} | {sum: [Text, Wert]}]; Zelle = Text | {t, b, c, f} */
  Doc.prototype.table = function (cols, head, rows, o) {
    o = o || {}; var self = this, size = o.size || 8, lead = size * 1.25, pad = 2.2, total = this.cw(), tot = cols.reduce(function (a, c) { return a + c.w; }, 0), xs = [], x = this.mL;
    cols.forEach(function (c) { var w = total * c.w / tot; xs.push([x, w]); x += w; });
    function cellText(c) { return c && typeof c === "object" ? c.t : c; }
    function drawHead() {
      if (!head) return; var h = size * 1.25 + 2 * pad + 1, hl = 1;
      head.forEach(function (t, i) { hl = Math.max(hl, wrap(String(t), xs[i][1] - 6, size, true).length); }); h = hl * lead + 2 * pad;
      self.need(h + lead * 2); self.rect(self.mL, self.y, total, h, [238, 241, 243]);
      head.forEach(function (t, i) { var ls = wrap(String(t), xs[i][1] - 6, size, true); ls.forEach(function (l, k) { self.text(l, cols[i].a === "r" ? xs[i][0] + xs[i][1] - 3 : xs[i][0] + 3, self.y + pad + k * lead, { size: size, bold: true, color: [81, 100, 112], align: cols[i].a === "r" ? "r" : "l" }); }); });
      self.y += h;
    }
    drawHead();
    rows.forEach(function (r, ri) {
      if (r.grp != null) { var gh = lead + 2 * pad; self.need(gh + lead * 3); self.rect(self.mL, self.y, total, gh, [247, 249, 250]); self.text(r.grp, self.mL + 3, self.y + pad, { size: size, bold: true, color: [81, 100, 112] }); self.y += gh; return; }
      if (r.sum) { var sh = lead + 2 * pad; self.need(sh + 4); self.line(self.mL, self.y, self.mL + total, self.y, [16, 32, 43], 0.6); self.text(r.sum[0], self.mL + 3, self.y + pad, { size: size, bold: true }); self.text(r.sum[1], self.mL + total - 3, self.y + pad, { size: size, bold: true, align: "r" }); self.y += sh; return; }
      var ls = r.map(function (c, i) { var t = cellText(c); return wrap(t == null ? "" : String(t), xs[i][1] - 6, size, c && c.b); }), mx = ls.reduce(function (a, l) { return Math.max(a, l.length); }, 1), h = mx * lead + 2 * pad;
      if (self.y + h > self.bottom()) { self.newPage(); drawHead(); }
      var fill = r.filter(function (c) { return c && c.f; })[0]; if (fill) self.rect(self.mL, self.y, total, h, fill.f);
      r.forEach(function (c, i) { ls[i].forEach(function (l, k) { self.text(l, cols[i].a === "r" ? xs[i][0] + xs[i][1] - 3 : xs[i][0] + 3, self.y + pad + k * lead, { size: size, bold: c && c.b, color: c && c.c, align: cols[i].a === "r" ? "r" : "l" }); }); });
      self.line(self.mL, self.y + h, self.mL + total, self.y + h, [210, 217, 221], 0.3); self.y += h;
    });
    this.y += o.after == null ? 6 : o.after;
  };
  /* Zwei-Spalten-Angaben (Schlüssel/Wert) */
  Doc.prototype.kv = function (rows, o) { o = o || {}; this.table([{ w: 0.28 }, { w: 0.72 }], null, rows.filter(function (r) { return r[1] != null && String(r[1]) !== ""; }).map(function (r) { return [{ t: r[0], c: [81, 100, 112] }, { t: r[1], b: true }]; }), { size: o.size || 9, after: 8 }); };

  /* Kartenbild: Flächen (Parzellen), Linien (Trasse), Beschriftungen; Weltkoordinaten LV95 */
  Doc.prototype.map = function (m, o) {
    o = o || {}; var w = this.cw(), all = [], x0, y0, x1, y1, s, h, pad = 8, i;
    (m.lines || []).forEach(function (l) { all = all.concat(l); });
    if (!all.length) return;
    x0 = Math.min.apply(null, all.map(function (p) { return p[0]; })); x1 = Math.max.apply(null, all.map(function (p) { return p[0]; })); y0 = Math.min.apply(null, all.map(function (p) { return p[1]; })); y1 = Math.max.apply(null, all.map(function (p) { return p[1]; }));
    var dx = Math.max(x1 - x0, 20), dy = Math.max(y1 - y0, 20), m0 = Math.max(dx, dy) * 0.16 + 6; x0 -= m0; y0 -= m0; dx += 2 * m0; dy += 2 * m0;
    if (m.view) { x0 = m.view[0]; y0 = m.view[1]; dx = m.view[2] - x0; dy = m.view[3] - y0; }
    s = Math.min((w - 2 * pad) / dx, (o.maxH || 300) / dy); h = dy * s + 2 * pad; this.need(h + 24);
    var top = this.y, ox = this.mL + pad + ((w - 2 * pad) - dx * s) / 2, X = function (e) { return ox + (e - x0) * s; }, Y = function (n) { return top + pad + (y0 + dy - n) * s; };
    this.rect(this.mL, top, w, h, [255, 255, 255], [143, 161, 172], 0.5); this.clipStart(this.mL, top, w, h);
    (m.polys || []).forEach(function (p, k) {
      var d = p.rings.map(function (r) { return r.map(function (q, j) { return (j ? " " + N(X(q[0])) + " " + N(H - Y(q[1])) + " l" : N(X(q[0])) + " " + N(H - Y(q[1])) + " m"); }).join("") + " h"; }).join(" ");
      this.pg.c.push(rgb(p.fill || [236, 241, 243]) + " rg " + rgb([107, 122, 128]) + " RG 0.6 w " + d + " B*"); }, this);
    (m.ext || []).forEach(function (e) { var pts = e.p.map(function (q) { return [X(q[0]), Y(q[1])]; }); this.path(pts, false, null, [255, 255, 255], 3.6, true); if (e.d) this.pg.c.push("[" + e.d.map(function (v) { return N(v * 0.8); }).join(" ") + "] 0 d"); this.path(pts, false, null, e.c || [84, 110, 122], 1.6, false); if (e.d) this.pg.c.push("[] 0 d"); }, this);   /* Fremdleitungen unter den eigenen Linien */
    (m.lines || []).forEach(function (l) { var pts = l.map(function (q) { return [X(q[0]), Y(q[1])]; }); this.path(pts, false, null, [255, 255, 255], 5.5, true); this.path(pts, false, null, [11, 107, 114], 2.4, true); }, this);
    (m.marks || []).forEach(function (t) { var lw = tw(enc(t.t), 7, true) + 6; this.rect(X(t.x) - lw / 2, Y(t.y) - 5.5, lw, 11, t.c || [184, 51, 42], [255, 255, 255], 0.8); this.text(t.t, X(t.x), Y(t.y) - 4, { size: 7, bold: true, align: "c", color: [255, 255, 255] }); }, this);   /* Konflikte (K-Nummern) */
    (m.labels || []).forEach(function (t) { var lw = tw(enc(t.t), 8.5, true) + 4; this.rect(X(t.x) - lw / 2, Y(t.y) - 6.5, lw, 11, [255, 255, 255]); this.text(t.t, X(t.x), Y(t.y) - 5, { size: 8.5, bold: true, align: "c", color: [16, 41, 44] }); }, this);
    this.clipEnd();
    var step = [5, 10, 20, 50, 100, 200, 500, 1000, 2000].filter(function (v) { return v * s <= w * 0.3; }).pop() || 5, by = top + h - 8;
    this.rect(this.mL + 8, by, step * s, 2.5, [16, 32, 43]); this.text(step + " m", this.mL + 8, by - 11, { size: 7.5 });
    this.text("N", this.mL + w - 14, top + 6, { size: 8, bold: true, align: "c" }); this.path([[this.mL + w - 14, top + 16], [this.mL + w - 17.5, top + 26], [this.mL + w - 14, top + 24], [this.mL + w - 10.5, top + 26]], true, [16, 32, 43]);
    this.y = top + h + 8;
  };

  /* Zusammenbau der Datei */
  Doc.prototype.finish = function (meta) {
    var self = this, n = this.pages.length, parts = [], offs = [], len = 0;
    function add(s) { parts.push(s); len += s.length; }
    function obj(id, body) { offs[id] = len; add(id + " 0 obj\n" + body + "\nendobj\n"); }
    var fl = this.o.footerL || "", fr = this.o.footerR || "";
    this.pages.forEach(function (p, i) {
      var cur = self.pg; self.pg = p;
      self.line(self.mL, H - self.mB + 10, W - self.mR, H - self.mB + 10, [195, 206, 213], 0.4);
      self.text(fl, self.mL, H - self.mB + 15, { size: 7, color: [100, 116, 128] }); self.text((self.o.pageWord || "Seite") + " " + (i + 1) + " / " + n + (fr ? " · " + fr : ""), W - self.mR, H - self.mB + 15, { size: 7, color: [100, 116, 128], align: "r" }); self.pg = cur;
    });
    add("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n");
    var kids = [], first = 5;
    for (var i = 0; i < n; i++) kids.push((first + i * 2) + " 0 R");
    obj(1, "<< /Type /Catalog /Pages 2 0 R /Lang (de-CH) >>");
    obj(2, "<< /Type /Pages /Kids [" + kids.join(" ") + "] /Count " + n + " >>");
    obj(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    obj(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    this.pages.forEach(function (p, i) {
      var pid = first + i * 2, cid = pid + 1, stream = p.c.join("\n");
      obj(pid, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + N(W) + " " + N(H) + "] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents " + cid + " 0 R >>");
      obj(cid, "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream");
    });
    var iid = first + n * 2, d = new Date(), z = function (v) { return ("0" + v).slice(-2); }, ds = "D:" + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + z(d.getHours()) + z(d.getMinutes()) + z(d.getSeconds());
    obj(iid, "<< /Title " + hex16(meta && meta.title) + " /Author " + hex16((meta && meta.author) || "Alessandro Cortese") + " /Subject " + hex16(meta && meta.subject) + " /Creator " + hex16("NIUcost – Kostenrechner Tiefbau") + " /Producer " + hex16("NIUcost PDF") + " /CreationDate (" + ds + ") >>");
    var xr = len, cnt = iid + 1, x = "xref\n0 " + cnt + "\n0000000000 65535 f \n", k;
    for (k = 1; k < cnt; k++) x += ("0000000000" + offs[k]).slice(-10) + " 00000 n \n";
    add(x + "trailer\n<< /Size " + cnt + " /Root 1 0 R /Info " + iid + " 0 R >>\nstartxref\n" + xr + "\n%%EOF\n");
    var s = parts.join(""), u = new Uint8Array(s.length), j; for (j = 0; j < s.length; j++) u[j] = s.charCodeAt(j) & 255; return u;
  };
  return { Doc: Doc, enc: enc, wrap: wrap, W: W, H: H, tw: tw };
})();
