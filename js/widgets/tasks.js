/* ==========================================================================
   GridTab v3.3 — Modular Widget: Tasks + GTA: San Andreas Wanted Stars (1–6)
                  + Multiple Lists + Real 2-Way Google Tasks Sync + Inline Setup
   ========================================================================== */

const GTASKS_CACHE_KEY = 'gridtab_gtasks_cache_v3';
const MAX_STARS = 6;
const STAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.2l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.1l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.2z"/></svg>';

const WANTED_TITLES = [
  'Без звёзд (обычная)',
  '★☆☆☆☆☆ — 1 звезда (Лёгкая)',
  '★★☆☆☆☆ — 2 звезды (Средняя)',
  '★★★☆☆☆ — 3 звезды (Повышенная)',
  '★★★★☆☆ — 4 звезды (Сложная)',
  '★★★★★☆ — 5 звёзд (Опасная)',
  '★★★★★★ — 6 звёзд (MAX WANTED!)'
];

function parseStarsFromNotes(notes) {
  const txt = String(notes || '');
  const tag = txt.match(/\[stars:([0-6])\]/i);
  if (tag) return Math.max(0, Math.min(MAX_STARS, Number(tag[1]) || 0));
  const starSymbols = txt.match(/[★⭐]/g);
  if (starSymbols && starSymbols.length) return Math.min(MAX_STARS, starSymbols.length);
  return 0;
}

function updateStarsInNotes(notes, stars) {
  const s = Math.max(0, Math.min(MAX_STARS, Number(stars) || 0));
  const cleaned = String(notes || '')
    .replace(/\n?[★☆⭐]{1,6}\s*\[stars:[0-6]\]/gi, '')
    .replace(/\n?\[stars:[0-6]\]/gi, '')
    .trim();
  if (s === 0) return cleaned;
  const visual = '★'.repeat(s) + '☆'.repeat(MAX_STARS - s);
  const stamp = `${visual} [stars:${s}]`;
  return cleaned ? `${cleaned}\n${stamp}` : stamp;
}

async function gTasksFetch(path, options, interactive = false) {
  if (!window.GridGoogleAuth) throw new Error('Модуль Google Auth не загружен');
  return window.GridGoogleAuth.authFetch(`https://tasks.googleapis.com/tasks/v1${path}`, options, interactive);
}

function ensureLists(data) {
  if (!Array.isArray(data.lists) || !data.lists.length) {
    const legacy = Array.isArray(data.tasks) ? data.tasks : [];
    data.lists = [{
      id: 'lst_default',
      title: 'Мой список',
      tasks: legacy.map(t => ({
        id: t.id || ('tk_' + Math.random().toString(36).slice(2, 8)),
        text: String(t.text || ''),
        done: Boolean(t.done),
        stars: Math.max(0, Math.min(MAX_STARS, Number(t.stars) || 0))
      }))
    }];
  }
  if (!data.activeListId || !data.lists.some(l => l.id === data.activeListId)) {
    data.activeListId = data.lists[0].id;
  }
  if (typeof data.scratchpad !== 'string') data.scratchpad = '';
  if (!data.activeTab) data.activeTab = 'tasks';
  if (typeof data.sortByStars !== 'boolean') data.sortByStars = false;
}

function buildGtaStars(currentStars, onPick, compact) {
  const stars = Math.max(0, Math.min(MAX_STARS, Number(currentStars) || 0));
  const bar = document.createElement('div');
  bar.className = `gta-stars level-${stars}` + (compact ? ' compact' : '');
  bar.title = WANTED_TITLES[stars];

  const btns = [];
  for (let i = 1; i <= MAX_STARS; i++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'gta-star' + (i <= stars ? ' filled' : '');
    b.innerHTML = STAR_SVG;
    b.title = WANTED_TITLES[i] + (i === stars ? ' (клик — сбросить)' : '');
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('mouseenter', () => {
      btns.forEach((btn, idx) => btn.classList.toggle('preview', idx < i));
    });
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = (i === stars) ? 0 : i;
      onPick(next);
    });
    btns.push(b);
    bar.appendChild(b);
  }
  bar.addEventListener('mouseleave', () => {
    btns.forEach((btn) => btn.classList.remove('preview'));
  });
  return bar;
}

