/* Step-through of the nested code and the stream. The schedule (which checks open, act on the photon, wait and are
   released at each arrival) is read from data/codes_nested.js and data/codes_stream.js; nothing here is drawn by hand.
   The model part has no DOM access so that tests/codes.test.mjs can load it in node. */
(function (root) {
  'use strict';

  /* ---------------------------------------------------------------- model */
  function liveFromSpans(data, t) {
    var n = 1;
    for (var i = 0; i < data.checks.length; i++) {
      var c = data.checks[i];
      if (c.first <= t && t <= c.last) { n++; }
    }
    return n;
  }
  function profile(data) {
    return data.steps.map(function (s) { return liveFromSpans(data, s.t); });
  }
  function step(data, t) { return data.steps[t - 1]; }
  function runningMax(data, t) {
    var m = 0;
    for (var i = 0; i < t; i++) { m = Math.max(m, data.steps[i].live); }
    return m;
  }
  function checkById(data) {
    var m = {};
    data.checks.forEach(function (c) { m[c.id] = c; });
    return m;
  }
  /* Plain labels for checks; ids in the data are never shown. */
  function labeler(data) {
    var lab = {};
    if (data.code === 'nested') {
      data.checks.forEach(function (c) {
        var k = c.id.split('.')[1];
        lab[c.id] = (c.level === 'inner' ? 'inner check ' : 'outer check ') + k;
      });
    } else {
      var perBlock = {};
      data.checks.forEach(function (c) {
        if (c.level === 'outer') {
          var k = c.id.split('.S')[1];
          lab[c.id] = 'outer check ' + k + (c.frame === 0 ? ' of the previous frame' : ' of frame ' + c.frame);
        } else {
          var b = Math.floor((c.first - 1) / 10) + 1;
          perBlock[b] = (perBlock[b] || 0) + 1;
          lab[c.id] = 'inner check ' + perBlock[b] + ' of block ' + b;
        }
      });
    }
    return lab;
  }
  var model = { liveFromSpans: liveFromSpans, profile: profile, step: step, runningMax: runningMax,
                checkById: checkById, labeler: labeler };
  root.CodesModel = model;

  if (typeof document === 'undefined') { return; }

  /* ---------------------------------------------------------------- view */
  var SVGNS = 'http://www.w3.org/2000/svg';
  var COL = { photon: '#E69F00', inner: '#0072B2', outer: '#CC79A7', ink: '#1a1a1a', muted: '#6b6b6b', cursor: '#ececec' };

  function el(name, attrs, parent, text) {
    var e = document.createElementNS(SVGNS, name);
    for (var k in attrs) { if (attrs.hasOwnProperty(k)) { e.setAttribute(k, attrs[k]); } }
    if (text !== undefined) { e.textContent = text; }
    if (parent) { parent.appendChild(e); }
    return e;
  }
  function joinList(xs) {
    if (xs.length === 0) { return 'none'; }
    if (xs.length === 1) { return xs[0]; }
    return xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
  }

  function Stepper(rootEl, data) {
    var self = this;
    this.data = data;
    this.byId = checkById(data);
    this.lab = labeler(data);
    this.N = data.steps.length;
    this.t = 1;
    this.timer = null;
    this.root = rootEl;
    this.btnPlay = rootEl.querySelector('.st-play');
    this.btnBack = rootEl.querySelector('.st-back');
    this.btnFwd = rootEl.querySelector('.st-fwd');
    this.slider = rootEl.querySelector('.st-slider');
    this.speed = rootEl.querySelector('.st-speed');
    this.out = rootEl.querySelector('.st-time');
    this.counter = rootEl.querySelector('.st-counter');
    this.events = rootEl.querySelector('.st-events');
    this.svg = rootEl.querySelector('svg.st-main');
    this.prof = rootEl.querySelector('svg.st-profile');
    this.slider.min = 1; this.slider.max = this.N; this.slider.value = 1;
    this.profileData = data.steps.map(function (s) { return s.live; });

    this.btnPlay.addEventListener('click', function () { self.toggle(); });
    this.btnBack.addEventListener('click', function () { self.pause(); self.go(self.t - 1); });
    this.btnFwd.addEventListener('click', function () { self.pause(); self.go(self.t + 1); });
    this.slider.addEventListener('input', function () { self.pause(); self.go(+self.slider.value); });
    this.render();
  }
  Stepper.prototype.go = function (t) {
    this.t = Math.max(1, Math.min(this.N, t));
    this.slider.value = this.t;
    this.render();
  };
  Stepper.prototype.toggle = function () { if (this.timer) { this.pause(); } else { this.play(); } };
  Stepper.prototype.play = function () {
    var self = this;
    if (this.t >= this.N) { this.go(1); }
    var ms = (this.speed && this.speed.value === 'fast') ? 150 : 700;
    this.btnPlay.textContent = 'Pause';
    this.btnPlay.setAttribute('aria-pressed', 'true');
    this.timer = setInterval(function () {
      if (self.t >= self.N) { self.pause(); return; }
      self.go(self.t + 1);
    }, ms);
  };
  Stepper.prototype.pause = function () {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    this.btnPlay.textContent = 'Play';
    this.btnPlay.setAttribute('aria-pressed', 'false');
  };

  Stepper.prototype.window = function () {
    var d = this.data;
    if (d.code === 'nested') {
      var B = Math.ceil(this.t / d.block), nb = d.arrivals / d.block;
      var start = Math.max(1, Math.min(nb - 2, B - 1));
      return { lo: (start - 1) * d.block + 1, hi: (start + 2) * d.block };
    }
    return { lo: 1, hi: d.arrivals };
  };

  Stepper.prototype.render = function () {
    this.renderText();
    this.renderMain();
    this.renderProfile();
  };

  Stepper.prototype.renderText = function () {
    var d = this.data, s = step(d, this.t), lab = this.lab, byId = this.byId, t = this.t;
    var pos;
    if (d.code === 'nested') {
      pos = 'block ' + Math.ceil(t / d.block) + ', photon ' + ((t - 1) % d.block + 1) + ' of the block';
    } else {
      pos = 'frame ' + Math.ceil(t / d.frame) + ', inner block ' + Math.ceil(t / d.inner_block);
    }
    this.out.textContent = 'Arrival ' + t + ' of ' + this.N + ' (' + pos + ')';
    var maxSoFar = runningMax(d, t);
    this.counter.innerHTML = '';
    var big = document.createElement('span'); big.className = 'st-count'; big.textContent = String(s.live);
    var lead = document.createElement('span'); lead.textContent = 'Memories in use: ';
    var comp = document.createElement('span');
    comp.textContent = ' (1 photon + ' + s.inner + ' inner + ' + s.outer + ' outer check qubit' + (s.inner + s.outer === 1 ? '' : 's') + '). Largest so far: ' + maxSoFar + '.';
    this.counter.appendChild(lead); this.counter.appendChild(big); this.counter.appendChild(comp);

    function names(ids0, withPauli) {
      // listed inner before outer, each by when it opened; no coupling order is implied
      var ids = ids0.slice().sort(function (a, b) {
        var ca = byId[a], cb = byId[b];
        if (ca.level !== cb.level) { return ca.level === 'inner' ? -1 : 1; }
        return ca.first - cb.first;
      });
      return joinList(ids.map(function (id) {
        return lab[id] + (withPauli ? ' (' + byId[id].ops[String(t)] + ')' : '');
      }));
    }
    var items = [
      'Pair ' + t + ' arrives; its photon is loaded into memory.',
      'Check qubits opened: ' + names(s.opened, false) + '.',
      'Photon coupled to: ' + names(s.coupled, true) + '.',
      'Open check qubits not coupled to this photon (they wait): ' + names(s.waiting, false) + '.',
      'Photon measured; its memory is freed.',
      'Check qubits measured and freed after this arrival: ' + names(s.released, false) + '.',
      'Held until the next arrival: ' + names(s.held_after, false) + '.'
    ];
    this.events.innerHTML = '';
    var ev = this.events;
    items.forEach(function (txt) { var li = document.createElement('li'); li.textContent = txt; ev.appendChild(li); });
  };

  Stepper.prototype.renderMain = function () {
    var d = this.data, svg = this.svg, t = this.t, s = step(d, t);
    while (svg.firstChild) { svg.removeChild(svg.firstChild); }
    var w = this.window();
    var ncol = w.hi - w.lo + 1;
    var W = 880, LAB = 178, TOP = 44, RH = 30, PADR = 8;
    var nIn = d.slots.inner, nOut = d.slots.outer;
    var nRows = 1 + nIn + nOut;
    var H = TOP + nRows * RH + 34;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    var cw = (W - LAB - PADR) / ncol;
    function x(tt) { return LAB + (tt - w.lo) * cw; }
    function rowY(r) { return TOP + r * RH; }
    var fs = cw >= 20 ? 12 : 9.5;

    // current arrival column
    if (t >= w.lo && t <= w.hi) {
      el('rect', { x: x(t), y: TOP - 6, width: cw, height: nRows * RH + 6, fill: COL.cursor }, svg);
    }
    // row labels
    var rowNames = ['Photon (data qubit)'];
    for (var i = 0; i < nIn; i++) { rowNames.push('Inner check slot ' + (i + 1)); }
    for (i = 0; i < nOut; i++) { rowNames.push('Outer check slot ' + (i + 1)); }
    rowNames.forEach(function (nm, r) {
      el('text', { x: LAB - 10, y: rowY(r) + RH / 2 + 4, 'text-anchor': 'end', 'class': 'st-rowlab' }, svg, nm);
    });
    // time axis (top): arrival numbers at block starts, block or frame names
    var axis = el('g', { 'class': 'st-axis' }, svg);
    var unit = d.code === 'nested' ? d.block : d.inner_block;
    for (var tt = w.lo; tt <= w.hi; tt++) {
      var first = (tt - 1) % unit === 0;
      if (d.code === 'nested' || first) {
        el('text', { x: x(tt) + cw / 2, y: TOP - 12, 'text-anchor': 'middle', 'class': first ? 'st-tick st-tick-b' : 'st-tick' }, axis, String(tt));
      }
      if (first && tt > w.lo) {
        el('line', { x1: x(tt), x2: x(tt), y1: TOP - 8, y2: TOP + nRows * RH, stroke: '#c8c8c8', 'stroke-width': 1 }, axis);
      }
    }
    // group names under the rows
    if (d.code === 'nested') {
      for (var b = (w.lo - 1) / d.block + 1; b <= w.hi / d.block; b++) {
        el('text', { x: x((b - 1) * d.block + 1) + d.block * cw / 2, y: TOP + nRows * RH + 20, 'text-anchor': 'middle', 'class': 'st-group' }, svg, 'block ' + b + ' of 57');
      }
    } else {
      for (var f = 1; f <= d.frames; f++) {
        el('text', { x: x((f - 1) * d.frame + 1) + d.frame * cw / 2, y: TOP + nRows * RH + 20, 'text-anchor': 'middle', 'class': 'st-group' }, svg,
           'frame ' + f + ' (inner blocks ' + (3 * f - 2) + ' to ' + (3 * f) + '; one output pair)');
      }
    }

    // photons: past ones measured (small grey), current one loaded (orange)
    var py = rowY(0) + RH / 2;
    for (tt = w.lo; tt <= Math.min(t, w.hi); tt++) {
      el('circle', { cx: x(tt) + cw / 2, cy: py, r: Math.min(5, cw * 0.3), fill: tt === t ? COL.photon : COL.muted }, svg);
    }
    // checks
    var coupledNow = {};
    s.coupled.forEach(function (id) { coupledNow[id] = true; });
    d.checks.forEach(function (c) {
      if (c.first > t || c.last < w.lo || c.first > w.hi) { return; }
      var a = Math.max(c.first, w.lo), z = Math.min(c.last, t, w.hi);
      var row = 1 + (c.level === 'inner' ? c.lane : nIn + c.lane);
      var y0 = rowY(row) + 5, hh = RH - 10;
      var released = c.last < t;
      var g = el('g', { opacity: released ? 0.35 : 1 }, svg);
      el('rect', { x: x(a) + 1, y: y0, width: (z - a + 1) * cw - 2, height: hh, fill: COL[c.level], rx: 2 }, g);
      for (var q = a; q <= z; q++) {
        var p = c.ops[String(q)];
        if (!p) { continue; }
        if (q === t && coupledNow[c.id]) {
          el('rect', { x: x(q) + 1.5, y: y0 - 2, width: cw - 3, height: hh + 4, fill: 'none', stroke: COL.ink, 'stroke-width': 1.6 }, g);
        }
        el('text', { x: x(q) + cw / 2, y: y0 + hh / 2 + fs * 0.36, 'text-anchor': 'middle', 'class': 'st-pauli', 'font-size': fs }, g, p);
      }
      if (released) {
        // measured and freed at its last photon: end mark
        el('rect', { x: x(c.last) + cw - 5, y: y0 - 2, width: 4, height: hh + 4, fill: COL.ink }, g);
      }
    });
  };

  Stepper.prototype.renderProfile = function () {
    var d = this.data, svg = this.prof, t = this.t, P = this.profileData, N = this.N;
    while (svg.firstChild) { svg.removeChild(svg.firstChild); }
    var W = 880, H = 150, L = 178, R = 70, T = 14, B = 34;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    var ymax = d.peak + 1;
    var cw = (W - L - R) / N;
    function x(tt) { return L + (tt - 1) * cw; }
    function y(v) { return T + (H - T - B) * (1 - v / ymax); }
    var w = this.window();
    if (d.code === 'nested') {
      el('rect', { x: x(w.lo), y: T, width: (w.hi - w.lo + 1) * cw, height: H - T - B, fill: '#f5f5f5' }, svg);
    }
    function path(upto) {
      var s = '';
      for (var i = 1; i <= upto; i++) {
        s += (i === 1 ? 'M' : 'L') + x(i).toFixed(2) + ' ' + y(P[i - 1]).toFixed(2) + ' L' + (x(i) + cw).toFixed(2) + ' ' + y(P[i - 1]).toFixed(2) + ' ';
      }
      return s;
    }
    el('path', { d: path(N), fill: 'none', stroke: '#c4c4c4', 'stroke-width': 1.3 }, svg);
    el('path', { d: path(t), fill: 'none', stroke: COL.ink, 'stroke-width': 1.6 }, svg);
    el('line', { x1: x(t) + cw / 2, x2: x(t) + cw / 2, y1: T, y2: H - B, stroke: COL.muted, 'stroke-width': 2 }, svg);
    // axes
    el('line', { x1: L, x2: L, y1: T, y2: H - B, stroke: COL.ink }, svg);
    el('line', { x1: L, x2: W - R, y1: H - B, y2: H - B, stroke: COL.ink }, svg);
    for (var v = 0; v <= d.peak; v++) {
      if (d.peak > 6 && v % 3 !== 0) { continue; }
      el('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end', 'class': 'st-tick' }, svg, String(v));
    }
    el('text', { x: W - R + 6, y: y(d.peak) + 4, 'class': 'st-tick' }, svg, 'peak ' + d.peak);
    var ticks = d.code === 'nested' ? [1, 100, 200, 300, 399] : [1, 10, 20, 30, 40, 50, 60];
    ticks.forEach(function (tt) {
      el('text', { x: x(tt) + cw / 2, y: H - B + 16, 'text-anchor': 'middle', 'class': 'st-tick' }, svg, String(tt));
    });
    el('text', { x: L + (W - L - R) / 2, y: H - 2, 'text-anchor': 'middle', 'class': 'st-axlab' }, svg, 'arrival');
    el('text', { x: 12, y: T + (H - T - B) / 2, 'class': 'st-axlab', transform: 'rotate(-90 12 ' + (T + (H - T - B) / 2) + ')', 'text-anchor': 'middle' }, svg, 'memories in use');
  };

  root.CodesStepper = Stepper;
  document.addEventListener('DOMContentLoaded', function () {
    var a = document.getElementById('nested-stepper');
    var b = document.getElementById('stream-stepper');
    root.codesSteppers = {};
    if (a && root.CODES_NESTED) { root.codesSteppers.nested = new Stepper(a, root.CODES_NESTED); }
    if (b && root.CODES_STREAM) { root.codesSteppers.stream = new Stepper(b, root.CODES_STREAM); }
  });
})(typeof window !== 'undefined' ? window : this);
