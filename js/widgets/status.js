/* ==========================================================================
   GridTab v3.1 — Modular Widget: Services & Local Ports Healthcheck Monitor
   ========================================================================== */

function safeHttpUrl(raw) {
  const s = String(raw || '').trim();
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(s)) return '';
  return 'http://' + s;
}

export function render(item) {
  const rawTargets = (item.data && item.data.targets) || 'Localhost|http://localhost:9090\nGitHub|https://github.com';
  const targets = String(rawTargets)
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
    .slice(0, 5)
    .map((line) => {
      const [name, rawUrl] = line.includes('|') ? line.split('|') : [line.replace(/^https?:\/\//, ''), line];
      return { name: name.trim(), url: safeHttpUrl(rawUrl || line) };
    })
    .filter(t => Boolean(t.url));

  const wrap = document.createElement('div');
  wrap.className = 'widget-status';

  const head = document.createElement('div');
  head.className = 'widget-notes-head';
  const ttl = document.createElement('span');
  ttl.textContent = '🟢 Статус сервисов';
  const refreshBtn = document.createElement('button');
  refreshBtn.type = 'button';
  refreshBtn.className = 'wt-mini-btn';
  refreshBtn.textContent = '↻';
  refreshBtn.addEventListener('pointerdown', e => e.stopPropagation());
  refreshBtn.addEventListener('click', (e) => { e.stopPropagation(); checkAll(); });
  head.append(ttl, refreshBtn);

  const list = document.createElement('div');
  list.className = 'status-list';
  wrap.append(head, list);

  function checkAll() {
    list.innerHTML = '';
    targets.forEach((t) => {
      const row = document.createElement('a');
      row.className = 'status-row';
      row.href = t.url;
      row.target = '_blank';
      row.rel = 'noopener';
      row.addEventListener('pointerdown', e => e.stopPropagation());

      const dot = document.createElement('span');
      dot.className = 'status-dot';
      const name = document.createElement('span');
      name.className = 'status-name';
      name.textContent = t.name;
      const msEl = document.createElement('span');
      msEl.className = 'status-ms';
      msEl.textContent = '...';

      row.append(dot, name, msEl);
      list.appendChild(row);

      const t0 = performance.now();
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3500);
      fetch(t.url, { mode: 'no-cors', cache: 'no-store', signal: ctrl.signal })
        .then(() => {
          clearTimeout(timer);
          const ms = Math.round(performance.now() - t0);
          dot.classList.add(ms > 1000 ? 'slow' : 'ok');
          msEl.textContent = ms + ' мс';
        })
        .catch(() => {
          clearTimeout(timer);
          dot.classList.add('down');
          msEl.textContent = 'offline';
        });
    });
  }

  setTimeout(checkAll, 80);
  return wrap;
}
