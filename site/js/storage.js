/* Storage requirement calculator.
   Model: chained multipass cells as designed by Shiina et al.: 6,678 reflections per cell, 46 us per cell at 2.033 m spacing,
   cell time in proportion to the spacing; the hold 2 x distance x 1.5 / c needs k = ceil(hold / cell time) whole cells;
   total loss over the hold = k (6,678 r + s) + 0.1036 dB (1% in/out coupling once and a 0.06 dB output switch),
   r = mirror loss per reflection and s = loss per joint, both in dB. */
var StorageModel = (function () {
  var M = 6678, T0 = 46e-6, D0 = 2.033, N_FIBER = 1.5, C_KM_S = 299792.458;
  function log10(v) { return Math.log(v) / Math.LN10; }
  var C_FIX = -10 * log10(0.99) + 0.06;
  var L30 = 10 * log10(1 / 0.7);
  var L50 = 10 * log10(2);
  function holdS(xKm) { return 2 * xKm * N_FIBER / C_KM_S; }
  function cellTime(d) { return T0 * d / D0; }
  function nCells(tau, d) { return Math.ceil(tau / cellTime(d) - 1e-9); }
  function dbOfPpm(ppm) { return -10 * log10(1 - ppm * 1e-6); }
  function dbOfPct(pct) { return -10 * log10(1 - pct / 100); }
  function ppmOfDb(x) { return (1 - Math.pow(10, -x / 10)) * 1e6; }
  function pctOfDb(x) { return (1 - Math.pow(10, -x / 10)) * 100; }
  function geometry(xKm, d) {
    var tau = holdS(xKm), k = nCells(tau, d);
    return { tau: tau, cells: k, reflections: k * M, cellTime: cellTime(d) };
  }
  function totalDb(xKm, d, ppm, jointPct) {
    var g = geometry(xKm, d);
    var mir = g.reflections * dbOfPpm(ppm), joi = g.cells * dbOfPct(jointPct);
    return { total: mir + joi + C_FIX, mirrors: mir, joints: joi, fixed: C_FIX, cells: g.cells, reflections: g.reflections, tau: g.tau };
  }
  /* largest mirror loss (ppm) for an allowed total L (dB) over k cells at a joint loss (%); null if nothing is left */
  function rMax(L, k, jointPct) {
    var x = (L - C_FIX - k * dbOfPct(jointPct)) / (k * M);
    return x >= 0 ? ppmOfDb(x) : null;
  }
  /* largest joint loss (%) for an allowed total L (dB) over k cells at a mirror loss (ppm); null if nothing is left */
  function sMax(L, k, ppm) {
    var x = (L - C_FIX - k * M * dbOfPpm(ppm)) / k;
    return x >= 0 ? pctOfDb(x) : null;
  }
  return { M: M, T0: T0, D0: D0, C_FIX: C_FIX, L30: L30, L50: L50, holdS: holdS, cellTime: cellTime, nCells: nCells,
    dbOfPpm: dbOfPpm, dbOfPct: dbOfPct, ppmOfDb: ppmOfDb, pctOfDb: pctOfDb, geometry: geometry, totalDb: totalDb,
    rMax: rMax, sMax: sMax };
})();

/* Display rounding: below 0.1 one significant figure, below 11 two decimals, otherwise three significant figures. */
function stFmt(v) {
  if (v === null || v === undefined) { return null; }
  if (v === 0) { return '0'; }
  if (v < 0.1) { return Number(v.toPrecision(1)).toString(); }
  if (v < 11) { return v.toFixed(2); }
  return Number(v.toPrecision(3)).toString();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { StorageModel: StorageModel, stFmt: stFmt };
}

