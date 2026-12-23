"""Zusatzrechnungen wie im HTML-Tool (nur Python-Standardbibliothek):
- DLV-Entschädigung je Parzelle (Portierung von src/dlv.js, Geometrie aus src/parz.js)
- Kostenteiler beim gemeinsamen Graben (Portierung von src/kt.js, nachgelagert auf kve.calc)
Rundung wie JavaScript Math.round. Daten: scripts/daten/dlv.json (generiert aus der Excel-Tabelle der Ansätze).
App-Konzept und Urheber: Alessandro Cortese
"""
import json, math, os, re

import kve

_H = os.path.dirname(os.path.abspath(__file__))
try:
    with open(os.path.join(_H, "daten", "dlv.json"), encoding="utf8") as _f:
        DLV = json.load(_f)["DLV"]
except (OSError, KeyError, ValueError):
    DLV = {"stand": "", "areas": {}, "names": {}, "codes": {}, "flat": {}, "teilnahme": 0}

LI = {"de": 0, "fr": 1, "it": 2, "en": 0}
DIA = {22: 4, 32: 4, 40: 4, 55: 6.3, 80: 9.2, 100: 11.2, 120: 13.2}   # Aussendurchmesser in cm (Blatt «Berechnung Trassebreite»)
UE = ["s", "u40", "u80", "t"]
XP = ["Z500", "Z501", "Z502", "Z503", "Z603", "Z900"]
AREAS = sorted(DLV.get("areas", {}).keys())


def r2(v):
    """wie JavaScript Math.round(v * 100) / 100"""
    return math.floor(v * 100 + 0.5) / 100


def r1(v):
    return math.floor(v * 10 + 0.5) / 10


def pn(v):
    """Zahl aus Text wie im HTML-Tool («1'200», «1,5»); sonst 0"""
    return kve.num(v, 0)


def pint(v):
    """wie JavaScript parseInt(v, 10) || 0"""
    m = re.match(r"\s*([+-]?\d+)", str(v if v is not None else ""))
    return int(m.group(1)) if m else 0


# ---------- Geometrie (LV95, Meter) ----------
def _hyp(a, b):
    return math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2)


def _seg_t(a, b, c, d):
    rx, ry, sx, sy = b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]
    den = rx * sy - ry * sx
    if abs(den) < 1e-12:
        return None
    t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den
    u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den
    return t if 0 <= t <= 1 and 0 <= u <= 1 else None


def in_poly(p, rings):
    c = False
    for r in rings:
        j = len(r) - 1
        for i in range(len(r)):
            if (r[i][1] > p[1]) != (r[j][1] > p[1]) and p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]:
                c = not c
            j = i
    return c


def clip_len(a, b, rings):
    ts = [0.0, 1.0]
    for r in rings:
        for i in range(len(r) - 1):
            t = _seg_t(a, b, r[i], r[i + 1])
            if t is not None:
                ts.append(t)
    ts.sort()
    L, ln = _hyp(a, b), 0.0
    for i in range(len(ts) - 1):
        if ts[i + 1] - ts[i] < 1e-9:
            continue
        m = (ts[i] + ts[i + 1]) / 2
        if in_poly([a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m], rings):
            ln += (ts[i + 1] - ts[i]) * L
    return ln


