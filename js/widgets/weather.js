/* ==========================================================================
   GridTab v3.1 — Modular Widget: Animated Weather Pro (Canvas + Open-Meteo)
   - Instant cache from chrome.storage.local (updated by background chrome.alarms)
   - Dynamic sky gradient calculated in city local time (dawn/day/dusk/night)
   - Safe RAF lifecycle + click to toggle hourly precipitation / 5-day forecast
   ========================================================================== */

const WEATHER_CACHE_KEY = 'gridtab_weather_cache_v4';

function weatherIcon(code, isDay) {
  if (code === 0) return isDay === false ? '🌙' : '☀️';
  if (code <= 3) return isDay === false ? '☁️' : '⛅';
  if (code === 45 || code === 48) return '🌫️';
  if (code >= 51 && code <= 67) return '🌧️';
  if (code >= 71 && code <= 77) return '❄️';
  if (code >= 80 && code <= 82) return '🌦️';
  if (code >= 95) return '⛈️';
  return '☁️';
}

function weatherText(code) {
  if (code === 0) return 'Ясно';
  if (code === 1) return 'Преимущественно ясно';
  if (code === 2) return 'Переменная облачность';
  if (code === 3) return 'Пасмурно';
  if (code === 45 || code === 48) return 'Туман';
  if (code >= 51 && code <= 57) return 'Морось';
  if (code >= 61 && code <= 67) return 'Дождь';
  if (code >= 71 && code <= 77) return 'Снег';
  if (code >= 80 && code <= 82) return 'Ливень';
  if (code >= 85 && code <= 86) return 'Снегопад';
  if (code >= 95) return 'Гроза';
  return 'Облачно';
}

function getSkyGradient(data) {
  const parseMin = (iso) => {
    if (!iso || iso.length < 16) return null;
    const h = Number(iso.slice(11, 13));
    const m = Number(iso.slice(14, 16));
    return Number.isFinite(h) && Number.isFinite(m) ? (h * 60 + m) : null;
  };
  const nowMin = parseMin(data.cityTime) ?? (new Date().getHours() * 60 + new Date().getMinutes());
  const sr = parseMin(data.sunrise) ?? 390;
  const ss = parseMin(data.sunset) ?? 1140;
  const isStorm = data.code >= 95;
  const isRain = (data.code >= 51 && data.code <= 67) || (data.code >= 80 && data.code <= 82);

  if (isStorm) return 'linear-gradient(155deg, rgba(30,27,54,0.88), rgba(15,23,42,0.94))';
  if (Math.abs(nowMin - sr) < 45) return 'linear-gradient(155deg, rgba(234,88,12,0.42), rgba(59,130,246,0.38))';
  if (Math.abs(nowMin - ss) < 45) return 'linear-gradient(155deg, rgba(217,70,239,0.34), rgba(249,115,22,0.42))';
  if (!data.isDay && data.code <= 2) return 'linear-gradient(155deg, rgba(6,78,59,0.82), rgba(13,84,110,0.75) 55%, rgba(30,27,75,0.88))';
  if (!data.isDay) return 'linear-gradient(155deg, rgba(30,27,75,0.92), rgba(49,46,129,0.82))';
  if (isRain || data.clouds > 75) return 'linear-gradient(155deg, rgba(51,65,85,0.68), rgba(30,41,59,0.78))';
  return 'linear-gradient(155deg, rgba(2,132,199,0.72), rgba(37,99,235,0.62))';
}

