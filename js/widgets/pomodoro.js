/* ==========================================================================
   GridTab v3.1 — Modular Widget: Pomodoro Timer (Cross-Tab Sync + Notifications)
   ========================================================================== */

const POMODORO_KEY = 'gridtab_pomodoro_v3';
const DURATIONS_KEY = 'gridtab_pomodoro_durations_v1'; // v3.5: свои длительности {work, break} в секундах
const MAX_SEC = 99 * 3600 + 59 * 60 + 59;

function fmt(sec) {
  const s = Math.max(0, Math.ceil(sec));
  if (s >= 3600) {
    const h = Math.floor(s / 3600);
    const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const r = String(s % 60).padStart(2, '0');
    return `${h}:${m}:${r}`;
  }
  const m = String(Math.floor(s / 60)).padStart(2, '0');
  const r = String(s % 60).padStart(2, '0');
  return `${m}:${r}`;
}

function fmtShort(sec) {
  if (sec % 3600 === 0) return `${sec / 3600}ч`;
  if (sec % 60 === 0) return `${sec / 60}м`;
  return fmt(sec);
}

// «25» → 25 мин · «1:30» → 1 мин 30 с · «1:30:00» → 1 ч 30 м · «90s» / «10m» / «1h»
function parseDuration(raw) {
  const str = String(raw || '').trim().toLowerCase().replace(',', '.');
  if (!str) return null;
  let sec = null;
  let m;
  if ((m = str.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/))) {
    sec = m[3] !== undefined
      ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
      : Number(m[1]) * 60 + Number(m[2]);
  } else if ((m = str.match(/^(\d+(?:\.\d+)?)\s*(s|с|sec|сек|m|м|min|мин|h|ч|час)?$/))) {
    const v = Number(m[1]);
    const u = m[2] || 'm';
    if (/^(s|с|sec|сек)$/.test(u)) sec = v;
    else if (/^(h|ч|час)$/.test(u)) sec = v * 3600;
    else sec = v * 60;
  }
  if (sec === null || !Number.isFinite(sec)) return null;
  sec = Math.round(sec);
  return sec >= 1 && sec <= MAX_SEC ? sec : null;
}

