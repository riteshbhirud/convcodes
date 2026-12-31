// Loss and Pauli noise: closed forms in js/mixed.js and the exported data reproduce the stated tables.
// Optional: RAW_T2=<folder with bounds/ and summary/> also compares the data with tables_A.json, ahmed.json and gap.csv.
import fs from 'node:fs';
import path from 'node:path';
import { check, eq, done, loadData, loadScript, readCsv } from './_load.mjs';

const D = loadData('mixed_noise', 'MIXED_NOISE');
const M = loadScript('mixed.js').MixedModel;
const row = (f, r) => D.surface[f].find((x) => Math.abs(x.rate - r) < 1e-12);

// Table of thresholds, 4 decimals.
const TT = [
  ['depolarizing', 0.01, '0.4746', '0.4753', '0.4864', '0.4898'],
  ['depolarizing', 0.03, '0.4312', '0.4326', '0.4575', '0.4681'],
  ['indepXZ', 0.01, '0.4561', '0.4572', '0.4794', '0.4836'],
  ['indepXZ', 0.03, '0.3794', '0.3814', '0.4341', '0.4454'],
  ['indepXZ', 0.10, '0.0584', '0.0665', '0.2188', '0.2424'],
  ['dephasing', 0.01, '0.4790', '0.4899', '0.4899', '0.4949'],
  ['dephasing', 0.03, '0.4462', '0.4691', '0.4691', '0.4845']
];
TT.forEach(([f, r, hz, low, qa, k]) => {
  const s = row(f, r), tag = `${f} ${r}`;
  check(!!s, tag + ' in data');
  eq(M.hashZero(f, r).toFixed(4), hz, tag + ': hashing zero (closed form)');
  check(Math.abs(M.hashZero(f, r) - s.hash_zero) < 2e-4, tag + ': closed-form hashing zero within the bisection tolerance of the data');
  eq((f === 'dephasing' ? M.qA(f, r) : s.q_low).toFixed(4), low, tag + ': rate > 0 below');
  eq(M.qA(f, r).toFixed(4), qa, tag + ': q_A (closed form)'); check(Math.abs(M.qA(f, r) - s.q_A) < 1e-9, tag + ': q_A equals data');
  const kk = M.kClosed(f, r);
  eq((kk === null ? s.k : kk).toFixed(4), k, tag + ': k(p)');
  if (kk !== null) { check(Math.abs(kk - s.k) < 2e-5, tag + ': closed-form k within the bisection tolerance of the data'); }
});
eq(M.kClosed('depolarizing', 0.01).toFixed(4), '0.4898', 'k_dep at 1%'); eq(M.kClosed('depolarizing', 0.03).toFixed(4), '0.4681', 'k_dep at 3%');
eq(M.kClosed('depolarizing', 0.25), 0, 'k_dep zero at f = 1/4');
// Open bands.
const band = (f, r) => { const s = row(f, r); const k = M.kClosed(f, r) ?? s.k; return [(k - s.q_low).toFixed(4), (k - M.qA(f, r)).toFixed(4)].join(' to '); };
eq(band('depolarizing', 0.01), '0.0145 to 0.0034', 'band dep 1%'); eq(band('depolarizing', 0.03), '0.0355 to 0.0106', 'band dep 3%');
eq(band('indepXZ', 0.01), '0.0263 to 0.0042', 'band XZ 1%'); eq(band('indepXZ', 0.03), '0.0641 to 0.0113', 'band XZ 3%');
eq(band('indepXZ', 0.10), '0.1759 to 0.0237', 'band XZ 10%');
// Ahmed et al. Table I at q = 0.
check(Math.abs(M.qA('depolarizing', 0.2196699)) < 1e-6, 'q_A = 0 at f = 0.2196699'); check(Math.abs(M.qA('indepXZ', 0.1464466)) < 1e-6, 'q_A = 0 at r = 0.1464466');
// Hashing as a function of q equals the data curves; U at q = 0.3, f = 3%.
Object.keys(D.curves).forEach((f) => Object.keys(D.curves[f]).forEach((r) => {
  const c = D.curves[f][r];
  check(c.q.every((q, i) => Math.abs(c.hashing[i] - M.hashing(q, f, Number(r))) < 1e-8), `hashing curve ${f} ${r}`);
  check(c.q.every((q, i) => c.U[i] >= Math.max(0, c.hashing[i]) - 1e-7 && c.U[i] <= Math.max(0, 1 - 2 * q) + 1e-7), `hashing <= U <= 1 - 2q, ${f} ${r}`);
}));
const c3 = D.curves.depolarizing['0.03'], i3 = c3.q.findIndex((q) => Math.abs(q - 0.3) < 1e-9);
eq(c3.hashing[i3].toFixed(4), '0.2306', 'hashing at q 0.3, f 3%'); eq(c3.U[i3].toFixed(4), '0.2793', 'U at q 0.3, f 3%');

