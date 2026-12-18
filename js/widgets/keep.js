/* ==========================================================================
   GridTab v3.8 — Виджет Google Keep (быстрый захват заметки).
   Честно: официального API для личных аккаунтов Keep нет, мастер-токен
   (gpsoauth) мы НЕ используем. Поэтому: текст копируется в буфер, Keep
   открывается рядом (нативный сплит) или в новой вкладке — вставка Ctrl+V.
   Локальная история последних заметок хранится в item.data.keepNotes.
   ========================================================================== */

const KEEP_URL = 'https://keep.google.com/';
const MAX_NOTES = 20;

export function render(item, onUpdateData, helpers) {
  const data = item.data || (item.data = {});
  if (!Array.isArray(data.keepNotes)) data.keepNotes = [];
  if (typeof data.keepDraft !== 'string') data.keepDraft = '';

  const wrap = document.createElement('div');
  wrap.className = 'widget-keep';

  function toast(msg) {
    if (helpers && typeof helpers.onToast === 'function') helpers.onToast(msg);
  }
  function save() {
    if (typeof onUpdateData === 'function') onUpdateData(item);
  }
  function stop(el) {
    ['pointerdown', 'mousedown', 'click', 'keydown'].forEach(ev =>
      el.addEventListener(ev, e => e.stopPropagation()));
  }
  async function copyText(text) {
    const t = String(text || '');
    if (!t) return false;
    try {
      await navigator.clipboard.writeText(t);
      return true;
    } catch {
      // Фолбэк через временную textarea (clipboard API мог быть недоступен)
      try {
        const ta = document.createElement('textarea');
        ta.value = t;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        return true;
      } catch { return false; }
    }
  }

  const head = document.createElement('div');
  head.className = 'keep-head';
  const dot = document.createElement('span');
  dot.className = 'keep-dot';
  const ttl = document.createElement('span');
  ttl.className = 'keep-title';
  ttl.textContent = 'Google Keep';
  head.append(dot, ttl);

  const ta = document.createElement('textarea');
  ta.className = 'keep-area';
  ta.placeholder = 'Быстрая заметка…';
  ta.value = data.keepDraft;
  ta.addEventListener('input', () => {
    data.keepDraft = ta.value;
    save();
  });

  const row = document.createElement('div');
  row.className = 'keep-row';

  const btnSave = document.createElement('button');
  btnSave.type = 'button';
  btnSave.className = 'wt-mini-btn keep-btn-save';
  btnSave.textContent = 'Сохранить сюда';
  btnSave.title = 'Сохранить в локальную историю этого виджета';

  const btnKeep = document.createElement('button');
  btnKeep.type = 'button';
  btnKeep.className = 'wt-mini-btn';
  btnKeep.textContent = 'В Keep ↗';
  btnKeep.title = 'Скопировать текст и открыть keep.google.com в новой вкладке';

  const btnBeside = document.createElement('button');
  btnBeside.type = 'button';
  btnBeside.className = 'wt-mini-btn';
  btnBeside.textContent = 'Keep рядом ◧';
  btnBeside.title = 'Скопировать текст и открыть Keep справа в параллельном просмотре';

  row.append(btnSave, btnKeep, btnBeside);

  const hint = document.createElement('div');
  hint.className = 'keep-hint';
  hint.textContent = 'Текст копируется — вставьте в Keep (Ctrl+V). Прямой записи в личный Keep Google не даёт.';

  const list = document.createElement('div');
  list.className = 'keep-list';

  function fmtDate(ts) {
    try {
      const d = new Date(ts);
      const today = new Date();
      const sameDay = d.toDateString() === today.toDateString();
      const time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
      return sameDay ? time : d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }) + ' ' + time;
    } catch { return ''; }
  }

  function paintList() {
    list.innerHTML = '';
    const notes = data.keepNotes.slice(0, 5);
    if (!notes.length) {
      const empty = document.createElement('div');
      empty.className = 'keep-empty';
      empty.textContent = 'Локальная история пуста';
      list.appendChild(empty);
      return;
    }
    notes.forEach((note, idx) => {
      const r = document.createElement('div');
      r.className = 'keep-note';
      r.title = 'Нажмите, чтобы скопировать\n' + note.text;
      const txt = document.createElement('span');
      txt.className = 'keep-note-text';
      txt.textContent = note.text;
      const date = document.createElement('span');
      date.className = 'keep-note-date';
      date.textContent = fmtDate(note.ts);
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'keep-note-del';
      del.textContent = '×';
      del.title = 'Удалить из локальной истории';
      stop(del);
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        data.keepNotes.splice(idx, 1);
        save();
        paintList();
      });
      stop(r);
      r.addEventListener('click', async () => {
        if (await copyText(note.text)) toast('Заметка скопирована');
      });
      r.append(txt, date, del);
      list.appendChild(r);
    });
  }

  btnSave.addEventListener('click', () => {
    const text = ta.value.trim();
    if (!text) { toast('Сначала напишите заметку'); ta.focus(); return; }
    data.keepNotes.unshift({ text, ts: Date.now() });
    data.keepNotes = data.keepNotes.slice(0, MAX_NOTES);
    data.keepDraft = '';
    ta.value = '';
    save();
    paintList();
    toast('Сохранено в историю виджета');
  });

  btnKeep.addEventListener('click', async () => {
    const text = ta.value.trim();
    if (text) {
      const ok = await copyText(text);
      toast(ok ? 'Скопировано — вставьте в Keep (Ctrl+V)' : 'Не удалось скопировать, скопируйте вручную');
    }
    window.open(KEEP_URL, '_blank', 'noopener');
  });

  btnBeside.addEventListener('click', async () => {
    const text = ta.value.trim();
    if (text) {
      const ok = await copyText(text);
      toast(ok ? 'Скопировано — вставьте в Keep справа (Ctrl+V)' : 'Не удалось скопировать, скопируйте вручную');
    }
    if (window.GridNativeSplit && typeof window.GridNativeSplit.openWithCurrent === 'function') {
      window.GridNativeSplit.openWithCurrent(KEEP_URL, 'right');
    } else {
      window.open(KEEP_URL, '_blank', 'noopener');
    }
  });

  [ta, btnSave, btnKeep, btnBeside, list].forEach(stop);
  paintList();
  wrap.append(head, ta, row, hint, list);
  return wrap;
}
