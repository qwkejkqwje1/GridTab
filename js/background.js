/* ==========================================================================
   GridTab v3.1 — MV3 Service Worker
   - Context Menu "Добавить на GridTab"
   - Background Weather Cache Refresh (chrome.alarms every 30 min)
   - Background Pomodoro Timer + System Notifications
   - Offscreen Document Coordinator for Persistent Audio/Radio
   - Background RSS/Atom Feed Proxy (CORS-friendly)
   ========================================================================== */

const STORAGE_KEY = 'gridtab_state_v1';
const WEATHER_CACHE_KEY = 'gridtab_weather_cache_v4';
const POMODORO_KEY = 'gridtab_pomodoro_v3';
const MENU_ID = 'gridtab-add-page';
const MENU_SPLIT_ID = 'gridtab-open-split';
const ALARM_WEATHER = 'gridtab-weather-refresh';
const ALARM_POMODORO = 'gridtab-pomodoro-done';

/* ---- Install / Startup ---- */
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: 'Добавить на GridTab',
      contexts: ['page', 'link']
    });
    chrome.contextMenus.create({
      id: MENU_SPLIT_ID,
      title: 'Открыть в параллельном просмотре ◧',
      contexts: ['page', 'link']
    });
  });
  chrome.alarms.create(ALARM_WEATHER, { periodInMinutes: 30 });
  refreshAllWeatherCaches().catch(() => {});
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(ALARM_WEATHER, { periodInMinutes: 30 });
  refreshAllWeatherCaches().catch(() => {});
});

/* ---- Helpers ---- */
function uid(prefix) {
  return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

function guessTitle(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    const part = host.split('.')[0] || host;
    return part.charAt(0).toUpperCase() + part.slice(1);
  } catch {
    return 'Сайт';
  }
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function findFreeSlot(items, cols, rows) {
  for (let y = 1; y <= rows; y++) {
    for (let x = 1; x <= cols; x++) {
      if (!items.some(it => rectsOverlap(it, { x, y, w: 1, h: 1 }))) return { x, y };
    }
  }
  return null;
}

/* ---- Нативный параллельный просмотр (Chrome 155+ Split View API) ---- */
function nativeSplitSupported() {
  return !!(chrome.tabs && typeof chrome.tabs.createSplit === 'function');
}
function inSplitTab(tab) {
  return !!tab && typeof tab.splitViewId === 'number' && tab.splitViewId !== -1;
}
async function openSplitBeside(tab, url) {
  const target = url || chrome.runtime.getURL('newtab.html?nosplit=1');
  if (tab && nativeSplitSupported() && !inSplitTab(tab) && !tab.pinned &&
      !(typeof tab.groupId === 'number' && tab.groupId !== -1)) {
    try {
      await chrome.tabs.create({
        url: target,
        index: (typeof tab.index === 'number' ? tab.index + 1 : undefined),
        active: false,
        splitWithTabId: tab.id
      });
      return;
    } catch { /* фолбэк ниже */ }
  }
  await chrome.tabs.create({ url: target, active: true });
}

if (chrome.commands && chrome.commands.onCommand) {
  chrome.commands.onCommand.addListener(async (command) => {
    if (command !== 'open-split-grid') return;
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    await openSplitBeside(tabs && tabs[0], null);
  });
}

/* ---- Context Menu Quick Add ---- */
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === MENU_SPLIT_ID) {
    // Ссылка — справа от текущей вкладки; по странице — GridTab справа
    const link = info.linkUrl && /^https?:\/\//i.test(info.linkUrl) ? info.linkUrl : null;
    await openSplitBeside(tab, link);
    return;
  }
  if (info.menuItemId !== MENU_ID) return;
  const url = info.linkUrl || info.pageUrl || (tab && tab.url);
  if (!url || !/^https?:\/\//i.test(url)) return;

  const title = info.linkUrl
    ? guessTitle(info.linkUrl)
    : ((tab && tab.title) ? tab.title.slice(0, 48) : guessTitle(url));

  const res = await chrome.storage.local.get([STORAGE_KEY]);
  const state = res[STORAGE_KEY];
  if (!state || !Array.isArray(state.spaces) || !state.spaces.length) return;

  const space = state.spaces.find(s => s.id === state.activeSpaceId) || state.spaces[0];
  const cols = (state.settings && state.settings.cols) || 10;
  const rows = (state.settings && state.settings.rows) || 5;
  const slot = findFreeSlot(space.items || [], cols, rows);

  if (!slot) {
    chrome.action.setBadgeText({ text: 'FULL' });
    chrome.action.setBadgeBackgroundColor({ color: '#ef4444' });
    setTimeout(() => chrome.action.setBadgeText({ text: '' }), 2200);
    return;
  }

  space.items.push({
    id: uid('t'),
    type: 'link',
    title,
    url,
    x: slot.x,
    y: slot.y,
    w: 1,
    h: 1,
    customIcon: null,
    healthcheck: false,
    rssUrl: ''
  });

  await chrome.storage.local.set({ [STORAGE_KEY]: state });
  chrome.action.setBadgeText({ text: '+1' });
  chrome.action.setBadgeBackgroundColor({ color: '#22c55e' });
  setTimeout(() => chrome.action.setBadgeText({ text: '' }), 1800);
});

