#!/usr/bin/env python3
"""LV-Devis Tiefbau – Berechnung (gleicher Rechenkern wie das HTML-Tool, nur Python-Standardbibliothek)

Aufruf:  python3 rechne.py eingabe.json [--out ordner] [--lang de|fr|it|en] [--md-only] [--json-only]
Ergebnis: Zusammenfassung (Markdown) auf stdout, dazu im Ausgabeordner
          LV-Devis_<Projekt>.json  (im HTML-Tool über «Laden» öffnen)
          LV-Devis_<Projekt>.xlsx  (Kostenvoranschlag)
App-Konzept und Urheber: Alessandro Cortese
"""
import datetime, json, os, re, sys, zipfile
from xml.sax.saxutils import escape

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kve  # noqa: E402
import zusatz  # noqa: E402  DLV-Entschädigung und Kostenteiler (wie src/dlv.js, src/kt.js)

# ---------- Argumente ----------
opt, files, a = {}, [], sys.argv[1:]
i = 0
while i < len(a):
    if a[i].startswith("--"):
        k = a[i][2:]
        if i + 1 < len(a) and not a[i + 1].startswith("--"):
            opt[k] = a[i + 1]; i += 1
        else:
            opt[k] = True
    else:
        files.append(a[i])
    i += 1
if not files:
    sys.exit("Aufruf: python3 rechne.py eingabe.json [--out ordner] [--lang de|fr|it|en]")

# ---------- Eingabe: schlankes Format, Sicherung des HTML-Tools oder {data: …} ----------
with open(files[0], encoding="utf8") as f:
    raw = json.load(f)
inp = raw.get("data", raw) if isinstance(raw, dict) else raw
TABS = kve.TABS + ["hon"]
S = kve.defaults(datetime.date.today().strftime("%d.%m.%Y"))


def norm(o):
    """Zahlen als Text wie in der Erfassungsmaske."""
    if isinstance(o, bool) or o is None:
        return o
    if isinstance(o, (int, float)):
        return kve.jstr(o)
    if isinstance(o, list):
        return [norm(x) for x in o]
    if isinstance(o, dict):
        return {k: norm(v) for k, v in o.items()}
    return o


def deep_fill(dst, src):
    for k, v in src.items():
        if dst.get(k) is None:
            dst[k] = json.loads(json.dumps(v))
        elif isinstance(v, dict) and isinstance(dst[k], dict):
            deep_fill(dst[k], v)


for k in ("lang", "dichte", "mwst", "reserve", "bau", "genau"):   # bau: Bauart des Projekts (Alleinbau/Kooperation) – wirkt auf die Kosten
    if inp.get(k) is not None:
        S[k] = norm(inp[k])
if isinstance(inp.get("karte"), dict):   # gezeichnete Linien/Schächte (LV95) für DLV-Entschädigung – Koordinaten bleiben Zahlen
    S["karte"] = json.loads(json.dumps(inp["karte"]))
if isinstance(inp.get("kt"), dict):   # Kostenteiler: Rolle von Swisscom (federführend / Mitbenutzer)
    S["kt"] = {"rolle": inp["kt"].get("rolle") or "fuehrend", "fuehrung": inp["kt"].get("fuehrung") or ""}
for k in ("kopf", "sond", "wasser", "be", "par", "D"):
    if isinstance(inp.get(k), dict):
        S[k].update(norm(inp[k]))
# Betroffene Parzellen: aus der Sicherung des HTML-Tools (Abfrage swisstopo, dort) oder von Hand in der Eingabe (parz.items)
if isinstance(inp.get("parz"), dict):
    pz = norm({k: v for k, v in inp["parz"].items() if k != "items"}); items = []
    for it in (inp["parz"].get("items") or []):
        if not isinstance(it, dict):
            continue
        e = {"nr": "", "gem": "", "egrid": "", "len": "", "art": "", "zust": "offen", "datum": "", "bem": "", "man": not it.get("poly")}
        e.update(norm({k: v for k, v in it.items() if k != "poly"}))
        if it.get("poly"):   # Parzellenfläche (LV95): Koordinaten bleiben Zahlen
            e["poly"] = json.loads(json.dumps(it["poly"]))
        items.append(e)
    S["parz"] = {"v": 1, "stand": pz.get("stand") or "", "sig": pz.get("sig") or "", "tot": pz.get("tot") or 0, "items": items,
                 "bre": pz.get("bre") or "", "own": pz.get("own") if isinstance(pz.get("own"), dict) else {}, "dlvFull": bool(pz.get("dlvFull"))}
