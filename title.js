/* Page title entrance, played once when a page opens.
   The big heading is drafted like a drawing, then detected like light on a
   SPAD array:
     1. guide lines are ruled at the baseline, the capital height and the
        small-capital (or lowercase) height;
     2. each letter is traced as a thin outline, left to right;
     3. fine pixels fire inside the outlines, each with a short light flash;
     4. the letters fill in solid while the pixels and guide lines fade away.
   A copy of every letter is laid exactly over the real heading, which stays in
   the page the whole time, so selecting, copying and screen readers always use
   the real text, and the hand-over at the end cannot be seen.
   Nothing plays for people who ask for reduced motion (the page never adds the
   "intro" class then), or when the heading font is slow to arrive. */
(function () {
  var root = document.documentElement;
  if (!root.classList.contains('intro')) return;
  clearTimeout(window.__introSafety);

  var titles = [].slice.call(document.querySelectorAll('h1.name, h1.page-title'));
  var able = window.requestAnimationFrame && document.fonts && document.fonts.load &&
    window.CSS && CSS.supports && CSS.supports('clip-path', 'inset(0 0 0 0)');
  if (!titles.length || !able) { root.classList.remove('intro'); return; }
  titles.forEach(function (el) { el.classList.add('intro-hide'); });
  root.classList.remove('intro');

  var STEP = 38;                  // ms from one letter to the next
  var LINE = 420;                 // ms to rule a guide line
  var TRACE0 = 80, TRACE = 180;   // outline: first start, then duration per letter
  var FIRE0 = 230, SPREAD = 380;  // pixels: first start, then spread per letter
  var FLASH = 180;                // ms for a fresh pixel to settle from its flash
  var FILL0 = 650, FILL = 280;    // solid fill: first start, then duration per letter
  var FADE = 320;                 // ms for the guide lines to fade at the end

  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function easeOut(p) { return 1 - (1 - p) * (1 - p) * (1 - p); }
  function rgbOf(str) { var m = str.match(/[\d.]+/g) || [0, 0, 0]; return [+m[0], +m[1], +m[2]]; }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (+a.toFixed(3)) + ')'; }
  function tint(c, k) {           // mix a colour with white
    return 'rgb(' + Math.round(c[0] + (255 - c[0]) * k) + ',' + Math.round(c[1] + (255 - c[1]) * k) + ',' + Math.round(c[2] + (255 - c[2]) * k) + ')';
  }

  // Text shadow of the heading, split up so it can fade in with the letters.
  function parseShadow(str) {
    if (!str || str === 'none') return null;
    return (str.match(/rgba?\([^)]*\)[^,]*/g) || []).map(function (item) {
      var v = item.match(/rgba?\(([^)]*)\)/)[1].split(',').map(parseFloat);
      return { c: v, a: v.length > 3 ? v[3] : 1, rest: item.replace(/rgba?\([^)]*\)/, '').trim() };
    });
  }
  function shadowAt(list, f) {
    if (!list) return 'none';
    return list.map(function (s) { return rgba(s.c, s.a * f) + ' ' + s.rest; }).join(', ');
  }

  // Where every letter sits, at what size and in what colour, plus the guide heights.
  function measure(el) {
    var box = el.getBoundingClientRect();
    var cs = getComputedStyle(el);
    var size = parseFloat(cs.fontSize);
    // The name is stretched sideways (scaleX in style.css). Screen positions are
    // divided by the stretch to get positions inside the heading.
    var sx = 1, tm = /matrix\(\s*([-\d.e]+)/.exec(cs.transform || '');
    if (tm) sx = parseFloat(tm[1]) || 1;
    var lh = parseFloat(cs.lineHeight);
    if (!(lh > 0)) lh = size * 1.2;
    var probe = document.createElement('span');
    probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    el.insertBefore(probe, el.firstChild);
    var base0 = probe.getBoundingClientRect().top - box.top;   // baseline of the first line
    el.removeChild(probe);

    var ctx = document.createElement('canvas').getContext('2d');
    function font(px) { return cs.fontStyle + ' ' + cs.fontWeight + ' ' + px + 'px ' + cs.fontFamily; }
    function heightOf(px, ch) { ctx.font = font(px); return ctx.measureText(ch).actualBoundingBoxAscent; }

    var chars = [], range = document.createRange(), smallest = size, lower = false, smallTop = 0;
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    for (var node = walker.nextNode(); node; node = walker.nextNode()) {
      var ps = getComputedStyle(node.parentNode);
      var fs = parseFloat(ps.fontSize);
      var upper = ps.textTransform === 'uppercase';
      var sw = parseFloat(ps.webkitTextStrokeWidth) || 0;   // outline that thickens small capitals
      var raise = parseFloat(ps.verticalAlign) || 0;        // and the lift that keeps them on the baseline
      if (fs < size - 0.5 && fs < smallest) { smallest = fs; smallTop = raise + sw / 2; }
      for (var i = 0; i < node.data.length; i++) {
        var ch = node.data.charAt(i);
        if (/\s/.test(ch)) continue;
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        var r = range.getBoundingClientRect();
        var lineTop = Math.floor((r.top - box.top + r.height / 2) / lh) * lh;
        var text = upper ? ch.toUpperCase() : ch;
        if (text !== text.toUpperCase()) lower = true;
        chars.push({
          text: text, x: (r.left - box.left) / sx, w: r.width / sx, lineTop: lineTop, base: lineTop + base0,
          fs: fs, lh: ps.lineHeight, va: ps.verticalAlign, raise: raise, sw: sw,
          font: font(fs), color: rgbOf(ps.color), fill: 0
        });
      }
    }
    return {
      box: box, size: size, lh: lh, sx: sx, chars: chars, shadow: parseShadow(cs.textShadow),
      capH: heightOf(size, 'H'),
      // third guide: top of the small capitals, or else the lowercase height
      midH: smallest < size ? heightOf(smallest, 'H') + smallTop : lower ? heightOf(size, 'x') : 0
    };
  }

  // Round a position inside the heading so that it lands on a whole device pixel.
  function snap(v, origin, dpr) { return Math.round((origin + v) * dpr) / dpr - origin; }

  function ruleGuides(M, layer, dpr) {
    var lines = [], byTop = {}, out = [];
    M.chars.forEach(function (c) {
      var L = byTop[c.lineTop];
      if (!L) { L = byTop[c.lineTop] = { base: c.base, x0: c.x, x1: c.x + c.w }; lines.push(L); }
      L.x0 = Math.min(L.x0, c.x);
      L.x1 = Math.max(L.x1, c.x + c.w);
    });
    var ext = 0.3 * M.size;
    lines.forEach(function (L) {
      var marks = [[L.base, 'base'], [L.base - M.capH, 'cap']];
      if (M.midH) marks.push([L.base - M.midH, 'mid']);
      marks.forEach(function (m, k) {
        var s = document.createElement('span');
        s.className = 'intro-guide ' + m[1];
        s.style.left = (L.x0 - ext) + 'px';
        s.style.width = (L.x1 - L.x0 + 2 * ext) + 'px';
        // the baseline sits just under the letters, the other lines just above their tops
        s.style.top = snap(m[0] - (m[1] === 'base' ? 0 : 1), M.box.top, dpr) + 'px';
        layer.appendChild(s);
        out.push({ el: s, delay: k * 70 });
      });
    });
    return out;
  }

  function makePixels(M, layer, dpr) {
    var sx = M.sx;
    var dev = Math.max(3, Math.round(M.size / 22 * dpr));   // pixel pitch on screen, in device pixels
    // The same pitch inside the heading. Across, it is divided by the stretch,
    // so the pixels still come out square and sharp on screen.
    var cellX = dev / (dpr * sx), cellY = dev / dpr;
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    M.chars.forEach(function (c) {
      minX = Math.min(minX, c.x);
      maxX = Math.max(maxX, c.x + c.w);
      minY = Math.min(minY, c.base - 0.9 * M.size);
      maxY = Math.max(maxY, c.base + 0.3 * M.size);
    });
    minX -= 0.15 * M.size;
    maxX += 0.15 * M.size;
    var ox = (Math.floor((M.box.left + minX * sx) * dpr) / dpr - M.box.left) / sx;
    var oy = Math.floor((M.box.top + minY) * dpr) / dpr - M.box.top;
    var cols = Math.ceil((maxX - ox) / cellX), rows = Math.ceil((maxY - oy) / cellY);
    var W = cols * dev, H = rows * dev;

    // Letter shapes at device resolution, to decide which pixels each letter covers
    var mask = document.createElement('canvas');
    mask.width = W;
    mask.height = H;
    var mx = mask.getContext('2d');
    mx.setTransform(dpr * sx, 0, 0, dpr, -ox * dpr * sx, -oy * dpr);
    mx.textBaseline = 'alphabetic';
    mx.lineJoin = 'miter';
    M.chars.forEach(function (c) {
      mx.font = c.font;
      mx.fillText(c.text, c.x, c.base - c.raise);
      if (c.sw) { mx.lineWidth = c.sw; mx.strokeText(c.text, c.x, c.base - c.raise); }
    });
    var data = mx.getImageData(0, 0, W, H).data;

    var cells = [], need = 0.5 * dev * dev * 255;
    for (var gy = 0; gy < rows; gy++) {
      for (var gx = 0; gx < cols; gx++) {
        var sum = 0;
        for (var yy = gy * dev; yy < gy * dev + dev; yy++) {
          var row = yy * W;
          for (var xx = gx * dev; xx < gx * dev + dev; xx++) sum += data[(row + xx) * 4 + 3];
        }
        if (sum < need) continue;
        var cx = ox + (gx + 0.5) * cellX, li = 0, best = Infinity;
        for (var q = 0; q < M.chars.length; q++) {
          var d = Math.abs(cx - (M.chars[q].x + M.chars[q].w / 2));
          if (d < best) { best = d; li = q; }
        }
        var c = M.chars[li];
        var u = 0.75 * Math.random() + 0.25 * clamp((cx - c.x) / c.w);
        cells.push({ x: gx * dev, y: gy * dev, i: li, at: FIRE0 + li * STEP + u * SPREAD });
      }
    }

    var cv = document.createElement('canvas');
    cv.className = 'intro-pixels';
    cv.width = W;
    cv.height = H;
    cv.style.left = ox + 'px';
    cv.style.top = oy + 'px';
    cv.style.width = W / (dpr * sx) + 'px';
    cv.style.height = H / dpr + 'px';
    layer.appendChild(cv);
    var g = cv.getContext('2d');
    // Colour of each letter, from a light flash (8) down to its own colour (0)
    var shades = M.chars.map(function (c) {
      var list = [];
      for (var k = 0; k <= 8; k++) list.push(tint(c.color, 0.6 * k / 8));
      return list;
    });

    return function draw(t) {
      g.clearRect(0, 0, W, H);
      var alpha = -1, style = '';
      for (var k = 0; k < cells.length; k++) {
        var p = cells[k], age = t - p.at;
        if (age < 0) continue;
        var vis = 1 - M.chars[p.i].fill;   // pixels give way as the letter fills in
        if (vis <= 0) continue;
        if (vis !== alpha) { g.globalAlpha = alpha = vis; }
        var st = shades[p.i][age < FLASH ? Math.round(8 * (1 - age / FLASH)) : 0];
        if (st !== style) { g.fillStyle = style = st; }
        g.fillRect(p.x, p.y, dev - 1, dev - 1);
      }
      g.globalAlpha = 1;
    };
  }

  // One copy per letter, with the same size, line height and baseline as the real one.
  function copyLetters(M, layer) {
    M.chars.forEach(function (c) {
      var o = document.createElement('span');
      o.className = 'intro-ch';
      o.style.left = c.x + 'px';
      o.style.top = c.lineTop + 'px';
      o.style.height = M.lh + 'px';
      o.style.lineHeight = M.lh + 'px';
      var inner = document.createElement('span');
      inner.style.fontSize = c.fs + 'px';
      inner.style.lineHeight = c.lh;
      inner.style.verticalAlign = c.va;
      inner.textContent = c.text;
      o.appendChild(inner);
      layer.appendChild(o);
      c.el = o;
    });
  }

  function play(el) {
    var M = measure(el);
    if (!M.chars.length) { el.classList.remove('intro-hide'); return; }
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var layer = document.createElement('span');
    layer.className = 'intro-layer';
    layer.setAttribute('aria-hidden', 'true');
    var guides = ruleGuides(M, layer, dpr);
    var drawPixels = makePixels(M, layer, dpr);
    copyLetters(M, layer);

    var n = M.chars.length;
    var fillEnd = FILL0 + STEP * (n - 1) + FILL;
    var fade0 = fillEnd - 120, total = fade0 + FADE;

    function update(t) {
      var gone = clamp((t - fade0) / FADE);
      guides.forEach(function (gd) {
        gd.el.style.transform = 'scaleX(' + easeOut(clamp((t - gd.delay) / LINE)).toFixed(4) + ')';
        gd.el.style.opacity = (1 - gone).toFixed(3);
      });
      M.chars.forEach(function (c, i) {
        var s = c.el.style;
        var tr = clamp((t - TRACE0 - i * STEP) / TRACE);
        var f = easeOut(clamp((t - FILL0 - i * STEP) / FILL));
        c.fill = f;
        // the outline is uncovered from left to right, like a pen tracing it
        s.clipPath = tr < 1 ? 'inset(-30% ' + (115 - 130 * easeOut(tr)).toFixed(2) + '% -30% -15%)' : 'none';
        s.color = rgba(c.color, f);
        // A thin 1px outline while drawing. Plain letters drop it as they fill in;
        // small capitals grow it into the thickening outline they keep for good.
        s.setProperty('-webkit-text-stroke', c.sw
          ? (1 + (c.sw - 1) * f).toFixed(3) + 'px ' + rgba(c.color, 1)
          : f < 1 ? '1px ' + rgba(c.color, 1 - f) : '0px transparent');
        s.textShadow = shadowAt(M.shadow, f);
      });
      drawPixels(t);
    }

    update(0);
    el.appendChild(layer);
    var t0 = -1;
    requestAnimationFrame(function tick(now) {
      if (t0 < 0) t0 = now;
      var t = now - t0;
      if (t >= total) {
        // The copy now looks exactly like the heading, so swap them in one frame.
        el.removeChild(layer);
        el.classList.remove('intro-hide');
        return;
      }
      update(t);
      requestAnimationFrame(tick);
    });
  }

  // Wait for the heading font, but not for long: after 1.5 s the titles simply appear.
  var started = false;
  function showPlain() {
    if (started) return;
    started = true;
    titles.forEach(function (el) { el.classList.remove('intro-hide'); });
  }
  var giveUp = setTimeout(showPlain, 1500);
  var family = getComputedStyle(titles[0]).fontFamily;
  document.fonts.load('700 16px ' + family, titles.map(function (el) { return el.textContent; }).join('')).then(function () {
    if (started) return;
    started = true;
    clearTimeout(giveUp);
    titles.forEach(function (el) {
      try { play(el); } catch (e) { el.classList.remove('intro-hide'); }
    });
  }, showPlain);
})();
