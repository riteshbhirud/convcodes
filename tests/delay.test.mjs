// Delay line and ZALM: the component shows only computed distances within the source rate, with the stated values.
// Optional: RAW_ROOT=<folder holding the run outputs> also compares every point with the raw rows.
import path from 'node:path';
import { check, eq, done, loadData, loadScript, readCsv } from './_load.mjs';

const data = loadData('delay_points', 'DELAY_POINTS');
const M = loadScript('delay.js').DelayModel;
const at = (c, km) => M.view(data, c, data[c].findIndex((r) => r.km === km));

// Stated values (conversion 0.18, the source design of the main comparison, busier node).
for (const [km, d, z, f] of [[50, '1,269', '5,522', '4.35'], [80, '2,980', '15,622', '5.24'], [100, '4,579', '29,530', '6.45']]) {
  const v = at('0.18', km);
  eq(v.delay, d, `0.18 ${km} km delay count`); eq(v.zalm, z, `0.18 ${km} km ZALM count`); eq(v.ratio, f, `0.18 ${km} km ratio`);
  eq(v.delayScheme, 'two-level entanglement pumping', `0.18 ${km} km delay distillation`);
}
// Ranges per conversion: distances shown and ratio range where the delay line needs fewer.
const RANGES = { '0.18': [50, 100, 50, 100, '4.25', '6.45'], '0.30': [50, 110, 50, 110, '2.61', '4.33'], '0.5': [50, 120, 50, 120, '1.62', '2.64'], 'none': [50, 135, 80, 135, '1.04', '1.56'] };
for (const c of Object.keys(RANGES)) {
  const [a, b, fa, fb, rmin, rmax] = RANGES[c];
  const p = data[c];
  eq(p[0].km, a, c + ' first distance'); eq(p[p.length - 1].km, b, c + ' last distance');
  check(p.every((r, i) => r.km === a + 5 * i), c + ' distances are the 5 km grid with no gaps');
  const fewer = p.filter((r) => r.ratio > 1);
  eq(fewer[0].km, fa, c + ' delay line fewer from'); eq(fewer[fewer.length - 1].km, fb, c + ' delay line fewer to');
  check(fewer.every((r, i) => r.km === fa + 5 * i), c + ' delay line fewer on one interval');
  eq(Math.min(...fewer.map((r) => r.ratio)).toFixed(2), rmin, c + ' smallest ratio');
  eq(Math.max(...fewer.map((r) => r.ratio)).toFixed(2), rmax, c + ' largest ratio');
}
eq(data['0.18'].some((r) => r.km === 105), false, '105 km (ZALM over its source rate) not shown at 0.18');
eq(M.nearestIndex(data, '0.18', 135), data['0.18'].length - 1, 'switching conversion snaps to the nearest computed distance');
eq(at('none', 50).fewer, 'ZALM needs fewer', 'no conversion, 50 km: ZALM fewer');

// Raw rows (optional).
if (process.env.RAW_ROOT) {
  const R = process.env.RAW_ROOT;
  const take = (file, conv) => readCsv(path.join(R, file)).filter((r) => r.kind === 'fiber' && r.target === '0.01' && r.rule === 'U' && r.charge === 'on' &&
    r.storage === 'S1_F0.06_Fio_pct1_eta_c0.99_reflwhole' && r.design === 'D2' && Number(r.conv) === conv && (r.zalm_conv || 'both') === 'both' &&
    r.delay_source_ok === '1' && r.zalm_source_ok === '1');
  const raw = { '0.18': take('demo3/a21_c0.18_pg1.25e-3/rows.csv', 0.18), '0.30': take('demo3/conv_pg1.25e-3/rows.csv', 0.3),
    '0.5': take('demo3/conv_pg1.25e-3/rows.csv', 0.5), 'none': take('demo3/conv_pg1.25e-3/rows.csv', 1.0) };
  for (const c of Object.keys(raw)) {
    eq(raw[c].length, data[c].length, c + ' raw point count');
    raw[c].forEach((r) => {
      const d = data[c].find((x) => x.km === Math.round(Number(r.x)));
      check(d && d.delay === Number(r.delay_count) && d.zalm === Number(r.zalm_count) && d.ratio === Number(r.factor_zalm_over_delay) &&
        d.delay_scheme === r.delay_best && d.zalm_scheme === r.zalm_best, `${c} ${r.x} km equals raw line ${r._line}`);
    });
  }
  console.log('raw rows compared');
}
done('delay');