lief = kve.jt(S["kopf"].get("belagLief"))
for t in TABS:
    L = (inp.get("recs") or {}).get(t)
    if not isinstance(L, list) or not L:
        continue
    recs = []
    for n, r in enumerate(L, 1):
        e = norm(r); deep_fill(e, kve.newRec(t, n, lief)); e.setdefault("x", {}); e.setdefault("free", [])
        recs.append(e)
    S["recs"][t] = recs; S["idx"][t] = 0
if opt.get("lang") and opt["lang"] is not True:
    S["lang"] = opt["lang"]
lang = S.get("lang") or "de"
kve.LANG["v"] = lang

# ---------- Texte ----------
TL = kve.T.get(lang) or kve.T["de"]


def tt(k):
    return TL.get(k, kve.T["de"].get(k, k))


def fill(s, args):
    return re.sub(r"\{(\w+)\}", lambda m: kve.jstr(kve.r2(args[m.group(1)]) if isinstance(args[m.group(1)], float) else args[m.group(1)]) if args and args.get(m.group(1)) is not None else m.group(0), str(s))


def num_(v):
    return kve.num(v, 0)


kve.fill_ = fill


def is_pos(k):
    return re.match(r"^\d{3}/", k or "") is not None


def line_text(l):
    if l["flag"] == "offen":
        return ((l.get("text") + " – ") if l.get("text") else "") + fill(tt("w_" + l["tk"]), l.get("args"))
    if is_pos(l["key"]):
        c = kve.lvC(l["key"])
        return ((c + " › ") if c else "") + kve.lvT(l["key"])
    return l.get("text") or ""


def short_text(l):
    if l["flag"] == "offen" or not is_pos(l["key"]):
        return line_text(l)
    c = kve.lvC(l["key"])
    return ((c.split(" › ")[-1] + " › ") if c else "") + kve.lvT(l["key"])


W = {"de": ["Elemente", "Reiter", "Element", "Summen", "Zwischensumme", "Rabatt Stufe", "Installationspauschale", "Netto exkl. MWST", "MWST", "Total inkl. MWST", "davon Belag", "Positionen (zusammengefasst)", "Hinweise / Warnungen", "OFFEN-Position(en) sind nicht im Total enthalten (kein LV-Preis) – Preis beim Unternehmer anfragen.", "Vollständigkeit – noch offen (bitte klären)", "Sprache", "Dateien", "Pos.", "Text", "Menge", "Einh.", "EP", "Total"],
     "fr": ["Éléments", "Onglet", "Élément", "Totaux", "Sous-total", "Rabais niveau", "Forfait d'installation", "Net hors TVA", "TVA", "Total TVA incl.", "dont revêtement", "Positions (résumé)", "Remarques / avertissements", "position(s) OUVERTE(S) non comprise(s) dans le total (pas de prix LV) – demander le prix à l'entreprise.", "Complétude – encore ouvert (à clarifier)", "Langue", "Fichiers", "Pos.", "Texte", "Quantité", "Unité", "PU", "Total"],
     "it": ["Elementi", "Scheda", "Elemento", "Totali", "Subtotale", "Ribasso livello", "Forfait d'installazione", "Netto IVA escl.", "IVA", "Totale IVA incl.", "di cui pavimentazione", "Posizioni (riepilogo)", "Avvisi", "posizione/i APERTA/E non inclusa/e nel totale (nessun prezzo LV) – chiedere il prezzo all'impresa.", "Completezza – ancora aperto (da chiarire)", "Lingua", "File", "Pos.", "Testo", "Quantità", "Unità", "PU", "Totale"],
     "en": ["Elements", "Tab", "Element", "Totals", "Subtotal", "Discount level", "Installation lump sum", "Net excl. VAT", "VAT", "Total incl. VAT", "of which surfacing", "Items (summary)", "Notes / warnings", "OPEN item(s) not included in the total (no LV price) – request a price from the contractor.", "Completeness – still open (to clarify)", "Language", "Files", "Item", "Text", "Qty", "Unit", "Unit price", "Total"]}
WL = W.get(lang, W["de"])


