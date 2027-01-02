/* =====================================================================
   LV-Devis Tiefbau – Oberfläche
   Reiter-Maske (LV-Erfassung) + Rechenkern KV-Assistent + Schachtauswahl
   App-Konzept und Urheber: Alessandro Cortese
   ===================================================================== */
(function () {
  "use strict";
  if (window.__EXPIRED) return;   /* abgelaufene Weitergabe-Version: Tool nicht starten */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var NF2 = new Intl.NumberFormat("de-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), NFQ = new Intl.NumberFormat("de-CH", { minimumFractionDigits: 0, maximumFractionDigits: 2 });   /* einmal anlegen: toLocaleString mit Optionen ist pro Aufruf teuer */
  var chf = function (v) { return v == null ? "—" : NF2.format(v); };
  var qf = function (v) { return NFQ.format(v || 0); };
  var num = KVE.num, r2 = KVE.r2;
  var S;
  var tt = function (k) { var d = T[S.lang] || T.de; return d[k] != null ? d[k] : (T.de[k] != null ? T.de[k] : k); };
  /* Hinweise ohne «offenErfasst»: bepreiste (übernommene) Positionen sind nicht mehr offen und erscheinen nicht mehr als Hinweis; die Kennzeichnung «eigener Preis» bleibt bei den Positionen */
  var wl = function (o) {
    var sch = function (t) { var R = (typeof S !== "undefined" && S && S.recs) || {}; return Object.keys(R).some(function (k) { return (R[k] || []).some(function (r) { return (r.free || []).some(function (f) { return f.custom && f.text === t && /^Schätzung/.test(f.reason || ""); }); }); }); };
    var r = (o.warn || []).filter(function (w) { return w.id !== "offenErfasst" && !(w.id === "freiAusserLV" && w.args && sch(w.args.t)); }), g = rgInfo(o.sum);
    return g ? r.concat([g]) : r;
  };
  /* UX-Runde P10: Rabattgrenze – nur Anzeige (Info, kein Warnstatus). LV-Summe (Rabattbasis) höchstens 5 % unter oder über einer Staffelgrenze R151/R152 */
  var rgInfo = function (sm) {
    var ST = KVE.STAFFEL, b = sm && sm.rabattBasis; if (!(b > 0)) return null;
    for (var i = 0; i < ST.length - 1; i++) { var g = ST[i].bis;
      if (b <= g && b >= g * 0.95) return { id: "rgUnter", sev: "info", el: "—", lage: -1, g: g, args: { b: NF2.format(b), g: qf(g), s: String(i + 2), p: String(ST[i + 1].pct), i: qf(ST[i + 1].inst) } };
      if (b > g && b <= g * 1.05) return { id: "rgUeber", sev: "info", el: "—", lage: 1, g: g, args: { b: NF2.format(b), g: qf(g), s: String(i + 2), p: String(ST[i + 1].pct), s0: String(i + 1), p0: String(ST[i].pct) } };
    }
    return null;
  };
  var fill = function (s, a) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return a && a[k] != null ? (typeof a[k] === "number" ? String(r2(a[k])) : a[k]) : m; }); };
  var today = function () { var d = new Date(); return ("0" + d.getDate()).slice(-2) + "." + ("0" + (d.getMonth() + 1)).slice(-2) + "." + d.getFullYear(); };
  var KEY = "lv-devis-tiefbau-v2";
  var LVTABS = KVE.TABS, TABS = LVTABS.concat(["hon"]), ALLTABS = TABS.concat(["plan", "parz", "par"]);

  /* Positionstexte je Sprache (FR aus LV FR, IT sobald hinterlegt) */
  window.lvT = function (k) { var m = S && S.lang === "fr" ? LV_FR : S && S.lang === "it" ? LV_IT : null; return m && m[k] && m[k].t ? m[k].t : (LV[k] ? LV[k].t : k); };
  window.lvC = function (k) { var m = S && S.lang === "fr" ? LV_FR : S && S.lang === "it" ? LV_IT : null; return m && m[k] && m[k].c ? m[k].c : (LV[k] ? LV[k].c : ""); };

  /* ---------- Datensätze ---------- */
  /* Datenmodell (Datensätze, Honorar) in model.js – gemeinsam mit dem Claude-Skill */
  var PHDEF = LVM.PHDEF, HONF = LVM.HONF, phaseList = LVM.phaseList, honCalc = LVM.honCalc;
  var mkBelag = function (mode) { return LVM.mkBelag(mode, S && S.kopf && S.kopf.belagLief); };
  var newRec = function (tab, n) { return LVM.newRec(tab, n, S && S.kopf && S.kopf.belagLief); };
  var defaults = function () { return LVM.defaults(TABS, today()); };
  function deepFill(dst, src) { if (!src || !dst) return; Object.keys(src).forEach(function (k) { if (dst[k] == null) dst[k] = JSON.parse(JSON.stringify(src[k])); else if (src[k] && typeof src[k] === "object" && !Array.isArray(src[k]) && typeof dst[k] === "object") deepFill(dst[k], src[k]); }); }   /* src[k] = null (z. B. v3d) darf nie rekursiv durchlaufen werden */
  function heal() {
    var d = defaults();
    deepFill(S, d);
    if (!S.defV) { S.defV = 1; if (S.be) { if (S.be.pct === "") S.be.pct = "1"; if (S.be.regie === "" || S.be.regie == null) S.be.regie = "3"; } ((S.recs || {}).hon || []).forEach(function (r) { if (r.h === "") r.h = "145"; if (r.nk === "") r.nk = "3"; }); }   /* Vorgaben 1 % Baustelleneinrichtung, 3 % Regie, Honorar 145 CHF/h und 3 % Nebenkosten: einmalig in leere Felder bestehender Projekte */
    if (!S.pruef || typeof S.pruef !== "object" || Array.isArray(S.pruef)) S.pruef = {};
    TABS.forEach(function (t) {
      if (!Array.isArray(S.recs[t]) || !S.recs[t].length) { S.recs[t] = [newRec(t, 1)]; S.idx[t] = 0; }
      var nr = newRec(t, 1); S.recs[t].forEach(function (r) { deepFill(r, nr); });
      if (!(S.idx[t] >= 0 && S.idx[t] < S.recs[t].length)) S.idx[t] = 0;
    });
    if (!S.karte || !Array.isArray(S.karte.lines)) S.karte = { lines: [], pts: [], sond: [], notes: [], areas: [], wl: [], geb: [] }; if (!Array.isArray(S.karte.pts)) S.karte.pts = []; if (!Array.isArray(S.karte.sond)) S.karte.sond = []; if (!Array.isArray(S.karte.notes)) S.karte.notes = []; if (!Array.isArray(S.karte.areas)) S.karte.areas = []; if (!Array.isArray(S.karte.wl)) S.karte.wl = []; if (!Array.isArray(S.karte.geb)) S.karte.geb = [];
    if (!S.plan || !Array.isArray(S.plan.lines)) S.plan = { img: "", w: 0, h: 0, cal: {}, lines: [], pts: [], sond: [], notes: [], areas: [], wl: [], geb: [] }; if (!Array.isArray(S.plan.pts)) S.plan.pts = []; if (!Array.isArray(S.plan.sond)) S.plan.sond = []; if (!Array.isArray(S.plan.notes)) S.plan.notes = []; if (!Array.isArray(S.plan.areas)) S.plan.areas = []; if (!Array.isArray(S.plan.wl)) S.plan.wl = []; if (!Array.isArray(S.plan.geb)) S.plan.geb = []; if (!S.plan.cal) S.plan.cal = {};
    if (!S.kt || typeof S.kt !== "object") S.kt = { rolle: "fuehrend", fuehrung: "" };
    if (!S.parz || typeof S.parz !== "object" || !Array.isArray(S.parz.items)) S.parz = { v: 1, stand: "", sig: "", tot: 0, bre: "", own: {}, items: [] };
    if (!Array.isArray(S.fotos)) S.fotos = []; if (!S.mb || typeof S.mb !== "object") S.mb = { u: "", text: "", aus: [], eigene: "" }; if (!Array.isArray(S.mb.aus)) S.mb.aus = [];
    if (ALLTABS.indexOf(S.tab) < 0) S.tab = "graben";
  }
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
  if (!S || S.v !== 2) S = defaults();
  heal();
  (function () { try { var q = /[?&]lang=(de|fr|it|en)\b/.exec(location.search); if (q) S.lang = q[1]; } catch (e) { } })();   /* Sprache aus der Adresse geht vor */
  var saveT, savePending = false, syncHold = false;
  /* Sichern-Erinnerung (30.11.2026): Änderungen seit der letzten JSON-Sicherung zählen (höchstens eine je 1.5 s); nach 10 Min. oder 30 Änderungen – was zuerst eintritt – Leiste
     «Jetzt sichern / Später» (Später = weitere 10 Min.). Nur mit Projektinhalt; Zustand nur in dieser Sitzung. Testhilfe: window.__LVD_SVR = { min, n } */
  var SVR = { n: 0, t0: 0, snooze: 0, last: 0, on: false }; setTimeout(function () { SVR.on = true; }, 2500);
  function svrCfg() { var c = window.__LVD_SVR || {}; return { ms: (c.min != null ? c.min : 10) * 60000, n: c.n || 30 }; }
  function svrDirty() { if (!SVR.on) return; var now = Date.now(); if (now - SVR.last < 1500) return; try { if (!hasContent()) return; } catch (e) { return; } SVR.last = now; if (!SVR.n) SVR.t0 = now; SVR.n++; svrCheck(); }
  function svrReset() { SVR.n = 0; SVR.t0 = 0; SVR.snooze = 0; var b = document.getElementById("lvSvr"); if (b) b.remove(); }
  function svrCheck() { var c = svrCfg(); if (!SVR.n || Date.now() < SVR.snooze) return; if (Date.now() - SVR.t0 >= c.ms || SVR.n >= c.n) svrShow(); }
  function svrShow() {
    var host = document.querySelector("dialog[open]") || document.body, b = document.getElementById("lvSvr"); if (b && b.parentNode !== host) { b.remove(); b = null; }
    if (!b) { b = document.createElement("div"); b.id = "lvSvr"; b.className = "lvsvr no-print"; b.setAttribute("role", "status"); host.appendChild(b);
      b.addEventListener("click", function (e) { var x = e.target.closest("[data-svr]"); if (!x) return; if (x.getAttribute("data-svr") === "now") { var sv = document.querySelector("dialog.kmlya[open] [data-k=save]"); if (sv) sv.click(); saveJson(); } else { SVR.snooze = Date.now() + svrCfg().ms; SVR.t0 = Date.now(); b.remove(); } }); }
    b.innerHTML = '<span>💾 ' + esc(fill(tt("sv_rem"), { n: SVR.n, m: Math.max(1, Math.round((Date.now() - SVR.t0) / 60000)) })) + '</span><button type="button" class="btn small" data-svr="now">' + esc(tt("sv_now")) + '</button><button type="button" class="btn ghost small" data-svr="later">' + esc(tt("sv_later")) + "</button>";
  }
  setInterval(svrCheck, 30000); window.__LVD_DIRTY = function () { svrDirty(); };
  function save() { svrDirty(); savePending = true; clearTimeout(saveT); saveT = setTimeout(function () { savePending = false; var el = document.getElementById("saveState"), ok = true;
    if (syncHold) { if (el) { el.className = "savestate no-print err"; el.textContent = tt("sy_hold"); } return; }   /* anderes Fenster hat geändert: nicht still überschreiben */
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { ok = false; }
    if (el) { var d = new Date(); el.className = "savestate no-print" + (ok ? "" : " err"); el.textContent = ok ? fill(tt("ux_saved"), { t: ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2) }) : tt("ux_saveErr"); } saveErrDlg(ok); }, 300); }
  /* Zwei Fenster/Tabs: Änderungen des anderen Fensters übernehmen (ruhig) oder bei eigener Arbeit nachfragen – nie still überschreiben */
  window.addEventListener("storage", function (ev) {
    if (ev.key !== KEY || ev.newValue == null || ev.newValue === JSON.stringify(S)) return;
    var busy = savePending || !!document.querySelector("dialog[open]");
    if (!busy) { var n; try { n = JSON.parse(ev.newValue); } catch (e) { return; } if (!n || n.v !== 2) return; var lg = S.lang, ui = S.ui, tb = S.tab, ix = S.idx; S = n; S.lang = lg; if (ui) S.ui = ui; S.tab = tb; Object.keys(ix || {}).forEach(function (t) { if (S.recs[t] && ix[t] < S.recs[t].length) S.idx[t] = ix[t]; }); heal(); applyKopf(); applyLang(); return; }   /* eigene Ansicht (Sprache, Reiter, Auswahl) bleibt */
    syncHold = true; var b = document.querySelector(".tabsync");
    if (b) return; b = document.createElement("div"); b.className = "tabsync"; b.setAttribute("role", "alert");
    b.innerHTML = "<span>" + esc(tt("sy_msg")) + '</span><span class="tsb"><button type="button" class="btn small" data-sy="load">' + esc(tt("sy_load")) + '</button><button type="button" class="btn ghost small" data-sy="keep">' + esc(tt("sy_keep")) + "</button></span>";
    b.addEventListener("click", function (e) { var t = e.target.closest("[data-sy]"); if (!t) return; if (t.dataset.sy === "load") { location.reload(); return; } syncHold = false; b.remove(); save(); });
    (function place() {   /* im obersten offenen Dialog zeigen (sonst verdeckt); schliesst er, wandert der Hinweis weiter */
      var ds = document.querySelectorAll("dialog[open]"), d = ds[ds.length - 1];
      if (!b.isConnected && !syncHold) return; (d || document.body).appendChild(b);
      if (d) d.addEventListener("close", function () { setTimeout(function () { if (syncHold) place(); }, 0); }, { once: true });
    })();
  });
  function saveErrDlg(ok) {   /* Speicherfehler auch über der Kartenerfassung zeigen (dort ist die Statuszeile verdeckt) */
    document.querySelectorAll(".kmsaveerr").forEach(function (b) { if (ok) b.remove(); }); if (ok) return;
    var dl = document.querySelector("dialog.kmdlg[open]"); if (!dl || dl.querySelector(".kmsaveerr")) return;
    var b = document.createElement("div"); b.className = "kmsaveerr"; b.setAttribute("role", "alert");
    b.innerHTML = "<span>" + esc(tt("ux_saveErr")) + '</span> <button type="button" class="btn small">' + esc(tt("btnSave")) + "</button>"; b.querySelector("button").addEventListener("click", saveJson); dl.appendChild(b);
  }
  var rec = function () { return S.recs[S.tab][S.idx[S.tab]]; };

  /* ---------- Felddefinitionen (KV-Assistent, erweitert) ---------- */
  var isBit = function (c) { return c.belag.mode === "bit"; }, isTyp = function (c) { return c.belag.mode === "bit" && c.belag.einbau === "typN"; };
  var isTypN = function (c) { return isTyp(c) && c.belag.typ !== "L"; }, isHumus = function (c) { return c.belag.mode === "humus"; };
  var isHumusAbtrag = function (c) { return isHumus(c) && c.belag.humus.art !== "rasenziegel"; }, isPfl = function (c) { return c.belag.mode === "pflaster"; };
  var BELAG_FIELDS = [
    { id: "belag.mode", t: "sel", opts: ["none", "bit", "humus", "pflaster"], struct: 1 },
    { id: "belag.d", t: "num", show: isBit }, { id: "ns", t: "num", show: isBit, hint: "hint_ns" }, { id: "belag.pak", t: "sel", opts: ["le250", "gt250"], show: isBit },
    { id: "belag.einbau", t: "sel", opts: ["dritte", "typN"], show: isBit, struct: 1 }, { id: "belag.typ", t: "sel", opts: ["N", "L"], show: isTyp, struct: 1 },
    { id: "belag.trag", t: "sel", opts: ["T16", "T22"], show: isTypN }, { id: "belag.dTrag", t: "num", show: isTyp },
    { id: "belag.deck", t: "sel", opts: function (c) { return c.belag.typ === "L" ? ["AC4L", "AC8L"] : ["AC8", "AC11"]; }, show: isTyp, struct: 1 },
    { id: "belag.deckArt", t: "sel", opts: ["hand", "masch"], show: isTypN }, { id: "belag.dDeck", t: "num", show: isTyp },
    { id: "belag.haft", t: "chk", show: isTyp }, { id: "belag.naehte", t: "chk", show: isTyp }, { id: "belag.fund", t: "sel", opts: ["0", "150", "200", "300"], show: isTyp },
    { id: "belag.humus.art", t: "sel", opts: ["abtrag", "rasenziegel"], show: isHumus, struct: 1 }, { id: "belag.humus.dOber", t: "num", show: isHumusAbtrag },
    { id: "belag.humus.hand", t: "chk", show: isHumusAbtrag }, { id: "belag.humus.ansaeen", t: "chk", show: isHumusAbtrag },
    { id: "belag.pflaster.abbruchAlt", t: "chk", show: isPfl, struct: 1 },
    { id: "belag.pflaster.abbruchArt", t: "sel", opts: ["betonstein", "platten", "natur"], show: function (c) { return isPfl(c) && c.belag.pflaster.abbruchAlt; } },
    { id: "belag.pflaster.material", t: "sel", opts: ["betonverbund", "beton", "natur"], show: isPfl, struct: 1 },
    { id: "belag.pflaster.dicke", t: "sel", opts: function (c) { return c.belag.pflaster.material === "betonverbund" ? ["60", "80"] : ["40", "50"]; }, show: isPfl },
    { id: "belag.pflaster.fund", t: "sel", opts: ["0", "150", "200", "300"], show: isPfl }, { id: "belag.pflaster.randNeu", t: "chk", show: isPfl, struct: 1 },
    { id: "belag.pflaster.randMat", t: "sel", opts: ["gneis", "granit"], show: function (c) { return isPfl(c) && c.belag.pflaster.randNeu; } },
    { id: "belag.pflaster.randTyp", t: "sel", opts: ["8/11", "11/13"], show: function (c) { return isPfl(c) && c.belag.pflaster.randNeu; } },
    { id: "belag.pflaster.randLaenge", t: "num", show: function (c) { return isPfl(c) && c.belag.pflaster.randNeu; } },
    { id: "belag.pflaster.randAbbruch", t: "chk", show: function (c) { return isPfl(c) && c.belag.pflaster.randNeu; } }];
  var VERF_FIELDS = [{ id: "verf", t: "sel", opts: ["aushub", "kies045", "kies016", "betonkies"], hint: "hint_verf" }, { id: "einfHand", t: "chk" }];
  var ERSCH_FIELDS = [{ id: "mods.ersch", t: "chip" },
    { id: "ersch.klasse", t: "sel", opts: ["keine", "5", "6", "7"], show: function (c) { return c.mods.ersch; } },
    { id: "ersch.verf", t: "sel", opts: ["keine", "gefroren", "stein"], show: function (c) { return c.mods.ersch; } },
    { id: "ersch.hind", t: "sel", opts: ["keine", "findling", "fundUnbew", "fundBew"], show: function (c) { return c.mods.ersch; }, struct: 1 },
    { id: "ersch.hindVol", t: "num", show: function (c) { return c.mods.ersch && c.ersch.hind !== "keine"; } }];
  var PIT_FIELDS = [{ id: "arbeit", t: "sel", opts: ["0.30", "0.50", "0.75"] }, { id: "hand", t: "sel", opts: ["normal", "eng", "sehr_eng"] }, { id: "direkt", t: "chk", hint: "hint_direkt" }];
  var isLaengs = function (c) { return c.rohrSystem === "laengs"; }, isBlock = function (c) { return c.rohrSystem === "block"; }, isStd = function (c) { return c.rohrSystem === "k55"; };
  var notBlock = function (c) { return c.rohrSystem !== "block"; };
  var withShow = function (list, fn) { return list.map(function (f) { return Object.assign({}, f, { show: function (c) { return fn(c) && (f.show ? f.show(c) : true); }, _w: [fn, f.show] }); }); };
  function locOf(c) { return LOCS.filter(function (l) { return l.id === c.einbauort; })[0]; }
  function kindOf(c) { var s = KVE.SCHACHT[c.typ]; return s ? s.kind : null; }
  var notDeckel = function (c) { return c.modus !== "deckel" && c.modus !== "anschluss"; }, isNeu = function (c) { return c.modus === "neu"; }, isAns = function (c) { return c.modus === "anschluss"; };
  var shapeFree = function (c) { var k = kindOf(c); return notDeckel(c) && k !== "KS" && !(k === "PLS" && isNeu(c)); };
  var curShape = function (c) { return kindOf(c) === "KS" ? "rund" : c.shape; };
  var COVERS = Object.keys(LV).filter(function (k) { return k.indexOf("151/632.1") === 0; }).sort();
  var F = {
    graben: [{ sec: "s_graben" }, { id: "name", t: "text" }, { id: "L", t: "num" }, { t: "trasse" }, { id: "bau", t: "sel", opts: ["proj", "allein", "koop"], hint: "hint_bau", struct: 1 }, { t: "ktBlock" }, { id: "schutzL", t: "num" }, { id: "T", t: "num" },
      { id: "bmode", t: "sel", opts: ["min60", "begangen", "nicht_begangen", "manuell"], struct: 1, hint: "hint_breite" },
      { id: "aussen", t: "num", show: function (c) { return c.bmode === "begangen" || c.bmode === "nicht_begangen"; } },
      { id: "bman", t: "num", show: function (c) { return c.bmode === "manuell"; } },
      { id: "aushubArt", t: "sel", opts: ["normal", "saug"], struct: 1 }, { id: "saugH", t: "num", show: function (c) { return c.aushubArt === "saug"; } },
      { id: "hand", t: "sel", opts: ["normal", "eng", "sehr_eng"], show: function (c) { return c.aushubArt !== "saug"; } },
      { id: "gesp", t: "chk", struct: 1 }, { id: "wand", t: "sel", opts: ["senk", "b21", "b11"], hint: "hint_wand", show: function (c) { return !c.gesp && !c.roh; } }, { id: "direkt", t: "chk", hint: "hint_direkt" }
    ].concat(ERSCH_FIELDS, [
      { sec: "s_rohr" }, { id: "rohrSystem", t: "sel", opts: ["k55", "laengs", "block"], struct: 1, hint: "hint_rohrSystem" },
      { id: "dn", t: "sel", opts: ["55", "100", "120", "150"], show: isStd }, { id: "len", t: "sel", opts: ["5", "10"], show: isStd }, { id: "n", t: "num", show: isStd },
      { id: "muffenMode", t: "sel", opts: ["auto", "manuell"], struct: 1, show: isStd, hint: "hint_muffen" },
      { id: "muffenN", t: "num", show: function (c) { return isStd(c) && c.muffenMode === "manuell"; } },
      { id: "b90", t: "num", show: isStd }, { id: "b45", t: "num", show: isStd }, { id: "schneiden", t: "num", show: isStd },
      { id: "dn2", t: "sel", opts: ["100", "120", "150"], show: isLaengs }, { id: "n2", t: "num", show: isLaengs },
      { id: "blist", t: "blockList", show: isBlock, struct: 1 }, { id: "block.breite", t: "num", show: isBlock, hint: "hint_block" }, { id: "block.hoehe", t: "num", show: isBlock },
      { id: "warnband", t: "chk" }, { id: "kalib", t: "chk" }, { id: "einzug", t: "sel", opts: ["keine", "schnur", "draht"], show: function (c) { return !isBlock(c); } }, { t: "zub" },
      { id: "azlist", t: "abzwList", show: isLaengs },
      { sec: "s_zone" }, { id: "umhType", t: "sel", opts: ["kies", "beton"], struct: 1, show: notBlock },
      { id: "umhMat", t: "sel", opts: ["betonkies", "sand", "kies48"], show: function (c) { return notBlock(c) && c.umhType === "kies"; } },
      { id: "umhMode", t: "sel", opts: ["auto", "manuell"], struct: 1, show: notBlock },
      { id: "bett", t: "num", half: 1, show: function (c) { return notBlock(c) && c.umhMode !== "manuell"; } },
      { id: "umh", t: "num", half: 1, hint: "hint_umhAuto", show: function (c) { return notBlock(c) && c.umhMode !== "manuell"; } },
      { id: "umhArea", t: "num", hint: "hint_umh", show: function (c) { return notBlock(c) && c.umhMode === "manuell"; } }
    ], VERF_FIELDS, [{ sec: "s_belag" }, { id: "belag.mode", t: "sel", opts: ["none", "bit", "humus", "pflaster"], struct: 1 },
      { id: "Lb", t: "num", show: function (c) { return c.belag.mode !== "none"; } }], BELAG_FIELDS.slice(1), [
      { sec: "s_zus" }, { id: "uF", t: "num", half: 1 }, { id: "uP", t: "num", half: 1 }, { id: "uL", t: "num", half: 1 },
      { id: "aB", t: "num", half: 1 }, { id: "aW", t: "num", half: 1 }, { id: "aS", t: "num", half: 1 }, { id: "aR", t: "num", half: 1 },
      { sec: "s_fremd" }, { id: "mods.fremd", t: "chip" },
      { id: "kreuz.on", t: "chk", show: function (c) { return c.mods.fremd; }, struct: 1 },
      { id: "kreuz.richtung", t: "sel", opts: ["laengs", "quer"], show: function (c) { return c.mods.fremd && c.kreuz.on; } },
      { id: "kreuz.n", t: "num", show: function (c) { return c.mods.fremd && c.kreuz.on; } }, { id: "kreuz.len", t: "num", show: function (c) { return c.mods.fremd && c.kreuz.on; } },
      { id: "kreuzL.on", t: "chk", show: function (c) { return c.mods.fremd; }, struct: 1 },   /* Längsführung (30.12.2026), zusätzlich zur Kreuzung */
      { id: "kreuzL.n", t: "num", show: function (c) { return c.mods.fremd && c.kreuzL && c.kreuzL.on; } }, { id: "kreuzL.len", t: "num", show: function (c) { return c.mods.fremd && c.kreuzL && c.kreuzL.on; } },
      { id: "zores.on", t: "chk", show: function (c) { return c.mods.fremd; }, struct: 1 },
      { id: "zores.zustand", t: "sel", opts: ["abrechen", "betrieb", "nicht"], show: function (c) { return c.mods.fremd && c.zores.on; } },
      { id: "zores.len", t: "num", show: function (c) { return c.mods.fremd && c.zores.on; } },
      { id: "mods.boesch", t: "chip" }, { id: "boeschung.flaeche", t: "num", show: function (c) { return c.mods.boesch; } }, { id: "boeschung.geneigt", t: "chk", show: function (c) { return c.mods.boesch; } }]),
    schacht: [{ sec: "s_schacht" }, { id: "name", t: "text" }, { t: "trasse" }, { id: "bau", t: "sel", opts: ["proj", "allein", "koop"], hint: "hint_bau" }, { id: "modus", t: "sel", opts: ["neu", "ersatz", "deckel", "anschluss"], struct: 1 },
      { id: "deckelRichtung", t: "sel", opts: ["hoeher", "tiefer"], show: function (c) { return c.modus === "deckel"; } },
      { id: "deckelFormat", t: "sel", opts: ["rund", "rechteckig"], show: function (c) { return c.modus === "deckel"; } },
      { id: "deckelN", t: "num", show: function (c) { return c.modus === "deckel"; } },
      { id: "grube", t: "chk", show: function (c) { return c.modus === "deckel" || c.modus === "anschluss"; }, hint: "hint_grube" },
      { id: "dkL", t: "num", half: 1, show: function (c) { return c.modus === "deckel" && c.grube === true; } }, { id: "dkB", t: "num", half: 1, show: function (c) { return c.modus === "deckel" && c.grube === true; } }, { id: "dkT", t: "num", half: 1, show: function (c) { return c.modus === "deckel" && c.grube === true; } },
      { id: "anL", t: "num", half: 1, show: function (c) { return c.modus === "anschluss" && c.grube === true; } }, { id: "anB", t: "num", half: 1, show: function (c) { return c.modus === "anschluss" && c.grube === true; } }, { id: "anT", t: "num", half: 1, show: function (c) { return c.modus === "anschluss" && c.grube === true; } },
      { id: "roh", t: "chk", hint: "hint_rohS", show: function (c) { return c.modus !== "ersatz"; } },
      { id: "einbauort", t: "sel", opts: ["HLS", "HVS", "VS50", "VS49", "SS", "ESS", "GEH", "WIES"], hint: "hint_einbauort", struct: 1, show: notDeckel, locHint: 1 },
      { id: "typ", t: "sel", opts: ["KS80U", "KS80H", "KES100", "KES150", "KES175", "ES300", "PLS1", "PLS2", "PLS3"], hint: "hint_typ", struct: 1, show: function (c) { return c.modus !== "deckel"; } },
      { id: "n", t: "num", show: notDeckel, labKey: "f_sn" }, { id: "alt", t: "sel", opts: ["guss", "beton", "flaeche"], show: function (c) { return c.modus === "ersatz"; } }
    ].concat(withShow(PIT_FIELDS.slice(0, 2).concat([{ id: "direkt", t: "chk", hint: "hint_direkt" }]), isNeu), withShow(ERSCH_FIELDS, isNeu), [
      { sec: "s_abd", show: notDeckel },
      { id: "shape", t: "sel", opts: ["eckig", "rund"], struct: 1, show: shapeFree },
      { id: "sys", t: "sel", opts: function (c) { var l = locOf(c); return l && l.round === "dsbeton" ? ["beton", "ds", "nivo", "gross130"] : ["nivo", "ds", "gross130"]; }, struct: 1,
        show: function (c) { return notDeckel(c) && curShape(c) === "rund" && !(kindOf(c) === "PLS" && isNeu(c)); } },
      { id: "deckelFormat2", t: "sel", opts: ["90", "180"], hint: "hint_deckelFormat2", struct: 1,
        show: function (c) { var l = locOf(c); return notDeckel(c) && curShape(c) === "eckig" && l && l.cover !== "platte" && !(kindOf(c) === "PLS" && isNeu(c)); } },
      { id: "deckelSockel", t: "sel", opts: ["ohne", "mit"], struct: 1,
        show: function (c) { var l = locOf(c); return notDeckel(c) && curShape(c) === "eckig" && l && l.cover !== "platte" && !(kindOf(c) === "PLS" && isNeu(c)); } },
      { id: "rahmen", t: "cover", hint: "hint_rahmen", show: function (c) { var l = locOf(c); return notDeckel(c) && curShape(c) === "eckig" && (!l || l.cover === "platte") && !(kindOf(c) === "PLS" && isNeu(c)); } },
      { id: "deckel", t: "cover", show: function (c) { var l = locOf(c); return notDeckel(c) && curShape(c) === "eckig" && (!l || l.cover === "platte") && !(kindOf(c) === "PLS" && isNeu(c)); } },
      { id: "spare", t: "num", hint: "hint_spare", show: notDeckel },
      { id: "anschl", t: "num", show: function (c) { return isNeu(c) || isAns(c); } }, { id: "an80", t: "num", show: function (c) { return isNeu(c) || isAns(c); } }, { id: "an150", t: "num", show: function (c) { return isNeu(c) || isAns(c); } }, { id: "anDN", t: "sel", opts: ["80", "150"], show: function (c) { return isNeu(c) || isAns(c); } },
      { id: "beton", t: "num", show: isNeu }, { id: "platten", t: "num", show: isNeu },
      { sec: "s_zone", show: isNeu }].concat(withShow(VERF_FIELDS, isNeu), [{ sec: "s_belag", show: isNeu }], withShow(BELAG_FIELDS, isNeu), [
      { sec: "s_opts" }, { t: "opts" }, { sec: "s_freigabe", show: notDeckel },
      { id: "deviate", t: "chk", show: notDeckel }, { id: "reason", t: "text", show: notDeckel }, { id: "approver", t: "text", show: notDeckel }, { id: "journal", t: "chk", show: notDeckel },
      { t: "printDraw", show: notDeckel }])),
    werkloch: [{ sec: "s_wl" }, { id: "name", t: "text" }, { t: "trasse" }, { id: "bau", t: "sel", opts: ["proj", "allein", "koop"], hint: "hint_bau" }, { id: "ts", t: "num", half: 1 }, { id: "bo", t: "num", half: 1 }, { id: "sg", t: "num", half: 1 }, { id: "zs", t: "num", half: 1 },
      { sec: "s_indWL" }, { id: "iL", t: "num", half: 1 }, { id: "iB", t: "num", half: 1 }, { id: "iT", t: "num", half: 1 },
      { sec: "s_psauf" }, { id: "p0", t: "num", half: 1 }, { id: "p1", t: "num", half: 1 }, { id: "p2", t: "num", half: 1 }, { id: "p3", t: "num", half: 1 },
      { sec: "s_graben" }].concat(PIT_FIELDS, ERSCH_FIELDS, [{ sec: "s_zone" }], VERF_FIELDS, [{ sec: "s_belag" }], BELAG_FIELDS),
    fund: [{ sec: "s_fund" }, { id: "name", t: "text" }, { id: "bau", t: "sel", opts: ["proj", "allein", "koop"], hint: "hint_bau" }, { id: "vk", t: "sel", opts: [""].concat(KVE.VK) }, { id: "kvs", t: "sel", opts: [""].concat(KVE.KVS) }]
      .concat(PIT_FIELDS, ERSCH_FIELDS, [{ sec: "s_zone" }], VERF_FIELDS, [{ sec: "s_belag" }], BELAG_FIELDS),
    geb: [{ sec: "s_geb" }, { id: "name", t: "text" }, { t: "trasse" }, { id: "n", t: "num", labKey: "f_gn" }, { id: "cm", t: "num" }, { id: "abd", t: "sel", opts: ["keine", "kissen", "hauff"] }],
    belag: [{ sec: "s_wi" }, { id: "name", t: "text" }, { t: "trasse" }, { id: "indiv", t: "sel", opts: ["false", "true"], struct: 1, hint: "ksHint" },
      { id: "bk", t: "sel", opts: ["gehweg", "strasse", "kanton"], struct: 1, show: function (c) { return String(c.indiv) !== "true"; } },
      { id: "d", t: "num", show: function (c) { return String(c.indiv) !== "true"; }, rangeHint: 1 },
      { id: "B", t: "num", half: 1, show: function (c) { return String(c.indiv) !== "true"; } }, { id: "L", t: "num", half: 1, labKey: "f_Lbel", show: function (c) { return String(c.indiv) !== "true"; } },
      { id: "wi", t: "sel", opts: function (c) { return ["strasse", "kanton"].indexOf(c.bk) >= 0 ? ["A", "A1", "B", "C", "C1", "C2"] : ["A", "A1", "B"]; }, struct: 1, show: function (c) { return String(c.indiv) !== "true"; } }],
    allg: [{ sec: "s_bau" }, { id: "bau", t: "sel", opts: ["allein", "koop"], glob: 1, struct: 1, hint: "hint_bau" }, { sec: "s_vor" }, { id: "sond.m3", t: "num", glob: 1 }, { id: "sond.einfHand", t: "chk", glob: 1 }, { id: "wasser.h", t: "num", glob: 1, half: 1 }, { id: "wasser.sumpf", t: "num", glob: 1, half: 1 },
      { sec: "s_be" }, { id: "be.pct", t: "num", glob: 1, hint: "hint_bepct", beHint: 1 }, { id: "be.regie", t: "num", glob: 1, hint: "hint_regie" },
      { sec: "s_pausch" }, { id: "name", t: "text" }, { id: "km", t: "num", half: 1 }, { id: "ak", t: "num", half: 1 }],
    rohr: [{ sec: "s_rohrTab" }, { id: "name", t: "text" }, { id: "verl", t: "chk" }, { t: "rohrLists" },
      { id: "erd", t: "num", half: 1 }, { id: "warn", t: "num", half: 1 }, { id: "schnur", t: "num", half: 1 }, { id: "kal", t: "num", half: 1 }, { id: "kalDN", t: "sel", opts: ["55", "100", "120", "150"] }, { t: "zub" }],
    hon: [{ sec: "hB" }, { id: "name", t: "text" }, { id: "src", t: "sel", opts: ["lv", "man"], struct: 1, hint: "hint_hB" }, { t: "honB" },
      { sec: "s_hfak" }, { id: "n", t: "num", half: 1, labKey: "f_hn" }, { id: "r", t: "num", half: 1, labKey: "f_hr" }, { t: "honFak" }, { sec: "s_hph" }, { t: "phases" }, { id: "gl", t: "chk", labKey: "f_hgl", hint: "hint_hgl" },
      { sec: "s_hvar" }, { id: "h", t: "num", half: 1, labKey: "f_hh" }, { id: "nk", t: "num", half: 1, labKey: "f_hnk" }, { t: "honVarHint" }, { t: "honRes" }]
  };

  /* ---------- Zugriff ---------- */
  function getv(o, p) { return p.split(".").reduce(function (a, k) { return a == null ? a : a[k]; }, o); }
  function setv(o, p, v) { var a = p.split("."), l = a.pop(); var t = a.reduce(function (x, k) { if (x[k] == null) x[k] = {}; return x[k]; }, o); t[l] = v; }
  function optLabel(id, v) {
    var last = id.split(".").pop();
    if (id === "einbauort") { var l = LOCS.filter(function (x) { return x.id === v; })[0]; if (l) return (l.n[S.lang] || l.n.de) + (l.speed !== "—" ? "  ·  " + l.speed : ""); }
    if ((id === "vk" || id === "kvs") && v === "") return tt("o_none");
    var key = "o_" + last + "_" + v, d = T[S.lang] || T.de;
    return d[key] != null ? d[key] : (T.de[key] != null ? T.de[key] : v);
  }

  /* ---------- Auswahlkacheln statt Dropdown ----------
     "tile": wichtige Entscheidungen als Kacheln mit Kurztext; "seg": kurze Werte als Knopfreihe.
     Technisch Optionsfelder (radio) – Tastatur (Pfeiltasten) und Screenreader wie gewohnt. */
  var TILES = { modus: 1, einbauort: 1, typ: 1, shape: 1, sys: 1, deckelFormat2: 1, deckelSockel: 1, alt: 1, deckelRichtung: 1, deckelFormat: 1,
    bmode: 1, aushubArt: 1, hand: 1, rohrSystem: 1, umhType: 1, umhMat: 1, umhMode: 1, verf: 1, einzug: 1, muffenMode: 1, "belag.mode": 1, "belag.einbau": 1, "belag.typ": 1, "belag.pak": 1,
    "belag.trag": 1, "belag.deck": 1, "belag.deckArt": 1, "belag.humus.art": 1, "belag.pflaster.material": 1, "belag.pflaster.abbruchArt": 1, bk: 1, wi: 1, abd: 1, src: 1, indiv: 1,
    "zores.zustand": 1, "kreuz.richtung": 1 };
  function tileMode(id, opts) {
    if (TILES[id]) return "tile";
    if (opts.length <= 5 && opts.every(function (o) { return String(o[1]).length <= 14; })) return "seg";
    return "";
  }
  function splitLab(s) {   /* «Titel (Zusatz)», «Titel · Zusatz», «A – Text», «X: Y» → [Titel, Zusatz] */
    s = String(s); var m;
    if ((m = s.match(/^(.*?)\s+·\s+(.*)$/))) return [m[1], m[2]];
    if ((m = s.match(/^([^–]{1,4})\s+–\s+(.*)$/))) return [m[1], m[2]];
    if ((m = s.match(/^(.*?)\s*\((.*)\)$/))) return [m[1], m[2]];
    if ((m = s.match(/^(.{3,40}?):\s+(.*)$/))) return [m[1], m[2]];
    return [s, ""];
  }
  function typStatus(cfg, typ) {   /* wie Bewertung der Schachtauswahl: ok / amber / stop für den gewählten Einbauort */
    var loc = locOf(cfg), S0 = KVE.SCHACHT[typ]; if (!loc || !S0 || cfg.modus === "deckel") return "";
    var shaft = S0.kind === "KS" ? "KS" : S0.kind, sz = KVE.sizeOf ? KVE.sizeOf(typ) : null, lv = "ok";
    var up = function (l) { var o = { ok: 0, amber: 1, stop: 2 }; if (o[l] > o[lv]) lv = l; };
    if (cfg.modus === "ersatz") { if (shaft === "PLS") up("amber"); return lv; }
    if (loc.shafts === "none") return "none";
    if (loc.shafts === "avoid" && (shaft === "ES" || shaft === "KES")) up("amber");
    var st = sz ? sz.std[loc.group] : "stop"; if (st === "stop") up("stop"); else if (st === "amber") up("amber");
    if (shaft === "KS" && loc.group === "fast") return "none";
    return lv;
  }
  function tilesEl(wrap, lab, idn, f, cfg, opts, val, mode) {
    wrap.classList.add(mode === "tile" ? "tilefield" : "segfield");
    var leg = document.createElement("span"); leg.className = "lab"; leg.id = idn + "_l"; leg.textContent = lab.textContent; wrap.appendChild(leg);
    var g = document.createElement("div"); g.className = mode === "tile" ? "tiles" : "sgs"; g.setAttribute("role", "radiogroup"); g.setAttribute("aria-labelledby", leg.id);
    opts.forEach(function (o, i) {
      var l = document.createElement("label"), r = document.createElement("input"), on = String(o[0]) === val;
      r.type = "radio"; r.name = idn; r.value = o[0]; r.checked = on; if (i === 0) r.id = idn;
      l.className = (mode === "tile" ? "tile" : "sg") + (on ? " on" : "");
      l.appendChild(r);
      var p = mode === "tile" ? splitLab(o[1]) : [o[1], ""], tt1 = document.createElement("span"); tt1.className = "tt"; tt1.textContent = p[0]; l.appendChild(tt1);
      if (p[1]) { var ts = document.createElement("span"); ts.className = "ts"; ts.textContent = p[1]; l.appendChild(ts); }
      if (f.id === "typ") { var s = typStatus(cfg, o[0]); if (s) { var b = document.createElement("span"); b.className = "tst " + s; b.textContent = tt("ux_t_" + s); l.appendChild(b); } }
      r.addEventListener("change", function () { if (!r.checked) return; g.querySelectorAll("label").forEach(function (x) { x.classList.toggle("on", x.contains(r)); }); setv(cfg, f.id, o[0]); onChange(f, cfg); });
      g.appendChild(l);
    });
    wrap.appendChild(g);
  }

  /* ---------- Formular ---------- */
  function fieldEl(cfg, f) {
    var wrap = document.createElement("div"); wrap.className = "field" + (f.half ? " half" : "");
    var idn = "f_" + S.tab + "_" + f.id.replace(/\./g, "_");
    var labKey = f.labKey || ("f_" + f.id.replace(/\./g, "_"));
    var lab = document.createElement("label"); lab.setAttribute("for", idn); lab.textContent = tt(labKey);
    var val = getv(cfg, f.id), ctl;
    if (f.t === "chip") {
      wrap.className = "chipfield";
      ctl = document.createElement("button"); ctl.type = "button"; ctl.id = idn; ctl.className = "chip" + (val ? " on" : "");
      ctl.setAttribute("aria-pressed", val ? "true" : "false"); ctl.textContent = (val ? "✓ " : "+ ") + tt(labKey);
      ctl.addEventListener("click", function () { setv(cfg, f.id, !val); onChange(Object.assign({}, f, { struct: 1 }), cfg); });
      wrap.appendChild(ctl); return wrap;
    }
    if (f.t === "chk") {
      wrap.className = "check";
      ctl = document.createElement("input"); ctl.type = "checkbox"; ctl.id = idn; ctl.checked = !!val;
      ctl.addEventListener("change", function () {
        var top = f.id.split(".")[0];   /* ältere Datensätze ohne später ergänzte Gruppe (z. B. kreuzL): Vorgabe übernehmen, damit Anzahl/Länge gefüllt sind */
        if (f.id.indexOf(".") > 0 && cfg[top] == null) { var dv = newRec(S.tab, 1)[top]; if (dv && typeof dv === "object") cfg[top] = JSON.parse(JSON.stringify(dv)); }
        setv(cfg, f.id, ctl.checked); onChange(f, cfg); });
      wrap.appendChild(ctl); wrap.appendChild(lab);
    } else if (f.t === "sel" || f.t === "cover") {
      ctl = document.createElement("select"); ctl.id = idn;
      var opts = [];
      if (f.t === "cover") { opts.push(["", tt("o_none")]); COVERS.forEach(function (k) { opts.push([k, k.replace("151/", "") + "  " + lvT(k).slice(0, 90) + "  (" + chf(LV[k].ep) + ")"]); }); }
      else { var ol = typeof f.opts === "function" ? f.opts(cfg) : f.opts; ol.forEach(function (v) { opts.push([v, optLabel(f.id, v)]); }); }
      opts.forEach(function (o) { var op = document.createElement("option"); op.value = o[0]; op.textContent = o[1]; if (String(val) === o[0]) op.selected = true; ctl.appendChild(op); });
      if (!opts.some(function (o) { return String(val) === o[0]; }) && opts.length) { setv(cfg, f.id, opts[0][0]); val = opts[0][0]; }
      var tm = f.t === "sel" ? tileMode(f.id, opts) : "";
      if (tm) { tilesEl(wrap, lab, idn, f, cfg, opts, String(val), tm); }
      else {
        ctl.addEventListener("change", function () { setv(cfg, f.id, ctl.value); onChange(f, cfg); });
        wrap.appendChild(lab); wrap.appendChild(ctl);
      }
    } else {
      ctl = document.createElement("input"); ctl.type = "text"; ctl.id = idn; ctl.value = val == null ? "" : val;
      if (f.t === "num") { ctl.setAttribute("inputmode", "decimal"); ctl.className = "numin"; }
      ctl.addEventListener("input", function () { setv(cfg, f.id, ctl.value); if (f.id === "sond.m3") S.sond.fromMap = false; onChange(f, cfg); });
      wrap.appendChild(lab); wrap.appendChild(ctl);
    }
    if (f.hint) { var h = document.createElement("p"); h.className = "hint"; h.textContent = tt(f.hint); wrap.appendChild(h); }
    if (f.locHint) { var l = locOf(cfg); if (l) { var h2 = document.createElement("p"); h2.className = "hint"; h2.textContent = (l.h[S.lang] || l.h.de) + (l.norm !== "—" ? "  (" + l.norm + ")" : ""); wrap.appendChild(h2); } }
    if (f.beHint) { var hb = document.createElement("p"); hb.className = "hint"; hb.id = "beHint"; wrap.appendChild(hb); }
    if (f.rangeHint) { var hr = document.createElement("p"); hr.className = "hint"; var P = S.par, g = cfg.bk === "gehweg" ? [P.gehMin, P.gehMax] : cfg.bk === "strasse" ? [P.strMin, P.strMax] : [P.kanMin, P.kanMax];
      hr.textContent = g[0] + " – " + g[1] + " m"; wrap.appendChild(hr); }
    return wrap;
  }
  /* Zubehör neuer Rohre: Fehlendes melden, Verzicht nur mit ausdrücklicher Bestätigung */
  function zubRender() {
    var box = document.getElementById("zubbox"); if (!box) return; var cfg = rec(), list = KVE.zubFehlt(S.tab, cfg);
    box.innerHTML = ""; box.className = list.length ? "zubbox" + (list.some(function (z) { return !z.ok; }) ? " offen" : " ok") : "";
    if (!list.length) return;
    var h = document.createElement("p"); h.className = "zubtitle"; h.textContent = tt("ux_zubTitle"); box.appendChild(h);
    list.forEach(function (z) {
      var row = document.createElement("label"); row.className = "check zubrow" + (z.ok ? " ok" : "");
      var c = document.createElement("input"); c.type = "checkbox"; c.checked = z.ok;
      c.addEventListener("change", function () { cfg.zubV = cfg.zubV || {}; cfg.zubV[z.k] = c.checked; save(); zubRender(); scheduleResult(); });
      var s = document.createElement("span"); s.innerHTML = "<b>" + esc(tt("ux_zub_" + z.k)) + "</b> – " + esc(tt("ux_zubConfirm"));
      row.appendChild(c); row.appendChild(s); box.appendChild(row);
    });
  }
  function aussenReq() {   /* leer = Aussenmass wird aus den Rohren abgeleitet; Wert als Platzhalter zeigen */
    var el = document.getElementById("f_graben_aussen"); if (!el) return;
    var m = document.getElementById("f_graben_aussen_req"), gb = KVE.grabenBreite(rec()), leer = !(num(el.value, 0) > 0);
    el.placeholder = leer && gb.abgel ? tt(gb.src === "block" ? "ux_aussenBlock" : "ux_aussenAuto") + " ≈ " + qf(r2(gb.a)) : "";
    if (!m) { m = document.createElement("p"); m.className = "hint"; m.id = "f_graben_aussen_req"; el.insertAdjacentElement("afterend", m); }
    m.textContent = tt("ux_aussenReq");
  }
  function onChange(f, cfg) {
    if (S.tab === "graben") aussenReq();
    zubRender();
    if (f.id === "einbauort" && cfg) { var l = locOf(cfg); cfg.sys = l ? (l.round === "dsbeton" ? "beton" : l.round) : "nivo"; }
    if (f.id === "typ" && cfg && kindOf(cfg) === "KS") cfg.shape = "rund";
    if (f.id === "name") updateRecLabel();
    save();
    if (f.struct) renderForm(); else refreshFig();
    scheduleResult();
  }
  var resT;
  function scheduleResult() { clearTimeout(resT); resT = setTimeout(renderResult, 120); }

  /* Anzeige: Einheiten und Zubehör-Bezeichnungen in der gewählten Sprache (Schlüssel und Rechenkern bleiben deutsch) */
  var UNITS = { fr: { St: "p", "Stück": "p", Pauschal: "forfait" }, it: { St: "pz", "Stück": "pz", Pauschal: "forfait" }, en: { St: "pcs", "Stück": "pcs", Pauschal: "lump sum" } };
  function uT(u) { var m = UNITS[S.lang]; return m && m[u] != null ? m[u] : (u == null ? "" : u); }
  var ZW = { fr: [["Abzweiger ohne LV-Position", "Dérivation hors position LV"], ["Flexibler Rohrbogen", "Coude flexible"], ["Endmuffen", "Manchons d'extrémité"], ["(Lieferung ohne LV)", "(fourniture hors LV)"], ["Halbschalenabzweiger", "Dérivation demi-coquille"], ["Doppelsteckmuffen", "Manchons doubles"], ["Reparaturmuffen", "Manchons de réparation"], ["Verbindungsstück", "Raccord"], [" Ausgängen", " sorties"], [" mit ", " avec "], [" auf ", " sur "]],
    it: [["Abzweiger ohne LV-Position", "Derivazione senza posizione LV"], ["Flexibler Rohrbogen", "Curva flessibile"], ["Endmuffen", "Manicotti terminali"], ["(Lieferung ohne LV)", "(fornitura fuori LV)"], ["Halbschalenabzweiger", "Derivazione a semiguscio"], ["Doppelsteckmuffen", "Manicotti doppi"], ["Reparaturmuffen", "Manicotti di riparazione"], ["Verbindungsstück", "Raccordo"], [" Ausgängen", " uscite"], [" mit ", " con "], [" auf ", " su "]],
    en: [["Abzweiger ohne LV-Position", "Branch without LV item"], ["Flexibler Rohrbogen", "Flexible bend"], ["Endmuffen", "End sockets"], ["(Lieferung ohne LV)", "(supply not in LV)"], ["Halbschalenabzweiger", "Half-shell branch"], ["Doppelsteckmuffen", "Double socket couplings"], ["Reparaturmuffen", "Repair couplings"], ["Verbindungsstück", "Connector"], [" Ausgängen", " outlets"], [" mit ", " with "], [" auf ", " onto "]] };
  function zT(k) { var r = String(k); (ZW[S.lang] || []).forEach(function (w) { r = r.split(w[0]).join(w[1]); }); return r; }
  function listEl(cfg, key, cat, labKey, unit) {
    var wrap = document.createElement("div"); wrap.className = "sublist";
    var lab = document.createElement("p"); lab.className = "sublab"; lab.textContent = tt(labKey); wrap.appendChild(lab);
    cfg[key].forEach(function (row, i) {
      var r = document.createElement("div"); r.className = "subrow";
      var s = document.createElement("select"); s.style.flex = "1"; s.setAttribute("aria-label", tt(labKey));
      [["", tt("sel")]].concat(Object.keys(cat).map(function (k) { return [k, zT(k) + (cat[k].l ? "" : " ⚠")]; })).forEach(function (o) { var op = document.createElement("option"); op.value = o[0]; op.textContent = o[1]; if (row.typ === o[0]) op.selected = true; s.appendChild(op); });
      s.addEventListener("change", function () { row.typ = s.value; save(); refreshFig(); zubRender(); scheduleResult(); });
      var q = document.createElement("input"); q.type = "text"; q.inputMode = "decimal"; q.value = row.q; q.style.width = "70px"; q.setAttribute("aria-label", unit);
      q.addEventListener("input", function () { row.q = q.value; save(); refreshFig(); zubRender(); scheduleResult(); });
      var del = document.createElement("button"); del.type = "button"; del.className = "x"; del.textContent = "×"; del.setAttribute("aria-label", tt("del"));
      del.onclick = function () { cfg[key].splice(i, 1); save(); renderForm(); scheduleResult(); };
      r.appendChild(s); r.appendChild(q); r.appendChild(del); wrap.appendChild(r);
    });
    var add = document.createElement("button"); add.type = "button"; add.className = "btn ghost small"; add.textContent = tt("addRow");
    add.onclick = function () { cfg[key].push({ typ: "", q: "" }); save(); renderForm(); };
    wrap.appendChild(add);
    return wrap;
  }
  function blockListEl(cfg) {
    var wrap = document.createElement("div"); wrap.className = "sublist";
    var lab = document.createElement("p"); lab.className = "sublab"; lab.textContent = tt("f_blist"); wrap.appendChild(lab);
    cfg.bloecke.forEach(function (bl, i) {
      var row = document.createElement("div"); row.className = "subrow";
      var sel = function (prop, opts, w) { var s = document.createElement("select"); s.style.width = w || "auto";
        opts.forEach(function (o) { var op = document.createElement("option"); op.value = o[0]; op.textContent = o[1]; if (String(bl[prop]) === o[0]) op.selected = true; s.appendChild(op); });
        s.addEventListener("change", function () { bl[prop] = s.value; save(); refreshFig(); scheduleResult(); }); return s; };
      var n = document.createElement("input"); n.type = "text"; n.inputMode = "decimal"; n.value = bl.n; n.style.width = "48px";
      n.addEventListener("input", function () { bl.n = n.value; save(); refreshFig(); scheduleResult(); });
      row.appendChild(sel("dn", [["55", "DN 55"], ["100", "DN 100"], ["120", "DN 120 ⚠"], ["150", "DN 150 ⚠"]], "90px")); row.appendChild(n);
      row.appendChild(sel("lagen", [["1", tt("o_lagen_1")], ["2", tt("o_lagen_2")], ["m", tt("o_lagen_m")]], "110px"));
      var del = document.createElement("button"); del.type = "button"; del.className = "x"; del.textContent = "×"; del.setAttribute("aria-label", tt("del"));
      del.onclick = function () { cfg.bloecke.splice(i, 1); save(); renderForm(); scheduleResult(); };
      row.appendChild(del); wrap.appendChild(row);
    });
    var add = document.createElement("button"); add.type = "button"; add.className = "btn ghost small"; add.textContent = tt("fr_addBlock");
    add.onclick = function () { cfg.bloecke.push({ dn: "55", n: "1", lagen: "1", len: "10" }); save(); renderForm(); scheduleResult(); };
    wrap.appendChild(add);
    var hint = document.createElement("p"); hint.className = "hint"; hint.textContent = tt("hint_block2"); wrap.appendChild(hint);
    return wrap;
  }
  var ABZW_OPTS = ["tstueck8", "tstueck4", "abzwK55", "abzwK100", "abzwKk4", "abzwKk8", "verbind4"];
  function abzwListEl(cfg) {
    var wrap = document.createElement("div"); wrap.className = "sublist";
    var lab = document.createElement("p"); lab.className = "sublab"; lab.textContent = tt("f_azlist"); wrap.appendChild(lab);
    cfg.abzweiger.forEach(function (a, i) {
      var row = document.createElement("div"); row.className = "subrow";
      var s = document.createElement("select"); s.style.flex = "1";
      ABZW_OPTS.forEach(function (o) { var op = document.createElement("option"); op.value = o; op.textContent = tt("o_abzw_" + o); if (a.art === o) op.selected = true; s.appendChild(op); });
      s.addEventListener("change", function () { a.art = s.value; save(); scheduleResult(); });
      var n = document.createElement("input"); n.type = "text"; n.inputMode = "decimal"; n.value = a.n; n.style.width = "48px";
      n.addEventListener("input", function () { a.n = n.value; save(); scheduleResult(); });
      var del = document.createElement("button"); del.type = "button"; del.className = "x"; del.textContent = "×";
      del.onclick = function () { cfg.abzweiger.splice(i, 1); save(); renderForm(); scheduleResult(); };
      row.appendChild(s); row.appendChild(n); row.appendChild(del); wrap.appendChild(row);
    });
    var add = document.createElement("button"); add.type = "button"; add.className = "btn ghost small"; add.textContent = tt("fr_addAbzw");
    add.onclick = function () { cfg.abzweiger.push({ art: "abzwK55", n: "1" }); save(); renderForm(); scheduleResult(); };
    wrap.appendChild(add); return wrap;
  }
  function optsEl(cfg) {
    var wrap = document.createElement("div"); wrap.className = "optgrid";
    OPTS.forEach(function (o) {
      if (["abbrGuss", "abbrBeton", "abbrFlaeche", "nivrollHoch", "ansch80", "ansch150"].indexOf(o.id) >= 0) return;
      var d = document.createElement("div"); d.className = "field half";
      var l = document.createElement("label"); l.textContent = (o.n[S.lang] || o.n.de); l.title = o.npk + "/" + o.pos;
      var sm = document.createElement("span"); sm.className = "ctx"; sm.textContent = o.npk + "/" + o.pos + " · " + chf(o.ep) + " / " + o.unit;
      var i = document.createElement("input"); i.type = "text"; i.inputMode = "decimal"; i.value = (cfg.opts || {})[o.id] || ""; i.className = "numin"; i.id = "opt_" + o.id; l.htmlFor = i.id;
      i.addEventListener("input", function () { cfg.opts = cfg.opts || {}; cfg.opts[o.id] = i.value; save(); scheduleResult(); });
      d.appendChild(l); d.appendChild(sm); d.appendChild(i); wrap.appendChild(d);
    });
    return wrap;
  }
  function phasesEl(cfg) {
    var wrap = document.createElement("div"); wrap.className = "phs"; var L = ["de", "fr", "it", "en"].indexOf(S.lang);
    phaseList(cfg).forEach(function (p) {
      var c = document.createElement("input"); c.type = "checkbox"; c.checked = p.on; c.id = "ph_" + p.k;
      c.addEventListener("change", function () { cfg.ph = phaseList(cfg).map(function (x) { return { k: x.k, on: x.k === p.k ? c.checked : x.on }; }); save(); refreshHon(); scheduleResult(); });
      var b = document.createElement("label"); b.htmlFor = c.id; b.className = "phk"; b.textContent = p.k;   /* ganze Zeile anklickbar */
      var s = document.createElement("label"); s.htmlFor = c.id; s.textContent = p.lab[L] || p.lab[0];
      var q = document.createElement("span"); q.className = "num"; q.textContent = qf(p.q) + " %";
      wrap.appendChild(c); wrap.appendChild(b); wrap.appendChild(s); wrap.appendChild(q);
    });
    var sum = document.createElement("p"); sum.className = "phsum"; sum.id = "qsum"; wrap.appendChild(sum);
    return wrap;
  }
  function honFakEl() { var d = document.createElement("div"); d.id = "honfak"; d.innerHTML = honFakHtml(); return d; }
  function honFakHtml() { /* Erklärung zu n und r; Z1, Z2, i, s sind fest hinterlegt und nicht sichtbar */
    var r = rec(), n = num(r.n, 1), rr = num(r.r, 1), w = [];
    if (n < 0.8 || n > 1.2) w.push(tt("w_hnRange")); if (rr < 0.75 || rr > 1.25) w.push(tt("w_hrRange"));
    return '<p class="hint"><b>n</b> – ' + esc(tt("hx_n")) + '</p><p class="hint"><b>r</b> – ' + esc(tt("hx_r")) + "</p>" +
      (w.length ? '<p class="hint" style="color:var(--amber);font-weight:600">⚠ ' + w.map(esc).join(" ") + "</p>" : "") + '<p class="hint">' + esc(tt("hx_formula")) + "</p>";
  }
  var lastOut = null;
  function lvNetto() { return (lastOut || KVE.calc(S, LV)).sum.netto; }
  function honResHtml(r) {
    var h = honCalc(r, lvNetto()), mw = h.ok ? r2(h.net * num(S.mwst, 8.1) / 100) : 0;
    if (!h.ok) return '<p class="hint">⚠ ' + esc(tt(h.noH ? "w_honH" : "w_hon")) + "</p>";
    return '<table class="cost hres"><tbody><tr><td>B</td><td class="num">CHF ' + chf(h.B) + "</td></tr><tr><td>p (Grundfaktor)</td><td class=\"num\">" + h.p.toFixed(4) + " %</td></tr>" +
      "<tr><td>q</td><td class=\"num\">" + qf(h.q) + " %</td></tr><tr><td>" + esc(tt("hTm")) + '</td><td class="num">' + qf(h.Tm) + " h</td></tr>" +
      "<tr><td>" + esc(tt("hHon")) + " (" + qf(h.Tp) + " h × " + chf(num(r.h)) + ')</td><td class="num">CHF ' + chf(h.H) + "</td></tr>" +
      (h.NK ? "<tr><td>" + esc(tt("hNk")) + '</td><td class="num">CHF ' + chf(h.NK) + "</td></tr>" : "") +
      '<tr class="sub"><td>' + esc(tt("hTot")) + '</td><td class="num">CHF ' + chf(h.net) + "</td></tr><tr><td>" + esc(mwLab(num(S.mwst, 8.1))) + '</td><td class="num">CHF ' + chf(mw) + "</td></tr>" +
      '<tr class="sum"><td>' + esc(tt("hTotI")) + '</td><td class="num">CHF ' + chf(r2(h.net + mw)) + "</td></tr></tbody></table>";
  }
  function refreshHon() { var hf = $("#honfak"); if (hf) hf.innerHTML = honFakHtml(); var e = $("#honres"); if (e) e.innerHTML = honResHtml(rec()); var r = rec(), q0 = phaseList(r).reduce(function (s, x) { return s + (x.on ? x.q : 0); }, 0), qe = $("#qsum");
    if (qe) qe.textContent = "q = " + qf(q0) + " %" + (r.gl ? " × 1.10 (" + tt("f_hgl").split(" (")[0] + ") = " + qf(r2(q0 * 1.1)) + " %" : ""); refreshFig(); }

  /* Weitere LV-Positionen: alle LV-Positionen, die nicht automatisch entstehen */
  var AUTO = null;
  function autoSet() {
    if (AUTO) return AUTO;
    var src = ($("#kve") || {}).textContent || "";
    AUTO = {};
    (src.match(/\d{3}\/\d{3}\.\d{3}/g) || []).forEach(function (k) { AUTO[k] = 1; });
    ["151/222", "151/223", "151/224", "151/232", "151/234"].forEach(function (b) { ["111", "121", "131", "201", "202", "301", "302", "303"].forEach(function (s) { AUTO[b + "." + s] = 1; }); });
    Object.keys(SP).forEach(function (a) { if (SP[a].posL) { AUTO["151/" + SP[a].posL] = 1; AUTO["151/" + SP[a].posV] = 1; } });
    OPTS.forEach(function (o) { if (["abbrGuss", "abbrBeton", "abbrFlaeche", "nivrollHoch", "ansch80", "ansch150"].indexOf(o.id) < 0) AUTO[o.npk + "/" + o.pos] = 1; });
    COVERS.forEach(function (k) { AUTO[k] = 1; });
    Object.keys(AUTO).forEach(function (k) { if (!LV[k]) delete AUTO[k]; });
    return AUTO;
  }
  function XT(p) {
    var c = p.slice(0, 3), u = p.slice(4, 7);
    if (c === "111") return "allg";
    if (c === "113") return u === "214" ? "graben" : "allg";
    if (c === "117") return u === "223" ? "belag" : u === "228" ? "schacht" : "graben";
    if (c === "151") { if (u === "672") return "geb"; if (u[0] === "6") return "schacht"; if (u === "471") return "graben"; if (u[0] === "4") return "rohr";
      if (["121", "122", "231", "232", "234"].indexOf(u) >= 0) return "werkloch"; return "graben"; }
    if (c === "222") return "graben";
    if (c === "223") return ["921", "926"].indexOf(u) >= 0 ? "schacht" : "belag";
    return "allg";
  }
  function xList(tab) { return Object.keys(LV).sort().filter(function (p) { return XT(p) === tab; }); }
  function xBlockEl(cfg) {
    var list = xList(S.tab); if (!list.length) return null;
    var n = Object.keys(cfg.x || {}).filter(function (p) { return num(cfg.x[p], 0) > 0; }).length;
    var d = document.createElement("details"); d.className = "opts xp"; d.open = !!S.ui.xo[S.tab];
    d.addEventListener("toggle", function () { S.ui.xo[S.tab] = d.open; save(); });
    var sm = document.createElement("summary"); sm.innerHTML = esc(tt("xT")) + ' <span class="tag">' + list.length + " " + esc(tt("xPos")) + (n ? " · " + n + " " + esc(tt("xCnt")) : "") + "</span>"; d.appendChild(sm);
    var b = document.createElement("div"); b.className = "elbody";
    var h = document.createElement("p"); h.className = "hint"; h.textContent = tt("xH"); b.appendChild(h);
    var f = document.createElement("input"); f.type = "search"; f.placeholder = tt("xSearch"); f.setAttribute("aria-label", tt("xSearch")); f.className = "xf"; b.appendChild(f);
    var g = {}; list.forEach(function (p) { var k = p.slice(0, 7); (g[k] = g[k] || []).push(p); });
    Object.keys(g).forEach(function (k) {
      var grp = document.createElement("div"); grp.className = "xg";
      var h4 = document.createElement("p"); h4.className = "sublab"; h4.textContent = k + " · " + lvC(g[k][0]).split(" › ")[0]; grp.appendChild(h4);
      g[k].forEach(function (p) {
        var row = document.createElement("div"); row.className = "xr"; row.dataset.s = (p + " " + lvT(p) + " " + lvC(p) + " " + LV[p].t).toLowerCase();
        var isAuto = !!autoSet()[p];
        row.innerHTML = '<span class="art">' + esc(p) + (isAuto ? ' <span class="badge auto" title="' + esc(tt("xAutoT")) + '">auto</span>' : "") + "</span><span>" + esc(lvT(p)) + '</span><span class="num ctx">' + esc(uT(LV[p].u)) + " · " + chf(LV[p].ep) + "</span>";
        var i = document.createElement("input"); i.type = "text"; i.inputMode = "decimal"; i.value = (cfg.x || {})[p] || ""; i.className = "mini" + (i.value ? " filled" : ""); i.setAttribute("aria-label", p);
        i.addEventListener("input", function () { cfg.x = cfg.x || {}; if (num(i.value, 0) > 0) cfg.x[p] = i.value; else delete cfg.x[p]; i.classList.toggle("filled", !!i.value); save(); scheduleResult(); });
        row.appendChild(i); grp.appendChild(row);
      });
      b.appendChild(grp);
    });
    f.addEventListener("input", function () { var q = f.value.trim().toLowerCase();
      b.querySelectorAll(".xr").forEach(function (r) { r.hidden = !!q && r.dataset.s.indexOf(q) < 0; });
      b.querySelectorAll(".xg").forEach(function (gg) { gg.hidden = !gg.querySelector(".xr:not([hidden])"); }); });
    d.appendChild(b); return d;
  }
  /* Individuelle LV-Positionen (KV-Assistent: freie Positionen, EP-Änderung, Position ausserhalb LV) */
  var LVARR = null;
  function lvArr() { return LVARR || (LVARR = Object.keys(LV).sort().map(function (k) { var p = LV[k]; return { k: k, u: p.u, ep: p.ep, h: (k + " " + p.t + " " + p.c + " " + (LV_FR[k] ? LV_FR[k].t + " " + LV_FR[k].c : "") + " " + (CHAPTERS[k.split("/")[0]] || "")).toLowerCase() }; })); }
  function freeEl(cfg) {
    var d = document.createElement("details"); d.className = "opts"; d.open = !!(cfg.free && cfg.free.length) || !!S.ui.freeOpen;
    d.addEventListener("toggle", function () { S.ui.freeOpen = d.open; });
    var sm = document.createElement("summary"); sm.textContent = tt("freeT") + (cfg.free.length ? " (" + cfg.free.length + ")" : ""); d.appendChild(sm);
    var b = document.createElement("div"); b.className = "elbody";
    b.innerHTML = '<div class="field"><label>' + esc(tt("fr_search")) + '</label><input class="frQ" type="text" autocomplete="off"></div><div class="field"><select class="frSel" size="6" aria-label="LV"></select></div>' +
      '<div class="row2"><div class="field"><label>' + esc(tt("fr_qty")) + '</label><input class="frQty" type="text" inputmode="decimal" value="1"></div><div class="field"><label>' + esc(tt("fr_ep")) + '</label><input class="frEp" type="text" inputmode="decimal"></div></div>' +
      '<div class="field"><label>' + esc(tt("fr_note")) + '</label><input class="frNote" type="text"></div><div class="btns" style="margin-top:4px"><button type="button" class="btn frAdd">' + esc(tt("fr_add")) + "</button></div>" +
      '<details class="opts" style="margin-top:12px"><summary>' + esc(tt("fr_custom")) + '</summary><div class="elbody"><div class="field"><label>' + esc(tt("fr_text")) + '</label><input class="fcT" type="text"></div>' +
      '<div class="row2"><div class="field"><label>' + esc(tt("fr_unit")) + '</label><input class="fcU" type="text" value="St"></div><div class="field"><label>' + esc(tt("fr_qty")) + '</label><input class="fcQ" type="text" inputmode="decimal" value="1"></div></div>' +
      '<div class="field"><label>' + esc(tt("fr_ep")) + '</label><input class="fcE" type="text" inputmode="decimal"></div><div class="field"><label>' + esc(tt("fr_reason")) + '</label><input class="fcR" type="text"></div>' +
      '<div class="btns" style="margin-top:4px"><button type="button" class="btn ghost fcAdd">' + esc(tt("fr_addc")) + "</button></div></div></details><div class=\"frList\"></div>";
    var q = $(".frQ", b), sel = $(".frSel", b);
    function search() {
      var toks = q.value.toLowerCase().split(/\s+/).filter(Boolean); sel.innerHTML = "";
      if (!toks.length) { var o = document.createElement("option"); o.disabled = true; o.textContent = tt("fr_pick"); sel.appendChild(o); return; }
      var res = lvArr().filter(function (r) { return toks.every(function (t) { return r.h.indexOf(t) >= 0; }); }).slice(0, 80);
      if (!res.length) { var o2 = document.createElement("option"); o2.disabled = true; o2.textContent = tt("fr_none"); sel.appendChild(o2); }
      res.forEach(function (r) { var o = document.createElement("option"); o.value = r.k; o.textContent = r.k + "  " + lvT(r.k).slice(0, 80) + "  [" + r.u + "  " + chf(r.ep) + "]"; o.title = lvC(r.k); sel.appendChild(o); });
    }
    q.addEventListener("input", search); search();
    sel.addEventListener("change", function () { if (LV[sel.value]) $(".frEp", b).value = LV[sel.value].ep; });
    $(".frAdd", b).onclick = function () { if (!sel.value || !LV[sel.value]) return; cfg.free.push({ key: sel.value, qty: $(".frQty", b).value, ep: $(".frEp", b).value, note: $(".frNote", b).value }); save(); renderForm(); scheduleResult(); };
    $(".fcAdd", b).onclick = function () { if (!$(".fcT", b).value.trim()) return; cfg.free.push({ custom: true, text: $(".fcT", b).value.trim(), unit: $(".fcU", b).value || "St", qty: $(".fcQ", b).value, ep: $(".fcE", b).value, reason: $(".fcR", b).value.trim() }); save(); renderForm(); scheduleResult(); };
    var host = $(".frList", b);
    if (cfg.free.length) {
      var h = '<table><thead><tr><th>' + esc(tt("c_key")) + '</th><th class="num">' + esc(tt("c_qty")) + '</th><th class="num">' + esc(tt("c_ep")) + "</th><th></th></tr></thead><tbody>";
      cfg.free.forEach(function (f, i) {
        var nm = f.custom ? esc(f.text) : esc(f.key) + '<br><span class="ctx">' + esc(LV[f.key] ? lvT(f.key).slice(0, 60) : "") + "</span>";
        h += "<tr><td>" + nm + '</td><td class="num"><input class="mini" data-i="' + i + '" data-f="qty" value="' + esc(f.qty) + '"></td><td class="num"><input class="mini" data-i="' + i + '" data-f="ep" value="' + esc(f.ep) + '"></td><td><button type="button" class="x" data-del="' + i + '" aria-label="' + esc(tt("del")) + '">×</button></td></tr>';
      });
      host.innerHTML = h + "</tbody></table>";
      host.querySelectorAll("input.mini").forEach(function (inp) { inp.addEventListener("input", function () { cfg.free[+inp.dataset.i][inp.dataset.f] = inp.value; save(); scheduleResult(); }); });
      host.querySelectorAll("button.x").forEach(function (bt) { bt.onclick = function () { cfg.free.splice(+bt.dataset.del, 1); save(); renderForm(); scheduleResult(); }; });
    }
    d.appendChild(b); return d;
  }

  function figHtml() {
    if (S.tab === "hon") return honFig(rec());
    if (S.tab === "par" || S.tab === "plan" || S.tab === "parz") return "";
    return FIG.html(S.tab, rec(), S, tt);
  }
  function honFig(r) {
    var h = honCalc(r, lvNetto()), ph = phaseList(r), x = 20, o = "";
    ph.forEach(function (p) { var w = p.q / 107 * 720;
      o += '<rect x="' + x + '" y="40" width="' + w + '" height="40" fill="' + (p.on ? "var(--navy)" : "var(--rule-strong)") + '" stroke="#fff" stroke-width="2"/>' + (w > 24 ? '<text x="' + (x + w / 2) + '" y="65" class="sl sb" text-anchor="middle" style="fill:#fff">' + p.k + "</text>" : "") + (w > 30 ? FIG.tx(x + w / 2, 98, qf(p.q) + " %", "sm", "middle") : ""); x += w; });
    o += FIG.tx(20, 24, tt("s_hph"), "sl sb");
    o += h.ok ? FIG.tx(20, 134, "Tm = " + qf(Math.round(h.B)) + " × " + h.p.toFixed(4) + "/100 × " + qf(num(r.n, 1)) + " × " + qf(h.q) + "/100 × " + qf(num(r.r, 1)) + " = " + qf(h.Tm) + " h", "sl") +
      FIG.tx(20, 160, tt("hHon") + " = " + qf(h.Tp) + " h × CHF " + chf(num(r.h)) + " = CHF " + chf(h.H), "sl sb") : FIG.tx(20, 140, "⚠ " + tt(h.noH ? "w_honH" : "w_hon"), "sl");
    return FIG.svg(760, 180, o, tt("ht_hon"));
  }
  function refreshFig() { var e = $("#figsvg"); if (e) { var h = figHtml(); e.innerHTML = h; e.parentNode.hidden = !h; } var be = $("#beHint"); if (be) be.textContent = beHintText(); }
  function beHintText() { var pct = num(S.be.pct, 0), o = lastOut; if (!(pct > 0) || !o) return tt("hint_bepct"); return "113/111.002 – " + tt("beBasis") + " CHF " + chf(o.beBase) + " × " + pct + " % = CHF " + chf(r2(o.beBase * pct / 100)); }

  function renderTabs() {
    var out = lastOut, cnt = {};
    if (out) out.elems.forEach(function (e) { if (e.lines.length) cnt[e.tab] = (cnt[e.tab] || 0) + 1; });
    cnt.parz = (S.parz.items || []).length;
    TABS.forEach(function (t) { if (t === "hon") cnt.hon = S.recs.hon.filter(function (r) { return honCalc(r, out ? out.sum.netto : 0).ok; }).length; });
    document.body.classList.toggle("lv-on", S.ui.lvCol !== false);
    var lb = $("#lvBtn"); if (lb) { lb.textContent = tt(S.ui.lvCol !== false ? "lv_hide" : "lv_show"); lb.setAttribute("aria-pressed", S.ui.lvCol !== false); }
    $("#tabs").innerHTML = ALLTABS.map(function (t) {
      return '<button type="button" role="tab" data-tab="' + t + '"' + (S.tab === t ? ' id="tabCur"' : "") + ' aria-controls="formwrap" tabindex="' + (S.tab === t ? "0" : "-1") + '" class="tab' + (S.tab === t ? " on" : "") + (t === "hon" || t === "plan" || t === "par" ? " sep" : "") + '" aria-selected="' + (S.tab === t) + '">' + esc(tt("tab_" + t)) + (cnt[t] ? '<span class="cnt">' + cnt[t] + "</span>" : "") + "</button>";
    }).join("");
  }
  function updateRecLabel() { var e = $("#recName"); if (e && S.tab !== "par" && S.tab !== "plan" && S.tab !== "parz") e.textContent = rec().name || ""; }

  /* Karte (swisstopo): Linien = Rohranlage je Graben-Datensatz, Punkte = Schacht-Datensätze; Verknüpfung über rec.uid */
  var newUid = function () { return "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  var ensureUid = function (r) { if (!r.uid) r.uid = newUid(); return r.uid; };
  var recByUid = function (tab, u) { return u ? S.recs[tab].filter(function (r) { return r.uid === u; })[0] : null; };
  var recName = function (tab) { return function (u) { var r = recByUid(tab, u); return r ? r.name : ""; }; };
  var pristine = function (tab, r) { var a = JSON.parse(JSON.stringify(r)), b = newRec(tab, 1); delete a.uid; return JSON.stringify(a) === JSON.stringify(b); };
  var round1 = function (v) { return String(Math.round(v * 10) / 10); };
  function karteCat() {
    return { schacht: Object.keys(KVE.SCHACHT).map(function (k) { return [k, optLabel("typ", k)]; }),
      sys: ["k55", "laengs", "block"].map(function (v) { return [v, optLabel("rohrSystem", v)]; }),
      dn: ["55", "100", "120", "150"].map(function (v) { return [v, "DN " + v]; }), len: ["5", "10"].map(function (v) { return [v, v + " m"]; }) };
  }
  function snapState() { return JSON.stringify({ recs: S.recs, idx: S.idx, karte: S.karte, plan: S.plan, sond: S.sond }); }
  function restoreState(j) { var o = JSON.parse(j); S.recs = o.recs; S.idx = o.idx; S.karte = o.karte; S.plan = o.plan; S.sond = o.sond; save(); renderForm(); renderResult(); }
  /* UX-Runde P4: Kosten-Unterschied nach «Übernehmen» – Netto (exkl. MWST) vorher/nachher aus dem Rechenkern, Objekte aus der Karte; Rückgängig;
     Layout A: Meldung in der wieder geöffneten Karte (sonst hinter dem Vollbild verdeckt) und Kennzahl «Kosten exkl. MWST» blendet 2 s den Unterschied ein */
  var lyFlash = null, lyPend = null;
  function diffTxt(d, chg) { var a = Math.abs(d) < 0.005 ? 0 : d; return (a > 0 ? "+ " : a < 0 ? "− " : "± ") + "CHF " + chf(Math.abs(a)) + " " + tt("ap_netto") + (chg && chg.length ? " (" + chg.slice(0, 4).join(", ") + (chg.length > 4 ? ", …" : "") + ")" : ""); }
  function applyToast(n0, chg, msg, sn, ly) {
    var d = r2(KVE.calc(S, LV).sum.netto - n0), t = diffTxt(d, chg) + " · " + msg; S.ui = S.ui || {}; window.__LVD_LASTDIFF = { d: d, n0: n0, txt: t };
    if (!ly) { undoToast(t, sn); return; }
    lyFlash = { d: d, t: Date.now() }; lyPend = { msg: t, sn: sn };
  }
  function lyPendShow() {   /* nach dem Wiederöffnen der Karte (Layout A) */
    var p = lyPend; lyPend = null; var dl = document.querySelector("dialog.kmdlg[open]"); if (!p || !dl) return;
    KARTE.toast(dl, p.msg, tt("km_undoBtn"), function () { restoreState(p.sn); lyFlash = null; if (KARTE.live && KARTE.live.close) { KARTE.live.close(); setTimeout(function () { lyOpen(); }, 0); } });
  }
  function undoToast(msg, sn) { KARTE.toast(document.body, msg, tt("km_undoBtn"), function () { restoreState(sn); }); }
  /* Belagsfläche -> Breite B und Länge L, so dass B × L = Fläche und 2 × (B + L) = Umfang (sonst Quadrat); Rechenkern unverändert */
  function solveBL(A, P) { var h = P / 2, d = h * h - 4 * A; if (d >= 0) { var r = Math.sqrt(d); return [(h + r) / 2, (h - r) / 2]; } var q = Math.sqrt(A); return [q, q]; }
  /* Leitungskonfiguration der Linie (Rohre, Verlegeart, Oberfläche, Tiefe/Breite) in den Graben-Datensatz übertragen; nur gesetzte Angaben */
  var ROHTYP = { 55: "K55", 100: "K100 PEHD", 120: "K120 PEHD", 150: "K150 PEHD" }, MUFTYP = { 55: "Doppelsteckmuffen K55", 100: "Doppelsteckmuffen K100", 120: "Doppelsteckmuffen K120", 150: "Doppelsteckmuffen K150" };
  function lineSrc(l) { return (S.karte && (S.karte.lines || []).indexOf(l) >= 0) ? S.karte : (S.plan || S.karte); }
  var BOE90 = { 55: "K55, 90°, R = 0.60 m", 100: "K100, 90°, R = 1.00 m", 120: "K120, 90°, R = 1.20 m", 150: "K150, 90°, R = 1.50 m" },
      BOE45 = { 55: "K55, 45°, R = 0.60 m", 100: "K100, 45°, R = 1.00 m", 120: "K120, 45°, R = 1.20 m", 150: "K150, 45°, R = 1.50 m" };
  function applyCfg(l, r, L) {
    var c = KARTE.cfgOf(l), ent = KARTE.pipeList(c); KARTE.lineSync(l);
    if (c.T && KVE.num(c.T, 0) > 0) r.T = String(c.T);
    if (c.B && KVE.num(c.B, 0) > 0) { r.bmode = "manuell"; r.bman = String(c.B); }
    if (ent.length) {
      if (c.art === "beton") {
        r.rohrSystem = "block"; r.bloecke = ent.map(function (e) { return { dn: String(e[0]), n: String(e[1]), lagen: e[1] <= (e[0] === 55 ? 3 : 4) ? "1" : "2", len: r.len || "10" }; });
        var bm = KVE.blockMass(r.bloecke); r.block = { breite: String(Math.ceil((bm.reqW + 0.10) * 100) / 100), hoehe: String(Math.ceil((bm.reqH + 0.10) * 100) / 100) };   /* Rohre + 5 cm Betonüberdeckung */
      } else if (c.art === "laengs") { r.rohrSystem = "laengs"; r.dn2 = String(ent[0][0]); r.n2 = String(ent[0][1]); }
      else { r.rohrSystem = "k55"; r.dn = String(ent[0][0]); r.n = String(ent[0][1]); r.umhType = "kies"; }
      if (c.art !== "beton" && c.art !== "laengs" && ent.length > 1) r.mix = ent.map(function (e) { return { dn: String(e[0]), n: String(e[1]) }; }); else delete r.mix;   /* Rohrlagen: grösster DN unten, je Typ eigene Lage */
    }
    if (c.fl) {
      r.roh = c.fl === "roh"; if (!r.belag) r.belag = newRec("graben", 1).belag;
      setSurface(r, c.fl, c.ab, c.pfArt);
    }
    if (c.bau && c.bau !== "proj") r.bau = c.bau; else if (c.bau === "proj") r.bau = "proj";
    if (c.schutz !== undefined) r.schutzL = String(c.schutz || "");
    if (c.fl && c.fl !== "roh") r.gesp = !!c.gesp;   /* ohne Aushub (Rohplanie) keine Spriessung */
    if (KVE.num(c.kr, 0) > 0) r.kreuz = { on: true, n: String(c.kr), len: (r.kreuz && r.kreuz.len) || "1.00", richtung: (r.kreuz && r.kreuz.richtung) || "quer" }; else if (c.kr === "0") r.kreuz = Object.assign({}, r.kreuz || {}, { on: false });
    if (c.art !== "beton" && c.art !== "laengs") {   /* Bögen: Eingabe an der Linie geht vor; sonst Vorschlag aus den Knicken × Anzahl Rohre (V143), solange im Datensatz nicht von Hand geändert */
      var bk = KARTE.bendsOf(l, lineSrc(l)), bn = ent.length ? ent[0][1] : 1;
      ["b90", "b45"].forEach(function (k) { if (c[k] !== "") { r[k] = String(KVE.num(c[k], 0)); delete r[k + "a"]; return; }
        var a = String(bk[k] * bn); if (r[k] == null || r[k] === "" || String(r[k]) === "0" || String(r[k]) === String(r[k + "a"])) { r[k] = a; r[k + "a"] = a; } });
    }
  }
  /* Behinderungen durch Fremdleitungen (30.12.2026, NPK 151/241 + 242) aus der Prüfung der Karte: quer = Kreuzungen im Aushub, längs = Länge im oder neben dem Graben (m).
     Eingabe an der Linie geht vor; im Datensatz von Hand geändert geht vor (Vergleich mit dem zuletzt übernommenen Wert kreuzA / kreuzLA);
     ohne Fremdleitungen gilt die Vorgabe des Datensatzes (1 Kreuzung quer). */
  function applyObst(l, r, fo) {
    var c = KARTE.cfgOf(l), e = fo && fo[l.id], K0 = newRec("graben", 1).kreuz;
    var sq = function (k) { return k && k.on ? String(k.n) + (k.richtung === "laengs" ? "l" : "q") : "0"; }, sl = function (k) { return k && k.on ? String(k.n) + "x" + String(k.len) : "0"; };
    if (c.kr !== "") r.kreuzA = sq(r.kreuz);   /* Eingabe an der Linie (applyCfg) gilt als übernommen, nicht als Änderung im Datensatz */
    else if (r.kreuzA != null ? sq(r.kreuz) === r.kreuzA : sq(r.kreuz) === sq(K0)) {
      if (e) { r.kreuz = { on: e.q > 0, n: String(e.q || 1), len: (r.kreuz && r.kreuz.len) || K0.len, richtung: "quer" }; r.kreuzA = sq(r.kreuz); }
      else if (r.kreuzA != null) { r.kreuz = { on: K0.on, n: K0.n, len: (r.kreuz && r.kreuz.len) || K0.len, richtung: K0.richtung }; delete r.kreuzA; }
    }
    var vl = c.krl !== "" ? KVE.num(c.krl, 0) : null;
    if (vl != null) { r.kreuzL = { on: vl > 0, n: "1", len: String(vl) }; r.kreuzLA = sl(r.kreuzL); }
    else if (r.kreuzLA != null ? sl(r.kreuzL) === r.kreuzLA : !(r.kreuzL && r.kreuzL.on)) {
      if (e) { r.kreuzL = { on: e.l > 0, n: "1", len: e.l > 0 ? e.l.toFixed(1) : "0" }; r.kreuzLA = sl(r.kreuzL); }
      else if (r.kreuzLA != null) { r.kreuzL = { on: false, n: "1", len: "0" }; delete r.kreuzLA; }
    }
    if (e && (e.q > 0 || e.l > 0)) { r.mods = r.mods || {}; r.mods.fremd = true; }   /* Abschnitt «Fremdleitung / Zores» im Datensatz sichtbar */
  }
  /* Oberfläche in einen Datensatz übertragen; Pflästerung: Abbruch der bestehenden Pflästerung gemäss Auswahl */
  function setSurface(r, fl, ab, art) {   /* art (30.11.2026, nur wenn im Feld «Art» gewählt): Wiederherstellung in derselben Art wie der Abbruch */
    if (!r.belag) r.belag = newRec("graben", 1).belag;
    r.belag.mode = { belag: "bit", wiese: "humus", pflaster: "pflaster", roh: "none" }[fl] || r.belag.mode;
    if (fl === "pflaster") { var P = r.belag.pflaster = r.belag.pflaster || {}, a = ab == null ? (art || "betonstein") : ab; P.abbruchAlt = a !== ""; if (a) P.abbruchArt = a; else if (art) P.abbruchArt = art;
      if (art) { var mt = { betonstein: "betonverbund", platten: "beton", natur: "natur" }[art]; if (mt) { P.material = mt; var dk = String(P.dicke || ""); if (mt === "betonverbund" ? ["60", "80"].indexOf(dk) < 0 : ["40", "50"].indexOf(dk) < 0) P.dicke = mt === "betonverbund" ? "60" : "40"; } } }
  }
  /* Weitere Rohrtypen derselben Linie (nur Kies/Betonkies): eigene Rohranlage mit Lieferung, Verlegen, Muffen, Einzug, Kalibrieren */
  function lineExtras(l, r, L) {
    var c = KARTE.cfgOf(l), ent = c.art === "kies" ? KARTE.pipeList(c).slice(1) : [], x = recByUid("rohr", l.rid2);
    if (!ent.length) { if (x && x.lineMap) S.recs.rohr.splice(S.recs.rohr.indexOf(x), 1); l.rid2 = null; return 0; }
    if (!x) { x = newRec("rohr", S.recs.rohr.length + 1); x.lineMap = true; S.recs.rohr.push(x); }
    ensureUid(x); x.fromMap = 1; l.rid2 = x.uid; x.name = r.name + " – " + ent.map(function (e) { return e[1] + "×K" + e[0]; }).join(" + ");
    x.verl = true; x.rohre = ent.map(function (e) { return { typ: ROHTYP[e[0]], q: round1(L * e[1]) }; });
    x.muf = ent.filter(function (e) { return MUFTYP[e[0]]; }).map(function (e) { return { typ: MUFTYP[e[0]], q: String(e[1] * Math.ceil(L / 5 - 1e-9)) }; }); if (!x.muf.length) x.muf = [{ typ: "", q: "" }];
    var bk = KARTE.bendsOf(l, lineSrc(l)); x.boe = [];   /* Bögen der weiteren Rohrtypen aus der Linienführung (V143) */
    ent.forEach(function (e) { if (bk.b90 && BOE90[e[0]]) x.boe.push({ typ: BOE90[e[0]], q: String(bk.b90 * e[1]) }); if (bk.b45 && BOE45[e[0]]) x.boe.push({ typ: BOE45[e[0]], q: String(bk.b45 * e[1]) }); });
    if (!x.boe.length) x.boe = [{ typ: "", q: "" }];
    var m = ent.reduce(function (a, e) { return a + L * e[1]; }, 0); x.schnur = round1(m); x.kal = round1(m); x.kalDN = String(ent[0][0]); x.zubV = { warn: true };   /* Warnband liegt im Graben */
    return 1;
  }
  function xsecHtml(l, Lm) {
    var r = newRec("graben", 1), c = KARTE.cfgOf(l), ent = KARTE.pipeList(c); r.L = round1(Lm || 1); applyCfg(l, r, Lm);
    return FIG.html("graben", r, S, tt);
  }
  /* Kostenvorschau: gleiche Übernahme auf einer Kopie des Projekts, nichts wird gespeichert */
  /* ---------- Layout A «Planungsfokus»: Kennzahlen und Dock-Inhalte (aus KVE.calc, gleiche Zahlen wie im Ergebnis) ---------- */
  function lyData(out) {
    var V = 0, n = 0; out.elems.forEach(function (e) { if (e.tab === "graben" && e.geo && e.geo.V > 0) V += e.geo.V; n += e.lines.length; }); n += out.vor.lines.length + out.be.lines.length;
    var nStop = wl(out).filter(function (w) { return w.sev === "stop"; }).length, nAmb = wl(out).filter(function (w) { return w.sev === "amber"; }).length;
    var rq = reqAll(out), st = isEmptyOut(out) ? "empty" : nStop || rq.length ? "stop" : nAmb || out.nOffen ? "amber" : "ok", nInc = nStop + rq.length;   /* UX-Runde P2: Leer / Unvollständig (n) / Bereit */
    LYOUT = out; var pos = out.summary.length ? dockPos(out) : '<p class="hint">' + esc(tt("ux_emptyHint")) + "</p>", pos0 = out.summary.length ? '<table class="lytab"><thead><tr><th scope="col">' + esc(tt("ly_cPos")) + '</th><th scope="col">' + esc(tt("ly_cText")) + '</th><th scope="col" class="num">' + esc(tt("ly_cQty")) + '</th><th scope="col">' + esc(tt("ly_cUnit")) + '</th><th scope="col" class="num">' + esc(tt("ly_cEp")) + '</th><th scope="col" class="num">' + esc(tt("ly_cTot")) + "</th></tr></thead><tbody>" +
      out.summary.map(function (l) { var off = l.flag === "offen", lv = /^\d{3}\//.test(l.key), tx = lv ? lvT(l.key) : off || l.flag === "erfasst" ? (l.text || openText(l)) : (l.text || "");
        return "<tr" + (off ? ' class="open"' : "") + "><td>" + esc(off ? tt("c_offenTag") : l.key) + "</td><td>" + esc(tx) + '</td><td class="num">' + qf(l.qty) + "</td><td>" + esc(uT(l.unit || "")) + '</td><td class="num">' + (off ? "—" : chf(l.ep)) + '</td><td class="num">' + (off ? "—" : chf(l.total)) + "</td></tr>"; }).join("") + "</tbody></table>" : '<p class="hint">' + esc(tt("ux_emptyHint")) + "</p>";
    var aus = out.elems.filter(function (e) { return e.bal && e.bal.length; }).map(function (e) {
      return '<div class="lyaus"><h3>' + esc(tt("tab_" + e.tab) + " · " + (e.name || "")) + '</h3><table class="lytab"><tbody>' + e.bal.filter(function (b) { return b.v; }).map(function (b) { return "<tr><td>" + esc(tt(b.id)) + '</td><td class="num">' + qf(r2(b.v)) + " " + esc(b.unit) + "</td></tr>"; }).join("") + "</tbody></table></div>"; }).join("") || '<p class="hint">' + esc(tt("ly_ausNone")) + "</p>";
    var ws = wl(out).slice().sort(function (a, b) { var r = { stop: 0, amber: 1, info: 2 }; return r[a.sev] - r[b.sev]; });
    var oTk = {}; out.elems.forEach(function (e) { e.lines.forEach(function (l) { if (l.open && l.tk && l.tk !== "freiKeinEP") oTk[l.tk] = 1; }); });
    var ofd = ofDock(), warn = (out.nOffen ? '<p class="lyoff">⚠ ' + esc(fill(tt("k_offen"), { n: out.nOffen })) + "</p>" : "") + (ws.length ? '<ul class="warns">' + ws.map(function (w) { return '<li class="' + w.sev + '"><b>' + esc(w.tab ? tt("tab_" + w.tab) + " · " + w.el : (w.el || "")) + "</b> · " + esc(fill(tt("w_" + w.id), w.args)) + (oTk[w.id] ? ' <button type="button" class="btn ghost small" data-act="offen" data-ofk="' + esc(w.id) + '">' + esc(tt("of_btnHin")) + "</button>" : "") + "</li>"; }).join("") + "</ul>" : '<p class="hint">' + esc(tt("ly_warnNone")) + "</p>");
    if (rq.length) warn = '<div class="lyreq"><p class="lyoff">⚠ ' + esc(fill(tt(rq.length === 1 ? "rq_miss1" : "rq_missN"), { n: rq.length })) + '</p><ul class="warns">' + rq.map(function (x) { var inl = !recOnMap(x.tab, x.idx) && ["name", "L", "T", "n", "B", "ts"].indexOf(x.key) >= 0, id = "rqi_" + x.tab + "_" + x.idx + "_" + x.key;   /* 30.11.2026: ohne Kartenobjekt Feld direkt hier ausfüllen */
      return '<li class="stop"><button type="button" class="btn ghost small" data-lygof="' + x.tab + ":" + x.idx + ":" + x.key + '">' + esc(tt("tab_" + x.tab) + " · " + x.el) + "</button> " + (inl ? '<label class="lyrqi" for="' + id + '">' + esc(x.lab) + '</label> <input type="text" class="lyrqin" id="' + id + '" data-rqi="' + x.tab + ":" + x.idx + ":" + x.key + '"' + (x.key === "name" ? "" : ' inputmode="decimal"') + ' autocomplete="off">' : esc(x.lab)) + "</li>"; }).join("") + "</ul></div>" + warn;
    return { V: r2(V), of: ofd.h, nOf: ofd.n, st: st, nInc: nInc, nReq: rq.length, nPos: out.summary.length, nWarn: ws.filter(function (w) { return w.sev !== "info"; }).length + (out.nOffen ? 1 : 0) + rq.length, kost: !isEmptyOut(out) ? '<div class="lykost">' + '<div class="lykost-a">' + kostTable(out) + "</div>" + dockKostX(out) + "</div>" : emptyKost(), pos: pos, aus: aus, warn: warn };
  }
  var LYTABS = ["graben", "schacht", "belag", "werkloch", "geb"];
  function lyPref() { try { var v = localStorage.getItem("lvd-layout"); if (v) return v === "classic" ? "classic" : "a"; } catch (e) { } return window.__LVD_LAYOUT_DEFAULT === "classic" ? "classic" : "a"; }   /* gespeicherte Wahl, sonst Vorgabe (Tests: klassisch), sonst Layout A */
  function lySetPref(v) { try { localStorage.setItem("lvd-layout", v); } catch (e) { } }
  function lyOpen(retry, keep) {   /* Kartenerfassung als Startbildschirm (Layout A); keep = { model, view, edited } beim Sprachwechsel */
    if (document.querySelector("dialog.kmdlg[open]")) return;
    var tab = LYTABS.indexOf(S.tab) >= 0 ? S.tab : "graben", cfg = S.recs[tab][S.idx[tab]] || S.recs.graben[0];
    if (cfg !== S.recs[tab][S.idx[tab]]) tab = "graben";
    var b = document.createElement("button"), m = $("#lyMsg") || document.createElement("p");
    var ex = { layoutA: true, keep: keep || null };
    KARTE.load().then(function () { openKarte(cfg, tab, b, m, ex); setTimeout(lyPendShow, 300); }, function () {   /* Kartenbibliothek nicht geladen: einmal neu versuchen, sonst Meldung neben dem Knopf */
      if (!retry) setTimeout(function () { lyOpen(1, keep); }, 800); else openKarte(cfg, tab, b, m, ex); });
  }
  function lyGo(t) {   /* Wechsel aus Layout A in eine Ansicht der klassischen Seite */
    if (/^gof:/.test(t)) { var pf = t.split(":"); S.tab = pf[1]; S.idx[pf[1]] = +pf[2]; save(); renderForm(); renderResult(); setTimeout(function () { var fe = document.getElementById("f_" + pf[1] + "_" + pf[3]) || $("#tabs"); if (fe) { fe.scrollIntoView({ block: "center" }); if (fe.focus) fe.focus(); } }, 30); return; }   /* UX-Runde P2: fehlende Pflichtangabe → Feld */
    if (/^tab:/.test(t)) { var tn = t.slice(4); if (ALLTABS.indexOf(tn) >= 0) { S.tab = tn; save(); renderForm(); renderResult(); setTimeout(function () { var tb = $("#tabCur") || $("#tabs"); window.scrollTo({ top: Math.max(0, $("#tabs").getBoundingClientRect().top + window.scrollY - 8) }); if (tb && tb.focus) tb.focus(); }, 30); } return; }   /* Kennzahl «Honorar» u. a.: direkt zum Reiter */
    var tgt = t === "rec" ? $("#tabs") : t === "res" ? $("#kpi") : $(".plankopf");
    if (t === "rep") { reportOpen(); return; }
    if (tgt) { window.scrollTo({ top: Math.max(0, tgt.getBoundingClientRect().top + window.scrollY - 8) }); var f = t === "rec" ? $("#tabCur") || $("#tabs button") : t === "res" ? $("#kpi") : $("#bLyMap"); if (f) { if (!f.hasAttribute("tabindex") && f.id === "kpi") f.setAttribute("tabindex", "-1"); f.focus(); } }
  }
  function costPreview(cfg, tab) {
    return function (M, lenFn, fns) {
      var S0 = S, out = null;
      try {
        S = JSON.parse(JSON.stringify(S0)); var cc = (S.recs[tab] || []).filter(function (r) { return cfg.uid && r.uid === cfg.uid; })[0] || JSON.parse(JSON.stringify(cfg)), st = karteApply(M, cc, lenFn, Object.assign({ src: "karte" }, fns));
        S.karte = { lines: M.lines, pts: M.pts, sond: M.sond, notes: [], areas: M.areas || [], wl: M.wl || [], geb: M.geb || [], dxf: S.karte.dxf || null, base: S.karte.base, bg: null, overlay: null }; syncDerived(cc, st);
        var oc = KVE.calc(S, LV), sm = oc.sum, hon = (S.recs.hon || []).reduce(function (a, r) { try { var h = LVM.honCalc(r, sm.netto); return a + (h && h.net > 0 ? h.net : 0); } catch (e) { return a; } }, 0);   /* nur Anzeige (Kostenleiste), keine Rechenänderung */
        var kk = KT.calc(S, oc); out = { kt: kk.on ? { b: kk.swisscom.brutto } : null, n: sm.netto, b: sm.brutto, o: oc.nOffen, st: sm.stufe, pct: sm.pct, hon: hon, ly: lyData(oc), ph: phaseOf(), phSpan: phaseSpan(sm.netto) };
      } catch (e) { out = null; } finally { S = S0; }
      return out;
    };
  }
  /* Abzweiger der Karte/des Plans (V143): je abgehendes Rohr ein Formstück, zusammengefasst in einer Rohranlage «Abzweiger (Karte)» */
  function abzApply(M, src) {
    var AZ = (M.pts || []).filter(function (p) { return p.mode === "abz"; }), agg = {}, R = S.recs.rohr;
    AZ.forEach(function (p) { KARTE.abzInfo(M, p).items.forEach(function (it) { agg[it.typ] = (agg[it.typ] || 0) + it.n; }); });
    var x = R.filter(function (r) { return r.abzMap && (r.abzSrc || "karte") === src; })[0];
    if (!AZ.length) { if (x) R.splice(R.indexOf(x), 1); return; }
    if (!x) { x = newRec("rohr", R.length + 1); x.abzMap = true; x.abzSrc = src; R.push(x); }
    ensureUid(x); x.fromMap = 1; AZ.forEach(function (p) { p.rid2 = x.uid; });
    x.name = tt(src === "plan" ? "abz_recP" : "abz_rec"); x.verl = true; x.rohre = [{ typ: "", q: "" }]; x.schn = [{ typ: "", q: "" }]; x.muf = [{ typ: "", q: "" }];
    x.boe = Object.keys(agg).sort().map(function (k) { return { typ: k, q: String(agg[k]) }; }); if (!x.boe.length) x.boe = [{ typ: "", q: "" }];
    x.erd = ""; x.warn = ""; x.schnur = ""; x.kal = ""; x.zubV = { warn: true };
  }
  function karteApply(M, cfg, lenFn, fns) {
    var st = { g: 0, gn: 0, s: 0, sn: 0, o: 0, f: 0, fn: 0, w: 0, wn: 0, e: 0, en: 0, x: 0, z: 0 }, used = {}, G = S.recs.graben;
    var links = function (src) { var o = { graben: {}, schacht: {}, belag: {}, geb: {} }; (src.lines || []).forEach(function (l) { if (l.rid && l.pts && l.pts.length > 1) o.graben[l.rid] = 1; }); (src.pts || []).forEach(function (p) { if (p.sid) o.schacht[p.sid] = 1; }); (src.areas || []).forEach(function (f) { if (f.rid && f.pts && f.pts.length > 2) o.belag[f.rid] = 1; }); (src.geb || []).forEach(function (p) { if (p.sid) o.geb[p.sid] = 1; }); return o; };
    var prevL = links(fns.src === "plan" ? S.plan : S.karte), otherL = links(fns.src === "plan" ? S.karte : S.plan);
    M.lines = M.lines.filter(function (l) { return l.pts.length > 1; });
    M.areas = (M.areas || []).filter(function (f) { return f.pts.length > 2; });
    M.lines.forEach(function (l) {
      if (l.hzArt === "luft" || l.hzArt === "bohr") {   /* Luft/Bohrung: nicht als Graben kalkulieren */
        st.air = (st.air || 0) + lenFn(l.pts); var ra = recByUid("graben", l.rid); if (ra) ra.L = "0"; return;
      }
      var r = recByUid("graben", l.rid);
      if (!r) {
        if (S.tab === "graben" && !used[ensureUid(cfg)] && !M.lines.some(function (x) { return x !== l && x.rid === cfg.uid; })) r = cfg;
        else if (G.length === 1 && pristine("graben", G[0]) && !used[ensureUid(G[0])]) r = G[0];
        else { r = JSON.parse(JSON.stringify(S.tab === "graben" ? cfg : newRec("graben", 1))); delete r.uid; r.x = {}; r.free = []; r.name = tt("tab_graben") + " " + (G.length + 1); G.push(r); st.gn++; }
      }
      used[ensureUid(r)] = 1; r.fromMap = 1; l.rid = r.uid; st.g++;
      r.L = round1(lenFn(l.pts)); r.rohrSystem = l.rohr.sys;
      if (l.rohr.sys !== "block") { r.dn = l.rohr.dn; r.len = l.rohr.len; r.n = String(l.rohr.n || "1"); }
      if (l.cfg) { applyCfg(l, r, KVE.num(r.L, 0)); st.xn = (st.xn || 0) + lineExtras(l, r, KVE.num(r.L, 0)); }
      applyObst(l, r, fns && fns.flo);
    });
    M.pts.forEach(function (p) {
      if (p.mode === "abz") { p.sid = null; return; }   /* Abzweiger: kein Schachtbauwerk, Kosten über die Rohranlage «Abzweiger» */
      var r = recByUid("schacht", p.sid), L = S.recs.schacht;
      if (!r) {
        if (S.tab === "schacht" && !used[ensureUid(cfg)] && !M.pts.some(function (x) { return x !== p && x.sid === cfg.uid; })) r = cfg;
        else if (L.length === 1 && pristine("schacht", L[0]) && !used[ensureUid(L[0])]) r = L[0];
        else { r = newRec("schacht", L.length + 1); L.push(r); st.sn++; }
      }
      used[ensureUid(r)] = 1; r.fromMap = 1; p.sid = r.uid; st.s++; r.typ = p.typ; if (p.name) r.name = p.name; if (p.fl) { setSurface(r, p.fl, null, p.pfArt); r.roh = p.fl === "roh"; }
      var md = p.mode || "neu"; if (md === "anschluss" || md === "deckel") r.modus = md; else if (r.modus === "anschluss" || r.modus === "deckel") r.modus = "neu";
      if (md === "deckel") { r.deckelRichtung = p.dr || "hoeher"; r.deckelFormat = p.df || "rund"; }
      if ((md === "deckel" || md === "anschluss") && r.grube === undefined) { r.grube = true; r.dkL = r.dkL || "1.00"; r.dkB = r.dkB || "1.00"; r.dkT = r.dkT || "0.60"; r.anL = r.anL || "1.50"; r.anB = r.anB || "1.00"; }   /* ältere Datensätze: Grube, Aushub und Oberfläche ab jetzt mitrechnen */
    });
    abzApply(M, fns.src || "karte");
    (M.areas || []).forEach(function (f) {
      var Bl = S.recs.belag, r = recByUid("belag", f.rid), A = fns.area(f.pts), P = fns.perim(f.pts);
      if (!(A > 0.01)) { st.z++; return; }   /* Fläche ohne Ausdehnung (Punkte auf einer Linie): kein Datensatz */
      if (!r) {
        if (S.tab === "belag" && !used[ensureUid(cfg)] && !M.areas.some(function (x) { return x !== f && x.rid === cfg.uid; })) r = cfg;
        else if (Bl.length === 1 && pristine("belag", Bl[0]) && !used[ensureUid(Bl[0])]) r = Bl[0];
        else { r = newRec("belag", Bl.length + 1); Bl.push(r); st.fn++; }
      }
      used[ensureUid(r)] = 1; r.fromMap = 1; f.rid = r.uid; st.f++;
      r.fl = f.fl || ""; if (r.fl) { r.belagX = newRec("graben", 1).belag; setSurface({ belag: r.belagX }, r.fl, f.ab, f.pfArt); } else delete r.belagX;
      var bl = solveBL(A, P); r.indiv = "false"; r.bk = f.belag.bk; r.wi = f.belag.wi; r.d = String(f.belag.d || "0.08"); r.B = String(Math.round(bl[0] * 1000) / 1000); r.L = String(Math.round(bl[1] * 1000) / 1000);
    });
    /* Gebäudeeinführungen: je Punkt ein Datensatz (Anzahl 1) */
    (M.geb || []).forEach(function (p) {
      var r = recByUid("geb", p.sid), E = S.recs.geb;
      if (!r) {
        if (S.tab === "geb" && !used[ensureUid(cfg)] && !M.geb.some(function (x) { return x !== p && x.sid === cfg.uid; })) r = cfg;
        else if (E.length === 1 && pristine("geb", E[0]) && !used[ensureUid(E[0])]) r = E[0];
        else { r = newRec("geb", E.length + 1); E.push(r); st.en++; }
      }
      used[ensureUid(r)] = 1; r.fromMap = 1; p.sid = r.uid; st.e++; r.n = "1"; r.cm = String(p.cm || ""); r.abd = p.abd || "hauff"; if (p.name) r.name = p.name;
    });
    /* Konflikt: derselbe Datensatz wird auch von der anderen Quelle (Karte/Plan) gesteuert -> letzte Übernahme gilt */
    var OT = fns.src === "plan" ? S.karte : S.plan, ids = {}; [["lines", "rid"], ["areas", "rid"], ["pts", "sid"], ["geb", "sid"]].forEach(function (a) { (OT[a[0]] || []).forEach(function (o) { if (o[a[1]]) ids[o[a[1]]] = 1; }); });
    M.lines.concat(M.areas || [], M.pts, M.geb || []).forEach(function (o) { if (ids[o.rid || o.sid]) st.x++; });
    st.o = (M.sond || []).length;
    /* Gelöschte Karten-Objekte: Datensatz entfernen (sonst bleibt er mit Kosten stehen), danach die vorgegebenen Namen «Schacht 1, 2, …» neu durchnummerieren */
    var nowL = links(M), BASE = { graben: ["Leitungsgraben", "Graben"], schacht: ["Schacht"], geb: ["Gebäudeeinführung"], belag: ["Belagsarbeiten"] }; st.del = [];
    ["graben", "schacht", "belag", "geb"].forEach(function (tab) {
      var arr = S.recs[tab], gone = Object.keys(prevL[tab]).filter(function (u) { return !nowL[tab][u] && !otherL[tab][u]; });
      S.recs[tab].forEach(function (r) { if (r.fromMap && r.uid && !nowL[tab][r.uid] && !otherL[tab][r.uid] && gone.indexOf(r.uid) < 0) gone.push(r.uid); });   /* früher gespeicherte Löschungen (Objekt weg, Datensatz blieb) */
      if (gone.length) { var keep = arr.filter(function (r) { return gone.indexOf(r.uid) < 0; }); if (keep.length !== arr.length) { arr.forEach(function (r) { if (gone.indexOf(r.uid) >= 0) st.del.push(r.name || tab); }); if (!keep.length) keep = [newRec(tab, 1)]; arr.length = 0; keep.forEach(function (r) { arr.push(r); }); S.idx[tab] = Math.min(S.idx[tab] || 0, arr.length - 1); } }
      var bases = {}; BASE[tab].forEach(function (b) { bases[b] = 1; }); ["de", "fr", "it", "en"].forEach(function (lg) { var v = (T[lg] || {})["tab_" + tab]; if (typeof v === "string") bases[v] = 1; });
      arr.forEach(function (r, i) { var m = /^(.+) (\d+)$/.exec(String(r.name || "")); if (m && bases[m[1]] && m[2] !== String(i + 1)) { r.name = m[1] + " " + (i + 1); st.rn = (st.rn || 0) + 1; } });
    });
    return st;
  }
  /* Datensätze ohne Objekt in Karte/Plan: aus der Karte entstanden (fromMap), Objekt später gelöscht → Datensatz zählt weiter in den Kosten. Liste für «Bereinigen». */
  function refUids() { var r = {}; [S.karte, S.plan].forEach(function (src) { (src.lines || []).forEach(function (l) { if (l.rid) r[l.rid] = 1; if (l.rid2) r[l.rid2] = 1; }); (src.pts || []).forEach(function (p) { if (p.sid) r[p.sid] = 1; if (p.rid2 && p.mode === "abz") r[p.rid2] = 1; }); (src.areas || []).forEach(function (f) { if (f.rid) r[f.rid] = 1; }); (src.geb || []).forEach(function (p) { if (p.sid) r[p.sid] = 1; }); }); return r; }
  function orphanList() {
    var ref = refUids(), out = []; if (!(S.karte && S.plan)) return out;
    ["graben", "schacht", "belag", "geb", "rohr"].forEach(function (tab) { (S.recs[tab] || []).forEach(function (r) {
      if (!r.uid || ref[r.uid] || r.keep) return;
      if (r.fromMap) out.push({ tab: tab, r: r, sure: true });
      else if (tab !== "rohr" && !pristine(tab, r)) out.push({ tab: tab, r: r, sure: false });   /* ältere Stände ohne Marker: möglicherweise von Hand angelegt */
    }); }); return out;
  }
  /* Rohranlage: Rohre aus den Gräben anzeigen und dort ändern (gerechnet wird weiter im Graben, nichts doppelt); Abzweiger je Graben wählen */
  function grabenRohrEl() {
    var w = document.createElement("section"); w.className = "grrohr"; var G = S.recs.graben, tot = {};
    var h = document.createElement("h3"); h.className = "sec"; h.textContent = tt("gr_title"); w.appendChild(h);
    var p0 = document.createElement("p"); p0.className = "hint"; p0.textContent = tt("gr_hint"); w.appendChild(p0);
    var used = G.filter(function (g) { return num(g.L, 0) > 0 || (g.uid && (S.karte.lines || []).some(function (l) { return l.rid === g.uid; })); });
    if (!used.length) { var e = document.createElement("p"); e.className = "hint"; e.textContent = tt("gr_none"); w.appendChild(e); return w; }
    used.forEach(function (g) {
      var L = num(g.L, 0), sys = g.rohrSystem || "k55", card = document.createElement("div"); card.className = "grcard";
      var sum = sys === "block" ? (g.bloecke || []).map(function (b) { return b.n + "×K" + b.dn; }).join(" + ") : sys === "laengs" ? g.n2 + "×DN" + g.dn2 + " " + tt("gr_laengs") : g.n + "×K" + g.dn;
      var hd = document.createElement("div"); hd.className = "grhead"; hd.innerHTML = "<b>" + esc(g.name || tt("tab_graben")) + "</b> · " + esc(round1(L)) + " m · <span class=\"grsum\">" + esc(sum) + "</span>"; card.appendChild(hd);
      if (sys !== "block" && sys !== "laengs") {
        var row = document.createElement("div"); row.className = "subrow";
        var sd = document.createElement("select"); sd.setAttribute("aria-label", tt("gr_dn")); ["55", "100", "120", "150"].forEach(function (d) { var o = document.createElement("option"); o.value = d; o.textContent = "K" + d; if (String(g.dn) === d) o.selected = true; sd.appendChild(o); });
        var ni = document.createElement("input"); ni.type = "text"; ni.inputMode = "numeric"; ni.value = g.n; ni.style.width = "52px"; ni.setAttribute("aria-label", tt("gr_n"));
        var sl = document.createElement("select"); sl.setAttribute("aria-label", tt("gr_len")); ["5", "10"].forEach(function (d) { var o = document.createElement("option"); o.value = d; o.textContent = d + " m"; if (String(g.len) === d) o.selected = true; sl.appendChild(o); });
        var up = function () { g.dn = sd.value; g.n = ni.value; g.len = sl.value; g.rohrSystem = "k" + (sd.value === "55" ? "55" : "100"); save(); scheduleResult(); hd.querySelector(".grsum").textContent = (g.n || "") + "×K" + g.dn; };
        sd.addEventListener("change", up); sl.addEventListener("change", up); ni.addEventListener("input", up);
        var l1 = document.createElement("span"); l1.textContent = tt("gr_pipes"); row.appendChild(l1); row.appendChild(ni); row.appendChild(document.createTextNode("×")); row.appendChild(sd); row.appendChild(sl); card.appendChild(row);
        tot[g.dn] = (tot[g.dn] || 0) + L * num(g.n, 1);
      } else if (sys === "block") (g.bloecke || []).forEach(function (b) { tot[b.dn] = (tot[b.dn] || 0) + L * num(b.n, 1); }); else tot["L" + g.dn2] = (tot["L" + g.dn2] || 0) + L * num(g.n2, 1);
      var tgt = sys === "laengs" ? g : { abzweiger: (g.abzweigerR = g.abzweigerR || []) }; if (sys === "laengs") tgt = { abzweiger: (g.abzweiger = g.abzweiger || []) };
      card.appendChild(abzwListEl(tgt));
      var go = document.createElement("button"); go.type = "button"; go.className = "btn ghost small"; go.textContent = tt("gr_go"); go.addEventListener("click", function () { S.tab = "graben"; S.idx.graben = G.indexOf(g); save(); renderForm(); renderResult(); }); card.appendChild(go);
      w.appendChild(card);
    });
    var tl = Object.keys(tot).map(function (k) { return round1(tot[k]) + " m " + (k.charAt(0) === "L" ? "DN" + k.slice(1) + " " + tt("gr_laengs") : "K" + k); }).join(" · ");
    if (tl) { var tp = document.createElement("p"); tp.className = "grtot"; tp.innerHTML = "<b>" + esc(tt("gr_total")) + ":</b> " + esc(tl); w.appendChild(tp); }
    return w;
  }
  function orphanEl() {
    var L = orphanList(); if (!L.length) return null;
    var d = document.createElement("div"); d.className = "orphbox"; d.setAttribute("role", "group"); d.setAttribute("aria-label", tt("ox_title"));
    d.innerHTML = '<p><b>⚠ ' + esc(fill(tt("ox_title"), { n: L.length })) + "</b> " + esc(tt("ox_hint")) + "</p><ul>" + L.map(function (o, i) { return '<li><label><input type="checkbox" data-orph="' + i + '"' + (o.sure ? " checked" : "") + "> " + esc(tt("tab_" + o.tab) + " · " + (o.r.name || "")) + (o.sure ? "" : " <small>(" + esc(tt("ox_legacy")) + ")</small>") + "</label></li>"; }).join("") + '</ul><div class="orphb"><button type="button" class="btn small" data-orphgo>' + esc(tt("ox_btn")) + '</button> <button type="button" class="btn ghost small" data-orphkeep>' + esc(tt("ox_keep")) + "</button></div>";
    d.addEventListener("click", function (e) {
      var go = e.target.closest("[data-orphgo]"), kp = e.target.closest("[data-orphkeep]"); if (!go && !kp) return;
      var sel = [].slice.call(d.querySelectorAll("[data-orph]")).map(function (c) { return c.checked ? L[+c.getAttribute("data-orph")] : null; }).filter(Boolean);
      if (kp) { L.forEach(function (o) { o.r.keep = true; }); save(); renderForm(); return; }
      if (!sel.length) return; var sn = snapState(), names = sel.map(function (o) { return o.r.name || o.tab; });
      sel.forEach(function (o) { var arr = S.recs[o.tab], k = arr.indexOf(o.r); if (k >= 0) arr.splice(k, 1); if (!arr.length && o.tab !== "rohr") arr.push(newRec(o.tab, 1)); S.idx[o.tab] = Math.max(0, Math.min(S.idx[o.tab] || 0, arr.length - 1)); });
      save(); renderForm(); renderResult(); undoToast(fill(tt("ox_done"), { n: sel.length, names: names.slice(0, 5).join(", ") }), sn);
    });
    return d;
  }
  function delMsg(st) { return (st.del && st.del.length ? " · " + fill(tt("km_recDel"), { n: st.del.length, names: st.del.slice(0, 6).join(", ") }) : "") + (st.rn ? " · " + fill(tt("km_renum"), { n: st.rn }) : ""); }
  /* Abgeleitete Werte aus Karte UND Plan (Summe beider Quellen): Sondieraushub, Schacht-Anzahl, Werkloch-Zähler.
     Fehlt die letzte Sondage/das letzte Werkloch, wird der abgeleitete Wert wieder zurückgesetzt (manuelle Eingaben bleiben unberührt). */
  function sondSync() {
    var all = (S.karte.sond || []).concat(S.plan.sond || []);
    if (!all.length) { if (S.sond.fromMap) { S.sond.m3 = ""; S.sond.fromMap = false; } return; }
    S.sond.m3 = String(Math.round(all.reduce(function (a, o) { return a + num(o.l, 0) * num(o.b, 0) * num(o.t, 0); }, 0) * 100) / 100); S.sond.fromMap = true;
  }
  function conns(p) { var src = (S.karte.pts || []).indexOf(p) >= 0 ? S.karte : S.plan; return (src.lines || []).reduce(function (a, l) { return a + (l.s === p.id ? 1 : 0) + (l.e === p.id ? 1 : 0); }, 0); }
  function syncDerived(cfg, st) {
    var KP = (S.karte.pts || []).concat(S.plan.pts || []);   /* Anzahl Schächte = Anzahl gesetzter Punkte je Datensatz (sonst bliebe n = 0 ohne Kosten) */
    S.recs.schacht.forEach(function (r) {
      var lp = r.uid ? KP.filter(function (p) { return p.sid === r.uid; }) : [], k = lp.length;
      if (r.modus === "deckel") { if (k) r.deckelN = String(k); }
      if (r.modus !== "deckel") {   /* Leitungsanschlüsse aus den Linien am Schacht: je Rohr 1 Anschluss (K55 → DN 80, K100 und grösser → DN 150) */
        var cs = lp.reduce(function (a, p) { var src = (S.karte.pts || []).indexOf(p) >= 0 ? S.karte : S.plan, cn = KARTE.connOf(src, p); a.a80 += cn.a80; a.a150 += cn.a150; a.n += cn.n; return a; }, { a80: 0, a150: 0, n: 0 });
        if (cs.a80 || cs.a150) { r.an80 = cs.a80 ? String(cs.a80) : ""; r.an150 = cs.a150 ? String(cs.a150) : ""; r.anschl = ""; r.anMap = true; }
        else if (r.modus === "anschluss" && k) { r.anschl = String(lp.reduce(function (a, p) { return a + Math.max(1, conns(p)); }, 0)); r.an80 = ""; r.an150 = ""; r.anMap = false; }
        else if (r.anMap) { r.an80 = ""; r.an150 = ""; r.anMap = false; }
      }
      if (r.modus === "deckel") { /* nur Deckel */ }
      else if (r.modus === "anschluss") { if (k) r.n = String(k); }   /* Anschlüsse siehe oben; Anzahl Schächte = Anzahl Anschlussgruben */
      else if (k) r.n = String(k);
    });
    var WL = (S.karte.wl || []).concat(S.plan.wl || []), W = S.recs.werkloch, rw = null;
    WL.forEach(function (p) { rw = rw || recByUid("werkloch", p.sid); });
    if (WL.length) {
      if (!rw) { if (S.tab === "werkloch" && cfg) rw = cfg; else if (W.length === 1 && pristine("werkloch", W[0])) rw = W[0]; else { rw = newRec("werkloch", W.length + 1); W.push(rw); if (st) st.wn++; } }
      ensureUid(rw); var cnt = { ts: 0, bo: 0, sg: 0, zs: 0 }; WL.forEach(function (p) { p.sid = rw.uid; cnt[p.wt] = (cnt[p.wt] || 0) + 1; });
      ["ts", "bo", "sg", "zs"].forEach(function (k) { rw[k] = cnt[k] ? String(cnt[k]) : ""; }); rw.wlMap = true; if (st) st.w = WL.length; var wf = WL.filter(function (p) { return p.fl; })[0]; if (wf) setSurface(rw, wf.fl, null, wf.pfArt);
    } else W.forEach(function (r) { if (r.wlMap) { ["ts", "bo", "sg", "zs"].forEach(function (k) { r[k] = ""; }); r.wlMap = false; } });
    sondSync();
  }
  function lineLen(pts) { return KARTE.total([pts]); }
  function openKarte(cfg, tab, b, m, ex) {
    ex = ex || {};
      m.className = "hint kmmsg";
      if (navigator.onLine === false) { m.className = "hint kmmsg reqmsg"; m.textContent = tt("km_offline"); return; }
      m.textContent = tt("km_loading"); b.disabled = true;
      KARTE.load().then(function () {
        b.disabled = false; m.textContent = "";
        if (cfg && cfg.trasse) {   /* Übernahme der Version 1 (nur Linien) */
          var u0 = ensureUid(cfg); cfg.trasse.forEach(function (pts, i) { S.karte.lines.push({ id: "m" + i + u0, pts: pts, rid: i === 0 ? u0 : null, rohr: { sys: cfg.rohrSystem, dn: cfg.dn, len: cfg.len, n: cfg.n } }); }); delete cfg.trasse;
        }
        var g = tab === "graben" && cfg;
        KARTE.open({ kind: "map", zT: zT, foto: fotoApi(), ort: S.kopf.ort || "", start: { demo: function () { if (window.__LVD && window.__LVD.loadDemo) window.__LVD.loadDemo(); if (lyPref() === "a") setTimeout(function () { lyOpen(); }, 0); }, load: function (f) { load(f, function () { if (lyPref() === "a") setTimeout(function () { lyOpen(); }, 0); }); } }, on3d: function (u, m) { S.v3d = { img: u, at: Date.now(), ex: m.ex }; save(); }, tt: tt, lang: S.lang, cat: karteCat(), labels: mkLabels, xsec: xsecHtml, cost: costPreview(cfg, tab), model: ex.keep && ex.keep.model ? ex.keep.model : JSON.parse(JSON.stringify(Object.assign({}, S.karte, { overlay: undefined, bg: undefined }))), view: ex.keep ? ex.keep.view : null, edited: !!(ex.keep && ex.keep.edited), overlay: ovResolve(S.karte.overlay), planImg: S.plan,
          defRohr: { sys: g ? cfg.rohrSystem : "k55", dn: g ? cfg.dn : "55", len: g ? cfg.len : "10", n: g ? cfg.n : "1" }, defTyp: g ? "KES150" : tab === "schacht" && cfg ? cfg.typ : "KES150", defGeb: { cm: tab === "geb" && cfg ? cfg.cm : "", abd: tab === "geb" && cfg ? cfg.abd : "hauff" }, defBelag: tab === "belag" && cfg ? { bk: cfg.bk, d: cfg.d, wi: cfg.wi } : { bk: "gehweg", d: "0.08", wi: "B" },
          recName: function (id) { return recName("graben")(id) || recName("schacht")(id) || recName("belag")(id) || recName("werkloch")(id) || recName("geb")(id); },
          onClose: function () { if (ex.layoutA) return; var o = $(ex.focus || "#kmOpen"); if (o) o.focus(); },
          layoutA: ex.layoutA ? { flash: function () { return lyFlash && Date.now() - lyFlash.t < 2500 ? lyFlash : null; }, recs: function () { return TABS.map(function (t) { return [t, (S.recs[t] || []).length, tt("tab_" + t)]; }); }, proj: S.kopf.projekt || "", ort: S.kopf.ort || "", go: lyGo, parz: { html: function () { return PARZ.html(S, tt, fill, "dock"); }, bind: function (el) { PARZ.init(Object.assign({ root: el }, pzCx)); }, n: function () { return (S.parz.items || []).length; } },
            recUid: function (tab, i) { var r = (S.recs[tab] || [])[i]; return r ? r.uid || null : null; }, reqLab: function (tab, k) { var q = reqInfo(tab, {}); var j = q.keys.indexOf(k); return j >= 0 ? q.miss[j] : k; },
            hasContent: hasContent, newProj: function (sv) { if (sv) saveJson(); var full = JSON.stringify(S), l = S.lang; S = defaults(); S.lang = l; heal(); save(); svrReset(); applyKopf(); applyLang(); renderForm(); renderResult();   /* 30.11.2026: Neues Projekt aus dem Planungsfokus, danach Startkarte */
              setTimeout(function () { lyOpen(); setTimeout(function () { var d = document.querySelector("dialog.kmlya[open]"); KARTE.toast(d || document.body, tt(sv ? "np_doneS" : "newDone"), tt("km_undoBtn"), function () { var d2 = document.querySelector("dialog.kmdlg[open]"); if (d2) { d2.close(); d2.remove(); } S = JSON.parse(full); heal(); save(); applyKopf(); applyLang(); renderForm(); renderResult(); setTimeout(function () { lyOpen(); }, 50); }); }, 900); }, 50); },
            setRec: function (tab, i, k, v) { var r = (S.recs[tab] || [])[i]; if (!r) return; r[k] = String(v).trim(); save(); }, after: function (t) { if (t === "stay") setTimeout(function () { lyOpen(); }, 0); else lyGo(t); }, setPref: lySetPref,
            lang: S.lang, setLang: function (l, keep) { S.lang = l; save(); applyLang(); setTimeout(function () { lyOpen(0, keep); }, 0); } } : null, autoPlan: !!ex.autoPlan, focusId: ex.focusId || "", planObjs: JSON.parse(JSON.stringify({ lines: S.plan.lines, pts: S.plan.pts, sond: S.plan.sond, wl: S.plan.wl, geb: S.plan.geb, areas: S.plan.areas, notes: S.plan.notes })), planScale: (S.plan.cal && S.plan.cal.scale) || 0,
          onSave: function (M, cal, fns) { var bs = ["luft", "luftstr", "grau", "kataster", "leer", "av"].indexOf(fns.base) >= 0 ? fns.base : "farbe", keep = S.karte.bg; S.karte = { lines: M.lines, pts: M.pts, sond: M.sond, notes: M.notes || [], areas: M.areas || [], wl: M.wl || [], geb: M.geb || [], dxf: M.dxf || null, flc: M.flc && Object.keys(M.flc).length ? M.flc : undefined, base: bs, bg: keep, overlay: fns.overlay ? (fns.overlay.ref === "plan" ? Object.assign({}, fns.overlay, { img: undefined, w: undefined, h: undefined }) : fns.overlay) : null }; save(); },
          onApply: function (M, cal, lenFn, fns) { var sn = snapState(), n0 = KVE.calc(S, LV).sum.netto, st = karteApply(M, cfg, Object.assign({ src: "karte" }, fns) && lenFn, Object.assign({ src: "karte" }, fns)), bs = ["luft", "luftstr", "grau", "kataster", "leer", "av"].indexOf(fns.base) >= 0 ? fns.base : "farbe", keep = S.karte.bg;
            if (fns.planCleared) { ["lines", "pts", "sond", "wl", "geb", "areas", "notes"].forEach(function (k) { S.plan[k] = []; }); }
            S.karte = { lines: M.lines, pts: M.pts, sond: M.sond, notes: M.notes || [], areas: M.areas || [], wl: M.wl || [], geb: M.geb || [], dxf: M.dxf || null, flc: M.flc && Object.keys(M.flc).length ? M.flc : undefined, base: bs, bg: keep, overlay: fns.overlay ? (fns.overlay.ref === "plan" ? Object.assign({}, fns.overlay, { img: undefined, w: undefined, h: undefined }) : fns.overlay) : null }; syncDerived(cfg, st); save(); renderForm(); scheduleResult(); applyToast(n0, fns.chg, fill(tt("km_done"), st) + (st.z ? " ⚠ " + fill(tt("km_zero"), st) : "") + (st.x ? " ⚠ " + fill(tt("km_conflict"), st) : "") + (st.air ? " ⚠ " + fill(tt("km_air"), { m: KARTE.fmt(st.air) }) : "") + delMsg(st), sn, ex.layoutA); cacheSitu(); }
        });
      }).catch(function (err) { if (window.console && err && err.message !== "leaflet") console.error(err); b.disabled = false; m.className = "hint kmmsg reqmsg"; m.textContent = tt("km_offline"); });
  }
  function trasseEl(cfg) {
    var w = document.createElement("div"); w.className = "field kmfield"; var tab = S.tab;
    var b = document.createElement("button"); b.type = "button"; b.className = "btn small"; b.id = "kmOpen"; b.textContent = tt("km_btn"); w.appendChild(b);
    var m = document.createElement("p"); m.className = "hint kmmsg"; m.setAttribute("role", "status"); w.appendChild(m);
    var u = cfg.uid, ls = (S.karte.lines || []).filter(function (l) { return u && l.rid === u; }), ps = (S.karte.pts || []).filter(function (p) { return u && p.sid === u; });
    var as = (S.karte.areas || []).filter(function (f) { return u && f.rid === u; });
    var wls = (S.karte.wl || []).filter(function (p) { return u && p.sid === u; }), gbs = (S.karte.geb || []).filter(function (p) { return u && p.sid === u; });
    var anyK = S.karte.lines.length || S.karte.pts.length || (S.karte.areas || []).length || (S.karte.wl || []).length || (S.karte.geb || []).length || S.karte.sond.length || S.karte.notes.length || S.karte.overlay;
    if (anyK) { var xb = document.createElement("button"); xb.type = "button"; xb.className = "btn ghost small"; xb.textContent = tt("ex_btn"); xb.addEventListener("click", exportOpen); w.appendChild(xb); }
    if (tab === "schacht" ? ps.length : tab === "belag" ? as.length : tab === "werkloch" ? wls.length : tab === "geb" ? gbs.length : ls.length) {
      var pv = KARTE.preview(ls.map(function (l) { return l.pts; }), tt, tab === "schacht" ? ps.map(function (p) { return p.pt; }) : [], tab === "belag" ? as.map(function (f) { return f.pts; }) : [], tab === "werkloch" ? wls.map(function (p) { return p.pt; }) : [], tab === "geb" ? gbs.map(function (p) { return p.pt; }) : []); if (pv) w.appendChild(pv);
    }
    var first = (tab === "schacht" ? ps : tab === "belag" ? as : tab === "werkloch" ? wls : tab === "geb" ? gbs : ls)[0];
    b.addEventListener("click", function () { openKarte(cfg, tab, b, m, first ? { focusId: first.id } : null); });
    return w;
  }
  /* Pflichtangaben je Datensatz */
  function reqInfo(tab, c) {   /* [Bezeichnung, erfüllt, Feld] */
    var ch = [["f_name", String(c.name || "").trim() !== "", "name"]];
    if (tab === "graben") { if (num(c.L, 0) > 0) ch.push(["f_T", num(c.T, 0) > 0, "T"], ["f_n", c.rohrSystem === "block" || num(c.n, 0) > 0, "n"]); }   /* Länge ist keine Pflicht (Datensatz kann nur ein Deckel/Schacht sein); Tiefe und Rohre nur mit Länge */
    else if (tab === "schacht") ch.push(["f_typ", !!c.typ, "typ"]);
    else if (tab === "werkloch") ch.push(["f_ts", ["ts", "bo", "sg", "zs"].some(function (k) { return num(c[k], 0) > 0; }), "ts"]);
    else if (tab === "fund") ch.push(["f_vk", !!(c.vk || c.kvs), "vk"]);
    else if (tab === "geb") ch.push(["f_n", num(c.n, 0) > 0, "n"]);
    else if (tab === "belag" && c.indiv) ch.push(["f_B", num(c.B, 0) > 0, "B"], ["f_Lbel", num(c.L, 0) > 0, "L"]);
    var mm = ch.filter(function (x) { return !x[1]; }), miss = mm.map(function (x) { return tt(x[0]).replace(/ \[.*\]/, ""); });
    return { tot: ch.length, ok: ch.length - miss.length, miss: miss, keys: mm.map(function (x) { return x[2]; }) };
  }
  /* UX-Runde P2: fehlende Pflichtangaben im ganzen Projekt – Datensätze mit Positionen, von Hand geänderte und der gerade bearbeitete */
  var REQTABS = ["graben", "schacht", "werkloch", "fund", "geb", "belag"];
  function recTouched(tab, r) { var d = newRec(tab, 1); return Object.keys(r).some(function (k) { return ["uid", "name", "x", "free", "fromMap", "lineMap"].indexOf(k) < 0 && JSON.stringify(r[k]) !== JSON.stringify(d[k]); }); }
  function reqAll(out) {
    var hasL = {}, res = []; (out ? out.elems : []).forEach(function (e) { if (e.lines.length) hasL[e.tab + ":" + e.idx] = 1; });
    REQTABS.forEach(function (tab) { (S.recs[tab] || []).forEach(function (r, i) {
      if (!(hasL[tab + ":" + i] || recTouched(tab, r) || (S.tab === tab && S.idx[tab] === i))) return;
      var q = reqInfo(tab, r); q.miss.forEach(function (m, j) { res.push({ tab: tab, idx: i, el: r.name || tt("tab_" + tab) + " " + (i + 1), lab: m, key: q.keys[j] }); });
    }); });
    return res;
  }
  function recOnMap(tab, i) { var r = (S.recs[tab] || [])[i], u = r && r.uid, K = S.karte || {}; if (!u) return false; return [["lines", "rid"], ["pts", "sid"], ["wl", "sid"], ["geb", "sid"], ["areas", "rid"]].some(function (a) { return (K[a[0]] || []).some(function (o) { return o[a[1]] === u; }); }); }
  function reqGo(x) { return '<a href="#" class="wgo" data-gof="' + x.tab + ":" + x.idx + ":" + x.key + '">' + esc(tt("tab_" + x.tab) + " · " + x.el) + "</a>: " + esc(x.lab); }
  function emptyKost() {   /* UX-Runde P6: leerer Zustand statt Nulltabelle */
    return '<div class="lyempty"><p class="lyempty-t">' + esc(tt("ly_emptyK")) + '</p><div class="lyempty-b"><button type="button" class="btn small" data-lyk="tools">' + esc(tt("ly_emptyGo")) + "</button></div></div>";   /* Wegweiser zur Werkzeugspalte (kein zweiter Zeichenbefehl, vgl. P3) */
  }
  function isEmptyOut(out) { return !(out.sum.zwischen > 0) && !out.nOffen; }
  function reqEl(tab, c) {
    var p = document.createElement("p"); if (tab === "hon" || tab === "allg") return p;
    var r = reqInfo(tab, c); p.className = "reqline " + (r.miss.length ? "open" : "ok");
    p.textContent = r.miss.length ? fill(tt("ux_reqOpen"), { a: r.ok, b: r.tot }) + " – " + tt("ux_reqMiss") + " " + r.miss.join(", ") : "✓ " + tt("ux_reqOk");
    return p;
  }
  var recListOpen = false;
  function recListEl(list, cur) {
    var d = document.createElement("details"); d.className = "reclist"; if (list.length < 2) { d.hidden = true; return d; } d.open = recListOpen;
    d.addEventListener("toggle", function () { recListOpen = d.open; });
    d.innerHTML = "<summary>" + esc(tt("ux_recAll")) + " (" + list.length + ')</summary><input type="search" class="recq" aria-label="' + esc(tt("ux_recSearch")) + '" placeholder="' + esc(tt("ux_recSearch")) + '"><ul class="recul"></ul>';
    var ul = d.querySelector("ul"), q = d.querySelector("input");
    function fillList() {
      var f = q.value.trim().toLowerCase(); ul.innerHTML = "";
      list.forEach(function (r, i) {
        if (f && String(r.name || "").toLowerCase().indexOf(f) < 0) return;
        var ok = !reqInfo(S.tab, r).miss.length, li = document.createElement("li");
        li.innerHTML = '<button type="button" data-recgo="' + i + '"' + (i === cur ? ' aria-current="true"' : "") + ">" + (i + 1) + ". " + esc(r.name || "–") + ' <span class="' + (ok ? "ok" : "open") + '">' + (ok ? "✓" : "⚠ " + esc(tt("ux_reqShort"))) + "</span></button>";
        ul.appendChild(li);
      });
      if (!ul.children.length) ul.innerHTML = '<li class="kmnote">' + esc(tt("km_none")) + "</li>";
    }
    q.addEventListener("input", fillList); fillList(); return d;
  }

  /* Reiter Plan: PDF/Bild einsetzen, kalibrieren, Linien/Schächte/Sondagen setzen */
  var planSrc = null;
  function planEl() {
    var w = document.createElement("div"); w.className = "elbody formbody planbox"; var P = S.plan;
    var h = document.createElement("p"); h.className = "hint"; h.textContent = tt("pl_intro"); w.appendChild(h);
    var f = document.createElement("div"); f.className = "field";
    f.innerHTML = '<label for="plFile">' + esc(tt("pl_file")) + '</label><input type="file" id="plFile" accept=".pdf,application/pdf,image/*">';
    var msg = document.createElement("p"); msg.className = "hint kmmsg"; msg.setAttribute("role", "status"); f.appendChild(msg); w.appendChild(f);
    var pg = document.createElement("div"); pg.className = "field"; pg.hidden = true; w.appendChild(pg);
    function setPlan(r) {
      var sn = snapState(); S.plan = { img: r.img, w: r.w, h: r.h, grid: r.grid || null, words: r.words || [], cal: r.mpp ? { scale: r.mpp, m: r.w * r.mpp, a: [0, r.h / 2], b: [r.w, r.h / 2], auto: r.ratio } : {}, lines: [], pts: [], sond: [], notes: [], areas: [], wl: [], geb: [] }; sondSync(); save(); renderForm(); undoToast(r.mpp ? fill(tt("pl_loadedAuto"), { r: r.ratio }) : tt("pl_loaded"), sn);
    }
    f.querySelector("input").addEventListener("change", function (e) {
      var file = e.target.files[0]; if (!file) return; msg.className = "hint kmmsg"; msg.textContent = tt("pl_reading"); planSrc = null;
      KARTE.planSource(file).then(function (src) {
        planSrc = src; msg.textContent = "";
        if (src.pages > 1) {
          pg.hidden = false; pg.innerHTML = '<label for="plPage">' + esc(tt("pl_page")) + '</label><select id="plPage">' + Array.apply(null, Array(src.pages)).map(function (_, i) { return '<option value="' + (i + 1) + '">' + (i + 1) + " / " + src.pages + "</option>"; }).join("") + '</select> <button type="button" class="btn small" id="plPageGo">' + esc(tt("pl_pageGo")) + "</button>";
          pg.querySelector("button").addEventListener("click", function () { msg.textContent = tt("pl_reading"); src.render(+pg.querySelector("select").value).then(setPlan).catch(function () { msg.className = "hint kmmsg reqmsg"; msg.textContent = tt("pl_err"); }); });
        } else src.render(1).then(setPlan);
      }).catch(function () { msg.className = "hint kmmsg reqmsg"; msg.textContent = tt("pl_err"); });
    });
    if (P.img) {
      var c = P.cal && P.cal.scale, st = document.createElement("p"); st.className = "reqline " + (c ? "ok" : "open");
      st.textContent = (c ? "✓ " + (P.cal.auto ? fill(tt("pl_calAuto"), { r: P.cal.auto, s: Math.round(P.cal.scale * 1000) / 1000 }) : fill(tt("pl_calOk"), { m: KARTE.fmt(P.cal.m), s: Math.round(P.cal.scale * 1000) / 1000 })) : "⚠ " + tt("pl_calNo")) + " · " + fill(tt("km_total"), { m: KARTE.fmt(P.lines.reduce(function (a, l) { return a + (c ? KARTE.total([l.pts]) * P.cal.scale : 0); }, 0)), n: P.lines.length, s: P.pts.length, o: P.sond.length });
      w.appendChild(st);
      var pv = KARTE.planPreview(P, tt); if (pv) w.appendChild(pv);
      var hn = document.createElement("p"); hn.className = "hint"; hn.textContent = tt("pl_mapHint"); w.appendChild(hn);
      var bt = document.createElement("div"); bt.className = "toolrow";
      bt.innerHTML = '<button type="button" class="btn" id="plOpen">' + esc(tt("pl_open")) + '</button><button type="button" class="btn" id="plMap">' + esc(tt("pl_toMap")) + '</button><button type="button" class="btn ghost" id="plExp">' + esc(tt("ex_btn")) + '</button><button type="button" class="btn ghost small del" id="plDel">' + esc(tt("pl_remove")) + "</button>";
      w.appendChild(bt);
      bt.querySelector("#plExp").addEventListener("click", exportOpen);
      bt.querySelector("#plMap").addEventListener("click", function () {
        var pb = bt.querySelector("#plMap"), mm = document.createElement("p"); mm.className = "hint kmmsg"; mm.setAttribute("role", "status"); bt.insertAdjacentElement("afterend", mm);
        openKarte(null, "plan", pb, mm, { autoPlan: true, focus: "#plMap" });
      });
      bt.querySelector("#plDel").addEventListener("click", function () { var sn = snapState(); S.plan = { img: "", w: 0, h: 0, cal: {}, lines: [], pts: [], sond: [], notes: [], areas: [], wl: [], geb: [] }; sondSync(); save(); renderForm(); undoToast(tt("pl_removed"), sn); });
      bt.querySelector("#plOpen").addEventListener("click", function () {
        msg.className = "hint kmmsg"; msg.textContent = tt("km_loading");
        KARTE.load().then(function () {
          msg.textContent = "";
          KARTE.open({ kind: "plan", zT: zT, tt: tt, lang: S.lang, cat: karteCat(), labels: mkLabels, xsec: xsecHtml, plan: { img: P.img, w: P.w, h: P.h, cal: P.cal }, model: { lines: JSON.parse(JSON.stringify(P.lines)), pts: JSON.parse(JSON.stringify(P.pts)), sond: JSON.parse(JSON.stringify(P.sond)), notes: JSON.parse(JSON.stringify(P.notes || [])), areas: JSON.parse(JSON.stringify(P.areas || [])), wl: JSON.parse(JSON.stringify(P.wl || [])), geb: JSON.parse(JSON.stringify(P.geb || [])), flc: P.flc ? JSON.parse(JSON.stringify(P.flc)) : undefined },
            defRohr: { sys: "k55", dn: "55", len: "10", n: "1" }, defTyp: "KES150", defGeb: { cm: "", abd: "hauff" }, defBelag: { bk: "gehweg", d: "0.08", wi: "B" }, recName: function (id) { return recName("graben")(id) || recName("schacht")(id) || recName("belag")(id) || recName("werkloch")(id) || recName("geb")(id); },
            onClose: function () { var o = $("#plOpen"); if (o) o.focus(); },
            onSave: function (M, cal) { S.plan.areas = M.areas || []; S.plan.wl = M.wl || []; S.plan.geb = M.geb || []; S.plan.cal = cal; S.plan.lines = M.lines; S.plan.pts = M.pts; S.plan.sond = M.sond; S.plan.notes = M.notes || []; S.plan.flc = M.flc && Object.keys(M.flc).length ? M.flc : undefined; save(); },
            onApply: function (M, cal, lenFn, fns) { var sn = snapState(), n0 = KVE.calc(S, LV).sum.netto, st2 = karteApply(M, null, lenFn, Object.assign({ src: "plan" }, fns)); S.plan.areas = M.areas || []; S.plan.wl = M.wl || []; S.plan.geb = M.geb || []; S.plan.cal = cal; S.plan.lines = M.lines; S.plan.pts = M.pts; S.plan.sond = M.sond; S.plan.notes = M.notes || []; syncDerived(null, st2); save(); renderForm(); renderResult(); applyToast(n0, fns.chg, fill(tt("km_done"), st2) + (st2.x ? " ⚠ " + fill(tt("km_conflict"), st2) : "") + delMsg(st2), sn, false); }
          });
        }).catch(function () { msg.className = "hint kmmsg reqmsg"; msg.textContent = tt("km_offline"); });
      });
    }
    return w;
  }
  function renderForm() {
    var host = $("#form"); host.innerHTML = "";
    var h = document.createElement("h2"); h.innerHTML = '<span class="num">1</span>' + esc(tt("ht_" + S.tab)); host.appendChild(h);
    $("#main").classList.toggle("planmode", S.tab === "plan");
    if (S.tab === "par") { host.appendChild(parEl()); renderTabs(); return; }
    if (S.tab === "parz") { host.appendChild(parzEl()); renderTabs(); return; }
    if (S.tab === "plan") { host.appendChild(planEl()); renderTabs(); return; }
    var list = S.recs[S.tab], i = S.idx[S.tab], cfg = rec();
    var nav = document.createElement("div"); nav.className = "recnav";
    nav.innerHTML = '<button type="button" class="btn ghost small" data-rec="prev" aria-label="' + esc(tt("ux_prev")) + '" title="' + esc(tt("ux_prev")) + '"' + (i <= 0 ? " disabled" : "") + '>◀</button><span class="recpos">' + esc(tt("rec")) + " <b>" + (i + 1) + "</b> " + esc(tt("of")) + " " + list.length +
      '<br><span class="ctx" id="recName">' + esc(cfg.name) + '</span></span><button type="button" class="btn ghost small" data-rec="next" aria-label="' + esc(tt("ux_next")) + '" title="' + esc(tt("ux_next")) + '"' + (i >= list.length - 1 ? " disabled" : "") + ">▶</button>" +
      '<span class="sp"></span><button type="button" class="btn small" data-rec="new">' + esc(tt("recNew")) + '</button><button type="button" class="btn ghost small" data-rec="dup">' + esc(tt("recDup")) + '</button><button type="button" class="btn ghost small del" data-rec="del">' + esc(tt("recDel")) + "</button>";
    host.appendChild(nav); var oe = orphanEl(); if (oe) host.appendChild(oe);
    if (S.tab === "rohr") host.appendChild(grabenRohrEl());
    if ((F[S.tab] || []).some(function (f) { return f.t === "trasse"; })) { var te = trasseEl(cfg); te.classList.add("kmtop"); host.appendChild(te); }   /* Karte/Vorschau des gewählten Datensatzes direkt oben */
    host.appendChild(recListEl(list, i)); host.appendChild(reqEl(S.tab, cfg));
    var fig = document.createElement("figure"); fig.className = "fig"; fig.innerHTML = '<div id="figsvg"></div>'; host.appendChild(fig);
    var body = document.createElement("div"); body.className = "elbody formbody";
    var halfBox = null;
    F[S.tab].forEach(function (f) {
      if (f.show && !f.show(cfg)) return;
      var tgt = body;
      if (f.half) { if (!halfBox) { halfBox = document.createElement("div"); halfBox.className = "row2"; body.appendChild(halfBox); } tgt = halfBox; } else halfBox = null;
      if (f.sec) { var h4 = document.createElement("h3"); h4.className = "sec"; h4.textContent = tt(f.sec); body.appendChild(h4); return; }
      if (f.t === "trasse") return;   /* steht oben (kmtop) */
      if (f.t === "blockList") { tgt.appendChild(blockListEl(cfg)); return; }
      if (f.t === "ktBlock") { tgt.appendChild(ktEl(cfg)); return; }
      if (f.t === "abzwList") { tgt.appendChild(abzwListEl(cfg)); return; }
      if (f.t === "opts") { tgt.appendChild(optsEl(cfg)); return; }
      if (f.t === "phases") { tgt.appendChild(phasesEl(cfg)); return; }
      if (f.t === "honFak") { tgt.appendChild(honFakEl()); return; }
      if (f.t === "honVarHint") { var vh = document.createElement("p"); vh.className = "hint"; vh.textContent = tt("hx_var"); tgt.appendChild(vh); return; }
      if (f.t === "honRes") { var hr = document.createElement("div"); hr.id = "honres"; tgt.appendChild(hr); return; }
      if (f.t === "honB") { if (cfg.src === "man") tgt.appendChild(fieldEl(cfg, { id: "B", t: "num", labKey: "f_hB" })); else { var d = document.createElement("div"); d.className = "field"; d.innerHTML = '<label for="honBv">B [CHF]</label><input type="text" id="honBv" readonly>'; tgt.appendChild(d); } return; }
      if (f.t === "printDraw") { var pd = document.createElement("div"); pd.className = "check"; pd.innerHTML = '<input type="checkbox" id="fPrintDraw"' + (S.ui.printDraw ? " checked" : "") + '><label for="fPrintDraw">' + esc(tt("f_printDraw")) + "</label>"; tgt.appendChild(pd);
        pd.querySelector("input").addEventListener("change", function () { S.ui.printDraw = this.checked; save(); renderResult(); }); return; }
      if (f.t === "zub") { var zb = document.createElement("div"); zb.id = "zubbox"; tgt.appendChild(zb); zubRender(); return; }
      if (f.t === "rohrLists") { var ls = document.createElement("div"); ls.className = "lists";
        ls.appendChild(listEl(cfg, "rohre", KVE.ROH, "l_rohre", "m")); ls.appendChild(listEl(cfg, "schn", KVE.ROH, "l_schn", "St"));
        ls.appendChild(listEl(cfg, "boe", KVE.BOE, "l_boe", "St")); ls.appendChild(listEl(cfg, "muf", KVE.MUF, "l_muf", "St")); tgt.appendChild(ls); return; }
      tgt.appendChild(fieldEl(f.glob ? S : cfg, f));
    });
    host.appendChild(body);
    var ni = ALLTABS.indexOf(S.tab) + 1;
    if (ni < ALLTABS.length) { var nx = document.createElement("div"); nx.className = "nextrow"; nx.innerHTML = '<button type="button" class="btn" data-nexttab="' + ALLTABS[ni] + '">' + esc(fill(tt("ux_nextTab"), { t: tt("tab_" + ALLTABS[ni]) })) + "</button>"; host.appendChild(nx); }
    if (S.tab !== "hon") { var xb = xBlockEl(cfg); if (xb) host.appendChild(xb); host.appendChild(freeEl(cfg)); }
    refreshFig(); if (S.tab === "hon") refreshHon();
    renderTabs();
    host.querySelectorAll("input[inputmode=decimal], input.numin").forEach(function (e) { if (window.numCheck) numCheck(e); });
    aussenReq();
    var tc = $("#tabCur"); if (tc && tc.scrollIntoView && $("#tabs").scrollWidth > $("#tabs").clientWidth) tc.scrollIntoView({ block: "nearest", inline: "center" });
  }
  /* Reiter «Parzellen» (Datensätze, klassisch) und gleichnamiger Reiter unten im Planungsfokus: gleiche Bearbeitung (PARZ), Abfrage swisstopo */
  var pzCx = { S: function () { return S; }, save: function () { save(); }, rerender: function () { renderResult(); }, tt: function (k) { return tt(k); }, fill: function (a, b) { return fill(a, b); } };
  function parzRefresh() {
    var ao = document.activeElement, ed = function (e) { return ao && e.contains(ao) && /INPUT|TEXTAREA/.test(ao.tagName); };   /* nicht mitten im Tippen neu zeichnen */
    var h = document.querySelector("#form .pzhost"); if (h && S.tab === "parz" && !ed(h)) h.innerHTML = PARZ.html(S, tt, fill);
    var d = document.getElementById("lyP_parz"); if (d && !ed(d)) d.innerHTML = PARZ.html(S, tt, fill, "dock");
    var n = (S.parz.items || []).length; [].forEach.call(document.querySelectorAll('[data-cnt="parz"]'), function (c) { c.textContent = n ? "(" + n + ")" : ""; });
  }
  /* Kostenteiler (Baukooperation): Partner, Anteil in % und Mehrkosten je Graben-Datensatz */
  function ktEl(cfg) {
    var w = document.createElement("div"); w.className = "ktbox";
    if (!cfg.kt || typeof cfg.kt !== "object") cfg.kt = { on: false, p: [] }; if (!Array.isArray(cfg.kt.p)) cfg.kt.p = [];
    var K = cfg.kt, spn = function () { return Math.round((100 - K.p.reduce(function (s, p) { return s + num(p.pct, 0); }, 0)) * 10) / 10; };
    function draw() {
      var koop = KT.isKoop(S, cfg), on = !!K.on;
      w.innerHTML = '<div class="check"><input type="checkbox" id="ktOn"' + (on ? " checked" : "") + '><label for="ktOn">' + esc(tt("kt_on")) + "</label></div>" +
        (on ? (koop ? '<p class="hint reqmsg">' + esc(tt("kt_koop")) + "</p>" : "") + '<p class="hint">' + esc(tt("kt_hint")) + '</p><table class="cost ktt"><thead><tr><th scope="col">' + esc(tt("kt_c_n")) + '</th><th scope="col" class="num">' + esc(tt("kt_c_p")) + '</th><th scope="col" class="num">' + esc(tt("kt_c_m")) + '</th><th scope="col"><span class="vh">' + esc(tt("kt_del")) + "</span></th></tr></thead><tbody>" +
          K.p.map(function (p, i) { return '<tr><td><input type="text" class="mid" data-ktf="n" data-i="' + i + '" value="' + esc(p.n || "") + '" aria-label="' + esc(tt("kt_c_n")) + " " + (i + 1) + '"></td><td class="num"><input type="text" inputmode="decimal" class="mini" data-ktf="pct" data-i="' + i + '" value="' + esc(p.pct || "") + '" aria-label="' + esc(tt("kt_c_p")) + " " + (i + 1) + '"></td><td class="num"><input type="text" inputmode="decimal" class="mini" data-ktf="mehr" data-i="' + i + '" value="' + esc(p.mehr || "") + '" aria-label="' + esc(tt("kt_c_m")) + " " + (i + 1) + '"></td><td><button type="button" class="btn ghost small" data-ktdel="' + i + '" aria-label="' + esc(tt("kt_del")) + '">×</button></td></tr>'; }).join("") +
          '</tbody></table><p class="ktsw" role="status">' + esc(tt("kt_sw")) + ' <b id="ktSw">' + spn() + ' %</b></p><button type="button" class="btn ghost small" data-ktadd="1">' + esc(tt("kt_add")) + "</button>" : "");
      [].forEach.call(w.querySelectorAll("input[inputmode=decimal]"), function (e) { if (window.numCheck) numCheck(e); });
    }
    w.addEventListener("change", function (e) { if (e.target.id !== "ktOn") return; K.on = e.target.checked; if (K.on && !K.p.length) K.p.push({ n: "", pct: "", mehr: "" }); save(); draw(); renderResult(); });
    w.addEventListener("input", function (e) { var f = e.target.getAttribute && e.target.getAttribute("data-ktf"); if (!f) return; var p = K.p[+e.target.getAttribute("data-i")]; if (!p) return; p[f] = e.target.value; var sw = w.querySelector("#ktSw"); if (sw) sw.textContent = spn() + " %"; save(); renderResult(); });
    w.addEventListener("click", function (e) {
      var d = e.target.closest("[data-ktdel]"), a = e.target.closest("[data-ktadd]");
      if (d) { K.p.splice(+d.getAttribute("data-ktdel"), 1); save(); draw(); renderResult(); } else if (a) { K.p.push({ n: "", pct: "", mehr: "" }); save(); draw(); renderResult(); var ins = w.querySelectorAll('input[data-ktf="n"]'); if (ins.length) ins[ins.length - 1].focus(); }
    });
    draw(); return w;
  }
  function parzEl() { var w = document.createElement("div"); w.className = "elbody formbody pzhost"; w.innerHTML = PARZ.html(S, tt, fill); return w; }
  function parEl() {
    var w = document.createElement("div"); w.className = "elbody formbody";
    var P = S.par, rows = [["dichte", S], ["mwst", S], ["reserve", S], ["genau", S], ["ns", P], ["deckG", P], ["deckS", P], ["deckK", P], ["gehMin", P], ["gehMax", P], ["strMin", P], ["strMax", P], ["kanMin", P], ["kanMax", P]];
    var h = '<p class="hint">' + esc(tt("parH")) + '</p><table class="cost ptab"><tbody>' + rows.map(function (r) { return "<tr><td>" + esc(tt("p_" + r[0])) + '</td><td class="num"><input class="mini" data-p="' + r[0] + '" data-o="' + (r[1] === S ? "S" : "P") + '" aria-label="' + esc(tt("p_" + r[0])) + '" value="' + esc(r[1][r[0]] == null ? ({ reserve: "0", genau: "10" }[r[0]] || "") : r[1][r[0]]) + '"></td></tr>'; }).join("") + "</tbody></table>";
    h += "<h3>" + esc(tt("dimT")) + '</h3><table class="cost ptab"><tbody>';
    [["wl", function (k) { return tt("tab_werkloch") + " " + String(tt("f_" + k)).replace(/ \[.*\]/, ""); }], ["fund", function (k) { return tt("s_fund") + " " + k; }]].forEach(function (g) {
      Object.keys(S.D[g[0]]).forEach(function (k) { h += "<tr><td>" + esc(g[1](k)) + "</td>" + [0, 1, 2].map(function (i) { return '<td class="num"><input class="mini" data-d="' + g[0] + "|" + esc(k) + "|" + i + '" value="' + S.D[g[0]][k][i] + '" aria-label="' + esc(g[1](k)) + " " + "LBH"[i] + '"></td>'; }).join("") + "</tr>"; });
    });
    h += "</tbody></table>";
    var A = autoSet(), keys = Object.keys(LV), per = {}, auto = 0, no = 0;
    keys.forEach(function (p) { if (A[p]) auto++; var t = XT(p); if (LVTABS.indexOf(t) >= 0) per[t] = (per[t] || 0) + 1; else no++; });
    h += "<h4>" + esc(tt("covT")) + '</h4><table class="cost ptab"><tbody><tr><td>' + esc(tt("covAll")) + '</td><td class="num">' + keys.length + "</td></tr><tr><td>" + esc(tt("covAuto")) + '</td><td class="num">' + auto + "</td></tr>" +
      LVTABS.filter(function (t) { return per[t]; }).map(function (t) { return "<tr><td>" + esc(tt("covX")) + " " + esc(tt("tab_" + t)) + '</td><td class="num">' + per[t] + "</td></tr>"; }).join("") +
      '<tr class="sum"><td>' + esc(tt("covNo")) + '</td><td class="num">' + no + "</td></tr></tbody></table>";
    var nfr = Object.keys(LV_FR).length;
    h += "<h4>" + esc(tt("langT")) + '</h4><ul class="doclist"><li>' + esc(fill(tt("langFR"), { n: nfr, m: keys.length })) + "</li><li>" + esc(fill(tt("langIT"), { n: Object.keys(LV_IT).length, m: keys.length })) + "</li>" +
      Object.keys(LV_PDIFF).map(function (k) { return "<li>" + esc(tt("pdiffT")) + ": " + esc(k) + " – CHF " + chf(LV_PDIFF[k][0]) + " ↔ " + chf(LV_PDIFF[k][1]) + "</li>"; }).join("") + "</ul>";
    w.innerHTML = h;
    w.querySelectorAll("input[data-p]").forEach(function (i) { i.addEventListener("input", function () { (i.dataset.o === "S" ? S : S.par)[i.dataset.p] = i.value; save(); scheduleResult(); if (i.dataset.p === "genau") phaseSel(); }); });
    w.querySelectorAll("input[data-d]").forEach(function (i) { i.addEventListener("input", function () { var a = i.dataset.d.split("|"); S.D[a[0]][a[1]][+a[2]] = num(i.value, 0); save(); scheduleResult(); }); });
    return w;
  }

  /* ---------- Ergebnis ---------- */
  var ORDER = ["g_bauwerk", "g_belag", "g_deponieBelag", "g_abbruch", "g_aushub", "g_ersch", "g_spries", "g_zone", "g_rohr", "g_verf", "g_zwl", "g_deponie", "g_belagNeu", "g_abdeckung", "g_fremd", "g_schutz", "g_boesch", "g_zus", "g_weitere", "g_pausch", "g_vorarbeiten", "g_be", "g_frei"];
  function openText(l) { return fill(tt("w_" + l.tk), l.args); }
  function mwLab(pct) { return String(tt("k_mwst")).replace(/\s*[\d.,]+\s*%\s*$/, "") + " " + qf(r2(pct)) + " %"; }   /* MWST-Bezeichnung mit dem tatsächlichen Satz (statt fix 8.1 %) */
  function ofBtn(l, lab) { return l.tk && l.tk !== "freiKeinEP" ? '<p class="ofrow no-print"><button type="button" class="btn ghost small" data-act="offen" data-ofk="' + esc(l.tk + "|" + l.unit) + '">' + esc(tt(lab)) + "</button></p>" : ""; }
  function rowHtml(l) {
    if (l.flag === "offen") {
      return '<tr class="open"><td class="art"><span class="badge">' + esc(tt("c_offenTag")) + "</span></td><td>" + esc(l.text || openText(l)) + (l.text ? '<div class="rw">' + esc(openText(l)) + "</div>" : "") +
        (l.rule ? '<div class="rw rule">' + esc(l.rule) + "</div>" : "") + ofBtn(l, "of_rowBtn") + '</td><td class="num">' + qf(l.qty) + "</td><td>" + esc(uT(l.unit)) + '</td><td class="num">—</td><td class="num">—</td></tr>';
    }
    var erf = l.flag === "erfasst", cls = l.flag === "ausserLV" ? "bad" : l.flag === "epGeaendert" || erf ? "chg" : "", mark = l.flag === "ausserLV" ? " ⚠" : l.flag === "epGeaendert" || erf ? " ✎" : "";
    var txt = /^\d{3}\//.test(l.key) ? lvT(l.key) : erf ? (l.text || openText(l)) : l.text, ctx = /^\d{3}\//.test(l.key) ? lvC(l.key) : erf ? tt("c_erfTag") : l.ctx;
    if (erf) return '<tr class="chg erf"><td class="art"><span class="badge erf">' + esc(tt("c_erfBadge")) + "</span></td><td>" + '<span class="ctx">' + esc(ctx) + "</span><div>" + esc(txt) + mark + "</div>" + (l.text ? '<div class="rw">' + esc(openText(l)) + "</div>" : "") +
      (l.why ? '<div class="rw">' + esc(tt("of_why")) + ": " + esc(l.why) + "</div>" : "") + (l.rule ? '<div class="rw rule">' + esc(l.rule) + "</div>" : "") + ofBtn(l, "of_rowEdit") + '</td><td class="num">' + qf(l.qty) + "</td><td>" + esc(uT(l.unit)) + '</td><td class="num">' + chf(l.ep) + '</td><td class="num">' + chf(l.total) + "</td></tr>";
    return '<tr class="' + cls + '"><td class="art" data-k="' + esc(l.key) + '">' + esc(l.key) + (l.ks === "Belag" ? '<sup class="ks">B</sup>' : "") + "</td><td>" + (ctx ? '<span class="ctx">' + esc(ctx) + "</span>" : "") + "<div>" + esc(txt) + mark + "</div>" +
      (l.rule ? '<div class="rw rule">' + esc(l.rule) + "</div>" : "") + '</td><td class="num">' + qf(l.qty) + "</td><td>" + esc(uT(l.unit)) + '</td><td class="num">' + chf(l.ep) + '</td><td class="num">' + chf(l.total) + "</td></tr>";
  }
  function head() { return "<thead><tr><th>" + esc(tt("c_pos")) + "</th><th>" + esc(tt("c_text")) + '</th><th class="num">' + esc(tt("c_qty")) + "</th><th>" + esc(tt("c_unit")) + '</th><th class="num">' + esc(tt("c_ep")) + '</th><th class="num">' + esc(tt("c_tot")) + "</th></tr></thead>"; }
  function groupedRows(lines) { var h = ""; ORDER.forEach(function (g) { var ls = lines.filter(function (l) { return l.grp === g; }); if (!ls.length) return; h += '<tr class="grp"><td colspan="6">' + esc(tt(g)) + "</td></tr>" + ls.map(rowHtml).join(""); }); return h; }
  function blk(id, title, sum, inner, cur, go) {
    var closed = cur ? false : S.ui.closed[id] !== false;   /* Standard: eingeklappt – nur der bearbeitete Datensatz ist offen */
    return '<div class="elres' + (closed ? " closed" : "") + (cur ? " cur" : "") + '" data-id="' + id + '"><button type="button" class="elhead" data-toggle="' + id + '" aria-expanded="' + (closed ? "false" : "true") + '"><span class="elt">' + esc(title) + "</span>" +
      (sum != null ? '<b class="els">' + chf(sum) + "</b>" : "") + "</button>" + '<div class="elres-body">' + (go && !cur ? '<p class="gorow no-print"><a href="#" data-go="' + go + '">✎ ' + esc(tt("recEdit")) + "</a></p>" : "") + inner + "</div></div>";
  }
  function foot(sum) { return '<tfoot><tr><td colspan="5">' + esc(tt("k_sumEl")) + '</td><td class="num">' + chf(sum) + "</td></tr></tfoot>"; }
  function schachtExtra(e) {
    var g = e.geo || {}, c = S.recs.schacht[e.idx], h = "";
    if (!g.ev) return "";
    var lv = g.ev.level, stt = { ok: "sa_ok", info: "sa_ok", amber: "sa_amber", stop: "sa_stop" }[lv];
    h += '<div class="status ' + (lv === "stop" ? "stop" : lv === "amber" ? "amber" : "ok") + ' sa"><p class="stitle">' + esc(tt("h_sa")) + ": " + esc(tt(stt)) + "</p>";
    var rs = g.ev.ids.map(function (id) { return tt("w_" + id); }); if (rs.length) h += "<ul>" + rs.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    var ts = TS[S.lang] || TS.de; h += '<p class="action">' + esc(lv === "stop" ? ts.actionStop : lv === "amber" ? ts.actionAmber : ts.actionOk) + "</p></div>";
    var rows = (g.rows || []).filter(function (rw) { return SP[rw[0]]; });
    if (rows.length) {
      var kg = 0, spare = num(c.spare, 0);
      h += '<h4 class="h5">' + esc(ts.hStueck) + '</h4><table class="stk"><thead><tr><th>' + esc(ts.thArt) + "</th><th>" + esc(ts.thBez) + '</th><th class="num">' + esc(ts.thStk) + '</th><th class="num">' + esc(ts.thTot) + '</th><th class="num">' + esc(ts.thKg) + '</th><th class="no-print">HGC</th></tr></thead><tbody>';
      rows.forEach(function (rw) { var p = SP[rw[0]], tot = rw[0] === "137.787.8" ? spare : rw[1] * g.n, w = p.kg != null ? p.kg * tot : null; if (w) kg += w;
        h += '<tr><td class="art">' + esc(rw[0]) + "</td><td>" + esc(p.n[S.lang] || p.n.de) + (g.incl && !g.ersatz ? '<div class="rw">' + esc(ts.kIncl) + "</div>" : "") + '</td><td class="num">' + (rw[0] === "137.787.8" ? "—" : rw[1]) + '</td><td class="num">' + tot + '</td><td class="num">' + (w != null ? qf(w) + " kg" : "—") + '</td><td class="no-print"><a class="hgc" href="' + esc(hgcLink(rw[0])) + '" target="_blank" rel="noopener">' + esc(ts.hgcOpen) + "</a></td></tr>"; });
      h += '</tbody><tfoot><tr><td colspan="4">' + esc(ts.sumWeight) + '</td><td class="num">' + qf(kg) + ' kg</td><td class="no-print"></td></tr></tfoot></table>';
      if (rows.some(function (rw) { return rw[1] === 2; })) h += '<p class="note">' + esc(ts.note2x) + "</p>";
      h += '<p class="note">' + esc(ts.noteWeights) + "</p>";
    }
    if (g.mass && g.mass.length) {
      h += '<h4 class="h5">' + esc(ts.hMassen) + '</h4><table class="stk"><thead><tr><th>' + esc(ts.thPos) + '</th><th>' + esc(ts.thUnit) + '</th><th class="num">' + esc(ts.thPer) + '</th><th class="num">' + esc(ts.thTot2) + "</th></tr></thead><tbody>" +
        g.mass.map(function (m) { return "<tr><td>" + esc(ts[m[0]] || m[0]) + "</td><td>" + esc(m[1]) + '</td><td class="num">' + qf(m[3]) + '</td><td class="num">' + qf(r2(m[2])) + "</td></tr>"; }).join("") + '</tbody></table><p class="note">' + esc(ts.noteMass) + "</p>";
    }
    if (lv === "stop" || lv === "amber" || c.deviate) {
      h += '<div class="freigabe"><h3>' + esc(ts.fgTitle) + '</h3><table><tbody><tr><th>' + esc(ts.fgReason) + "</th><td>" + esc(c.reason || ts.fgOpen) + "</td></tr><tr><th>" + esc(ts.fgApprover) + "</th><td>" + esc(c.approver || ts.fgOpen) + "</td></tr><tr><th>" + esc(ts.fgJournal) + "</th><td>" + esc(c.journal ? ts.fgYes : ts.fgNo) + '</td></tr></tbody></table><div class="sigline"><div>' + esc(ts.fgSig1) + "</div><div>" + esc(ts.fgSig2) + "</div></div></div>";
    }
    if (S.ui.printDraw) {
      var figs = [];
      if (!g.ersatz && SIMG["PLAN_" + g.shaft]) figs.push(["PLAN_" + g.shaft, ts.planLabel + " " + SHAFTS[g.shaft].plan, SHAFTS[g.shaft].n[S.lang] || SHAFTS[g.shaft].n.de]);
      rows.forEach(function (rw) { if (SIMG[rw[0]]) figs.push([rw[0], rw[0], (SP[rw[0]].n[S.lang] || SP[rw[0]].n.de).split(",")[0]]); });
      if (figs.length) h += '<h4 class="h5">' + esc(ts.hFigs) + '</h4><div class="figs">' + figs.map(function (f) { return '<figure><img src="' + SIMG[f[0]] + '" alt="' + esc(f[1]) + '" loading="lazy" data-lb="' + esc(f[0]) + '"><figcaption><b>' + esc(f[1]) + "</b> · " + esc(f[2]) + "</figcaption></figure>"; }).join("") + "</div>";
    }
    return h;
  }
  function schachtDocs() {
    var ts = TS[S.lang] || TS.de, sch = S.recs.schacht.filter(function (c) { return c.modus !== "deckel" && (num(c.n, 0) > 0); });
    if (!sch.length) return "";
    var intern = typeof RECIPIENT === "string" && RECIPIENT !== "";   /* interne Dokumentablage nur in personalisierten Weitergabe-Versionen, nicht öffentlich */
    var docHref = function (f) { return f ? (DOC_BASE ? DOC_BASE + f : (intern ? DMS_URL : null)) : null; }, li = function (l, f) { var hr = docHref(f); return "<li>" + (hr ? '<a href="' + esc(hr) + '" target="_blank" rel="noopener">' + esc(l) + "</a>" : esc(l)) + "</li>"; };
    var seen = {}, h = "";
    sch.forEach(function (c) { var k = KVE.SCHACHT[c.typ]; if (!k) return; var sh = k.kind === "KS" ? "KS" : k.kind === "PLS" ? "PLS" : k.kind === "ES" ? "ES" : "KES"; if (!seen[sh]) { seen[sh] = 1; h += li(ts.docPlan + " " + SHAFTS[sh].plan + " – " + (SHAFTS[sh].n[S.lang] || SHAFTS[sh].n.de), SHAFTS[sh].docFile); } });
    Object.keys(SP).forEach(function (a) { if (SP[a].doc && lastOut && lastOut.elems.some(function (e) { return e.tab === "schacht" && e.geo && (e.geo.rows || []).some(function (r) { return r[0] === a; }); })) h += li(ts.docDraw + " " + a + " – " + (SP[a].n[S.lang] || SP[a].n.de), SP[a].doc); });
    h += li(ts.docSchema, "Auswahlschema_Schachtbau_und_Abdeckungen_de_fr.pdf") + li(ts.docPcm, "PcM_Info_Schaechte_als_Arbeitsplatz.pdf") + li(ts.docHandbuch, "Handbuch_unter-_und_oberirdischer_Netzbau.docx");
    h += (intern ? '<li><a href="' + esc(DMS_URL) + '" target="_blank" rel="noopener">' + esc(ts.docDms) + '</a></li>' : '') + '<li class="no-print"><a href="' + esc(HGC_CATEGORY) + '" target="_blank" rel="noopener">' + esc(ts.hgcCat) + "</a></li>";
    var refs = (S.lang === "fr" ? ["SCHEMA_FR", "TAB_FR"] : ["SCHEMA_DE", "TAB_DE"]).filter(function (k) { return SIMG[k]; });
    return '<details class="ref no-summary"><summary>' + esc(ts.hDocs) + '</summary><ul class="doclist" style="padding:6px 14px">' + h + '</ul><p class="note" style="margin:6px 14px 12px">' + esc(ts.docNote) + "</p></details>" +
      '<details class="ref no-summary no-print"><summary>' + esc(ts.hRef) + '</summary><div class="figs">' + refs.map(function (k) { return '<figure><img src="' + SIMG[k] + '" alt="' + esc(ts.hRef) + '" loading="lazy" data-lb="' + k + '"></figure>'; }).join("") + "</div></details>" +
      '<details class="ref no-summary"><summary>' + esc(ts.hArg) + '</summary><ul style="font-size:13.5px;padding:8px 14px 12px 32px;margin:0">' + ts.args.map(function (a) { return "<li>" + esc(a) + "</li>"; }).join("") + "</ul></details>" +
      '<details class="ref no-summary no-print"><summary>' + esc(ts.hGloss) + '</summary><dl class="gloss">' + ts.gloss.map(function (g) { return "<dt>" + esc(g[0]) + "</dt><dd>" + esc(g[1]) + "</dd>"; }).join("") + "</dl></details>";
  }

  /* Kostenleiste (immer sichtbar) und mobile Leiste: Netto, Total, Rabattstufe, OFFEN, Warnungen */
  function warnGo(w) { return w.tab ? '<a href="#" class="wgo" data-go="' + w.tab + ":" + w.idx + '">' + esc(tt("tab_" + w.tab) + " · " + w.el) + "</a>: " : ""; }
  function kpiRender(out, hon, n) {
    var s = out.sum, nStop = wl(out).filter(function (w) { return w.sev === "stop"; }).length, nAmb = wl(out).filter(function (w) { return w.sev === "amber"; }).length;
    var hn = r2(hon.reduce(function (a, x) { return a + x[1].net; }, 0)), cell = function (lab, v, cls) { return '<div class="kc' + (cls ? " " + cls : "") + '"><span class="kl">' + esc(lab) + '</span><b class="kv">CHF ' + chf(v) + "</b></div>"; };
    var ph0 = phaseOf(), tags = '<span class="tag">' + esc(fill(tt("ux_stufe"), { s: s.stufe, p: s.pct })) + "</span>" + '<span class="tag tag-ph" title="' + esc(phaseSpan(s.netto)) + '">' + esc(ph0.lab) + "</span>" +
      (out.nOffen ? '<button type="button" class="tag amber tagbtn" data-act="offen" title="' + esc(fill(tt("of_btn"), { n: out.nOffen })) + '">' + esc(fill(tt("ux_offen"), { n: out.nOffen })) + "</button>" : "") +
      (nStop ? '<a href="#warns" class="tag stop">' + esc(fill(tt("ux_stop"), { n: nStop })) + "</a>" : "") +
      (nAmb ? '<a href="#warns" class="tag amber">' + esc(fill(tt("ux_warn"), { n: nAmb })) + "</a>" : "");
    $("#kpi").innerHTML = '<div class="kpi-main">' + cell(tt("ux_netto"), s.netto, "main") + cell(tt("ux_brutto"), s.brutto) + (hon.length ? cell(tt("ux_hon"), hn) : "") + "</div>" + (n ? '<div class="kpi-tags">' + tags + "</div>" : "");
    $("#mbar").setAttribute("role", "region"); $("#mbar").setAttribute("aria-label", tt("h_kosten"));
    document.documentElement.style.setProperty("--kpih", ($("#kpi").offsetHeight || 0) + "px");   /* sticky Tabellenkopf unterhalb der Kostenleiste */
    $("#mbar").innerHTML = '<div><span class="kl">' + esc(tt("ux_netto")) + '</span><b' + (chf(s.netto).length > 10 ? ' class="lg"' : "") + '>CHF ' + chf(s.netto) + "</b>" + (nStop ? ' <span class="tag stop">' + nStop + " !</span>" : "") + '</div><a class="btn" href="#kpi">' + esc(tt("ux_toRes")) + " ↓</a>";
  }
  /* LV rechts (ab 1500 px): Zusammenstellung und Kosten wie im Ausdruck, live */
  /* Situation (Karte/Plan) im Ausdruck */
  function situRender() {
    var old = $("#result .situ"); if (old) old.remove();
    var K = S.karte, P = S.plan, hasMap = (K.overlay && ovResolve(K.overlay)) || K.lines.length || K.pts.length || K.sond.length || K.notes.length || (K.areas || []).length || (K.wl || []).length || (K.geb || []).length, hasPlan = !!P.img;
    if (!hasMap && !hasPlan) return;
    var sec = document.createElement("section"); sec.className = "situ no-summary"; var body = document.createElement("div"); body.className = "situbody"; body.id = "situBody";
    if (hasMap) {
      var g = situGeo(), base = KARTE.ovBase(K.base), bg = K.bg && K.bg.key === KARTE.bgKey(g, 760, 420, base) ? K.bg.src : null;
      g.lab = mkLabels(K, mapFns()); var fig = KARTE.mapFigure(g, tt, { W: 760, H: 420, base: base, bg: bg, labels: true, overlay: ovResolve(K.overlay), cls: "situfig", cap: fill(tt("sit_capMap"), { m: KARTE.fmt(KARTE.total(g.lines)), n: K.pts.length, s: K.sond.length, f: (K.areas || []).length }) }); if (fig) body.appendChild(fig);
    }
    if (hasPlan) { var pv = KARTE.planPreview(P, tt, mkLabels(P, planFns())); if (pv) { pv.className = "situfig"; var cap = document.createElement("figcaption"); cap.textContent = tt("sit_capPlan") + (P.cal && P.cal.scale ? " · " + (P.cal.auto ? "1:" + P.cal.auto : "1 px = " + Math.round(P.cal.scale * 1000) / 1000 + " m") : ""); pv.appendChild(cap); body.appendChild(pv); } }
    /* Auf dem Bildschirm eingeklappt (Zeile mit Zusammenfassung), im Ausdruck immer sichtbar */
    var open = !!S.ui.situOpen, nOb = K.lines.length + K.pts.length + K.sond.length + (K.areas || []).length + (K.wl || []).length + (K.geb || []).length + K.notes.length + (P.lines || []).length + (P.pts || []).length + (P.areas || []).length;
    var head = document.createElement("div"); head.className = "situhead no-print";
    head.innerHTML = '<h3>' + esc(tt("sit_h")) + '</h3><button type="button" class="btn ghost small" id="situTog" aria-expanded="' + open + '" aria-controls="situBody">' + esc(tt(open ? "sit_hide" : "sit_show")) + '</button><button type="button" class="btn ghost small" id="situExp">' + esc(tt("ex_btn")) + "</button>";
    var sum = document.createElement("p"); sum.className = "hint situsum no-print"; sum.textContent = fill(tt("sit_sum"), { o: nOb, m: KARTE.fmt(KARTE.total(K.lines.map(function (l) { return l.pts; }))), p: hasPlan ? tt("sit_withPlan") : "" });
    var h3p = document.createElement("h3"); h3p.className = "print-only"; h3p.textContent = tt("sit_h");
    body.hidden = !open; sec.appendChild(head); sec.appendChild(h3p); sec.appendChild(sum); sec.appendChild(body);
    head.querySelector("#situExp").addEventListener("click", exportOpen);
    head.querySelector("#situTog").addEventListener("click", function () { S.ui.situOpen = !S.ui.situOpen; save(); situRender(); });
    var st = $("#result .status"); if (st) st.insertAdjacentElement("afterend", sec); else $("#result").insertBefore(sec, $("#result").firstChild);
  }
  /* Fremdleitungen (src/fl.js): Prüfung aus dem gespeicherten Kartenmodell – dieselbe Rechnung wie in der Karte; Plan nur, wenn die Karte keine hat */
  function flCalc() { var K = S.karte, P = S.plan || {}, o = { cfgOf: KARTE.cfgOf, pipeList: KARTE.pipeList, kve: KVE, sc: 1 };
    if (FL.list(K).length || !FL.list(P).length) return { M: K, R: FL.calc(K, o), map: true };
    return { M: P, R: FL.calc(P, Object.assign(o, { sc: P.cal && P.cal.scale ? P.cal.scale : 1 })), map: false }; }
  function flHas() { return FL.list(S.karte).length > 0 || FL.list(S.plan || {}).length > 0; }
  function flFocus(FC) { var pts = FL.marks(FC.R).map(function (m) { return m.pt; }); if (!pts.length) FL.list(FC.M).forEach(function (n) { n.pts.forEach(function (p) { pts.push(p); }); }); return pts; }   /* Ausschnitt: Konflikte, sonst alle Fremdleitungen */
  function flFig(FC) {   /* Kartenbild zum Abschnitt Fremdleitungen (Bericht): Ausschnitt um die Konflikte, K-Nummern wie in der Tabelle */
    if (!FC.map) return ""; var f = flFocus(FC); if (!f.length) return "";
    var fig = KARTE.mapFigure(situGeo(), tt, { W: 760, H: 380, base: KARTE.ovBase(S.karte.base), focus: f, cls: "situfig flfig", cap: tt("fl_figCap") }); return fig ? fig.outerHTML : ""; }
  function situGeo() { var K = S.karte, FX = FL.list(K).length ? FL.marks(flCalc().R) : []; return { flx: FX, bd: KARTE.bendGeo(K), pm: K.pts.map(function (p) { return p.mode || ""; }), lfl: K.lines.map(function (l) { return (l.cfg || {}).fl || ""; }), lines: K.lines.map(function (l) { return l.pts; }), pts: K.pts.map(function (p) { return p.pt; }), areas: (K.areas || []).map(function (a) { return a.pts; }), sond: K.sond.map(function (p) { return p.pt; }), wl: (K.wl || []).map(function (p) { return p.pt; }), geb: (K.geb || []).map(function (p) { return p.pt; }), notes: K.notes, extra: KARTE.ovCorners(ovResolve(K.overlay)) }; }
  /* Beschriftungen: Linie = Name · Länge · Rohranlage; Schacht = Name · Typ; Sondage, Werkloch, Gebäudeeinführung, Fläche */
  function mkLabels(M, fns) {
    var rn = function (id) { return recName("graben")(id) || recName("schacht")(id) || recName("belag")(id) || recName("werkloch")(id) || recName("geb")(id); };
    var SYS = { k55: "K55", laengs: tt("o_rohrSystem_laengs").split(" (")[0], block: tt("o_rohrSystem_block").split(" (")[0] };
    return {
      lines: (M.lines || []).map(function (l, i) { var s2 = (rn(l.rid) || tt("km_lineN").replace("{n}", i + 1)) + " · " + KARTE.fmt(fns.len(l.pts)) + " m" + (fns.slope && fns.slope(l.pts) ? " " + tt("hz_sfx") : ""); var lt = l.cfg ? KARTE.lineTxt(l, tt) : ""; if (lt) s2 += " · " + lt; else if (l.rohr) s2 += " · " + (l.rohr.sys === "block" ? SYS.block : SYS[l.rohr.sys] + " DN" + l.rohr.dn + " ×" + (l.rohr.n || "1")); return s2; }),
      pts: (M.pts || []).map(function (p, i) { if (p.mode === "abz") return p.name || tt("km_abzN").replace("{n}", (M.pts || []).filter(function (x) { return x.mode === "abz"; }).indexOf(p) + 1); return (p.name || rn(p.sid) || tt("km_schN").replace("{n}", i + 1)) + " · " + p.typ + (p.mode === "anschluss" ? " · " + tt("km_pm_anss") : p.mode === "deckel" ? " · " + tt("km_pm_dks") : ""); }),
      sond: (M.sond || []).map(function (p, i) { return (p.name || "S" + (i + 1)) + " · " + p.l + "×" + p.b + "×" + p.t + " m"; }),
      wl: (M.wl || []).map(function (p, i) { return (p.name || "W" + (i + 1)) + " · " + tt("km_wl" + p.wt); }),
      geb: (M.geb || []).map(function (p, i) { return (p.name || rn(p.sid) || "G" + (i + 1)) + (p.cm ? " · " + p.cm + " cm" : ""); }),
      areas: (M.areas || []).map(function (f, i) { return (rn(f.rid) || tt("km_areaN").replace("{n}", i + 1)) + " · " + KARTE.fmt(fns.area(f.pts)) + " m²"; })
    };
  }
  var mapFns = function () { return { len: function (pts) { return KARTE.slopeLen(pts, S.karte.lines); }, slope: function (pts) { return KARTE.slopeOn() && !!KARTE.slopeHz(pts, S.karte.lines); }, area: function (pts) { return KARTE.polyArea(pts); } }; };
  var planFns = function () { var sc = (S.plan.cal && S.plan.cal.scale) || 0; return { len: function (pts) { return KARTE.total([pts]) * sc; }, area: function (pts) { return KARTE.polyArea(pts) * sc * sc; } }; };
  function exportOpen() {
    var K = S.karte, P = S.plan, src = {}, hasMap = (K.overlay && ovResolve(K.overlay)) || K.lines.length || K.pts.length || K.sond.length || K.notes.length || (K.areas || []).length || (K.wl || []).length || (K.geb || []).length;
    if (hasMap) { var g = situGeo(); g.lab = mkLabels(K, mapFns()); src.map = { geo: g, overlay: ovResolve(K.overlay), base: K.base || "farbe" }; }
    if (P.img) { var pg = KARTE.planGeo(P); pg.lab = mkLabels(P, planFns()); src.plan = { geo: pg, P: { img: P.img, w: P.w, h: P.h, mpp: (P.cal && P.cal.scale) || 0 } }; }
    if (!src.map && !src.plan) return;
    KARTE.load().catch(function () { }).then(function () {
      KARTE.exportDlg({ tt: tt, lang: S.lang, src: src, meta: { projekt: S.kopf.projekt || "", datum: S.kopf.datum || today(), bearb: S.kopf.bearb || "", title: "" } });
    });
  }
  /* Overlay-Bild: Verweis auf den Plan-Reiter (keine Doppelspeicherung) oder eingebettet */
  function ovResolve(o) { if (!o) return null; var r = Object.assign({}, o); if (o.ref === "plan") { if (!S.plan.img) return null; r.img = S.plan.img; r.w = S.plan.w; r.h = S.plan.h; } return r.img ? r : null; }
  function cacheSitu() { var g = situGeo(), base = KARTE.ovBase(S.karte.base); KARTE.cacheBg(g, base, 760, 420, function (bg) { S.karte.bg = bg; save(); situRender(); }); }
  /* Breite Tabellen: horizontal scrollbar UND per Tastatur erreichbar (WCAG 2.1.1) */
  function wrapTables(root) {
    var k = 0;
    root.querySelectorAll("table").forEach(function (t) {
      if (t.classList.contains("cost") || (t.parentNode && t.parentNode.classList.contains("tscroll"))) return;
      var w = document.createElement("div"); w.className = "tscroll"; w.tabIndex = 0; w.setAttribute("role", "region"); var box = t.closest(".elres"), ttl = box && box.querySelector(".elhead") ? box.querySelector(".elhead").firstChild.textContent.trim() : "";
      w.setAttribute("aria-label", (ttl ? ttl + " – " : "") + tt("ux_tableScroll") + " " + (++k));
      t.parentNode.insertBefore(w, t); w.appendChild(t);
    });
  }
  function lvRender(lvHtml, hon, out) {
    var el = $("#lvcol"); if (!el) return;
    document.body.classList.toggle("lv-on", S.ui.lvCol !== false);
    var h = '<div class="lvhead"><h2>' + esc(tt("lv_title")) + '</h2><button type="button" class="btn ghost small" data-lvtoggle>' + esc(tt("lv_hide")) + "</button></div>";
    el.innerHTML = lvHtml ? h + lvHtml : h + '<p class="hint">' + esc(tt("ux_emptyHint")) + "</p>"; wrapTables(el);
  }
  /* ---------- Positionen: Filter, Prüfstatus (lokal, mit Zeitstempel), Top 10 ---------- */
  var FQ = { q: "", st: "" }, PST = ["", "ip", "ok", "klaeren"], PICON = { "": "○", ip: "◐", ok: "✔", klaeren: "⚠" };   /* «In Prüfung» (ip) seit Redesign Phase F; bestehende Werte unverändert */
  var stOf = function (k) { return ((S.pruef || {})[k] || {}).st || ""; };
  var pstLab = function (st) { return tt(st === "ok" ? "c_pst_ok" : st === "klaeren" ? "c_pst_kl" : st === "ip" ? "c_pst_ip" : "c_pst_offen"); };
  /* ---------- Dock (Arbeitsplatz): Positionstabelle mit Suche, Status-/Kapitelfilter, Sortierung, Prüfstatus; Kosten je Kapitel/Abschnitt ---------- */
  var DQ = { q: "", st: "", ch: "", s: "key", d: 1 }, LYOUT = null;
  function chapOf(l) { return /^\d{3}\//.test(l.key) ? l.key.slice(0, 5) : l.flag === "offen" ? "~OFFEN" : "~X"; }
  function chapLab(c, out) { if (c === "~OFFEN") return tt("c_offenTag"); if (c === "~X") return tt("ly_chX"); var f = (out.summary || []).filter(function (l) { return chapOf(l) === c; })[0], cx = f ? String(lvC(f.key) || "").split(" › ")[0] : ""; return c.slice(0, 3) + " · " + c.slice(4) + "00" + (cx ? " – " + (cx.length > 46 ? cx.slice(0, 45) + "…" : cx) : ""); }
  function dockRows(out) {
    var q = DQ.q.trim().toLowerCase(), rows = (out.summary || []).filter(function (l) { var off = l.flag === "offen", st = off ? "" : stOf(l.key), tx = /^\d{3}\//.test(l.key) ? lvT(l.key) : (l.text || openText(l));
      if (DQ.st && (off || st !== (DQ.st === "offen" ? "" : DQ.st))) return false; if (DQ.st === "offenpos" && !off) return false; if (DQ.ch && chapOf(l) !== DQ.ch) return false; return !q || (l.key + " " + tx).toLowerCase().indexOf(q) >= 0; });
    if (DQ.st === "offenpos") rows = (out.summary || []).filter(function (l) { return l.flag === "offen" && (!q || (l.key + " " + (l.text || openText(l))).toLowerCase().indexOf(q) >= 0); });
    var key = DQ.s, d = DQ.d; rows.sort(function (a, b) { var va = key === "key" ? a.key : key === "qty" ? a.qty : key === "ep" ? a.ep : key === "tot" ? a.total : key === "st" ? PST.indexOf(stOf(a.key)) : String(/^\d{3}\//.test(a.key) ? lvT(a.key) : a.text || ""), vb = key === "key" ? b.key : key === "qty" ? b.qty : key === "ep" ? b.ep : key === "tot" ? b.total : key === "st" ? PST.indexOf(stOf(b.key)) : String(/^\d{3}\//.test(b.key) ? lvT(b.key) : b.text || ""); return (va < vb ? -1 : va > vb ? 1 : 0) * d; });
    return rows;
  }
  function dockRowHtml(l) {
    var off = l.flag === "offen", lv = /^\d{3}\//.test(l.key), tx = lv ? lvT(l.key) : off || l.flag === "erfasst" ? (l.text || openText(l)) : (l.text || ""), st = off ? "" : stOf(l.key), note = ((S.pruef || {})[l.key] || {}).note || "";
    return "<tr" + (off ? ' class="open"' : st ? ' class="pst-' + (st === "klaeren" ? "kl" : st) + '"' : "") + ' data-dk="' + esc(l.key) + '"><td>' + (off ? "" : '<button type="button" class="pst" data-dpst="' + esc(l.key) + '" aria-label="' + esc(tt("pst_cycle") + ": " + pstLab(st) + " – " + l.key) + '"><span aria-hidden="true">' + PICON[st] + '</span><span class="pst-t">' + esc(pstLab(st)) + "</span></button>") + "</td><td>" + esc(off ? tt("c_offenTag") : l.key) + "</td><td>" + esc(tx) + (note ? '<small class="lynote">✎ ' + esc(note) + "</small>" : "") + '</td><td class="num">' + qf(l.qty) + "</td><td>" + esc(uT(l.unit || "")) + '</td><td class="num">' + (off ? "—" : chf(l.ep)) + '</td><td class="num">' + (off ? "—" : chf(l.total)) + "</td></tr>";
  }
  function dockPos(out) {
    var chs = []; (out.summary || []).forEach(function (l) { var c = chapOf(l); if (chs.indexOf(c) < 0) chs.push(c); }); chs.sort();
    var th = function (k, lab, cls) { var on = DQ.s === k; return '<th scope="col"' + (cls ? ' class="' + cls + '"' : "") + ' aria-sort="' + (on ? (DQ.d > 0 ? "ascending" : "descending") : "none") + '"><button type="button" class="lysort" data-dsort="' + k + '">' + esc(lab) + (on ? (DQ.d > 0 ? " ▲" : " ▼") : "") + "</button></th>"; };
    var rows = dockRows(out), c = pruefCount(out);
    return '<div class="lyptools" role="search"><input type="search" data-dq="q" value="' + esc(DQ.q) + '" placeholder="' + esc(tt("ly_pQ")) + '" aria-label="' + esc(tt("ly_pQ")) + '">' +
      '<select data-dq="st" aria-label="' + esc(tt("fl_status")) + '"><option value="">' + esc(tt("fl_all")) + "</option>" + [["offen", "c_pst_offen"], ["ip", "c_pst_ip"], ["ok", "c_pst_ok"], ["klaeren", "c_pst_kl"], ["offenpos", "ly_pOpenPos"]].map(function (o) { return '<option value="' + o[0] + '"' + (DQ.st === o[0] ? " selected" : "") + ">" + esc(tt(o[1])) + "</option>"; }).join("") + "</select>" +
      '<select data-dq="ch" aria-label="' + esc(tt("ly_pCh")) + '"><option value="">' + esc(tt("ly_pChAll")) + "</option>" + chs.map(function (x) { return '<option value="' + esc(x) + '"' + (DQ.ch === x ? " selected" : "") + ">" + esc(chapLab(x, out)) + "</option>"; }).join("") + "</select>" +
      '<span class="lypcnt" id="lyPCnt" role="status" aria-live="polite">' + esc(tt("ly_pCnt").replace("{n}", rows.length).replace("{t}", out.summary.length)) + '</span><span class="lypst" id="lyPSt">' + esc(fill(tt("pst_sum"), c).split(".")[0]) + "</span></div>" +
      '<table class="lytab lyptab"><thead><tr>' + th("st", tt("ly_cSt")) + th("key", tt("ly_cPos")) + th("txt", tt("ly_cText")) + th("qty", tt("ly_cQty"), "num") + '<th scope="col">' + esc(tt("ly_cUnit")) + "</th>" + th("ep", tt("ly_cEp"), "num") + th("tot", tt("ly_cTot"), "num") + '</tr></thead><tbody id="lyPosB">' + rows.map(dockRowHtml).join("") + "</tbody></table>";
  }
  function dockRefresh(full) { var p = document.querySelector("#lyP_pos"); if (!p || !LYOUT) return;
    if (!p.__thW) { p.__thW = 1; p.addEventListener("scroll", function () { var tb = p.querySelector(".lyptools"), h = tb ? Math.max(0, tb.offsetHeight - 10) + "px" : ""; if (h && p.style.getPropertyValue("--lypth") !== h) p.style.setProperty("--lypth", h); }, { passive: true }); }   /* UX-Runde 3: Tabellenkopf direkt unter der (je nach Breite mehrzeiligen) Suchleiste */
    if (full) { var a = document.activeElement, dq = a && a.getAttribute && a.getAttribute("data-dq"), pos0 = a && a.selectionStart; p.innerHTML = dockPos(LYOUT); if (dq) { var n = p.querySelector('[data-dq="' + dq + '"]'); if (n) { n.focus(); try { if (pos0 != null) n.setSelectionRange(pos0, pos0); } catch (e) { } } } return; }
    var rows = dockRows(LYOUT), b = p.querySelector("#lyPosB"); if (b) b.innerHTML = rows.map(dockRowHtml).join(""); p.scrollTop = 0; var cn = p.querySelector("#lyPCnt"); if (cn) cn.textContent = tt("ly_pCnt").replace("{n}", rows.length).replace("{t}", LYOUT.summary.length); }
  function dockPstPaint(k) { if (!LYOUT) return; var tr = document.querySelector('#lyP_pos tr[data-dk="' + (window.CSS && CSS.escape ? CSS.escape(k) : k) + '"]'), l = (LYOUT.summary || []).filter(function (x) { return x.key === k && x.flag !== "offen"; })[0]; if (tr && l) { var nt = document.createElement("tbody"); nt.innerHTML = dockRowHtml(l); var nr = nt.firstChild; tr.replaceWith(nr); var nb = nr.querySelector("[data-dpst]"); if (nb && document.activeElement && document.activeElement.hasAttribute && document.activeElement.hasAttribute("data-dpst")) nb.focus(); } var s = document.querySelector("#lyPSt"); if (s) s.textContent = fill(tt("pst_sum"), pruefCount(LYOUT)).split(".")[0]; }
  function dockKostX(out) {
    var all = (out.summary || []).filter(function (l) { return l.flag !== "offen" && l.total; }), zw = out.sum.zwischen || 1, by = {}; all.forEach(function (l) { var c = chapOf(l); by[c] = (by[c] || 0) + l.total; });
    var bar = function (v) { var p = Math.max(0, Math.min(100, v / zw * 100)); return '<span class="lybar2" aria-hidden="true"><i style="width:' + p.toFixed(1) + '%"></i></span><span class="num lypct">' + p.toFixed(1) + " %</span>"; };
    var t1 = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }).map(function (c) { return "<tr><td>" + esc(chapLab(c, out)) + '</td><td class="num">' + chf(r2(by[c])) + "</td><td>" + bar(by[c]) + "</td></tr>"; }).join("");
    var el = out.elems.filter(function (e) { return e.sum; }).slice().sort(function (a, b) { return b.sum - a.sum; }), t2 = el.map(function (e) { return "<tr><td>" + esc(tt("tab_" + e.tab) + " · " + (e.name || "")) + '</td><td class="num">' + chf(e.sum) + "</td><td>" + bar(e.sum) + "</td></tr>"; }).join("");
    if (out.vor && out.vor.sum) t2 += "<tr><td>" + esc(tt("h_vorarbeiten")) + '</td><td class="num">' + chf(out.vor.sum) + "</td><td>" + bar(out.vor.sum) + "</td></tr>"; if (out.be && out.be.sum) t2 += "<tr><td>" + esc(tt("h_be")) + '</td><td class="num">' + chf(out.be.sum) + "</td><td>" + bar(out.be.sum) + "</td></tr>";
    var top = all.slice().sort(function (a, b) { return b.total - a.total; }).slice(0, 10), t3 = top.map(function (l, i) { var tx = /^\d{3}\//.test(l.key) ? lvT(l.key) : (l.text || ""); return "<tr><td>" + (i + 1) + '. <button type="button" class="linkbtn" data-dgo="' + esc(l.key) + '">' + esc(l.key) + "</button> " + esc(String(tx).slice(0, 60)) + '</td><td class="num">' + chf(l.total) + "</td><td>" + bar(l.total) + "</td></tr>"; }).join("");
    var tbl = function (h, body) { return body ? '<section class="lykx"><h4>' + esc(h) + '</h4><table class="lytab"><tbody>' + body + "</tbody></table></section>" : ""; };   /* UX-Runde P6: leere Unterbereiche ausblenden */
    return '<div class="lykost-b">' + tbl(tt("ly_kCh"), t1) + tbl(tt("ly_kEl"), t2) + tbl(tt("top_h"), t3) + '<p class="hint">' + esc(tt("ly_kNote")) + "</p></div>";
  }
  function pruefCount(out) { var ok = 0, kl = 0, ip = 0, tot = 0; (out.summary || []).forEach(function (l) { if (l.flag === "offen") return; tot++; var st = stOf(l.key); if (st === "ok") ok++; else if (st === "klaeren") kl++; else if (st === "ip") ip++; }); return { ok: ok, kl: kl, ip: ip, of: tot - ok - kl - ip, tot: tot }; }
  function fbarHtml(out) {
    var c = pruefCount(out), top = (out.summary || []).filter(function (l) { return l.flag !== "offen"; }).slice().sort(function (a, b) { return b.total - a.total; }).slice(0, 10);
    return '<div class="fbar no-print" role="search"><label class="fl" for="fQ">' + esc(tt("fl_label")) + '</label><input type="search" id="fQ" value="' + esc(FQ.q) + '" placeholder="' + esc(tt("fl_ph")) + '" autocomplete="off">' +
      '<label class="fl" for="fSt">' + esc(tt("fl_status")) + '</label><select id="fSt"><option value="">' + esc(tt("fl_all")) + '</option><option value="offen"' + (FQ.st === "offen" ? " selected" : "") + ">" + esc(tt("c_pst_offen")) + '</option><option value="ok"' + (FQ.st === "ok" ? " selected" : "") + ">" + esc(tt("c_pst_ok")) + '</option><option value="ip"' + (FQ.st === "ip" ? " selected" : "") + ">" + esc(tt("c_pst_ip")) + '</option><option value="klaeren"' + (FQ.st === "klaeren" ? " selected" : "") + ">" + esc(tt("c_pst_kl")) + "</option></select>" +
      '<button type="button" class="btn ghost small" id="fClr" hidden>' + esc(tt("fl_clear")) + '</button><span class="fcount" id="fCount" role="status" aria-live="polite"></span>' +
      '<p class="fsum" id="pSum">' + esc(fill(tt("pst_sum"), c)) + "</p></div>" +
      (top.length ? '<details class="top10 no-print"><summary>' + esc(tt("top_h")) + '</summary><ol>' + top.map(function (l) { var t = /^\d{3}\//.test(l.key) ? lvT(l.key) : l.text; return '<li><button type="button" class="linkbtn" data-topgo="' + esc(l.key) + '">' + esc(l.key) + "</button> " + esc(String(t || "").slice(0, 70)) + ' <b class="num">CHF ' + chf(l.total) + "</b></li>"; }).join("") + "</ol></details>" : "");
  }
  function pruefInit() {   /* Statusknopf und Notiz je Position der Zusammenfassung (Nachvollziehbarkeit: Status, Bemerkung, Zeitpunkt) */
    var box = document.querySelector("#result .zusblk"); if (!box) return;
    box.querySelectorAll("td.art[data-k]").forEach(function (td) {
      var k = td.dataset.k, tr = td.parentNode, e = (S.pruef || {})[k] || {}, st = e.st || "", b = document.createElement("button");
      b.type = "button"; b.className = "pst"; b.setAttribute("data-pst", k); td.insertBefore(b, td.firstChild);
      var cell = tr.cells[1], inp = document.createElement("input"), pr = document.createElement("span"), ts = document.createElement("small");
      inp.type = "text"; inp.className = "pnote no-print"; inp.placeholder = tt("pst_ph"); inp.value = e.note || ""; inp.setAttribute("aria-label", tt("pst_note") + " " + k); inp.setAttribute("data-pnote", k);
      pr.className = "pnote-p print-only"; ts.className = "pts"; cell.appendChild(inp); cell.appendChild(pr); cell.appendChild(ts); pstPaint(tr, k);
    });
  }
  function pstPaint(tr, k) {
    var e = (S.pruef || {})[k] || {}, st = e.st || "", b = tr.querySelector(".pst"), inp = tr.querySelector(".pnote"), pr = tr.querySelector(".pnote-p"), ts = tr.querySelector(".pts");
    tr.classList.toggle("pst-ok", st === "ok"); tr.classList.toggle("pst-kl", st === "klaeren"); tr.classList.toggle("pst-ip", st === "ip");
    b.innerHTML = '<span aria-hidden="true">' + PICON[st] + '</span><span class="pst-t">' + esc(pstLab(st)) + "</span>"; b.setAttribute("aria-label", tt("pst_cycle") + ": " + pstLab(st) + " – " + k);
    inp.hidden = !(st || e.note); pr.textContent = e.note ? tt("pst_note") + ": " + e.note : ""; ts.textContent = e.ts ? fill(tt("pst_changed"), { t: new Date(e.ts).toLocaleString("de-CH", { dateStyle: "short", timeStyle: "short" }) }) : ""; ts.hidden = !e.ts;
  }
  function pstSet(k, patch) {
    S.pruef = S.pruef || {}; var e = Object.assign({}, S.pruef[k] || {}, patch, { ts: new Date().toISOString() });
    if (!e.st && !e.note) delete S.pruef[k]; else S.pruef[k] = e; save();
    var tr = document.querySelector('#result .zusblk td.art[data-k="' + (window.CSS && CSS.escape ? CSS.escape(k) : k) + '"]'); tr = tr && tr.parentNode; if (tr) pstPaint(tr, k);
    var ps = $("#pSum"); if (ps && lastOut) ps.textContent = fill(tt("pst_sum"), pruefCount(lastOut)); applyFilter(); dockPstPaint(k);
  }
  function applyFilter() {
    var q = FQ.q.trim().toLowerCase(), st = FQ.st, res = $("#result"); if (!res) return; var on = !!(q || st);
    var rows = res.querySelectorAll(".elres-body tbody tr, .zusblk tbody tr");
    rows.forEach(function (tr) {
      if (tr.classList.contains("grp")) return; var td = tr.querySelector("td.art"), k = td && td.dataset.k, txt = tr.textContent.toLowerCase();
      var okq = !q || txt.indexOf(q) >= 0, oks = !st || (k && (st === "offen" ? !stOf(k) : stOf(k) === st));
      tr.classList.toggle("fhide", !(okq && oks));
    });
    res.querySelectorAll("tbody").forEach(function (tb) {   /* Gruppenzeilen ohne Treffer ausblenden */
      var grp = null, any = false; [].slice.call(tb.children).forEach(function (tr) { if (tr.classList.contains("grp")) { if (grp) grp.classList.toggle("fhide", !any); grp = tr; any = false; } else if (!tr.classList.contains("fhide")) any = true; }); if (grp) grp.classList.toggle("fhide", !any);
    });
    res.querySelectorAll(".elres").forEach(function (bx) {   /* Blöcke: bei aktivem Filter nur mit Treffern, diese geöffnet; sonst gespeicherter Zustand */
      var has = bx.querySelectorAll("tbody tr:not(.grp):not(.fhide)").length > 0, id = bx.dataset.id;
      if (on) { bx.classList.toggle("fhide", !has); bx.classList.toggle("closed", !has); } else { bx.classList.remove("fhide"); bx.classList.toggle("closed", S.ui.closed[id] !== false && !bx.classList.contains("cur")); }
      var h = bx.querySelector(".elhead"); if (h) h.setAttribute("aria-expanded", bx.classList.contains("closed") ? "false" : "true");
    });
    var shown = res.querySelectorAll(".zusblk tbody tr:not(.grp):not(.fhide)").length, tot = res.querySelectorAll(".zusblk tbody tr:not(.grp)").length, c = $("#fCount"), cl = $("#fClr");
    if (c) c.textContent = on ? (shown ? fill(tt("fl_count"), { n: shown, m: tot }) : tt("fl_none")) : ""; if (cl) cl.hidden = !on;
  }
  /* Kostentabelle (Ergebnis, Bericht-Vorschau, Layout-A-Dock): identische Darstellung */
  /* Kostenteiler: Aufstellung (Ergebnis, Kosten-Reiter, Bericht) und Zeile «Anteil Swisscom» unter dem Total */
  function ktRow(out) { var R = KT.calc(S, out); return R.on ? '<tr class="kt"><td>' + esc(tt(R.rolle === "mit" ? "kt_h_mit" : "kt_rowK")) + '</td><td class="num">' + chf(R.swisscom.brutto) + "</td></tr>" : ""; }
  function ktHtml(out) {
    var R = KT.calc(S, out); if (!R.on) return ""; var sw = R.swisscom, mit = R.rolle === "mit", it = function (a, b, c) { return "<tr" + (c ? ' class="' + c + '"' : "") + "><td>" + esc(a) + '</td><td class="num">' + b + "</td></tr>"; };
    var h = "<h3>" + esc(tt(mit ? "kt_h_mit" : "kt_h")) + '</h3><div class="ktctl no-print"><label>' + esc(tt("kt_rolle")) + ' <select data-ktrolle="1"><option value="fuehrend"' + (mit ? "" : " selected") + ">" + esc(tt("kt_r_f")) + '</option><option value="mit"' + (mit ? " selected" : "") + ">" + esc(tt("kt_r_m")) + "</option></select></label>" + (mit ? ' <label>' + esc(tt("kt_fuehrung")) + ' <input type="text" data-ktfuehr="1" class="mid" value="' + esc(R.fuehrung) + '"></label>' : "") + "</div>" +
      '<p class="hint ktrol">' + esc(tt("kt_rolle")) + ": " + esc(tt(mit ? "kt_r_m" : "kt_r_f")) + (mit && R.fuehrung ? " – " + esc(fill(tt("kt_payto"), { n: R.fuehrung })) : "") + "</p>" +   /* Rolle als Text: auch im Bericht und im Druck */
      R.warn.map(function (w) { return '<p class="pzwarn">⚠ ' + esc(fill(tt(w.id === "mehr" ? "kt_mehrw" : "kt_pctw2"), { n: w.name, v: chf(w.v).replace(/\.00$/, "") })) + "</p>"; }).join("") +
      '<table class="cost"><tbody>' + it(tt("kt_total"), chf(R.total)) + it(tt("kt_shared"), chf(R.shared)) + it(tt("kt_swpct"), R.swPct + " %") +
      '<tr class="sub"><td colspan="2">' + esc(tt("kt_swh")) + "</td></tr>" + it(tt("k_zw"), chf(sw.zwischen)) +
      (sw.rabatt ? it(fill(tt("k_rabatt"), { s: sw.stufe, p: sw.pct }), "− " + chf(sw.rabatt)) + it(tt("k_nach"), chf(sw.nachRabatt)) : "") + (sw.inst ? it(tt("k_inst"), "+ " + chf(sw.inst)) : "") + it(tt("k_netto"), chf(sw.netto), "sub") +
      (sw.reserve ? it(fill(tt("k_reserve"), { p: sw.reservePct }), "+ " + chf(sw.reserve)) : "") + it(mwLab(sw.mwSatz * 100), chf(sw.mwst)) + it(tt("kt_sum"), chf(sw.brutto), "sum") + "</tbody></table>" +
      '<table class="cost kttab"><thead><tr><th scope="col">' + esc(tt("kt_c_pp")) + '</th><th scope="col" class="num">' + esc(tt("kt_c_sh")) + '</th><th scope="col" class="num">' + esc(tt("kt_c_net")) + '</th><th scope="col" class="num">' + esc(tt("kt_c_mw")) + '</th><th scope="col" class="num">' + esc(tt("kt_c_tot")) + "</th></tr></thead><tbody>" +
      R.partners.map(function (p) { var me = p.rows.reduce(function (a, r) { return a + r.mehr; }, 0); return "<tr><td>" + esc(p.name || tt("kt_partner")) + (me ? '<div class="rw">' + esc(tt("kt_mehr")) + " CHF " + chf(me) + "</div>" : "") + '</td><td class="num">' + p.pct + ' %</td><td class="num">' + chf(p.netto) + '</td><td class="num">' + chf(p.mwst) + '</td><td class="num">' + chf(p.brutto) + "</td></tr>"; }).join("") +
      "</tbody></table>" + '<p class="hint">' + esc(tt("kt_note")) + "</p>";
    return h;
  }
  function kostTable(out) {
    var s = out.sum, z1 = s.stufe === 1,   /* UX-Runde P6: Rabatt 0 % und Installation 0 bei Stufe 1 ausblenden */ erfL = []; out.elems.forEach(function (e) { e.lines.forEach(function (l) { if (l.flag === "erfasst" || l.flag === "ausserLV") erfL.push(l); }); });   /* eigene Preise: ohne LV-Rabatt */ var sErf = r2(erfL.reduce(function (a, l) { return a + l.total; }, 0));
    return "<h3>" + esc(tt("h_kosten")) + '</h3><table class="cost"><tbody><tr><td>' + esc(tt("k_zw")) + '</td><td class="num">' + chf(s.zwischen) + "</td></tr>" +
        (erfL.length ? '<tr class="sub kerf"><td>' + esc(fill(tt("k_erf"), { n: erfL.length })) + '</td><td class="num">' + chf(sErf) + "</td></tr>" : "") +
        (s.belag ? '<tr class="sub"><td>' + esc(tt("k_belagKS")) + '</td><td class="num">' + chf(s.belag) + "</td></tr>" : "") +
        (z1 && !s.rabatt ? "" : "<tr><td>" + esc(fill(tt("k_rabatt"), { s: s.stufe, p: s.pct })) + (s.eigen ? " " + esc(fill(tt("k_rabattLV"), { b: chf(s.rabattBasis) })) : "") + '</td><td class="num">− ' + chf(s.rabatt) + "</td></tr><tr><td>" + esc(tt("k_nach")) + '</td><td class="num">' + chf(s.nachRabatt) + "</td></tr>") +
        (z1 && !s.inst ? "" : "<tr><td>" + esc(tt("k_inst")) + '</td><td class="num">+ ' + chf(s.inst) + "</td></tr>") + '<tr class="sub"><td>' + esc(tt("k_netto")) + '</td><td class="num">' + chf(s.netto) + "</td></tr>" +
        (s.reserve ? '<tr class="kres"><td>' + esc(fill(tt("k_reserve"), { p: s.reservePct })) + '</td><td class="num">+ ' + chf(s.reserve) + '</td></tr><tr class="sub"><td>' + esc(tt("k_nettoR")) + '</td><td class="num">' + chf(s.nettoR) + "</td></tr>" : "") +
        "<tr><td>" + esc(mwLab(s.mwSatz * 100)) + '</td><td class="num">' + chf(s.mwst) + '</td></tr><tr class="sum"><td>' + esc(tt("k_brutto")) + '</td><td class="num">' + chf(s.brutto) + "</td></tr>" + ktRow(out) +
        (out.nOffen ? '<tr class="koffen"><td>⚠ ' + esc(fill(tt("k_offen"), { n: out.nOffen })) + '</td><td class="num">' + esc(tt("k_offenV")) + "</td></tr>" : "") + "</tbody></table>" + kostNote(s) + ktHtml(out);
  }
  /* Genauigkeit des Kostenvoranschlags (Bandbreite auf Netto ohne Reserve; Vorgabe ±10 %) und Preisstand des LV – reine Anzeige */
  /* UX-Runde P9: Genauigkeit nach SIA-Phase – Grobschätzung ±25 %, Kostenschätzung ±15 %, Kostenvoranschlag ±10 % (Vorgabe). Nur Anzeige; Wert in S.genau (Projekt) */
  var PHASEN = [["grob", 25], ["ks", 15], ["kv", 10]];
  function phaseOf() { var g = num(S.genau, 10), p = PHASEN.filter(function (x) { return x[1] === g; })[0]; return { g: g, k: p ? p[0] : "", lab: p ? tt("ph_" + p[0]) : fill(tt("ph_eigen"), { g: g }) }; }
  function phaseSpan(netto) { var p = phaseOf(); return p.g > 0 ? fill(tt("ph_span"), { a: chf(r2(netto * (1 - p.g / 100))), b: chf(r2(netto * (1 + p.g / 100))) }) : ""; }
  function kostNote(s) { var p = phaseOf(), g = p.g; return '<p class="hint kgenau" id="kGenau">' + (g > 0 ? esc(p.k ? fill(tt("k_genauPh"), { l: p.lab, a: chf(r2(s.netto * (1 - g / 100))), b: chf(r2(s.netto * (1 + g / 100))) }) : fill(tt("k_genau"), { g: g, a: chf(r2(s.netto * (1 - g / 100))), b: chf(r2(s.netto * (1 + g / 100))) })) + " · " : "") + esc(tt("k_preisstand")) + (function () { var r = rgInfo(s); return r ? " · " + esc(fill(tt(r.lage < 0 ? "rg_kurzU" : "rg_kurzO"), r.args)) : ""; })() + "</p>"; }
  function renderResult() {
    var out = KVE.calc(S, LV); lastOut = out;
    var lvHtml = "", html = "", stop = wl(out).some(function (w) { return w.sev === "stop"; }), amber = wl(out).some(function (w) { return w.sev === "amber"; });
    var n = 0; out.elems.forEach(function (e) { n += e.lines.length; }); n += out.vor.lines.length + out.be.lines.length;
    var rq = reqAll(out), st = isEmptyOut(out) ? "empty" : stop ? "stop" : amber || rq.length ? "amber" : "ok";   /* UX-Runde P2: leer ist nie grün; fehlende Pflichtangaben sind eine eigene Kategorie */
    html += '<div class="status no-summary ' + (st === "stop" ? "stop" : st === "amber" ? "amber" : st === "empty" ? "empty" : "ok") + '"><p class="stitle">' + esc(tt("st_" + st)) + "</p>";
    if (st === "empty") html += '<p class="action">' + esc(tt("ux_emptyHint")) + "</p>";
    if (rq.length) html += '<div class="reqsum"><p class="reqsum-t">' + esc(fill(tt(rq.length === 1 ? "rq_miss1" : "rq_missN"), { n: rq.length })) + '</p><ul class="reqsum-l">' + rq.slice(0, 6).map(function (x) { return "<li>" + reqGo(x) + "</li>"; }).join("") + "</ul>" + (rq.length > 6 ? "<p>" + esc(fill(tt("rq_more"), { n: rq.length - 6 })) + "</p>" : "") + "</div>";
    var erfL = []; out.elems.forEach(function (e) { e.lines.forEach(function (l) { if (l.flag === "erfasst") erfL.push(l); }); }); var sErf = r2(erfL.reduce(function (a, l) { return a + l.total; }, 0));
    if (out.nOffen || erfL.length) html += '<p class="offennote">' + (out.nOffen ? esc(fill(tt("x_nOffen"), { n: out.nOffen })) + " " : "") + (erfL.length ? esc(fill(tt("of_note_erf"), { n: erfL.length, s: chf(sErf) })) + " " : "") + '<button type="button" class="btn small no-print" data-act="offen">' + esc(fill(tt("of_btn"), { n: out.nOffen + erfL.length })) + "</button></p>";
    var top = wl(out).filter(function (w) { return w.sev !== "info"; }).slice(0, 4);
    if (top.length) html += "<ul>" + top.map(function (w) { return "<li>" + warnGo(w) + esc(fill(tt("w_" + w.id), w.args)) + "</li>"; }).join("") + "</ul>" + (wl(out).length > top.length ? '<p><a href="#warns">' + esc(tt("ux_allWarn")) + " (" + wl(out).length + ")</a></p>" : "");
    html += "</div>";
    if (n && !isEmptyOut(out)) {   /* UX-Runde P6: leeres Projekt ohne Nulltabellen */
      html += '<div class="no-summary"><h3>' + esc(tt("h_aufst")) + '</h3><div class="collrow no-print"><button type="button" class="btn ghost" data-act="collapse">' + esc(tt("btnCollapse")) + '</button><button type="button" class="btn ghost" data-act="expand">' + esc(tt("btnExpand")) + '</button><button type="button" class="btn ghost" data-act="rules" aria-pressed="' + !!S.ui.rules + '">' + (S.ui.rules ? "✓ " : "") + esc(tt("ux_rules")) + "</button></div>" + fbarHtml(out);
      out.elems.forEach(function (e) {
        var cur = S.tab === e.tab && S.idx[e.tab] === e.idx, extra = e.tab === "schacht" ? schachtExtra(e) : "";
        if (!e.lines.length && !extra) return;
        var bal = e.bal && e.bal.length ? '<details class="opts bal"' + (S.ui.rules ? " open" : "") + "><summary>" + esc(tt("h_bal")) + "</summary><table><tbody>" + e.bal.map(function (b) { return "<tr><td>" + esc(tt(b.id)) + '</td><td class="num">' + qf(r2(b.v)) + " " + esc(b.unit) + "</td></tr>"; }).join("") + "</tbody></table></details>" : "";
        html += blk(e.id, tt("tab_" + e.tab) + " · " + e.name, e.sum, extra + bal + (e.lines.length ? "<table>" + head() + "<tbody>" + groupedRows(e.lines) + "</tbody>" + foot(e.sum) + "</table>" : ""), cur, e.tab + ":" + e.idx);
      });
      if (out.vor.lines.length) html += blk("vor", tt("h_vorarbeiten"), out.vor.sum, "<table>" + head() + "<tbody>" + out.vor.lines.map(rowHtml).join("") + "</tbody>" + foot(out.vor.sum) + "</table>", false, "allg:" + S.idx.allg);
      if (out.be.lines.length) html += blk("be", tt("h_be"), out.be.sum, "<table>" + head() + "<tbody>" + out.be.lines.map(rowHtml).join("") + "</tbody>" + foot(out.be.sum) + "</table>", false, "allg:" + S.idx.allg);
      html += schachtDocs();
      html += "</div>";
      var z = "<table>" + head() + "<tbody>", curCh = "";
      out.summary.forEach(function (l) {
        var ch = l.key === "—" ? "—" : l.key === "OFFEN" ? "OFFEN" : l.key === "Pauschal" ? "P" : l.key.split("/")[0];
        if (ch !== curCh) { curCh = ch; z += '<tr class="grp"><td colspan="6">' + (ch === "—" ? esc(tt("g_frei")) : ch === "OFFEN" ? esc(tt("c_offenTag")) : ch === "P" ? esc(tt("g_pausch")) : "NPK " + ch + " · " + esc(CHAPTERS[ch] || "")) + "</td></tr>"; }
        z += rowHtml(l);
      });
      lvHtml = "<h3>" + esc(tt("h_zus")) + "</h3>" + z + "</tbody></table>";
      html += '<div class="no-summary zusblk">' + blk("zus", tt("h_zus"), out.sum.zwischen, z + "</tbody></table>") + "</div>";
      var chapTot = {}, chapOrder = [];
      out.summary.forEach(function (l) { var ch = l.key === "—" ? tt("g_frei") : l.key === "OFFEN" ? null : l.key === "Pauschal" ? tt("g_pausch") : "NPK " + l.key.split("/")[0] + " · " + (CHAPTERS[l.key.split("/")[0]] || ""); if (!ch) return;
        if (!(ch in chapTot)) { chapTot[ch] = 0; chapOrder.push(ch); } chapTot[ch] = r2(chapTot[ch] + l.total); });
      html += '<div class="summary-only"><h3>' + esc(tt("h_zusKurz")) + '</h3><table class="cost"><tbody>' + chapOrder.map(function (ch) { return "<tr><td>" + esc(ch) + '</td><td class="num">' + chf(chapTot[ch]) + "</td></tr>"; }).join("") +
        '<tr class="sub"><td>' + esc(tt("k_zw")) + '</td><td class="num">' + chf(out.sum.zwischen) + "</td></tr></tbody></table></div>";
      html += '<div class="no-summary"><h3>' + esc(tt("h_vollst")) + "</h3><ul class='vollst'>" + out.complete.map(function (it) { var lab = { ok: "v_ok", open: "v_open", na: "v_na", third: "v_third", nopos: "v_nopos" }[it.st];
        return '<li class="v-' + it.st + '"><span class="vname">' + esc(tt("c_" + it.id)) + '</span><span class="vst">' + esc(tt(lab)) + "</span></li>"; }).join("") + "</ul>";
      var sr = KVE.sens(S, LV); lastOut = KVE.calc(S, LV); out = lastOut;
      if (sr.length) html += "<h3>" + esc(tt("h_annahmen")) + "</h3><table class='sens'><thead><tr><th>" + esc(tt("x_elem")) + "</th><th>" + esc(tt("x_ann")) + "</th><th>" + esc(tt("x_statt")) + '</th><th class="num">' + esc(tt("x_wirkung")) + "</th></tr></thead><tbody>" +
        sr.map(function (r) { var d = T[S.lang] || T.de, val = d[r.val] != null ? tt(r.val) : r.val, alt = d[r.alt] != null ? tt(r.alt) : r.alt;
          return "<tr><td>" + esc(r.el) + "</td><td>" + esc(tt(r.id)) + ": " + esc(val) + "</td><td>" + esc(alt) + '</td><td class="num">' + (r.d >= 0 ? "+ " : "− ") + chf(Math.abs(r.d)) + "</td></tr>"; }).join("") + "</tbody></table>";
      html += "</div>";
      var s = out.sum;
      var kost = kostTable(out);
      html += '<div class="kostblk">' + kost + "</div>"; lvHtml += kost;
    }
    var hon = S.recs.hon.map(function (r) { return [r, honCalc(r, out.sum.netto)]; }).filter(function (x) { return x[1].ok; });
    if (hon.length) {
      var hn = r2(hon.reduce(function (a, x) { return a + x[1].net; }, 0)), hm = r2(hn * num(S.mwst, 8.1) / 100);
      html += "<h3>" + esc(tt("hSum")) + '</h3><table class="cost"><tbody>' + hon.map(function (x) { return "<tr><td>" + esc(x[0].name) + '<div class="rw">' + qf(x[1].Tp) + " h (Tp) × CHF " + chf(num(x[0].h)) + (x[1].NK ? " + " + esc(tt("hNk")) + " " + chf(x[1].NK) : "") + " · B = " + chf(x[1].B) + '</div></td><td class="num">' + chf(x[1].net) + "</td></tr>"; }).join("") +
        '<tr class="sub"><td>' + esc(tt("hTot")) + '</td><td class="num">' + chf(hn) + "</td></tr><tr><td>" + esc(mwLab(num(S.mwst, 8.1))) + '</td><td class="num">' + chf(hm) + '</td></tr><tr><td>' + esc(tt("hTotI")) + '</td><td class="num">' + chf(r2(hn + hm)) + "</td></tr>" +
        '<tr class="sum"><td>' + esc(tt("gTot")) + '</td><td class="num">' + chf(r2(out.sum.brutto + hn + hm)) + "</td></tr></tbody></table>";
    }
    var ws = wl(out).slice().sort(function (a, b) { var r = { stop: 0, amber: 1, info: 2 }; return r[a.sev] - r[b.sev]; });
    if (ws.length) html += '<div class="no-summary"><h3 id="warns" tabindex="-1">' + esc(tt("h_warn")) + '</h3><ul class="warns">' + ws.map(function (w) { return '<li class="' + w.sev + '"><b>' + (w.tab ? '<a href="#" data-go="' + w.tab + ":" + w.idx + '" title="' + esc(tt("ux_go")) + '">' + esc(tt("tab_" + w.tab) + " · " + w.el) + "</a>" : esc(w.el || "")) + "</b> · " + esc(fill(tt("w_" + w.id), w.args)) + "</li>"; }).join("") + "</ul></div>";
    html += PARZ.html(S, tt, fill, "sum");   /* Betroffene Parzellen (Abfrage swisstopo, Zustimmungsliste, Kartenbild) */
    if (flHas()) { var FC = flCalc(); html += FL.html(FC.R, FC.M, tt, { cls: "flsec no-summary", h: "h3", compact: 1, how: 1 }); }   /* Fremdleitungen: Kreuzungen und Annäherungen, Behinderungen je Linie (kostenwirksam erst über «In Datensätze übernehmen») */
    html += '<details class="ref no-summary"><summary>' + esc(tt("h_grund")) + "</summary><ul class='doclist' style='padding:6px 14px'>" + (T[S.lang] || T.de).g_list.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "<li>" + esc(tt("g_lvOnlyDE")) + "</li></ul></details>";
    html += '<div class="sigline print-only"><div>' + esc(tt("sigA")) + "</div><div>" + esc(tt("sigB")) + "</div></div>";
    $("#result").innerHTML = html; wrapTables($("#result")); pruefInit(); applyFilter(); situRender();
    lvRender(lvHtml, hon, out);
    kpiRender(out, hon, n);
    renderTabs(); refreshFig(); if (S.tab === "hon") refreshHon();
    var hb = $("#honBv"); if (hb) hb.value = chf(out.sum.netto);
    window.__OUT = out; parzRefresh();
  }

  /* ---------- Offene Positionen erfassen: eigener Einheitspreis je OFFEN-Zeile (ausserhalb LV); gespeichert im Datensatz unter oep (Rechenkern JS und Skill) ---------- */
  function epParse(v) { var t = String(v == null ? "" : v).replace(/['’\s]/g, "").replace(",", "."); if (!t) return { empty: true }; return /^\d+(\.\d+)?$/.test(t) && +t > 0 ? { v: t } : { bad: true }; }
  /* Preisvorschlag (nur Vorschlag, nie automatisch in der Summe): Interpolation aus den LV-Preisen der Tiefenklassen derselben Serie.
     Maschine/Spriessung: letzte LV-Klasse + Zuwachs je Klasse (nie unter dem letzten LV-Preis); Hand (nur 1 LV-Klasse): LV-Preis × Stufe der Maschinenserie gleicher Spriessungsart (mind. 1.0). Rechenkern bleibt ohne Schätzung. */
  function ofVor(l) {
    var a = l.args || {}, npk = a.npk; if (!npk || !/^\d{3}\/\d{3}\.\d{3}$/.test(npk)) return ofVorGen(l);
    var base = npk.slice(0, -1), i = +npk.slice(-1), ep = function (k) { return LV[k] && LV[k].ep > 0 ? LV[k].ep : 0; }, e1 = ep(base + "1"), e2 = ep(base + "2"), p, f = 1, st = 0, ref;
    if (e1 && e2) { st = Math.max(0, e2 - e1); p = e2 + (i - 2) * st; ref = base + "2"; }
    else if (e1) { var mb = base.replace(/\.2(\d)$/, ".1$1"), m1 = ep(mb + "1"), m2 = ep(mb + "2"); f = m1 && m2 ? Math.max(1, m2 / m1) : 1; p = e1 * Math.pow(f, i - 1); ref = base + "1"; }
    else return null;
    return { ep: r2(p), conf: "h", why: fill(tt("of_vorWhy"), { k: npk, r: ref, e: r2(e2 || e1), s: e1 && e2 ? r2(st) : r2(f) + "×", p: r2(p), u: l.unit }) };
  }
  /* Allgemeiner Vorschlag für offene Positionen ohne Tiefenklasse und für freie Positionen ohne Preis: ähnlichste LV-Position gleicher Einheit (Textähnlichkeit, Dreibuchstaben-Vergleich);
     Sicherheit «mittel» bei guter Übereinstimmung, sonst «niedrig» = Median der ähnlichsten LV-Positionen gleicher Einheit. Nur Vorschlag, nie automatisch in der Summe. */
  var LVTRI = null;
  function triSet(t) { var x = " " + String(t == null ? "" : t).toLowerCase().replace(/[^a-zäöüéèàçêâîôû0-9]+/g, " ") + " ", m = {}, n = 0; for (var i = 0; i < x.length - 2; i++) { var g = x.substr(i, 3); if (!m[g]) { m[g] = 1; n++; } } return { m: m, n: n }; }
  function triSim(a, b) { if (!a.n || !b.n) return 0; var c = 0; for (var k in a.m) if (b.m[k]) c++; return c / Math.sqrt(a.n * b.n); }
  function unN(u) { return String(u == null ? "" : u).toLowerCase().replace("³", "3").replace("²", "2").trim(); }
  function lvIdx() { if (LVTRI) return LVTRI; LVTRI = []; Object.keys(LV).forEach(function (k) { var p = LV[k]; if (p && p.ep > 0) LVTRI.push({ k: k, u: unN(p.u), ep: p.ep, t: p.t || "", tri: triSet((p.c || "") + " " + (p.t || "")) }); }); return LVTRI; }
  function ofVorGen(l) {
    var q = (l.tk === "freiKeinEP" ? String((l.args && l.args.t) || l.text || "") : openText(l).replace(/keine LV-Position vorhanden|Position OFFEN|ausserhalb LV|nicht im LV/gi, " ")) + " " + Object.keys(l.args || {}).map(function (k) { return typeof l.args[k] === "string" || typeof l.args[k] === "number" ? l.args[k] : ""; }).join(" ");
    var qt = triSet(q), un = unN(l.unit), same = [];
    lvIdx().forEach(function (c) { if (c.u !== un) return; var sc = triSim(qt, c.tri); if (sc >= 0.12) same.push({ c: c, s: sc }); });
    if (!same.length) return null; same.sort(function (a, b) { return b.s - a.s; });
    var best = same[0];
    if (best.s >= 0.30) return { ep: r2(best.c.ep), conf: "m", why: fill(tt("of_vorWhyM"), { r: best.c.k, x: best.c.t.slice(0, 70), e: r2(best.c.ep), u: l.unit }) };
    var top = same.slice(0, 3).map(function (x) { return x.c.ep; }).sort(function (a, b) { return a - b; }), med = top[Math.floor(top.length / 2)];
    return { ep: r2(med), conf: "n", why: fill(tt("of_vorWhyN"), { n: top.length, r: same[0].c.k, p: r2(med), u: l.unit }) };
  }
  function offenRows() {
    var out = KVE.calc(S, LV), by = {}, rows = [], rest = 0, freeCnt = {};
    out.elems.forEach(function (e) {
      e.lines.forEach(function (l) {
        if (!(l.open || l.flag === "erfasst")) return;
        var fj = null, rec0 = S.recs[e.tab][e.idx];
        if (l.tk === "freiKeinEP") { var fk = e.tab + ":" + e.idx, seen = 0, k0 = (freeCnt[fk] = freeCnt[fk] || 0); (rec0.free || []).some(function (f, j) { if (f.custom && !(num(f.ep, 0) > 0)) { if (seen === k0) { fj = j; return true; } seen++; } return false; }); freeCnt[fk]++; }
        var key = fj != null ? "frei|" + fj : l.tk + "|" + l.unit, id = e.tab + ":" + e.idx + ":" + key, rec = rec0, v = (rec.oep || {})[key] || {};
        if (!by[id]) { by[id] = { tab: e.tab, idx: e.idx, key: key, el: tt("tab_" + e.tab) + " · " + (e.name || ""), txt: fj != null ? String(l.args && l.args.t || l.text || "") : openText(l), fj: fj, unit: l.unit, qty: 0, ep: v.ep || "", text: v.text || "", why: v.why || "", erf: l.flag === "erfasst", tk: l.tk, vor: l.open ? ofVor(l) : null }; rows.push(by[id]); }
        by[id].qty = r2(by[id].qty + l.qty);
      });
    });
    out.vor.lines.concat(out.be.lines).forEach(function (l) { if (l.open) rest++; });
    return { rows: rows, rest: rest };
  }
  /* Speichert die erfassten Preise (Dialog und Dock-Reiter «Offene Positionen»); get(i, feld) liefert den Eingabewert der Zeile i */
  function ofApply(rows, get, msg) {
    var sn = snapState(), n = 0, m = 0;
    rows.forEach(function (r, i) {
      var p = epParse(get(i, "ep")), rec = S.recs[r.tab][r.idx];
      if (r.fj != null) { var fr = (rec.free || [])[r.fj]; if (fr && p.v) { fr.ep = p.v; if (!fr.reason) fr.reason = get(i, "why"); n++; } return; }   /* freie Position: Preis und Grund ins Feld der freien Position */
      if (p.v) { rec.oep = rec.oep || {}; rec.oep[r.key] = { ep: p.v, text: get(i, "text"), why: get(i, "why") }; n++; }
      else if (rec.oep && rec.oep[r.key]) { delete rec.oep[r.key]; if (!Object.keys(rec.oep).length) delete rec.oep; m++; }
    });
    save(); renderForm(); renderResult(); if (window.__LYREF) window.__LYREF(); undoToast(msg || fill(tt("of_saved"), { n: n, m: m }), sn);
  }
  /* Dock-Reiter «Offene Positionen» im Planungstool: Preisfeld, Vorschlag (Interpolation) und Betrag je offene Position, ohne Dialog */
  function ofDock() {
    var R0 = offenRows(), R = { rows: R0.rows.filter(function (r) { return !r.erf; }) }, nErf = R0.rows.length - R.rows.length;
    var erfB = nErf ? '<p><button type="button" class="btn ghost small" data-act="offen">' + esc(fill(tt("of_erfB"), { n: nErf })) + "</button></p>" : "";
    if (!R.rows.length) { ofDockRows = []; return { h: '<p class="hint">' + esc(tt("of_none")) + "</p>" + erfB, n: 0 }; }
    var nV = R.rows.filter(function (r) { return r.vor && !r.ep; }).length;
    var h = '<p class="hint">' + esc(tt("of_dHint")) + '</p>' + (nV > 1 ? '<p><button type="button" class="btn small" data-ofvall>' + esc(fill(tt("of_vAll"), { n: nV })) + "</button></p>" : "") + '<div class="oftab"><table class="lytab ofdt"><thead><tr><th scope="col">' + esc(tt("of_c_pos")) + '</th><th scope="col" class="num">' + esc(tt("c_qty")) + '</th><th scope="col">' + esc(tt("of_c_ep")) + '</th><th scope="col">' + esc(tt("of_cVor")) + '</th><th scope="col" class="num">' + esc(tt("c_tot")) + "</th></tr></thead><tbody>" +
      R.rows.map(function (r, i) {
        var lab = r.el + " – " + r.txt, v = r.vor;
        return '<tr data-ofd="' + i + '"' + (r.erf ? ' class="erf"' : "") + '><td><span class="ofel">' + esc(r.el) + "</span>" + esc(r.txt) + '</td><td class="num">' + qf(r.qty) + " " + esc(r.unit) + '</td><td><input type="text" inputmode="decimal" data-of="' + i + '" data-f="ep" value="' + esc(r.ep) + '" placeholder="' + esc(v ? String(v.ep) : "") + '" aria-label="' + esc(tt("of_c_ep") + " (CHF/" + r.unit + ") – " + lab) + '"><input type="hidden" data-of="' + i + '" data-f="text" value="' + esc(r.text) + '"><input type="hidden" data-of="' + i + '" data-f="why" value="' + esc(r.why) + '"></td><td>' +
          (v ? '<button type="button" class="btn ghost small" data-ofvor="' + i + '" data-vor="' + esc(String(v.ep)) + '" data-why="' + esc(v.why) + '" title="' + esc(v.why) + '">' + esc(fill(tt("of_vorBtn"), { p: chf(v.ep), c: tt("of_cf_" + v.conf) })) + '</button><span class="ofsch">' + esc(tt("of_sch")) + "</span>" : "<span class=\"hint\">–</span>") + '</td><td class="num" data-ofs="' + i + '">' + (r.ep ? chf(r2(r.qty * +r.ep)) : "–") + "</td></tr>"; }).join("") + '</tbody></table></div><p><button type="button" class="btn small" data-ofdsave>' + esc(tt("of_save")) + "</button></p>" + erfB;
    ofDockRows = R.rows; return { h: h, n: R.rows.length };
  }
  var ofDockRows = [];
  function offenOpen(focusKey) {
    var d = document.getElementById("ofDlg"); if (d) d.remove(); var R = offenRows();
    d = document.createElement("dialog"); d.id = "ofDlg"; d.className = "rpdlg ofdlg"; d.setAttribute("aria-labelledby", "ofT");
    var inp = function (i, k, v, lab, cls) { return '<input type="text" class="' + cls + '" data-of="' + i + '" data-f="' + k + '" value="' + esc(v) + '" aria-label="' + esc(lab) + '"' + (k === "ep" ? ' inputmode="decimal"' + (R.rows[i] && R.rows[i].vor ? ' placeholder="' + esc(String(R.rows[i].vor.ep)) + '"' : "") : "") + ">"; };
    var body = R.rows.length ? '<div class="oftab"><table><thead><tr><th>' + esc(tt("of_c_pos")) + '</th><th class="num">' + esc(tt("c_qty")) + "</th><th>" + esc(tt("of_c_ep")) + "</th><th>" + esc(tt("of_c_text")) + "</th><th>" + esc(tt("of_why")) + '</th><th class="num">' + esc(tt("c_tot")) + "</th></tr></thead><tbody>" +
      R.rows.map(function (r, i) { var lab = r.el + " – " + r.txt; return '<tr data-ofrow="' + i + '"' + (r.erf ? ' class="erf"' : "") + '><td><span class="ofel">' + esc(r.el) + "</span>" + esc(r.txt) + '</td><td class="num">' + qf(r.qty) + " " + esc(r.unit) + "</td><td>" + inp(i, "ep", r.ep, tt("of_c_ep") + " (CHF/" + r.unit + "): " + lab, "ofep") + '<span class="ofu">CHF/' + esc(r.unit) + "</span></td><td>" + inp(i, "text", r.text, tt("of_c_text") + ": " + lab, "oftx") + "</td><td>" + inp(i, "why", r.why, tt("of_why") + ": " + lab, "oftx") + '</td><td class="num ofsum" data-ofs="' + i + '">' + (epParse(r.ep).v ? chf(r2(r.qty * +epParse(r.ep).v)) : "–") + "</td></tr>"; }).join("") + "</tbody></table></div>"
      : '<p class="hint">' + esc(tt("of_none")) + "</p>";
    d.innerHTML = '<form method="dialog"><h2 id="ofT">' + esc(tt("of_t")) + '</h2><p class="hint">' + esc(tt("of_hint")) + "</p>" + body + (R.rest ? '<p class="hint">' + esc(fill(tt("of_rest"), { n: R.rest })) + "</p>" : "") +
      '<p class="hint reqmsg" id="ofErr" role="alert" hidden></p><div class="kmbar">' + (R.rows.length ? '<button type="submit" class="btn" value="save">' + esc(tt("of_save")) + "</button> " : "") + '<button type="submit" class="btn ghost" value="x" formnovalidate>' + esc(tt("rp_close")) + "</button></div></form>";
    document.body.appendChild(d); d.addEventListener("close", function () { d.remove(); });
    d.addEventListener("input", function (e) { var t = e.target; if (t.dataset.f !== "ep") return; var i = +t.dataset.of, p = epParse(t.value), c = d.querySelector('[data-ofs="' + i + '"]'); t.setAttribute("aria-invalid", p.bad ? "true" : "false"); if (c) c.textContent = p.v ? chf(r2(R.rows[i].qty * +p.v)) : "–"; });
    d.querySelector("form").addEventListener("submit", function (e) {
      if (!e.submitter || e.submitter.value !== "save") return;
      var bad = null; [].slice.call(d.querySelectorAll('[data-f="ep"]')).forEach(function (t) { if (!bad && epParse(t.value).bad) bad = t; });
      if (bad) { e.preventDefault(); var er = d.querySelector("#ofErr"); er.hidden = false; er.textContent = tt("of_bad"); bad.focus(); return; }
      ofApply(R.rows, function (i, k) { var t = d.querySelector('[data-of="' + i + '"][data-f="' + k + '"]'); return t ? String(t.value).trim() : ""; });
    });
    d.showModal();
    var f = focusKey ? [].slice.call(d.querySelectorAll('tr[data-ofrow]')).filter(function (tr) { var k = R.rows[+tr.dataset.ofrow].key; return k === focusKey || k.indexOf(focusKey + "|") === 0; })[0] : null;
    var fi = (f || d).querySelector('[data-f="ep"]'); if (fi) fi.focus();
  }
  /* ---------- Projektbericht (Druck/PDF): nach Abschnitten oder zusammengefasst mit Totalen ---------- */
  function reportTotals(out) {
    var lines = out.summary || [], cnt = function (tab) { return out.elems.filter(function (e) { return e.tab === tab && (e.lines.length || tab !== "graben"); }).length; };
    var txt = function (l) { return String(/^\d{3}\//.test(l.key) ? (lvC(l.key) || "") + " " + (lvT(l.key) || "") : l.text || "").toLowerCase(); }, sumBy = function (unit, re, ex) { var q = 0, n = 0; lines.forEach(function (l) { if (l.flag === "offen") return; if (String(l.unit || "").toLowerCase().replace("³", "3").replace("²", "2") === unit && re.test(txt(l)) && !(ex && ex.test(txt(l)))) { q += +l.qty || 0; n++; } }); return [r2(q), n]; };
    var rows = [], add = function (k, v, u, n, note) { if (v > 0) rows.push({ k: k, v: v, u: u, n: n, note: note || "" }); };
    var ns = cnt("schacht"), nw = cnt("werkloch"), ng = cnt("geb"); add(tt("rp_t_sch"), ns, tt("rp_u_stk"), ns); add(tt("rp_t_wl"), nw, tt("rp_u_stk"), nw); add(tt("rp_t_geb"), ng, tt("rp_u_stk"), ng);
    var gl = 0; out.elems.forEach(function (e) { if (e.tab === "graben" && S.recs.graben[e.idx]) gl += num(S.recs.graben[e.idx].L, 0); }); add(tt("rp_t_gr"), r2(gl), "m", cnt("graben"));
    var a = sumBy("m3", /aushub für|ausheben/, /transport|deponi|gebühr|aufladen|verwert|abtransport|entsorg|einbau|auffüll|verfüll/); add(tt("rp_t_aus"), a[0], "m³", a[1], tt("rp_n_aus"));
    var r = sumBy("m", /kabelschutzrohre.*liefern|rohre.*liefern/, /einziehen|kalibr|verlegen/); add(tt("rp_t_rohr"), r[0], "m", r[1], tt("rp_n_rohr"));
    var erfR = []; out.elems.forEach(function (e) { e.lines.forEach(function (l) { if (l.flag === "erfasst") erfR.push(l); }); });
    if (erfR.length) rows.push({ k: tt("rp_t_erf"), v: erfR.length, u: tt("rp_u_pos"), n: erfR.length, note: "CHF " + chf(r2(erfR.reduce(function (a, l) { return a + l.total; }, 0))) + " · " + tt("c_erfTag") });
    if (out.nOffen) rows.push({ k: "⚠ " + tt("rp_t_off"), v: out.nOffen, u: tt("rp_u_pos"), n: out.nOffen, note: tt("k_offenV") });
    return rows;
  }
  /* Projektbericht: Situationskarte auf eigener Querseite – nur Leitungen, Schächte und Notizen, auf der Karte nur Nummern (L1 …, 1 …), Beschreibung in der Tabelle, Hintergrund abgeschwächt */
  var RPW = 760, RPH = 900;   /* A4 hoch: 186 mm breit, ca. 220 mm hoch (Seitenverhältnis fest, nichts verzogen) */
  function rpGeo() { var g = situGeo(); g.areas = []; g.sond = []; g.wl = []; g.geb = []; g.extra = []; g.lab = { lines: S.karte.lines.map(function (l, i) { return "L" + (i + 1); }), pts: [] }; return g; }
  function rpCacheBg() { var K = S.karte; if (!K.lines.length && !K.pts.length && !K.notes.length) return; var g = rpGeo(), base = KARTE.ovBase(K.base); if (K.bgRp && K.bgRp.key === KARTE.bgKey(g, RPW, RPH, base)) return; KARTE.cacheBg(g, base, RPW, RPH, function (bg) { S.karte.bgRp = bg; save(); }); }
  /* Deckblatt: erste Seite des Projektberichts zeigt immer das Luftbild (SWISSIMAGE) mit Leitungen und Schächten, danach folgen Situation (Karte) und Plan */
  var CVW = 760, CVH = 470;
  function rpCoverGeo() { var g = rpGeo(); g.lab = { lines: [], pts: [] }; return g; }
  function rpCacheCover() { var K = S.karte; if (!K.lines.length && !K.pts.length && !K.notes.length) return; var g = rpCoverGeo(); if (K.bgCv && K.bgCv.key === KARTE.bgKey(g, CVW, CVH, "luft")) return; KARTE.cacheBg(g, "luft", CVW, CVH, function (bg) { S.karte.bgCv = bg; save(); }); }
  function reportCover() {
    var K = S.karte; if (!(K.lines.length || K.pts.length || K.notes.length)) return "";
    var g = rpCoverGeo(), bg = K.bgCv && K.bgCv.key === KARTE.bgKey(g, CVW, CVH, "luft") ? K.bgCv.src : null;
    var fig = KARTE.mapFigure(g, tt, { W: CVW, H: CVH, k: 1.7, pale: 0, base: "luft", bg: bg, labels: false, cls: "situfig rpcoverfig", cap: fill(tt("rp_coverCap"), { m: KARTE.fmt(KARTE.total(g.lines)) }) });
    return fig ? '<section class="rp-sec rp-cover">' + fig.outerHTML + "</section>" : "";
  }
  function reportMap() {
    var K = S.karte, P = S.plan, h = "", hasMap = K.lines.length || K.pts.length || K.notes.length;
    if (hasMap) {
      var g = rpGeo(), base = KARTE.ovBase(K.base), bg = K.bgRp && K.bgRp.key === KARTE.bgKey(g, RPW, RPH, base) ? K.bgRp.src : null, lab = mkLabels(K, mapFns());
      var fig = KARTE.mapFigure(g, tt, { W: RPW, H: RPH, k: 1.7, pale: 0.55, base: base, bg: bg, labels: true, dxf: K.dxf, cls: "situfig rpmapfig", cap: fill(tt("rp_mapCap"), { m: KARTE.fmt(KARTE.total(g.lines)), n: K.lines.length, s: K.pts.length }) });
      var rows = K.lines.map(function (l, i) { return '<tr><td class="rpnr">L' + (i + 1) + "</td><td>" + esc(tt("rp_mapLine")) + "</td><td>" + esc(lab.lines[i] || "") + "</td></tr>"; }).concat(K.pts.map(function (p, i) { return '<tr><td class="rpnr">' + (i + 1) + "</td><td>" + esc(tt("rp_mapSch")) + "</td><td>" + esc(lab.pts[i] || "") + "</td></tr>"; }));
      h += '<section class="rp-sec rp-map"><h2>' + esc(tt("sit_h")) + "</h2>" + (fig ? fig.outerHTML : "") +
        (rows.length ? '<table class="rp-tab rp-maptab"><thead><tr><th>' + esc(tt("rp_mapNr")) + "</th><th>" + esc(tt("rp_mapObj")) + "</th><th>" + esc(tt("rp_mapDesc")) + "</th></tr></thead><tbody>" + rows.join("") + "</tbody></table>" : "") + "</section>";
    }
    if (P.img) { var pv = KARTE.planPreview(P, tt, mkLabels(P, planFns())); if (pv) { pv.className = "situfig"; h += '<section class="rp-sec"><h2>' + esc(tt("sit_capPlan")) + "</h2>" + pv.outerHTML + "</section>"; } }
    return h;
  }
  /* V143: Kostenübersicht im Bericht – zwei Kreisdiagramme (Arbeitsgattung, Bauteil), Top 6 + «Übrige», Tabelle mit CHF und Anteil.
     Basis: Zwischensumme Bauarbeiten (LV-Positionen inkl. Baustelleneinrichtung/Regie, vor Rabatt und MWST, ohne Honorar). Farben: validierte Reihe (dataviz). */
  var DIA_COL = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6"], DIA_REST = "#8a9094";
  function diaParts(map) {
    var a = Object.keys(map).map(function (k) { return { k: k, v: r2(map[k]) }; }).filter(function (x) { return x.v > 0.004; }).sort(function (x, y) { return y.v - x.v; });
    if (a.length > 7) { var rest = a.slice(6).reduce(function (s0, x) { return s0 + x.v; }, 0); a = a.slice(0, 6).concat([{ k: tt("rp_dia_rest"), v: r2(rest), rest: true }]); }
    a.forEach(function (x, i) { x.c = x.rest ? DIA_REST : DIA_COL[i]; }); return a;
  }
  function diaSvg(parts, tot, title) {
    var R = 80, r0 = 46, cx = 90, cy = 90, a0 = -Math.PI / 2, o = '<svg class="rp-pie" viewBox="0 0 180 180" width="180" height="180" role="img" aria-label="' + esc(title) + '">';
    var P = function (r, a) { return (cx + r * Math.cos(a)).toFixed(2) + " " + (cy + r * Math.sin(a)).toFixed(2); };
    if (parts.length === 1) o += '<circle cx="90" cy="90" r="' + (R + r0) / 2 + '" fill="none" stroke="' + parts[0].c + '" stroke-width="' + (R - r0) + '"><title>' + esc(parts[0].k) + "</title></circle>";
    else parts.forEach(function (x) { var a1 = a0 + x.v / tot * 2 * Math.PI, lg = a1 - a0 > Math.PI ? 1 : 0;
      o += '<path d="M' + P(R, a0) + " A" + R + " " + R + " 0 " + lg + " 1 " + P(R, a1) + " L" + P(r0, a1) + " A" + r0 + " " + r0 + " 0 " + lg + " 0 " + P(r0, a0) + 'Z" fill="' + x.c + '" stroke="#fff" stroke-width="2"><title>' + esc(x.k + ": CHF " + chf(x.v) + " (" + (x.v / tot * 100).toFixed(1) + " %)") + "</title></path>"; a0 = a1; });
    return o + '<text x="90" y="86" text-anchor="middle" class="rp-pie-t">CHF</text><text x="90" y="104" text-anchor="middle" class="rp-pie-v">' + esc(new Intl.NumberFormat("de-CH", { maximumFractionDigits: 0 }).format(tot)) + "</text></svg>";
  }
  function diaBlock(map, title, col) {
    var parts = diaParts(map), tot = parts.reduce(function (s0, x) { return s0 + x.v; }, 0); if (!(tot > 0)) return "";
    return '<div class="rp-dia"><h3>' + esc(title) + "</h3>" + diaSvg(parts, tot, title) + '<table class="rp-tab rp-diat"><thead><tr><th>' + esc(col) + '</th><th class="num">CHF</th><th class="num">' + esc(tt("rp_dia_pct")) + "</th></tr></thead><tbody>" +
      parts.map(function (x) { return '<tr><td><span class="rp-dk"><svg class="rp-sw" width="10" height="10" aria-hidden="true"><rect width="10" height="10" rx="2" fill="' + x.c + '"/></svg><span>' + esc(x.k) + '</span></span></td><td class="num">' + chf(x.v) + '</td><td class="num">' + (x.v / tot * 100).toFixed(1) + " %</td></tr>"; }).join("") + "</tbody></table></div>";
  }
  function reportDia(out) {
    var art = {}, bt = {}, add = function (m, k, v) { m[k] = (m[k] || 0) + v; }, lab = function (g, alt) { var t = g ? tt(g) : ""; return t && t !== g ? t : alt; };
    out.elems.forEach(function (e) { e.lines.forEach(function (l) { if (!(l.total > 0)) return; add(art, lab(l.grp, tt("rp_dia_rest")), l.total); add(bt, tt("tab_" + e.tab), l.total); }); });
    out.vor.lines.forEach(function (l) { if (l.total > 0) { add(art, lab(l.grp, tt("h_vorarbeiten")), l.total); add(bt, tt("h_vorarbeiten"), l.total); } });
    out.be.lines.forEach(function (l) { if (l.total > 0) { add(art, lab(l.grp, tt("h_be")), l.total); add(bt, tt("h_be"), l.total); } });
    var p = diaParts(art), tot = p.reduce(function (s0, x) { return s0 + x.v; }, 0); if (!(tot > 0)) return "";
    return '<section class="rp-sec rp-kdia"><h2>' + esc(tt("rp_h_dia")) + '</h2><p class="rp-dia-lead">' + esc(fill(tt("rp_dia_top"), { a: p[0].k, p: (p[0].v / tot * 100).toFixed(0) })) + '</p><div class="rp-dias">' +
      diaBlock(art, tt("rp_dia_art"), tt("rp_dia_c_art")) + diaBlock(bt, tt("rp_dia_bt"), tt("rp_dia_c_bt")) + '</div><p class="rp-dia-b">' + esc(fill(tt("rp_dia_basis"), { z: chf(r2(tot)) })) + "</p></section>";
  }
  /* V145: Fotodokumentation – Angaben im Projekt (S.fotos), Bilder im Gerätespeicher (FOTO); Bericht lädt die Bilder vor dem Aufbau */
  var FOTO_OK = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/, rpFotoImg = {};
  function fotoApi() {
    var find = function (id) { return (S.fotos || []).filter(function (f) { return f.id === id; })[0]; };
    return { list: function () { return S.fotos || []; }, add: function (f) { S.fotos.push(f); save(); },
      upd: function (id, p) { var f = find(id); if (f) { Object.assign(f, p); save(); } },
      del: function (id) { S.fotos = S.fotos.filter(function (f) { return f.id !== id; }); if (window.FOTO) FOTO.del(id); save(); } };
  }
  function fotoObj(id) {
    var K = S.karte, o, by = function (a) { return (a || []).filter(function (x) { return x.id === id; })[0]; }; if (!id) return tt("ft_free");
    if ((o = by(K.lines))) return tt("km_lineN").replace("{n}", K.lines.indexOf(o) + 1);
    if ((o = by(K.pts))) return o.mode === "abz" ? tt("km_abzN").replace("{n}", K.pts.filter(function (x) { return x.mode === "abz"; }).indexOf(o) + 1) : tt("km_schN").replace("{n}", K.pts.indexOf(o) + 1) + (o.mode === "deckel" ? " · " + tt("km_pm_dk") : "") + (o.name ? " «" + o.name + "»" : "");
    if ((o = by(K.wl))) return tt("km_wlN").replace("{n}", K.wl.indexOf(o) + 1); if ((o = by(K.geb))) return tt("km_gebN").replace("{n}", K.geb.indexOf(o) + 1);
    if ((o = by(K.sond))) return tt("km_sondN").replace("{n}", K.sond.indexOf(o) + 1); if ((o = by(K.areas))) return tt("km_areaN").replace("{n}", K.areas.indexOf(o) + 1);
    return tt("ft_free");
  }
  function reportFotos() {
    var F = S.fotos || []; if (!F.length) return ""; var c0 = function (v) { return Math.round(v).toLocaleString("de-CH"); };
    return '<section class="rp-sec rp-foto"><h2>' + esc(tt("rp_h_foto")) + '</h2><div class="rp-fotos">' + F.map(function (f, i) {
      var u = rpFotoImg[f.id], d = new Date(f.t), when = isNaN(d) ? "" : d.toLocaleDateString("de-CH") + " " + d.toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" }), lbl = tt("ft_n").replace("{n}", i + 1) + " · " + fotoObj(f.obj);
      var where = f.pt ? "E " + c0(f.pt[0]) + " / N " + c0(f.pt[1]) + (f.acc != null ? " (± " + f.acc + " m)" : "") : "";
      return '<figure class="rp-ft">' + (u && FOTO_OK.test(u) ? '<img src="' + u + '" alt="' + esc(lbl) + '">' : '<div class="rp-ft-x">' + esc(tt("ft_missing")) + "</div>") +
        "<figcaption><b>" + esc(lbl) + "</b><br>" + esc([when, where].filter(Boolean).join(" · ")) + (f.note ? '<br><span class="rp-ft-n">' + esc(f.note) + "</span>" : "") + "</figcaption></figure>";
    }).join("") + "</div></section>";
  }
  /* V145: Machbarkeitsbericht – Beurteilung von Hand (machbar / bedingt / nicht machbar), Prüfpunkte als Vorschlag aus Warnungen und Konflikten */
  function mbSug(out) {
    var a = [], add = function (t) { if (t && a.indexOf(t) < 0) a.push(t); }, K = S.karte;
    if (!(K.lines.length || K.pts.length)) add(tt("mb_s_nomap"));
    (KARTE.gebHits ? KARTE.gebHits(K) : []).forEach(function (g) { add(tt("rc_gebLine").replace("{n}", g.n).replace("{m}", String(g.m))); });
    var nDk = K.pts.filter(function (p) { return p.mode === "deckel"; }).length; if (nDk) add(tt("mb_s_dk").replace("{n}", nDk));
    var nAir = K.lines.filter(function (l) { return l.hzArt === "luft" || l.hzArt === "bohr"; }).length; if (nAir) add(tt("mb_s_air").replace("{n}", nAir));
    wl(out).filter(function (w) { return w.sev !== "info"; }).forEach(function (w) { add((w.el && w.el !== "—" ? w.el + ": " : "") + fill(tt("w_" + w.id), w.args)); });
    return a;
  }
  function mbPunkte(out) { var M0 = S.mb || {}; return mbSug(out).filter(function (t) { return (M0.aus || []).indexOf(t) < 0; }).concat(String(M0.eigene || "").split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean)); }
  function mbBuild(o, out) {
    var k = S.kopf, mb = S.mb || {}, sm = out.sum, h = "<h1>" + esc(tt("mb_title")) + "</h1>", u = mb.u || "";
    if (o.kopf) h += '<table class="rp-meta"><tbody>' + [["projekt", k.projekt], ["sap", k.sap], ["ort", k.ort], ["bearb", k.bearb ? k.bearb + (k.rolle ? " (" + tt("r_" + k.rolle) + ")" : "") : ""], ["datum", k.datum || today()], ["ph_label", phaseOf().lab + (phaseSpan(sm.netto) ? " · " + phaseSpan(sm.netto) : "")]].filter(function (x) { return x[1]; }).map(function (x) { return "<tr><th>" + esc(tt(x[0])) + "</th><td>" + esc(x[1]) + "</td></tr>"; }).join("") + "</tbody></table>";
    h += '<section class="rp-sec rp-mb"><h2>' + esc(tt("mb_h_urt")) + '</h2><p class="rp-mb-u rp-mb-' + (u || "offen") + '"><b>' + esc(tt("mb_u_" + (u || "offen"))) + "</b></p>" + (mb.text ? '<p class="rp-mb-t">' + esc(mb.text).replace(/\n/g, "<br>") + "</p>" : "") + "</section>";
    if (o.situ) h += reportMap();
    if (o.parz !== false) h += PARZ.report(S, tt, fill);   /* Betroffene Parzellen (nur wenn erfasst) */
    if (o.fl !== false && flHas()) { var FC = flCalc(); h += FL.html(FC.R, FC.M, tt, { fig: flFig(FC) }); }   /* Fremdleitungen (K-Nummern wie in der Situationskarte) */
    var pk = mbPunkte(out); h += '<section class="rp-sec rp-mbp"><h2>' + esc(tt("mb_h_pk")) + "</h2>" + (pk.length ? '<ul class="rp-warn">' + pk.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" : "<p>" + esc(tt("mb_pk_none")) + "</p>") + "</section>";
    if (o.foto !== false) h += reportFotos();
    var rr = [[tt("mb_k_zw"), sm.zwischen], [tt("mb_k_net"), sm.nettoR != null ? sm.nettoR : sm.netto], [tt("mb_k_mw").replace("{p}", sm.mwSatz != null ? String(Math.round(sm.mwSatz * 1000) / 10) : ""), sm.mwst], [tt("mb_k_br"), sm.brutto]];
    h += '<section class="rp-sec rp-mbk"><h2>' + esc(tt("mb_h_k")) + '</h2><table class="rp-tab"><tbody>' + rr.map(function (x, i) { return "<tr" + (i === rr.length - 1 ? ' class="rp-mbk-t"' : "") + "><th>" + esc(x[0]) + '</th><td class="num">CHF ' + chf(x[1]) + "</td></tr>"; }).join("") + '</tbody></table><p class="rp-dia-b">' + esc(tt("mb_k_hint")) + "</p></section>";
    if (o.dia !== false) h += reportDia(out);
    h += '<p class="rp-foot">' + esc(tt("mb_foot")) + " · " + esc(today()) + "</p>";
    return h;
  }
  function reportBuild(o) {
    var out = KVE.calc(S, LV), k = S.kopf, h = "";
    if (o.art === "mb") return mbBuild(o, out);
    h += "<h1>" + esc(tt("rp_title")) + "</h1>";
    if (o.kopf) h += '<table class="rp-meta"><tbody>' + [["projekt", k.projekt], ["sap", k.sap], ["ort", k.ort], ["bearb", k.bearb ? k.bearb + (k.rolle ? " (" + tt("r_" + k.rolle) + ")" : "") : ""], ["datum", k.datum || today()], ["ph_label", phaseOf().lab + (phaseSpan(out.sum.netto) ? " · " + phaseSpan(out.sum.netto) : "")]].filter(function (x) { return x[1]; }).map(function (x) { return "<tr><th>" + esc(tt(x[0])) + "</th><td>" + esc(x[1]) + "</td></tr>"; }).join("") + "</tbody></table>";
    h += reportCover();
    if (o.dia !== false) h += reportDia(out);
    if (o.situ) h += reportMap();
    if (o.parz !== false) h += PARZ.report(S, tt, fill);   /* Betroffene Parzellen (nur wenn erfasst) */
    if (o.fl !== false && flHas()) { var FC = flCalc(); h += FL.html(FC.R, FC.M, tt, { fig: flFig(FC) }); }   /* Fremdleitungen (K-Nummern wie in der Situationskarte) */
    if (o.v3d !== false && S.v3d && S.v3d.img) h += '<section class="rp-sec rp-3d"><h2>' + esc(tt("v3_title")) + '</h2><figure><img src="' + S.v3d.img + '" alt="' + esc(tt("v3_title")) + '"><figcaption>' + esc(fill(tt("rp_3dCap"), { x: S.v3d.ex || 1 })) + "</figcaption></figure></section>";
    if (o.mengen) {
      if (o.mode === "total") {
        var rows = reportTotals(out);
        h += '<section class="rp-sec"><h2>' + esc(tt("rp_h_tot")) + '</h2><table class="rp-tab"><thead><tr><th>' + esc(tt("rp_c_kat")) + '</th><th class="num">' + esc(tt("c_qty")) + "</th><th>" + esc(tt("c_unit")) + '</th><th class="num">' + esc(tt("rp_c_pos")) + "</th></tr></thead><tbody>" +
          (rows.length ? rows.map(function (x) { return "<tr><td>" + esc(x.k) + (x.note ? '<div class="rw">' + esc(x.note) + "</div>" : "") + '</td><td class="num">' + qf(x.v) + "</td><td>" + esc(x.u) + '</td><td class="num">' + x.n + "</td></tr>"; }).join("") : '<tr><td colspan="4">' + esc(tt("rp_none")) + "</td></tr>") + "</tbody></table></section>";
        if (o.pos) {
          var z = "<table>" + head() + "<tbody>", curCh = ""; out.summary.forEach(function (l) { var ch = l.key === "—" ? "—" : l.key === "OFFEN" ? "OFFEN" : l.key === "Pauschal" ? "P" : l.key.split("/")[0]; if (ch !== curCh) { curCh = ch; z += '<tr class="grp"><td colspan="6">' + (ch === "—" ? esc(tt("g_frei")) : ch === "OFFEN" ? esc(tt("c_offenTag")) : ch === "P" ? esc(tt("g_pausch")) : "NPK " + ch + " · " + esc(CHAPTERS[ch] || "")) + "</td></tr>"; } z += rowHtml(l); });
          h += '<section class="rp-sec"><h2>' + esc(tt("h_zus")) + "</h2>" + z + "</tbody></table></section>";
        }
      } else {
        h += '<section class="rp-sec"><h2>' + esc(tt("h_aufst")) + "</h2>";
        out.elems.forEach(function (e) { if (!e.lines.length) return; h += "<h3>" + esc(tt("tab_" + e.tab) + " · " + e.name) + "</h3><table>" + head() + "<tbody>" + groupedRows(e.lines) + "</tbody>" + foot(e.sum) + "</table>"; });
        if (out.vor.lines.length) h += "<h3>" + esc(tt("h_vorarbeiten")) + "</h3><table>" + head() + "<tbody>" + out.vor.lines.map(rowHtml).join("") + "</tbody>" + foot(out.vor.sum) + "</table>";
        if (out.be.lines.length) h += "<h3>" + esc(tt("h_be")) + "</h3><table>" + head() + "<tbody>" + out.be.lines.map(rowHtml).join("") + "</tbody>" + foot(out.be.sum) + "</table>";
        h += "</section>";
      }
    }
    if (o.kosten) { var kb = $("#result .kostblk"); if (kb) { var kc = document.createElement("div"); kc.innerHTML = kb.innerHTML; [].forEach.call(kc.querySelectorAll(".no-print"), function (n) { n.remove(); }); h += '<section class="rp-sec">' + kc.innerHTML + "</section>"; } }   /* Bedienelemente (z. B. Rolle im Kostenteiler) gehören nicht in den Bericht */
    if (o.annahmen) { var sn = $("#result table.sens"); if (sn) h += '<section class="rp-sec"><h2>' + esc(tt("h_annahmen")) + "</h2>" + sn.outerHTML + "</section>"; }
    if (o.foto !== false) h += reportFotos();
    if (o.warn) { var ws = wl(out).filter(function (w) { return w.sev !== "info"; }); if (ws.length) h += '<section class="rp-sec"><h2>' + esc(tt("h_warn")) + '</h2><ul class="rp-warn">' + ws.map(function (w) { return "<li><b>" + esc(w.el ? w.el + ": " : "") + "</b>" + esc(fill(tt("w_" + w.id), w.args)) + "</li>"; }).join("") + "</ul></section>"; }
    h += '<p class="rp-foot">' + esc(tt("rp_foot")) + " · " + esc(today()) + "</p>";
    return h;
  }
  function reportOpen() {
    var d = document.getElementById("reportDlg"); if (d) d.remove();
    var R = S.ui.report = Object.assign({ art: "pb", mode: "abschnitte", kopf: true, dia: true, situ: true, v3d: true, foto: true, mengen: true, pos: true, kosten: true, annahmen: true, warn: true, parz: true, fl: true }, S.ui.report || {});
    var mb = S.mb, out0 = KVE.calc(S, LV), sug = mbSug(out0);
    d = document.createElement("dialog"); d.id = "reportDlg"; d.className = "rpdlg"; d.setAttribute("aria-labelledby", "rpT");
    var cb = function (k, lab, x) { return '<label class="rp-cb"' + (x ? ' data-rpx="' + x + '"' : "") + '><input type="checkbox" data-rp="' + k + '"' + (R[k] ? " checked" : "") + "> " + esc(tt(lab)) + "</label>"; };
    var rd = function (nm, v, cur, lab, sub) { return '<label class="rp-cb"><input type="radio" name="' + nm + '" value="' + v + '"' + (cur === v ? " checked" : "") + "> <b>" + esc(tt(lab)) + "</b>" + (sub ? '<span class="rp-sub">' + esc(tt(sub)) + "</span>" : "") + "</label>"; };
    d.innerHTML = '<form method="dialog"><h2 id="rpT">' + esc(tt("rp_dlgT")) + "</h2>" +
      '<fieldset class="rp-fs"><legend>' + esc(tt("rp_art")) + "</legend>" + rd("rpa", "pb", R.art === "mb" ? "" : "pb", "rp_title", "rp_art_pb") + rd("rpa", "mb", R.art === "mb" ? "mb" : "", "mb_title", "rp_art_mb") + "</fieldset>" +
      '<fieldset class="rp-fs" data-rpx="pb"><legend>' + esc(tt("rp_gl")) + "</legend>" + rd("rpm", "abschnitte", R.mode !== "total" ? "abschnitte" : "", "rp_m_abs", "rp_m_abs_s") + rd("rpm", "total", R.mode === "total" ? "total" : "", "rp_m_tot", "rp_m_tot_s") + "</fieldset>" +
      '<fieldset class="rp-fs" data-rpx="mb"><legend>' + esc(tt("mb_h_urt")) + "</legend>" + ["machbar", "bedingt", "nicht"].map(function (v) { return rd("mbu", v, mb.u, "mb_u_" + v); }).join("") +
        '<p class="hint">' + esc(fill(tt(sug.length ? "mb_vor_b" : "mb_vor_m"), { n: sug.length })) + "</p>" +
        '<label class="rp-ta">' + esc(tt("mb_text")) + '<textarea id="rpMbT" rows="3" maxlength="2000"></textarea></label></fieldset>' +
      '<fieldset class="rp-fs" data-rpx="mb"><legend>' + esc(tt("mb_h_pk")) + "</legend>" + (sug.length ? '<p class="hint">' + esc(tt("mb_pk_hint")) + "</p>" + sug.map(function (t, i) { return '<label class="rp-cb rp-pk"><input type="checkbox" data-mbp="' + i + '"' + ((mb.aus || []).indexOf(t) < 0 ? " checked" : "") + "> " + esc(t) + "</label>"; }).join("") : '<p class="hint">' + esc(tt("mb_pk_none")) + "</p>") +
        '<label class="rp-ta">' + esc(tt("mb_eigene")) + '<textarea id="rpMbE" rows="3" maxlength="2000"></textarea></label></fieldset>' +
      '<fieldset class="rp-fs"><legend>' + esc(tt("rp_inh")) + "</legend>" + cb("kopf", "rp_i_kopf") + cb("dia", "rp_i_dia") + cb("situ", "rp_i_situ") + ((S.parz && S.parz.items || []).length ? cb("parz", "rp_i_parz") : "") + (flHas() ? cb("fl", "rp_i_fl") : "") + ((S.fotos || []).length ? cb("foto", "rp_i_foto") : "") + (S.v3d && S.v3d.img ? cb("v3d", "rp_i_3d", "pb") : "") + cb("mengen", "rp_i_mengen", "pb") + cb("pos", "rp_i_pos", "pb") + cb("kosten", "rp_i_kosten", "pb") + cb("annahmen", "rp_i_ann", "pb") + cb("warn", "rp_i_warn", "pb") + "</fieldset>" +
      '<p class="hint">' + esc(tt("rp_hint")) + '</p><div class="kmbar"><button type="submit" class="btn" value="print" id="rpGo">' + esc(tt("rp_go")) + '</button> <button type="submit" class="btn ghost" value="x">' + esc(tt("rp_close")) + "</button></div></form>";
    document.body.appendChild(d); d.querySelector("#rpMbT").value = mb.text || ""; d.querySelector("#rpMbE").value = mb.eigene || "";
    var art = function () { var a = d.querySelector("input[name=rpa]:checked"); return a ? a.value : "pb"; };
    var vis = function () { var a = art(); [].slice.call(d.querySelectorAll("[data-rpx]")).forEach(function (x) { x.hidden = x.getAttribute("data-rpx") !== a; }); };
    [].slice.call(d.querySelectorAll("input[name=rpa]")).forEach(function (x) { x.addEventListener("change", vis); }); vis();
    d.addEventListener("close", function () { d.remove(); });
    d.querySelector("form").addEventListener("submit", function (e) {
      var sub = e.submitter && e.submitter.value; if (sub !== "print") return;
      R.art = art(); var mm = d.querySelector("input[name=rpm]:checked"); R.mode = mm ? mm.value : "abschnitte"; [].slice.call(d.querySelectorAll("[data-rp]")).forEach(function (i) { R[i.dataset.rp] = i.checked; });
      var mu = d.querySelector("input[name=mbu]:checked"); S.mb.u = mu ? mu.value : ""; S.mb.text = d.querySelector("#rpMbT").value.trim(); S.mb.eigene = d.querySelector("#rpMbE").value.trim();
      S.mb.aus = sug.filter(function (t, i) { var c = d.querySelector('[data-mbp="' + i + '"]'); return c && !c.checked; }); save();
      var ids = (S.fotos || []).map(function (f) { return f.id; }), pre = ids.length && R.foto !== false && window.FOTO ? FOTO.getAll(ids)["catch"](function () { return {}; }) : Promise.resolve({});
      pre.then(function (img) {
        rpFotoImg = img || {};
        var doc = document.getElementById("reportDoc"); if (doc) doc.remove(); doc = document.createElement("div"); doc.id = "reportDoc"; doc.className = "rp"; doc.innerHTML = reportBuild(R); document.body.appendChild(doc); wrapTables(doc); rpFotoImg = {};
        document.body.classList.add("report-print");
        var ims = [].slice.call(doc.querySelectorAll("image")).filter(function (im) { return !/^data:/.test(im.getAttribute("href") || ""); });   /* Kartenhintergrund noch nicht im Projekt: höchstens 5 s auf das Bild warten */
        Promise.all(ims.map(function (im) { return new Promise(function (r) { var t = setTimeout(r, 5000); im.addEventListener("load", function () { clearTimeout(t); r(); }); im.addEventListener("error", function () { clearTimeout(t); r(); }); }); })).then(function () { setTimeout(function () { window.print(); }, 50); });
      });
    });
    d.showModal(); rpCacheBg(); rpCacheCover();
  }
  /* ---------- Excel ---------- */
  var XL = XLSXW.ST;
  function sheetName(s, used) { var n = String(s).replace(/[\[\]:*?\/\\]/g, " ").slice(0, 31).trim(), b = n, i = 2; while (used.indexOf(n) >= 0) n = b.slice(0, 28) + " " + (i++); used.push(n); return n; }
  function qn(n) { return "'" + String(n).replace(/'/g, "''") + "'"; }
  /* ---------- Excel: Offertregister für die Offertstellung (leer / mit Projektpreisen) ----------
     Positionen des Projekts mit Mengen, dazu NPK 111 (Regie) und NPK 113 (Baustelleneinrichtung) vollständig; EP gelb = Eingabe;
     Betrag, Kapitelsummen, Rabatt-Staffel, Installationspauschale und MWST als Formeln (wie Kostenblatt). Druckfertig A4 hoch. */
  function offerSheet(out, priced, used, txt) {
    var R = [], k = S.kopf, sm = out.sum, nr = function () { return R.length + 1; };
    var line = function (cells) { R.push(cells); return R.length; };
    var fillRow = function (st, first) { var r = [{ v: first, s: st }]; for (var i = 1; i < 6; i++) r.push({ v: null, s: st }); return r; };   /* leere Zellen: Kapiteltitel läuft über */
    line([{ v: tt("ox_title") + " · " + tt(priced ? "ox_priced" : "ox_blank"), s: XL.title }]);
    line([{ v: tt("title") + " · LV Swisscom V1.1 (10.07.2026)", s: XL.grey }]);
    line([]);
    [["projekt", k.projekt], ["sap", k.sap], ["ort", k.ort], ["dv_nr", k.devisNr], ["bearb", k.bearb], ["datum", k.datum || today()]].forEach(function (x) { if (x[1]) line([{ v: tt(x[0]), s: XL.grey }, { v: x[1], s: XL.bold }]); });
    line([]); line([{ v: tt("ox_unt"), s: XL.bold }]);
    ["ox_firma", "ox_adr", "ox_kontakt", "ox_gueltig"].forEach(function (key) { line([{ v: tt(key), s: XL.grey }, { v: null, s: XL.inpTxt }]); });
    line([]); line([{ v: " " }, { v: tt(priced ? "ox_hintPriced" : "ox_hintBlank"), s: XL.info }]); line([{ v: " " }, { v: tt("ox_hintRegie"), s: XL.info }]); line([]);
    var head = line([tt("c_pos"), tt("c_text"), tt("c_qty"), tt("c_unit"), tt("c_ep"), tt("c_tot")].map(function (t) { return { v: t, s: XL.hdr }; }));
    /* Kapitel: Projektzeilen (Zusammenstellung) + NPK 111/113 vollständig */
    var chOf = function (l) { return l.key === "—" ? "—" : l.key === "OFFEN" ? "OFFEN" : l.key === "Pauschal" ? "P" : l.key.split("/")[0]; }, CH = {}, order = [];
    out.summary.forEach(function (l) { var c = chOf(l); if (!CH[c]) { CH[c] = []; order.push(c); } CH[c].push(l); });
    ["111", "113"].forEach(function (c) {
      var have = {}; (CH[c] || []).forEach(function (l) { have[l.key] = 1; });
      var add = Object.keys(LV).filter(function (key) { return key.split("/")[0] === c && !have[key]; }).map(function (key) { return { key: key, unit: LV[key].u, ep: LV[key].ep, qty: null, total: 0, ansatz: true }; });
      if (!CH[c]) { CH[c] = []; order.push(c); } CH[c] = CH[c].concat(add).sort(function (a, b) { return a.key < b.key ? -1 : a.key > b.key ? 1 : 0; });
    });
    var num3 = function (c) { return /^\d{3}$/.test(c); }; order.sort(function (a, b) { return num3(a) && num3(b) ? (a < b ? -1 : 1) : num3(a) ? -1 : num3(b) ? 1 : 0; });
    var subs = [], tot0 = 0, eigRef = null, eig0 = 0;
    order.forEach(function (c) {
      var chl = c === "—" ? tt("g_frei") : c === "OFFEN" ? tt("c_offenTag") : c === "P" ? tt("g_pausch") : "NPK " + c + " · " + (CHAPTERS[c] || ""); line(fillRow(XL.grp, chl));
      var first = nr(), st0 = 0;
      CH[c].forEach(function (l) {
        var r = nr(), off = l.flag === "offen", lv = /^\d{3}\//.test(l.key), ep = priced && !off && l.ep != null ? l.ep : null, qty = l.qty == null ? null : l.qty;
        var text = off ? (l.text ? l.text + " – " : "") + openText(l) : lv ? (lvC(l.key) ? lvC(l.key) + " › " : "") + lvT(l.key) : txt(l);
        var amt = qty == null ? "" : ep == null ? 0 : r2(qty * ep); if (typeof amt === "number") st0 = r2(st0 + amt);
        line([{ v: off ? tt("c_offenTag") : l.key, s: XL.code }, { v: text + (l.ansatz ? "  (" + tt("ox_ansatz") + ")" : ""), s: l.ansatz ? XL.ctx : XL.wrap }, qty == null ? { v: null, s: XL.num } : { v: qty, s: XL.num }, { v: uT(l.unit || "") },
          ep == null ? { v: null, s: XL.inp } : { v: ep, s: XL.inp }, qty == null ? { v: "", s: XL.num, f: 'IF(C' + r + '="","",ROUND(C' + r + "*E" + r + ",2))" } : { v: amt, s: XL.num, f: "ROUND(C" + r + "*E" + r + ",2)" }]);
      });
      var last = nr() - 1; line([{ v: " ", s: XL.sumLbl }, { v: tt("ox_sum") + " " + (num3(c) ? "NPK " + c : chl), s: XL.sumLbl }, { v: null, s: XL.sumLbl }, { v: null, s: XL.sumLbl }, { v: null, s: XL.sumLbl }, { v: st0, s: XL.sum, f: "SUM(F" + first + ":F" + last + ")" }]);
      subs.push("F" + R.length); tot0 = r2(tot0 + st0); if (c === "—") { eigRef = "F" + R.length; eig0 = st0; }   /* eigene Preise: ohne LV-Rabatt */
    });
    line([]);
    /* Kosten wie im Kostenblatt: Zwischensumme → Staffel → Rabatt → Installationspauschale → Netto → MWST → Total */
    var c0 = nr(), s1 = c0 + 13, s5 = s1 + 4, lv0 = r2(tot0 - eig0), LB = eigRef ? "(F" + c0 + "-" + eigRef + ")" : "F" + c0, st = KVE.STAFFEL.filter(function (x) { return lv0 <= x.bis; })[0] || KVE.STAFFEL[4], si = KVE.STAFFEL.indexOf(st) + 1;
    var rab = r2(lv0 * st.pct / 100), nach = r2(tot0 - rab), inst = lv0 > 0 ? st.inst : 0, net = r2(nach + inst), mws = r2(net * sm.mwSatz);
    var row = function (lab, v, f, sv, sl) { line([{ v: " " }, { v: lab, s: sl || XL.def }, "", "", "", { v: v, s: sv || XL.num, f: f }]); };
    row(tt("k_zw"), tot0, subs.length ? subs.join("+") : "0", XL.sum, XL.sumLbl);
    row(tt("x_stufe"), si, "1+(" + LB + ">C" + s1 + ")+(" + LB + ">C" + (s1 + 1) + ")+(" + LB + ">C" + (s1 + 2) + ")+(" + LB + ">C" + (s1 + 3) + ")", XL.int);
    row(tt("x_pct"), st.pct, "INDEX(E" + s1 + ":E" + s5 + ",F" + (c0 + 1) + ")", XL.pct);
    row(tt("x_rabatt") + (eigRef ? " (" + tt("ox_rabLV") + ")" : ""), rab, "ROUND(" + LB + "*F" + (c0 + 2) + "/100,2)");
    row(tt("k_nach"), nach, "F" + c0 + "-F" + (c0 + 3));
    row(tt("k_inst"), inst, "IF(" + LB + ">0,INDEX(F" + s1 + ":F" + s5 + ",F" + (c0 + 1) + "),0)");
    row(tt("k_netto"), net, "F" + (c0 + 4) + "+F" + (c0 + 5), XL.sum, XL.sumLbl);
    line([{ v: " " }, { v: tt("x_mwstsatz") }, "", "", "", { v: r2(sm.mwSatz * 100), s: XL.pct }]);
    row(mwLab(sm.mwSatz * 100), mws, "ROUND(F" + (c0 + 6) + "*F" + (c0 + 7) + "/100,2)");
    row(tt("k_brutto"), r2(net + mws), "F" + (c0 + 6) + "+F" + (c0 + 8), XL.sumFill, XL.sumLbl);
    line([]); line([{ v: " " }, { v: tt("x_staffel"), s: XL.bold }]);
    line([{ v: " " }, { v: " " }, { v: tt("x_bis"), s: XL.hdr }, { v: " ", s: XL.hdr }, { v: tt("x_pct"), s: XL.hdr }, { v: tt("x_inst"), s: XL.hdr }]);
    KVE.STAFFEL.forEach(function (t, i) { line([{ v: " " }, { v: tt("x_stufe") + " " + (i + 1), s: XL.grey }, i < 4 ? { v: t.bis, s: XL.num } : { v: "> " + KVE.STAFFEL[3].bis }, "", { v: t.pct, s: XL.pct }, { v: t.inst, s: XL.num }]); });
    line([]); line([]);
    line([{ v: tt("ox_ortDatum"), s: XL.grey }, { v: null, s: XL.sig }, "", { v: tt("ox_sig"), s: XL.grey }, { v: null, s: XL.sig }, { v: null, s: XL.sig }]);
    return { name: sheetName(tt(priced ? "ox_sPriced" : "ox_sBlank"), used), rows: R, cols: [17, 58, 10, 6, 12, 14], freeze: head, titles: [head, head], portrait: true,
      footer: "&L&8" + tt("title") + " · App-Konzept und Urheber: Alessandro Cortese&R&8" + tt("ox_page") + " &P / &N" };
  }
  function xlsxSheets(out) {
    var used = [], nm = { k: sheetName(tt("h_kosten"), used), a: sheetName(tt("h_aufst"), used), z: sheetName(tt("h_zus"), used), b: sheetName(tt("h_bal"), used), w: sheetName(tt("h_warn"), used), g: sheetName(tt("h_grund"), used) };
    var fillRow = function (n, st, first) { var r = [{ v: first, s: st }]; for (var i = 1; i < n; i++) r.push({ v: " ", s: st }); return r; };
    var hdr = function (arr) { return arr.map(function (t) { return { v: t, s: XL.hdr }; }); };
    var txt = function (l) { if (l.flag === "erfasst") return tt("c_erfTag") + " › " + (l.text || openText(l)) + (l.why ? " (" + l.why + ")" : ""); var t = /^\d{3}\//.test(l.key) ? lvT(l.key) : l.text, c = /^\d{3}\//.test(l.key) ? lvC(l.key) : l.ctx; return (c ? c + " › " : "") + t; };
    var A = [hdr([tt("c_pos"), tt("c_text"), tt("c_qty"), tt("c_unit"), tt("c_ep"), tt("c_tot")])], sumRefs = [];
    function lineText(l) { return l.flag === "offen" ? (l.text ? l.text + " – " : "") + openText(l) + (l.rule ? "  ·  " + l.rule : "") : txt(l) + (l.rule ? "  ·  " + l.rule : ""); }
    function lineRow(l) {
      if (l.flag === "offen") return [{ v: tt("c_offenTag"), s: XL.stop }, { v: lineText(l), s: XL.warnA }, { v: l.qty, s: XL.num }, { v: uT(l.unit) }, { v: "—", s: XL.grey }, { v: "—", s: XL.grey }];
      var r = A.length + 1, bad = l.flag === "ausserLV", chg = (l.flag === "epGeaendert" || l.flag === "erfasst");
      return [{ v: l.key + (l.ks === "Belag" ? " B" : ""), s: XL.code }, { v: lineText(l) + (bad ? " ⚠" : chg ? " ✎" : ""), s: bad ? XL.red : chg ? XL.amber : XL.wrap },
        { v: l.qty, s: bad ? XL.numRed : chg ? XL.numAmber : XL.num }, { v: uT(l.unit) }, { v: l.ep, s: bad ? XL.numRed : chg ? XL.numAmber : XL.num },
        { v: l.total, s: bad ? XL.numRed : chg ? XL.numAmber : XL.num, f: "ROUND(C" + r + "*E" + r + ",2)" }];
    }
    function block(title, lines, sum) {
      A.push(fillRow(6, XL.elTitle, title)); var first = A.length + 1;
      ORDER.forEach(function (g) { var ls = lines.filter(function (l) { return l.grp === g; }); if (!ls.length) return; A.push(fillRow(6, XL.grp, tt(g))); ls.forEach(function (l) { A.push(lineRow(l)); }); });
      var last = A.length;
      A.push([{ v: tt("k_sumEl"), s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: sum, s: XL.sum, f: "SUM(F" + first + ":F" + last + ")" }]);
      sumRefs.push(qn(nm.a) + "!F" + A.length); A.push([]);
    }
    out.elems.forEach(function (e) { if (e.lines.length) block(tt("tab_" + e.tab) + " · " + e.name, e.lines, e.sum); });
    if (out.vor.lines.length) block(tt("h_vorarbeiten"), out.vor.lines, out.vor.sum);
    if (out.be.lines.length) block(tt("h_be"), out.be.lines, out.be.sum);
    var aLast = A.length, aRng = function (c) { return qn(nm.a) + "!$" + c + "$2:$" + c + "$" + aLast; };
    var K = [[{ v: tt("title"), s: XL.title }], [{ v: tt("sub"), s: XL.grey }], []], k = S.kopf, kv = function (lab, v) { K.push([{ v: lab, s: XL.grey }, { v: v == null ? "" : v, s: XL.bold }]); };
    kv(tt("projekt"), k.projekt); kv(tt("sap"), k.sap); kv(tt("bem"), k.bem); kv(tt("ort"), k.ort); kv(tt("bearb"), k.bearb); kv(tt("datum"), k.datum); kv(tt("rolle"), tt("r_" + k.rolle));
    kv(tt("dv_nr"), k.devisNr); kv(tt("dv_lieferant"), k.lieferant); kv(tt("dv_vertrag"), k.vertrag); kv(tt("dv_termin"), k.termin); kv(tt("dv_belagLief"), k.belagLief ? tt("dv_ja") : tt("dv_nein")); kv(tt("x_lvver"), "V1.1 · 10.07.2026");
    K.push([]); K.push(hdr([tt("h_kosten"), "CHF"]));
    var erfX = []; out.elems.forEach(function (e) { e.lines.forEach(function (l) { if (l.flag === "erfasst" || l.flag === "ausserLV") erfX.push(l); }); }); var resRow = out.sum.reserve ? 1 : 0, extra = (erfX.length ? 1 : 0) + (out.nOffen ? 1 : 0) + resRow;
    var c0 = K.length + 1, s1 = c0 + 13 + extra, s5 = s1 + 4, sm = out.sum, LB = erfX.length ? "(B" + c0 + "-B" + (c0 + 10) + ")" : "B" + c0;   /* Rabattbasis: ohne eigene Preise (Zeile nach dem Total) */
    var row = function (lab, v, f, st, ls) { K.push([{ v: lab, s: ls || XL.def }, { v: v, s: st || XL.num, f: f }]); };
    row(tt("k_zw"), sm.zwischen, sumRefs.length ? sumRefs.join("+") : "0");
    row(tt("x_stufe"), sm.stufe, "1+(" + LB + ">A" + s1 + ")+(" + LB + ">A" + (s1 + 1) + ")+(" + LB + ">A" + (s1 + 2) + ")+(" + LB + ">A" + (s1 + 3) + ")", XL.int);
    row(tt("x_pct"), sm.pct, "INDEX(B" + s1 + ":B" + s5 + ",B" + (c0 + 1) + ")", XL.pct);
    row(tt("x_rabatt"), sm.rabatt, "ROUND(" + LB + "*B" + (c0 + 2) + "/100,2)");
    row(tt("k_nach"), sm.nachRabatt, "B" + c0 + "-B" + (c0 + 3));
    row(tt("k_inst"), sm.inst, "IF(" + LB + ">0,INDEX(C" + s1 + ":C" + s5 + ",B" + (c0 + 1) + "),0)");
    row(tt("k_netto"), sm.netto, "B" + (c0 + 4) + "+B" + (c0 + 5), XL.sum, XL.sumLbl);
    K.push([{ v: tt("x_mwstsatz") }, { v: r2(sm.mwSatz * 100), s: XL.pct }]);
    var rr = c0 + 10 + (erfX.length ? 1 : 0) + (out.nOffen ? 1 : 0);   /* Zeile der Reserve (nach dem Total, hinter «eigene Preise»/«offen») */
    row(mwLab(sm.mwSatz * 100), sm.mwst, "ROUND(" + (resRow ? "(B" + (c0 + 6) + "+B" + rr + ")" : "B" + (c0 + 6)) + "*B" + (c0 + 7) + "/100,2)");
    row(tt("k_brutto"), sm.brutto, "B" + (c0 + 6) + "+B" + (c0 + 8) + (resRow ? "+B" + rr : ""), XL.sumFill, XL.sumLbl);
    if (erfX.length) K.push([{ v: fill(tt("k_erf"), { n: erfX.length }), s: XL.warnA }, { v: sm.eigen, s: XL.numAmber }]);
    if (out.nOffen) K.push([{ v: "⚠ " + fill(tt("k_offen"), { n: out.nOffen }), s: XL.stop }, { v: tt("k_offenV"), s: XL.stop }]);
    if (resRow) row(fill(tt("k_reserve"), { p: sm.reservePct }) + " (" + tt("k_resIn") + ")", sm.reserve, "ROUND(B" + (c0 + 6) + "*" + sm.reservePct + "/100,2)");
    /* Zeilen nach dem Total: Staffel-Verweise oben sind um «extra» verschoben */
    K.push([]); K.push([{ v: tt("x_staffel"), s: XL.bold }]); K.push(hdr([tt("x_bis"), tt("x_pct"), tt("x_inst")]));
    KVE.STAFFEL.forEach(function (t, i) { K.push([i < 4 ? { v: t.bis, s: XL.num } : { v: "> " + KVE.STAFFEL[3].bis, s: XL.def }, { v: t.pct, s: XL.pct }, { v: t.inst, s: XL.num }]); });
    var Z = [hdr([tt("c_pos"), tt("c_text"), tt("c_qty"), tt("c_unit"), tt("c_ep"), tt("c_tot")])], subs = [], curCh = null, first = 0, subTot = 0;
    function closeCh() { if (curCh === null) return; var last = Z.length; Z.push([{ v: tt("k_sumEl"), s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: subTot, s: XL.sum, f: "SUM(F" + first + ":F" + last + ")" }]); subs.push({ ref: "F" + Z.length, v: subTot }); }
    out.summary.forEach(function (l) {
      var ch = l.key === "—" ? "—" : l.key === "OFFEN" ? "OFFEN" : l.key === "Pauschal" ? "P" : l.key.split("/")[0];
      if (ch !== curCh) { closeCh(); curCh = ch; subTot = 0; Z.push(fillRow(6, XL.grp, ch === "—" ? tt("g_frei") : ch === "OFFEN" ? tt("c_offenTag") : ch === "P" ? tt("g_pausch") : "NPK " + ch + " · " + (CHAPTERS[ch] || ""))); first = Z.length + 1; }
      if (l.flag === "offen") { Z.push([{ v: tt("c_offenTag"), s: XL.stop }, { v: lineText(l), s: XL.warnA }, { v: l.qty, s: XL.num }, { v: uT(l.unit) }, { v: "—", s: XL.grey }, { v: "—", s: XL.grey }]); return; }
      var bad = l.flag === "ausserLV", chg = (l.flag === "epGeaendert" || l.flag === "erfasst"), st = bad ? XL.numRed : chg ? XL.numAmber : XL.num;
      Z.push([{ v: l.key, s: XL.code }, { v: lineText(l), s: bad ? XL.red : chg ? XL.amber : XL.wrap }, { v: l.qty, s: st }, { v: uT(l.unit) }, { v: l.ep, s: st }, { v: l.total, s: st }]);
      subTot = r2(subTot + l.total);
    });
    closeCh();
    if (subs.length) { var tot = subs.reduce(function (a, b) { return r2(a + b.v); }, 0), tr = Z.length + 2;
      Z.push([]); Z.push([{ v: tt("x_summeZus"), s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: tot, s: XL.sumFill, f: subs.map(function (x) { return x.ref; }).join("+") }]);
      Z.push([{ v: tt("x_kontrolle"), s: XL.grey }, "", "", "", "", { v: r2(tot - sm.zwischen), s: XL.num, f: "F" + tr + "-" + qn(nm.k) + "!B" + c0 }]); }
    var B = []; out.elems.forEach(function (e) { if (!e.lines.length || !e.bal.length) return; B.push(fillRow(3, XL.elTitle, tt("tab_" + e.tab) + " · " + e.name)); e.bal.forEach(function (b) { B.push([{ v: tt(b.id) }, { v: r2(b.v), s: XL.num }, { v: b.unit }]); }); B.push([]); });
    var W = [hdr([tt("x_elem"), tt("x_sev"), tt("x_msg")])];
    if (!wl(out).length) W.push([{ v: tt("st_ok"), s: XL.info }]);
    wl(out).slice().sort(function (a, b) { var r = { stop: 0, amber: 1, info: 2 }; return r[a.sev] - r[b.sev]; }).forEach(function (w) { var st = w.sev === "stop" ? XL.stop : w.sev === "amber" ? XL.warnA : XL.info;
      W.push([{ v: (w.tab ? tt("tab_" + w.tab) + " · " : "") + (w.el || ""), s: st }, { v: tt("sev_" + w.sev), s: st }, { v: fill(tt("w_" + w.id), w.args), s: st }]); });
    var V = [hdr([tt("x_elem"), tt("x_sev")])], vlab = { ok: "v_ok", open: "v_open", na: "v_na", third: "v_third", nopos: "v_nopos" }, vst = { ok: XL.info, open: XL.warnA, na: XL.grey, third: XL.grey, nopos: XL.warnA };
    out.complete.forEach(function (it) { V.push([{ v: tt("c_" + it.id), s: vst[it.st] }, { v: tt(vlab[it.st]), s: vst[it.st] }]); });
    var N = [hdr([tt("x_elem"), tt("x_ann"), tt("x_statt"), tt("x_wirkung")])];
    KVE.sens(S, LV).forEach(function (r) { var d = T[S.lang] || T.de, val = d[r.val] != null ? tt(r.val) : r.val, alt = d[r.alt] != null ? tt(r.alt) : r.alt; N.push([{ v: r.el }, { v: tt(r.id) + ": " + val, s: XL.wrap }, { v: alt }, { v: r.d, s: r.d > 0 ? XL.numRed : XL.num }]); });
    var H = [hdr([tt("tab_hon"), "B", "q %", "Tm h", "Tp h", "h CHF", tt("hHon"), tt("hNk"), tt("hTot")])];
    S.recs.hon.forEach(function (r) { var h = honCalc(r, sm.netto); if (h.ok) H.push([{ v: r.name }, { v: h.B, s: XL.num }, { v: h.q, s: XL.num }, { v: h.Tm, s: XL.num }, { v: h.Tp, s: XL.num }, { v: num(r.h), s: XL.num }, { v: h.H, s: XL.num }, { v: h.NK, s: XL.num }, { v: h.net, s: XL.sum }]); });
    var G = [[{ v: tt("h_grund"), s: XL.title }], []];
    (T[S.lang] || T.de).g_list.concat([tt("g_lvOnlyDE"), tt("x_stand")]).forEach(function (x) { G.push([{ v: x, s: XL.wrap }]); });
    var PZ = null; if ((S.parz.items || []).length) { PZ = [[{ v: tt("pz_title"), s: XL.title }, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}], [{ v: (S.parz.stand ? fill(tt("pz_stand"), { d: S.parz.stand }) + " · " : "") + "swisstopo CadastralWebMap", s: XL.grey }], [],
        hdr(["#", tt("pz_c_nr"), tt("pz_c_gem"), "EGRID", tt("pz_c_len"), tt("pz_c_art"), tt("pz_c_bz"), tt("pz_c_nu"), tt("pz_c_zust"), tt("pz_c_datum"), tt("pz_c_bem"), tt("pz_c_eig"), tt("pz_c_pae"), tt("pz_c_bre"), tt("pz_c_dfl"), tt("pz_c_tfl"), tt("pz_c_ent")])];
      S.parz.items.forEach(function (it, i) { PZ.push([{ v: i + 1, s: XL.num0 || XL.num }, { v: it.nr + (it.man ? " (" + tt("pz_man") + ")" : "") }, { v: it.gem }, { v: it.egrid }, { v: it.len === "" ? "" : num(it.len, 0), s: XL.num }, { v: it.art ? tt("pz_art_" + it.art) : "" }, { v: PARZ.bzLab(it, S.lang, tt) }, { v: PARZ.nuLab(it, S.lang) }, { v: tt("pz_z_" + (it.zust || "offen")) }, { v: it.datum }, { v: it.bem, s: XL.wrap }, { v: it.eig || "" }, { v: it.pae || "" }, { v: PARZ.brOf(it, S.parz) || "", s: XL.num }, { v: PARZ.brOf(it, S.parz) ? PARZ.dfl(it, S.parz) : "", s: XL.num }, { v: PARZ.pn(it.tmp) || "", s: XL.num }, { v: PARZ.pn(it.ent) || "", s: XL.num }]); });
      PZ.push([], [{ v: tt("pz_disc"), s: XL.wrap }]); }
    var KTX = null, RKT = (S.recs.graben || []).some(function (g) { return KT.active(S, g); }) ? KT.calc(S, KVE.calc(S, LV)) : null;
    if (RKT && RKT.on) {
      var sw = RKT.swisscom;
      KTX = [[{ v: tt(RKT.rolle === "mit" ? "kt_h_mit" : "kt_h"), s: XL.title }, {}, {}, {}, {}], [{ v: tt("kt_note"), s: XL.wrap }], [], hdr([tt("kt_swh"), "CHF"]),
        [{ v: tt("kt_total") }, { v: RKT.total, s: XL.num }], [{ v: tt("kt_shared") }, { v: RKT.shared, s: XL.num }], [{ v: tt("kt_swpct") }, { v: RKT.swPct, s: XL.pct }],
        [{ v: tt("k_zw") }, { v: sw.zwischen, s: XL.num }], [{ v: fill(tt("k_rabatt"), { s: sw.stufe, p: sw.pct }) }, { v: -sw.rabatt, s: XL.num }], [{ v: tt("k_inst") }, { v: sw.inst, s: XL.num }], [{ v: tt("k_netto") }, { v: sw.netto, s: XL.num }],
        [{ v: mwLab(sw.mwSatz * 100) }, { v: sw.mwst, s: XL.num }], [{ v: tt("kt_sum"), s: XL.sumLbl }, { v: sw.brutto, s: XL.sumFill }], [],
        hdr([tt("kt_c_pp"), tt("kt_c_sh") + " %", tt("kt_c_net"), tt("kt_c_mw"), tt("kt_c_tot")])];
      RKT.partners.forEach(function (p) { KTX.push([{ v: p.name || tt("kt_partner") }, { v: p.pct, s: XL.num }, { v: p.netto, s: XL.num }, { v: p.mwst, s: XL.num }, { v: p.brutto, s: XL.num }]); });
    }
    var DLX = null; if ((S.parz.items || []).length && PARZ.entUsed(S.parz, S)) {
      var RD = DLV.calc(S, S.lang);
      DLX = [[{ v: tt("dl_h"), s: XL.title }, {}, {}, {}, {}, {}, {}], [{ v: fill(tt("dl_stand"), { d: RD.stand }), s: XL.grey }], [], hdr([tt("pz_c_nr"), tt("pz_c_gb"), tt("dl_c_z"), tt("dl_c_txt"), tt("dl_c_q"), tt("dl_c_u"), tt("dl_c_ep"), tt("dl_c_amt")])];
      RD.parcels.forEach(function (pc) {
        pc.rows.forEach(function (r) { DLX.push([{ v: pc.nr }, { v: pc.gOk ? DLV.areaName(pc.g, S.lang) : "" }, { v: r.z || "" }, { v: dlvRowText(r), s: XL.wrap }, { v: r.q, s: XL.num }, { v: r.u }, { v: r.ep == null ? "" : r.ep, s: XL.num }, { v: r.ep == null ? "" : r.amt, s: XL.num }]); });
        DLX.push([{ v: tt("dl_sub") + " " + pc.nr, s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: pc.sum, s: XL.sum }]);
      });
      DLX.push([], hdr([tt("dl_c_own"), tt("dl_c_par"), tt("dl_c_pos"), tt("dl_c_z600"), tt("dl_c_teil"), tt("dl_c_tot")]));
      PARZ.dlvNotes(RD, tt).forEach(function (s, i) { DLX.splice(2 + i, 0, [{ v: s, s: i ? XL.wrap : XL.warnA }]); });
      RD.owners.forEach(function (o) { DLX.push([{ v: o.name || tt("dl_noown") }, { v: o.parcels.map(function (i) { return S.parz.items[i].nr; }).join(", ") }, { v: o.sum, s: XL.num }, { v: o.z600, s: XL.num }, { v: o.tn, s: XL.num }, { v: o.total, s: XL.sum }]); });
      DLX.push([{ v: tt("dl_total"), s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: " ", s: XL.sumLbl }, { v: RD.total, s: XL.sumFill }]);
    }
    var FLX = null; if (flHas()) {   /* Fremdleitungen: Liste und Prüfung (Planungshilfe) */
      var FC = flCalc(), FR = FC.R, ax = FL.ausN(FR);
      FLX = [[{ v: tt("fl_rep_h"), s: XL.title }, {}, {}, {}, {}, {}, {}, {}], [{ v: FL.sumTxt(FR, tt), s: XL.bold }], [{ v: FL.parTxt(FR, tt), s: XL.grey }], [],
        hdr([tt("fl_t_nr"), tt("fl_c_med"), tt("fl_c_name"), tt("fl_t_len"), tt("fl_c_t"), tt("fl_c_dn"), tt("fl_t_src"), tt("fl_t_chk")])];
      FL.tabFl(FR, FC.M, tt).forEach(function (r) { FLX.push(r.map(function (c, i) { return i === 3 ? { v: +c, s: XL.num } : { v: c }; })); });
      FLX.push([]); if (FR.items.length) { FLX.push(hdr(["K", tt("fl_t_art"), tt("fl_t_line"), tt("fl_t_fl"), tt("fl_t_gap"), tt("fl_t_req"), tt("fl_t_res")]));
        FL.tabX(FR, tt).forEach(function (r) { FLX.push(r.slice(0, 7).map(function (c, i) { return i === 4 || i === 5 ? { v: +c, s: r[7] === "r" && i === 4 ? XL.numRed : r[7] === "y" && i === 4 ? XL.numAmber : XL.num } : i === 6 ? { v: c, s: r[7] === "r" ? XL.stop : r[7] === "y" ? XL.warnA : XL.wrap } : { v: c }; })); }); }
      else FLX.push([{ v: tt("fl_none") }]);
      FLX.push([]); if (ax) FLX.push([{ v: fill(tt("fl_rep_aus"), { n: ax }), s: XL.warnA }]); FLX.push([{ v: FL.obstTxt(FR, FC.M, tt), s: XL.wrap }], [{ v: tt("fl_rules"), s: XL.wrap }], [{ v: tt("fl_disc"), s: XL.info }]);
    }
    var sheets = [{ name: nm.k, rows: K, cols: [46, 20, 18] }, offerSheet(out, false, used, txt), offerSheet(out, true, used, txt), { name: nm.a, rows: A, cols: [14, 88, 11, 7, 11, 13], freeze: 1 }, { name: nm.z, rows: Z, cols: [14, 88, 11, 7, 11, 13], freeze: 1 },
      { name: nm.b, rows: B.length ? B : [[{ v: "—" }]], cols: [62, 14, 8] }, { name: sheetName(tt("xs_vollst"), used), rows: V, cols: [64, 30] }, { name: sheetName(tt("h_annahmen"), used), rows: N, cols: [22, 40, 20, 14] }];
    if (H.length > 1) sheets.push({ name: sheetName(tt("tab_hon"), used), rows: H, cols: [30, 14, 8, 10, 10, 14, 12, 14] });
    if (PZ) sheets.push({ name: sheetName(tt("pz_sheet"), used), rows: PZ, cols: [5, 14, 22, 18, 12, 18, 14, 12, 40] });
    if (KTX) sheets.push({ name: sheetName(tt("kt_xlsx"), used), rows: KTX, cols: [44, 16, 14, 14, 14] });
    if (DLX) sheets.push({ name: sheetName(tt("dl_xlsx"), used), rows: DLX, cols: [18, 26, 10, 60, 10, 8, 12, 14] });
    if (FLX) sheets.push({ name: sheetName(tt("fl_xlsx"), used), rows: FLX, cols: [7, 30, 28, 22, 18, 12, 12, 70] });
    sheets.push({ name: nm.w, rows: W, cols: [36, 12, 110] }, { name: nm.g, rows: G, cols: [150] });
    /* Ausdruck aus Excel: Fusszeile mit Urheber und Seitenzahl auf allen Blättern, Spaltenköpfe auf jeder Seite wiederholen */
    var foot = "&L&8" + tt("title") + " · App-Konzept und Urheber: Alessandro Cortese&R&8" + tt("ox_page") + " &P / &N";
    sheets.forEach(function (sh) { if (!sh.footer) sh.footer = foot; });
    sheets.forEach(function (sh) { if (!sh.titles && sh.freeze) sh.titles = [sh.freeze, sh.freeze]; });
    if (PZ) sheets.forEach(function (sh) { if (sh.rows === PZ) { sh.titles = [4, 4]; sh.freeze = 4; } });
    if (DLX) sheets.forEach(function (sh) { if (sh.rows === DLX) { sh.titles = [4, 4]; sh.freeze = 4; } });
    return sheets;
  }
  function xlsxBytes() { return XLSXW.build(xlsxSheets(KVE.calc(S, LV)), { noCache: false, meta: { title: (S.kopf.projekt || tt("title")) + (S.kopf.sap ? " · " + S.kopf.sap : ""), subject: tt("sub") } }); }

  function dlvRowText(r) {
    if (r.text) return tt("dl_weitere"); var nmz = DLV.nm(r.z, S.lang);
    if (r.kind === "line") return r.w > 0 && r.auto ? nmz + " – " + fill(tt("dl_wid"), { w: num(r.w, 1) }) : nmz;
    if (r.kind === "shaft") return (r.name || r.typ || "") + " · " + num(r.fl, 2) + " m² · " + tt("dl_ue_" + r.ue);
    return nmz;
  }
  /* PDF-Datei (Vektor, ohne Druckdialog) – für iPad/iPhone und überall dort, wo «Als PDF speichern» fehlt: Kopf, Kosten, Warnungen, Positionen, Parzellen */
  function pdfBytes() {
    var out = KVE.calc(S, LV), s = out.sum, k = S.kopf, ink = [16, 32, 43], D = new PDFX.Doc({ footerL: "NIUcost · " + (k.projekt || "") + (k.sap ? " · " + k.sap : "") + " · Alessandro Cortese", pageWord: tt("pdf_page") });
    D.text(tt("pdf_title"), D.mL, D.y, { size: 17, bold: true, color: [11, 107, 114] }); D.y += 24;
    D.para((k.projekt || "") + (k.sap ? " · " + k.sap : ""), { size: 12, bold: true, after: 8 });
    D.kv([[tt("ort"), k.ort], [tt("bearb"), k.bearb], [tt("datum"), k.datum], [tt("rolle"), tt("r_" + k.rolle)], [tt("dv_nr"), k.devisNr], [tt("dv_lieferant"), k.lieferant], [tt("dv_vertrag"), k.vertrag], [tt("dv_termin"), k.termin], [tt("bem"), k.bem], [tt("x_lvver"), "V1.1 · 10.07.2026"]]);
    D.heading(tt("h_kosten"));
    var kr = [[tt("k_zw"), s.zwischen]], z1 = s.stufe === 1;
    if (!(z1 && !s.rabatt)) { kr.push([fill(tt("k_rabatt"), { s: s.stufe, p: s.pct }), "- " + chf(s.rabatt)]); kr.push([tt("k_nach"), s.nachRabatt]); }
    if (!(z1 && !s.inst)) kr.push([tt("k_inst"), "+ " + chf(s.inst)]);
    kr.push([tt("k_netto"), s.netto]); if (s.reserve) { kr.push([fill(tt("k_reserve"), { p: s.reservePct }), "+ " + chf(s.reserve)]); kr.push([tt("k_nettoR"), s.nettoR]); }
    kr.push([mwLab(s.mwSatz * 100), s.mwst]);
    D.table([{ w: 0.72 }, { w: 0.28, a: "r" }], null, kr.map(function (r) { return [r[0], { t: typeof r[1] === "number" ? chf(r[1]) : r[1], a: "r" }]; }).concat([{ sum: [tt("k_brutto") + " (CHF)", chf(s.brutto)] }]), { size: 9.5, after: 4 });
    if (out.nOffen) D.para("! " + fill(tt("k_offen"), { n: out.nOffen }), { size: 9, bold: true, color: [160, 40, 30] });
    var ph = phaseOf(); if (ph.g > 0) D.para(ph.lab + ": " + phaseSpan(s.netto) + " · " + tt("k_preisstand"), { size: 8, color: [81, 100, 112], after: 6 });
    var ws = wl(out).filter(function (w) { return w.sev !== "info"; });
    if (ws.length) { D.heading(tt("rp_i_warn").replace(/\s*\(.*$/, "") || "Hinweise", { size: 11 }); ws.slice(0, 25).forEach(function (w) { D.para("- " + (w.el ? w.el + ": " : "") + fill(tt("w_" + w.id), w.args), { size: 8.5, indent: 8, after: 1.5, color: w.sev === "stop" ? [160, 40, 30] : null }); }); }
    var txt = function (l) { var t = /^\d{3}\//.test(l.key) ? lvT(l.key) : l.text, c = /^\d{3}\//.test(l.key) ? lvC(l.key) : l.ctx; return l.flag === "offen" ? (l.text ? l.text + " - " : "") + openText(l) : (l.flag === "erfasst" ? tt("c_erfTag") + " > " : "") + (c ? c + " > " : "") + (t || "") + (l.rule ? "  ·  " + l.rule : ""); };
    var rows = [], cur = null, sub = 0, nsub = [];
    out.summary.forEach(function (l) {
      var ch = l.key === "—" ? "—" : l.key === "OFFEN" ? "OFFEN" : l.key === "Pauschal" ? "P" : l.key.split("/")[0];
      if (ch !== cur) { cur = ch; rows.push({ grp: ch === "—" ? tt("g_frei") : ch === "OFFEN" ? tt("c_offenTag") : ch === "P" ? tt("g_pausch") : "NPK " + ch + " · " + (CHAPTERS[ch] || "") }); }
      var off = l.flag === "offen", chg = l.flag === "epGeaendert" || l.flag === "erfasst" || l.flag === "ausserLV", col = off || l.flag === "ausserLV" ? [160, 40, 30] : chg ? [150, 90, 0] : null;
      rows.push([{ t: off ? tt("c_offenTag") : l.key, c: col }, { t: txt(l), c: col }, { t: qf(l.qty), a: "r" }, uT(l.unit), { t: off ? "—" : chf(l.ep), a: "r" }, { t: off ? "—" : chf(l.total), a: "r" }]);
    });
    rows.push({ sum: [tt("k_zw"), chf(s.zwischen)] });
    D.heading(tt("rp_c_pos"));
    D.table([{ w: 0.12 }, { w: 0.37 }, { w: 0.1, a: "r" }, { w: 0.1 }, { w: 0.13, a: "r" }, { w: 0.18, a: "r" }], [tt("c_pos"), tt("c_text"), tt("c_qty"), tt("c_unit"), tt("c_ep"), tt("c_tot")], rows, { size: 7.5 });
    var RK = KT.calc(S, out);
    if (RK.on) {
      var sk = RK.swisscom; D.heading(tt(RK.rolle === "mit" ? "kt_h_mit" : "kt_h"));
      D.table([{ w: 0.72 }, { w: 0.28, a: "r" }], null, [[tt("kt_total"), chf(RK.total)], [tt("kt_shared"), chf(RK.shared)], [tt("kt_swpct"), RK.swPct + " %"], [tt("k_zw") + " " + tt("kt_swh"), chf(sk.zwischen)]].concat(sk.rabatt ? [[fill(tt("k_rabatt"), { s: sk.stufe, p: sk.pct }), "- " + chf(sk.rabatt)]] : []).concat(sk.inst ? [[tt("k_inst"), "+ " + chf(sk.inst)]] : []).concat([[tt("k_netto"), chf(sk.netto)], [mwLab(sk.mwSatz * 100), chf(sk.mwst)], { sum: [tt("kt_sum"), chf(sk.brutto)] }]).map(function (r) { return r.sum ? r : [r[0], { t: r[1], a: "r" }]; }), { size: 9, after: 4 });
      D.table([{ w: 0.34 }, { w: 0.18, a: "r" }, { w: 0.16, a: "r" }, { w: 0.16, a: "r" }, { w: 0.16, a: "r" }], [tt("kt_c_pp"), tt("kt_c_sh"), tt("kt_c_net"), tt("kt_c_mw"), tt("kt_c_tot")], RK.partners.map(function (p) { return [p.name || tt("kt_partner"), p.pct + " %", chf(p.netto), chf(p.mwst), chf(p.brutto)]; }), { size: 8 });
      D.para(tt("kt_note"), { size: 7.5, color: [81, 100, 112] });
    }
    if ((S.parz.items || []).length) {
      D.heading(tt("pz_title"));
      D.para((S.parz.stand ? fill(tt("pz_stand"), { d: S.parz.stand }) + " · " : "") + "swisstopo CadastralWebMap", { size: 8, color: [81, 100, 112] });
      var md = PARZ.mapData && PARZ.mapData(S); if (md) D.map(md, { maxH: 330 });
      D.table([{ w: 0.04 }, { w: 0.09 }, { w: 0.13 }, { w: 0.2 }, { w: 0.08, a: "r" }, { w: 0.15 }, { w: 0.15 }, { w: 0.16 }], ["#", tt("pz_c_nr"), tt("pz_c_gem"), "EGRID", tt("pz_c_len"), tt("pz_c_bz"), tt("pz_c_nu"), tt("pz_c_zust")],
        S.parz.items.map(function (it, i) { return [String(i + 1), { t: it.nr + (it.man ? " (" + tt("pz_man") + ")" : ""), b: true }, it.gem, it.egrid, { t: it.len === "" ? "" : num(it.len, 0), a: "r" }, PARZ.bzLab(it, S.lang, tt), PARZ.nuLab(it, S.lang), tt("pz_z_" + (it.zust || "offen"))]; }), { size: 8 });
    }
    if (PARZ.entUsed(S.parz) && (S.parz.items || []).length) {
      var es = PARZ.entSum(S.parz), P0 = S.parz;
      D.heading(tt("pz_h_ent"), { size: 11 });
      D.table([{ w: 0.04 }, { w: 0.09 }, { w: 0.25 }, { w: 0.22 }, { w: 0.13, a: "r" }, { w: 0.13, a: "r" }, { w: 0.14, a: "r" }], ["#", tt("pz_c_nr"), tt("pz_c_eig"), tt("pz_c_pae"), tt("pz_c_dfl"), tt("pz_c_tfl"), tt("pz_c_ent")],
        P0.items.map(function (it, i) { return [String(i + 1), it.nr, it.eig || "", it.pae || "", PARZ.brOf(it, P0) ? num(PARZ.dfl(it, P0), 1) : "—", PARZ.pn(it.tmp) ? num(PARZ.pn(it.tmp), 0) : "", PARZ.pn(it.ent) ? chf(PARZ.pn(it.ent)) : ""]; }).concat([{ sum: [tt("pz_ent_sum") + ": " + num(es.d, 1) + " m² / " + num(es.t, 0) + " m²", "CHF " + chf(es.e)] }]), { size: 8 });
    }
    if (PARZ.entUsed(S.parz, S) && (S.parz.items || []).length) {
      var RD = DLV.calc(S, S.lang);
      D.heading(tt("dl_h"), { size: 11 }); D.para(fill(tt("dl_stand"), { d: RD.stand }), { size: 7.5, color: [81, 100, 112] });
      PARZ.dlvNotes(RD, tt).forEach(function (s, i) { D.para(s, { size: 7.5, bold: !i, color: i ? [81, 100, 112] : [150, 90, 0], after: 2 }); });
      var drows = []; RD.parcels.forEach(function (pc) {
        drows.push({ grp: tt("pz_c_nr") + " " + pc.nr + " · " + (pc.gOk ? DLV.areaName(pc.g, S.lang) : tt("dl_gbPick")) });
        pc.rows.forEach(function (r) { drows.push([r.z || "", dlvRowText(r), { t: num(r.q, 2), a: "r" }, r.u, { t: r.ep == null ? "—" : chf(r.ep), a: "r" }, { t: r.ep == null ? "—" : chf(r.amt), a: "r" }]); });
        drows.push({ sum: [tt("dl_sub") + " " + pc.nr, chf(pc.sum)] });
      });
      D.table([{ w: 0.09 }, { w: 0.47 }, { w: 0.09, a: "r" }, { w: 0.07 }, { w: 0.13, a: "r" }, { w: 0.15, a: "r" }], [tt("dl_c_z"), tt("dl_c_txt"), tt("dl_c_q"), tt("dl_c_u"), tt("dl_c_ep"), tt("dl_c_amt")], drows, { size: 7.5 });
      D.heading(tt("dl_own_h"), { size: 10, before: 4 });
      D.table([{ w: 0.32 }, { w: 0.18 }, { w: 0.13, a: "r" }, { w: 0.13, a: "r" }, { w: 0.12, a: "r" }, { w: 0.12, a: "r" }], [tt("dl_c_own"), tt("dl_c_par"), tt("dl_c_pos"), tt("dl_c_z600"), tt("dl_c_teil"), tt("dl_c_tot")],
        RD.owners.map(function (o) { return [o.name || tt("dl_noown"), o.parcels.map(function (i) { return S.parz.items[i].nr; }).join(", "), { t: chf(o.sum), a: "r" }, { t: chf(o.z600), a: "r" }, { t: o.teil ? chf(o.tn) : "—", a: "r" }, { t: chf(o.total), a: "r" }]; }).concat([{ sum: [tt("dl_total"), "CHF " + chf(RD.total)] }]), { size: 8 });
    }
    if (flHas()) {   /* Fremdleitungen: Kartenbild mit K-Nummern, Liste, Kreuzungen und Annäherungen */
      var FC = flCalc(), FR = FC.R, ax = FL.ausN(FR), hx = function (c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; };
      D.heading(tt("fl_rep_h")); D.para(FL.sumTxt(FR, tt), { size: 8.5, bold: true, after: 2 }); D.para(FL.parTxt(FR, tt), { size: 7.5, color: [81, 100, 112] });
      var fv = flFocus(FC), fb = fv.reduce(function (b, p) { return [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])]; }, [1e12, 1e12, -1e12, -1e12]), fp = Math.max(fb[2] - fb[0], fb[3] - fb[1]) * 0.2 + 12;
      if (FC.map && FC.M.lines.length && fv.length) D.map({ view: [fb[0] - fp, fb[1] - fp, fb[2] + fp, fb[3] + fp], lines: FC.M.lines.map(function (l) { return l.pts; }), ext: FL.list(FC.M).map(function (n) { var d = FL.dash(n.med); return { p: n.pts, c: hx(FL.col(n.med)), d: d ? d.split(" ").map(Number) : null }; }), marks: FL.marks(FR).map(function (m) { return { x: m.pt[0], y: m.pt[1], t: m.t, c: m.lvl === "r" ? [184, 51, 42] : [178, 94, 0] }; }) }, { maxH: 300 });
      D.table([{ w: 0.05 }, { w: 0.14 }, { w: 0.2 }, { w: 0.09, a: "r" }, { w: 0.14, a: "r" }, { w: 0.12, a: "r" }, { w: 0.09 }, { w: 0.17 }], [tt("fl_t_nr"), tt("fl_c_med"), tt("fl_c_name"), tt("fl_t_len"), tt("fl_c_t"), tt("fl_c_dn"), tt("fl_t_src"), tt("fl_t_chk")], FL.tabFl(FR, FC.M, tt), { size: 7.5 });
      if (FR.items.length) D.table([{ w: 0.06 }, { w: 0.2 }, { w: 0.15 }, { w: 0.15 }, { w: 0.09, a: "r" }, { w: 0.09, a: "r" }, { w: 0.26 }], ["K", tt("fl_t_art"), tt("fl_t_line"), tt("fl_t_fl"), tt("fl_t_gap"), tt("fl_t_req"), tt("fl_t_res")],
        FL.tabX(FR, tt).map(function (r) { var cl = r[7] === "r" ? [160, 40, 30] : r[7] === "y" ? [150, 90, 0] : null; return r.slice(0, 7).map(function (c, i) { return i === 6 || i === 0 ? { t: c, b: !!cl, c: cl } : c; }); }), { size: 7.5 });
      if (ax) D.para(fill(tt("fl_rep_aus"), { n: ax }), { size: 8, bold: true, color: [150, 90, 0] });
      D.para(FL.obstTxt(FR, FC.M, tt), { size: 8, after: 2 });
      D.para(tt("fl_rules"), { size: 7.5, color: [81, 100, 112], after: 2 }); D.para(tt("fl_disc"), { size: 7.5, color: [81, 100, 112] });
    }
    D.para(tt("x_stand"), { size: 7.5, color: [100, 116, 128] });
    return D.finish({ title: (k.projekt || tt("title")) + (k.sap ? " · " + k.sap : ""), subject: tt("pdf_title"), author: "Alessandro Cortese" });
  }
  /* Speichern: iPad/iPhone → Teilen-Blatt mit Datei («In Dateien sichern», Drucken, Mail); sonst Download */
  function savePdf() {
    var u8; try { u8 = pdfBytes(); } catch (e) { window.alert(tt("pdf_fail") + " " + (e && e.message)); return; }
    var name = fname("pdf"), file = null;
    try { file = new File([u8], name, { type: "application/pdf" }); } catch (e) {}
    var touch = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (touch && file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: name }).catch(function (e) { if (e && e.name !== "AbortError") download(name, u8, "application/pdf"); }); return; }
    download(name, u8, "application/pdf");
  }

  /* ---------- Export / Import ---------- */
  function download(name, data, type) {
    var go = function () { var b = new Blob([data], { type: type }), a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); };
    try { if (window.claude && window.claude.use) { window.claude.use("downloads").then(function (dl) { if (dl) return dl.save({ filename: name, data: new Blob([data], { type: type }) }); go(); }).catch(go); return; } } catch (e) {}
    go();
  }
  function fname(ext) { return "LV-Devis_" + ((S.kopf.sap || S.kopf.projekt || "Projekt").replace(/[^\w\-]+/g, "_")) + "." + ext; }
  function hasContent() {   /* gibt es etwas, das beim Laden verloren ginge? */
    var K = S.karte || {}, k = S.kopf || {};
    var o = KVE.calc(S, LV), n = o.vor.lines.length + o.be.lines.filter(function (l) { return l.total; }).length; o.elems.forEach(function (e) { n += e.lines.length; });
    return !!(n || k.projekt || k.ort || k.sap || (K.lines || []).length || (K.pts || []).length || (K.notes || []).length || (S.plan && S.plan.img));
  }
  /* «Sichern unter …»: Dateiauswahl des Systems (Chrome/Edge: showSaveFilePicker), iPad/iPhone: Teilen-Blatt («In Dateien sichern»), sonst Abfrage des Dateinamens und Download */
  function saveAs(name, text, type) {
    var viaDl = function () { var n = window.prompt(tt("sv_nameQ"), name); if (n === null) return; n = String(n).trim().replace(/[\\/:*?"<>|]+/g, "_") || name; if (!/\.json$/i.test(n)) n += ".json"; download(n, text, type); };
    if (window.claude && window.claude.use) { download(name, text, type); return; }
    if (window.showSaveFilePicker) {
      window.showSaveFilePicker({ suggestedName: name, types: [{ description: "JSON", accept: { "application/json": [".json"] } }] })
        .then(function (h) { return h.createWritable().then(function (w) { return w.write(text).then(function () { return w.close(); }); }); })
        .then(function () { var b = document.getElementById("saveInfo"); if (b) b.textContent = ""; }, function (e) { if (e && e.name === "AbortError") return; viaDl(); });
      return;
    }
    var touch = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1), file = null;
    try { file = new File([text], name, { type: type }); } catch (e) { }
    if (touch && file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: name }).catch(function (e) { if (e && e.name !== "AbortError") viaDl(); }); return; }
    viaDl();
  }
  function saveJson(as) {   /* V145: Fotos (Bilder aus dem Gerätespeicher) werden mitgesichert; as === true: «Sichern unter …» */
    svrReset();
    var c = JSON.parse(JSON.stringify(S)); delete c.ui; var ids = (S.fotos || []).map(function (f) { return f.id; });
    var go = function (img) { if (img && Object.keys(img).length) c.fotosImg = img; var txt = JSON.stringify({ v: 2, tool: "LV-Devis Tiefbau", lv: "V1.1 10.07.2026", data: c }, null, 1); if (as === true) saveAs(fname("json"), txt, "application/json"); else download(fname("json"), txt, "application/json"); };
    if (ids.length && window.FOTO) FOTO.getAll(ids).then(go, function () { go(null); }); else go(null);
  }
  function load(file, then) {
    var rd = new FileReader();
    rd.onload = function () {
      var full = JSON.stringify(S);   /* ganzer Stand (inkl. Kopf und Einstellungen) für Rückgängig */
      var back = function () { S = JSON.parse(full); heal(); save(); applyKopf(); applyLang(); };
      try {
        var j = JSON.parse(rd.result), d = j.data || j, lang = S.lang;
        if (d.v === 2 && d.recs) {   /* Datensätze müssen Listen sein, mindestens ein Reiter vorhanden */
          var ks = Object.keys(d.recs).filter(function (t) { return TABS.indexOf(t) >= 0; });
          if (!ks.length || ks.some(function (t) { return !Array.isArray(d.recs[t]); })) throw new Error(tt("ld_bad"));
        }
        if (hasContent() && !confirm(tt("ld_conf"))) return;
        if (d.v === 2 && d.recs) { var fi = d.fotosImg; delete d.fotosImg; S = d; if (fi && window.FOTO) Object.keys(fi).forEach(function (id) { if (FOTO_OK.test(fi[id] || "")) FOTO.put(id, fi[id]); }); }
        else if (Array.isArray(d.elems)) {           /* Import aus KV-Assistent */
          var n = defaults(); n.kopf = Object.assign(n.kopf, d.kopf || {}); n.sond = Object.assign(n.sond, d.sond || {}); n.wasser = Object.assign(n.wasser, d.wasser || {}); n.be = Object.assign(n.be, d.be || {}); if (d.dichte) n.dichte = d.dichte;
          n.recs.graben = d.elems.filter(function (e) { return e.type !== "schacht"; }).map(function (e) { e.x = {}; e.free = []; return e; });
          n.recs.schacht = d.elems.filter(function (e) { return e.type === "schacht"; }).map(function (e) { e.x = {}; e.free = []; return e; });
          n.recs.allg[0].free = d.free || []; S = n;
        } else if (d.recs && d.v === 1) {             /* Import aus LV-Erfassung (kompatible Reiter) */
          var m = defaults(); ["rohr", "geb", "belag"].forEach(function (t) { if (d.recs[t]) m.recs[t] = d.recs[t].map(function (r) { r.name = r.bez || r.name; return r; }); });
          if (d.recs.hon) m.recs.hon = d.recs.hon.map(function (r) { r.name = r.bez || r.name; return r; });
          if (d.recs.allg) { m.recs.allg = d.recs.allg.map(function (r) { r.name = r.bez || r.name; return r; }); var be = d.recs.allg.map(function (r) { return num(r.be, 0); }).filter(Boolean)[0]; if (be) m.be.pct = String(be); }
          if (d.head) { m.kopf.sap = d.head.sap || ""; m.kopf.bem = d.head.bem || ""; }
          S = m;
        } else throw new Error("format");
        S.lang = lang; heal(); save(); svrReset(); applyKopf(); applyLang(); KARTE.toast(document.body, tt("ld_done"), tt("km_undoBtn"), back);
      } catch (e) { if (JSON.stringify(S) !== full) back(); alert("JSON: " + (e.message === "format" ? tt("ld_bad") : e.message)); } finally { if (then) then(); }
    };
    rd.readAsText(file);
  }

  /* ---------- Kopf, Sprache, Ereignisse ---------- */
  var KOPF = [["projekt", "projekt"], ["sap", "sap"], ["ort", "ort"], ["bearb", "bearb"], ["datum", "datum"], ["devisNr", "dv_nr"], ["lieferant", "dv_lieferant"], ["vertrag", "dv_vertrag"], ["termin", "dv_termin"], ["bem", "bem"]];
  function phaseSel() { var e = $("#p_phase"); if (!e) return; var p = phaseOf(); e.innerHTML = PHASEN.map(function (x) { return '<option value="' + x[1] + '"' + (x[1] === p.g ? " selected" : "") + ">" + esc(tt("ph_" + x[0])) + "</option>"; }).join("") + (p.k ? "" : '<option value="' + p.g + '" selected>' + esc(p.lab) + "</option>"); }
  function applyKopf() { phaseSel(); KOPF.forEach(function (k) { $("#p_" + k[0]).value = S.kopf[k[0]] || ""; }); $("#p_rolle").value = S.kopf.rolle; $("#p_belagLief").checked = !!S.kopf.belagLief; kopfSum(); }
  function kopfSum() { var k = S.kopf, p = [k.projekt, k.sap ? "SAP " + k.sap : "", k.ort].filter(Boolean).join(" · ");
    $("#kopfSum").innerHTML = "<b>" + esc(tt("ux_kopf")) + '</b><span class="ks">' + esc(p || tt("ux_kopfLeer")) + "</span>"; }
  /* Sprache in der Adresse (?lang=fr): eigene, teilbare und auffindbare Adresse je Sprache; Kanonische Adresse, Beschreibung und Open-Graph folgen der Sprache */
  var SITE = "https://acortese-wq.github.io/LV_DEVIS_TOOL/";
  function seoLang() {
    try {
      var q = /[?&]lang=(de|fr|it|en)\b/.exec(location.search), set = function (id, at, v) { var e = document.getElementById(id); if (e) e.setAttribute(at, v); }, u = SITE + (q ? "?lang=" + S.lang : "");
      set("lnkCanon", "href", u); set("ogUrl", "content", u); set("mDesc", "content", tt("metaDesc")); set("ogDesc", "content", tt("intro")); set("ogTitle", "content", tt("title"));
    } catch (e) { }
  }
  function urlLang(l) { try { if (!/^https?:$/.test(location.protocol)) return; var u = new URL(location.href); u.searchParams.set("lang", l); history.replaceState(null, "", u.pathname + u.search + u.hash); } catch (e) { } }
  function applyLang() { var thb0 = $("#bTheme"); if (thb0) { thb0.setAttribute("aria-label", tt("ly_themeD")); thb0.title = tt("ly_themeD"); }
    document.documentElement.lang = S.lang;
    $("#t-title").textContent = tt("title"); var wms = $("#t-wmsub"); if (wms) { wms.textContent = tt("wm_sub"); wms.parentNode.parentNode.setAttribute("aria-label", "NIUcost – " + tt("wm_sub")); } document.title = tt("title"); var lyb0 = $("#bLyMap"); if (lyb0) { lyb0.textContent = tt("ly_btn"); lyb0.title = tt("ly_btnT"); } $("#t-sub").textContent = tt("sub"); var ti = $("#t-intro"); if (ti) { ti.textContent = tt("intro"); $("#t-contact").textContent = tt("contact") + " →"; $("#t-impr").textContent = tt("impr"); $("#t-imprC").textContent = tt("imprC"); $("#bPriv").textContent = tt("imprP"); $("#t-imprN").textContent = tt("imprN"); $("#sExp").textContent = tt("exp_menu"); $("#sFile").textContent = tt("file_menu"); }
    seoLang(); var tcr = $("#t-creator"); if (tcr) tcr.textContent = tt("km_cred"); $("#t-role").textContent = tt("creatorRole");
    KOPF.forEach(function (k) { $("#l_" + k[0]).textContent = tt(k[1]); }); $("#l_rolle").textContent = tt("rolle"); $("#l_phase").textContent = tt("ph_label"); phaseSel(); $("#l_belagLief").textContent = tt("dv_belagLief");
    var r = $("#p_rolle"); r.innerHTML = ""; ["bhv", "aqm", "pl", "bl", "anv", "plan", "and"].forEach(function (v) { var o = document.createElement("option"); o.value = v; o.textContent = tt("r_" + v); r.appendChild(o); }); r.value = S.kopf.rolle;
    if (window.__LVCHAT) window.__LVCHAT.relang();
    $("#helpTitle").textContent = tt("helpTitle"); $("#helpSteps").innerHTML = (T[S.lang] || T.de).help.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join(""); $("#helpNote").textContent = tt("helpNote");
    $("#h-result").textContent = tt("h_result");
    $("#bPrint").textContent = tt("btnPrint"); $("#bPrintFull").textContent = tt("btnPrintFull"); $("#bPrintSum").textContent = tt("btnPrintSum"); $("#bReport").textContent = tt("btnReport"); $("#bXlsx").textContent = tt("btnXlsx"); $("#bPdf").textContent = tt("btnPdf"); $("#bSave").textContent = tt("btnSave"); $("#bSaveAs").textContent = tt("btnSaveAs"); $("#bLoad").textContent = tt("btnLoad"); $("#bNew").textContent = tt("btnNew");
    document.querySelectorAll(".langs button").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.lang === S.lang ? "true" : "false"); });
    if (window.__EXPDATE && !document.getElementById("expwarn")) { var ew = document.createElement("p"); ew.id = "expwarn"; ew.className = "expwarn no-print"; ew.setAttribute("role", "status"); ew.hidden = window.__EXPDAYS > 7; ew.textContent = fill(tt("ux_validUntil"), { d: window.__EXPDATE, n: window.__EXPDAYS }); var shEl = document.querySelector(".sheet"); if (shEl) shEl.insertBefore(ew, shEl.firstChild); }
    $("#versionline").innerHTML = "<b>" + esc(tt("version")) + " 2.0</b><span>Build " + BUILD + "</span>" + (window.__EXPDATE ? "<span class=\"bad\">" + esc(fill(tt("ux_validUntil"), { d: window.__EXPDATE, n: window.__EXPDAYS })) + "</span>" : "") + "<span>LV DE V1.1 (10.07.2026)</span><span>LV FR V1.0 (27.06.2026)</span><span>LV IT V1.0 (27.06.2026)</span>" + (RECIPIENT ? "<span>" + esc(fill(tt("wm_txt"), { n: RECIPIENT })) + "</span>" : "");
    var wmk = document.getElementById("wmark"); if (RECIPIENT) { if (!wmk) { wmk = document.createElement("div"); wmk.id = "wmark"; wmk.className = "wmark"; wmk.setAttribute("aria-hidden", "true"); document.body.appendChild(wmk); } wmk.textContent = fill(tt("wm_txt"), { n: RECIPIENT }); }
    $("#skipRes").textContent = tt("ux_skip"); $("#lbClose").setAttribute("aria-label", tt("ux_close")); kopfSum();
    LVARR = null; renderForm(); renderResult();
  }
  function init() {
    PARZ.init(Object.assign({ root: $("#form") }, pzCx));
    KOPF.forEach(function (k) { $("#p_" + k[0]).addEventListener("input", function () { S.kopf[k[0]] = this.value; save(); kopfSum(); }); });
    if (S.ui.kopfZu !== false) $("#kopfbox").open = false;   /* Projektangaben standardmässig eingeklappt: Arbeitsbereich sofort sichtbar */
    document.body.classList.toggle("rules-on", !!S.ui.rules);   /* Rechenweg nur auf Wunsch */
    $("#kopfbox").addEventListener("toggle", function () { S.ui.kopfZu = !this.open; save(); });
    $("#p_rolle").addEventListener("change", function () { S.kopf.rolle = this.value; save(); });
    $("#p_phase").addEventListener("change", function () { var v = +this.value; if (!(v > 0)) return; S.genau = String(v); save(); renderResult(); phaseSel(); });   /* UX-Runde P9: nur Anzeige der Bandbreite */
    $("#p_belagLief").addEventListener("change", function () { S.kopf.belagLief = this.checked; var v = this.checked ? "dritte" : "typN";
      LVTABS.forEach(function (t) { S.recs[t].forEach(function (e) { if (e.belag) e.belag.einbau = v; }); }); save(); renderForm(); renderResult(); });
    var NUMOK = /^\+?(\d+([.,]\d*)?|[.,]\d+)$/;   /* Mengen und Masse: ohne Minus */
    window.numCheck = function (el) {
      var v = el.value.trim(), bad = v !== "" && !NUMOK.test(v.replace(/(\d)['’ ](?=\d{3}(?!\d))/g, "$1")), id = el.id ? el.id + "_err" : "", m = id && document.getElementById(id);
      el.classList.toggle("bad", bad); if (bad) el.setAttribute("aria-invalid", "true"); else el.removeAttribute("aria-invalid");
      if (bad && !m && id) { m = document.createElement("p"); m.className = "hint err"; m.id = id; m.textContent = tt("ux_numBad"); el.insertAdjacentElement("afterend", m); el.setAttribute("aria-describedby", id); }
      if (!bad && m) { m.remove(); el.removeAttribute("aria-describedby"); }
    };
    $("#formwrap").addEventListener("input", function (ev) { var e = ev.target; if (e.matches && e.matches("input[inputmode=decimal], input.numin")) numCheck(e); });
    /* Reiter: Pfeiltasten, Pos1/Ende (WAI-ARIA Tabs) */
    $("#tabs").addEventListener("keydown", function (ev) {
      var keys = { ArrowRight: 1, ArrowLeft: -1, Home: "first", End: "last" }, k = keys[ev.key]; if (!k) return; ev.preventDefault();
      var i = ALLTABS.indexOf(S.tab), j = k === "first" ? 0 : k === "last" ? ALLTABS.length - 1 : (i + k + ALLTABS.length) % ALLTABS.length;
      S.tab = ALLTABS[j]; save(); renderForm(); renderResult(); var b = $("#tabCur"); if (b) b.focus();
    });
    document.addEventListener("click", function (ev) { var o = ev.target.closest('[data-act="offen"]'); if (o) { ev.preventDefault(); offenOpen(o.getAttribute("data-ofk")); } });
    /* Dock-Reiter «Offene Positionen»: Betrag live, Vorschlag übernehmen, speichern */
    /* 30.11.2026: Vorschlag bzw. Preis wird sofort übernommen und gerechnet (vorher erst nach «Speichern» – Positionen blieben scheinbar offen) */
    var ofVorSet = function (i, b) { var P = document.querySelector("#lyP_offen"), t = P.querySelector('[data-of="' + i + '"][data-f="ep"]'), w = P.querySelector('[data-of="' + i + '"][data-f="why"]'), x = P.querySelector('[data-of="' + i + '"][data-f="text"]'); t.value = b.dataset.vor; w.value = b.dataset.why; if (!x.value) x.value = tt("of_schT"); };
    var ofDockApply = function (only, msg) {   /* übernimmt die genannten Zeilen; weitere gültige Eingaben im Reiter gleich mit, ungültige bleiben stehen */
      var P = document.querySelector("#lyP_offen"); if (!P) return; var rows = [], idx = [];
      ofDockRows.forEach(function (r, i) { var t = P.querySelector('[data-of="' + i + '"][data-f="ep"]'), v = t ? String(t.value).trim() : "", pp = epParse(v); if (only.indexOf(i) >= 0 || (v && !pp.bad)) { rows.push(r); idx.push(i); } });
      ofApply(rows, function (j, k) { var t = P.querySelector('[data-of="' + idx[j] + '"][data-f="' + k + '"]'); return t ? String(t.value).trim() : ""; }, msg);
    };
    document.addEventListener("change", function (ev) { var t = ev.target; if (!(t.closest && t.closest("#lyP_offen") && t.dataset && t.dataset.f === "ep")) return; var i = +t.dataset.of, pp = epParse(t.value); if (pp.bad) { t.setAttribute("aria-invalid", "true"); return; } if (!pp.v && !(ofDockRows[i] && ofDockRows[i].ep)) return; ofDockApply([i]); });
    var ofDU = function (i) { var P = document.querySelector("#lyP_offen"); if (!P) return; var t = P.querySelector('[data-of="' + i + '"][data-f="ep"]'), c = P.querySelector('[data-ofs="' + i + '"]'), r = ofDockRows[i], p = epParse(t ? t.value : ""); if (t) t.setAttribute("aria-invalid", p.bad ? "true" : "false"); if (c && r) c.textContent = p.v ? chf(r2(r.qty * +p.v)) : "–"; };
    document.addEventListener("input", function (ev) { var t = ev.target; if (t.closest && t.closest("#lyP_offen") && t.dataset && t.dataset.f === "ep") ofDU(+t.dataset.of); });
    document.addEventListener("click", function (ev) {
      var b = ev.target.closest && ev.target.closest("#lyP_offen [data-ofvor]");
      if (b) { var i = +b.dataset.ofvor, r0 = ofDockRows[i]; ofVorSet(i, b); ofDockApply([i], fill(tt("of_vDone"), { p: chf(+b.dataset.vor), u: r0 ? r0.unit : "" })); return; }
      var va = ev.target.closest && ev.target.closest("#lyP_offen [data-ofvall]");
      if (va) { var ix = []; [].slice.call(document.querySelectorAll("#lyP_offen [data-ofvor]")).forEach(function (bb) { var k = +bb.dataset.ofvor, t0 = document.querySelector('#lyP_offen [data-of="' + k + '"][data-f="ep"]'); if (t0 && !String(t0.value).trim()) { ofVorSet(k, bb); ix.push(k); } }); if (ix.length) ofDockApply(ix, fill(tt("of_vAllDone"), { n: ix.length })); return; }
      var sv = ev.target.closest && ev.target.closest("#lyP_offen [data-ofdsave]");
      if (sv) {
        var P2 = document.querySelector("#lyP_offen"), bad = null; [].slice.call(P2.querySelectorAll('[data-f="ep"]')).forEach(function (t) { if (!bad && epParse(t.value).bad) bad = t; });
        if (bad) { bad.setAttribute("aria-invalid", "true"); bad.focus(); undoToast(tt("of_bad")); return; }
        ofApply(ofDockRows, function (i, k) { var t = P2.querySelector('[data-of="' + i + '"][data-f="' + k + '"]'); return t ? String(t.value).trim() : ""; });
      }
    });
    document.addEventListener("click", function (ev) { var t = ev.target.closest("[data-lvtoggle]"); if (!t) return; S.ui.lvCol = S.ui.lvCol === false; save(); renderTabs(); renderResult(); });
    $("#tabs").addEventListener("click", function (ev) { var b = ev.target.closest("[data-tab]"); if (!b) return; S.tab = b.dataset.tab; save(); renderForm(); renderResult(); });
    $("#form").addEventListener("click", function (ev) {
      var nt = ev.target.closest("[data-nexttab]"); if (nt) { S.tab = nt.dataset.nexttab; save(); renderForm(); renderResult(); window.scrollTo({ top: $("#tabs").offsetTop - 8 }); return; }
      var rg = ev.target.closest("[data-recgo]"); if (rg) { S.idx[S.tab] = +rg.dataset.recgo; save(); renderForm(); renderResult(); return; }
      var b = ev.target.closest("[data-rec]"); if (!b) return; var a = b.dataset.rec, L = S.recs[S.tab], undoSn = null;
      if (a === "prev") S.idx[S.tab] = Math.max(0, S.idx[S.tab] - 1);
      else if (a === "next") S.idx[S.tab] = Math.min(L.length - 1, S.idx[S.tab] + 1);
      else if (a === "new") { L.push(newRec(S.tab, L.length + 1)); S.idx[S.tab] = L.length - 1; }
      else if (a === "dup") { var c = JSON.parse(JSON.stringify(rec())); c.name = (c.name || "") + " (2)"; delete c.uid; L.splice(S.idx[S.tab] + 1, 0, c); S.idx[S.tab]++; }
      else if (a === "del") { undoSn = snapState(); L.splice(S.idx[S.tab], 1); if (!L.length) L.push(newRec(S.tab, 1)); S.idx[S.tab] = Math.min(S.idx[S.tab], L.length - 1); }
      save(); renderForm(); renderResult(); if (undoSn) undoToast(tt("ux_recDeleted"), undoSn);
    });
    document.addEventListener("input", function (ev) { var d = ev.target.closest && ev.target.closest(".lydock [data-dq]"); if (!d) return; DQ[d.getAttribute("data-dq")] = d.value; dockRefresh(false); });
    document.addEventListener("change", function (ev) { var d = ev.target.closest && ev.target.closest(".lydock select[data-dq]"); if (!d) return; DQ[d.getAttribute("data-dq")] = d.value; dockRefresh(false); });
    document.addEventListener("click", function (ev) {
      var t = ev.target.closest && ev.target.closest(".lydock [data-dsort],.lydock [data-dpst],.lydock [data-dgo]"); if (!t) return;
      if (t.hasAttribute("data-dsort")) { var k = t.getAttribute("data-dsort"); if (DQ.s === k) DQ.d = -DQ.d; else { DQ.s = k; DQ.d = k === "tot" || k === "qty" || k === "ep" ? -1 : 1; } dockRefresh(true); var nb = document.querySelector('.lydock [data-dsort="' + k + '"]'); if (nb) nb.focus(); return; }
      if (t.hasAttribute("data-dpst")) { var k0 = t.getAttribute("data-dpst"), nx = PST[(PST.indexOf(stOf(k0)) + 1) % PST.length]; pstSet(k0, { st: nx }); return; }
      if (t.hasAttribute("data-dgo")) { DQ = { q: t.getAttribute("data-dgo"), st: "", ch: "", s: DQ.s, d: DQ.d }; var tb = document.querySelector("#lyT_pos"); if (tb) tb.click(); setTimeout(function () { dockRefresh(true); }, 0); }
    });
    $("#result").addEventListener("click", function (ev) {
      var gf = ev.target.closest("[data-gof]"); if (gf) { ev.preventDefault(); var pf = gf.dataset.gof.split(":"); S.tab = pf[0]; S.idx[pf[0]] = +pf[1]; save(); renderForm(); renderResult(); setTimeout(function () { var fe = document.getElementById("f_" + pf[0] + "_" + pf[2]) || $("#tabs"); if (fe) { fe.scrollIntoView({ block: "center" }); if (fe.focus) fe.focus(); } }, 30); return; }
      var g = ev.target.closest("[data-go]"); if (g) { ev.preventDefault(); var p = g.dataset.go.split(":"); S.tab = p[0]; S.idx[p[0]] = +p[1]; save(); renderForm(); renderResult(); window.scrollTo({ top: $("#tabs").offsetTop - 8, behavior: "smooth" }); return; }
      var im = ev.target.closest("img[data-lb]"); if (im) { $("#lb img").src = im.src; $("#lb img").alt = im.alt || ""; $("#lb").classList.add("on"); lbFrom = im; $("#lbClose").focus(); return; }
      var t = ev.target.closest("[data-toggle]"); if (t) { var box = t.closest(".elres"), cl = !box.classList.contains("closed"); box.classList.toggle("closed", cl); t.setAttribute("aria-expanded", cl ? "false" : "true"); S.ui.closed[t.dataset.toggle] = cl; save(); return; }
      var pb = ev.target.closest("[data-pst]"); if (pb) { var k0 = pb.dataset.pst, nx = PST[(PST.indexOf(stOf(k0)) + 1) % PST.length]; pstSet(k0, { st: nx }); return; }
      var tg = ev.target.closest("[data-topgo]"); if (tg) { S.ui.closed.zus = false; var zb = document.querySelector('#result .elres[data-id="zus"]'); FQ = { q: "", st: "" }; renderResult(); zb = document.querySelector('#result .elres[data-id="zus"]'); if (zb) { zb.classList.remove("closed"); var tdk = zb.querySelector('td.art[data-k="' + tg.dataset.topgo.replace(/"/g, "") + '"]'); if (tdk) { tdk.parentNode.classList.add("flash"); tdk.parentNode.scrollIntoView({ block: "center", behavior: "smooth" }); setTimeout(function () { tdk.parentNode.classList.remove("flash"); }, 2500); } } return; }
      if (ev.target.id === "fClr") { FQ = { q: "", st: "" }; $("#fQ").value = ""; $("#fSt").value = ""; applyFilter(); $("#fQ").focus(); return; }
      var a = ev.target.closest("[data-act]"); if (!a) return; if (a.dataset.act === "offen") return;   /* öffnet den Dialog «Offene Positionen erfassen» (Dokument-Klick) */
      if (a.dataset.act === "rules") { S.ui.rules = !S.ui.rules; save(); document.body.classList.toggle("rules-on", S.ui.rules); a.setAttribute("aria-pressed", S.ui.rules); a.textContent = (S.ui.rules ? "✓ " : "") + tt("ux_rules");
        document.querySelectorAll("#result details.bal").forEach(function (d) { d.open = S.ui.rules; }); return; }
      var c = a.dataset.act === "collapse";
      document.querySelectorAll("#result .elres").forEach(function (bx) { bx.classList.toggle("closed", c); S.ui.closed[bx.dataset.id] = c; });
    });
    var rs = $("#result"), pnT = {};
    rs.addEventListener("input", function (ev) {
      var t = ev.target; if (t.id === "fQ") { FQ.q = t.value; applyFilter(); return; }
      if (t.dataset && t.dataset.pnote) { var k = t.dataset.pnote; clearTimeout(pnT[k]); pnT[k] = setTimeout(function () { pstSet(k, { note: t.value.trim() }); }, 400); }
    });
    rs.addEventListener("change", function (ev) { if (ev.target.id === "fSt") { FQ.st = ev.target.value; applyFilter(); } });
    rs.addEventListener("keydown", function (ev) { if (ev.target.id === "fQ" && ev.key === "Escape") { FQ.q = ""; ev.target.value = ""; applyFilter(); ev.stopPropagation(); } });
    document.addEventListener("keydown", function (ev) { if (ev.key === "/" && !/INPUT|TEXTAREA|SELECT/.test((ev.target.tagName || "")) && !document.querySelector("dialog[open]") && $("#fQ")) { ev.preventDefault(); $("#fQ").focus(); } });
    var lbFrom = null, lbShut = function () { if (!$("#lb").classList.contains("on")) return; $("#lb").classList.remove("on"); if (lbFrom && lbFrom.focus) lbFrom.focus(); };
    $("#lb").addEventListener("click", lbShut);
    document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") lbShut(); });
    var st = [];
    window.addEventListener("beforeprint", function () { st = []; document.querySelectorAll("#result details, #kopfbox").forEach(function (d) { st.push([d, d.open]); d.open = true; });
      /* Projektangaben im Druck vollständig (Eingabefelder schneiden lange Werte ab): Wert als Text daneben, Feld im Druck ausgeblendet */
      document.querySelectorAll(".plankopf .pv").forEach(function (s) { s.remove(); });   /* nie doppelt, auch wenn der Druck mehrfach ausgelöst wird */
      document.querySelectorAll(".plankopf .kopfzeile input[type=text], .plankopf .kopfzeile select, .plankopf #p_phase").forEach(function (f) {
        var v = f.tagName === "SELECT" ? (f.selectedOptions[0] ? f.selectedOptions[0].textContent : "") : f.value; if (!String(v).trim()) return;
        var sp = document.createElement("span"); sp.className = "pv"; sp.textContent = v; f.classList.add("pvh"); f.parentNode.appendChild(sp); });
    });
    window.addEventListener("afterprint", function () { st.forEach(function (x) { x[0].open = x[1]; }); document.querySelectorAll(".plankopf .pv").forEach(function (s) { s.remove(); }); document.querySelectorAll(".plankopf .pvh").forEach(function (f) { f.classList.remove("pvh"); }); document.body.classList.remove("summary-print"); document.body.classList.remove("print-detail"); document.body.classList.remove("report-print"); var rd = document.getElementById("reportDoc"); if (rd) rd.remove(); });
    document.querySelectorAll(".langs button").forEach(function (b) { b.onclick = function () { S.lang = b.dataset.lang; save(); urlLang(S.lang); applyLang(); }; });
    var bp = $("#bPriv"); if (bp) bp.onclick = function () { if (window.__LVHELP) window.__LVHELP.open("about"); };
    $("#bPrint").onclick = function () { document.body.classList.remove("print-detail"); window.print(); };
    $("#bPrintFull").onclick = function () { document.body.classList.add("print-detail"); window.print(); };
    $("#bPrintSum").onclick = function () { document.body.classList.add("summary-print"); window.print(); };
    $("#bReport").onclick = reportOpen;
    document.addEventListener("change", function (e) { var r = e.target.closest && e.target.closest("[data-ktrolle]"); if (!r) return; S.kt = S.kt || {}; S.kt.rolle = r.value; save(); renderResult(); });
    document.addEventListener("input", function (e) { var f = e.target.closest && e.target.closest("[data-ktfuehr]"); if (!f) return; S.kt = S.kt || {}; S.kt.fuehrung = f.value; save(); });
    $("#bPdf").onclick = savePdf; $("#bXlsx").onclick = function () { download(fname("xlsx"), xlsxBytes(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"); };
    $("#bSave").onclick = saveJson; $("#bSaveAs").onclick = function () { saveJson(true); };
    $("#bLoad").onclick = function () { $("#fileIn").click(); };
    [].slice.call(document.querySelectorAll(".resbar .morep")).forEach(function (d) {   /* UX-Runde P8: Menüs «Exportieren ▾» / «Datei ▾» – Wahl schliesst das Menü, nur eines offen, Esc und Klick daneben schliessen */
      d.addEventListener("toggle", function () { if (d.open) [].slice.call(document.querySelectorAll(".resbar .morep[open]")).forEach(function (o) { if (o !== d) o.open = false; }); });
      d.addEventListener("click", function (e) { if (e.target.closest(".morep-b button")) d.open = false; });
      d.addEventListener("keydown", function (e) { if (e.key === "Escape" && d.open) { e.preventDefault(); d.open = false; d.querySelector("summary").focus(); } });
    });
    document.addEventListener("click", function (e) { [].slice.call(document.querySelectorAll(".resbar .morep[open]")).forEach(function (o) { if (!o.contains(e.target)) o.open = false; }); });
    $("#bNew").onclick = function () {   /* Handlungsfreiheit: kein Bestätigungsdialog, dafür «Rückgängig» (stellt das ganze Projekt wieder her) */
      var full = JSON.stringify(S), had = hasContent(), l = S.lang; S = defaults(); S.lang = l; heal(); save(); svrReset(); applyKopf(); applyLang();
      if (had) KARTE.toast(document.body, tt("newDone"), tt("km_undoBtn"), function () { S = JSON.parse(full); heal(); save(); applyKopf(); applyLang(); renderForm(); renderResult(); });
    };
    $("#fileIn").addEventListener("change", function () { if (this.files[0]) load(this.files[0]); this.value = ""; });
    applyKopf(); applyLang();
    function loadDemo() {   /* Held-Fall «Dorfstrasse mit Bachbrücke»: Rohranlage, Brücke (Luft), Hausanschluss, Gebäude; Höhenprofile gespeichert (läuft offline) */
    if (hasContent() && !confirm(tt("hp_demo_conf"))) return false;   /* UX-Runde 3: leeres Projekt – nichts zu verlieren, keine Rückfrage */
    var sn = snapState(), lg = S.lang; S = defaults(); S.lang = lg;
    S.kopf.projekt = "Beispielprojekt Dorfstrasse mit Bachbrücke (Demo)"; S.kopf.ort = "Musterdorf"; S.kopf.bearb = "A. Cortese"; heal();
    var X = 2759000, Y = 1191000, seg = function (a, b) { return Math.hypot(b[0] - a[0], b[1] - a[1]); }, len = function (pts) { var t = 0; for (var i = 1; i < pts.length; i++) t += seg(pts[i - 1], pts[i]); return t; };
    var terr = function (x) { var h = 520 - 0.03 * (x - X); if (x > X + 100 && x < X + 260) h -= 8 * Math.pow(Math.sin(Math.PI * (x - X - 100) / 160), 2); return h; };
    var mk = function (id, pts, rt, dn, n, fl, art, T, sNode, eNode) {
      var L0 = len(pts), P = [], d, up = 0, S2 = 0, mx = 0, pos = function (dd) { var acc = 0; for (var i = 1; i < pts.length; i++) { var sl = seg(pts[i - 1], pts[i]); if (acc + sl >= dd - 1e-9) { var t = (dd - acc) / (sl || 1); return pts[i - 1][0] + t * (pts[i][0] - pts[i - 1][0]); } acc += sl; } return pts[pts.length - 1][0]; };
      for (d = 0; d < L0; d += 10) P.push([Math.round(d * 10) / 10, Math.round(terr(pos(d)) * 100) / 100]); P.push([Math.round(L0 * 10) / 10, Math.round(terr(pos(L0)) * 100) / 100]);
      for (var i = 1; i < P.length; i++) { var dd = P[i][0] - P[i - 1][0], dh = P[i][1] - P[i - 1][1]; S2 += Math.hypot(dd, dh); up += Math.abs(dh); mx = Math.max(mx, Math.abs(dh) / (dd || 1)); }
      var o = { id: id, pts: pts, rid: null, rohr: { sys: "k55", dn: String(dn), len: "10", n: String(n) }, cfg: { rt: rt, art: art || "kies", fl: fl || "", T: T || "", B: "" }, s: sNode, e: eNode };
      o.hz = { sig: JSON.stringify(pts), L: L0, S: S2, avg: up / L0 * 100, max: mx * 100, h0: P[0][1], h1: P[P.length - 1][1], P: P }; return o;
    };
    var lA = mk("l1", [[X, Y], [X + 75, Y + 3], [X + 150, Y]], { "100": 2, "55": 3 }, 100, 2, "belag", "kies", "0.80", "p1", "p2"),
      lB = mk("l2", [[X + 150, Y], [X + 200, Y]], { "100": 2, "55": 3 }, 100, 2, "", "kies", "", "p2", "p3"),
      lC = mk("l3", [[X + 200, Y], [X + 280, Y - 6], [X + 320, Y]], { "55": 3 }, 55, 3, "wiese", "kies", "", "p3", "p4"),
      lD = mk("l4", [[X + 200, Y], [X + 200, Y + 45]], { "55": 1 }, 55, 1, "wiese", "kies", "", "p3", "p5");
    lB.hzArt = "luft";
    var pts = [{ id: "p1", pt: [X, Y], sid: null, typ: "KES150", name: "Spleissschacht Dorfplatz", mu: "3" }, { id: "p2", pt: [X + 150, Y], sid: null, typ: "KES175", name: "Schacht Brückenkopf West", mu: "4" }, { id: "p3", pt: [X + 200, Y], sid: null, typ: "KES150", name: "Schacht Brückenkopf Ost", mu: "3" }, { id: "p4", pt: [X + 320, Y], sid: null, typ: "KS80H", name: "Übergabepunkt Ost", mu: "1" }, { id: "p5", pt: [X + 200, Y + 45], sid: null, typ: "KS80U", name: "Übergabe Hausanschluss", mu: "1" }].map(function (p) { p.fl = ""; p.mode = "neu"; return p; });
    var M = { lines: [lA, lB, lC, lD], pts: pts, sond: [], notes: [], areas: [], wl: [{ id: "w1", pt: [X + 148, Y + 4], sid: null, wt: "sg", name: "Spleissgrube Brückenkopf", fl: "" }], geb: [{ id: "g1", pt: [X + 203, Y + 50], sid: null, cm: "36", abd: "hauff", name: "EFH Dorfstrasse 4", gt: "efh" }, { id: "g2", pt: [X + 262, Y + 8], sid: null, cm: "36", abd: "hauff", name: "MFH Dorfstrasse 9", gt: "mfh" }] };
    var st = karteApply(M, S.recs.graben[0], function (p) { return KARTE.total([p]); }, { src: "karte", area: KARTE.polyArea, perim: function () { return 0; } });
    S.karte = { lines: M.lines, pts: M.pts, sond: [], notes: [], areas: [], wl: M.wl, geb: M.geb, base: "farbe", bg: null, overlay: null }; syncDerived(S.recs.graben[0], st);
    [["l1", "Dorfstrasse West"], ["l3", "Dorfstrasse Ost"], ["l4", "Hausanschluss EFH"]].forEach(function (n) { var ln = M.lines.filter(function (x) { return x.id === n[0]; })[0], r = ln && recByUid("graben", ln.rid); if (r) r.name = n[1]; });
    heal(); save(); svrReset(); applyKopf(); applyLang(); renderForm(); renderResult(); undoToast(tt("hp_demo_done"), sn); return true;
  }
  window.__LVD = { flCalc: flCalc, pdfBytes: pdfBytes, loadDemo: loadDemo, S: function () { return S; }, xlsxBytes: xlsxBytes, renderResult: renderResult, F: F, optLabel: optLabel, tt: tt, fill: fill, snap: snapState, commit: function (sn, msg) { save(); renderForm(); renderResult(); undoToast(msg, sn); } };
    var lyb = $("#bLyMap"); if (lyb) lyb.onclick = function () { lySetPref("a"); lyOpen(1); };
    var thb = $("#bTheme"); if (thb) { thb.setAttribute("aria-label", tt("ly_themeD")); thb.title = tt("ly_themeD"); thb.onclick = function () { KARTE.theme(!document.documentElement.classList.contains("nc-dark")); }; }   /* UX-Runde P5: globales Thema */
    KARTE.themeApply();
    document.documentElement.classList.add("lvready");
    if (lyPref() === "a") setTimeout(function () { lyOpen(); }, 0);   /* Layout A: Karte als Startbildschirm (seit Phase H auch auf Handy/Tablet) */
  }
  document.addEventListener("DOMContentLoaded", init);
})();
