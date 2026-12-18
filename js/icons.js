/* ==========================================================================
   GridTab — Icons (_favicon API, Monograms, Emoji, Custom PNG/SVG)
   ========================================================================== */

(function () {
  'use strict';

  const MONOGRAM_PALETTE = [
    '#2563eb', '#7c3aed', '#db2777', '#dc2626',
    '#ea580c', '#d97706', '#16a34a', '#0d9488', '#0284c7', '#4f46e5'
  ];

  function hashColor(str) {
    let h = 0;
    const s = String(str || 'G');
    for (let i = 0; i < s.length; i++) {
      h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    }
    return MONOGRAM_PALETTE[Math.abs(h) % MONOGRAM_PALETTE.length];
  }

  function normalizeUrl(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    if (/^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed)) return trimmed;
    return 'https://' + trimmed;
  }

  function extractHost(url) {
    try {
      return new URL(normalizeUrl(url)).hostname.replace(/^www\./, '');
    } catch {
      return String(url || '');
    }
  }

  function guessTitleFromUrl(url) {
    const host = extractHost(url);
    if (!host) return 'Сайт';
    const part = host.split('.')[0] || host;
    return part.charAt(0).toUpperCase() + part.slice(1);
  }

  function getMonogramLetters(title, url) {
    const clean = String(title || guessTitleFromUrl(url) || '?').trim();
    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }

  function getChromeFaviconUrl(pageUrl, size) {
    const target = normalizeUrl(pageUrl);
    if (!target) return null;
    if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
      const u = new URL(chrome.runtime.getURL('/_favicon/'));
      u.searchParams.set('pageUrl', target);
      u.searchParams.set('size', String(size || 64));
      return u.toString();
    }
    return null;
  }

  function buildMonogramNode(letters, bgColor, className) {
    const el = document.createElement('div');
    el.className = (className || 'tile-icon') + ' is-monogram';
    el.style.backgroundColor = bgColor || hashColor(letters);
    el.textContent = (letters || '?').slice(0, 2).toUpperCase();
    return el;
  }

  function buildIconElement(item, sizeClass) {
    const cls = sizeClass || 'tile-icon';
    const custom = item.customIcon;

    // 1. Явная монограмма
    if (custom && custom.mode === 'monogram') {
      const letters = custom.text || getMonogramLetters(item.title, item.url);
      return buildMonogramNode(letters, custom.color || hashColor(item.title || item.url), cls);
    }

    // 2. Эмодзи
    if (custom && custom.mode === 'emoji') {
      const el = document.createElement('div');
      el.className = cls + ' is-emoji';
      el.style.backgroundColor = custom.bg || '#1e293b';
      el.textContent = custom.emoji || '⭐';
      return el;
    }

    // 3. Пользовательский PNG / SVG (data URL)
    if (custom && custom.mode === 'custom' && custom.dataUrl) {
      const el = document.createElement('div');
      el.className = cls + ' is-custom';
      const img = document.createElement('img');
      img.src = custom.dataUrl;
      img.alt = '';
      img.draggable = false;
      el.appendChild(img);
      return el;
    }

    // 4. Встроенный Chrome _favicon с плавным fallback на монограмму
    const favUrl = getChromeFaviconUrl(item.url, 64);
    if (favUrl) {
      const el = document.createElement('div');
      el.className = cls;
      const img = document.createElement('img');
      img.src = favUrl;
      img.alt = '';
      img.draggable = false;
      img.addEventListener('error', () => {
        const mono = buildMonogramNode(
          getMonogramLetters(item.title, item.url),
          hashColor(item.title || item.url),
          cls
        );
        el.replaceWith(mono);
      }, { once: true });
      el.appendChild(img);
      return el;
    }

    // Fallback вне среды расширения
    return buildMonogramNode(
      getMonogramLetters(item.title, item.url),
      hashColor(item.title || item.url),
      cls
    );
  }

  function buildFolderMiniGrid(children) {
    const grid = document.createElement('div');
    grid.className = 'folder-mini-grid';
    const subset = (children || []).slice(0, 4);
    for (const child of subset) {
      const mini = document.createElement('div');
      mini.className = 'folder-mini-item';
      const custom = child.customIcon;
      if (custom && custom.mode === 'emoji') {
        mini.style.backgroundColor = custom.bg || '#1e293b';
        mini.textContent = custom.emoji || '⭐';
      } else if (custom && custom.mode === 'monogram') {
        mini.style.backgroundColor = custom.color || hashColor(child.title);
        mini.textContent = (custom.text || getMonogramLetters(child.title, child.url)).slice(0, 1);
      } else if (custom && custom.mode === 'custom' && custom.dataUrl) {
        const img = document.createElement('img');
        img.src = custom.dataUrl;
        img.alt = '';
        mini.appendChild(img);
      } else {
        const fav = getChromeFaviconUrl(child.url, 32);
        if (fav) {
          const img = document.createElement('img');
          img.src = fav;
          img.alt = '';
          img.addEventListener('error', () => {
            img.remove();
            mini.style.backgroundColor = hashColor(child.title || child.url);
            mini.textContent = getMonogramLetters(child.title, child.url).slice(0, 1);
          }, { once: true });
          mini.appendChild(img);
        } else {
          mini.style.backgroundColor = hashColor(child.title || child.url);
          mini.textContent = getMonogramLetters(child.title, child.url).slice(0, 1);
        }
      }
      grid.appendChild(mini);
    }
    return grid;
  }

  window.GridIcons = {
    hashColor,
    normalizeUrl,
    extractHost,
    guessTitleFromUrl,
    getMonogramLetters,
    getChromeFaviconUrl,
    buildIconElement,
    buildFolderMiniGrid
  };
})();
