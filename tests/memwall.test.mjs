// Memory wall: the formula reproduces the numbers of the figure caption and the stated values; the points equal the figure's data.
// Optional: RAW_ROOT=<folder holding the run outputs> also compares the points with the figure data and the run rows.
import path from 'node:path';
import { check, eq, done, loadData, loadScript, readCsv } from './_load.mjs';

const P = loadData('memwall_points', 'MEMWALL_POINTS');
const M = loadScript('memwall.js').MemwallModel;

eq(M.K, 0.8067, '1 - 2c at 1%');
eq(M.threshold(0.30).toFixed(3), '0.496', 'wall at q = 0.30 starts at x = 0.496');
eq(M.xMax(0.30).toFixed(1), '0.7', 'wall at q = 0.30 ends at x = 0.7');
eq(M.topY(0.30).toFixed(3), '0.082', 'wall at q = 0.30 at most 0.082');
eq(M.threshold(0.15).toFixed(2), '0.87', 'one-way threshold at q = 0.15');
eq(M.threshold(0).toFixed(2), '1.24', 'one-way threshold at q = 0');
eq(M.slope().toFixed(2), '0.40', 'slope (1 - 2c) w / 2 = 0.40 w');
eq((1 / 0.30).toFixed(1), '3.3', 'constant at most 1/q = 3.3 at q = 0.30');
eq((2 / 0.30).toFixed(1), '6.7', 'flag holder over bound, 2/q = 6.7 at q = 0.30');
eq(M.wallVisible(0), false, 'no wall at q = 0'); eq(M.wallVisible(0.15), false, 'no wall at q = 0.15'); eq(M.wallVisible(0.30), true, 'wall at q = 0.30');
eq(M.wallVisible(0.16), false, 'no wall at q = 0.16'); eq(M.wallVisible(0.17), true, 'wall at q = 0.17');
// Flag holder: at x = 1 - q the bound asks for q r w / 2 when the output error goes to 0 (1 - 2c -> 1).
const flagBound = (q) => 0.5 * Math.max(0, (1 - q) - (1 - 2 * q));
eq(flagBound(0.3).toFixed(2), '0.15', 'q r w / 2 at q = 0.30 with error to 0');
eq(M.boundM(0.6, 0.3, 1000).toFixed(1), (1000 * 0.5 * (0.8067 * 0.6 - 0.4)).toFixed(1), 'bound in qubits scales with r w');
// Curve samples lie on the bound and inside [threshold, 1 - q].
const c = M.curve(0.3, 50);
check(c.x.every((x, i) => x > M.threshold(0.3) && x <= 0.7 + 1e-12 && Math.abs(c.y[i] - M.boundY(x, 0.3)) < 1e-15), 'curve samples on the bound');

// Points: the 60 passing points of the figure's data.
eq(P.length, 60, '60 points');
const tx = P.map((p) => p.tree_x), cx = P.map((p) => p.conf_x);
eq(Math.min(...tx).toPrecision(2), '0.00017', 'trees from x = 0.00017'); eq(Math.max(...tx).toFixed(3), '0.112', 'trees to x = 0.112');
eq(Math.min(...cx).toFixed(3), '0.074', 'confirmation from x = 0.074'); eq(Math.max(...cx).toFixed(3), '0.118', 'confirmation to x = 0.118');
check(P.every((p) => p.tree_x < M.threshold(p.q) && p.conf_x < M.threshold(p.q)), 'every point left of its one-way threshold');
check(P.every((p) => M.boundY(p.tree_x, p.q) === 0 && M.boundY(p.conf_x, p.q) === 0), 'the bound asks for no memory at any point');
check(P.every((p) => p.tree_low <= p.tree_high && p.conf_low <= p.conf_high), 'tick below marker at every point');
check(P.every((p) => Math.abs(p.tree_low - Math.pow(5, -p.levels)) < 1e-15 && p.conf_low === 1), 'ticks are 1/5^levels and 1');
eq(Math.max(...P.map((p) => p.q)), 0.15, 'q up to 0.15');
const fig = P.filter((p) => p.km === 100 && p.q === 0);
eq(fig.length, 5, 'figure points at 100 km, q = 0');
eq(fig.map((p) => p.tree_high.toFixed(2)).join(' '), '0.32 0.15 0.12 0.11 0.11', 'tree markers near 0.11 to 0.32');
check(fig.every((p) => p.conf_x.toFixed(3) === '0.118'), 'confirmation at x = 0.118 at 100 km, q = 0');

if (process.env.RAW_ROOT) {
  const R = process.env.RAW_ROOT;
  const V2 = readCsv(path.join(R, 'memwall_fig/v2/points.csv'));
  eq(V2.length, P.length, 'figure data row count');
  V2.forEach((r) => {
    const p = P.find((x) => x.km === Number(r.d_km) && x.q === Number(r.q) && x.levels === Number(r.levels));
    check(p && p.tree_x === Number(r.c6_x) && p.tree_low === Number(r.c6_low) && p.tree_high === Number(r.c6_high) && p.conf_x === Number(r.cmp_x) &&
      p.conf_low === Number(r.cmp_low) && p.conf_high === Number(r.cmp_high), 'point equals figure data line ' + r._line);
    check(Math.abs(Number(r.oneway_threshold_x) - M.threshold(Number(r.q))) < 1e-12, 'threshold equals figure data line ' + r._line);
  });
  // The tree x is Gamma / nu of the run rows.
  const runs = readCsv(path.join(R, 'c6_confirm/points_runs.csv'));
  P.forEach((p) => {
    const r = runs.find((x) => Number(x.d) === p.km && Number(x.e) === p.q && Number(x.L) === p.levels);
    check(r && Math.abs(p.tree_x - Number(r.Gamma) / Number(r.nu)) < 1e-15 && Number(r.passes) === 1, `tree x from run rows ${p.km} km q ${p.q} L${p.levels}`);
  });
  console.log('raw rows compared');
}
done('memwall');