def chf(v):
    if v is None:
        return "—"
    s = "{:,.2f}".format(v + (1e-9 if v >= 0 else -1e-9))
    return s.replace(",", "'")


def qs(v):
    return kve.jstr(v)


# ---------- Rechnen ----------
out = kve.calc(S)
DL = zusatz.dlv_calc(S) if (S.get("parz") or {}).get("items") else None
KT = zusatz.kt_calc(S, out)
if opt.get("zusatz-json"):   # Prüfhilfe: Ergebnisse von DLV und Kostenteiler als JSON (Vergleich mit dem HTML-Tool)
    print(json.dumps({"sum": out["sum"], "dlv": DL, "kt": KT}, ensure_ascii=False, default=str))
    sys.exit(0)
sm = out["sum"]
hon = [(r, kve.honCalc(r, sm["netto"])) for r in S["recs"]["hon"]]
hon_ok = [(r, h) for r, h in hon if h["ok"]]
offen = [l for l in out["summary"] if l.get("open") or l["flag"] == "offen"]
k = S["kopf"]

# ---------- Markdown ----------
md = ["# LV-Devis Tiefbau – " + (k.get("projekt") or "Projekt") + ((" (SAP " + k["sap"] + ")") if k.get("sap") else ""),
      "LV Swisscom Infrastrukturarbeiten bei Baukooperationen V1.1 (10.07.2026) · " + WL[15] + " " + lang.upper() + " · " + (k.get("datum") or ""),
      "\n## " + WL[0], "| " + WL[1] + " | " + WL[2] + " | CHF |", "|---|---|---:|"]
for e in out["elems"]:
    if e["lines"]:
        md.append("| " + tt("tab_" + e["tab"]) + " | " + str(e["name"]) + " | " + chf(e["sum"]) + " |")
if out["vor"]["lines"]:
    md.append("| — | " + tt("h_vorarbeiten") + " | " + chf(out["vor"]["sum"]) + " |")
if out["be"]["lines"]:
    md.append("| — | " + tt("h_be") + " | " + chf(out["be"]["sum"]) + " |")
md += ["\n## " + WL[3] + " (CHF)", "| | CHF |", "|---|---:|",
       "| " + WL[4] + " | " + chf(sm["zwischen"]) + " |",
       "| " + WL[5] + " " + str(sm["stufe"]) + " (" + qs(sm["pct"]) + " %) | −" + chf(sm["rabatt"]) + " |",
       "| " + WL[6] + " | " + chf(sm["inst"]) + " |",
       "| **" + WL[7] + "** | **" + chf(sm["netto"]) + "** |"] + \
      (["| Reserve (" + qs(sm["reservePct"]) + " %) | " + chf(sm["reserve"]) + " |"] if sm.get("reserve") else []) + \
      ["| " + WL[8] + " " + "%.1f" % (sm["mwSatz"] * 100) + " % | " + chf(sm["mwst"]) + " |",
       "| **" + WL[9] + "** | **" + chf(sm["brutto"]) + "** |"]
if sm["belag"]:
    md.append("| " + WL[10] + " | " + chf(sm["belag"]) + " |")
for r, h in hon_ok:
    md.append("\n**" + str(r["name"]) + "** (SIA 103-K): B = " + chf(h["B"]) + ", p = " + "%.4f" % h["p"] + " %, q = " + qs(h["q"]) + " %, Tm = " + qs(h["Tm"]) +
              " h → " + chf(h["H"]) + ((" + NK " + chf(h["NK"])) if h["NK"] else "") + " = **CHF " + chf(h["net"]) + "** exkl. MWST")
for r, h in hon:
    if not h["ok"] and (r.get("h") or r.get("src") == "man"):
        md.append("\n⚠ " + str(r["name"]) + ": " + tt("w_honH" if h["noH"] else "w_hon"))
PZ = (S.get("parz") or {}).get("items") or []
def pz_bz(p):
    if p.get("bzMan") or (p.get("bz") and not p.get("bzc")):
        return p.get("bz") or ""
    if p.get("bzc") == "0":
        return tt("pz_bzNone")
    return (p.get("bzf") if S.get("lang") == "fr" and p.get("bzf") else p.get("bz")) or ""
def pz_nu(p):
    k = {"fr": "nuf", "it": "nui", "en": "nue"}.get(S.get("lang"))
    return (p.get(k) if k and not p.get("nuMan") and p.get(k) else p.get("nu")) or ""
