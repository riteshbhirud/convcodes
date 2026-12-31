/* Shared helpers. Okabe and Ito palette; one colour per series, no second encoding. */
var OI = {
  blue: '#0072B2', orange: '#E69F00', vermillion: '#D55E00', green: '#009E73',
  sky: '#56B4E9', purple: '#CC79A7', yellow: '#F0E442', black: '#000000', grey: '#7a7a7a'
};

var JOINT_LABEL = 'assuming each cell holds about 6,678 reflections, as in the Shiina et al. design; cells at other spacings may differ';

/* Rounding used on every page: below 0.1 one significant figure, below 11 two decimals, otherwise three significant figures. */
function fmtPpm(v) {
  if (v === null || v === undefined) { return null; }
  if (v < 0.1) { return Number(v.toPrecision(1)).toString(); }
  if (v < 11) { return v.toFixed(2); }
  return Number(v.toPrecision(3)).toString();
}

function fmtInt(v) {
  return Math.round(v).toLocaleString('en-US');
}

function baseLayout(xTitle, yTitle) {
  return {
    font: { family: '"Helvetica Neue", Helvetica, Arial, sans-serif', size: 14, color: '#1a1a1a' },
    margin: { l: 84, r: 24, t: 16, b: 64 },
    paper_bgcolor: '#ffffff',
    plot_bgcolor: '#ffffff',
    hovermode: 'closest',
    hoverlabel: { bgcolor: '#ffffff', bordercolor: '#7a7a7a', font: { size: 13 }, align: 'left' },
    legend: { orientation: 'h', x: 0, y: -0.2, xanchor: 'left', yanchor: 'top' },
    xaxis: { title: { text: xTitle }, showgrid: false, zeroline: false, showline: true, linecolor: '#1a1a1a', ticks: 'outside' },
    yaxis: { title: { text: yTitle }, showgrid: false, zeroline: false, showline: true, linecolor: '#1a1a1a', ticks: 'outside' }
  };
}

var PLOT_CONFIG = { displayModeBar: false, responsive: true };

/* Horizontal reference lines for measured mirror losses (grey, dotted, labelled at the right). */
function referenceLines(xmin, xmax) {
  var refs = [
    { y: 120, label: '120 ppm, multipass cell built by Guo et al. (562.7 nm, in air, 378 reflections)' },
    { y: 8.17, label: '8.17 ppm, value assumed in the Shiina et al. design (LIGO end mirrors, 1064 nm)' },
    { y: 1.6, label: '1.6 ppm, lowest mirror loss we have found reported (Rempe et al. 1992, 852 nm, 4 mm cavity)' }
  ];
  var shapes = [], annotations = [];
  refs.forEach(function (r) {
    shapes.push({ type: 'line', xref: 'paper', x0: 0, x1: 1, yref: 'y', y0: r.y, y1: r.y,
      line: { color: OI.grey, width: 1.2, dash: 'dot' } });
    annotations.push({ xref: 'paper', x: 0.995, xanchor: 'right', yref: 'y', y: Math.log10(r.y), yanchor: 'bottom',
      text: r.label, showarrow: false, font: { size: 11.5, color: '#4a4a4a' } });
  });
  return { shapes: shapes, annotations: annotations };
}

/* Text colour for a direct label: the series colour, darkened where the colour itself is too light to read as text. */
function labelColour(c) {
  return { '#E69F00': '#9a6400', '#F0E442': '#7a7000', '#56B4E9': '#1f6f9e', '#009E73': '#006e50' }[c] || c;
}

/* Direct labels at given points (x in axis units, y in axis units: log10 for a log axis), pushed apart vertically
   so that no two are closer than 16 px. The legend is switched off. */
function directLabels(layout, items, heightPx) {
  var h = heightPx || 450, m = layout.margin, px = Math.max(100, h - m.t - m.b);
  var rg = layout.yaxis.range, gap = 16 * (rg[1] - rg[0]) / px;
  var its = items.map(function (it) { return Object.assign({}, it); }).sort(function (a, b) { return a.y - b.y; });
  for (var i = 1; i < its.length; i++) { if (its[i].y - its[i - 1].y < gap) { its[i].y = its[i - 1].y + gap; } }
  var over = its.length ? its[its.length - 1].y - (rg[1] - gap / 2) : 0;
  if (over > 0) { its.forEach(function (it) { it.y -= over; }); }
  layout.showlegend = false;
  layout.annotations = (layout.annotations || []).concat(its.map(function (it) {
    return { xref: 'x', yref: 'y', x: it.x, y: it.y, xanchor: it.xanchor || 'left', yanchor: 'middle', xshift: it.xshift === undefined ? 8 : it.xshift,
      text: it.text, showarrow: false, align: 'left', font: { size: 12.5, color: labelColour(it.color) } };
  }));
}
