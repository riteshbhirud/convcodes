/* Memory wall. Bound from the theorem in our model, at output error 1% (1 - 2c = 0.8067):
   M_A >= (w / 2) [0.8067 R_out - r (1 - 2q)]+, so with x = R_out / r and y = M_A / (r w): y >= (1/2)[0.8067 x - (1 - 2q)]+.
   Rates above x = 1 - q are out of reach in the model. Data: window.MEMWALL_POINTS (data/memwall_points.js). */
var MemwallModel = (function () {
  var K = 0.8067;
  function threshold(q) { return (1 - 2 * q) / K; }          // largest x with no memory that grows with w
  function boundY(x, q) { return 0.5 * Math.max(0, K * x - (1 - 2 * q)); }
  function boundM(x, q, rw) { return rw * boundY(x, q); }    // in qubits, at r w pairs per round trip
  function xMax(q) { return 1 - q; }
  function topY(q) { return boundY(xMax(q), q); }            // least y at the top rate the model allows
  function wallVisible(q) { return threshold(q) < xMax(q); }
  function slope() { return K / 2; }                         // memory per extra output per second, in units of w
  function curve(q, n) {
    var x0 = threshold(q), x1 = xMax(q), xs = [], ys = [];
    if (!(x0 < x1)) { return { x: xs, y: ys }; }
    for (var i = 1; i <= n; i++) {
      var x = x0 * Math.pow(x1 / x0, i / n);
      xs.push(x); ys.push(boundY(x, q));
    }
    return { x: xs, y: ys };
  }
  function sig(v, n) { return Number(v.toPrecision(n)).toString(); }
  return { K: K, threshold: threshold, boundY: boundY, boundM: boundM, xMax: xMax, topY: topY, wallVisible: wallVisible, slope: slope, curve: curve, sig: sig };
})();

