/* ==========================================================================
   GridTab v3.8 — Виджет Spotify (официальный встроенный плеер), продуманный:
   - несколько пресетов (data.spotifyPresets [{title,url}]), активный — data.spotifyUrl
   - чипсы переключения, добавление/удаление пресетов в режиме редактирования
   - панель: открыть в Spotify, копировать ссылку, сменить ссылку,
     тема плеера тёмная/светлая (data.spotifyTheme 0/1), компактный вид
   - обычный текст вместо ссылки -> «Найти в Spotify»
   Без авторизации: залогинены в Spotify в браузере — играет полностью,
   иначе 30-секундные превью. Обратная совместимость: старый data.spotifyUrl.
   ========================================================================== */

const TYPES = ['track', 'album', 'playlist', 'artist', 'episode', 'show'];
const TYPE_LABEL = { track: 'Трек', album: 'Альбом', playlist: 'Плейлист', artist: 'Исполнитель', episode: 'Эпизод', show: 'Подкаст' };

export function parseSpotify(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  let m = s.match(/^spotify:(track|album|playlist|artist|episode|show):([A-Za-z0-9]+)/i);
  if (m) return { type: m[1].toLowerCase(), id: m[2] };
  try {
    const u = new URL(s);
    if (!/(^|\.)spotify\.com$/i.test(u.hostname)) return null;
    m = u.pathname.match(/\/(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]+)/i);
    if (m && TYPES.includes(m[1].toLowerCase())) return { type: m[1].toLowerCase(), id: m[2] };
  } catch { /* not a URL */ }
  return null;
}

function canonical(parsed) {
  return 'https://open.spotify.com/' + parsed.type + '/' + parsed.id;
}

