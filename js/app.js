/* ==========================================================================
   GridTab v3.1 — Main App (Search Bar + Lens + AI Mode, Cross-Tab Sync,
                  Smart Widget Preservation, chrome:// Support, Scenarios, Zones)
   ========================================================================== */

(function () {
  'use strict';

  const HINT_KEYS = '123456789QWERTYUIOPASDFGHJKL'.split('');

  const stageEl = document.getElementById('stage');
  const wallpaperLayer = document.getElementById('wallpaper-layer');
  const wallpaperScrim = document.getElementById('wallpaper-scrim');
  const spacesNav = document.getElementById('spaces-nav');
  const spaceDots = document.getElementById('space-dots');
  const gridContainer = document.getElementById('grid-container');
  const gridCells = document.getElementById('grid-cells');
  const gridZones = document.getElementById('grid-zones');
  const gridGhost = document.getElementById('grid-ghost');
  const gridItems = document.getElementById('grid-items');
  const btnAddSpace = document.getElementById('btn-add-space');
  const btnCommand = document.getElementById('btn-command');
  const btnUndo = document.getElementById('btn-undo');
  const btnLock = document.getElementById('btn-lock');
  const iconUnlocked = document.getElementById('icon-unlocked');
  const iconLocked = document.getElementById('icon-locked');
  const btnAddQuick = document.getElementById('btn-add-quick');
  const btnSettings = document.getElementById('btn-settings');
  const toastEl = document.getElementById('toast');

  let state = null;
  let currentWallpaperUrl = null;
  let toastTimer = null;
  let dnd = null;
  let modals = null;
  let searchBar = null;
  let compactFlow = false;
  let openTabsMap = new Map();
  let hintBindings = new Map();
  const mountedWidgets = new Map(); // id -> { el, sig, spaceId }
  const history = window.GridStore.createHistory(20);

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2400);
  }

  function openUrl(url, newTab) {
    if (!url) return;
    if (/^(chrome|edge|about):\/\//i.test(url) && typeof chrome !== 'undefined' && chrome.tabs) {
      if (newTab) chrome.tabs.create({ url });
      else chrome.tabs.update({ url });
      return;
    }
    if (newTab) window.open(url, '_blank', 'noopener');
    else window.location.href = url;
  }

  // v3.5: открыть сайт, переключившись на уже открытую вкладку (если включено в настройках)
  const btnSplitEl = document.getElementById('btn-split');
  if (btnSplitEl) btnSplitEl.addEventListener('click', () => {
    // v3.8: нативный Split View Chrome — вторая сетка GridTab справа;
    // без API GridNativeSplit сам уйдёт в старый iframe split.html
    if (window.GridNativeSplit) window.GridNativeSplit.openGridBeside();
    else window.location.href = 'split.html';
  });

  function openSite(url, newTab) {
    if (!url) return;
    const mods = state && state.settings && state.settings.modules;
    if (mods && mods.openTabs && mods.switchToOpenTab && !newTab && /^https?:\/\//i.test(url)) {
      const tab = findOpenTabForUrl(url);
      if (tab) { focusTab(tab, url); return; }
    }
    openUrl(url, newTab);
  }

  function getActiveSpace() {
    return state.spaces.find(s => s.id === state.activeSpaceId) || state.spaces[0];
  }

  function pushUndoSnapshot() {
    if (!state) return;
    history.push(state);
    updateUndoButton();
  }

  function updateUndoButton() {
    btnUndo.disabled = !history.canUndo();
  }

  function doUndo() {
    const prev = history.undo(state);
    if (!prev) return;
    state = prev;
    mountedWidgets.clear();
    commitAll();
    updateUndoButton();
    showToast('Действие отменено');
  }

  function doRedo() {
    const next = history.redo(state);
    if (!next) return;
    state = next;
    mountedWidgets.clear();
    commitAll();
    updateUndoButton();
    showToast('Действие повторено');
  }

  function applyVisualSettings() {
    const s = state.settings;
    const root = document.documentElement;
    root.dataset.theme = s.theme;
    root.dataset.preset = s.stylePreset || 'glass';
    root.style.setProperty('--cols', s.cols);
    root.style.setProperty('--rows', s.rows);
    root.style.setProperty('--tile-size', s.tileSize + 'px');
    root.style.setProperty('--gap', s.gap + 'px');
    root.style.setProperty('--tile-opacity', s.tileOpacity);
    root.style.setProperty('--bg-color', s.bgColor);
    root.style.setProperty('--bg-dim', s.bgDim);
    root.style.backgroundColor = s.bgColor;

    gridContainer.classList.toggle('show-grid-lines', Boolean(s.showGridLines));
    gridContainer.classList.toggle('grid-invisible', Boolean(s.invisibleGrid));
    if (window.GridExtras) window.GridExtras.onSettings(s);
    try { localStorage.setItem('gridtab_split_default', s.splitOnNewTab ? '1' : '0'); } catch { /* ignore */ }
    gridContainer.classList.toggle('grid-locked', Boolean(s.locked));
    btnLock.classList.toggle('active-toggle', Boolean(s.locked));
    iconLocked.hidden = !s.locked;
    iconUnlocked.hidden = Boolean(s.locked);

    if (searchBar) {
      searchBar.setVisible(s.modules.searchBar !== false);
      searchBar.syncEngine();
    }

    let styleTag = document.getElementById('gridtab-custom-css');
    if (s.customCss && s.customCss.trim()) {
      if (!styleTag) {
        styleTag = document.createElement('style');
        styleTag.id = 'gridtab-custom-css';
        document.head.appendChild(styleTag);
      }
      styleTag.textContent = s.customCss;
    } else if (styleTag) {
      styleTag.textContent = '';
    }

    if (window.GridBgAnimator) window.GridBgAnimator.configure(s.animation);
    updateResponsiveFlow();
  }

  /* ---- Адаптивность под узкое окно без потери координат ---- */
  function updateResponsiveFlow() {
    if (!state) return;
    const s = state.settings;
    const neededWidth = s.cols * s.tileSize + (s.cols - 1) * s.gap + 32;
    const isNarrow = stageEl.clientWidth > 0 && stageEl.clientWidth < neededWidth;
    if (isNarrow !== compactFlow) {
      compactFlow = isNarrow;
      gridContainer.classList.toggle('compact-flow', compactFlow);
    }
  }

  async function loadWallpaperFromDB() {
    const blob = await window.GridStore.loadWallpaper();
    if (currentWallpaperUrl) {
      URL.revokeObjectURL(currentWallpaperUrl);
      currentWallpaperUrl = null;
    }
    if (blob) {
      currentWallpaperUrl = URL.createObjectURL(blob);
      wallpaperLayer.style.backgroundImage = `url("${currentWallpaperUrl}")`;
      wallpaperLayer.classList.add('has-image');
      wallpaperScrim.classList.add('active');
    } else {
      wallpaperLayer.style.backgroundImage = '';
      wallpaperLayer.classList.remove('has-image');
      wallpaperScrim.classList.remove('active');
    }
  }

  /* ---- Индикатор уже открытой вкладки (chrome.tabs) ---- */
  function normalizeMatchKey(url) {
    try {
      const u = new URL(url);
      return u.hostname.replace(/^www\./, '').toLowerCase();
    } catch {
      return '';
    }
  }

  // v3.5: вкладка считается «уже открытой», только если совпадает не только домен, но и раздел.
  // Страницы поисковой выдачи (google.com/search?q=…) никогда не подменяют сам сайт.
  const SEARCH_HOSTS = /(^|\.)(google|bing|yandex|duckduckgo|yahoo|ya)\.[a-z.]+$|^search\./i;
  function isSearchResultsPage(u) {
    if (!SEARCH_HOSTS.test(u.hostname.replace(/^www\./, ''))) return false;
    return u.pathname.startsWith('/search') ||
      u.searchParams.has('q') || u.searchParams.has('text') || u.searchParams.has('query');
  }

  function findOpenTabForUrl(url) {
    let target;
    try { target = new URL(url); } catch { return null; }
    const host = normalizeMatchKey(url);
    const list = host ? openTabsMap.get(host) : null;
    if (!list || !list.length) return null;
    const targetIsSearch = isSearchResultsPage(target);
    const tPath = target.pathname.replace(/\/+$/, '');
    let best = null;
    let bestScore = -1;
    for (const t of list) {
      let u;
      try { u = new URL(t.url); } catch { continue; }
      const searchTab = isSearchResultsPage(u);
      if (searchTab && !targetIsSearch) continue;         // старый поисковый запрос ≠ сайт
      const path = u.pathname.replace(/\/+$/, '');
      if (tPath) {
        // у плитки есть раздел (github.com/user/repo): вкладка должна быть внутри него
        if (!(path === tPath || path.startsWith(tPath + '/'))) continue;
      }
      // чем точнее совпадение пути, тем лучше; активная вкладка предпочтительнее
      let score = tPath ? 10 + tPath.length : 1;
      if (t.active) score += 0.5;
      if (score > bestScore) { best = t; bestScore = score; }
    }
    return best;
  }

  function focusTab(tab, fallbackUrl) {
    if (!tab || typeof chrome === 'undefined' || !chrome.tabs) { if (fallbackUrl) openUrl(fallbackUrl, false); return; }
    // Кэш мог устареть (вкладку закрыли) — проверяем, что она ещё жива
    chrome.tabs.get(tab.id, (live) => {
      if (chrome.runtime.lastError || !live) {
        refreshOpenTabs();
        if (fallbackUrl) openUrl(fallbackUrl, false);
        return;
      }
      chrome.tabs.update(tab.id, { active: true });
      if (chrome.windows && live.windowId) chrome.windows.update(live.windowId, { focused: true });
    });
  }

  function refreshOpenTabs() {
    if (!state || !state.settings.modules.openTabs) {
      openTabsMap.clear();
      document.querySelectorAll('.tile-open-dot').forEach(d => d.remove());
      return;
    }
    if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.tabs.query) return;

    chrome.tabs.query({}, (tabs) => {
      openTabsMap.clear();
      (tabs || []).forEach((t) => {
        if (!t.url || !/^https?:\/\//i.test(t.url)) return;
        const host = normalizeMatchKey(t.url);
        if (!host) return;
        if (!openTabsMap.has(host)) openTabsMap.set(host, []);
        openTabsMap.get(host).push(t);
      });
      applyOpenTabDots();
    });
  }

  function applyOpenTabDots() {
    gridItems.querySelectorAll('.tile.tile-link').forEach((el) => {
      const existing = el.querySelector('.tile-open-dot');
      const tab = findOpenTabForUrl(el.dataset.url || el.href);
      if (tab) {
        if (!existing) {
          const dot = document.createElement('span');
          dot.className = 'tile-open-dot';
          dot.title = `Открыто во вкладке: ${tab.title || tab.url}`;
          el.appendChild(dot);
        }
      } else if (existing) {
        existing.remove();
      }
    });
  }

  /* ---- Плитка-сценарий (Multi-launch + chrome.tabGroups) ---- */
  async function launchScenario(item) {
    const urls = (item.urls || []).filter(Boolean);
    if (!urls.length) return;

    if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.tabs.create) {
      urls.forEach(u => window.open(u, '_blank', 'noopener'));
      return;
    }

    const createdIds = [];
    for (const url of urls) {
      const tab = await chrome.tabs.create({ url, active: false });
      if (tab && tab.id) createdIds.push(tab.id);
    }

    if (item.createGroup && createdIds.length && chrome.tabs.group) {
      try {
        const groupId = await chrome.tabs.group({ tabIds: createdIds });
        if (chrome.tabGroups && chrome.tabGroups.update) {
          await chrome.tabGroups.update(groupId, {
            title: item.title || 'Сценарий',
            color: item.groupColor || 'blue'
          });
        }
      } catch { /* ignore if tabGroups unavailable */ }
    }

    if (createdIds.length) chrome.tabs.update(createdIds[0], { active: true });
    showToast(`Запущен сценарий «${item.title}» (${createdIds.length})`);
  }

  /* ---- Пространства (Spaces) ---- */
  function switchSpace(spaceId) {
    if (!state.spaces.some(s => s.id === spaceId)) return;
    if (state.activeSpaceId === spaceId) return;
    state.activeSpaceId = spaceId;
    mountedWidgets.clear();
    window.GridStore.saveState(state);
    renderSpaces();
    renderGrid();
  }

  function switchSpaceByDelta(delta) {
    if (state.spaces.length <= 1) return;
    const idx = state.spaces.findIndex(s => s.id === state.activeSpaceId);
    const next = (idx + delta + state.spaces.length) % state.spaces.length;
    switchSpace(state.spaces[next].id);
  }

  function renderSpaces() {
    spacesNav.innerHTML = '';
    spaceDots.innerHTML = '';

    state.spaces.forEach((sp, index) => {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'space-tab' + (sp.id === state.activeSpaceId ? ' active' : '');
      tab.title = `${sp.name} (клавиша ${index + 1}, ПКМ для меню)`;

      const nameSpan = document.createElement('span');
      nameSpan.textContent = sp.name;
      const idxSpan = document.createElement('span');
      idxSpan.className = 'space-idx';
      idxSpan.textContent = String(index + 1);
      tab.append(nameSpan, idxSpan);

      tab.addEventListener('click', () => switchSpace(sp.id));
      tab.addEventListener('dblclick', () => renameSpace(sp));
      tab.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const items = [{ label: 'Переименовать', onClick: () => renameSpace(sp) }];
        if (state.spaces.length > 1) {
          items.push({
            label: 'Удалить экран',
            danger: true,
            onClick: () => {
              if (sp.items.length > 0 && !window.confirm(`Удалить экран «${sp.name}» и все его плитки?`)) return;
              pushUndoSnapshot();
              state.spaces = state.spaces.filter(s => s.id !== sp.id);
              if (state.activeSpaceId === sp.id) state.activeSpaceId = state.spaces[0].id;
              mountedWidgets.clear();
              commitAll();
            }
          });
        }
        modals.showContextMenu(e.clientX, e.clientY, items);
      });
      spacesNav.appendChild(tab);

      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'space-dot' + (sp.id === state.activeSpaceId ? ' active' : '');
      dot.title = sp.name;
      dot.addEventListener('click', () => switchSpace(sp.id));
      spaceDots.appendChild(dot);
    });
  }

  function renameSpace(sp) {
    const next = window.prompt('Новое название пространства:', sp.name);
    if (next && next.trim()) {
      pushUndoSnapshot();
      sp.name = next.trim().slice(0, 24);
      commitAll();
    }
  }

  /* ---- Сигнатура конфигурации виджета для бесшовного переиспользования DOM ---- */
  function widgetSignature(item) {
    const d = item.data || {};
    return JSON.stringify([
      item.widgetType, item.w, item.h, item.title,
      d.city, d.clockStyle, d.timezones, d.pairs, d.targets, d.feedUrl, d.radioUrl,
      d.spotifyUrl, d.spotifyTheme, d.spotifyCompact, JSON.stringify(d.spotifyPresets || [])
      // keepDraft/keepNotes сюда НЕ входят: черновик Keep не должен перемонтировать виджет
    ]);
  }

  /* ---- Рендер сетки, визуальных зон и плиток ---- */
  function renderGridCells() {
    const { cols, rows } = state.settings;
    gridCells.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (let y = 1; y <= rows; y++) {
      for (let x = 1; x <= cols; x++) {
        const cell = document.createElement('div');
        cell.className = 'grid-cell';
        cell.dataset.x = x;
        cell.dataset.y = y;

        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'cell-add-btn';
        addBtn.title = 'Добавить плитку';
        addBtn.textContent = '+';
        addBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (state.settings.locked) return;
          modals.openTileModal({ mode: 'create', kind: 'link', x, y });
        });

        cell.addEventListener('contextmenu', (e) => modals.openCellContextMenu(e, x, y));
        cell.appendChild(addBtn);
        frag.appendChild(cell);
      }
    }
    gridCells.appendChild(frag);
  }

  function renderZones() {
    gridZones.innerHTML = '';
    const space = getActiveSpace();
    const frag = document.createDocumentFragment();
    (space.zones || []).forEach((zone) => {
      const el = document.createElement('div');
      el.className = 'grid-zone';
      el.style.gridColumn = `${zone.x} / span ${zone.w}`;
      el.style.gridRow = `${zone.y} / span ${zone.h}`;
      const col = zone.color || '#3b82f6';
      el.style.backgroundColor = col + '18';
      el.style.borderColor = col + '44';

      const lbl = document.createElement('span');
      lbl.className = 'grid-zone-label';
      lbl.style.color = col;
      lbl.style.borderColor = col + '55';
      lbl.textContent = zone.title;
      lbl.title = 'ПКМ — редактировать или удалить зону';
      lbl.addEventListener('contextmenu', (e) => modals.openZoneContextMenu(e, zone));
      lbl.addEventListener('dblclick', () => modals.openTileModal({ mode: 'zone-edit', item: zone }));

      const handle = document.createElement('div');
      handle.className = 'zone-resize-handle';
      handle.title = 'Потяните, чтобы изменить размер зоны';
      dnd.bindResizeHandle(handle, zone, 'zone');

      el.addEventListener('contextmenu', (e) => modals.openZoneContextMenu(e, zone));
      el.append(lbl, handle);
      frag.appendChild(el);
    });
    gridZones.appendChild(frag);
  }

  function createTileElement(item, hintKey) {
    const isLink = item.type === 'link';
    const el = document.createElement(isLink ? 'a' : 'div');
    el.className = `tile tile-${item.type} size-${item.w}x${item.h}`;
    el.dataset.id = item.id;
    el.style.gridColumn = `${item.x} / span ${item.w}`;
    el.style.gridRow = `${item.y} / span ${item.h}`;

    if (hintKey) {
      const hBadge = document.createElement('span');
      hBadge.className = 'tile-hint-badge';
      hBadge.textContent = hintKey;
      el.appendChild(hBadge);
      hintBindings.set(hintKey, { item, el });
    }

    if (isLink) {
      el.href = item.url;
      el.dataset.url = item.url;
      el.draggable = false;
      el.title = `${item.title}\n${item.url}`;

      el.appendChild(window.GridIcons.buildIconElement(item, 'tile-icon'));

      if (item.w === 2 && item.h === 1) {
        const meta = document.createElement('div');
        meta.className = 'tile-meta';
        const t = document.createElement('div');
        t.className = 'tile-title';
        t.textContent = item.title;
        const sub = document.createElement('div');
        sub.className = 'tile-subtitle';
        sub.textContent = window.GridIcons.extractHost(item.url);
        meta.append(t, sub);
        el.appendChild(meta);
      } else {
        const t = document.createElement('div');
        t.className = 'tile-title';
        t.textContent = item.title;
        el.appendChild(t);
      }

      el.addEventListener('click', (e) => {
        if (dnd.shouldSuppressClick()) { e.preventDefault(); return; }
        window.GridWidgets.markRssRead(item);
        const mods = state.settings.modules;
        if (mods.openTabs && (mods.switchToOpenTab || e.altKey)) {
          const openTab = findOpenTabForUrl(item.url);
          if (openTab) {
            e.preventDefault();
            focusTab(openTab, item.url);
            return;
          }
        }
        if (/^(chrome|edge|about):\/\//i.test(item.url)) {
          e.preventDefault();
          openUrl(item.url, e.ctrlKey || e.metaKey);
        }
      });

      if (state.settings.modules.healthcheck && item.healthcheck) {
        window.GridWidgets.runHealthcheck(el, item);
      }
      if (state.settings.modules.rss && item.rssUrl) {
        window.GridWidgets.runRssCheck(el, item);
      }
    } else if (item.type === 'split') {
      el.title = `${item.title}\n${item.urlA}  ◧  ${item.urlB}`;
      const icons = document.createElement('div');
      icons.className = 'tile-split-icons';
      icons.appendChild(window.GridIcons.buildIconElement(
        { title: item.title, url: item.urlA, customIcon: item.customIcon }, 'tile-icon tile-split-icon'));
      const divider = document.createElement('span');
      divider.className = 'tile-split-divider';
      divider.textContent = '◧';
      icons.appendChild(divider);
      icons.appendChild(window.GridIcons.buildIconElement(
        { title: item.title, url: item.urlB, customIcon: null }, 'tile-icon tile-split-icon'));
      const t = document.createElement('div');
      t.className = 'tile-title';
      t.textContent = item.title;
      if (item.w === 2 && item.h === 1) {
        const meta = document.createElement('div');
        meta.className = 'tile-meta';
        const sub = document.createElement('div');
        sub.className = 'tile-subtitle';
        sub.textContent = `${window.GridIcons.extractHost(item.urlA)} ⧉ ${window.GridIcons.extractHost(item.urlB)}`;
        meta.append(t, sub);
        el.append(icons, meta);
      } else {
        el.append(icons, t);
      }
      el.addEventListener('click', () => {
        if (dnd.shouldSuppressClick()) return;
        if (window.GridNativeSplit) window.GridNativeSplit.openPair(item.urlA, item.urlB);
        else window.location.href = 'split.html?a=' + encodeURIComponent(item.urlA) + '&b=' + encodeURIComponent(item.urlB);
      });
    } else if (item.type === 'folder') {
      const color = item.color || '#3b82f6';
      el.style.borderColor = color;
      el.title = `${item.title} (${(item.children || []).length})`;

      const bar = document.createElement('div');
      bar.className = 'folder-badge-bar';
      bar.style.backgroundColor = color;
      const mini = window.GridIcons.buildFolderMiniGrid(item.children);
      const t = document.createElement('div');
      t.className = 'tile-title';
      t.textContent = item.title;

      el.append(bar, mini, t);
      el.addEventListener('click', () => {
        if (dnd.shouldSuppressClick()) return;
        modals.openFolderModal(item);
      });
    } else if (item.type === 'scenario') {
      const color = window.GridStore.TAB_GROUP_COLORS[item.groupColor] || '#3b82f6';
      el.style.borderColor = color;
      el.title = `Сценарий: ${item.title}\n${(item.urls || []).join('\n')}`;

      const icon = document.createElement('div');
      icon.className = 'tile-icon is-emoji';
      icon.style.backgroundColor = color + '28';
      icon.textContent = '⚡';

      const t = document.createElement('div');
      t.className = 'tile-title';
      t.textContent = item.title;

      const countBadge = document.createElement('span');
      countBadge.className = 'scenario-badge';
      countBadge.textContent = `×${(item.urls || []).length}`;

      if (item.w === 2 && item.h === 1) {
        const meta = document.createElement('div');
        meta.className = 'tile-meta';
        const sub = document.createElement('div');
        sub.className = 'tile-subtitle';
        sub.textContent = `${(item.urls || []).length} вкладок${item.createGroup ? ' · группа' : ''}`;
        meta.append(t, sub);
        el.append(icon, meta, countBadge);
      } else {
        el.append(icon, t, countBadge);
      }

      el.addEventListener('click', () => {
        if (dnd.shouldSuppressClick()) return;
        launchScenario(item);
      });
    } else if (item.type === 'widget') {
      const content = window.GridWidgets.renderWidgetContent(item, () => {
        window.GridStore.saveState(state);
      }, { onToast: showToast });
      el.appendChild(content);
    }

    if (item.type === 'link' || item.type === 'widget' || item.type === 'scenario' || item.type === 'split') {
      const handle = document.createElement('div');
      handle.className = 'resize-handle';
      handle.title = 'Потяните за угол для изменения размера';
      dnd.bindResizeHandle(handle, item, 'tile');
      el.appendChild(handle);
    }

    el.addEventListener('contextmenu', (e) => modals.openTileContextMenu(e, item));
    dnd.bindTilePointerDown(el, item);
    return el;
  }

  function renderGrid() {
    renderGridCells();
    renderZones();
    hintBindings.clear();

    const space = getActiveSpace();
    const showWidgets = state.settings.modules.widgets !== false;
    const sorted = [...space.items]
      .filter(it => showWidgets || it.type !== 'widget')
      .sort((a, b) => (a.y - b.y) || (a.x - b.x));

    // Очищаем сетку, сохраняя живые DOM-узлы виджетов с неизменной конфигурацией
    const keepIds = new Set();
    let hintIdx = 0;
    const frag = document.createDocumentFragment();

    for (const item of sorted) {
      if (item.type === 'widget') {
        const sig = widgetSignature(item);
        const cached = mountedWidgets.get(item.id);
        if (cached && cached.sig === sig && cached.spaceId === space.id) {
          cached.el.style.gridColumn = `${item.x} / span ${item.w}`;
          cached.el.style.gridRow = `${item.y} / span ${item.h}`;
          frag.appendChild(cached.el);
          keepIds.add(item.id);
          continue;
        }
        const el = createTileElement(item, null);
        mountedWidgets.set(item.id, { el, sig, spaceId: space.id });
        keepIds.add(item.id);
        frag.appendChild(el);
        continue;
      }

      const needsHint = hintIdx < HINT_KEYS.length;
      const hintKey = needsHint ? HINT_KEYS[hintIdx++] : null;
      frag.appendChild(createTileElement(item, hintKey));
    }

    for (const id of mountedWidgets.keys()) {
      if (!keepIds.has(id)) mountedWidgets.delete(id);
    }

    gridItems.innerHTML = '';
    gridItems.appendChild(frag);
    applyOpenTabDots();
  }

  function commitAll() {
    applyVisualSettings();
    renderSpaces();
    renderGrid();
    window.__gridtabOwnSaveAt = Date.now();
    window.GridStore.saveState(state);
    refreshOpenTabs();
  }

  function bindGlobalEvents() {
    btnUndo.addEventListener('click', doUndo);

    btnLock.addEventListener('click', () => {
      state.settings.locked = !state.settings.locked;
      applyVisualSettings();
      window.GridStore.saveState(state);
      showToast(state.settings.locked ? 'Сетка заблокирована' : 'Сетка разблокирована');
    });

    btnAddSpace.addEventListener('click', () => {
      if (state.spaces.length >= 6) { showToast('Максимум 6 пространств'); return; }
      const name = window.prompt('Название нового пространства:', 'Экран ' + (state.spaces.length + 1));
      if (!name || !name.trim()) return;
      pushUndoSnapshot();
      const newSpace = { id: window.GridStore.uid('sp'), name: name.trim().slice(0, 24), zones: [], items: [] };
      state.spaces.push(newSpace);
      state.activeSpaceId = newSpace.id;
      mountedWidgets.clear();
      commitAll();
    });

    btnCommand.addEventListener('click', () => modals.openCommandPalette());
    btnSettings.addEventListener('click', () => modals.openSettingsModal());
    btnAddQuick.addEventListener('click', () => {
      const space = getActiveSpace();
      const slot = window.GridStore.findNearestFreeSlot(
        space.items, 1, 1, 1, 1, state.settings.cols, state.settings.rows
      ) || { x: 1, y: 1 };
      modals.openTileModal({ mode: 'create', kind: 'link', x: slot.x, y: slot.y });
    });

    // Горячие клавиши: Ctrl+K, Ctrl+Z, Ctrl+Y, Alt Hint Mode, /, 1-6, Esc
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        modals.openCommandPalette();
        return;
      }
      if (e.key === 'Escape') {
        document.body.classList.remove('hint-mode-active');
        if (modals.closeAllModals()) e.preventDefault();
        return;
      }

      const activeTag = document.activeElement && document.activeElement.tagName;
      const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT' ||
        (document.activeElement && document.activeElement.isContentEditable);
      if (isTyping || modals.hasOpenModal()) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        doUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault();
        doRedo();
        return;
      }

      if (e.key === 'Alt') {
        document.body.classList.add('hint-mode-active');
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const keyChar = e.code.startsWith('Digit')
          ? e.code.slice(5)
          : (e.code.startsWith('Key') ? e.code.slice(3) : e.key.toUpperCase());
        const match = hintBindings.get(keyChar);
        if (match) {
          e.preventDefault();
          document.body.classList.remove('hint-mode-active');
          const it = match.item;
          if (it.type === 'folder') modals.openFolderModal(it);
          else if (it.type === 'scenario') launchScenario(it);
          else if (it.type === 'split') {
            if (window.GridNativeSplit) window.GridNativeSplit.openPair(it.urlA, it.urlB);
            else window.location.href = 'split.html?a=' + encodeURIComponent(it.urlA) + '&b=' + encodeURIComponent(it.urlB);
          }
          else if (it.type === 'link') {
            const mods = state.settings.modules;
            const tab = (mods.openTabs && mods.switchToOpenTab) ? findOpenTabForUrl(it.url) : null;
            if (tab) focusTab(tab, it.url);
            else openUrl(it.url, false);
          }
          return;
        }
      }

      if (e.key === '/') {
        e.preventDefault();
        modals.openCommandPalette();
        return;
      }

      if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const idx = Number(e.key) - 1;
        if (state.spaces[idx]) switchSpace(state.spaces[idx].id);
      }
    });

    document.addEventListener('keyup', (e) => {
      if (e.key === 'Alt') document.body.classList.remove('hint-mode-active');
    });
    window.addEventListener('blur', () => {
      document.body.classList.remove('hint-mode-active');
    });

    // Переключение экранов колесом мыши (с исключениями для всех скроллируемых списков)
    let wheelLock = 0;
    document.addEventListener('wheel', (e) => {
      if (modals.hasOpenModal() || compactFlow) return;
      if (e.target.closest('textarea, .modal, .folder-popover, .wt-list, .cal-list, .status-list, .rss-list, .widget-md-preview, .search-suggest, .engine-menu, .lens-popover')) return;
      const now = Date.now();
      if (now - wheelLock < 260) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(delta) < 28) return;
      wheelLock = now;
      switchSpaceByDelta(delta > 0 ? 1 : -1);
    }, { passive: true });

    if (typeof ResizeObserver === 'function') {
      // Откладываем переключение класса на следующий кадр: синхронная смена
      // раскладки внутри колбэка ResizeObserver даёт ошибку
      // "ResizeObserver loop completed with undelivered notifications".
      let roRaf = 0;
      new ResizeObserver(() => {
        if (roRaf) return;
        roRaf = requestAnimationFrame(() => {
          roRaf = 0;
          updateResponsiveFlow();
        });
      }).observe(stageEl);
    } else {
      window.addEventListener('resize', updateResponsiveFlow);
    }

    // Подписка на живые изменения вкладок Chrome
    if (typeof chrome !== 'undefined' && chrome.tabs) {
      let tabTimer = null;
      const scheduleRefresh = () => {
        clearTimeout(tabTimer);
        tabTimer = setTimeout(refreshOpenTabs, 180);
      };
      if (chrome.tabs.onUpdated) chrome.tabs.onUpdated.addListener(scheduleRefresh);
      if (chrome.tabs.onRemoved) chrome.tabs.onRemoved.addListener(scheduleRefresh);
      if (chrome.tabs.onCreated) chrome.tabs.onCreated.addListener(scheduleRefresh);
    }
  }

  async function init() {
    state = await window.GridStore.loadState();

    searchBar = window.GridSearchBar.initSearchBar({
      getEngine: () => (state && state.settings && state.settings.searchEngine) || 'google',
      onChangeEngine: (engId) => {
        if (!state) return;
        state.settings.searchEngine = engId;
        window.GridStore.saveState(state);
      },
      getTiles: () => {
        if (!state || !Array.isArray(state.spaces)) return [];
        const list = [];
        state.spaces.forEach((sp) => {
          (sp.items || []).forEach((it) => {
            if (it.type === 'link') list.push({ title: it.title, url: it.url });
            else if (it.type === 'split') list.push({ title: it.title, url: it.urlA });
            else if (it.type === 'folder') {
              (it.children || []).forEach((ch) => list.push({ title: ch.title, url: ch.url }));
            }
          });
        });
        return list;
      },
      onOpenUrl: openUrl,
      onOpenSite: openSite,
      onToast: showToast
    });

    dnd = window.GridDnD.createGridDnD({
      gridContainer,
      ghostEl: gridGhost,
      getState: () => state,
      getActiveSpace,
      isLocked: () => Boolean(state.settings.locked),
      isCompactFlow: () => compactFlow,
      onBeforeMutate: pushUndoSnapshot,
      onCommit: commitAll,
      onToast: showToast
    });

    modals = window.GridModals.createModalsController({
      getState: () => state,
      getActiveSpace,
      onBeforeMutate: pushUndoSnapshot,
      onCommit: commitAll,
      onApplyVisuals: applyVisualSettings,
      onSwitchSpace: switchSpace,
      onLaunchScenario: launchScenario,
      onOpenUrl: openUrl,
      onReloadWallpaper: loadWallpaperFromDB,
      onReplaceState: (nextState) => {
        state = nextState;
        mountedWidgets.clear();
        commitAll();
      },
      onToast: showToast
    });

    applyVisualSettings();
    renderSpaces();
    renderGrid();
    bindGlobalEvents();
    // v3.8: «сплит при новой вкладке» — нативный, один раз на вкладку
    // (защиты от повторов и фолбэк на split.html внутри GridNativeSplit)
    if (state.settings.splitOnNewTab && window.GridNativeSplit) {
      window.GridNativeSplit.maybeAutoSplitOnNewTab(true);
    }
    // v3.2.1: фокус сразу в поиск — можно печатать запрос без клика
    if (searchBar && typeof searchBar.focus === 'function') searchBar.focus();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || !searchBar || typeof searchBar.focus !== 'function') return;
      const ae = document.activeElement;
      if (!ae || ae === document.body) searchBar.focus();
    });
    // v3.2: если другая открытая вкладка GridTab изменила настройки (напр. колонки),
    // подхватываем их, а не перезаписываем своим устаревшим state при следующем действии.
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      let reloading = false;
      chrome.storage.onChanged.addListener(async (changes, area) => {
        if (area !== 'local' || !changes[window.GridStore.STORAGE_KEY] || reloading) return;
        if (Date.now() - (window.__gridtabOwnSaveAt || 0) < 900) return;
        // v3.2.1: не перестраиваем сетку, пока пользователь печатает (блокнот/черновик/поля)
        const ae = document.activeElement;
        if (ae && (ae.tagName === 'TEXTAREA' || ae.tagName === 'INPUT' || ae.tagName === 'SELECT' || ae.isContentEditable)) return;
        try {
          if (JSON.stringify(changes[window.GridStore.STORAGE_KEY].newValue) === JSON.stringify(window.GridStore.stripSecrets(state))) return;
        } catch { /* ignore */ }
        reloading = true;
        try {
          const fresh = await window.GridStore.loadState();
          if (fresh) { state = fresh; mountedWidgets.clear(); applyVisualSettings(); renderSpaces(); renderGrid(); refreshOpenTabs(); }
        } catch { /* ignore */ }
        reloading = false;
      });
    }
    updateUndoButton();
    loadWallpaperFromDB();
    refreshOpenTabs();
  }

  window.GridApp = { openSite, openUrl, showToast, getState: () => state };
  init();
})();
