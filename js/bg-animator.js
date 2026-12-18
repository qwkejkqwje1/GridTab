/* ==========================================================================
   GridTab v3.1 — Lightweight Procedural Background Animation Engine
   - Deferred start (after first frame)
   - Page Visibility API auto-pause (0% CPU/GPU when tab hidden)
   - Configurable FPS cap (default 30 FPS)
   - Scenes: none, rain, stars, waves, crt, matrix (alpha-safe fade)
   ========================================================================== */

(function () {
  'use strict';

  const canvas = document.getElementById('bg-anim-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: true });

  let rafId = null;
  let lastFrame = 0;
  let running = false;
  let width = 0;
  let height = 0;
  let particles = [];
  let matrixCols = [];
  let cfg = {
    scene: 'none',
    speed: 1,
    density: 1,
    color: '#3b82f6',
    fps: 30
  };

  function hexToRgb(hex) {
    const clean = String(hex || '#3b82f6').replace('#', '');
    const num = parseInt(clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean, 16);
    if (Number.isNaN(num)) return { r: 59, g: 130, b: 246 };
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    initSceneState();
  }

  function initSceneState() {
    particles = [];
    matrixCols = [];
    const dens = Math.max(0.3, Math.min(2.5, Number(cfg.density) || 1));

    if (cfg.scene === 'rain') {
      const count = Math.floor(95 * dens);
      for (let i = 0; i < count; i++) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          len: 10 + Math.random() * 18,
          vy: 7 + Math.random() * 7,
          vx: -1.4 - Math.random() * 1.2,
          alpha: 0.14 + Math.random() * 0.32
        });
      }
    } else if (cfg.scene === 'stars') {
      const count = Math.floor(110 * dens);
      for (let i = 0; i < count; i++) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          r: 0.6 + Math.random() * 1.5,
          phase: Math.random() * Math.PI * 2,
          twinkle: 0.015 + Math.random() * 0.03
        });
      }
    } else if (cfg.scene === 'matrix') {
      const fontSize = 15;
      const cols = Math.floor(width / fontSize);
      for (let i = 0; i < cols; i++) {
        matrixCols.push(Math.random() < 0.45 * dens ? Math.random() * (height / fontSize) : -Math.random() * 40);
      }
    }
  }

  function drawFrame(now) {
    if (!running) return;
    rafId = requestAnimationFrame(drawFrame);

    const frameInterval = 1000 / Math.max(10, Math.min(60, Number(cfg.fps) || 30));
    if (now - lastFrame < frameInterval) return;
    lastFrame = now;

    const spd = Math.max(0.2, Math.min(3, Number(cfg.speed) || 1));
    const rgb = hexToRgb(cfg.color);

    if (cfg.scene === 'rain') {
      ctx.clearRect(0, 0, width, height);
      ctx.lineWidth = 1.15;
      ctx.lineCap = 'round';
      for (const p of particles) {
        ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${p.alpha})`;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.vx * 1.6, p.y + p.len);
        ctx.stroke();
        p.x += p.vx * spd;
        p.y += p.vy * spd;
        if (p.y > height + 20) { p.y = -20; p.x = Math.random() * (width + 80); }
        if (p.x < -20) p.x = width + 10;
      }
    } else if (cfg.scene === 'stars') {
      ctx.clearRect(0, 0, width, height);
      for (const s of particles) {
        s.phase += s.twinkle * spd;
        const a = 0.2 + 0.65 * (0.5 + 0.5 * Math.sin(s.phase));
        ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (cfg.scene === 'waves') {
      ctx.clearRect(0, 0, width, height);
      const t = now * 0.0007 * spd;
      const layers = 3;
      for (let l = 0; l < layers; l++) {
        ctx.beginPath();
        const baseY = height * (0.55 + l * 0.13);
        ctx.moveTo(0, height);
        for (let x = 0; x <= width; x += 28) {
          const y = baseY + Math.sin(x * 0.0035 + t + l * 1.7) * (26 + l * 12) + Math.cos(x * 0.0018 - t * 0.7) * 18;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${0.06 + l * 0.035})`;
        ctx.fill();
      }
    } else if (cfg.scene === 'crt') {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.035)`;
      for (let y = 0; y < height; y += 4) {
        ctx.fillRect(0, y, width, 1);
      }
      const scanY = ((now * 0.08 * spd) % (height + 120)) - 60;
      const grad = ctx.createLinearGradient(0, scanY - 40, 0, scanY + 40);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.5, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.08)`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, scanY - 40, width, 80);
    } else if (cfg.scene === 'matrix') {
      // Альфа-затухание без закрашивания пользовательских обоев и светлой темы
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      const fontSize = 15;
      ctx.font = `${fontSize}px ui-monospace, monospace`;
      ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.56)`;
      const chars = '01アイウエオカキクケコサシスセソ<>/{}[]';
      for (let i = 0; i < matrixCols.length; i++) {
        if (matrixCols[i] >= 0) {
          const ch = chars[Math.floor(Math.random() * chars.length)];
          ctx.fillText(ch, i * fontSize, matrixCols[i] * fontSize);
        }
        matrixCols[i] += 0.65 * spd;
        if (matrixCols[i] * fontSize > height && Math.random() > 0.975) {
          matrixCols[i] = -Math.random() * 15;
        }
      }
    }
  }

  function stop() {
    running = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
  }

  function start() {
    if (cfg.scene === 'none' || document.hidden) {
      stop();
      if (cfg.scene === 'none') {
        ctx.clearRect(0, 0, width, height);
        canvas.hidden = true;
      }
      return;
    }
    canvas.hidden = false;
    if (running) return;
    running = true;
    lastFrame = 0;
    rafId = requestAnimationFrame(drawFrame);
  }

  function configure(nextCfg) {
    const prevScene = cfg.scene;
    const prevDensity = cfg.density;
    cfg = { ...cfg, ...(nextCfg || {}) };
    if (cfg.scene === 'none') {
      stop();
      ctx.clearRect(0, 0, width, height);
      canvas.hidden = true;
      return;
    }
    const needsResize = width === 0 || height === 0 || prevScene !== cfg.scene;
    const needsReinit = prevDensity !== cfg.density;
    if (needsResize) {
      ctx.clearRect(0, 0, width, height);
      resize();
    } else if (needsReinit) {
      initSceneState();
    }
    requestAnimationFrame(() => requestAnimationFrame(() => start()));
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else start();
  });

  window.addEventListener('resize', () => {
    if (cfg.scene !== 'none') resize();
  });

  window.GridBgAnimator = { configure, stop };
})();
