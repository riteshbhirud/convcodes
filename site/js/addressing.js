/* Addressing cost of optically interfaced memories at the 171 km point.
   N memories behind a binary tree of 1x2 switches, depth d(N) = ceil(log2 N), loss Ls dB per layer, n passes per load:
   T(N) = 10^(-n d(N) Ls / 10). A single-stage 1xN interposer has a constant loss per pass instead.
   Multiplexing count per node (loading eta_L = T): Poisson 99th percentile of
   G / (sqrt(eta) c) [ (tau/2 + tR) / eta_L + tR (1 - eta_L) / eta_L^2 ], taken at its own tree depth (fixed point).
   Ours: 81 memories, depth 7; Bob's tree uses part of the 30% (1.549 dB) storage budget; Alice's tree costs source rate.
   Hybrid: k interfaced memories = Poisson 99th percentile of a (tL + tR + eta_L t_tr). Data for the checks: window.ADDRESSING_POINTS. */
var AddressingModel = (function () {
  var C_LIGHT = 2.998e8, N_FIBER = 1.5, L_ATT = 22.0, CONV = 0.18, LOAD_A = 0.423, EPS = 0.3, R_MAX = 7.45e9;
  var TR = 30e-6, TL = 1e-6, KM = 171.0, GAMMA = 33869.3, OURS = 81, SRC_OURS = 7.45e9, MUX0 = 8331;
  var REFL_PER_CELL = 6678, CELLS = 38;
  var REQ_DB = -10 * Math.log10(0.7);                  // 30% over the hold, 1.549 dB
  var FIXED_DB = -10 * Math.log10(0.99) + 0.06;        // 1% coupling once and the 0.06 dB delay-line switch
  var TAU = 2 * N_FIBER * KM * 1e3 / C_LIGHT, ETA = Math.exp(-KM / L_ATT), SQ = Math.sqrt(ETA) * CONV;
  var ARR_ALICE = SRC_OURS * ETA * CONV, ARR_BOB = ARR_ALICE * LOAD_A * (1 - EPS), ARR_MUX = GAMMA / SQ;

  // log k! : exact sum for small k, Stirling series above.
  var LF = [0];
  for (var i = 1; i <= 2000; i++) { LF.push(LF[i - 1] + Math.log(i)); }
  function logFact(k) {
    if (k <= 2000) { return LF[k]; }
    var n = k + 1;   // lgamma(n)
    return (n - 0.5) * Math.log(n) - n + 0.5 * Math.log(2 * Math.PI) + 1 / (12 * n) - 1 / (360 * n * n * n) + 1 / (1260 * Math.pow(n, 5));
  }
  // Smallest m with Poisson(mu) cdf(m) >= 0.99, summed from mu - 14 sqrt(mu) - 30 as in the computed tables.
  // Terms follow p(k) = p(k - 1) mu / k, recomputed from the closed form every 256 terms to keep rounding small.
  function pq(mu) {
    if (mu <= 0) { return 0; }
    var s = Math.sqrt(mu), lo = Math.max(0, Math.floor(mu - 14 * s - 30)), hi = Math.floor(mu + 14 * s + 60), c = 0, lm = Math.log(mu), t = 0;
    for (var k = lo; k <= hi; k++) {
      t = ((k - lo) % 256 === 0) ? Math.exp(-mu + k * lm - logFact(k)) : t * mu / k;
      c += t;
      if (c >= 0.99 - 1e-15) { return k; }
    }
    return hi;
  }
  function depth(n) { return n > 1 ? Math.ceil(Math.log2(n)) : 0; }
  function tTree(n, ls, npass) { return Math.pow(10, -npass * depth(n) * ls / 10); }
  function trans(cfg, n) { return cfg.single ? Math.pow(10, -cfg.npass * cfg.single / 10) : tTree(n, cfg.ls, cfg.npass); }
  function muxMean(G, eL) { return G / SQ * ((TAU / 2 + TR) / eL + TR * (1 - eL) / (eL * eL)); }
  // Multiplexing count with its own tree, iterated N -> d(N) -> T -> N until the count or the depth repeats.
  // Where the count grows faster than its tree (each added layer more than doubles it) there is no fixed point:
  // n is null. The iteration stops once the count passes 1e10, far above any fixed point on the slider range (3.0e7 at 0.5 dB, two passes).
  var N_STOP = 1e10;
  function muxFixedPoint(G, cfg) {
    var n = pq(muxMean(G, 1.0));
    for (var it = 0; it < 40; it++) {
      var T = trans(cfg, n), n2 = pq(muxMean(G, T));
      if (n2 > N_STOP) { break; }
      if (n2 === n || (!cfg.single && depth(n2) === depth(n))) { return { n: n2, T: T, d: cfg.single ? 1 : depth(n2) }; }
      n = n2;
    }
    return { n: null, T: null, d: null };
  }
  function bobLimits(treeDb) {
    var rem = REQ_DB - FIXED_DB - treeDb;
    if (rem <= 0) { return { rem: rem, ppm: null, joint: null }; }
    return { rem: rem, ppm: (1 - Math.pow(10, -rem / 10 / (REFL_PER_CELL * CELLS))) * 1e6, joint: 100 * (1 - Math.pow(10, -rem / 10 / CELLS)) };
  }
  // cfg: { ls: dB per layer, npass: 1 or 2, single: dB of a single-stage interposer or 0 }; noReduced skips the count at the reduced rate.
  function oneway(cfg, noReduced) {
    var Tb = cfg.single ? Math.pow(10, -cfg.npass * cfg.single / 10) : tTree(OURS, cfg.ls, cfg.npass);
    var treeDb = -10 * Math.log10(Tb), lim = bobLimits(treeDb);
    var m = muxFixedPoint(GAMMA, cfg), fixed = m.n !== null, srcm = fixed ? GAMMA / (ETA * CONV * CONV * m.T * m.T) : null;
    var mp = noReduced ? { n: null } : muxFixedPoint(GAMMA * Tb, cfg), fixedR = mp.n !== null;
    return {
      d_ours: cfg.single ? 1 : depth(OURS), T_ours: Tb, tree_db_ours: treeDb, bob_storage_db_left: lim.rem,
      bob_mirror_ppm_max: lim.ppm, bob_joint_pct_max: lim.joint, oneway_limit_ok: treeDb < -10 * Math.log10(0.5),
      mux_fixed: fixed, mux_d: m.d, T_mux: m.T, mux_count: m.n, mux_headroom: fixed ? R_MAX / srcm : null,
      mux_within: fixed ? srcm <= R_MAX * (1 + 1e-5) : false, ratio: fixed ? m.n / OURS : null,
      mux_count_reduced: mp.n, ratio_reduced_lo: fixedR ? mp.n / OURS : null, ratio_reduced_hi: fixedR ? mp.n / (OURS * Tb) : null
    };
  }
  // Hybrid with a tree of loss ls per layer and two passes (the only case computed and checked); ttr in seconds.
  // Multiplexing with its own tree needs source pairs at 1/T^2 of the no-loss rate; headroom = R_MAX over that need.
  function hybrid(ls, ttr, npass) {
    npass = npass || 2;
    var kA = pq(ARR_ALICE * (TL + TR + LOAD_A * ttr)), kB = pq(ARR_BOB * (TL + TR + ttr)), kM = pq(ARR_MUX * (TL + TR + ttr));
    var lim = bobLimits(-10 * Math.log10(tTree(kB, ls, npass)));
    var kMt = kM, ok = false;
    for (var it = 0; it < 200; it++) {
      var Tt = tTree(kMt, ls, npass), k2 = pq(ARR_MUX / (Tt * Tt) * (TL + TR + Tt * ttr));
      if (k2 > N_STOP) { break; }
      if (k2 === kMt) { ok = true; break; }
      kMt = k2;
    }
    var mx = Math.max(kA, kB), Tf = ok ? tTree(kMt, ls, npass) : null, hdr = ok ? R_MAX * ETA * CONV * CONV * Tf * Tf / GAMMA : null;
    return { k_alice: kA, k_bob: kB, k_mux: kM, d_alice: depth(kA), d_bob: depth(kB), d_mux: depth(kM), k_mux_tree: ok ? kMt : null,
      d_mux_tree: ok ? depth(kMt) : null, bob_mirror_ppm_max: lim.ppm, ratio_interfaces: kM / mx, ratio_interfaces_tree: ok ? kMt / mx : null,
      mux_tree_headroom: hdr, mux_tree_within: ok ? hdr >= 1 : false };
  }
  return { pq: pq, depth: depth, tTree: tTree, oneway: oneway, hybrid: hybrid, bobLimits: bobLimits, OURS: OURS, MUX0: MUX0,
    REQ_DB: REQ_DB, FIXED_DB: FIXED_DB, RATIO0: MUX0 / OURS };
})();

