// Sets the language before first paint (the site CSP blocks inline scripts, hence a file).
// The app has a single dark theme, so there is no theme to pick here.
(function () {
  try {
    var l = localStorage.getItem('qist-lang');
    if (l === 'en') { document.documentElement.lang = 'en'; document.documentElement.dir = 'ltr'; }
    // the prerendered first screen is the Arabic home page; hide it anywhere else
    var h = location.hash;
    if (l === 'en' || !(h === '' || h === '#' || h === '#/')) document.documentElement.setAttribute('data-noboot', '');
  } catch (e) {}
})();