/* ---- Background Weather Fetcher (Open-Meteo + 5-day + Sunrise/Sunset) ---- */
async function geocodeCity(city) {
  // v3.2: Open-Meteo по-русски для «Мурманск» отдаёт «Мурманский» (Астраханская обл.) первым.
  // Поэтому: count=10 + скоринг (точное имя, PPLA/PPLC, население), при слабом результате — Nominatim.
  const q = String(city || '').trim();
  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=10&language=ru&format=json`
    );
    if (res.ok) {
      const geo = await res.json();
      const results = Array.isArray(geo.results) ? geo.results : [];
      const ql = q.toLowerCase();
      let best = null; let bestScore = -Infinity;
      for (const r of results) {
        let score = 0;
        const name = String(r.name || '').toLowerCase();
        if (name === ql) score += 1000;
        else if (name.startsWith(ql)) score += 120;
        if (r.feature_code === 'PPLA' || r.feature_code === 'PPLC') score += 500;
        else if (r.feature_code === 'PPL') score += 40;
        else if (r.feature_code === 'AIRP' || r.feature_code === 'CAPE') score -= 600;
        if (r.population) score += Math.min(300, Math.log10(r.population) * 40);
        if (score > bestScore) { bestScore = score; best = r; }
      }
      if (best && bestScore >= 300) {
        return { latitude: best.latitude, longitude: best.longitude, name: best.name || q };
      }
    }
  } catch { /* fall through to Nominatim */ }
  // Fallback: Nominatim (OSM) корректно ищет по-русски
  const nRes = await fetch(
    `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=5&accept-language=ru`,
    { headers: { 'Accept': 'application/json' } }
  );
  if (!nRes.ok) throw new Error('Geo error');
  const list = await nRes.json();
  if (!Array.isArray(list) || !list.length) throw new Error('City not found');
  const place = list.find(r => ['city', 'town', 'village'].includes(r.type)) || list[0];
  const shortName = String(place.display_name || q).split(',')[0].trim() || q;
  return { latitude: Number(place.lat), longitude: Number(place.lon), name: shortName };
}

async function fetchCityWeather(city) {
  const loc = await geocodeCity(city);

  const wUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}` +
    `&current=temperature_2m,apparent_temperature,precipitation,wind_speed_10m,wind_gusts_10m,cloud_cover,weather_code,is_day` +
    `&hourly=precipitation_probability,precipitation&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset` +
    `&wind_speed_unit=ms&forecast_days=5&timezone=auto`;

  const wRes = await fetch(wUrl);
  if (!wRes.ok) throw new Error('Weather error');
  const w = await wRes.json();

  const nowIso = w.current && w.current.time ? w.current.time.slice(0, 13) : '';
  const allTimes = (w.hourly && w.hourly.time) || [];
  let startIdx = allTimes.findIndex(t => t.slice(0, 13) >= nowIso);
  if (startIdx < 0) startIdx = 0;

  const hours = allTimes.slice(startIdx, startIdx + 8).map((t, offset) => ({
    hour: String(t).slice(11, 13),
    prob: (w.hourly.precipitation_probability && w.hourly.precipitation_probability[startIdx + offset]) || 0,
    mm: Number(((w.hourly.precipitation && w.hourly.precipitation[startIdx + offset]) || 0).toFixed(1))
  }));

  const daily = ((w.daily && w.daily.time) || []).slice(0, 5).map((dateStr, i) => ({
    date: dateStr,
    code: w.daily.weather_code[i],
    tmax: Math.round(w.daily.temperature_2m_max[i]),
    tmin: Math.round(w.daily.temperature_2m_min[i]),
    prob: w.daily.precipitation_probability_max ? (w.daily.precipitation_probability_max[i] || 0) : 0
  }));

  return {
    // v3.2: показываем имя как ввёл пользователь, а не loc.name от геокодера («Мурманский»/«Murmansk»)
    city: city,
    resolvedName: loc.name || city,
    temp: Math.round(w.current.temperature_2m),
    feels: Math.round(w.current.apparent_temperature),
    wind: Math.round(w.current.wind_speed_10m),
    gusts: Math.round(w.current.wind_gusts_10m),
    precipMm: Number((w.current.precipitation || 0).toFixed(1)),
    clouds: w.current.cloud_cover || 0,
    code: w.current.weather_code,
    isDay: w.current.is_day === 1,
    sunrise: (w.daily && w.daily.sunrise && w.daily.sunrise[0]) || '',
    sunset: (w.daily && w.daily.sunset && w.daily.sunset[0]) || '',
    hours,
    daily,
    updatedAt: Date.now()
  };
}

