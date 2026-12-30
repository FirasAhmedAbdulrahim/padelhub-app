(function () {
  try {
    var dark = localStorage.getItem('padelhub-play-theme') === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'club-dark' : 'club-light');
    document
      .querySelector('meta[name=theme-color]')
      .setAttribute('content', dark ? '#10231b' : '#f2ebdb');
  } catch (e) {}
})();