if (typeof document !== 'undefined') {
  (function () {
    var S = StorageModel;
    var T = window.STORAGE_TARGETS;
    var COL = { line: '#0072B2', budget30: '#009E73', oneway50: '#CC79A7', target10: '#D55E00', ref: '#7a7a7a', now: '#000000' };
    var DASH = { budget30: 'solid', oneway50: 'dash', target10: 'dashdot' };
    var JL = 'assuming each cell holds about 6,678 reflections, as in the Shiina et al. design; cells at other spacings may differ';
    var REFS = [
      { ppm: 1.6, short: 'Rempe et al., 1.6 ppm', long: '1.6 ppm, lowest mirror loss we have found reported (Rempe et al. 1992, 852 nm, 4 mm cavity)' },
      { ppm: 8.17, short: 'Shiina et al. design, 8.17 ppm', long: '8.17 ppm, value assumed in the Shiina et al. design (LIGO end mirrors, 1064 nm)' },
      { ppm: 120, short: 'Guo et al., 120 ppm', long: '120 ppm, multipass cell built by Guo et al. (562.7 nm, in air, 378 reflections)' }
    ];
    var SPACINGS = T.spacings_m;
    var state = { x: 171, di: SPACINGS.indexOf(2.033), ppm: 1.6, joint: 0 };

    function $(id) { return document.getElementById(id); }
    function fmtDb(v) { return v < 10 ? v.toFixed(2) : Number(v.toPrecision(3)).toString(); }
    function fmtPct(v) { return v >= 99.95 ? 'more than 99.9' : stFmt(v); }
    function fmtInt(v) { return Math.round(v).toLocaleString('en-US'); }
    function fmtD(d) { return d === 2.033 ? 'the designed 2.033 m' : d + ' m'; }

    /* 10 times target at (distance, spacing): from the computed points only */
    function target10(x, d) {
      var i, p;
      if (d === 2.033) {
        for (i = 0; i < T.designed.length; i++) { p = T.designed[i]; if (p.x_km === x) { return { known: true, L: p.L_db }; } }
      }
      for (i = 0; i < T.grid.length; i++) { p = T.grid[i]; if (p.x_km === x && p.d_m === d) { return { known: true, L: p.L_db }; } }
      return { known: false, L: null };
    }
    function targetPoints(d) {
      var src = d === 2.033 ? T.designed : T.grid.filter(function (p) { return p.d_m === d; });
      return src.filter(function (p) { return p.L_db !== null; });
    }

    function readControls() {
      state.x = Number($('stX').value);
      state.di = Number($('stD').value);
      state.joint = Number($('stJ').value);
    }

    function lineRow(name, L, g) {
      var meets = state.cur.total <= L;
      var r = S.rMax(L, g.cells, state.joint), s = S.sMax(L, g.cells, state.ppm);
      return '<tr><th scope="row">' + name + '</th><td>' + fmtDb(L) + ' dB</td><td>' + (meets ? 'met' : 'not met') + '</td><td>' +
        (r === null ? 'nothing left for the mirrors' : stFmt(r) + ' ppm') + '</td><td>' +
        (s === null ? 'no joint loss allowed' : (s < 0.01 ? 'under 0.01%' : s.toPrecision(2) + '%')) + '</td></tr>';
    }

    function readout() {
      var d = SPACINGS[state.di];
      var cur = S.totalDb(state.x, d, state.ppm, state.joint);
      state.cur = cur;
      var g = { cells: cur.cells };
      var cellUs = S.cellTime(d) * 1e6;
      var html = '<p>Hold at ' + state.x + ' km: <strong>' + (cur.tau * 1e3).toFixed(3) + ' ms</strong> (2 × distance × 1.5 / c). ' +
        'At ' + fmtD(d) + ' spacing a cell takes ' + stFmt(cellUs) + ' µs, so the hold needs <strong>' +
        cur.cells + ' cells</strong>, ' + fmtInt(cur.reflections) + ' reflections.</p>' +
        '<p>Total loss over the hold: <strong>' + fmtDb(cur.total) + ' dB</strong>, so ' + fmtPct(S.pctOfDb(cur.total)) +
        '% of photons are lost (mirrors ' + fmtDb(cur.mirrors) + ' dB, joints ' + fmtDb(cur.joints) + ' dB, coupling and switch 0.10 dB).</p>';
      var tg = target10(state.x, d);
      var rows = lineRow('30% over the hold', S.L30, g) + lineRow('One-way 50% line', S.L50, g);
      if (tg.known && tg.L !== null) {
        rows += lineRow('10 times fewer memories than ZALM', tg.L, g);
      }
      html += '<table class="st-table"><thead><tr><th scope="col">Condition</th><th scope="col">Allowed total</th><th scope="col">With these settings</th>' +
        '<th scope="col">Largest mirror loss at ' + stFmt(state.joint) + '% per joint</th><th scope="col">Largest joint loss at ' + stFmt(state.ppm) + ' ppm</th></tr></thead><tbody>' +
        rows + '</tbody></table>';
      var notes = [];
      if (!tg.known) {
        notes.push('The 10 times target was not computed at ' + state.x + ' km and ' + d + ' m; the second chart marks the computed distances where it is reached.');
      } else if (tg.L === null) {
        notes.push('At ' + state.x + ' km and ' + d + ' m the 10 times target is not reached at any loss.');
      }
      notes.push('Joint loss values, and every value at a nonzero joint loss, hold ' + JL + '.');
      if (d > 2.033) { notes.push('Spacings above 2.033 m assume mirrors large enough for the larger spots.'); }
      html += '<p class="conditions">' + notes.join(' ') + '</p>';
      $('stReadout').innerHTML = html;
    }

    /* threshold line: Okabe and Ito colour plus its own line style; label in dark text next to the line */
    function hLine(y, key, text, right, below, xpos) {
      return {
        shape: { type: 'line', xref: 'paper', x0: 0, x1: 1, yref: 'y', y0: y, y1: y, line: { color: COL[key], width: 2, dash: DASH[key] } },
        ann: { xref: 'paper', x: xpos !== undefined ? xpos : (right ? 0.995 : 0.005), xanchor: xpos !== undefined ? 'center' : (right ? 'right' : 'left'),
          yref: 'y', y: Math.log(y) / Math.LN10, yanchor: below ? 'top' : 'bottom', text: text, showarrow: false,
          font: { size: 12.5, color: '#1a1a1a' } }
      };
    }

    function layout(xTitle, yTitle, xType, xRange, yRange) {
      return {
        font: { family: '"Helvetica Neue", Helvetica, Arial, sans-serif', size: 14, color: '#1a1a1a' },
        margin: { l: 72, r: 24, t: 40, b: 60 }, paper_bgcolor: '#ffffff', plot_bgcolor: '#ffffff', showlegend: false,
        hovermode: 'closest', hoverlabel: { bgcolor: '#ffffff', bordercolor: '#7a7a7a', font: { size: 13 }, align: 'left' },
        xaxis: { title: { text: xTitle }, type: xType, range: xRange, showgrid: false, zeroline: false, showline: true, linecolor: '#1a1a1a', ticks: 'outside' },
        yaxis: { title: { text: yTitle }, type: 'log', range: yRange, showgrid: false, zeroline: false, showline: true, linecolor: '#1a1a1a', ticks: 'outside',
          tickvals: [0.1, 0.3, 1, 3, 10, 30, 100, 300, 1000], ticktext: ['0.1', '0.3', '1', '3', '10', '30', '100', '300', '1000'] },
        shapes: [], annotations: []
      };
    }

    function chartMirror() {
      var d = SPACINGS[state.di];
      var xs = [], ys = [], i, v;
      for (i = 0; i <= 200; i++) {
        v = Math.pow(10, -1 + (1 + Math.log(300) / Math.LN10) * i / 200);
        xs.push(v); ys.push(S.totalDb(state.x, d, v, state.joint).total);
      }
      var top = Math.log(Math.max(10, ys[ys.length - 1]) * 1.6) / Math.LN10;
      var lay = layout('Mirror loss per reflection (ppm)', 'Total loss over the hold (dB)', 'log', [-1, Math.log(300) / Math.LN10], [-1.2, top]);
      lay.xaxis.tickvals = [0.1, 0.3, 1, 3, 10, 30, 100, 300];
      lay.xaxis.ticktext = ['0.1', '0.3', '1', '3', '10', '30', '100', '300'];
      var lines = [hLine(S.L30, 'budget30', '30% over the hold, 1.55 dB', false, true), hLine(S.L50, 'oneway50', 'one-way 50% line, 3.01 dB', false, false)];
      var tg = target10(state.x, d);
      if (tg.known && tg.L !== null) {
        lines.push(hLine(tg.L, 'target10', '10 times fewer memories than ZALM at ' + state.x + ' km, ' + fmtDb(tg.L) + ' dB', false, false, 0.47));
      }
      lines.forEach(function (l) { lay.shapes.push(l.shape); lay.annotations.push(l.ann); });
      REFS.forEach(function (r, j) {
        lay.shapes.push({ type: 'line', xref: 'x', x0: r.ppm, x1: r.ppm, yref: 'paper', y0: 0, y1: 1, line: { color: COL.ref, width: 1.2, dash: 'dot' } });
        lay.annotations.push({ xref: 'x', x: Math.log(r.ppm) / Math.LN10, yref: 'paper', y: 1.0, yanchor: 'bottom', xanchor: j === 2 ? 'right' : 'center',
          yshift: j === 1 ? 14 : 0, text: r.short, showarrow: false, font: { size: 12, color: '#4a4a4a' }, hovertext: r.long });
      });
      var cur = state.cur;
      var traces = [
        { x: xs, y: ys, mode: 'lines', line: { color: COL.line, width: 2.2 }, hovertemplate: '%{x:.3g} ppm: %{y:.3g} dB over the hold<extra></extra>' },
        { x: [state.ppm], y: [cur.total], mode: 'markers', marker: { color: COL.now, size: 10 },
          hovertemplate: 'current setting: ' + stFmt(state.ppm) + ' ppm, ' + fmtDb(cur.total) + ' dB<extra></extra>' }
      ];
      Plotly.react('stMirror', traces, lay, { displayModeBar: false, responsive: true });
    }

    function chartDistance() {
      var d = SPACINGS[state.di];
      var xs = [], ys = [], x;
      for (x = 50; x <= 300; x++) { xs.push(x); ys.push(S.totalDb(x, d, state.ppm, state.joint).total); }
      var top = Math.log(Math.max(10, ys[ys.length - 1]) * 1.6) / Math.LN10;
      var lay = layout('Distance (km)', 'Total loss over the hold (dB)', 'linear', [45, 305], [-1.2, top]);
      lay.margin.t = 16;
      [hLine(S.L30, 'budget30', '30% over the hold, 1.55 dB', true, false), hLine(S.L50, 'oneway50', 'one-way 50% line, 3.01 dB', true, false)].forEach(function (l) {
        lay.shapes.push(l.shape); lay.annotations.push(l.ann);
      });
      var pts = targetPoints(d);
      var traces = [
        { x: xs, y: ys, mode: 'lines', line: { color: COL.line, width: 2.2, shape: 'hv' },
          hovertemplate: '%{x} km: %{y:.3g} dB over the hold at ' + stFmt(state.ppm) + ' ppm, ' + stFmt(state.joint) + '% per joint<extra></extra>' },
        { x: pts.map(function (p) { return p.x_km; }), y: pts.map(function (p) { return p.L_db; }), mode: 'markers',
          marker: { color: COL.target10, size: 9, symbol: 'circle' },
          hovertemplate: '10 times fewer memories than ZALM: at most %{y:.2f} dB over the hold at %{x} km, ' + d + ' m spacing<extra></extra>' },
        { x: [state.x], y: [state.cur.total], mode: 'markers', marker: { color: COL.now, size: 10 },
          hovertemplate: 'current setting: %{x} km, %{y:.3g} dB<extra></extra>' }
      ];
      if (pts.length) {
        var last = pts[pts.length - 1];
        lay.annotations.push({ x: last.x_km, y: Math.log(last.L_db) / Math.LN10, xanchor: 'left', yanchor: 'middle', xshift: 8,
          text: '10 times fewer memories than ZALM', showarrow: false, font: { size: 12.5, color: COL.target10 } });
      }
      Plotly.react('stDistance', traces, lay, { displayModeBar: false, responsive: true });
    }

    function syncLabels() {
      var d = SPACINGS[state.di];
      $('stXv').textContent = state.x + ' km';
      $('stDv').textContent = (d === 2.033 ? '2.033 m (designed)' : d + ' m');
      $('stPv').textContent = stFmt(state.ppm) + ' ppm';
      $('stJv').textContent = stFmt(state.joint) + '% per joint';
      $('stP').value = (Math.log(state.ppm) / Math.LN10).toFixed(3);
    }

    function update() {
      syncLabels();
      readout();
      chartMirror();
      chartDistance();
    }

    function init() {
      if (typeof Plotly === 'undefined') {
        $('stReadout').textContent = 'The plotting library did not load; the calculator needs it.';
        return;
      }
      var dEl = $('stD');
      dEl.max = SPACINGS.length - 1;
      dEl.value = state.di;
      $('stX').value = state.x;
      $('stJ').value = state.joint;
      ['stX', 'stD', 'stJ'].forEach(function (id) {
        $(id).addEventListener('input', function () { readControls(); update(); });
      });
      $('stP').addEventListener('input', function () {
        state.ppm = Number(Math.pow(10, Number($('stP').value)).toPrecision(3));
        update();
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-ppm]'), function (b) {
        b.addEventListener('click', function () { state.ppm = Number(b.getAttribute('data-ppm')); update(); });
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-joint]'), function (b) {
        b.addEventListener('click', function () { state.joint = Number(b.getAttribute('data-joint')); $('stJ').value = state.joint; update(); });
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-km]'), function (b) {
        b.addEventListener('click', function () { state.x = Number(b.getAttribute('data-km')); $('stX').value = state.x; update(); });
      });
      if (window.location.hash.length > 1) {   /* for example #x=100&d=2.033&ppm=1.6&j=1 */
        window.location.hash.slice(1).split('&').forEach(function (kv) {
          var p = kv.split('='), v = Number(p[1]);
          if (p[0] === 'x' && v >= 50 && v <= 300) { state.x = Math.round(v); $('stX').value = state.x; }
          if (p[0] === 'd' && SPACINGS.indexOf(v) >= 0) { state.di = SPACINGS.indexOf(v); dEl.value = state.di; }
          if (p[0] === 'ppm' && v >= 0.1 && v <= 300) { state.ppm = v; }
          if (p[0] === 'j' && v >= 0 && v <= 3) { state.joint = v; $('stJ').value = v; }
        });
      }
      update();
    }
    init();
  })();
}
