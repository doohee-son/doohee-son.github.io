/* Background: faint single-photon "detections" that light up and fade on the
   page, like pixels of a SPAD array catching stray photons. Squares in faint
   MIT Red mixed with MIT Bright Red, and tall diamonds in MIT Silver Gray, all in
   mixed sizes and never overlapping. Turned off for reduced motion. */
(function () {
  if (!window.requestAnimationFrame || !document.body) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var canvas = document.createElement('canvas');
  canvas.className = 'bg-photons';
  canvas.setAttribute('aria-hidden', 'true');
  var ctx = canvas.getContext('2d');
  if (!ctx) return;
  document.body.insertBefore(canvas, document.body.firstChild);

  var PITCH = 48;                          // spacing of the imaginary pixel grid, in CSS px
  var SQUARE_SIZES = [18, 22, 26, 32, 38]; // red squares, in CSS px (no tiny ones: they looked fussy)
  var DIAMOND_WIDTHS = [14, 17, 21, 25, 30];
  var DIAMOND_STRETCH = 1.6;               // diamonds are this many times taller than wide
  var DIAMOND_SHARE = 0.4;                 // share of shapes drawn as diamonds
  var GAP = 8;                             // minimum space between any two shapes, in CSS px
  var TEXT_WIDTH = 928;                    // width of the text column (58rem)
  var RED = '117,0,20';                    // MIT Red, drawn faint
  var BRIGHT = '255,20,35';                // MIT Bright Red, drawn fainter still
  var BRIGHT_SHARE = 0.4;                  // share of squares in Bright Red
  var GREY = '139,149,158';                // MIT Silver Gray
  var LIFE = 3000, LIFE_SPREAD = 2000;     // each shape glows for 3 to 5 s
  var w = 0, h = 0, cols = 0, rows = 0, shapes = [], last = 0, pending = 0, raf = 0;

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = Math.ceil(w / PITCH);
    rows = Math.ceil(h / PITCH);
  }

  // Weaker behind the text column, stronger in the side margins.
  function strengthAt(x) {
    var half = Math.min(TEXT_WIDTH, w) / 2;
    var d = Math.abs(x - w / 2) - (half - 80);
    if (d <= 0) return 0.45;
    return Math.min(1, 0.45 + d / 160 * 0.55);
  }

  // New shapes per second, about 6 on a laptop screen. Shapes live half as long as they
  // used to and twice as many start, so they twinkle twice as fast with as many on screen.
  function rate() { return w * h / 165000; }

  // True if a box with this centre and half-size would touch any shape on screen.
  function overlaps(cx, cy, hx, hy) {
    for (var i = 0; i < shapes.length; i++) {
      var o = shapes[i];
      if (Math.abs(o.cx - cx) < o.hx + hx + GAP && Math.abs(o.cy - cy) < o.hy + hy + GAP) return true;
    }
    return false;
  }

  function spawn(now, age) {
    var diamond = Math.random() < DIAMOND_SHARE;
    var sw, sh;
    if (diamond) {
      sw = DIAMOND_WIDTHS[(Math.random() * DIAMOND_WIDTHS.length) | 0];
      sh = sw * DIAMOND_STRETCH;
    } else {
      sw = sh = SQUARE_SIZES[(Math.random() * SQUARE_SIZES.length) | 0];
    }
    for (var tries = 0; tries < 12; tries++) {
      var cx = ((Math.random() * cols) | 0) * PITCH + PITCH / 2;
      var cy = ((Math.random() * rows) | 0) * PITCH + PITCH / 2;
      if (overlaps(cx, cy, sw / 2, sh / 2)) continue;
      var life = LIFE + Math.random() * LIFE_SPREAD;
      // Silver Gray is lighter than the old grey, so the diamonds get a little more
      // opacity to stay as visible as before. Bright Red is much louder than MIT Red,
      // so its squares get less.
      var bright = !diamond && Math.random() < BRIGHT_SHARE;
      var peak = diamond
        ? (0.42 + Math.random() * 0.21)
        : (0.24 + Math.random() * 0.2) * (sw > 30 ? 0.85 : 1) * (bright ? 0.55 : 1);
      shapes.push({
        cx: cx, cy: cy, hx: sw / 2, hy: sh / 2, diamond: diamond,
        color: diamond ? GREY : bright ? BRIGHT : RED,
        life: life, born: now - (age || 0) * life,
        peak: peak * strengthAt(cx)
      });
      return;
    }
  }

  function drawDiamond(s) {
    ctx.beginPath();
    ctx.moveTo(s.cx, s.cy - s.hy);
    ctx.lineTo(s.cx + s.hx, s.cy);
    ctx.lineTo(s.cx, s.cy + s.hy);
    ctx.lineTo(s.cx - s.hx, s.cy);
    ctx.closePath();
    ctx.fill();
  }

  function frame(now) {
    if (!last) last = now;
    var dt = Math.min(now - last, 100);
    last = now;
    pending += rate() * dt / 1000;
    while (pending >= 1) { spawn(now); pending -= 1; }

    ctx.clearRect(0, 0, w, h);
    for (var i = shapes.length - 1; i >= 0; i--) {
      var s = shapes[i], age = (now - s.born) / s.life;
      if (age >= 1) { shapes.splice(i, 1); continue; }
      var a = Math.sin(Math.PI * age);   // slow fade in, then slow fade out
      ctx.fillStyle = 'rgba(' + s.color + ',' + (s.peak * a).toFixed(3) + ')';
      if (s.diamond) drawDiamond(s);
      else ctx.fillRect(s.cx - s.hx, s.cy - s.hy, s.hx * 2, s.hy * 2);
    }
    raf = requestAnimationFrame(frame);
  }

  function start() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
  function stop() { cancelAnimationFrame(raf); raf = 0; }

  resize();
  var now = performance.now();
  for (var k = Math.round(rate() * (LIFE + LIFE_SPREAD / 2) / 1000); k > 0; k--) spawn(now, Math.random());
  start();

  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
})();