function startWeatherCanvas(canvas, data) {
  const ctx = canvas.getContext('2d');
  let rafId = null;
  let stopped = false;
  let lastTs = 0;

  const isRain = (data.code >= 51 && data.code <= 67) || (data.code >= 80 && data.code <= 82) || data.code >= 95;
  const isSnow = data.code >= 71 && data.code <= 77;
  const isStorm = data.code >= 95;
  const isClearNight = !data.isDay && data.code <= 2;
  const isClearDay = data.isDay && data.code <= 1;

  const count = isRain ? Math.min(60, Math.max(18, Math.round(18 + (data.precipMm || 0.5) * 14))) :
                isSnow ? 28 : isClearNight ? 24 : 0;
  const windFactor = Math.min(4, (data.wind || 2) * 0.25);

  const drops = Array.from({ length: count }, () => ({
    x: Math.random() * 320,
    y: Math.random() * 200,
    v: isSnow ? (0.6 + Math.random() * 0.9) : (3.5 + Math.random() * 3.5),
    r: isSnow ? (1.2 + Math.random() * 1.6) : (0.7 + Math.random() * 1.2),
    phase: Math.random() * Math.PI * 2
  }));

  let flashAlpha = 0;

  function draw(now) {
    if (stopped || !canvas.isConnected) return;
    rafId = requestAnimationFrame(draw);
    if (document.hidden || now - lastTs < 42) return; // ~24 FPS
    lastTs = now;

    const w = canvas.clientWidth || 200;
    const h = canvas.clientHeight || 120;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.clearRect(0, 0, w, h);

    if (isClearDay) {
      const pulse = 0.14 + 0.05 * Math.sin(now * 0.002);
      const g = ctx.createRadialGradient(w - 26, 24, 4, w - 26, 24, 68);
      g.addColorStop(0, `rgba(253, 224, 71, ${pulse + 0.12})`);
      g.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    if (isClearNight) {
      for (const s of drops) {
        s.phase += 0.04;
        const a = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(s.phase));
        ctx.fillStyle = `rgba(226, 232, 240, ${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x % w, s.y % h, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (isRain) {
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
      ctx.lineWidth = 1;
      for (const d of drops) {
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - windFactor * 1.8, d.y + 8);
        ctx.stroke();
        d.x -= windFactor;
        d.y += d.v;
        if (d.y > h) { d.y = -8; d.x = Math.random() * (w + 40); }
        if (d.x < -10) d.x = w + 10;
      }
    }

    if (isSnow) {
      ctx.fillStyle = 'rgba(241, 245, 249, 0.65)';
      for (const d of drops) {
        d.phase += 0.04;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
        d.x += Math.sin(d.phase) * 0.4 - windFactor * 0.25;
        d.y += d.v;
        if (d.y > h) { d.y = -4; d.x = Math.random() * w; }
      }
    }

    if (isStorm) {
      if (Math.random() < 0.012) flashAlpha = 0.35;
      if (flashAlpha > 0.01) {
        ctx.strokeStyle = `rgba(253, 224, 71, ${flashAlpha.toFixed(2)})`;
        ctx.lineWidth = 3;
        ctx.strokeRect(1, 1, w - 2, h - 2);
        flashAlpha *= 0.82;
      }
    }
  }

  rafId = requestAnimationFrame(() => {
    if (!stopped) rafId = requestAnimationFrame(draw);
  });

  return () => {
    stopped = true;
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
  };
}

function readCachedWeather(city) {
  return new Promise((resolve) => {
    const key = city.toLowerCase().trim();
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get([WEATHER_CACHE_KEY], (res) => {
        const cache = res[WEATHER_CACHE_KEY] || {};
        resolve(cache[key] || null);
      });
    } else {
      resolve(null);
    }
  });
}

function requestWeatherRefresh(city) {
  return new Promise((resolve) => {
    const key = city.toLowerCase().trim();
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({ type: 'weather:refresh', city }, (resp) => {
        if (!chrome.runtime.lastError && resp && resp.ok && resp.cache && resp.cache[key]) resolve(resp.cache[key]);
        else resolve(null);
      });
    } else {
      resolve(null);
    }
  });
}

export function render(item) {
  const city = (item.data && item.data.city) || 'Мурманск';
  let viewMode = 'hourly';
  let latestData = null;
  let stopAnim = null;

  const wrap = document.createElement('div');
  wrap.className = 'widget-weather-live';

  const canvas = document.createElement('canvas');
  canvas.className = 'weather-canvas';

  const body = document.createElement('div');
  body.className = 'weather-live-body';

  const top = document.createElement('div');
  top.className = 'weather-top';

  const left = document.createElement('div');
  const cityEl = document.createElement('div');
  cityEl.className = 'weather-city';
  cityEl.textContent = city;
  const tempRow = document.createElement('div');
  tempRow.className = 'weather-temp-row';
  const tempEl = document.createElement('span');
  tempEl.className = 'weather-temp';
  tempEl.textContent = '--°';
  const feelsEl = document.createElement('span');
  feelsEl.className = 'weather-feels';
  tempRow.append(tempEl, feelsEl);

  const metaEl = document.createElement('div');
  metaEl.className = 'weather-meta';
  metaEl.textContent = `${city}`;
  left.append(cityEl, tempRow, metaEl);

  const right = document.createElement('div');
  right.className = 'weather-right-col';
  const windEl = document.createElement('div');
  windEl.className = 'weather-wind';
  windEl.textContent = '💨 --';
  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'wt-tab active';
  toggleBtn.textContent = '5 дней';
  toggleBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  toggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    viewMode = viewMode === 'hourly' ? 'daily' : 'hourly';
    toggleBtn.textContent = viewMode === 'hourly' ? '5 дней' : 'Часы';
    if (latestData) paintBottom(latestData);
  });
  right.append(windEl, toggleBtn);

  top.append(left, right);

  const bottom = document.createElement('div');
  bottom.className = 'weather-bottom';

  body.append(top, bottom);
  wrap.append(canvas, body);

  function paintBottom(d) {
    bottom.innerHTML = '';
    if (viewMode === 'daily') {
      const list = document.createElement('div');
      list.className = 'weather-daily-row';
      (d.daily || []).slice(0, 5).forEach((day) => {
        const col = document.createElement('div');
        col.className = 'weather-day-col';
        const dt = new Date(day.date + 'T12:00:00');
        const wd = dt.toLocaleDateString('ru-RU', { weekday: 'short' });
        const nEl = document.createElement('span'); nEl.className = 'wd-name'; nEl.textContent = wd;
        const iEl = document.createElement('span'); iEl.className = 'wd-ico'; iEl.textContent = weatherIcon(day.code, true);
        const tEl = document.createElement('span'); tEl.className = 'wd-t'; tEl.textContent = `${day.tmax}°/${day.tmin}°`;
        col.append(nEl, iEl, tEl);
        list.appendChild(col);
      });
      bottom.appendChild(list);
      return;
    }

    const bars = document.createElement('div');
    bars.className = 'weather-bars';
    (d.hours || []).slice(0, 8).forEach((h) => {
      const col = document.createElement('div');
      col.className = 'weather-bar-col';
      col.title = `${h.hour}:00 — осадки ${h.prob}% (${h.mm} мм/ч)`;
      const fill = document.createElement('div');
      fill.className = 'weather-bar-fill';
      fill.style.height = Math.max(12, h.prob) + '%';
      if (h.prob < 20) fill.style.opacity = '0.28';
      const lbl = document.createElement('span');
      lbl.className = 'weather-bar-lbl';
      lbl.textContent = h.hour;
      col.append(fill, lbl);
      bars.appendChild(col);
    });
    bottom.appendChild(bars);
  }

  function applyData(d) {
    if (!d) return;
    latestData = d;
    wrap.style.background = getSkyGradient(d);
    tempEl.textContent = (d.temp > 0 ? '+' : '') + d.temp + '°';
    feelsEl.textContent = `ощущ. ${d.feels > 0 ? '+' : ''}${d.feels}°`;
    cityEl.textContent = city;
    metaEl.textContent = `${weatherIcon(d.code, d.isDay)} ${weatherText(d.code)}${d.precipMm > 0 ? ` · ${d.precipMm} мм` : ''}`;
    windEl.textContent = `💨 ${d.wind} м/с${d.gusts > d.wind + 2 ? ` (${d.gusts})` : ''}`;
    paintBottom(d);
    if (stopAnim) stopAnim();
    stopAnim = startWeatherCanvas(canvas, d);
  }

  readCachedWeather(city).then((cached) => {
    if (cached) applyData(cached);
    const stale = !cached || (Date.now() - (cached.updatedAt || 0) > 25 * 60 * 1000);
    if (stale) {
      requestWeatherRefresh(city).then((fresh) => { if (fresh) applyData(fresh); });
    }
  });

  return wrap;
}
