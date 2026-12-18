/* ==========================================================================
   GridTab v3.3 — Google-Grade Smart Search Bar
   - Inline Image Attachment inside the main search bar (Ctrl+V, Drag&Drop,
     File upload, Image URL) + Text Description for Google Lens Multisearch & AI Mode
   - Fast client-side image optimization (<=1600px JPEG 0.88)
   - Unified seamless Google-style dropdown with bold completion highlights
   - Local Search History with per-item delete
   - Instant Inline Calculator, Unit & Currency Converter, URL & GridTab Tile matches
   - Voice Search (Web Speech API ru-RU)
   - Quick Google Category Bar (Всё / Картинки / Видео / Новости / Карты)
   - Full keyboard ergonomics (Tab complete, ↑/↓ preserving draft, Shift+Enter AI Mode)
   ========================================================================== */

(function () {
  'use strict';

  const HISTORY_KEY = 'gridtab_search_history_v1';
  const MAX_HISTORY = 20;

  const ENGINES = {
    google: {
      id: 'google',
      name: 'Google',
      placeholder: 'Поиск в Google, URL или Ctrl+V картинку...',
      url: q => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
      svg: `<svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.09A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.28 14.29A7.22 7.22 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.62H1.29a12 12 0 0 0 0 10.76l3.99-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.99 3.09c.95-2.85 3.6-4.96 6.72-4.96z"/></svg>`
    },
    perplexity: {
      id: 'perplexity',
      name: 'Perplexity',
      placeholder: 'Спросить Perplexity или ввести URL...',
      url: q => `https://www.perplexity.ai/search?q=${encodeURIComponent(q)}`,
      svg: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#22d3ee" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9"/><rect x="6" y="6" width="12" height="12" rx="2"/></svg>`
    },
    ddg: {
      id: 'ddg',
      name: 'DuckDuckGo',
      placeholder: 'Поиск в DuckDuckGo или URL...',
      url: q => `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
      svg: `<svg width="18" height="18" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#de5833"/><circle cx="10" cy="10" r="2" fill="#fff"/><circle cx="15" cy="10" r="2" fill="#fff"/><path d="M9 15c2 1.8 5 1.8 7 0" stroke="#fff" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg>`
    },
    yandex: {
      id: 'yandex',
      name: 'Яндекс',
      placeholder: 'Поиск в Яндексе или URL...',
      url: q => `https://yandex.ru/search/?text=${encodeURIComponent(q)}`,
      svg: `<svg width="18" height="18" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#fc3f1d"/><path d="M13.3 18h2.1V6h-2.9c-2.6 0-4.2 1.4-4.2 3.7 0 1.7.8 2.9 2.3 3.6L8 18h2.3l2.6-4.5h.4V18zm0-6.2h-.6c-1.4 0-2.2-.7-2.2-2s.8-2 2.2-2h.6v4z" fill="#fff"/></svg>`
    },
    github: {
      id: 'github',
      name: 'GitHub',
      placeholder: 'Поиск кода и репозиториев GitHub...',
      url: q => `https://github.com/search?q=${encodeURIComponent(q)}`,
      svg: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5A11.5 11.5 0 0 0 .5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56v-2c-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.42.36.79 1.06.79 2.14v3.17c0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12 11.5 11.5 0 0 0 12 .5z"/></svg>`
    }
  };


  /* ---- v3.4: прогрев соединения с Google (TLS/DNS заранее) и prefetch Режима ИИ ---- */
  const warmed = new Set();
  function warmOrigin(origin) {
    if (warmed.has(origin)) return;
    warmed.add(origin);
    try {
      const l = document.createElement('link');
      l.rel = 'preconnect';
      l.href = origin;
      l.crossOrigin = '';
      document.head.appendChild(l);
    } catch { /* ignore */ }
  }
  const prefetched = new Set();
  function prefetchUrl(url) {
    if (!url || prefetched.has(url) || prefetched.size > 6) return;
    prefetched.add(url);
    try {
      const l = document.createElement('link');
      l.rel = 'prefetch';
      l.href = url;
      document.head.appendChild(l);
    } catch { /* ignore */ }
  }

  const GOOGLE_TABS = [
    { id: 'all',    label: 'Всё',      url: q => `https://www.google.com/search?q=${encodeURIComponent(q)}` },
    { id: 'images', label: 'Картинки', url: q => `https://www.google.com/search?udm=2&q=${encodeURIComponent(q)}` },
    { id: 'videos', label: 'Видео',    url: q => `https://www.google.com/search?udm=7&q=${encodeURIComponent(q)}` },
    { id: 'news',   label: 'Новости',  url: q => `https://www.google.com/search?tbm=nws&q=${encodeURIComponent(q)}` },
    { id: 'maps',   label: 'Карты',    url: q => `https://www.google.com/maps/search/${encodeURIComponent(q)}` }
  ];

  const LENGTH_M = { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, ft: 0.3048, in: 0.0254 };
  const MASS_KG = { kg: 1, g: 0.001, lb: 0.453592, oz: 0.0283495 };

  function safeMathEval(expr) {
    const clean = String(expr || '').replace(/,/g, '.').replace(/\s+/g, '');
    if (!clean || !/[+\-*/^%]/.test(clean)) return null;
    if (!/^[0-9.+\-*/^%()]+$/.test(clean)) return null;
    let pos = 0;
    const peek = () => clean[pos];
    function parseExpr() {
      let v = parseTerm();
      while (peek() === '+' || peek() === '-') {
        const op = clean[pos++];
        v = op === '+' ? v + parseTerm() : v - parseTerm();
      }
      return v;
    }
    function parseTerm() {
      let v = parsePow();
      while (peek() === '*' || peek() === '/' || peek() === '%') {
        const op = clean[pos++];
        const r = parsePow();
        if (op === '*') v *= r;
        else if (op === '/') v = r === 0 ? NaN : v / r;
        else v = r === 0 ? NaN : v % r;
      }
      return v;
    }
    function parsePow() {
      let v = parseUnary();
      if (peek() === '^') { pos++; v = Math.pow(v, parsePow()); }
      return v;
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
      return start === pos ? NaN : Number(clean.slice(start, pos));
    }
    const r = parseExpr();
    if (pos !== clean.length || !Number.isFinite(r)) return null;
    return Number.isInteger(r) ? String(r) : String(Number(r.toFixed(6)));
  }

  function tryInstantAnswer(raw) {
    const s = String(raw || '').trim();
    if (!s || s.length < 2) return null;

    const m = s.match(/^(-?\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)\s+(?:to|in|в)\s+([a-zA-Z]+)$/i);
    if (m) {
      const val = Number(m[1].replace(',', '.'));
      const from = m[2].toLowerCase();
      const to = m[3].toLowerCase();
      if (from === 'c' && to === 'f') return { value: `${((val * 9) / 5 + 32).toFixed(1)} °F`, label: `${val} °C` };
      if (from === 'f' && to === 'c') return { value: `${(((val - 32) * 5) / 9).toFixed(1)} °C`, label: `${val} °F` };
      if (LENGTH_M[from] && LENGTH_M[to]) return { value: `${Number(((val * LENGTH_M[from]) / LENGTH_M[to]).toFixed(3))} ${to}`, label: `${val} ${from}` };
      if (MASS_KG[from] && MASS_KG[to]) return { value: `${Number(((val * MASS_KG[from]) / MASS_KG[to]).toFixed(3))} ${to}`, label: `${val} ${from}` };
      try {
        const fxRaw = localStorage.getItem('gridtab_fx_cache_v3');
        if (fxRaw) {
          const parsed = JSON.parse(fxRaw);
          const rates = (parsed && parsed.data && parsed.data.fiat) || {};
          const rFrom = from.toUpperCase() === 'USD' ? 1 : rates[from.toUpperCase()];
          const rTo = to.toUpperCase() === 'USD' ? 1 : rates[to.toUpperCase()];
          if (rFrom && rTo) {
            return {
              value: `${((val / rFrom) * rTo).toFixed(2)} ${to.toUpperCase()}`,
              label: `${val} ${from.toUpperCase()}`
            };
          }
        }
      } catch { /* ignore */ }
    }

    const expr = s.startsWith('=') ? s.slice(1) : s;
    const calc = safeMathEval(expr);
    if (calc !== null) return { value: calc, label: expr.trim() };
    return null;
  }

  function looksLikeUrl(text) {
    const s = text.trim();
    if (!s || /\s/.test(s)) return false;
    if (/^(https?|chrome|chrome-extension|edge|about|file):\/\//i.test(s)) return true;
    if (/^localhost(:\d+)?(\/.*)?$/i.test(s)) return true;
    if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/.*)?$/.test(s)) return true;
    return /^([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(:\d+)?(\/.*)?$/.test(s);
  }

  function prepareImageForUpload(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const objUrl = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(objUrl);
        const maxSide = 1600;
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        const needsResize = w > maxSide || h > maxSide || file.size > 900 * 1024;

        if (!needsResize) {
          const reader = new FileReader();
          reader.onload = () => {
            const str = String(reader.result || '');
            resolve({
              base64: str.includes(',') ? str.split(',')[1] : str,
              mime: file.type || 'image/jpeg',
              filename: file.name || 'image.jpg',
              dimensions: `${w},${h}`,
              blob: file
            });
          };
          reader.onerror = () => reject(reader.error || new Error('Read error'));
          reader.readAsDataURL(file);
          return;
        }

        const scale = Math.min(1, maxSide / Math.max(w, h));
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob((blob) => {
          if (!blob) { reject(new Error('Compression failed')); return; }
          const reader = new FileReader();
          reader.onload = () => {
            const str = String(reader.result || '');
            resolve({
              base64: str.includes(',') ? str.split(',')[1] : str,
              mime: 'image/jpeg',
              filename: (file.name ? file.name.replace(/\.[^.]+$/, '') : 'image') + '.jpg',
              dimensions: `${w},${h}`,
              blob
            });
          };
          reader.onerror = () => reject(reader.error || new Error('Read error'));
          reader.readAsDataURL(blob);
        }, 'image/jpeg', 0.88);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        const reader = new FileReader();
        reader.onload = () => {
          const str = String(reader.result || '');
          resolve({
            base64: str.includes(',') ? str.split(',')[1] : str,
            mime: file.type || 'image/jpeg',
            filename: file.name || 'image.jpg',
            dimensions: '',
            blob: file
          });
        };
        reader.onerror = () => reject(reader.error || new Error('Read error'));
        reader.readAsDataURL(file);
      };
      img.src = objUrl;
    });
  }

  function loadHistory() {
    return new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get([HISTORY_KEY], (res) => {
          resolve(Array.isArray(res && res[HISTORY_KEY]) ? res[HISTORY_KEY] : []);
        });
      } else {
        try {
          const raw = localStorage.getItem(HISTORY_KEY);
          resolve(raw ? JSON.parse(raw) : []);
        } catch {
          resolve([]);
        }
      }
    });
  }

  function saveHistory(list) {
    const trimmed = list.slice(0, MAX_HISTORY);
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ [HISTORY_KEY]: trimmed });
    } else {
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed)); } catch { /* ignore */ }
    }
  }

  function initSearchBar(opts) {
    const { getEngine, onChangeEngine, getTiles, onOpenUrl, onOpenSite, onToast } = opts || {};

    const wrap = document.getElementById('chrome-search-wrap');
    const form = document.getElementById('chrome-search-form');
    const engineBtn = document.getElementById('btn-search-engine');
    const engineMenu = document.getElementById('search-engine-menu');
    const input = document.getElementById('chrome-search-input');
    const btnClear = document.getElementById('btn-search-clear');
    const btnVoice = document.getElementById('btn-voice-search');
    const btnLens = document.getElementById('btn-google-lens');
    const btnAi = document.getElementById('btn-google-ai');
    const suggestBox = document.getElementById('search-suggest');

    const attachedChip = document.getElementById('search-img-chip');
    const attachedThumb = document.getElementById('search-img-thumb');
    const attachedName = document.getElementById('search-img-name');
    const btnRemoveImg = document.getElementById('btn-search-img-remove');

    const lensPopover = document.getElementById('lens-popover');
    const lensDropzone = document.getElementById('lens-dropzone');
    const lensFileInput = document.getElementById('lens-file-input');
    const btnLensPick = document.getElementById('btn-lens-pick');
    const btnLensClose = document.getElementById('btn-lens-close');
    const lensUrlForm = document.getElementById('lens-url-form');
    const lensUrlInput = document.getElementById('lens-url-input');
    const btnLensAttachUrl = document.getElementById('btn-lens-attach-url');
    const btnLensGoUrl = document.getElementById('btn-lens-go-url');

    if (!wrap || !form || !input) {
      return { setVisible() {}, syncEngine() {}, focus() {}, isLensOpen: () => false, closeLens() {} };
    }

    let searchHistory = [];
    const suggestCache = new Map();
    let suggestController = null;
    let suggestTimer = null;
    let suggestSeq = 0;

    let dropdownRows = [];
    let activeIdx = -1;
    let rawDraft = '';
    let isSubmittingLens = false;
    let attachedImage = null;

    loadHistory().then((h) => { searchHistory = h; });

    function pushHistory(q) {
      const clean = String(q || '').trim();
      if (!clean || looksLikeUrl(clean)) return;
      searchHistory = [clean, ...searchHistory.filter(x => x.toLowerCase() !== clean.toLowerCase())].slice(0, MAX_HISTORY);
      saveHistory(searchHistory);
    }

    function removeHistoryItem(q) {
      searchHistory = searchHistory.filter(x => x !== q);
      saveHistory(searchHistory);
    }

    function currentEngine() {
      const id = (typeof getEngine === 'function' && getEngine()) || 'google';
      return ENGINES[id] || ENGINES.google;
    }

    function syncPlaceholder() {
      if (attachedImage) {
        input.placeholder = 'Добавьте описание к картинке (Enter — Lens · Shift+Enter — ИИ)';
      } else {
        input.placeholder = currentEngine().placeholder;
      }
    }

    function syncEngineUI() {
      const eng = currentEngine();
      if (engineBtn) {
        engineBtn.innerHTML = eng.svg;
        engineBtn.title = `Поисковик: ${eng.name} (нажмите, чтобы сменить)`;
      }
      syncPlaceholder();
      if (engineMenu) {
        engineMenu.querySelectorAll('.engine-opt').forEach((b) => {
          b.classList.toggle('active', b.dataset.engine === eng.id);
        });
      }
    }

    function buildEngineMenu() {
      if (!engineMenu) return;
      engineMenu.innerHTML = '';
      Object.values(ENGINES).forEach((eng) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'engine-opt';
        b.dataset.engine = eng.id;
        b.innerHTML = `<span class="engine-opt-ico">${eng.svg}</span><span>${eng.name}</span>`;
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          engineMenu.hidden = true;
          if (typeof onChangeEngine === 'function') onChangeEngine(eng.id);
          syncEngineUI();
          input.focus();
        });
        engineMenu.appendChild(b);
      });
    }

    function navigate(url, newTab) {
      if (typeof onOpenUrl === 'function') {
        onOpenUrl(url, newTab);
        return;
      }
      if (newTab) window.open(url, '_blank', 'noopener');
      else window.location.href = url;
    }

    // v3.5: переход на сайт (URL / плитка) — сначала пробуем переключиться на уже открытую вкладку
    function navigateSite(url, newTab) {
      if (typeof onOpenSite === 'function') { onOpenSite(url, newTab); return; }
      navigate(url, newTab);
    }

    function clearAttachedImage() {
      if (attachedImage && attachedImage.previewUrl) {
        URL.revokeObjectURL(attachedImage.previewUrl);
      }
      attachedImage = null;
      if (attachedChip) attachedChip.hidden = true;
      if (attachedThumb) attachedThumb.removeAttribute('src');
      if (attachedName) attachedName.textContent = '';
      form.classList.remove('has-image');
      btnClear.hidden = !input.value;
      syncPlaceholder();
    }

    function attachImageFile(file) {
      if (!file) return;
      if (!file.type || !file.type.startsWith('image/')) {
        if (onToast) onToast('Поддерживаются изображения PNG, JPG, WebP, GIF');
        return;
      }
      if (file.size > 25 * 1024 * 1024) {
        if (onToast) onToast('Файл слишком большой (макс. 25 МБ)');
        return;
      }
      if (attachedImage && attachedImage.previewUrl) {
        URL.revokeObjectURL(attachedImage.previewUrl);
      }
      const previewUrl = URL.createObjectURL(file);
      const name = (file.name && file.name !== 'image.png') ? file.name : 'Скриншот / фото';
      attachedImage = { kind: 'file', file, previewUrl, name };

      if (attachedThumb) attachedThumb.src = previewUrl;
      if (attachedName) attachedName.textContent = name;
      if (attachedChip) attachedChip.hidden = false;
      form.classList.add('has-image');
      btnClear.hidden = false;
      closeLensPopover();
      hideSuggest();
      syncPlaceholder();
      input.focus();
    }

    function attachImageUrl(url) {
      const clean = String(url || '').trim();
      if (!/^https?:\/\//i.test(clean)) {
        if (onToast) onToast('Введите корректную http/https ссылку на картинку');
        return false;
      }
      if (attachedImage && attachedImage.previewUrl) {
        URL.revokeObjectURL(attachedImage.previewUrl);
      }
      let shortName = 'Изображение по URL';
      try {
        const u = new URL(clean);
        const seg = u.pathname.split('/').filter(Boolean).pop();
        shortName = seg ? decodeURIComponent(seg).slice(0, 26) : u.hostname;
      } catch { /* ignore */ }

      attachedImage = { kind: 'url', url: clean, name: shortName };
      if (attachedThumb) attachedThumb.src = clean;
      if (attachedName) attachedName.textContent = shortName;
      if (attachedChip) attachedChip.hidden = false;
      form.classList.add('has-image');
      btnClear.hidden = false;
      closeLensPopover();
      hideSuggest();
      syncPlaceholder();
      input.focus();
      return true;
    }

    function lensFormFallback(fileOrBlob, filename, text, aiMode, newTab) {
      const dt = new DataTransfer();
      const f = fileOrBlob instanceof File ? fileOrBlob : new File([fileOrBlob], filename || 'image.jpg', { type: 'image/jpeg' });
      dt.items.add(f);
      const postForm = document.createElement('form');
      postForm.method = 'POST';
      postForm.action = `https://lens.google.com/v3/upload?hl=ru&st=${Date.now()}`;
      postForm.enctype = 'multipart/form-data';
      postForm.target = newTab ? '_blank' : '_self';
      postForm.hidden = true;

      const fileField = document.createElement('input');
      fileField.type = 'file';
      fileField.name = 'encoded_image';
      fileField.files = dt.files;
      postForm.appendChild(fileField);

      if (text) {
        const qField = document.createElement('input');
        qField.type = 'hidden';
        qField.name = 'q';
        qField.value = text;
        postForm.appendChild(qField);
      }
      if (aiMode) {
        const udmField = document.createElement('input');
        udmField.type = 'hidden';
        udmField.name = 'udm';
        udmField.value = '50';
        postForm.appendChild(udmField);
      }
      document.body.appendChild(postForm);
      postForm.submit();
      postForm.remove();
    }

    async function submitWithAttachedImage({ aiMode = false, newTab = false } = {}) {
      if (!attachedImage || isSubmittingLens) return;
      const text = input.value.trim();
      if (text) pushHistory(text);

      isSubmittingLens = true;
      form.classList.add('is-loading');

      try {
        if (attachedImage.kind === 'url') {
          if (onToast) onToast(aiMode ? 'Отправляю картинку и запрос в Режим ИИ…' : 'Ищу по картинке в Google Lens…');
          const resp = await new Promise((resolve) => {
            if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) { resolve(null); return; }
            chrome.runtime.sendMessage(
              { type: 'lens:uploadbyurl', imageUrl: attachedImage.url, text, aiMode },
              (r) => resolve(chrome.runtime.lastError ? null : r)
            );
          });
          if (resp && resp.ok && resp.url) {
            navigate(resp.url, newTab);
          } else {
            const u = new URL('https://lens.google.com/uploadbyurl');
            u.searchParams.set('url', attachedImage.url);
            u.searchParams.set('hl', 'ru');
            if (text) u.searchParams.set('q', text);
            if (aiMode) u.searchParams.set('udm', '50');
            navigate(u.toString(), newTab);
          }
          return;
        }

        if (onToast) onToast(aiMode ? 'Загружаю картинку + текст в Режим ИИ…' : 'Загружаю картинку в Google Lens…');
        const prepared = await prepareImageForUpload(attachedImage.file);
        const resp = await new Promise((resolve) => {
          if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) { resolve(null); return; }
          chrome.runtime.sendMessage(
            {
              type: 'lens:upload',
              dataBase64: prepared.base64,
              mime: prepared.mime,
              filename: prepared.filename,
              dimensions: prepared.dimensions,
              text,
              aiMode
            },
            (r) => resolve(chrome.runtime.lastError ? null : r)
          );
        });
        if (resp && resp.ok && resp.url) {
          navigate(resp.url, newTab);
        } else {
          lensFormFallback(prepared.blob, prepared.filename, text, aiMode, newTab);
        }
      } catch {
        if (attachedImage.kind === 'file') {
          lensFormFallback(attachedImage.file, attachedImage.file.name, text, aiMode, newTab);
        }
      } finally {
        isSubmittingLens = false;
        form.classList.remove('is-loading');
      }
    }

    function openSearch(raw, navOpts = {}) {
      if (attachedImage) {
        submitWithAttachedImage({ aiMode: Boolean(navOpts.aiMode), newTab: Boolean(navOpts.newTab) });
        return;
      }
      const q = String(raw || '').trim();
      if (!q) return;
      if (!navOpts.forceSearch && looksLikeUrl(q)) {
        const url = window.GridIcons.normalizeUrl(q);
        navigateSite(url, navOpts.newTab);
        return;
      }
      pushHistory(q);
      if (navOpts.aiMode) {
        navigate(`https://www.google.com/search?udm=50&q=${encodeURIComponent(q)}`, navOpts.newTab);
        return;
      }
      const eng = currentEngine();
      navigate(eng.url(q), navOpts.newTab);
    }

    function openGoogleAiMode(raw, newTab) {
      if (attachedImage) {
        submitWithAttachedImage({ aiMode: true, newTab: Boolean(newTab) });
        return;
      }
      const q = String(raw || '').trim();
      if (q) pushHistory(q);
      const url = q
        ? `https://www.google.com/search?udm=50&q=${encodeURIComponent(q)}`
        : 'https://www.google.com/search?udm=50';
      navigate(url, newTab);
    }

    function hideSuggest() {
      suggestBox.hidden = true;
      form.classList.remove('has-dropdown');
      dropdownRows = [];
      activeIdx = -1;
    }

    function setActiveRow(idx) {
      activeIdx = idx;
      suggestBox.querySelectorAll('.suggest-row').forEach((el, i) => {
        el.classList.toggle('active', i === idx);
      });
    }

    function buildHighlightedLabel(text, query) {
      const span = document.createElement('span');
      span.className = 'suggest-text';
      const q = String(query || '').trim().toLowerCase();
      const lower = String(text || '').toLowerCase();
      if (q && lower.startsWith(q) && text.length > q.length) {
        const prefix = document.createTextNode(text.slice(0, q.length));
        const suffix = document.createElement('strong');
        suffix.textContent = text.slice(q.length);
        span.append(prefix, suffix);
      } else {
        span.textContent = text;
      }
      return span;
    }

    function findMatchingTiles(q) {
      if (!q || q.length < 2 || typeof getTiles !== 'function') return [];
      const ql = q.toLowerCase();
      const tiles = getTiles() || [];
      return tiles.filter(t =>
        (t.title && t.title.toLowerCase().includes(ql)) ||
        (t.url && t.url.toLowerCase().includes(ql))
      ).slice(0, 2);
    }

    function renderDropdown(query, googleList) {
      if (attachedImage || (lensPopover && !lensPopover.hidden)) {
        hideSuggest();
        return;
      }

      const q = String(query || '').trim();
      const ql = q.toLowerCase();
      const rows = [];

      const instant = q ? tryInstantAnswer(q) : null;
      if (instant) {
        rows.push({
          kind: 'instant',
          label: `= ${instant.value}`,
          sub: `${instant.label} · Enter чтобы скопировать`,
          value: instant.value,
          icon: '🧮'
        });
      }

      if (q && looksLikeUrl(q)) {
        const fullUrl = window.GridIcons.normalizeUrl(q);
        rows.push({
          kind: 'url',
          label: fullUrl,
          sub: 'Перейти на сайт',
          url: fullUrl,
          icon: '🌐',
          queryText: q
        });
      }

      const matchedHistory = (q
        ? searchHistory.filter(h => h.toLowerCase().includes(ql)).slice(0, 3)
        : searchHistory.slice(0, 6)
      );
      const seenLower = new Set();
      matchedHistory.forEach((h) => {
        seenLower.add(h.toLowerCase());
        rows.push({ kind: 'history', label: h, queryText: h, icon: '🕒' });
      });

      (googleList || []).forEach((s) => {
        if (rows.length >= 9) return;
        if (seenLower.has(s.toLowerCase())) return;
        seenLower.add(s.toLowerCase());
        rows.push({ kind: 'suggest', label: s, queryText: s, icon: '🔍' });
      });

      if (q.length >= 2) {
        findMatchingTiles(q).forEach((t) => {
          rows.push({
            kind: 'tile',
            label: t.title,
            sub: window.GridIcons.extractHost(t.url),
            url: t.url,
            icon: '⚡'
          });
        });
      }

      if (q) {
        rows.push({
          kind: 'ai',
          label: `Спросить в Режиме ИИ Google: «${q}»`,
          queryText: q,
          icon: '✦'
        });
      }

      dropdownRows = rows;
      activeIdx = -1;
      suggestBox.innerHTML = '';

      if (!rows.length) {
        hideSuggest();
        return;
      }

      const frag = document.createDocumentFragment();

      rows.forEach((r, idx) => {
        const row = document.createElement('div');
        row.className = 'suggest-row' +
          (r.kind === 'ai' ? ' suggest-ai-row' : '') +
          (r.kind === 'instant' ? ' suggest-instant-row' : '');
        row.setAttribute('role', 'option');

        const ico = document.createElement('span');
        ico.className = 'suggest-ico';
        ico.textContent = r.icon;

        const body = document.createElement('div');
        body.className = 'suggest-body';
        if (r.kind === 'suggest' || r.kind === 'history') {
          body.appendChild(buildHighlightedLabel(r.label, q));
        } else {
          const lbl = document.createElement('span');
          lbl.className = 'suggest-text';
          lbl.textContent = r.label;
          body.appendChild(lbl);
        }
        if (r.sub) {
          const sub = document.createElement('span');
          sub.className = 'suggest-sub';
          sub.textContent = r.sub;
          body.appendChild(sub);
        }

        row.append(ico, body);

        if (r.kind === 'history') {
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'suggest-del-btn';
          del.title = 'Удалить из истории';
          del.textContent = '×';
          del.addEventListener('mousedown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            removeHistoryItem(r.label);
            renderDropdown(input.value, googleList);
          });
          row.appendChild(del);
        } else if (r.kind === 'suggest') {
          const fillBtn = document.createElement('button');
          fillBtn.type = 'button';
          fillBtn.className = 'suggest-fill-btn';
          fillBtn.title = 'Дополнить запрос (Tab)';
          fillBtn.textContent = '↖';
          fillBtn.addEventListener('mousedown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            input.value = r.label;
            rawDraft = r.label;
            btnClear.hidden = false;
            input.focus();
            fetchSuggestions(r.label);
          });
          row.appendChild(fillBtn);
        }

        row.addEventListener('mouseenter', () => {
          setActiveRow(idx);
          if (r.kind === 'ai') prefetchUrl(`https://www.google.com/search?udm=50&q=${encodeURIComponent(r.queryText)}`);
        });
        row.addEventListener('mousedown', (e) => {
          e.preventDefault();
          executeRow(r, e.ctrlKey || e.metaKey);
        });
        frag.appendChild(row);
      });

      if (q) {
        const catBar = document.createElement('div');
        catBar.className = 'suggest-cats';
        GOOGLE_TABS.forEach((tab) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'suggest-cat-chip';
          b.textContent = tab.label;
          b.addEventListener('mousedown', (e) => {
            e.preventDefault();
            pushHistory(q);
            navigate(tab.url(q), e.ctrlKey || e.metaKey);
          });
          catBar.appendChild(b);
        });
        const tip = document.createElement('span');
        tip.className = 'suggest-kbd-tip';
        tip.innerHTML = '<kbd>Tab</kbd> дополнить · <kbd>Shift+Enter</kbd> ИИ';
        catBar.appendChild(tip);
        frag.appendChild(catBar);
      }

      suggestBox.appendChild(frag);
      suggestBox.hidden = false;
      form.classList.add('has-dropdown');
    }

    function executeRow(row, newTab) {
      if (!row) return;
      if (row.kind === 'instant') {
        navigator.clipboard.writeText(row.value).then(() => {
          if (onToast) onToast(`Скопировано: ${row.value}`);
        }).catch(() => {});
        hideSuggest();
        return;
      }
      if (row.kind === 'url' || row.kind === 'tile') {
        hideSuggest();
        navigateSite(row.url, newTab);
        return;
      }
      if (row.kind === 'ai') {
        hideSuggest();
        openGoogleAiMode(row.queryText, newTab);
        return;
      }
      hideSuggest();
      openSearch(row.queryText || row.label, { forceSearch: true, newTab });
    }

    // Пока идёт запрос — показываем подсказки от ближайшего более короткого префикса (фильтруя по началу)
    function prefixSuggestions(q) {
      const key = q.toLowerCase();
      if (suggestCache.has(key)) return suggestCache.get(key);
      for (let i = key.length - 1; i >= 1; i--) {
        const hit = suggestCache.get(key.slice(0, i));
        if (hit) return hit.filter(x => x.toLowerCase().startsWith(key));
      }
      return [];
    }

    async function fetchSuggestions(query) {
      const q = String(query || '').trim();
      if (!q) {
        renderDropdown('', []);
        return;
      }
      const key = q.toLowerCase();
      if (suggestCache.has(key)) {
        renderDropdown(q, suggestCache.get(key));
        return;
      }
      renderDropdown(q, prefixSuggestions(q));

      const seq = ++suggestSeq;
      if (suggestController) suggestController.abort();
      suggestController = new AbortController();

      try {
        const res = await fetch(
          `https://suggestqueries.google.com/complete/search?client=chrome&hl=ru&q=${encodeURIComponent(q)}`,
          { signal: suggestController.signal }
        );
        if (!res.ok) throw new Error('suggest');
        const data = await res.json();
        if (seq !== suggestSeq || document.activeElement !== input) return;
        const list = Array.isArray(data && data[1]) ? data[1].map(String) : [];
        if (suggestCache.size > 80) {
          const firstKey = suggestCache.keys().next().value;
          suggestCache.delete(firstKey);
        }
        suggestCache.set(key, list);
        renderDropdown(q, list);
      } catch {
        // abort or offline
      }
    }

    function openLensPopover() {
      if (engineMenu) engineMenu.hidden = true;
      hideSuggest();
      if (lensPopover) {
        lensPopover.hidden = false;
        form.classList.add('lens-open');
        setTimeout(() => { if (lensUrlInput) lensUrlInput.focus(); }, 20);
      }
    }

    function closeLensPopover() {
      if (lensPopover) lensPopover.hidden = true;
      form.classList.remove('lens-open');
    }

    /* ---- Voice Search ---- */
    let recognition = null;
    let listening = false;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (btnVoice) {
      if (!SpeechRec) {
        btnVoice.hidden = true;
      } else {
        btnVoice.addEventListener('click', () => {
          if (listening && recognition) {
            recognition.stop();
            return;
          }
          recognition = new SpeechRec();
          recognition.lang = 'ru-RU';
          recognition.interimResults = true;
          recognition.maxAlternatives = 1;

          recognition.onstart = () => {
            listening = true;
            btnVoice.classList.add('listening');
            if (onToast) onToast('Говорите…');
          };
          recognition.onresult = (ev) => {
            let transcript = '';
            let isFinal = false;
            for (let i = ev.resultIndex; i < ev.results.length; i++) {
              transcript += ev.results[i][0].transcript;
              if (ev.results[i].isFinal) isFinal = true;
            }
            if (transcript) {
              input.value = transcript;
              rawDraft = transcript;
              btnClear.hidden = false;
              if (isFinal) openSearch(transcript);
            }
          };
          recognition.onerror = () => {
            listening = false;
            btnVoice.classList.remove('listening');
          };
          recognition.onend = () => {
            listening = false;
            btnVoice.classList.remove('listening');
          };
          try { recognition.start(); } catch { listening = false; }
        });
      }
    }

    buildEngineMenu();
    syncEngineUI();

    if (engineBtn && engineMenu) {
      engineBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeLensPopover();
        hideSuggest();
        engineMenu.hidden = !engineMenu.hidden;
      });
    }

    document.addEventListener('mousedown', (e) => {
      if (engineMenu && !engineMenu.hidden && !engineMenu.contains(e.target) && !engineBtn.contains(e.target)) {
        engineMenu.hidden = true;
      }
      if (lensPopover && !lensPopover.hidden && !lensPopover.contains(e.target) && !btnLens.contains(e.target)) {
        closeLensPopover();
      }
      if (!suggestBox.hidden && !form.contains(e.target)) {
        hideSuggest();
      }
    });

    // v3.4: как только вкладка открылась — готовим соединения к Google, чтобы Enter / Режим ИИ открывались мгновенно
    warmOrigin('https://www.google.com');
    warmOrigin('https://suggestqueries.google.com');
    if (btnAi) {
      const warmAi = () => {
        warmOrigin('https://www.gstatic.com');
        const q = input.value.trim();
        prefetchUrl(q ? `https://www.google.com/search?udm=50&q=${encodeURIComponent(q)}` : 'https://www.google.com/search?udm=50');
      };
      btnAi.addEventListener('mouseenter', warmAi);
      btnAi.addEventListener('focus', warmAi);
    }
    // v3.5: пустой список истории раскрывается только по явному действию (клик по полю / стрелка вниз).
    // Раньше он раскрывался при ЛЮБОМ фокусе, в том числе автофокусе новой вкладки, и перекрывал плитки:
    // клик по плитке попадал в строку старого запроса и открывал его.
    input.addEventListener('focus', () => {
      closeLensPopover();
      if (!attachedImage && input.value.trim()) fetchSuggestions(input.value);
    });
    input.addEventListener('pointerdown', () => {
      if (attachedImage || input.value.trim()) return;
      setTimeout(() => { if (document.activeElement === input && !input.value.trim()) renderDropdown('', []); }, 0);
    });

    input.addEventListener('input', () => {
      rawDraft = input.value;
      btnClear.hidden = !input.value && !attachedImage;
      clearTimeout(suggestTimer);
      if (attachedImage) { hideSuggest(); return; }
      if (!input.value.trim()) { renderDropdown('', []); return; }
      // v3.4: мгновенно показываем историю/плитки/ИИ-строку, сеть — почти без задержки
      renderDropdown(input.value.trim(), prefixSuggestions(input.value.trim()));
      suggestTimer = setTimeout(() => fetchSuggestions(input.value), 35);
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Shift' && input.value.trim() && !attachedImage) {
        prefetchUrl(`https://www.google.com/search?udm=50&q=${encodeURIComponent(input.value.trim())}`);
      }
      if (e.key === 'Backspace' && !input.value && attachedImage) {
        e.preventDefault();
        clearAttachedImage();
        return;
      }

      if (e.key === 'Enter' && e.shiftKey) {
        e.preventDefault();
        hideSuggest();
        openGoogleAiMode(input.value, e.ctrlKey || e.metaKey);
        return;
      }

      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        if (activeIdx >= 0 && dropdownRows[activeIdx]) {
          executeRow(dropdownRows[activeIdx], true);
        } else {
          openSearch(input.value, { newTab: true });
        }
        return;
      }

      if (e.key === 'ArrowDown' && suggestBox.hidden && !input.value.trim() && !attachedImage) {
        e.preventDefault();
        renderDropdown('', []);
        return;
      }
      const len = dropdownRows.length;
      if (e.key === 'ArrowDown' && len) {
        e.preventDefault();
        const next = activeIdx + 1 >= len ? -1 : activeIdx + 1;
        setActiveRow(next);
        if (next === -1) input.value = rawDraft;
        else if (dropdownRows[next].queryText) input.value = dropdownRows[next].queryText;
      } else if (e.key === 'ArrowUp' && len) {
        e.preventDefault();
        const next = activeIdx - 1 < -1 ? len - 1 : activeIdx - 1;
        setActiveRow(next);
        if (next === -1) input.value = rawDraft;
        else if (dropdownRows[next].queryText) input.value = dropdownRows[next].queryText;
      } else if (e.key === 'Tab' && len && !suggestBox.hidden) {
        const pick = activeIdx >= 0 ? dropdownRows[activeIdx] : dropdownRows.find(r => r.kind === 'suggest' || r.kind === 'history');
        if (pick && pick.queryText) {
          e.preventDefault();
          input.value = pick.queryText;
          rawDraft = pick.queryText;
          btnClear.hidden = false;
          fetchSuggestions(pick.queryText);
        }
      } else if (e.key === 'Escape') {
        if (!suggestBox.hidden) {
          e.preventDefault();
          input.value = rawDraft;
          hideSuggest();
        } else if (lensPopover && !lensPopover.hidden) {
          e.preventDefault();
          closeLensPopover();
        } else if (attachedImage) {
          e.preventDefault();
          clearAttachedImage();
        } else {
          input.blur();
        }
      } else if (e.key === 'Enter' && !e.isComposing) {
        // v3.4: в форме несколько полей (текст, файл, URL) и нет submit-кнопки, поэтому браузер
        // не отправляет форму по Enter сам — обрабатываем явно.
        e.preventDefault();
        if (activeIdx >= 0 && dropdownRows[activeIdx]) {
          executeRow(dropdownRows[activeIdx], false);
        } else {
          hideSuggest();
          openSearch(input.value);
        }
      }
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      hideSuggest();
      openSearch(input.value);
    });

    btnClear.addEventListener('click', () => {
      input.value = '';
      rawDraft = '';
      clearAttachedImage();
      btnClear.hidden = true;
      hideSuggest();
      input.focus();
    });

    if (btnRemoveImg) {
      btnRemoveImg.addEventListener('click', (e) => {
        e.stopPropagation();
        clearAttachedImage();
        input.focus();
      });
    }

    btnAi.addEventListener('click', (e) => {
      hideSuggest();
      openGoogleAiMode(input.value, e.ctrlKey || e.metaKey);
    });

    btnLens.addEventListener('click', (e) => {
      e.stopPropagation();
      if (lensPopover && !lensPopover.hidden) closeLensPopover();
      else openLensPopover();
    });
    if (btnLensClose) btnLensClose.addEventListener('click', closeLensPopover);

    if (btnLensPick) btnLensPick.addEventListener('click', (e) => { e.stopPropagation(); lensFileInput.click(); });
    if (lensDropzone) {
      lensDropzone.addEventListener('click', (e) => {
        if (e.target === lensFileInput) return;
        lensFileInput.click();
      });
      lensDropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        lensDropzone.classList.add('dragover');
      });
      lensDropzone.addEventListener('dragleave', () => lensDropzone.classList.remove('dragover'));
      lensDropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        lensDropzone.classList.remove('dragover');
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) attachImageFile(file);
      });
    }

    if (lensFileInput) {
      lensFileInput.addEventListener('change', () => {
        const file = lensFileInput.files && lensFileInput.files[0];
        if (file) attachImageFile(file);
        lensFileInput.value = '';
      });
    }

    if (btnLensAttachUrl) {
      btnLensAttachUrl.addEventListener('click', () => {
        if (attachImageUrl(lensUrlInput.value)) {
          lensUrlInput.value = '';
        }
      });
    }
    if (lensUrlForm) {
      lensUrlForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (attachImageUrl(lensUrlInput.value)) {
          lensUrlInput.value = '';
          submitWithAttachedImage({ aiMode: false, newTab: false });
        }
      });
    }
    if (btnLensGoUrl) {
      btnLensGoUrl.addEventListener('click', (e) => {
        e.preventDefault();
        if (attachImageUrl(lensUrlInput.value)) {
          lensUrlInput.value = '';
          submitWithAttachedImage({ aiMode: false, newTab: e.ctrlKey || e.metaKey });
        }
      });
    }

    /* ---- Drag & Drop картинки прямо на поисковую строку ---- */
    let pageDragDepth = 0;
    document.addEventListener('dragenter', (e) => {
      const types = Array.from((e.dataTransfer && e.dataTransfer.types) || []);
      if (!types.includes('Files')) return;
      pageDragDepth++;
      form.classList.add('image-drag-ready');
    });
    document.addEventListener('dragleave', () => {
      pageDragDepth = Math.max(0, pageDragDepth - 1);
      if (pageDragDepth === 0) form.classList.remove('image-drag-ready', 'image-drag-over');
    });
    document.addEventListener('drop', () => {
      pageDragDepth = 0;
      form.classList.remove('image-drag-ready', 'image-drag-over');
    });

    form.addEventListener('dragover', (e) => {
      const types = Array.from((e.dataTransfer && e.dataTransfer.types) || []);
      if (!types.includes('Files')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      form.classList.add('image-drag-over');
    });
    form.addEventListener('dragleave', (e) => {
      if (!form.contains(e.relatedTarget)) form.classList.remove('image-drag-over');
    });
    form.addEventListener('drop', (e) => {
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!file || !file.type.startsWith('image/')) return;
      e.preventDefault();
      e.stopPropagation();
      form.classList.remove('image-drag-ready', 'image-drag-over');
      attachImageFile(file);
    });

    /* ---- Ctrl+V картинки прямо в поиск (или в любом свободном месте страницы!) ---- */
    document.addEventListener('paste', (e) => {
      if (wrap.hidden) return;
      const ae = document.activeElement;
      const inOtherInput = ae && ae !== input && ae !== lensUrlInput &&
        (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable);
      if (inOtherInput) return;

      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const it of items) {
        if (it.type && it.type.startsWith('image/')) {
          const file = it.getAsFile();
          if (file) {
            e.preventDefault();
            attachImageFile(file);
            return;
          }
        }
      }
    });

    return {
      setVisible(show) { wrap.hidden = !show; },
      syncEngine: syncEngineUI,
      focus() { input.focus(); },
      isLensOpen: () => Boolean(lensPopover && !lensPopover.hidden),
      closeLens: closeLensPopover
    };
  }

  window.GridSearchBar = { initSearchBar, ENGINES };
})();
