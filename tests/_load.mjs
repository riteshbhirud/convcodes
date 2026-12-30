// Shared helpers for the page tests: load a page script and its data in a sandbox with no DOM.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'site');
let failures = 0, passes = 0;
export function check(cond, msg) { if (cond) { passes++; } else { failures++; console.log('FAIL ' + msg); } }
export function eq(a, b, msg) { check(a === b, msg + ': got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b)); }
export function done(name) {
  console.log(name + ': ' + passes + ' checks passed, ' + failures + ' failed');
  process.exit(failures ? 1 : 0);
}
export function loadData(name, varName) {
  const json = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', name + '.json'), 'utf8'));
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'data', name + '.js'), 'utf8'), ctx);
  check(JSON.stringify(ctx.window[varName]) === JSON.stringify(json), name + '.js holds the same data as ' + name + '.json');
  return json;
}
export function loadScript(file, globals) {
  const ctx = Object.assign({ window: {}, console }, globals || {});
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js', file), 'utf8'), ctx);
  return ctx;
}
// Minimal CSV reader (quoted fields allowed), returns rows with their file line numbers.
export function readCsv(file) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => l.length);
  const split = (l) => { const out = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') { q = !q; } else if (ch === ',' && !q) { out.push(cur); cur = ''; } else { cur += ch; } } out.push(cur); return out; };
  const head = split(lines[0]);
  return lines.slice(1).map((l, i) => { const v = split(l); const r = { _line: i + 2 }; head.forEach((h, j) => { r[h] = v[j]; }); return r; });
}