export function render(item, onUpdateData, helpers) {
  const data = item.data || (item.data = {});
  if (!Array.isArray(data.spotifyPresets)) data.spotifyPresets = [];
  data.spotifyPresets = data.spotifyPresets
    .filter(p => p && parseSpotify(p.url))
    .map(p => ({ title: String(p.title || TYPE_LABEL[parseSpotify(p.url).type] || 'Spotify').slice(0, 40), url: canonical(parseSpotify(p.url)) }));
  if (data.spotifyTheme !== 0 && data.spotifyTheme !== 1) data.spotifyTheme = 0;
  // Миграция: старый одиночный spotifyUrl становится первым пресетом
  const activeParsed = parseSpotify(data.spotifyUrl);
  if (activeParsed) {
    data.spotifyUrl = canonical(activeParsed);
    if (!data.spotifyPresets.some(p => p.url === data.spotifyUrl)) {
      data.spotifyPresets.unshift({ title: TYPE_LABEL[activeParsed.type] || 'Spotify', url: data.spotifyUrl });
    }
  } else if (data.spotifyPresets.length) {
    data.spotifyUrl = data.spotifyPresets[0].url;
  }

  let editing = false;
  let compact = Boolean(data.spotifyCompact);

  const wrap = document.createElement('div');
  wrap.className = 'widget-spotify';

  function toast(msg) {
    if (helpers && typeof helpers.onToast === 'function') helpers.onToast(msg);
  }
  function save() {
    data.spotifyCompact = compact;
    if (typeof onUpdateData === 'function') onUpdateData(item);
  }
  function stop(el) {
    ['pointerdown', 'mousedown', 'click', 'keydown'].forEach(ev =>
      el.addEventListener(ev, e => e.stopPropagation()));
  }
  function mkBtn(text, title, cls) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'spotify-ctl' + (cls ? ' ' + cls : '');
    b.textContent = text;
    if (title) b.title = title;
    stop(b);
    return b;
  }

  function setActive(url) {
    data.spotifyUrl = url;
    save();
    paint();
  }

  /* ---------- Пустое состояние / ввод ссылки ---------- */
  function paintSetup(errorText, prefill) {
    wrap.innerHTML = '';
    wrap.classList.add('is-empty');
    wrap.classList.remove('is-compact');
    const ico = document.createElement('div');
    ico.className = 'spotify-ico';
    ico.textContent = '♫';
    const box = document.createElement('div');
    box.className = 'spotify-setup';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'spotify-input';
    input.placeholder = 'Ссылка Spotify или название…';
    input.autocomplete = 'off';
    input.value = prefill || '';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wt-mini-btn primary';
    btn.textContent = 'OK';
    const searchBtn = document.createElement('button');
    searchBtn.type = 'button';
    searchBtn.className = 'wt-mini-btn spotify-search-btn';
    searchBtn.textContent = 'Найти в Spotify';
    searchBtn.hidden = true;
    const hint = document.createElement('div');
    hint.className = 'spotify-hint';
    hint.textContent = errorText || 'Трек, плейлист, альбом, подкаст — «Поделиться → ссылка»';
    if (errorText) hint.classList.add('err');
    const row = document.createElement('div');
    row.className = 'spotify-row';
    row.append(input, btn);
    box.append(row, searchBtn, hint);
    wrap.append(ico, box);
    [input, btn, searchBtn].forEach(stop);

    const syncSearchBtn = () => {
      const v = input.value.trim();
      searchBtn.hidden = !(v && !parseSpotify(v) && !/^https?:\/\//i.test(v));
    };
    input.addEventListener('input', syncSearchBtn);
    syncSearchBtn();

    const submit = () => {
      const parsed = parseSpotify(input.value);
      if (!parsed) {
        if (input.value.trim() && !/^https?:\/\//i.test(input.value.trim())) {
          paintSetup('Это не ссылка. Нажмите «Найти в Spotify» — или вставьте ссылку.', input.value);
        } else {
          paintSetup('Не похоже на ссылку Spotify', input.value);
        }
        return;
      }
      const url = canonical(parsed);
      if (!data.spotifyPresets.some(p => p.url === url)) {
        data.spotifyPresets.push({ title: TYPE_LABEL[parsed.type] || 'Spotify', url });
      }
      editing = false;
      setActive(url);
    };
    btn.addEventListener('click', submit);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    searchBtn.addEventListener('click', () => {
      const q = input.value.trim();
      if (q) window.open('https://open.spotify.com/search/' + encodeURIComponent(q), '_blank', 'noopener');
    });
  }

  /* ---------- Плеер + пресеты + панель управления ---------- */
  function paint() {
    const parsed = parseSpotify(data.spotifyUrl);
    if (!parsed) { paintSetup(); return; }
    wrap.classList.remove('is-empty');
    wrap.classList.toggle('is-compact', compact);
    wrap.innerHTML = '';

    // Чипсы пресетов
    const chips = document.createElement('div');
    chips.className = 'spotify-chips';
    data.spotifyPresets.forEach((preset, idx) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'spotify-chip' + (preset.url === data.spotifyUrl ? ' active' : '');
      chip.textContent = preset.title;
      chip.title = preset.title + '\n' + preset.url;
      stop(chip);
      chip.addEventListener('click', () => { if (preset.url !== data.spotifyUrl) setActive(preset.url); });
      chips.appendChild(chip);
      if (editing) {
        const del = mkBtn('×', 'Удалить пресет «' + preset.title + '»', 'spotify-chip-del');
        del.addEventListener('click', () => {
          data.spotifyPresets.splice(idx, 1);
          if (data.spotifyUrl === preset.url) {
            data.spotifyUrl = data.spotifyPresets.length ? data.spotifyPresets[0].url : '';
          }
          save();
          paint();
        });
        chips.appendChild(del);
      }
    });
    const addChip = document.createElement('button');
    addChip.type = 'button';
    addChip.className = 'spotify-chip spotify-chip-add';
    addChip.textContent = '+';
    addChip.title = 'Добавить пресет по ссылке';
    stop(addChip);
    addChip.addEventListener('click', () => { editing = true; paint(); });
    chips.appendChild(addChip);
    wrap.appendChild(chips);

    // Режим редактирования: добавить пресет (название + ссылка) / сменить активную
    if (editing) {
      const form = document.createElement('div');
      form.className = 'spotify-edit';
      const titleInput = document.createElement('input');
      titleInput.type = 'text';
      titleInput.className = 'spotify-input spotify-title-input';
      titleInput.placeholder = 'Название';
      titleInput.maxLength = 40;
      titleInput.autocomplete = 'off';
      const urlInput = document.createElement('input');
      urlInput.type = 'text';
      urlInput.className = 'spotify-input';
      urlInput.placeholder = 'Ссылка Spotify…';
      urlInput.autocomplete = 'off';
      const okBtn = mkBtn('Добавить', 'Добавить пресет и включить его', 'primary');
      const cancelBtn = mkBtn('Отмена', 'Закрыть редактирование');
      const searchBtn = mkBtn('Найти в Spotify', 'Открыть поиск Spotify по введённому тексту');
      searchBtn.hidden = true;
      const r1 = document.createElement('div');
      r1.className = 'spotify-row';
      r1.append(titleInput, urlInput);
      const r2 = document.createElement('div');
      r2.className = 'spotify-row';
      r2.append(okBtn, cancelBtn, searchBtn);
      form.append(r1, r2);
      [titleInput, urlInput].forEach(stop);
      urlInput.addEventListener('input', () => {
        const v = urlInput.value.trim();
        searchBtn.hidden = !(v && !parseSpotify(v) && !/^https?:\/\//i.test(v));
      });
      const submit = () => {
        const p = parseSpotify(urlInput.value);
        if (!p) { toast('Не похоже на ссылку Spotify'); urlInput.focus(); return; }
        const url = canonical(p);
        const title = titleInput.value.trim() || TYPE_LABEL[p.type] || 'Spotify';
        const existing = data.spotifyPresets.find(x => x.url === url);
        if (existing) existing.title = title;
        else data.spotifyPresets.push({ title, url });
        editing = false;
        setActive(url);
      };
      okBtn.addEventListener('click', submit);
      urlInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
      titleInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') urlInput.focus(); });
      cancelBtn.addEventListener('click', () => { editing = false; paint(); });
      searchBtn.addEventListener('click', () => {
        const q = (urlInput.value.trim() || titleInput.value.trim());
        if (q) window.open('https://open.spotify.com/search/' + encodeURIComponent(q), '_blank', 'noopener');
      });
      wrap.appendChild(form);
    }

    const frame = document.createElement('iframe');
    frame.className = 'spotify-frame';
    frame.src = 'https://open.spotify.com/embed/' + parsed.type + '/' + parsed.id +
      '?utm_source=generator&theme=' + data.spotifyTheme;
    frame.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
    frame.loading = 'lazy';
    frame.title = 'Spotify';
    frame.setAttribute('frameborder', '0');
    wrap.appendChild(frame);

    // Панель управления снизу
    const bar = document.createElement('div');
    bar.className = 'spotify-bar';
    const openBtn = mkBtn('Spotify ↗', 'Открыть в Spotify');
    openBtn.addEventListener('click', () => window.open(data.spotifyUrl, '_blank', 'noopener'));
    const copyBtn = mkBtn('Копировать', 'Копировать ссылку');
    copyBtn.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(data.spotifyUrl); toast('Ссылка Spotify скопирована'); }
      catch { toast('Не удалось скопировать ссылку'); }
    });
    const themeBtn = mkBtn(data.spotifyTheme === 0 ? 'Светлая тема' : 'Тёмная тема', 'Тема плеера Spotify');
    themeBtn.addEventListener('click', () => {
      data.spotifyTheme = data.spotifyTheme === 0 ? 1 : 0;
      save();
      paint();
    });
    const compactBtn = mkBtn(compact ? 'Обычный вид' : 'Компактно', 'Компактный / обычный вид виджета');
    compactBtn.addEventListener('click', () => { compact = !compact; save(); paint(); });
    const editBtn = mkBtn(editing ? 'Готово' : 'Пресеты…', 'Добавить / удалить пресеты, сменить ссылку');
    editBtn.addEventListener('click', () => { editing = !editing; paint(); });
    bar.append(openBtn, copyBtn, themeBtn, compactBtn, editBtn);
    wrap.appendChild(bar);
  }

  paint();
  return wrap;
}