if PZ:
    def pzlen(v):
        return "—" if v in ("", None) else chf(num_(v))
    md += ["\n## " + tt("pz_title") + ((" (" + kve.fill_(tt("pz_stand"), {"d": S["parz"].get("stand")}) + ")") if S["parz"].get("stand") else ""),
           "| # | " + tt("pz_c_nr") + " | " + tt("pz_c_gem") + " | EGRID | " + tt("pz_c_len") + " | " + tt("pz_c_art") + " | " + tt("pz_c_bz") + " | " + tt("pz_c_nu") + " | " + tt("pz_c_zust") + " | " + tt("pz_c_datum") + " | " + tt("pz_c_bem") + " |", "|---:|---|---|---|---:|---|---|---|---|---|---|"]
    for i, p in enumerate(PZ, 1):
        md.append("| %d | %s | %s | %s | %s | %s | %s | %s | %s | %s | %s |" % (i, (p.get("nr") or "?") + (" (" + tt("pz_man") + ")" if p.get("man") else ""), p.get("gem") or "", p.get("egrid") or "",
                  pzlen(p.get("len")) + (" (" + tt("pz_touchS") + ")" if p.get("rand") else ""), tt("pz_art_" + p["art"]) if p.get("art") else "—", pz_bz(p), pz_nu(p), tt("pz_z_" + (p.get("zust") or "offen")), p.get("datum") or "", (p.get("bem") or "").replace("|", "/")))
    md.append("\n" + tt("pz_disc"))


def dl_text(r):
    if r.get("text"):
        return tt("dl_weitere")
    if r["kind"] == "line":
        if r.get("zAs"):
            return zusatz.nm(r["z"], lang) + " (" + tt("dl_assumed") + ")"
        return zusatz.nm(r["z"], lang) + ((" – " + fill(tt("dl_wid"), {"w": qs(r["w"])})) if r.get("w") and r.get("auto") else "") if r["z"] else tt("dl_pick")
    if r["kind"] == "shaft":
        return (r.get("name") or r.get("typ") or "") + " · " + qs(r["fl"]) + " m² · " + tt("dl_ue_" + r["ue"])
    return zusatz.nm(r["z"], lang)


if DL and DL["parcels"]:
    md += ["\n## " + tt("dl_h"), fill(tt("dl_stand"), {"d": DL["stand"]})]
    if not DL["full"]:
        md += ["", "**" + tt("dl_check") + "**", tt("dl_simp")] + ([fill(tt("dl_asG"), {"n": DL["assumed"]["g"]})] if DL["assumed"]["g"] else []) + ([fill(tt("dl_asZ"), {"n": DL["assumed"]["z"]})] if DL["assumed"]["z"] else [])
    if DL["miss"]:
        md.append("\n⚠ " + tt("dl_miss"))
    md += ["", "| " + " | ".join([tt("pz_c_nr"), tt("pz_c_gb"), tt("dl_c_z"), tt("dl_c_txt"), tt("dl_c_q"), tt("dl_c_u"), tt("dl_c_ep"), tt("dl_c_amt")]) + " |", "|---|---|---|---|---:|---|---:|---:|"]
    for pc in DL["parcels"]:
        for j, r in enumerate(pc["rows"]):
            md.append("| %s | %s | %s | %s | %s | %s | %s | %s |" % (pc["nr"] if j == 0 else "", (zusatz.area_name(pc["g"], lang) + (" (" + tt("dl_assumed") + ")" if pc["gAs"] else "")) if j == 0 and pc["gOk"] else ("" if j else tt("dl_gbPick")),
                      r["z"] or "", dl_text(r).replace("|", "/"), qs(r["q"]), r["u"], "—" if r["ep"] is None else chf(r["ep"]), "—" if r["ep"] is None else chf(r["amt"])))
        md.append("| | | | **" + tt("dl_sub") + " " + str(pc["nr"]) + "** | | | | **" + chf(pc["sum"]) + "** |")
    md += ["\n### " + tt("dl_own_h"), "| " + " | ".join([tt("dl_c_own"), tt("dl_c_par"), tt("dl_c_pos"), tt("dl_c_z600")] + ([tt("dl_c_teil")] if DL["full"] else []) + [tt("dl_c_tot")]) + " |",
           "|---|---|---:|---:|" + ("---:|" if DL["full"] else "") + "---:|"]
    for o in DL["owners"]:
        nrs = ", ".join(str(S["parz"]["items"][i].get("nr") or "") for i in o["parcels"])
        md.append("| " + (o["name"] or tt("dl_noown")) + " | " + nrs + " | " + chf(o["sum"]) + " | " + chf(o["z600"]) + " | " + ((chf(o["tn"]) if o["teil"] else "—") + " | " if DL["full"] else "") + chf(o["total"]) + " |")
    md.append("| **" + tt("dl_total") + "** | | | | " + ("| " if DL["full"] else "") + "**" + chf(DL["total"]) + "** |")
