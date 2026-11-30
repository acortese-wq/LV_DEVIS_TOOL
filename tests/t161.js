/* t161: Variantentests Teil 1 – Rechenraster und Plausibilität (ohne Browser, Rechenkern aus src/ wie t78)
   Vollständiges Raster:
   - Graben: Oberfläche (keine, Belag, Wiese, Pflästerung) × Verlegeart (Kies, längs, Rohrblock) × Rohre (1, 2, 4) × Tiefe (0.6–1.6 m) × Länge (10, 20 m) × Spriessung × Platzverhältnisse
   - Schacht: Typ (9) × Einbauort (8) × Art (neu, Ersatz, Deckel, Anschluss) × Oberfläche (4)
   - Werkloch: Art (4) × Oberfläche (4) × Verfüllung (4)
   Jede Variante: rechnet ohne Fehler, Summen endlich und ≥ 0, keine Mengen/Beträge NaN; offene Positionen werden gezählt (Bericht).
   Plausibilitätsregeln (müssen gelten): mehr Rohre nicht billiger, tiefer = mehr Aushub und nicht billiger, Oberfläche wiederherstellen nicht billiger als ohne,
   Spriessung und enge Platzverhältnisse nicht billiger, doppelte Länge 1.5–2.1 × Kosten (Fixanteile), grösserer Schachttyp nicht billiger.
   Bericht: <Temp>/lvd-tests/varianten.html (+ .csv), Auffälligkeiten markiert. */