if (typeof document !== 'undefined') {
  (function () {
    var pts = window.MEMWALL_POINTS;
    var qS = document.getElementById('qSlider'), rwS = document.getElementById('rwSlider'), kmSel = document.getElementById('mwKm');
    var POINT_Q = [0, 0.05, 0.1, 0.15];

    function q() { return Number(qS.value) / 100; }
    function rw() { return Math.round(Math.pow(10, Number(rwS.value) / 10)); }
    function fmtInt(v) { return Math.round(v).toLocaleString('en-US'); }
    function joinAnd(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }

    function render() {
      var Q = q(), RW = rw(), km = Number(kmSel.value);
      var thr = MemwallModel.threshold(Q), top = MemwallModel.xMax(Q);
      document.getElementById('qOut').textContent = Q.toFixed(2);
      document.getElementById('rwOut').textContent = fmtInt(RW);
      qS.setAttribute('aria-valuetext', Q.toFixed(2));
      rwS.setAttribute('aria-valuetext', fmtInt(RW) + ' pairs per round trip');
      document.getElementById('mwThr').textContent = (thr >= 0.5 ? thr.toFixed(2) : MemwallModel.sig(thr, 3));
      document.getElementById('mwThrSub').textContent = thr >= top
        ? 'outputs per heralded pair, (1 \u2212 2q)/0.8067; above the top rate of the model (x = ' + MemwallModel.sig(top, 2) + '), so no reachable rate needs memory that grows with w'
        : 'outputs per heralded pair, (1 \u2212 2q)/0.8067; below this memory need not grow with w';
      var topM = MemwallModel.boundM(top, Q, RW);
      document.getElementById('mwTop').textContent = MemwallModel.wallVisible(Q) ? (topM < 10 ? MemwallModel.sig(topM, 2) : fmtInt(topM)) : '0';
      document.getElementById('mwTopSub').textContent = MemwallModel.wallVisible(Q)
        ? 'qubits: in every protocol in the model, Alice\'s long-run mean memory is at least this at the top rate of the model, x = ' + MemwallModel.sig(top, 2) + ', with r w = ' + fmtInt(RW)
        : 'no lower bound above zero at this q';
      document.getElementById('mwFlag').textContent = fmtInt(RW);
      document.getElementById('mwFlagSub').textContent = 'qubits Alice holds if Bob announces which pairs arrived and she keeps those (she holds every pair for w), r w; one protocol, not a bound';

      var onGrid = POINT_Q.some(function (v) { return Math.abs(v - Q) < 1e-9; });
      var sel = pts.filter(function (p) { return p.km === km && Math.abs(p.q - Q) < 1e-9; });
      document.getElementById('mwPointNote').textContent = onGrid
        ? 'Points: our schemes at ' + km + ' km with delay-line loss ' + Q.toFixed(2) + '; the points that reach 1% there are the trees with ' + joinAnd(sel.map(function (p) { return String(p.levels); })) + ' levels and confirmation at the same output rates.'
        : 'Our schemes were run only at q = 0, 0.05, 0.10 and 0.15; move q to one of these to show them.';

      if (typeof Plotly === 'undefined') {
        document.getElementById('mwChart').textContent = 'The plotting library did not load; the numbers above do not need it.';
        return;
      }
      var X0 = 1e-4, Y0 = 1e-4, Y1 = 100;
      var traces = [];
      var edge = Math.min(thr, top);
      traces.push({ x: [X0, edge, edge, X0], y: [Y0, Y0, Y1, Y1], fill: 'toself', mode: 'none', fillcolor: 'rgba(0,158,115,0.10)',
        name: 'memory need not grow with w', hoverinfo: 'skip' });
      if (thr < top) {
        traces.push({ x: [thr, top, top, thr], y: [Y0, Y0, Y1, Y1], fill: 'toself', mode: 'none', fillcolor: 'rgba(204,121,167,0.20)',
          name: 'memory must grow with w', hoverinfo: 'skip' });
        var c = MemwallModel.curve(Q, 120);
        traces.push({ x: c.x, y: c.y, mode: 'lines', line: { color: OI.black, width: 2 }, name: 'lower bound on Alice\'s memory (the wall)',
          text: c.x.map(function (x, i) { return 'q = ' + Q.toFixed(2) + ', x = ' + MemwallModel.sig(x, 3) + '<br>lower bound y = ' + MemwallModel.sig(c.y[i], 2) + ', that is ' + MemwallModel.sig(c.y[i] * RW, 3) + ' qubits at r w = ' + fmtInt(RW); }),
          hovertemplate: '%{text}<extra></extra>' });
      }
      traces.push({ x: [X0, top], y: [1, 1], mode: 'lines', line: { color: OI.grey, width: 1.5 }, name: 'Bob announces survivors, M = r w (one protocol)', hoverinfo: 'skip' });
      if (onGrid && sel.length) {
        var grp = [['tree', OI.blue, 'our [[5,1,3]] trees with detection'], ['conf', OI.orange, 'confirmation plus pumping']];
        grp.forEach(function (g) {
          var bx = [], by = [];
          sel.forEach(function (p) { bx.push(p[g[0] + '_x'], p[g[0] + '_x'], null); by.push(p[g[0] + '_low'], p[g[0] + '_high'], null); });
          traces.push({ x: bx, y: by, mode: 'lines', line: { color: g[1], width: 1.2 }, showlegend: false, hoverinfo: 'skip' });
          traces.push({ x: sel.map(function (p) { return p[g[0] + '_x']; }), y: sel.map(function (p) { return p[g[0] + '_low']; }),
            mode: 'markers', marker: { symbol: 'line-ew-open', size: 10, color: g[1], line: { width: 2, color: g[1] } }, showlegend: false, hoverinfo: 'skip' });
          traces.push({ x: sel.map(function (p) { return p[g[0] + '_x']; }), y: sel.map(function (p) { return p[g[0] + '_high']; }),
            mode: g[0] === 'tree' ? 'markers+text' : 'markers', text: sel.map(function (p) { return String(p.levels); }), textposition: 'middle right',
            textfont: { color: g[1], size: 11 }, marker: { color: g[1], size: 9 }, name: g[2],
            customdata: sel.map(function (p) {
              return [g[2] + (g[0] === 'tree' ? ', ' + p.levels + ' levels' : ', at the output rate of the ' + p.levels + '-level tree'), km + ' km, delay-line loss ' + p.q.toFixed(2),
                'outputs per heralded pair x = ' + (p[g[0] + '_x'] >= 0.01 ? p[g[0] + '_x'].toFixed(3) : MemwallModel.sig(p[g[0] + '_x'], 2)),
                'marker: 99th percentile at Alice, y = ' + MemwallModel.sig(p[g[0] + '_high'], 3),
                'tick: lower bound on the long-run mean, y = ' + MemwallModel.sig(p[g[0] + '_low'], 3),
                'every point reaches 1% (upper end of the 95% interval)'].join('<br>');
            }),
            hovertemplate: '%{customdata}<extra></extra>' });
        });
      }
      var l = baseLayout('outputs per heralded pair, x = R<sub>out</sub> / r', 'memory per pair per round trip, y = M / (r w)');
      l.xaxis.type = 'log'; l.xaxis.range = [-4, Math.log10(1.3)];
      l.yaxis.type = 'log'; l.yaxis.range = [-4, 2];
      l.xaxis.tickvals = [1e-4, 1e-3, 1e-2, 0.1, 1]; l.xaxis.ticktext = ['0.0001', '0.001', '0.01', '0.1', '1'];
      l.yaxis.tickvals = [1e-4, 1e-3, 1e-2, 0.1, 1, 10, 100]; l.yaxis.ticktext = ['0.0001', '0.001', '0.01', '0.1', '1', '10', '100'];
      // Direct labels for the three regions (annotation positions on log axes are log10 values).
      var ann = [{ x: Math.log10(1.6e-4), xanchor: 'left', text: 'need not grow' }];
      if (thr < top) { ann.push({ x: Math.log10(Math.sqrt(thr * top)), xanchor: 'center', text: 'must grow', textangle: -90 }); }
      if (top < 1.25) { ann.push({ x: Math.log10(Math.sqrt(top * 1.3)), xanchor: 'center', text: 'out of reach', textangle: -90 }); }
      l.annotations = ann.map(function (a) {
        return { xref: 'x', yref: 'y', x: a.x, y: Math.log10(30), xanchor: a.xanchor, yanchor: 'middle', text: a.text, textangle: a.textangle || 0,
          showarrow: false, font: { size: 12, color: '#1a1a1a' } };
      });
      // direct labels on the lines and point groups (no legend)
      l.showlegend = false;
      l.annotations.push({ xref: 'x', yref: 'y', x: Math.log10(1.6e-4), y: 0, xanchor: 'left', yanchor: 'bottom', yshift: 3,
        text: 'Bob announces survivors, M = r w (one protocol)', showarrow: false, font: { size: 12, color: '#4a4a4a' } });
      if (thr < top) {
        var cw = MemwallModel.curve(Q, 120), yEnd = cw.y[cw.y.length - 1];
        if (yEnd > 1e-4) {
          l.annotations.push({ xref: 'x', yref: 'y', x: Math.log10(cw.x[cw.x.length - 1]), y: Math.log10(yEnd), xanchor: 'right', yanchor: 'top', xshift: -6, yshift: -4,
            text: 'lower bound (the wall)', showarrow: false, font: { size: 12, color: '#1a1a1a' } });
        }
      }
      if (onGrid && sel.length) {
        [['tree', OI.blue, 'our [[5,1,3]] trees with detection<br>(numbers: levels)'], ['conf', OI.orange, 'confirmation plus pumping']].forEach(function (g, gi) {
          var xs = sel.map(function (p) { return p[g[0] + '_x']; }), ys = sel.map(function (p) { return p[g[0] + '_high']; });
          var i0 = xs.indexOf(Math.min.apply(null, xs));
          // trees: below the lowest tick of the leftmost point; confirmation: to the left of its points
          l.annotations.push(gi === 0
            ? { xref: 'x', yref: 'y', x: Math.log10(xs[i0]), y: Math.log10(sel[i0][g[0] + '_low']), xanchor: 'left', yanchor: 'top', xshift: -4, yshift: -6, text: g[2], align: 'left',
                showarrow: false, font: { size: 12, color: labelColour(g[1]) } }
            : { xref: 'x', yref: 'y', x: Math.log10(xs[i0]), y: Math.log10(ys[i0]), xanchor: 'right', yanchor: 'top', xshift: -10, yshift: -4, text: g[2], align: 'right',
                showarrow: false, font: { size: 12, color: labelColour(g[1]) } });
        });
      }
      Plotly.react('mwChart', traces, l, PLOT_CONFIG);
    }
    [qS, rwS, kmSel].forEach(function (el) { el.addEventListener('input', render); el.addEventListener('change', render); });
    render();
  })();
}
