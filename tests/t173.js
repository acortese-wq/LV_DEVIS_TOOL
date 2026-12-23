/* t173: Skill (Python, rechne.py) rechnet DLV-Entschädigung und Kostenteiler wie das HTML-Tool
   - Zustand mit Parzellen (Polygone, Handerfassung), Linien mit Rohren/Rohrblock, neuen und bestehenden Schächten, Graben-Kostenteiler
   - je Szenario: rechne.py --zusatz-json gegen DLV.calc / KT.calc (Total, Parzellen, Eigentümer, Swisscom-Anteil, Partner, Warnungen)
   - Szenarien: vereinfacht (Standard), detailliert mit Eingaben, Projekt-Bauart «Kooperation» (nichts zu teilen) */
const K = require('./lib/k.js'), { chromium, ok, mk } = K, fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const PY = path.join(__dirname, '..', 'skill', 'lv-devis-tiefbau', 'scripts', 'rechne.py');
const near = (a, b, t) => Math.abs((+a || 0) - (+b || 0)) <= (t == null ? 0.011 : t);
(async () => {
  const b = await chromium.launch(), pg = await mk(b, 1440, 1000);
  await pg.evaluate(() => window.__LVD.loadDemo()); await pg.waitForTimeout(800);
  const scen = async (name, mod) => {
    const r = await pg.evaluate((m) => {
      const S = window.__LVD.S(), E0 = 2759000, N0 = 1190000, sq = (x0, y0, x1, y1) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]];
      S.karte = Object.assign(S.karte || {}, {
        lines: [{ id: 'l1', pts: [[E0, N0], [E0 + 120, N0], [E0 + 120, N0 + 60]], cfg: { rt: { '100': 2, '55': 1 }, fl: 'asphalt' } },
                { id: 'l2', pts: [[E0 + 20, N0 - 30], [E0 + 20, N0 + 40]], cfg: { art: 'beton' } },
                { id: 'l3', pts: [[E0 + 100, N0 + 50], [E0 + 128, N0 + 66]], cfg: { rt: { '120': 9 } } }],
        pts: [{ id: 's1', pt: [E0 + 50, N0], typ: 'KES150', mode: 'neu' }, { id: 's2', pt: [E0 + 120, N0 + 30], typ: 'KS80', mode: 'anschluss' },
              { id: 's3', pt: [E0 + 110, N0 + 2], typ: 'OTHER', dl: '1.2', dw: '0.8' }, { id: 's4', pt: [E0 + 118, N0 + 55], typ: 'ES300', mode: 'deckel' }]
      });
      S.parz = { v: 1, items: [
        { nr: '101', eig: 'Muster AG', nu: 'Wiese', poly: sq(E0 - 10, N0 - 10, E0 + 60, N0 + 10) },
        { nr: '102', eig: 'muster  ag', gb: '9008', poly: sq(E0 + 60, N0 - 10, E0 + 130, N0 + 70) },
        { nr: '103', eig: 'Gemeinde', nu: 'Strasse', poly: sq(E0 + 10, N0 - 40, E0 + 30, N0 - 15) },
        { nr: '104', eig: 'Leer', nu: 'Wald', poly: sq(E0 + 500, N0 + 500, E0 + 510, N0 + 510) },
        { nr: '105', eig: '', len: '25', ent: '300' },
        { nr: '106', eig: 'Ohne Nutzung', poly: sq(E0 + 15, N0 + 10, E0 + 25, N0 + 45) }
      ], own: {}, dlvFull: false };
      const g = S.recs.graben[0]; g.bau = 'proj'; g.kt = { on: true, p: [{ n: 'Strom AG', pct: '40' }, { n: 'Wasser', pct: '20', mehr: '500' }] }; S.bau = 'allein'; S.kt = { rolle: 'mit', fuehrung: 'Gemeinde' };
      if (m === 'voll') {
        S.parz.dlvFull = true; S.parz.own = { 'muster ag': { teil: true } };
        S.parz.items[0].zb = { 0: 'Z415' }; S.parz.items[1].sx = { s1: { ue: 'u40', fl: '2.5' }, s3: { ue: 't' } }; S.parz.items[1].xp = { Z500: '2', Z601: '150' };
        S.parz.items[4].zb = { m: 'Z411' }; S.parz.items[5].gb = '9002';
        g.kt.p.push({ n: 'Gas', pct: '50', mehr: '' }); S.mwst = '8.1'; S.reserve = '5';
      }
      if (m === 'koop') { S.bau = 'koop'; g.bau = ''; }
      window.__LVD.commit(); const out = KVE.calc(S, LV), D = DLV.calc(S, 'de'), T = KT.calc(S, out);
      return { S: JSON.parse(JSON.stringify(S)), zw: out.sum.zwischen,
        d: { total: D.total, miss: D.miss, as: D.assumed, par: D.parcels.map(p => ({ nr: p.nr, g: p.g, sum: p.sum, rows: p.rows.map(x => [x.z, x.q, x.ep, x.amt]) })), own: D.owners.map(o => ({ n: o.name, s: o.sum, z: o.z600, tn: o.tn, t: o.total })) },
        t: { on: T.on, total: T.total, shared: T.shared, swPct: T.swPct, sw: T.swisscom || null, p: (T.partners || []).map(p => ({ n: p.name, net: p.netto, mw: p.mwst, br: p.brutto, pct: p.pct })), warn: T.warn.map(w => w.id + ':' + w.v) } };
    }, mod);
    const f = path.join(os.tmpdir(), 'lvd-t173-' + process.pid + '-' + mod + '.json'); fs.writeFileSync(f, JSON.stringify(r.S));
    let P = null; try { P = JSON.parse(execFileSync('python3', [PY, f, '--zusatz-json'], { encoding: 'utf8' })); } catch (e) { console.log(String(e.stdout || e.message).slice(0, 600)); } finally { fs.unlinkSync(f); }
    ok(!!P, name + ': rechne.py liefert JSON'); if (!P) return;
    ok(near(P.sum.zwischen, r.zw), name + ': Zwischensumme gleich (' + P.sum.zwischen + ' / ' + r.zw + ')');
    /* DLV */
    const d = P.dlv, pd = d.parcels.map(p => ({ nr: p.nr, g: p.g, sum: p.sum, rows: p.rows.map(x => [x.z, x.q, x.ep, x.amt]) }));
    console.log(' ', name, 'DLV HTML', r.d.total, JSON.stringify(r.d.par.map(p => p.nr + ':' + p.sum)), '| Skill', d.total, JSON.stringify(pd.map(p => p.nr + ':' + p.sum)));
    ok(near(d.total, r.d.total) && d.miss === r.d.miss && d.assumed.g === r.d.as.g && d.assumed.z === r.d.as.z, name + ': DLV-Total, offene Ansätze, Annahmen gleich (' + d.total + ')');
    const rowsEq = pd.length === r.d.par.length && pd.every((p, i) => { const h = r.d.par[i]; return p.nr === h.nr && String(p.g) === String(h.g) && near(p.sum, h.sum) && p.rows.length === h.rows.length && p.rows.every((x, j) => x[0] === h.rows[j][0] && near(x[1], h.rows[j][1], 0.001) && (x[2] == null ? h.rows[j][2] == null : near(x[2], h.rows[j][2], 0.001)) && near(x[3], h.rows[j][3])); });
    if (!rowsEq) console.log('   HTML', JSON.stringify(r.d.par), '\n   Skill', JSON.stringify(pd));
    ok(rowsEq, name + ': DLV je Parzelle gleich (Positionen, Mengen, Ansätze, Beträge)');
    const ownEq = d.owners.length === r.d.own.length && d.owners.every((o, i) => { const h = r.d.own[i]; return o.name === h.n && near(o.sum, h.s) && near(o.z600, h.z) && near(o.tn, h.tn) && near(o.total, h.t); });
    if (!ownEq) console.log('   HTML', JSON.stringify(r.d.own), '\n   Skill', JSON.stringify(d.owners.map(o => ({ n: o.name, s: o.sum, z: o.z600, tn: o.tn, t: o.total }))));
    ok(ownEq, name + ': DLV je Eigentümer gleich (Vertragspauschale, Teilnahme)');
    /* Kostenteiler */
    const t = P.kt;
    ok(t.on === r.t.on, name + ': Kostenteiler aktiv gleich (' + t.on + ')');
    if (r.t.on) {
      const s1 = t.swisscom, s0 = r.t.sw;
      ok(near(t.total, r.t.total) && near(t.shared, r.t.shared) && near(t.swPct, r.t.swPct, 0.001), name + ': Gesamt, geteilt, Anteil % gleich (' + t.shared + ', ' + t.swPct + ' %)');
      ok(['zwischen', 'rabatt', 'inst', 'netto', 'reserve', 'mwst', 'brutto', 'stufe'].every(k => near(s1[k], s0[k])), name + ': Swisscom-Anteil gleich (brutto ' + s1.brutto + ' / ' + s0.brutto + ')');
      const pEq = t.partners.length === r.t.p.length && t.partners.every((p, i) => { const h = r.t.p[i]; return p.name === h.n && near(p.netto, h.net) && near(p.mwst, h.mw) && near(p.brutto, h.br) && near(p.pct, h.pct, 0.001); });
      if (!pEq) console.log('   HTML', JSON.stringify(r.t.p), '\n   Skill', JSON.stringify(t.partners.map(p => ({ n: p.name, net: p.netto, mw: p.mwst, br: p.brutto, pct: p.pct }))));
      ok(pEq, name + ': Partner gleich (Netto, MWST, Total, %)');
      ok(JSON.stringify(t.warn.map(w => w.id + ':' + w.v)) === JSON.stringify(r.t.warn), name + ': Warnungen gleich ' + JSON.stringify(r.t.warn));
    }
  };
  await scen('vereinfacht', 'einfach');
  await scen('detailliert', 'voll');
  await scen('Kooperation', 'koop');
  ok(pg.errs.length === 0, 'keine JS-Fehler ' + pg.errs.join('|')); await b.close();
})();
