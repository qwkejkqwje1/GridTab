/* Связь с Muninn: всё шифруется здесь ключом виджета, сервер видит только шифротекст. */
(function () {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const get = async k => (await chrome.storage.local.get(k))[k];
  const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const aes = raw => crypto.subtle.importKey('raw', bytes(raw), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const params = (iv, aad) => ({ name: 'AES-GCM', iv, additionalData: enc.encode(aad), tagLength: 128 });

  async function request(cfg, path, init = {}) {
    const r = await fetch(cfg.url + path, { ...init, cache: 'no-store', headers: { Authorization: 'Bearer ' + cfg.token, 'Content-Type': 'application/json' } });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data.message || 'Ошибка ' + r.status), { status: r.status });
    return data;
  }

  async function flush() {
    const cfg = await get('muninnCfg');
    if (!cfg) return;
    await navigator.locks.request('muninn-outbox', async () => {
      for (;;) {
        const queue = (await get('muninnQueue')) || [];
        if (!queue.length) return;
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const cipher = new Uint8Array(await crypto.subtle.encrypt(params(iv, 'muninn-widget-inbox-v1'), await aes(cfg.key), enc.encode(JSON.stringify(queue[0]))));
        const out = new Uint8Array(12 + cipher.length);
        out.set(iv); out.set(cipher, 12);
        await request(cfg, '/api/v1/inbox', { method: 'POST', body: JSON.stringify({ title: 'Виджет', body: 'MUNINN-WIDGET-V1:' + b64(out) }) });
        const rest = (await get('muninnQueue')) || [];
        await chrome.storage.local.set({ muninnQueue: rest.filter(c => c.commandId !== queue[0].commandId) });
      }
    });
  }

  self.Muninn = {
    config: () => get('muninnCfg'),
    flush,
    async send(command) {
      const queue = (await get('muninnQueue')) || [];
      queue.push({ commandId: crypto.randomUUID(), ...command });
      await chrome.storage.local.set({ muninnQueue: queue });
      await flush();
    },
    async tasks() {
      const cfg = await get('muninnCfg');
      const feed = await request(cfg, '/api/v1/widget/tasks');
      const data = bytes(feed.payload);
      const plain = await crypto.subtle.decrypt(params(data.slice(0, 12), 'muninn-widget-feed-v1'), await aes(cfg.key), data.slice(12));
      return JSON.parse(dec.decode(plain)).tasks;
    }
  };
})();
