/* ==========================================================================
   GridTab v3.6 — Параллельный просмотр (две панели, разделитель посередине)
   - Панели: адресная строка + iframe; пустая панель показывает плитки для выбора
   - Заголовки X-Frame-Options / CSP снимаются только для iframe внутри этой страницы
     (declarativeNetRequest, нужен доступ к сайтам — запрашивается кнопкой)
   - «Два окна рядом» — запасной режим для сайтов, которые не встраиваются
   ========================================================================== */
(function () {
  'use strict';

  const PREF_KEY = 'gridtab_split_v1';
  const RULE_ID = 9001;
  const ORIGINS = ['https://*/*', 'http://*/*'];

  const root = document.getElementById('split-root');
  const divider = document.getElementById('split-divider');
  const shield = document.getElementById('split-shield');
  const note = document.getElementById('split-note');
  const btnAccess = document.getElementById('split-access');
  const panes = { a: document.getElementById('pane-a'), b: document.getElementById('pane-b') };

  const params = new URLSearchParams(location.search);
  const urls = { a: clean(params.get('a')), b: clean(params.get('b')) };
  const prefs = { orient: 'horizontal', ratio: 0.5 };
  let tiles = [];
  let unblockReady = false;

  function clean(u) { return u ? String(u).trim() : ''; }

  function toUrl(raw) {
    const q = clean(raw);
    if (!q) return '';
    if (/^https?:\/\//i.test(q)) return q;
    if (/^[^\s]+\.[a-z]{2,}([/:?#].*)?$/i.test(q) || /^localhost(:\d+)?/i.test(q)) return 'https://' + q;
    return 'https://www.google.com/search?q=' + encodeURIComponent(q);
  }

  function say(text, ms) {
    note.textContent = text;
    note.hidden = false;
    clearTimeout(say._t);
    say._t = setTimeout(() => { note.hidden = true; }, ms || 5000);
  }

  /* ---------- Разрешения и снятие заголовков для iframe ---------- */
  function installRule() {
    if (!chrome.declarativeNetRequest) return Promise.resolve(false);
    return chrome.declarativeNetRequest.updateSessionRules({
      removeRuleIds: [RULE_ID],
      addRules: [{
        id: RULE_ID,
        priority: 1,
        action: {
          type: 'modifyHeaders',
          responseHeaders: [
            { header: 'x-frame-options', operation: 'remove' },
            { header: 'content-security-policy', operation: 'remove' },
            { header: 'content-security-policy-report-only', operation: 'remove' }
          ]
        },
        condition: { resourceTypes: ['sub_frame'], initiatorDomains: [chrome.runtime.id] }
      }]
    }).then(() => true).catch(() => false);
  }

  async function ensureUnblock() {
    try {
      const has = await chrome.permissions.contains({ origins: ORIGINS });
      if (!has) { btnAccess.hidden = false; return false; }
      btnAccess.hidden = true;
      unblockReady = await installRule();
      return unblockReady;
    } catch { return false; }
  }

  btnAccess.addEventListener('click', async () => {
    let granted = false;
    try { granted = await chrome.permissions.request({ origins: ORIGINS }); } catch { /* ignore */ }
    if (!granted) { say('Без доступа к сайтам многие страницы не встроятся. Можно использовать «Два окна рядом».'); return; }
    await ensureUnblock();
    ['a', 'b'].forEach(p => { if (urls[p]) renderPane(p); });
    say('Готово — сайты теперь могут открываться внутри панелей.');
  });

  /* ---------- Панели ---------- */
  function favicon(url) {
    return window.GridIcons && window.GridIcons.getChromeFaviconUrl ? window.GridIcons.getChromeFaviconUrl(url, 64) : '';
  }

  function renderPane(id) {
    const el = panes[id];
    el.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'pane-head';
    const input = document.createElement('input');
    input.className = 'pane-url';
    input.type = 'text';
    input.placeholder = 'Адрес или поисковый запрос';
    input.value = urls[id];
    input.autocomplete = 'off';
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { urls[id] = toUrl(input.value); renderPane(id); }
    });
    const mk = (txt, title, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'pane-btn'; b.textContent = txt; b.title = title;
      b.addEventListener('click', fn);
      return b;
    };
    head.append(
      input,
      mk('↻', 'Обновить', () => { if (urls[id]) renderPane(id); }),
      mk('↗', 'Открыть в обычной вкладке', () => { if (urls[id]) window.open(urls[id], '_blank', 'noopener'); }),
      mk('✕', 'Очистить панель', () => { urls[id] = ''; renderPane(id); })
    );

    const body = document.createElement('div');
    body.className = 'pane-body';

    if (urls[id]) {
      const frame = document.createElement('iframe');
      frame.className = 'pane-frame';
      frame.src = urls[id];
      frame.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture; microphone; camera';
      frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      body.appendChild(frame);
    } else {
      body.appendChild(buildPicker(id));
    }
    el.append(head, body);
    if (!urls[id]) input.focus();
  }

  function buildPicker(id) {
    const box = document.createElement('div');
    box.className = 'pane-picker';
    box.innerHTML = `<h3>Выберите сайт для ${id === 'a' ? 'левой' : 'правой'} панели</h3><p>Нажмите плитку или введите адрес / запрос в строке выше.</p>`;
    const grid = document.createElement('div');
    grid.className = 'picker-grid';
    tiles.forEach((t) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'picker-item';
      const src = favicon(t.url);
      if (src) {
        const img = document.createElement('img');
        img.src = src; img.alt = '';
        b.appendChild(img);
      } else {
        const m = document.createElement('div');
        m.className = 'picker-mono';
        m.style.background = window.GridIcons ? window.GridIcons.hashColor(t.title || t.url) : '#3b82f6';
        m.textContent = (t.title || '?').slice(0, 2).toUpperCase();
        b.appendChild(m);
      }
      const lbl = document.createElement('span');
      lbl.textContent = t.title || t.url;
      b.appendChild(lbl);
      b.addEventListener('click', () => { urls[id] = t.url; renderPane(id); });
      grid.appendChild(b);
    });
    box.appendChild(grid);
    return box;
  }

  /* ---------- Раскладка и разделитель ---------- */
  function applyLayout() {
    root.classList.toggle('vertical', prefs.orient === 'vertical');
    root.classList.toggle('horizontal', prefs.orient !== 'vertical');
    divider.setAttribute('aria-orientation', prefs.orient === 'vertical' ? 'horizontal' : 'vertical');
    const r = Math.min(0.85, Math.max(0.15, prefs.ratio));
    panes.a.style.flex = `${r} 1 0`;
    panes.b.style.flex = `${1 - r} 1 0`;
  }

  function savePrefs() {
    try { chrome.storage.local.set({ [PREF_KEY]: { orient: prefs.orient, ratio: prefs.ratio } }); } catch { /* ignore */ }
  }

  divider.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    divider.setPointerCapture(e.pointerId);
    root.classList.add('dragging');
    shield.hidden = false;
  });
  divider.addEventListener('pointermove', (e) => {
    if (!root.classList.contains('dragging')) return;
    const rect = root.getBoundingClientRect();
    const vertical = prefs.orient === 'vertical';
    const pos = vertical ? (e.clientY - rect.top) / rect.height : (e.clientX - rect.left) / rect.width;
    prefs.ratio = Math.min(0.85, Math.max(0.15, pos));
    applyLayout();
  });
  const stopDrag = (e) => {
    if (!root.classList.contains('dragging')) return;
    root.classList.remove('dragging');
    shield.hidden = true;
    try { divider.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    savePrefs();
  };
  divider.addEventListener('pointerup', stopDrag);
  divider.addEventListener('pointercancel', stopDrag);
  divider.addEventListener('dblclick', () => { prefs.ratio = 0.5; applyLayout(); savePrefs(); });

  function toggleOrient() {
    prefs.orient = prefs.orient === 'vertical' ? 'horizontal' : 'vertical';
    applyLayout(); savePrefs();
  }
  function swapPanes() {
    const t = urls.a; urls.a = urls.b; urls.b = t;
    renderPane('a'); renderPane('b');
  }
  document.getElementById('split-orient').addEventListener('click', toggleOrient);
  document.getElementById('split-swap').addEventListener('click', swapPanes);
  document.addEventListener('keydown', (e) => {
    if (!e.altKey) return;
    if (e.code === 'KeyO') { e.preventDefault(); toggleOrient(); }
    else if (e.code === 'KeyW') { e.preventDefault(); swapPanes(); }
  });

  /* ---------- Нативный сплит Chrome (если API доступен) ---------- */
  const btnNative = document.getElementById('split-native');
  if (btnNative && window.GridNativeSplit && window.GridNativeSplit.isSupported()) {
    btnNative.hidden = false;
    btnNative.addEventListener('click', async () => {
      const a = toUrl(urls.a);
      const b = toUrl(urls.b);
      if (!a || !b) { say('Выберите сайты в обеих панелях — тогда пара откроется нативно.'); return; }
      // Текущая вкладка (эта страница) станет левой и уйдёт на левый сайт,
      // правый откроется справа в нативном сплите
      const res = await window.GridNativeSplit.openPair(a, b);
      if (!res || !res.ok) say('Не удалось открыть нативный сплит — панели остаются как есть.');
    });
  }

  /* ---------- Два окна Chrome рядом (работает для любых сайтов) ---------- */
  document.getElementById('split-windows').addEventListener('click', () => {
    const a = toUrl(urls.a) || 'https://www.google.com';
    const b = toUrl(urls.b) || 'https://www.google.com';
    const L = screen.availLeft || 0;
    const T = screen.availTop || 0;
    const W = screen.availWidth;
    const H = screen.availHeight;
    const vertical = prefs.orient === 'vertical';
    const r = Math.min(0.85, Math.max(0.15, prefs.ratio));
    const geo = vertical
      ? [{ left: L, top: T, width: W, height: Math.round(H * r) }, { left: L, top: T + Math.round(H * r), width: W, height: H - Math.round(H * r) }]
      : [{ left: L, top: T, width: Math.round(W * r), height: H }, { left: L + Math.round(W * r), top: T, width: W - Math.round(W * r), height: H }];
    chrome.windows.create({ url: a, type: 'normal', ...geo[0] });
    chrome.windows.create({ url: b, type: 'normal', ...geo[1], focused: true });
  });

  /* ---------- Старт ---------- */
  function flattenTiles(state) {
    const out = [];
    const seen = new Set();
    (state.spaces || []).forEach((sp) => {
      (sp.items || []).forEach((it) => {
        if (it.type === 'link' && it.url) push(it);
        else if (it.type === 'folder') (it.children || []).forEach(c => { if (c.url) push(c); });
      });
    });
    function push(it) {
      if (seen.has(it.url)) return;
      seen.add(it.url);
      out.push({ title: it.title, url: it.url });
    }
    return out;
  }

  async function init() {
    try {
      const saved = await chrome.storage.local.get(PREF_KEY);
      if (saved && saved[PREF_KEY]) Object.assign(prefs, saved[PREF_KEY]);
    } catch { /* ignore */ }
    applyLayout();
    try {
      const state = await window.GridStore.loadState();
      tiles = flattenTiles(state);
      if (state && state.settings && state.settings.theme) {
        const th = state.settings.theme;
        if (th === 'light' || th === 'dark') document.documentElement.dataset.theme = th;
      }
    } catch { /* ignore */ }
    await ensureUnblock();
    renderPane('a');
    renderPane('b');
  }

  init();
})();
