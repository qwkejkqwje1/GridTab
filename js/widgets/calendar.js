/* ==========================================================================
   GridTab v3.3 — Modular Widget: Google Calendar "Up Next" (Unified OAuth)
   ========================================================================== */

const GCAL_CACHE_KEY = 'gridtab_gcal_cache_v3';

function formatCountdown(isoStart) {
  const diffMs = Date.parse(isoStart) - Date.now();
  if (Number.isNaN(diffMs)) return '';
  if (diffMs <= 0) return 'сейчас';
  const mins = Math.round(diffMs / 60000);
  if (mins < 60) return `через ${mins} мин`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hrs < 24) return `через ${hrs}ч ${rem}м`;
  return `через ${Math.floor(hrs / 24)} дн`;
}

export function render(item, _onUpdate, helpers) {
  const wrap = document.createElement('div');
  wrap.className = 'widget-cal';
  let currentEvents = [];

  const head = document.createElement('div');
  head.className = 'widget-notes-head';
  const title = document.createElement('span');
  title.textContent = '📅 Календарь · Далее';
  const authBtn = document.createElement('button');
  authBtn.type = 'button';
  authBtn.className = 'wt-mini-btn';
  authBtn.textContent = 'Google';
  authBtn.addEventListener('pointerdown', e => e.stopPropagation());
  authBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    loadEvents(true);
  });
  head.append(title, authBtn);

  const list = document.createElement('div');
  list.className = 'cal-list';
  wrap.append(head, list);

  function paint(events, needsSetup) {
    currentEvents = events || [];
    list.innerHTML = '';
    if (!currentEvents.length) {
      const empty = document.createElement('div');
      empty.className = 'wt-empty';
      empty.textContent = needsSetup
        ? 'Подключите Google в Настройках → Интеграция с Google (или во вкладке G.Tasks).'
        : 'Нет ближайших событий в Google Calendar.';
      list.appendChild(empty);
      return;
    }
    currentEvents.slice(0, item.h >= 2 ? 4 : 2).forEach((ev, idx) => {
      const row = document.createElement('div');
      row.className = 'cal-row' + (idx === 0 ? ' next' : '');
      const start = (ev.start && (ev.start.dateTime || ev.start.date)) || '';
      const timeLabel = start.length > 15 ? start.slice(11, 16) : 'Весь день';
      const cd = idx === 0 && start.length > 15 ? formatCountdown(start) : '';

      const t = document.createElement('span');
      t.className = 'cal-time';
      t.textContent = timeLabel;
      const name = document.createElement('span');
      name.className = 'cal-name';
      name.textContent = ev.summary || '(без названия)';
      row.append(t, name);
      if (cd) {
        const badge = document.createElement('span');
        badge.className = 'cal-cd';
        badge.textContent = cd;
        row.appendChild(badge);
      }
      list.appendChild(row);
    });
  }

  async function loadEvents(interactive) {
    if (!window.GridGoogleAuth) return;
    try {
      const nowIso = encodeURIComponent(new Date().toISOString());
      const json = await window.GridGoogleAuth.authFetch(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${nowIso}&singleEvents=true&orderBy=startTime&maxResults=5`,
        null,
        interactive
      );
      authBtn.textContent = '↻';
      const events = (json && json.items) || [];
      if (chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ [GCAL_CACHE_KEY]: events });
      }
      paint(events, false);
    } catch (err) {
      const needSetup = err && err.message === 'NEED_SETUP';
      if (interactive && helpers && helpers.onToast) {
        helpers.onToast(needSetup
          ? 'Укажите Google OAuth Client ID в Настройках → Google (без правки manifest.json)'
          : (err.message || 'Ошибка Google Calendar OAuth'));
      }
      if (!currentEvents.length) paint([], needSetup);
    }
  }

  const cdTimer = setInterval(() => {
    if (!wrap.isConnected) { clearInterval(cdTimer); return; }
    if (currentEvents.length) paint(currentEvents, false);
  }, 30000);

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get([GCAL_CACHE_KEY], (res) => {
      paint(res[GCAL_CACHE_KEY] || [], false);
      loadEvents(false);
    });
  } else {
    paint([], true);
  }

  return wrap;
}
