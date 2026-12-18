/* ==========================================================================
   GridTab v3.0 — Modular Widget: Quick Scratchpad with Simple Markdown Preview
   ========================================================================== */

function renderSimpleMarkdown(text, onToggleLine) {
  const frag = document.createDocumentFragment();
  const lines = String(text || '').split('\n');
  lines.forEach((line, idx) => {
    const checkMatch = line.match(/^\s*-\s*\[([ xX])\]\s*(.*)$/);
    if (checkMatch) {
      const row = document.createElement('label');
      row.className = 'wt-row' + (checkMatch[1].toLowerCase() === 'x' ? ' done' : '');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = checkMatch[1].toLowerCase() === 'x';
      cb.addEventListener('change', () => onToggleLine(idx, cb.checked));
      const span = document.createElement('span');
      span.textContent = checkMatch[2];
      row.append(cb, span);
      frag.appendChild(row);
      return;
    }
    const p = document.createElement('div');
    p.className = 'md-line';
    // Поддержка инлайн-кода `code`
    const parts = line.split(/(`[^`]+`)/g);
    parts.forEach((part) => {
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        const code = document.createElement('code');
        code.textContent = part.slice(1, -1);
        p.appendChild(code);
      } else {
        p.appendChild(document.createTextNode(part));
      }
    });
    frag.appendChild(p);
  });
  return frag;
}

export function render(item, onUpdateData) {
  if (!item.data) item.data = {};
  let preview = false;

  const wrap = document.createElement('div');
  wrap.className = 'widget-notes';

  const head = document.createElement('div');
  head.className = 'widget-notes-head';
  const ttl = document.createElement('span');
  ttl.textContent = item.title || 'Блокнот (MD)';
  const modeBtn = document.createElement('button');
  modeBtn.type = 'button';
  modeBtn.className = 'wt-mini-btn';
  modeBtn.textContent = 'MD';
  modeBtn.title = 'Переключить превью Markdown / Редактирование';
  head.append(ttl, modeBtn);

  const ta = document.createElement('textarea');
  ta.className = 'widget-notes-area';
  ta.placeholder = '- [ ] Задача\n- Заметка с `кодом`';
  ta.value = item.data.text || '';

  const pv = document.createElement('div');
  pv.className = 'widget-md-preview';
  pv.hidden = true;

  [modeBtn, ta, pv].forEach(el => {
    el.addEventListener('pointerdown', e => e.stopPropagation());
    el.addEventListener('click', e => e.stopPropagation());
  });

  function syncPreview() {
    pv.innerHTML = '';
    pv.appendChild(renderSimpleMarkdown(ta.value, (lineIdx, checked) => {
      const lines = ta.value.split('\n');
      if (lines[lineIdx] !== undefined) {
        lines[lineIdx] = lines[lineIdx].replace(/\[([ xX])\]/, checked ? '[x]' : '[ ]');
        ta.value = lines.join('\n');
        item.data.text = ta.value;
        onUpdateData(item);
        syncPreview();
      }
    }));
  }

  modeBtn.addEventListener('click', () => {
    preview = !preview;
    modeBtn.classList.toggle('primary', preview);
    ta.hidden = preview;
    pv.hidden = !preview;
    if (preview) syncPreview();
  });

  ta.addEventListener('input', () => {
    item.data.text = ta.value;
    onUpdateData(item);
  });
  // v3.2.1: горячие клавиши страницы (цифры = экраны, / = палитра) не должны уводить из блокнота
  ta.addEventListener('keydown', (e) => e.stopPropagation());

  wrap.append(head, ta, pv);
  return wrap;
}
