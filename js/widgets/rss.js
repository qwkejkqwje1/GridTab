/* GridTab — RSS / Atom & GitHub Releases widget (v3.8.1)
   Заголовок + описание + категория + картинка + относительное время,
   кнопка обновления в обход кэша, пометка непрочитанных. */

const FEED_CACHE_PREFIX = 'gridtab_feed_w_';
const FEED_SEEN_PREFIX = 'gridtab_feed_seen_';
const FEED_TTL_MS = 15 * 60 * 1000;
const MAX_ITEMS = 30;

function safeHttpUrl(url) {
  const s = String(url || '').trim();
  return /^https?:\/\//i.test(s) ? s : '#';
}

function relTime(raw) {
  if (!raw) return '';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return '';
  const min = Math.floor((Date.now() - dt.getTime()) / 60000);
  if (min < 1) return 'только что';
  if (min < 60) return min + ' мин назад';
  const h = Math.floor(min / 60);
  if (h < 24) return h + ' ч назад';
  const d = Math.floor(h / 24);
  if (d < 7) return d + ' дн назад';
  return dt.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
}

async function fetchFeedItems(source, force) {
  const key = FEED_CACHE_PREFIX + source;
  if (!force) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const c = JSON.parse(raw);
        if (Date.now() - c.ts < FEED_TTL_MS) return c.items;
      }
    } catch (e) { /* ignore */ }
  }
  let items = [];
  if (/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(source)) {
    const res = await fetch('https://api.github.com/repos/' + source + '/releases?per_page=15');
    if (!res.ok) throw new Error('GitHub API: HTTP ' + res.status);
    const json = await res.json();
    items = (json || []).map(function (r) {
      return {
        title: r.tag_name + (r.name && r.name !== r.tag_name ? ' · ' + r.name : ''),
        url: safeHttpUrl(r.html_url),
        date: r.published_at || '',
        desc: String(r.body || '').replace(/\s+/g, ' ').trim().slice(0, 220),
        category: 'Релизы',
        image: ''
      };
    });
  } else {
    const xml = window.GridWidgets && window.GridWidgets.fetchTextViaBg
      ? await window.GridWidgets.fetchTextViaBg(source)
      : await fetch(source).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        });
    const doc = new DOMParser().parseFromString(xml, 'text/xml');
    if (doc.querySelector('parsererror')) throw new Error('Фид не разобрался (не XML?)');
    const nodes = Array.from(doc.querySelectorAll('item, entry')).slice(0, MAX_ITEMS);
    items = nodes.map(function (n) {
      const titleEl = n.querySelector('title');
      const linkEl = n.querySelector('link');
      const dEl = n.querySelector('pubDate, published, updated');
      const descEl = n.querySelector('description, summary');
      const catEl = n.querySelector('category');
      const encEl = n.querySelector('enclosure');
      let image = encEl ? (encEl.getAttribute('url') || '') : '';
      if (!image) {
        const media = n.getElementsByTagName('media:thumbnail')[0] || n.getElementsByTagName('media:content')[0];
        if (media) image = media.getAttribute('url') || '';
      }
      return {
        title: (titleEl && titleEl.textContent.trim()) || 'Без заголовка',
        url: safeHttpUrl(linkEl && (linkEl.getAttribute('href') || linkEl.textContent.trim())),
        date: dEl ? dEl.textContent.trim() : '',
        desc: descEl ? descEl.textContent.replace(/\s+/g, ' ').trim().slice(0, 260) : '',
        category: catEl ? catEl.textContent.trim() : '',
        image: /^https?:\/\//i.test(image) ? image : ''
      };
    });
  }
  try { localStorage.setItem(key, JSON.stringify({ ts: Date.now(), items: items })); } catch (e) { /* ignore */ }
  return items;
}

export function render(item) {
  const source = (item.data && item.data.feedUrl) || 'microsoft/vscode';
  const seenKey = FEED_SEEN_PREFIX + source;
  let lastSeen = 0;
  try { lastSeen = Number(localStorage.getItem(seenKey) || 0); } catch (e) { /* ignore */ }

  const wrap = document.createElement('div');
  wrap.className = 'widget-rss';
  const head = document.createElement('div');
  head.className = 'widget-notes-head rss-head';
  const headTitle = document.createElement('span');
  headTitle.textContent = '📰 ' + (item.title || source);
  const refreshBtn = document.createElement('button');
  refreshBtn.type = 'button';
  refreshBtn.className = 'rss-refresh';
  refreshBtn.textContent = '↻';
  refreshBtn.title = 'Обновить ленту сейчас (в обход кэша)';
  head.append(headTitle, refreshBtn);
  const list = document.createElement('div');
  list.className = 'rss-list';
  list.textContent = 'Загрузка ленты...';
  wrap.append(head, list);

  function draw(entries) {
    list.innerHTML = '';
    if (!entries.length) { list.textContent = 'Нет записей'; return; }
    let newest = 0;
    entries.forEach(function (en) {
      const ts = Date.parse(en.date) || 0;
      if (ts > newest) newest = ts;
      const a = document.createElement('a');
      a.className = 'rss-row rss-row-rich' + (lastSeen && ts > lastSeen ? ' rss-unread' : '');
      a.href = safeHttpUrl(en.url);
      a.target = '_blank';
      a.rel = 'noopener';
      a.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      if (en.image) {
        const img = document.createElement('img');
        img.className = 'rss-thumb';
        img.src = en.image;
        img.alt = '';
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', function () { img.remove(); });
        a.appendChild(img);
      }
      const body = document.createElement('span');
      body.className = 'rss-body';
      const t = document.createElement('span');
      t.className = 'rss-title rss-title-rich';
      t.textContent = en.title;
      body.appendChild(t);
      if (en.desc) {
        const d = document.createElement('span');
        d.className = 'rss-desc';
        d.textContent = en.desc;
        body.appendChild(d);
      }
      const meta = document.createElement('span');
      meta.className = 'rss-meta';
      meta.textContent = [en.category, relTime(en.date)].filter(Boolean).join(' · ');
      if (meta.textContent) body.appendChild(meta);
      a.appendChild(body);
      list.appendChild(a);
    });
    if (newest) {
      try { localStorage.setItem(seenKey, String(newest)); } catch (e) { /* ignore */ }
    }
  }

  function load(force) {
    refreshBtn.disabled = true;
    refreshBtn.classList.add('rss-spinning');
    if (force) list.textContent = 'Обновляю...';
    fetchFeedItems(source, force)
      .then(function (entries) { if (wrap.isConnected) draw(entries); })
      .catch(function (err) {
        if (!wrap.isConnected) return;
        list.innerHTML = '';
        const msg = document.createElement('div');
        msg.className = 'rss-error';
        msg.textContent = 'Не удалось загрузить фид: ' + ((err && err.message) || err) +
          '. Проверь адрес и интернет; для чужих доменов расширению нужно разрешение на сайт (запрашивается при сохранении виджета).';
        list.appendChild(msg);
      })
      .finally(function () {
        refreshBtn.disabled = false;
        refreshBtn.classList.remove('rss-spinning');
      });
  }

  refreshBtn.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  refreshBtn.addEventListener('click', function (e) { e.stopPropagation(); load(true); });
  setTimeout(function () { load(false); }, 100);
  return wrap;
}
