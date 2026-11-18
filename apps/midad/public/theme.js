// Sets theme/language before first paint (the site CSP blocks inline scripts, hence a file).
(function () {
  var t = 'light';
  try {
    var s = localStorage.getItem('midad-theme');
    t = s === 'dark' || s === 'light' ? s : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    var l = localStorage.getItem('midad-lang');
    if (l === 'en') { document.documentElement.lang = 'en'; document.documentElement.dir = 'ltr'; }
    // the prerendered first screen is the Arabic home page; hide it anywhere else
    var h = location.hash;
    if (l === 'en' || !(h === '' || h === '#' || h === '#/')) document.documentElement.setAttribute('data-noboot', '');
  } catch (e) {}
  document.documentElement.dataset.theme = t;
  var m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', t === 'dark' ? '#0f1226' : '#f7f1e6');

  // Production build: the app script is listed in <meta name="midad-entry"> (first = entry, rest = modulepreload)
  // and starts after the first frame, so the prerendered first screen paints without competing with the JS.
  // Screens that are not prerendered (other routes, English) start at once.
  var e = document.querySelector('meta[name="midad-entry"]');
  if (!e) return;
  var urls = e.getAttribute('content').split(',');
  var started = false;
  function start() {
    if (started) return;
    started = true;
    urls.forEach(function (u, i) {
      var el = document.createElement(i ? 'link' : 'script');
      if (i) el.rel = 'modulepreload';
      else el.type = 'module';
      el.crossOrigin = '';
      if (i) el.href = u;
      else el.src = u;
      document.head.appendChild(el);
    });
  }
  if (document.documentElement.hasAttribute('data-noboot')) start();
  else {
    // after the first contentful paint; the timeout is only a safety net if the paint entry never arrives
    try {
      new PerformanceObserver(function (list, obs) {
        if (list.getEntriesByName('first-contentful-paint').length) { obs.disconnect(); setTimeout(start, 0); }
      }).observe({ type: 'paint', buffered: true });
    } catch (err) { start(); }
    setTimeout(start, 3000);
  }
})();
