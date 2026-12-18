/* ==========================================================================
   GridTab v3.6 — Modular Widget: Система (свободная оперативная память)
   Использует chrome.system.memory (разрешение "system.memory", без предупреждений).
   ========================================================================== */

function gb(bytes) {
  const v = bytes / 1024 / 1024 / 1024;
  return v >= 10 ? v.toFixed(0) : v.toFixed(1);
}

export function render(item) {
  const wrap = document.createElement('div');
  wrap.className = 'widget-sysinfo';

  const head = document.createElement('div');
  head.className = 'sys-head';
  const label = document.createElement('span');
  label.className = 'sys-label';
  label.textContent = 'Свободно ОЗУ';
  const pct = document.createElement('span');
  pct.className = 'sys-pct';
  head.append(label, pct);

  const main = document.createElement('div');
  main.className = 'sys-main';
  const free = document.createElement('strong');
  free.className = 'sys-free';
  free.textContent = '—';
  const total = document.createElement('span');
  total.className = 'sys-total';
  main.append(free, total);

  const bar = document.createElement('div');
  bar.className = 'sys-bar';
  const fill = document.createElement('span');
  bar.appendChild(fill);

  wrap.append(head, main, bar);

  function paint(info) {
    const cap = info.capacity;
    const avail = info.availableCapacity;
    const usedPct = Math.round(((cap - avail) / cap) * 100);
    free.textContent = `${gb(avail)} ГБ`;
    total.textContent = `из ${gb(cap)} ГБ`;
    pct.textContent = `${usedPct}%`;
    fill.style.width = `${usedPct}%`;
    wrap.classList.toggle('warn', usedPct >= 80 && usedPct < 92);
    wrap.classList.toggle('crit', usedPct >= 92);
  }

  function tick() {
    if (typeof chrome === 'undefined' || !chrome.system || !chrome.system.memory) {
      free.textContent = 'нет доступа';
      total.textContent = 'нужно разрешение system.memory';
      return;
    }
    chrome.system.memory.getInfo((info) => {
      if (chrome.runtime && chrome.runtime.lastError) return;
      if (info && info.capacity) paint(info);
    });
  }

  tick();
  const timer = setInterval(() => {
    if (!wrap.isConnected) { clearInterval(timer); return; }
    if (!document.hidden) tick();
  }, 3000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && wrap.isConnected) tick(); });

  return wrap;
}
