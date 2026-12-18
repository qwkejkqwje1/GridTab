/* ==========================================================================
   GridTab v3.7 — Extras
   1) Кнопка «Закрыть неиспользуемые вкладки» (в один клик, с кнопкой «Вернуть»)
   2) Блок популярных/недавних сайтов без подписей (chrome.topSites + chrome.history)
   ========================================================================== */
(function () {
  'use strict';

  const hasChrome = typeof chrome !== 'undefined';
  const btnClean = document.getElementById('btn-clean-tabs');
  const badge = document.getElementById('clean-tabs-badge');
  const quick = document.getElementById('quick-sites');
  const undoBox = document.getElementById('undo-toast');

  const settings = {
    staleTabsMinutes: 4320, showQuickSites: true,
    staleSkipPinned: true, staleSkipAudible: true, staleCurrentWindowOnly: false
  };
  const HOUR = 3600 * 1000;

  function app() { return window.GridApp || {}; }
  function toast(msg) { if (app().showToast) app().showToast(msg); }

  function isPlainUrl(u) {
    return /^https?:\/\//i.test(u || '');
  }
  function hostOf(u) {
    try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; }
  }
  function ruStale(minutes) {
    const m = Math.round(Number(minutes) || 0);
    if (m < 60) return `${m} мин.`;
    if (m < 1440) {
      const h = m / 60;
      return `${Number.isInteger(h) ? h : h.toFixed(1).replace('.', ',')} ч`;
    }
    const d = m / 1440;
    return `${Number.isInteger(d) ? d : d.toFixed(1).replace('.', ',')} дн.`;
  }

  /* ---------- 1. Неиспользуемые вкладки ---------- */
  function findStaleTabs(cb) {
    if (!hasChrome || !chrome.tabs) { cb([], false); return; }
    const query = settings.staleCurrentWindowOnly ? { currentWindow: true } : {};
    chrome.tabs.query(query, (tabs) => {
      if (chrome.runtime.lastError) { cb([], false); return; }
      const limit = Date.now() - settings.staleTabsMinutes * 60 * 1000;
      let supported = false;
      const stale = (tabs || []).filter((t) => {
        if (typeof t.lastAccessed === 'number') supported = true;
        // Активную и выделенные не закрываем никогда
        if (t.active || t.highlighted) return false;
        if (settings.staleSkipPinned && t.pinned) return false;
        if (settings.staleSkipAudible && t.audible) return false;
        if (!isPlainUrl(t.url)) return false;
        return typeof t.lastAccessed === 'number' && t.lastAccessed < limit;
      });
      cb(stale, supported);
    });
  }

  function refreshBadge() {
    if (!btnClean || !badge) return;
    findStaleTabs((stale) => {
      badge.textContent = stale.length > 99 ? '99+' : String(stale.length);
      badge.hidden = stale.length === 0;
      btnClean.title = stale.length
        ? `Закрыть неиспользуемые вкладки (${stale.length} шт. старше ${ruStale(settings.staleTabsMinutes)}) — в один клик`
        : `Нет вкладок, не использовавшихся дольше ${ruStale(settings.staleTabsMinutes)}`;
    });
  }

  let undoTimer = null;
  function showUndo(closed) {
    if (!undoBox) return;
    undoBox.innerHTML = '';
    const txt = document.createElement('span');
    txt.textContent = `Закрыто вкладок: ${closed.length}`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Вернуть';
    btn.addEventListener('click', () => {
      closed.forEach((t) => chrome.tabs.create({ url: t.url, active: false }));
      undoBox.hidden = true;
      toast('Вкладки восстановлены');
      setTimeout(refreshBadge, 600);
    });
    undoBox.append(txt, btn);
    undoBox.hidden = false;
    clearTimeout(undoTimer);
    undoTimer = setTimeout(() => { undoBox.hidden = true; }, 10000);
  }

  if (btnClean) {
    btnClean.addEventListener('click', () => {
      findStaleTabs((stale, supported) => {
        if (!supported) { toast('Эта версия Chrome не сообщает время последнего использования вкладок (нужен Chrome 121+)'); return; }
        if (!stale.length) { toast(`Нет вкладок, не использовавшихся дольше ${ruStale(settings.staleTabsMinutes)}`); return; }
        const snapshot = stale.map((t) => ({ url: t.url, title: t.title }));
        chrome.tabs.remove(stale.map((t) => t.id), () => {
          void chrome.runtime.lastError;
          showUndo(snapshot);
          setTimeout(refreshBadge, 500);
        });
      });
    });
  }

  /* ---------- 2. Популярные и недавние сайты ---------- */
  const SKIP_HOST = /(^|\.)(google|bing|yandex|duckduckgo)\.[a-z.]+$/i;

  function isUsable(u) {
    if (!isPlainUrl(u)) return false;
    try {
      const x = new URL(u);
      if (SKIP_HOST.test(x.hostname) && (x.pathname.startsWith('/search') || x.searchParams.has('q'))) return false;
    } catch { return false; }
    return true;
  }

  function pickUnique(list, n, usedHosts) {
    const out = [];
    for (const it of list) {
      if (!isUsable(it.url)) continue;
      const h = hostOf(it.url);
      if (!h || usedHosts.has(h)) continue;
      usedHosts.add(h);
      out.push({ title: (it.title || h).trim() || h, url: it.url });
      if (out.length >= n) break;
    }
    return out;
  }

  function chip(site, bigIcon) {
    const a = document.createElement('a');
    a.className = 'qs-chip';
    a.href = site.url;
    a.title = `${site.title}\n${site.url}`;
    const src = window.GridIcons && window.GridIcons.getChromeFaviconUrl ? window.GridIcons.getChromeFaviconUrl(site.url, 32) : '';
    if (src) {
      const img = document.createElement('img');
      const sz = bigIcon ? 20 : 16;
      img.src = src; img.alt = ''; img.width = sz; img.height = sz;
      a.appendChild(img);
    }
    const span = document.createElement('span');
    span.textContent = site.title.length > 26 ? site.title.slice(0, 25) + '…' : site.title;
    a.appendChild(span);
    a.addEventListener('click', (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      if (app().openSite) app().openSite(site.url, false);
      else window.location.href = site.url;
    });
    return a;
  }

  function row(chips, extra, cls) {
    const r = document.createElement('div');
    r.className = 'qs-row' + (cls ? ' ' + cls : '');
    chips.forEach(c => r.appendChild(c));
    if (extra) r.appendChild(extra);
    return r;
  }

  function topSites() {
    return new Promise((resolve) => {
      if (!hasChrome || !chrome.topSites) { resolve([]); return; }
      chrome.topSites.get((list) => resolve(chrome.runtime.lastError ? [] : (list || [])));
    });
  }

  function hasHistory() {
    return new Promise((resolve) => {
      if (!hasChrome || !chrome.permissions) { resolve(false); return; }
      chrome.permissions.contains({ permissions: ['history'] }, (ok) => resolve(Boolean(ok) && Boolean(chrome.history)));
    });
  }

  function recentSites() {
    return new Promise((resolve) => {
      chrome.history.search({ text: '', maxResults: 150, startTime: Date.now() - 14 * 24 * HOUR }, (items) => {
        if (chrome.runtime.lastError) { resolve([]); return; }
        resolve((items || []).sort((a, b) => b.lastVisitTime - a.lastVisitTime));
      });
    });
  }

  async function renderQuick() {
    if (!quick) return;
    if (!settings.showQuickSites) { quick.hidden = true; return; }
    const used = new Set();
    const popular = pickUnique(await topSites(), 3, used);
    quick.innerHTML = '';

    // v3.8: без подписей «Популярные/Недавние» — два ряда чипов, первый
    // выделен крупными фавиконками и плотностью, ряды разделены линией (CSS)
    if (popular.length) quick.appendChild(row(popular.map(s => chip(s, true)), null, 'qs-row-main'));

    if (await hasHistory()) {
      const recent = pickUnique(await recentSites(), 3, used);
      if (recent.length) quick.appendChild(row(recent.map(s => chip(s, false))));
    } else {
      const ask = document.createElement('button');
      ask.type = 'button';
      ask.className = 'qs-ask';
      ask.textContent = '+ история';
      ask.title = 'Разрешить доступ к истории, чтобы показывать недавние сайты';
      ask.addEventListener('click', () => {
        chrome.permissions.request({ permissions: ['history'] }, (granted) => {
          if (granted) renderQuick(); else toast('Без доступа к истории недавние сайты показать нельзя');
        });
      });
      quick.appendChild(row([], ask));
    }
    quick.hidden = popular.length === 0 && !quick.querySelector('.qs-ask') && !quick.querySelectorAll('.qs-chip').length;
  }

  /* ---------- Настройки из app.js ---------- */
  window.GridExtras = {
    onSettings(s) {
      if (!s) return;
      settings.staleTabsMinutes = Number(s.staleTabsMinutes) > 0
        ? Number(s.staleTabsMinutes)
        : (Number(s.staleTabsHours) > 0 ? Number(s.staleTabsHours) * 60 : 4320);
      settings.staleSkipPinned = s.staleSkipPinned !== false;
      settings.staleSkipAudible = s.staleSkipAudible !== false;
      settings.staleCurrentWindowOnly = Boolean(s.staleCurrentWindowOnly);
      settings.showQuickSites = s.showQuickSites !== false;
      refreshBadge();
      renderQuick();
    }
  };

  // Если настройки уже применены до загрузки этого файла — подхватываем их сами
  try {
    const st = app().getState && app().getState();
    if (st && st.settings) window.GridExtras.onSettings(st.settings);
  } catch { /* ignore */ }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { refreshBadge(); renderQuick(); }
  });
})();
