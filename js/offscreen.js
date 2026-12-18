/* ==========================================================================
   GridTab v3.1 — Offscreen Audio Engine (White/Pink/Rain Noise + Web Radio)
   ========================================================================== */

(function () {
  'use strict';

  const radioEl = document.getElementById('radio-player');
  let audioCtx = null;
  let noiseNode = null;
  let gainNode = null;
  let filterNode = null;

  const currentState = {
    playing: false,
    mode: 'rain', // 'rain' | 'white' | 'brown' | 'radio'
    volume: 0.4,
    radioUrl: ''
  };

  function clampVol(v, fallback) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(0, Math.min(1, n));
  }

  function stopNoise() {
    if (noiseNode) {
      try { noiseNode.stop(); noiseNode.disconnect(); } catch { /* ignore */ }
      noiseNode = null;
    }
    if (filterNode) {
      try { filterNode.disconnect(); } catch { /* ignore */ }
      filterNode = null;
    }
    if (gainNode) {
      try { gainNode.disconnect(); } catch { /* ignore */ }
      gainNode = null;
    }
  }

  function stopAll() {
    stopNoise();
    radioEl.pause();
    radioEl.removeAttribute('src');
    radioEl.load();
    currentState.playing = false;
  }

  function startNoise(mode, volume) {
    stopAll();
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const bufferSize = audioCtx.sampleRate * 3;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);

    if (mode === 'white') {
      for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * 0.45;
    } else if (mode === 'brown') {
      let last = 0;
      for (let i = 0; i < bufferSize; i++) {
        const w = Math.random() * 2 - 1;
        data[i] = (last + 0.02 * w) / 1.02;
        last = data[i];
        data[i] *= 2.5;
      }
    } else {
      // Rain (pink-filtered noise with subtle softness)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.06;
        b6 = w * 0.115926;
      }
    }

    noiseNode = audioCtx.createBufferSource();
    noiseNode.buffer = buffer;
    noiseNode.loop = true;

    filterNode = audioCtx.createBiquadFilter();
    filterNode.type = mode === 'rain' ? 'lowpass' : 'allpass';
    filterNode.frequency.value = mode === 'rain' ? 1400 : 20000;

    gainNode = audioCtx.createGain();
    gainNode.gain.value = clampVol(volume, 0.4);

    noiseNode.connect(filterNode);
    filterNode.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    noiseNode.start();
    currentState.playing = true;
  }

  async function startRadio(url, volume) {
    stopAll();
    if (!url || !/^https?:\/\//i.test(url)) return false;
    radioEl.src = url;
    radioEl.volume = clampVol(volume, 0.4);
    try {
      await radioEl.play();
      currentState.playing = true;
      return true;
    } catch {
      currentState.playing = false;
      return false;
    }
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || msg.target !== 'offscreen') return;

    if (msg.action === 'play') {
      currentState.mode = msg.mode || 'rain';
      currentState.volume = clampVol(msg.volume, currentState.volume);
      currentState.radioUrl = msg.radioUrl || '';
      if (currentState.mode === 'radio') {
        startRadio(currentState.radioUrl, currentState.volume).then((ok) => {
          sendResponse({ ok, state: { ...currentState } });
        });
        return true;
      }
      startNoise(currentState.mode, currentState.volume);
      sendResponse({ ok: true, state: { ...currentState } });
      return true;
    }

    if (msg.action === 'stop') {
      stopAll();
      sendResponse({ ok: true, state: { ...currentState } });
    } else if (msg.action === 'volume') {
      currentState.volume = clampVol(msg.volume, currentState.volume);
      if (gainNode) gainNode.gain.value = currentState.volume;
      radioEl.volume = currentState.volume;
      sendResponse({ ok: true, state: { ...currentState } });
    } else if (msg.action === 'status') {
      sendResponse({ ok: true, state: { ...currentState } });
    }
    return true;
  });
})();
