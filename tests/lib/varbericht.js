/* Variantentests (30.11.2026): gemeinsamer Bericht für t161 (Rechenraster, Plausibilität) und t162 (Karte gegen Datensätze, Bedienraster).
   Jeder Test legt seine Teile als JSON ab (<Temp>/lvd-tests/varianten/<teil>.json); write() setzt daraus den Bericht zusammen:
   <Temp>/lvd-tests/varianten.html (Tabellen, Auffälligkeiten markiert) und varianten.csv (alle Zeilen, für Excel). */
const fs = require('fs'), path = require('path'), { tmp } = require('./k.js');
const DIR = tmp('varianten'); fs.mkdirSync(DIR, { recursive: true });
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/* teil: { id, titel, text, spalten: [..], zeilen: [{ z: [..], st: 'ok'|'info'|'warn'|'fehler', hinweis }] } */
function save(teil) { fs.writeFileSync(path.join(DIR, teil.id + '.json'), JSON.stringify(Object.assign({ zeit: new Date().toISOString() }, teil))); return write(); }
function write() {
  const teile = fs.readdirSync(DIR).filter(f => f.endsWith('.json')).sort().map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')));
  const ST = { ok: 'in Ordnung', info: 'Hinweis', warn: 'Auffällig', fehler: 'Fehler' };
  const zahl = t => { const n = { ok: 0, info: 0, warn: 0, fehler: 0 }; t.zeilen.forEach(z => { n[z.st] = (n[z.st] || 0) + (z.n || 1); }); return n; };
  let h = '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NIUcost Variantentests</title><style>' +
    ':root{--bg:#fff;--fg:#1b2a2c;--mu:#51605f;--ac:#0b6b72;--ln:#d5dedd;--ok:#e7f4ee;--info:#eef3f8;--warn:#fff3d6;--err:#fde5e3}' +
    '@media (prefers-color-scheme:dark){:root{--bg:#121a1b;--fg:#e4ecea;--mu:#a7b6b4;--ac:#5cc3c9;--ln:#2c3a3b;--ok:#17302a;--info:#1a2633;--warn:#3a3014;--err:#3d1f1c}}' +
    'body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif}main{max-width:1200px;margin:0 auto;padding:16px}h1{font-size:1.5rem;margin:.2em 0}h2{font-size:1.15rem;margin:1.6em 0 .3em;color:var(--ac)}' +
    'p.mu{color:var(--mu);margin:.2em 0 .8em}.kpi{display:flex;flex-wrap:wrap;gap:8px;margin:.5em 0}.kpi span{border:1px solid var(--ln);border-radius:8px;padding:4px 10px;font-variant-numeric:tabular-nums}' +
    '.tw{overflow-x:auto;border:1px solid var(--ln);border-radius:8px}table{border-collapse:collapse;width:100%;font-size:13px;font-variant-numeric:tabular-nums}th,td{padding:4px 8px;border-bottom:1px solid var(--ln);text-align:left;vertical-align:top}' +
    'th{position:sticky;top:0;background:var(--bg)}tr.ok td{background:var(--ok)}tr.info td{background:var(--info)}tr.warn td{background:var(--warn)}tr.fehler td{background:var(--err);font-weight:600}' +
    'td.st{white-space:nowrap}details{margin:.4em 0}summary{cursor:pointer;color:var(--ac)}</style></head><body><main>' +
    '<h1>NIUcost – Variantentests</h1><p class="mu">Erstellt ' + esc(new Date().toLocaleString('de-CH')) + ' · App-Konzept und Urheber: Alessandro Cortese · Rechenkern unverändert (nur Prüfung).</p>';
  const tot = { ok: 0, info: 0, warn: 0, fehler: 0 }; teile.forEach(t => { const n = zahl(t); Object.keys(tot).forEach(k => { tot[k] += n[k]; }); });
  h += '<div class="kpi">' + Object.keys(ST).map(k => '<span>' + ST[k] + ': <b>' + tot[k] + '</b></span>').join('') + '</div>';
  const csv = [['Teil', 'Status', 'Hinweis'].concat(['Werte']).join(';')];
  teile.forEach(t => {
    const n = zahl(t), auf = t.zeilen.filter(z => z.st !== 'ok'), gut = t.zeilen.filter(z => z.st === 'ok');
    h += '<h2>' + esc(t.titel) + '</h2><p class="mu">' + esc(t.text || '') + '</p><div class="kpi">' + Object.keys(ST).map(k => '<span>' + ST[k] + ': ' + n[k] + '</span>').join('') + '</div>';
    const tab = rows => '<div class="tw"><table><thead><tr><th>Status</th>' + t.spalten.map(s => '<th>' + esc(s) + '</th>').join('') + '<th>Hinweis</th></tr></thead><tbody>' +
      rows.map(z => '<tr class="' + z.st + '"><td class="st">' + ST[z.st] + '</td>' + z.z.map(v => '<td>' + esc(v) + '</td>').join('') + '<td>' + esc(z.hinweis || '') + '</td></tr>').join('') + '</tbody></table></div>';
    if (auf.length) h += tab(auf.slice(0, 400)) + (auf.length > 400 ? '<p class="mu">… ' + (auf.length - 400) + ' weitere in der CSV-Datei</p>' : '');
    else h += '<p>Keine Auffälligkeiten.</p>';
    if (gut.length) h += '<details><summary>' + gut.length + ' Zeilen ohne Befund anzeigen</summary>' + tab(gut.slice(0, 1500)) + '</details>';
    t.zeilen.forEach(z => csv.push([t.titel, ST[z.st], z.hinweis || ''].concat(z.z).map(v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"').join(';')));
  });
  h += '</main></body></html>';
  const out = tmp('varianten.html'); fs.writeFileSync(out, h); fs.writeFileSync(tmp('varianten.csv'), '﻿' + csv.join('\r\n'));
  return out;
}
module.exports = { save, write, DIR };
if (require.main === module) console.log(write());