async function refreshAllWeatherCaches(specificCity) {
  const res = await chrome.storage.local.get([STORAGE_KEY, WEATHER_CACHE_KEY]);
  const cache = res[WEATHER_CACHE_KEY] || {};
  const cities = new Set();

  if (specificCity) {
    cities.add(specificCity);
  } else {
    const state = res[STORAGE_KEY];
    if (state && Array.isArray(state.spaces)) {
      state.spaces.forEach(sp => {
        (sp.items || []).forEach(it => {
          if (it.type === 'widget' && it.widgetType === 'weather') {
            cities.add((it.data && it.data.city) || 'Мурманск');
          }
        });
      });
    }
  }

  for (const city of cities) {
    try {
      const key = city.toLowerCase().trim();
      cache[key] = await fetchCityWeather(city);
    } catch { /* keep previous cache */ }
  }

  await chrome.storage.local.set({ [WEATHER_CACHE_KEY]: cache });
  return cache;
}

/* ---- Alarms (Weather + Pomodoro Notification) ---- */
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_WEATHER) {
    refreshAllWeatherCaches().catch(() => {});
  } else if (alarm.name === ALARM_POMODORO) {
    const res = await chrome.storage.local.get([POMODORO_KEY]);
    const p = res[POMODORO_KEY] || {};
    const label = p.mode === 'break'
      ? 'Перерыв завершён — пора вернуться к задачам!'
      : 'Помодоро завершён! Сделайте короткий перерыв.';
    chrome.notifications.create('gridtab-pomo-' + Date.now(), {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: 'GridTab — Таймер Помодоро',
      message: label
    });
    await chrome.storage.local.set({
      [POMODORO_KEY]: { ...p, running: false, endTime: 0, remainingSec: 0 }
    });
  }
});

/* ---- Offscreen Document Coordinator (Persistent Audio) ---- */
async function ensureOffscreen() {
  if (!chrome.offscreen) return false;
  const contexts = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (contexts && contexts.length > 0) return true;
  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['AUDIO_PLAYBACK'],
    justification: 'Background ambient sound and web radio playback across tab navigation'
  });
  return true;
}

