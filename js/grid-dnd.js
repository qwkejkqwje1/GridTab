/* ==========================================================================
   GridTab v3.1 — Pointer Events DnD, Corner Resize Handle, 400ms Folder Merge,
                  External URL Drop & Lock Mode Guard
   ========================================================================== */

(function () {
  'use strict';

  const DRAG_THRESHOLD = 6;
  const FOLDER_HOLD_MS = 400;

  function createGridDnD(opts) {
    const {
      gridContainer,
      ghostEl,
      getState,
      getActiveSpace,
      isLocked,
      isCompactFlow,
      onBeforeMutate,
      onCommit,
      onToast
    } = opts;

    let drag = null;
    let resize = null;
    let suppressClickUntil = 0;

    function cellMetrics() {
      const { settings } = getState();
      const rect = gridContainer.getBoundingClientRect();
      const step = settings.tileSize + settings.gap;
      return {
        rect,
        cols: settings.cols,
        rows: settings.rows,
        tileSize: settings.tileSize,
        gap: settings.gap,
        step
      };
    }

    function clientToGrid(clientX, clientY, itemW, itemH, grabOffsetX, grabOffsetY) {
      const m = cellMetrics();
      const topLeftX = clientX - grabOffsetX - m.rect.left;
      const topLeftY = clientY - grabOffsetY - m.rect.top;
      let gx = Math.round(topLeftX / m.step) + 1;
      let gy = Math.round(topLeftY / m.step) + 1;
      gx = Math.max(1, Math.min(m.cols - itemW + 1, gx));
      gy = Math.max(1, Math.min(m.rows - itemH + 1, gy));
      return { x: gx, y: gy, metrics: m };
    }

    function positionGhost(x, y, w, h, m, mode) {
      ghostEl.hidden = false;
      ghostEl.style.left = (x - 1) * m.step + 'px';
      ghostEl.style.top = (y - 1) * m.step + 'px';
      ghostEl.style.width = (w * m.tileSize + (w - 1) * m.gap) + 'px';
      ghostEl.style.height = (h * m.tileSize + (h - 1) * m.gap) + 'px';
      ghostEl.classList.toggle('invalid', mode === 'invalid');
      ghostEl.classList.toggle('merge', mode === 'merge');
    }

    function clearHoldState() {
      if (!drag) return;
      if (drag.holdTimer) {
        clearTimeout(drag.holdTimer);
        drag.holdTimer = null;
      }
      if (drag.holdTargetEl) {
        drag.holdTargetEl.classList.remove('folder-hold-target', 'folder-merge-ready');
        drag.holdTargetEl = null;
      }
      drag.holdTargetId = null;
      drag.mergeReady = false;
    }

    function findItemUnderPointer(clientX, clientY, excludeId) {
      const m = cellMetrics();
      const relX = clientX - m.rect.left;
      const relY = clientY - m.rect.top;
      if (relX < 0 || relY < 0 || relX > m.rect.width || relY > m.rect.height) return null;
      const cx = Math.floor(relX / m.step) + 1;
      const cy = Math.floor(relY / m.step) + 1;
      const space = getActiveSpace();
      return space.items.find(it =>
        it.id !== excludeId &&
        cx >= it.x && cx < it.x + it.w &&
        cy >= it.y && cy < it.y + it.h
      ) || null;
    }

    function startDragVisual(e) {
      drag.active = true;
      const rect = drag.sourceEl.getBoundingClientRect();
      drag.grabOffsetX = drag.startX - rect.left;
      drag.grabOffsetY = drag.startY - rect.top;

      const clone = drag.sourceEl.cloneNode(true);
      clone.classList.add('drag-floating');
      clone.style.width = rect.width + 'px';
      clone.style.height = rect.height + 'px';
      clone.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0) scale(1.04)`;
      document.body.appendChild(clone);

      drag.floatingEl = clone;
      drag.sourceEl.classList.add('dragging-source');
      // v3.8: drop-зона «открыть справа в параллельном просмотре» (только link)
      if (window.GridNativeSplit && window.GridNativeSplit.onTileDragStart) {
        window.GridNativeSplit.onTileDragStart(drag.item);
      }
      updateDrag(e);
    }

    function updateDrag(e) {
      if (!drag || !drag.active) return;
      if (window.GridNativeSplit && window.GridNativeSplit.onTileDragMove) {
        window.GridNativeSplit.onTileDragMove(e.clientX, e.clientY);
      }

      const fx = e.clientX - drag.grabOffsetX;
      const fy = e.clientY - drag.grabOffsetY;
      drag.floatingEl.style.transform = `translate3d(${fx}px, ${fy}px, 0) scale(1.04)`;

      const { x, y, metrics } = clientToGrid(
        e.clientX, e.clientY, drag.item.w, drag.item.h, drag.grabOffsetX, drag.grabOffsetY
      );
      drag.targetX = x;
      drag.targetY = y;

      const canMerge = drag.item.type === 'link';
      const hovered = canMerge ? findItemUnderPointer(e.clientX, e.clientY, drag.item.id) : null;
      const mergeCandidate = hovered && (hovered.type === 'link' || hovered.type === 'folder') ? hovered : null;

      if (mergeCandidate) {
        if (drag.holdTargetId !== mergeCandidate.id) {
          clearHoldState();
          drag.holdTargetId = mergeCandidate.id;
          drag.holdTargetEl = gridContainer.querySelector(`.tile[data-id="${mergeCandidate.id}"]`);
          if (drag.holdTargetEl) drag.holdTargetEl.classList.add('folder-hold-target');
          drag.holdTimer = setTimeout(() => {
            if (!drag || drag.holdTargetId !== mergeCandidate.id) return;
            drag.mergeReady = true;
            if (drag.holdTargetEl) drag.holdTargetEl.classList.add('folder-merge-ready');
            positionGhost(mergeCandidate.x, mergeCandidate.y, mergeCandidate.w, mergeCandidate.h, metrics, 'merge');
          }, FOLDER_HOLD_MS);
        }
      } else {
        clearHoldState();
      }

      if (drag.mergeReady && mergeCandidate) {
        positionGhost(mergeCandidate.x, mergeCandidate.y, mergeCandidate.w, mergeCandidate.h, metrics, 'merge');
      } else {
        const space = getActiveSpace();
        const overlaps = window.GridStore.getOverlappingItems(
          space.items, { x, y, w: drag.item.w, h: drag.item.h }, drag.item.id
        );
        positionGhost(x, y, drag.item.w, drag.item.h, metrics, overlaps.length > 0 ? 'swap' : 'free');
      }
    }

    function applyDrop() {
      const space = getActiveSpace();
      const { settings } = getState();
      const item = drag.item;

      // 1. Слияние в папку после удержания 400 мс
      if (drag.mergeReady && drag.holdTargetId) {
        const target = space.items.find(it => it.id === drag.holdTargetId);
        if (target && item.type === 'link') {
          onBeforeMutate();
          const childLink = {
            id: item.id, type: 'link', title: item.title, url: item.url, customIcon: item.customIcon || null
          };
          if (target.type === 'folder') {
            target.children.push(childLink);
            space.items = space.items.filter(it => it.id !== item.id);
            onToast(`Добавлено в папку «${target.title}»`);
            onCommit();
            return;
          }
          if (target.type === 'link') {
            const existingChild = {
              id: target.id, type: 'link', title: target.title, url: target.url, customIcon: target.customIcon || null
            };
            const newFolder = {
              id: window.GridStore.uid('f'),
              type: 'folder',
              title: 'Новая папка',
              color: '#3b82f6',
              x: target.x, y: target.y, w: 1, h: 1,
              children: [existingChild, childLink]
            };
            space.items = space.items.filter(it => it.id !== item.id && it.id !== target.id);
            space.items.push(newFolder);
            onToast('Создана папка');
            onCommit();
            return;
          }
        }
      }

      const tx = drag.targetX;
      const ty = drag.targetY;
      if (tx === item.x && ty === item.y) return;

      const overlaps = window.GridStore.getOverlappingItems(
        space.items, { x: tx, y: ty, w: item.w, h: item.h }, item.id
      );

      // 2. Пустая ячейка
      if (overlaps.length === 0) {
        onBeforeMutate();
        item.x = tx;
        item.y = ty;
        onCommit();
        return;
      }

      // 3. Обмен местами (swap)
      if (overlaps.length === 1) {
        const other = overlaps[0];
        const tempList = space.items.filter(it => it.id !== item.id && it.id !== other.id);
        tempList.push({ ...item, x: tx, y: ty });
        if (window.GridStore.isAreaFree(tempList, item.x, item.y, other.w, other.h, settings.cols, settings.rows)) {
          onBeforeMutate();
          const oldX = item.x;
          const oldY = item.y;
          item.x = tx;
          item.y = ty;
          other.x = oldX;
          other.y = oldY;
          onCommit();
          return;
        }
      }

      // 4. Мягкий сдвиг
      const fixed = space.items.filter(it => it.id !== item.id && !overlaps.some(o => o.id === it.id));
      fixed.push({ ...item, x: tx, y: ty });
      let allFit = true;
      const newCoords = new Map();
      for (const ov of overlaps) {
        const slot = window.GridStore.findNearestFreeSlot(
          fixed, ov.x, ov.y, ov.w, ov.h, settings.cols, settings.rows
        );
        if (!slot) { allFit = false; break; }
        newCoords.set(ov.id, slot);
        fixed.push({ ...ov, x: slot.x, y: slot.y });
      }

      if (allFit) {
        onBeforeMutate();
        item.x = tx;
        item.y = ty;
        for (const ov of overlaps) {
          const c = newCoords.get(ov.id);
          ov.x = c.x;
          ov.y = c.y;
        }
        onCommit();
      } else {
        onToast('Недостаточно места для сдвига плиток');
      }
    }

    function cleanupDrag() {
      if (!drag) return;
      clearHoldState();
      if (drag.floatingEl) drag.floatingEl.remove();
      if (drag.sourceEl) drag.sourceEl.classList.remove('dragging-source');
      ghostEl.hidden = true;
      ghostEl.classList.remove('invalid', 'merge');
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      drag = null;
    }

    function onPointerMove(e) {
      if (!drag) return;
      if (!drag.active) {
        if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) >= DRAG_THRESHOLD) {
          startDragVisual(e);
        }
        return;
      }
      updateDrag(e);
    }

    function onPointerUp(e) {
      if (!drag) return;
      if (drag.active) {
        suppressClickUntil = Date.now() + 220;
        // v3.8: отпустили над drop-зоной сплита — плитка остаётся на месте,
        // сайт открывается справа; обычный drop не применяем
        let consumed = false;
        if (e && window.GridNativeSplit && window.GridNativeSplit.onTileDragEnd) {
          consumed = window.GridNativeSplit.onTileDragEnd(e.clientX, e.clientY, drag.item);
        } else if (window.GridNativeSplit && window.GridNativeSplit.onTileDragCancel) {
          window.GridNativeSplit.onTileDragCancel();
        }
        if (!consumed) applyDrop();
      }
      cleanupDrag();
    }

    function bindTilePointerDown(tileEl, item) {
      tileEl.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || isLocked() || isCompactFlow()) return;
        if (e.target.closest('textarea, input, button, select, .resize-handle')) return;
        drag = {
          item,
          sourceEl: tileEl,
          startX: e.clientX,
          startY: e.clientY,
          grabOffsetX: 0,
          grabOffsetY: 0,
          active: false,
          floatingEl: null,
          targetX: item.x,
          targetY: item.y,
          holdTimer: null,
          holdTargetId: null,
          holdTargetEl: null,
          mergeReady: false
        };
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);
      });
    }

    /* ---- Corner Resize Handle (Tiles & Visual Zones) ---- */
    function onResizeMove(e) {
      if (!resize) return;
      const m = cellMetrics();
      const relX = e.clientX - m.rect.left;
      const relY = e.clientY - m.rect.top;
      const endCol = Math.ceil(relX / m.step);
      const endRow = Math.ceil(relY / m.step);

      let newW = Math.max(1, endCol - resize.item.x + 1);
      let newH = Math.max(1, endRow - resize.item.y + 1);

      if (resize.kind === 'zone') {
        newW = Math.min(m.cols - resize.item.x + 1, Math.max(1, newW));
        newH = Math.min(m.rows - resize.item.y + 1, Math.max(1, newH));
        resize.targetW = newW;
        resize.targetH = newH;
        resize.valid = true;
        positionGhost(resize.item.x, resize.item.y, newW, newH, m, 'free');
        return;
      }

      const maxW = resize.item.type === 'widget' ? 6 : 2;
      const maxH = resize.item.type === 'scenario' ? 1 : (resize.item.type === 'widget' ? 4 : 2);
      newW = Math.min(maxW, m.cols - resize.item.x + 1, newW);
      newH = Math.min(maxH, m.rows - resize.item.y + 1, newH);
      // Согласованные размеры: link -> 1x1, 2x1, 2x2; scenario -> 1x1, 2x1; widget -> 1x1, 2x1, 2x2, 3x2
      if (newW === 1 && newH === 2) newW = Math.min(2, m.cols - resize.item.x + 1);
      if (resize.item.type === 'widget' && newW >= 3 && newH < 2) newH = Math.min(2, m.rows - resize.item.y + 1);

      const space = getActiveSpace();
      const free = window.GridStore.isAreaFree(
        space.items, resize.item.x, resize.item.y, newW, newH, m.cols, m.rows, resize.item.id
      );
      resize.targetW = newW;
      resize.targetH = newH;
      resize.valid = free;
      positionGhost(resize.item.x, resize.item.y, newW, newH, m, free ? 'free' : 'invalid');
    }

    function onResizeUp() {
      if (!resize) return;
      suppressClickUntil = Date.now() + 220;
      if (resize.valid && (resize.targetW !== resize.item.w || resize.targetH !== resize.item.h)) {
        onBeforeMutate();
        resize.item.w = resize.targetW;
        resize.item.h = resize.targetH;
        onCommit();
      } else if (!resize.valid) {
        onToast('Мешает соседняя плитка');
      }
      ghostEl.hidden = true;
      ghostEl.classList.remove('invalid', 'merge');
      window.removeEventListener('pointermove', onResizeMove);
      window.removeEventListener('pointerup', onResizeUp);
      window.removeEventListener('pointercancel', onResizeUp);
      resize = null;
    }

    function bindResizeHandle(handleEl, item, kind) {
      handleEl.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || isLocked() || isCompactFlow()) return;
        e.preventDefault();
        e.stopPropagation();
        resize = {
          item,
          kind: kind || 'tile',
          targetW: item.w,
          targetH: item.h,
          valid: true
        };
        const m = cellMetrics();
        positionGhost(item.x, item.y, item.w, item.h, m, 'free');
        window.addEventListener('pointermove', onResizeMove);
        window.addEventListener('pointerup', onResizeUp);
        window.addEventListener('pointercancel', onResizeUp);
      });
    }

    /* ---- External URL Drop ---- */
    let lastExtCell = null;
    function clearExtHover() {
      if (lastExtCell) { lastExtCell.classList.remove('ext-drop-hover'); lastExtCell = null; }
    }

    gridContainer.addEventListener('dragover', (e) => {
      if ((drag && drag.active) || isLocked()) return;
      const types = Array.from(e.dataTransfer ? e.dataTransfer.types : []);
      if (!types.includes('text/uri-list') && !types.includes('text/plain')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      const cell = e.target.closest('.grid-cell');
      if (cell !== lastExtCell) {
        clearExtHover();
        if (cell) { cell.classList.add('ext-drop-hover'); lastExtCell = cell; }
      }
    });

    gridContainer.addEventListener('dragleave', (e) => {
      if (!gridContainer.contains(e.relatedTarget)) clearExtHover();
    });

    gridContainer.addEventListener('drop', (e) => {
      if ((drag && drag.active) || isLocked()) return;
      clearExtHover();
      const rawUrl = (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain') || '').split('\n')[0].trim();
      if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return;
      e.preventDefault();

      const m = cellMetrics();
      const gx = Math.max(1, Math.min(m.cols, Math.floor((e.clientX - m.rect.left) / m.step) + 1));
      const gy = Math.max(1, Math.min(m.rows, Math.floor((e.clientY - m.rect.top) / m.step) + 1));
      const space = getActiveSpace();

      let target = { x: gx, y: gy };
      if (!window.GridStore.isAreaFree(space.items, gx, gy, 1, 1, m.cols, m.rows)) {
        target = window.GridStore.findNearestFreeSlot(space.items, gx, gy, 1, 1, m.cols, m.rows);
      }
      if (!target) {
        onToast('На этом экране нет свободных ячеек');
        return;
      }

      onBeforeMutate();
      const title = window.GridIcons.guessTitleFromUrl(rawUrl);
      space.items.push({
        id: window.GridStore.uid('t'),
        type: 'link',
        title,
        url: rawUrl,
        x: target.x,
        y: target.y,
        w: 1,
        h: 1,
        customIcon: null,
        healthcheck: false,
        rssUrl: ''
      });
      onToast(`Добавлено: ${title}`);
      onCommit();
    });

    return {
      bindTilePointerDown,
      bindResizeHandle,
      shouldSuppressClick: () => Date.now() < suppressClickUntil
    };
  }

  window.GridDnD = { createGridDnD };
})();
