/* ==========================================================================
   GridTab v3.3 — Unified Google OAuth 2.0 Manager (Tasks & Calendar)
   Supports 3 real auth flows without forcing manual manifest.json edits:
   1. chrome.identity.getAuthToken (if manifest.json oauth2.client_id is configured)
   2. chrome.identity.launchWebAuthFlow (OAuth Web Client ID saved in UI — works in all Chromium browsers!)
   3. Direct Access Token (quick OAuth Playground paste for instant testing)
   ========================================================================== */

(function () {
  'use strict';

  const AUTH_STORAGE_KEY = 'gridtab_google_auth_v1';
  const SCOPES = [
    'https://www.googleapis.com/auth/tasks',
    'https://www.googleapis.com/auth/calendar.readonly'
  ].join(' ');

  function hasChromeIdentity() {
    return typeof chrome !== 'undefined' && Boolean(chrome.identity);
  }

  function hasManifestClientId() {
    try {
      const mf = chrome.runtime && chrome.runtime.getManifest ? chrome.runtime.getManifest() : null;
      const cid = mf && mf.oauth2 && mf.oauth2.client_id;
      return Boolean(cid && !String(cid).includes('YOUR_CLIENT_ID') && String(cid).includes('.apps.googleusercontent.com'));
    } catch {
      return false;
    }
  }

  function getExtensionId() {
    try {
      return (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) || 'lddnhcagepblppbhnlijflcgjobonlhk';
    } catch {
      return 'lddnhcagepblppbhnlijflcgjobonlhk';
    }
  }

  function getRedirectUri() {
    try {
      if (hasChromeIdentity() && typeof chrome.identity.getRedirectURL === 'function') {
        return chrome.identity.getRedirectURL();
      }
    } catch { /* ignore */ }
    return `https://${getExtensionId()}.chromiumapp.org/`;
  }

  function loadAuthData() {
    return new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get([AUTH_STORAGE_KEY], (res) => {
          resolve((res && res[AUTH_STORAGE_KEY]) || {});
        });
      } else {
        try {
          resolve(JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) || '{}'));
        } catch {
          resolve({});
        }
      }
    });
  }

  function saveAuthData(patch) {
    return new Promise(async (resolve) => {
      const prev = await loadAuthData();
      const next = { ...prev, ...patch };
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ [AUTH_STORAGE_KEY]: next }, () => resolve(next));
      } else {
        try { localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
        resolve(next);
      }
    });
  }

  function getTokenViaChromeIdentity(interactive) {
    return new Promise((resolve, reject) => {
      if (!hasChromeIdentity() || typeof chrome.identity.getAuthToken !== 'function') {
        reject(new Error('chrome.identity.getAuthToken недоступен'));
        return;
      }
      chrome.identity.getAuthToken({ interactive: Boolean(interactive) }, (token) => {
        if (chrome.runtime.lastError || !token) {
          reject(new Error((chrome.runtime.lastError && chrome.runtime.lastError.message) || 'Не удалось получить токен Chrome'));
        } else {
          resolve(token);
        }
      });
    });
  }

  function launchOAuthWebFlow(clientId, interactive) {
    return new Promise((resolve, reject) => {
      if (!hasChromeIdentity() || typeof chrome.identity.launchWebAuthFlow !== 'function') {
        reject(new Error('chrome.identity.launchWebAuthFlow недоступен в этом браузере'));
        return;
      }
      const redirectUri = getRedirectUri();
      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.searchParams.set('client_id', clientId.trim());
      authUrl.searchParams.set('response_type', 'token');
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('scope', SCOPES);
      authUrl.searchParams.set('include_granted_scopes', 'true');
      authUrl.searchParams.set('prompt', interactive ? 'consent select_account' : 'none');

      chrome.identity.launchWebAuthFlow(
        { url: authUrl.toString(), interactive: Boolean(interactive) },
        async (responseUrl) => {
          if (chrome.runtime.lastError || !responseUrl) {
            reject(new Error((chrome.runtime.lastError && chrome.runtime.lastError.message) || 'Вход через Google отменён'));
            return;
          }
          try {
            const hashPart = responseUrl.includes('#') ? responseUrl.split('#')[1] : '';
            const params = new URLSearchParams(hashPart);
            const accessToken = params.get('access_token');
            const expiresIn = Number(params.get('expires_in') || 3500);
            if (!accessToken) {
              const err = params.get('error_description') || params.get('error') || 'Google не вернул access_token';
              reject(new Error(err));
              return;
            }
            const expiresAt = Date.now() + Math.max(60, expiresIn - 60) * 1000;
            await saveAuthData({ accessToken, expiresAt, method: 'webflow' });
            resolve(accessToken);
          } catch (err) {
            reject(err);
          }
        }
      );
    });
  }

  async function getToken(interactive) {
    const data = await loadAuthData();

    if (data.accessToken && (!data.expiresAt || Date.now() < data.expiresAt)) {
      return data.accessToken;
    }

    if (hasManifestClientId()) {
      return getTokenViaChromeIdentity(interactive);
    }

    if (data.clientId && data.clientId.trim()) {
      try {
        return await launchOAuthWebFlow(data.clientId, false);
      } catch {
        if (interactive) {
          return launchOAuthWebFlow(data.clientId, true);
        }
        throw new Error('Сессия Google истекла — нажмите «Войти»');
      }
    }

    throw new Error('NEED_SETUP');
  }

  async function invalidateToken(token) {
    const data = await loadAuthData();
    if (data.accessToken && (!token || data.accessToken === token)) {
      await saveAuthData({ accessToken: '', expiresAt: 0 });
    }
    if (token && hasChromeIdentity() && typeof chrome.identity.removeCachedAuthToken === 'function') {
      await new Promise((resolve) => chrome.identity.removeCachedAuthToken({ token }, () => resolve()));
    }
  }

  async function saveConfig({ clientId, manualToken }) {
    const patch = {};
    if (typeof clientId === 'string') {
      patch.clientId = clientId.trim();
    }
    if (typeof manualToken === 'string' && manualToken.trim()) {
      patch.accessToken = manualToken.trim().replace(/^Bearer\s+/i, '');
      patch.expiresAt = Date.now() + 55 * 60 * 1000;
      patch.method = 'manual';
    }
    return saveAuthData(patch);
  }

  async function signOut() {
    const data = await loadAuthData();
    if (data.accessToken) {
      await invalidateToken(data.accessToken);
    }
    await saveAuthData({ accessToken: '', expiresAt: 0, method: '' });
  }

  async function getAuthStatus() {
    const data = await loadAuthData();
    const manifestReady = hasManifestClientId();
    const uiClientId = String(data.clientId || '').trim();
    const hasValidToken = Boolean(data.accessToken && (!data.expiresAt || Date.now() < data.expiresAt));
    return {
      connected: hasValidToken,
      configured: manifestReady || Boolean(uiClientId) || hasValidToken,
      manifestReady,
      clientId: uiClientId,
      method: manifestReady ? 'manifest' : (data.method || (uiClientId ? 'webflow' : 'none')),
      extId: getExtensionId(),
      redirectUri: getRedirectUri(),
      expiresAt: data.expiresAt || 0
    };
  }

  async function authFetch(url, options, interactive = false, retry = true) {
    const token = await getToken(interactive);
    const res = await fetch(url, {
      ...(options || {}),
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...((options && options.headers) || {})
      }
    });
    if (res.status === 401 && retry) {
      await invalidateToken(token);
      return authFetch(url, options, interactive, false);
    }
    if (!res.ok) {
      const err = new Error(`Google API ${res.status}`);
      err.status = res.status;
      throw err;
    }
    if (res.status === 204) return null;
    const ct = res.headers.get('content-type') || '';
    return ct.includes('application/json') ? res.json() : null;
  }

  window.GridGoogleAuth = {
    AUTH_STORAGE_KEY,
    SCOPES,
    getExtensionId,
    getRedirectUri,
    hasManifestClientId,
    getAuthStatus,
    saveConfig,
    getToken,
    invalidateToken,
    signOut,
    authFetch
  };
})();
