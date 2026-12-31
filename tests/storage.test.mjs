// Storage calculator: the JS model must reproduce every row it relies on, at the precision printed in the result files,
// and the quoted values at the rounding used in the text. Run: node tests/storage.test.mjs  (exit 0 on pass)
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { StorageModel: S, stFmt } = require(path.join(here, '..', 'site', 'js', 'storage.js'));
const CK = JSON.parse(readFileSync(path.join(here, '..', 'tests', 'fixtures', 'storage_checkpoints.json'), 'utf8'));
const TG = JSON.parse(readFileSync(path.join(here, '..', 'site', 'data', 'storage_targets.json'), 'utf8'));

let n = 0, bad = 0;
const fails = [];
function same(fileStr, mine, what) {
  n++;
  let ok;
  if (fileStr === null) {
    ok = mine === null;
  } else if (mine === null || mine === undefined) {
    ok = false;
  } else {
    const nd = fileStr.includes('.') ? fileStr.split('.')[1].length : 0;
    const r = Math.round(mine * 10 ** nd) / 10 ** nd;
    ok = Math.abs(r - Number(fileStr)) < 0.5 * 10 ** (-nd) + 1e-12 || Math.abs(mine - Number(fileStr)) <= 0.5 * 10 ** (-nd) + 1e-12;
  }
  if (!ok) { bad++; fails.push(`${what}: file ${fileStr}, model ${mine}`); }
}
function eqInt(a, b, what) { n++; if (a !== b) { bad++; fails.push(`${what}: file ${a}, model ${b}`); } }

function allowed(rec) {
  if (rec.set === 'budget30') return S.L30;
  if (rec.set === 'oneway50') return S.L50;
  return rec.L_db === null ? null : Number(rec.L_db);
}

// 1. spacing scan, whole cells, every row (30% and one-way 50% lines at every distance and spacing; 10 times target where reached)
for (const r of CK.spacing) {
  const tag = `spacing ${r.set} ${r.x_km} km ${r.d_m} m`;
  const g = S.geometry(r.x_km, r.d_m);
  same(r.tau_ms, g.tau * 1e3, tag + ' hold ms');
  same(r.cell_us, S.cellTime(r.d_m) * 1e6, tag + ' cell time us');
  const L = allowed(r);
  if (L === null) { n++; if (r.cells !== null) { bad++; fails.push(tag + ' never row has cells'); } continue; }
  eqInt(r.cells, g.cells, tag + ' cells');
  eqInt(r.reflections, g.reflections, tag + ' reflections');
  same(r.budget_db, L - S.C_FIX, tag + ' budget dB');
  same(r.per_cell_db, (L - S.C_FIX) / g.cells, tag + ' per cell dB');
  same(r.r_s0, S.rMax(L, g.cells, 0), tag + ' r_max lossless joints');
  same(r.r_j1, S.rMax(L, g.cells, 1), tag + ' r_max 1% joints');
  same(r.s_lossless, S.sMax(L, g.cells, 0), tag + ' s_max lossless mirrors');
  same(r.s_1_6, S.sMax(L, g.cells, 1.6), tag + ' s_max 1.6 ppm');
  same(r.s_8_17, S.sMax(L, g.cells, 8.17), tag + ' s_max 8.17 ppm');
  same(r.s_120, S.sMax(L, g.cells, 120), tag + ' s_max 120 ppm');
}
const nSpacing = n;

// 2. storage target at 2.033 m, every fiber distance: 30%, one-way 50% (perfect loading at Bob), 10 times (both within source, conversion 0.18)
for (const r of CK.requirements) {
  const tag = `requirements ${r.set} ${r.x_km} km`;
  const L = allowed(r);
  const g = S.geometry(r.x_km, 2.033);
  eqInt(r.cells, g.cells, tag + ' cells');
  if (L === null) { n++; if (r.r_s0 !== null) { bad++; fails.push(tag + ' never row has values'); } continue; }
  same(r.per_cell_db, (L - S.C_FIX) / g.cells, tag + ' per cell dB');
  same(r.r_s0, S.rMax(L, g.cells, 0), tag + ' r_max lossless joints');
  same(r.r_j1, S.rMax(L, g.cells, 1), tag + ' r_max 1% joints');
  same(r.s_lossless, S.sMax(L, g.cells, 0), tag + ' s_max lossless mirrors');
  same(r.s_1_6, S.sMax(L, g.cells, 1.6), tag + ' s_max 1.6 ppm');
  same(r.s_8_17, S.sMax(L, g.cells, 8.17), tag + ' s_max 8.17 ppm');
}
const nReq = n - nSpacing;