def _fin(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def traces(S):
    """gezeichnete Linien mit LV95-Koordinaten (wie PARZ.traces)"""
    out = []
    for l in ((S.get("karte") or {}).get("lines") or []):
        pts = l.get("pts") if isinstance(l, dict) else None
        if pts and len(pts) > 1 and all(isinstance(q, (list, tuple)) and len(q) >= 2 and _fin(q[0]) and _fin(q[1]) and q[0] > 2e6 for q in pts):
            out.append(l)
    return out


# ---------- DLV-Entschädigung ----------
def nm(z, lang):
    n = DLV["names"].get(z)
    return (n[LI.get(lang, 0)] or n[0]) if n else z


def area_name(g, lang):
    a = DLV["areas"].get(str(g))
    return (a[LI.get(lang, 0)] or a[0]) if a else ""


def suggest(nu):
    s = str(nu or "").lower()
    if not s:
        return ""
    for rx, g in ((r"wald|gehölz|aufforst|schlagfl|gebüsch", "9008"), (r"alp|weide", "9007"), (r"mager", "9006"), (r"acker", "9002"), (r"wiese", "9004"),
                  (r"garten|obst|reb|baumschul", "9009"), (r"strasse|weg|parkplatz|platz|verkehr|gebäude|siedlung|industrie|bahn", "9010")):
        if re.search(rx, s):
            return g
    return ""


def width_of(l):
    c = l.get("cfg")
    if not isinstance(c, dict):
        return 0
    if c.get("art") == "beton":
        return 100
    w, any_ = 0.0, False
    for k, v in (c.get("rt") or {}).items():
        dn, n = pint(k), pint(v)
        if n > 0:
            any_ = True
            w += n * (DIA[dn] if dn in DIA else dn * 0.112)
    return w if any_ else 0


def z_of_width(w):
    if not (w > 0):
        return ""
    k = max(1, math.ceil(w / 10 - 1e-9))
    return "" if k > 15 else "Z" + str(409 + k)


def shaft_area(p):
    sz = next((x for x in kve.SIZES if x.get("id") == p.get("typ")), None)
    l = w = 0.0
    if sz and sz.get("id") != "OTHER":
        dim = sz.get("dim") or ""
        m = re.search(r"(\d+(?:\.\d+)?)\s*×\s*(\d+(?:\.\d+)?)", dim)
        rr = re.search(r"Ø\s*(\d+(?:\.\d+)?)", dim)
        if m:
            l, w = float(m.group(1)), float(m.group(2))
        elif rr:
            l = w = float(rr.group(1))
    if not (l > 0):
        l, w = pn(p.get("dl")), pn(p.get("dw"))
    return {"a": r2((l + 0.4) * (w + 0.4)), "ok": True} if l > 0 and w > 0 else {"a": 0, "ok": False}


def shaft_code(a, ue):
    if ue == "u40":
        return ("Z322", a if a > 1 else 1, "m²" if a > 1 else "Stk")
    if ue == "u80":
        return ("Z324" if a > 4 else "Z323", 1, "Stk")
    if ue == "t":
        return ("Z325", a if a > 1 else 1, "m²" if a > 1 else "Stk")
    return ("Z311" if a > 4 else "Z310" if a > 1 else "Z300", 1, "Stk")


def rate(z, g):
    c = DLV["codes"].get(z)
    v = c["r"].get(str(g)) if c else None
    return float(v) if v is not None else None


def owner_key(it, i):
    e = re.sub(r"\s+", " ", str(it.get("eig") or "").strip().lower())
    return e or "#" + str(i)


def dlv_calc(S):
    P = S.get("parz") or {}
    items = P.get("items") or []
    T = traces(S)
    shafts = [p for p in ((S.get("karte") or {}).get("pts") or []) if isinstance(p, dict) and p.get("pt") and (not p.get("mode") or p.get("mode") == "neu")]
    full = bool(P.get("dlvFull"))
    res = {"stand": DLV.get("stand", ""), "full": full, "parcels": [], "owners": [], "total": 0, "miss": 0, "assumed": {"g": 0, "z": 0}, "empty": 0}
    own, order = {}, []
    for i, it in enumerate(items):
        if not isinstance(it, dict):
            continue
        g0 = str(it.get("gb") or suggest(it.get("nu")) or "")
        g = g0 or ("" if full else "9004")
        g_as = (not g0) and bool(g)
        if g_as:
            res["assumed"]["g"] += 1
        rows, miss = [], [0]
        g_ok = bool(g and g in DLV["areas"])

        def add(r):
            if r["ep"] is None:
                miss[0] += 1; r["amt"] = 0
            else:
                r["amt"] = r2(r["q"] * r["ep"])
            rows.append(r)
        zb = it.get("zb") if isinstance(it.get("zb"), dict) else {}
        if it.get("poly") and T:
            for li, l in enumerate(T):
                ln = sum(clip_len(l["pts"][k - 1], l["pts"][k], it["poly"]) for k in range(1, len(l["pts"])))
                if ln < 0.05:
                    continue
                z_own = zb.get(str(li)) if full else None
                z = z_own or z_of_width(width_of(l))
                z_as = False
                if not z and not full:
                    z, z_as = "Z412", True
                    res["assumed"]["z"] += 1
                add({"kind": "line", "li": li, "z": z, "q": r1(ln), "u": "m", "ep": rate(z, g) if z and g_ok else None, "auto": not z_own, "w": width_of(l), "zAs": z_as})
            for p in shafts:
                if not in_poly(p["pt"], it["poly"]):
                    continue
                a = shaft_area(p)
                sx = ((it.get("sx") or {}).get(p.get("id")) or {}) if full else {}
                ue = sx.get("ue") if sx.get("ue") in UE else "s"
                fl = pn(sx.get("fl")) if pn(sx.get("fl")) > 0 else a["a"]
                z, q, u = shaft_code(fl, ue)
                add({"kind": "shaft", "sid": p.get("id"), "name": p.get("name") or "", "typ": p.get("typ") or "", "ue": ue, "fl": fl, "z": z, "q": q, "u": u, "ep": rate(z, g) if g_ok else None})
        elif pn(it.get("len")) > 0:
            zm = (zb.get("m") if full else None) or ("" if full else "Z412")
            if not full:
                res["assumed"]["z"] += 1
            add({"kind": "line", "li": "m", "z": zm, "q": pn(it.get("len")), "u": "m", "ep": rate(zm, g) if zm and g_ok else None, "auto": False, "w": 0, "zAs": False})
        xp = it.get("xp") if isinstance(it.get("xp"), dict) else {}
        if full:
            for z in XP:
                n = pn(xp.get(z))
                if n > 0:
                    fl = DLV["flat"].get(z)
                    add({"kind": "xp", "z": z, "q": n, "u": "Stk", "ep": float(fl) if fl is not None else (rate(z, g) if g_ok else None)})
            for z in ("Z601", "Z602"):
                v = pn(xp.get(z))
                if v > 0:
                    add({"kind": "xp", "z": z, "q": 1, "u": "pausch", "ep": v})
        if pn(it.get("ent")) > 0:
            add({"kind": "xp", "z": "", "q": 1, "u": "pausch", "ep": pn(it.get("ent")), "text": True})
        s = r2(sum(r["amt"] for r in rows))
        res["miss"] += miss[0]
        if not rows:   # nichts in der Parzelle: nicht aufführen, kein Vertrag
            if g_as:
                res["assumed"]["g"] -= 1
            res["empty"] += 1
            continue
        res["parcels"].append({"i": i, "nr": it.get("nr") or "", "g": g, "gOk": g_ok, "gAuto": not it.get("gb"), "gAs": g_as, "rows": rows, "sum": s, "miss": miss[0]})
        k = owner_key(it, i)
        if k not in own:
            own[k] = {"key": k, "name": str(it.get("eig") or "").strip(), "parcels": [], "sum": 0}
            order.append(k)
        own[k]["parcels"].append(i)
        own[k]["sum"] = r2(own[k]["sum"] + s)
    for k in order:
        o = own[k]
        teil = full and bool(((P.get("own") or {}).get(k) or {}).get("teil"))
        o["z600"] = float(DLV["flat"].get("Z600") or 0)
        o["teil"] = teil
        o["tn"] = float(DLV.get("teilnahme") or 0) if teil else 0
        o["total"] = r2(o["sum"] + o["z600"] + o["tn"])
        res["owners"].append(o)
        res["total"] = r2(res["total"] + o["total"])
    return res


# ---------- Kostenteiler ----------
SHARED = {"g_belag", "g_deponieBelag", "g_abbruch", "g_aushub", "g_ersch", "g_spries", "g_zone", "g_verf", "g_zwl", "g_deponie", "g_belagNeu", "g_boesch"}


def _name_key(n):
    return re.sub(r"\s+", " ", str(n or "").strip().lower())


def kt_is_koop(S, rec):
    return bool(rec) and (rec.get("bau") == "koop" or (rec.get("bau") != "allein" and S.get("bau") == "koop"))


def kt_active(rec):
    kt = (rec or {}).get("kt")
    return bool(isinstance(kt, dict) and kt.get("on") and any(pn(p.get("pct")) > 0 or pn(p.get("mehr")) > 0 for p in (kt.get("p") or []) if isinstance(p, dict)))


def kt_calc(S, out):
    P = S.get("recs") or {}
    ks = S.get("kt") if isinstance(S.get("kt"), dict) else {}
    res = {"on": False, "rolle": ks.get("rolle") or "fuehrend", "fuehrung": ks.get("fuehrung") or "", "recs": [], "partners": [], "warn": []}
    recs = []
    grab = P.get("graben") or []
    for e in out["elems"]:
        if e["tab"] != "graben":
            continue
        rec = grab[e["idx"]] if e["idx"] < len(grab) else None
        B = r2(sum((l.get("total") or 0) for l in e["lines"] if l.get("grp") in SHARED))
        on = kt_active(rec) and not kt_is_koop(S, rec) and B > 0
        o = {"e": e, "rec": rec, "B": B, "on": on, "parts": [], "M": 0, "Sh": B, "f": 1}
        if on:
            ps = [p for p in (rec["kt"].get("p") or []) if isinstance(p, dict) and (pn(p.get("pct")) > 0 or pn(p.get("mehr")) > 0)]
            M = r2(sum(pn(p.get("mehr")) for p in ps))
            net = max(0, B - M)
            sp = sum(pn(p.get("pct")) for p in ps)
            nm_ = rec.get("name") or e.get("name")
            if sp > 100.0001:
                res["warn"].append({"id": "pct", "name": nm_, "v": sp})
            if M > B + 0.005:
                res["warn"].append({"id": "mehr", "name": nm_, "v": M})
            parts = [{"key": _name_key(p.get("n")) or "#" + str(e["idx"] + 1) + "." + str(j), "name": str(p.get("n") or "").strip(), "pct": pn(p.get("pct")),
                      "mehr": pn(p.get("mehr")), "amt": r2(net * pn(p.get("pct")) / 100 + pn(p.get("mehr")))} for j, p in enumerate(ps)]
            p_sum = r2(sum(p["amt"] for p in parts))
            o.update({"parts": parts, "M": M, "Sh": r2(B - p_sum)})
            o["f"] = max(0, o["Sh"] / B) if B > 0 else 1
        recs.append(o)
        if on:
            res["on"] = True
    if not res["on"]:
        return res
    BT = sum(o["B"] for o in recs)
    ST = sum(o["Sh"] for o in recs)
    f_proj = ST / BT if BT > 0 else 1
    sh = zw = eig = tot = proj_g = 0.0

    def is_eig(l):
        return l.get("flag") in ("erfasst", "ausserLV")
    for o in recs:
        for l in o["e"]["lines"]:
            t = l.get("total") or 0
            tot += t
            shared = l.get("grp") in SHARED
            f = o["f"] if shared else 1
            if shared and o["on"]:
                sh += t
            zw += t * f
            if is_eig(l):
                eig += t * f
    for l in out["vor"]["lines"]:
        t = l.get("total") or 0
        pr = re.match(r"^151/13", l.get("key") or "") is not None   # Wasserhaltung
        f = f_proj if pr else 1
        tot += t
        if pr:
            sh += t; proj_g += t
        zw += t * f
        if is_eig(l):
            eig += t * f
    for l in out["be"]["lines"]:   # Baustelleneinrichtung/Regie
        t = l.get("total") or 0
        tot += t; sh += t; proj_g += t; zw += t * f_proj
        if is_eig(l):
            eig += t * f_proj
    for e in out["elems"]:
        if e["tab"] == "graben":
            continue
        for l in e["lines"]:
            t = l.get("total") or 0
            tot += t; zw += t
            if is_eig(l):
                eig += t
    zw, eig, tot = r2(zw), r2(eig), r2(tot)
    lvz = r2(zw - eig)
    st = next((s for s in kve.STAFFEL if lvz <= s["bis"]), kve.STAFFEL[-1])
    idx = kve.STAFFEL.index(st)
    mw_s = pn(S.get("mwst")) / 100 if pn(S.get("mwst")) > 0 else (out["sum"].get("mwSatz") or 0.081)
    rabatt = r2(lvz * st["pct"] / 100)
    nach = r2(zw - rabatt)
    inst = st["inst"] if lvz > 0 else 0
    netto = r2(nach + inst)
    res_p = max(0, pn(S.get("reserve")))
    reserve = r2(netto * res_p / 100)
    mwst = r2((netto + reserve) * mw_s)
    res["swisscom"] = {"zwischen": zw, "eigen": eig, "rabattBasis": lvz, "stufe": idx + 1, "pct": st["pct"], "rabatt": rabatt, "nachRabatt": nach, "inst": inst,
                       "netto": netto, "reserve": reserve, "reservePct": res_p, "mwst": mwst, "mwSatz": mw_s, "brutto": r2(netto + reserve + mwst)}
    pm, order = {}, []
    for o in recs:
        if not o["on"]:
            continue
        for p in o["parts"]:
            k = p["key"]
            if k not in pm:
                pm[k] = {"name": p["name"], "sum": 0.0, "rows": []}
                order.append(k)
            pm[k]["sum"] += p["amt"]
            pm[k]["rows"].append({"rec": (o["rec"] or {}).get("name") or o["e"].get("name"), "pct": p["pct"], "mehr": p["mehr"], "amt": p["amt"]})
            if not pm[k]["name"]:
                pm[k]["name"] = p["name"]
    for k in order:
        own_ = pm[k]["sum"]
        share = sum(sum(p["amt"] for p in o["parts"] if p["key"] == k) for o in recs if o["on"])
        proj_amt = r2(proj_g * share / BT) if BT > 0 else 0
        net = r2(own_ + proj_amt)
        mw = r2(net * mw_s)
        res["partners"].append({"key": k, "name": pm[k]["name"], "rows": pm[k]["rows"], "grabenAmt": r2(own_), "projAmt": proj_amt, "netto": net, "mwst": mw,
                                "brutto": r2(net + mw), "pct": math.floor(net / sh * 1000 + 0.5) / 10 if sh > 0 else 0})
    pn_sum = sum(p["netto"] for p in res["partners"])
    res.update({"total": tot, "shared": r2(sh), "fProj": f_proj, "swShared": r2(sh - pn_sum)})
    res["swPct"] = math.floor(res["swShared"] / sh * 1000 + 0.5) / 10 if sh > 0 else 100
    res["diff"] = r2(zw + pn_sum - tot)
    res["recs"] = [{"name": (o["rec"] or {}).get("name") or o["e"].get("name"), "B": o["B"], "M": o["M"], "Sh": o["Sh"], "parts": o["parts"]} for o in recs if o["on"]]
    return res
