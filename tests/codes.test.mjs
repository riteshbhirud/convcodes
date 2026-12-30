// Tests for the codes step-through. Run: node tests/codes.test.mjs   (exit 0 on pass)
// Optional: CODES_RAW_DIAGRAMS=<dir with counts_nested.csv, counts_stream.csv> and
//           CODES_RAW_NESTCHECK=<dir with recount_K237.csv> also compare with the simulator's raw count files.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.join(here, '..', 'site');
const ctx = { window: {} };
vm.createContext(ctx);
for (const f of ['data/codes_nested.js', 'data/codes_stream.js', 'js/codes.js']) {
  vm.runInContext(fs.readFileSync(path.join(site, f), 'utf8'), ctx, { filename: f });
}
const W = ctx.window;
const M = W.CodesModel;
let nfail = 0, npass = 0;
function check(cond, msg) { if (cond) { npass++; } else { nfail++; console.log('FAIL', msg); } }
function eqJson(file, obj, msg) {
  const j = JSON.parse(fs.readFileSync(path.join(site, file), 'utf8'));
  check(JSON.stringify(j) === JSON.stringify(obj), msg);
}
eqJson('data/codes_nested.json', W.CODES_NESTED, 'codes_nested.json and .js identical');
eqJson('data/codes_stream.json', W.CODES_STREAM, 'codes_stream.json and .js identical');

function common(d, peak, label) {
  const prof = M.profile(d);
  // the counter shown at each step is step.live; it must equal 1 + checks whose span contains t
  d.steps.forEach((s, i) => {
    check(s.t === i + 1, `${label}: step ${i + 1} numbered`);
    check(prof[i] === s.live, `${label}: live at ${s.t} from spans ${prof[i]} vs schedule ${s.live}`);
    check(s.live === 1 + s.inner + s.outer, `${label}: composition at ${s.t}`);
    check(s.coupled.length + s.waiting.length === s.live - 1, `${label}: open = coupled + waiting at ${s.t}`);
    const by = M.checkById(d);
    s.coupled.forEach(id => check(by[id].ops[String(s.t)] !== undefined, `${label}: ${id} acts on ${s.t}`));
    s.waiting.forEach(id => check(by[id].ops[String(s.t)] === undefined, `${label}: ${id} waits at ${s.t}`));
    s.opened.forEach(id => check(by[id].first === s.t, `${label}: ${id} opens at ${s.t}`));
    s.released.forEach(id => check(by[id].last === s.t, `${label}: ${id} released after ${s.t}`));
  });
  // running maximum of the counter over the whole animation equals the peak
  check(M.runningMax(d, d.steps.length) === peak, `${label}: counter maximum ${M.runningMax(d, d.steps.length)} equals ${peak}`);
  check(Math.max(...prof) === peak && d.peak === peak, `${label}: peak ${peak}`);
  // check-qubit slots drawn: lanes never overlap and their number plus the photon equals the peak
  for (const lev of ['inner', 'outer']) {
    const cs = d.checks.filter(c => c.level === lev);
    for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) {
      if (cs[a].lane === cs[b].lane) check(cs[a].last < cs[b].first || cs[b].last < cs[a].first, `${label}: lane overlap ${cs[a].id} ${cs[b].id}`);
    }
  }
  check(1 + d.slots.inner + d.slots.outer === peak, `${label}: slots plus photon equal the peak`);
  return prof;
}

// nested code: 399 arrivals, 398 checks (342 inner, 56 outer), peak 5 first at 9, at 275 arrivals
const N = W.CODES_NESTED;
const pn = common(N, 5, 'nested');
check(N.steps.length === 399 && N.arrivals === 399, 'nested: 399 arrivals');
check(N.checks.length === 398, 'nested: 398 checks');
check(N.checks.filter(c => c.level === 'inner').length === 342 && N.checks.filter(c => c.level === 'outer').length === 56, 'nested: 342 inner, 56 outer');
check(pn.indexOf(5) + 1 === 9, 'nested: first peak at arrival 9');
check(pn.filter(v => v === 5).length === 275, 'nested: peak at 275 of 399 arrivals');
check(N.checked_counts.length === 399, 'nested: counts file has 399 rows');
N.checked_counts.forEach((c, i) => {
  const s = N.steps[i];
  check(c.t === s.t && c.live === s.live && c.inner === s.inner && c.outer === s.outer, `nested: counts file row ${c.t}`);
});
check(new Set(N.checks.filter(c => c.level === 'inner').map(c => c.last - c.first + 1)).size === 1 &&
      N.checks.filter(c => c.level === 'inner')[0].last - N.checks.filter(c => c.level === 'inner')[0].first + 1 === 2, 'nested: inner checks open 2 arrivals');