// Codes compared with the bound (table of codes).
const C = [
  ['[[5,1,3]]', 'depolarizing', 0.0, '0.117', null, '0.766', '0.261'],
  ['[[5,1,3]]', 'depolarizing', 0.01, '0.060', null, '0.805', '0.248'],
  ['[[5,1,3]]', 'depolarizing', 0.03, '0.0041', null, '0.797', '0.251'],
  ['[[5,1,3]]', 'indepXZ', 0.01, '0.030', null, '0.804', '0.249'],
  ['[[5,1,3]]', 'dephasing', 0.03, '0.034', null, '0.747', '0.268'],
  ['diagram stream', 'depolarizing', 0.0, '0.307', '0.305 to 0.309', '0.386', '0.086'],
  ['diagram stream', 'depolarizing', 0.01, '0.269', '0.267 to 0.271', '0.408', '0.082'],
  ['diagram stream', 'depolarizing', 0.03, '0.193', '0.191 to 0.195', '0.465', '0.072'],
  ['diagram stream', 'indepXZ', 0.03, '0.120', '0.118 to 0.123', '0.486', '0.069'],
  ['diagram stream', 'dephasing', 0.03, '0.233', '0.231 to 0.235', '0.398', '0.084']
];
C.forEach(([code, f, r, q1, br, U, fr]) => {
  const c = D.codes.find((x) => x.code === code && x.family === f && Math.abs(x.rate - r) < 1e-12), tag = `${code} ${f} ${r}`;
  check(!!c, tag + ' in data'); if (!c) { return; }
  eq(q1 === '0.0041' ? c.q1.toFixed(4) : c.q1.toFixed(3), q1, tag + ': q at 1%');
  eq(br === null ? null : c.lo.toFixed(3) + ' to ' + c.hi.toFixed(3), br, tag + ': bracket');
  eq(c.U_at.toFixed(3), U, tag + ': U there'); eq(c.frac_U.toFixed(3), fr, tag + ': rate / U');
  check(Math.abs(c.frac_U - c.code_rate / c.U_at) < 1e-9, tag + ': rate / U = code rate / U');
});

if (process.env.RAW_T2) {
  const R = process.env.RAW_T2;
  const TA = JSON.parse(fs.readFileSync(path.join(R, 'bounds/tables_A.json'), 'utf8'));
  TA.surface.forEach((s) => { const d = row(s.family, s.rate); check(d && d.k === s.q_up_AD && d.q_low === s.q_low && d.hash_zero === s.hash_zero, `surface ${s.family} ${s.rate}`); });
  TA.curves.forEach((c) => { const d = D.curves[c.family][String(c.rate)]; const i = d.q.indexOf(c.q); check(i >= 0 && Math.abs(d.U[i] - c.U) < 1e-8, `U ${c.family} ${c.rate} ${c.q}`); });
  const AH = JSON.parse(fs.readFileSync(path.join(R, 'bounds/ahmed.json'), 'utf8')).surface;
  AH.forEach((a) => check(Math.abs(M.qA(a.family, a.rate) - a.q_ahmed) < 1e-9, `q_A closed form equals ahmed.json ${a.family} ${a.rate}`));
  const G = readCsv(path.join(R, 'summary/gap.csv')).filter((g) => (g.tag === '513' || g.tag === 'stream22') && g.q_1pct !== '');
  eq(G.length, D.codes.length, 'gap.csv code rows');
  G.forEach((g) => { const d = D.codes.find((x) => x.code === (g.tag === '513' ? '[[5,1,3]]' : 'diagram stream') && x.family === g.family && x.rate === Number(g.rate));
    check(d && d.q1 === Number(g.q_1pct) && d.U_at === Number(g.U_at), 'gap.csv line ' + g._line); });
  console.log('raw rows compared');
}
// F1: the label of the largest loss with a stated positive rate, at every selectable rate of every family:
// a plain name, never null, never an internal name (no '#', 'rand[[', 'rep5X', 'rep8Z', 'null'); in the dephasing family the page shows the biased input.
const PLAIN = new Set(['Steane code [[7,1,3]]', 'five-qubit code [[5,1,3]]', 'a five-qubit code from our random search', 'repetition code of 5',
  'repetition code of 8', 'hashing', 'biased input']);
Object.keys(D.surface).forEach((f) => D.surface[f].forEach((x) => {
  const shown = x.by;
  if (f === 'dephasing') { eq(x.by, 'biased input', `dephasing ${x.rate}: data says biased input, as the page`); }
  check(typeof x.by === 'string' && PLAIN.has(x.by), `${f} ${x.rate}: plain name in data (${x.by})`);
  check(typeof shown === 'string' && !/null|undefined|#|rand\[|rep\d|Steane'/.test(shown), `${f} ${x.rate}: label shown has no null or internal name`);
  if (x.by === 'hashing' && f !== 'dephasing') { check(Math.abs(x.q_low - x.hash_zero) < 1e-12, `${f} ${x.rate}: labelled hashing where the stated rate is the hashing zero`); }
}));
check(!/best_code|rand\[\[|#\d|rep[58][XZ]/.test(JSON.stringify(D)), 'no internal code names anywhere in the mixed-noise data');
check(D.codes.every((c) => c.code === '[[5,1,3]]' || c.code === 'diagram stream'), 'code points use plain names');
// The blue line is on the green one only outside the dephasing family.
const mjs = fs.readFileSync(new URL('../site/js/mixed.js', import.meta.url), 'utf8');
check(mjs.includes("name: fam === 'dephasing' ? 'hashing zero' : 'hashing zero (on the green line)'"), 'hashing-zero label depends on the family');
check(D.surface.dephasing.some((x) => M.qA('dephasing', x.rate) - x.hash_zero > 0.002), 'in dephasing the biased-input line lies above the hashing zero');
done('mixed');