// 3. values as quoted in the text, at the text's rounding (display function of the page)
const q = (x, d, set, joint, want, what) => {
  const L = set === 'budget30' ? S.L30 : set === 'oneway50' ? S.L50 : (set.find ? null : set);
  const k = S.geometry(x, d).cells;
  const got = stFmt(S.rMax(L, k, joint));
  n++;
  if (got !== want) { bad++; fails.push(`quoted ${what}: text ${want}, page ${got}`); }
};
q(171, 2.033, 'budget30', 0, '1.31', '171 km lossless joints');
q(100, 2.033, 'budget30', 0, '2.27', '100 km lossless joints');
q(170, 2.033, 'budget30', 0, '1.35', '170 km lossless joints');
q(175, 2.033, 'budget30', 0, '1.28', '175 km lossless joints');
q(200, 2.033, 'budget30', 0, '1.13', '200 km lossless joints');
q(232, 2.033, 'budget30', 0, '0.98', '232 km lossless joints');
q(300, 2.033, 'budget30', 0, '0.76', '300 km lossless joints');
q(171, 1.0, 'budget30', 0, '0.66', '171 km, 1 m');
q(171, 5.0, 'budget30', 0, '3.11', '171 km, 5 m');
q(171, 10.0, 'budget30', 0, '6.23', '171 km, 10 m');
q(171, 20.0, 'budget30', 0, '12.5', '171 km, 20 m');
q(171, 50.0, 'budget30', 0, '24.9', '171 km, 50 m');
q(171, 1.0, 'oneway50', 0, '1.32', 'one-way line 171 km, 1 m');
q(171, 2.033, 'oneway50', 0, '2.64', 'one-way line 171 km, 2.033 m');
q(171, 50.0, 'oneway50', 0, '50.1', 'one-way line 171 km, 50 m');
q(100, 2.033, 'budget30', 1, '0.76', '30% at 100 km, 1% joints');
q(150, 2.033, 'budget30', 1, '0.005', '30% at 150 km, 1% joints');
q(171, 3.0, 'budget30', 1, '0.41', '30% at 171 km, 3 m, 1% joints');
q(171, 5.0, 'budget30', 1, '1.61', '30% at 171 km, 5 m, 1% joints');
q(171, 20.0, 'budget30', 1, '10.95', '30% at 171 km, 20 m, 1% joints');
q(100, 2.033, 'oneway50', 1, '3.05', 'one-way line 100 km, 1% joints');
q(150, 2.033, 'oneway50', 1, '1.53', 'one-way line 150 km, 1% joints');
q(200, 2.033, 'oneway50', 1, '0.77', 'one-way line 200 km, 1% joints');
q(250, 2.033, 'oneway50', 1, '0.32', 'one-way line 250 km, 1% joints');
// 10 times target at 1% per joint (the 1.5 to 5 ppm range at 75 to 100 km)
const tgt = (x) => TG.designed.find((p) => p.x_km === x).L_db;
q(70, 2.033, tgt(70), 1, '0.53', '10 times at 70 km, 1% joints');
q(75, 2.033, tgt(75), 1, '1.52', '10 times at 75 km, 1% joints');
q(80, 2.033, tgt(80), 1, '2.40', '10 times at 80 km, 1% joints');
q(100, 2.033, tgt(100), 1, '5.03', '10 times at 100 km, 1% joints');
// joint limits with lossless mirrors, 30% condition
const js = (x, want, what) => { n++; const got = stFmt(S.sMax(S.L30, S.geometry(x, 2.033).cells, 0)); if (got !== want) { bad++; fails.push(`quoted ${what}: text ${want}, page ${got}`); } };
js(171, '0.87', '171 km joint limit, lossless mirrors');
js(232, '0.65', '232 km joint limit, lossless mirrors');
// cells and reflections at 171 km, hold
n++; if (S.geometry(171, 2.033).cells !== 38 || S.geometry(171, 2.033).reflections !== 253764) { bad++; fails.push('171 km: 38 cells, 253,764 reflections'); }
n++; if ((S.holdS(171) * 1e3).toFixed(3) !== '1.711') { bad++; fails.push('171 km hold 1.711 ms'); }
n++; if (Math.abs(S.L30 - 1.549) > 5e-4 || Math.abs(S.C_FIX - 0.1036) > 5e-5) { bad++; fails.push('1.549 dB or 0.1036 dB'); }
for (const [x, k] of [[100, 22], [170, 37], [175, 39], [232, 51]]) { n++; if (S.geometry(x, 2.033).cells !== k) { bad++; fails.push(`${x} km: ${k} cells`); } }
// 10 times target data on the page are the file's values (4 decimals) and points only
for (const p of TG.designed.concat(TG.grid)) { n++; if (p.L_db !== null && Math.abs(p.L_db * 1e4 - Math.round(p.L_db * 1e4)) > 1e-6) { bad++; fails.push('target value not at 4 decimals'); } }

// 10 times target on the page equals the extracted file rows (designed: requirements.csv rows; grid: spacing_table.csv rows), and the .js wrapper equals the .json
for (const p of TG.designed) { n++; const r = CK.requirements.find((c) => c.set === 'target10' && c.x_km === p.x_km); if (!r || (r.L_db === null ? p.L_db !== null : Number(r.L_db) !== p.L_db)) { bad++; fails.push(`10 times target ${p.x_km} km: page ${p.L_db}, file ${r && r.L_db}`); } }
for (const p of TG.grid) { n++; const r = CK.spacing.find((c) => c.set === 'target10' && c.x_km === p.x_km && c.d_m === p.d_m); if (!r || (r.L_db === null ? p.L_db !== null : Number(r.L_db) !== p.L_db)) { bad++; fails.push(`10 times target ${p.x_km} km ${p.d_m} m: page ${p.L_db}, file ${r && r.L_db}`); } }
{ n++; const src = readFileSync(path.join(here, '..', 'site', 'data', 'storage_targets.js'), 'utf8'); const w = {}; new Function('window', src)(w); if (JSON.stringify(w.STORAGE_TARGETS) !== JSON.stringify(TG)) { bad++; fails.push('storage_targets.js differs from storage_targets.json'); } }

console.log(`storage: ${n - bad} of ${n} comparisons pass (spacing scan ${nSpacing}, storage target ${nReq}, quoted ${n - nSpacing - nReq})`);
if (bad) { console.log(fails.slice(0, 40).join('\n')); process.exit(1); }
