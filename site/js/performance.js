/* Codes under noise: output error of the [[5,1,3]] trees at simulated grid points only.
   Data: window.PERFORMANCE_GRID (data/performance_grid.js), one entry per (setting, levels, with or without detection). */
var PerfModel = (function () {
  var KEYS = ['loading', 'gate', 'readout', 'loss', 'km'];

  function sameNum(a, b) { return (a === null && b === null) || (a !== null && b !== null && Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a))); }

  /* Distinct settings that exist in the grid. */
  function combos(grid) {
    var seen = {}, out = [];
    grid.forEach(function (p) {
      var k = [p.loading, p.gate, p.readout, p.loss, p.km].join('|');
      if (!seen[k]) { seen[k] = true; out.push({ loading: p.loading, gate: p.gate, readout: p.readout, loss: p.loss, km: p.km }); }
    });
    return out;
  }

  function lg(v) { return Math.log10(v + 1e-6); }
  function dist(a, b) {
    var d = 0;
    d += 4 * Math.abs(lg(a.loading) - lg(b.loading));
    d += 4 * Math.abs(lg(a.gate) - lg(b.gate));
    d += 4 * Math.abs(lg(a.readout) - lg(b.readout));
    d += 10 * Math.abs(a.loss - b.loss);
    d += (a.km === null || b.km === null) ? 0 : Math.abs(a.km - b.km) / 100;
    return d;
  }

  /* After the reader changes one control, keep that value and move the others to the nearest setting that was run. */
  function nearest(grid, want, fixedKey) {
    var cs = combos(grid).filter(function (c) { return sameNum(c[fixedKey], want[fixedKey]); });
    if (!cs.length) { cs = combos(grid); }
    var best = cs[0];
    cs.forEach(function (c) { if (dist(c, want) < dist(best, want)) { best = c; } });
    var moved = KEYS.filter(function (k) { return k !== fixedKey && want[k] !== undefined && want[k] !== null && best[k] !== null && !sameNum(best[k], want[k]); });
    return { setting: best, moved: moved };
  }

  function points(grid, s, detect) {
    return grid.filter(function (p) {
      return p.detect === detect && sameNum(p.loading, s.loading) && sameNum(p.gate, s.gate) && sameNum(p.readout, s.readout) &&
        sameNum(p.loss, s.loss) && sameNum(p.km, s.km);
    }).sort(function (a, b) { return a.levels - b.levels; });
  }

  /* Percent rounding: three significant figures for the detection set; otherwise three decimals below 2%, two below 10%, one above. */
  function fmtPct(v, set) {
    var p = 100 * v;
    if (set === 'detection') { return p.toPrecision(3); }
    if (p < 2) { return p.toFixed(3); }
    if (p < 10) { return p.toFixed(2); }
    return p.toFixed(1);
  }
  function verdict(p) {
    if (p.hi <= 0.01) { return 'reaches 1%'; }
    if (p.lo > 0.01) { return 'does not reach 1%'; }
    return 'not resolved from 1%';
  }
  /* lo = hi (to rounding of 1e-9 relative): at 1 level with detection and no loss every kept output carries the same decoder value. */
  function noSpread(p) { return p.detect && (p.hi - p.lo) <= 1e-9 * p.err; }
  function intervalText(p) { return noSpread(p) ? '(no sampling spread: the same value for every kept output)' : '[' + fmtPct(p.lo, p.set) + ', ' + fmtPct(p.hi, p.set) + ']'; }
  function fmtSci(v) {
    if (v === 0) { return '0'; }
    var e = Math.floor(Math.log10(v) + 1e-9), m = v / Math.pow(10, e);
    var ms = Number(m.toPrecision(2)).toString();
    return ms + 'e' + e;
  }

  function conditions(s) {
    var gate = 'projected gate error ' + fmtSci(s.gate) + ' per side after every two-qubit gate (gates between two memories at one node, not demonstrated on an SiV node)';
    if (s.gate > 0.06) { gate = 'gate error 6.3e-2, the demonstrated SiV gate (93.7%, Stas et al. 2022)'; }
    var readout = s.readout === 0 ? 'perfect readout and preparation' : 'readout and preparation error ' + fmtSci(s.readout);
    if (s.km !== null) {
      return ['[[5,1,3]] trees, 1 to 5 levels (1 level is the top block alone on raw pairs)', gate, readout,
        'loading error 0.056 per side at both nodes (SiV loading fidelity 0.944)',
        'memory dephasing time 2.1 s; Alice holds each output for one round trip at ' + s.km + ' km; heralded rate 1e6 pairs per s at 50 and 100 km, 620,398 at 150 km and 63,920 at 200 km (source limit at conversion 0.18 and Alice\'s loading 0.423)',
        'delay-line loss ' + s.loss.toFixed(2) + ' with Bob\'s loading 1 (a requirement)',
        'with detection: Bob keeps an output only when all four check bits of the top block are 0, and the error shown is that of the kept outputs; Bob sends one message back per output, so this is not one-way',
        'without detection: every output kept, one message from Alice to Bob'];
    }
    if (s.loading > 0) {
      return ['[[5,1,3]] trees, 2 to 5 levels, one message from Alice to Bob, no discarding', gate, readout,
        'loading error ' + fmtSci(s.loading) + ' per side at both nodes',
        'memory dephasing time 2.1 s at 1e6 pairs per s',
        'loss ' + s.loss.toFixed(2) + ' is the total loss at Bob, delay line and loading together (0 means a lossless delay line and loading efficiency 1, both requirements)'];
    }
    return ['[[5,1,3]] trees, 2 to 6 levels, one message from Alice to Bob, no discarding', gate, readout,
      'no loading error; memory dephasing off; no false heralds',
      '30% loss as a code tolerance, not a delay-line operating point (no storage demonstrated today meets 30% over the hold)'];
  }

  return { noSpread: noSpread, intervalText: intervalText, combos: combos, nearest: nearest, points: points, fmtPct: fmtPct, verdict: verdict, fmtSci: fmtSci, conditions: conditions, sameNum: sameNum };
})();

