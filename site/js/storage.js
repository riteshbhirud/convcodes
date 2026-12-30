/* Storage requirement charts. Data: window.STORAGE_SPACING, window.STORAGE_DISTANCE (data/*.js). */
(function () {
  if (typeof Plotly === 'undefined') {
    document.getElementById('spacingNote').textContent = 'The plotting library did not load. The checked static figure below shows the same requirements; an offline copy of this site includes the library.';
    return;
  }
  var SER = [
    { key: '30pct_171', name: '30% over the hold, 171 km', short: '30% over the hold', x: 171, color: OI.green },
    { key: 'oneway_171', name: 'one-way 50% line, 171 km', short: 'one-way 50% line (perfect loading at Bob)', x: 171, color: OI.vermillion },
    { key: '10x_75', name: '10 times fewer than ZALM, 75 km', short: '10 times fewer memories than ZALM (conversion 0.18 in both, both within the source rate)', x: 75, color: OI.blue },
    { key: '10x_100', name: '10 times fewer than ZALM, 100 km', short: '10 times fewer memories than ZALM (conversion 0.18 in both, both within the source rate)', x: 100, color: OI.sky }
  ];
  var DREQ = {
    '30% over the hold (condition of the one-way results)': { name: '30% over the hold', color: OI.green },
    'oneway|50% limit (any one-way code)|eta_L 1': { name: 'one-way 50% line (perfect loading at Bob)', color: OI.vermillion },
    '10x_source_A|U_pg1.25e-3_c0.18': { name: '10 times fewer than ZALM (conversion 0.18)', color: OI.blue }
  };

  function jointMode() {
    return document.querySelector('input[name="joints"]:checked').value;
  }

  function spacingTraces(mode) {
    var col = mode === 'j1' ? 'ppm_joint_1pct' : 'ppm_lossless_joints';
    return SER.map(function (s) {
      var pts = window.STORAGE_SPACING.series[s.key];
      var xs = [], ys = [], tx = [];
      pts.forEach(function (p) {
        xs.push(p.d_m);
        var v = p[col];
        ys.push(v === null ? null : v);
        var lines = [s.short + ' at ' + s.x + ' km', 'mirror spacing ' + p.d_m + ' m'];
        if (p.cells !== null) {
          lines.push(p.cells + ' whole cells of 6,678 reflections, ' + fmtInt(p.reflections) + ' reflections over the hold');
        }
        if (v === null) {
          lines.push(p.ppm_lossless_joints === null ? 'not reached at any loss at this spacing' : 'no room left for the mirrors with 1% joints');
        } else {
          lines.push('largest mirror loss allowed: ' + fmtPpm(v) + ' ppm per reflection');
        }
        lines.push(mode === 'j1' ? '1% loss per joint, ' + JOINT_LABEL : 'lossless joints (mirrors only)');
        lines.push('1% in/out coupling once (assumed), 0.06 dB switch');
        tx.push(lines.join('<br>'));
      });
      return { x: xs, y: ys, text: tx, name: s.name, type: 'scatter', mode: 'markers',
        connectgaps: false, hovertemplate: '%{text}<extra></extra>',
        line: { color: s.color, width: 2 }, marker: { color: s.color, size: 7 } };
    });
  }

  function spacingNote(mode) {
    var col = mode === 'j1' ? 'ppm_joint_1pct' : 'ppm_lossless_joints';
    var parts = [];
    SER.forEach(function (s) {
      var pts = window.STORAGE_SPACING.series[s.key];
      var never = pts.filter(function (p) { return p.ppm_lossless_joints === null; }).map(function (p) { return p.d_m + ' m'; });
      var noroom = pts.filter(function (p) { return p[col] === null && p.ppm_lossless_joints !== null; }).map(function (p) { return p.d_m + ' m'; });
      if (never.length) { parts.push(s.name + ': not reached at any loss at ' + never.join(', ')); }
      if (noroom.length) { parts.push(s.name + ': with 1% joints no room is left for the mirrors at ' + noroom.join(', ')); }
    });
    var txt = mode === 'j1'
      ? 'With 1% loss per joint (' + JOINT_LABEL + '). '
      : 'Lossless joints: the mirrors take the whole loss budget. ';
    if (parts.length) { txt += 'Points left out: ' + parts.join('; ') + '.'; }
    return txt;
  }

  function distanceTraces(mode) {
    var col = mode === 'j1' ? 'ppm_joint_1pct' : 'ppm_lossless_joints';
    var groups = {};
    window.STORAGE_DISTANCE.points.forEach(function (p) {
      if (p.joints !== col) { return; }
      (groups[p.requirement] = groups[p.requirement] || []).push(p);
    });
    return Object.keys(DREQ).filter(function (k) { return groups[k]; }).map(function (k) {
      var pts = groups[k].slice().sort(function (a, b) { return a.x_km - b.x_km; });
      return {
        x: pts.map(function (p) { return p.x_km; }),
        y: pts.map(function (p) { return p.ppm; }),
        text: pts.map(function (p) {
          return [DREQ[k].name + ' at ' + p.x_km + ' km', 'mirror spacing 2.033 m, ' + p.cells + ' whole cells of 46 µs',
            'largest mirror loss allowed: ' + fmtPpm(p.ppm) + ' ppm per reflection',
            mode === 'j1' ? '1% loss per joint, ' + JOINT_LABEL : 'lossless joints (mirrors only)',
            '1% in/out coupling once (assumed), 0.06 dB switch'].join('<br>');
        }),
        name: DREQ[k].name, type: 'scatter', mode: 'lines+markers', hovertemplate: '%{text}<extra></extra>',
        line: { color: DREQ[k].color, width: 2 }, marker: { color: DREQ[k].color, size: 8 }
      };
    });
  }

  function distanceNote(mode) {
    return mode === 'j1'
      ? 'With 1% loss per joint (' + JOINT_LABEL + '), the 30% condition leaves nothing for the mirrors from 155 km on. The 10 times target is not reached from 105 km on, where ZALM is over the source rate.'
      : 'With lossless joints the quoted values are those of the 30% condition; the other conditions are shown as a function of spacing above.';
  }

  function draw() {
    var mode = jointMode();
    var refs = referenceLines();
    var l1 = baseLayout('mirror spacing (m)', 'allowed mirror loss (ppm per reflection)');
    l1.xaxis.type = 'log'; l1.xaxis.range = [Math.log10(0.9), Math.log10(56)];
    l1.xaxis.tickvals = [1, 2, 5, 10, 20, 50]; l1.xaxis.ticktext = ['1', '2', '5', '10', '20', '50'];
    l1.yaxis.type = 'log'; l1.yaxis.range = [Math.log10(0.03), Math.log10(400)];
    l1.yaxis.tickvals = [0.1, 1, 10, 100]; l1.yaxis.ticktext = ['0.1', '1', '10', '100'];
    l1.shapes = refs.shapes; l1.annotations = refs.annotations;
    Plotly.react('spacingChart', spacingTraces(mode), l1, PLOT_CONFIG);
    document.getElementById('spacingNote').textContent = spacingNote(mode);

    var refs2 = referenceLines();
    var l2 = baseLayout('distance (km)', 'allowed mirror loss (ppm per reflection)');
    l2.xaxis.range = [55, 315];
    l2.yaxis.type = 'log'; l2.yaxis.range = [Math.log10(0.003), Math.log10(400)];
    l2.yaxis.tickvals = [0.01, 0.1, 1, 10, 100]; l2.yaxis.ticktext = ['0.01', '0.1', '1', '10', '100'];
    l2.shapes = refs2.shapes; l2.annotations = refs2.annotations;
    Plotly.react('distanceChart', distanceTraces(mode), l2, PLOT_CONFIG);
    document.getElementById('distanceNote').textContent = distanceNote(mode);
  }

  Array.prototype.forEach.call(document.querySelectorAll('input[name="joints"]'), function (el) {
    el.addEventListener('change', draw);
  });
  draw();
})();
