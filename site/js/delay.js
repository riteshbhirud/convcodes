/* Delay line with confirmation and ZALM at one computed distance. Data: window.DELAY_POINTS (data/delay_points.js).
   Only computed distances where both architectures are within the source rate are in the data; the slider stops only there. */
var DelayModel = (function () {
  var SCHEME = { pump: 'two-level entanglement pumping', dejmps: 'DEJMPS' };
  var CONVTXT = { '0.18': 'conversion 0.18 in both', '0.30': 'conversion 0.30 in both', '0.5': 'conversion 0.50 in both', 'none': 'no conversion in either' };
  /* Range statements, one per conversion efficiency. */
  var SUMMARY = {
    '0.18': 'At conversion 0.18 the delay line needs fewer memories at every distance shown, 50 to 100 km, by 4.25 to 6.45 times; from 105 km ZALM is over its source rate.',
    '0.30': 'At conversion 0.30 the delay line needs fewer from 50 to about 110 km, by 2.61 to 4.33 times.',
    '0.5': 'At conversion 0.50 the delay line needs fewer from 50 to about 120 km, by 1.62 to 2.64 times.',
    'none': 'Without conversion the delay line needs fewer only from about 80 to 135 km, by up to 1.6 times; at shorter distances ZALM needs fewer.'
  };
  var STATUS = {
    '0.18': 'conversion at 18% demonstrated',
    '0.30': 'conversion at 30%, a sensitivity above the demonstrated 18%',
    '0.5': 'conversion at 50%, a sensitivity above the demonstrated 18%',
    'none': 'no conversion in either architecture'
  };
  function points(data, conv) { return data[conv]; }
  function fmtInt(v) { return Math.round(v).toLocaleString('en-US'); }
  function nearestIndex(data, conv, km) {
    var p = points(data, conv), best = 0;
    p.forEach(function (r, i) { if (Math.abs(r.km - km) < Math.abs(p[best].km - km)) { best = i; } });
    return best;
  }
  function view(data, conv, i) {
    var r = points(data, conv)[i];
    return {
      km: r.km,
      kmText: r.km + ' km',
      delay: fmtInt(r.delay), zalm: fmtInt(r.zalm),
      delayScheme: SCHEME[r.delay_scheme] || r.delay_scheme,
      zalmScheme: SCHEME[r.zalm_scheme] || r.zalm_scheme,
      ratio: r.ratio.toFixed(2),
      fewer: r.ratio > 1 ? 'the delay line needs fewer' : 'ZALM needs fewer',
      conv: CONVTXT[conv]
    };
  }
  return { SCHEME: SCHEME, CONVTXT: CONVTXT, SUMMARY: SUMMARY, STATUS: STATUS, points: points, nearestIndex: nearestIndex, view: view, fmtInt: fmtInt };
})();