if KT["on"]:
    sw = KT["swisscom"]
    md += ["\n## " + tt("kt_h_mit" if KT["rolle"] == "mit" else "kt_h"),
           tt("kt_rolle") + ": " + tt("kt_r_m" if KT["rolle"] == "mit" else "kt_r_f") + ((" – " + fill(tt("kt_payto"), {"n": KT["fuehrung"]})) if KT["rolle"] == "mit" and KT["fuehrung"] else ""), "",
           "| | CHF |", "|---|---:|", "| " + tt("kt_total") + " | " + chf(KT["total"]) + " |", "| " + tt("kt_shared") + " | " + chf(KT["shared"]) + " |", "| " + tt("kt_swpct") + " | " + qs(KT["swPct"]) + " % |",
           "| " + tt("k_zw") + " (" + tt("kt_swh") + ") | " + chf(sw["zwischen"]) + " |"] + \
          (["| " + fill(tt("k_rabatt"), {"s": sw["stufe"], "p": sw["pct"]}) + " | −" + chf(sw["rabatt"]) + " |"] if sw["rabatt"] else []) + \
          (["| " + tt("k_inst") + " | " + chf(sw["inst"]) + " |"] if sw["inst"] else []) + \
          ["| " + tt("k_netto") + " | " + chf(sw["netto"]) + " |"] + (["| " + fill(tt("k_reserve"), {"p": qs(sw["reservePct"])}) + " | " + chf(sw["reserve"]) + " |"] if sw["reserve"] else []) + \
          ["| " + WL[8] + " " + "%.1f" % (sw["mwSatz"] * 100) + " % | " + chf(sw["mwst"]) + " |", "| **" + tt("kt_sum") + "** | **" + chf(sw["brutto"]) + "** |", "",
           "| " + " | ".join([tt("kt_c_pp"), tt("kt_c_sh"), tt("kt_c_net"), tt("kt_c_mw"), tt("kt_c_tot")]) + " |", "|---|---:|---:|---:|---:|"]
    for p in KT["partners"]:
        md.append("| " + (p["name"] or tt("kt_partner")) + " | " + qs(p["pct"]) + " % | " + chf(p["netto"]) + " | " + chf(p["mwst"]) + " | " + chf(p["brutto"]) + " |")
    for w in KT["warn"]:
        md.append("\n⚠ " + fill(tt("kt_mehrw" if w["id"] == "mehr" else "kt_pctw2"), {"n": w["name"], "v": qs(w["v"])}))
    md.append("\n" + tt("kt_note"))
md += ["\n## " + WL[11], "| " + " | ".join(WL[17:]) + " |", "|---|---|---:|---|---:|---:|"]
for l in out["summary"]:
    o = l["flag"] == "offen"
    md.append("| " + ("OFFEN" if o else l["key"]) + " | " + short_text(l).replace("|", "/")[:140] + " | " + qs(l["qty"]) + " | " + (l["unit"] or "") +
              " | " + ("—" if o else chf(l["ep"])) + " | " + ("—" if o else chf(l["total"])) + " |")
if out["warn"]:
    md.append("\n## " + WL[12])
    for w in out["warn"]:
        md.append("- [" + w["sev"] + "] " + ((tt("tab_" + w["tab"]) + " · " + str(w["el"]) + ": ") if w.get("tab") else "") + fill(tt("w_" + w["id"]), w.get("args")))
if offen:
    md.append("\n**" + str(len(offen)) + "** " + WL[13])
miss = [c for c in out["complete"] if c["st"] == "open"]
if miss:
    md.append("\n## " + WL[14])
    md += ["- " + tt("c_" + c["id"]) for c in miss]


