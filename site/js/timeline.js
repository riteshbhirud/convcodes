/* Protocol timeline: space (distance along the link) and time for three schemes.
   Hold of Bob's photon in the delay line: tau_h = 2 x distance x 1.5 / c (light time of the link, fiber index 1.5).
   ZALM (source at the midpoint): each node's memory waits tau_h / 2 for the far node's herald.
   Delay line with confirmation: Alice holds tau_h + t_L until Bob's answer; Bob holds a kept qubit tau_h / 2 until Alice has it.
   Delay line with one-way codes: nothing comes back from Bob; Alice's hold is set by her code, not by the distance. */
var TimelineModel = (function () {
  var P = (typeof window !== 'undefined' && window.TIMELINE_PARAMS) ? window.TIMELINE_PARAMS :
    { n_fiber: 1.5, c_km_s: 299792.458, t_load_us: 1.0, x_min_km: 50, x_max_km: 300 };
  function holdMs(xKm) { return 2 * xKm * P.n_fiber / P.c_km_s * 1e3; }
  /* times in ms, positions in km; Alice at 0, Bob at x */
  function schedule(scheme, x) {
    var h = holdMs(x), tau = h / 2, tl = P.t_load_us * 1e-3;
    var ev = { x: x, hold: h, tLoad: tl, photons: [], messages: [], memories: [], loads: [], delay: null };
    if (scheme === 'zalm') {
      ev.source = x / 2;
      ev.photons.push({ x0: x / 2, t0: 0, x1: 0, t1: tau / 2 }, { x0: x / 2, t0: 0, x1: x, t1: tau / 2 });
      ev.loads.push({ x: 0, t: tau / 2, who: 'Alice' }, { x: x, t: tau / 2, who: 'Bob' });
      ev.messages.push({ x0: 0, t0: tau / 2, x1: x, t1: 1.5 * tau, what: "Alice's herald" },
        { x0: x, t0: tau / 2, x1: 0, t1: 1.5 * tau, what: "Bob's herald" });
      ev.memories.push({ x: 0, t0: tau / 2, t1: 1.5 * tau, who: 'Alice', wait: h / 2 },
        { x: x, t0: tau / 2, t1: 1.5 * tau, who: 'Bob', wait: h / 2 });
      return ev;
    }
    ev.source = x;
    ev.photons.push({ x0: x, t0: 0, x1: 0, t1: tau });
    ev.delay = { x: x, t0: 0, t1: h };
    ev.loads.push({ x: 0, t: tau, who: 'Alice' }, { x: x, t: h, who: 'Bob' });
    ev.messages.push({ x0: 0, t0: tau, x1: x, t1: h, what: scheme === 'conf' ? "Alice's herald" : "Alice's herald, then her check outcomes" });
    if (scheme === 'conf') {
      ev.messages.push({ x0: x, t0: h + tl, x1: 0, t1: h + tl + tau, what: "Bob's answer: keep or reset" });
      ev.memories.push({ x: 0, t0: tau, t1: tau + h + tl, who: 'Alice', wait: h + tl },
        { x: x, t0: h + tl, t1: h + tl + tau, who: 'Bob', wait: h / 2 });
    } else {
      ev.memories.push({ x: 0, t0: tau, t1: null, who: 'Alice', wait: null });
    }
    return ev;
  }
  return { P: P, holdMs: holdMs, schedule: schedule };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { TimelineModel: TimelineModel };
}

if (typeof document !== 'undefined') {
  (function () {
    var TM = TimelineModel;
    var COL = { photon: '#0072B2', msg: '#E69F00', mem: '#009E73', load: '#000000', axis: '#1a1a1a', muted: '#4a4a4a' };
    var SCHEMES = [
      { id: 'zalm', title: 'ZALM', sub: 'source at the midpoint' },
      { id: 'conf', title: 'Delay line with confirmation', sub: 'source at Bob' },
      { id: 'oneway', title: 'Delay line with one-way codes', sub: 'source at Bob; nothing comes back to Alice' }
    ];
    var W = 360, H = 540, ML = 46, MR = 30, MT = 84, MB = 40, TMAX = 5;
    var state = { x: 171 };
    function $(id) { return document.getElementById(id); }
    function ms(v) { return v.toFixed(3); }

    if (typeof d3 === 'undefined') {
      $('tlReadout').textContent = 'The drawing library did not load; the timeline needs it.';
      return;
    }

    var panels = SCHEMES.map(function (s) {
      var wrap = d3.select('#tlPanels').append('figure').attr('class', 'tl-panel');
      var svg = wrap.append('svg').attr('viewBox', '0 0 ' + W + ' ' + H).attr('role', 'img')
        .attr('aria-label', s.title + ': distance along the link across, time down');
      svg.append('text').attr('class', 'tl-title').attr('x', ML).attr('y', 18).text(s.title);
      svg.append('text').attr('class', 'tl-sub').attr('x', ML).attr('y', 36).text(s.sub);
      var g = svg.append('g');
      return { s: s, svg: svg, g: g };
    });

    var xs = d3.scaleLinear().domain([0, 300]).range([ML, W - MR]);
    var ys = d3.scaleLinear().domain([0, TMAX]).range([MT, H - MB]);

    function draw(p) {
      var ev = TM.schedule(p.s.id, state.x);
      var g = p.g;
      var bobRight = ev.x < 190;   /* labels at Bob go to his right while there is room */
      g.selectAll('*').remove();
      /* axes: distance across the top, time down the left */
      var ax = g.append('g').attr('class', 'tl-axis').attr('transform', 'translate(0,' + (MT - 24) + ')')
        .call(d3.axisTop(xs).tickValues([0, 100, 200, 300]).tickSize(4).tickFormat(function (v) { return v + ' km'; }));
      ax.selectAll('.tick text').attr('text-anchor', function (v) { return v === 0 ? 'start' : v === 300 ? 'end' : 'middle'; });
      ax.select('.domain').remove();
      var ay = g.append('g').attr('class', 'tl-axis').attr('transform', 'translate(' + (ML - 10) + ',0)')
        .call(d3.axisLeft(ys).ticks(5).tickSize(4).tickFormat(function (v) { return v; }));
      ay.select('.domain').remove();
      g.append('text').attr('class', 'tl-axlabel').attr('transform', 'translate(12,' + ((MT + H - MB) / 2) + ') rotate(-90)')
        .attr('text-anchor', 'middle').text('time (ms)');
      /* node positions */
      [{ x: 0, name: 'Alice' }, { x: ev.x, name: 'Bob' }].forEach(function (n) {
        g.append('line').attr('class', 'tl-node').attr('x1', xs(n.x)).attr('x2', xs(n.x)).attr('y1', ys(0)).attr('y2', ys(TMAX));
        g.append('text').attr('class', 'tl-nodename').attr('x', xs(n.x)).attr('y', H - MB + 18)
          .attr('text-anchor', 'middle').text(n.name);
      });
      g.append('text').attr('class', 'tl-src').attr('x', xs(ev.source)).attr('y', ys(0) - 6).attr('text-anchor', ev.source === ev.x ? 'end' : 'middle')
        .text('source');
      /* delay line: Bob's photon stays at Bob while time passes */
      if (ev.delay) {
        g.append('line').attr('class', 'tl-delay').attr('x1', xs(ev.x) + 5).attr('x2', xs(ev.x) + 5)
          .attr('y1', ys(ev.delay.t0)).attr('y2', ys(ev.delay.t1)).attr('stroke', COL.photon)
          .append('title').text("Bob's photon in the delay line for " + ms(ev.hold) + ' ms');
        g.append('text').attr('class', 'tl-lab').attr('x', xs(ev.x) + (bobRight ? 12 : -6)).attr('y', ys(ev.delay.t1 / 2)).attr('text-anchor', bobRight ? 'start' : 'end')
          .text('delay line ' + ms(ev.hold) + ' ms');
      }
      ev.photons.forEach(function (ph) {
        g.append('line').attr('class', 'tl-photon').attr('x1', xs(ph.x0)).attr('y1', ys(ph.t0)).attr('x2', xs(ph.x1)).attr('y2', ys(ph.t1))
          .attr('stroke', COL.photon).append('title').text('photon in fiber');
      });
      ev.messages.forEach(function (m) {
        g.append('line').attr('class', 'tl-msg').attr('x1', xs(m.x0)).attr('y1', ys(m.t0)).attr('x2', xs(m.x1)).attr('y2', ys(m.t1))
          .attr('stroke', COL.msg).append('title').text(m.what);
      });
      ev.memories.forEach(function (mm) {
        if (mm.wait === null) {   /* hold set by the code, not by the distance: a mark with no length */
          g.append('rect').attr('class', 'tl-memmark').attr('x', xs(mm.x) - 4).attr('y', ys(mm.t0) + 7).attr('width', 8).attr('height', 8)
            .attr('fill', COL.mem).append('title')
            .text("Alice's memory holds her qubits while her code runs; nothing comes back from Bob, so the hold does not grow with the distance");
          return;
        }
        var t1 = mm.t1;
        var off = mm.x === 0 ? 0 : (ev.delay ? -5 : 0);
        g.append('line').attr('class', 'tl-mem').attr('x1', xs(mm.x) + off).attr('x2', xs(mm.x) + off)
          .attr('y1', ys(mm.t0)).attr('y2', ys(t1)).attr('stroke', COL.mem)
          .append('title').text(mm.who + "'s memory holds its qubit " + ms(mm.wait) + ' ms');
        var label = (mm.who === 'Alice' && p.s.id === 'conf' ? 'held ' + ms(mm.wait - ev.tLoad) + ' ms + Bob\'s load time' : 'held ' + ms(mm.wait) + ' ms');
        var atBob = mm.x !== 0;
        g.append('text').attr('class', 'tl-lab tl-memlab').attr('x', atBob ? xs(mm.x) + (bobRight ? 8 : 4 + off) : xs(mm.x) - 4)
          .attr('y', ys(t1) + (atBob ? 32 : 16))
          .attr('text-anchor', atBob && !bobRight ? 'end' : 'start').text(mm.who + ' ' + label);
      });
      ev.loads.forEach(function (l) {
        g.append('circle').attr('cx', xs(l.x)).attr('cy', ys(l.t)).attr('r', 3.6).attr('fill', COL.load)
          .append('title').text(l.who + (p.s.id === 'zalm' || l.who === 'Alice' ? ' converts and loads the photon' : ' loads the photon'));
      });
    }

    function readout() {
      var h = TM.holdMs(state.x), tl = TM.P.t_load_us;
      var rows = [
        ['Bob\'s photon waits in the delay line for', 'no delay line', ms(h) + ' ms', ms(h) + ' ms'],
        ['Alice\'s memory holds her qubit for', ms(h / 2) + ' ms, until Bob\'s herald arrives', ms(h) + ' ms + t<sub>L</sub>, until Bob\'s answer arrives', 'as long as her code\'s checks run; no reply from Bob, so not set by the distance'],
        ['Bob\'s memory holds his qubit for', ms(h / 2) + ' ms, until Alice\'s herald arrives', ms(h / 2) + ' ms, until Alice has his answer, so both know the pair is kept', 'until Alice\'s check outcomes arrive, a time set by the code, not by the distance']
      ];
      var html = '<table class="tl-table"><thead><tr><th scope="col">At ' + state.x + ' km</th>' +
        SCHEMES.map(function (s) { return '<th scope="col">' + s.title + '</th>'; }).join('') + '</tr></thead><tbody>' +
        rows.map(function (r) { return '<tr><th scope="row">' + r[0] + '</th><td>' + r[1] + '</td><td>' + r[2] + '</td><td>' + r[3] + '</td></tr>'; }).join('') +
        '</tbody></table><p class="conditions">Light time only: ' + ms(h) + ' ms = 2 × ' + state.x + ' km × 1.5 / c, with no detector or processing time added. ' +
        't<sub>L</sub> is Bob\'s load time, ' + tl + ' µs in our model, too short to see at this scale.</p>';
      $('tlReadout').innerHTML = html;
    }

    function update() {
      $('tlXv').textContent = state.x + ' km';
      panels.forEach(draw);
      readout();
    }

    $('tlX').addEventListener('input', function () { state.x = Number($('tlX').value); update(); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-km]'), function (b) {
      b.addEventListener('click', function () { state.x = Number(b.getAttribute('data-km')); $('tlX').value = state.x; update(); });
    });
    var m = /x=(\d+)/.exec(window.location.hash);
    if (m && Number(m[1]) >= 50 && Number(m[1]) <= 300) { state.x = Number(m[1]); }
    $('tlX').value = state.x;
    update();
  })();
}
