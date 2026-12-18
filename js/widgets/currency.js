/* ==========================================================================
   GridTab v3.1 — Modular Widget: Currency & Crypto Rates + Scaled Sparkline
   ========================================================================== */

const FX_CACHE_KEY = 'gridtab_fx_cache_v3';
const FX_TTL_MS = 10 * 60 * 1000;

async function fetchRates() {
  try {
    const raw = localStorage.getItem(FX_CACHE_KEY);
    if (raw) {
      const c = JSON.parse(raw);
      if (Date.now() - c.ts < FX_TTL_MS) return c.data;
    }
  } catch { /* ignore */ }

  const result = { fiat: {}, crypto: {} };
  const [fiatRes, cryptoRes] = await Promise.allSettled([
    fetch('https://open.er-api.com/v6/latest/USD').then(r => r.json()),
    fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,toncoin,solana&vs_currencies=usd&include_24hr_change=true').then(r => r.json())
  ]);

  if (fiatRes.status === 'fulfilled' && fiatRes.value && fiatRes.value.rates) {
    result.fiat = fiatRes.value.rates;
  }
  if (cryptoRes.status === 'fulfilled' && cryptoRes.value) {
    result.crypto = cryptoRes.value;
  }

  try { localStorage.setItem(FX_CACHE_KEY, JSON.stringify({ ts: Date.now(), data: result })); } catch { /* ignore */ }
  return result;
}

function formatCryptoPrice(price) {
  const n = Number(price);
  if (!Number.isFinite(n)) return '—';
  const digits = n >= 1000 ? 0 : (n >= 10 ? 2 : 4);
  return '$' + n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function makeSparkSvg(changePct) {
  const up = changePct >= 0;
  const color = up ? '#22c55e' : '#ef4444';
  const mag = Math.min(1, Math.abs(changePct) / 6);
  const dy = 2 + mag * 5.5;
  const mid = 9;
  const pts = up
    ? `0,${(mid + dy).toFixed(1)} 10,${(mid + dy * 0.45).toFixed(1)} 20,${(mid + dy * 0.7).toFixed(1)} 30,${(mid - dy * 0.25).toFixed(1)} 40,${(mid - dy * 0.1).toFixed(1)} 50,${(mid - dy).toFixed(1)}`
    : `0,${(mid - dy).toFixed(1)} 10,${(mid - dy * 0.4).toFixed(1)} 20,${(mid - dy * 0.65).toFixed(1)} 30,${(mid + dy * 0.3).toFixed(1)} 40,${(mid + dy * 0.15).toFixed(1)} 50,${(mid + dy).toFixed(1)}`;
  return `<svg width="44" height="16" viewBox="0 0 50 18" fill="none"><polyline points="${pts}" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

export function render(item) {
  const pairsRaw = (item.data && item.data.pairs) || 'USD/RUB, USD/GEL, BTC, ETH';
  const pairs = String(pairsRaw).split(',').map(s => s.trim().toUpperCase()).filter(Boolean).slice(0, 4);

  const wrap = document.createElement('div');
  wrap.className = 'widget-fx';

  const head = document.createElement('div');
  head.className = 'widget-notes-head';
  head.textContent = '💱 Курсы';

  const list = document.createElement('div');
  list.className = 'fx-list';
  list.textContent = 'Загрузка...';

  wrap.append(head, list);

  const cryptoMap = { BTC: 'bitcoin', ETH: 'ethereum', TON: 'toncoin', SOL: 'solana' };

  setTimeout(() => {
    fetchRates().then((data) => {
      if (!wrap.isConnected) return;
      list.innerHTML = '';
      pairs.forEach((p) => {
        const row = document.createElement('div');
        row.className = 'fx-row';
        const lbl = document.createElement('span');
        lbl.className = 'fx-pair';
        lbl.textContent = p;

        const val = document.createElement('strong');
        val.className = 'fx-val';

        const chg = document.createElement('span');
        chg.className = 'fx-chg';

        if (cryptoMap[p] && data.crypto[cryptoMap[p]]) {
          const c = data.crypto[cryptoMap[p]];
          val.textContent = formatCryptoPrice(c.usd);
          const pct = Number(c.usd_24h_change || 0);
          chg.textContent = (pct >= 0 ? '+' : '') + pct.toFixed(1) + '%';
          chg.classList.add(pct >= 0 ? 'up' : 'down');
          const spark = document.createElement('span');
          spark.innerHTML = makeSparkSvg(pct);
          row.append(lbl, spark, val, chg);
        } else if (p.includes('/') && data.fiat) {
          const [base, quote] = p.split('/');
          const rBase = base === 'USD' ? 1 : data.fiat[base];
          const rQuote = quote === 'USD' ? 1 : data.fiat[quote];
          if (rBase && rQuote) {
            const rate = rQuote / rBase;
            val.textContent = rate >= 10 ? rate.toFixed(2) : rate.toFixed(3);
          } else {
            val.textContent = '—';
          }
          row.append(lbl, val);
        } else {
          val.textContent = '—';
          row.append(lbl, val);
        }
        list.appendChild(row);
      });
    }).catch(() => {
      if (wrap.isConnected) list.textContent = 'Нет сети';
    });
  }, 60);

  return wrap;
}
