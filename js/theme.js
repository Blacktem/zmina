// Виконується до першого малювання, щоб тема не блимала.
(function () {
  var t = 'system';
  try { t = JSON.parse(localStorage.getItem('zmina.v1')).settings.theme; } catch (e) { /* перший запуск */ }
  if (t !== 'light' && t !== 'dark') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#09090b' : '#ffffff';
})();
