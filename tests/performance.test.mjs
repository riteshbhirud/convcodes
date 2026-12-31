// Codes under noise: every point is a simulated grid point; stated values are reproduced at their rounding.
// Optional: RAW_ROOT=<folder holding the run outputs> also compares every point with the raw rows.
import path from 'node:path';
import { check, eq, done, loadData, loadScript, readCsv } from './_load.mjs';

const G = loadData('performance_grid', 'PERFORMANCE_GRID');
const M = loadScript('performance.js').PerfModel;
const pct = (v, n) => (100 * v).toFixed(n);
const find = (f) => G.filter((p) => Object.keys(f).every((k) => (typeof f[k] === 'number' ? Math.abs(p[k] - f[k]) < 1e-12 : p[k] === f[k])));
const one = (f) => { const r = find(f); check(r.length === 1, 'one point for ' + JSON.stringify(f) + ' (found ' + r.length + ')'); return r[0]; };

// Detection set (with detection on the top block): 100 km, delay-line loss 0, 2 to 5 levels.
const DET = { set: 'detection', km: 100, loss: 0 };
[[2, '0.413', '0.411', '0.415', '7.24', '0.58'], [3, '0.284', '0.279', '0.289', '3.23', '0.68'], [4, '0.214', '0.213', '0.215', '1.56', '0.84'], [5, '0.205', '0.204', '0.205', '1.32', '0.90']].forEach(([L, e, lo, hi, nd, acc]) => {
  const d = one({ ...DET, levels: L, detect: true }), n = one({ ...DET, levels: L, detect: false });
  eq(pct(d.err, 3), e, `detection set ${L} levels error`); eq(pct(d.lo, 3), lo, `detection set ${L} levels lower end`); eq(pct(d.hi, 3), hi, `detection set ${L} levels upper end`);
  eq(pct(n.err, 2), nd, `detection set ${L} levels without detection`); eq(d.kept.toFixed(2), acc, `detection set ${L} levels kept fraction`);
  eq(M.fmtPct(d.err, 'detection'), e, `detection set ${L} levels shown value`);
  eq(M.fmtPct(n.err, 'detection'), nd, `detection set ${L} levels shown value without detection`);
});
const det = G.filter((p) => p.set === 'detection' && p.detect);
eq(det.length, 120, 'detection set 120 points'); eq(det.filter((p) => p.hi <= 0.01).length, 60, 'detection set 60 pass');
[50, 100, 150, 200].forEach((km) => eq(det.filter((p) => p.km === km && p.hi <= 0.01).length, 15, `detection set 15 pass at ${km} km`));
const maxLoss = (L) => Math.max(...det.filter((p) => p.levels === L && p.hi <= 0.01).map((p) => p.loss));
eq(maxLoss(5), 0.15, 'detection set 5 levels up to 0.15'); eq(maxLoss(4), 0.15, 'detection set 4 levels up to 0.15'); eq(maxLoss(3), 0.1, 'detection set 3 levels up to 0.10');
eq(maxLoss(2), 0.05, 'detection set 2 levels up to 0.05'); eq(maxLoss(1), 0.05, 'detection set 1 level up to 0.05');
eq(det.filter((p) => p.loss >= 0.2 && p.hi <= 0.01).length, 0, 'detection set nothing passes at 0.20 or 0.30');
const kept0 = det.filter((p) => p.loss === 0 && p.levels >= 2).map((p) => p.kept);
eq(Math.min(...kept0).toFixed(2), '0.58', 'detection set kept from'); eq(Math.max(...kept0).toFixed(2), '0.90', 'detection set kept to');
const p200 = one({ set: 'detection', km: 200, loss: 0.15, levels: 4, detect: true });
eq(`${pct(p200.err, 3)} [${pct(p200.lo, 3)}, ${pct(p200.hi, 3)}]`, '0.944 [0.897, 0.990]', 'detection set 200 km 4 levels loss 0.15');
const best30 = det.filter((p) => p.loss === 0.3).reduce((a, p) => (p.err < a.err ? p : a));
eq(pct(best30.err, 1), '8.5', 'detection set best at loss 0.30 (all distances)'); eq(pct(best30.hi, 1), '8.7', 'detection set best at loss 0.30, upper end');