/* ---- Message Bus (Weather, Pomodoro, Audio, RSS Proxy) ---- */
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || !msg.type) return;

  if (msg.type === 'weather:refresh') {
    refreshAllWeatherCaches(msg.city)
      .then(cache => sendResponse({ ok: true, cache }))
      .catch(err => sendResponse({ ok: false, error: err.message }));
    return true;
  }


  if (msg.type === 'lens:upload' || msg.type === 'lens:uploadbyurl') {
    // v3.3: полноценный Google Lens Multisearch (картинка + текстовое описание + опциональный Режим ИИ udm=50)
    (async () => {
      const text = String(msg.text || '').trim();
      const aiMode = Boolean(msg.aiMode);

      function buildFinalLensUrl(rawUrl) {
        const u = new URL(rawUrl);
        if (text) {
          u.searchParams.set('q', text);
        }
        if (aiMode) {
          u.searchParams.set('udm', '50');
        } else if (text && u.hostname.includes('google.com') && !u.searchParams.get('udm')) {
          u.searchParams.set('udm', '26');
        }
        return u.toString();
      }

      function extractRedirectFromHtml(html) {
        if (!html) return '';
        const metaMatch = html.match(/content=["'][^"']*url=([^"'\s>]+)/i);
        if (metaMatch && metaMatch[1]) {
          return metaMatch[1].replace(/&amp;/g, '&');
        }
        const urlMatch = html.match(/https:\/\/(?:www\.google\.com|lens\.google\.com)\/search\?[^"'<>\s\\]+/i);
        if (urlMatch && urlMatch[0]) {
          return urlMatch[0].replace(/\\u003d/g, '=').replace(/\\u0026/g, '&').replace(/&amp;/g, '&');
        }
        return '';
      }

      try {
        if (msg.type === 'lens:uploadbyurl') {
          const imgUrl = String(msg.imageUrl || '').trim();
          if (!/^https?:\/\//i.test(imgUrl)) throw new Error('Некорректный URL изображения');
          const reqUrl = new URL('https://lens.google.com/uploadbyurl');
          reqUrl.searchParams.set('url', imgUrl);
          reqUrl.searchParams.set('hl', 'ru');
          if (text) reqUrl.searchParams.set('q', text);
          try {
            const r = await fetch(reqUrl.toString(), { method: 'GET', credentials: 'include', redirect: 'follow' });
            let finalUrl = r.url || '';
            if (!finalUrl || finalUrl.includes('/uploadbyurl')) {
              const html = await r.text().catch(() => '');
              const extracted = extractRedirectFromHtml(html);
              if (extracted) finalUrl = extracted;
            }
            if (finalUrl && !finalUrl.includes('/uploadbyurl')) {
              sendResponse({ ok: true, url: buildFinalLensUrl(finalUrl) });
              return;
            }
          } catch { /* fall back to direct URL */ }
          if (aiMode) reqUrl.searchParams.set('udm', '50');
          sendResponse({ ok: true, url: reqUrl.toString() });
          return;
        }

        const bin = atob(String(msg.dataBase64 || ''));
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: msg.mime || 'image/jpeg' });
        const form = new FormData();
        form.append('encoded_image', blob, msg.filename || 'image.jpg');
        if (msg.dimensions) {
          form.append('processed_image_dimensions', String(msg.dimensions));
        }
        form.append('image_url', '');
        const st = Date.now();
        const uploadUrl = `https://lens.google.com/v3/upload?hl=ru&st=${st}`;
        const r = await fetch(uploadUrl, {
          method: 'POST',
          body: form,
          credentials: 'include',
          redirect: 'follow'
        });
        let finalUrl = r.url || '';
        const isSearchRedirect = finalUrl && !finalUrl.includes('/v3/upload') &&
          (finalUrl.includes('lens.google.com') || finalUrl.includes('google.com/search'));

        if (!isSearchRedirect) {
          const html = await r.text().catch(() => '');
          const extracted = extractRedirectFromHtml(html);
          if (extracted) finalUrl = extracted;
        }

        if (!finalUrl || finalUrl.includes('/v3/upload')) {
          throw new Error('Lens did not return a search URL (HTTP ' + r.status + ')');
        }
        sendResponse({ ok: true, url: buildFinalLensUrl(finalUrl) });
      } catch (err) {
        sendResponse({ ok: false, error: String((err && err.message) || err) });
      }
    })();
    return true;
  }

  if (msg.type === 'rss:fetch') {
    const url = String(msg.url || '').trim();
    if (!/^https?:\/\//i.test(url)) {
      sendResponse({ ok: false, error: 'Invalid URL' });
      return true;
    }
    fetch(url, { cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const text = await r.text();
        sendResponse({ ok: true, text });
      })
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg.type === 'pomodoro:start') {
    const secs = Number.isFinite(Number(msg.seconds)) ? Math.max(1, Number(msg.seconds)) : 1500;
    const totalSec = Number.isFinite(Number(msg.totalSec)) ? Number(msg.totalSec) : secs;
    const endTime = Date.now() + (secs * 1000);
    const data = { running: true, mode: msg.mode || 'work', endTime, totalSec, remainingSec: secs };
    chrome.storage.local.set({ [POMODORO_KEY]: data }).then(() => {
      chrome.alarms.create(ALARM_POMODORO, { when: endTime });
      sendResponse({ ok: true, data });
    });
    return true;
  }

  if (msg.type === 'pomodoro:stop') {
    chrome.alarms.clear(ALARM_POMODORO);
    const rem = Number.isFinite(Number(msg.remainingSec)) ? Math.max(0, Number(msg.remainingSec)) : 1500;
    const totalSec = Number.isFinite(Number(msg.totalSec)) ? Number(msg.totalSec) : 1500;
    const data = { running: false, mode: msg.mode || 'work', endTime: 0, totalSec, remainingSec: rem };
    chrome.storage.local.set({ [POMODORO_KEY]: data }).then(() => sendResponse({ ok: true, data }));
    return true;
  }

  if (msg.type === 'audio:cmd') {
    ensureOffscreen()
      .then((ok) => {
        if (!ok) { sendResponse({ ok: false }); return; }
        chrome.runtime.sendMessage({ target: 'offscreen', ...msg.payload }, (resp) => {
          if (chrome.runtime.lastError) {
            sendResponse({ ok: false, error: chrome.runtime.lastError.message });
            return;
          }
          sendResponse(resp || { ok: true });
        });
      })
      .catch((err) => sendResponse({ ok: false, error: err && err.message }));
    return true;
  }
});

/* ---- Muninn: быстрая заметка и досылка очереди ---- */
importScripts('muninn.js');
chrome.commands.onCommand.addListener(command => {
  if (command !== 'muninn-quick') return;
  chrome.windows.create({ url: chrome.runtime.getURL('muninn.html'), type: 'popup', width: 420, height: 620 });
});
chrome.alarms.create('muninn-flush', { periodInMinutes: 5 });
chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === 'muninn-flush') self.Muninn.flush().catch(() => {});
});