check(N.checks.filter(c => c.level === 'outer').every(c => c.last - c.first + 1 === 14), 'nested: outer checks open 14 arrivals');
N.steps.filter(s => s.t % 7 === 0 && s.t < 399).forEach(s =>
  check(s.held_after.length === 1 && N.checks.find(c => c.id === s.held_after[0]).level === 'outer', `nested: one outer check held after ${s.t}`));

// stream: two frames of 30, peak 9 at 16 of 30 arrivals per frame, profile equals the frame counts file
const S = W.CODES_STREAM;
const ps = common(S, 9, 'stream');
check(S.steps.length === 60 && S.frame === 30 && S.frames === 2, 'stream: two frames of 30 arrivals');
check(S.checked_counts.length === 30, 'stream: counts file has 30 rows');
S.steps.forEach(s => {
  const c = S.checked_counts[(s.t - 1) % 30];
  check(c.live === s.live && c.inner === s.inner && c.outer === s.outer, `stream: counts file at ${s.t}`);
});
for (let f = 0; f < 2; f++) check(ps.slice(30 * f, 30 * f + 30).filter(v => v === 9).length === 16, `stream: frame ${f + 1} peak at 16 of 30`);
const out1 = S.checks.filter(c => c.level === 'outer' && c.frame === 1).map(c => c.last - c.first + 1).sort();
check(JSON.stringify(out1) === '[55,56]', 'stream: outer checks open 55 and 56 arrivals');
check(S.checks.filter(c => c.frame === 1).length === 29 && S.checks.filter(c => c.frame === 2).length === 29, 'stream: 29 checks per frame');

// optional comparison with the raw count files of the simulator
function csv(p) {
  const [h, ...rows] = fs.readFileSync(p, 'utf8').trim().split('\n');
  const k = h.split(',');
  return rows.map(r => Object.fromEntries(r.split(',').map((v, i) => [k[i], v])));
}
if (process.env.CODES_RAW_DIAGRAMS) {
  const cn = csv(path.join(process.env.CODES_RAW_DIAGRAMS, 'counts_nested.csv'));
  check(cn.length === 399, 'raw nested counts: 399 rows');
  cn.forEach((r, i) => check(+r.live_total === N.steps[i].live, `raw nested counts at ${r.arrival}`));
  const cs = csv(path.join(process.env.CODES_RAW_DIAGRAMS, 'counts_stream.csv'));
  check(cs.length === 30, 'raw stream counts: 30 rows');
  S.steps.forEach(s => check(+cs[(s.t - 1) % 30].live_total === s.live, `raw stream counts at ${s.t}`));
  console.log('compared with raw counts files');
}
if (process.env.CODES_RAW_NESTCHECK) {
  const rc = csv(path.join(process.env.CODES_RAW_NESTCHECK, 'recount_K237.csv'));
  check(rc.length === 399, 'raw recount: 399 rows');
  rc.forEach((r, i) => {
    const s = N.steps[i];
    check(+r.live_total === s.live, `raw recount live at ${r.arrival}`);
    check(JSON.stringify(r.checks_opened.split(' ').filter(Boolean).sort()) === JSON.stringify([...s.opened].sort()), `raw recount opened at ${r.arrival}`);
    check(JSON.stringify(r.checks_measured_and_freed_after_this_arrival.split(' ').filter(Boolean).sort()) === JSON.stringify([...s.released].sort()), `raw recount released at ${r.arrival}`);
  });
  console.log('compared with raw recount file');
}

console.log(`codes tests: ${npass} passed, ${nfail} failed`);
process.exit(nfail ? 1 : 0);