# ---------- Excel (ohne Zusatzpakete) ----------
def xlsx(path, sheets):
    """sheets: [(name, rows, widths)], Zelle = (wert, stil) – Stile: 0 normal, 1 Titel, 2 Kopf, 3 Zahl, 4 fett, 5 Summe, 6 grau, 7 Umbruch, 8 OFFEN"""
    def col(n):
        s = ""
        while n:
            n, r = divmod(n - 1, 26); s = chr(65 + r) + s
        return s
    styles = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
              '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts>'
              '<fonts count="5"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="14"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>'
              '<font><b/><sz val="10"/><name val="Arial"/></font><font><sz val="9"/><color rgb="FF6B7280"/><name val="Arial"/></font></fonts>'
              '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
              '<fill><patternFill patternType="solid"><fgColor rgb="FF001155"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EEF8"/></patternFill></fill>'
              '<fill><patternFill patternType="solid"><fgColor rgb="FFFDE2E1"/></patternFill></fill></fills>'
              '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="9">'
              '<xf xfId="0" borderId="0" fillId="0" numFmtId="0" fontId="0"/><xf xfId="0" borderId="0" fillId="0" numFmtId="0" fontId="1" applyFont="1"/><xf xfId="0" borderId="0" numFmtId="0" fontId="2" fillId="2" applyFont="1" applyFill="1"/><xf xfId="0" borderId="0" fillId="0" fontId="0" numFmtId="164" applyNumberFormat="1"/>'
              '<xf xfId="0" borderId="0" fillId="0" numFmtId="0" fontId="3" applyFont="1"/><xf xfId="0" borderId="0" fontId="3" fillId="3" numFmtId="164" applyFont="1" applyFill="1" applyNumberFormat="1"/><xf xfId="0" borderId="0" fillId="0" numFmtId="0" fontId="4" applyFont="1"/>'
              '<xf xfId="0" borderId="0" fillId="0" numFmtId="0" fontId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf xfId="0" borderId="0" numFmtId="0" fontId="3" fillId="4" applyFont="1" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>'
              '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>')
    wb = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>']
    rel = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">']
    ct = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
          '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
          '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>']
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for n, (name, rows, widths) in enumerate(sheets, 1):
            x = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>']
            x += ['<col min="%d" max="%d" width="%s" customWidth="1"/>' % (j, j, w) for j, w in enumerate(widths, 1)]
            x.append("</cols><sheetData>")
            for r, row in enumerate(rows, 1):
                x.append('<row r="%d">' % r)
                for c, cell in enumerate(row, 1):
                    v, s = cell if isinstance(cell, tuple) else (cell, 0)
                    ref = col(c) + str(r)
                    if v is None or v == "":
                        if s:
                            x.append('<c r="%s" s="%d"/>' % (ref, s))
                    elif isinstance(v, (int, float)) and not isinstance(v, bool):
                        x.append('<c r="%s" s="%d"><v>%s</v></c>' % (ref, s or 3, repr(float(v))))
                    else:
                        x.append('<c r="%s" s="%d" t="inlineStr"><is><t xml:space="preserve">%s</t></is></c>' % (ref, s, escape(str(v))))
                x.append("</row>")
            x.append("</sheetData></worksheet>")
            z.writestr("xl/worksheets/sheet%d.xml" % n, "".join(x))
            wb.append('<sheet name="%s" sheetId="%d" r:id="rId%d"/>' % (escape(name[:31]), n, n))
            rel.append('<Relationship Id="rId%d" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet%d.xml"/>' % (n, n))
            ct.append('<Override PartName="/xl/worksheets/sheet%d.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' % n)
        n = len(sheets) + 1
        rel.append('<Relationship Id="rId%d" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' % n)
        z.writestr("[Content_Types].xml", "".join(ct) + "</Types>")
        z.writestr("_rels/.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')
        z.writestr("xl/workbook.xml", "".join(wb) + "</sheets></workbook>")
        z.writestr("xl/_rels/workbook.xml.rels", "".join(rel))
        z.writestr("xl/styles.xml", styles)


if not opt.get("md-only"):
    d = opt.get("out") if isinstance(opt.get("out"), str) else "."
    base = "LV-Devis_" + re.sub(r"[^\w\-]+", "_", k.get("sap") or k.get("projekt") or "Projekt")
    os.makedirs(d, exist_ok=True)
    save = json.loads(json.dumps(S)); save.pop("ui", None)
    with open(os.path.join(d, base + ".json"), "w", encoding="utf8") as f:
        json.dump({"v": 2, "tool": "LV-Devis Tiefbau", "lv": "V1.1 10.07.2026", "data": save}, f, ensure_ascii=False, indent=1)
    if not opt.get("json-only"):
        hdr = [(x, 2) for x in WL[17:]]
        K = [("LV-Devis Tiefbau", 1)], [("LV Swisscom Infrastrukturarbeiten bei Baukooperationen V1.1 (10.07.2026)", 6)], []
        K = list(K)
        for key, val in [("projekt", k.get("projekt")), ("sap", k.get("sap")), ("ort", k.get("ort")), ("bearb", k.get("bearb")), ("datum", k.get("datum")),
                         ("dv_nr", k.get("devisNr")), ("dv_lieferant", k.get("lieferant"))]:
            K.append([(tt(key), 6), (val or "", 4)])
        K += [[], [(WL[3], 2), ("CHF", 2)]]
        for j, (lab, v) in enumerate([(WL[4], sm["zwischen"]), (WL[5] + " " + str(sm["stufe"]) + " (" + qs(sm["pct"]) + " %)", -sm["rabatt"]), (WL[6], sm["inst"]),
                                      (WL[7], sm["netto"])] + ([(fill(tt("k_reserve"), {"p": qs(sm["reservePct"])}), sm["reserve"])] if sm.get("reserve") else []) +
                                     [(WL[8] + " " + "%.1f" % (sm["mwSatz"] * 100) + " %", sm["mwst"]), (WL[9], sm["brutto"])]):
            fett = lab in (WL[7], WL[9])
            K.append([(lab, 4 if fett else 0), (v, 5 if fett else 3)])
        for r, h in hon_ok:
            K += [[], [(str(r["name"]) + " (SIA 103-K)", 4), (h["net"], 3)]]
        if offen:
            K += [[], [(str(len(offen)) + " " + WL[13], 8)]]
        K += [[], [("App-Konzept und Urheber: Alessandro Cortese · berechnet mit dem LV-Devis-Rechenkern", 6)]]

        def lrow(l, full=True):
            t = (line_text(l) + (("  ·  " + l["rule"]) if full and l.get("rule") else "")) if full else line_text(l)
            if l["flag"] == "offen":
                return [("OFFEN", 8), (t, 8), l["qty"], l["unit"], ("—", 6), ("—", 6)]
            return [(l["key"], 4), (t, 7), l["qty"], l["unit"], l["ep"], l["total"]]
        A = [hdr]
        blocks = [(tt("tab_" + e["tab"]) + " · " + str(e["name"]), e["lines"], e["sum"]) for e in out["elems"] if e["lines"]]
        if out["vor"]["lines"]:
            blocks.append((tt("h_vorarbeiten"), out["vor"]["lines"], out["vor"]["sum"]))
        if out["be"]["lines"]:
            blocks.append((tt("h_be"), out["be"]["lines"], out["be"]["sum"]))
        for title, lines, s in blocks:
            A.append([(title, 4)])
            A += [lrow(l) for l in lines]
            A += [[(tt("k_sumEl"), 4), "", "", "", "", (s, 5)], []]
        Z = [hdr] + [lrow(l, False) for l in out["summary"]]
        Wn = [[("Element", 2), ("", 2), ("", 2)]] + [[((tt("tab_" + w["tab"]) + " · ") if w.get("tab") else "") + str(w.get("el") or ""), w["sev"], (fill(tt("w_" + w["id"]), w.get("args")), 7)] for w in out["warn"]]
        sheets = [("Kosten", K, [46, 20]), ("Aufstellung", A, [14, 88, 11, 7, 11, 13]), ("Zusammenfassung", Z, [14, 88, 11, 7, 11, 13])]
        if PZ:
            Pz = [[(tt("pz_title"), 1)], [], [("#", 2), (tt("pz_c_nr"), 2), (tt("pz_c_gem"), 2), ("EGRID", 2), (tt("pz_c_len"), 2), (tt("pz_c_art"), 2), (tt("pz_c_bz"), 2), (tt("pz_c_nu"), 2), (tt("pz_c_zust"), 2), (tt("pz_c_datum"), 2), (tt("pz_c_bem"), 2)]]
            for i, p in enumerate(PZ, 1):
                Pz.append([i, (p.get("nr") or "") + (" (" + tt("pz_man") + ")" if p.get("man") else ""), p.get("gem") or "", p.get("egrid") or "", (num_(p["len"]), 3) if p.get("len") not in ("", None) else "",
                           tt("pz_art_" + p["art"]) if p.get("art") else "", pz_bz(p), pz_nu(p), tt("pz_z_" + (p.get("zust") or "offen")), p.get("datum") or "", (p.get("bem") or "", 7)])
            Pz += [[], [(tt("pz_disc"), 7)]]
            sheets.append((tt("pz_sheet"), Pz, [5, 14, 22, 18, 12, 18, 14, 12, 40]))
        if DL and DL["parcels"]:
            Dl = [[(tt("dl_h"), 1)], [(fill(tt("dl_stand"), {"d": DL["stand"]}), 7)]] + ([[(tt("dl_check"), 4)], [(tt("dl_simp"), 7)]] if not DL["full"] else []) + \
                 [[], [(tt("pz_c_nr"), 2), (tt("pz_c_gb"), 2), (tt("dl_c_z"), 2), (tt("dl_c_txt"), 2), (tt("dl_c_q"), 2), (tt("dl_c_u"), 2), (tt("dl_c_ep"), 2), (tt("dl_c_amt"), 2)]]
            for pc in DL["parcels"]:
                for r in pc["rows"]:
                    Dl.append([pc["nr"], zusatz.area_name(pc["g"], lang) if pc["gOk"] else "", r["z"] or "", (dl_text(r), 7), (r["q"], 3), r["u"], (r["ep"], 3) if r["ep"] is not None else "", (r["amt"], 3) if r["ep"] is not None else ""])
                Dl.append([(tt("dl_sub") + " " + str(pc["nr"]), 4), "", "", "", "", "", "", (pc["sum"], 5)])
            Dl += [[], [(tt("dl_c_own"), 2), (tt("dl_c_par"), 2), (tt("dl_c_pos"), 2), (tt("dl_c_z600"), 2), (tt("dl_c_teil"), 2), (tt("dl_c_tot"), 2)]]
            for o in DL["owners"]:
                Dl.append([o["name"] or tt("dl_noown"), ", ".join(str(S["parz"]["items"][i].get("nr") or "") for i in o["parcels"]), (o["sum"], 3), (o["z600"], 3), (o["tn"], 3), (o["total"], 5)])
            Dl.append([(tt("dl_total"), 4), "", "", "", "", (DL["total"], 5)])
            sheets.append((tt("dl_xlsx"), Dl, [16, 24, 9, 60, 10, 8, 12, 14]))
        if KT["on"]:
            sw = KT["swisscom"]
            Kt = [[(tt("kt_h_mit" if KT["rolle"] == "mit" else "kt_h"), 1)], [(tt("kt_note"), 7)], [], [(tt("kt_swh"), 2), ("CHF", 2)],
                  [tt("kt_total"), (KT["total"], 3)], [tt("kt_shared"), (KT["shared"], 3)], [tt("kt_swpct"), (KT["swPct"], 3)], [tt("k_zw"), (sw["zwischen"], 3)],
                  [fill(tt("k_rabatt"), {"s": sw["stufe"], "p": sw["pct"]}), (-sw["rabatt"], 3)], [tt("k_inst"), (sw["inst"], 3)], [tt("k_netto"), (sw["netto"], 3)],
                  [WL[8], (sw["mwst"], 3)], [(tt("kt_sum"), 4), (sw["brutto"], 5)], [], [(tt("kt_c_pp"), 2), (tt("kt_c_sh") + " %", 2), (tt("kt_c_net"), 2), (tt("kt_c_mw"), 2), (tt("kt_c_tot"), 2)]]
            for p in KT["partners"]:
                Kt.append([p["name"] or tt("kt_partner"), (p["pct"], 3), (p["netto"], 3), (p["mwst"], 3), (p["brutto"], 5)])
            sheets.append((tt("kt_xlsx"), Kt, [44, 16, 14, 14, 14]))
        sheets.append(("Warnungen", Wn, [36, 10, 110]))
        xlsx(os.path.join(d, base + ".xlsx"), sheets)
    md.append("\n_" + WL[16] + ": " + os.path.join(d, base + ".json") + ("" if opt.get("json-only") else " · " + os.path.join(d, base + ".xlsx")) + "_")

print("\n".join(md))
