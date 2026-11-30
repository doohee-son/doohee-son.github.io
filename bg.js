/* Background: faint single-photon "detections" that light up and fade on the
   page, like pixels of a SPAD array catching stray photons. Squares and
   diamonds of mixed sizes in faint MIT red, plus grey four-pointed stars for
   the photons themselves. Turned off for reduced motion. */
(function () {
  if (!window.requestAnimationFrame || !document.body) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var canvas = document.createElement('canvas');
  canvas.className = 'bg-photons';
  canvas.setAttribute('aria-hidden', 'true');
  var ctx = canvas.getContext('2d');
  if (!ctx) return;
  document.body.insertBefore(canvas, document.body.firstChild);

  var PITCH = 48;                     // spacing of the imaginary pixel grid, in CSS px
  var SIZES = [12, 16, 20, 24, 30];   // pixel sizes, mixed at random, in CSS px
  var DIAMOND_SHARE = 0.35;           // share of pixels drawn as diamonds
  var STAR_W = 20, STAR_H = 32;       // photon star, taller than wide, always this size
  var GAP = 8;                        // minimum space between any two shapes, in CSS px
  var TEXT_WIDTH = 928;               // width of the text column (58rem)
  var RED = '117,0,20';               // MIT red, drawn faint
  var GREY = '102,102,102';           // site grey for the photon stars
  var w = 0, h = 0, cols = 0, rows = 0;
  var pixels = [], stars = [], last = 0, pendingPixels = 0, pendingStars = 0, raf = 0;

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

  // New shapes per second: about 2.5 pixels and 0.8 stars on a laptop screen.
  function pixelRate() { return w * h / 400000; }
  function starRate() { return w * h / 1200000; }

  // True if a box with this centre and half-size would touch any shape on screen.
  function overlaps(cx, cy, hx, hy) {
    var lists = [pixels, stars];
    for (var l = 0; l < lists.length; l++) {
      for (var i = 0; i < lists[l].length; i++) {
        var o = lists[l][i];
        if (Math.abs(o.cx - cx) < o.hx + hx + GAP && Math.abs(o.cy - cy) < o.hy + hy + GAP) return true;
      }
    }
    return false;
  }

  function spawnPixel(now, age) {
    var size = SIZES[(Math.random() * SIZES.length) | 0];
    var diamond = Math.random() < DIAMOND_SHARE;
    if (diamond) size *= 0.8;               // a turned square looks larger, so shrink it a little
    var half = diamond ? size * 0.7072 : size / 2;
    for (var tries = 0; tries < 12; tries++) {
      var cx = ((Math.random() * cols) | 0) * PITCH + PITCH / 2;
      var cy = ((Math.random() * rows) | 0) * PITCH + PITCH / 2;
      if (overlaps(cx, cy, half, half)) continue;
      var life = 6000 + Math.random() * 4000;   // each pixel glows for 6 to 10 s
      pixels.push({
        cx: cx, cy: cy, hx: half, hy: half, size: size, diamond: diamond,
        life: life, born: now - (age || 0) * life,
        peak: (0.24 + Math.random() * 0.2) * strengthAt(cx) * (size > 24 ? 0.85 : 1)
      });
      return;
    }
  }

  function spawnStar(now, age) {
    for (var tries = 0; tries < 12; tries++) {
      var cx = Math.random() * w, cy = Math.random() * h;
      if (overlaps(cx, cy, STAR_W / 2, STAR_H / 2)) continue;
      var life = 5000 + Math.random() * 3000;   // each photon shows for 5 to 8 s
      stars.push({
        cx: cx, cy: cy, hx: STAR_W / 2, hy: STAR_H / 2,
        life: life, born: now - (age || 0) * life,
        peak: (0.3 + Math.random() * 0.15) * strengthAt(cx)
      });
      return;
    }
  }

  // Four-pointed star with curved, inward sides.
  function drawStar(cx, cy) {
    var k = 0.12, hw = STAR_W / 2, hh = STAR_H / 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - hh);
    ctx.quadraticCurveTo(cx + STAR_W * k, cy - STAR_H * k, cx + hw, cy);
    ctx.quadraticCurveTo(cx + STAR_W * k, cy + STAR_H * k, cx, cy + hh);
    ctx.quadraticCurveTo(cx - STAR_W * k, cy + STAR_H * k, cx - hw, cy);
    ctx.quadraticCurveTo(cx - STAR_W * k, cy - STAR_H * k, cx, cy - hh);
    ctx.closePath();
    ctx.fill();
  }

  function frame(now) {
    if (!last) last = now;
    var dt = Math.min(now - last, 100);
    last = now;
    pendingPixels += pixelRate() * dt / 1000;
    while (pendingPixels >= 1) { spawnPixel(now); pendingPixels -= 1; }
    pendingStars += starRate() * dt / 1000;
    while (pendingStars >= 1) { spawnStar(now); pendingStars -= 1; }

    ctx.clearRect(0, 0, w, h);
    var i, s, age, a;
    for (i = pixels.length - 1; i >= 0; i--) {
      s = pixels[i];
      age = (now - s.born) / s.life;
      if (age >= 1) { pixels.splice(i, 1); continue; }
      a = Math.sin(Math.PI * age);   // slow fade in, then slow fade out
      ctx.fillStyle = 'rgba(' + RED + ',' + (s.peak * a).toFixed(3) + ')';
      if (s.diamond) {
        ctx.save();
        ctx.translate(s.cx, s.cy);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-s.size / 2, -s.size / 2, s.size, s.size);
        ctx.restore();
      } else {
        ctx.fillRect(s.cx - s.size / 2, s.cy - s.size / 2, s.size, s.size);
      }
    }
    for (i = stars.length - 1; i >= 0; i--) {
      s = stars[i];
      age = (now - s.born) / s.life;
      if (age >= 1) { stars.splice(i, 1); continue; }
      a = Math.sin(Math.PI * age);
      ctx.fillStyle = 'rgba(' + GREY + ',' + (s.peak * a).toFixed(3) + ')';
      drawStar(s.cx, s.cy);
    }
    raf = requestAnimationFrame(frame);
  }

  function start() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
  function stop() { cancelAnimationFrame(raf); raf = 0; }

  resize();
  var now = performance.now(), k;
  for (k = Math.round(pixelRate() * 8); k > 0; k--) spawnPixel(now, Math.random());
  for (k = Math.round(starRate() * 6.5); k > 0; k--) spawnStar(now, Math.random());
  start();

  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
})();
