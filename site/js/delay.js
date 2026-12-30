/* Delay line with confirmation against ZALM. Data: window.DELAY_ZALM (data/delay_zalm.js). */
(function () {
  if (typeof Plotly === 'undefined') {
    document.getElementById('demoNote').textContent = 'The plotting library did not load. The main result is stated below; an offline copy of this site includes the library.';
    return;
  }
  /* Range statements as written in the checked results, one per conversion efficiency. */
  var SUMMARY = {
    '0.18': 'Conversion 0.18 in both: within the source rate the delay line with confirmation needs fewer memories than ZALM from 50 to about 100 km, by 4.25 to 6.45 times at the busier node; from 105 km ZALM is over its source rate.',
    '0.30': 'Conversion 0.30 in both: within the source rate the delay line needs fewer from 50 to about 110 km, by 2.61 to 4.33 times.',
    '0.5': 'Conversion 0.5 in both: within the source rate the delay line needs fewer from 50 to about 120 km, by 1.62 to 2.64 times.',
    'none': 'No conversion in either architecture: the delay line needs fewer only from about 80 to 135 km, by up to 1.6 times; at shorter distances ZALM needs fewer.'
  };
  var CONVTXT = { '0.18': 'conversion 0.18 in both', '0.30': 'conversion 0.30 in both', '0.5': 'conversion 0.5 in both', 'none': 'no conversion in either' };
  var SCHEME = { pump: 'two-level entanglement pumping', dejmps: 'DEJMPS' };

  function sel() { return document.querySelector('input[name="conv"]:checked').value; }

  function draw() {
    var c = sel();
    var rows = window.DELAY_ZALM[c].filter(function (r) { return r.delay_within_source && r.zalm_within_source; });
    function hover(r, which) {
      var n = which === 'delay' ? r.delay : r.zalm;
      var name = which === 'delay' ? 'delay line with confirmation' : 'ZALM';
      var sch = which === 'delay' ? r.delay_scheme : r.zalm_scheme;
      return [name + ', ' + r.x_km + ' km, ' + CONVTXT[c],
        fmtInt(n) + ' memories at the busier node (99th percentile)',
        'ZALM count / delay-line count: ' + r.factor.toFixed(2),
        'distillation: ' + (SCHEME[sch] || sch),
        '1% per pair plus 0.1 point for memory decoherence; projected gate error 1.25e-3; memory dephasing time 2.1 s',
        'both within the source rate (ZALM\'s assumed 7.45e9 pairs per s)'].join('<br>');
    }
    var traces = [
      { name: 'delay line with confirmation', color: OI.blue, key: 'delay' },
      { name: 'ZALM', color: OI.vermillion, key: 'zalm' }
    ].map(function (s) {
      return {
        x: rows.map(function (r) { return r.x_km; }),
        y: rows.map(function (r) { return r[s.key]; }),
        text: rows.map(function (r) { return hover(r, s.key); }),
        name: s.name, type: 'scatter', mode: 'lines+markers', hovertemplate: '%{text}<extra></extra>',
        line: { color: s.color, width: 2 }, marker: { color: s.color, size: 7 }
      };
    });
    var l = baseLayout('distance (km)', 'memories at the busier node');
    l.xaxis.range = [45, 140];
    l.yaxis.type = 'log'; l.yaxis.range = [Math.log10(800), Math.log10(50000)];
    l.yaxis.tickvals = [1000, 3000, 10000, 30000]; l.yaxis.ticktext = ['1,000', '3,000', '10,000', '30,000'];
    Plotly.react('demoChart', traces, l, PLOT_CONFIG);
    document.getElementById('demoNote').textContent = SUMMARY[c];
  }
  Array.prototype.forEach.call(document.querySelectorAll('input[name="conv"]'), function (el) {
    el.addEventListener('change', draw);
  });
  draw();
})();