export function render(item, onUpdateData, helpers) {
  if (!item.data) item.data = {};
  ensureLists(item.data);

  let gConnected = false;
  let gLists = [];
  let gSelectedList = item.data.gListId || '@default';
  let gTasks = [];
  let draftStars = 0;
  let showInlineSetup = false;

  const toast = (msg) => { if (helpers && helpers.onToast) helpers.onToast(msg); };

  function getActiveLocalList() {
    ensureLists(item.data);
    return item.data.lists.find(l => l.id === item.data.activeListId) || item.data.lists[0];
  }

  function saveGoogleCache() {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({
        [GTASKS_CACHE_KEY]: { listId: gSelectedList, lists: gLists, tasks: gTasks }
      });
    }
  }

  const wrap = document.createElement('div');
  wrap.className = 'widget-tasks';

  const tabsBar = document.createElement('div');
  tabsBar.className = 'wt-tabs';

  const tabGroup = document.createElement('div');
  tabGroup.className = 'wt-tab-group';

  const btnLocal = document.createElement('button');
  btnLocal.type = 'button';
  btnLocal.className = 'wt-tab';
  btnLocal.textContent = 'Задачи';

  const btnGoogle = document.createElement('button');
  btnGoogle.type = 'button';
  btnGoogle.className = 'wt-tab';
  btnGoogle.innerHTML = 'G.Tasks <span class="wt-g-dot" hidden></span>';
  const gDotEl = btnGoogle.querySelector('.wt-g-dot');

  const btnPad = document.createElement('button');
  btnPad.type = 'button';
  btnPad.className = 'wt-tab';
  btnPad.textContent = 'Черновик';

  const rightTools = document.createElement('div');
  rightTools.className = 'wt-right-tools';

  const btnSort = document.createElement('button');
  btnSort.type = 'button';
  btnSort.className = 'wt-tool-btn';
  btnSort.textContent = '★↓';
  btnSort.title = 'Сортировать по уровню звёзд GTA SA';

  const btnClearDone = document.createElement('button');
  btnClearDone.type = 'button';
  btnClearDone.className = 'wt-tool-btn';
  btnClearDone.textContent = '✓×';
  btnClearDone.title = 'Очистить выполненные задачи';

  const countBadge = document.createElement('span');
  countBadge.className = 'wt-count';

  tabGroup.append(btnLocal, btnGoogle, btnPad);
  rightTools.append(btnSort, btnClearDone, countBadge);
  tabsBar.append(tabGroup, rightTools);

  const tasksPanel = document.createElement('div');
  tasksPanel.className = 'wt-panel';

  const listBar = document.createElement('div');
  listBar.className = 'wt-gbar';

  const listSel = document.createElement('select');
  listSel.className = 'wt-select';
  listSel.title = 'Выбрать список задач';

  const btnNewList = document.createElement('button');
  btnNewList.type = 'button';
  btnNewList.className = 'wt-mini-btn';
  btnNewList.textContent = '+';
  btnNewList.title = 'Создать новый список задач';

  const btnSyncPush = document.createElement('button');
  btnSyncPush.type = 'button';
  btnSyncPush.className = 'wt-mini-btn';
  btnSyncPush.textContent = '☁↑';
  btnSyncPush.title = 'Отправить этот список (со звёздами) в Google Tasks';

  const btnGoogleAuth = document.createElement('button');
  btnGoogleAuth.type = 'button';
  btnGoogleAuth.className = 'wt-mini-btn';
  btnGoogleAuth.textContent = '↻';
  btnGoogleAuth.title = 'Синхронизировать Google Tasks';

  const btnGoogleCfg = document.createElement('button');
  btnGoogleCfg.type = 'button';
  btnGoogleCfg.className = 'wt-mini-btn';
  btnGoogleCfg.textContent = '⚙';
  btnGoogleCfg.title = 'Настройка подключения Google Tasks';

  listBar.append(listSel, btnNewList, btnSyncPush, btnGoogleAuth, btnGoogleCfg);

  const listEl = document.createElement('div');
  listEl.className = 'wt-list';

  const addForm = document.createElement('form');
  addForm.className = 'wt-add-form-wrap';

  const inputRow = document.createElement('div');
  inputRow.className = 'wt-add-form';
  const addInput = document.createElement('input');
  addInput.className = 'wt-add-input';
  addInput.type = 'text';
  addInput.placeholder = '+ новая задача...';
  const addSubmitBtn = document.createElement('button');
  addSubmitBtn.type = 'submit';
  addSubmitBtn.className = 'wt-mini-btn primary';
  addSubmitBtn.textContent = '+';
  addSubmitBtn.title = 'Добавить задачу';
  inputRow.append(addInput, addSubmitBtn);

  const composerStarsHost = document.createElement('div');
  composerStarsHost.className = 'wt-composer-stars';
  function paintComposerStars() {
    composerStarsHost.innerHTML = '';
    const lbl = document.createElement('span');
    lbl.className = 'wt-stars-lbl';
    lbl.textContent = draftStars > 0 ? `Сложность ${draftStars}/6:` : 'Звёзды:';
    const bar = buildGtaStars(draftStars, (n) => {
      draftStars = n;
      paintComposerStars();
    }, true);
    composerStarsHost.append(lbl, bar);
  }
  paintComposerStars();

  addForm.append(inputRow, composerStarsHost);
  tasksPanel.append(listBar, listEl, addForm);

  const padArea = document.createElement('textarea');
  padArea.className = 'widget-notes-area';
  padArea.placeholder = 'Временный блокнот: ссылка, код, заметка...';
  padArea.value = item.data.scratchpad;

  [
    btnLocal, btnGoogle, btnPad, btnSort, btnClearDone,
    listSel, btnNewList, btnSyncPush, btnGoogleAuth, btnGoogleCfg,
    listEl, addInput, addSubmitBtn, composerStarsHost, padArea
  ].forEach((el) => {
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => e.stopPropagation());
  });
  [addInput, padArea].forEach((el) => {
    el.addEventListener('keydown', (e) => e.stopPropagation());
  });

  function updateConnectedIndicator() {
    if (gDotEl) gDotEl.hidden = !gConnected;
    btnGoogleAuth.textContent = gConnected ? '↻' : 'Войти';
    btnGoogleAuth.classList.toggle('primary', !gConnected);
  }

  function sortEntries(entries, getStars, isDone) {
    if (!item.data.sortByStars) return entries;
    return [...entries].sort((a, b) => {
      const da = isDone(a) ? 1 : 0;
      const db = isDone(b) ? 1 : 0;
      if (da !== db) return da - db;
      return getStars(b) - getStars(a);
    });
  }

  function populateListSelect() {
    listSel.innerHTML = '';
    if (item.data.activeTab === 'gtasks') {
      if (!gLists.length) {
        const opt = document.createElement('option');
        opt.value = '@default';
        opt.textContent = 'Google Tasks (основной)';
        listSel.appendChild(opt);
      } else {
        gLists.forEach((l) => {
          const opt = document.createElement('option');
          opt.value = l.id;
          opt.textContent = l.title;
          if (l.id === gSelectedList) opt.selected = true;
          listSel.appendChild(opt);
        });
      }
    } else {
      ensureLists(item.data);
      item.data.lists.forEach((l) => {
        const opt = document.createElement('option');
        opt.value = l.id;
        opt.textContent = l.title;
        if (l.id === item.data.activeListId) opt.selected = true;
        listSel.appendChild(opt);
      });
    }
  }

  async function renderGoogleSetupCard() {
    listEl.innerHTML = '';
    const status = window.GridGoogleAuth ? await window.GridGoogleAuth.getAuthStatus() : null;
    const redirectUri = (status && status.redirectUri) || 'https://lddnhcagepblppbhnlijflcgjobonlhk.chromiumapp.org/';

    const card = document.createElement('div');
    card.className = 'wt-gsetup';

    const head = document.createElement('div');
    head.className = 'wt-gsetup-head';
    head.textContent = 'Подключение Google Tasks (без правки manifest.json)';

    const uriRow = document.createElement('div');
    uriRow.className = 'wt-gsetup-uri';
    const uriCode = document.createElement('code');
    uriCode.textContent = redirectUri;
    uriCode.title = 'Redirect URI для Web Application OAuth Client ID';
    const btnCopyUri = document.createElement('button');
    btnCopyUri.type = 'button';
    btnCopyUri.className = 'wt-mini-btn';
    btnCopyUri.textContent = 'Копир.';
    btnCopyUri.addEventListener('click', () => {
      navigator.clipboard.writeText(redirectUri).then(() => toast('Redirect URI скопирован!')).catch(() => {});
    });
    uriRow.append(uriCode, btnCopyUri);

    const cidInput = document.createElement('input');
    cidInput.type = 'text';
    cidInput.className = 'wt-add-input';
    cidInput.placeholder = 'OAuth Client ID (…apps.googleusercontent.com)';
    cidInput.value = (status && status.clientId) || '';
    cidInput.addEventListener('keydown', e => e.stopPropagation());

    const actRow = document.createElement('div');
    actRow.className = 'wt-gsetup-actions';

    const btnConnect = document.createElement('button');
    btnConnect.type = 'button';
    btnConnect.className = 'wt-mini-btn primary';
    btnConnect.textContent = 'Сохранить и войти';
    btnConnect.addEventListener('click', async () => {
      const cid = cidInput.value.trim();
      if (cid) {
        await window.GridGoogleAuth.saveConfig({ clientId: cid });
      }
      showInlineSetup = false;
      syncGoogleTasks(true);
    });

    const btnOpenWeb = document.createElement('a');
    btnOpenWeb.className = 'wt-mini-btn wt-link-btn';
    btnOpenWeb.href = 'https://tasks.google.com/';
    btnOpenWeb.target = '_blank';
    btnOpenWeb.rel = 'noopener';
    btnOpenWeb.textContent = 'Web ↗';
    btnOpenWeb.title = 'Открыть Google Tasks в новой вкладке';

    const btnConsole = document.createElement('a');
    btnConsole.className = 'wt-mini-btn wt-link-btn';
    btnConsole.href = 'https://console.cloud.google.com/apis/credentials';
    btnConsole.target = '_blank';
    btnConsole.rel = 'noopener';
    btnConsole.textContent = 'Cloud ↗';
    btnConsole.title = 'Открыть Google Cloud Credentials (тип: Web application)';

    actRow.append(btnConnect, btnConsole, btnOpenWeb);

    const tokenDetails = document.createElement('details');
    tokenDetails.className = 'wt-gsetup-details';
    const tokenSum = document.createElement('summary');
    tokenSum.textContent = 'Быстрый вход по Access Token (ya29...)';
    const tokenRow = document.createElement('div');
    tokenRow.className = 'wt-gsetup-actions';
    const tokInput = document.createElement('input');
    tokInput.type = 'password';
    tokInput.className = 'wt-add-input';
    tokInput.placeholder = 'ya29.a0...';
    tokInput.addEventListener('keydown', e => e.stopPropagation());
    const btnApplyTok = document.createElement('button');
    btnApplyTok.type = 'button';
    btnApplyTok.className = 'wt-mini-btn';
    btnApplyTok.textContent = 'OK';
    btnApplyTok.addEventListener('click', async () => {
      const tok = tokInput.value.trim();
      if (!tok) return;
      await window.GridGoogleAuth.saveConfig({ manualToken: tok });
      showInlineSetup = false;
      syncGoogleTasks(false);
    });
    tokenRow.append(tokInput, btnApplyTok);
    tokenDetails.append(tokenSum, tokenRow);

    if (gConnected) {
      const btnLogout = document.createElement('button');
      btnLogout.type = 'button';
      btnLogout.className = 'wt-mini-btn';
      btnLogout.textContent = 'Выйти из Google';
      btnLogout.addEventListener('click', async () => {
        await window.GridGoogleAuth.signOut();
        gConnected = false;
        gTasks = [];
        gLists = [];
        updateConnectedIndicator();
        toast('Вы вышли из Google Tasks');
        renderGoogleSetupCard();
      });
      actRow.appendChild(btnLogout);
    }

    card.append(head, uriRow, cidInput, actRow, tokenDetails);
    listEl.appendChild(card);
  }

  function buildTaskRow(opts) {
    const { text, done, stars, onToggle, onRename, onChangeStars, onDelete } = opts;
    const clampedStars = Math.max(0, Math.min(MAX_STARS, Number(stars) || 0));

    const row = document.createElement('div');
    row.className = 'wt-row wt-task-card' +
      (done ? ' done' : '') +
      (clampedStars >= 5 && !done ? ` wanted-${clampedStars}` : '');

    const mainLine = document.createElement('div');
    mainLine.className = 'wt-task-main';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = Boolean(done);
    cb.addEventListener('change', () => onToggle(cb.checked));

    const span = document.createElement('span');
    span.className = 'wt-task-text';
    span.textContent = text || '(без названия)';
    span.title = (text || '') + ' (двойной клик — редактировать)';
    span.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      if (!onRename) return;
      const edit = document.createElement('input');
      edit.type = 'text';
      edit.className = 'wt-inline-edit';
      edit.value = text || '';
      edit.addEventListener('pointerdown', ev => ev.stopPropagation());
      edit.addEventListener('keydown', (ev) => {
        ev.stopPropagation();
        if (ev.key === 'Enter') {
          ev.preventDefault();
          const next = edit.value.trim();
          if (next && next !== text) onRename(next);
          else edit.replaceWith(span);
        } else if (ev.key === 'Escape') {
          edit.replaceWith(span);
        }
      });
      edit.addEventListener('blur', () => {
        const next = edit.value.trim();
        if (next && next !== text) onRename(next);
        else if (edit.isConnected) edit.replaceWith(span);
      });
      span.replaceWith(edit);
      edit.focus();
      edit.select();
    });

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'wt-del';
    del.textContent = '×';
    del.title = 'Удалить задачу';
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      onDelete();
    });

    mainLine.append(cb, span, del);

    const starsLine = document.createElement('div');
    starsLine.className = 'wt-task-stars-line';
    const starsBar = buildGtaStars(clampedStars, onChangeStars, true);
    starsLine.appendChild(starsBar);
    if (clampedStars > 0) {
      const lvl = document.createElement('span');
      lvl.className = `wt-wanted-badge lvl-${clampedStars}`;
      lvl.textContent = `${clampedStars}★`;
      starsLine.appendChild(lvl);
    }

    row.append(mainLine, starsLine);
    return row;
  }

  function renderLocalTasks() {
    populateListSelect();
    const activeList = getActiveLocalList();
    listEl.innerHTML = '';

    const activeCount = activeList.tasks.filter(t => !t.done).length;
    countBadge.textContent = activeCount > 0 ? String(activeCount) : '';

    if (!activeList.tasks.length) {
      const empty = document.createElement('div');
      empty.className = 'wt-empty';
      empty.textContent = 'Список пуст. Добавьте задачу ниже и выставьте звёзды сложности (1–6 ★).';
      listEl.appendChild(empty);
      return;
    }

    const ordered = sortEntries(activeList.tasks, t => Number(t.stars) || 0, t => Boolean(t.done));
    ordered.forEach((tk) => {
      const row = buildTaskRow({
        text: tk.text,
        done: tk.done,
        stars: tk.stars || 0,
        onToggle: (checked) => {
          tk.done = checked;
          onUpdateData(item);
          renderLocalTasks();
        },
        onRename: (nextText) => {
          tk.text = nextText;
          onUpdateData(item);
          renderLocalTasks();
        },
        onChangeStars: (nextStars) => {
          tk.stars = nextStars;
          onUpdateData(item);
          renderLocalTasks();
        },
        onDelete: () => {
          activeList.tasks = activeList.tasks.filter(t => t.id !== tk.id);
          onUpdateData(item);
          renderLocalTasks();
        }
      });
      listEl.appendChild(row);
    });
  }

  function renderGoogleTasks() {
    populateListSelect();
    updateConnectedIndicator();
    listEl.innerHTML = '';

    const activeCount = gTasks.filter(t => t.status !== 'completed').length;
    countBadge.textContent = activeCount > 0 ? String(activeCount) : '';

    if (showInlineSetup || (!gConnected && !gTasks.length)) {
      renderGoogleSetupCard();
      return;
    }

    if (!gTasks.length) {
      const empty = document.createElement('div');
      empty.className = 'wt-empty';
      empty.textContent = 'В этом списке Google Tasks пока нет задач. Добавьте задачу ниже!';
      listEl.appendChild(empty);
      return;
    }

    const ordered = sortEntries(
      gTasks,
      t => parseStarsFromNotes(t.notes),
      t => t.status === 'completed'
    );

    ordered.forEach((tk) => {
      const isDone = tk.status === 'completed';
      const stars = parseStarsFromNotes(tk.notes);
      const row = buildTaskRow({
        text: tk.title,
        done: isDone,
        stars,
        onToggle: (checked) => {
          tk.status = checked ? 'completed' : 'needsAction';
          saveGoogleCache();
          renderGoogleTasks();
          if (gConnected && !String(tk.id).startsWith('tmp_')) {
            gTasksFetch(`/lists/${encodeURIComponent(gSelectedList)}/tasks/${encodeURIComponent(tk.id)}`, {
              method: 'PATCH',
              body: JSON.stringify({ status: tk.status })
            }).catch(() => toast('Не удалось обновить статус в Google Tasks'));
          }
        },
        onRename: (nextTitle) => {
          tk.title = nextTitle;
          saveGoogleCache();
          renderGoogleTasks();
          if (gConnected && !String(tk.id).startsWith('tmp_')) {
            gTasksFetch(`/lists/${encodeURIComponent(gSelectedList)}/tasks/${encodeURIComponent(tk.id)}`, {
              method: 'PATCH',
              body: JSON.stringify({ title: nextTitle })
            }).catch(() => toast('Не удалось переименовать задачу в Google Tasks'));
          }
        },
        onChangeStars: (nextStars) => {
          tk.notes = updateStarsInNotes(tk.notes, nextStars);
          saveGoogleCache();
          renderGoogleTasks();
          if (gConnected && !String(tk.id).startsWith('tmp_')) {
            gTasksFetch(`/lists/${encodeURIComponent(gSelectedList)}/tasks/${encodeURIComponent(tk.id)}`, {
              method: 'PATCH',
              body: JSON.stringify({ notes: tk.notes })
            }).catch(() => toast('Не удалось сохранить звёзды в Google Tasks'));
          }
        },
        onDelete: () => {
          const prev = [...gTasks];
          gTasks = gTasks.filter(t => t.id !== tk.id);
          saveGoogleCache();
          renderGoogleTasks();
          if (gConnected && !String(tk.id).startsWith('tmp_')) {
            gTasksFetch(`/lists/${encodeURIComponent(gSelectedList)}/tasks/${encodeURIComponent(tk.id)}`, {
              method: 'DELETE'
            }).catch(() => {
              gTasks = prev;
              saveGoogleCache();
              renderGoogleTasks();
              toast('Ошибка удаления из Google Tasks');
            });
          }
        }
      });
      listEl.appendChild(row);
    });
  }

  async function syncGoogleTasks(interactive) {
    try {
      const listsRes = await gTasksFetch('/users/@me/lists', null, interactive);
      gConnected = true;
      showInlineSetup = false;
      gLists = (listsRes && listsRes.items) || [];
      if (gLists.length && !gLists.some(l => l.id === gSelectedList)) {
        gSelectedList = gLists[0].id;
        item.data.gListId = gSelectedList;
        onUpdateData(item);
      }
      const tasksRes = await gTasksFetch(
        `/lists/${encodeURIComponent(gSelectedList)}/tasks?showCompleted=true&showHidden=true&maxResults=40`,
        null,
        false
      );
      gTasks = (tasksRes && tasksRes.items) || [];
      saveGoogleCache();
      renderGoogleTasks();
      if (interactive) toast('Google Tasks синхронизирован!');
    } catch (err) {
      gConnected = false;
      if (err && err.message === 'NEED_SETUP') {
        showInlineSetup = true;
        if (interactive) toast('Вставьте OAuth Client ID (или токен) для входа в Google Tasks');
      } else if (interactive) {
        toast((err && err.message) || 'Ошибка подключения Google Tasks');
      }
      renderGoogleTasks();
    }
  }

  async function pushLocalListToGoogle() {
    const localList = getActiveLocalList();
    if (!localList.tasks.length) {
      toast('Локальный список пуст');
      return;
    }
    try {
      const listsRes = await gTasksFetch('/users/@me/lists', null, true);
      gConnected = true;
      gLists = (listsRes && listsRes.items) || [];
      let target = gLists.find(l => l.title.toLowerCase() === localList.title.toLowerCase());
      if (!target) {
        target = await gTasksFetch('/users/@me/lists', {
          method: 'POST',
          body: JSON.stringify({ title: localList.title })
        });
        if (target) gLists.push(target);
      }
      const listId = (target && target.id) || '@default';
      const existingRes = await gTasksFetch(`/lists/${encodeURIComponent(listId)}/tasks?showCompleted=true&maxResults=100`);
      const existingTitles = new Set(((existingRes && existingRes.items) || []).map(t => String(t.title || '').trim().toLowerCase()));

      let pushed = 0;
      for (const tk of [...localList.tasks].reverse()) {
        if (existingTitles.has(String(tk.text || '').trim().toLowerCase())) continue;
        await gTasksFetch(`/lists/${encodeURIComponent(listId)}/tasks`, {
          method: 'POST',
          body: JSON.stringify({
            title: tk.text,
            notes: updateStarsInNotes('', tk.stars || 0),
            status: tk.done ? 'completed' : 'needsAction'
          })
        });
        pushed++;
      }
      gSelectedList = listId;
      item.data.gListId = listId;
      item.data.activeTab = 'gtasks';
      onUpdateData(item);
      toast(pushed > 0
        ? `Отправлено в Google Tasks: ${pushed}`
        : `Все задачи из «${localList.title}» уже есть в Google Tasks`);
      syncTabs();
    } catch (err) {
      if (err && err.message === 'NEED_SETUP') {
        item.data.activeTab = 'gtasks';
        showInlineSetup = true;
        onUpdateData(item);
        syncTabs();
        toast('Сначала подключите Google Tasks во вкладке G.Tasks');
      } else {
        toast((err && err.message) || 'Ошибка отправки в Google Tasks');
      }
    }
  }

  function syncTabs() {
    const mode = item.data.activeTab || 'tasks';
    btnLocal.classList.toggle('active', mode === 'tasks');
    btnGoogle.classList.toggle('active', mode === 'gtasks');
    btnPad.classList.toggle('active', mode === 'scratchpad');
    btnSort.classList.toggle('active', Boolean(item.data.sortByStars));

    tasksPanel.style.display = mode === 'scratchpad' ? 'none' : 'flex';
    padArea.style.display = mode === 'scratchpad' ? 'block' : 'none';
    btnSort.hidden = mode === 'scratchpad';
    btnClearDone.hidden = mode === 'scratchpad';
    btnSyncPush.hidden = mode !== 'tasks';
    btnGoogleAuth.hidden = mode !== 'gtasks';
    btnGoogleCfg.hidden = mode !== 'gtasks';

    if (mode === 'tasks') {
      renderLocalTasks();
    } else if (mode === 'gtasks') {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local && !gTasks.length) {
        chrome.storage.local.get([GTASKS_CACHE_KEY], (res) => {
          const cached = res[GTASKS_CACHE_KEY];
          if (cached) {
            if (Array.isArray(cached.lists) && cached.lists.length) gLists = cached.lists;
            if (Array.isArray(cached.tasks)) gTasks = cached.tasks;
            if (cached.listId && !item.data.gListId) gSelectedList = cached.listId;
          }
          renderGoogleTasks();
        });
      }
      syncGoogleTasks(false);
    } else {
      countBadge.textContent = '';
    }
  }

  btnLocal.addEventListener('click', () => { item.data.activeTab = 'tasks'; showInlineSetup = false; onUpdateData(item); syncTabs(); });
  btnGoogle.addEventListener('click', () => { item.data.activeTab = 'gtasks'; onUpdateData(item); syncTabs(); });
  btnPad.addEventListener('click', () => { item.data.activeTab = 'scratchpad'; onUpdateData(item); syncTabs(); });

  btnSort.addEventListener('click', () => {
    item.data.sortByStars = !item.data.sortByStars;
    btnSort.classList.toggle('active', item.data.sortByStars);
    onUpdateData(item);
    if (item.data.activeTab === 'gtasks') renderGoogleTasks();
    else renderLocalTasks();
  });

  btnClearDone.addEventListener('click', async () => {
    if (item.data.activeTab === 'gtasks') {
      if (!gConnected) { syncGoogleTasks(true); return; }
      gTasks = gTasks.filter(t => t.status !== 'completed');
      saveGoogleCache();
      renderGoogleTasks();
      try {
        await gTasksFetch(`/lists/${encodeURIComponent(gSelectedList)}/clear`, { method: 'POST' });
        toast('Выполненные задачи очищены в Google Tasks');
      } catch {
        toast('Не удалось очистить в Google Tasks');
      }
      return;
    }
    const activeList = getActiveLocalList();
    const before = activeList.tasks.length;
    activeList.tasks = activeList.tasks.filter(t => !t.done);
    if (activeList.tasks.length !== before) {
      onUpdateData(item);
      renderLocalTasks();
      toast('Выполненные задачи очищены');
    }
  });

  btnGoogleAuth.addEventListener('click', () => syncGoogleTasks(true));
  btnGoogleCfg.addEventListener('click', () => {
    showInlineSetup = !showInlineSetup;
    renderGoogleTasks();
  });
  btnSyncPush.addEventListener('click', pushLocalListToGoogle);

  listSel.addEventListener('change', () => {
    if (item.data.activeTab === 'gtasks') {
      gSelectedList = listSel.value;
      item.data.gListId = gSelectedList;
      onUpdateData(item);
      syncGoogleTasks(false);
    } else {
      item.data.activeListId = listSel.value;
      onUpdateData(item);
      renderLocalTasks();
    }
  });

  btnNewList.addEventListener('click', async () => {
    const name = window.prompt('Название нового списка задач:');
    if (!name || !name.trim()) return;
    const clean = name.trim().slice(0, 36);

    if (item.data.activeTab === 'gtasks') {
      try {
        const created = await gTasksFetch('/users/@me/lists', {
          method: 'POST',
          body: JSON.stringify({ title: clean })
        }, true);
        if (created && created.id) {
          gConnected = true;
          gLists.push(created);
          gSelectedList = created.id;
          item.data.gListId = created.id;
          gTasks = [];
          onUpdateData(item);
          saveGoogleCache();
          renderGoogleTasks();
          toast(`Создан список «${clean}» в Google Tasks`);
        }
      } catch (err) {
        if (err && err.message === 'NEED_SETUP') { showInlineSetup = true; renderGoogleTasks(); }
        toast((err && err.message) || 'Не удалось создать список в Google Tasks');
      }
      return;
    }

    const newList = { id: window.GridStore.uid('lst'), title: clean, tasks: [] };
    item.data.lists.push(newList);
    item.data.activeListId = newList.id;
    onUpdateData(item);
    renderLocalTasks();
    toast(`Создан список «${clean}»`);
  });

  addForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = addInput.value.trim();
    if (!text) return;
    const stars = draftStars;
    addInput.value = '';
    draftStars = 0;
    paintComposerStars();

    if (item.data.activeTab === 'gtasks') {
      if (!gConnected) {
        syncGoogleTasks(true);
        return;
      }
      const notes = updateStarsInNotes('', stars);
      const temp = { id: 'tmp_' + Date.now(), title: text, notes, status: 'needsAction' };
      gTasks.unshift(temp);
      saveGoogleCache();
      renderGoogleTasks();
      gTasksFetch(`/lists/${encodeURIComponent(gSelectedList)}/tasks`, {
        method: 'POST',
        body: JSON.stringify({ title: text, notes })
      }).then((created) => {
        if (created && created.id) {
          temp.id = created.id;
          saveGoogleCache();
        }
      }).catch(() => toast('Ошибка добавления задачи в Google Tasks'));
      return;
    }

    const activeList = getActiveLocalList();
    activeList.tasks.unshift({
      id: window.GridStore.uid('tk'),
      text,
      done: false,
      stars
    });
    onUpdateData(item);
    renderLocalTasks();
  });

  padArea.addEventListener('input', () => {
    item.data.scratchpad = padArea.value;
    onUpdateData(item);
  });

  function onAuthStorageChange(changes, area) {
    if (!wrap.isConnected) {
      if (chrome.storage && chrome.storage.onChanged) {
        chrome.storage.onChanged.removeListener(onAuthStorageChange);
      }
      return;
    }
    if (area === 'local' && window.GridGoogleAuth && changes[window.GridGoogleAuth.AUTH_STORAGE_KEY]) {
      if (item.data.activeTab === 'gtasks') syncGoogleTasks(false);
    }
  }
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener(onAuthStorageChange);
  }

  wrap.append(tabsBar, tasksPanel, padArea);
  syncTabs();
  return wrap;
}