if (typeof document !== 'undefined') {
  (function () {
    var data = window.DELAY_POINTS;
    var slider = document.getElementById('kmSlider');
    var state = { conv: '0.18', km: 100 };

    function statusLine(conv) {
      return 'Component status: pair source not demonstrated; ' + DelayModel.STATUS[conv] +
        '; storage not demonstrated; memory and readout demonstrated; distillation gates projected.';
    }

    function drawChart(conv, i) {
      if (typeof Plotly === 'undefined') {
        document.getElementById('demoChart').textContent = 'The plotting library did not load; the numbers above do not need it.';
        return;
      }
      var pts = DelayModel.points(data, conv);
      var sel = pts[i];
      function hover(r, key) {
        var name = key === 'delay' ? 'delay line with confirmation' : 'ZALM';
        var sch = key === 'delay' ? r.delay_scheme : r.zalm_scheme;
        return [name + ', ' + r.km + ' km, ' + DelayModel.CONVTXT[conv],
          DelayModel.fmtInt(r[key]) + ' memories at the busier node (99th percentile)',
          'ZALM count / delay-line count: ' + r.ratio.toFixed(2),
          'distillation: ' + (DelayModel.SCHEME[sch] || sch),
          'error at most 1% per pair with memory dephasing off and 1.1% with it on; projected gate error 1.25e-3; memory dephasing time 2.1 s',
          'both within the source rate (ZALM\'s assumed 7.45e9 pairs per s)'].join('<br>');
      }
      var traces = [
        { name: 'delay line with confirmation', color: OI.blue, key: 'delay' },
        { name: 'ZALM', color: OI.vermillion, key: 'zalm' }
      ].map(function (s) {
        return {
          x: pts.map(function (r) { return r.km; }),
          y: pts.map(function (r) { return r[s.key]; }),
          text: pts.map(function (r) { return hover(r, s.key); }),
          name: s.name, type: 'scatter', mode: 'markers', hovertemplate: '%{text}<extra></extra>',
          marker: { color: s.color, size: 8 }
        };
      });
      var l = baseLayout('distance (km)', 'memories at the busier node');
      // the axis spans the computed distances within the source rate at this conversion
      l.xaxis.range = [pts[0].km - 5, pts[pts.length - 1].km + 5];
      l.margin.r = 200;
      l.xaxis.dtick = 10;
      l.yaxis.type = 'log'; l.yaxis.range = [Math.log10(800), Math.log10(50000)];
      l.yaxis.tickvals = [1000, 3000, 10000, 30000]; l.yaxis.ticktext = ['1,000', '3,000', '10,000', '30,000'];
      l.shapes = [{ type: 'line', xref: 'x', x0: sel.km, x1: sel.km, yref: 'paper', y0: 0, y1: 1, line: { color: OI.grey, width: 1 } }];
      var last = pts[pts.length - 1];
      directLabels(l, [{ x: last.km, y: Math.log10(last.delay), text: 'delay line with confirmation', color: OI.blue, xshift: 10 },
        { x: last.km, y: Math.log10(last.zalm), text: 'ZALM', color: OI.vermillion, xshift: 10 }]);
      Plotly.react('demoChart', traces, l, PLOT_CONFIG);
    }

    function render() {
      var pts = DelayModel.points(data, state.conv);
      slider.max = String(pts.length - 1);
      var i = Number(slider.value);
      var v = DelayModel.view(data, state.conv, i);
      state.km = v.km;
      document.getElementById('kmOut').textContent = v.kmText;
      slider.setAttribute('aria-valuetext', v.kmText);
      document.getElementById('kmRange').textContent = 'computed distances within the source rate: ' + pts[0].km + ' to ' + pts[pts.length - 1].km + ' km';
      document.getElementById('delayCount').textContent = v.delay;
      document.getElementById('zalmCount').textContent = v.zalm;
      document.getElementById('delayScheme').textContent = 'memories at the busier node; ' + v.delayScheme;
      document.getElementById('zalmScheme').textContent = 'memories at the busier node; ' + v.zalmScheme;
      document.getElementById('ratio').textContent = v.ratio;
      document.getElementById('ratioSub').textContent = v.fewer + ' at ' + v.kmText + ', ' + v.conv;
      document.getElementById('statusLine').textContent = statusLine(state.conv);
      document.getElementById('rangeNote').textContent = DelayModel.SUMMARY[state.conv];
      drawChart(state.conv, i);
    }

    Array.prototype.forEach.call(document.querySelectorAll('input[name="conv"]'), function (el) {
      el.addEventListener('change', function () {
        state.conv = el.value;
        slider.max = String(DelayModel.points(data, state.conv).length - 1);
        slider.value = String(DelayModel.nearestIndex(data, state.conv, state.km));
        render();
      });
    });
    slider.addEventListener('input', render);
    slider.max = String(DelayModel.points(data, state.conv).length - 1);
    slider.value = String(DelayModel.nearestIndex(data, state.conv, state.km));
    render();
  })();
}
