/* Zero-Flash: мгновенное применение темы и фона из localStorage до первого рендера.
   v3.8: редирект на split.html отсюда УБРАН полностью. Раньше split.html сам
   подключал этот файл, и при gridtab_split_default=1 получался бесконечный
   цикл split.html -> split.html (расширение «вообще не работало»).
   Теперь «сплит при новой вкладке» делает app.js через GridNativeSplit
   (нативный Split View Chrome), а split.html остался только фолбэком.
   Флаг gridtab_split_default в localStorage поддерживается для совместимости,
   но ни на что здесь не влияет. */
(function () {
  try {
    var raw = localStorage.getItem('gridtab_theme_cache');
    if (!raw) return;
    var c = JSON.parse(raw);
    var root = document.documentElement;
    if (c.theme) root.dataset.theme = c.theme;
    if (c.stylePreset) root.dataset.preset = c.stylePreset;
    if (c.bgColor) {
      root.style.setProperty('--bg-color', c.bgColor);
      root.style.backgroundColor = c.bgColor;
    }
    if (c.customCss) {
      var st = document.createElement('style');
      st.id = 'gridtab-custom-css';
      st.textContent = c.customCss;
      document.head.appendChild(st);
    }
  } catch (e) {
    // ignore
  }
})();
