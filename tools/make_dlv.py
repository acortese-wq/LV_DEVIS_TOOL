#!/usr/bin/env python3
"""Erzeugt src/data/dlv.js aus der Excel-Datei «DLV Entschädigungen aktuell» (Blätter Ansätze_2024_DE, Codes, Ansatz neu).
Aufruf: python3 tools/make_dlv.py <datei.xlsx>"""
import sys, json, openpyxl
wb = openpyxl.load_workbook(sys.argv[1], data_only=True)
ws = wb.worksheets[0]; cd = wb["Codes"]
stand = "01.05.2026"
hd = str(ws["H1"].value or "")
import re
m = re.search(r"(\d{2}\.\d{2}\.\d{4})", hd)
if m: stand = m.group(1)
areas = {}; names = {}
for r in cd.iter_rows(min_row=55, max_row=64, values_only=True):
    if r[3]: areas[int(r[3])] = [str(r[4]).strip(), str(r[10]).strip(), str(r[16]).strip()]
for r in cd.iter_rows(min_row=2, values_only=True):
    if r[3] and str(r[3]).startswith("Z") and r[4]: names[str(r[3])] = [str(r[4]).strip(), str(r[10]).strip(), str(r[16]).strip()]
codes = {}
for r in ws.iter_rows(min_row=3, values_only=True):
    z, g = r[1], r[3]
    if not z or not g: continue
    c = codes.setdefault(z, {"u": "m" if r[5] == 1 else "Stk", "r": {}, "bem": ""})
    c["r"][int(g)] = r[7]
    if r[9] and not c["bem"]: c["bem"] = str(r[9]).strip()
flat = {}
for r in ws.iter_rows(min_row=3, values_only=True):
    z = r[1]
    if z and not r[3] and r[7] is not None: flat[z] = r[7]
tn = None
for r in ws.iter_rows(min_row=3, values_only=True):
    if r[2] and "persönliche Teilnahme" in str(r[2]): tn = r[7]
out = {"stand": stand, "areas": areas, "names": names, "codes": codes, "flat": flat, "teilnahme": tn}
open("src/data/dlv.js", "w", encoding="utf8").write("/* Entschädigungsansätze DLV (Swisscom), gültig ab " + stand + " – generiert mit tools/make_dlv.py aus «DLV Entschädigungen aktuell». Nicht von Hand ändern. */\nvar DLV_DATA = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
print("Codes", len(codes), "Flat", flat, "Teilnahme", tn, "Stand", stand)