const vm = require('vm'), { kernel } = require('./lib/regress.js'), { ok } = require('./lib/k.js'), VB = require('./lib/varbericht.js');
const C = kernel();
const base = vm.runInContext('LVM.defaults(KVE.TABS.concat(["hon"]), "30.11.2026")', C);
base.be = { pct: '', regie: '' };   /* ohne BE/Regie: reine Positionssummen vergleichen */
const newRec = (tab, n) => JSON.parse(JSON.stringify(vm.runInContext('LVM.newRec(' + JSON.stringify(tab) + ', ' + (n || 1) + ')', C)));
function run(tab, rec) {
  const P = JSON.parse(JSON.stringify(base)); Object.keys(P.recs).forEach(t => { P.recs[t] = []; }); P.recs[tab] = [rec];
  C.ST = P; let o;
  try { o = vm.runInContext('KVE.calc(ST, LV)', C); } catch (e) { return { err: e.message }; }
  const e = o.elems[0], lines = e ? e.lines : [], q = g => lines.filter(l => l.grp === g).reduce((s, l) => s + (+l.qty || 0), 0);
  const bad = lines.filter(l => !isFinite(l.qty) || !isFinite(l.total) || l.total < 0).map(l => l.key);
  const open = lines.filter(l => l.open).map(l => (l.tk || l.key) + '');
  return { net: o.sum.netto, sum: e ? e.sum : 0, n: lines.length, aushub: Math.round(q('g_aushub') * 100) / 100, bad, open, warn: (e && e.warn || []).map(w => w.id || w).concat(o.warn.map(w => w.id)) };
}
const fmt = v => (Math.round(v * 100) / 100).toFixed(2);
const zeilen = { raster: [], regeln: [] }, fehler = [], regelFehler = [];
/* ---------- Graben ---------- */
const FL = ['none', 'bit', 'humus', 'pflaster'], SYS = ['k55', 'laengs', 'block'], NN = ['1', '2', '4'], TT = ['0.60', '0.80', '1.20', '1.60'], LL = ['10', '20'], GS = [false, true], HD = ['normal', 'eng'];
const G = {};
const gKey = (fl, sys, n, T, L, gs, hd) => [fl, sys, n, T, L, gs ? 1 : 0, hd].join('|');
function graben(fl, sys, n, T, L, gs, hd) {
  const r = newRec('graben'); r.L = L; r.T = T; r.belag.mode = fl; r.rohrSystem = sys; r.gesp = gs; r.hand = hd;
  if (sys === 'k55') r.n = n; else if (sys === 'laengs') { r.n2 = n; r.dn2 = '100'; } else r.bloecke = [{ dn: '120', n: n, lagen: '1', len: '10' }];
  return r;
}
let nG = 0;
for (const fl of FL) for (const sys of SYS) for (const n of NN) for (const T of TT) for (const L of LL) for (const gs of GS) for (const hd of HD) {
  const k = gKey(fl, sys, n, T, L, gs, hd), o = run('graben', graben(fl, sys, n, T, L, gs, hd)); G[k] = o; nG++;
  const z = ['Graben', fl, sys, n, T, L, gs ? 'ja' : 'nein', hd, o.err ? '–' : fmt(o.sum), o.err ? '' : o.n, o.err ? '' : o.open.length];
  if (o.err || !isFinite(o.sum) || o.sum < 0 || o.bad.length) { fehler.push('Graben ' + k + ': ' + (o.err || 'ungültige Werte ' + o.bad.join(','))); zeilen.raster.push({ z, st: 'fehler', hinweis: o.err || 'ungültige Werte ' + o.bad.join(',') }); }
  else zeilen.raster.push({ z, st: o.open.length ? 'info' : 'ok', hinweis: o.open.length ? 'offen: ' + [...new Set(o.open)].join(', ') : '' });
}
/* Regeln Graben */
/* Regel verletzt: Fehler – ausser eine der beiden Varianten hat offene Positionen (0 CHF bis zur Preiseingabe): dann nur «Auffällig» */
function regel(name, a, b, cmp, ka, kb, why, oa, ob) {
  const okk = cmp(a, b), op = [...new Set(((oa && oa.open) || []).concat((ob && ob.open) || []))];
  const st = okk ? 'ok' : op.length ? 'warn' : 'fehler';
  zeilen.regeln.push({ z: [name, ka, fmt(a), kb, fmt(b)], st, hinweis: okk ? '' : why + (op.length ? ' – nicht vergleichbar: offene Position ohne LV-Preis (' + op.join(', ') + ')' : '') });
  if (st === 'fehler') regelFehler.push(name + ': ' + ka + ' ' + fmt(a) + ' / ' + kb + ' ' + fmt(b));
}
const EPS = 0.005;
for (const fl of FL) for (const sys of SYS) for (const T of TT) for (const L of LL) for (const gs of GS) for (const hd of HD) {
  for (let i = 1; i < NN.length; i++) { const a = gKey(fl, sys, NN[i - 1], T, L, gs, hd), b = gKey(fl, sys, NN[i], T, L, gs, hd); regel('Mehr Rohre nicht billiger', G[a].sum, G[b].sum, (x, y) => y >= x - EPS, a, b, 'mehr Rohre ergeben tiefere Kosten', G[a], G[b]); }
}
for (const fl of FL) for (const sys of SYS) for (const n of NN) for (const L of LL) for (const gs of GS) for (const hd of HD) {
  for (let i = 1; i < TT.length; i++) {
    const a = gKey(fl, sys, n, TT[i - 1], L, gs, hd), b = gKey(fl, sys, n, TT[i], L, gs, hd);
    regel('Tiefer = mehr Aushub', G[a].aushub, G[b].aushub, (x, y) => y > x, a, b, 'Aushub nimmt mit der Tiefe nicht zu');
    regel('Tiefer nicht billiger', G[a].sum, G[b].sum, (x, y) => y >= x - EPS, a, b, 'tieferer Graben ist billiger', G[a], G[b]);
  }
}
for (const sys of SYS) for (const n of NN) for (const T of TT) for (const L of LL) for (const gs of GS) for (const hd of HD) {
  const k0 = gKey('none', sys, n, T, L, gs, hd);
  for (const fl of ['bit', 'humus', 'pflaster']) { const k = gKey(fl, sys, n, T, L, gs, hd); regel('Oberfläche nicht billiger als ohne', G[k0].sum, G[k].sum, (x, y) => y > x, k0, k, 'Wiederherstellung kostet nichts', G[k0], G[k]); }
}
for (const fl of FL) for (const sys of SYS) for (const n of NN) for (const T of TT) for (const L of LL) {
  for (const hd of HD) { const a = gKey(fl, sys, n, T, L, false, hd), b = gKey(fl, sys, n, T, L, true, hd); regel('Spriessung nicht billiger', G[a].sum, G[b].sum, (x, y) => y >= x - EPS, a, b, 'mit Spriessung billiger', G[a], G[b]); }
  for (const gs of GS) { const a = gKey(fl, sys, n, T, L, gs, 'normal'), b = gKey(fl, sys, n, T, L, gs, 'eng'); regel('Enge Platzverhältnisse nicht billiger', G[a].sum, G[b].sum, (x, y) => y >= x - EPS, a, b, 'eng billiger als normal', G[a], G[b]); }
  for (const gs of GS) for (const hd of HD) { const a = gKey(fl, sys, n, T, '10', gs, hd), b = gKey(fl, sys, n, T, '20', gs, hd); regel('Doppelte Länge 1.5–2.1 × Kosten', G[a].sum, G[b].sum, (x, y) => y / x >= 1.5 && y / x <= 2.1, a, b, 'Verhältnis ' + (G[b].sum / G[a].sum).toFixed(2), G[a], G[b]); }
}
/* ---------- Schacht ---------- */
const TYP = vm.runInContext('Object.keys(KVE.SCHACHT)', C), LOC = vm.runInContext('Object.keys(KVE.LOC_INFO)', C), MOD = ['neu', 'ersatz', 'deckel', 'anschluss'];
const Sx = {}; let nS = 0;
for (const typ of TYP) for (const loc of LOC) for (const md of MOD) for (const fl of FL) {
  const r = newRec('schacht'); r.typ = typ; r.einbauort = loc; r.modus = md; r.belag.mode = fl; r.n = '1';
  const k = [typ, loc, md, fl].join('|'), o = run('schacht', r); Sx[k] = o; nS++;
  const z = ['Schacht', typ, loc, md, fl, '', '', '', o.err ? '–' : fmt(o.sum), o.err ? '' : o.n, o.err ? '' : o.open.length];
  if (o.err || !isFinite(o.sum) || o.sum < 0 || o.bad.length) { fehler.push('Schacht ' + k + ': ' + (o.err || o.bad.join(','))); zeilen.raster.push({ z, st: 'fehler', hinweis: o.err || 'ungültige Werte' }); }
  else zeilen.raster.push({ z, st: o.open.length ? 'info' : 'ok', hinweis: o.open.length ? 'offen: ' + [...new Set(o.open)].join(', ') : '' });
}
const KES = ['KES100', 'KES150', 'KES175'];
for (const loc of LOC) for (const fl of FL) for (let i = 1; i < KES.length; i++) {
  const a = [KES[i - 1], loc, 'neu', fl].join('|'), b = [KES[i], loc, 'neu', fl].join('|');
  regel('Grösserer Schacht nicht billiger', Sx[a].sum, Sx[b].sum, (x, y) => y >= x - EPS, a, b, 'grösserer Schacht billiger', Sx[a], Sx[b]);
}
for (const typ of TYP) for (const loc of LOC) { const a = [typ, loc, 'neu', 'none'].join('|'); for (const fl of ['bit', 'pflaster']) { const b = [typ, loc, 'neu', fl].join('|'); regel('Schacht: Oberfläche nicht billiger als ohne', Sx[a].sum, Sx[b].sum, (x, y) => y >= x - EPS, a, b, 'Belag/Pflästerung billiger als ohne', Sx[a], Sx[b]); } }
/* ---------- Werkloch ---------- */
let nW = 0;
for (const art of ['ts', 'bo', 'sg', 'zs']) for (const fl of FL) for (const vf of ['aushub', 'kies045', 'kies016', 'betonkies']) {
  const r = newRec('werkloch'); r[art] = '1'; r.belag.mode = fl; r.verf = vf;
  const o = run('werkloch', r), k = [art, fl, vf].join('|'); nW++;
  const z = ['Werkloch', art, fl, vf, '', '', '', '', o.err ? '–' : fmt(o.sum), o.err ? '' : o.n, o.err ? '' : o.open.length];
  if (o.err || !isFinite(o.sum) || o.sum <= 0 || o.bad.length) { fehler.push('Werkloch ' + k + ': ' + (o.err || o.bad.join(',') || 'Summe 0')); zeilen.raster.push({ z, st: 'fehler', hinweis: o.err || 'ungültig / 0' }); }
  else zeilen.raster.push({ z, st: o.open.length ? 'info' : 'ok', hinweis: o.open.length ? 'offen: ' + [...new Set(o.open)].join(', ') : '' });
}
/* ---------- Bericht ---------- */
const nR = zeilen.regeln.length;
const out = VB.save({ id: '1_raster', titel: 'Rechenraster (alle Kombinationen)', text: nG + ' Graben-, ' + nS + ' Schacht- und ' + nW + ' Werkloch-Varianten, je mit dem Rechenkern gerechnet. «Hinweis» = Variante enthält offene Positionen (kein LV-Preis, Eingabe nötig).',
  spalten: ['Objekt', 'Oberfläche / Typ', 'Verlegeart / Ort', 'Rohre / Art', 'Tiefe / Fläche', 'Länge', 'Spriessung', 'Platz', 'Summe CHF', 'Positionen', 'offen'], zeilen: zeilen.raster });
