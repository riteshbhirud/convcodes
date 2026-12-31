// Protocol timeline: the hold formula reproduces the quoted holds, and every hold the page shows equals the formula.
// Run: node tests/timeline.test.mjs  (exit 0 on pass)
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const params = JSON.parse(readFileSync(path.join(here, '..', 'site', 'data', 'timeline_params.json'), 'utf8'));
globalThis.window = { TIMELINE_PARAMS: params };
const { TimelineModel: TM } = require(path.join(here, '..', 'site', 'js', 'timeline.js'));
const CK = JSON.parse(readFileSync(path.join(here, '..', 'tests', 'fixtures', 'timeline_checkpoints.json'), 'utf8'));

let n = 0, bad = 0;
const fails = [];
const check = (ok, what) => { n++; if (!ok) { bad++; fails.push(what); } };
const close = (a, b, tol) => Math.abs(a - b) <= tol;

// 1. quoted holds at the rounding of the text: 1.711 ms at 171 km, 2.32 ms at 232 km
for (const q of CK.stated) {
  const nd = q.tau_ms.split('.')[1].length;
  const got = TM.holdMs(q.x_km).toFixed(nd);
  check(got === q.tau_ms, `quoted hold at ${q.x_km} km: text ${q.tau_ms}, page ${got}`);
}
check(TM.holdMs(171).toFixed(3) === '1.711', 'page shows 1.711 ms at 171 km');

// 2. holds in the result files at every distance quoted (50 to 300 km). The spacing scan used c = 299,792.458 km/s, as the page
//    does (equal at its 5 decimals); the storage target files used c = 2.998e8 m/s, so there the file's 4 decimals are reproduced with
//    that constant, and the page's value differs from it only by the ratio of the two constants (2.5e-5).
for (const r of CK.files) {
  const nd = r.tau_ms.split('.')[1].length;
  const mine = TM.holdMs(r.x_km);
  if (r.c_km_s === params.c_km_s) {
    check(mine.toFixed(nd) === Number(r.tau_ms).toFixed(nd), `hold at ${r.x_km} km: file ${r.tau_ms}, page ${mine.toFixed(nd)}`);
  } else {
    const theirs = 2 * r.x_km * 1.5 / r.c_km_s * 1e3;
    check(theirs.toFixed(nd) === Number(r.tau_ms).toFixed(nd), `file formula at ${r.x_km} km`);
    check(close(mine, theirs, mine * (r.c_km_s / params.c_km_s - 1) + 1e-12), `hold at ${r.x_km} km: file formula ${theirs}, page ${mine}`);
  }
}

// 3. every hold drawn or written equals the formula, at every slider position (50 to 300 km, 1 km steps)
const tl = params.t_load_us * 1e-3;
for (let x = params.x_min_km; x <= params.x_max_km; x++) {
  const h = 2 * x * 1.5 / 299792.458 * 1e3;
  check(close(TM.holdMs(x), h, 1e-12), `formula at ${x} km`);
  const z = TM.schedule('zalm', x), c = TM.schedule('conf', x), o = TM.schedule('oneway', x);
  // ZALM: photons reach both nodes at tau_h / 4; each memory waits tau_h / 2 for the far node's herald
  check(z.memories.every((m) => close(m.t1 - m.t0, h / 2, 1e-12) && close(m.wait, h / 2, 1e-12)), `ZALM holds at ${x} km`);
  check(z.messages.every((m) => close(m.t1 - m.t0, h / 2, 1e-12)), `ZALM herald flight at ${x} km`);
  check(z.memories.every((m) => z.messages.some((g) => close(g.t1, m.t1, 1e-12) && g.x1 === m.x)), `ZALM hold ends at herald arrival, ${x} km`);
  // delay line schemes: Bob's photon waits tau_h; Alice's herald reaches Bob when the delay ends
  for (const ev of [c, o]) {
    check(close(ev.delay.t1 - ev.delay.t0, h, 1e-12), `delay hold at ${x} km`);
    check(close(ev.messages[0].t1, ev.delay.t1, 1e-12), `herald arrives as delay ends, ${x} km`);
    check(close(ev.photons[0].t1, h / 2, 1e-12), `Alice's photon flight at ${x} km`);
  }
  // confirmation: Alice holds tau_h + t_L until Bob's answer; Bob holds tau_h / 2 until Alice has it
  const a = c.memories.find((m) => m.who === 'Alice'), b = c.memories.find((m) => m.who === 'Bob');
  check(close(a.t1 - a.t0, h + tl, 1e-12) && close(a.wait, h + tl, 1e-12), `confirmation Alice hold at ${x} km`);
  check(close(b.t1 - b.t0, h / 2, 1e-12) && close(b.wait, h / 2, 1e-12), `confirmation Bob hold at ${x} km`);
  check(close(c.messages[1].t1, a.t1, 1e-12), `Alice's hold ends when Bob's answer arrives, ${x} km`);
  // one-way: no message from Bob, no wait for a reply
  check(o.messages.every((m) => m.x0 === 0) && o.memories.every((m) => m.wait === null), `one-way has no reply at ${x} km`);
}

console.log(`timeline: ${n - bad} of ${n} checks pass`);
if (bad) { console.log(fails.slice(0, 40).join('\n')); process.exit(1); }