// Loading scan: perfect readout with loading error 1.5e-4, and readout 3e-4 at three loading errors.
const b3 = one({ set: 'loading_scan', readout: 0, loading: 1.5e-4, loss: 0, levels: 4 });
eq(`${pct(b3.err, 3)} [${pct(b3.lo, 3)}, ${pct(b3.hi, 3)}]`, '0.998 [0.957, 1.039]', 'loading scan, perfect readout, 4 levels loss 0');
eq(M.verdict(b3), 'not resolved from 1%', 'loading scan, perfect readout, verdict');
const bestAt = (e) => Math.min(...find({ set: 'loading_scan', readout: 0, loss: e }).map((p) => p.err));
const bests = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3].map(bestAt);
eq(pct(Math.min(...bests), 2), '1.02', 'loading scan best depth at 5 to 30% from'); eq(pct(Math.max(...bests), 2), '1.06', 'loading scan best depth at 5 to 30% to');
eq(find({ set: 'loading_scan', readout: 0 }).filter((p) => p.loss >= 0.05 && p.hi <= 0.01).length, 0, 'loading scan: no perfect-readout point at 5 to 30% with upper end at or below 1%');
const A = find({ set: 'loading_scan', readout: 3e-4 }).filter((p) => p.levels >= 3);
eq(pct(Math.min(...A.map((p) => p.err)), 2), '1.22', 'loading scan readout 3e-4 from'); eq(pct(Math.max(...A.map((p) => p.err)), 2), '1.32', 'loading scan readout 3e-4 to');
const A2l = find({ set: 'loading_scan', readout: 3e-4, loading: 1e-2, levels: 2 });
eq(pct(Math.min(...A2l.map((p) => p.err)), 2), '1.33', 'loading scan 2 levels at 1e-2 from'); eq(pct(Math.max(...A2l.map((p) => p.err)), 2), '1.71', 'loading scan 2 levels at 1e-2 to');
eq(find({ set: 'loading_scan' }).length, 64, 'loading scan 64 points (28 with perfect readout, 36 with readout 3e-4)');

// Gate scan: 30% loss, no loading error, memory off.
const c77 = (L, g, r) => one({ set: 'gate_scan', levels: L, gate: g, readout: r });
const iv = (p) => `${pct(p.err, 3)} [${pct(p.lo, 3)}, ${pct(p.hi, 3)}]`;
eq(iv(c77(4, 1e-3, 0)), '1.071 [1.029, 1.113]', 'gate scan 4 levels'); eq(iv(c77(5, 1e-3, 0)), '1.055 [1.020, 1.090]', 'gate scan 5 levels');
eq(iv(c77(6, 1e-3, 0)), '1.040 [0.954, 1.126]', 'gate scan 6 levels');
eq(M.verdict(c77(5, 1e-3, 0)), 'does not reach 1%', 'gate scan 5 levels verdict'); eq(M.verdict(c77(6, 1e-3, 0)), 'not resolved from 1%', 'gate scan 6 levels verdict');
eq(pct(c77(4, 7e-4, 0).err, 3), '0.706', 'gate scan 7e-4 4 levels'); eq(pct(c77(5, 7e-4, 0).err, 3), '0.647', 'gate scan 7e-4 5 levels');
eq(pct(c77(4, 1e-3, 3e-4).err, 3), '1.318', 'gate scan readout 3e-4 4 levels'); eq(pct(c77(5, 1e-3, 3e-4).err, 3), '1.247', 'gate scan readout 3e-4 5 levels');
const sivg = find({ set: 'gate_scan', gate: 0.063 });
check(sivg.length >= 3 && sivg.every((p) => p.err >= 0.71 && p.err <= 0.75 + 1e-12), 'gate scan at 6.3e-2 every circuit 71 to 75%');