VB.save({ id: '2_regeln', titel: 'Plausibilitätsregeln', text: nR + ' Vergleiche zwischen benachbarten Varianten (jeweils nur ein Merkmal verschieden).', spalten: ['Regel', 'Variante A', 'A', 'Variante B', 'B'], zeilen: zeilen.regeln });
ok(fehler.length === 0, (nG + nS + nW) + ' Varianten gerechnet, ohne Fehler/NaN/negative Beträge' + (fehler.length ? ': ' + fehler.slice(0, 5).join(' | ') : ''));
const byRule = {}; regelFehler.forEach(f => { const r = f.split(':')[0]; (byRule[r] = byRule[r] || []).push(f); });
[...new Set(zeilen.regeln.map(z => z.z[0]))].forEach(r => ok(!byRule[r], 'Regel «' + r + '» ' + zeilen.regeln.filter(z => z.z[0] === r).length + ' Vergleiche' + (byRule[r] ? ' – ' + byRule[r].length + ' verletzt, z. B. ' + byRule[r].slice(0, 3).join(' | ') : '')));
const nOpen = zeilen.raster.filter(z => z.st === 'info').length;
console.log('  info  ' + zeilen.regeln.filter(z => z.st === 'warn').length + ' Regelvergleiche auffällig (offene Positionen) · ' + nOpen + ' Varianten mit offenen Positionen (Bericht) · Bericht: ' + out);
