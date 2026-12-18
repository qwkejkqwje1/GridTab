/* ==========================================================================
   GridTab v3.4 — Modular Widget: Clock (Classic / Flip / Matrix + World Zones)
   - v3.4: компактная вёрстка 2×1 (время слева, дата и солнце справа, прогресс дня снизу)
   - v3.2.1: собственный интервал у каждого экземпляра (общий реестр экземпляров
     терял часы при перестройке сетки — часы «переставали работать»)
   - Восход/закат: из кэша погоды (background, Open-Meteo) по городу виджета;
     00:00/00:00 у Open-Meteo = полярная ночь / полярный день
   ========================================================================== */

const WEATHER_CACHE_KEY = 'gridtab_weather_cache_v4';

function formatZoneTime(tz) {
  try {
    return new Date().toLocaleTimeString('ru-RU', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '--:--';
  }
}

function hhmm(iso) {
  if (!iso || iso.length < 16) return '';
  return iso.slice(11, 16);
}

function cap(str) { return str ? str.charAt(0).toUpperCase() + str.slice(1) : str; }

export function render(item) {
  const style = (item.data && item.data.clockStyle) || 'classic';
  const city = (item.data && item.data.city) || 'Мурманск';
  const zonesRaw = (item.data && item.data.timezones) || 'UTC|UTC, Лондон|Europe/London, Токио|Asia/Tokyo';
  const zones = String(zonesRaw)
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
    .slice(0, 3)
    .map((entry) => {
      const [label, tz] = entry.includes('|') ? entry.split('|') : [entry, entry];
      return { label: label.trim(), tz: (tz || label).trim() };
    });

  // Компактный режим — одна строка в высоту (по умолчанию 2×1)
  const compact = item.h < 2;
  const showSeconds = style === 'matrix' || (!compact && style === 'classic' && item.w >= 3);

  const wrap = document.createElement('div');
  wrap.className = `widget-clock clock-style-${style} ${compact ? 'clock-compact' : 'clock-roomy'}`;

  /* ---- Время: часы : минуты (+ секунды) ---- */
  const timeRow = document.createElement('div');
  timeRow.className = 'clock-time-row';
  const hhEl = document.createElement('span');
  hhEl.className = 'ct-h';
  const colonEl = document.createElement('span');
  colonEl.className = 'ct-colon';
  colonEl.textContent = ':';
  const mmEl = document.createElement('span');
  mmEl.className = 'ct-m';
  timeRow.append(hhEl, colonEl, mmEl);
  let ssEl = null;
  if (showSeconds) {
    ssEl = document.createElement('span');
    ssEl.className = 'ct-s';
    timeRow.appendChild(ssEl);
  }

  /* ---- Дата ---- */
  const dayEl = document.createElement('div');
  dayEl.className = 'clock-dow';
  const dateEl = document.createElement('div');
  dateEl.className = 'widget-clock-date clock-date';
  const sunEl = document.createElement('div');
  sunEl.className = 'widget-clock-sun clock-sun';

  /* ---- Полоска «прогресс дня» ---- */
  const progress = document.createElement('div');
  progress.className = 'clock-progress';
  const progressFill = document.createElement('span');
  progress.appendChild(progressFill);

  if (compact) {
    const main = document.createElement('div');
    main.className = 'clock-main';
    const info = document.createElement('div');
    info.className = 'clock-info';
    info.append(dayEl, dateEl, sunEl);
    main.append(timeRow, info);
    wrap.append(main, progress);
  } else {
    wrap.append(timeRow, dayEl, dateEl, sunEl);
  }

  const zoneNodes = [];
  if (!compact && zones.length) {
    const zRow = document.createElement('div');
    zRow.className = 'clock-zones-row';
    zones.forEach((z) => {
      const chip = document.createElement('span');
      chip.className = 'clock-zone-chip';
      const lbl = document.createElement('em');
      lbl.textContent = z.label + ' ';
      const valEl = document.createElement('strong');
      chip.append(lbl, valEl);
      zRow.appendChild(chip);
      zoneNodes.push({ tz: z.tz, label: z.label, valEl });
    });
    wrap.appendChild(zRow);
    wrap.appendChild(progress);
  }

  // В компактном режиме мировые зоны — во всплывающей подсказке
  const tipZones = compact ? zones : [];

  let lastDay = '';
  function tick() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    hhEl.textContent = hh;
    mmEl.textContent = mm;
    if (ssEl) ssEl.textContent = String(now.getSeconds()).padStart(2, '0');
    colonEl.classList.toggle('off', now.getSeconds() % 2 === 1 && style !== 'matrix');

    const dayKey = now.toDateString();
    if (dayKey !== lastDay) {
      lastDay = dayKey;
      dayEl.textContent = cap(now.toLocaleDateString('ru-RU', { weekday: compact ? 'short' : 'long' })).replace('.', '');
      dateEl.textContent = now.toLocaleDateString('ru-RU', compact
        ? { day: 'numeric', month: 'short' }
        : { day: 'numeric', month: 'long' });
    }

    const dayPct = ((now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()) / 86400) * 100;
    progressFill.style.width = dayPct.toFixed(2) + '%';

    zoneNodes.forEach(({ tz, valEl }) => { valEl.textContent = formatZoneTime(tz); });
    if (tipZones.length) {
      wrap.title = tipZones.map(z => `${z.label}: ${formatZoneTime(z.tz)}`).join('\n');
    }
  }

  function paintSun(d) {
    if (!d) { sunEl.textContent = ''; return; }
    const sr = hhmm(d.sunrise);
    const ss = hhmm(d.sunset);
    if (!sr || !ss) { sunEl.textContent = ''; return; }
    if (sr === ss) {
      // Open-Meteo отдаёт 00:00/00:00, когда солнце не восходит / не заходит
      const month = new Date().getMonth(); // 0-янв
      let txt;
      if (month === 11 || month === 0 || month === 10) txt = compact ? '🌌 пол. ночь' : `🌌 ${city}: полярная ночь`;
      else if (month >= 4 && month <= 6) txt = compact ? '☀️ пол. день' : `☀️ ${city}: полярный день`;
      else txt = compact ? '↑— ↓—' : `🌅 — · 🌇 — · ${city}`;
      sunEl.textContent = txt;
      sunEl.title = city;
      return;
    }
    sunEl.textContent = compact ? `↑${sr} ↓${ss}` : `🌅 ${sr} · 🌇 ${ss} · ${city}`;
    sunEl.title = city;
  }

  function loadSun() {
    const key = city.toLowerCase().trim();
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get([WEATHER_CACHE_KEY], (res) => {
        const cache = res[WEATHER_CACHE_KEY] || {};
        if (cache[key]) { paintSun(cache[key]); return; }
        // Кэша нет — попросим background обновить погоду по этому городу
        if (chrome.runtime && chrome.runtime.sendMessage) {
          chrome.runtime.sendMessage({ type: 'weather:refresh', city }, (resp) => {
            if (!chrome.runtime.lastError && resp && resp.ok && resp.cache && resp.cache[key]) paintSun(resp.cache[key]);
            else sunEl.textContent = '';
          });
        } else sunEl.textContent = '';
      });
    } else sunEl.textContent = '';
  }

  tick();
  loadSun();
  let sunCounter = 0;
  const timer = setInterval(() => {
    if (!wrap.isConnected) { clearInterval(timer); return; }
    if (document.hidden) return; // не тратим ресурсы в фоновой вкладке
    tick();
    sunCounter += 1;
    if (sunCounter >= 900) { sunCounter = 0; loadSun(); } // раз в 15 мин
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && wrap.isConnected) tick(); });

  return wrap;
}
