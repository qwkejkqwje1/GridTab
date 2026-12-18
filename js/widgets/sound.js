/* ==========================================================================
   GridTab v3.0 — Modular Widget: Ambient Sound / Web Radio (MV3 Offscreen)
   ========================================================================== */

const MODES = [
  { id: 'rain', label: '🌧 Дождь' },
  { id: 'white', label: '〰 Белый' },
  { id: 'brown', label: '🌊 Глубокий' },
  { id: 'radio', label: '📻 Радио' }
];

export function render(item, onUpdateData) {
  const data = item.data || (item.data = {});
  let mode = data.soundMode || 'rain';
  let volume = typeof data.volume === 'number' ? data.volume : 0.4;
  const radioUrl = data.radioUrl || 'https://streams.ilovemusic.de/iloveradio17.mp3';
  let playing = false;

  const wrap = document.createElement('div');
  wrap.className = 'widget-sound';

  const top = document.createElement('div');
  top.className = 'sound-top';

  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.className = 'sound-play-btn';
  playBtn.textContent = '▶';

  const modeSel = document.createElement('select');
  modeSel.className = 'wt-select';
  MODES.forEach((m) => {
    const opt = document.createElement('option');
    opt.value = m.id;
    opt.textContent = m.label;
    if (m.id === mode) opt.selected = true;
    modeSel.appendChild(opt);
  });

  top.append(playBtn, modeSel);

  const volRow = document.createElement('div');
  volRow.className = 'sound-vol-row';
  const volIcon = document.createElement('span');
  volIcon.textContent = '🔊';
  const volSlider = document.createElement('input');
  volSlider.type = 'range';
  volSlider.min = '0';
  volSlider.max = '100';
  volSlider.value = String(Math.round(volume * 100));
  volRow.append(volIcon, volSlider);

  wrap.append(top, volRow);

  [playBtn, modeSel, volSlider].forEach(el => {
    el.addEventListener('pointerdown', e => e.stopPropagation());
    el.addEventListener('click', e => e.stopPropagation());
  });

  function sendAudio(payload) {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({ type: 'audio:cmd', payload }, (resp) => {
        if (resp && resp.state) {
          playing = Boolean(resp.state.playing);
          syncUI();
        }
      });
    }
  }

  function syncUI() {
    playBtn.textContent = playing ? '⏸' : '▶';
    playBtn.classList.toggle('active', playing);
  }

  playBtn.addEventListener('click', () => {
    if (playing) {
      playing = false;
      syncUI();
      sendAudio({ action: 'stop' });
    } else {
      playing = true;
      syncUI();
      sendAudio({ action: 'play', mode, volume, radioUrl });
    }
  });

  modeSel.addEventListener('change', () => {
    mode = modeSel.value;
    data.soundMode = mode;
    onUpdateData(item);
    if (playing) sendAudio({ action: 'play', mode, volume, radioUrl });
  });

  volSlider.addEventListener('input', () => {
    volume = Number(volSlider.value) / 100;
    data.volume = volume;
    onUpdateData(item);
    sendAudio({ action: 'volume', volume });
  });

  // Запрашиваем актуальный статус из Offscreen Document
  sendAudio({ action: 'status' });
  return wrap;
}
