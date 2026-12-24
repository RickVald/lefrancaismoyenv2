/* Graphiques SVG sans dépendance (la CSP bloque les scripts de CDN). */
(function(){
  function svg(el, inner, label){
    el.innerHTML = '<svg viewBox="0 0 720 280" style="width:100%;height:auto;display:block" role="img" aria-label="' + label + '">' + inner + '</svg>';
  }
  var txt = function(x, y, s, a, c){ return '<text x="' + x + '" y="' + y + '" font-size="11" text-anchor="' + (a || 'middle') + '" fill="' + (c || '#9ca3af') + '">' + s + '</text>'; };
  var line = function(y){ return '<line x1="46" x2="712" y1="' + y + '" y2="' + y + '" stroke="rgba(255,255,255,.08)"/>'; };
  window.LfmCharts = {
    bars: function(el, o){
      var Y = function(v){ return 250 - (v - o.min) / (o.max - o.min) * 225; }, w = 666 / o.x.length, h = '';
      for (var t = Math.ceil(o.min); t <= o.max; t++) h += line(Y(t)) + txt(40, Y(t) + 4, t + ' %', 'end');
      o.x.forEach(function(x, i){
        var v = o.y[i], a = Y(Math.max(v, 0)), b = Y(Math.min(v, 0)), cx = 46 + w * (i + .5);
        h += '<rect x="' + (cx - w * .38) + '" y="' + a + '" width="' + w * .76 + '" height="' + Math.max(b - a, 1.5) + '" rx="2" fill="' + o.colors[i] + '"><title>' + x + ' : ' + (v > 0 ? '+' : '') + v.toFixed(1).replace('.', ',') + ' %</title></rect>';
        if (i % 2 === (o.x.length - 1) % 2) h += txt(cx, 270, x);
      });
      svg(el, h, o.label);
    },
    lines: function(el, o){
      var x0 = o.x[0], x1 = o.x[o.x.length - 1], h = '';
      var X = function(x){ return 60 + (x - x0) / (x1 - x0) * 635; }, Y = function(v){ return 250 - (v - o.min) / (o.max - o.min) * 215; };
      for (var t = o.min; t <= o.max; t += o.step) h += line(Y(t)) + txt(42, Y(t) + 4, t.toLocaleString('fr-FR'), 'end');
      o.x.forEach(function(x){ if (x % 4 === 0 || x === x1) h += txt(X(x), 270, x); });
      o.series.forEach(function(s, k){
        h += '<polyline fill="none" stroke-width="2.5" stroke="' + s.color + '" points="' + s.y.map(function(v, i){ return X(o.x[i]) + ',' + Y(v); }).join(' ') + '"/>';
        s.y.forEach(function(v, i){ h += '<circle cx="' + X(o.x[i]) + '" cy="' + Y(v) + '" r="4" fill="' + s.color + '"><title>' + o.x[i] + ' : ' + v.toLocaleString('fr-FR') + ' €</title></circle>'; });
        h += '<circle cx="56" cy="' + (12 + k * 17) + '" r="4" fill="' + s.color + '"/>' + txt(66, 16 + k * 17, s.label, 'start', '#d1d5db');
      });
      svg(el, h, o.series[0].label);
    }
  };
})();
