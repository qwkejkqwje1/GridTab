/* ==========================================================================
   GridTab v3.8 — Нативный параллельный просмотр Chrome (Tabs Split View API,
   Chrome 155+): chrome.tabs.create({splitWithTabId}), createSplit, unsplit.
   Фолбэк для старых Chrome / ошибок / закреплённых и сгруппированных вкладок —
   старый iframe split.html. Правила пары Chrome: соседние вкладки, одно окно,
   одинаковые pinned/groupId, ни одна ещё не в сплите.
   ========================================================================== */
(function () {
  'use strict';

  function isSupported() {
    return typeof chrome !== 'undefined' && !!chrome.tabs &&
      typeof chrome.tabs.createSplit === 'function' &&
      typeof chrome.tabs.create === 'function';
  }

  function gridUrl() {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
      return chrome.runtime.getURL('newtab.html?nosplit=1');
    }
    return 'newtab.html?nosplit=1';
  }

  function inSplit(tab) {
    return !!tab && typeof tab.splitViewId === 'number' && tab.splitViewId !== -1;
  }

  function getCurrent() {
    return new Promise((resolve) => {
      if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.tabs.getCurrent) { resolve(null); return; }
      try {
        chrome.tabs.getCurrent((tab) => {
          void (chrome.runtime && chrome.runtime.lastError);
          resolve(tab || null);
        });
      } catch { resolve(null); }
    });
  }

  function iframeFallback(a, b) {
    const q = [];
    if (a) q.push('a=' + encodeURIComponent(a));
    if (b) q.push('b=' + encodeURIComponent(b));
    window.location.href = 'split.html' + (q.length ? '?' + q.join('&') : '');
    return { ok: true, mode: 'iframe' };
  }

  /* Открыть url справа (или слева) от текущей вкладки в нативном сплите.
     Текущая вкладка (GridTab) остаётся на месте. */
  async function openWithCurrent(url, side) {
    if (!url) return { ok: false, mode: 'iframe' };
    const left = side === 'left';
    if (!isSupported()) return iframeFallback(left ? url : null, left ? null : url);
    const cur = await getCurrent();
    if (!cur || inSplit(cur) || cur.pinned || (typeof cur.groupId === 'number' && cur.groupId !== -1)) {
      // Уже в сплите / закреплена / в группе — пара с текущей не соберётся.
      // Если уже в сплите, просто открываем обычную вкладку рядом, не ломая пару.
      if (cur && inSplit(cur)) {
        try { await chrome.tabs.create({ url, index: cur.index + 1, active: false }); return { ok: true, mode: 'fallback-tabs' }; }
        catch { /* fall through */ }
      }
      return iframeFallback(left ? url : null, left ? null : url);
    }
    try {
      await chrome.tabs.create({
        url,
        index: left ? cur.index : cur.index + 1,
        active: false,
        splitWithTabId: cur.id
      });
      return { ok: true, mode: 'native' };
    } catch {
      return iframeFallback(left ? url : null, left ? null : url);
    }
  }

  /* Сплит текущей вкладки со второй копией GridTab справа:
     слева и справа сетка — выбирайте сайты в каждой половине. */
  async function openGridBeside() {
    return openWithCurrent(gridUrl(), 'right');
  }

  /* Готовая пара сайтов. Текущая вкладка становится левой (уходит на urlA),
     справа в сплите открывается urlB. Если текущая не годится (уже в сплите,
     pinned, группа) — две новые соседние вкладки + createSplit; если и это
     не вышло — iframe split.html?a=&b=. */
  async function openPair(urlA, urlB) {
    const a = urlA || '';
    const b = urlB || '';
    if (!a && !b) return { ok: false, mode: 'iframe' };
    if (!isSupported()) return iframeFallback(a, b);
    const cur = await getCurrent();
    const curOk = cur && !inSplit(cur) && !cur.pinned &&
      !(typeof cur.groupId === 'number' && cur.groupId !== -1);
    if (curOk && b) {
      try {
        await chrome.tabs.create({ url: b, index: cur.index + 1, active: false, splitWithTabId: cur.id });
        if (a && a !== cur.url) await chrome.tabs.update(cur.id, { url: a });
        return { ok: true, mode: 'native' };
      } catch { /* пробуем две новые вкладки ниже */ }
    }
    if (a && b) {
      try {
        const base = cur ? cur.index + 1 : undefined;
        const t1 = await chrome.tabs.create({ url: a, index: base, active: false });
        const t2 = await chrome.tabs.create({ url: b, index: (t1 && typeof t1.index === 'number') ? t1.index + 1 : undefined, active: false });
        if (t1 && t2 && t1.id != null && t2.id != null) {
          await chrome.tabs.createSplit([t1.id, t2.id]);
          await chrome.tabs.update(t1.id, { active: true });
          return { ok: true, mode: 'fallback-tabs' };
        }
        throw new Error('tabs.create failed');
      } catch {
        return iframeFallback(a, b);
      }
    }
    // Только один адрес задан
    return openWithCurrent(a || b, a ? 'left' : 'right');
  }

  /* «Сплит при новой вкладке» (настройка splitOnNewTab): один раз на вкладку
     открыть справа вторую сетку GridTab. Защиты: nosplit=1 в URL, sessionStorage,
     проверка splitViewId. Без нативного API — старый split.html. */
  let autoSplitTried = false;
  async function maybeAutoSplitOnNewTab(enabled) {
    if (!enabled || autoSplitTried) return { ok: false, mode: 'iframe' };
    autoSplitTried = true;
    try {
      if (/[?&]nosplit=1/.test(location.search)) return { ok: false, mode: 'iframe' };
      if (sessionStorage.getItem('gridtab_autosplit_done') === '1') return { ok: false, mode: 'iframe' };
      sessionStorage.setItem('gridtab_autosplit_done', '1');
    } catch { /* ignore */ }
    if (!isSupported()) {
      window.location.replace('split.html');
      return { ok: true, mode: 'iframe' };
    }
    const cur = await getCurrent();
    // Закреплённая / сгруппированная вкладка в пару не встанет — не уводим
    // пользователя в iframe, просто остаёмся на обычной сетке
    if (!cur || inSplit(cur) || cur.pinned ||
        (typeof cur.groupId === 'number' && cur.groupId !== -1)) {
      return { ok: false, mode: 'native' };
    }
    return openGridBeside();
  }

  /* ---------- Drop-зона «Открыть справа в параллельном просмотре» ---------- */
  let zoneEl = null;
  let zoneActive = false; // указатель над зоной при драге плитки

  function ensureZone() {
    if (zoneEl && zoneEl.isConnected) return zoneEl;
    zoneEl = document.createElement('div');
    zoneEl.className = 'split-drop-zone';
    zoneEl.hidden = true;
    zoneEl.setAttribute('aria-label', 'Открыть справа в параллельном просмотре');
    const inner = document.createElement('div');
    inner.className = 'split-drop-zone-inner';
    const ico = document.createElement('div');
    ico.className = 'split-drop-zone-ico';
    ico.textContent = '◧';
    const lbl = document.createElement('div');
    lbl.className = 'split-drop-zone-label';
    lbl.textContent = 'Открыть справа в параллельном просмотре';
    inner.append(ico, lbl);
    zoneEl.appendChild(inner);

    // HTML5 drag внешних ссылок (из адресной строки / другой вкладки / закладок)
    zoneEl.addEventListener('dragenter', (e) => { e.preventDefault(); zoneEl.classList.add('hot'); });
    zoneEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      zoneEl.classList.add('hot');
    });
    zoneEl.addEventListener('dragleave', (e) => {
      if (!zoneEl.contains(e.relatedTarget)) zoneEl.classList.remove('hot');
    });
    zoneEl.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      zoneEl.classList.remove('hot');
      const raw = e.dataTransfer
        ? (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain') || '')
        : '';
      const url = raw.split('\n').map(s => s.trim()).filter(s => s && s[0] !== '#')[0] || '';
      hideZone();
      if (/^https?:\/\//i.test(url)) openWithCurrent(url, 'right');
    });

    document.body.appendChild(zoneEl);
    return zoneEl;
  }

  function showZone() {
    const z = ensureZone();
    z.hidden = false;
    // форсируем reflow, чтобы сработал transition появления
    void z.offsetWidth;
    z.classList.add('visible');
  }
  function hideZone() {
    zoneActive = false;
    if (!zoneEl) return;
    zoneEl.classList.remove('visible', 'hot');
    zoneEl.hidden = true;
  }
  function pointInZone(x, y) {
    if (!zoneEl || zoneEl.hidden) return false;
    const r = zoneEl.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  // Хуки для grid-dnd.js (pointer-DnD плиток). Только link-плитки.
  function onTileDragStart(item) {
    if (!item || item.type !== 'link' || !item.url) return;
    showZone();
  }
  function onTileDragMove(x, y) {
    if (!zoneEl || zoneEl.hidden) return;
    zoneActive = pointInZone(x, y);
    zoneEl.classList.toggle('hot', zoneActive);
  }
  // Возвращает true, если drop «съеден» зоной (обычный drop применять не надо).
  function onTileDragEnd(x, y, item) {
    const consumed = !!(item && item.type === 'link' && item.url && pointInZone(x, y));
    const url = consumed ? item.url : null;
    hideZone();
    if (consumed) openWithCurrent(url, 'right');
    return consumed;
  }
  function onTileDragCancel() { hideZone(); }

  // Внешний HTML5-drag: показываем зону, пока тащат ссылку над окном.
  let extDragDepth = 0;
  document.addEventListener('dragenter', (e) => {
    const types = e.dataTransfer ? Array.from(e.dataTransfer.types || []) : [];
    if (!types.includes('text/uri-list')) return;
    extDragDepth++;
    showZone();
  });
  document.addEventListener('dragleave', (e) => {
    if (!e.relatedTarget) { extDragDepth = 0; if (!zoneEl || !zoneEl.classList.contains('hot')) hideZone(); }
  });
  document.addEventListener('drop', () => { extDragDepth = 0; hideZone(); });
  document.addEventListener('dragend', () => { extDragDepth = 0; hideZone(); });

  window.GridNativeSplit = {
    isSupported,
    openPair,
    openWithCurrent,
    openGridBeside,
    maybeAutoSplitOnNewTab,
    onTileDragStart,
    onTileDragMove,
    onTileDragEnd,
    onTileDragCancel
  };
})();