// Menus: every setting that can be chosen has points, and nearest() always lands on a simulated setting.
const combos = M.combos(G);
combos.forEach((c) => check(M.points(G, c, false).length > 0, 'setting has points ' + JSON.stringify(c)));
['loading', 'gate', 'readout', 'loss', 'km'].forEach((k) => {
  const vals = [...new Set(combos.map((c) => c[k]).filter((v) => v !== null))];
  vals.forEach((v) => {
    const want = { loading: 0.056, gate: 1e-3, readout: 3e-4, loss: 0, km: 100 }; want[k] = v;
    const r = M.nearest(G, want, k);
    check(combos.some((c) => JSON.stringify(c) === JSON.stringify(r.setting)) && M.sameNum(r.setting[k], v), `nearest keeps ${k} = ${v}`);
  });
});
eq(G.filter((p) => M.noSpread(p)).map((p) => p.set + p.levels + 'e' + p.loss).join(' '), 'detection1e0 detection1e0 detection1e0 detection1e0', 'no sampling spread only at 1 level with detection and no loss');
eq(M.intervalText(one({ set: 'detection', km: 100, loss: 0, levels: 2, detect: true })), '[0.411, 0.415]', 'interval text');
eq(M.fmtSci(1.5e-4), '1.5e-4', 'scientific format'); eq(M.fmtSci(0.063), '6.3e-2', 'scientific format 6.3e-2');

if (process.env.RAW_ROOT) {
  const R = process.env.RAW_ROOT;
  const S6 = readCsv(path.join(R, 'c6_confirm/summary_runs.csv'));
  const TAG = { 50: 'N1', 100: 'N1', 150: 'N150', 200: 'N200' };
  const P6 = readCsv(path.join(R, 'c6_confirm/points_runs.csv'));
  P6.forEach((r) => {
    const hold = 'd' + String(r.d).padStart(3, '0');
    const d = one({ set: 'detection', km: Number(r.d), loss: Number(r.e), levels: Number(r.L), detect: true });
    const n = one({ set: 'detection', km: Number(r.d), loss: Number(r.e), levels: Number(r.L), detect: false });
    const a = S6.find((s) => s.tag === TAG[r.d] && s.L === r.L && s.e === r.e && s.rule === 'all' && s.hold === hold);
    check(d.err === Number(r.err) && d.lo === Number(r.lo) && d.hi === Number(r.hi) && d.kept === Number(r.acc), 'detection set detect equals points_runs line ' + r._line);
    check(n.err === Number(r.no_detect_err) && n.err === Number(a.err) && n.lo === Number(a.lo) && n.hi === Number(a.hi), 'detection set no detect equals summary_runs line ' + a._line);
  });
  readCsv(path.join(R, 'c3_loading/summary.csv')).filter((r) => (r.tag === 'B3' && Number(r.e) <= 0.3) || (['A1', 'A2', 'A3'].includes(r.tag) && Number(r.e) <= 0.1)).forEach((r) => {
    const p = one({ set: 'loading_scan', readout: Number(r.pread), loading: Number(r.uA), loss: Number(r.e), levels: Number(r.L) });
    check(p.err === Number(r.fail) && p.lo === Number(r.lo) && p.hi === Number(r.hi) && p.gate === Number(r.p2), 'loading scan equals summary.csv line ' + r._line);
  });
  readCsv(path.join(R, 'c_gatetol/pooled/summary.csv')).filter((r) => r.kind === 'tree' && /^b_U5bx\d_R[03]$/.test(r.tag)).forEach((r) => {
    const p = one({ set: 'gate_scan', levels: Number(r.tag[6]), gate: Number(r.p2), readout: r.tag.endsWith('R0') ? 0 : 3e-4 });
    check(p.err === Number(r.fail) && p.lo === Number(r.lo) && p.hi === Number(r.hi), 'gate scan equals pooled summary line ' + r._line);
  });
  console.log('raw rows compared');
}
done('performance');
