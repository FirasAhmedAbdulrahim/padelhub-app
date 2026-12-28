(function () {
  try {
    var k = 'padelhub-theme';
    var s = localStorage.getItem(k);
    var t =
      s === 'zenburn-light' || s === 'zenburn-dark'
        ? s
        : matchMedia('(prefers-color-scheme: light)').matches
          ? 'zenburn-light'
          : 'zenburn-dark';
    var r = document.documentElement;
    r.setAttribute('data-theme', t);
    r.style.colorScheme = t === 'zenburn-light' ? 'light' : 'dark';
  } catch (e) {}
})();