if (typeof document !== 'undefined') {
  (function () {
    var grid = window.PERFORMANCE_GRID;
    var state = { loading: 0.056, gate: 1e-3, readout: 3e-4, loss: 0, km: 100 };
    var ctl = {
      loading: document.getElementById('selLoading'), gate: document.getElementById('selGate'),
      readout: document.getElementById('selReadout'), loss: document.getElementById('selLoss'), km: document.getElementById('selKm')
    };
    var LABEL = { loading: 'loading error', gate: 'gate error', readout: 'readout error', loss: 'loss of Bob\'s photons after the herald', km: 'distance' };

    function uniq(key) {
      var v = {};
      PerfModel.combos(grid).forEach(function (c) { if (c[key] !== null) { v[c[key]] = c[key]; } });
      return Object.keys(v).map(function (k) { return v[k]; }).sort(function (a, b) { return a - b; });
    }
    function optText(key, v) {
      if (key === 'loading') { return v === 0 ? '0' : (v === 0.056 ? '0.056 (SiV, fidelity 0.944)' : PerfModel.fmtSci(v)); }
      if (key === 'gate') { return v > 0.06 ? '6.3e-2 (demonstrated SiV gate)' : PerfModel.fmtSci(v) + ' (projected)'; }
      if (key === 'readout') { return v === 0 ? '0 (perfect)' : PerfModel.fmtSci(v); }
      if (key === 'loss') { return v.toFixed(2); }
      return v + ' km';
    }
    Object.keys(ctl).forEach(function (key) {
      uniq(key).forEach(function (v) {
        var o = document.createElement('option');
        o.value = String(v); o.textContent = optText(key, v);
        ctl[key].appendChild(o);
      });
      ctl[key].addEventListener('change', function () {
        var want = {}; Object.keys(state).forEach(function (k) { want[k] = state[k]; });
        want[key] = Number(ctl[key].value);
        var r = PerfModel.nearest(grid, want, key);
        state = r.setting;
        if (state.km === null) { state.km = want.km; }
        var msg = r.moved.length ? 'Moved ' + r.moved.map(function (k) { return LABEL[k]; }).join(', ') + ' to the nearest setting that was simulated.' : '';
        document.getElementById('movedNote').textContent = msg;
        render();
      });
    });

    function current() {
      var s = { loading: state.loading, gate: state.gate, readout: state.readout, loss: state.loss, km: null };
      if (state.loading === 0.056) { s.km = state.km; }
      return s;
    }

    function hoverText(p, detect) {
      var t = [(detect ? 'with detection, ' : 'without detection, ') + p.levels + (p.levels === 1 ? ' level' : ' levels'),
        'output error ' + PerfModel.fmtPct(p.err, p.set) + '% ' + (PerfModel.noSpread(p) ? PerfModel.intervalText(p) : '(95% interval ' + PerfModel.fmtPct(p.lo, p.set) + ' to ' + PerfModel.fmtPct(p.hi, p.set) + '%)'),
        PerfModel.verdict(p) + ' (judged by the upper end of the interval)'];
      if (detect) { t.push('kept fraction ' + p.kept.toFixed(2)); }
      t.push(p.n.toLocaleString('en-US') + (detect ? ' simulated outputs before discarding' : ' simulated outputs'));
      return t.join('<br>');
    }

    function render() {
      var s = current();
      Object.keys(ctl).forEach(function (k) {
        if (k === 'km') { ctl.km.disabled = s.km === null; ctl.km.value = String(state.km); return; }
        ctl[k].value = String(s[k]);
      });
      document.getElementById('kmWrap').className = s.km === null ? 'muted' : '';
      var det = PerfModel.points(grid, s, true), nod = PerfModel.points(grid, s, false);
      // table
      var rows = [];
      var levels = {};
      det.concat(nod).forEach(function (p) { levels[p.levels] = true; });
      Object.keys(levels).map(Number).sort().forEach(function (L) {
        var d = det.filter(function (p) { return p.levels === L; })[0];
        var n = nod.filter(function (p) { return p.levels === L; })[0];
        function cell(p) { return p ? PerfModel.fmtPct(p.err, p.set) + '% ' + PerfModel.intervalText(p) + '<br><span class="v">' + PerfModel.verdict(p) + '</span>' : '<span class="v">not run</span>'; }
        rows.push('<tr><td>' + L + '</td><td>' + cell(n) + '</td><td>' + (det.length ? cell(d) : '<span class="v">not run</span>') + '</td><td>' + (d ? d.kept.toFixed(2) : '') + '</td></tr>');
      });
      document.getElementById('perfTable').innerHTML = rows.join('');
      var cond = PerfModel.conditions(s);
      document.getElementById('perfConditions').textContent = 'Conditions for these points: ' + cond.join('; ') + '. Output error is the failure per output with the maximum-likelihood tree decoder; the interval is the 95% interval over simulated outputs.';
      if (typeof Plotly === 'undefined') {
        document.getElementById('perfChart').textContent = 'The plotting library did not load; the table below does not need it.';
        return;
      }
      var traces = [], labels = [], maxL = 1;
      [[nod, false, OI.vermillion, 'without detection'], [det, true, OI.blue, 'with detection on the top block<br>(kept outputs)']].forEach(function (a) {
        if (!a[0].length) { return; }
        var lastP = a[0][a[0].length - 1];
        maxL = Math.max(maxL, lastP.levels);
        labels.push({ x: lastP.levels + (a[1] ? 0.08 : -0.08), y: Math.log10(100 * lastP.err), text: a[3], color: a[2] });
        traces.push({
          x: a[0].map(function (p) { return p.levels + (a[1] ? 0.08 : -0.08); }),
          y: a[0].map(function (p) { return 100 * p.err; }),
          error_y: { type: 'data', symmetric: false, array: a[0].map(function (p) { return 100 * (p.hi - p.err); }), arrayminus: a[0].map(function (p) { return 100 * (p.err - p.lo); }), color: a[2], thickness: 1.2, width: 4 },
          text: a[0].map(function (p) { return hoverText(p, a[1]); }),
          name: a[3], type: 'scatter', mode: 'markers', hovertemplate: '%{text}<extra></extra>',
          marker: { color: a[2], size: 9 }
        });
      });
      var l = baseLayout('levels of the [[5,1,3]] tree', 'output error per pair (%)');
      l.yaxis.type = 'log'; l.yaxis.range = [Math.log10(0.005), Math.log10(100)];
      l.yaxis.tickvals = [0.01, 0.1, 1, 10, 100]; l.yaxis.ticktext = ['0.01', '0.1', '1', '10', '100'];
      // the axis ends at the deepest tree simulated at this setting
      l.xaxis.range = [0.5, maxL + 0.5]; l.xaxis.tickvals = [1, 2, 3, 4, 5, 6].filter(function (v) { return v <= maxL; });
      l.margin.r = 230;
      l.shapes = [{ type: 'line', xref: 'paper', x0: 0, x1: 1, yref: 'y', y0: 1, y1: 1, line: { color: OI.grey, width: 1.2, dash: 'dash' } }];
      l.annotations = [{ xref: 'paper', x: 0.01, xanchor: 'left', yref: 'y', y: 0, yanchor: 'bottom', text: '1% per pair', showarrow: false, font: { size: 12, color: '#4a4a4a' } }];
      directLabels(l, labels.map(function (b) { return Object.assign(b, { xshift: 14 }); }));
      Plotly.react('perfChart', traces, l, PLOT_CONFIG);
    }
    render();
  })();
}
