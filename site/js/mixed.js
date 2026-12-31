/* Rates and thresholds for mixed loss and Pauli noise.
   Closed forms: hashing (1 - q)(1 - H(p)) - q, so its zero is q = (1 - H)/(2 - H);
   zero rate above k(p): depolarizing (1 - 4f)/(2(1 - 2f)), dephasing (1 - 2r)/(2(1 - r)), independent flips by bisection (data);
   positive capacity below q_A = 1 - 1/(2 S_max): depolarizing 1 - 1/(2 lambda^2) with lambda = 1 - 4f/3, independent flips
   1 - 1/(2(1 - 2r)^2), dephasing g(r) = (1 - 2r)^2 / (1 + (1 - 2r)^2).
   The upper bound U(q, p), the stated rates and the code points come from the computed tables (window.MIXED_NOISE). */
var MixedModel = (function () {
  function log2(x) { return Math.log(x) / Math.LN2; }
  function dist(family, r) {
    if (family === 'depolarizing') { return [1 - r, r / 3, r / 3, r / 3]; }
    if (family === 'indepXZ') { return [(1 - r) * (1 - r), r * (1 - r), r * r, r * (1 - r)]; }
    return [1 - r, 0, 0, r];
  }
  function H(p) { return p.reduce(function (s, x) { return x > 0 ? s - x * log2(x) : s; }, 0); }
  function hashing(q, family, r) { return (1 - q) * (1 - H(dist(family, r))) - q; }
  function hashZero(family, r) { var h = H(dist(family, r)); return h >= 1 ? 0 : (1 - h) / (2 - h); }
  function kClosed(family, r) {
    if (family === 'depolarizing') { return r >= 0.25 ? 0 : (1 - 4 * r) / (2 * (1 - 2 * r)); }
    if (family === 'dephasing') { return (1 - 2 * r) / (2 * (1 - r)); }
    return null;   // independent flips: bisection with the two-qubit test (data)
  }
  function qA(family, r) {
    var l;
    if (family === 'depolarizing') { l = 1 - 4 * r / 3; return Math.max(0, 1 - 1 / (2 * l * l)); }
    if (family === 'indepXZ') { l = 1 - 2 * r; return Math.max(0, 1 - 1 / (2 * l * l)); }
    l = (1 - 2 * r) * (1 - 2 * r); return l / (1 + l);
  }
  return { dist: dist, H: H, hashing: hashing, hashZero: hashZero, kClosed: kClosed, qA: qA };
})();

