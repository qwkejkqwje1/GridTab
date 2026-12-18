/* ==========================================================================
   GridTab v3.1 — Toolbar Popup (Quick Add current tab to Space or Folder)
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY = 'gridtab_state_v1';

  const form = document.getElementById('popup-form');
  const titleEl = document.getElementById('p-title');
  const urlEl = document.getElementById('p-url');
  const spaceSel = document.getElementById('p-space');
  const targetSel = document.getElementById('p-target');
  const msgEl = document.getElementById('p-msg');
  const badgeEl = document.getElementById('status-badge');

  let state = null;

  function uid(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function findFreeSlot(items, cols, rows) {
    for (let y = 1; y <= rows; y++) {
      for (let x = 1; x <= cols; x++) {
        if (!items.some(it => rectsOverlap(it, { x, y, w: 1, h: 1 }))) {
          return { x, y };
        }
      }
    }
    return null;
  }

  function populateTargets(spaceId) {
    targetSel.innerHTML = '';
    const optGrid = document.createElement('option');
    optGrid.value = '__grid__';
    optGrid.textContent = 'На сетку (свободная ячейка)';
    targetSel.appendChild(optGrid);

    const sp = state.spaces.find(s => s.id === spaceId);
    if (!sp) return;
    (sp.items || []).filter(it => it.type === 'folder').forEach((f) => {
      const opt = document.createElement('option');
      opt.value = f.id;
      opt.textContent = `📁 Папка: ${f.title}`;
      targetSel.appendChild(opt);
    });
  }

  async function init() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      titleEl.value = (tab.title || '').slice(0, 48);
      urlEl.value = tab.url || '';
    }

    const res = await chrome.storage.local.get([STORAGE_KEY]);
    state = res[STORAGE_KEY];
    if (!state || !Array.isArray(state.spaces) || !state.spaces.length) {
      msgEl.textContent = 'Сначала откройте новую вкладку GridTab для инициализации.';
      msgEl.hidden = false;
      document.getElementById('p-submit').disabled = true;
      return;
    }

    state.spaces.forEach((sp) => {
      const opt = document.createElement('option');
      opt.value = sp.id;
      opt.textContent = sp.name;
      if (sp.id === state.activeSpaceId) opt.selected = true;
      spaceSel.appendChild(opt);
    });

    populateTargets(spaceSel.value);
    spaceSel.addEventListener('change', () => populateTargets(spaceSel.value));
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state) return;

    const url = urlEl.value.trim();
    if (!/^(https?|chrome|edge|about):\/\//i.test(url)) {
      msgEl.className = 'msg';
      msgEl.textContent = 'Введите корректный URL (https:// или chrome://).';
      msgEl.hidden = false;
      return;
    }

    const title = titleEl.value.trim() || 'Сайт';
    const sp = state.spaces.find(s => s.id === spaceSel.value);
    if (!sp) return;

    const target = targetSel.value;
    if (target === '__grid__') {
      const cols = (state.settings && state.settings.cols) || 10;
      const rows = (state.settings && state.settings.rows) || 5;
      const slot = findFreeSlot(sp.items || [], cols, rows);
      if (!slot) {
        msgEl.className = 'msg';
        msgEl.textContent = 'На выбранном экране нет свободных ячеек.';
        msgEl.hidden = false;
        return;
      }
      sp.items.push({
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
    } else {
      const folder = sp.items.find(it => it.id === target && it.type === 'folder');
      if (!folder) return;
      folder.children = folder.children || [];
      folder.children.push({
        id: uid('t'),
        type: 'link',
        title,
        url,
        customIcon: null
      });
    }

    await chrome.storage.local.set({ [STORAGE_KEY]: state });
    badgeEl.hidden = false;
    msgEl.className = 'msg ok';
    msgEl.textContent = 'Добавлено на GridTab!';
    msgEl.hidden = false;
    setTimeout(() => window.close(), 750);
  });

  init();
})();
