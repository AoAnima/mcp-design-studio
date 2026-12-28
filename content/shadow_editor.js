/**
 * Многослойный конструктор CSS box-shadow.
 * Поддерживает добавление, дублирование, удаление, включение/выключение слоёв,
 * переключатель inset, ползунки X / Y / Blur / Spread и RGBA-цвет для каждого слоя.
 */

(function () {
  if (window.__UIAnnotatorShadowEditor) return;

  const PRESETS = [
    {
      label: 'Мягкая',
      layers: [
        { enabled: true, inset: false, x: 0, y: 10, blur: 25, spread: -5, color: 'rgba(0, 0, 0, 0.35)' },
        { enabled: true, inset: false, x: 0, y: 4, blur: 10, spread: -2, color: 'rgba(0, 0, 0, 0.2)' },
      ],
    },
    {
      label: 'Глубокая',
      layers: [
        { enabled: true, inset: false, x: 0, y: 20, blur: 48, spread: -8, color: 'rgba(0, 0, 0, 0.55)' },
        { enabled: true, inset: false, x: 0, y: 2, blur: 8, spread: 0, color: 'rgba(0, 0, 0, 0.28)' },
      ],
    },
    {
      label: 'Неон',
      layers: [
        { enabled: true, inset: false, x: 0, y: 0, blur: 16, spread: 0, color: 'rgba(56, 189, 248, 0.65)' },
        { enabled: true, inset: false, x: 0, y: 0, blur: 36, spread: 2, color: 'rgba(56, 189, 248, 0.3)' },
      ],
    },
    {
      label: 'Вдавленная',
      layers: [
        { enabled: true, inset: true, x: 0, y: 4, blur: 12, spread: 0, color: 'rgba(0, 0, 0, 0.5)' },
      ],
    },
  ];

  const SHADOW_CSS = `
    .sh-wrap {
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .sh-toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .sh-presets {
      display: flex;
      flex-wrap: wrap;
      gap: 3px;
    }
    .sh-layer {
      border: 1px solid var(--ua-border, rgba(148, 163, 184, 0.22));
      border-radius: 7px;
      background: var(--ua-surface-soft, rgba(15, 23, 42, 0.65));
      padding: 6px;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .sh-layer.disabled {
      opacity: 0.52;
    }
    .sh-layer-head {
      display: flex;
      align-items: center;
      gap: 5px;
    }
    .sh-layer-title {
      font-size: 11px;
      font-weight: 600;
      color: var(--ua-text, #cbd5e1);
      flex: 1;
      display: flex;
      align-items: center;
      gap: 5px;
      min-width: 0;
    }
    .sh-layer-title input[type="checkbox"] {
      accent-color: var(--ua-accent, #38bdf8);
      margin: 0;
      cursor: pointer;
    }
    .sh-inset-btn {
      padding: 1px 5px;
      font-size: 10px;
    }
    .sh-inset-btn.active {
      background: var(--ua-accent-btn, #0284c7);
      border-color: var(--ua-accent-btn, #0284c7);
      color: #fff;
    }
    .sh-grid {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .sh-param {
      display: grid;
      grid-template-columns: 42px 1fr 50px;
      align-items: center;
      gap: 5px;
      font-size: 10.5px;
      color: var(--ua-muted, #94a3b8);
    }
    .sh-param .range-input {
      width: 100%;
    }
    .sh-param .text-input {
      width: 50px;
      text-align: right;
      padding: 2px 4px;
    }
    .sh-color-row {
      display: grid;
      grid-template-columns: 42px 1fr;
      align-items: center;
      gap: 5px;
      font-size: 10.5px;
      color: var(--ua-muted, #94a3b8);
    }
    .sh-empty {
      font-size: 11px;
      color: var(--ua-muted, #94a3b8);
      text-align: center;
      padding: 6px;
      background: var(--ua-surface-soft, rgba(15, 23, 42, 0.4));
      border-radius: 6px;
      border: 1px dashed var(--ua-border, rgba(148, 163, 184, 0.25));
    }
  `;

  /** Разбивает строку по запятым на верхнем уровне (игнорируя запятые внутри rgb()/rgba()). */
  function splitTopLevelCommas(str) {
    const parts = [];
    let current = '';
    let depth = 0;
    for (let i = 0; i < str.length; i += 1) {
      const ch = str[i];
      if (ch === '(') depth += 1;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      if (ch === ',' && depth === 0) {
        if (current.trim()) parts.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    if (current.trim()) parts.push(current.trim());
    return parts;
  }

  /** Токенизирует один слой box-shadow с сохранением функций rgb()/rgba(). */
  function tokenizeLayer(layerStr) {
    const tokens = [];
    let current = '';
    let depth = 0;
    for (let i = 0; i < layerStr.length; i += 1) {
      const ch = layerStr[i];
      if (ch === '(') depth += 1;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      if (/\s/.test(ch) && depth === 0) {
        if (current) tokens.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    if (current) tokens.push(current);
    return tokens;
  }

  /** Парсит CSS box-shadow в массив объектов слоёв. */
  function parseBoxShadow(str) {
    if (!str || typeof str !== 'string') return [];
    const clean = str.trim();
    if (!clean || clean === 'none') return [];

    const layerStrings = splitTopLevelCommas(clean);
    const layers = [];

    for (const ls of layerStrings) {
      const tokens = tokenizeLayer(ls);
      let inset = false;
      const lengths = [];
      const colorTokens = [];

      for (const tok of tokens) {
        if (tok.toLowerCase() === 'inset') {
          inset = true;
        } else if (/^-?\d+(?:\.\d+)?(px|rem|em)?$/i.test(tok) || tok === '0') {
          lengths.push(parseFloat(tok) || 0);
        } else {
          colorTokens.push(tok);
        }
      }

      if (lengths.length < 2) continue;
      layers.push({
        enabled: true,
        inset,
        x: Math.round(lengths[0] ?? 0),
        y: Math.round(lengths[1] ?? 0),
        blur: Math.max(0, Math.round(lengths[2] ?? 0)),
        spread: Math.round(lengths[3] ?? 0),
        color: colorTokens.join(' ') || 'rgba(0, 0, 0, 0.35)',
      });
    }

    return layers;
  }

  /** Собирает массив слоёв обратно в CSS-значение box-shadow. */
  function serializeBoxShadow(layers) {
    const active = (layers || []).filter((l) => l && l.enabled !== false);
    if (active.length === 0) return 'none';
    return active
      .map((l) => {
        const parts = [];
        if (l.inset) parts.push('inset');
        parts.push(`${Number(l.x) || 0}px`);
        parts.push(`${Number(l.y) || 0}px`);
        parts.push(`${Math.max(0, Number(l.blur) || 0)}px`);
        parts.push(`${Number(l.spread) || 0}px`);
        parts.push(l.color || 'rgba(0, 0, 0, 0.35)');
        return parts.join(' ');
      })
      .join(', ');
  }

  function makeEl(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  /**
   * Создаёт интерактивный многослойный редактор box-shadow внутри панели.
   * @param {object} opts
   * @param {ShadowRoot} opts.shadowRoot
   * @param {string} opts.initialValue - текущее значение box-shadow
   * @param {(cssValue: string) => void} opts.onChange - живое обновление CSS-свойства
   * @param {(cssValue: string) => void} opts.onCommit - фиксация (опционально)
   */
  function createEditor({ shadowRoot, initialValue, onChange, onCommit }) {
    const colorPicker = window.__UIAnnotatorColorPicker;
    let layers = parseBoxShadow(initialValue);

    const wrap = makeEl('div', 'sh-wrap');
    const toolbar = makeEl('div', 'sh-toolbar');
    const layersHost = makeEl('div', 'sh-wrap');

    const emit = (commit = false) => {
      const cssValue = serializeBoxShadow(layers);
      if (onChange) onChange(cssValue);
      if (commit && onCommit) onCommit(cssValue);
    };

    const btnAdd = makeEl('button', 'btn btn-sm btn-primary', '+ Добавить тень');
    btnAdd.style.flex = '1';
    btnAdd.addEventListener('click', () => {
      layers.push({
        enabled: true,
        inset: false,
        x: 0,
        y: 8,
        blur: 24,
        spread: 0,
        color: 'rgba(0, 0, 0, 0.35)',
      });
      renderLayers();
      emit(true);
    });
    toolbar.appendChild(btnAdd);

    const btnNone = makeEl('button', 'btn btn-sm', 'Убрать все');
    btnNone.addEventListener('click', () => {
      layers = [];
      renderLayers();
      emit(true);
    });
    toolbar.appendChild(btnNone);

    const presetsRow = makeEl('div', 'sh-presets');
    for (const preset of PRESETS) {
      const pBtn = makeEl('button', 'btn btn-sm', preset.label);
      pBtn.title = `Применить пресет тени «${preset.label}»`;
      pBtn.addEventListener('click', () => {
        layers = preset.layers.map((l) => ({ ...l }));
        renderLayers();
        emit(true);
      });
      presetsRow.appendChild(pBtn);
    }

    wrap.append(toolbar, presetsRow, layersHost);

    function createParamRow(layer, key, label, min, max) {
      const row = makeEl('div', 'sh-param');
      row.appendChild(makeEl('span', '', label));

      const range = makeEl('input', 'range-input');
      range.type = 'range';
      range.min = String(min);
      range.max = String(max);
      range.step = '1';
      range.value = String(Math.max(min, Math.min(max, Number(layer[key]) || 0)));

      const num = makeEl('input', 'text-input');
      num.type = 'text';
      num.value = `${Number(layer[key]) || 0}px`;

      range.addEventListener('input', () => {
        const v = Number(range.value) || 0;
        layer[key] = v;
        num.value = `${v}px`;
        emit(false);
      });
      range.addEventListener('change', () => emit(true));

      num.addEventListener('change', () => {
        const parsed = parseFloat(num.value);
        const v = Number.isFinite(parsed) ? (key === 'blur' ? Math.max(0, parsed) : parsed) : 0;
        layer[key] = v;
        num.value = `${v}px`;
        range.value = String(Math.max(min, Math.min(max, v)));
        emit(true);
      });

      row.append(range, num);
      return row;
    }

    function renderLayers() {
      layersHost.textContent = '';
      if (layers.length === 0) {
        layersHost.appendChild(makeEl('div', 'sh-empty', 'Теней нет. Нажми «+ Добавить тень» или выбери пресет.'));
        return;
      }

      layers.forEach((layer, idx) => {
        const card = makeEl('div', `sh-layer${layer.enabled === false ? ' disabled' : ''}`);

        const head = makeEl('div', 'sh-layer-head');
        const title = makeEl('label', 'sh-layer-title');
        const cb = makeEl('input');
        cb.type = 'checkbox';
        cb.checked = layer.enabled !== false;
        cb.addEventListener('change', () => {
          layer.enabled = cb.checked;
          card.classList.toggle('disabled', !layer.enabled);
          emit(true);
        });
        title.append(cb, document.createTextNode(`Тень #${idx + 1}`));

        const btnInset = makeEl('button', `btn btn-sm sh-inset-btn${layer.inset ? ' active' : ''}`, 'inset');
        btnInset.title = 'Переключить внешнюю / внутреннюю (inset) тень';
        btnInset.addEventListener('click', () => {
          layer.inset = !layer.inset;
          btnInset.classList.toggle('active', layer.inset);
          emit(true);
        });

        const btnDup = makeEl('button', 'btn btn-sm btn-icon', '⧉');
        btnDup.title = 'Дублировать слой тени';
        btnDup.addEventListener('click', () => {
          layers.splice(idx + 1, 0, { ...layer, x: layer.x + 2, y: layer.y + 4 });
          renderLayers();
          emit(true);
        });

        const btnDel = makeEl('button', 'btn btn-sm btn-icon btn-danger', '×');
        btnDel.title = 'Удалить слой тени';
        btnDel.addEventListener('click', () => {
          layers.splice(idx, 1);
          renderLayers();
          emit(true);
        });

        head.append(title, btnInset, btnDup, btnDel);
        card.appendChild(head);

        const grid = makeEl('div', 'sh-grid');
        grid.appendChild(createParamRow(layer, 'x', 'X', -100, 100));
        grid.appendChild(createParamRow(layer, 'y', 'Y', -100, 100));
        grid.appendChild(createParamRow(layer, 'blur', 'Blur', 0, 150));
        grid.appendChild(createParamRow(layer, 'spread', 'Spread', -80, 80));

        const colorRow = makeEl('div', 'sh-color-row');
        colorRow.appendChild(makeEl('span', '', 'Цвет'));
        if (colorPicker) {
          const cp = colorPicker.createColorField({
            shadowRoot,
            value: layer.color || 'rgba(0, 0, 0, 0.35)',
            onInput: (cssColor) => {
              layer.color = cssColor;
              emit(false);
            },
            onCommit: (cssColor) => {
              layer.color = cssColor;
              emit(true);
            },
          });
          colorRow.appendChild(cp.root);
        } else {
          const inp = makeEl('input', 'text-input');
          inp.type = 'text';
          inp.value = layer.color;
          inp.addEventListener('change', () => {
            layer.color = inp.value;
            emit(true);
          });
          colorRow.appendChild(inp);
        }
        grid.appendChild(colorRow);

        card.appendChild(grid);
        layersHost.appendChild(card);
      });
    }

    renderLayers();
    return wrap;
  }

  window.__UIAnnotatorShadowEditor = {
    CSS: SHADOW_CSS,
    parseBoxShadow,
    serializeBoxShadow,
    createEditor,
  };
})();