export function render() {
  const wrap = document.createElement('div');
  wrap.className = 'widget-pomo';

  const modeLbl = document.createElement('div');
  modeLbl.className = 'pomo-mode';
  modeLbl.textContent = 'Фокус 25м';

  const timeEl = document.createElement('div');
  timeEl.className = 'pomo-time';
  timeEl.title = 'Нажмите, чтобы задать своё время (25, 1:30, 45s, 2h)';
  timeEl.textContent = '25:00';

  const controls = document.createElement('div');
  controls.className = 'pomo-controls';

  const btnToggle = document.createElement('button');
  btnToggle.type = 'button';
  btnToggle.className = 'wt-mini-btn primary';
  btnToggle.textContent = 'Старт';

  const btnSwitch = document.createElement('button');
  btnSwitch.type = 'button';
  btnSwitch.className = 'wt-mini-btn';
  btnSwitch.textContent = '5м';
  btnSwitch.title = 'Переключить Фокус (25м) / Перерыв (5м)';

  const btnReset = document.createElement('button');
  btnReset.type = 'button';
  btnReset.className = 'wt-mini-btn';
  btnReset.textContent = '↺';
  btnReset.title = 'Сбросить';

  controls.append(btnToggle, btnSwitch, btnReset);
  wrap.append(modeLbl, timeEl, controls);

  [btnToggle, btnSwitch, btnReset].forEach(b => {
    b.addEventListener('pointerdown', e => e.stopPropagation());
    b.addEventListener('click', e => e.stopPropagation());
  });

  let state = { running: false, mode: 'work', endTime: 0, totalSec: 1500, remainingSec: 1500 };
  let durations = { work: 1500, break: 300 };
  const durOf = (mode) => (mode === 'break' ? durations.break : durations.work);
  let editing = false;

  function saveDurations() {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ [DURATIONS_KEY]: durations });
    }
  }
  function syncBackground(type, extra) {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({ type, mode: state.mode, ...extra }, () => { void chrome.runtime.lastError; });
    }
  }

  function startEditTime() {
    if (state.running || editing) return;
    editing = true;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'pomo-time-input';
    input.value = fmt(state.remainingSec);
    input.setAttribute('inputmode', 'numeric');
    input.setAttribute('aria-label', 'Время таймера');
    ['pointerdown', 'click', 'keydown', 'keyup', 'mousedown'].forEach(ev => input.addEventListener(ev, e => e.stopPropagation()));
    let done = false;
    const finish = (commit) => {
      if (done) return;
      done = true;
      editing = false;
      if (commit) {
        const secs = parseDuration(input.value);
        if (secs) {
          if (state.mode === 'break') durations.break = secs; else durations.work = secs;
          saveDurations();
          state = { ...state, running: false, endTime: 0, totalSec: secs, remainingSec: secs };
          syncBackground('pomodoro:stop', { totalSec: secs, remainingSec: secs });
        }
      }
      if (input.parentNode) input.replaceWith(timeEl);
      paint();
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    });
    input.addEventListener('blur', () => finish(true));
    timeEl.replaceWith(input);
    input.focus();
    input.select();
  }
  timeEl.addEventListener('pointerdown', e => e.stopPropagation());
  timeEl.addEventListener('click', (e) => { e.stopPropagation(); startEditTime(); });

  function paint() {
    let rem = state.remainingSec;
    if (state.running && state.endTime) {
      rem = Math.max(0, (state.endTime - Date.now()) / 1000);
      if (rem <= 0) state.running = false;
    }
    timeEl.textContent = fmt(rem);
    modeLbl.textContent = state.mode === 'break'
      ? `Перерыв ${fmtShort(durations.break)}`
      : `Фокус ${fmtShort(durations.work)}`;
    btnToggle.textContent = state.running ? 'Пауза' : 'Старт';
    btnSwitch.textContent = state.mode === 'break' ? fmtShort(durations.work) : fmtShort(durations.break);
    timeEl.classList.toggle('editable', !state.running);
    wrap.classList.toggle('running', state.running);
  }

  function load() {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get([POMODORO_KEY, DURATIONS_KEY], (res) => {
        if (res[DURATIONS_KEY]) {
          const d = res[DURATIONS_KEY];
          if (Number(d.work) > 0) durations.work = Number(d.work);
          if (Number(d.break) > 0) durations.break = Number(d.break);
        }
        if (res[POMODORO_KEY]) state = { ...state, ...res[POMODORO_KEY] };
        else state = { ...state, totalSec: durations.work, remainingSec: durations.work };
        paint();
      });
    } else {
      paint();
    }
  }

  btnToggle.addEventListener('click', () => {
    if (state.running) {
      const rem = Math.max(1, Math.round((state.endTime - Date.now()) / 1000));
      state = { ...state, running: false, endTime: 0, remainingSec: rem };
      if (chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ type: 'pomodoro:stop', mode: state.mode, totalSec: state.totalSec, remainingSec: rem });
      }
    } else {
      const secs = state.remainingSec > 0 ? state.remainingSec : durOf(state.mode);
      state = { ...state, running: true, endTime: Date.now() + secs * 1000, remainingSec: secs };
      if (chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ type: 'pomodoro:start', mode: state.mode, seconds: secs, totalSec: state.totalSec });
      }
    }
    paint();
  });

  btnSwitch.addEventListener('click', () => {
    const nextMode = state.mode === 'work' ? 'break' : 'work';
    const secs = durOf(nextMode);
    state = { running: false, mode: nextMode, endTime: 0, totalSec: secs, remainingSec: secs };
    if (chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({ type: 'pomodoro:stop', mode: nextMode, totalSec: secs, remainingSec: secs });
    }
    paint();
  });

  btnReset.addEventListener('click', () => {
    const secs = durOf(state.mode);
    state = { ...state, running: false, endTime: 0, totalSec: secs, remainingSec: secs };
    if (chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({ type: 'pomodoro:stop', mode: state.mode, totalSec: secs, remainingSec: secs });
    }
    paint();
  });

  function onStorageChanged(changes, area) {
    if (!wrap.isConnected) {
      if (chrome.storage && chrome.storage.onChanged) {
        chrome.storage.onChanged.removeListener(onStorageChanged);
      }
      return;
    }
    if (area === 'local' && changes[POMODORO_KEY] && changes[POMODORO_KEY].newValue) {
      state = { ...state, ...changes[POMODORO_KEY].newValue };
      if (!editing) paint();
    }
  }
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener(onStorageChanged);
  }

  const timer = setInterval(() => {
    if (!wrap.isConnected) {
      clearInterval(timer);
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
        chrome.storage.onChanged.removeListener(onStorageChanged);
      }
      return;
    }
    if (state.running && !editing) paint();
  }, 1000);

  load();
  return wrap;
}
