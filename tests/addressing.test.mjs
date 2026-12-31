// Addressing cost: the model in js/addressing.js reproduces the stated values and every row of the computed tables
// (exported to data/addressing_points.json).
// Optional: RAW_ADDR=<folder with oneway.csv and oneway_hybrid.csv> also compares with oneway.csv and oneway_hybrid.csv directly.
import fs from 'node:fs';
import path from 'node:path';
import { check, eq, done, loadData, loadScript, readCsv } from './_load.mjs';

const D = loadData('addressing_points', 'ADDRESSING_POINTS');
const M = loadScript('addressing.js').AddressingModel;
const cfg = (r) => ({ ls: r.layer_db === null ? 0 : r.layer_db, npass: r.n_pass, single: r.single_db === null ? 0 : r.single_db });

// The point.
eq(D.point.ours, 81, 'ours 81'); eq(D.point.mux, 8331, 'multiplexing 8,331'); eq(D.point.km, 171, '171 km');
const r0 = M.oneway({ ls: 0, npass: 2, single: 0 });
eq(r0.mux_count, 8331, 'no switch loss: multiplexing 8,331'); eq(r0.ratio.toFixed(1), '102.9', 'no switch loss: ratio 102.9');
eq(r0.bob_storage_db_left.toFixed(2), '1.45', 'Bob storage left 1.45 dB'); eq(r0.bob_mirror_ppm_max.toFixed(2), '1.31', 'mirrors 1.31 ppm');
eq(r0.bob_joint_pct_max.toFixed(2), '0.87', 'joints 0.87%'); eq(r0.mux_headroom.toFixed(2), '3.00', 'multiplexing headroom 3.00');
eq(M.REQ_DB.toFixed(3), '1.549', '30% = 1.549 dB'); eq(M.FIXED_DB.toFixed(3), '0.104', 'fixed losses 0.104 dB');
eq(M.depth(81), 7, 'depth 7 for 81'); eq(M.depth(8331), 14, 'depth 14 for 8,331');
// Figure values: two passes, depth 7 and 14.
eq(M.tTree(81, 0.057, 2).toFixed(2), '0.83', 'T(81), 0.057 dB, 2 passes'); eq(M.tTree(81, 0.4, 2).toFixed(2), '0.28', 'T(81), 0.4 dB');
eq(M.tTree(8331, 0.057, 2).toFixed(2), '0.69', 'T(8331), 0.057 dB'); eq(M.tTree(8331, 0.4, 2).toFixed(2), '0.08', 'T(8331), 0.4 dB');

// Table of the one-way comparison, at its rounding.
const T = [
  // ls, single, passes, tree dB, storage left, mirrors, mux count, headroom, ratio
  [0.057, 0, 2, '0.80', '0.65', '0.59', 12158, '1.44', '150.1'],
  [0.057, 0, 1, '0.40', '1.05', '0.95', 10057, '2.08', '124.2'],
  [0.2, 0, 2, '2.80', null, null, 39951, '0.16', '493.2'],
  [0.2, 0, 1, '1.40', '0.05', '0.04', 16242, '0.83', '200.5'],
  [0.4, 0, 2, '5.60', null, null, 750339, '0.002', '9,263'],
  [0.4, 0, 1, '2.80', null, null, 39951, '0.16', '493.2'],
  [0, 0.8, 2, '1.60', null, null, 12169, '1.44', '150.2'],
  [0, 0.8, 1, '0.80', '0.65', '0.59', 10061, '2.08', '124.2']
];
T.forEach(([ls, single, np, tdb, left, ppm, mux, head, ratio]) => {
  const r = M.oneway({ ls, npass: np, single }), tag = `${single ? 'single ' + single : ls} dB, ${np} passes`;
  eq(r.tree_db_ours.toFixed(2), tdb, tag + ': our tree dB');
  eq(left === null ? null : r.bob_storage_db_left.toFixed(2), left === null ? null : left, tag + ': storage left');
  if (left === null) { check(r.bob_storage_db_left < 0.05 || r.bob_mirror_ppm_max === null || r.bob_storage_db_left <= 0, tag + ': nothing left'); }
  eq(r.bob_mirror_ppm_max === null ? null : r.bob_mirror_ppm_max.toFixed(2), ppm, tag + ': mirrors');
  eq(r.mux_count, mux, tag + ': multiplexing count');
  eq(head === '0.002' ? r.mux_headroom.toFixed(3) : r.mux_headroom.toFixed(2), head, tag + ': headroom');
  eq(r.ratio >= 1000 ? Math.round(r.ratio).toLocaleString('en-US') : r.ratio.toFixed(1), ratio, tag + ': ratio');
});
const b = M.oneway({ ls: 0.057, npass: 2, single: 0 });
eq(b.bob_joint_pct_max.toFixed(2), '0.39', '0.057 dB x2: joints at most 0.39%');
eq(b.T_ours.toFixed(2), '0.83', 'Alice tree keeps 0.83'); eq(b.mux_count_reduced, 10138, 'multiplexing 10,138 at the lower rate');
eq(Math.round(b.ratio_reduced_lo), 125, 'ratio at least 125'); eq(Math.round(b.ratio_reduced_hi), 150, 'ratio at most 150');
check(!M.oneway({ ls: 0.4, npass: 2, single: 0 }).oneway_limit_ok, '0.4 dB x2 takes Bob below the one-way limit');

