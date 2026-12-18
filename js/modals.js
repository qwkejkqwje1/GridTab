/* ==========================================================================
   GridTab v3.1 — Modals, Folder Popover, Settings (Presets/CSS/Modules/Gist/FS/
                  Chrome Bookmarks Import), Context Menu & Ctrl+K Launcher
   ========================================================================== */

(function () {
  'use strict';

  const WIDGET_TITLE_MAP = {
    clock: 'Часы', notes: 'Блокнот', weather: 'Погода', tasks: 'Задачи',
    calendar: 'Календарь', pomodoro: 'Помодоро', currency: 'Курсы',
    status: 'Статус', rss: 'Лента', calc: 'Калькулятор', sound: 'Звук', spotify: 'Spotify', sysinfo: 'Система', keep: 'Google Keep'
  };

  /* ---- Безопасный калькулятор (рекурсивный спуск, без eval — MV3 CSP safe) ---- */
  function safeEvalMath(expr) {
    const clean = String(expr || '').replace(/,/g, '.').replace(/\s+/g, '');
    if (!clean || !/[+\-*/^%]/.test(clean)) return null;
    if (!/^[0-9.+\-*/^%()]+$/.test(clean)) return null;

    let pos = 0;
    function peek() { return clean[pos]; }
    function parseExpr() {
      let val = parseTerm();
      while (peek() === '+' || peek() === '-') {
        const op = clean[pos++];
        const rhs = parseTerm();
        val = op === '+' ? val + rhs : val - rhs;
      }
      return val;
    }
    function parseTerm() {
      let val = parsePower();
      while (peek() === '*' || peek() === '/' || peek() === '%') {
        const op = clean[pos++];
        const rhs = parsePower();
        if (op === '*') val *= rhs;
        else if (op === '/') val = rhs === 0 ? NaN : val / rhs;
        else val = rhs === 0 ? NaN : val % rhs;
      }
      return val;
    }
    function parsePower() {
      let base = parseUnary();
      if (peek() === '^') {
        pos++;
        base = Math.pow(base, parsePower());
      }
      return base;
    }
    function parseUnary() {
      if (peek() === '-') { pos++; return -parseUnary(); }
      if (peek() === '+') { pos++; return parseUnary(); }
      return parsePrimary();
    }
    function parsePrimary() {
      if (peek() === '(') {
        pos++;
        const v = parseExpr();
        if (peek() !== ')') return NaN;
        pos++;
        return v;
      }
      const start = pos;
      while (pos < clean.length && /[0-9.]/.test(clean[pos])) pos++;
      if (start === pos) return NaN;
      return Number(clean.slice(start, pos));
    }

    const res = parseExpr();
    if (pos !== clean.length || !Number.isFinite(res)) return null;
    return Number.isInteger(res) ? String(res) : String(Number(res.toFixed(6)));
  }

  function createModalsController(api) {
    const {
      getState,
      getActiveSpace,
      onBeforeMutate,
      onCommit,
      onApplyVisuals,
      onSwitchSpace,
      onLaunchScenario,
      onOpenUrl,
      onReloadWallpaper,
      onReplaceState,
      onToast
    } = api;

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = document.getElementById(btn.dataset.close);
        if (target) target.hidden = true;
      });
    });

    ['tile-modal-backdrop', 'settings-backdrop', 'cmd-backdrop', 'folder-overlay'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('mousedown', (e) => {
        if (e.target === el) el.hidden = true;
      });
    });

    /* ====================================================================
       1. РЕДАКТОР ПЛИТКИ / ПАПКИ / СЦЕНАРИЯ / ВИДЖЕТА / ЗОНЫ
       ==================================================================== */
    const tileBackdrop = document.getElementById('tile-modal-backdrop');
    const tileModalTitle = document.getElementById('tile-modal-title');
    const tileForm = document.getElementById('tile-form');
    const typeTabs = document.getElementById('tile-type-tabs');
    const fieldsLink = document.getElementById('fields-link');
    const fieldsFolder = document.getElementById('fields-folder');
    const fieldsScenario = document.getElementById('fields-scenario');
    const fieldsWidget = document.getElementById('fields-widget');
    const fieldsZone = document.getElementById('fields-zone');
    const fieldsSplit = document.getElementById('fields-split');
    const inputSplitTitle = document.getElementById('input-split-title');
    const inputSplitUrlA = document.getElementById('input-split-url-a');
    const inputSplitUrlB = document.getElementById('input-split-url-b');
    const splitSizePicker = document.getElementById('split-size-picker');

    const inputUrl = document.getElementById('input-url');
    const inputTitle = document.getElementById('input-title');
    const sizePicker = document.getElementById('size-picker');
    const iconModePicker = document.getElementById('icon-mode-picker');
    const extraMonogram = document.getElementById('icon-extra-monogram');
    const extraEmoji = document.getElementById('icon-extra-emoji');
    const extraCustom = document.getElementById('icon-extra-custom');
    const inputMonogram = document.getElementById('input-monogram');
    const inputIconColor = document.getElementById('input-icon-color');
    const inputEmoji = document.getElementById('input-emoji');
    const inputEmojiBg = document.getElementById('input-emoji-bg');
    const inputCustomFile = document.getElementById('input-custom-file');
    const btnPickIconFile = document.getElementById('btn-pick-icon-file');
    const customIconPreview = document.getElementById('custom-icon-preview');
    const inputHealthcheck = document.getElementById('input-healthcheck');
    const inputRssUrl = document.getElementById('input-rss-url');

    const inputFolderTitle = document.getElementById('input-folder-title');
    const newFolderColors = document.getElementById('new-folder-colors');

    const inputScenarioTitle = document.getElementById('input-scenario-title');
    const inputScenarioUrls = document.getElementById('input-scenario-urls');
    const inputScenarioGroup = document.getElementById('input-scenario-group');
    const inputScenarioGColor = document.getElementById('input-scenario-gcolor');
    const scenarioSizePicker = document.getElementById('scenario-size-picker');

    const widgetTypePicker = document.getElementById('widget-type-picker');
    const widgetSizePicker = document.getElementById('widget-size-picker');
    const fieldWeatherCity = document.getElementById('field-weather-city');
    const inputWeatherCity = document.getElementById('input-weather-city');
    const fieldClockOpts = document.getElementById('field-clock-opts');
    const inputClockStyle = document.getElementById('input-clock-style');
    const inputClockZones = document.getElementById('input-clock-zones');
    const inputClockCity = document.getElementById('input-clock-city');
    const fieldCurrencyPairs = document.getElementById('field-currency-pairs');
    const inputCurrencyPairs = document.getElementById('input-currency-pairs');
    const fieldStatusTargets = document.getElementById('field-status-targets');
    const inputStatusTargets = document.getElementById('input-status-targets');
    const fieldRssSource = document.getElementById('field-rss-source');
    const inputRssSource = document.getElementById('input-rss-source');
    const fieldSpotifyUrl = document.getElementById('field-spotify-url');
    const inputSpotifyUrl = document.getElementById('input-spotify-url');
    const fieldSoundRadio = document.getElementById('field-sound-radio');
    const inputSoundRadio = document.getElementById('input-sound-radio');

    const inputZoneTitle = document.getElementById('input-zone-title');
    const inputZoneW = document.getElementById('input-zone-w');
    const inputZoneH = document.getElementById('input-zone-h');
    const zoneColors = document.getElementById('zone-colors');

    const btnTileDelete = document.getElementById('btn-tile-delete');

    let tileCtx = null;

    function renderColorSwatches(container, selected, onPick) {
      container.innerHTML = '';
      window.GridStore.FOLDER_COLORS.forEach((col) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'swatch' + (col === selected ? ' active' : '');
        b.style.backgroundColor = col;
        b.addEventListener('click', () => {
          onPick(col);
          container.querySelectorAll('.swatch').forEach(s => s.classList.remove('active'));
          b.classList.add('active');
        });
        container.appendChild(b);
      });
    }

    function setTileKind(kind) {
      tileCtx.kind = kind;
      typeTabs.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.kind === kind));
      fieldsLink.hidden = kind !== 'link';
      fieldsFolder.hidden = kind !== 'folder';
      fieldsScenario.hidden = kind !== 'scenario';
      fieldsWidget.hidden = kind !== 'widget';
      fieldsZone.hidden = kind !== 'zone';
      if (fieldsSplit) fieldsSplit.hidden = kind !== 'split';
    }

    function setIconMode(mode) {
      tileCtx.iconMode = mode;
      iconModePicker.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
      extraMonogram.hidden = mode !== 'monogram';
      extraEmoji.hidden = mode !== 'emoji';
      extraCustom.hidden = mode !== 'custom';
    }

    function setSizeChoice(sizeStr) {
      tileCtx.size = sizeStr;
      sizePicker.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.size === sizeStr));
    }

    function setScenarioSize(sizeStr) {
      tileCtx.scenarioSize = sizeStr;
      scenarioSizePicker.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.size === sizeStr));
    }

    function setSplitSize(sizeStr) {
      tileCtx.splitSize = sizeStr;
      if (splitSizePicker) splitSizePicker.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.size === sizeStr));
    }

    function setWidgetSize(sizeStr) {
      tileCtx.widgetSize = sizeStr;
      widgetSizePicker.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.size === sizeStr));
    }

    function setWidgetType(wtype) {
      tileCtx.widgetType = wtype;
      widgetTypePicker.querySelectorAll('.widget-card').forEach(b => b.classList.toggle('active', b.dataset.wtype === wtype));
      fieldWeatherCity.hidden = wtype !== 'weather';
      fieldClockOpts.hidden = wtype !== 'clock';
      fieldCurrencyPairs.hidden = wtype !== 'currency';
      fieldStatusTargets.hidden = wtype !== 'status';
      fieldRssSource.hidden = wtype !== 'rss';
      fieldSoundRadio.hidden = wtype !== 'sound';
      fieldSpotifyUrl.hidden = wtype !== 'spotify';
      if (tileCtx.mode === 'create') {
        const defSize = (wtype === 'tasks') ? '3x2'
          : (wtype === 'notes' || wtype === 'weather' || wtype === 'rss' || wtype === 'keep' || wtype === 'spotify') ? '2x2' : '2x1';
        setWidgetSize(defSize);
      }
    }

    typeTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (btn && tileCtx) setTileKind(btn.dataset.kind);
    });
    sizePicker.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (btn && tileCtx) setSizeChoice(btn.dataset.size);
    });
    scenarioSizePicker.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (btn && tileCtx) setScenarioSize(btn.dataset.size);
    });
    if (splitSizePicker) splitSizePicker.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (btn && tileCtx) setSplitSize(btn.dataset.size);
    });
    widgetSizePicker.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (btn && tileCtx) setWidgetSize(btn.dataset.size);
    });
    iconModePicker.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (btn && tileCtx) setIconMode(btn.dataset.mode);
    });
    widgetTypePicker.addEventListener('click', (e) => {
      const btn = e.target.closest('.widget-card');
      if (btn && tileCtx) setWidgetType(btn.dataset.wtype);
    });

    btnPickIconFile.addEventListener('click', () => inputCustomFile.click());
    inputCustomFile.addEventListener('change', () => {
      const file = inputCustomFile.files && inputCustomFile.files[0];
      if (!file || !tileCtx) return;
      if (file.size > 512 * 1024) { onToast('Файл слишком большой (макс. 512 КБ)'); return; }
      const reader = new FileReader();
      reader.onload = () => {
        tileCtx.customDataUrl = reader.result;
        customIconPreview.innerHTML = '';
        const img = document.createElement('img');
        img.src = reader.result;
        customIconPreview.appendChild(img);
      };
      reader.readAsDataURL(file);
    });

    function openTileModal(options) {
      const mode = options.mode || 'create';
      const item = options.item || null;
      const isZoneEdit = mode === 'zone-edit';
      tileCtx = {
        mode,
        x: options.x || 1,
        y: options.y || 1,
        item,
        folderId: options.folderId || null,
        kind: isZoneEdit ? 'zone' : (options.kind || (item ? item.type : 'link')),
        size: item ? `${item.w || 1}x${item.h || 1}` : '1x1',
        splitSize: item ? `${item.w || 1}x${item.h || 1}` : '2x1',
        scenarioSize: item ? `${item.w || 1}x${item.h || 1}` : '1x1',
        widgetSize: item ? `${item.w || 2}x${item.h || 1}` : '2x1',
        iconMode: (item && item.customIcon && item.customIcon.mode) || 'auto',
        customDataUrl: (item && item.customIcon && item.customIcon.dataUrl) || null,
        folderColor: (item && item.color) || '#3b82f6',
        zoneColor: (item && item.color) || '#3b82f6',
        widgetType: (item && item.widgetType) || 'clock'
      };

      const isChildMode = mode === 'folder-child-create' || mode === 'folder-child-edit';
      typeTabs.hidden = mode !== 'create';
      sizePicker.parentElement.hidden = isChildMode;
      inputHealthcheck.closest('.optional-box').hidden = isChildMode;
      btnTileDelete.hidden = !(mode === 'edit' || mode === 'folder-child-edit' || isZoneEdit);

      tileModalTitle.textContent =
        mode === 'edit' ? 'Редактировать плитку' :
        isZoneEdit ? 'Редактировать зону' :
        mode === 'folder-child-create' ? 'Добавить сайт в папку' :
        mode === 'folder-child-edit' ? 'Редактировать ссылку' : 'Новый элемент';

      inputUrl.value = (item && item.url) || '';
      inputTitle.value = (item && item.title) || '';
      inputMonogram.value = (item && item.customIcon && item.customIcon.text) || '';
      inputIconColor.value = (item && item.customIcon && item.customIcon.color) || '#3b82f6';
      inputEmoji.value = (item && item.customIcon && item.customIcon.emoji) || '🚀';
      inputEmojiBg.value = (item && item.customIcon && item.customIcon.bg) || '#1e293b';
      inputHealthcheck.checked = Boolean(item && item.healthcheck);
      inputRssUrl.value = (item && item.rssUrl) || '';

      inputCustomFile.value = '';
      customIconPreview.innerHTML = '';
      if (tileCtx.customDataUrl) {
        const img = document.createElement('img');
        img.src = tileCtx.customDataUrl;
        customIconPreview.appendChild(img);
      }

      const prefill = options.prefill || {};
      if (inputSplitTitle) inputSplitTitle.value = (item && item.type === 'split' && item.title) || prefill.title || '';
      if (inputSplitUrlA) inputSplitUrlA.value = (item && item.type === 'split' && item.urlA) || prefill.urlA || '';
      if (inputSplitUrlB) inputSplitUrlB.value = (item && item.type === 'split' && item.urlB) || prefill.urlB || '';

      inputFolderTitle.value = (item && item.type === 'folder' && item.title) || '';
      renderColorSwatches(newFolderColors, tileCtx.folderColor, (c) => { tileCtx.folderColor = c; });

      inputScenarioTitle.value = (item && item.type === 'scenario' && item.title) || '';
      inputScenarioUrls.value = (item && item.type === 'scenario' && Array.isArray(item.urls)) ? item.urls.join('\n') : '';
      inputScenarioGroup.checked = item && item.type === 'scenario' ? item.createGroup !== false : true;
      inputScenarioGColor.value = (item && item.groupColor) || 'blue';

      inputWeatherCity.value = (item && item.data && item.data.city) || 'Мурманск';
      inputClockStyle.value = (item && item.data && item.data.clockStyle) || 'classic';
      inputClockZones.value = (item && item.data && item.data.timezones) || 'UTC|UTC, Лондон|Europe/London, Токио|Asia/Tokyo';
      if (inputClockCity) inputClockCity.value = (item && item.data && item.data.city) || 'Мурманск';
      inputCurrencyPairs.value = (item && item.data && item.data.pairs) || 'USD/RUB, USD/GEL, BTC, ETH';
      inputStatusTargets.value = (item && item.data && item.data.targets) || 'Localhost|http://localhost:9090\nGitHub|https://github.com';
      inputRssSource.value = (item && item.data && item.data.feedUrl) || 'microsoft/vscode';
      inputSpotifyUrl.value = (item && item.data && item.data.spotifyUrl) || '';
      inputSoundRadio.value = (item && item.data && item.data.radioUrl) || 'https://streams.ilovemusic.de/iloveradio17.mp3';

      inputZoneTitle.value = (isZoneEdit && item.title) || '';
      inputZoneW.value = (isZoneEdit && item.w) || 3;
      inputZoneH.value = (isZoneEdit && item.h) || 2;
      renderColorSwatches(zoneColors, tileCtx.zoneColor, (c) => { tileCtx.zoneColor = c; });

      setTileKind(isChildMode ? 'link' : tileCtx.kind);
      setSizeChoice(tileCtx.size);
      setSplitSize(tileCtx.splitSize);
      setScenarioSize(tileCtx.scenarioSize);
      setWidgetSize(tileCtx.widgetSize);
      setIconMode(tileCtx.iconMode);
      setWidgetType(tileCtx.widgetType);

      tileBackdrop.hidden = false;
      setTimeout(() => {
        if (tileCtx.kind === 'link') inputUrl.focus();
        else if (tileCtx.kind === 'folder') inputFolderTitle.focus();
        else if (tileCtx.kind === 'scenario') inputScenarioTitle.focus();
        else if (tileCtx.kind === 'split' && inputSplitUrlA) (inputSplitUrlA.value ? inputSplitUrlB : inputSplitUrlA).focus();
        else if (tileCtx.kind === 'zone') inputZoneTitle.focus();
      }, 20);
    }

    function buildCustomIconPayload() {
      if (tileCtx.iconMode === 'auto') return null;
      if (tileCtx.iconMode === 'monogram') {
        return { mode: 'monogram', text: inputMonogram.value.trim().slice(0, 2), color: inputIconColor.value };
      }
      if (tileCtx.iconMode === 'emoji') {
        return { mode: 'emoji', emoji: inputEmoji.value.trim() || '⭐', bg: inputEmojiBg.value };
      }
      if (tileCtx.iconMode === 'custom' && tileCtx.customDataUrl) {
        return { mode: 'custom', dataUrl: tileCtx.customDataUrl };
      }
      return null;
    }

    function buildWidgetData(wtype, prev, changedType) {
      const base = changedType ? {} : { ...(prev || {}) };
      if (wtype === 'weather') base.city = inputWeatherCity.value.trim() || 'Мурманск';
      else if (wtype === 'clock') {
        base.clockStyle = inputClockStyle.value || 'classic';
        base.timezones = inputClockZones.value.trim();
        base.city = inputClockCity ? (inputClockCity.value.trim() || 'Мурманск') : (base.city || 'Мурманск');
      } else if (wtype === 'currency') base.pairs = inputCurrencyPairs.value.trim() || 'USD/RUB, USD/GEL, BTC, ETH';
      else if (wtype === 'status') base.targets = inputStatusTargets.value.trim() || 'Localhost|http://localhost:9090';
      else if (wtype === 'rss') base.feedUrl = inputRssSource.value.trim() || 'microsoft/vscode';
      else if (wtype === 'spotify') {
        base.spotifyUrl = inputSpotifyUrl.value.trim() || base.spotifyUrl || '';
        if (!Array.isArray(base.spotifyPresets)) base.spotifyPresets = [];
      } else if (wtype === 'keep') {
        if (!Array.isArray(base.keepNotes)) base.keepNotes = [];
        if (typeof base.keepDraft !== 'string') base.keepDraft = '';
      }
      else if (wtype === 'sound') base.radioUrl = inputSoundRadio.value.trim() || 'https://streams.ilovemusic.de/iloveradio17.mp3';
      else if (wtype === 'tasks') {
        if (!Array.isArray(base.lists) || !base.lists.length) {
          base.lists = [{ id: window.GridStore.uid('lst'), title: 'Мой список', tasks: [] }];
          base.activeListId = base.lists[0].id;
        }
        if (typeof base.scratchpad !== 'string') base.scratchpad = '';
      }
      return base;
    }

    function parseSize(sizeStr) {
      const [w, h] = String(sizeStr || '1x1').split('x').map(Number);
      return { w: w || 1, h: h || 1 };
    }

    function findResizePlacement(space, item, newW, newH, settings) {
      if (window.GridStore.isAreaFree(space.items, item.x, item.y, newW, newH, settings.cols, settings.rows, item.id)) {
        return { x: item.x, y: item.y };
      }
      return window.GridStore.findNearestFreeSlot(
        space.items, item.x, item.y, newW, newH, settings.cols, settings.rows, item.id
      );
    }

    // v3.2: optional_host_permissions сами себя не запрашивают — просим доступ к origin
    // прямо по клику «Сохранить» (жест пользователя), иначе RSS/Status по произвольным сайтам не читаются.
    function requestOriginPermission(rawUrl) {
      try {
        if (typeof chrome === 'undefined' || !chrome.permissions || !chrome.permissions.request) return;
        const u = new URL(rawUrl);
        if (!/^https?:$/.test(u.protocol)) return;
        const origin = `${u.protocol}//${u.host}/*`;
        chrome.permissions.contains({ origins: [origin] }, (has) => {
          if (!has) chrome.permissions.request({ origins: [origin] }, () => { void chrome.runtime.lastError; });
        });
      } catch { /* ignore */ }
    }

    tileForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!tileCtx) return;
      try {
        const rssField = document.getElementById('input-rss-source');
        const statusField = document.getElementById('input-status-targets');
        const linkRssField = document.getElementById('input-rss-url');
        if (rssField && rssField.value && /^https?:\/\//i.test(rssField.value.trim())) requestOriginPermission(rssField.value.trim());
        if (linkRssField && linkRssField.value && /^https?:\/\//i.test(linkRssField.value.trim())) requestOriginPermission(linkRssField.value.trim());
        if (statusField && statusField.value) {
          statusField.value.split(/[\n,]/).forEach(part => {
            const urlPart = part.includes('|') ? part.split('|').slice(1).join('|').trim() : '';
            if (/^https?:\/\//i.test(urlPart)) requestOriginPermission(urlPart);
          });
        }
      } catch { /* ignore */ }

      const space = getActiveSpace();
      const { settings } = getState();

      // Дочерняя ссылка папки
      if (tileCtx.mode === 'folder-child-create' || tileCtx.mode === 'folder-child-edit') {
        const url = window.GridIcons.normalizeUrl(inputUrl.value);
        if (!url) { onToast('Введите URL сайта'); return; }
        const title = inputTitle.value.trim() || window.GridIcons.guessTitleFromUrl(url);
        const folder = space.items.find(it => it.id === tileCtx.folderId);
        if (!folder) return;

        onBeforeMutate();
        if (tileCtx.mode === 'folder-child-create') {
          folder.children.push({ id: window.GridStore.uid('t'), type: 'link', title, url, customIcon: buildCustomIconPayload() });
        } else {
          tileCtx.item.title = title;
          tileCtx.item.url = url;
          tileCtx.item.customIcon = buildCustomIconPayload();
        }
        tileBackdrop.hidden = true;
        onCommit();
        openFolderModal(folder);
        return;
      }

      // Визуальная зона
      if (tileCtx.kind === 'zone') {
        const title = inputZoneTitle.value.trim() || 'Зона';
        const w = Math.max(1, Math.min(settings.cols, Number(inputZoneW.value) || 3));
        const h = Math.max(1, Math.min(settings.rows, Number(inputZoneH.value) || 2));
        onBeforeMutate();
        if (tileCtx.mode === 'zone-edit' && tileCtx.item) {
          tileCtx.item.title = title;
          tileCtx.item.color = tileCtx.zoneColor;
          tileCtx.item.w = Math.min(w, settings.cols - tileCtx.item.x + 1);
          tileCtx.item.h = Math.min(h, settings.rows - tileCtx.item.y + 1);
        } else {
          space.zones = space.zones || [];
          space.zones.push({
            id: window.GridStore.uid('z'),
            title,
            color: tileCtx.zoneColor,
            x: Math.min(tileCtx.x, settings.cols - w + 1),
            y: Math.min(tileCtx.y, settings.rows - h + 1),
            w,
            h
          });
        }
        tileBackdrop.hidden = true;
        onCommit();
        return;
      }

      // Редактирование существующей плитки (проверяем место ДО onBeforeMutate!)
      if (tileCtx.mode === 'edit' && tileCtx.item) {
        const item = tileCtx.item;
        if (item.type === 'link') {
          const url = window.GridIcons.normalizeUrl(inputUrl.value);
          if (!url) { onToast('Введите URL сайта'); return; }
          const { w, h } = parseSize(tileCtx.size);
          let placement = { x: item.x, y: item.y };
          if (w !== item.w || h !== item.h) {
            placement = findResizePlacement(space, item, w, h, settings);
            if (!placement) { onToast('Не хватает свободного места для нового размера'); return; }
          }
          onBeforeMutate();
          item.x = placement.x; item.y = placement.y; item.w = w; item.h = h;
          item.url = url;
          item.title = inputTitle.value.trim() || window.GridIcons.guessTitleFromUrl(url);
          item.customIcon = buildCustomIconPayload();
          item.healthcheck = inputHealthcheck.checked;
          item.rssUrl = inputRssUrl.value.trim();
        } else if (item.type === 'split') {
          const urlA = window.GridIcons.normalizeUrl(inputSplitUrlA.value);
          const urlB = window.GridIcons.normalizeUrl(inputSplitUrlB.value);
          if (!urlA || !urlB) { onToast('Введите оба адреса: левый и правый сайт'); return; }
          const { w, h } = parseSize(tileCtx.splitSize);
          let placement = { x: item.x, y: item.y };
          if (w !== item.w || h !== item.h) {
            placement = findResizePlacement(space, item, w, h, settings);
            if (!placement) { onToast('Не хватает свободного места для нового размера'); return; }
          }
          onBeforeMutate();
          item.x = placement.x; item.y = placement.y; item.w = w; item.h = h;
          item.urlA = urlA;
          item.urlB = urlB;
          item.title = inputSplitTitle.value.trim() ||
            `${window.GridIcons.guessTitleFromUrl(urlA)} ◧ ${window.GridIcons.guessTitleFromUrl(urlB)}`;
        } else if (item.type === 'folder') {
          onBeforeMutate();
          item.title = inputFolderTitle.value.trim() || 'Папка';
          item.color = tileCtx.folderColor;
        } else if (item.type === 'scenario') {
          const urls = inputScenarioUrls.value.split('\n').map(s => window.GridIcons.normalizeUrl(s)).filter(Boolean);
          if (!urls.length) { onToast('Добавьте хотя бы один URL'); return; }
          const { w, h } = parseSize(tileCtx.scenarioSize);
          let placement = { x: item.x, y: item.y };
          if (w !== item.w || h !== item.h) {
            placement = findResizePlacement(space, item, w, h, settings);
            if (!placement) { onToast('Не хватает места для нового размера'); return; }
          }
          onBeforeMutate();
          item.x = placement.x; item.y = placement.y; item.w = w; item.h = h;
          item.title = inputScenarioTitle.value.trim() || 'Сценарий';
          item.urls = urls;
          item.createGroup = inputScenarioGroup.checked;
          item.groupColor = inputScenarioGColor.value;
        } else if (item.type === 'widget') {
          const { w, h } = parseSize(tileCtx.widgetSize);
          let placement = { x: item.x, y: item.y };
          if (w !== item.w || h !== item.h) {
            placement = findResizePlacement(space, item, w, h, settings);
            if (!placement) { onToast('Не хватает места для нового размера'); return; }
          }
          onBeforeMutate();
          item.x = placement.x; item.y = placement.y; item.w = w; item.h = h;
          const changedType = item.widgetType !== tileCtx.widgetType;
          item.widgetType = tileCtx.widgetType;
          if (changedType) {
            item.title = WIDGET_TITLE_MAP[tileCtx.widgetType] || 'Виджет';
          }
          item.data = buildWidgetData(tileCtx.widgetType, item.data || {}, changedType);
        }
        tileBackdrop.hidden = true;
        onCommit();
        return;
      }

      // Создание новой плитки
      let newItem = null;
      if (tileCtx.kind === 'link') {
        const url = window.GridIcons.normalizeUrl(inputUrl.value);
        if (!url) { onToast('Введите URL сайта'); return; }
        const { w, h } = parseSize(tileCtx.size);
        newItem = {
          id: window.GridStore.uid('t'),
          type: 'link',
          title: inputTitle.value.trim() || window.GridIcons.guessTitleFromUrl(url),
          url,
          x: tileCtx.x, y: tileCtx.y, w, h,
          customIcon: buildCustomIconPayload(),
          healthcheck: inputHealthcheck.checked,
          rssUrl: inputRssUrl.value.trim()
        };
      } else if (tileCtx.kind === 'folder') {
        newItem = {
          id: window.GridStore.uid('f'),
          type: 'folder',
          title: inputFolderTitle.value.trim() || 'Новая папка',
          color: tileCtx.folderColor,
          x: tileCtx.x, y: tileCtx.y, w: 1, h: 1,
          children: []
        };
      } else if (tileCtx.kind === 'scenario') {
        const urls = inputScenarioUrls.value.split('\n').map(s => window.GridIcons.normalizeUrl(s)).filter(Boolean);
        if (!urls.length) { onToast('Добавьте хотя бы один URL'); return; }
        const { w, h } = parseSize(tileCtx.scenarioSize);
        newItem = {
          id: window.GridStore.uid('sc'),
          type: 'scenario',
          title: inputScenarioTitle.value.trim() || 'Сценарий',
          urls,
          createGroup: inputScenarioGroup.checked,
          groupColor: inputScenarioGColor.value,
          x: tileCtx.x, y: tileCtx.y, w, h
        };
      } else if (tileCtx.kind === 'split') {
        const urlA = window.GridIcons.normalizeUrl(inputSplitUrlA.value);
        const urlB = window.GridIcons.normalizeUrl(inputSplitUrlB.value);
        if (!urlA || !urlB) { onToast('Введите оба адреса: левый и правый сайт'); return; }
        const { w, h } = parseSize(tileCtx.splitSize);
        newItem = {
          id: window.GridStore.uid('sp2'),
          type: 'split',
          title: inputSplitTitle.value.trim() ||
            `${window.GridIcons.guessTitleFromUrl(urlA)} ◧ ${window.GridIcons.guessTitleFromUrl(urlB)}`,
          urlA,
          urlB,
          x: tileCtx.x, y: tileCtx.y, w, h,
          customIcon: null
        };
      } else if (tileCtx.kind === 'widget') {
        const { w, h } = parseSize(tileCtx.widgetSize);
        newItem = {
          id: window.GridStore.uid('w'),
          type: 'widget',
          widgetType: tileCtx.widgetType,
          title: WIDGET_TITLE_MAP[tileCtx.widgetType] || 'Виджет',
          x: tileCtx.x, y: tileCtx.y, w, h,
          data: buildWidgetData(tileCtx.widgetType, {}, true)
        };
      }

      if (!window.GridStore.isAreaFree(space.items, newItem.x, newItem.y, newItem.w, newItem.h, settings.cols, settings.rows)) {
        const slot = window.GridStore.findNearestFreeSlot(
          space.items, newItem.x, newItem.y, newItem.w, newItem.h, settings.cols, settings.rows
        );
        if (!slot) { onToast('Нет свободного места для плитки такого размера'); return; }
        newItem.x = slot.x;
        newItem.y = slot.y;
      }

      onBeforeMutate();
      space.items.push(newItem);
      tileBackdrop.hidden = true;
      onCommit();
    });

    btnTileDelete.addEventListener('click', () => {
      if (!tileCtx) return;
      const space = getActiveSpace();
      onBeforeMutate();
      if (tileCtx.mode === 'zone-edit' && tileCtx.item) {
        space.zones = (space.zones || []).filter(z => z.id !== tileCtx.item.id);
        tileBackdrop.hidden = true;
        onCommit();
        return;
      }
      if (tileCtx.mode === 'folder-child-edit') {
        const folder = space.items.find(it => it.id === tileCtx.folderId);
        if (folder) {
          folder.children = folder.children.filter(c => c.id !== tileCtx.item.id);
          tileBackdrop.hidden = true;
          onCommit();
          openFolderModal(folder);
        }
        return;
      }
      if (tileCtx.item) {
        space.items = space.items.filter(it => it.id !== tileCtx.item.id);
        tileBackdrop.hidden = true;
        onCommit();
      }
    });

    /* ====================================================================
       2. ПОПОВЕР ПАПКИ
       ==================================================================== */
    const folderOverlay = document.getElementById('folder-overlay');
    const folderModal = document.getElementById('folder-modal');
    const folderColorDot = document.getElementById('folder-color-dot');
    const folderTitleInput = document.getElementById('folder-title-input');
    const folderColorPicker = document.getElementById('folder-color-picker');
    const folderGrid = document.getElementById('folder-grid');
    const btnFolderAdd = document.getElementById('btn-folder-add');
    const btnFolderColor = document.getElementById('btn-folder-color');
    const btnFolderClose = document.getElementById('btn-folder-close');

    let currentFolder = null;
    let folderTitleSnapshotTaken = false;

    function openFolderModal(folder) {
      currentFolder = folder;
      folderTitleSnapshotTaken = false;
      folderModal.style.borderColor = folder.color || '#3b82f6';
      folderColorDot.style.backgroundColor = folder.color || '#3b82f6';
      folderTitleInput.value = folder.title || 'Папка';
      folderColorPicker.hidden = true;

      renderColorSwatches(folderColorPicker, folder.color || '#3b82f6', (col) => {
        onBeforeMutate();
        folder.color = col;
        folderModal.style.borderColor = col;
        folderColorDot.style.backgroundColor = col;
        onCommit();
      });

      folderGrid.innerHTML = '';
      if (!folder.children || folder.children.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'folder-empty';
        empty.textContent = 'Папка пуста. Нажмите +, чтобы добавить сайт.';
        folderGrid.appendChild(empty);
      } else {
        folder.children.forEach((child) => {
          const card = document.createElement('a');
          card.className = 'folder-child';
          card.href = child.url;
          card.title = child.url;
          card.addEventListener('click', (e) => {
            if (/^(chrome|edge|about):\/\//i.test(child.url) && onOpenUrl) {
              e.preventDefault();
              onOpenUrl(child.url, e.ctrlKey || e.metaKey);
            }
          });

          const icon = window.GridIcons.buildIconElement(child, 'tile-icon');
          const title = document.createElement('div');
          title.className = 'tile-title';
          title.textContent = child.title;

          const acts = document.createElement('div');
          acts.className = 'folder-child-actions';

          const outBtn = document.createElement('button');
          outBtn.type = 'button';
          outBtn.className = 'mini-act-btn';
          outBtn.title = 'Вынести на сетку';
          outBtn.textContent = '↗';
          outBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); extractChildToGrid(folder, child); });

          const editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'mini-act-btn';
          editBtn.title = 'Редактировать';
          editBtn.textContent = '✎';
          editBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openTileModal({ mode: 'folder-child-edit', folderId: folder.id, item: child }); });

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'mini-act-btn del';
          delBtn.title = 'Удалить';
          delBtn.textContent = '×';
          delBtn.addEventListener('click', (e) => {
            e.preventDefault(); e.stopPropagation();
            onBeforeMutate();
            folder.children = folder.children.filter(c => c.id !== child.id);
            onCommit();
            openFolderModal(folder);
          });

          acts.append(outBtn, editBtn, delBtn);
          card.append(icon, title, acts);
          folderGrid.appendChild(card);
        });
      }
      folderOverlay.hidden = false;
      positionFolderPopover(folder);
    }

    // v3.5: поповер папки открывается рядом с её плиткой, а не по центру экрана
    function positionFolderPopover(folder) {
      const tileEl = document.querySelector(`.tile[data-id="${folder.id}"]`);
      folderOverlay.classList.toggle('folder-anchored', Boolean(tileEl));
      if (!tileEl) { folderModal.style.left = folderModal.style.top = ''; return; }
      const r = tileEl.getBoundingClientRect();
      const margin = 10;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      folderModal.style.visibility = 'hidden';
      folderModal.style.left = '0px';
      folderModal.style.top = '0px';
      const mw = folderModal.offsetWidth;
      const mh = folderModal.offsetHeight;
      // выравниваем по левому краю плитки; если не помещается справа — по правому краю
      let left = r.left;
      if (left + mw > vw - margin) left = r.right - mw;
      left = Math.max(margin, Math.min(left, vw - mw - margin));
      // сначала пробуем открыть ниже плитки, если не помещается — выше, иначе прижимаем к краю
      let top = r.bottom + 8;
      if (top + mh > vh - margin) {
        const above = r.top - 8 - mh;
        top = above >= margin ? above : Math.max(margin, vh - mh - margin);
      }
      folderModal.style.left = `${Math.round(left)}px`;
      folderModal.style.top = `${Math.round(top)}px`;
      folderModal.style.visibility = '';
    }

    function extractChildToGrid(folder, child) {
      const space = getActiveSpace();
      const { settings } = getState();
      const slot = window.GridStore.findNearestFreeSlot(space.items, folder.x, folder.y, 1, 1, settings.cols, settings.rows);
      if (!slot) { onToast('На сетке нет свободной ячейки'); return; }
      onBeforeMutate();
      folder.children = folder.children.filter(c => c.id !== child.id);
      space.items.push({
        id: child.id, type: 'link', title: child.title, url: child.url,
        x: slot.x, y: slot.y, w: 1, h: 1, customIcon: child.customIcon || null
      });
      onToast(`«${child.title}» вынесено на сетку`);
      onCommit();
      if (folder.children.length === 0) folderOverlay.hidden = true;
      else openFolderModal(folder);
    }

    folderTitleInput.addEventListener('input', () => {
      if (!currentFolder) return;
      if (!folderTitleSnapshotTaken) {
        onBeforeMutate();
        folderTitleSnapshotTaken = true;
      }
      currentFolder.title = folderTitleInput.value.trim() || 'Папка';
      const tileEl = document.querySelector(`.tile[data-id="${currentFolder.id}"] .tile-title`);
      if (tileEl) tileEl.textContent = currentFolder.title;
      window.GridStore.saveState(getState());
    });
    btnFolderColor.addEventListener('click', () => { folderColorPicker.hidden = !folderColorPicker.hidden; });
    btnFolderAdd.addEventListener('click', () => { if (currentFolder) openTileModal({ mode: 'folder-child-create', folderId: currentFolder.id }); });
    btnFolderClose.addEventListener('click', () => { folderOverlay.hidden = true; });
    // v3.6: клик по затемнённой области вне папки закрывает её
    folderOverlay.addEventListener('mousedown', (e) => { if (e.target === folderOverlay) folderOverlay.hidden = true; });

    /* ====================================================================
       3. КОНТЕКСТНОЕ МЕНЮ
       ==================================================================== */
    const ctxMenu = document.getElementById('context-menu');

    function hideContextMenu() { ctxMenu.hidden = true; ctxMenu.innerHTML = ''; }
    document.addEventListener('mousedown', (e) => {
      if (!ctxMenu.hidden && !ctxMenu.contains(e.target)) hideContextMenu();
    });

    function showContextMenu(clientX, clientY, entries) {
      ctxMenu.innerHTML = '';
      entries.forEach((entry) => {
        if (entry.type === 'sep') {
          const sep = document.createElement('div'); sep.className = 'ctx-sep'; ctxMenu.appendChild(sep); return;
        }
        if (entry.type === 'label') {
          const lbl = document.createElement('div'); lbl.className = 'ctx-label'; lbl.textContent = entry.text; ctxMenu.appendChild(lbl); return;
        }
        if (entry.type === 'sizes') {
          const row = document.createElement('div'); row.className = 'ctx-size-row';
          (entry.options || ['1x1', '2x1', '2x2']).forEach((sz) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'ctx-size-btn' + (entry.current === sz ? ' active' : '');
            btn.textContent = sz.replace('x', '×');
            btn.addEventListener('click', () => { hideContextMenu(); entry.onSelect(sz); });
            row.appendChild(btn);
          });
          ctxMenu.appendChild(row);
          return;
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ctx-item' + (entry.danger ? ' danger' : '');
        btn.textContent = entry.label;
        btn.addEventListener('click', () => { hideContextMenu(); entry.onClick(); });
        ctxMenu.appendChild(btn);
      });

      ctxMenu.hidden = false;
      const rect = ctxMenu.getBoundingClientRect();
      ctxMenu.style.left = Math.max(8, Math.min(clientX, window.innerWidth - rect.width - 10)) + 'px';
      ctxMenu.style.top = Math.max(8, Math.min(clientY, window.innerHeight - rect.height - 10)) + 'px';
    }

    function openCellContextMenu(e, x, y) {
      e.preventDefault();
      showContextMenu(e.clientX, e.clientY, [
        { label: 'Добавить ссылку', onClick: () => openTileModal({ mode: 'create', kind: 'link', x, y }) },
        { label: 'Создать папку', onClick: () => openTileModal({ mode: 'create', kind: 'folder', x, y }) },
        { label: 'Добавить сценарий (Multi-launch)', onClick: () => openTileModal({ mode: 'create', kind: 'scenario', x, y }) },
        { label: 'Ярлык параллельного просмотра ◧', onClick: () => openTileModal({ mode: 'create', kind: 'split', x, y }) },
        { label: 'Добавить виджет', onClick: () => openTileModal({ mode: 'create', kind: 'widget', x, y }) },
        { label: 'Добавить визуальную зону', onClick: () => openTileModal({ mode: 'create', kind: 'zone', x, y }) },
        { type: 'sep' },
        { label: 'Настройки сетки', onClick: () => openSettingsModal() }
      ]);
    }

    function openZoneContextMenu(e, zone) {
      e.preventDefault();
      e.stopPropagation();
      const space = getActiveSpace();
      showContextMenu(e.clientX, e.clientY, [
        { label: 'Редактировать зону', onClick: () => openTileModal({ mode: 'zone-edit', item: zone }) },
        {
          label: 'Удалить зону',
          danger: true,
          onClick: () => {
            onBeforeMutate();
            space.zones = (space.zones || []).filter(z => z.id !== zone.id);
            onCommit();
          }
        }
      ]);
    }

    function openTileContextMenu(e, item) {
      e.preventDefault();
      e.stopPropagation();
      const state = getState();
      const space = getActiveSpace();
      const entries = [];

      if (item.type === 'link') {
        entries.push({
          label: 'Открыть в новой вкладке',
          onClick: () => onOpenUrl ? onOpenUrl(item.url, true) : window.open(item.url, '_blank', 'noopener')
        });
        entries.push({
          label: 'Открыть справа в параллельном просмотре ◧',
          onClick: () => {
            if (window.GridNativeSplit) window.GridNativeSplit.openWithCurrent(item.url, 'right');
            else window.location.href = 'split.html?b=' + encodeURIComponent(item.url);
          }
        });
        entries.push({
          label: 'Создать ярлык сплита из этой ссылки…',
          onClick: () => {
            const slot = window.GridStore.findNearestFreeSlot(
              space.items, item.x, item.y, 2, 1, state.settings.cols, state.settings.rows
            ) || { x: item.x, y: item.y };
            openTileModal({
              mode: 'create', kind: 'split', x: slot.x, y: slot.y,
              prefill: { urlA: item.url, title: item.title + ' ◧ …' }
            });
          }
        });
        entries.push({
          label: 'Старый iframe-сплит (панели внутри вкладки)',
          onClick: () => { window.location.href = 'split.html?b=' + encodeURIComponent(item.url); }
        });
      } else if (item.type === 'split') {
        entries.push({
          label: 'Открыть пару ◧',
          onClick: () => {
            if (window.GridNativeSplit) window.GridNativeSplit.openPair(item.urlA, item.urlB);
            else window.location.href = 'split.html?a=' + encodeURIComponent(item.urlA) + '&b=' + encodeURIComponent(item.urlB);
          }
        });
        entries.push({
          label: 'Только левый сайт — в новой вкладке',
          onClick: () => onOpenUrl ? onOpenUrl(item.urlA, true) : window.open(item.urlA, '_blank', 'noopener')
        });
        entries.push({
          label: 'Только правый сайт — в новой вкладке',
          onClick: () => onOpenUrl ? onOpenUrl(item.urlB, true) : window.open(item.urlB, '_blank', 'noopener')
        });
        entries.push({
          label: 'Старый iframe-сплит (панели внутри вкладки)',
          onClick: () => { window.location.href = 'split.html?a=' + encodeURIComponent(item.urlA) + '&b=' + encodeURIComponent(item.urlB); }
        });
      } else if (item.type === 'folder') {
        entries.push({ label: 'Открыть папку', onClick: () => openFolderModal(item) });
      } else if (item.type === 'scenario') {
        entries.push({ label: 'Запустить сценарий', onClick: () => onLaunchScenario(item) });
      }

      entries.push({ label: 'Редактировать', onClick: () => openTileModal({ mode: 'edit', item }) });

      if (item.type === 'link' || item.type === 'widget' || item.type === 'scenario' || item.type === 'split') {
        entries.push({ type: 'sep' });
        entries.push({ type: 'label', text: 'Размер плитки' });
        const sizeOpts = item.type === 'widget'
          ? ['1x1', '2x1', '2x2', '3x2', '3x3', '4x2', '4x3', '5x3']
          : (item.type === 'scenario' ? ['1x1', '2x1'] : ['1x1', '2x1', '2x2']);
        entries.push({
          type: 'sizes',
          options: sizeOpts,
          current: `${item.w}x${item.h}`,
          onSelect: (sz) => {
            const { w, h } = parseSize(sz);
            const placement = findResizePlacement(space, item, w, h, state.settings);
            if (!placement) { onToast('Недостаточно места для нового размера'); return; }
            onBeforeMutate();
            item.x = placement.x;
            item.y = placement.y;
            item.w = w;
            item.h = h;
            onCommit();
          }
        });
      }

      if (state.spaces.length > 1) {
        entries.push({ type: 'sep' });
        entries.push({ type: 'label', text: 'Переместить в экран' });
        state.spaces.forEach((sp) => {
          if (sp.id === space.id) return;
          entries.push({
            label: `→ ${sp.name}`,
            onClick: () => {
              const slot = window.GridStore.findNearestFreeSlot(
                sp.items, item.x, item.y, item.w, item.h, state.settings.cols, state.settings.rows
              );
              if (!slot) { onToast(`На экране «${sp.name}» нет свободного места`); return; }
              onBeforeMutate();
              space.items = space.items.filter(it => it.id !== item.id);
              item.x = slot.x;
              item.y = slot.y;
              sp.items.push(item);
              onToast(`Перемещено в «${sp.name}»`);
              onCommit();
            }
          });
        });
      }

      entries.push({ type: 'sep' });
      entries.push({
        label: 'Удалить',
        danger: true,
        onClick: () => {
          onBeforeMutate();
          space.items = space.items.filter(it => it.id !== item.id);
          onCommit();
        }
      });

      showContextMenu(e.clientX, e.clientY, entries);
    }

    /* ====================================================================
       4. НАСТРОЙКИ: СЕТКА, МОДУЛИ, ПРЕСЕТЫ СТИЛЯ, CSS, GIST, FS & ЗАКЛАДКИ
       ==================================================================== */
    const settingsBackdrop = document.getElementById('settings-backdrop');
    const setCols = document.getElementById('set-cols');
    const setRows = document.getElementById('set-rows');
    const setTileSize = document.getElementById('set-tileSize');
    const setGap = document.getElementById('set-gap');
    const setPresetPicker = document.getElementById('set-preset-picker');
    const setThemePicker = document.getElementById('set-theme-picker');
    const setBgColor = document.getElementById('set-bgColor');
    const setTileOpacity = document.getElementById('set-tileOpacity');
    const setBgDim = document.getElementById('set-bgDim');
    const setShowGridLines = document.getElementById('set-showGridLines');
    const setInvisibleGrid = document.getElementById('set-invisibleGrid');
    const setSplitOnNewTab = document.getElementById('set-splitOnNewTab');
    const setShowQuickSites = document.getElementById('set-showQuickSites');
    const setStaleTabsValue = document.getElementById('set-staleTabsValue');
    const setStaleTabsUnit = document.getElementById('set-staleTabsUnit');
    const stalePresets = document.getElementById('stale-presets');
    const staleHint = document.getElementById('stale-hint');
    const setStaleSkipPinned = document.getElementById('set-staleSkipPinned');
    const setStaleSkipAudible = document.getElementById('set-staleSkipAudible');
    const setStaleCurrentWindowOnly = document.getElementById('set-staleCurrentWindowOnly');
    const setCustomCss = document.getElementById('set-customCss');
    const modSearchBar = document.getElementById('mod-searchBar');
    const modOpenTabs = document.getElementById('mod-openTabs');
    const modSwitchToOpenTab = document.getElementById('mod-switchToOpenTab');
    const modWidgets = document.getElementById('mod-widgets');
    const modHealthcheck = document.getElementById('mod-healthcheck');
    const modRss = document.getElementById('mod-rss');

    const inputWallpaper = document.getElementById('input-wallpaper');
    const btnUploadWallpaper = document.getElementById('btn-upload-wallpaper');
    const btnClearWallpaper = document.getElementById('btn-clear-wallpaper');
    const btnExportJson = document.getElementById('btn-export-json');
    const inputImportJson = document.getElementById('input-import-json');
    const btnImportJson = document.getElementById('btn-import-json');
    const btnImportBookmarks = document.getElementById('btn-import-bookmarks');
    const btnResetDefaults = document.getElementById('btn-reset-defaults');

    const fsStatus = document.getElementById('fs-status');
    const btnFsPick = document.getElementById('btn-fs-pick');
    const btnFsClear = document.getElementById('btn-fs-clear');
    const gauthStatus = document.getElementById('gauth-status');
    const gauthRedirect = document.getElementById('gauth-redirect');
    const btnGauthCopy = document.getElementById('btn-gauth-copy');
    const gauthClientId = document.getElementById('gauth-client-id');
    const gauthManualToken = document.getElementById('gauth-manual-token');
    const btnGauthConnect = document.getElementById('btn-gauth-connect');
    const btnGauthLogout = document.getElementById('btn-gauth-logout');
    const gistToken = document.getElementById('gist-token');
    const gistId = document.getElementById('gist-id');
    const gistAutoSync = document.getElementById('gist-autosync');
    const btnGistPush = document.getElementById('btn-gist-push');
    const btnGistPull = document.getElementById('btn-gist-pull');
    const animScene = document.getElementById('anim-scene');
    const animColor = document.getElementById('anim-color');
    const animFps = document.getElementById('anim-fps');
    const animSpeed = document.getElementById('anim-speed');
    const animDensity = document.getElementById('anim-density');

    /* v3.8: тонкий срок закрытия вкладок — своё число + единица + пресеты.
       Хранится settings.staleTabsMinutes (5 мин … 365 дней),
       staleTabsHours пишется рядом для совместимости. */
    function staleHuman(minutes) {
      const m = Math.round(Number(minutes) || 0);
      if (m < 60) return m + ' мин.';
      if (m < 1440) {
        const h = m / 60;
        return (Number.isInteger(h) ? h : h.toFixed(1).replace('.', ',')) + ' ч';
      }
      const d = m / 1440;
      return (Number.isInteger(d) ? d : d.toFixed(1).replace('.', ',')) + ' дн.';
    }
    function syncStaleUI(minutes) {
      const m = Math.max(5, Math.min(365 * 24 * 60, Math.round(Number(minutes) || 4320)));
      if (setStaleTabsValue && setStaleTabsUnit) {
        if (m % 1440 === 0) { setStaleTabsUnit.value = 'days'; setStaleTabsValue.value = m / 1440; }
        else if (m % 60 === 0) { setStaleTabsUnit.value = 'hours'; setStaleTabsValue.value = m / 60; }
        else { setStaleTabsUnit.value = 'minutes'; setStaleTabsValue.value = m; }
      }
      if (staleHint) staleHint.textContent = 'Сейчас: дольше ' + staleHuman(m) + ' (минимум 5 мин., максимум 365 дн.)';
      if (stalePresets) {
        stalePresets.querySelectorAll('[data-stale-minutes]').forEach(b =>
          b.classList.toggle('active', Number(b.dataset.staleMinutes) === m));
      }
      return m;
    }
    function staleMinutesFromUI() {
      if (!setStaleTabsValue || !setStaleTabsUnit) return null;
      const v = Number(setStaleTabsValue.value);
      if (!Number.isFinite(v) || v <= 0) return null;
      const mult = setStaleTabsUnit.value === 'days' ? 1440 : (setStaleTabsUnit.value === 'hours' ? 60 : 1);
      return Math.max(5, Math.min(365 * 24 * 60, Math.round(v * mult)));
    }
    function saveStaleSettings(resync) {
      const minutes = staleMinutesFromUI();
      if (minutes == null) return;
      const state = getState();
      state.settings.staleTabsMinutes = minutes;
      state.settings.staleTabsHours = minutes / 60;
      if (setStaleSkipPinned) state.settings.staleSkipPinned = setStaleSkipPinned.checked;
      if (setStaleSkipAudible) state.settings.staleSkipAudible = setStaleSkipAudible.checked;
      if (setStaleCurrentWindowOnly) state.settings.staleCurrentWindowOnly = setStaleCurrentWindowOnly.checked;
      if (resync) syncStaleUI(minutes);
      else if (staleHint) {
        staleHint.textContent = 'Сейчас: дольше ' + staleHuman(minutes) + ' (минимум 5 мин., максимум 365 дн.)';
        if (stalePresets) stalePresets.querySelectorAll('[data-stale-minutes]').forEach(b =>
          b.classList.toggle('active', Number(b.dataset.staleMinutes) === minutes));
      }
      onApplyVisuals();
      window.GridStore.saveState(state);
    }

    async function syncSettingsUI() {
      const { settings } = getState();
      setCols.value = settings.cols;
      setRows.value = settings.rows;
      setTileSize.value = settings.tileSize;
      setGap.value = settings.gap;
      setBgColor.value = settings.bgColor;
      setTileOpacity.value = Math.round(settings.tileOpacity * 100);
      setBgDim.value = Math.round(settings.bgDim * 100);
      setShowGridLines.checked = Boolean(settings.showGridLines);
      setInvisibleGrid.checked = Boolean(settings.invisibleGrid);
      setSplitOnNewTab.checked = Boolean(settings.splitOnNewTab);
      setShowQuickSites.checked = settings.showQuickSites !== false;
      syncStaleUI(settings.staleTabsMinutes != null ? settings.staleTabsMinutes : (settings.staleTabsHours || 72) * 60);
      if (setStaleSkipPinned) setStaleSkipPinned.checked = settings.staleSkipPinned !== false;
      if (setStaleSkipAudible) setStaleSkipAudible.checked = settings.staleSkipAudible !== false;
      if (setStaleCurrentWindowOnly) setStaleCurrentWindowOnly.checked = Boolean(settings.staleCurrentWindowOnly);
      setCustomCss.value = settings.customCss || '';

      if (modSearchBar) modSearchBar.checked = settings.modules.searchBar !== false;
      modOpenTabs.checked = settings.modules.openTabs !== false;
      modSwitchToOpenTab.checked = settings.modules.switchToOpenTab !== false;
      modWidgets.checked = settings.modules.widgets !== false;
      modHealthcheck.checked = Boolean(settings.modules.healthcheck);
      modRss.checked = settings.modules.rss !== false;

      gistToken.value = (settings.backup && settings.backup.gistToken) || '';
      gistId.value = (settings.backup && settings.backup.gistId) || '';
      gistAutoSync.checked = Boolean(settings.backup && settings.backup.gistAutoSync);

      document.getElementById('val-cols').textContent = settings.cols;
      document.getElementById('val-rows').textContent = settings.rows;
      document.getElementById('val-tileSize').textContent = settings.tileSize + 'px';
      document.getElementById('val-gap').textContent = settings.gap + 'px';
      document.getElementById('val-tileOpacity').textContent = Math.round(settings.tileOpacity * 100) + '%';
      document.getElementById('val-bgDim').textContent = Math.round(settings.bgDim * 100) + '%';

      setThemePicker.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.theme === settings.theme));
      setPresetPicker.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.style === settings.stylePreset));

      const an = settings.animation || { scene: 'none', speed: 1, density: 1, color: '#3b82f6', fps: 30 };
      animScene.value = an.scene || 'none';
      animColor.value = an.color || '#3b82f6';
      animFps.value = String(an.fps || 30);
      animSpeed.value = an.speed || 1;
      animDensity.value = an.density || 1;
      document.getElementById('val-animSpeed').textContent = Number(animSpeed.value).toFixed(1) + '×';
      document.getElementById('val-animDensity').textContent = Number(animDensity.value).toFixed(1) + '×';

      const fsName = await window.GridStore.getAutoSaveFileName();
      fsStatus.textContent = fsName ? `Подключен: ${fsName}` : 'Не подключено';

      if (window.GridGoogleAuth && gauthStatus) {
        const st = await window.GridGoogleAuth.getAuthStatus();
        if (gauthRedirect) gauthRedirect.value = st.redirectUri || '';
        if (gauthClientId && document.activeElement !== gauthClientId) gauthClientId.value = st.clientId || '';
        if (gauthManualToken) gauthManualToken.value = '';
        if (st.connected) {
          gauthStatus.textContent = st.method === 'manual' ? 'Подключено (токен)' : 'Подключено';
          gauthStatus.style.color = 'var(--success)';
        } else if (st.configured) {
          gauthStatus.textContent = 'Настроено (нажмите «Войти»)';
          gauthStatus.style.color = 'var(--warning)';
        } else {
          gauthStatus.textContent = 'Не подключено';
          gauthStatus.style.color = '';
        }
      }
    }

    function openSettingsModal() {
      syncSettingsUI();
      settingsBackdrop.hidden = false;
    }

    function onGridDimensionChange() {
      // v3.2: НЕ вызываем syncSettingsUI() на каждый input — он переписывал значения
      // слайдеров во время перетаскивания и ползунок «возвращался обратно».
      // Только обновляем подписи. Полный sync — на change (конец драга).
      const state = getState();
      state.settings.cols = Number(setCols.value);
      state.settings.rows = Number(setRows.value);
      state.settings.tileSize = Number(setTileSize.value);
      state.settings.gap = Number(setGap.value);
      // Fit-to-width: если колонки не влезают в окно, раньше включался compact-flow
      // и сетка визуально «исчезала». Теперь уменьшаем плитку, сетка остаётся координатной.
      const avail = Math.max(320, (window.innerWidth || 1280) - 64);
      const maxTile = Math.floor((avail - (state.settings.cols - 1) * state.settings.gap) / state.settings.cols);
      if (state.settings.tileSize > maxTile) {
        state.settings.tileSize = Math.max(48, maxTile);
        setTileSize.value = state.settings.tileSize;
      }
      state.spaces.forEach(sp => window.GridStore.clampItemsToGrid(sp, state.settings.cols, state.settings.rows));
      document.getElementById('val-cols').textContent = state.settings.cols;
      document.getElementById('val-rows').textContent = state.settings.rows;
      document.getElementById('val-tileSize').textContent = state.settings.tileSize + 'px';
      document.getElementById('val-gap').textContent = state.settings.gap + 'px';
      onCommit();
    }

    [setCols, setRows, setTileSize, setGap].forEach(el => el.addEventListener('input', onGridDimensionChange));
    [setCols, setRows, setTileSize, setGap].forEach(el => el.addEventListener('change', () => {
      // v3.2: в конце драга — немедленное (не debounce) сохранение + полный sync UI
      window.GridStore.saveState(getState(), true);
      syncSettingsUI();
    }));
    document.querySelectorAll('button[data-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const [c, r] = btn.dataset.preset.split('x').map(Number);
        setCols.value = c;
        setRows.value = r;
        onGridDimensionChange();
      });
    });

    [modSearchBar, modOpenTabs, modSwitchToOpenTab, modWidgets, modHealthcheck, modRss].filter(Boolean).forEach((cb) => {
      cb.addEventListener('change', () => {
        const state = getState();
        state.settings.modules = {
          searchBar: modSearchBar ? modSearchBar.checked : true,
          openTabs: modOpenTabs.checked,
          switchToOpenTab: modSwitchToOpenTab.checked,
          widgets: modWidgets.checked,
          healthcheck: modHealthcheck.checked,
          rss: modRss.checked
        };
        onCommit();
      });
    });

    setPresetPicker.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      const state = getState();
      state.settings.stylePreset = btn.dataset.style;
      syncSettingsUI();
      onApplyVisuals();
      window.GridStore.saveState(state);
    });

    setThemePicker.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      const state = getState();
      state.settings.theme = btn.dataset.theme;
      if (state.settings.theme === 'light' && state.settings.bgColor === '#0b0d12') state.settings.bgColor = '#eef2f7';
      else if (state.settings.theme === 'dark' && state.settings.bgColor === '#eef2f7') state.settings.bgColor = '#0b0d12';
      syncSettingsUI();
      onApplyVisuals();
      window.GridStore.saveState(state);
    });

    setBgColor.addEventListener('input', () => {
      const state = getState();
      state.settings.bgColor = setBgColor.value;
      onApplyVisuals();
      window.GridStore.saveState(state);
    });
    setTileOpacity.addEventListener('input', () => {
      const state = getState();
      state.settings.tileOpacity = Number(setTileOpacity.value) / 100;
      document.getElementById('val-tileOpacity').textContent = setTileOpacity.value + '%';
      onApplyVisuals();
      window.GridStore.saveState(state);
    });
    setBgDim.addEventListener('input', () => {
      const state = getState();
      state.settings.bgDim = Number(setBgDim.value) / 100;
      document.getElementById('val-bgDim').textContent = setBgDim.value + '%';
      onApplyVisuals();
      window.GridStore.saveState(state);
    });
    // v3.8 БАГ-ФИКС: раньше change висел только на setShowGridLines, остальные
    // чекбоксы сами не сохранялись. Теперь каждый контрол сохраняет сразу сам.
    function saveToggleSettings() {
      const state = getState();
      state.settings.showGridLines = setShowGridLines.checked;
      state.settings.invisibleGrid = setInvisibleGrid.checked;
      state.settings.splitOnNewTab = setSplitOnNewTab.checked;
      state.settings.showQuickSites = setShowQuickSites.checked;
      try { localStorage.setItem('gridtab_split_default', setSplitOnNewTab.checked ? '1' : '0'); } catch { /* ignore */ }
      onApplyVisuals();
      window.GridStore.saveState(state);
    }
    [setShowGridLines, setInvisibleGrid, setSplitOnNewTab, setShowQuickSites]
      .filter(Boolean)
      .forEach(el => el.addEventListener('change', saveToggleSettings));
    if (setStaleTabsValue) {
      setStaleTabsValue.addEventListener('input', () => saveStaleSettings(false));
      setStaleTabsValue.addEventListener('change', () => saveStaleSettings(true));
    }
    if (setStaleTabsUnit) setStaleTabsUnit.addEventListener('change', () => saveStaleSettings(true));
    if (stalePresets) stalePresets.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-stale-minutes]');
      if (!btn) return;
      const minutes = syncStaleUI(Number(btn.dataset.staleMinutes));
      const state = getState();
      state.settings.staleTabsMinutes = minutes;
      state.settings.staleTabsHours = minutes / 60;
      onApplyVisuals();
      window.GridStore.saveState(state);
    });
    [setStaleSkipPinned, setStaleSkipAudible, setStaleCurrentWindowOnly]
      .filter(Boolean)
      .forEach(el => el.addEventListener('change', () => saveStaleSettings(false)));
    setCustomCss.addEventListener('input', () => {
      const state = getState();
      state.settings.customCss = setCustomCss.value;
      onApplyVisuals();
      window.GridStore.saveState(state);
    });

    btnUploadWallpaper.addEventListener('click', () => inputWallpaper.click());
    inputWallpaper.addEventListener('change', async () => {
      const file = inputWallpaper.files && inputWallpaper.files[0];
      if (!file) return;
      try {
        await window.GridStore.saveWallpaper(file);
        await onReloadWallpaper();
        onToast('Обои сохранены в IndexedDB');
      } catch { onToast('Не удалось сохранить обои'); }
      inputWallpaper.value = '';
    });
    btnClearWallpaper.addEventListener('click', async () => {
      await window.GridStore.clearWallpaper();
      await onReloadWallpaper();
      onToast('Обои удалены');
    });

    btnExportJson.addEventListener('click', () => {
      window.GridStore.exportStateAsJson(getState());
      onToast('Бэкап экспортирован в .json');
    });
    btnImportJson.addEventListener('click', () => inputImportJson.click());
    inputImportJson.addEventListener('change', () => {
      const file = inputImportJson.files && inputImportJson.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          onBeforeMutate();
          const imported = window.GridStore.parseImportedJson(reader.result);
          onReplaceState(imported);
          syncSettingsUI();
          onToast('Раскладка успешно импортирована');
        } catch (err) { onToast(err.message || 'Ошибка чтения JSON'); }
      };
      reader.readAsText(file);
      inputImportJson.value = '';
    });

    /* ---- Импорт из панели закладок Chrome ---- */
    if (btnImportBookmarks) {
      btnImportBookmarks.addEventListener('click', () => {
        if (typeof chrome === 'undefined' || !chrome.bookmarks || !chrome.bookmarks.getTree) {
          onToast('API закладок Chrome недоступно');
          return;
        }
        chrome.bookmarks.getTree((tree) => {
          const root = tree && tree[0];
          const bar = root && root.children && root.children[0];
          const nodes = (bar && bar.children) || [];
          if (!nodes.length) {
            onToast('Панель закладок Chrome пуста');
            return;
          }

          const state = getState();
          const { cols, rows } = state.settings;
          let targetSpace = getActiveSpace();
          if (state.spaces.length < 6) {
            targetSpace = { id: window.GridStore.uid('sp'), name: 'Закладки', zones: [], items: [] };
          }

          function collectLinksDeep(node, acc) {
            if (node.url && /^https?:\/\//i.test(node.url)) {
              acc.push({
                id: window.GridStore.uid('t'),
                type: 'link',
                title: (node.title || window.GridIcons.guessTitleFromUrl(node.url)).slice(0, 48),
                url: node.url,
                customIcon: null
              });
            }
            (node.children || []).forEach(c => collectLinksDeep(c, acc));
          }

          const importedItems = [];
          const palette = window.GridStore.FOLDER_COLORS;
          let colorIdx = 0;

          for (const node of nodes) {
            const slot = window.GridStore.findNearestFreeSlot(
              [...targetSpace.items, ...importedItems], 1, 1, 1, 1, cols, rows
            );
            if (!slot) break;
            if (node.url && /^https?:\/\//i.test(node.url)) {
              importedItems.push({
                id: window.GridStore.uid('t'),
                type: 'link',
                title: (node.title || window.GridIcons.guessTitleFromUrl(node.url)).slice(0, 48),
                url: node.url,
                x: slot.x, y: slot.y, w: 1, h: 1,
                customIcon: null, healthcheck: false, rssUrl: ''
              });
            } else if (Array.isArray(node.children) && node.children.length) {
              const children = [];
              collectLinksDeep(node, children);
              if (children.length) {
                importedItems.push({
                  id: window.GridStore.uid('f'),
                  type: 'folder',
                  title: (node.title || 'Папка').slice(0, 40),
                  color: palette[colorIdx++ % palette.length],
                  x: slot.x, y: slot.y, w: 1, h: 1,
                  children: children.slice(0, 48)
                });
              }
            }
          }

          if (!importedItems.length) {
            onToast('Нет свободного места или подходящих закладок для импорта');
            return;
          }

          onBeforeMutate();
          targetSpace.items.push(...importedItems);
          if (!state.spaces.some(s => s.id === targetSpace.id)) {
            state.spaces.push(targetSpace);
            state.activeSpaceId = targetSpace.id;
          }
          settingsBackdrop.hidden = true;
          onCommit();
          onToast(`Импортировано элементов: ${importedItems.length}`);
        });
      });
    }

    btnResetDefaults.addEventListener('click', () => {
      if (!window.confirm('Сбросить все пространства и настройки к значениям по умолчанию?')) return;
      onBeforeMutate();
      onReplaceState(window.GridStore.createDefaultState());
      syncSettingsUI();
      onToast('Настройки сброшены');
    });

    // File System Access API
    btnFsPick.addEventListener('click', async () => {
      try {
        const name = await window.GridStore.pickAutoSaveFile(getState());
        fsStatus.textContent = `Подключен: ${name}`;
        onToast(`Автобэкап подключён: ${name}`);
      } catch (err) {
        if (err && err.name !== 'AbortError') onToast(err.message || 'Не удалось выбрать файл');
      }
    });
    btnFsClear.addEventListener('click', async () => {
      await window.GridStore.clearAutoSaveFile();
      fsStatus.textContent = 'Не подключено';
      onToast('Локальное автосохранение отключено');
    });

    // Google OAuth (Tasks & Calendar)
    if (btnGauthCopy && gauthRedirect) {
      btnGauthCopy.addEventListener('click', () => {
        navigator.clipboard.writeText(gauthRedirect.value).then(() => onToast('Redirect URI скопирован')).catch(() => {});
      });
    }
    if (btnGauthConnect && window.GridGoogleAuth) {
      btnGauthConnect.addEventListener('click', async () => {
        try {
          await window.GridGoogleAuth.saveConfig({
            clientId: gauthClientId ? gauthClientId.value.trim() : undefined,
            manualToken: gauthManualToken ? gauthManualToken.value.trim() : undefined
          });
          await window.GridGoogleAuth.getToken(true);
          await syncSettingsUI();
          onToast('Google успешно подключён (Tasks + Calendar)!');
        } catch (err) {
          await syncSettingsUI();
          onToast((err && err.message === 'NEED_SETUP')
            ? 'Укажите OAuth Client ID (или Access Token)'
            : ((err && err.message) || 'Ошибка входа в Google'));
        }
      });
    }
    if (btnGauthLogout && window.GridGoogleAuth) {
      btnGauthLogout.addEventListener('click', async () => {
        await window.GridGoogleAuth.signOut();
        await syncSettingsUI();
        onToast('Сессия Google завершена');
      });
    }

    // GitHub Gist
    function saveGistInputs() {
      const state = getState();
      state.settings.backup = {
        gistToken: gistToken.value.trim(),
        gistId: gistId.value.trim(),
        gistAutoSync: gistAutoSync.checked
      };
      window.GridStore.saveState(state);
    }
    [gistToken, gistId, gistAutoSync].forEach(el => el.addEventListener('change', saveGistInputs));
    let gistInputTimer = null;
    [gistToken, gistId].forEach(el => el.addEventListener('input', () => {
      clearTimeout(gistInputTimer);
      gistInputTimer = setTimeout(saveGistInputs, 600);
    }));
    // v3.8: автосейв Google OAuth Client ID при вводе (без входа; вход — кнопкой)
    if (gauthClientId && window.GridGoogleAuth) {
      let gauthTimer = null;
      gauthClientId.addEventListener('input', () => {
        clearTimeout(gauthTimer);
        gauthTimer = setTimeout(() => {
          window.GridGoogleAuth.saveConfig({ clientId: gauthClientId.value.trim() }).catch(() => {});
        }, 600);
      });
    }

    function onAnimChange() {
      const state = getState();
      state.settings.animation = {
        scene: animScene.value,
        color: animColor.value,
        fps: Number(animFps.value) || 30,
        speed: Number(animSpeed.value) || 1,
        density: Number(animDensity.value) || 1
      };
      document.getElementById('val-animSpeed').textContent = state.settings.animation.speed.toFixed(1) + '×';
      document.getElementById('val-animDensity').textContent = state.settings.animation.density.toFixed(1) + '×';
      onApplyVisuals();
      window.GridStore.saveState(state);
    }
    [animScene, animColor, animFps, animSpeed, animDensity].forEach(el => el.addEventListener('input', onAnimChange));

    btnGistPush.addEventListener('click', async () => {
      saveGistInputs();
      try {
        const id = await window.GridStore.pushToGist(getState());
        gistId.value = id;
        window.GridStore.saveState(getState(), true);
        onToast('Конфиг сохранён в приватный Gist');
      } catch (err) { onToast(err.message || 'Ошибка сохранения в Gist'); }
    });

    btnGistPull.addEventListener('click', async () => {
      saveGistInputs();
      try {
        const restored = await window.GridStore.pullFromGist(getState());
        onBeforeMutate();
        onReplaceState(restored);
        syncSettingsUI();
        onToast('Конфиг восстановлен из Gist');
      } catch (err) { onToast(err.message || 'Ошибка загрузки из Gist'); }
    });

    /* ====================================================================
       5. УНИВЕРСАЛЬНЫЙ ЛАУНЧЕР (Ctrl+K: плитки, вкладки, закладки, калькулятор, gh/yt/w/g/ai)
       ==================================================================== */
    const cmdBackdrop = document.getElementById('cmd-backdrop');
    const cmdInput = document.getElementById('cmd-input');
    const cmdResults = document.getElementById('cmd-results');

    let cmdList = [];
    let cmdSelected = 0;
    let cachedOpenTabs = [];
    let bookmarkReqId = 0;

    const SEARCH_PREFIXES = {
      gh: { name: 'GitHub', url: q => `https://github.com/search?q=${encodeURIComponent(q)}`, icon: '🐙' },
      yt: { name: 'YouTube', url: q => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, icon: '▶️' },
      w:  { name: 'Википедия', url: q => `https://ru.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}`, icon: '📖' },
      g:  { name: 'Google', url: q => `https://www.google.com/search?q=${encodeURIComponent(q)}`, icon: '🔍' },
      ai: { name: 'Режим ИИ Google', url: q => `https://www.google.com/search?udm=50&q=${encodeURIComponent(q)}`, icon: '✦' }
    };

    function collectGridEntries() {
      const state = getState();
      const entries = [];
      state.spaces.forEach((sp) => {
        sp.items.forEach((it) => {
          if (it.type === 'link') {
            entries.push({
              kind: 'link', title: it.title, subtitle: window.GridIcons.extractHost(it.url),
              url: it.url, item: it, spaceId: sp.id, badge: sp.name
            });
          } else if (it.type === 'split') {
            entries.push({
              kind: 'split', title: it.title,
              subtitle: 'Параллельный просмотр · ' + window.GridIcons.extractHost(it.urlA) + ' ⧉ ' + window.GridIcons.extractHost(it.urlB),
              item: it, spaceId: sp.id, badge: sp.name
            });
          } else if (it.type === 'scenario') {
            entries.push({
              kind: 'scenario', title: it.title, subtitle: `Сценарий · ${(it.urls || []).length} вкладок`,
              item: it, spaceId: sp.id, badge: sp.name
            });
          } else if (it.type === 'folder') {
            entries.push({
              kind: 'folder', title: it.title, subtitle: `Папка · ${(it.children || []).length} шт.`,
              item: it, spaceId: sp.id, badge: sp.name
            });
            (it.children || []).forEach((ch) => {
              entries.push({
                kind: 'link', title: ch.title, subtitle: `${it.title} · ${window.GridIcons.extractHost(ch.url)}`,
                url: ch.url, item: ch, spaceId: sp.id, badge: sp.name
              });
            });
          }
        });
      });
      return entries;
    }

    function renderCommandRows() {
      cmdSelected = Math.min(cmdSelected, Math.max(0, cmdList.length - 1));
      cmdResults.innerHTML = '';

      if (!cmdList.length) {
        const empty = document.createElement('div');
        empty.className = 'cmd-empty';
        empty.textContent = 'Ничего не найдено';
        cmdResults.appendChild(empty);
        return;
      }

      cmdList.slice(0, 32).forEach((entry, idx) => {
        const row = document.createElement('div');
        row.className = 'cmd-item' + (idx === cmdSelected ? ' selected' : '');
        row.setAttribute('role', 'option');

        let iconEl;
        if (entry.emojiIcon) {
          iconEl = document.createElement('div');
          iconEl.className = 'cmd-item-icon';
          iconEl.style.backgroundColor = 'rgba(59, 130, 246, 0.16)';
          iconEl.textContent = entry.emojiIcon;
        } else if (entry.kind === 'folder') {
          iconEl = document.createElement('div');
          iconEl.className = 'cmd-item-icon';
          iconEl.style.backgroundColor = entry.item.color || '#3b82f6';
          iconEl.style.color = '#fff';
          iconEl.textContent = '📁';
        } else if (entry.kind === 'scenario') {
          iconEl = document.createElement('div');
          iconEl.className = 'cmd-item-icon';
          iconEl.style.backgroundColor = window.GridStore.TAB_GROUP_COLORS[entry.item.groupColor] || '#3b82f6';
          iconEl.style.color = '#fff';
          iconEl.textContent = '⚡';
        } else {
          iconEl = window.GridIcons.buildIconElement(entry.item || { title: entry.title, url: entry.url }, 'cmd-item-icon');
        }

        const textWrap = document.createElement('div');
        textWrap.className = 'cmd-item-text';
        const titleEl = document.createElement('div');
        titleEl.className = 'cmd-item-title';
        titleEl.textContent = entry.title;
        const subEl = document.createElement('div');
        subEl.className = 'cmd-item-sub';
        subEl.textContent = entry.subtitle;
        textWrap.append(titleEl, subEl);

        const badge = document.createElement('span');
        badge.className = 'cmd-item-badge';
        badge.textContent = entry.badge;

        row.append(iconEl, textWrap, badge);
        row.addEventListener('mouseenter', () => {
          cmdSelected = idx;
          cmdResults.querySelectorAll('.cmd-item').forEach((n, i) => n.classList.toggle('selected', i === idx));
        });
        row.addEventListener('click', (e) => executeCommandEntry(entry, e.ctrlKey || e.metaKey));
        cmdResults.appendChild(row);
      });
    }

    function updateCommandResults() {
      const raw = cmdInput.value.trim();
      const q = raw.toLowerCase();
      const results = [];

      // 1. Встроенный калькулятор
      const calcExpr = raw.startsWith('=') ? raw.slice(1) : raw;
      const calcVal = safeEvalMath(calcExpr);
      if (calcVal !== null) {
        results.push({
          kind: 'calc',
          title: `= ${calcVal}`,
          subtitle: `${calcExpr.trim()} · нажмите Enter, чтобы скопировать`,
          value: calcVal,
          emojiIcon: '🧮',
          badge: 'Калькулятор'
        });
      }

      // 2. Префиксы быстрого поиска (gh , yt , w , g , ai )
      const prefMatch = raw.match(/^(gh|yt|w|g|ai)\s+(.+)$/i);
      if (prefMatch) {
        const p = SEARCH_PREFIXES[prefMatch[1].toLowerCase()];
        const term = prefMatch[2].trim();
        if (p && term) {
          results.push({
            kind: 'search',
            title: `Искать «${term}» в ${p.name}`,
            subtitle: p.url(term),
            url: p.url(term),
            emojiIcon: p.icon,
            badge: p.name
          });
        }
      }

      // 3. Плитки и папки GridTab
      const gridEntries = collectGridEntries();
      const filteredGrid = q
        ? gridEntries.filter(e =>
            e.title.toLowerCase().includes(q) ||
            e.subtitle.toLowerCase().includes(q) ||
            (e.url && e.url.toLowerCase().includes(q)) ||
            e.badge.toLowerCase().includes(q)
          )
        : gridEntries;
      results.push(...filteredGrid);

      // 4. Открытые вкладки Chrome
      if (cachedOpenTabs.length) {
        const matchedTabs = cachedOpenTabs.filter(t =>
          !q ||
          (t.title && t.title.toLowerCase().includes(q)) ||
          (t.url && t.url.toLowerCase().includes(q))
        ).slice(0, q ? 8 : 5);
        matchedTabs.forEach((t) => {
          results.push({
            kind: 'tab',
            tabId: t.id,
            windowId: t.windowId,
            title: t.title || t.url,
            subtitle: window.GridIcons.extractHost(t.url),
            url: t.url,
            badge: 'Вкладка'
          });
        });
      }

      // 5. Fallback: Поиск в Google и Режим ИИ Google при любом непустом запросе
      if (raw && !prefMatch) {
        results.push({
          kind: 'search',
          title: `Искать «${raw}» в Google`,
          subtitle: `https://www.google.com/search?q=${encodeURIComponent(raw)}`,
          url: `https://www.google.com/search?q=${encodeURIComponent(raw)}`,
          emojiIcon: '🔍',
          badge: 'Google'
        });
        results.push({
          kind: 'search',
          title: `Спросить «${raw}» в Режиме ИИ Google`,
          subtitle: `https://www.google.com/search?udm=50&q=${encodeURIComponent(raw)}`,
          url: `https://www.google.com/search?udm=50&q=${encodeURIComponent(raw)}`,
          emojiIcon: '✦',
          badge: 'Режим ИИ'
        });
      }

      cmdList = results;
      renderCommandRows();

      // 6. Асинхронный поиск по закладкам Chrome
      const myReq = ++bookmarkReqId;
      if (q.length >= 2 && typeof chrome !== 'undefined' && chrome.bookmarks && chrome.bookmarks.search) {
        chrome.bookmarks.search(raw, (bms) => {
          if (myReq !== bookmarkReqId || cmdBackdrop.hidden) return;
          const bmEntries = (bms || []).filter(b => b.url).slice(0, 8).map(b => ({
            kind: 'link',
            title: b.title || b.url,
            subtitle: window.GridIcons.extractHost(b.url),
            url: b.url,
            badge: 'Закладка'
          }));
          if (bmEntries.length) {
            cmdList = [...cmdList, ...bmEntries];
            renderCommandRows();
          }
        });
      }
    }

    function executeCommandEntry(entry, newTab) {
      cmdBackdrop.hidden = true;
      if (entry.kind === 'calc') {
        navigator.clipboard.writeText(entry.value).then(() => onToast(`Скопировано: ${entry.value}`)).catch(() => {});
        return;
      }
      if (entry.kind === 'tab' && typeof chrome !== 'undefined' && chrome.tabs) {
        chrome.tabs.update(entry.tabId, { active: true });
        if (chrome.windows && entry.windowId) chrome.windows.update(entry.windowId, { focused: true });
        return;
      }
      if (entry.kind === 'scenario') {
        onLaunchScenario(entry.item);
        return;
      }
      if (entry.kind === 'split' && entry.item) {
        if (window.GridNativeSplit) window.GridNativeSplit.openPair(entry.item.urlA, entry.item.urlB);
        else window.location.href = 'split.html?a=' + encodeURIComponent(entry.item.urlA) + '&b=' + encodeURIComponent(entry.item.urlB);
        return;
      }
      if (entry.kind === 'folder') {
        onSwitchSpace(entry.spaceId);
        openFolderModal(entry.item);
        return;
      }
      if (onOpenUrl) onOpenUrl(entry.url, newTab);
      else if (newTab) window.open(entry.url, '_blank', 'noopener');
      else window.location.href = entry.url;
    }

    function openCommandPalette() {
      cmdInput.value = '';
      cmdSelected = 0;
      cachedOpenTabs = [];
      if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.query) {
        chrome.tabs.query({}, (tabs) => {
          cachedOpenTabs = (tabs || []).filter(t => t.url && /^https?:\/\//i.test(t.url));
          if (!cmdBackdrop.hidden) updateCommandResults();
        });
      }
      updateCommandResults();
      cmdBackdrop.hidden = false;
      setTimeout(() => cmdInput.focus(), 10);
    }

    cmdInput.addEventListener('input', () => { cmdSelected = 0; updateCommandResults(); });
    cmdInput.addEventListener('keydown', (e) => {
      const maxLen = Math.min(cmdList.length, 32);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (maxLen) { cmdSelected = (cmdSelected + 1) % maxLen; renderCommandRows(); }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (maxLen) { cmdSelected = (cmdSelected - 1 + maxLen) % maxLen; renderCommandRows(); }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (cmdList[cmdSelected]) executeCommandEntry(cmdList[cmdSelected], e.ctrlKey || e.metaKey);
      }
    });

    /* ---- Послойное закрытие по Escape ---- */
    function closeTopModal() {
      const lensPopover = document.getElementById('lens-popover');
      if (!ctxMenu.hidden) { hideContextMenu(); return true; }
      if (lensPopover && !lensPopover.hidden) {
        lensPopover.hidden = true;
        const sf = document.getElementById('chrome-search-form');
        if (sf) sf.classList.remove('lens-open');
        return true;
      }
      if (!tileBackdrop.hidden) { tileBackdrop.hidden = true; return true; }
      if (!folderOverlay.hidden) { folderOverlay.hidden = true; return true; }
      if (!settingsBackdrop.hidden) { settingsBackdrop.hidden = true; return true; }
      if (!cmdBackdrop.hidden) { cmdBackdrop.hidden = true; return true; }
      return false;
    }

    function hasOpenModal() {
      return !tileBackdrop.hidden || !settingsBackdrop.hidden || !cmdBackdrop.hidden || !folderOverlay.hidden;
    }

    return {
      openTileModal,
      openFolderModal,
      openSettingsModal,
      openCommandPalette,
      openCellContextMenu,
      openZoneContextMenu,
      openTileContextMenu,
      showContextMenu,
      closeAllModals: closeTopModal,
      hasOpenModal
    };
  }

  window.GridModals = { createModalsController };
})();
