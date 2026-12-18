/* ==========================================================================
   GridTab v3.1 — Store, Undo/Redo History, IndexedDB (Wallpaper + FS Handle),
                  Isolated Secrets, GitHub Gist Sync & Grid Collision Helpers
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY = 'gridtab_state_v1';
  const SECRETS_KEY = 'gridtab_secrets_v1';
  const THEME_CACHE_KEY = 'gridtab_theme_cache';
  const IDB_NAME = 'gridtab_media_db';
  const IDB_WALLPAPERS = 'wallpapers';
  const IDB_HANDLES = 'handles';
  const WALLPAPER_KEY = 'current_wallpaper';
  const FS_HANDLE_KEY = 'autosave_file_handle';

  const FOLDER_COLORS = [
    '#3b82f6', '#8b5cf6', '#ec4899', '#ef4444',
    '#f97316', '#eab308', '#22c55e', '#14b8a6', '#64748b'
  ];

  const TAB_GROUP_COLORS = {
    blue: '#3b82f6', purple: '#a855f7', cyan: '#06b6d4', green: '#22c55e',
    orange: '#f97316', pink: '#ec4899', red: '#ef4444', yellow: '#eab308', grey: '#64748b'
  };

  const VALID_SEARCH_ENGINES = ['google', 'perplexity', 'ddg', 'yandex', 'github'];

  const DEFAULT_SETTINGS = {
    cols: 10,
    rows: 5,
    tileSize: 88,
    gap: 14,
    theme: 'dark',
    stylePreset: 'glass',
    bgColor: '#0b0d12',
    tileOpacity: 0.78,
    bgDim: 0.4,
    showGridLines: true,
    invisibleGrid: false,
    splitOnNewTab: false,
    staleTabsHours: 72,
    staleTabsMinutes: 4320,
    staleSkipPinned: true,
    staleSkipAudible: true,
    staleCurrentWindowOnly: false,
    showQuickSites: true,
    locked: false,
    customCss: '',
    searchEngine: 'google',
    modules: {
      searchBar: true,
      openTabs: true,
      switchToOpenTab: true,
      widgets: true,
      healthcheck: false,
      rss: true
    },
    backup: {
      gistToken: '',
      gistId: '',
      gistAutoSync: false
    },
    animation: {
      scene: 'none',
      speed: 1,
      density: 1,
      color: '#3b82f6',
      fps: 30
    }
  };

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function createDefaultState() {
    return {
      version: 3,
      settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
      activeSpaceId: 'sp_main',
      spaces: [
        {
          id: 'sp_main',
          name: 'Основной',
          zones: [
            { id: 'z_work', title: 'Работа', color: '#3b82f6', x: 1, y: 1, w: 3, h: 3 },
            { id: 'z_media', title: 'Медиа и дела', color: '#8b5cf6', x: 9, y: 1, w: 2, h: 3 }
          ],
          items: [
            { id: 't_gh', type: 'link', title: 'GitHub', url: 'https://github.com', x: 1, y: 1, w: 1, h: 1, customIcon: null, healthcheck: false, rssUrl: '' },
            { id: 't_gl', type: 'link', title: 'Google', url: 'https://google.com', x: 2, y: 1, w: 1, h: 1, customIcon: null, healthcheck: false, rssUrl: '' },
            {
              id: 'sc_morning',
              type: 'scenario',
              title: 'Старт дня',
              urls: ['https://mail.google.com', 'https://calendar.google.com', 'https://github.com'],
              createGroup: true,
              groupColor: 'blue',
              x: 3,
              y: 1,
              w: 1,
              h: 1
            },
            { id: 't_gm', type: 'link', title: 'Gmail', url: 'https://mail.google.com', x: 1, y: 2, w: 2, h: 1, customIcon: null, healthcheck: false, rssUrl: '' },
            {
              id: 'f_dev',
              type: 'folder',
              title: 'Инструменты',
              color: '#3b82f6',
              x: 1,
              y: 3,
              w: 1,
              h: 1,
              children: [
                { id: 't_rx', type: 'link', title: 'Regex101', url: 'https://regex101.com', customIcon: null },
                { id: 't_mdn', type: 'link', title: 'MDN Docs', url: 'https://developer.mozilla.org', customIcon: null },
                { id: 't_ci', type: 'link', title: 'Can I Use', url: 'https://caniuse.com', customIcon: null }
              ]
            },
            { id: 'w_clock', type: 'widget', widgetType: 'clock', title: 'Часы', x: 5, y: 1, w: 2, h: 1, data: {} },
            { id: 't_yt', type: 'link', title: 'YouTube', url: 'https://youtube.com', x: 9, y: 1, w: 1, h: 1, customIcon: null, healthcheck: false, rssUrl: '' },
            { id: 't_rd', type: 'link', title: 'Reddit', url: 'https://reddit.com', x: 10, y: 1, w: 1, h: 1, customIcon: null, healthcheck: false, rssUrl: '' },
            {
              id: 'w_tasks',
              type: 'widget',
              widgetType: 'tasks',
              title: 'Задачи',
              x: 9,
              y: 2,
              w: 2,
              h: 2,
              data: {
                activeTab: 'tasks',
                activeListId: 'lst_default',
                sortByStars: false,
                lists: [
                  {
                    id: 'lst_default',
                    title: 'Мой список',
                    tasks: [
                      { id: 'tk_1', text: 'Настроить звёзды сложности ★ (1–6)', done: false, stars: 3 },
                      { id: 'tk_2', text: 'Подключить синхронизацию Google Tasks', done: false, stars: 5 }
                    ]
                  }
                ],
                scratchpad: 'Временный черновик — скиньте сюда ссылку, код или заметку.'
              }
            }
          ]
        },
        {
          id: 'sp_work',
          name: 'Работа',
          zones: [],
          items: [
            { id: 't_cal', type: 'link', title: 'Calendar', url: 'https://calendar.google.com', x: 1, y: 1, w: 2, h: 1, customIcon: null },
            { id: 't_drv', type: 'link', title: 'Google Drive', url: 'https://drive.google.com', x: 1, y: 2, w: 1, h: 1, customIcon: null },
            { id: 't_not', type: 'link', title: 'Notion', url: 'https://notion.so', x: 2, y: 2, w: 1, h: 1, customIcon: null },
            { id: 't_fig', type: 'link', title: 'Figma', url: 'https://figma.com', x: 1, y: 3, w: 1, h: 1, customIcon: null }
          ]
        },
        {
          id: 'sp_tools',
          name: 'Инструменты',
          zones: [],
          items: [
            { id: 't_tr', type: 'link', title: 'Translate', url: 'https://translate.google.com', x: 1, y: 1, w: 1, h: 1, customIcon: null },
            { id: 't_ex', type: 'link', title: 'Excalidraw', url: 'https://excalidraw.com', x: 2, y: 1, w: 1, h: 1, customIcon: null },
            { id: 't_js', type: 'link', title: 'JSON Crack', url: 'https://jsoncrack.com', x: 3, y: 1, w: 1, h: 1, customIcon: null }
          ]
        }
      ]
    };
  }

  function hasChromeStorage() {
    return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  }

  function clampNumber(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }


  function sanitizeUrl(u) {
    // v3.2: whitelist схем для импортированных/сохранённых адресов (защита от javascript:/data: в чужих бэкапах)
    const str = String(u || '').trim();
    if (/^(https?|chrome|edge|about|file):\/\//i.test(str)) return str;
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(str)) return 'https://' + str;
    return 'https://example.com';
  }

  function normalizeItem(it) {
    if (!it || typeof it !== 'object') return null;
    const type = ['link', 'folder', 'widget', 'scenario', 'split'].includes(it.type) ? it.type : 'link';
    const maxW = type === 'widget' ? 6 : 2;
    const maxH = type === 'scenario' ? 1 : (type === 'widget' ? 4 : 2);
    const w = Math.round(clampNumber(it.w, 1, maxW, 1));
    const h = Math.round(clampNumber(it.h, 1, maxH, 1));
    const base = {
      id: it.id || uid(type[0]),
      type,
      title: String(it.title || 'Без названия').slice(0, 60),
      x: Math.round(clampNumber(it.x, 1, 18, 1)),
      y: Math.round(clampNumber(it.y, 1, 8, 1)),
      w,
      h
    };
    if (type === 'link') {
      base.url = sanitizeUrl(it.url);
      base.customIcon = it.customIcon || null;
      base.healthcheck = Boolean(it.healthcheck);
      base.rssUrl = String(it.rssUrl || '').trim();
    } else if (type === 'split') {
      // Ярлык готового параллельного просмотра: пара сайтов слева/справа
      base.urlA = sanitizeUrl(it.urlA);
      base.urlB = sanitizeUrl(it.urlB);
      base.customIcon = it.customIcon || null;
    } else if (type === 'folder') {
      base.color = it.color || '#3b82f6';
      base.children = Array.isArray(it.children)
        ? it.children.map(c => ({
            id: c.id || uid('t'),
            type: 'link',
            title: String(c.title || 'Ссылка').slice(0, 60),
            url: sanitizeUrl(c.url),
            customIcon: c.customIcon || null
          }))
        : [];
    } else if (type === 'scenario') {
      base.urls = Array.isArray(it.urls) ? it.urls.map(String).filter(Boolean).map(sanitizeUrl) : [];
      base.createGroup = it.createGroup !== false;
      base.groupColor = TAB_GROUP_COLORS[it.groupColor] ? it.groupColor : 'blue';
    } else if (type === 'widget') {
      base.widgetType = ['clock', 'notes', 'weather', 'tasks', 'calendar', 'pomodoro', 'currency', 'status', 'rss', 'calc', 'sound', 'spotify', 'sysinfo', 'keep'].includes(it.widgetType) ? it.widgetType : 'clock';
      base.data = (it.data && typeof it.data === 'object') ? JSON.parse(JSON.stringify(it.data)) : {};
    }
    return base;
  }

  function normalizeZone(z) {
    if (!z || typeof z !== 'object') return null;
    return {
      id: z.id || uid('z'),
      title: String(z.title || 'Зона').slice(0, 32),
      color: z.color || '#3b82f6',
      x: Math.round(clampNumber(z.x, 1, 14, 1)),
      y: Math.round(clampNumber(z.y, 1, 8, 1)),
      w: Math.round(clampNumber(z.w, 1, 14, 3)),
      h: Math.round(clampNumber(z.h, 1, 8, 2))
    };
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object') return createDefaultState();

    const rawSet = raw.settings || {};
    const settings = {
      ...DEFAULT_SETTINGS,
      ...rawSet,
      modules: { ...DEFAULT_SETTINGS.modules, ...(rawSet.modules || {}) },
      backup: { ...DEFAULT_SETTINGS.backup, ...(rawSet.backup || {}) },
      animation: { ...DEFAULT_SETTINGS.animation, ...(rawSet.animation || {}) }
    };
    settings.cols = Math.round(clampNumber(settings.cols, 6, 16, 10));
    settings.rows = Math.round(clampNumber(settings.rows, 4, 8, 5));
    settings.tileSize = Math.round(clampNumber(settings.tileSize, 48, 124, 88));
    settings.gap = Math.round(clampNumber(settings.gap, 6, 28, 14));
    settings.tileOpacity = clampNumber(settings.tileOpacity, 0.2, 1, 0.78);
    settings.bgDim = clampNumber(settings.bgDim, 0, 0.85, 0.4);
    settings.theme = settings.theme === 'light' ? 'light' : 'dark';
    settings.stylePreset = ['glass', 'minimal', 'terminal'].includes(settings.stylePreset) ? settings.stylePreset : 'glass';
    settings.searchEngine = VALID_SEARCH_ENGINES.includes(settings.searchEngine) ? settings.searchEngine : 'google';
    settings.locked = Boolean(settings.locked);
    settings.customCss = String(settings.customCss || '');
    // v3.8: тонкий срок закрытия вкладок в минутах; миграция из staleTabsHours.
    // staleTabsHours продолжаем писать (= minutes/60) для совместимости/отката.
    if (rawSet.staleTabsMinutes == null && rawSet.staleTabsHours != null) {
      settings.staleTabsMinutes = Number(rawSet.staleTabsHours) * 60;
    }
    settings.staleTabsMinutes = Math.round(clampNumber(settings.staleTabsMinutes, 5, 365 * 24 * 60, 4320));
    settings.staleTabsHours = settings.staleTabsMinutes / 60;
    settings.staleSkipPinned = settings.staleSkipPinned !== false;
    settings.staleSkipAudible = settings.staleSkipAudible !== false;
    settings.staleCurrentWindowOnly = Boolean(settings.staleCurrentWindowOnly);

    let spaces = [];
    if (Array.isArray(raw.spaces) && raw.spaces.length > 0) {
      spaces = raw.spaces.map((sp, idx) => ({
        id: sp.id || uid('sp'),
        name: String(sp.name || ('Экран ' + (idx + 1))).slice(0, 24),
        zones: Array.isArray(sp.zones) ? sp.zones.map(normalizeZone).filter(Boolean) : [],
        items: Array.isArray(sp.items) ? sp.items.map(normalizeItem).filter(Boolean) : []
      }));
    } else if (Array.isArray(raw.items)) {
      spaces = [{
        id: 'sp_main',
        name: 'Основной',
        zones: [],
        items: raw.items.map(normalizeItem).filter(Boolean)
      }];
    } else {
      return createDefaultState();
    }

    const activeSpaceId = spaces.some(s => s.id === raw.activeSpaceId) ? raw.activeSpaceId : spaces[0].id;
    return { version: 3, settings, activeSpaceId, spaces };
  }

  function syncThemeCache(settings) {
    try {
      localStorage.setItem(THEME_CACHE_KEY, JSON.stringify({
        theme: settings.theme,
        stylePreset: settings.stylePreset,
        bgColor: settings.bgColor,
        customCss: settings.customCss || ''
      }));
    } catch {
      // ignore
    }
  }

  function stripSecrets(state) {
    const copy = JSON.parse(JSON.stringify(state));
    if (copy.settings && copy.settings.backup) {
      copy.settings.backup.gistToken = '';
    }
    return copy;
  }

  function loadState() {
    return new Promise((resolve) => {
      if (hasChromeStorage()) {
        chrome.storage.local.get([STORAGE_KEY, SECRETS_KEY], (res) => {
          if (chrome.runtime && chrome.runtime.lastError) {
            resolve(createDefaultState());
            return;
          }
          const st = normalizeState(res[STORAGE_KEY]);
          const secrets = res[SECRETS_KEY] || {};
          // Гидратация токена из изолированного ключа (или миграция со старой версии)
          if (secrets.gistToken) {
            st.settings.backup.gistToken = String(secrets.gistToken);
          } else if (st.settings.backup.gistToken) {
            chrome.storage.local.set({ [SECRETS_KEY]: { gistToken: st.settings.backup.gistToken } });
          }
          syncThemeCache(st.settings);
          resolve(st);
        });
      } else {
        try {
          const raw = localStorage.getItem(STORAGE_KEY);
          const st = raw ? normalizeState(JSON.parse(raw)) : createDefaultState();
          const secRaw = localStorage.getItem(SECRETS_KEY);
          if (secRaw) {
            const sec = JSON.parse(secRaw);
            if (sec && sec.gistToken) st.settings.backup.gistToken = String(sec.gistToken);
          }
          syncThemeCache(st.settings);
          resolve(st);
        } catch {
          resolve(createDefaultState());
        }
      }
    });
  }

  let saveTimer = null;
  let gistTimer = null;

  function saveState(state, immediate) {
    syncThemeCache(state.settings);
    const commit = () => {
      // v3.2.1: отметка СВОЕГО сохранения — чтобы storage.onChanged в этой же вкладке
      // не принимал его за чужое и не перестраивал сетку (блокнот терял фокус при вводе)
      try { if (typeof window !== 'undefined') window.__gridtabOwnSaveAt = Date.now(); } catch { /* ignore */ }
      const cleanState = stripSecrets(state);
      const token = (state.settings && state.settings.backup && state.settings.backup.gistToken) || '';
      if (hasChromeStorage()) {
        chrome.storage.local.set({
          [STORAGE_KEY]: cleanState,
          [SECRETS_KEY]: { gistToken: token }
        });
      } else {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(cleanState));
          localStorage.setItem(SECRETS_KEY, JSON.stringify({ gistToken: token }));
        } catch {
          // ignore
        }
      }
      writeAutoSaveFile(cleanState).catch(() => {});
      if (state.settings.backup && state.settings.backup.gistAutoSync && token) {
        clearTimeout(gistTimer);
        gistTimer = setTimeout(() => {
          pushToGist(state).catch(() => {});
        }, 4000);
      }
    };
    if (immediate) {
      clearTimeout(saveTimer);
      commit();
    } else {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(commit, 120);
    }
  }

  /* ---- 20-step Undo / Redo History ---- */
  function createHistory(limit) {
    const max = limit || 20;
    const undoStack = [];
    const redoStack = [];
    return {
      push(state) {
        undoStack.push(JSON.stringify(state));
        if (undoStack.length > max) undoStack.shift();
        redoStack.length = 0;
      },
      canUndo() { return undoStack.length > 0; },
      canRedo() { return redoStack.length > 0; },
      undo(currentState) {
        if (!undoStack.length) return null;
        redoStack.push(JSON.stringify(currentState));
        return normalizeState(JSON.parse(undoStack.pop()));
      },
      redo(currentState) {
        if (!redoStack.length) return null;
        undoStack.push(JSON.stringify(currentState));
        return normalizeState(JSON.parse(redoStack.pop()));
      }
    };
  }

  /* ---- IndexedDB (Wallpapers + File System Access Handle) ---- */
  function openMediaDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_WALLPAPERS)) db.createObjectStore(IDB_WALLPAPERS);
        if (!db.objectStoreNames.contains(IDB_HANDLES)) db.createObjectStore(IDB_HANDLES);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbPut(storeName, key, value) {
    const db = await openMediaDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function idbGet(storeName, key) {
    try {
      const db = await openMediaDB();
      return await new Promise((resolve) => {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  async function idbDelete(storeName, key) {
    try {
      const db = await openMediaDB();
      await new Promise((resolve) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // ignore
    }
  }

  const saveWallpaper = (blob) => idbPut(IDB_WALLPAPERS, WALLPAPER_KEY, blob);
  const loadWallpaper = () => idbGet(IDB_WALLPAPERS, WALLPAPER_KEY);
  const clearWallpaper = () => idbDelete(IDB_WALLPAPERS, WALLPAPER_KEY);

  /* ---- File System Access API Auto-Backup ---- */
  async function pickAutoSaveFile(state) {
    if (typeof window.showSaveFilePicker !== 'function') {
      throw new Error('File System Access API недоступен в этом браузере');
    }
    const handle = await window.showSaveFilePicker({
      suggestedName: 'gridtab-autosave.json',
      types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }]
    });
    await idbPut(IDB_HANDLES, FS_HANDLE_KEY, handle);
    await writeAutoSaveFile(state);
    return handle.name;
  }

  async function getAutoSaveFileName() {
    const handle = await idbGet(IDB_HANDLES, FS_HANDLE_KEY);
    return handle ? handle.name : null;
  }

  async function writeAutoSaveFile(state) {
    const handle = await idbGet(IDB_HANDLES, FS_HANDLE_KEY);
    if (!handle) return false;
    const perm = await handle.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted') return false;
    const writable = await handle.createWritable();
    await writable.write(JSON.stringify(stripSecrets(state), null, 2));
    await writable.close();
    return true;
  }

  const clearAutoSaveFile = () => idbDelete(IDB_HANDLES, FS_HANDLE_KEY);

  /* ---- Private GitHub Gist Sync ---- */
  async function pushToGist(state) {
    const bk = state.settings.backup || {};
    const token = (bk.gistToken || '').trim();
    if (!token) throw new Error('Укажите GitHub Token (scope: gist)');
    const content = JSON.stringify(stripSecrets(state), null, 2);
    const body = {
      description: 'GridTab Backup',
      public: false,
      files: { 'gridtab-backup.json': { content } }
    };
    const isUpdate = Boolean(bk.gistId && bk.gistId.trim());
    const url = isUpdate
      ? `https://api.github.com/gists/${encodeURIComponent(bk.gistId.trim())}`
      : 'https://api.github.com/gists';

    const res = await fetch(url, {
      method: isUpdate ? 'PATCH' : 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error(`GitHub API: ${res.status}`);
    const data = await res.json();
    if (!bk.gistId && data.id) {
      state.settings.backup.gistId = data.id;
    }
    return data.id;
  }

  async function pullFromGist(state) {
    const bk = state.settings.backup || {};
    const token = (bk.gistToken || '').trim();
    const gistId = (bk.gistId || '').trim();
    if (!token || !gistId) throw new Error('Укажите Token и Gist ID');

    const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json'
      }
    });
    if (!res.ok) throw new Error(`GitHub API: ${res.status}`);
    const data = await res.json();
    const file = data.files && data.files['gridtab-backup.json'];
    if (!file || !file.content) throw new Error('Файл gridtab-backup.json не найден в Gist');
    const restored = parseImportedJson(file.content);
    restored.settings.backup = { ...bk };
    return restored;
  }

  /* ---- Grid Geometry & Collisions ---- */
  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function inBounds(x, y, w, h, cols, rows) {
    return x >= 1 && y >= 1 && x + w - 1 <= cols && y + h - 1 <= rows;
  }

  function getOverlappingItems(items, rect, excludeId) {
    return items.filter(it => it.id !== excludeId && rectsOverlap(it, rect));
  }

  function isAreaFree(items, x, y, w, h, cols, rows, excludeId) {
    if (!inBounds(x, y, w, h, cols, rows)) return false;
    return getOverlappingItems(items, { x, y, w, h }, excludeId).length === 0;
  }

  function findNearestFreeSlot(items, prefX, prefY, w, h, cols, rows, excludeId) {
    const candidates = [];
    for (let y = 1; y <= rows - h + 1; y++) {
      for (let x = 1; x <= cols - w + 1; x++) {
        if (isAreaFree(items, x, y, w, h, cols, rows, excludeId)) {
          candidates.push({ x, y, dist: Math.hypot(x - prefX, y - prefY) });
        }
      }
    }
    candidates.sort((a, b) => a.dist - b.dist);
    return candidates.length > 0 ? { x: candidates[0].x, y: candidates[0].y } : null;
  }

  function clampItemsToGrid(space, cols, rows) {
    const placed = [];
    for (const item of space.items) {
      let x = Math.min(Math.max(1, item.x), Math.max(1, cols - item.w + 1));
      let y = Math.min(Math.max(1, item.y), Math.max(1, rows - item.h + 1));
      if (!isAreaFree(placed, x, y, item.w, item.h, cols, rows)) {
        const slot = findNearestFreeSlot(placed, x, y, item.w, item.h, cols, rows);
        if (slot) { x = slot.x; y = slot.y; }
      }
      item.x = x;
      item.y = y;
      placed.push(item);
    }
    for (const z of (space.zones || [])) {
      z.x = Math.min(Math.max(1, z.x), cols);
      z.y = Math.min(Math.max(1, z.y), rows);
      z.w = Math.min(z.w, cols - z.x + 1);
      z.h = Math.min(z.h, rows - z.y + 1);
    }
  }

  function exportStateAsJson(state) {
    const payload = JSON.stringify(stripSecrets(state), null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const date = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gridtab-backup-${date}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function parseImportedJson(text) {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object') throw new Error('Некорректный JSON-файл');
    if (!Array.isArray(parsed.spaces) && !Array.isArray(parsed.items)) {
      throw new Error('Файл не содержит данных сетки GridTab');
    }
    return normalizeState(parsed);
  }

  window.GridStore = {
    STORAGE_KEY,
    SECRETS_KEY,
    FOLDER_COLORS,
    TAB_GROUP_COLORS,
    DEFAULT_SETTINGS,
    uid,
    createDefaultState,
    normalizeState,
    sanitizeUrl,
    stripSecrets,
    createHistory,
    loadState,
    saveState,
    saveWallpaper,
    loadWallpaper,
    clearWallpaper,
    pickAutoSaveFile,
    getAutoSaveFileName,
    writeAutoSaveFile,
    clearAutoSaveFile,
    pushToGist,
    pullFromGist,
    rectsOverlap,
    inBounds,
    getOverlappingItems,
    isAreaFree,
    findNearestFreeSlot,
    clampItemsToGrid,
    exportStateAsJson,
    parseImportedJson
  };
})();
