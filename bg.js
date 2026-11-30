/* Background: faint single-photon "detections" that light up and fade on the
   page, like pixels of a SPAD array catching stray photons. Uses the site's
   Yonsei blue and MIT red at low strength. Turned off for reduced motion. */
(function () {
  if (!window.requestAnimationFrame || !document.body) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var canvas = document.createElement('canvas');
  canvas.className = 'bg-photons';
  canvas.setAttribute('aria-hidden', 'true');
  var ctx = canvas.getContext('2d');
  if (!ctx) return;
  document.body.insertBefore(canvas, document.body.firstChild);

  var PITCH = 32;          // spacing of the imaginary pixel grid, in CSS px
  var SIZE = 12;           // size of one lit pixel, in CSS px
  var TEXT_WIDTH = 928;    // width of the text column (58rem)
  var BLUE = '0,51,119', RED = '117,0,20';
  var w = 0, h = 0, cols = 0, rows = 0, spots = [], last = 0, pending = 0, raf = 0;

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

  // New detections per second, about 11 on a laptop screen.
  function rate() { return w * h / 90000; }

  function spawn(now, age) {
    var x = ((Math.random() * cols) | 0) * PITCH + (PITCH - SIZE) / 2;
    var y = ((Math.random() * rows) | 0) * PITCH + (PITCH - SIZE) / 2;
    var life = 1800 + Math.random() * 2200;
    spots.push({
      x: x, y: y, life: life, born: now - (age || 0) * life,
      color: Math.random() < 0.3 ? RED : BLUE,
      peak: (0.24 + Math.random() * 0.2) * strengthAt(x + SIZE / 2)
    });
  }

  function frame(now) {
    if (!last) last = now;
    var dt = Math.min(now - last, 100);
    last = now;
    pending += rate() * dt / 1000;
    while (pending >= 1) { spawn(now); pending -= 1; }
    ctx.clearRect(0, 0, w, h);
    for (var i = spots.length - 1; i >= 0; i--) {
      var s = spots[i], age = (now - s.born) / s.life;
      if (age >= 1) { spots.splice(i, 1); continue; }
      var a = age < 0.1 ? age / 0.1 : Math.pow((1 - age) / 0.9, 1.5);
      ctx.fillStyle = 'rgba(' + s.color + ',' + (s.peak * a).toFixed(3) + ')';
      ctx.fillRect(s.x, s.y, SIZE, SIZE);
    }
    raf = requestAnimationFrame(frame);
  }

  function start() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
  function stop() { cancelAnimationFrame(raf); raf = 0; }

  resize();
  var now = performance.now();
  var initial = Math.round(rate() * 2.8);
  for (var k = 0; k < initial; k++) spawn(now, Math.random());
  start();

  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
})();