// Hybrid (stated values).
const h10 = M.hybrid(0.057, 10e-6), h100 = M.hybrid(0.057, 100e-6);
eq([h10.k_alice, h10.k_bob, h10.k_mux, h10.k_mux_tree].join(' '), '31 14 422 657', 'hybrid 10 us: 31, 14, 422, 657');
eq([h10.d_alice, h10.d_bob, h10.d_mux, h10.d_mux_tree].join(' '), '5 4 9 10', 'hybrid 10 us depths');
eq([h100.k_alice, h100.k_bob, h100.k_mux, h100.k_mux_tree].join(' '), '57 33 1283 1828', 'hybrid 100 us: 57, 33, 1,283, 1,828');
eq([h100.d_alice, h100.d_bob, h100.d_mux, h100.d_mux_tree].join(' '), '6 6 11 11', 'hybrid 100 us depths');
eq([h10.ratio_interfaces, h100.ratio_interfaces, h10.ratio_interfaces_tree, h100.ratio_interfaces_tree].map((v) => v.toFixed(1)).join(' '),
  '13.6 22.5 21.2 32.1', 'interface ratios 13.6 to 22.5 (21.2 to 32.1 with its tree)');
eq(h10.bob_mirror_ppm_max.toFixed(2), '0.90', 'hybrid 10 us: Bob mirrors 0.90 ppm');
check(M.hybrid(0.2, 10e-6).bob_mirror_ppm_max === null && M.hybrid(0.4, 10e-6).bob_mirror_ppm_max === null, '0.2 and 0.4 dB: depth-4 tree exceeds 1.45 dB');

// Every exported row of the computed tables.
D.oneway.forEach((r) => {
  const m = M.oneway(cfg(r)), tag = `row ${r.layer_db}/${r.single_db}/${r.n_pass}`;
  eq(m.mux_count, r.mux_count, tag + ' mux'); eq(m.mux_count_reduced, r.mux_count_reduced, tag + ' mux reduced');
  eq(Number(m.ratio.toFixed(2)), r.ratio, tag + ' ratio'); eq(Number(m.mux_headroom.toFixed(4)), r.mux_headroom, tag + ' headroom');
  eq(Number(m.ratio_reduced_lo.toFixed(2)), r.ratio_reduced_lo, tag + ' ratio lo'); eq(Number(m.ratio_reduced_hi.toFixed(2)), r.ratio_reduced_hi, tag + ' ratio hi');
  eq(m.bob_mirror_ppm_max === null ? null : Number(m.bob_mirror_ppm_max.toFixed(4)), r.bob_mirror_ppm_max, tag + ' ppm');
  eq(m.bob_joint_pct_max === null ? null : Number(m.bob_joint_pct_max.toFixed(4)), r.bob_joint_pct_max, tag + ' joint');
  eq(m.d_ours, r.d_ours, tag + ' d ours'); eq(m.mux_d, r.mux_d, tag + ' d mux');
});
D.hybrid.forEach((r) => {
  const h = M.hybrid(r.layer_db, r.t_tr_us * 1e-6), tag = `hybrid ${r.t_tr_us} us ${r.layer_db} dB`;
  ['k_alice', 'k_bob', 'k_mux', 'k_mux_tree', 'd_alice', 'd_bob', 'd_mux', 'd_mux_tree'].forEach((k) => eq(h[k], r[k], tag + ' ' + k));
  eq(Number(h.ratio_interfaces_tree.toFixed(2)), r.ratio_interfaces_tree, tag + ' ratio with tree');
  eq(h.bob_mirror_ppm_max === null ? null : Number(h.bob_mirror_ppm_max.toFixed(4)), r.bob_mirror_ppm_max, tag + ' Bob ppm');
});