if (typeof document !== 'undefined') {
  (function () {
    var D = window.MIXED_NOISE;
    var famSel = document.getElementById('mxFam'), rS = document.getElementById('mxRate');
    var NAMES = { depolarizing: 'depolarizing', indepXZ: 'independent X and Z flips', dephasing: 'dephasing' };
    var SYM = { depolarizing: 'f', indepXZ: 'r', dephasing: 'r' };
    function rows() { return D.surface[famSel.value]; }
    function cur() { return rows()[Number(rS.value)]; }
    function pct(r) { return Number((100 * r).toPrecision(3)) + '%'; }
    function f4(v) { return v.toFixed(4); }
    function set(id, t) { document.getElementById(id).textContent = t; }

    function render() {
      var fam = famSel.value, s = cur(), r = s.rate;
      var k = MixedModel.kClosed(fam, r); if (k === null) { k = s.k; }
      var qa = MixedModel.qA(fam, r), hz = MixedModel.hashZero(fam, r);
      // where no code does better the stated rate is the hashing rate (by = 'hashing' in the data)
      var by = fam === 'dephasing' ? 'biased input' : s.by;
      set('mxRateOut', SYM[fam] + ' = ' + pct(r));
      rS.setAttribute('aria-valuetext', pct(r));
      set('mxHz', f4(hz)); set('mxLow', f4(fam === 'dephasing' ? qa : s.q_low)); set('mxLowSub', 'largest loss with a stated positive rate (' + by + ')');
      set('mxQa', f4(qa)); set('mxK', f4(k));
      set('mxBand', 'Open band between positive capacity and zero rate: ' + f4(Math.max(0, k - qa)) + ' in q (it was ' + f4(Math.max(0, k - s.q_low)) +
        ' between the stated rates and the zero line before the composed test).');
      var hasCodes = D.codes.some(function (c) { return c.family === fam && Math.abs(c.rate - r) < 1e-12; });
      document.getElementById('mxBand').textContent += hasCodes ? '' : ' No code points at this rate: our codes were decoded at no Pauli noise and at 0.1%, 0.3%, 1%, 2% and 3% only.';
      draw(fam, s, k, qa);
    }

    function draw(fam, s, k, qa) {
      if (typeof Plotly === 'undefined') {
        document.getElementById('mxRateChart').textContent = 'The plotting library did not load; the numbers above do not need it.';
        return;
      }
      var r = s.rate, cv = D.curves[fam][String(r)];
      var qs = [], hs = [];
      for (var i = 0; i <= 500; i++) { var q = i / 1000; qs.push(q); hs.push(Math.max(0, MixedModel.hashing(q, fam, r))); }
      var tr = [];
      tr.push({ x: [0, 0.5], y: [1, 0], mode: 'lines', line: { color: OI.grey, width: 1.2 },
        hovertemplate: 'q = %{x:.2f}: 1 \u2212 2q = %{y:.3f}<extra></extra>' });
      tr.push({ x: cv.q, y: cv.U, mode: 'lines', line: { color: OI.orange, width: 2.4 },
        hovertemplate: 'q = %{x:.2f}: U = %{y:.4f}<extra></extra>' });
      tr.push({ x: qs, y: hs, mode: 'lines', line: { color: OI.blue, width: 2.4 },
        hovertemplate: 'q = %{x:.3f}: hashing %{y:.4f}<extra></extra>' });
      var codes = D.codes.filter(function (c) { return c.family === fam && Math.abs(c.rate - r) < 1e-12; });
      codes.forEach(function (c) {
        var errx = c.lo !== null ? { type: 'data', symmetric: false, array: [c.hi - c.q1], arrayminus: [c.q1 - c.lo], color: OI.black, thickness: 1.5, width: 4 } : undefined;
        tr.push({ x: [c.q1], y: [c.code_rate], mode: 'markers+text', marker: { color: OI.black, size: 9 }, error_x: errx, showlegend: false,
          text: [c.code === 'diagram stream' ? 'diagram stream (1/30)' : '[[5,1,3]] (1/5)'], textposition: 'top right', textfont: { size: 12, color: '#1a1a1a' },
          hovertemplate: c.code + ', rate ' + (c.code === 'diagram stream' ? '1/30' : '1/5') + '<br>1% error per output at q = ' + c.q1.toFixed(c.q1 < 0.01 ? 4 : 3) +
            (c.lo !== null ? ' (' + c.lo.toFixed(3) + ' to ' + c.hi.toFixed(3) + ')' : ', computed without sampling') + '<br>U there ' + c.U_at.toFixed(3) + ', code rate / U ' + c.frac_U.toFixed(3) + '<extra></extra>' });
      });
      var l = baseLayout('loss of Bob\'s photons, q (flagged)', 'output pairs per loaded pair');
      l.xaxis.range = [0, 0.52]; l.yaxis.range = [0, 1.02];
      l.shapes = [
        { type: 'line', xref: 'x', yref: 'paper', x0: qa, x1: qa, y0: 0, y1: 1, line: { color: OI.purple, width: 2, dash: 'dash' } },
        { type: 'line', xref: 'x', yref: 'paper', x0: k, x1: k, y0: 0, y1: 1, line: { color: OI.vermillion, width: 2 } }
      ];
      l.showlegend = false;
      l.margin.t = 54;
      function lineAt(xs, ys, x) { var i = xs.findIndex(function (v) { return v >= x - 1e-12; }); return i < 0 ? null : ys[i]; }
      var uL = lineAt(cv.q, cv.U, 0.3), hL = Math.max(0, MixedModel.hashing(0.1, fam, r));
      l.annotations = [
        // direct labels: the two vertical lines in two rows above the plot, the curves next to their lines
        { xref: 'x', yref: 'paper', x: k, y: 1, yanchor: 'bottom', yshift: 20, xanchor: k > 0.15 ? 'right' : 'left', text: 'k(p) = ' + k.toFixed(4) + ': zero rate above',
          showarrow: false, font: { size: 12, color: labelColour(OI.vermillion) } },
        { xref: 'x', yref: 'paper', x: qa, y: 1, yanchor: 'bottom', yshift: 2, xanchor: qa > 0.15 ? 'right' : 'left', text: 'q<sub>A</sub> = ' + qa.toFixed(4) + ': positive capacity below',
          showarrow: false, font: { size: 12, color: labelColour(OI.purple) } },
        { xref: 'x', yref: 'y', x: 0.13, y: 0.74, xanchor: 'left', yanchor: 'bottom', yshift: 4, text: '1 \u2212 2q, bound for any Pauli noise', showarrow: false,
          font: { size: 12, color: '#4a4a4a' } }
      ];
      if (uL !== null && uL > 0.02) {
        l.annotations.push({ xref: 'x', yref: 'y', x: 0.3, y: uL, xanchor: 'left', yanchor: 'bottom', yshift: 3, text: 'upper bound U', showarrow: false, font: { size: 12, color: labelColour(OI.orange) } });
      }
      if (hL > 0.04) {
        l.annotations.push({ xref: 'x', yref: 'y', x: 0.1, y: hL, xanchor: 'right', yanchor: 'top', yshift: -4, text: 'hashing rate (achievable)', showarrow: false, font: { size: 12, color: labelColour(OI.blue) } });
      }

      Plotly.react('mxRateChart', tr, l, PLOT_CONFIG);

      // thresholds as a function of the Pauli rate
      var rs = rows().map(function (x) { return x.rate; });
      var kk = rows().map(function (x) { var v = MixedModel.kClosed(fam, x.rate); return v === null ? x.k : v; });
      var aa = rows().map(function (x) { return MixedModel.qA(fam, x.rate); });
      var ll = rows().map(function (x) { return x.q_low; });
      var hh = rows().map(function (x) { return x.hash_zero; });
      var t2 = [
        { x: rs, y: ll, mode: 'lines', line: { color: 'rgba(0,158,115,0.45)', width: 8 }, name: 'largest loss with a stated positive rate', lc: OI.green },
        { x: rs, y: kk, mode: 'lines', line: { color: OI.vermillion, width: 2.4 }, name: 'k(p): zero rate above', lc: OI.vermillion },
        { x: rs, y: aa, mode: 'lines', line: { color: OI.purple, width: 2.4, dash: 'dash' }, name: 'q<sub>A</sub>: positive capacity below', lc: OI.purple },
        { x: rs, y: hh, mode: 'lines', line: { color: OI.blue, width: 2.6, dash: 'dot' }, name: fam === 'dephasing' ? 'hashing zero' : 'hashing zero (on the green line)', lc: OI.blue }
      ];
      t2.forEach(function (t) { t.hovertemplate = t.name + '<br>' + SYM[fam] + ' = %{x}: q = %{y:.4f}<extra></extra>'; });
      var l2 = baseLayout('Pauli rate on arrived pairs, ' + SYM[fam] + (fam === 'indepXZ' ? ' for each flip' : ''), 'loss q');
      l2.xaxis.type = 'log'; l2.xaxis.range = [-3.05, Math.log10(0.21)];
      l2.xaxis.tickvals = [0.001, 0.003, 0.01, 0.03, 0.1, 0.2]; l2.xaxis.ticktext = ['0.1%', '0.3%', '1%', '3%', '10%', '20%'];
      l2.yaxis.range = [0, 0.52];
      l2.shapes = [{ type: 'line', xref: 'x', yref: 'paper', x0: r, x1: r, y0: 0, y1: 1, line: { color: OI.grey, width: 1, dash: 'dot' } }];
      l2.margin.r = 290;
      // direct labels at the right end of each line (log axis: x in log10)
      directLabels(l2, t2.map(function (t) { return { x: Math.log10(rs[rs.length - 1]), y: t.y[t.y.length - 1], text: t.name, color: t.lc }; }));
      t2.forEach(function (t) { delete t.lc; });
      Plotly.react('mxThrChart', t2, l2, PLOT_CONFIG);
    }

    function fillRates() {
      rS.max = String(rows().length - 1);
      var idx = rows().findIndex(function (x) { return Math.abs(x.rate - 0.03) < 1e-12; });
      rS.value = String(idx);
    }
    famSel.addEventListener('change', function () { var keep = cur().rate; rS.max = String(rows().length - 1);
      var i = rows().findIndex(function (x) { return Math.abs(x.rate - keep) < 1e-12; }); rS.value = String(i < 0 ? 0 : i); render(); });
    rS.addEventListener('input', render);
    fillRates();
    render();
  })();
}
