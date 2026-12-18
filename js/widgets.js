/* ==========================================================================
   GridTab v3.1 — Dynamic ES-Module Widget Loader + Tile Healthcheck & RSS
   Only loads a widget module via import() when it is actually on the grid!
   ========================================================================== */

(function () {
  'use strict';

  const HEALTH_CACHE_PREFIX = 'gridtab_hc_';
  const HEALTH_TTL_MS = 60 * 1000;
  const RSS_CACHE_PREFIX = 'gridtab_rss_';
  const RSS_READ_PREFIX = 'gridtab_rss_read_';
  const RSS_TTL_MS = 15 * 60 * 1000;

  const ALLOWED_WIDGETS = new Set([
    'clock', 'weather', 'tasks', 'calendar', 'pomodoro',
    'currency', 'status', 'rss', 'calc', 'sound', 'notes', 'spotify', 'sysinfo', 'keep'
  ]);

  const moduleCache = new Map();

  function resolveWidgetUrl(type) {
    if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
      return chrome.runtime.getURL(`js/widgets/${type}.js`);
    }
    return `./js/widgets/${type}.js`;
  }

  function loadWidgetModule(type) {
    const safeType = ALLOWED_WIDGETS.has(type) ? type : 'clock';
    if (!moduleCache.has(safeType)) {
      moduleCache.set(safeType, import(resolveWidgetUrl(safeType)));
    }
    return moduleCache.get(safeType);
  }

  function renderWidgetContent(item, onUpdateData, helpers) {
    const host = document.createElement('div');
    host.className = 'widget-host';

    loadWidgetModule(item.widgetType)
      .then((mod) => {
        if (!host.isConnected) return;
        const el = mod.render(item, onUpdateData, helpers || {});
        host.innerHTML = '';
        host.appendChild(el);
      })
      .catch(() => {
        if (host.isConnected) host.textContent = item.title || 'Виджет';
      });

    return host;
  }

  /* ---- Background RSS Proxy Helper ---- */
  function fetchTextViaBg(url) {
    return new Promise((resolve, reject) => {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ type: 'rss:fetch', url }, (resp) => {
          if (!chrome.runtime.lastError && resp && resp.ok && typeof resp.text === 'string') {
            resolve(resp.text);
          } else {
            fetch(url).then(r => r.ok ? r.text() : Promise.reject(new Error('HTTP ' + r.status))).then(resolve, reject);
          }
        });
      } else {
        fetch(url).then(r => r.ok ? r.text() : Promise.reject(new Error('HTTP ' + r.status))).then(resolve, reject);
      }
    });
  }

  /* ---- Async Healthcheck for Link Tiles ---- */
  function applyHealthDot(dot, status, ms) {
    dot.classList.remove('ok', 'slow', 'down');
    dot.classList.add(status);
    dot.title = status === 'down' ? 'Сервис недоступен' : `Онлайн · ${ms} мс`;
  }

  function runHealthcheck(tileEl, item) {
    if (!item.healthcheck || !item.url || !/^https?:\/\//i.test(item.url)) return;
    const dot = document.createElement('span');
    dot.className = 'tile-health-dot';
    dot.title = 'Проверка доступности...';
    tileEl.appendChild(dot);

    const cacheKey = HEALTH_CACHE_PREFIX + item.url;
    try {
      const raw = sessionStorage.getItem(cacheKey);
      if (raw) {
        const c = JSON.parse(raw);
        if (Date.now() - c.ts < HEALTH_TTL_MS) {
          applyHealthDot(dot, c.status, c.ms);
          return;
        }
      }
    } catch { /* ignore */ }

    const run = () => {
      const t0 = performance.now();
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4000);
      fetch(item.url, { mode: 'no-cors', cache: 'no-store', signal: ctrl.signal })
        .then(() => {
          clearTimeout(timer);
          const ms = Math.round(performance.now() - t0);
          const status = ms > 1200 ? 'slow' : 'ok';
          applyHealthDot(dot, status, ms);
          try { sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), status, ms })); } catch { /* ignore */ }
        })
        .catch(() => {
          clearTimeout(timer);
          applyHealthDot(dot, 'down', 0);
          try { sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), status: 'down', ms: 0 })); } catch { /* ignore */ }
        });
    };

    if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 1000 });
    else setTimeout(run, 150);
  }

  /* ---- Async RSS Badge for Link Tiles ---- */
  function markRssRead(item) {
    if (!item.rssUrl) return;
    try { localStorage.setItem(RSS_READ_PREFIX + item.id, String(Date.now())); } catch { /* ignore */ }
  }

  function runRssCheck(tileEl, item) {
    if (!item.rssUrl || !/^https?:\/\//i.test(item.rssUrl)) return;
    const cacheKey = RSS_CACHE_PREFIX + item.rssUrl;
    const lastRead = Number(localStorage.getItem(RSS_READ_PREFIX + item.id) || 0);

    const renderBadge = (dates) => {
      if (!tileEl.isConnected) return;
      const unread = lastRead ? dates.filter(ts => ts > lastRead).length : Math.min(dates.length, 9);
      if (unread <= 0) return;
      const badge = document.createElement('span');
      badge.className = 'tile-rss-badge';
      badge.textContent = unread > 9 ? '9+' : String(unread);
      badge.title = `Новых записей в фиде: ${unread}`;
      tileEl.appendChild(badge);
    };

    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const c = JSON.parse(raw);
        if (Date.now() - c.ts < RSS_TTL_MS) { renderBadge(c.dates || []); return; }
      }
    } catch { /* ignore */ }

    setTimeout(() => {
      fetchTextViaBg(item.rssUrl)
        .then((xmlText) => {
          const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
          const nodes = Array.from(doc.querySelectorAll('item, entry')).slice(0, 15);
          const dates = nodes.map((n) => {
            const dEl = n.querySelector('pubDate, published, updated');
            const parsed = dEl ? Date.parse(dEl.textContent) : Date.now();
            return Number.isNaN(parsed) ? Date.now() : parsed;
          });
          try { localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), dates })); } catch { /* ignore */ }
          renderBadge(dates);
        })
        .catch(() => {});
    }, 200);
  }

  window.GridWidgets = {
    ALLOWED_WIDGETS,
    renderWidgetContent,
    fetchTextViaBg,
    runHealthcheck,
    runRssCheck,
    markRssRead
  };
})();
