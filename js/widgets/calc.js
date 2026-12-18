/* ==========================================================================
   GridTab v3.0 — Modular Widget: Quick Calculator & Unit/Currency Converter
   ========================================================================== */

function safeMath(expr) {
  const clean = String(expr || '').replace(/,/g, '.').replace(/\s+/g, '');
  if (!clean || !/^[0-9.+\-*/^%()]+$/.test(clean)) return null;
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

const LENGTH_M = { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, ft: 0.3048, in: 0.0254 };
const MASS_KG = { kg: 1, g: 0.001, lb: 0.453592, oz: 0.0283495 };

function evalInput(raw) {
  const s = String(raw || '').trim();
  if (!s) return 'Введите: 25*4 или 10 km to mi';

  const m = s.match(/^(-?\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)\s+(?:to|in|в)\s+([a-zA-Z]+)$/i);
  if (m) {
    const val = Number(m[1].replace(',', '.'));
    const from = m[2].toLowerCase();
    const to = m[3].toLowerCase();
    if (from === 'c' && to === 'f') return `${((val * 9) / 5 + 32).toFixed(1)} °F`;
    if (from === 'f' && to === 'c') return `${(((val - 32) * 5) / 9).toFixed(1)} °C`;
    if (LENGTH_M[from] && LENGTH_M[to]) return `${((val * LENGTH_M[from]) / LENGTH_M[to]).toFixed(3)} ${to}`;
    if (MASS_KG[from] && MASS_KG[to]) return `${((val * MASS_KG[from]) / MASS_KG[to]).toFixed(3)} ${to}`;
    // Конвертация валют из кэша виджета курсов
    try {
      const fxRaw = localStorage.getItem('gridtab_fx_cache_v3');
      if (fxRaw) {
        const rates = JSON.parse(fxRaw).data.fiat || {};
        const rFrom = from.toUpperCase() === 'USD' ? 1 : rates[from.toUpperCase()];
        const rTo = to.toUpperCase() === 'USD' ? 1 : rates[to.toUpperCase()];
        if (rFrom && rTo) return `${((val / rFrom) * rTo).toFixed(2)} ${to.toUpperCase()}`;
      }
    } catch { /* ignore */ }
  }

  const res = safeMath(s);
  return res !== null ? `= ${res}` : '—';
}

export function render(_item, _onUpdate, helpers) {
  const wrap = document.createElement('div');
  wrap.className = 'widget-calc';

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'wt-add-input';
  input.placeholder = '125*4, 10 km to mi, 25 c to f';

  const out = document.createElement('div');
  out.className = 'calc-output';
  out.textContent = '= 0';
  out.title = 'Клик — скопировать результат';

  [input, out].forEach(el => {
    el.addEventListener('pointerdown', e => e.stopPropagation());
    el.addEventListener('click', e => e.stopPropagation());
  });

  input.addEventListener('input', () => {
    out.textContent = evalInput(input.value);
  });

  out.addEventListener('click', () => {
    const clean = out.textContent.replace(/^=\s*/, '');
    if (clean && clean !== '—') {
      navigator.clipboard.writeText(clean).then(() => {
        if (helpers && helpers.onToast) helpers.onToast(`Скопировано: ${clean}`);
      }).catch(() => {});
    }
  });

  wrap.append(input, out);
  return wrap;
}