if (process.env.RAW_ADDR) {
  const ow = readCsv(path.join(process.env.RAW_ADDR, 'oneway.csv'));
  eq(ow.length, D.oneway.length, 'oneway.csv rows');
  ow.forEach((r, i) => { eq(Number(r.mux_count_same_rate), D.oneway[i].mux_count, 'oneway.csv line ' + r._line); eq(Number(r.ratio_same_rate), D.oneway[i].ratio, 'oneway.csv ratio line ' + r._line); });
  const hy = readCsv(path.join(process.env.RAW_ADDR, 'oneway_hybrid.csv'));
  hy.forEach((r, i) => eq(Number(r.k_mux_tree), D.hybrid[i].k_mux_tree, 'oneway_hybrid.csv line ' + r._line));
  console.log('raw rows compared');
}
// F2: every value the slider can take evaluates in under 0.5 s (one-way model, and the hybrid at both transfer times for two passes),
// and gives a fixed point; the slider stops at 0.5 dB for the tree and 1 dB for the single stage.
const html = fs.readFileSync(new URL('../site/addressing.html', import.meta.url), 'utf8');
check(/<input type="range" id="adLs" min="0" max="0.5" step="0.001"/.test(html), 'tree slider stops at 0.5 dB');
const js = fs.readFileSync(new URL('../site/js/addressing.js', import.meta.url), 'utf8');
check(/LS_MAX = \{ tree: 0\.5, single: 1 \}/.test(js), 'slider caps 0.5 dB (tree) and 1 dB (single stage) in the page code');
let worst = 0, worstAt = '', noFix = 0;
for (const single of [false, true]) {
  for (const np of [1, 2]) {
    for (let i = 0; i <= (single ? 1000 : 500); i++) {
      const v = i / 1000, t = performance.now();
      const r = M.oneway({ ls: v, npass: np, single: single ? v : 0 });
      if (!single && np === 2) { M.hybrid(v, 10e-6, 2); M.hybrid(v, 100e-6, 2); }
      const dt = performance.now() - t;
      if (dt > worst) { worst = dt; worstAt = `${single ? 'single' : 'tree'} ${np} ${v}`; }
      if (r.mux_count === null) { noFix++; }
    }
  }
}
check(worst < 500, `slowest slider value ${worst.toFixed(1)} ms (${worstAt}) under 500 ms`);
eq(noFix, 0, 'a fixed point at every slider value');
// Beyond the slider the model reports no fixed point instead of a capped count.
[0.6, 0.7].forEach((v) => { const t = performance.now(), r = M.oneway({ ls: v, npass: 2, single: 0 });
  eq(r.mux_count, null, `${v} dB, two passes: no fixed point`); eq(r.ratio, null, `${v} dB: no ratio`); check(performance.now() - t < 5000, `${v} dB returns in under 5 s`); });

// F3: hybrid multiplexing with its own tree is flagged where it needs more pairs than its source gives.
[[0.057, 10, '1.78', true], [0.057, 100, '1.68', true], [0.2, 10, '0.33', false], [0.2, 100, '0.27', false], [0.4, 10, '0.004', false], [0.1, 100, '0.99', false]]
  .forEach(([ls, t, hd, ok]) => {
    const h = M.hybrid(ls, t * 1e-6, 2);
    eq(h.mux_tree_headroom < 0.01 ? h.mux_tree_headroom.toFixed(3) : h.mux_tree_headroom.toFixed(2), hd, `hybrid ${ls} dB ${t} us: source headroom`);
    eq(h.mux_tree_within, ok, `hybrid ${ls} dB ${t} us: ${ok ? 'within' : 'over'} its source`);
  });
check(/not a valid comparison: over the source/.test(js), 'the page states over-the-source hybrid counts as not a valid comparison');
done('addressing');