if (typeof document !== 'undefined') {
  (function () {
    var lsS = document.getElementById('adLs'), passSel = document.getElementById('adPass'), kindSel = document.getElementById('adKind');
    var ttrSel = document.getElementById('adTtr');
    function cfg() {
      var single = kindSel.value === 'single';
      return { ls: Number(lsS.value), npass: Number(passSel.value), single: single ? Number(lsS.value) : 0 };
    }
    function f2(v) { return v.toFixed(2); }
    function sig(v, n) { return Number(v.toPrecision(n)).toLocaleString('en-US'); }
    function ratioTxt(v) { return v < 1000 ? v.toFixed(1) : fmtInt(v); }
    function set(id, t) { document.getElementById(id).textContent = t; }

    var LS_MAX = { tree: 0.5, single: 1 };   // above about 0.55 dB per layer the multiplexing tree has no fixed point
    function clampLs() {
      var mx = LS_MAX[kindSel.value === 'single' ? 'single' : 'tree'];
      lsS.max = String(mx);
      if (Number(lsS.value) > mx) { lsS.value = String(mx); }
    }
    var NOFIX = 'no fixed point: the multiplexing count grows faster than its tree';

    function render() {
      clampLs();
      var c = cfg(), r = AddressingModel.oneway(c), single = !!c.single;
      set('adLsOut', c.ls.toFixed(3) + ' dB ' + (single ? 'per pass through the interposer' : 'per switch layer'));
      lsS.setAttribute('aria-valuetext', c.ls.toFixed(3) + ' dB');
      document.getElementById('adLsLabel').textContent = single ? 'Loss of the single-stage interposer, per pass' : 'Loss per switch layer, per pass';
      set('adOurs', String(AddressingModel.OURS));
      set('adOursSub', single
        ? 'memories at Bob, unchanged; the interposer passed ' + c.npass + (c.npass === 1 ? ' time' : ' times') + ' loses ' + f2(r.tree_db_ours) + ' dB'
        : 'memories at Bob, unchanged; tree of depth ' + r.d_ours + ', ' + c.npass + (c.npass === 1 ? ' pass' : ' passes') + ': ' + f2(r.tree_db_ours) + ' dB');
      if (r.mux_fixed) {
        set('adMux', fmtInt(r.mux_count));
        set('adMuxSub', (single ? 'single stage' : 'tree of depth ' + r.mux_d) + ', keeps ' + (r.T_mux >= 0.01 ? f2(r.T_mux) : sig(r.T_mux, 2)) + ' of the light; source headroom ' +
          (r.mux_headroom >= 0.01 ? f2(r.mux_headroom) : r.mux_headroom >= 0.001 ? sig(r.mux_headroom, 1) : 'below 0.001') + (r.mux_within ? ' (within its source)' : ' (over its source: not a valid comparison)'));
        set('adRatio', ratioTxt(r.ratio));
        set('adRatioSub', 'multiplexing over ours at the same output rate (102.9 with no tree)' + (r.mux_within ? '' : '; multiplexing is over its source here'));
      } else {
        set('adMux', 'none'); set('adMuxSub', NOFIX);
        set('adRatio', 'none'); set('adRatioSub', NOFIX);
      }
      set('adBob', r.bob_mirror_ppm_max === null ? 'none' : f2(r.bob_mirror_ppm_max) + ' ppm');
      set('adBobSub', r.bob_mirror_ppm_max === null
        ? 'Bob\'s switch loss (' + f2(r.tree_db_ours) + ' dB) uses up the 1.45 dB left for storage' + (r.oneway_limit_ok ? '' : ', and alone takes Bob below the one-way limit of 50%')
        : 'largest mirror loss per reflection with lossless joints (1.31 ppm with no switch); ' + f2(r.bob_storage_db_left) + ' dB of 1.45 dB left for the 38 cells, or at most ' + f2(r.bob_joint_pct_max) + '% per joint with lossless mirrors');
      set('adReduced', r.mux_count_reduced === null
        ? 'Alice\'s ' + (single ? 'interposer' : 'tree') + ' lowers the rate the source allows us by a factor ' + f2(r.T_ours) + '; at that lower rate multiplexing has ' + NOFIX + '.'
        : 'Alice\'s ' + (single ? 'interposer' : 'tree') + ' lowers the rate the source allows us by a factor ' + f2(r.T_ours) + '. At that lower rate multiplexing needs ' +
        fmtInt(r.mux_count_reduced) + ' memories, so the ratio lies between ' + ratioTxt(r.ratio_reduced_lo) + ' (if our count did not fall) and ' + ratioTxt(r.ratio_reduced_hi) +
        ' (if it fell in proportion to the rate). Our own count at the lower rate has not been recomputed.');
      // hybrid: computed and checked for two passes only
      var ttr = Number(ttrSel.value) * 1e-6;
      if (single) {
        set('adHyb', 'The hybrid is modelled with a switch tree; choose the tree to see it.');
      } else if (c.npass !== 2) {
        set('adHyb', 'The hybrid is evaluated for two passes only.');
      } else {
        var h = AddressingModel.hybrid(c.ls, ttr, c.npass), withTree;
        if (h.k_mux_tree === null) {
          withTree = '; with its own switch loss charged it has ' + NOFIX;
        } else if (!h.mux_tree_within) {
          withTree = '; with its own switch loss charged it would need ' + fmtInt(h.k_mux_tree) + ' (depth ' + h.d_mux_tree + '), but its source headroom is ' +
            (h.mux_tree_headroom >= 0.01 ? f2(h.mux_tree_headroom) : h.mux_tree_headroom >= 0.001 ? sig(h.mux_tree_headroom, 1) : 'below 0.001') + ', so that is not a valid comparison: over the source';
        } else {
          withTree = ', and ' + fmtInt(h.k_mux_tree) + ' (depth ' + h.d_mux_tree + ') with its own switch loss charged (' + h.ratio_interfaces_tree.toFixed(1) +
            ' times ours; source headroom ' + f2(h.mux_tree_headroom) + ')';
        }
        set('adHyb', 'With a transfer of ' + Number(ttrSel.value) + ' \u00b5s, ours needs ' + h.k_alice + ' interfaced memories at Alice and ' + h.k_bob + ' at Bob (tree depths ' +
          h.d_alice + ' and ' + h.d_bob + '); multiplexing needs ' + fmtInt(h.k_mux) + ' per node at the photon rate it needs with no switch loss (' + h.ratio_interfaces.toFixed(1) +
          ' times ours)' + withTree + '. ' + (h.bob_mirror_ppm_max === null ? 'Bob\'s smaller tree still takes more than the 1.45 dB left for storage.' : 'Bob\'s smaller tree leaves his mirrors up to ' + f2(h.bob_mirror_ppm_max) + ' ppm per reflection.'));
      }
      set('adRefs', single ? 'Dotted vertical line: 0.8 dB, the single-stage interposer loss that ZALM assumes.'
        : 'Dotted vertical lines: 0.057 dB (bulk electro-optic router), 0.2 dB (silicon switch assumed by ZALM) and 0.4 dB (thin-film LiNbO\u2083 switch), from the papers below.');
      drawCharts(c, r);
    }

    // The sweep curves depend only on the kind of network, so they are computed once per kind.
    var CURVES = {};
    function curves(kind) {
      if (CURVES[kind]) { return CURVES[kind]; }
      var xmax = LS_MAX[kind], xs = [], out = {};
      for (var v = 0; v <= xmax + 1e-9; v += 0.005) { xs.push(Math.round(v * 1000) / 1000); }
      [2, 1].forEach(function (np) {
        var within = { x: [], y: [] }, over = { x: [], y: [] }, prevIn = null, last = null;
        xs.forEach(function (x) {
          var q = AddressingModel.oneway({ ls: x, npass: np, single: kind === 'single' ? x : 0 }, true);
          if (q.ratio === null) { return; }
          var w = q.mux_within;
          // keep the line continuous where it changes from within to over the source
          if (prevIn !== null && w !== prevIn) { (w ? within : over).x.push(x); (w ? within : over).y.push(q.ratio); }
          (w ? within : over).x.push(x); (w ? within : over).y.push(q.ratio);
          (w ? over : within).x.push(null); (w ? over : within).y.push(null);
          prevIn = w; last = { x: x, y: q.ratio };
        });
        out[np] = { within: within, over: over, xs: xs };
      });
      out.xmax = xmax;
      CURVES[kind] = out;
      return out;
    }
    function ratioAt(cv, np, x) {
      var w = cv[np].within, o = cv[np].over, best = null;
      [w, o].forEach(function (s) { s.x.forEach(function (xx, i) { if (xx !== null && s.y[i] !== null && Math.abs(xx - x) < 1e-9) { best = s.y[i]; } }); });
      return best;
    }

    function drawCharts(c, r) {
      if (typeof Plotly === 'undefined') {
        document.getElementById('adChart').textContent = 'The plotting library did not load; the numbers above do not need it.';
        return;
      }
      var kind = c.single ? 'single' : 'tree', cv = curves(kind), xmax = cv.xmax;
      var traces = [], col = { 2: OI.blue, 1: OI.orange };
      [2, 1].forEach(function (np) {
        var lab = np === 2 ? 'two passes' : 'one pass';
        traces.push({ x: cv[np].within.x, y: cv[np].within.y, mode: 'lines', line: { color: col[np], width: 2.4 },
          hovertemplate: lab + ', multiplexing within its source<br>%{x:.3f} dB: ratio %{y:.1f}<extra></extra>' });
        traces.push({ x: cv[np].over.x, y: cv[np].over.y, mode: 'lines', line: { color: col[np], width: 2.4, dash: 'dot' },
          hovertemplate: lab + ', multiplexing over its source<br>%{x:.3f} dB: ratio %{y:.1f}<extra></extra>' });
      });
      if (r.ratio !== null) {
        traces.push({ x: [c.ls], y: [r.ratio], mode: 'markers', marker: { color: OI.black, size: 10 },
          hovertemplate: 'chosen setting: ' + c.ls.toFixed(3) + ' dB, ' + c.npass + (c.npass === 1 ? ' pass' : ' passes') + '<br>ratio ' + r.ratio.toFixed(1) + '<extra></extra>' });
      }
      var l = baseLayout(c.single ? 'loss of the single-stage interposer per pass (dB)' : 'loss per switch layer per pass (dB)', 'multiplexing memories / ours');
      l.showlegend = false;
      l.yaxis.type = 'log'; l.yaxis.range = [2, 6];
      l.yaxis.tickvals = [100, 1000, 1e4, 1e5, 1e6]; l.yaxis.ticktext = ['100', '1,000', '10,000', '100,000', '1,000,000'];
      l.xaxis.range = [0, xmax];
      var refs = c.single ? [{ x: 0.8, t: '0.8 dB (ZALM)' }] : [{ x: 0.057, t: '0.057 dB' }, { x: 0.2, t: '0.2 dB' }, { x: 0.4, t: '0.4 dB' }];
      l.margin.t = 34;
      l.shapes = refs.map(function (f) { return { type: 'line', xref: 'x', yref: 'paper', x0: f.x, x1: f.x, y0: 0, y1: 1, line: { color: OI.grey, width: 1, dash: 'dot' } }; });
      l.annotations = refs.map(function (f) {
        return { xref: 'x', yref: 'paper', x: f.x, y: 1, yanchor: 'bottom', xanchor: 'center', text: f.t, showarrow: false, font: { size: 11.5, color: '#4a4a4a' } };
      });
      // direct labels on the two lines, at 30% of the range (two passes above its line, one pass below its line)
      var xl = Math.round(0.3 * xmax * 200) / 200;
      [[2, 'two passes', 'bottom', 5], [1, 'one pass', 'top', -5]].forEach(function (a) {
        var y = ratioAt(cv, a[0], xl);
        if (y !== null) {
          l.annotations.push({ xref: 'x', yref: 'y', x: xl, y: Math.log10(y), xanchor: 'center', yanchor: a[2], yshift: a[3], text: a[1], showarrow: false,
            font: { size: 12.5, color: labelColour(col[a[0]]) } });
        }
      });
      if (r.ratio !== null) {
        // keep the label inside the plot: to the left near the right edge, above the point near the bottom
        var ly = Math.log10(Math.min(Math.max(r.ratio, 100), 1e6));
        l.annotations.push({ xref: 'x', yref: 'y', x: c.ls, y: ly, text: 'chosen setting', showarrow: true, arrowhead: 0,
          arrowwidth: 1, arrowcolor: '#4a4a4a', ax: c.ls > 0.6 * xmax ? -50 : 30, ay: ly < 2.6 ? -34 : 32, font: { size: 11.5, color: '#1a1a1a' } });
      }
      Plotly.react('adChart', traces, l, PLOT_CONFIG);
    }
    kindSel.addEventListener('change', function () { clampLs(); render(); });
    [lsS, passSel, ttrSel].forEach(function (el) { el.addEventListener('input', render); el.addEventListener('change', render); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-ls]'), function (b) {
      b.addEventListener('click', function () {
        kindSel.value = b.getAttribute('data-kind') || 'tree';
        clampLs();
        lsS.value = b.getAttribute('data-ls'); passSel.value = b.getAttribute('data-pass') || passSel.value; render();
      });
    });
    render();
  })();
}
