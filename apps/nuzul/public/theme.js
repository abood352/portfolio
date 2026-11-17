// Sets theme/language before first paint (the site CSP blocks inline scripts, hence a file).
(function () {
  var t = 'light';
  try {
    var s = localStorage.getItem('nuzul-theme');
    t = s === 'dark' || s === 'light' ? s : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    var l = localStorage.getItem('nuzul-lang');
    if (l === 'en') { document.documentElement.lang = 'en'; document.documentElement.dir = 'ltr'; }
    // the prerendered first screen is the Arabic home page; hide it anywhere else
    var h = location.hash;
    if (l === 'en' || !(h === '' || h === '#' || h === '#/')) document.documentElement.setAttribute('data-noboot', '');
  } catch (e) {}
  document.documentElement.dataset.theme = t;
  var m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', t === 'dark' ? '#0f1d1c' : '#f8f1e7');
})();
