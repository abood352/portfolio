// Applies the saved theme before first paint so the page never flashes the wrong one.
(function () {
  var theme = 'dark';
  try {
    var saved = localStorage.getItem('pf-theme');
    theme = saved === 'light' || saved === 'dark' ? saved : matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } catch (e) {}
  document.documentElement.dataset.theme = theme;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#edebe0' : '#002623');
})();
